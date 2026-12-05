import Phaser from 'phaser';
import { ANIMAZIONE, COLORE, EFFETTI, FINESTRA, TINTA, stile, type Dimensione, type NomeColore } from '../tema';

/* =====================================================================================
   Componenti dell'interfaccia. Usano solo il tema: nessun colore o font scritto qui.
   ===================================================================================== */

// ---------------------------------------------------------------- testo

export function testo(scene: Phaser.Scene, x: number, y: number, t: string, dim: Dimensione = 'normale',
  colore: NomeColore = 'testo', famiglia: 'titoli' | 'testo' | 'numeri' = 'testo') {
  return scene.add.text(x, y, t, stile(dim, colore, famiglia));
}

// ---------------------------------------------------------------- finestre

/**
 * Finestra: fondo scuro semitrasparente, cornice sottile in oro antico con piccoli ornamenti agli angoli,
 * angoli smussati, ombra morbida. Compare in dissolvenza.
 */
export function finestra(scene: Phaser.Scene, x: number, y: number, w: number, h: number, dissolvenza = true) {
  const gfx = scene.add.graphics();
  const F = FINESTRA, R = F.raggio_angoli;
  // ombra morbida: alcuni strati sempre più trasparenti
  for (let i = F.ombra.sfumatura; i >= 1; i--) {
    gfx.fillStyle(TINTA.nero, F.ombra.opacita / (i + 1));
    gfx.fillRoundedRect(x + F.ombra.scostamento - i, y + F.ombra.scostamento - i, w + i * 2, h + i * 2, R + i);
  }
  gfx.fillStyle(TINTA.fondo_pannelli, F.opacita_fondo).fillRoundedRect(x, y, w, h, R);
  gfx.lineStyle(F.spessore_cornice, TINTA.oro_antico, 1).strokeRoundedRect(x, y, w, h, R);
  gfx.lineStyle(1, TINTA.bronzo_scuro, 1).strokeRoundedRect(x + 5, y + 5, w - 10, h - 10, Math.max(2, R - 4));
  // ornamenti agli angoli: piccoli rombi
  const o = F.ornamento / 2;
  for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
    gfx.fillStyle(TINTA.fondo_pannelli, 1).fillCircle(cx, cy, o + 2);
    gfx.fillStyle(TINTA.oro_antico, 1).fillPoints([{ x: cx, y: cy - o }, { x: cx + o, y: cy }, { x: cx, y: cy + o }, { x: cx - o, y: cy }], true);
  }
  if (dissolvenza) { gfx.setAlpha(0); scene.tweens.add({ targets: gfx, alpha: 1, duration: ANIMAZIONE.dissolvenza }); }
  return gfx;
}

// ---------------------------------------------------------------- barre

/** Barra animata: sale e scende con una transizione, non a scatti. */
export class Barra {
  private gfx: Phaser.GameObjects.Graphics;
  private mostrato: number;
  private bersaglio: number;
  private tween?: Phaser.Tweens.Tween;

  constructor(private scene: Phaser.Scene, private x: number, private y: number, private w: number, private h: number,
    private colore: (quota: number) => number, private bagliore = false, quota = 1) {
    this.gfx = scene.add.graphics();
    this.mostrato = this.bersaglio = quota;
    this.disegna();
  }

  imposta(quota: number, animata = true) {
    quota = Math.max(0, Math.min(1, quota));
    if (quota === this.bersaglio) return;
    this.bersaglio = quota;
    this.tween?.stop();
    if (!animata) { this.mostrato = quota; this.disegna(); return; }
    const da = { v: this.mostrato };
    this.tween = this.scene.tweens.add({ targets: da, v: quota, duration: ANIMAZIONE.barre, ease: 'Sine.easeOut',
      onUpdate: () => { this.mostrato = da.v; this.disegna(); } });
  }

  setDepth(d: number) { this.gfx.setDepth(d); return this; }
  setVisible(v: boolean) { this.gfx.setVisible(v); return this; }
  destroy() { this.tween?.stop(); this.gfx.destroy(); }

  private disegna() {
    const g = this.gfx, r = this.h / 2, q = this.mostrato;
    g.clear();
    g.fillStyle(TINTA.fondo_barra, 1).fillRoundedRect(this.x, this.y, this.w, this.h, r);
    const lw = Math.round(this.w * q);
    if (lw > 0) {
      const c = this.colore(q);
      if (this.bagliore && EFFETTI.bagliore_linfa.attivo) {
        g.fillStyle(TINTA.linfa_luce, 0.18).fillRoundedRect(this.x - 3, this.y - 3, lw + 6, this.h + 6, r + 3);
      }
      g.fillStyle(c, 1).fillRoundedRect(this.x, this.y, Math.max(lw, this.h), this.h, r);
      if (this.bagliore) g.fillStyle(TINTA.linfa_luce, 0.55).fillRect(this.x + r, this.y + 1, Math.max(0, lw - 2 * r), 2);
    }
    g.lineStyle(1, TINTA.bronzo_scuro, 1).strokeRoundedRect(this.x, this.y, this.w, this.h, r);
  }
}

// ---------------------------------------------------------------- cursore

/** Cursore vivo: scorre morbido verso l'opzione e pulsa leggermente. */
export class Cursore {
  /** il contenitore si sposta; la freccia dentro pulsa e scatta alla conferma (animazioni separate) */
  readonly cont: Phaser.GameObjects.Container;
  private freccia: Phaser.GameObjects.Graphics;
  private pulsazione: Phaser.Tweens.Tween;
  private movimento?: Phaser.Tweens.Tween;

  constructor(private scene: Phaser.Scene, verso: 'destra' | 'giu' = 'destra') {
    this.cont = scene.add.container(0, 0).setDepth(30).setVisible(false);
    this.freccia = scene.add.graphics();
    const s = 12;
    const punti = verso === 'destra'
      ? [{ x: -s, y: -s * 0.75 }, { x: 0, y: 0 }, { x: -s, y: s * 0.75 }]
      : [{ x: -s * 0.75, y: -s }, { x: 0, y: 0 }, { x: s * 0.75, y: -s }];
    this.freccia.fillStyle(TINTA.linfa_luce, 0.25).fillCircle(-s / 2, 0, s);
    this.freccia.fillStyle(TINTA.linfa_luce, 1).fillPoints(punti, true);
    this.freccia.lineStyle(1, TINTA.oro_antico, 1).strokePoints(punti, true);
    this.cont.add(this.freccia);
    this.pulsazione = scene.tweens.add({ targets: this.freccia, alpha: { from: 1, to: 0.55 }, scale: { from: 1, to: 0.88 },
      duration: ANIMAZIONE.cursore_pulsazione, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  vaiA(x: number, y: number) {
    if (!this.cont.visible) { this.movimento?.stop(); this.cont.setPosition(x, y).setVisible(true); return; }
    if (this.cont.x === x && this.cont.y === y) return;
    this.movimento?.stop();
    this.movimento = this.scene.tweens.add({ targets: this.cont, x, y, duration: ANIMAZIONE.cursore_passo, ease: 'Cubic.easeOut' });
  }

  /** Riscontro alla conferma: un piccolo scatto della freccia. */
  conferma() {
    this.scene.tweens.add({ targets: this.freccia, x: 8, duration: 70, yoyo: true, ease: 'Sine.easeOut', onComplete: () => this.freccia.setX(0) });
  }

  nascondi() { this.movimento?.stop(); this.cont.setVisible(false); }
  destroy() { this.pulsazione.stop(); this.cont.destroy(); }
}

// ---------------------------------------------------------------- avvisi

/** Messaggio che compare e svanisce (es. "Punti insufficienti"). Uno alla volta per posizione. */
export class Avvisi {
  private corrente?: Phaser.GameObjects.Text;
  constructor(private scene: Phaser.Scene, private x: number, private y: number) {}

  mostra(t: string, colore: NomeColore = 'pericolo') {
    this.corrente?.destroy();
    const o = testo(this.scene, this.x, this.y, t, 'normale', colore).setOrigin(0.5).setDepth(40).setAlpha(0);
    this.corrente = o;
    this.scene.tweens.add({ targets: o, alpha: 1, y: this.y - 4, duration: ANIMAZIONE.dissolvenza });
    this.scene.tweens.add({ targets: o, alpha: 0, delay: ANIMAZIONE.avviso, duration: ANIMAZIONE.dissolvenza * 2,
      onComplete: () => { o.destroy(); if (this.corrente === o) this.corrente = undefined; } });
  }
}

// ---------------------------------------------------------------- transizioni

/** All'apertura di ogni schermata: dissolvenza dal nero. */
export function entra(scene: Phaser.Scene) {
  scene.data.set('in_uscita', false);
  scene.cameras.main.setBackgroundColor(COLORE.fondo_scena);
  scene.cameras.main.fadeIn(ANIMAZIONE.dissolvenza, 0, 0, 0);
}

/** Passa a un'altra schermata con una dissolvenza al nero. */
export function vaiA(scene: Phaser.Scene, chiave: string, dati?: object) {
  const cam = scene.cameras.main;
  if (scene.data.get('in_uscita')) return; // già in partenza: un secondo tasto non conta
  scene.data.set('in_uscita', true);
  scene.input.keyboard?.removeAllListeners();
  cam.resetFX(); // se la dissolvenza d'ingresso è ancora in corso, si parte comunque
  cam.fadeOut(ANIMAZIONE.dissolvenza, 0, 0, 0);
  // sempre un oggetto: senza dati Phaser riuserebbe quelli dell'avvio precedente della scena
  cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => scene.scene.start(chiave, dati ?? {}));
}
