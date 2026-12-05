import { readFileSync } from 'node:fs';
import type { KitLiv } from '../src/core/dati';
import { archivioInMemoria } from '../src/core/archivio';
import { Salvataggi } from '../src/core/salvataggio';
import { Partita } from '../src/core/partita';
import { confermaBozza, schedaAlLivello, statistiche, tettiTotali, type DatiCrescita } from '../src/core/crescita';
import { attaccoNemico, creaBattaglia, type DatiNemico } from '../src/core/combattimento/battaglia';
import { dadoFisso, precisioneTotale, armaturaTotale, soglia } from '../src/core/combattimento/tiro';

const leggi = (f: string) => JSON.parse(readFileSync(new URL('../public/data/' + f, import.meta.url), 'utf8'));
const kit = (): KitLiv => leggi('liv_kit.json');
const cr = (): DatiCrescita => leggi('crescita.json');
const nemico = (o: Partial<DatiNemico> = {}): DatiNemico => ({ nome: 'P', livello: 15, hp_max: 1000, atk: 50, def: 0, spd: 30,
  precisione: 2, armatura: 3, tag: [], attacchi: [{ id: 'c', nome: 'C', tipo: 'mischia', potenza: 1 }], ...o });

describe('tetti totali: statistica + equipaggiamento (specifica 2bis)', () => {
  it('36. i tetti totali sono Precisione 12 e Armatura 9', () => {
    expect(tettiTotali(cr())).toEqual({ precisione: 12, armatura: 9 });
  });

  it('37. al tetto dei punti (10 / 7) l\'equipaggiamento si somma fino al tetto totale (12 / 9)', () => {
    const c = cr(), k = kit();
    const s = schedaAlLivello(c, 15);
    confermaBozza(k, c, s, { precisione: 6, armatura: 5 });
    const st = statistiche(k, c, s);
    expect([st.precisione, st.armatura]).toEqual([10, 7]);
    const equip = [{ id: 'prova', bonus_precisione: 4, bonus_armatura: 5 }];
    const b = creaBattaglia(k, [{ chiave: 'x', dati: nemico() }], { livello_liv: 15, stat_liv: st, equip_liv: equip, tetti_liv: tettiTotali(c), dado: dadoFisso() });
    expect(precisioneTotale(b.liv)).toBe(12); // 10 + 4 = 14 → 12
    expect(armaturaTotale(b.liv)).toBe(9);    // 7 + 5 = 12 → 9
    // nel tiro: Liv attacca un nemico livello 15 armatura 3 → 10 + 3 − 12 = 1 → soglia minima 2
    expect(soglia(k, b.liv, b.nemici[0])).toBe(2);
    // il nemico attacca Liv: 10 + 9 + 0 − 2 = 17
    expect(soglia(k, b.nemici[0], b.liv)).toBe(17);
  });

  it('38. sotto il tetto totale l\'equipaggiamento si somma per intero', () => {
    const b = creaBattaglia(kit(), [{ chiave: 'x', dati: nemico() }], {
      equip_liv: [{ id: 'stocco_base', bonus_precisione: 1, bonus_armatura: 0 }], tetti_liv: tettiTotali(cr()), dado: dadoFisso() });
    expect(precisioneTotale(b.liv)).toBe(5);
    expect(armaturaTotale(b.liv)).toBe(2);
  });
});

describe('PV tra uno scontro e l\'altro e game over (specifica 3.5)', () => {
  it('39. Liv entra in battaglia con i PV rimasti; senza valore salvato, pieni', () => {
    const b = (hp?: number) => creaBattaglia(kit(), [{ chiave: 'x', dati: nemico() }], { hp_iniziale: hp, dado: dadoFisso() }).liv.hp;
    expect(b()).toBe(220);
    expect(b(73)).toBe(73);
    expect(b(999)).toBe(220);
  });

  it('40. Liv a 0 PV: sconfitta, e la partita torna all\'ultimo salvataggio', () => {
    const p = new Partita(new Salvataggi(archivioInMemoria()));
    p.dati.liv.hp = 150; p.dati.squarcio = 1;
    p.salva(); // punto di salvataggio
    // dopo il salvataggio succedono cose...
    p.dati.liv.livello = 4; p.dati.squarcio = 3; p.dati.liv.hp = 5;
    const b = creaBattaglia(kit(), [{ chiave: 'x', dati: nemico({ atk: 999 }) }], { hp_iniziale: p.dati.liv.hp, dado: dadoFisso(15) });
    attaccoNemico(b, b.nemici[0], b.nemici[0].attacchi[0]);
    expect(b.fine).toBe('sconfitta');
    p.ricarica(); // game over
    expect(p.dati.liv).toMatchObject({ livello: 1, hp: 150 });
    expect(p.dati.squarcio).toBe(1);
  });

  it('la partita in memoria non tocca il salvataggio finché non si salva', () => {
    const s = new Salvataggi(archivioInMemoria());
    const p = new Partita(s);
    p.dati.squarcio = 7;
    expect(s.carica().dati.squarcio).toBe(0);
    p.salva();
    expect(s.carica().dati.squarcio).toBe(7);
  });
});
