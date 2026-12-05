import Phaser from 'phaser';
import type { FileNemici, KitLiv } from '../core/dati';
import { archivioBrowser } from '../core/archivio';
import { Salvataggi, type DatiSalvataggio } from '../core/salvataggio';
import {
  anteprimaTurni, candidati, creaBattaglia, inizioTurno, isSquarcio, menu, prossimoTurno, scelteRichieste,
  turnoNemico, usaAbilita, type Scelta,
} from '../core/combattimento/battaglia';
import { d20 } from '../core/combattimento/tiro';
import { flussoAttivo, linfaDiPartenza, riposa } from '../core/riposo';
import { aggiungiEsperienza, completaNemico, espBattaglia, schedaAlLivello, statistiche, type DatiCrescita } from '../core/crescita';
import type { Battaglia, Evento, IdAbilita, Nemico } from '../core/combattimento/tipi';

/* =====================================================================================
   Fase 1 · Arena di prova. Grafica segnaposto: solo forme e colori.
   Il tempo dei turni avanza solo quando nessuno deve scegliere (turni a carica stile FFX).
   ===================================================================================== */

export interface TestiCombattimento {
  abilita: Record<IdAbilita, { nome: string; aiuto: string }>;
  tipi_attacco: Record<string, string>;
  etichette: Record<string, string>;
  esiti: Record<string, string>;
  messaggi: Record<string, string> & { non_disponibile: Record<string, string> };
  arena: Record<string, string>;
}

const W = 480;
const COL = {
  testo: '#efe4d0', grigio: '#7d7486', oro: '#e8b64a', rosso: '#d8483a', verde: '#7fcf7a', viola: '#b48ad8',
  finestra: 0x14101e, bordo: 0x8c7a5a, pv: 0x6fbf5a, pvBasso: 0xd8483a, linfa: 0xd29a3a, scudo: 0x9ad8e8,
};
const FONT = { fontFamily: 'monospace', fontSize: '10px', color: COL.testo };
const LIVELLI = [1, 5, 10, 15]; // scorciatoia dell'arena (tasto L)
const INCONTRI = ['arena_misto', 'arena_base', 'arena_squarcio'];
const PASSO = 420; // ms tra un evento e il successivo

type Stato =
  | { k: 'attesa' }
  | { k: 'menu'; idx: number }
  | { k: 'scelta'; id: IdAbilita; ruoli: ('fonte' | 'bersaglio')[]; passo: number; idx: number; scelta: Scelta }
  | { k: 'fine' };

/** Valori mostrati a schermo: seguono gli eventi uno alla volta, così le barre si muovono con le animazioni. */
interface Mostrato { hp: Record<string, number>; ferite: Record<string, number>; linfa: number; parata: boolean; scudo: { valore: number; turni: number } | null }

export class ScenaArena extends Phaser.Scene {
  private kit!: KitLiv;
  private nemiciDati!: FileNemici;
  private T!: TestiCombattimento;
  private salvataggi!: Salvataggi;
  private salvato!: DatiSalvataggio;

  private cr!: DatiCrescita;
  private incontro = 0;

  private b!: Battaglia;
  private stato: Stato = { k: 'attesa' };
  private M!: Mostrato;
  private turnoDi = '';

  // grafica
  private strati!: Phaser.GameObjects.Container;
  private corpi: Record<string, Phaser.GameObjects.Container> = {};
  private g!: Phaser.GameObjects.Graphics;
  private testi: Record<string, Phaser.GameObjects.Text> = {};
  private vociMenu: Phaser.GameObjects.Text[] = [];
  private fila: Phaser.GameObjects.Text[] = [];
  private cursore!: Phaser.GameObjects.Text;

  constructor() { super('arena'); }

  create() {
    this.kit = this.cache.json.get('kit');
    this.nemiciDati = this.cache.json.get('nemici');
    this.T = this.cache.json.get('testi');
    this.salvataggi = new Salvataggi(archivioBrowser());
    this.salvato = this.salvataggi.carica().dati;
    this.cr = this.cache.json.get('crescita');
    // la scena può ripartire (ritorno dalla crescita): si ricomincia con la grafica pulita
    this.corpi = {}; this.testi = {}; this.vociMenu = []; this.fila = [];

    this.costruisciInterfaccia();
    this.collegaComandi();
    this.nuovaBattaglia();
  }

  // ------------------------------------------------------------------ battaglia

  private nuovaBattaglia() {
    const elenco = this.nemiciDati.incontri[INCONTRI[this.incontro]];
    // i progressi (squarcio, eccesso di linfa) vengono dal salvataggio e ci tornano dopo ogni azione
    const scheda = this.salvato.liv;
    const stat = statistiche(this.kit, this.cr, scheda);
    this.b = creaBattaglia(this.kit, elenco.map((chiave) => ({ chiave, dati: completaNemico(this.cr, this.nemiciDati.nemici[chiave], scheda.livello) })), {
      // la Linfa non si azzera tra uno scontro e l'altro: si riparte da quella rimasta
      livello_liv: scheda.livello, stat_liv: stat, linfa_iniziale: linfaDiPartenza(this.kit, scheda.linfa, stat.linfa_max), dado: d20,
      progressi: { squarcio: this.salvato.squarcio, eccesso_linfa: this.salvato.eccesso_linfa },
    });
    const L = this.b.liv;
    this.M = { hp: Object.fromEntries([L, ...this.b.nemici].map((c) => [c.id, c.hp])),
      ferite: Object.fromEntries(this.b.nemici.map((n) => [n.id, 0])), linfa: L.linfa, parata: false, scudo: null };
    this.disegnaCorpi();
    this.messaggio(this.T.arena.titolo);
    this.stato = { k: 'attesa' };
    this.aggiorna();
    this.time.delayedCall(500, () => this.avanza());
  }

  private salva() {
    this.salvato.liv.linfa = this.b.liv.linfa;
    this.salvato.squarcio = this.b.progressi.squarcio;
    this.salvato.eccesso_linfa = this.b.progressi.eccesso_linfa;
    this.salvataggi.salva(this.salvato);
  }

  /** Fa scorrere il tempo fino al prossimo turno. */
  private avanza() {
    if (this.b.fine) return this.chiudi();
    const chi = prossimoTurno(this.b);
    if (!chi) return this.chiudi();
    this.turnoDi = chi.id;
    const ev = inizioTurno(this.b, chi);
    this.salva();
    this.aggiorna();
    this.riproduci(ev, () => {
      if (this.b.fine) return this.chiudi();
      if (chi.id === 'liv') {
        this.messaggio(this.T.messaggi.turno_liv);
        this.stato = { k: 'menu', idx: this.primaVoceUsabile() };
        this.aggiorna();
      } else {
        this.time.delayedCall(250, () => {
          const evN = turnoNemico(this.b, chi as Nemico);
          this.salva();
          this.riproduci(evN, () => this.avanza());
        });
      }
    });
  }

  private esegui(id: IdAbilita, scelta: Scelta) {
    this.stato = { k: 'attesa' };
    const ev = usaAbilita(this.b, id, scelta);
    this.salva();
    this.messaggio(this.f('usa', { abilita: this.T.abilita[id].nome }));
    this.aggiorna();
    const lunga = id !== 'parata';
    if (lunga) this.affondo('liv');
    this.time.delayedCall(lunga ? 260 : 0, () => this.riproduci(ev, () => this.avanza()));
  }

  private chiudi() {
    this.stato = { k: 'fine' };
    this.sincronizza();
    this.aggiorna();
    const M = this.T.messaggi, righe: string[] = [];
    if (this.b.fine === 'vittoria') {
      const esp = espBattaglia(this.cr, this.b);
      const saliti = aggiungiEsperienza(this.cr, this.salvato.liv, esp);
      this.salva();
      righe.push(M.vittoria + ' ' + this.f('esperienza', { n: esp }));
      if (saliti) righe.push(this.f('livello', { n: this.salvato.liv.livello, punti: this.salvato.liv.punti_liberi }));
    } else righe.push(M.sconfitta);
    righe.push(this.T.arena.ricomincia);
    righe.forEach((r, i) => this.time.delayedCall(i * 1800, () => { if (this.stato.k === 'fine') this.messaggio(r); }));
  }


  // ------------------------------------------------------------------ eventi → animazioni

  private riproduci(ev: Evento[], poi: () => void) {
    const coda = [...ev];
    const prossimo = () => {
      const e = coda.shift();
      if (!e) { this.sincronizza(); this.aggiorna(); poi(); return; }
      const attesa = this.mostra(e);
      this.aggiorna();
      this.time.delayedCall(attesa, prossimo);
    };
    prossimo();
  }

  /** Mostra un evento e restituisce quanto aspettare prima del successivo. */
  private mostra(e: Evento): number {
    const M = this.M;
    const nome = (id: string) => (id === 'liv' ? 'Liv' : this.b.nemici.find((n) => n.id === id)?.nome ?? id);
    switch (e.t) {
      case 'costo': M.linfa -= e.linfa; return 0;
      case 'tiro':
        if (e.esito === 'mancato') { this.popup(e.a, this.T.esiti.mancato.toUpperCase(), COL.grigio); return PASSO; }
        if (e.esito === 'critico') { this.popup(e.a, this.T.esiti.critico.toUpperCase(), COL.oro, -12); return 200; }
        return 0;
      case 'danno':
        M.hp[e.a] = Math.max(0, M.hp[e.a] - e.valore);
        if (e.assorbito_scudo && M.scudo) M.scudo = { ...M.scudo, valore: M.scudo.valore - e.assorbito_scudo };
        if (e.assorbito_scudo) this.popup(e.a, `${this.T.etichette.scudo} −${e.assorbito_scudo}`, '#9ad8e8', -14);
        if (e.valore > 0 || !e.assorbito_scudo) this.popup(e.a, String(e.valore), e.critico ? COL.oro : COL.testo);
        this.scuoti(e.a);
        return PASSO;
      case 'ferita':
        M.ferite[e.a] = e.totale;
        if (e.aggiunte) this.popup(e.a, `+${e.aggiunte} ${this.T.etichette.ferite}`, COL.rosso, -14);
        return 200;
      case 'consuma_ferite': M.ferite[e.a] = 0; this.lampo(e.a, 0xd8483a); return 200;
      case 'linfa':
        M.linfa = Math.min(this.b.liv.linfa_max, M.linfa + e.entrata);
        this.popup('liv', `+${e.valore} ${this.T.etichette.linfa}`, COL.oro);
        this.messaggio(this.f('linfa', { n: e.valore }));
        return PASSO;
      case 'cura':
        M.hp.liv += e.valore;
        if (e.valore) this.popup('liv', `+${e.valore} ${this.T.etichette.pv}`, COL.verde, -14);
        return e.valore ? PASSO : 0;
      case 'parata': M.parata = true; this.messaggio(this.T.messaggi.parata); this.lampo('liv', 0xefe4d0); return PASSO;
      case 'fine_parata': M.parata = false; return 0;
      case 'scudo': M.scudo = { valore: e.valore, turni: e.turni }; this.messaggio(this.f('scudo', { n: e.valore })); this.lampo('liv', COL.scudo); return PASSO;
      case 'scudo_rotto': M.scudo = null; this.messaggio(this.T.messaggi.scudo_rotto); return PASSO;
      case 'scudo_scaduto': M.scudo = null; this.messaggio(this.T.messaggi.scudo_scaduto); return PASSO;
      case 'sanguina':
        M.hp[e.a] = Math.max(0, M.hp[e.a] - e.valore);
        this.messaggio(this.f('sanguina', { chi: nome(e.a), n: e.valore }));
        this.popup(e.a, String(e.valore), COL.rosso);
        this.lampo(e.a, 0xd8483a);
        return PASSO + 100;
      case 'attacco':
        this.messaggio(this.f('attacco', { chi: nome(e.da), abilita: e.nome, tipo: this.T.tipi_attacco[e.tipo] }));
        this.affondo(e.da);
        return 300;
      case 'contrattacco': this.messaggio(this.T.messaggi.contrattacco); this.affondo('liv'); return 260;
      case 'sconfitto':
        if (e.chi === 'liv') { this.messaggio(this.T.messaggi.sconfitta_liv); return PASSO; }
        M.ferite[e.chi] = 0;
        this.messaggio(this.f('sconfitto', { chi: nome(e.chi) }));
        this.tweens.add({ targets: this.corpi[e.chi], alpha: 0, y: '+=6', duration: 400 });
        return PASSO;
      case 'squarcio': this.avvisoSquarci(); return 0; // nessun numero: solo l'avviso
    }
  }

  /** Allinea i valori mostrati allo stato vero (rete di sicurezza a fine sequenza). */
  private sincronizza() {
    const L = this.b.liv;
    for (const c of [L, ...this.b.nemici]) this.M.hp[c.id] = c.hp;
    for (const n of this.b.nemici) this.M.ferite[n.id] = n.ferite;
    Object.assign(this.M, { linfa: L.linfa, parata: L.parata, scudo: L.scudo ? { ...L.scudo } : null });
  }

  // ------------------------------------------------------------------ comandi

  private collegaComandi() {
    const k = this.input.keyboard!;
    const su = () => this.muovi(-1), giu = () => this.muovi(1);
    k.on('keydown-UP', su); k.on('keydown-LEFT', su);
    k.on('keydown-DOWN', giu); k.on('keydown-RIGHT', giu);
    for (const t of ['ENTER', 'Z', 'SPACE']) k.on('keydown-' + t, () => this.conferma());
    for (const t of ['ESC', 'X', 'BACKSPACE']) k.on('keydown-' + t, () => this.indietro());
    k.on('keydown-N', () => this.nuovaBattaglia());
    k.on('keydown-L', () => {
      // scorciatoia di prova: Liv passa al livello successivo della lista, con tutti i punti da spendere
      const ora = this.salvato.liv.livello;
      this.salvato.liv = schedaAlLivello(this.cr, LIVELLI.find((l) => l > ora) ?? 1);
      this.salva();
      this.nuovaBattaglia();
    });
    k.on('keydown-S', () => { if (this.stato.k !== 'attesa') this.scene.start('crescita', { ritorno: 'arena' }); });
    k.on('keydown-F', () => {
      // flag di storia: decide se il riposo ricarica anche la Linfa
      this.salvato.flag.flusso_oblio_attivo = !this.flusso;
      this.salvataggi.salva(this.salvato);
      this.aggiorna();
    });
    k.on('keydown-R', () => {
      if (this.stato.k === 'attesa') return;
      // riposo di prova (nel gioco: punti di salvataggio, casa lunga, locande)
      const L = this.b.liv;
      const r = { hp: L.hp, hp_max: L.hp_max, linfa: L.linfa, linfa_max: L.linfa_max };
      riposa(r, this.flusso);
      this.salvato.liv.linfa = r.linfa;
      this.salvataggi.salva(this.salvato);
      this.nuovaBattaglia();
      this.messaggio(this.T.messaggi.riposo);
    });
    k.on('keydown-E', () => { this.incontro = (this.incontro + 1) % INCONTRI.length; this.nuovaBattaglia(); });
  }

  private voci() { return menu(this.b); }
  private primaVoceUsabile() { return Math.max(0, this.voci().findIndex((v) => v.ok)); }

  private muovi(d: number) {
    const s = this.stato;
    if (s.k === 'menu') { const n = this.voci().length; s.idx = (s.idx + d + n) % n; this.aiutoMenu(); }
    else if (s.k === 'scelta') { const n = this.opzioni(s).length; s.idx = (s.idx + d + n) % n; }
    this.aggiorna();
  }

  private opzioni(s: Extract<Stato, { k: 'scelta' }>) {
    return candidati(this.b, s.id, s.ruoli[s.passo]);
  }

  private conferma(idx?: number) {
    const s = this.stato;
    if (s.k === 'menu') {
      if (idx !== undefined) s.idx = idx;
      const v = this.voci()[s.idx];
      if (!v.ok) { this.messaggio(this.T.messaggi.non_disponibile[v.motivo]); return; }
      const ruoli = scelteRichieste(v.id);
      if (!ruoli.length) return this.esegui(v.id, {});
      this.stato = { k: 'scelta', id: v.id, ruoli, passo: 0, idx: 0, scelta: {} };
      this.chiediScelta();
    } else if (s.k === 'scelta') {
      if (idx !== undefined) s.idx = idx;
      const n = this.opzioni(s)[s.idx];
      if (!n) return;
      s.scelta[s.ruoli[s.passo]] = n.id;
      if (s.passo + 1 < s.ruoli.length) { s.passo += 1; s.idx = 0; this.chiediScelta(); }
      else this.esegui(s.id, s.scelta);
    }
    this.aggiorna();
  }

  private chiediScelta() {
    const s = this.stato as Extract<Stato, { k: 'scelta' }>;
    this.messaggio(this.T.messaggi[s.ruoli[s.passo] === 'fonte' ? 'scegli_fonte' : 'scegli_bersaglio']);
  }

  private indietro() {
    const s = this.stato;
    if (s.k !== 'scelta') return;
    if (s.passo > 0) { s.passo -= 1; s.idx = 0; this.chiediScelta(); }
    else { this.stato = { k: 'menu', idx: this.voci().findIndex((v) => v.id === s.id) }; this.aiutoMenu(); }
    this.aggiorna();
  }

  private aiutoMenu() {
    const s = this.stato;
    if (s.k !== 'menu') return;
    const v = this.voci()[s.idx];
    this.messaggio(this.T.abilita[v.id].aiuto);
  }

  // ------------------------------------------------------------------ grafica

  private costruisciInterfaccia() {
    this.g = this.add.graphics().setDepth(3);
    this.strati = this.add.container(0, 0);
    const t = (k: string, x: number, y: number, st: Phaser.Types.GameObjects.Text.TextStyle = {}) =>
      (this.testi[k] = this.add.text(x, y, '', { ...FONT, ...st }).setDepth(5));

    // fila dei turni
    t('turni', 6, 6, { color: COL.grigio, fontSize: '8px' });
    for (let i = 0; i < 9; i++) this.fila.push(this.add.text(44 + i * 48, 4, '', { ...FONT, fontSize: '9px' }).setDepth(5));
    // messaggi
    t('msg', W / 2, 29, { align: 'center' }).setOrigin(0.5, 0.5);
    t('opzioni', W - 6, 42, { color: COL.grigio, fontSize: '8px' }).setOrigin(1, 0);
    // finestre in basso
    t('nemici', 10, 197, { fontSize: '9px', lineSpacing: 8 });
    for (let i = 0; i < 6; i++) {
      const v = this.add.text(178, 196 + i * 11, '', FONT).setDepth(5).setInteractive({ useHandCursor: true });
      v.on('pointerdown', () => { if (this.stato.k === 'menu' && i < this.voci().length) this.conferma(i); });
      v.on('pointerover', () => { if (this.stato.k === 'menu' && i < this.voci().length) { this.stato.idx = i; this.aiutoMenu(); this.aggiorna(); } });
      this.vociMenu.push(v);
    }
    t('liv', 330, 197);
    t('pv', 330, 214, { fontSize: '9px' });
    t('lf', 330, 236, { fontSize: '9px' });
    t('stati', 330, 256, { fontSize: '9px', color: '#9ad8e8' });
    this.cursore = this.add.text(0, 0, '▶', { ...FONT, color: COL.oro }).setDepth(6);
    this.tweens.add({ targets: this.cursore, alpha: 0.35, duration: 380, yoyo: true, repeat: -1 });
  }

  /** Posizioni sul campo: nemici a sinistra (frontali), Liv a destra (di spalle). */
  private posizione(id: string): { x: number; y: number } {
    if (id === 'liv') return { x: 378, y: 150 };
    const i = this.b.nemici.findIndex((n) => n.id === id);
    const n = this.b.nemici.length;
    const sch = n === 1 ? [[130, 120]] : n === 2 ? [[110, 95], [150, 150]] : [[95, 80], [160, 118], [95, 156]];
    const [x, y] = sch[i % sch.length];
    return { x, y };
  }

  private disegnaCorpi() {
    this.strati.removeAll(true);
    this.corpi = {};
    for (const n of this.b.nemici) {
      const p = this.posizione(n.id);
      const c = this.add.container(p.x, p.y);
      const sq = isSquarcio(n);
      if (sq) {
        // creatura dello squarcio: forma irregolare scura con un bagliore
        c.add(this.add.ellipse(0, 4, 40, 34, 0x2a1838).setStrokeStyle(1, 0x7a4a9a));
        c.add(this.add.triangle(0, -14, -10, 0, 10, 0, 0, -14, 0x3a2050));
        c.add(this.add.ellipse(-7, 0, 5, 7, 0xd8c070));
        c.add(this.add.ellipse(7, 0, 5, 7, 0xd8c070));
      } else {
        c.add(this.add.rectangle(0, 2, 26, 36, 0x5a4a3a).setStrokeStyle(1, 0x9a8466));
        c.add(this.add.rectangle(0, -20, 16, 14, 0x6a5844).setStrokeStyle(1, 0x9a8466));
        c.add(this.add.rectangle(0, 2, 10, 10, 0x8a3a2a));
      }
      c.setInteractive(new Phaser.Geom.Rectangle(-22, -30, 44, 56), Phaser.Geom.Rectangle.Contains);
      c.on('pointerdown', () => {
        const s = this.stato;
        if (s.k !== 'scelta') return;
        const i = this.opzioni(s).findIndex((o) => o.id === n.id);
        if (i >= 0) this.conferma(i);
      });
      this.corpi[n.id] = c;
      this.strati.add(c);
    }
    // Liv di spalle: capelli scuri, mantello, stocco
    const p = this.posizione('liv');
    const liv = this.add.container(p.x, p.y);
    liv.add(this.add.rectangle(10, 2, 2, 30, 0xc8c8d0).setAngle(-20));
    liv.add(this.add.rectangle(0, 8, 22, 30, 0x3a4a5a).setStrokeStyle(1, 0x6a7a8a));
    liv.add(this.add.ellipse(0, -14, 18, 18, 0x2a1d17));
    liv.add(this.add.rectangle(0, -6, 12, 10, 0x2a1d17));
    this.corpi.liv = liv;
    this.strati.add(liv);
  }

  private aggiorna() {
    const g = this.g, b = this.b, L = b.liv, M = this.M, E = this.T.etichette;
    g.clear();
    // finestre
    const fin = (x: number, y: number, w: number, h: number) => {
      g.fillStyle(COL.finestra, 0.94).fillRect(x, y, w, h);
      g.lineStyle(1, COL.bordo, 1).strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    };
    fin(2, 2, W - 4, 15);
    fin(2, 20, W - 4, 18);
    fin(2, 190, 166, 78);
    fin(170, 190, 152, 78);
    fin(324, 190, 154, 78);

    // fila dei turni (chi agisce ora, poi i prossimi)
    this.testi.turni.setText(E.turni);
    const prossimi = this.stato.k === 'fine' ? [] : [this.turnoDi, ...anteprimaTurni(b, 8)].filter(Boolean);
    this.fila.forEach((t, i) => {
      const id = prossimi[i];
      if (!id) return t.setText('');
      const n = b.nemici.find((x) => x.id === id);
      const nome = id === 'liv' ? 'Liv' : abbrevia(n?.nome ?? id);
      t.setText(nome).setColor(id === 'liv' ? COL.oro : n && isSquarcio(n) ? COL.viola : COL.testo);
      if (i === 0) g.fillStyle(0x8c7a5a, 0.45).fillRect(t.x - 3, 3, 46, 13);
    });

    // corpi: barre e Ferite sopra i nemici
    for (const n of b.nemici) {
      const p = this.posizione(n.id), hp = M.hp[n.id];
      if (hp <= 0 && this.corpi[n.id]?.alpha === 0) continue;
      if (hp <= 0) continue;
      barra(g, p.x - 18, p.y - 38, 36, 3, hp / n.hp_max, hp / n.hp_max < 0.3 ? COL.pvBasso : COL.pv);
      const fm = isSquarcio(n) ? this.kit.stati.ferita.cariche_max_squarcio : this.kit.stati.ferita.cariche_max;
      for (let i = 0; i < fm; i++) {
        g.fillStyle(i < M.ferite[n.id] ? 0xd8483a : 0x3a2a2a, 1).fillRect(p.x - fm * 3 + i * 6, p.y - 33, 4, 4);
      }
    }
    // Liv: parata e scudo sul campo
    const pl = this.posizione('liv');
    if (M.scudo) { g.lineStyle(1, COL.scudo, 0.9).strokeEllipse(pl.x, pl.y, 46, 58); }
    if (M.parata) { g.lineStyle(2, 0xefe4d0, 0.8).lineBetween(pl.x - 20, pl.y - 28, pl.x - 20, pl.y + 22); }

    // finestra nemici
    this.testi.nemici.setText(b.nemici.map((n) => {
      const hp = M.hp[n.id];
      return hp > 0 ? `${n.nome.padEnd(24).slice(0, 24)}${String(hp).padStart(4)}` : '';
    }).join('\n'));
    b.nemici.forEach((n, i) => {
      if (M.hp[n.id] <= 0) return;
      barra(g, 10, 209 + i * 18, 150, 2, M.hp[n.id] / n.hp_max, COL.pv);
    });

    // menu comandi
    const voci = menu(b);
    const attivo = this.stato.k === 'menu' || this.stato.k === 'scelta';
    this.vociMenu.forEach((t, i) => {
      const v = voci[i];
      if (!v) return t.setText('');
      const nome = this.T.abilita[v.id].nome;
      t.setText(`${nome.padEnd(18)}${v.costo ? String(v.costo).padStart(3) : '   '}`);
      t.setColor(!attivo ? COL.grigio : v.ok ? COL.testo : '#5a5262');
    });

    // Liv
    this.testi.liv.setText(`Liv  ${E.livello} ${L.livello}`);
    this.testi.pv.setText(`${E.pv}    ${String(M.hp.liv).padStart(3)}/${L.hp_max}`);
    barra(g, 330, 226, 140, 4, M.hp.liv / L.hp_max, M.hp.liv / L.hp_max < 0.3 ? COL.pvBasso : COL.pv);
    this.testi.lf.setText(`${E.linfa} ${String(M.linfa).padStart(3)}/${L.linfa_max}`);
    barra(g, 330, 248, 140, 4, M.linfa / L.linfa_max, COL.linfa);
    const stati = [M.parata ? E.parata : '', M.scudo ? `${E.scudo} ${M.scudo.valore} (${M.scudo.turni})` : ''].filter(Boolean);
    this.testi.stati.setText(stati.join('  '));

    // opzioni dell'arena
    this.testi.opzioni.setText(this.f('comandi', { livello: this.salvato.liv.livello, flusso: this.flusso ? this.T.arena.si : this.T.arena.no }, this.T.arena));

    // cursore
    const s = this.stato;
    if (s.k === 'menu') {
      this.cursore.setVisible(true).setPosition(172, this.vociMenu[s.idx].y);
    } else if (s.k === 'scelta') {
      const n = this.opzioni(s)[s.idx];
      if (n) {
        const p = this.posizione(n.id);
        this.cursore.setVisible(true).setPosition(p.x - 34, p.y - 8);
        this.vociMenu.forEach((t) => t.setColor(COL.grigio));
        const iv = voci.findIndex((v) => v.id === s.id);
        if (iv >= 0) this.vociMenu[iv].setColor(COL.oro);
        // la fonte già scelta resta segnata
        if (s.scelta.fonte) { const pf = this.posizione(s.scelta.fonte); g.lineStyle(1, 0xd8483a, 1).strokeRect(pf.x - 22, pf.y - 30, 44, 56); }
      }
    } else this.cursore.setVisible(false);
  }

  private get flusso() { return flussoAttivo(this.kit, this.salvato.flag); }

  private messaggio(t: string) { this.testi.msg.setText(t); }

  /** Lo squarcio è salito: nessun numero, solo una scritta rossa che svanisce in 5 secondi. */
  private avvisoSquarci() {
    const t = this.add.text(W / 2, 110, this.T.messaggi.squarci_aumentano, {
      ...FONT, fontSize: '14px', color: '#d8282a', stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(20);
    this.tweens.add({ targets: t, alpha: { from: 1, to: 0 }, duration: 5000, ease: 'Sine.easeIn', onComplete: () => t.destroy() });
  }

  private f(chiave: string, v: Record<string, string | number>, fonte: Record<string, unknown> = this.T.messaggi) {
    return String(fonte[chiave] ?? chiave).replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
  }

  private popup(id: string, testo: string, colore: string, dy = 0) {
    const p = this.posizione(id);
    const t = this.add.text(p.x, p.y - 20 + dy, testo, { ...FONT, color: colore, stroke: '#000000', strokeThickness: 3 }).setOrigin(0.5).setDepth(8);
    this.tweens.add({ targets: t, y: t.y - 16, alpha: { from: 1, to: 0 }, delay: 350, duration: 650, onComplete: () => t.destroy() });
  }

  private scuoti(id: string) {
    const c = this.corpi[id];
    if (!c) return;
    const x = this.posizione(id).x;
    this.tweens.add({ targets: c, x: x + 3, duration: 40, yoyo: true, repeat: 3, onComplete: () => c.setX(x) });
  }

  private lampo(id: string, colore: number) {
    const p = this.posizione(id);
    const r = this.add.rectangle(p.x, p.y, 48, 60, colore, 0.5).setDepth(4);
    this.tweens.add({ targets: r, alpha: 0, duration: 380, onComplete: () => r.destroy() });
  }

  /** Scatto in avanti: Liv verso sinistra, i nemici verso destra. */
  private affondo(id: string) {
    const c = this.corpi[id];
    if (!c) return;
    const x = this.posizione(id).x;
    this.tweens.add({ targets: c, x: x + (id === 'liv' ? -18 : 18), duration: 110, yoyo: true, onComplete: () => c.setX(x) });
  }
}

function barra(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, quota: number, colore: number, fondo = 0x2a2230) {
  g.fillStyle(fondo, 1).fillRect(x, y, w, h);
  g.fillStyle(colore, 1).fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, quota))), h);
}

function abbrevia(nome: string) {
  const parti = nome.split(' ');
  const lettera = parti.length > 1 && parti[parti.length - 1].length === 1 ? ' ' + parti[parti.length - 1] : '';
  return parti[0].slice(0, 5) + lettera;
}
