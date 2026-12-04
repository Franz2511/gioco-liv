import { archivioDaStorage, archivioInMemoria } from '../src/core/archivio';
import { Salvataggi, VERSIONE_SALVATAGGIO, CHIAVE_PREDEFINITA, salvataggioNuovo } from '../src/core/salvataggio';

/** Un finto localStorage, opzionalmente rotto. */
function finto(rotto: 'no' | 'sempre' | 'pieno' = 'no'): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => { if (rotto === 'sempre') throw new Error('vietato'); return m.get(k) ?? null; },
    setItem: (k: string, v: string) => {
      if (rotto === 'sempre') throw new Error('vietato');
      if (rotto === 'pieno' && !k.startsWith('__')) throw new Error('QuotaExceededError');
      m.set(k, v);
    },
    removeItem: (k: string) => { m.delete(k); },
  } as Storage;
}

describe('salvataggio', () => {
  it('senza salvataggi si parte da zero', () => {
    const s = new Salvataggi(archivioInMemoria());
    const r = s.carica();
    expect(r.esito).toBe('nuovo');
    expect(r.dati.squarcio).toBe(0);
    expect(r.dati.eccesso_linfa).toBe(0);
    expect(r.dati.versione).toBe(VERSIONE_SALVATAGGIO);
  });

  it('lo squarcio sopravvive tra un caricamento e l\'altro', () => {
    const archivio = archivioDaStorage(finto());
    const a = new Salvataggi(archivio);
    const d = a.carica().dati;
    d.squarcio = 3; d.eccesso_linfa = 7; d.flag['stocco_ricevuto'] = true;
    expect(a.salva(d)).toBe(true);
    const b = new Salvataggi(archivio).carica();
    expect(b.esito).toBe('caricato');
    expect(b.dati.squarcio).toBe(3);
    expect(b.dati.eccesso_linfa).toBe(7);
    expect(b.dati.flag).toEqual({ stocco_ricevuto: true });
  });

  it('un salvataggio illeggibile viene messo da parte, non cancellato', () => {
    const archivio = archivioInMemoria();
    archivio.scrivi(CHIAVE_PREDEFINITA, '{rotto');
    const r = new Salvataggi(archivio).carica();
    expect(r.esito).toBe('corrotto');
    expect(r.dati.squarcio).toBe(0);
    expect(archivio.leggi(CHIAVE_PREDEFINITA + '_corrotto')).toBe('{rotto');
  });

  it('un salvataggio con campi sbagliati è trattato come illeggibile', () => {
    const archivio = archivioInMemoria();
    archivio.scrivi(CHIAVE_PREDEFINITA, JSON.stringify({ ...salvataggioNuovo(), squarcio: -2 }));
    const r = new Salvataggi(archivio).carica();
    expect(r.esito).toBe('corrotto');
    expect(r.problemi).toContain('squarcio non valido');
  });

  it('un salvataggio di una versione più recente non viene toccato', () => {
    const archivio = archivioInMemoria();
    const futuro = JSON.stringify({ ...salvataggioNuovo(), versione: VERSIONE_SALVATAGGIO + 1 });
    archivio.scrivi(CHIAVE_PREDEFINITA, futuro);
    const r = new Salvataggi(archivio).carica();
    expect(r.esito).toBe('versione_futura');
    expect(archivio.leggi(CHIAVE_PREDEFINITA)).toBe(futuro);
  });

  it('se il browser vieta il salvataggio, il gioco continua in memoria', () => {
    const archivio = archivioDaStorage(finto('sempre'));
    expect(archivio.persistente).toBe(false);
    const s = new Salvataggi(archivio);
    const d = s.carica().dati;
    d.squarcio = 1;
    expect(s.salva(d)).toBe(true);
    expect(s.carica().dati.squarcio).toBe(1);
  });

  it('senza localStorage si usa la memoria', () => {
    expect(archivioDaStorage(undefined).persistente).toBe(false);
  });

  it('se lo spazio è esaurito, salva restituisce false senza bloccare il gioco', () => {
    const s = new Salvataggi(archivioDaStorage(finto('pieno')));
    expect(s.salva(s.carica().dati)).toBe(false);
  });

  it('non si possono salvare dati non validi', () => {
    const s = new Salvataggi(archivioInMemoria());
    const d = s.carica().dati;
    d.squarcio = 1.5;
    expect(() => s.salva(d)).toThrow(/squarcio/);
  });
});
