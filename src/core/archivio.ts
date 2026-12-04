/**
 * Archivio: dove finiscono i salvataggi.
 * Nel browser è localStorage. Se non è disponibile (navigazione privata, iframe di itch.io
 * con restrizioni, spazio esaurito) si ripiega su un archivio in memoria: il gioco funziona,
 * ma i progressi si perdono chiudendo la pagina. `persistente` lo dice al resto del gioco.
 */
export interface Archivio {
  readonly persistente: boolean;
  leggi(chiave: string): string | null;
  scrivi(chiave: string, valore: string): boolean;
  cancella(chiave: string): void;
}

export function archivioInMemoria(): Archivio {
  const m = new Map<string, string>();
  return {
    persistente: false,
    leggi: (k) => (m.has(k) ? m.get(k)! : null),
    scrivi: (k, v) => { m.set(k, v); return true; },
    cancella: (k) => { m.delete(k); },
  };
}

/** Avvolge uno Storage (localStorage) controllando che funzioni davvero. */
export function archivioDaStorage(storage: Storage | undefined | null): Archivio {
  try {
    if (!storage) return archivioInMemoria();
    const prova = '__liv_prova__';
    storage.setItem(prova, '1');
    storage.removeItem(prova);
  } catch {
    return archivioInMemoria();
  }
  const s = storage;
  return {
    persistente: true,
    leggi: (k) => { try { return s.getItem(k); } catch { return null; } },
    scrivi: (k, v) => { try { s.setItem(k, v); return true; } catch { return false; } },
    cancella: (k) => { try { s.removeItem(k); } catch { /* niente da fare */ } },
  };
}

export function archivioBrowser(): Archivio {
  let storage: Storage | undefined;
  try { storage = globalThis.localStorage; } catch { storage = undefined; }
  return archivioDaStorage(storage);
}
