import Phaser from 'phaser';
import type { KitLiv } from '../core/dati';
import { archivioBrowser } from '../core/archivio';
import { Salvataggi, type DatiSalvataggio } from '../core/salvataggio';
import {
  confermaBozza, costoBozza, espPerLivello, puoAggiungere, rialloca, statistiche, type Bozza, type DatiCrescita,
} from '../core/crescita';

/* =====================================================================================
   Schermata della crescita: il giocatore distribuisce i punti statistica.
   Gli acquisti restano in bozza (con anteprima dei valori) finché non conferma.
   ===================================================================================== */

interface TestiCrescita {
  titolo: string; riga_stato: string; livello_max: string; tetto: string; aiuto: string; aiuto_prova: string;
  no_punti: string; no_tetto: string; confermato: string; niente: string; annullato: string; riallocato: string; esci_bozza: string;
  colonne: Record<string, string>; effetti: Record<string, string>;
}

const FONT = { fontFamily: 'monospace', fontSize: '10px', color: '#efe4d0' };
const ORO = '#e8b64a', GRIGIO = '#7d7486', VERDE = '#7fcf7a', ROSSO = '#d8483a';
const Y0 = 66, PASSO_RIGA = 20;

export class ScenaCrescita extends Phaser.Scene {
  private kit!: KitLiv;
  private cr!: DatiCrescita;
  private T!: TestiCrescita;
  private salvataggi!: Salvataggi;
  private dati!: DatiSalvataggio;
  private bozza: Bozza = {};
  private idx = 0;
  private avvisoUscita = false;
  private ritorno = 'arena';

  private g!: Phaser.GameObjects.Graphics;
  private righe: Phaser.GameObjects.Text[] = [];
  private stato!: Phaser.GameObjects.Text;
  private msg!: Phaser.GameObjects.Text;

  constructor() { super('crescita'); }

  init(d: { ritorno?: string }) { this.ritorno = d?.ritorno ?? 'arena'; this.bozza = {}; this.idx = 0; this.avvisoUscita = false; this.righe = []; }

  private get ids() { return Object.keys(this.cr.attributi); }

  create() {
    this.kit = this.cache.json.get('kit');
    this.cr = this.cache.json.get('crescita');
    this.T = this.cache.json.get('testi').crescita;
    this.salvataggi = new Salvataggi(archivioBrowser());
    this.dati = this.salvataggi.carica().dati;

    this.cameras.main.setBackgroundColor('#0b0812');
    this.g = this.add.graphics();
    this.add.text(240, 12, this.T.titolo, { ...FONT, fontSize: '14px', color: ORO }).setOrigin(0.5, 0);
    this.stato = this.add.text(240, 32, '', FONT).setOrigin(0.5, 0);
    const C = this.T.colonne;
    this.add.text(30, 50, C.attributo, { ...FONT, color: GRIGIO, fontSize: '9px' });
    this.add.text(130, 50, C.effetto, { ...FONT, color: GRIGIO, fontSize: '9px' });
    this.add.text(250, 50, C.costo, { ...FONT, color: GRIGIO, fontSize: '9px' });
    this.add.text(282, 50, C.valore, { ...FONT, color: GRIGIO, fontSize: '9px' });

    this.ids.forEach((_id, i) => {
      const y = Y0 + i * PASSO_RIGA;
      const t = this.add.text(30, y, '', FONT).setInteractive({ useHandCursor: true });
      t.on('pointerover', () => { this.idx = i; this.disegna(); });
      this.righe.push(t);
      const meno = this.add.text(420, y - 1, '−', { ...FONT, fontSize: '12px', color: ORO }).setInteractive({ useHandCursor: true });
      const piu = this.add.text(444, y - 1, '+', { ...FONT, fontSize: '12px', color: ORO }).setInteractive({ useHandCursor: true });
      meno.on('pointerdown', () => { this.idx = i; this.togli(); });
      piu.on('pointerdown', () => { this.idx = i; this.aggiungi(); });
    });
    this.msg = this.add.text(240, 214, '', { ...FONT, color: ORO }).setOrigin(0.5, 0);
    this.add.text(240, 236, this.T.aiuto, { ...FONT, fontSize: '9px', color: GRIGIO }).setOrigin(0.5, 0);
    this.add.text(240, 250, this.T.aiuto_prova, { ...FONT, fontSize: '8px', color: GRIGIO }).setOrigin(0.5, 0);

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
    const p = puoAggiungere(this.kit, this.cr, this.dati.liv, this.bozza, id);
    if (!p.ok) { this.avvisa(p.motivo === 'punti' ? this.T.no_punti : this.T.no_tetto, ROSSO); return; }
    this.bozza[id] = (this.bozza[id] ?? 0) + 1;
    this.avvisa('');
  }

  private togli() {
    const id = this.ids[this.idx];
    if (!this.bozza[id]) return; // si tolgono solo i punti in bozza: quelli confermati li restituisce la riallocazione
    this.bozza[id] -= 1;
    if (!this.bozza[id]) delete this.bozza[id];
    this.avvisa('');
  }

  private conferma() {
    if (!costoBozza(this.cr, this.bozza)) { this.avvisa(this.T.niente, GRIGIO); return; }
    confermaBozza(this.kit, this.cr, this.dati.liv, this.bozza);
    this.bozza = {};
    this.salvataggi.salva(this.dati);
    this.avvisa(this.T.confermato, VERDE);
  }

  private esci() {
    if (costoBozza(this.cr, this.bozza) && !this.avvisoUscita) { this.avvisoUscita = true; this.avvisa(this.T.esci_bozza); return; }
    this.scene.start(this.ritorno);
  }

  private riallocaProva() {
    this.bozza = {};
    const n = rialloca(this.cr, this.dati.liv);
    this.salvataggi.salva(this.dati);
    this.avvisa(this.f(this.T.riallocato, { n }), VERDE);
  }

  private avvisa(t: string, colore = ORO) {
    if (t !== this.T.esci_bozza) this.avvisoUscita = false;
    this.msg.setText(t).setColor(colore);
    this.disegna();
  }

  private f(s: string, v: Record<string, string | number>) { return s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? '')); }

  private disegna() {
    const s = this.dati.liv, cr = this.cr, T = this.T;
    const ora = statistiche(this.kit, cr, s);
    const dopo = statistiche(this.kit, cr, s, this.bozza);
    const spesa = costoBozza(cr, this.bozza);
    const punti = spesa ? `${s.punti_liberi - spesa} (−${spesa})` : String(s.punti_liberi);
    this.stato.setText(s.livello >= cr.livello_max
      ? this.f(T.livello_max, { livello: s.livello, punti })
      : this.f(T.riga_stato, { livello: s.livello, esp: s.esperienza, serve: espPerLivello(cr, s.livello), punti }));

    const g = this.g;
    g.clear();
    g.fillStyle(0x14101e, 0.94).fillRect(20, 46, 440, 162);
    g.lineStyle(1, 0x8c7a5a, 1).strokeRect(20.5, 46.5, 439, 161);

    this.ids.forEach((id, i) => {
      const a = cr.attributi[id];
      const y = Y0 + i * PASSO_RIGA;
      if (i === this.idx) g.fillStyle(0x8c7a5a, 0.35).fillRect(24, y - 3, 432, PASSO_RIGA - 2);
      const effetto = `+${a.per_acquisto} ${T.effetti[a.stat]}`;
      const tetto = a.tetto != null ? this.f(T.tetto, { n: a.tetto }) : '';
      const n = this.bozza[id] ?? 0;
      const valore = n ? `${ora[a.stat]} → ${dopo[a.stat]}` : String(ora[a.stat]);
      this.righe[i].setText(
        `${a.nome.padEnd(16)}${effetto.padEnd(20)}${String(a.costo).padStart(2)}    ${valore.padEnd(11)}${tetto.padEnd(7)}${n ? '+' + n : ''}`,
      ).setColor(n ? VERDE : i === this.idx ? ORO : '#efe4d0');
    });
  }
}
