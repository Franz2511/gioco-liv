/* Manifest delle risorse (public/data/risorse.json): tipi e controllo. */

export interface VoceImmagine {
  /** percorso sotto public/, oppure null: si usa il segnaposto */
  file: string | null;
  /** normal map per le luci dinamiche (in arrivo con la passata estetica) */
  normal: string | null;
  /** misure di UN fotogramma */
  larghezza: number;
  altezza: number;
  /** fotogrammi affiancati in orizzontale (predefinito 1) */
  fotogrammi?: number;
  /** pixel art: filtro nearest e ingrandimento intero */
  pixel_art: boolean;
  /** quale segnaposto disegnare finché il file manca */
  segnaposto: string;
}

export interface VoceAudio {
  /** percorso sotto public/, oppure null: accordo segnaposto generato dal gioco */
  file: string | null;
  volume: number;
  segnaposto: { accordo: number[]; durata: number };
}

export interface Manifest { immagini: Record<string, VoceImmagine>; audio?: Record<string, VoceAudio> }

export function problemiManifest(m: unknown, segnapostoNoti: string[]): string[] {
  const o = m as Partial<Manifest>;
  if (!o || typeof o !== 'object' || !o.immagini) return ['manca "immagini"'];
  const p: string[] = [];
  for (const [k, v] of Object.entries(o.immagini)) {
    if (v.file !== null && typeof v.file !== 'string') p.push(`"${k}.file" deve essere un percorso o null`);
    if (v.normal !== null && typeof v.normal !== 'string') p.push(`"${k}.normal" deve essere un percorso o null`);
    if (!(Number.isInteger(v.larghezza) && v.larghezza > 0 && Number.isInteger(v.altezza) && v.altezza > 0)) p.push(`"${k}": misure non valide`);
    if (v.fotogrammi != null && !(Number.isInteger(v.fotogrammi) && v.fotogrammi >= 1)) p.push(`"${k}": fotogrammi non validi`);
    if (!v.file && !segnapostoNoti.includes(v.segnaposto)) p.push(`"${k}": segnaposto "${v.segnaposto}" sconosciuto`);
  }
  for (const [k, v] of Object.entries(o.audio ?? {})) {
    if (v.file !== null && typeof v.file !== 'string') p.push(`audio "${k}.file" deve essere un percorso o null`);
    if (!(typeof v.volume === 'number' && v.volume >= 0 && v.volume <= 1)) p.push(`audio "${k}": volume tra 0 e 1`);
    const s = v.segnaposto;
    if (!v.file && !(s && Array.isArray(s.accordo) && s.accordo.length && s.accordo.every((f) => f > 0) && s.durata > 0))
      p.push(`audio "${k}": segnaposto non valido (servono accordo e durata)`);
  }
  return p;
}
