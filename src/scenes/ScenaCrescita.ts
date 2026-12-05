import Phaser from 'phaser';
import type { KitLiv } from '../core/dati';
import type { Partita } from '../core/partita';
import {
  confermaBozza, costoBozza, espPerLivello, puoAggiungere, rialloca, statistiche, type Bozza, type DatiCrescita,
} from '../core/crescita';
import { COLORE, SCHERMO, TINTA, g, type NomeColore } from '../tema';
import { Avvisi, Cursore, entra, finestra, testo, vaiA } from '../ui/componenti';

/* =====================================================================================
   Schermata della crescita: il giocatore distribuisce i punti statistica.
   Gli acquisti restano in bozza (con anteprima dei valori) finché non conferma.
   Le modifiche vanno nella partita in memoria; si salvano al prossimo punto di salvataggio.
   ===================================================================================== */

interface TestiCrescita {
  titolo: string; riga_stato: string; livello_max: string; tetto: string; aiuto: string; aiuto_prova: string;
  no_punti: string; no_tetto: string; confermato: string; niente: string; annullato: string; riallocato: string; esci_bozza: string;
  colonne: Record<string, string>; effetti: Record<string, string>;
}

const W = SCHERMO.larghezza;
const FIN = { x: g(24), y: g(20), w: W - g(48), h: g(70) };
const RIGA = g(8);
const Y0 = FIN.y + g(12);
const COL = { attributo: FIN.x + g(8), effetto: FIN.x + g(40), costo: FIN.x + g(82), valore: FIN.x + g(90), anteprima: FIN.x + g(103), tetto: FIN.x + g(122), bozza: FIN.x + g(158), meno: FIN.x + g(170), piu: FIN.x + g(178) };

interface Riga { nome: Phaser.GameObjects.Text; effetto: Phaser.GameObjects.Text; costo: Phaser.GameObjects.Text; valore: Phaser.GameObjects.Text; anteprima: Phaser.GameObjects.Text; tetto: Phaser.GameObjects.Text; bozza: Phaser.GameObjects.Text }

export class ScenaCrescita extends Phaser.Scene {
  private kit!: KitLiv;
  private cr!: DatiCrescita;
  private T!: TestiCrescita;
  private partita!: Partita;
  private bozza: Bozza = {};
  private idx = 0;
  private avvisoUscita = false;
  private ritorno = 'arena';

  private evidenza!: Phaser.GameObjects.Graphics;
  private righe: Riga[] = [];
  private stato!: Phaser.GameObjects.Text;
  private cursore!: Cursore;
  private avvisi!: Avvisi;

  constructor() { super('crescita'); }

  init(d: { ritorno?: string }) { this.ritorno = d?.ritorno ?? 'arena'; this.bozza = {}; this.idx = 0; this.avvisoUscita = false; this.righe = []; }

  private get ids() { return Object.keys(this.cr.attributi); }
  private get scheda() { return this.partita.dati.liv; }

  create() {
    this.kit = this.cache.json.get('kit');
    this.cr = this.cache.json.get('crescita');
    this.T = this.cache.json.get('testi').crescita;
    this.partita = this.registry.get('partita');
    entra(this);

    testo(this, W / 2, g(5), this.T.titolo, 'grande', 'oro_antico', 'titoli').setOrigin(0.5, 0);
    this.stato = testo(this, W / 2, g(13), '', 'normale').setOrigin(0.5, 0);

    finestra(this, FIN.x, FIN.y, FIN.w, FIN.h);
    this.evidenza = this.add.graphics();
    const C = this.T.colonne, yh = FIN.y + g(4);
    testo(this, COL.attributo, yh, C.attributo, 'piccolo', 'testo_spento', 'titoli');
    testo(this, COL.effetto, yh, C.effetto, 'piccolo', 'testo_spento', 'titoli');
    testo(this, COL.costo, yh, C.costo, 'piccolo', 'testo_spento', 'titoli').setOrigin(1, 0);
    testo(this, COL.valore, yh, C.valore, 'piccolo', 'testo_spento', 'titoli');
    this.add.graphics().lineStyle(1, TINTA.bronzo_scuro, 1).lineBetween(FIN.x + g(4), yh + g(5), FIN.x + FIN.w - g(4), yh + g(5));

    this.ids.forEach((id, i) => {
      const y = Y0 + i * RIGA;
      const t = (x: number, colore: NomeColore = 'testo') => testo(this, x, y, '', 'normale', colore);
      const riga: Riga = {
        nome: t(COL.attributo), effetto: t(COL.effetto), costo: t(COL.costo).setOrigin(1, 0), valore: t(COL.valore),
        anteprima: t(COL.anteprima, 'positivo'), tetto: t(COL.tetto, 'testo_spento'), bozza: t(COL.bozza, 'positivo'),
      };
      riga.nome.setText(this.cr.attributi[id].nome);
      // tutta la riga si sceglie col mouse
      const zona = this.add.zone(FIN.x + g(4), y - g(2), COL.bozza - FIN.x, RIGA).setOrigin(0).setInteractive({ useHandCursor: true });
      zona.on('pointerover', () => { if (this.idx !== i) { this.idx = i; this.disegna(); } });
      const meno = testo(this, COL.meno, y, '−', 'normale', 'oro_antico', 'titoli').setInteractive({ useHandCursor: true });
      const piu = testo(this, COL.piu, y, '+', 'normale', 'oro_antico', 'titoli').setInteractive({ useHandCursor: true });
      meno.on('pointerdown', () => { this.idx = i; this.togli(); });
      piu.on('pointerdown', () => { this.idx = i; this.aggiungi(); });
      this.righe.push(riga);
    });

    this.avvisi = new Avvisi(this, W / 2, FIN.y + FIN.h + g(5));
    testo(this, W / 2, FIN.y + FIN.h + g(10), this.T.aiuto, 'piccolo', 'testo_spento').setOrigin(0.5, 0);
    testo(this, W / 2, FIN.y + FIN.h + g(15), this.T.aiuto_prova, 'piccolo', 'testo_spento').setOrigin(0.5, 0);
    this.cursore = new Cursore(this);

    const k = this.input.keyboard!;
    k.on('keydown-UP', () => { this.idx = (this.idx + this.ids.length - 1) % this.ids.length; this.disegna(); });
    k.on('keydown-DOWN', () => { this.idx = (this.idx + 1) % this.ids.length; this.disegna(); });
    k.on('keydown-RIGHT', () => this.aggiungi());
    k.on('keydown-LEFT', () => this.togli());
    k.on('keydown-PLUS', () => this.aggiungi());
    k.on('keydown-MINUS', () => this.togli());
    k.on('keydown-ENTER', () => this.conferma());
    k.on('keydown-Z', () => this.conferma());
    k.on('keydown-ESC', () => this.esci());
    k.on('keydown-X', () => this.esci());
    k.on('keydown-R', () => this.riallocaProva());
    this.disegna();
  }

  private aggiungi() {
    const id = this.ids[this.idx];
    const p = puoAggiungere(this.kit, this.cr, this.scheda, this.bozza, id);
    if (!p.ok) { this.avvisi.mostra(p.motivo === 'punti' ? this.T.no_punti : this.T.no_tetto); this.scuotiRiga(); return; }
    this.bozza[id] = (this.bozza[id] ?? 0) + 1;
    this.avvisoUscita = false;
    this.disegna();
    this.pulsa(this.righe[this.idx].anteprima);
  }

  private togli() {
    const id = this.ids[this.idx];
    if (!this.bozza[id]) { this.scuotiRiga(); return; } // si tolgono solo i punti in bozza: quelli confermati li restituisce la riallocazione
    this.bozza[id] -= 1;
    if (!this.bozza[id]) delete this.bozza[id];
    this.avvisoUscita = false;
    this.disegna();
  }

  private conferma() {
    if (!costoBozza(this.cr, this.bozza)) { this.avvisi.mostra(this.T.niente, 'testo_spento'); return; }
    confermaBozza(this.kit, this.cr, this.scheda, this.bozza);
    this.bozza = {};
    this.avvisi.mostra(this.T.confermato, 'positivo');
    this.cursore.conferma();
    this.disegna();
  }

  private esci() {
    if (costoBozza(this.cr, this.bozza) && !this.avvisoUscita) { this.avvisoUscita = true; this.avvisi.mostra(this.T.esci_bozza, 'linfa_luce'); return; }
    vaiA(this, this.ritorno);
  }

  private riallocaProva() {
    this.bozza = {};
    const n = rialloca(this.cr, this.scheda);
    this.avvisi.mostra(this.f(this.T.riallocato, { n }), 'positivo');
    this.disegna();
  }

  private f(s: string, v: Record<string, string | number>) { return s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? '')); }

  private pulsa(o: Phaser.GameObjects.Text) {
    this.tweens.add({ targets: o, scale: { from: 1.15, to: 1 }, duration: 160, ease: 'Back.easeOut' });
  }

  private scuotiRiga() {
    const r = this.righe[this.idx];
    for (const o of [r.nome, r.valore]) {
      const x = o.x;
      this.tweens.add({ targets: o, x: x + 6, duration: 40, yoyo: true, repeat: 2, onComplete: () => o.setX(x) });
    }
  }

  private disegna() {
    const s = this.scheda, cr = this.cr, T = this.T;
    const ora = statistiche(this.kit, cr, s);
    const dopo = statistiche(this.kit, cr, s, this.bozza);
    const spesa = costoBozza(cr, this.bozza);
    const punti = spesa ? `${s.punti_liberi - spesa}  (−${spesa})` : String(s.punti_liberi);
    this.stato.setText(s.livello >= cr.livello_max
      ? this.f(T.livello_max, { livello: s.livello, punti })
      : this.f(T.riga_stato, { livello: s.livello, esp: s.esperienza, serve: espPerLivello(cr, s.livello), punti }));

    const yi = Y0 + this.idx * RIGA - g(2);
    this.evidenza.clear();
    this.evidenza.fillStyle(TINTA.oro_antico, 0.12).fillRoundedRect(FIN.x + g(4), yi, FIN.w - g(8), RIGA, 6);
    this.cursore.vaiA(FIN.x + g(6), yi + RIGA / 2);

    this.ids.forEach((id, i) => {
      const a = cr.attributi[id], r = this.righe[i];
      const n = this.bozza[id] ?? 0;
      const alTetto = a.tetto != null && dopo[a.stat] >= a.tetto;
      r.nome.setColor(COLORE[i === this.idx ? 'linfa_luce' : 'testo']);
      r.effetto.setText(`+${a.per_acquisto} ${T.effetti[a.stat]}`);
      r.costo.setText(String(a.costo));
      r.valore.setText(String(ora[a.stat])).setColor(COLORE[alTetto && !n ? 'testo_spento' : 'testo']);
      r.anteprima.setText(n ? `→  ${dopo[a.stat]}` : '');
      r.tetto.setText(a.tetto != null ? this.f(T.tetto, { n: a.tetto }) : '').setColor(COLORE[alTetto ? 'testo_spento' : 'bronzo_scuro']);
      r.bozza.setText(n ? `+${n}` : '');
    });
  }
}
