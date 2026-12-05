import Phaser from 'phaser';
import { problemiKit, problemiNemici } from '../core/dati';
import { problemiCrescita } from '../core/crescita';
import { archivioBrowser } from '../core/archivio';
import { Salvataggi } from '../core/salvataggio';
import { Partita } from '../core/partita';
import { problemiManifest, type Manifest } from '../risorse/manifest';
import { accodaRisorse, completaRisorse } from '../risorse/carica';
import { SEGNAPOSTO } from '../risorse/segnaposto';
import { FONT, SCHERMO, g } from '../tema';
import { entra, finestra, testo, vaiA } from '../ui/componenti';

/**
 * Avvio: carica e controlla i file di dati, le risorse grafiche (o i loro segnaposto) e i font,
 * poi apre la partita dall'ultimo salvataggio e passa all'arena di prova (Fase 1).
 * Se qualcosa nei dati non va, mostra l'elenco dei problemi.
 */
export class ScenaAvvio extends Phaser.Scene {
  constructor() { super('avvio'); }

  preload() {
    this.load.json('kit', 'data/liv_kit.json');
    this.load.json('nemici', 'data/nemici_prova.json');
    this.load.json('testi', 'data/testi_combattimento.json');
    this.load.json('crescita', 'data/crescita.json');
    this.load.json('risorse', 'data/risorse.json');
  }

  create() {
    entra(this);
    const manifest = this.cache.json.get('risorse') as Manifest;
    const problemi = [
      ...problemiKit(this.cache.json.get('kit')).map((p) => 'liv_kit.json: ' + p),
      ...problemiNemici(this.cache.json.get('nemici')).map((p) => 'nemici_prova.json: ' + p),
      ...problemiCrescita(this.cache.json.get('crescita')).map((p) => 'crescita.json: ' + p),
      ...problemiManifest(manifest, Object.keys(SEGNAPOSTO)).map((p) => 'risorse.json: ' + p),
      ...(this.cache.json.get('testi') ? [] : ['testi_combattimento.json: non caricato']),
    ];
    if (problemi.length) return this.mostraProblemi(problemi);

    accodaRisorse(this, manifest);
    this.load.once(Phaser.Loader.Events.COMPLETE, async () => {
      const avvisi = completaRisorse(this, manifest);
      if (avvisi.length) console.warn(avvisi.join('\n'));
      await caricaFont();
      this.registry.set('partita', new Partita(new Salvataggi(archivioBrowser())));
      vaiA(this, 'arena');
    });
    this.load.start();
  }

  private mostraProblemi(problemi: string[]) {
    const w = SCHERMO.larghezza - g(16), x = g(8);
    finestra(this, x, g(8), w, SCHERMO.altezza - g(16));
    testo(this, x + g(4), g(12), 'Problemi nei file di dati', 'grande', 'pericolo', 'titoli');
    testo(this, x + g(4), g(22), problemi.join('\n'), 'piccolo', 'testo').setWordWrapWidth(w - g(8)).setLineSpacing(8);
  }
}

/** Aspetta che i font siano pronti, così il primo testo non cambia aspetto davanti al giocatore. */
async function caricaFont() {
  const famiglie = [FONT.titoli, FONT.testo].map((f) => f.split(',')[0]);
  try {
    await Promise.all(famiglie.flatMap((f) => [document.fonts.load(`400 32px ${f}`), document.fonts.load(`700 32px ${f}`)]));
  } catch { /* se non si caricano si usano i font di riserva del tema */ }
}
