import Phaser from 'phaser';
import type { Manifest } from './manifest';
import { aggiungiFotogrammi, creaSegnaposto } from './segnaposto';
import { creaAccordo } from '../audio/musica';

/** Mette in coda le risorse che hanno un file. Da chiamare durante il caricamento. */
export function accodaRisorse(scene: Phaser.Scene, m: Manifest) {
  for (const [k, v] of Object.entries(m.immagini)) {
    if (v.file) scene.load.image(k, v.file);
    // le normal map arriveranno con le luci dinamiche (EFFETTI.luci_dinamiche)
  }
  for (const [k, v] of Object.entries(m.audio ?? {})) if (v.file) scene.load.audio(k, v.file);
}

/** Dopo il caricamento: segnaposto per ciò che manca, fotogrammi, filtro nearest per la pixel art. */
export function completaRisorse(scene: Phaser.Scene, m: Manifest): string[] {
  const mancanti: string[] = [];
  for (const [k, v] of Object.entries(m.immagini)) {
    const n = v.fotogrammi ?? 1;
    if (!scene.textures.exists(k)) {
      if (v.file) mancanti.push(`${k}: file "${v.file}" non trovato, uso il segnaposto`);
      creaSegnaposto(scene, k, v.segnaposto, v.larghezza, v.altezza, n);
    } else aggiungiFotogrammi(scene, k, v.larghezza, v.altezza, n);
    if (v.pixel_art) scene.textures.get(k).setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
  for (const [k, v] of Object.entries(m.audio ?? {})) {
    if (scene.cache.audio.exists(k)) continue;
    if (v.file) mancanti.push(`audio ${k}: file "${v.file}" non trovato, uso il segnaposto`);
    const buffer = creaAccordo(scene.sound, v.segnaposto.accordo, v.segnaposto.durata);
    if (buffer) scene.cache.audio.add(k, buffer);
  }
  return mancanti;
}
