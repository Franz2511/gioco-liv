import Phaser from 'phaser';
import { problemiKit, problemiNemici } from '../core/dati';
import { problemiCrescita } from '../core/crescita';
import { archivioBrowser } from '../core/archivio';
import { Salvataggi } from '../core/salvataggio';
import { Partita } from '../core/partita';
import { problemiManifest, type Manifest } from '../risorse/manifest';
import { accodaRisorse, completaRisorse } from '../risorse/carica';
import { SEGNAPOSTO } from '../risorse/segnaposto';
import { FONT, PIXEL, SCHERMO, g } from '../tema';
import { problemiDialoghi } from '../core/dialogo';
import { problemiLibri } from '../core/libri';
import { problemiPersonaggi } from '../core/personaggi';
import { problemiScene } from '../core/regia';
import { chiaveTileset, leggiMappa, problemiMappa, type FileMappe, type MappaTiled } from '../core/esplorazione/mappa';
import { Musica } from '../audio/musica';
import { entra, finestra, testo, vaiA } from '../ui/componenti';

/**
 * Avvio: carica e controlla i file di dati, le risorse grafiche (o i loro segnaposto) e i font,
 * poi apre la partita dall'ultimo salvataggio e passa alla mappa.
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
    this.load.json('mappe', 'data/mappe.json');
    this.load.json('personaggi', 'data/personaggi.json');
    this.load.json('dialoghi', 'data/dialoghi.json');
    this.load.json('scene', 'data/scene.json');
    this.load.json('libri', 'data/libri.json');
    this.load.json('testi_interfaccia', 'data/testi_interfaccia.json');
    // le mappe di Tiled si leggono appena si conosce il loro elenco
    this.load.on('filecomplete-json-mappe', (_k: string, _t: string, dati: FileMappe) => {
      for (const [id, m] of Object.entries(dati?.mappe ?? {})) this.load.json('tmj:' + id, m.file);
    });
  }

  create() {
    entra(this);
    const manifest = this.cache.json.get('risorse') as Manifest;
    const J = (k: string) => this.cache.json.get(k);
    const problemi = [
      ...this.problemiEsplorazione(manifest),
      ...problemiKit(this.cache.json.get('kit')).map((p) => 'liv_kit.json: ' + p),
      ...problemiNemici(this.cache.json.get('nemici')).map((p) => 'nemici_prova.json: ' + p),
      ...problemiCrescita(this.cache.json.get('crescita')).map((p) => 'crescita.json: ' + p),
      ...problemiManifest(manifest, Object.keys(SEGNAPOSTO)).map((p) => 'risorse.json: ' + p),
      ...(J('testi') ? [] : ['testi_combattimento.json: non caricato']),
      ...(J('testi_interfaccia') ? [] : ['testi_interfaccia.json: non caricato']),
    ];
    if (problemi.length) return this.mostraProblemi(problemi);

    // mappe: nella cache delle tilemap di Phaser, e immagini dei loro tileset
    const FM = J('mappe') as FileMappe;
    for (const [id, m] of Object.entries(FM.mappe)) {
      const dati = J('tmj:' + id) as MappaTiled;
      this.cache.tilemap.add('mappa:' + id, { format: Phaser.Tilemaps.Formats.TILED_JSON, data: dati });
      for (const t of dati.tilesets) {
        const k = chiaveTileset(m.file, t.image!);
        if (!this.textures.exists(k)) this.load.image(k, k.slice('tileset:'.length));
      }
    }
    accodaRisorse(this, manifest);
    this.load.once(Phaser.Loader.Events.COMPLETE, async () => {
      const avvisi = completaRisorse(this, manifest);
      if (avvisi.length) console.warn(avvisi.join('\n'));
      for (const k of this.textures.getTextureKeys()) if (k.startsWith('tileset:')) this.textures.get(k).setFilter(Phaser.Textures.FilterMode.NEAREST);
      await caricaFont();
      this.registry.set('partita', new Partita(new Salvataggi(archivioBrowser())));
      if (!this.registry.get('musica')) this.registry.set('musica', new Musica(this.game, manifest.audio ?? {}));
      vaiA(this, 'mappa');
    });
    this.load.start();
  }

  /** Controlli incrociati di mappe, personaggi, dialoghi, scene e libri. */
  private problemiEsplorazione(manifest: Manifest): string[] {
    const J = (k: string) => this.cache.json.get(k);
    const FM = J('mappe') as FileMappe | undefined;
    if (!FM?.mappe || !FM.inizio) return ['mappe.json: servono "mappe" e "inizio"'];
    const p: string[] = [];
    const nomi = (o: unknown, k: string) => Object.keys((o as Record<string, object> | undefined)?.[k] ?? {});
    const brani = Object.keys(manifest.audio ?? {});
    const dialoghi = nomi(J('dialoghi'), 'dialoghi'), scene = nomi(J('scene'), 'scene'), libri = nomi(J('libri'), 'libri');
    const personaggi = nomi(J('personaggi'), 'personaggi');
    const partenze: Record<string, string[]> = {};
    for (const id of Object.keys(FM.mappe)) {
      const m = J('tmj:' + id);
      if (!m) { p.push(`mappa "${id}": file ${FM.mappe[id].file} non trovato`); continue; }
      try { partenze[id] = leggiMappa(m).oggetti.filter((o) => o.tipo === 'partenza').map((o) => o.nome); } catch { partenze[id] = []; }
    }
    for (const id of Object.keys(partenze))
      p.push(...problemiMappa(J('tmj:' + id), { tile: PIXEL.tile, personaggi, libri, scene, brani, partenze }).map((x) => `${FM.mappe[id].file}: ${x}`));
    if (!partenze[FM.inizio.mappa]?.includes(FM.inizio.partenza)) p.push(`mappe.json: l'inizio "${FM.inizio.mappa}" / "${FM.inizio.partenza}" non esiste`);
    p.push(...problemiPersonaggi(J('personaggi'), { dialoghi, scene, immagini: Object.keys(manifest.immagini) }).map((x) => 'personaggi.json: ' + x));
    p.push(...problemiDialoghi(J('dialoghi'), personaggi).map((x) => 'dialoghi.json: ' + x));
    p.push(...problemiScene(J('scene'), { dialoghi, incontri: Object.keys(J('nemici')?.incontri ?? {}), brani, libri, mappe: Object.keys(FM.mappe) }).map((x) => 'scene.json: ' + x));
    p.push(...problemiLibri(J('libri')).map((x) => 'libri.json: ' + x));
    return p;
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
