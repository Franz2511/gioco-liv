import { Dialogo, problemiDialoghi, type Nodo } from '../src/core/dialogo';
import { esegui, problemiScene, type Comando, type Esecutore } from '../src/core/regia';
import { eventiStoria, problemiCondizione, valuta, type StatoStoria } from '../src/core/storia';

const stato = (o: Partial<StatoStoria> = {}): StatoStoria => ({ flag: {}, libri: [], livello: 1, ...o });

describe('condizioni e flag di storia', () => {
  it('flag acceso, uguale, non, tutti, almeno_uno', () => {
    const s = stato({ flag: { a: true, b: false, n: 2, z: 0 } });
    expect(valuta({ flag: 'a' }, s)).toBe(true);
    expect(valuta({ flag: 'b' }, s)).toBe(false);
    expect(valuta({ flag: 'z' }, s)).toBe(false);
    expect(valuta({ flag: 'mai_visto' }, s)).toBe(false);
    expect(valuta({ flag: 'n', uguale: 2 }, s)).toBe(true);
    expect(valuta({ non: { flag: 'a' } }, s)).toBe(false);
    expect(valuta({ tutti: [{ flag: 'a' }, { flag: 'n' }] }, s)).toBe(true);
    expect(valuta({ almeno_uno: [{ flag: 'b' }, { flag: 'z' }] }, s)).toBe(false);
    expect(valuta(undefined, s)).toBe(true);
  });

  it('libri, livello ed esito dello scontro', () => {
    const s = stato({ libri: ['l1'], livello: 5, esito: 'sconfitta' });
    expect(valuta({ libro: 'l1' }, s)).toBe(true);
    expect(valuta({ libro: 'l2' }, s)).toBe(false);
    expect(valuta({ livello_minimo: 5 }, s)).toBe(true);
    expect(valuta({ livello_minimo: 6 }, s)).toBe(false);
    expect(valuta({ esito: 'sconfitta' }, s)).toBe(true);
  });

  it('gli eventi di storia per lo sblocco delle abilità sono i flag accesi', () => {
    expect(eventiStoria({ a: true, b: false, c: 'x', d: 0 }).sort()).toEqual(['a', 'c']);
  });

  it('una condizione scritta male viene segnalata', () => {
    expect(problemiCondizione({ flag: 'a' }, 'x')).toEqual([]);
    expect(problemiCondizione({ fleg: 'a' }, 'x')).toHaveLength(1);
    expect(problemiCondizione({ tutti: [{ libro: 3 }] }, 'x')).toHaveLength(1);
  });
});

describe('dialoghi', () => {
  const nodi: Nodo[] = [
    { chi: 'png', testo: 'uno' },
    { se: { flag: 'visto' }, vai: 'dopo' },
    { testo: 'prima volta' },
    { imposta: { visto: true } },
    { scelta: [{ testo: 'A', vai: 'a', imposta: { scelto: 'A' } }, { testo: 'B', vai: 'b' }, { testo: 'nascosta', se: { flag: 'mai' } }] },
    { etichetta: 'a' }, { chi: 'liv', testo: 'ramo A' }, { fine: true },
    { etichetta: 'b' }, { testo: 'ramo B' }, { fine: true },
    { etichetta: 'dopo' }, { testo: 'di nuovo tu' },
  ];

  it('battute in ordine, flag impostati, scelta con salto', () => {
    const s = stato();
    const d = new Dialogo(nodi, s);
    expect(d.avanza()).toEqual({ tipo: 'battuta', chi: 'png', testo: 'uno' });
    expect(d.avanza()).toEqual({ tipo: 'battuta', chi: null, testo: 'prima volta' });
    const sc = d.avanza();
    expect(sc).toEqual({ tipo: 'scelta', opzioni: [{ testo: 'A', indice: 0 }, { testo: 'B', indice: 1 }] }); // la nascosta non compare
    expect(s.flag.visto).toBe(true);
    expect(() => d.avanza()).toThrow(); // aspetta la scelta
    d.scegli(0);
    expect(s.flag.scelto).toBe('A');
    expect(d.avanza()).toEqual({ tipo: 'battuta', chi: 'liv', testo: 'ramo A' });
    expect(d.avanza()).toEqual({ tipo: 'fine' });
    expect(d.avanza()).toEqual({ tipo: 'fine' });
  });

  it('una condizione cambia il dialogo la seconda volta', () => {
    const s = stato({ flag: { visto: true } });
    const d = new Dialogo(nodi, s);
    d.avanza();
    expect(d.avanza()).toEqual({ tipo: 'battuta', chi: null, testo: 'di nuovo tu' });
    expect(d.avanza()).toEqual({ tipo: 'fine' });
  });

  it('non si può scegliere un\'opzione nascosta o inesistente', () => {
    const d = new Dialogo(nodi, stato());
    d.avanza(); d.avanza(); d.avanza();
    expect(() => d.scegli(2)).toThrow();
    expect(() => d.scegli(9)).toThrow();
  });

  it('un salto in cerchio senza battute non blocca il gioco', () => {
    const d = new Dialogo([{ etichetta: 'x' }, { vai: 'x' }], stato());
    expect(() => d.avanza()).toThrow(/cerchio/);
  });

  it('controlli sul file: etichette, personaggi e nodi sconosciuti', () => {
    expect(problemiDialoghi({ dialoghi: { d: nodi } }, ['png', 'liv'])).toEqual([]);
    const p = problemiDialoghi({ dialoghi: { d: [{ chi: 'chi?', testo: 'x' }, { vai: 'manca' }, { boh: 1 }], v: [] } }, ['liv']);
    expect(p).toHaveLength(4);
  });
});

/** Esecutore finto: registra le azioni in ordine. */
function finto(esiti: ('vittoria' | 'sconfitta' | 'interrotto')[] = []) {
  const log: string[] = [];
  const x: Esecutore = {
    dialogo: async (id) => { log.push('dialogo ' + id); },
    muovi: async (chi, c) => { await Promise.resolve(); log.push(`muovi ${chi} ${c.verso ?? JSON.stringify(c.passi)}`); },
    guarda: (chi, d) => { log.push(`guarda ${chi} ${d}`); },
    attendi: async (ms) => { log.push('attendi ' + ms); },
    dissolvenza: async (v, ms) => { log.push(`dissolvenza ${v} ${ms}`); },
    nero: async (ms, t) => { log.push(`nero ${ms} ${t ?? ''}`.trim()); },
    musica: (b, ms) => { log.push(`musica ${b} ${ms}`); },
    scuoti: async (ms) => { log.push('scuoti ' + ms); },
    mostra: (chi, v) => { log.push(`mostra ${chi} ${v}`); },
    combattimento: async (inc, o) => { log.push(`combattimento ${inc} ${o ? JSON.stringify(o) : 'normale'}`); return esiti.shift() ?? 'vittoria'; },
    libro: async (id) => { log.push('libro ' + id); },
    riposo: async () => { log.push('riposo'); },
    mappa: async (m, p) => { log.push(`mappa ${m} ${p}`); },
  };
  return { x, log };
}

describe('scene scriptate', () => {
  it('i comandi si eseguono in ordine, ognuno dopo la fine del precedente', async () => {
    const { x, log } = finto();
    const s = stato();
    await esegui([
      { fai: 'musica', brano: 'tensione' },
      { fai: 'dissolvenza', verso: 'nero' },
      { fai: 'muovi', chi: 'png', verso: 'porta' },
      { fai: 'guarda', chi: 'liv', direzione: 'su' },
      { fai: 'dialogo', id: 'd1' },
      { fai: 'nero', ms: 1000, testo: 'voce' },
      { fai: 'imposta', flag: { fatto: true } },
      { fai: 'dissolvenza', verso: 'scena', ms: 300 },
    ], x, s);
    expect(log).toEqual(['musica tensione 1500', 'dissolvenza nero 600', 'muovi png porta', 'guarda liv su', 'dialogo d1', 'nero 1000 voce', 'dissolvenza scena 300']);
    expect(s.flag.fatto).toBe(true);
  });

  it('"se" sceglie il ramo in base ai flag', async () => {
    const { x, log } = finto();
    const c: Comando[] = [{ fai: 'se', condizione: { flag: 'k' }, allora: [{ fai: 'dialogo', id: 'si' }], altrimenti: [{ fai: 'dialogo', id: 'no' }] }];
    await esegui(c, x, stato());
    await esegui(c, x, stato({ flag: { k: true } }));
    expect(log).toEqual(['dialogo no', 'dialogo si']);
  });

  it('dopo un combattimento obbligato la scena prosegue e può leggere l\'esito', async () => {
    const { x, log } = finto(['sconfitta']);
    const s = stato();
    await esegui([
      { fai: 'combattimento', incontro: 'verme', obbligato: { fine: 'pv_zero' } },
      { fai: 'se', condizione: { esito: 'sconfitta' }, allora: [{ fai: 'dialogo', id: 'dopo_sconfitta' }] },
      { fai: 'imposta', flag: { scontro_fatto: true } },
    ], x, s);
    expect(log).toEqual(['combattimento verme {"fine":"pv_zero"}', 'dialogo dopo_sconfitta']);
    expect(s.flag.scontro_fatto).toBe(true);
  });

  it('"muovi" con aspetta: false non ferma la scena', async () => {
    const { x, log } = finto();
    await esegui([{ fai: 'muovi', chi: 'png', verso: 'p', aspetta: false }, { fai: 'dialogo', id: 'd' }], x, stato());
    expect(log[0]).toBe('dialogo d'); // il movimento finisce dopo
  });

  it('il cambio di mappa chiude la scena', async () => {
    const { x, log } = finto();
    await esegui([{ fai: 'mappa', mappa: 'm2', partenza: 'p' }, { fai: 'dialogo', id: 'mai' }], x, stato());
    expect(log).toEqual(['mappa m2 p']);
  });

  it('controlli sul file delle scene', () => {
    const r = { dialoghi: ['d'], incontri: ['i'], brani: ['b'], libri: ['l'], mappe: ['m'] };
    expect(problemiScene({ scene: { s: [
      { fai: 'dialogo', id: 'd' }, { fai: 'musica', brano: null }, { fai: 'combattimento', incontro: 'i', obbligato: { fine: 'primo', turni: 3 } },
      { fai: 'se', condizione: { flag: 'x' }, allora: [{ fai: 'libro', id: 'l' }] }, { fai: 'mappa', mappa: 'm', partenza: 'p' },
    ] } }, r)).toEqual([]);
    const p = problemiScene({ scene: { s: [
      { fai: 'dialogo', id: 'zz' }, { fai: 'mappa', mappa: 'm', partenza: 'p' }, { fai: 'combattimento', incontro: 'i', obbligato: { fine: 'turni' } },
      { fai: 'muovi', chi: 'x' }, { fai: 'balla' }, { fai: 'se', condizione: { flag: 'x' }, allora: [{ fai: 'musica', brano: 'zz' }] },
    ] } }, r);
    expect(p).toHaveLength(6);
  });
});
