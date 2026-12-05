import Phaser from 'phaser';
import { TINTA } from '../tema';

/*
 * Segnaposto disegnati in pixel del mondo, alle misure definitive del manifest.
 * Servono solo finché non arrivano gli sprite veri: sono semplici di proposito.
 */
type Pennello = (g: Phaser.GameObjects.Graphics, w: number, h: number) => void;

const r = (g: Phaser.GameObjects.Graphics, c: number, x: number, y: number, w: number, h: number, a = 1) => g.fillStyle(c, a).fillRect(x, y, w, h);

export const SEGNAPOSTO: Record<string, Pennello> = {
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

/** Disegna il segnaposto come texture con la chiave data. */
export function creaSegnaposto(scene: Phaser.Scene, chiave: string, forma: string, w: number, h: number) {
  const pennello = SEGNAPOSTO[forma];
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  pennello(g, w, h);
  g.generateTexture(chiave, w, h);
  g.destroy();
}
