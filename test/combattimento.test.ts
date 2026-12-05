import { readFileSync } from 'node:fs';
import type { KitLiv } from '../src/core/dati';
import { problemiNemici } from '../src/core/dati';
import {
  anteprimaTurni, attaccoNemico, candidati, colpisciLiv, creaBattaglia, dannoBase, disponibile, inizioTurno,
  menu, prossimoTurno, usaAbilita, type DatiNemico, type OpzioniBattaglia,
} from '../src/core/combattimento/battaglia';
import { dadoFisso, esitoTiro, soglia } from '../src/core/combattimento/tiro';
import type { Evento, Nemico } from '../src/core/combattimento/tipi';

const leggi = (f: string) => JSON.parse(readFileSync(new URL('../public/data/' + f, import.meta.url), 'utf8'));
const kit = (): KitLiv => leggi('liv_kit.json');

/** Nemico di prova: valori semplici, sovrascrivibili. */
function nemico(o: Partial<DatiNemico> = {}): DatiNemico {
  return { nome: 'Prova', livello: 'come_liv', hp_max: 1000, atk: 50, def: 0, spd: 30, precisione: 2, armatura: 3, tag: [],
    attacchi: [{ id: 'colpo', nome: 'Colpo', tipo: 'mischia', potenza: 1 }], ...o };
}
const squarcio = (o: Partial<DatiNemico> = {}) => nemico({ tag: ['squarcio'], precisione: 3, armatura: 1, ...o });

function battaglia(nemici: DatiNemico[], o: Partial<OpzioniBattaglia> = {}, k = kit()) {
  return creaBattaglia(k, nemici.map((dati, i) => ({ chiave: 'n' + i, dati })), { dado: dadoFisso(), ...o });
}
const danni = (ev: Evento[], a: string) => ev.filter((e) => e.t === 'danno' && e.a === a) as Extract<Evento, { t: 'danno' }>[];
const COLPISCE = 15; // tiro che supera ogni soglia normale senza essere critico
const MANCA = 1;

describe('criteri di verifica della specifica (sezione 9)', () => {
  it('1. Stocco su nemico normale con 3 Ferite: le cariche restano 3', () => {
    const b = battaglia([nemico()], { dado: dadoFisso(COLPISCE) });
    b.nemici[0].ferite = 3;
    usaAbilita(b, 'stocco', { bersaglio: 'n0' });
    expect(b.nemici[0].ferite).toBe(3);
  });

  it('2. Stocco su creatura dello squarcio con 3 Ferite: le cariche diventano 4', () => {
    const b = battaglia([squarcio()], { dado: dadoFisso(COLPISCE) });
    b.nemici[0].ferite = 3;
    usaAbilita(b, 'stocco', { bersaglio: 'n0' });
    expect(b.nemici[0].ferite).toBe(4);
  });

  it('3. Lama di sangue con fonte a 3 Ferite: potenza 2.4, la fonte torna a 0', () => {
    const b = battaglia([nemico(), nemico()], { dado: dadoFisso(COLPISCE) });
    b.nemici[0].ferite = 3;
    const ev = usaAbilita(b, 'lama_di_sangue', { fonte: 'n0', bersaglio: 'n1' });
    const d = danni(ev, 'n1')[0];
    expect(d.potenza).toBe(2.4);
    expect(d.valore).toBe(dannoBase(2.4, 30, 0)); // 72
    expect(b.nemici[0].ferite).toBe(0);
  });

  it('4. Assorbire su un nemico senza Ferita: non selezionabile', () => {
    const b = battaglia([nemico(), nemico()]);
    expect(disponibile(b, 'assorbire')).toEqual({ ok: false, motivo: 'nessun_ferito' });
    b.nemici[0].ferite = 1;
    expect(candidati(b, 'assorbire', 'bersaglio').map((n) => n.id)).toEqual(['n0']);
    expect(() => usaAbilita(b, 'assorbire', { bersaglio: 'n1' })).toThrow();
  });

  it('5. Linfa 95, Assorbire recupera 20: Linfa 100, eccesso 15 → squarcio +1, eccesso 5', () => {
    const b = battaglia([nemico({ def: 4 })], { dado: dadoFisso(COLPISCE) });
    b.liv.atk = 40; // 0.6 × 40 − 4 = 20
    b.liv.linfa = 95;
    b.nemici[0].ferite = 1;
    const ev = usaAbilita(b, 'assorbire', { bersaglio: 'n0' });
    expect(ev).toContainEqual({ t: 'linfa', valore: 20, entrata: 5 });
    expect(b.liv.linfa).toBe(100);
    expect(b.progressi.squarcio).toBe(1);
    expect(b.progressi.eccesso_linfa).toBe(5);
  });

  it('6. Parata attiva, attacco in mischia da 40: Liv subisce 20, contrattacco e 1 Ferita', () => {
    const b = battaglia([nemico()], { dado: dadoFisso(COLPISCE, COLPISCE) }); // 1·50 − 10 = 40
    b.liv.parata = true;
    const ev = attaccoNemico(b, b.nemici[0], b.nemici[0].attacchi[0]);
    expect(b.liv.hp).toBe(220 - 20);
    expect(ev.some((e) => e.t === 'contrattacco')).toBe(true);
    expect(danni(ev, 'n0')[0].valore).toBe(dannoBase(0.5, 30, 0));
    expect(b.nemici[0].ferite).toBe(1);
  });

  it('7. Nessun aumento di Linfa all\'inizio del turno di Liv', () => {
    const b = battaglia([nemico()]);
    for (let i = 0; i < 5; i++) expect(inizioTurno(b, b.liv).some((e) => e.t === 'linfa')).toBe(false);
    expect(b.liv.linfa).toBe(50);
    b.liv.linfa = 100;
    inizioTurno(b, b.liv);
    expect(b.progressi).toEqual({ squarcio: 0, eccesso_linfa: 0 });
  });

  it('8. Il danno minimo di qualsiasi attacco è sempre 1', () => {
    expect(dannoBase(0.1, 1, 999)).toBe(1);
    const b = battaglia([nemico({ def: 999 })], { dado: dadoFisso(COLPISCE) });
    const ev = usaAbilita(b, 'stocco', { bersaglio: 'n0' });
    expect(danni(ev, 'n0')[0].valore).toBe(1);
    const c = battaglia([nemico({ atk: 1 })], { dado: dadoFisso(COLPISCE) });
    attaccoNemico(c, c.nemici[0], c.nemici[0].attacchi[0]);
    expect(c.liv.hp).toBe(219);
  });

  it('9. Scudo di cristallo con fonte a 2 Ferite: scudo 50, la fonte torna a 0', () => {
    const b = battaglia([nemico()], { livello_liv: 5 });
    b.nemici[0].ferite = 2;
    usaAbilita(b, 'scudo_cristallo', { fonte: 'n0' });
    expect(b.liv.scudo).toEqual({ valore: 50, turni: 3 });
    expect(b.nemici[0].ferite).toBe(0);
  });

  it('10. Scudo 50 con Parata, attacco da 40: dimezzato a 20, scudo 30, PV invariati', () => {
    const b = battaglia([nemico({ attacchi: [{ id: 'l', nome: 'Lancio', tipo: 'distanza', potenza: 1 }] })], { dado: dadoFisso(COLPISCE) });
    b.liv.parata = true;
    b.liv.scudo = { valore: 50, turni: 3 };
    attaccoNemico(b, b.nemici[0], b.nemici[0].attacchi[0]);
    expect(b.liv.scudo).toEqual({ valore: 30, turni: 3 });
    expect(b.liv.hp).toBe(220);
  });

  it('11. Emorragia: A (3 Ferite) potenza 2.0, B (1) potenza 1.2, C (0) niente; A e B tornano a 0', () => {
    const b = battaglia([nemico(), nemico(), nemico()], { livello_liv: 10 });
    b.liv.linfa = 100;
    b.nemici[0].ferite = 3; b.nemici[1].ferite = 1;
    const ev = usaAbilita(b, 'emorragia');
    expect(danni(ev, 'n0')[0].potenza).toBe(2);
    expect(danni(ev, 'n1')[0].potenza).toBe(1.2);
    expect(danni(ev, 'n2')).toEqual([]);
    expect(b.nemici[2].hp).toBe(1000);
    expect(b.nemici.map((n) => n.ferite)).toEqual([0, 0, 0]);
  });

  it('12. Abilità con sblocco non soddisfatto: non compare nel menu', () => {
    const ids = (l: number) => menu(battaglia([nemico()], { livello_liv: l })).map((v) => v.id);
    expect(ids(1)).toEqual(['stocco', 'assorbire', 'lama_di_sangue', 'parata']);
    expect(ids(5)).toContain('scudo_cristallo');
    expect(ids(5)).not.toContain('emorragia');
    expect(ids(10)).toContain('emorragia');
  });

  it('13. Liv liv. 3, precisione 4, nessun equip, contro nemico liv. 3 armatura 3: soglia 9', () => {
    const b = battaglia([nemico({ livello: 3, armatura: 3 })], { livello_liv: 3 });
    expect(b.liv.equip).toEqual([]);
    expect(soglia(b.kit, b.liv, b.nemici[0])).toBe(9);
  });

  it('14. Stesso attacco contro nemico liv. 10: differenza limitata a +5, soglia 14', () => {
    const b = battaglia([nemico({ livello: 10, armatura: 3 })], { livello_liv: 3 });
    expect(soglia(b.kit, b.liv, b.nemici[0])).toBe(14);
  });

  it('15. Soglia calcolata 0 diventa 2; soglia calcolata 25 diventa 20', () => {
    const b = battaglia([nemico({ livello: 1, armatura: 0 })]);
    b.liv.precisione = 10; // 10 + 0 + 0 − 10 = 0
    expect(soglia(b.kit, b.liv, b.nemici[0])).toBe(2);
    b.liv.precisione = 0;
    b.nemici[0].armatura = 15; // 10 + 15 + 0 − 0 = 25
    expect(soglia(b.kit, b.liv, b.nemici[0])).toBe(20);
  });

  it('16. Tiro 1 con soglia 2: mancato. Tiro 20 con soglia 20: critico, danno ×2', () => {
    expect(esitoTiro(kit(), 1, 2)).toBe('mancato');
    expect(esitoTiro(kit(), 20, 20)).toBe('critico');
    const b = battaglia([nemico({ armatura: 50 })], { dado: dadoFisso(20) });
    expect(soglia(b.kit, b.liv, b.nemici[0])).toBe(20);
    const ev = usaAbilita(b, 'stocco', { bersaglio: 'n0' });
    expect(danni(ev, 'n0')[0]).toMatchObject({ valore: 60, critico: true });
  });

  it('17. Lama di sangue mancata con fonte a 3 Ferite: 15 Linfa spese, fonte resta a 3, nessun danno', () => {
    const b = battaglia([nemico(), nemico()], { dado: dadoFisso(MANCA) });
    b.nemici[0].ferite = 3;
    const ev = usaAbilita(b, 'lama_di_sangue', { fonte: 'n0', bersaglio: 'n1' });
    expect(b.liv.linfa).toBe(35);
    expect(b.nemici[0].ferite).toBe(3);
    expect(danni(ev, 'n1')).toEqual([]);
    expect(b.nemici[1].hp).toBe(1000);
  });

  it('18. Emorragia e danno da Ferita non eseguono mai il tiro', () => {
    const dado = dadoFisso(); // qualsiasi tiro farebbe fallire il test
    const b = battaglia([nemico(), nemico()], { livello_liv: 10, dado });
    b.liv.linfa = 100;
    b.nemici[0].ferite = 2; b.nemici[1].ferite = 3;
    inizioTurno(b, b.nemici[1]);
    usaAbilita(b, 'emorragia');
    expect(dado.usati()).toBe(0);
  });

  it('19. Parata attiva, contrattacco mancato: danno dimezzato, nessuna Ferita', () => {
    const b = battaglia([nemico()], { dado: dadoFisso(COLPISCE, MANCA) });
    b.liv.parata = true;
    const ev = attaccoNemico(b, b.nemici[0], b.nemici[0].attacchi[0]);
    expect(b.liv.hp).toBe(200);
    expect(ev.some((e) => e.t === 'contrattacco')).toBe(true);
    expect(b.nemici[0].ferite).toBe(0);
    expect(b.nemici[0].hp).toBe(1000);
  });

  it('20. Parata attiva, colpo da 1: Liv subisce 1, non 0', () => {
    const b = battaglia([nemico()]);
    b.liv.parata = true;
    expect(colpisciLiv(b, 1, false, [])).toBe(1);
    expect(b.liv.hp).toBe(219);
  });

  it('21. Critico da 40 con Parata e Scudo 50: 80 → 40, scudo scende a 10, PV invariati', () => {
    const b = battaglia([nemico({ attacchi: [{ id: 'l', nome: 'Lancio', tipo: 'distanza', potenza: 1 }] })], { dado: dadoFisso(20) });
    b.liv.parata = true;
    b.liv.scudo = { valore: 50, turni: 3 };
    attaccoNemico(b, b.nemici[0], b.nemici[0].attacchi[0]);
    expect(b.liv.scudo?.valore).toBe(10);
    expect(b.liv.hp).toBe(220);
  });

  it('22. Assorbire critico contro creatura dello squarcio: danno base ×2 ×2; Linfa = danno; PV = 25%', () => {
    const b = battaglia([squarcio({ def: 0 })], { dado: dadoFisso(20) });
    b.nemici[0].ferite = 1;
    b.liv.hp = 100;
    b.liv.linfa = 0;
    const base = dannoBase(0.6, 30, 0); // 18
    const ev = usaAbilita(b, 'assorbire', { bersaglio: 'n0' });
    expect(danni(ev, 'n0')[0].valore).toBe(base * 4); // 72
    expect(b.liv.linfa).toBe(72);
    expect(b.liv.hp).toBe(100 + Math.floor(72 * 0.25)); // +18
  });

  it('26. Assorbire su un nemico con 10 PV e danno calcolato 18: Linfa +10, PV +2', () => {
    const b = battaglia([nemico({ def: 0 })], { dado: dadoFisso(COLPISCE) });
    b.nemici[0].hp = 10; b.nemici[0].ferite = 1;
    b.liv.hp = 100; b.liv.linfa = 0;
    const ev = usaAbilita(b, 'assorbire', { bersaglio: 'n0' });
    expect(ev).toContainEqual({ t: 'linfa', valore: 10, entrata: 10 });
    expect(b.liv.linfa).toBe(10);
    expect(b.liv.hp).toBe(102);
    expect(b.fine).toBe('vittoria');
  });

  it('23. Scudo di cristallo: contatore 3, sparisce dopo tre inizi di turno di Liv', () => {
    const b = battaglia([nemico()], { livello_liv: 5 });
    b.nemici[0].ferite = 1;
    usaAbilita(b, 'scudo_cristallo', { fonte: 'n0' });
    expect(b.liv.scudo?.turni).toBe(3);
    inizioTurno(b, b.liv); expect(b.liv.scudo?.turni).toBe(2);
    inizioTurno(b, b.liv); expect(b.liv.scudo?.turni).toBe(1);
    const ev = inizioTurno(b, b.liv);
    expect(b.liv.scudo).toBeNull();
    expect(ev).toContainEqual({ t: 'scudo_scaduto' });
  });

  it('24. Abilità con livello ed evento: basta uno dei due', () => {
    const k = kit();
    k.abilita.emorragia.sblocco = { livello_suggerito: 10, evento_storia: 'prova_evento' };
    const ha = (o: Partial<OpzioniBattaglia>) => menu(battaglia([nemico()], o, k)).some((v) => v.id === 'emorragia');
    expect(ha({ livello_liv: 1 })).toBe(false);
    expect(ha({ livello_liv: 1, eventi_storia: ['prova_evento'] })).toBe(true);
    expect(ha({ livello_liv: 10 })).toBe(true);
  });

  it('25. Attacco nemico di tipo linfa con Parata: dimezzato, nessun contrattacco', () => {
    const dado = dadoFisso(COLPISCE);
    const b = battaglia([nemico({ attacchi: [{ id: 'r', nome: 'Risucchio', tipo: 'linfa', potenza: 1 }] })], { dado });
    b.liv.parata = true;
    const ev = attaccoNemico(b, b.nemici[0], b.nemici[0].attacchi[0]);
    expect(b.liv.hp).toBe(200);
    expect(ev.some((e) => e.t === 'contrattacco')).toBe(false);
    expect(dado.usati()).toBe(1);
  });
});

describe('altre regole', () => {
  it('41. Ferita: con ATK 30, 3 cariche = 18 danni per turno (6 a carica), ignora la difesa', () => {
    const b = battaglia([nemico({ hp_max: 200, def: 999 })], { dado: dadoFisso(COLPISCE, COLPISCE, COLPISCE) });
    for (let i = 0; i < 3; i++) usaAbilita(b, 'stocco', { bersaglio: 'n0' }); // 3 Ferite applicate da Liv (ATK 30)
    expect(b.nemici[0]).toMatchObject({ ferite: 3, ferite_atk: 30, ferite_durata: 3 });
    const hp = b.nemici[0].hp;
    const ev = inizioTurno(b, b.nemici[0]);
    expect(ev).toContainEqual({ t: 'sanguina', a: 'n0', valore: 18, cariche: 3 });
    expect(b.nemici[0].hp).toBe(hp - 18);
  });

  it('Ferita: il danno non dipende dai PV del bersaglio', () => {
    const b = battaglia([nemico({ hp_max: 50 }), nemico({ hp_max: 5000 })]);
    for (const n of b.nemici) Object.assign(n, { ferite: 2, ferite_atk: 30, ferite_durata: 3 });
    expect(inizioTurno(b, b.nemici[0])).toContainEqual({ t: 'sanguina', a: 'n0', valore: 12, cariche: 2 });
    expect(inizioTurno(b, b.nemici[1])).toContainEqual({ t: 'sanguina', a: 'n1', valore: 12, cariche: 2 });
  });

  it('Ferita: danno per carica minimo 1', () => {
    const b = battaglia([nemico()]);
    Object.assign(b.nemici[0], { ferite: 2, ferite_atk: 3, ferite_durata: 3 }); // 20% di 3 = 0.6 → 1
    expect(inizioTurno(b, b.nemici[0])).toContainEqual({ t: 'sanguina', a: 'n0', valore: 2, cariche: 2 });
  });

  it('Ferita: dura 3 turni del bersaglio, poi tutte le cariche spariscono', () => {
    const b = battaglia([nemico()], { dado: dadoFisso(COLPISCE, COLPISCE) });
    usaAbilita(b, 'stocco', { bersaglio: 'n0' }); usaAbilita(b, 'stocco', { bersaglio: 'n0' });
    const n = b.nemici[0];
    inizioTurno(b, n); expect([n.ferite, n.ferite_durata]).toEqual([2, 2]);
    inizioTurno(b, n); expect([n.ferite, n.ferite_durata]).toEqual([2, 1]);
    const ev = inizioTurno(b, n);
    expect(ev.filter((e) => e.t === 'sanguina')).toHaveLength(1); // sanguina anche nel terzo turno
    expect(ev).toContainEqual({ t: 'ferite_chiuse', a: 'n0' });
    expect([n.ferite, n.ferite_durata]).toEqual([0, 0]);
    expect(inizioTurno(b, n).some((e) => e.t === 'sanguina')).toBe(false);
  });

  it('42. Nemico con 2 Ferite e durata 1 riceve una nuova carica: 3 cariche, durata di nuovo 3', () => {
    const b = battaglia([nemico()], { dado: dadoFisso(COLPISCE) });
    Object.assign(b.nemici[0], { ferite: 2, ferite_atk: 30, ferite_durata: 1 });
    const ev = usaAbilita(b, 'stocco', { bersaglio: 'n0' });
    expect(b.nemici[0]).toMatchObject({ ferite: 3, ferite_durata: 3 });
    expect(ev).toContainEqual({ t: 'ferita', a: 'n0', aggiunte: 1, totale: 3, durata: 3 });
  });

  it('Anche una carica oltre il massimo rinnova la durata', () => {
    const b = battaglia([nemico()], { dado: dadoFisso(COLPISCE) });
    Object.assign(b.nemici[0], { ferite: 3, ferite_atk: 30, ferite_durata: 1 });
    usaAbilita(b, 'stocco', { bersaglio: 'n0' });
    expect(b.nemici[0]).toMatchObject({ ferite: 3, ferite_durata: 3 });
  });

  it('43. Assorbire su un nemico con 1 Ferita: effetto calcolato normalmente, poi 0 cariche', () => {
    const b = battaglia([nemico({ def: 0 })], { dado: dadoFisso(COLPISCE) });
    Object.assign(b.nemici[0], { ferite: 1, ferite_atk: 30, ferite_durata: 3 });
    b.liv.hp = 100; b.liv.linfa = 0;
    const ev = usaAbilita(b, 'assorbire', { bersaglio: 'n0' });
    expect(danni(ev, 'n0')[0].valore).toBe(18);
    expect(b.liv).toMatchObject({ linfa: 18, hp: 104 });
    expect(b.nemici[0]).toMatchObject({ ferite: 0, ferite_durata: 0 });
    const tipi = ev.map((e) => e.t);
    expect(tipi.indexOf('ferita')).toBeGreaterThan(tipi.indexOf('cura')); // consuma dopo l'effetto
  });

  it('Assorbire su un nemico con 3 Ferite ne lascia 2, con la durata invariata', () => {
    const b = battaglia([nemico()], { dado: dadoFisso(COLPISCE) });
    Object.assign(b.nemici[0], { ferite: 3, ferite_atk: 30, ferite_durata: 2 });
    usaAbilita(b, 'assorbire', { bersaglio: 'n0' });
    expect(b.nemici[0]).toMatchObject({ ferite: 2, ferite_durata: 2 });
  });

  it('Assorbire mancato non consuma Ferite', () => {
    const b = battaglia([nemico()], { dado: dadoFisso(MANCA) });
    Object.assign(b.nemici[0], { ferite: 1, ferite_atk: 30, ferite_durata: 3 });
    usaAbilita(b, 'assorbire', { bersaglio: 'n0' });
    expect(b.nemici[0].ferite).toBe(1);
  });

  it('44. Boss con 3 Ferite da Liv con ATK 30: 9 danni per turno', () => {
    const b = battaglia([nemico({ tag: ['boss'] })]);
    Object.assign(b.nemici[0], { ferite: 3, ferite_atk: 30, ferite_durata: 3 });
    expect(inizioTurno(b, b.nemici[0])).toContainEqual({ t: 'sanguina', a: 'n0', valore: 9, cariche: 3 });
  });

  it('Boss: metà del danno da Ferita, minimo 1', () => {
    const b = battaglia([nemico({ tag: ['boss'] })]);
    Object.assign(b.nemici[0], { ferite: 1, ferite_atk: 5, ferite_durata: 3 }); // 1 → metà 0.5 → 1
    expect(inizioTurno(b, b.nemici[0])).toContainEqual({ t: 'sanguina', a: 'n0', valore: 1, cariche: 1 });
  });

  it('Lama di sangue, Scudo ed Emorragia chiudono anche la durata delle Ferite consumate', () => {
    const b = battaglia([nemico(), nemico()], { livello_liv: 10, dado: dadoFisso(COLPISCE) });
    b.liv.linfa = 100;
    for (const n of b.nemici) Object.assign(n, { ferite: 2, ferite_atk: 30, ferite_durata: 3 });
    usaAbilita(b, 'lama_di_sangue', { fonte: 'n0', bersaglio: 'n1' });
    expect(b.nemici[0]).toMatchObject({ ferite: 0, ferite_durata: 0 });
    usaAbilita(b, 'emorragia');
    expect(b.nemici[1]).toMatchObject({ ferite: 0, ferite_durata: 0 });
  });

  it('Ferite massime: 3 sui nemici normali, 5 sulle creature dello squarcio', () => {
    const b = battaglia([nemico(), squarcio()], { dado: dadoFisso(...Array(12).fill(COLPISCE)) });
    for (let i = 0; i < 6; i++) { usaAbilita(b, 'stocco', { bersaglio: 'n0' }); usaAbilita(b, 'stocco', { bersaglio: 'n1' }); }
    expect(b.nemici.map((n) => n.ferite)).toEqual([3, 5]);
  });

  it('Un colpo mancato paga il costo ma non ha altri effetti', () => {
    const b = battaglia([nemico()], { dado: dadoFisso(MANCA) });
    const ev = usaAbilita(b, 'stocco', { bersaglio: 'n0' });
    expect(ev.map((e) => e.t)).toEqual(['tiro']);
    expect(b.nemici[0]).toMatchObject({ hp: 1000, ferite: 0 });
  });

  it('Senza Linfa sufficiente l\'abilità è in grigio e non si può usare', () => {
    const b = battaglia([nemico()]);
    b.liv.linfa = 4;
    b.nemici[0].ferite = 1;
    expect(menu(b).find((v) => v.id === 'parata')).toMatchObject({ ok: false, motivo: 'linfa' });
    expect(() => usaAbilita(b, 'parata')).toThrow();
  });

  it('La Parata finisce all\'inizio del turno successivo di Liv', () => {
    const b = battaglia([nemico()]);
    usaAbilita(b, 'parata');
    expect(b.liv.parata).toBe(true);
    inizioTurno(b, b.liv);
    expect(b.liv.parata).toBe(false);
  });

  it('Un nuovo Scudo sostituisce quello attivo', () => {
    const b = battaglia([nemico()], { livello_liv: 5 });
    b.liv.scudo = { valore: 5, turni: 1 };
    b.nemici[0].ferite = 1;
    usaAbilita(b, 'scudo_cristallo', { fonte: 'n0' });
    expect(b.liv.scudo).toEqual({ valore: 35, turni: 3 });
  });

  it('Lo squarcio cresce con l\'eccesso di Assorbire, anche tra uno scontro e l\'altro', () => {
    const progressi = { squarcio: 0, eccesso_linfa: 8 };
    const b = battaglia([nemico({ def: 0 })], { dado: dadoFisso(COLPISCE), progressi });
    b.liv.linfa = 100; b.nemici[0].ferite = 1;
    const ev = usaAbilita(b, 'assorbire', { bersaglio: 'n0' }); // 18 di eccesso: 8 + 18 = 26
    expect(ev.filter((e) => e.t === 'squarcio')).toEqual([{ t: 'squarcio', valore: 1 }, { t: 'squarcio', valore: 2 }]);
    expect(progressi).toEqual({ squarcio: 2, eccesso_linfa: 6 });
  });

  it('Liv entra in battaglia con la Linfa rimasta; linfa_start solo nel primo scontro', () => {
    expect(battaglia([nemico()]).liv.linfa).toBe(50);
    expect(battaglia([nemico()], { linfa_iniziale: 12 }).liv.linfa).toBe(12);
    expect(battaglia([nemico()], { linfa_iniziale: 0 }).liv.linfa).toBe(0);
    expect(battaglia([nemico()], { linfa_iniziale: 140 }).liv.linfa).toBe(100); // mai oltre il massimo
  });

  it('Turni a carica: chi è più veloce agisce più spesso; l\'anteprima coincide con i turni veri', () => {
    const b = battaglia([nemico({ spd: 20 })]); // Liv 40, nemico 20
    const previsti = anteprimaTurni(b, 6);
    expect(previsti).toEqual(['liv', 'liv', 'n0', 'liv', 'liv', 'n0']);
    const veri = Array.from({ length: 6 }, () => prossimoTurno(b)!.id);
    expect(veri).toEqual(previsti);
  });

  it('Turni a carica: a parità tocca prima a Liv, poi ai nemici in ordine', () => {
    const b = battaglia([nemico({ spd: 40 }), nemico({ spd: 40 })]);
    expect(anteprimaTurni(b, 6)).toEqual(['liv', 'n0', 'n1', 'liv', 'n0', 'n1']);
  });

  it('I nemici sconfitti escono dalla fila dei turni e la battaglia finisce', () => {
    const b = battaglia([nemico({ hp_max: 10 })], { dado: dadoFisso(COLPISCE) });
    usaAbilita(b, 'stocco', { bersaglio: 'n0' });
    expect(b.fine).toBe('vittoria');
    expect(prossimoTurno(b)).toBeNull();
  });

  it('Sconfitta quando i PV di Liv arrivano a 0', () => {
    const b = battaglia([nemico({ atk: 999 })], { dado: dadoFisso(COLPISCE) });
    attaccoNemico(b, b.nemici[0], b.nemici[0].attacchi[0]);
    expect(b.liv.hp).toBe(0);
    expect(b.fine).toBe('sconfitta');
  });

  it('Nomi uguali vengono distinti con una lettera', () => {
    const b = battaglia([nemico(), nemico({ nome: 'Altro' }), nemico()]);
    expect(b.nemici.map((n: Nemico) => n.nome)).toEqual(['Prova A', 'Altro', 'Prova B']);
  });

  it('Il file dei nemici di prova è valido: segnaposto, Precisione e Armatura lasciate alla formula', () => {
    const f = leggi('nemici_prova.json');
    expect(problemiNemici(f)).toEqual([]);
    for (const n of Object.values(f.nemici) as DatiNemico[]) {
      expect(n.segnaposto).toBe(true);
      expect([n.livello, n.precisione, n.armatura]).toEqual(['come_liv', undefined, undefined]);
    }
    expect(problemiNemici({ nemici: { x: { ...nemico(), attacchi: [{ id: 'a', nome: 'A', tipo: 'magia', potenza: 1 }] } }, incontri: {} }))
      .toEqual(['"x.a": tipo "magia" non valido (mischia, distanza, linfa)']);
  });
});
