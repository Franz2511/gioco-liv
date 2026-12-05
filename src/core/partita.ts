import { Salvataggi, type DatiSalvataggio, type EsitoCaricamento } from './salvataggio';

/**
 * La partita in corso, in memoria. Tutto ciò che accade (scontri, esperienza, punti, squarcio)
 * cambia questa copia; nel browser finisce solo a un punto di salvataggio (salva()).
 * Game over: ricarica() riporta la partita all'ultimo salvataggio.
 */
export class Partita {
  dati!: DatiSalvataggio;
  ultimoEsito: EsitoCaricamento = 'nuovo';

  constructor(private readonly salvataggi: Salvataggi) { this.ricarica(); }

  get persistente() { return this.salvataggi.persistente; }

  /** Riprende dall'ultimo salvataggio (o da una partita nuova se non ce n'è). */
  ricarica(): EsitoCaricamento {
    const r = this.salvataggi.carica();
    this.dati = structuredClone(r.dati);
    this.ultimoEsito = r.esito;
    return r.esito;
  }

  /** Punto di salvataggio. Restituisce false se il browser rifiuta (la partita continua comunque). */
  salva(): boolean {
    return this.salvataggi.salva(this.dati);
  }
}
