import Phaser from 'phaser';
import { TINTA } from '../tema';

/*
 * Segnaposto disegnati in pixel del mondo, alle misure definitive del manifest.
 * Servono solo finché non arrivano gli sprite veri: sono semplici di proposito.
 */
type Pennello = (g: Phaser.GameObjects.Graphics, w: number, h: number, fotogramma: number) => void;

const r = (g: Phaser.GameObjects.Graphics, c: number, x: number, y: number, w: number, h: number, a = 1) => g.fillStyle(c, a).fillRect(x, y, w, h);

type Dir = 0 | 1 | 2 | 3; // giù, su, sinistra, destra

/** Personaggio sulla mappa, 32×48: fotogramma = direzione × 2 + passo. */
function persona(g: Phaser.GameObjects.Graphics, f: number, c: { veste: number; ombra: number; capelli: number; pelle: number; lunghi: boolean }) {
  const d = Math.floor(f / 2) as Dir, passo = f % 2;
  const lato = d === 2 || d === 3, specchio = d === 3;
  const X = (x: number, w: number) => (specchio ? 32 - x - w : x);
  const q = (col: number, x: number, y: number, w: number, h: number) => r(g, col, X(x, w), y, w, h);
  // gambe (alternate nel passo)
  const a = passo ? 2 : 0;
  if (lato) { q(0x1c1410, 12 + a, 40, 4, 8 - a); q(0x1c1410, 16 - a, 40, 4, 6 + a); }
  else { q(0x1c1410, 11, 40 + (passo ? 1 : 0), 4, 8 - (passo ? 1 : 0)); q(0x1c1410, 17, 40 + (passo ? 0 : 1), 4, 8 - (passo ? 0 : 1)); }
  // corpo
  q(c.veste, 9, 20, 14, 21);
  q(c.ombra, lato ? 19 : 9, 20, 4, 21);
  q(c.ombra, 9, 37, 14, 4);
  // testa
  q(c.capelli, 10, 6, 12, 14);
  if (d === 0) { q(c.pelle, 11, 10, 10, 9); q(0x1c1410, 13, 13, 2, 2); q(0x1c1410, 17, 13, 2, 2); }
  if (lato) { q(c.pelle, 9, 10, 6, 9); q(0x1c1410, 10, 13, 2, 2); }
  if (c.lunghi) { if (d === 1) q(c.capelli, 10, 18, 12, 9); else if (lato) q(c.capelli, 15, 18, 7, 7); }
  // braccia
  if (!lato) { q(c.ombra, 7, 21 + (passo ? 1 : 0), 3, 12); q(c.ombra, 22, 21 + (passo ? 0 : 1), 3, 12); }
  else q(c.ombra, 13 + (passo ? -2 : 2), 22, 4, 11);
}

export const SEGNAPOSTO: Record<string, Pennello> = {
  liv_mappa: (g, _w, _h, f) => persona(g, f, { veste: 0x3a4656, ombra: 0x2c3542, capelli: 0x2a1d17, pelle: 0xc9b49a, lunghi: true }),
  png_mappa: (g, _w, _h, f) => persona(g, f, { veste: 0x6e5233, ombra: 0x58412a, capelli: 0x8a7f6e, pelle: 0xb89c80, lunghi: false }),
  libro: (g) => {
    r(g, 0x000000, 2, 12, 13, 3, 0.35);         // ombra
    r(g, 0x6e2a22, 2, 5, 12, 8); r(g, 0xede3d1, 3, 4, 11, 7); r(g, 0x8a3428, 2, 4, 2, 9);
    r(g, 0xc9a45c, 7, 6, 4, 1); r(g, 0xc9a45c, 7, 8, 5, 1);
    r(g, 0xe8a54b, 12, 1, 1, 3); r(g, 0xe8a54b, 11, 2, 3, 1); // luccichio
  },
  giaciglio: (g) => {
    r(g, 0x000000, 2, 26, 36, 4, 0.3);
    r(g, 0x5a3d26, 2, 8, 36, 20); r(g, 0x8a6a46, 4, 10, 32, 16); r(g, 0x6e5233, 4, 18, 32, 8);
    r(g, 0xd8cdb8, 6, 11, 9, 6); r(g, 0xb8322a, 16, 12, 18, 12);
  },
  segnale: (g) => {
    g.fillStyle(0xe8a54b, 1).fillPoints([{ x: 4, y: 10 }, { x: 0, y: 4 }, { x: 4, y: 0 }, { x: 8, y: 4 }], true);
    r(g, 0xede3d1, 3, 3, 2, 2);
  },
  /** Liv di spalle, rivolta verso sinistra: capelli scuri lunghi, mantello, stocco */
  liv_spalle: (g) => {
    r(g, 0x3a4656, 9, 18, 15, 26);          // mantello
    r(g, 0x2c3542, 9, 38, 15, 6);           // orlo in ombra
    r(g, 0x232a34, 21, 18, 3, 26);          // lato in ombra
    r(g, 0x2a1d17, 10, 4, 12, 15);          // capelli
    r(g, 0x2a1d17, 12, 18, 8, 8);           // capelli lunghi sul mantello
    r(g, 0x3b2a20, 11, 5, 4, 3);            // riflesso
    r(g, 0xc9b49a, 8, 10, 2, 4);            // guancia (profilo verso sinistra)
    r(g, 0x9fa6b0, 1, 25, 9, 1);            // stocco
    r(g, 0xc9a45c, 9, 24, 2, 3);            // elsa
    r(g, 0x1c1410, 11, 44, 4, 4); r(g, 0x1c1410, 18, 44, 4, 4); // stivali
  },
  umanoide: (g) => {
    r(g, TINTA.bronzo_scuro, 8, 16, 16, 26);
    r(g, 0x58412a, 18, 16, 6, 26);
    r(g, 0x8a6a46, 10, 3, 12, 12);
    r(g, 0x6e5233, 18, 3, 4, 12);
    r(g, 0x1c1410, 12, 8, 2, 2);
    r(g, TINTA.linfa, 13, 24, 6, 6);
    r(g, 0x3a2a1c, 9, 42, 5, 6); r(g, 0x3a2a1c, 18, 42, 5, 6);
  },
  creatura: (g) => {
    g.fillStyle(TINTA.vuoto, 1).fillEllipse(20, 24, 36, 28);
    g.fillStyle(0x1a1028, 1).fillEllipse(20, 30, 30, 14);
    g.fillStyle(TINTA.vuoto, 1).fillTriangle(8, 14, 14, 2, 18, 14);
    g.fillStyle(TINTA.vuoto, 1).fillTriangle(22, 14, 27, 1, 32, 14);
    r(g, TINTA.vuoto_luce, 12, 20, 4, 4); r(g, TINTA.vuoto_luce, 24, 20, 4, 4);
    r(g, 0xffffff, 13, 21, 1, 1, 0.8); r(g, 0xffffff, 25, 21, 1, 1, 0.8);
    for (let i = 0; i < 5; i++) r(g, 0xd8d0c0, 13 + i * 3, 31, 1, 2); // denti
  },
  ritratto_liv: (g, w, h) => {
    g.fillStyle(0x3a4656, 1).fillCircle(w / 2, h / 2, 6);
    g.fillStyle(0x2a1d17, 1).fillCircle(w / 2, h / 2 - 1, 4);
    r(g, 0xc9b49a, 4, 5, 2, 3);
  },
  ritratto_umanoide: (g, w, h) => {
    g.fillStyle(TINTA.bronzo_scuro, 1).fillCircle(w / 2, h / 2, 6);
    g.fillStyle(0x8a6a46, 1).fillCircle(w / 2, h / 2, 3.5);
  },
  ritratto_creatura: (g, w, h) => {
    g.fillStyle(TINTA.vuoto, 1).fillCircle(w / 2, h / 2, 6);
    r(g, TINTA.vuoto_luce, 3, 5, 2, 2); r(g, TINTA.vuoto_luce, 7, 5, 2, 2);
  },
  goccia: (g) => {
    r(g, TINTA.linfa, 1, 0, 2, 2); r(g, TINTA.linfa, 0, 2, 4, 3); r(g, TINTA.linfa, 1, 5, 2, 1);
    r(g, TINTA.linfa_luce, 1, 2, 1, 2);
  },
  goccia_vuota: (g) => {
    g.fillStyle(0x3a2a24, 0.9);
    g.fillRect(1, 0, 2, 2); g.fillRect(0, 2, 4, 3); g.fillRect(1, 5, 2, 1);
  },
};

/** Disegna il segnaposto come texture con la chiave data (più fotogrammi affiancati in orizzontale). */
export function creaSegnaposto(scene: Phaser.Scene, chiave: string, forma: string, w: number, h: number, fotogrammi = 1) {
  const pennello = SEGNAPOSTO[forma];
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  for (let f = 0; f < fotogrammi; f++) {
    g.save(); g.translateCanvas(f * w, 0);
    pennello(g, w, h, f);
    g.restore();
  }
  g.generateTexture(chiave, w * fotogrammi, h);
  g.destroy();
  aggiungiFotogrammi(scene, chiave, w, h, fotogrammi);
}

/** Fotogrammi numerati 0..n-1 su una striscia orizzontale. */
export function aggiungiFotogrammi(scene: Phaser.Scene, chiave: string, w: number, h: number, n: number) {
  if (n <= 1) return;
  const t = scene.textures.get(chiave);
  for (let f = 0; f < n; f++) if (!t.has(String(f))) t.add(f, 0, f * w, 0, w, h);
}
