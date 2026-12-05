import Phaser from 'phaser';
import { problemiKit, problemiNemici } from '../core/dati';
import { problemiCrescita } from '../core/crescita';

/**
 * Avvio: carica i file di dati e li controlla. Se sono validi passa all'arena di prova (Fase 1);
 * altrimenti mostra l'elenco dei problemi, così un errore nei JSON si vede subito.
 */
export class ScenaAvvio extends Phaser.Scene {
  constructor() { super('avvio'); }

  preload() {
    this.load.json('kit', 'data/liv_kit.json');
    this.load.json('nemici', 'data/nemici_prova.json');
    this.load.json('testi', 'data/testi_combattimento.json');
    this.load.json('crescita', 'data/crescita.json');
  }

  create() {
    const problemi = [
      ...problemiKit(this.cache.json.get('kit')).map((p) => 'liv_kit.json: ' + p),
      ...problemiNemici(this.cache.json.get('nemici')).map((p) => 'nemici_prova.json: ' + p),
      ...problemiCrescita(this.cache.json.get('crescita')).map((p) => 'crescita.json: ' + p),
      ...(this.cache.json.get('testi') ? [] : ['testi_combattimento.json: non caricato']),
    ];
    if (!problemi.length) { this.scene.start('arena'); return; }
    this.add.text(12, 12, 'Problemi nei file di dati:\n\n' + problemi.join('\n'), {
      fontFamily: 'monospace', fontSize: '10px', color: '#e8a33a', wordWrap: { width: 456 }, lineSpacing: 3,
    });
  }
}
