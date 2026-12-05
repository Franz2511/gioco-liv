import type { ValoreFlag } from './salvataggio';
import { imposta, problemiCondizione, valuta, type Condizione, type StatoStoria } from './storia';

/* =====================================================================================
   Dialoghi letti da file (public/data/dialoghi.json). Un dialogo è un elenco di nodi:
     { "chi": "liv", "testo": "..." }               una battuta (chi può mancare: voce narrante)
     { "scelta": [ { "testo", "vai"?, "imposta"?, "se"? } ] }
     { "etichetta": "nome" }                          punto a cui saltare
     { "vai": "nome" }                                salto
     { "se": condizione, "vai": "nome" }              salto se la condizione è vera
     { "imposta": { "flag": valore } }                accende o cambia flag
     { "fine": true }                                 chiude il dialogo
   ===================================================================================== */

export interface OpzioneScelta { testo: string; vai?: string; imposta?: Record<string, ValoreFlag>; se?: Condizione }

export type Nodo =
  | { chi?: string; testo: string }
  | { scelta: OpzioneScelta[] }
  | { etichetta: string }
  | { se?: Condizione; vai: string }
  | { imposta: Record<string, ValoreFlag> }
  | { fine: true };

export interface FileDialoghi { dialoghi: Record<string, Nodo[]> }

export type Passo =
  | { tipo: 'battuta'; chi: string | null; testo: string }
  | { tipo: 'scelta'; opzioni: { testo: string; indice: number }[] }
  | { tipo: 'fine' };

const LIMITE_PASSI = 10_000; // protezione da salti in cerchio senza battute

/** Esegue un dialogo un passo alla volta. I flag impostati finiscono direttamente nello stato della partita. */
export class Dialogo {
  private i = 0;
  private sceltaAperta: OpzioneScelta[] | null = null;
  private finito = false;

  constructor(private readonly nodi: Nodo[], private readonly stato: StatoStoria) {}

  /** Il prossimo passo da mostrare (battuta, scelta o fine). Salti, condizioni e flag si risolvono qui. */
  avanza(): Passo {
    if (this.sceltaAperta) throw new Error('Il dialogo aspetta una scelta');
    for (let giri = 0; giri < LIMITE_PASSI; giri++) {
      if (this.finito || this.i >= this.nodi.length) { this.finito = true; return { tipo: 'fine' }; }
      const n = this.nodi[this.i++];
      if ('testo' in n) return { tipo: 'battuta', chi: n.chi ?? null, testo: n.testo };
      if ('scelta' in n) {
        const visibili = n.scelta.map((o, indice) => ({ o, indice })).filter((x) => valuta(x.o.se, this.stato));
        if (!visibili.length) continue; // nessuna opzione possibile: si prosegue
        this.sceltaAperta = n.scelta;
        return { tipo: 'scelta', opzioni: visibili.map((x) => ({ testo: x.o.testo, indice: x.indice })) };
      }
      if ('etichetta' in n) continue;
      if ('vai' in n) { if (valuta(n.se, this.stato)) this.salta(n.vai); continue; }
      if ('imposta' in n) { imposta(this.stato.flag, n.imposta); continue; }
      if ('fine' in n) { this.finito = true; return { tipo: 'fine' }; }
    }
    throw new Error('Dialogo in cerchio senza battute');
  }

  /** Risponde alla scelta aperta (indice dell'opzione nel file). */
  scegli(indice: number): void {
    const s = this.sceltaAperta;
    if (!s) throw new Error('Nessuna scelta aperta');
    const o = s[indice];
    if (!o || !valuta(o.se, this.stato)) throw new Error(`Opzione non valida: ${indice}`);
    this.sceltaAperta = null;
    imposta(this.stato.flag, o.imposta);
    if (o.vai) this.salta(o.vai);
  }

  private salta(etichetta: string) {
    const j = this.nodi.findIndex((n) => 'etichetta' in n && n.etichetta === etichetta);
    if (j < 0) throw new Error(`Etichetta inesistente: ${etichetta}`);
    this.i = j + 1;
  }
}

/** Controlli sul file dei dialoghi. `parlanti` sono gli id dei personaggi che possono avere battute. */
export function problemiDialoghi(f: unknown, parlanti: string[]): string[] {
  const p: string[] = [];
  const d = (f as FileDialoghi | null)?.dialoghi;
  if (!d || typeof d !== 'object') return ['manca "dialoghi"'];
  for (const [id, nodi] of Object.entries(d)) {
    const dove = `dialogo "${id}"`;
    if (!Array.isArray(nodi) || !nodi.length) { p.push(`${dove}: deve essere un elenco non vuoto`); continue; }
    const etichette = new Set(nodi.filter((n) => n && 'etichetta' in n).map((n) => (n as { etichetta: string }).etichetta));
    const salto = (e: unknown, dd: string) => { if (typeof e !== 'string' || !etichette.has(e)) p.push(`${dd}: etichetta "${e}" inesistente`); };
    nodi.forEach((n, i) => {
      const dd = `${dove}, nodo ${i + 1}`;
      if (!n || typeof n !== 'object') { p.push(`${dd}: non valido`); return; }
      const o = n as Record<string, unknown>;
      if ('testo' in o) {
        if (typeof o.testo !== 'string' || !o.testo) p.push(`${dd}: testo vuoto`);
        if (o.chi != null && !parlanti.includes(o.chi as string)) p.push(`${dd}: personaggio "${o.chi}" sconosciuto`);
      } else if ('scelta' in o) {
        if (!Array.isArray(o.scelta) || !o.scelta.length) { p.push(`${dd}: scelta senza opzioni`); return; }
        (o.scelta as Record<string, unknown>[]).forEach((op, k) => {
          if (typeof op?.testo !== 'string') p.push(`${dd}, opzione ${k + 1}: testo mancante`);
          if (op?.vai != null) salto(op.vai, `${dd}, opzione ${k + 1}`);
          p.push(...problemiCondizione(op?.se, `${dd}, opzione ${k + 1}`));
        });
      } else if ('vai' in o) { salto(o.vai, dd); p.push(...problemiCondizione(o.se, dd)); }
      else if (!('etichetta' in o) && !('imposta' in o) && !('fine' in o)) p.push(`${dd}: tipo di nodo sconosciuto`);
    });
  }
  return p;
}
