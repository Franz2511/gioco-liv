/* Manifest delle risorse grafiche (public/data/risorse.json): tipi e controllo. */

export interface VoceImmagine {
  /** percorso sotto public/, oppure null: si usa il segnaposto */
  file: string | null;
  /** normal map per le luci dinamiche (in arrivo con la passata estetica) */
  normal: string | null;
  larghezza: number;
  altezza: number;
  /** pixel art: filtro nearest e ingrandimento intero */
  pixel_art: boolean;
  /** quale segnaposto disegnare finché il file manca */
  segnaposto: string;
}

export interface Manifest { immagini: Record<string, VoceImmagine> }

export function problemiManifest(m: unknown, segnapostoNoti: string[]): string[] {
  const o = m as Partial<Manifest>;
  if (!o || typeof o !== 'object' || !o.immagini) return ['manca "immagini"'];
  const p: string[] = [];
  for (const [k, v] of Object.entries(o.immagini)) {
    if (v.file !== null && typeof v.file !== 'string') p.push(`"${k}.file" deve essere un percorso o null`);
    if (v.normal !== null && typeof v.normal !== 'string') p.push(`"${k}.normal" deve essere un percorso o null`);
    if (!(Number.isInteger(v.larghezza) && v.larghezza > 0 && Number.isInteger(v.altezza) && v.altezza > 0)) p.push(`"${k}": misure non valide`);
    if (!v.file && !segnapostoNoti.includes(v.segnaposto)) p.push(`"${k}": segnaposto "${v.segnaposto}" sconosciuto`);
  }
  return p;
}
