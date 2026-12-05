/* =====================================================================================
   Libri del mondo (public/data/libri.json): testi scritti da qualcuno nel mondo
   (miti, cronache, preghiere, diari), con punti di vista parziali. Si raccolgono
   e restano in un archivio consultabile dal menu, nell'ordine in cui sono stati trovati.
   ===================================================================================== */

export interface Libro {
  titolo: string;
  /** chi lo ha scritto, nel mondo (può essere ignoto) */
  autore: string | null;
  /** mito, cronaca, preghiera, diario… */
  genere: string;
  pagine: string[];
}

export interface FileLibri { libri: Record<string, Libro> }

/** Aggiunge un libro all'archivio. Restituisce false se c'era già (raccoglierlo di nuovo non cambia nulla). */
export function raccogli(archivio: string[], id: string): boolean {
  if (archivio.includes(id)) return false;
  archivio.push(id);
  return true;
}

/** I libri dell'archivio, nell'ordine in cui sono stati trovati. Gli id sconosciuti si saltano. */
export function elencoArchivio(archivio: string[], f: FileLibri): { id: string; libro: Libro }[] {
  return archivio.filter((id) => f.libri[id]).map((id) => ({ id, libro: f.libri[id] }));
}

export function problemiLibri(f: unknown): string[] {
  const l = (f as FileLibri | null)?.libri;
  if (!l || typeof l !== 'object') return ['manca "libri"'];
  const p: string[] = [];
  for (const [id, b] of Object.entries(l)) {
    const d = `libro "${id}"`;
    if (typeof b?.titolo !== 'string' || !b.titolo) p.push(`${d}: manca il titolo`);
    if (b?.autore !== null && typeof b?.autore !== 'string') p.push(`${d}: "autore" deve essere un testo o null`);
    if (typeof b?.genere !== 'string') p.push(`${d}: manca il genere`);
    if (!Array.isArray(b?.pagine) || !b.pagine.length || !b.pagine.every((x) => typeof x === 'string' && x))
      p.push(`${d}: "pagine" deve essere un elenco di testi non vuoti`);
  }
  return p;
}
