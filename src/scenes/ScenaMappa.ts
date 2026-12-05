import Phaser from 'phaser';
import type { Musica } from '../audio/musica';
import type { Obbligato } from '../core/combattimento/battaglia';
import { espPerLivello, statistiche, type DatiCrescita } from '../core/crescita';
import type { KitLiv } from '../core/dati';
import type { FileDialoghi } from '../core/dialogo';
import { chiaveTileset, contiene, flagInnesco, leggiMappa, partenza, puntoConNome, STRATI, type FileMappe, type MappaLetta, type MappaTiled, type OggettoMappa } from '../core/esplorazione/mappa';
import { direzioneDa, direzioneVerso, puntoDavanti, velocita } from '../core/esplorazione/movimento';
import { raccogli, type FileLibri } from '../core/libri';
import type { Partita } from '../core/partita';
import { cosaDice, type FilePersonaggi } from '../core/personaggi';
import { esegui, type Direzione, type Esecutore, type FileScene } from '../core/regia';
import { flussoAttivo, linfaDiPartenza, riposaScheda } from '../core/riposo';
import { valuta as valutaCondizione, type EsitoScontro, type StatoStoria } from '../core/storia';
import { ESPLORAZIONE, PIXEL, ANIMAZIONE } from '../tema';
import { entra, vaiA } from '../ui/componenti';
import type { ScenaInterfaccia, TestiInterfaccia } from './ScenaInterfaccia';

/* =====================================================================================
   Esplorazione: mappa di Tiled vista dall'alto, movimento libero in 8 direzioni,
   collisioni sui tile con la proprietà "collisione", personaggi, libri, riposo,
   uscite verso altre mappe, inneschi di scene scriptate.
   Il mondo è pixel art ingrandito ×4; l'interfaccia (ScenaInterfaccia) gira sopra, nitida.
   ===================================================================================== */

const INDICE: Record<Direzione, number> = { giu: 0, su: 1, sinistra: 2, destra: 3 };
const SOPRA = 1_000_000;

interface Figura { spr: Phaser.Physics.Arcade.Sprite; dir: Direzione; id: string; oggetto?: OggettoMappa }

export class ScenaMappa extends Phaser.Scene {
  private partita!: Partita;
  private kit!: KitLiv;
  private cr!: DatiCrescita;
  private FM!: FileMappe;
  private personaggi!: FilePersonaggi;
  private dialoghi!: FileDialoghi;
  private scene_!: FileScene;
  private libri!: FileLibri;
  private TI!: TestiInterfaccia;
  private ui!: ScenaInterfaccia;

  private idMappa = '';
  private M!: MappaLetta;
  private richiesta: { mappa?: string; partenza?: string; avviso?: string } = {};
  private liv!: Figura;
  private figure: Record<string, Figura> = {};
  private libriSullaMappa: { id: string; img: Phaser.GameObjects.Image; o: OggettoMappa }[] = [];
  private segnale!: Phaser.GameObjects.Image;
  private tasti!: Record<'su' | 'giu' | 'sinistra' | 'destra', Phaser.Input.Keyboard.Key[]>;
  private inScena = false;
  private inUscita = false;
  private bloccoFino = 0;
  private passoT = 0;
  private dentro = new Set<string>(); // inneschi in cui Liv si trova adesso

  constructor() { super('mappa'); }

  init(d: { mappa?: string; partenza?: string; avviso?: string }) {
    this.richiesta = d ?? {};
    this.figure = {}; this.libriSullaMappa = []; this.inScena = false; this.inUscita = false; this.dentro = new Set();
  }

  private get dati() { return this.partita.dati; }

  create() {
    this.partita = this.registry.get('partita');
    this.kit = this.cache.json.get('kit');
    this.cr = this.cache.json.get('crescita');
    this.FM = this.cache.json.get('mappe');
    this.personaggi = this.cache.json.get('personaggi');
    this.dialoghi = this.cache.json.get('dialoghi');
    this.scene_ = this.cache.json.get('scene');
    this.libri = this.cache.json.get('libri');
    this.TI = this.cache.json.get('testi_interfaccia');
    entra(this);

    // dove si parte: una partenza richiesta (cambio di mappa), la posizione della partita, o l'inizio del gioco
    const pos = this.dati.posizione;
    let x: number, y: number, dir: Direzione = 'giu';
    if (this.richiesta.mappa) {
      this.idMappa = this.richiesta.mappa;
      this.M = this.leggi(this.idMappa);
      const p = partenza(this.M, this.richiesta.partenza ?? '') ?? this.M.oggetti.find((o) => o.tipo === 'partenza')!;
      ({ cx: x, cy: y } = p); dir = (p.proprieta.direzione as Direzione) ?? 'giu';
    } else if (pos && this.FM.mappe[pos.mappa]) {
      this.idMappa = pos.mappa; this.M = this.leggi(pos.mappa); x = pos.x; y = pos.y; dir = pos.direzione;
    } else {
      this.idMappa = this.FM.inizio.mappa;
      this.M = this.leggi(this.idMappa);
      const p = partenza(this.M, this.FM.inizio.partenza)!;
      x = p.cx; y = p.cy; dir = (p.proprieta.direzione as Direzione) ?? 'giu';
    }

    const strati = this.costruisciMappa();
    this.liv = this.figura('liv', this.personaggi.personaggi.liv.sprite, x, y, dir);
    for (const s of strati) this.physics.add.collider(this.liv.spr, s);
    this.costruisciOggetti();
    for (const f of Object.values(this.figure)) if (f !== this.liv) this.physics.add.collider(this.liv.spr, f.spr);

    this.segnale = this.add.image(0, 0, 'segnale').setOrigin(0.5, 1).setDepth(SOPRA + 1).setVisible(false);
    this.tweens.add({ targets: this.segnale, alpha: { from: 1, to: 0.5 }, duration: 500, yoyo: true, repeat: -1 });

    const cam = this.cameras.main;
    // una mappa più piccola dello schermo resta al centro
    const vw = cam.width / PIXEL.scala, vh = cam.height / PIXEL.scala;
    const bx = Math.min(0, Math.floor((this.M.larghezza - vw) / 2)), by = Math.min(0, Math.floor((this.M.altezza - vh) / 2));
    cam.setZoom(PIXEL.scala).setBounds(bx, by, Math.max(this.M.larghezza, vw), Math.max(this.M.altezza, vh)).setRoundPixels(true);
    cam.startFollow(this.liv.spr, true);

    this.collegaTasti();
    this.avviaInterfaccia();
    const brano = this.M.proprieta.musica;
    if (typeof brano === 'string' && brano) this.musica?.suona(brano);
    this.registraPosizione();

    // ritorno da un combattimento: la mappa riprende
    this.events.on(Phaser.Scenes.Events.RESUME, () => { this.cameras.main.fadeIn(ANIMAZIONE.dissolvenza, 0, 0, 0); });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.scene.stop('interfaccia'); this.input.keyboard?.removeAllListeners(); });
  }

  private get musica(): Musica | undefined { return this.registry.get('musica'); }

  private leggi(id: string): MappaLetta {
    return leggiMappa(this.cache.tilemap.get('mappa:' + id).data as MappaTiled);
  }

  // ------------------------------------------------------------------ costruzione

  private costruisciMappa(): Phaser.Tilemaps.TilemapLayer[] {
    const map = this.make.tilemap({ key: 'mappa:' + this.idMappa });
    const dati = this.cache.tilemap.get('mappa:' + this.idMappa).data as MappaTiled;
    const tilesets = dati.tilesets.map((t) => map.addTilesetImage(t.name!, chiaveTileset(this.FM.mappe[this.idMappa].file, t.image!))!);
    const strati: Phaser.Tilemaps.TilemapLayer[] = [];
    for (const s of dati.layers) {
      if (s.type !== 'tilelayer') continue;
      const l = map.createLayer(s.name, tilesets)!;
      l.setDepth(s.name === STRATI.sopra ? SOPRA : -1);
      l.setCollisionByProperty({ collisione: true });
      strati.push(l);
    }
    this.physics.world.setBounds(0, 0, this.M.larghezza, this.M.altezza);
    return strati;
  }

  private costruisciOggetti() {
    const stato = this.statoStoria();
    for (const o of this.M.oggetti) {
      if (o.tipo === 'personaggio') {
        const id = String(o.proprieta.id), p = this.personaggi.personaggi[id];
        const f = this.figura(id, p.sprite, o.cx, o.cy, (o.proprieta.direzione as Direzione) ?? 'giu', o);
        f.spr.setImmovable(true);
        (f.spr.body as Phaser.Physics.Arcade.Body).moves = false;
        if (p.appare_se && !valutaCondizione(p.appare_se, stato)) this.mostra(f, false);
      } else if (o.tipo === 'libro') {
        const id = String(o.proprieta.id);
        if (this.dati.libri.includes(id)) continue;
        const img = this.add.image(o.cx, o.cy, 'libro_mappa').setOrigin(0.5, 1).setDepth(o.cy);
        this.tweens.add({ targets: img, y: o.cy - 2, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        this.libriSullaMappa.push({ id, img, o });
      } else if (o.tipo === 'riposo') {
        this.add.image(o.cx, o.y + o.altezza, 'riposo_mappa').setOrigin(0.5, 1).setDepth(o.y);
      }
    }
  }

  /** Personaggio sulla mappa: origine ai piedi, corpo fisico solo sui piedi. */
  private figura(id: string, chiave: string, x: number, y: number, dir: Direzione, oggetto?: OggettoMappa): Figura {
    const spr = this.physics.add.sprite(x, y, chiave, this.haFotogrammi(chiave) ? INDICE[dir] * 2 : undefined).setOrigin(0.5, 1);
    const C = ESPLORAZIONE.corpo, w = spr.width, h = spr.height;
    (spr.body as Phaser.Physics.Arcade.Body).setSize(C.larghezza, C.altezza).setOffset((w - C.larghezza) / 2, h - C.altezza - 1);
    spr.setCollideWorldBounds(true);
    const f: Figura = { spr, dir, id, oggetto };
    this.figure[oggetto?.nome || id] = f;
    if (oggetto && oggetto.nome !== id) this.figure[id] ??= f;
    return f;
  }

  private haFotogrammi(chiave: string) { return this.textures.get(chiave).frameTotal > 2; }

  private posa(f: Figura, dir: Direzione, passo = 0) {
    f.dir = dir;
    if (this.haFotogrammi(f.spr.texture.key)) f.spr.setFrame(INDICE[dir] * 2 + passo);
    else f.spr.setFlipX(dir === 'destra');
  }

  private mostra(f: Figura, v: boolean) {
    f.spr.setVisible(v);
    (f.spr.body as Phaser.Physics.Arcade.Body).enable = v;
  }

  private avviaInterfaccia() {
    this.scene.launch('interfaccia');
    this.ui = this.scene.get('interfaccia') as ScenaInterfaccia;
    const pronta = () => {
      this.ui.nomeMappa(this.FM.mappe[this.idMappa].nome);
      if (this.richiesta.avviso) this.ui.avviso(this.richiesta.avviso, 'testo');
    };
    this.ui.events.once(Phaser.Scenes.Events.CREATE, pronta);
  }

  // ------------------------------------------------------------------ comandi

  private collegaTasti() {
    const k = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.tasti = {
      su: [k.addKey(K.UP), k.addKey(K.W)], giu: [k.addKey(K.DOWN), k.addKey(K.S)],
      sinistra: [k.addKey(K.LEFT), k.addKey(K.A)], destra: [k.addKey(K.RIGHT), k.addKey(K.D)],
    };
    const ok = (e: KeyboardEvent) => this.libero && !e.repeat && e.timeStamp > this.bloccoFino;
    for (const t of ['ENTER', 'Z', 'SPACE']) k.on('keydown-' + t, (e: KeyboardEvent) => { if (ok(e)) void this.interagisci(); });
    for (const t of ['ESC', 'X']) k.on('keydown-' + t, (e: KeyboardEvent) => { if (ok(e)) void this.apriMenu(); });
  }

  /** Liv si muove e interagisce solo se nessuna scena, finestra o transizione è in corso. */
  private get libero() { return !this.inScena && !this.inUscita && !this.ui?.occupata; }

  private sblocca() { this.bloccoFino = performance.now(); }

  update(_t: number, dt: number) {
    const L = this.liv, body = L.spr.body as Phaser.Physics.Arcade.Body;
    if (this.libero && body.moves) {
      const premuto = (l: Phaser.Input.Keyboard.Key[]) => l.some((x) => x.isDown);
      const v = velocita({ su: premuto(this.tasti.su), giu: premuto(this.tasti.giu), sinistra: premuto(this.tasti.sinistra), destra: premuto(this.tasti.destra) }, ESPLORAZIONE.velocita);
      body.setVelocity(v.vx, v.vy);
      const dir = direzioneDa(v.vx, v.vy, L.dir);
      if (v.vx || v.vy) {
        this.passoT += dt;
        this.posa(L, dir, Math.floor(this.passoT / ANIMAZIONE.passo_camminata) % 2);
      } else { this.passoT = 0; this.posa(L, dir, 0); }
      this.registraPosizione();
      this.controllaZone();
    } else if (body.moves) body.setVelocity(0, 0);
    for (const f of Object.values(this.figure)) f.spr.setDepth(f.spr.y);
    this.aggiornaSegnale();
  }

  private registraPosizione() {
    this.dati.posizione = { mappa: this.idMappa, x: Math.round(this.liv.spr.x), y: Math.round(this.liv.spr.y), direzione: this.liv.dir };
  }

  /** Uscite e inneschi: si attivano quando i piedi di Liv ci entrano. */
  private controllaZone() {
    const { x, y } = this.liv.spr;
    for (const o of this.M.oggetti) {
      if (o.tipo === 'uscita' && contiene(o, x, y)) {
        this.inUscita = true;
        (this.liv.spr.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
        vaiA(this, 'mappa', { mappa: String(o.proprieta.mappa), partenza: String(o.proprieta.partenza) });
        return;
      }
      if (o.tipo === 'innesco') {
        const chiave = o.nome, era = this.dentro.has(chiave), e = contiene(o, x, y);
        if (e && !era) {
          this.dentro.add(chiave);
          const flag = flagInnesco(this.idMappa, o.nome);
          if (o.proprieta.una_volta && this.dati.flag[flag]) continue;
          if (o.proprieta.una_volta) this.dati.flag[flag] = true;
          void this.avviaScena(String(o.proprieta.scena));
          return;
        }
        if (!e && era) this.dentro.delete(chiave);
      }
    }
  }

  /** Ciò con cui Liv può interagire adesso (davanti a lei). */
  private bersaglio(): { tipo: 'personaggio'; f: Figura } | { tipo: 'libro'; i: number } | { tipo: 'oggetto'; o: OggettoMappa } | null {
    const L = this.liv, R = ESPLORAZIONE.raggio_interazione;
    const p = puntoDavanti(L.spr.x, L.spr.y - 4, L.dir, ESPLORAZIONE.distanza_interazione);
    let migliore: { d: number; b: ReturnType<ScenaMappa['bersaglio']> } | null = null;
    const prova = (d: number, b: ReturnType<ScenaMappa['bersaglio']>) => { if (d <= R && (!migliore || d < migliore.d)) migliore = { d, b }; };
    for (const f of new Set(Object.values(this.figure))) {
      if (f === L || !f.spr.visible) continue;
      prova(Phaser.Math.Distance.Between(p.x, p.y, f.spr.x, f.spr.y - 6), { tipo: 'personaggio', f });
    }
    this.libriSullaMappa.forEach((l, i) => prova(Phaser.Math.Distance.Between(p.x, p.y, l.o.cx, l.o.cy - 4), { tipo: 'libro', i }));
    for (const o of this.M.oggetti)
      if ((o.tipo === 'riposo' || o.tipo === 'interazione') && contiene(o, p.x, p.y, 4)) prova(0, { tipo: 'oggetto', o });
    return (migliore as { b: ReturnType<ScenaMappa['bersaglio']> } | null)?.b ?? null;
  }

  private aggiornaSegnale() {
    const b = this.libero ? this.bersaglio() : null;
    if (!b) { this.segnale.setVisible(false); return; }
    let x: number, y: number;
    if (b.tipo === 'personaggio') { x = b.f.spr.x; y = b.f.spr.y - b.f.spr.height - 2; }
    else if (b.tipo === 'libro') { const l = this.libriSullaMappa[b.i]; x = l.o.cx; y = l.o.cy - 18; }
    else { x = b.o.cx; y = b.o.y - 2; }
    this.segnale.setPosition(Math.round(x), Math.round(y)).setVisible(true);
  }

  private async interagisci() {
    const b = this.bersaglio();
    if (!b) return;
    (this.liv.spr.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    this.inScena = true;
    try {
      if (b.tipo === 'personaggio') {
        const f = b.f, p = this.personaggi.personaggi[f.id];
        if (this.haFotogrammi(f.spr.texture.key)) this.posa(f, direzioneVerso(this.liv.spr.x - f.spr.x, this.liv.spr.y - f.spr.y));
        const cosa = p ? cosaDice(p, this.statoStoria()) : null;
        if (cosa?.dialogo) await this.esecutore.dialogo(cosa.dialogo);
        else if (cosa?.scena) await this.eseguiScena(cosa.scena);
      } else if (b.tipo === 'libro') {
        await this.prendiLibro(this.libriSullaMappa[b.i].id);
      } else if (b.o.tipo === 'riposo') {
        await this.chiediRiposo();
      } else if (b.o.tipo === 'interazione') {
        await this.eseguiScena(String(b.o.proprieta.scena));
      }
    } finally { this.inScena = false; this.sblocca(); }
  }

  private async avviaScena(id: string) {
    (this.liv.spr.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    this.posa(this.liv, this.liv.dir, 0);
    this.inScena = true;
    try { await this.eseguiScena(id); } finally { this.inScena = false; this.sblocca(); }
  }

  private async eseguiScena(id: string) {
    try { await esegui(this.scene_.scene[id], this.esecutore, this.statoStoria()); }
    catch (e) { console.error(`Scena "${id}":`, e); }
  }

  /** Stato di storia collegato alla partita: i flag impostati da dialoghi e scene restano nella partita. */
  private statoStoria(): StatoStoria {
    return { flag: this.dati.flag, libri: this.dati.libri, livello: this.dati.liv.livello, esito: null };
  }

  private async prendiLibro(id: string) {
    const i = this.libriSullaMappa.findIndex((l) => l.id === id);
    if (i >= 0) { this.libriSullaMappa[i].img.destroy(); this.libriSullaMappa.splice(i, 1); }
    if (raccogli(this.dati.libri, id)) await this.ui.libroTrovato(this.libri.libri[id]);
  }

  private async chiediRiposo() {
    const R = this.TI.riposo;
    if ((await this.ui.domanda(R.chiedi, [R.si, R.no])) !== 0) return;
    await this.esecutore.riposo();
  }

  private async apriMenu() {
    this.inScena = true;
    try {
      const s = this.dati.liv, st = statistiche(this.kit, this.cr, s), T = this.TI.menu;
      const f = (t: string, v: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
      const righe = [
        f(T.pv, { a: s.hp ?? st.hp_max, b: st.hp_max }),
        f(T.linfa, { a: linfaDiPartenza(this.kit, s.linfa, st.linfa_max), b: st.linfa_max }),
        s.livello >= this.cr.livello_max ? T.esperienza_max : f(T.esperienza, { a: s.esperienza, b: espPerLivello(this.cr, s.livello) }),
        ...(s.punti_liberi ? [f(T.punti, { n: s.punti_liberi })] : []),
      ];
      const scelta = await this.ui.menu({ titolo: f(T.liv_titolo, { livello: s.livello }), righe }, true);
      if (scelta === 'libri') await this.ui.archivio(this.dati.libri, this.libri);
      else if (scelta === 'crescita') { this.registraPosizione(); vaiA(this, 'crescita', { ritorno: 'mappa' }); }
      else if (scelta === 'arena') { this.registraPosizione(); vaiA(this, 'arena'); }
    } finally { this.inScena = false; this.sblocca(); }
  }

  // ------------------------------------------------------------------ esecutore delle scene

  private get esecutore(): Esecutore {
    const figura = (chi: string) => {
      const f = this.figure[chi];
      if (!f) throw new Error(`Sulla mappa non c'è "${chi}"`);
      return f;
    };
    return {
      dialogo: async (id) => {
        const nodi = this.dialoghi.dialoghi[id];
        if (!nodi) throw new Error(`Dialogo inesistente: ${id}`);
        await this.ui.dialogo(nodi, this.statoStoria(), (chi) => this.personaggi.personaggi[chi]?.nome ?? chi);
      },
      muovi: (chi, c) => this.cammina(figura(chi), c),
      guarda: (chi, d) => this.posa(figura(chi), d),
      attendi: (ms) => new Promise((r) => this.time.delayedCall(ms, r)),
      dissolvenza: (verso, ms) => this.ui.dissolvenza(verso, ms),
      nero: (ms, t) => this.ui.schermoNero(ms, t),
      musica: (b, ms) => this.musica?.suona(b, ms),
      scuoti: (ms) => new Promise((r) => { this.cameras.main.shake(ms, 0.004); this.time.delayedCall(ms, r); }),
      mostra: (chi, v) => this.mostra(figura(chi), v),
      combattimento: (incontro, obbligato) => this.combatti(incontro, obbligato),
      libro: (id) => this.prendiLibro(id),
      riposo: async () => {
        await this.ui.dissolvenza('nero', 400);
        riposaScheda(this.kit, this.cr, this.dati.liv, flussoAttivo(this.kit, this.dati.flag));
        this.registraPosizione();
        const ok = this.partita.salva();
        await this.ui.dissolvenza('scena', 400);
        this.ui.avviso(ok ? this.TI.riposo.fatto : this.TI.riposo.non_salvato, ok ? 'positivo' : 'pericolo');
      },
      mappa: async (mappa, p) => { this.inUscita = true; vaiA(this, 'mappa', { mappa, partenza: p }); },
    };
  }

  /** Movimento delle scene: in linea retta verso un punto della mappa, oppure a passi in tile. Ignora le collisioni. */
  private async cammina(f: Figura, c: { verso?: string; passi?: [number, number][]; velocita?: number }) {
    const v = c.velocita ?? ESPLORAZIONE.velocita;
    const tappe: { x: number; y: number }[] = [];
    if (c.verso) {
      const p = puntoConNome(this.M, c.verso);
      if (!p) throw new Error(`La mappa non ha il punto "${c.verso}"`);
      tappe.push({ x: p.cx, y: p.cy });
    } else {
      let x = f.spr.x, y = f.spr.y;
      for (const [dx, dy] of c.passi ?? []) { x += dx * this.M.tile; y += dy * this.M.tile; tappe.push({ x, y }); }
    }
    const body = f.spr.body as Phaser.Physics.Arcade.Body;
    const muoveva = body.moves;
    body.moves = false; // durante la scena il corpo segue lo sprite
    for (const t of tappe) {
      const dx = t.x - f.spr.x, dy = t.y - f.spr.y, d = Math.hypot(dx, dy);
      if (!d) continue;
      const dir = direzioneVerso(dx, dy);
      let tempo = 0;
      await new Promise<void>((fine) => this.tweens.add({
        targets: f.spr, x: t.x, y: t.y, duration: (d / v) * 1000,
        onUpdate: (_tw, _o, _k, _v) => { tempo += this.game.loop.delta; this.posa(f, dir, Math.floor(tempo / ANIMAZIONE.passo_camminata) % 2); },
        onComplete: () => { this.posa(f, dir, 0); fine(); },
      }));
    }
    body.moves = muoveva;
    if (f === this.liv) this.registraPosizione();
  }

  /** Combattimento dalla mappa: la mappa si ferma, l'arena si apre sopra e restituisce l'esito. */
  private combatti(incontro: string, obbligato?: Obbligato): Promise<EsitoScontro> {
    this.registraPosizione();
    return new Promise((fine) => {
      this.game.events.once('fine_scontro', (esito: EsitoScontro) => fine(esito));
      this.cameras.main.fadeOut(ANIMAZIONE.dissolvenza * 2, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.scene.sleep('interfaccia');
        this.scene.pause();
        this.scene.launch('arena', { storia: { incontro, obbligato } });
      });
    });
  }
}
