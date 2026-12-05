import type { Obbligato } from './combattimento/battaglia';
import type { ValoreFlag } from './salvataggio';
import { imposta, problemiCondizione, valuta, type Condizione, type EsitoScontro, type StatoStoria } from './storia';

/* =====================================================================================
   Scene scriptate (public/data/scene.json): sequenze di comandi eseguite in ordine.
   Questo file non disegna nulla: chiede le azioni a un "esecutore" (la scena della mappa),
   così le regole si provano nei test con un esecutore finto.
   ===================================================================================== */

export type Direzione = 'giu' | 'su' | 'sinistra' | 'destra';

export type Comando =
  | { fai: 'dialogo'; id: string }
  | { fai: 'muovi'; chi: string; verso?: string; passi?: [number, number][]; velocita?: number; aspetta?: boolean }
  | { fai: 'guarda'; chi: string; direzione: Direzione }
  | { fai: 'attendi'; ms: number }
  | { fai: 'dissolvenza'; verso: 'nero' | 'scena'; ms?: number }
  | { fai: 'nero'; ms: number; testo?: string }
  | { fai: 'musica'; brano: string | null; ms?: number }
  | { fai: 'scuoti'; ms?: number }
  | { fai: 'mostra'; chi: string; visibile: boolean }
  | { fai: 'imposta'; flag: Record<string, ValoreFlag> }
  | { fai: 'se'; condizione: Condizione; allora?: Comando[]; altrimenti?: Comando[] }
  | { fai: 'combattimento'; incontro: string; obbligato?: Obbligato }
  | { fai: 'libro'; id: string }
  | { fai: 'riposo' }
  | { fai: 'mappa'; mappa: string; partenza: string };

export interface FileScene { scene: Record<string, Comando[]> }

/** Le azioni che la regia chiede al gioco. Ognuna finisce quando la sua animazione è finita. */
export interface Esecutore {
  dialogo(id: string): Promise<void>;
  muovi(chi: string, c: { verso?: string; passi?: [number, number][]; velocita?: number }): Promise<void>;
  guarda(chi: string, d: Direzione): void;
  attendi(ms: number): Promise<void>;
  dissolvenza(verso: 'nero' | 'scena', ms: number): Promise<void>;
  nero(ms: number, testo?: string): Promise<void>;
  musica(brano: string | null, ms: number): void;
  scuoti(ms: number): Promise<void>;
  mostra(chi: string, visibile: boolean): void;
  combattimento(incontro: string, obbligato?: Obbligato): Promise<EsitoScontro>;
  libro(id: string): Promise<void>;
  riposo(): Promise<void>;
  mappa(mappa: string, partenza: string): Promise<void>;
}

export const DURATE_PREDEFINITE = { dissolvenza: 600, musica: 1500, scuoti: 300 } as const;

/**
 * Esegue i comandi in ordine. `stato` è lo stato della partita (flag, libri, livello):
 * i flag impostati dalla scena restano nella partita. L'esito dell'ultimo combattimento
 * si può leggere con la condizione { "esito": ... } fino alla fine della scena.
 */
export async function esegui(comandi: Comando[], x: Esecutore, stato: StatoStoria): Promise<void> {
  for (const c of comandi) {
    switch (c.fai) {
      case 'dialogo': await x.dialogo(c.id); break;
      case 'muovi': {
        const p = x.muovi(c.chi, { verso: c.verso, passi: c.passi, velocita: c.velocita });
        if (c.aspetta !== false) await p; // "aspetta": false → la scena prosegue mentre il personaggio cammina
        break;
      }
      case 'guarda': x.guarda(c.chi, c.direzione); break;
      case 'attendi': await x.attendi(c.ms); break;
      case 'dissolvenza': await x.dissolvenza(c.verso, c.ms ?? DURATE_PREDEFINITE.dissolvenza); break;
      case 'nero': await x.nero(c.ms, c.testo); break;
      case 'musica': x.musica(c.brano, c.ms ?? DURATE_PREDEFINITE.musica); break;
      case 'scuoti': await x.scuoti(c.ms ?? DURATE_PREDEFINITE.scuoti); break;
      case 'mostra': x.mostra(c.chi, c.visibile); break;
      case 'imposta': imposta(stato.flag, c.flag); break;
      case 'se': await esegui(valuta(c.condizione, stato) ? c.allora ?? [] : c.altrimenti ?? [], x, stato); break;
      case 'combattimento': stato.esito = await x.combattimento(c.incontro, c.obbligato); break;
      case 'libro': await x.libro(c.id); break;
      case 'riposo': await x.riposo(); break;
      case 'mappa': await x.mappa(c.mappa, c.partenza); return; // il cambio di mappa chiude la scena
      default: throw new Error('Comando sconosciuto: ' + JSON.stringify(c));
    }
  }
}

export interface RiferimentiScene { dialoghi: string[]; incontri: string[]; brani: string[]; libri: string[]; mappe: string[] }

const DIREZIONI = ['giu', 'su', 'sinistra', 'destra'];

/** Controlli sul file delle scene: comandi conosciuti, riferimenti esistenti, cambio di mappa solo in fondo. */
export function problemiScene(f: unknown, r: RiferimentiScene): string[] {
  const s = (f as FileScene | null)?.scene;
  if (!s || typeof s !== 'object') return ['manca "scene"'];
  const p: string[] = [];
  const controlla = (lista: unknown, dove: string) => {
    if (!Array.isArray(lista)) { p.push(`${dove}: deve essere un elenco di comandi`); return; }
    lista.forEach((c: Record<string, unknown>, i) => {
      const d = `${dove}, comando ${i + 1} (${c?.fai})`;
      const manca = (k: string, elenco: string[]) => { if (!elenco.includes(c[k] as string)) p.push(`${d}: ${k} "${c[k]}" inesistente`); };
      const intero = (k: string) => { if (c[k] != null && !(Number.isInteger(c[k]) && (c[k] as number) >= 0)) p.push(`${d}: "${k}" deve essere un intero ≥ 0`); };
      switch (c?.fai) {
        case 'dialogo': manca('id', r.dialoghi); break;
        case 'muovi':
          if (typeof c.chi !== 'string') p.push(`${d}: manca "chi"`);
          if ((c.verso == null) === (c.passi == null)) p.push(`${d}: serve "verso" (un punto della mappa) oppure "passi"`);
          if (c.passi != null && !(Array.isArray(c.passi) && c.passi.every((x) => Array.isArray(x) && x.length === 2 && x.every(Number.isInteger))))
            p.push(`${d}: "passi" deve essere un elenco di coppie [dx, dy] in tile`);
          break;
        case 'guarda': if (!DIREZIONI.includes(c.direzione as string)) p.push(`${d}: direzione non valida`); break;
        case 'attendi': case 'nero': if (!(Number.isInteger(c.ms) && (c.ms as number) >= 0)) p.push(`${d}: "ms" deve essere un intero ≥ 0`); break;
        case 'dissolvenza': if (c.verso !== 'nero' && c.verso !== 'scena') p.push(`${d}: "verso" deve essere "nero" o "scena"`); intero('ms'); break;
        case 'musica': if (c.brano !== null) manca('brano', r.brani); intero('ms'); break;
        case 'scuoti': intero('ms'); break;
        case 'mostra': if (typeof c.chi !== 'string' || typeof c.visibile !== 'boolean') p.push(`${d}: servono "chi" e "visibile"`); break;
        case 'imposta': if (!c.flag || typeof c.flag !== 'object') p.push(`${d}: manca "flag"`); break;
        case 'se':
          p.push(...problemiCondizione(c.condizione, d));
          if (c.allora != null) controlla(c.allora, d + ' → allora');
          if (c.altrimenti != null) controlla(c.altrimenti, d + ' → altrimenti');
          break;
        case 'combattimento': {
          manca('incontro', r.incontri);
          const o = c.obbligato as Record<string, unknown> | undefined;
          if (o != null) {
            const fine = o.fine ?? 'pv_zero';
            if (!['pv_zero', 'turni', 'primo'].includes(fine as string)) p.push(`${d}: obbligato.fine deve essere pv_zero, turni o primo`);
            else if (fine !== 'pv_zero' && !(Number.isInteger(o.turni) && (o.turni as number) >= 1)) p.push(`${d}: obbligato "${fine}" richiede "turni" ≥ 1`);
          }
          break;
        }
        case 'libro': manca('id', r.libri); break;
        case 'riposo': break;
        case 'mappa':
          manca('mappa', r.mappe);
          if (typeof c.partenza !== 'string') p.push(`${d}: manca "partenza"`);
          if (i !== lista.length - 1) p.push(`${d}: il cambio di mappa deve essere l'ultimo comando`);
          break;
        default: p.push(`${d}: comando sconosciuto`);
      }
    });
  };
  for (const [id, lista] of Object.entries(s)) controlla(lista, `scena "${id}"`);
  return p;
}
