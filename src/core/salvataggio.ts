import type { Archivio } from './archivio';
import { problemiScheda, schedaNuova, type SchedaLiv } from './crescita';

/**
 * Scheletro del sistema di salvataggio.
 * Per ora contiene ciò che deve sopravvivere tra un combattimento e l'altro:
 * il contatore nascosto `squarcio` (mai mostrato al giocatore), l'eccesso di linfa
 * e i flag di storia (che serviranno anche a sbloccare le abilità).
 */
export const VERSIONE_SALVATAGGIO = 3; // 2: scheda di Liv (livello, esperienza, punti) · 3: posizione sulla mappa e libri
export const CHIAVE_PREDEFINITA = 'gioco_liv_salvataggio_1';

export type ValoreFlag = boolean | number | string;

export interface DatiSalvataggio {
  versione: number;
  creato: string;      // data ISO
  aggiornato: string;  // data ISO
  squarcio: number;
  eccesso_linfa: number;
  flag: Record<string, ValoreFlag>;
  liv: SchedaLiv;
  /** dove si trova Liv; null: partita nuova, si parte dall'inizio indicato in mappe.json */
  posizione: Posizione | null;
  /** archivio dei libri del mondo, nell'ordine in cui sono stati trovati */
  libri: string[];
}

export interface Posizione { mappa: string; x: number; y: number; direzione: 'giu' | 'su' | 'sinistra' | 'destra' }

export type EsitoCaricamento =
  | 'nuovo'            // nessun salvataggio: partita nuova
  | 'caricato'         // salvataggio letto correttamente
  | 'corrotto'         // illeggibile: messo da parte, si riparte da zero
  | 'versione_futura'; // creato da una versione più recente del gioco: non lo tocchiamo

export function salvataggioNuovo(adesso: Date = new Date()): DatiSalvataggio {
  const t = adesso.toISOString();
  return { versione: VERSIONE_SALVATAGGIO, creato: t, aggiornato: t, squarcio: 0, eccesso_linfa: 0, flag: {}, liv: schedaNuova(), posizione: null, libri: [] };
}

const intero = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** Controlla la forma dei dati letti. Restituisce l'elenco dei problemi (vuoto se va bene). */
export function problemiSalvataggio(d: unknown): string[] {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return ['non è un oggetto'];
  const o = d as Record<string, unknown>;
  const p: string[] = [];
  if (!intero(o.versione)) p.push('versione mancante o non valida');
  if (typeof o.creato !== 'string') p.push('data di creazione mancante');
  if (typeof o.aggiornato !== 'string') p.push('data di aggiornamento mancante');
  if (!intero(o.squarcio)) p.push('squarcio non valido');
  if (!intero(o.eccesso_linfa)) p.push('eccesso_linfa non valido');
  if (!o.flag || typeof o.flag !== 'object' || Array.isArray(o.flag)) p.push('flag non validi');
  else for (const [k, v] of Object.entries(o.flag as object))
    if (!['boolean', 'number', 'string'].includes(typeof v)) p.push(`flag "${k}" non valido`);
  p.push(...problemiScheda(o.liv));
  if (!Array.isArray(o.libri) || !o.libri.every((x) => typeof x === 'string')) p.push('libri non validi');
  if (o.posizione !== null) {
    const q = o.posizione as Record<string, unknown> | undefined;
    if (!q || typeof q.mappa !== 'string' || typeof q.x !== 'number' || typeof q.y !== 'number'
        || !['giu', 'su', 'sinistra', 'destra'].includes(q.direzione as string)) p.push('posizione non valida');
  }
  return p;
}

/** Aggiorna salvataggi di versioni precedenti, un passo alla volta. */
export function migra(o: Record<string, unknown>): Record<string, unknown> {
  const m = { ...o };
  if (m.versione === 1) { m.liv = schedaNuova(); m.versione = 2; }
  if (m.versione === 2) { m.posizione = null; m.libri = []; m.versione = 3; }
  return m;
}

export class Salvataggi {
  constructor(private readonly archivio: Archivio, private readonly chiave = CHIAVE_PREDEFINITA) {}

  get persistente(): boolean { return this.archivio.persistente; }

  carica(): { dati: DatiSalvataggio; esito: EsitoCaricamento; problemi: string[] } {
    const grezzo = this.archivio.leggi(this.chiave);
    if (grezzo == null) return { dati: salvataggioNuovo(), esito: 'nuovo', problemi: [] };
    let letto: unknown;
    try { letto = JSON.parse(grezzo); } catch { return this.scarta(grezzo, ['JSON illeggibile']); }
    if (letto && typeof letto === 'object' && typeof (letto as { versione?: unknown }).versione === 'number'
        && (letto as { versione: number }).versione > VERSIONE_SALVATAGGIO)
      return { dati: salvataggioNuovo(), esito: 'versione_futura', problemi: ['salvataggio di una versione più recente'] };
    const migrato = letto && typeof letto === 'object' ? migra(letto as Record<string, unknown>) : letto;
    const problemi = problemiSalvataggio(migrato);
    if (problemi.length) return this.scarta(grezzo, problemi);
    return { dati: migrato as unknown as DatiSalvataggio, esito: 'caricato', problemi: [] };
  }

  /** Scrive il salvataggio. Restituisce false se l'archivio rifiuta (es. spazio esaurito). */
  salva(dati: DatiSalvataggio, adesso: Date = new Date()): boolean {
    const problemi = problemiSalvataggio(dati);
    if (problemi.length) throw new Error('Salvataggio non valido: ' + problemi.join(', '));
    dati.aggiornato = adesso.toISOString();
    return this.archivio.scrivi(this.chiave, JSON.stringify(dati));
  }

  cancella(): void { this.archivio.cancella(this.chiave); }

  /** Un salvataggio illeggibile non si cancella: si mette da parte, per poterlo recuperare a mano. */
  private scarta(grezzo: string, problemi: string[]) {
    this.archivio.scrivi(this.chiave + '_corrotto', grezzo);
    return { dati: salvataggioNuovo(), esito: 'corrotto' as const, problemi };
  }
}
