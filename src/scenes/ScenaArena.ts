import Phaser from 'phaser';
import type { FileNemici, KitLiv } from '../core/dati';
import type { Partita } from '../core/partita';
import {
  anteprimaTurni, candidati, creaBattaglia, inizioTurno, isSquarcio, menu, prossimoTurno, scelteRichieste,
  turnoNemico, usaAbilita, type Scelta,
} from '../core/combattimento/battaglia';
import { d20 } from '../core/combattimento/tiro';
import type { Battaglia, Evento, IdAbilita, Nemico } from '../core/combattimento/tipi';
import {
  aggiungiEsperienza, completaNemico, espBattaglia, schedaAlLivello, statistiche, tettiTotali, type DatiCrescita,
} from '../core/crescita';
import { flussoAttivo, linfaDiPartenza, riposa } from '../core/riposo';
import { eventiStoria, type EsitoScontro } from '../core/storia';
import type { Obbligato } from '../core/combattimento/battaglia';
import { ANIMAZIONE, COLORE, COLPO_FORTE, CONTORNO, EFFETTI, PIXEL, PV_BASSI, SCHERMO, TINTA, g, stile, type NomeColore } from '../tema';
import { Avvisi, Barra, Cursore, entra, finestra, testo, vaiA } from '../ui/componenti';

/* =====================================================================================
   Combattimento. Due modi:
   - arena di prova (Fase 1): tasti di prova, scontri uno dopo l'altro;
   - storia: lanciato dalla mappa (init con "storia"), un solo scontro, poi torna alla mappa con l'esito.
   Grafica segnaposto (dal manifest delle risorse), interfaccia dal tema.
   Il tempo dei turni avanza solo quando nessuno deve scegliere (turni a carica stile FFX).
   La partita vive in memoria: si salva solo riposando (R). Game over → ultimo salvataggio.
   ===================================================================================== */

export interface TestiCombattimento {
  abilita: Record<IdAbilita, { nome: string; aiuto: string }>;
  tipi_attacco: Record<string, string>;
  etichette: Record<string, string>;
  esiti: Record<string, string>;
  messaggi: Record<string, string> & { non_disponibile: Record<string, string> };
  fine: Record<string, string>;
  arena: Record<string, string>;
}

const W = SCHERMO.larghezza;
const P = PIXEL.scala;
const LIVELLI = [1, 5, 10, 15]; // scorciatoia dell'arena (tasto L)
const INCONTRI = ['arena_misto', 'arena_base', 'arena_squarcio'];

// disposizione (multipli di 8)
const FILA = { x: g(3), y: g(3), w: W - g(6), h: g(12), slot: g(23), primo: g(22) };
const MSG = { x: g(45), y: g(17), w: W - g(90), h: g(8) };
const BASSO = { y: g(98), h: g(34) };
const PAN_NEMICI = { x: g(3), w: g(70) };
const PAN_COMANDI = { x: g(119), w: g(60) };
const PAN_LIV = { x: g(182), w: W - g(182) - g(3) };
const RIGA_MENU = g(5);

type Stato =
  | { k: 'attesa' }
  | { k: 'menu'; idx: number }
  | { k: 'scelta'; id: IdAbilita; ruoli: ('fonte' | 'bersaglio')[]; passo: number; idx: number; scelta: Scelta }
  | { k: 'fine'; esito: EsitoScontro };

/** Valori mostrati a schermo: seguono gli eventi uno alla volta, così barre e numeri si muovono con le animazioni. */
interface Mostrato { hp: Record<string, number>; ferite: Record<string, number>; durata: Record<string, number>; linfa: number; parata: boolean; scudo: { valore: number; turni: number } | null }

export class ScenaArena extends Phaser.Scene {
  private kit!: KitLiv;
  private nemiciDati!: FileNemici;
  private T!: TestiCombattimento;
  private cr!: DatiCrescita;
  private partita!: Partita;
  private incontro = 0;

  private b!: Battaglia;
  private stato: Stato = { k: 'attesa' };
  private M!: Mostrato;
  private turnoDi = '';

  // grafica
  private campo!: Phaser.GameObjects.Container;
  private corpi: Record<string, Phaser.GameObjects.Image> = {};
  private sopra!: Phaser.GameObjects.Graphics;       // ombre, scudo, parata, selezioni
  private gocce: Record<string, Phaser.GameObjects.Image[]> = {};
  private durate: Record<string, Phaser.GameObjects.Text> = {};
  private barreNemici: Record<string, Barra> = {};
  private righeNemici: Record<string, { nome: Phaser.GameObjects.Text; pv: Phaser.GameObjects.Text; barra: Barra }> = {};
  private filaSlot: { ritratto: Phaser.GameObjects.Image; nome: Phaser.GameObjects.Text }[] = [];
  private filaEvidenza!: Phaser.GameObjects.Graphics;
  private vociMenu: { nome: Phaser.GameObjects.Text; costo: Phaser.GameObjects.Text }[] = [];
  private msg!: Phaser.GameObjects.Text;
  private testoOpzioni!: Phaser.GameObjects.Text;
  private liv!: { titolo: Phaser.GameObjects.Text; pv: Phaser.GameObjects.Text; lf: Phaser.GameObjects.Text; stati: Phaser.GameObjects.Text; barraPv: Barra; barraLf: Barra };
  private cursore!: Cursore;
  private avvisi!: Avvisi;
  private pannelloFine?: Phaser.GameObjects.Container;

  /** Scontro lanciato dalla mappa: null nell'arena di prova. */
  private storia: { incontro: string; obbligato?: Obbligato } | null = null;

  constructor() { super('arena'); }

  init(d: { storia?: { incontro: string; obbligato?: Obbligato } }) { this.storia = d?.storia ?? null; }

  create() {
    this.kit = this.cache.json.get('kit');
    this.nemiciDati = this.cache.json.get('nemici');
    this.T = this.cache.json.get('testi');
    this.cr = this.cache.json.get('crescita');
    this.partita = this.registry.get('partita');
    // la scena può ripartire (ritorno dalla crescita): si ricomincia con la grafica pulita
    this.corpi = {}; this.gocce = {}; this.durate = {}; this.barreNemici = {}; this.righeNemici = {}; this.filaSlot = []; this.vociMenu = [];
    this.pannelloFine = undefined;

    entra(this);
    this.costruisciInterfaccia();
    this.collegaComandi();
    this.nuovaBattaglia();
  }

  private get dati() { return this.partita.dati; }
  private get flusso() { return flussoAttivo(this.kit, this.dati.flag); }

  // ------------------------------------------------------------------ battaglia

  private nuovaBattaglia() {
    this.pannelloFine?.destroy(); this.pannelloFine = undefined;
    this.time.removeAllEvents();
    const scheda = this.dati.liv;
    const stat = statistiche(this.kit, this.cr, scheda);
    const elenco = this.nemiciDati.incontri[this.storia?.incontro ?? INCONTRI[this.incontro]];
    this.b = creaBattaglia(this.kit, elenco.map((chiave) => ({ chiave, dati: completaNemico(this.cr, this.nemiciDati.nemici[chiave], scheda.livello) })), {
      livello_liv: scheda.livello, stat_liv: stat, tetti_liv: tettiTotali(this.cr), dado: d20,
      // PV e Linfa non si azzerano tra uno scontro e l'altro
      hp_iniziale: scheda.hp ?? undefined,
      linfa_iniziale: linfaDiPartenza(this.kit, scheda.linfa, stat.linfa_max),
      progressi: { squarcio: this.dati.squarcio, eccesso_linfa: this.dati.eccesso_linfa },
      // le abilità sbloccabili per evento di storia guardano i flag della partita
      eventi_storia: eventiStoria(this.dati.flag),
      obbligato: this.storia?.obbligato,
    });
    const L = this.b.liv;
    this.M = { hp: Object.fromEntries([L, ...this.b.nemici].map((c) => [c.id, c.hp])),
      ferite: Object.fromEntries(this.b.nemici.map((n) => [n.id, 0])), durata: Object.fromEntries(this.b.nemici.map((n) => [n.id, 0])), linfa: L.linfa, parata: false, scudo: null };
    this.turnoDi = '';
    this.disegnaCampo();
    this.liv.barraPv.imposta(L.hp / L.hp_max, false);
    this.liv.barraLf.imposta(L.linfa / L.linfa_max, false);
    this.messaggio(this.storia ? '' : this.T.arena.titolo);
    this.stato = { k: 'attesa' };
    this.aggiorna();
    this.time.delayedCall(500, () => this.avanza());
  }

  /** Riporta nella partita (in memoria) ciò che la battaglia ha cambiato. Il salvataggio vero avviene solo al riposo. */
  private registra() {
    const s = this.dati.liv;
    s.hp = this.b.liv.hp;
    s.linfa = this.b.liv.linfa;
    this.dati.squarcio = this.b.progressi.squarcio;
    this.dati.eccesso_linfa = this.b.progressi.eccesso_linfa;
  }

  /** Fa scorrere il tempo fino al prossimo turno. */
  private avanza() {
    if (this.b.fine) return this.chiudi();
    const chi = prossimoTurno(this.b);
    if (!chi) return this.chiudi();
    this.turnoDi = chi.id;
    const ev = inizioTurno(this.b, chi);
    this.registra();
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
          this.registra();
          this.riproduci(evN, () => this.avanza());
        });
      }
    });
  }

  private esegui(id: IdAbilita, scelta: Scelta) {
    this.stato = { k: 'attesa' };
    this.cursore.nascondi();
    const ev = usaAbilita(this.b, id, scelta);
    this.registra();
    this.messaggio(this.f('usa', { abilita: this.T.abilita[id].nome }));
    this.aggiorna();
    const attacca = id !== 'parata';
    if (attacca) this.affondo('liv');
    this.time.delayedCall(attacca ? 260 : 0, () => this.riproduci(ev, () => this.avanza()));
  }

  private chiudi() {
    const esito: EsitoScontro = this.b.fine ?? 'sconfitta';
    this.stato = { k: 'fine', esito };
    this.sincronizza();
    this.aggiorna();
    // scontro a esito obbligato: niente game over né esperienza, la storia prosegue
    if (this.b.obbligato) {
      if (this.b.liv.hp <= 0) this.dati.liv.hp = null; // Liv non resta a 0 PV: torna in forze
      this.time.delayedCall(1200, () => this.torna(esito));
      return;
    }
    const F = this.T.fine, righe: { t: string; c: NomeColore }[] = [];
    if (esito === 'vittoria') {
      const esp = espBattaglia(this.cr, this.b);
      const saliti = aggiungiEsperienza(this.cr, this.dati.liv, esp);
      this.registra();
      righe.push({ t: this.f('esperienza', { n: esp }), c: 'testo' });
      if (saliti) righe.push({ t: this.f('livello', { n: this.dati.liv.livello, punti: this.dati.liv.punti_liberi }), c: 'positivo' });
      righe.push({ t: this.storia ? F.continua_storia : F.continua, c: 'testo_spento' });
    } else {
      righe.push({ t: F.ritorno, c: 'testo_spento' });
    }
    this.time.delayedCall(400, () => this.mostraFine(esito === 'vittoria' ? F.vittoria : F.sconfitta, esito === 'vittoria' ? 'oro_antico' : 'pericolo', righe));
  }

  /** Fine di uno scontro della storia: si torna alla mappa, che riprende la scena con l'esito. */
  private torna(esito: EsitoScontro) {
    if (this.data.get('in_uscita')) return;
    this.data.set('in_uscita', true);
    const cam = this.cameras.main;
    cam.fadeOut(ANIMAZIONE.dissolvenza * 2, 0, 0, 0);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.resume('mappa');
      this.scene.wake('interfaccia');
      this.game.events.emit('fine_scontro', esito);
      this.scene.stop();
    });
  }

  /** Game over in uno scontro della storia: si riprende dall'ultimo salvataggio, sulla mappa. */
  private gameOver() {
    this.partita.ricarica();
    this.game.events.removeAllListeners('fine_scontro');
    vaiA(this, 'mappa', { avviso: this.T.fine.ripreso });
  }

  private mostraFine(titolo: string, colore: NomeColore, righe: { t: string; c: NomeColore }[]) {
    // al centro dello schermo, con un velo scuro sul campo dietro
    const cx = W / 2, w = g(84), h = g(12) + righe.length * g(6), x = cx - w / 2, y = g(40);
    const c = this.add.container(0, 0).setDepth(50);
    c.add(this.add.rectangle(0, 0, W, SCHERMO.altezza, TINTA.nero, 0.4).setOrigin(0));
    c.add(finestra(this, x, y, w, h, false));
    c.add(testo(this, cx, y + g(3), titolo, 'grande', colore, 'titoli').setOrigin(0.5, 0));
    righe.forEach((r, i) => c.add(testo(this, cx, y + g(11) + i * g(6), r.t, 'normale', r.c).setOrigin(0.5, 0)));
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: ANIMAZIONE.dissolvenza });
    this.pannelloFine = c;
  }

  /** Dopo la fine: Invio continua (vittoria) o torna all'ultimo salvataggio (sconfitta). */
  private dopoFine() {
    const s = this.stato;
    if (s.k !== 'fine' || !this.pannelloFine) return;
    if (this.storia) { if (s.esito === 'sconfitta') this.gameOver(); else this.torna(s.esito); return; }
    if (s.esito === 'sconfitta') {
      this.partita.ricarica();
      this.nuovaBattaglia();
      this.avvisi.mostra(this.T.fine.ripreso, 'testo');
    } else this.nuovaBattaglia();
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
    const M = this.M, PASSO = ANIMAZIONE.passo_eventi;
    const nome = (id: string) => (id === 'liv' ? 'Liv' : this.b.nemici.find((n) => n.id === id)?.nome ?? id);
    switch (e.t) {
      case 'costo': M.linfa -= e.linfa; return 0;
      case 'tiro':
        if (e.esito === 'mancato') { this.numero(e.a, this.T.esiti.mancato, 'testo_spento'); return PASSO; }
        if (e.esito === 'critico') {
          this.numero(e.a, this.T.esiti.critico, 'linfa_luce', -g(6), true);
          if (EFFETTI.lampo_critico.attivo) this.cameras.main.flash(EFFETTI.lampo_critico.durata, 232, 165, 75);
          return 200;
        }
        return 0;
      case 'danno': {
        M.hp[e.a] = Math.max(0, M.hp[e.a] - e.valore);
        if (e.assorbito_scudo && M.scudo) M.scudo = { ...M.scudo, valore: M.scudo.valore - e.assorbito_scudo };
        if (e.assorbito_scudo) this.numero(e.a, `${this.T.etichette.scudo} −${e.assorbito_scudo}`, 'vuoto_luce', -g(6));
        if (e.valore > 0 || !e.assorbito_scudo) this.numero(e.a, String(e.valore), e.critico ? 'linfa_luce' : 'testo', 0, e.critico);
        this.scuoti(e.a);
        const max = e.a === 'liv' ? this.b.liv.hp_max : this.b.nemici.find((n) => n.id === e.a)?.hp_max ?? 1;
        if (e.critico || e.valore >= max * COLPO_FORTE) this.impatto();
        return PASSO;
      }
      case 'ferita':
        M.ferite[e.a] = e.totale; M.durata[e.a] = e.durata;
        return 200;
      case 'consuma_ferite': M.ferite[e.a] = 0; M.durata[e.a] = 0; this.lampo(e.a, TINTA.linfa); return 200;
      case 'ferite_chiuse': M.ferite[e.a] = 0; M.durata[e.a] = 0; this.messaggio(this.f('ferite_chiuse', { chi: nome(e.a) })); return PASSO;
      case 'linfa':
        M.linfa = Math.min(this.b.liv.linfa_max, M.linfa + e.entrata);
        this.numero('liv', `+${e.valore} ${this.T.etichette.linfa}`, 'linfa_luce');
        this.messaggio(this.f('linfa', { n: e.valore }));
        return PASSO;
      case 'cura':
        M.hp.liv += e.valore;
        if (e.valore) this.numero('liv', `+${e.valore} ${this.T.etichette.pv}`, 'positivo', -g(6));
        return e.valore ? PASSO : 0;
      case 'parata': M.parata = true; this.messaggio(this.T.messaggi.parata); this.lampo('liv', TINTA.testo); return PASSO;
      case 'fine_parata': M.parata = false; return 0;
      case 'scudo': M.scudo = { valore: e.valore, turni: e.turni }; this.messaggio(this.f('scudo', { n: e.valore })); this.lampo('liv', TINTA.linfa_luce); return PASSO;
      case 'scudo_rotto': M.scudo = null; this.messaggio(this.T.messaggi.scudo_rotto); return PASSO;
      case 'scudo_scaduto': M.scudo = null; this.messaggio(this.T.messaggi.scudo_scaduto); return PASSO;
      case 'sanguina':
        M.hp[e.a] = Math.max(0, M.hp[e.a] - e.valore);
        M.durata[e.a] = Math.max(0, M.durata[e.a] - 1);
        this.messaggio(this.f('sanguina', { chi: nome(e.a), n: e.valore }));
        this.numero(e.a, String(e.valore), 'linfa_luce');
        this.lampo(e.a, TINTA.linfa);
        return PASSO + 100;
      case 'attacco':
        this.messaggio(this.f('attacco', { chi: nome(e.da), abilita: e.nome, tipo: this.T.tipi_attacco[e.tipo] }));
        this.affondo(e.da);
        return 300;
      case 'contrattacco': this.messaggio(this.T.messaggi.contrattacco); this.affondo('liv'); return 260;
      case 'sconfitto':
        if (e.chi === 'liv') { this.messaggio(this.T.messaggi.sconfitta_liv); this.tweens.add({ targets: this.corpi.liv, alpha: 0.3, duration: 400 }); return PASSO; }
        M.ferite[e.chi] = 0;
        this.messaggio(this.f('sconfitto', { chi: nome(e.chi) }));
        this.tweens.add({ targets: this.corpi[e.chi], alpha: 0, y: '+=24', duration: 400 });
        return PASSO;
      case 'squarcio': this.avvisoSquarci(); return 0; // nessun numero: solo l'avviso
    }
  }

  /** Allinea i valori mostrati allo stato vero (rete di sicurezza a fine sequenza). */
  private sincronizza() {
    const L = this.b.liv;
    for (const c of [L, ...this.b.nemici]) this.M.hp[c.id] = c.hp;
    for (const n of this.b.nemici) { this.M.ferite[n.id] = n.ferite; this.M.durata[n.id] = n.ferite_durata; }
    Object.assign(this.M, { linfa: L.linfa, parata: L.parata, scudo: L.scudo ? { ...L.scudo } : null });
  }

  // ------------------------------------------------------------------ comandi

  private collegaComandi() {
    const k = this.input.keyboard!;
    const su = () => this.muovi(-1), giu = () => this.muovi(1);
    k.on('keydown-UP', su); k.on('keydown-LEFT', su);
    k.on('keydown-DOWN', giu); k.on('keydown-RIGHT', giu);
    for (const t of ['ENTER', 'Z', 'SPACE']) k.on('keydown-' + t, () => (this.stato.k === 'fine' ? this.dopoFine() : this.conferma()));
    for (const t of ['ESC', 'X', 'BACKSPACE']) k.on('keydown-' + t, () => this.indietro());
    if (this.storia) return; // in uno scontro della storia non ci sono tasti di prova
    k.on('keydown-M', () => vaiA(this, 'mappa'));
    k.on('keydown-N', () => this.nuovaBattaglia());
    k.on('keydown-E', () => { this.incontro = (this.incontro + 1) % INCONTRI.length; this.nuovaBattaglia(); });
    k.on('keydown-L', () => {
      // scorciatoia di prova: Liv passa al livello successivo della lista, con tutti i punti da spendere
      const ora = this.dati.liv.livello;
      this.dati.liv = schedaAlLivello(this.cr, LIVELLI.find((l) => l > ora) ?? 1);
      this.nuovaBattaglia();
    });
    k.on('keydown-S', () => { if (this.stato.k !== 'attesa') vaiA(this, 'crescita', { ritorno: 'arena' }); });
    k.on('keydown-F', () => {
      // flag di storia: decide se il riposo ricarica anche la Linfa
      this.dati.flag.flusso_oblio_attivo = !this.flusso;
      this.aggiorna();
    });
    k.on('keydown-R', () => {
      if (this.stato.k === 'attesa') return;
      // riposo di prova (nel gioco: punti di salvataggio, casa lunga, locande): è anche il punto di salvataggio
      const L = this.b.liv;
      const r = { hp: L.hp, hp_max: L.hp_max, linfa: L.linfa, linfa_max: L.linfa_max };
      riposa(r, this.flusso);
      this.dati.liv.hp = r.hp;
      this.dati.liv.linfa = r.linfa;
      const salvato = this.partita.salva();
      this.nuovaBattaglia();
      this.avvisi.mostra(this.T.messaggi[salvato ? 'riposo' : 'riposo_non_salvato'], salvato ? 'positivo' : 'pericolo');
    });
  }

  private voci() { return menu(this.b); }
  private primaVoceUsabile() { return Math.max(0, this.voci().findIndex((v) => v.ok)); }

  private muovi(d: number) {
    const s = this.stato;
    if (s.k === 'menu') { const n = this.voci().length; s.idx = (s.idx + d + n) % n; this.aiutoMenu(); }
    else if (s.k === 'scelta') { const n = this.opzioni(s).length; s.idx = (s.idx + d + n) % n; }
    this.aggiorna();
  }

  private opzioni(s: Extract<Stato, { k: 'scelta' }>) { return candidati(this.b, s.id, s.ruoli[s.passo]); }

  private conferma(idx?: number) {
    const s = this.stato;
    if (s.k === 'menu') {
      if (idx !== undefined) s.idx = idx;
      const v = this.voci()[s.idx];
      if (!v.ok) { this.avvisi.mostra(this.T.messaggi.non_disponibile[v.motivo]); this.scuotiVoce(s.idx); return; }
      this.cursore.conferma();
      const ruoli = scelteRichieste(v.id);
      if (!ruoli.length) return this.esegui(v.id, {});
      this.stato = { k: 'scelta', id: v.id, ruoli, passo: 0, idx: 0, scelta: {} };
      this.chiediScelta();
    } else if (s.k === 'scelta') {
      if (idx !== undefined) s.idx = idx;
      const n = this.opzioni(s)[s.idx];
      if (!n) return;
      this.cursore.conferma();
      s.scelta[s.ruoli[s.passo]] = n.id;
      if (s.passo + 1 < s.ruoli.length) { s.passo += 1; s.idx = 0; this.chiediScelta(); }
      else return this.esegui(s.id, s.scelta);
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
    if (s.passo > 0) { s.passo -= 1; s.idx = 0; delete s.scelta.fonte; this.chiediScelta(); }
    else { this.stato = { k: 'menu', idx: this.voci().findIndex((v) => v.id === s.id) }; this.aiutoMenu(); }
    this.aggiorna();
  }

  private aiutoMenu() {
    const s = this.stato;
    if (s.k !== 'menu') return;
    this.messaggio(this.T.abilita[this.voci()[s.idx].id].aiuto);
  }

  // ------------------------------------------------------------------ interfaccia

  private costruisciInterfaccia() {
    this.campo = this.add.container(0, 0);
    this.sopra = this.add.graphics().setDepth(5);

    // fila dei turni
    finestra(this, FILA.x, FILA.y, FILA.w, FILA.h);
    testo(this, FILA.x + g(3), FILA.y + FILA.h / 2, this.T.etichette.turni, 'piccolo', 'testo_spento', 'titoli').setOrigin(0, 0.5);
    this.filaEvidenza = this.add.graphics();
    for (let i = 0; i < 9; i++) {
      const x = FILA.x + FILA.primo + i * FILA.slot, cy = FILA.y + FILA.h / 2;
      const ritratto = this.add.image(x + g(3), cy, 'ritratto_liv').setScale(P);
      const nome = testo(this, x + g(7), cy, '', 'piccolo').setOrigin(0, 0.5);
      this.filaSlot.push({ ritratto, nome });
    }

    // messaggi e opzioni dell'arena
    finestra(this, MSG.x, MSG.y, MSG.w, MSG.h);
    this.msg = testo(this, W / 2, MSG.y + MSG.h / 2, '', 'normale').setOrigin(0.5);
    this.testoOpzioni = testo(this, W - g(3), MSG.y + MSG.h + g(2), '', 'piccolo', 'testo_spento').setOrigin(1, 0);

    // pannelli in basso
    finestra(this, PAN_NEMICI.x, BASSO.y, PAN_NEMICI.w, BASSO.h);
    finestra(this, PAN_COMANDI.x, BASSO.y, PAN_COMANDI.w, BASSO.h);
    finestra(this, PAN_LIV.x, BASSO.y, PAN_LIV.w, BASSO.h);

    for (let i = 0; i < 6; i++) {
      const y = BASSO.y + g(2) + i * RIGA_MENU;
      const nome = testo(this, PAN_COMANDI.x + g(7), y, '', 'normale').setInteractive({ useHandCursor: true });
      const costo = testo(this, PAN_COMANDI.x + PAN_COMANDI.w - g(4), y, '', 'normale', 'linfa_luce').setOrigin(1, 0);
      nome.on('pointerdown', () => { if (this.stato.k === 'menu' && i < this.voci().length) this.conferma(i); });
      nome.on('pointerover', () => { if (this.stato.k === 'menu' && i < this.voci().length && this.stato.idx !== i) { this.stato.idx = i; this.aiutoMenu(); this.aggiorna(); } });
      this.vociMenu.push({ nome, costo });
    }

    const lx = PAN_LIV.x + g(4), lw = PAN_LIV.w - g(8), ly = BASSO.y + g(2);
    const colorePv = (q: number) => (q < PV_BASSI ? TINTA.pericolo : TINTA.positivo);
    this.liv = {
      titolo: testo(this, lx, ly, '', 'normale', 'oro_antico', 'titoli'),
      pv: testo(this, lx, ly + g(6), '', 'normale'),
      barraPv: new Barra(this, lx, ly + g(11), lw, g(1) + 4, colorePv),
      lf: testo(this, lx, ly + g(14), '', 'normale'),
      barraLf: new Barra(this, lx, ly + g(19), lw, g(1) + 4, () => TINTA.linfa, true),
      stati: testo(this, lx, ly + g(23), '', 'piccolo', 'vuoto_luce'),
    };

    this.cursore = new Cursore(this);
    this.avvisi = new Avvisi(this, PAN_COMANDI.x + PAN_COMANDI.w / 2, BASSO.y - g(4));
  }

  /** Posizione dei piedi sul campo: nemici a sinistra, Liv a destra rivolta verso sinistra. */
  private posizione(id: string): { x: number; y: number } {
    if (id === 'liv') return { x: g(180), y: g(86) };
    const i = this.b.nemici.findIndex((n) => n.id === id);
    const n = this.b.nemici.length;
    const sch = n === 1 ? [[g(75), g(82)]] : n === 2 ? [[g(55), g(70)], [g(90), g(90)]] : [[g(45), g(62)], [g(90), g(76)], [g(62), g(93)]];
    const [x, y] = sch[i % sch.length];
    return { x, y };
  }

  private spriteDi(n: Nemico) { return this.nemiciDati.nemici[n.chiave]?.sprite ?? 'nemico_base'; }
  private ritrattoDi(id: string) {
    if (id === 'liv') return 'ritratto_liv';
    const n = this.b.nemici.find((x) => x.id === id);
    return (n && this.nemiciDati.nemici[n.chiave]?.ritratto) ?? 'ritratto_base';
  }

  private disegnaCampo() {
    this.campo.removeAll(true);
    for (const l of Object.values(this.gocce)) l.forEach((o) => o.destroy());
    for (const t of Object.values(this.durate)) t.destroy();
    for (const b of Object.values(this.barreNemici)) b.destroy();
    for (const r of Object.values(this.righeNemici)) { r.nome.destroy(); r.pv.destroy(); r.barra.destroy(); }
    this.corpi = {}; this.gocce = {}; this.durate = {}; this.barreNemici = {}; this.righeNemici = {};

    this.b.nemici.forEach((n, i) => {
      const p = this.posizione(n.id);
      const img = this.add.image(p.x, p.y, this.spriteDi(n)).setOrigin(0.5, 1).setScale(P);
      img.setInteractive({ useHandCursor: true });
      img.on('pointerdown', () => {
        const s = this.stato;
        if (s.k !== 'scelta') return;
        const j = this.opzioni(s).findIndex((o) => o.id === n.id);
        if (j >= 0) this.conferma(j);
      });
      this.corpi[n.id] = img;
      this.campo.add(img);
      // Ferite: gocce rosso dorate, una per carica
      const fm = isSquarcio(n) ? this.kit.stati.ferita.cariche_max_squarcio : this.kit.stati.ferita.cariche_max;
      const top = p.y - img.displayHeight;
      this.gocce[n.id] = Array.from({ length: fm }, (_, k) =>
        this.add.image(p.x - ((fm - 1) * g(3)) / 2 + k * g(3), top - g(4), 'goccia_vuota').setScale(P).setDepth(6));
      // turni che restano prima che le Ferite si chiudano
      this.durate[n.id] = testo(this, p.x + ((fm - 1) * g(3)) / 2 + g(3), top - g(4), '', 'piccolo', 'linfa_luce').setOrigin(0, 0.5).setDepth(6);
      this.barreNemici[n.id] = new Barra(this, p.x - g(10), top - g(1) - 4, g(20), g(1), (q) => (q < PV_BASSI ? TINTA.pericolo : TINTA.positivo), false, 1).setDepth(6);
      // riga nel pannello dei nemici
      const y = BASSO.y + g(2) + i * g(10);
      this.righeNemici[n.id] = {
        nome: testo(this, PAN_NEMICI.x + g(4), y, n.nome, 'normale', isSquarcio(n) ? 'vuoto_luce' : 'testo'),
        pv: testo(this, PAN_NEMICI.x + PAN_NEMICI.w - g(4), y, '', 'normale').setOrigin(1, 0),
        barra: new Barra(this, PAN_NEMICI.x + g(4), y + g(5) + 4, PAN_NEMICI.w - g(8), g(1), (q) => (q < PV_BASSI ? TINTA.pericolo : TINTA.positivo)),
      };
    });
    const p = this.posizione('liv');
    this.corpi.liv = this.add.image(p.x, p.y, 'liv_battaglia').setOrigin(0.5, 1).setScale(P);
    this.campo.add(this.corpi.liv);
  }

  private aggiorna() {
    const b = this.b, L = b.liv, M = this.M, E = this.T.etichette;

    // fila dei turni (chi agisce ora, poi i prossimi)
    const prossimi = this.stato.k === 'fine' ? [] : [this.turnoDi, ...anteprimaTurni(b, 9)].filter(Boolean);
    this.filaEvidenza.clear();
    this.filaSlot.forEach((s, i) => {
      const id = prossimi[i];
      s.ritratto.setVisible(!!id); s.nome.setVisible(!!id);
      if (!id) return;
      const n = b.nemici.find((x) => x.id === id);
      s.ritratto.setTexture(this.ritrattoDi(id));
      s.nome.setText(id === 'liv' ? 'Liv' : abbrevia(n?.nome ?? id)).setColor(COLORE[id === 'liv' ? 'linfa_luce' : n && isSquarcio(n) ? 'vuoto_luce' : 'testo']);
      if (i === 0 && this.turnoDi) {
        const x = FILA.x + FILA.primo - g(1);
        this.filaEvidenza.fillStyle(TINTA.oro_antico, 0.16).fillRoundedRect(x, FILA.y + g(2), FILA.slot - g(1), FILA.h - g(4), 6);
        this.filaEvidenza.lineStyle(1, TINTA.oro_antico, 0.8).strokeRoundedRect(x, FILA.y + g(2), FILA.slot - g(1), FILA.h - g(4), 6);
      }
    });

    // campo: ombre, gocce delle Ferite, barre sopra i nemici, scudo e parata
    const G = this.sopra;
    G.clear();
    for (const c of [L, ...b.nemici]) {
      const img = this.corpi[c.id], p = this.posizione(c.id);
      if (!img || (c.id !== 'liv' && M.hp[c.id] <= 0)) continue;
      G.fillStyle(TINTA.nero, 0.35).fillEllipse(p.x, p.y, img.displayWidth * 0.9, g(3));
    }
    for (const n of b.nemici) {
      const vivo = M.hp[n.id] > 0;
      this.gocce[n.id].forEach((o, k) => o.setVisible(vivo).setTexture(k < M.ferite[n.id] ? 'goccia_ferita' : 'goccia_vuota'));
      this.durate[n.id].setText(vivo && M.ferite[n.id] > 0 ? String(M.durata[n.id]) : '');
      this.barreNemici[n.id].setVisible(vivo).imposta(M.hp[n.id] / n.hp_max);
      const r = this.righeNemici[n.id];
      r.nome.setColor(COLORE[vivo ? (isSquarcio(n) ? 'vuoto_luce' : 'testo') : 'testo_spento']);
      r.pv.setText(vivo ? String(M.hp[n.id]) : '—').setColor(COLORE[vivo ? 'testo' : 'testo_spento']);
      r.barra.setVisible(vivo).imposta(M.hp[n.id] / n.hp_max);
    }
    const pl = this.posizione('liv'), lh = this.corpi.liv.displayHeight;
    if (M.scudo) G.lineStyle(3, TINTA.linfa_luce, 0.7).strokeEllipse(pl.x, pl.y - lh / 2, g(28), lh + g(6));
    if (M.parata) G.lineStyle(4, TINTA.oro_antico, 0.9).lineBetween(pl.x - g(10), pl.y - lh, pl.x - g(10), pl.y);

    // menu comandi
    const voci = menu(b);
    const sceglie = this.stato.k === 'menu' || this.stato.k === 'scelta';
    this.vociMenu.forEach((t, i) => {
      const v = voci[i];
      t.nome.setVisible(!!v); t.costo.setVisible(!!v);
      if (!v) return;
      t.nome.setText(this.T.abilita[v.id].nome).setColor(COLORE[sceglie && v.ok ? 'testo' : 'testo_spento']);
      t.costo.setText(v.costo ? String(v.costo) : '').setColor(COLORE[v.ok ? 'linfa_luce' : 'testo_spento']);
    });

    // Liv
    this.liv.titolo.setText(`Liv   ${E.livello} ${L.livello}`);
    this.liv.pv.setText(`${E.pv}   ${M.hp.liv} / ${L.hp_max}`).setColor(COLORE[M.hp.liv / L.hp_max < PV_BASSI ? 'pericolo' : 'testo']);
    this.liv.barraPv.imposta(M.hp.liv / L.hp_max);
    this.liv.lf.setText(`${E.linfa}   ${M.linfa} / ${L.linfa_max}`);
    this.liv.barraLf.imposta(M.linfa / L.linfa_max);
    this.liv.stati.setText([M.parata ? E.parata : '', M.scudo ? `${E.scudo} ${M.scudo.valore} (${M.scudo.turni})` : ''].filter(Boolean).join('   '));

    if (!this.storia) this.testoOpzioni.setText(this.f('comandi', { livello: this.dati.liv.livello, flusso: this.flusso ? this.T.arena.si : this.T.arena.no }, this.T.arena));

    // cursore
    const s = this.stato;
    if (s.k === 'menu') {
      const v = this.vociMenu[s.idx].nome;
      this.cursore.vaiA(PAN_COMANDI.x + g(5), v.y + v.height / 2);
    } else if (s.k === 'scelta') {
      const n = this.opzioni(s)[s.idx];
      const iv = voci.findIndex((v) => v.id === s.id);
      if (iv >= 0) this.vociMenu[iv].nome.setColor(COLORE.linfa_luce);
      if (n) {
        const p = this.posizione(n.id), img = this.corpi[n.id];
        this.cursore.vaiA(p.x - img.displayWidth / 2 - g(2), p.y - img.displayHeight / 2);
      }
      if (s.scelta.fonte) { const pf = this.posizione(s.scelta.fonte); G.lineStyle(3, TINTA.linfa, 1).strokeEllipse(pf.x, pf.y, g(24), g(5)); }
    } else this.cursore.nascondi();
  }

  // ------------------------------------------------------------------ piccoli effetti

  private messaggio(t: string) {
    if (this.msg.text === t) return;
    this.msg.setText(t).setAlpha(0.3);
    this.tweens.add({ targets: this.msg, alpha: 1, duration: 150 });
  }

  private f(chiave: string, v: Record<string, string | number>, fonte: Record<string, unknown> = this.T.messaggi) {
    return String(fonte[chiave] ?? chiave).replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
  }

  /** Numeri e scritte sui bersagli: piccolo rimbalzo, poi svaniscono. */
  private numero(id: string, t: string, colore: NomeColore, dy = 0, forte = false) {
    const img = this.corpi[id], p = this.posizione(id);
    const y = p.y - (img?.displayHeight ?? g(24)) / 2 + dy;
    const o = this.add.text(p.x, y, t, { ...stile('grande', colore, 'numeri'), ...CONTORNO }).setOrigin(0.5).setDepth(20);
    if (forte) o.setShadow(0, 0, COLORE.linfa_luce, 16, true, true);
    o.setScale(forte ? 1.3 : 1);
    this.tweens.add({ targets: o, y: y - g(5), duration: ANIMAZIONE.numero_salita, ease: 'Back.easeOut' });
    this.tweens.add({ targets: o, alpha: 0, y: y - g(8), delay: ANIMAZIONE.numero_durata - 300, duration: 300, onComplete: () => o.destroy() });
  }

  /** Colpo forte: scuotimento dello schermo e brevissima pausa all'impatto. */
  private impatto() {
    const S = EFFETTI.scuotimento, I = EFFETTI.pausa_impatto;
    if (S.attivo) this.cameras.main.shake(S.durata, S.intensita);
    if (I.attivo) { this.tweens.pauseAll(); window.setTimeout(() => this.tweens.resumeAll(), I.durata); }
  }

  private scuoti(id: string) {
    const c = this.corpi[id];
    if (!c) return;
    const x = this.posizione(id).x;
    this.tweens.add({ targets: c, x: x + g(1), duration: 40, yoyo: true, repeat: 3, onComplete: () => c.setX(x) });
  }

  private scuotiVoce(i: number) {
    const t = this.vociMenu[i].nome, x = PAN_COMANDI.x + g(7);
    this.tweens.add({ targets: t, x: x + 6, duration: 40, yoyo: true, repeat: 2, onComplete: () => t.setX(x) });
  }

  private lampo(id: string, colore: number) {
    const img = this.corpi[id];
    if (!img) return;
    img.setTintFill(colore);
    this.time.delayedCall(90, () => img.clearTint());
  }

  /** Scatto in avanti: Liv verso sinistra, i nemici verso destra. */
  private affondo(id: string) {
    const c = this.corpi[id];
    if (!c) return;
    const x = this.posizione(id).x;
    this.tweens.add({ targets: c, x: x + (id === 'liv' ? -g(9) : g(9)), duration: 110, yoyo: true, ease: 'Sine.easeOut', onComplete: () => c.setX(x) });
  }

  /** Lo squarcio è salito: nessun numero, solo una scritta rossa che svanisce in 5 secondi. */
  private avvisoSquarci() {
    const t = testo(this, W / 2, g(50), this.T.messaggi.squarci_aumentano, 'grande', 'pericolo', 'titoli').setOrigin(0.5).setDepth(45);
    t.setStroke(COLORE.nero, 6).setShadow(0, 0, COLORE.linfa, 18, true, true);
    this.tweens.add({ targets: t, alpha: { from: 1, to: 0 }, duration: ANIMAZIONE.avviso_squarci, ease: 'Sine.easeIn', onComplete: () => t.destroy() });
  }
}

/** Nome breve per la fila dei turni: prima parola, più la lettera che distingue i nemici uguali. */
function abbrevia(nome: string) {
  const parti = nome.split(' ');
  const lettera = parti.length > 1 && parti[parti.length - 1].length === 1 ? ' ' + parti[parti.length - 1] : '';
  return parti[0] + lettera;
}
