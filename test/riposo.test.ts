import { readFileSync } from 'node:fs';
import type { KitLiv } from '../src/core/dati';
import { flussoAttivo, linfaDiPartenza, riposa } from '../src/core/riposo';

const kit = (): KitLiv => JSON.parse(readFileSync(new URL('../public/data/liv_kit.json', import.meta.url), 'utf8'));

describe('riposo e Flusso dell\'Oblio (specifica 3.2)', () => {
  it('33. con il flag attivo, dopo il riposo PV e Linfa sono pieni', () => {
    const r = { hp: 40, hp_max: 260, linfa: 7, linfa_max: 108 };
    riposa(r, true);
    expect(r).toEqual({ hp: 260, hp_max: 260, linfa: 108, linfa_max: 108 });
  });

  it('34. con il flag disattivato, il riposo ricarica i PV ma la Linfa resta invariata', () => {
    const r = { hp: 40, hp_max: 260, linfa: 7, linfa_max: 108 };
    riposa(r, false);
    expect(r).toEqual({ hp: 260, hp_max: 260, linfa: 7, linfa_max: 108 });
  });

  it('il flag vale il predefinito del kit finché la storia non lo cambia', () => {
    expect(kit().passive.flusso_oblio).toEqual({ effetto: 'riposo_ricarica_linfa', attivo: true });
    expect(flussoAttivo(kit(), {})).toBe(true);
    expect(flussoAttivo(kit(), { flusso_oblio_attivo: false })).toBe(false);
  });

  it('35. la Linfa non si azzera tra uno scontro e l\'altro; linfa_start vale solo per il primo', () => {
    expect(linfaDiPartenza(kit(), null, 100)).toBe(50);
    expect(linfaDiPartenza(kit(), 13, 100)).toBe(13);
    expect(linfaDiPartenza(kit(), 0, 100)).toBe(0);
    expect(linfaDiPartenza(kit(), 120, 105)).toBe(105); // se la Linfa massima è scesa (riallocazione)
  });
});
