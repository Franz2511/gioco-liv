import Phaser from 'phaser';
// font inclusi nel gioco (licenza SIL OFL): nessuna richiesta a servizi esterni
import '@fontsource/cinzel/400.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/700.css';
import { SCHERMO, COLORE } from './tema';
import { ScenaAvvio } from './scenes/ScenaAvvio';
import { ScenaArena } from './scenes/ScenaArena';
import { ScenaCrescita } from './scenes/ScenaCrescita';

/*
 * Tela a 1920×1080: l'interfaccia è nitida a questa risoluzione.
 * La pixel art del mondo usa il filtro nearest (impostato texture per texture dal manifest)
 * e si ingrandisce per multipli interi (tema: PIXEL.scala).
 */
new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'gioco',
  width: SCHERMO.larghezza,
  height: SCHERMO.altezza,
  backgroundColor: COLORE.fondo_scena,
  antialias: true,
  pixelArt: false,
  roundPixels: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [ScenaAvvio, ScenaArena, ScenaCrescita],
});
