import Phaser from 'phaser';
import { ScenaAvvio } from './scenes/ScenaAvvio';
import { ScenaArena } from './scenes/ScenaArena';
import { ScenaCrescita } from './scenes/ScenaCrescita';

// Risoluzione interna 480×270 (16:9), ingrandita a pixel interi: niente sfocature sulla pixel art.
new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'gioco',
  width: 480,
  height: 270,
  backgroundColor: '#0b0812',
  pixelArt: true,
  roundPixels: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [ScenaAvvio, ScenaArena, ScenaCrescita],
});
