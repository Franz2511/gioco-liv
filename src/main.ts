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
import { ScenaMappa } from './scenes/ScenaMappa';
import { ScenaInterfaccia } from './scenes/ScenaInterfaccia';

/*
 * Tela a 1920×1080: l'interfaccia è nitida a questa risoluzione.
 * La pixel art del mondo usa il filtro nearest (impostato texture per texture dal manifest)
 * e si ingrandisce per multipli interi (tema: PIXEL.scala).
 */
const gioco = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'gioco',
  width: SCHERMO.larghezza,
  height: SCHERMO.altezza,
  backgroundColor: COLORE.fondo_scena,
  antialias: true,
  pixelArt: false,
  roundPixels: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { debug: false } },
  // l'ordine conta: l'interfaccia è disegnata sopra la mappa
  scene: [ScenaAvvio, ScenaMappa, ScenaArena, ScenaCrescita, ScenaInterfaccia],
});

// per le prove automatiche nel browser (nessun effetto sul gioco)
(window as unknown as { gioco: Phaser.Game }).gioco = gioco;
