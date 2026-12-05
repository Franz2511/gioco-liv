import { readFileSync } from 'node:fs';
import type { KitLiv } from '../src/core/dati';
import {
  aggiungiEsperienza, completaNemico, confermaBozza, costoBozza, espBattaglia, espNemico, espPerLivello, problemiCrescita,
  puoAggiungere, rialloca, schedaAlLivello, schedaNuova, statistiche, statNemico, type DatiCrescita, type SchedaLiv,
} from '../src/core/crescita';
import { creaBattaglia, usaAbilita, type DatiNemico } from '../src/core/combattimento/battaglia';
import { dadoFisso } from '../src/core/combattimento/tiro';

const leggi = (f: string) => JSON.parse(readFileSync(new URL('../public/data/' + f, import.meta.url), 'utf8'));
const kit = (): KitLiv => leggi('liv_kit.json');
const cr = (): DatiCrescita => leggi('crescita.json');
const BASE = { hp_max: 220, atk: 30, def: 10, spd: 40, precisione: 4, armatura: 2, linfa_max: 100 };

describe('crescita di Liv (specifica 2bis)', () => {
  it('il file della crescita è valido', () => {
    expect(problemiCrescita(cr())).toEqual([]);
    expect(cr().livello_max).toBe(15);
  });

  it('27. ogni livello dà esattamente 4 punti, +10 PV e +2 Linfa max', () => {
    const c = cr(), s = schedaNuova();
    for (let l = 1; l < 15; l++) {
      const prima = statistiche(kit(), c, s), punti = s.punti_liberi;
      expect(aggiungiEsperienza(c, s, espPerLivello(c, s.livello))).toBe(1);
      const dopo = statistiche(kit(), c, s);
      expect(s.punti_liberi - punti).toBe(4);
      expect(dopo).toEqual({ ...prima, hp_max: prima.hp_max + 10, linfa_max: prima.linfa_max + 2 });
    }
    expect(statistiche(kit(), c, s)).toEqual({ ...BASE, hp_max: 220 + 140, linfa_max: 100 + 28 });
  });

  it('28. non si può superare nessun tetto (VEL 55, Precisione 10, Armatura 7)', () => {
    const c = cr(), k = kit();
    const s: SchedaLiv = { livello: 15, esperienza: 0, punti_liberi: 999, acquisti: {}, linfa: null, hp: null };
    const massimo = (id: string) => { const b: Record<string, number> = {}; while (puoAggiungere(k, c, s, b, id).ok) b[id] = (b[id] ?? 0) + 1; return b; };
    const st = statistiche(k, c, s, { ...massimo('rapidita'), ...massimo('precisione'), ...massimo('armatura') });
    expect([st.spd, st.precisione, st.armatura]).toEqual([55, 10, 7]);
    expect(puoAggiungere(k, c, s, { rapidita: 15 }, 'rapidita')).toEqual({ ok: false, motivo: 'tetto' });
    expect(() => confermaBozza(k, c, s, { rapidita: 16 })).toThrow(/tetto/);
    expect(() => confermaBozza(k, c, s, { armatura: 6 })).toThrow(/tetto/);
    expect(s.acquisti).toEqual({}); // un rifiuto non cambia nulla
    // il tetto vale anche sommando acquisti già confermati
    confermaBozza(k, c, s, { precisione: 6 });
    expect(puoAggiungere(k, c, s, {}, 'precisione')).toEqual({ ok: false, motivo: 'tetto' });
    // senza tetto si può continuare
    expect(puoAggiungere(k, c, s, { forza: 200 }, 'forza').ok).toBe(true);
  });

  it('29. Precisione e Armatura costano 3 punti per +1; gli altri 1 punto', () => {
    const c = cr(), k = kit();
    const s: SchedaLiv = { livello: 2, esperienza: 0, punti_liberi: 4, acquisti: {}, linfa: null, hp: null };
    expect(costoBozza(c, { precisione: 1 })).toBe(3);
    expect(costoBozza(c, { armatura: 1, forza: 1 })).toBe(4);
    expect(puoAggiungere(k, c, s, { forza: 2 }, 'precisione')).toEqual({ ok: false, motivo: 'punti' });
    confermaBozza(k, c, s, { precisione: 1, vigore: 1 });
    expect(s.punti_liberi).toBe(0);
    expect(statistiche(k, c, s)).toMatchObject({ precisione: 5, hp_max: 220 + 10 + 10 });
    expect(() => confermaBozza(k, c, s, { forza: 1 })).toThrow(/Punti/);
  });

  it('ogni attributo dà il suo effetto', () => {
    const c = cr(), k = kit();
    const s: SchedaLiv = { livello: 1, esperienza: 0, punti_liberi: 11, acquisti: {}, linfa: null, hp: null };
    confermaBozza(k, c, s, { vigore: 1, forza: 1, tempra: 1, rapidita: 1, sangue: 1, precisione: 1, armatura: 1 });
    expect(statistiche(k, c, s)).toEqual({ hp_max: 230, atk: 32, def: 11, spd: 41, linfa_max: 105, precisione: 5, armatura: 3 });
  });

  it('i punti si possono tenere da parte', () => {
    const c = cr(), s = schedaNuova();
    aggiungiEsperienza(c, s, espPerLivello(c, 1) + espPerLivello(c, 2));
    expect(s).toMatchObject({ livello: 3, punti_liberi: 8 });
    confermaBozza(kit(), c, s, {});
    expect(s.punti_liberi).toBe(8);
  });

  it('30. dopo la riallocazione: punti = tutti quelli spesi, statistiche = base + crescita automatica', () => {
    const c = cr(), k = kit();
    const s = schedaAlLivello(c, 6); // 20 punti
    const soloCrescita = statistiche(k, c, s);
    confermaBozza(k, c, s, { forza: 5, precisione: 2, armatura: 1 }); // 5 + 6 + 3 = 14
    expect(s.punti_liberi).toBe(6);
    expect(rialloca(c, s)).toBe(14);
    expect(s.punti_liberi).toBe(20);
    expect(s.livello).toBe(6);
    expect(statistiche(k, c, s)).toEqual(soloCrescita);
    expect(soloCrescita).toEqual({ ...BASE, hp_max: 270, linfa_max: 110 });
  });
});

describe('esperienza (specifica 2bis)', () => {
  it('31. dal livello L al successivo servono 20 × L + 10 punti', () => {
    expect([1, 2, 5, 14].map((l) => espPerLivello(cr(), l))).toEqual([30, 50, 110, 290]);
    const s = schedaNuova();
    expect(aggiungiEsperienza(cr(), s, 29)).toBe(0);
    expect(aggiungiEsperienza(cr(), s, 1)).toBe(1);
    expect(s).toMatchObject({ livello: 2, esperienza: 0 });
    expect(aggiungiEsperienza(cr(), s, 125)).toBe(2); // 50 + 70, avanzano 5
    expect(s).toMatchObject({ livello: 4, esperienza: 5 });
  });

  it('31. un nemico dà 8 × livello, +50% se creatura dello squarcio', () => {
    expect(espNemico(cr(), 3, false)).toBe(24);
    expect(espNemico(cr(), 3, true)).toBe(36);
    expect(espNemico(cr(), 1, true)).toBe(12);
  });

  it('al livello 15 non si sale oltre e l\'esperienza non si accumula', () => {
    const s = schedaNuova();
    aggiungiEsperienza(cr(), s, 1e6);
    expect(s).toMatchObject({ livello: 15, esperienza: 0, punti_liberi: 56 });
    expect(aggiungiEsperienza(cr(), s, 500)).toBe(0);
    expect(s.esperienza).toBe(0);
  });

  it('una battaglia vinta dà l\'esperienza dei nemici sconfitti; una persa niente', () => {
    const c = cr();
    const n = (tag: string[]): DatiNemico => completaNemico(c, { nome: 'P', livello: 'come_liv', hp_max: 1, atk: 1, def: 0, spd: 1, tag,
      attacchi: [{ id: 'a', nome: 'A', tipo: 'mischia', potenza: 1 }] }, 4);
    const b = creaBattaglia(kit(), [{ chiave: 'a', dati: n([]) }, { chiave: 'b', dati: n(['squarcio']) }], { livello_liv: 4, dado: dadoFisso(15, 15) });
    usaAbilita(b, 'stocco', { bersaglio: 'n0' });
    expect(espBattaglia(c, b)).toBe(0); // non è ancora finita
    usaAbilita(b, 'stocco', { bersaglio: 'n1' });
    expect(espBattaglia(c, b)).toBe(32 + 48);
  });
});

describe('nemici (specifica 7ter)', () => {
  it('32. Precisione e Armatura dei nemici seguono il livello', () => {
    const c = cr();
    const righe = [1, 3, 4, 5, 7, 9, 13, 15].map((l) => [l, statNemico(c, l, false), statNemico(c, l, true)]);
    expect(righe).toEqual([
      [1, { precisione: 2, armatura: 3 }, { precisione: 3, armatura: 1 }],
      [3, { precisione: 2, armatura: 3 }, { precisione: 3, armatura: 1 }],
      [4, { precisione: 3, armatura: 3 }, { precisione: 4, armatura: 1 }],
      [5, { precisione: 3, armatura: 4 }, { precisione: 4, armatura: 2 }],
      [7, { precisione: 4, armatura: 4 }, { precisione: 5, armatura: 2 }],
      [9, { precisione: 4, armatura: 5 }, { precisione: 5, armatura: 3 }],
      [13, { precisione: 6, armatura: 6 }, { precisione: 7, armatura: 4 }],
      [15, { precisione: 6, armatura: 6 }, { precisione: 7, armatura: 4 }],
    ]);
  });

  it('completaNemico usa il livello di Liv e la formula, ma rispetta valori scritti nei dati', () => {
    const d: DatiNemico = { nome: 'P', livello: 'come_liv', hp_max: 1, atk: 1, def: 0, spd: 1, tag: [], attacchi: [] };
    expect(completaNemico(cr(), d, 7)).toMatchObject({ livello: 7, precisione: 4, armatura: 4 });
    expect(completaNemico(cr(), { ...d, livello: 2, armatura: 9 }, 7)).toMatchObject({ livello: 2, precisione: 2, armatura: 9 });
  });

  it('un nemico senza Precisione o Armatura non entra in battaglia senza passare dalla formula', () => {
    const d: DatiNemico = { nome: 'P', livello: 1, hp_max: 1, atk: 1, def: 0, spd: 1, tag: [], attacchi: [] };
    expect(() => creaBattaglia(kit(), [{ chiave: 'x', dati: d }], { dado: dadoFisso() })).toThrow(/completaNemico/);
  });
});

describe('Liv in battaglia con la crescita', () => {
  it('le statistiche calcolate entrano in battaglia', () => {
    const c = cr(), k = kit();
    const s = schedaAlLivello(c, 5);
    confermaBozza(k, c, s, { forza: 4, precisione: 4 });
    const n = completaNemico(c, { nome: 'P', livello: 'come_liv', hp_max: 9, atk: 1, def: 0, spd: 1, tag: [], attacchi: [] }, 5);
    const b = creaBattaglia(k, [{ chiave: 'x', dati: n }], { livello_liv: 5, stat_liv: statistiche(k, c, s), dado: dadoFisso() });
    expect(b.liv).toMatchObject({ livello: 5, hp: 260, hp_max: 260, atk: 38, precisione: 8, linfa_max: 108, linfa: 50 });
  });
});
