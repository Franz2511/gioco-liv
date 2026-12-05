import type { ValoreFlag } from './salvataggio';

/* =====================================================================================
   Eventi e flag di storia. Le condizioni si scrivono nei file di dati (dialoghi, scene,
   personaggi) e si valutano qui. I flag servono anche a sbloccare le abilità.
   ===================================================================================== */

export type EsitoScontro = 'vittoria' | 'sconfitta' | 'interrotto';

export type Condizione =
  | { flag: string; uguale?: ValoreFlag }   // flag acceso (o uguale a un valore)
  | { non: Condizione }
  | { tutti: Condizione[] }
  | { almeno_uno: Condizione[] }
  | { libro: string }                       // libro già nell'archivio
  | { livello_minimo: number }
  | { esito: EsitoScontro };                // esito dell'ultimo scontro della scena in corso

export interface StatoStoria {
  flag: Record<string, ValoreFlag>;
  libri: string[];
  livello: number;
  /** solo dentro una scena scriptata, dopo un combattimento */
  esito?: EsitoScontro | null;
}

/** Un flag è "acceso" se esiste e non è false, 0 o stringa vuota. */
export function flagAcceso(flag: Record<string, ValoreFlag>, nome: string): boolean {
  const v = flag[nome];
  return v !== undefined && v !== false && v !== 0 && v !== '';
}

export function valuta(c: Condizione | undefined, s: StatoStoria): boolean {
  if (c == null) return true;
  if ('flag' in c) return 'uguale' in c && c.uguale !== undefined ? s.flag[c.flag] === c.uguale : flagAcceso(s.flag, c.flag);
  if ('non' in c) return !valuta(c.non, s);
  if ('tutti' in c) return c.tutti.every((x) => valuta(x, s));
  if ('almeno_uno' in c) return c.almeno_uno.some((x) => valuta(x, s));
  if ('libro' in c) return s.libri.includes(c.libro);
  if ('livello_minimo' in c) return s.livello >= c.livello_minimo;
  if ('esito' in c) return s.esito === c.esito;
  throw new Error('Condizione sconosciuta: ' + JSON.stringify(c));
}

export function imposta(flag: Record<string, ValoreFlag>, valori: Record<string, ValoreFlag> | undefined) {
  if (valori) for (const [k, v] of Object.entries(valori)) flag[k] = v;
}

/** Eventi di storia per lo sblocco delle abilità: i flag accesi. */
export function eventiStoria(flag: Record<string, ValoreFlag>): string[] {
  return Object.keys(flag).filter((k) => flagAcceso(flag, k));
}

/** Controlla la forma di una condizione letta da un file. */
export function problemiCondizione(c: unknown, dove: string): string[] {
  if (c == null) return [];
  if (typeof c !== 'object' || Array.isArray(c)) return [`${dove}: condizione non valida`];
  const o = c as Record<string, unknown>;
  const chiavi = Object.keys(o);
  if ('flag' in o) return typeof o.flag === 'string' && chiavi.every((k) => k === 'flag' || k === 'uguale') ? [] : [`${dove}: condizione "flag" non valida`];
  if ('non' in o) return problemiCondizione(o.non, dove);
  for (const k of ['tutti', 'almeno_uno'])
    if (k in o) return Array.isArray(o[k]) ? (o[k] as unknown[]).flatMap((x) => problemiCondizione(x, dove)) : [`${dove}: "${k}" deve essere un elenco`];
  if ('libro' in o) return typeof o.libro === 'string' ? [] : [`${dove}: "libro" non valido`];
  if ('livello_minimo' in o) return Number.isInteger(o.livello_minimo) ? [] : [`${dove}: "livello_minimo" non valido`];
  if ('esito' in o) return ['vittoria', 'sconfitta', 'interrotto'].includes(o.esito as string) ? [] : [`${dove}: "esito" non valido`];
  return [`${dove}: condizione sconosciuta (${chiavi.join(', ')})`];
}
