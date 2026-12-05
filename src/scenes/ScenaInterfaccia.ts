import Phaser from 'phaser';
import { Dialogo, type Nodo } from '../core/dialogo';
import { elencoArchivio, type FileLibri, type Libro } from '../core/libri';
import type { StatoStoria } from '../core/storia';
import { ANIMAZIONE, COLORE, SCHERMO, TINTA, g, type NomeColore } from '../tema';
import { Avvisi, Cursore, finestra, testo } from '../ui/componenti';

/* =====================================================================================
   Interfaccia dell'esplorazione: gira sopra la mappa, alla risoluzione dello schermo (nitida).
   Dialoghi, scelte, libri, menu, domande, schermo nero e avvisi.
   Una cosa alla volta: mentre una finestra è aperta, `occupata` è vero e la mappa non si muove.
   ===================================================================================== */

export interface TestiInterfaccia {
  menu: Record<'titolo' | 'libri' | 'crescita' | 'arena' | 'chiudi' | 'liv_titolo' | 'pv' | 'linfa' | 'esperienza' | 'esperienza_max' | 'punti', string>;
  libri: Record<'trovato' | 'aggiunto' | 'archivio' | 'vuoto' | 'autore_ignoto' | 'pagina' | 'aiuto_lettura' | 'aiuto_archivio', string>;
  riposo: Record<'chiedi' | 'si' | 'no' | 'fatto' | 'non_salvato', string>;
  aiuto_mappa: string;
  game_over: string;
}

type Tasto = 'su' | 'giu' | 'sinistra' | 'destra' | 'conferma' | 'indietro';
const TASTI: Record<string, Tasto> = {
  ArrowUp: 'su', ArrowDown: 'giu', ArrowLeft: 'sinistra', ArrowRight: 'destra', KeyW: 'su', KeyS: 'giu', KeyA: 'sinistra', KeyD: 'destra',
  Enter: 'conferma', KeyZ: 'conferma', Space: 'conferma', Escape: 'indietro', KeyX: 'indietro', Backspace: 'indietro',
};

const W = SCHERMO.larghezza, H = SCHERMO.altezza;
const DIALOGO = { x: g(24), y: H - g(34), w: W - g(48), h: g(28) };
const P_VELO = 100, P_FINESTRE = 110;

export type SceltaMenu = 'libri' | 'crescita' | 'arena' | 'chiudi';

export class ScenaInterfaccia extends Phaser.Scene {
  private T!: TestiInterfaccia;
  private _gestore: ((t: Tasto) => void) | null = null;
  /** istante in cui la finestra attuale ha preso i tasti: il tasto che l'ha aperta non conta */
  private dal = 0;
  private get gestore() { return this._gestore; }
  private set gestore(f: ((t: Tasto) => void) | null) { this._gestore = f; this.dal = performance.now(); }
  private velo!: Phaser.GameObjects.Rectangle;
  private avvisi!: Avvisi;
  private aperte = 0;

  constructor() { super('interfaccia'); }

  /** Vero quando una finestra aspetta il giocatore (o una dissolvenza è in corso). */
  get occupata() { return this.aperte > 0; }

  create() {
    this.T = this.cache.json.get('testi_interfaccia');
    this.gestore = null; this.aperte = 0;
    this.velo = this.add.rectangle(0, 0, W, H, TINTA.nero, 1).setOrigin(0).setDepth(P_VELO).setAlpha(0);
    this.avvisi = new Avvisi(this, W / 2, g(20));
    testo(this, W - g(3), g(2), this.T.aiuto_mappa, 'piccolo', 'testo_spento').setOrigin(1, 0).setAlpha(0.8);
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      const t = TASTI[e.code];
      if (!t || !this.gestore || e.repeat || e.timeStamp < this.dal) return;
      this.gestore(t);
    });
  }

  avviso(t: string, colore: NomeColore = 'testo') { this.avvisi.mostra(t, colore); }

  /** Nome della mappa in alto, che compare e svanisce. */
  nomeMappa(nome: string) {
    const c = this.add.container(W / 2, g(12)).setDepth(P_VELO - 1).setAlpha(0);
    const t = testo(this, 0, 0, nome, 'grande', 'testo', 'titoli').setOrigin(0.5);
    t.setShadow(0, 2, COLORE.nero, 8, true, true);
    const l = this.add.graphics().lineStyle(1, TINTA.oro_antico, 0.8);
    l.lineBetween(-t.width / 2 - g(6), g(4), t.width / 2 + g(6), g(4));
    c.add([l, t]);
    this.tweens.add({ targets: c, alpha: 1, duration: ANIMAZIONE.dissolvenza * 2 });
    this.tweens.add({ targets: c, alpha: 0, delay: ANIMAZIONE.nome_mappa, duration: ANIMAZIONE.dissolvenza * 3, onComplete: () => c.destroy() });
  }

  // ------------------------------------------------------------------ velo nero

  /** Dissolvenza al nero ("nero") o dal nero ("scena"). */
  dissolvenza(verso: 'nero' | 'scena', ms: number): Promise<void> {
    return this.occupa(new Promise((fine) => {
      this.tweens.killTweensOf(this.velo);
      this.tweens.add({ targets: this.velo, alpha: verso === 'nero' ? 1 : 0, duration: ms, onComplete: () => fine() });
    }));
  }

  get nero() { return this.velo.alpha >= 0.99; }

  /**
   * Schermo nero per `ms`, con un testo facoltativo al centro.
   * Se lo schermo non era già nero, si torna indietro di colpo alla fine (stacco netto).
   */
  schermoNero(ms: number, t?: string): Promise<void> {
    const era = this.nero;
    this.velo.setAlpha(1);
    return this.occupa(new Promise((fine) => {
      const scritta = t ? testo(this, W / 2, H / 2, t, 'normale', 'testo').setOrigin(0.5).setDepth(P_FINESTRE).setAlpha(0).setWordWrapWidth(W - g(64)).setAlign('center') : null;
      if (scritta) {
        const d = ANIMAZIONE.dissolvenza * 3;
        this.tweens.add({ targets: scritta, alpha: 1, duration: d });
        this.tweens.add({ targets: scritta, alpha: 0, delay: Math.max(d, ms - d), duration: d });
      }
      this.time.delayedCall(ms, () => { scritta?.destroy(); if (!era) this.velo.setAlpha(0); fine(); });
    }));
  }

  // ------------------------------------------------------------------ dialoghi

  /** Esegue un dialogo: battute lettera per lettera, scelte con il cursore. `nome` traduce l'id di chi parla. */
  dialogo(nodi: Nodo[], stato: StatoStoria, nome: (id: string) => string): Promise<void> {
    const d = new Dialogo(nodi, stato);
    const c = this.add.container(0, 0).setDepth(P_FINESTRE);
    c.add(finestra(this, DIALOGO.x, DIALOGO.y, DIALOGO.w, DIALOGO.h));
    const targa = this.add.container(0, 0);
    const corpo = testo(this, DIALOGO.x + g(5), DIALOGO.y + g(4), '', 'normale').setWordWrapWidth(DIALOGO.w - g(10)).setLineSpacing(10);
    const freccia = this.add.graphics().fillStyle(TINTA.linfa_luce, 1)
      .fillTriangle(0, 0, 16, 0, 8, 10).setPosition(DIALOGO.x + DIALOGO.w - g(6), DIALOGO.y + DIALOGO.h - g(5)).setVisible(false);
    this.tweens.add({ targets: freccia, y: freccia.y + 6, duration: 400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    c.add([targa, corpo, freccia]);

    return this.occupa(new Promise<void>((fine) => {
      let intero = '', mostrati = 0, timer: Phaser.Time.TimerEvent | null = null;
      const completo = () => mostrati >= intero.length;
      const scrivi = () => {
        mostrati++; corpo.setText(intero.slice(0, mostrati));
        if (completo()) { timer?.remove(); timer = null; freccia.setVisible(true); }
      };
      const passo = () => {
        const p = d.avanza();
        if (p.tipo === 'fine') { this.gestore = null; this.tweens.add({ targets: c, alpha: 0, duration: ANIMAZIONE.dissolvenza, onComplete: () => { c.destroy(); fine(); } }); return; }
        if (p.tipo === 'scelta') {
          freccia.setVisible(false);
          void this.scelta(p.opzioni.map((o) => o.testo)).then((i) => { d.scegli(p.opzioni[i].indice); this.gestore = gestore; passo(); });
          return;
        }
        // battuta
        targa.removeAll(true);
        const chi = p.chi ? nome(p.chi) : '';
        if (chi) {
          const t = testo(this, DIALOGO.x + g(5), DIALOGO.y - g(3), chi, 'normale', 'oro_antico', 'titoli').setOrigin(0, 0.5);
          targa.add(finestra(this, DIALOGO.x + g(2), DIALOGO.y - g(7), t.width + g(6), g(8), false));
          targa.add(t);
        }
        intero = p.testo; mostrati = 0; corpo.setText(''); freccia.setVisible(false);
        timer = this.time.addEvent({ delay: ANIMAZIONE.testo_carattere, loop: true, callback: scrivi });
      };
      const gestore = (t: Tasto) => {
        if (t !== 'conferma') return;
        if (!completo()) { timer?.remove(); timer = null; mostrati = intero.length; corpo.setText(intero); freccia.setVisible(true); return; }
        passo();
      };
      this.gestore = gestore;
      passo();
    }));
  }

  /** Elenco di opzioni sopra la finestra del dialogo; restituisce l'indice scelto. */
  scelta(opzioni: string[], indietro: number | null = null): Promise<number> {
    const RIGA = g(6), w = g(64), h = g(4) + opzioni.length * RIGA, x = W - g(24) - w, y = DIALOGO.y - g(10) - h;
    const c = this.add.container(0, 0).setDepth(P_FINESTRE + 1);
    c.add(finestra(this, x, y, w, h));
    const voci = opzioni.map((o, i) => testo(this, x + g(6), y + g(2) + i * RIGA + RIGA / 2, o, 'normale').setOrigin(0, 0.5));
    c.add(voci);
    const cur = new Cursore(this); cur.cont.setDepth(P_FINESTRE + 2);
    let idx = 0;
    const disegna = () => { voci.forEach((v, i) => v.setColor(COLORE[i === idx ? 'linfa_luce' : 'testo'])); cur.vaiA(x + g(4), voci[idx].y); };
    disegna();
    return this.occupa(new Promise((fine) => {
      this.gestore = (t) => {
        if (t === 'su' || t === 'giu') { idx = (idx + (t === 'su' ? opzioni.length - 1 : 1)) % opzioni.length; disegna(); }
        else if (t === 'conferma' || (t === 'indietro' && indietro != null)) {
          const scelto = t === 'conferma' ? idx : (indietro as number);
          cur.conferma();
          this.gestore = null;
          this.time.delayedCall(90, () => { cur.destroy(); c.destroy(); fine(scelto); });
        }
      };
    }));
  }

  /** Domanda con risposte (es. riposo). Esc sceglie l'ultima. */
  domanda(t: string, risposte: string[]): Promise<number> {
    const c = this.add.container(0, 0).setDepth(P_FINESTRE);
    c.add(finestra(this, DIALOGO.x, DIALOGO.y, DIALOGO.w, DIALOGO.h));
    c.add(testo(this, DIALOGO.x + g(5), DIALOGO.y + g(4), t, 'normale').setWordWrapWidth(DIALOGO.w - g(10)));
    return this.occupa(this.scelta(risposte, risposte.length - 1).then((i) => { c.destroy(); return i; }));
  }

  // ------------------------------------------------------------------ libri

  /** Libro appena raccolto: avviso, lettura, poi "aggiunto all'archivio". */
  async libroTrovato(libro: Libro): Promise<void> {
    this.avviso(this.T.libri.trovato, 'linfa_luce');
    await this.leggi(libro);
    this.avviso(this.T.libri.aggiunto, 'positivo');
  }

  /** Legge un libro, pagina per pagina. */
  leggi(libro: Libro): Promise<void> {
    const w = g(140), h = g(110), x = (W - w) / 2, y = (H - h) / 2;
    const c = this.add.container(0, 0).setDepth(P_FINESTRE + 5);
    c.add(this.add.rectangle(0, 0, W, H, TINTA.nero, 0.6).setOrigin(0));
    c.add(finestra(this, x, y, w, h));
    const titolo = testo(this, W / 2, y + g(5), libro.titolo, 'grande', 'oro_antico', 'titoli').setOrigin(0.5, 0).setWordWrapWidth(w - g(16)).setAlign('center');
    const sotto = [libro.genere, libro.autore ?? this.T.libri.autore_ignoto].join('  ·  ');
    const yS = titolo.y + titolo.height + g(1);
    const sottotitolo = testo(this, W / 2, yS, sotto, 'piccolo', 'testo_spento').setOrigin(0.5, 0).setWordWrapWidth(w - g(16)).setAlign('center');
    const yL = sottotitolo.y + sottotitolo.height + g(2);
    c.add([titolo, sottotitolo, this.add.graphics().lineStyle(1, TINTA.bronzo_scuro, 1).lineBetween(x + g(12), yL, x + w - g(12), yL)]);
    const pagina = testo(this, x + g(12), yL + g(4), '', 'normale').setWordWrapWidth(w - g(24)).setLineSpacing(12);
    const numero = testo(this, W / 2, y + h - g(10), '', 'piccolo', 'testo_spento').setOrigin(0.5, 0);
    const aiuto = testo(this, W / 2, y + h + g(2), this.T.libri.aiuto_lettura, 'piccolo', 'testo_spento').setOrigin(0.5, 0);
    const sx = testo(this, x + g(5), y + h - g(10), '‹', 'normale', 'oro_antico', 'titoli');
    const dx = testo(this, x + w - g(5), y + h - g(10), '›', 'normale', 'oro_antico', 'titoli').setOrigin(1, 0);
    c.add([pagina, numero, aiuto, sx, dx]);
    let n = 0;
    const tot = libro.pagine.length;
    const mostra = () => {
      pagina.setText(libro.pagine[n]).setAlpha(0);
      this.tweens.add({ targets: pagina, alpha: 1, duration: ANIMAZIONE.dissolvenza });
      numero.setText(this.T.libri.pagina.replace('{n}', String(n + 1)).replace('{tot}', String(tot)));
      sx.setAlpha(n > 0 ? 1 : 0.2); dx.setAlpha(n < tot - 1 ? 1 : 0.2);
    };
    mostra();
    const precedente = this.gestore;
    return this.occupa(new Promise((fine) => {
      this.gestore = (t) => {
        if (t === 'destra' || (t === 'conferma' && n < tot - 1)) { if (n < tot - 1) { n++; mostra(); } else this.scuoti(dx); }
        else if (t === 'sinistra') { if (n > 0) { n--; mostra(); } else this.scuoti(sx); }
        else if (t === 'indietro' || t === 'conferma') {
          this.gestore = precedente;
          this.tweens.add({ targets: c, alpha: 0, duration: ANIMAZIONE.dissolvenza, onComplete: () => { c.destroy(); fine(); } });
        }
      };
    }));
  }

  /** Archivio dei libri raccolti. */
  archivio(raccolti: string[], f: FileLibri): Promise<void> {
    const elenco = elencoArchivio(raccolti, f);
    const RIGA = g(7), w = g(110), h = g(20) + Math.max(1, elenco.length) * RIGA, x = (W - w) / 2, y = g(24);
    const c = this.add.container(0, 0).setDepth(P_FINESTRE + 2);
    c.add(finestra(this, x, y, w, h));
    c.add(testo(this, W / 2, y + g(4), this.T.libri.archivio, 'grande', 'oro_antico', 'titoli').setOrigin(0.5, 0));
    c.add(testo(this, W / 2, y + h + g(2), this.T.libri.aiuto_archivio, 'piccolo', 'testo_spento').setOrigin(0.5, 0));
    if (!elenco.length) c.add(testo(this, W / 2, y + g(14), this.T.libri.vuoto, 'normale', 'testo_spento').setOrigin(0.5, 0));
    const voci = elenco.map((e, i) => testo(this, x + g(10), y + g(14) + i * RIGA + RIGA / 2, e.libro.titolo, 'normale').setOrigin(0, 0.5));
    c.add(voci);
    const cur = new Cursore(this); cur.cont.setDepth(P_FINESTRE + 3);
    let idx = 0;
    const disegna = () => { if (!voci.length) return; voci.forEach((v, i) => v.setColor(COLORE[i === idx ? 'linfa_luce' : 'testo'])); cur.vaiA(x + g(7), voci[idx].y); };
    disegna();
    return this.occupa(new Promise((fine) => {
      const gestore = (t: Tasto) => {
        if (voci.length && (t === 'su' || t === 'giu')) { idx = (idx + (t === 'su' ? voci.length - 1 : 1)) % voci.length; disegna(); }
        else if (t === 'conferma' && voci.length) { cur.conferma(); void this.leggi(elenco[idx].libro).then(() => { this.gestore = gestore; }); }
        else if (t === 'indietro') { this.gestore = null; cur.destroy(); c.destroy(); fine(); }
      };
      this.gestore = gestore;
    }));
  }

  // ------------------------------------------------------------------ menu

  /** Menu dell'esplorazione, con un riquadro di Liv accanto. */
  menu(riepilogo: { titolo: string; righe: string[] }, conArena: boolean): Promise<SceltaMenu> {
    const voci: SceltaMenu[] = ['libri', 'crescita', ...(conArena ? ['arena' as const] : []), 'chiudi'];
    const RIGA = g(7), w = g(48), h = g(16) + voci.length * RIGA, x = g(24), y = g(24);
    const c = this.add.container(0, 0).setDepth(P_FINESTRE);
    c.add(this.add.rectangle(0, 0, W, H, TINTA.nero, 0.35).setOrigin(0));
    c.add(finestra(this, x, y, w, h));
    c.add(testo(this, x + g(6), y + g(4), this.T.menu.titolo, 'grande', 'oro_antico', 'titoli'));
    const testi = voci.map((v, i) => testo(this, x + g(10), y + g(14) + i * RIGA + RIGA / 2, this.T.menu[v], 'normale').setOrigin(0, 0.5));
    c.add(testi);
    // riquadro di Liv
    const lx = x + w + g(4), lw = g(60), lh = g(14) + riepilogo.righe.length * g(6);
    c.add(finestra(this, lx, y, lw, lh));
    c.add(testo(this, lx + g(6), y + g(4), riepilogo.titolo, 'normale', 'oro_antico', 'titoli'));
    riepilogo.righe.forEach((r, i) => c.add(testo(this, lx + g(6), y + g(11) + i * g(6), r, 'normale')));
    const cur = new Cursore(this); cur.cont.setDepth(P_FINESTRE + 1);
    let idx = 0;
    const disegna = () => { testi.forEach((v, i) => v.setColor(COLORE[i === idx ? 'linfa_luce' : 'testo'])); cur.vaiA(x + g(7), testi[idx].y); };
    disegna();
    return this.occupa(new Promise((fine) => {
      this.gestore = (t) => {
        if (t === 'su' || t === 'giu') { idx = (idx + (t === 'su' ? voci.length - 1 : 1)) % voci.length; disegna(); }
        else if (t === 'conferma' || t === 'indietro') {
          const v = t === 'conferma' ? voci[idx] : 'chiudi';
          cur.conferma(); this.gestore = null;
          this.time.delayedCall(90, () => { cur.destroy(); c.destroy(); fine(v); });
        }
      };
    }));
  }

  // ------------------------------------------------------------------ utilità

  private occupa<T>(p: Promise<T>): Promise<T> {
    this.aperte++;
    return p.finally(() => { this.aperte = Math.max(0, this.aperte - 1); });
  }

  private scuoti(o: Phaser.GameObjects.Text) {
    const x0 = o.x;
    this.tweens.add({ targets: o, x: x0 + 6, duration: 40, yoyo: true, repeat: 2, onComplete: () => o.setX(x0) });
  }
}
