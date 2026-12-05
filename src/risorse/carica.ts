import Phaser from 'phaser';
import type { Manifest } from './manifest';
import { creaSegnaposto } from './segnaposto';

/** Mette in coda le immagini che hanno un file. Da chiamare durante il caricamento. */
export function accodaRisorse(scene: Phaser.Scene, m: Manifest) {
  for (const [k, v] of Object.entries(m.immagini)) {
    if (v.file) scene.load.image(k, v.file);
    // le normal map arriveranno con le luci dinamiche (EFFETTI.luci_dinamiche)
  }
}

/** Dopo il caricamento: segnaposto per ciò che manca, filtro nearest per la pixel art. */
export function completaRisorse(scene: Phaser.Scene, m: Manifest): string[] {
  const mancanti: string[] = [];
  for (const [k, v] of Object.entries(m.immagini)) {
    if (!scene.textures.exists(k)) {
      if (v.file) mancanti.push(`${k}: file "${v.file}" non trovato, uso il segnaposto`);
      creaSegnaposto(scene, k, v.segnaposto, v.larghezza, v.altezza);
    }
    if (v.pixel_art) scene.textures.get(k).setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
  return mancanti;
}
