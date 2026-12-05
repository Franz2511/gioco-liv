import { readFileSync } from 'node:fs';
import type { KitLiv } from '../src/core/dati';
import { attaccoNemico, creaBattaglia, inizioTurno, risolviObbligato, usaAbilita, type DatiNemico, type OpzioniBattaglia } from '../src/core/combattimento/battaglia';

const kit = (): KitLiv => JSON.parse(readFileSync(new URL('../public/data/liv_kit.json', import.meta.url), 'utf8'));
const nemico = (o: Partial<DatiNemico> = {}): DatiNemico => ({ nome: 'Prova', livello: 'come_liv', hp_max: 40, atk: 500, def: 0, spd: 30,
  precisione: 2, armatura: 3, tag: [], attacchi: [{ id: 'colpo', nome: 'Colpo', tipo: 'mischia', potenza: 1 }], ...o });
const battaglia = (o: Partial<OpzioniBattaglia>, n = nemico()) =>
  creaBattaglia(kit(), [{ chiave: 'n0', dati: n }], { dado: () => 15, ...o });

describe('combattimento a esito obbligato (Fase 2)', () => {
  it('senza "fine" vale "pv_zero" (predefinito)', () => {
    expect(risolviObbligato({})).toEqual({ fine: 'pv_zero', turni: null });
    expect(battaglia({ obbligato: {} }).obbligato).toEqual({ fine: 'pv_zero', turni: null });
  });

  it('"turni" e "primo" richiedono un numero di turni ≥ 1', () => {
    expect(() => risolviObbligato({ fine: 'turni' })).toThrow();
    expect(() => risolviObbligato({ fine: 'primo', turni: 0 })).toThrow();
    expect(risolviObbligato({ fine: 'primo', turni: 2 })).toEqual({ fine: 'primo', turni: 2 });
  });

  it('i nemici non scendono sotto 1 PV: il giocatore non può vincere', () => {
    const b = battaglia({ obbligato: {} });
    const ev = usaAbilita(b, 'stocco', { bersaglio: 'n0' }); // 30 di danno su 40 PV
    usaAbilita(b, 'stocco', { bersaglio: 'n0' });
    usaAbilita(b, 'stocco', { bersaglio: 'n0' });
    expect(b.nemici[0].hp).toBe(1);
    expect(b.fine).toBeNull();
    expect(ev.some((e) => e.t === 'sconfitto')).toBe(false);
  });

  it('anche le Ferite non sconfiggono il nemico', () => {
    const b = battaglia({ obbligato: {} });
    const n = b.nemici[0];
    n.hp = 2; n.ferite = 3; n.ferite_durata = 3; n.ferite_atk = 30;
    inizioTurno(b, n);
    expect(n.hp).toBe(1);
    expect(b.fine).toBeNull();
  });

  it('Assorbire su un nemico a 1 PV: nessun danno reale, quindi nessuna Linfa', () => {
    const b = battaglia({ obbligato: {}, linfa_iniziale: 50 });
    const n = b.nemici[0];
    n.hp = 1; n.ferite = 1; n.ferite_durata = 3; n.ferite_atk = 30;
    usaAbilita(b, 'assorbire', { bersaglio: 'n0' });
    expect(b.liv.linfa).toBe(50);
    expect(n.hp).toBe(1);
  });

  it('pv_zero: finisce in sconfitta quando Liv arriva a 0 PV', () => {
    const b = battaglia({ obbligato: { fine: 'pv_zero' } });
    attaccoNemico(b, b.nemici[0], b.nemici[0].attacchi[0]);
    expect(b.liv.hp).toBe(0);
    expect(b.fine).toBe('sconfitta');
  });

  it('turni: Liv non scende sotto 1 PV e lo scontro finisce dopo N azioni di Liv', () => {
    const b = battaglia({ obbligato: { fine: 'turni', turni: 2 } });
    attaccoNemico(b, b.nemici[0], b.nemici[0].attacchi[0]);
    expect(b.liv.hp).toBe(1);
    expect(b.fine).toBeNull();
    usaAbilita(b, 'parata');
    expect(b.fine).toBeNull();
    usaAbilita(b, 'parata');
    expect(b.fine).toBe('interrotto');
  });

  it('primo: finisce allo scadere dei turni se Liv resiste', () => {
    const b = battaglia({ obbligato: { fine: 'primo', turni: 1 } }, nemico({ atk: 1 }));
    attaccoNemico(b, b.nemici[0], b.nemici[0].attacchi[0]);
    expect(b.liv.hp).toBeGreaterThan(0);
    usaAbilita(b, 'parata');
    expect(b.fine).toBe('interrotto');
  });

  it('primo: finisce prima se Liv cade', () => {
    const b = battaglia({ obbligato: { fine: 'primo', turni: 5 } });
    attaccoNemico(b, b.nemici[0], b.nemici[0].attacchi[0]);
    expect(b.fine).toBe('sconfitta');
  });

  it('uno scontro normale non ha limiti di turni e si può vincere', () => {
    const b = battaglia({});
    for (let i = 0; i < 2; i++) usaAbilita(b, 'stocco', { bersaglio: 'n0' });
    expect(b.fine).toBe('vittoria');
  });
});
