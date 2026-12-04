import { readFileSync } from 'node:fs';
import { problemiKit } from '../src/core/dati';

const leggi = (f: string) => JSON.parse(readFileSync(new URL('../public/data/' + f, import.meta.url), 'utf8'));

describe('file di dati', () => {
  it('il kit di Liv è valido', () => {
    expect(problemiKit(leggi('liv_kit.json'))).toEqual([]);
  });

  it('il kit contiene i valori della specifica', () => {
    const k = leggi('liv_kit.json');
    expect(k.liv).toEqual({ hp_max: 220, atk: 30, def: 10, spd: 40, precisione: 4, armatura: 2, linfa_max: 100, linfa_start: 50 });
    expect(k.abilita.scudo_cristallo.sblocco).toEqual({ livello_suggerito: 5, evento_storia: null });
    expect(k.abilita.emorragia.sblocco).toEqual({ livello_suggerito: 10, evento_storia: null });
  });

  it('il controllo trova gli errori di battitura', () => {
    const k = leggi('liv_kit.json');
    k.liv.atk = '30';
    delete k.abilita.parata;
    k.liv.linfa_start = 500;
    const p = problemiKit(k);
    expect(p).toContain('"liv.atk" deve essere un numero');
    expect(p).toContain(`manca l'abilità "parata"`);
    expect(p).toContain('linfa_start supera linfa_max');
  });

  it('il file di prova si legge', () => {
    const p = leggi('prova.json');
    expect(typeof p.titolo).toBe('string');
    expect(Array.isArray(p.righe)).toBe(true);
  });
});
