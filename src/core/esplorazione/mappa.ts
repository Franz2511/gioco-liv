/* =====================================================================================
   Mappe disegnate con Tiled (formato JSON, .tmj). Qui si leggono e si controllano;
   il disegno lo fa Phaser. Regole per chi disegna le mappe: public/mappe/LEGGIMI.md.
   ===================================================================================== */

export type ValoreProprieta = string | number | boolean;

export interface ProprietaTiled { name: string; type?: string; value: ValoreProprieta }

export interface OggettoTiled {
  id: number; name?: string; type?: string; class?: string;
  x: number; y: number; width?: number; height?: number; point?: boolean;
  properties?: ProprietaTiled[];
}

export interface StratoTiled {
  type: 'tilelayer' | 'objectgroup' | 'imagelayer' | 'group';
  name: string; data?: number[]; objects?: OggettoTiled[]; width?: number; height?: number;
}

export interface TilesetTiled {
  firstgid: number; name?: string; image?: string; source?: string; tilewidth?: number; tileheight?: number;
  tiles?: { id: number; properties?: ProprietaTiled[] }[];
}

export interface MappaTiled {
  width: number; height: number; tilewidth: number; tileheight: number;
  orientation?: string; infinite?: boolean;
  layers: StratoTiled[]; tilesets: TilesetTiled[]; properties?: ProprietaTiled[];
}

/** I tipi di oggetto che il gioco capisce (campo "Classe" in Tiled). */
export const TIPI_OGGETTO = ['partenza', 'punto', 'uscita', 'personaggio', 'libro', 'innesco', 'interazione', 'riposo'] as const;
export type TipoOggetto = (typeof TIPI_OGGETTO)[number];

export interface OggettoMappa {
  tipo: TipoOggetto; nome: string;
  /** rettangolo in pixel del mondo; i punti hanno larghezza e altezza 0 */
  x: number; y: number; larghezza: number; altezza: number;
  /** centro del rettangolo (o il punto) */
  cx: number; cy: number;
  proprieta: Record<string, ValoreProprieta>;
}

export interface MappaLetta {
  colonne: number; righe: number; tile: number;
  larghezza: number; altezza: number; // pixel del mondo
  proprieta: Record<string, ValoreProprieta>;
  oggetti: OggettoMappa[];
}

/** Elenco delle mappe (public/data/mappe.json) e punto d'inizio di una partita nuova. */
export interface FileMappe {
  mappe: Record<string, { file: string; nome: string }>;
  inizio: { mappa: string; partenza: string };
}

export const STRATI = { terreno: 'terreno', sopra: 'sopra', oggetti: 'oggetti' } as const;

export function proprieta(lista: ProprietaTiled[] | undefined): Record<string, ValoreProprieta> {
  return Object.fromEntries((lista ?? []).map((p) => [p.name, p.value]));
}

export function leggiMappa(m: MappaTiled): MappaLetta {
  const oggetti: OggettoMappa[] = [];
  for (const s of m.layers) if (s.type === 'objectgroup' && s.name === STRATI.oggetti)
    for (const o of s.objects ?? []) {
      const tipo = (o.type || o.class || '') as TipoOggetto;
      const w = o.point ? 0 : o.width ?? 0, h = o.point ? 0 : o.height ?? 0;
      oggetti.push({ tipo, nome: o.name ?? '', x: o.x, y: o.y, larghezza: w, altezza: h, cx: o.x + w / 2, cy: o.y + h / 2, proprieta: proprieta(o.properties) });
    }
  return { colonne: m.width, righe: m.height, tile: m.tilewidth, larghezza: m.width * m.tilewidth, altezza: m.height * m.tileheight,
    proprieta: proprieta(m.properties), oggetti };
}

export function partenza(m: MappaLetta, nome: string): OggettoMappa | undefined {
  return m.oggetti.find((o) => o.tipo === 'partenza' && o.nome === nome);
}

/** Un punto con nome (partenza o punto), per i movimenti delle scene. */
export function puntoConNome(m: MappaLetta, nome: string): OggettoMappa | undefined {
  return m.oggetti.find((o) => (o.tipo === 'punto' || o.tipo === 'partenza') && o.nome === nome);
}

/** Il punto (x, y) cade nel rettangolo dell'oggetto (con un margine per i punti). */
export function contiene(o: OggettoMappa, x: number, y: number, margine = 0): boolean {
  return x >= o.x - margine && x <= o.x + o.larghezza + margine && y >= o.y - margine && y <= o.y + o.altezza + margine;
}

export interface RiferimentiMappa {
  tile: number; personaggi: string[]; libri: string[]; scene: string[]; brani: string[];
  /** partenze di ogni mappa, per controllare le uscite */
  partenze: Record<string, string[]>;
}

/** Controlli su una mappa: formato, strati, oggetti e riferimenti ai file di dati. */
export function problemiMappa(m: unknown, r: RiferimentiMappa): string[] {
  const p: string[] = [];
  const x = m as MappaTiled | null;
  if (!x || typeof x !== 'object' || !Array.isArray(x.layers) || !Array.isArray(x.tilesets)) return ['non è una mappa di Tiled in formato JSON'];
  if (x.orientation && x.orientation !== 'orthogonal') p.push('la mappa deve essere ortogonale');
  if (x.infinite) p.push('la mappa non deve essere "infinita" (Mappa → Proprietà)');
  if (x.tilewidth !== r.tile || x.tileheight !== r.tile) p.push(`i tile devono essere di ${r.tile}×${r.tile} pixel`);
  for (const t of x.tilesets) {
    if (t.source) p.push(`tileset "${t.source}": va incorporato nella mappa (in Tiled: "Incorpora tileset")`);
    else if (!t.image) p.push(`tileset "${t.name}": manca l'immagine`);
  }
  if (!x.layers.some((s) => s.type === 'tilelayer' && s.name === STRATI.terreno)) p.push(`manca lo strato di tile "${STRATI.terreno}"`);
  if (!x.layers.some((s) => s.type === 'objectgroup' && s.name === STRATI.oggetti)) p.push(`manca lo strato di oggetti "${STRATI.oggetti}"`);
  const L = leggiMappa(x);
  const brano = L.proprieta.musica;
  if (brano != null && brano !== '' && !r.brani.includes(String(brano))) p.push(`musica "${brano}" non è nel manifest delle risorse`);
  const nomiPartenza = new Set<string>();
  if (!L.oggetti.some((o) => o.tipo === 'partenza')) p.push('serve almeno un oggetto "partenza"');
  for (const o of L.oggetti) {
    const d = `oggetto "${o.nome || '(senza nome)'}" (${o.tipo || 'senza classe'})`;
    const prop = (k: string) => o.proprieta[k];
    const rif = (k: string, elenco: string[]) => {
      if (typeof prop(k) !== 'string') p.push(`${d}: manca la proprietà "${k}"`);
      else if (!elenco.includes(prop(k) as string)) p.push(`${d}: ${k} "${prop(k)}" inesistente`);
    };
    if (!(TIPI_OGGETTO as readonly string[]).includes(o.tipo)) { p.push(`${d}: classe sconosciuta (valide: ${TIPI_OGGETTO.join(', ')})`); continue; }
    switch (o.tipo) {
      case 'partenza': case 'punto':
        if (!o.nome) p.push(`${d}: serve un nome`);
        if (o.tipo === 'partenza') { if (nomiPartenza.has(o.nome)) p.push(`${d}: nome ripetuto`); nomiPartenza.add(o.nome); }
        if (prop('direzione') != null && !['giu', 'su', 'sinistra', 'destra'].includes(prop('direzione') as string)) p.push(`${d}: direzione non valida`);
        break;
      case 'uscita': {
        const dest = prop('mappa'), part = prop('partenza');
        if (typeof dest !== 'string' || !(dest in r.partenze)) p.push(`${d}: mappa "${dest}" inesistente`);
        else if (typeof part !== 'string' || !r.partenze[dest].includes(part)) p.push(`${d}: la mappa "${dest}" non ha la partenza "${part}"`);
        if (!o.larghezza || !o.altezza) p.push(`${d}: deve essere un rettangolo`);
        break;
      }
      case 'personaggio': rif('id', r.personaggi); break;
      case 'libro': rif('id', r.libri); break;
      case 'innesco':
        rif('scena', r.scene);
        if (!o.nome) p.push(`${d}: serve un nome (identifica l'innesco "una volta")`);
        if (!o.larghezza || !o.altezza) p.push(`${d}: deve essere un rettangolo`);
        if (prop('una_volta') != null && typeof prop('una_volta') !== 'boolean') p.push(`${d}: "una_volta" deve essere vero o falso`);
        break;
      case 'interazione': rif('scena', r.scene); break;
      case 'riposo': break;
    }
  }
  return p;
}

/** Nome del flag che ricorda un innesco "una volta" già scattato. */
export const flagInnesco = (mappa: string, nome: string) => `_innesco_${mappa}_${nome}`;

/** Percorso dell'immagine di un tileset rispetto a public/ (Tiled lo scrive rispetto al file della mappa). */
export function risolvi(fileMappa: string, immagine: string): string {
  const parti = fileMappa.split('/').slice(0, -1);
  for (const p of immagine.split('/')) {
    if (p === '..') parti.pop(); else if (p !== '.' && p !== '') parti.push(p);
  }
  return parti.join('/');
}

/** Chiave della texture di un tileset. */
export const chiaveTileset = (fileMappa: string, immagine: string) => 'tileset:' + risolvi(fileMappa, immagine);
