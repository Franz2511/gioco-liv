import type { KitLiv } from '../dati';
import { esitoTiro, soglia } from './tiro';
import type { AttaccoNemico, Battaglia, ObbligatoRisolto, Combattente, Dado, Equipaggiamento, Esito, Evento, IdAbilita, Liv, Nemico, Progressi, TipoAttacco } from './tipi';
import { ORDINE_ABILITA } from './tipi';

/* =====================================================================================
   Regole del combattimento di Liv (docs/liv_kit_combattimento.md).
   Nessuna grafica: ogni azione modifica lo stato e restituisce la lista degli eventi.
   ===================================================================================== */

const CT_PIENA = 100;

/** Legge i parametri numerici di un'abilità dal kit (il JSON è già validato da problemiKit). */
function par<K extends string>(b: Battaglia, id: IdAbilita, ..._campi: K[]): Record<K, number> {
  return b.kit.abilita[id] as unknown as Record<K, number>;
}

// ---------------------------------------------------------------- creazione

export interface DatiNemico {
  nome: string; livello: number | 'come_liv'; hp_max: number; atk: number; def: number; spd: number;
  /** Se mancano, si calcolano dal livello (crescita.ts, completaNemico). */
  precisione?: number; armatura?: number;
  tag: string[]; attacchi: AttaccoNemico[]; segnaposto?: boolean;
  /** chiavi nel manifest delle risorse (public/data/risorse.json) */
  sprite?: string; ritratto?: string;
}

/** Statistiche di Liv già calcolate dalla crescita (livello, punti spesi). */
export interface StatisticheLiv { hp_max: number; atk: number; def: number; spd: number; precisione: number; armatura: number; linfa_max: number }

export interface OpzioniBattaglia {
  livello_liv?: number;
  /** Senza queste, Liv usa i valori base del livello 1. */
  stat_liv?: StatisticheLiv;
  equip_liv?: Equipaggiamento[];
  /** Linfa con cui Liv entra in battaglia (quella rimasta dallo scontro precedente). Senza: linfa_start. */
  linfa_iniziale?: number;
  /** PV con cui Liv entra in battaglia (quelli rimasti dallo scontro precedente). Senza: pieni. */
  hp_iniziale?: number;
  /** Tetti sul valore totale di Precisione e Armatura (statistica + equipaggiamento). */
  tetti_liv?: { precisione?: number; armatura?: number };
  eventi_storia?: Iterable<string>;
  progressi?: Progressi;
  /** Scontro a esito obbligato (il giocatore non può vincere). Senza: scontro normale. */
  obbligato?: Obbligato;
  dado: Dado;
}

/**
 * Come finisce uno scontro a esito obbligato (decisione del 05/12/2026). I nemici non scendono mai sotto 1 PV.
 * - pv_zero (predefinito): finisce quando Liv arriva a 0 PV.
 * - turni: Liv non scende sotto 1 PV; finisce dopo `turni` azioni di Liv.
 * - primo: finisce alla prima delle due cose.
 */
export interface Obbligato { fine?: 'pv_zero' | 'turni' | 'primo'; turni?: number }

export function risolviObbligato(o: Obbligato): ObbligatoRisolto {
  const fine = o.fine ?? 'pv_zero';
  if (fine !== 'pv_zero' && !(Number.isInteger(o.turni) && (o.turni as number) >= 1))
    throw new Error(`Scontro obbligato "${fine}": serve un numero di turni intero e positivo`);
  return { fine, turni: fine === 'pv_zero' ? null : (o.turni as number) };
}

export interface OpzioniLiv {
  livello?: number; equip?: Equipaggiamento[]; stat?: StatisticheLiv; linfa?: number; hp?: number;
  tetti?: { precisione?: number; armatura?: number };
}

export function creaLiv(kit: KitLiv, o: OpzioniLiv = {}): Liv {
  const L = o.stat ?? kit.liv, livello = o.livello ?? 1, equip = o.equip ?? [], linfa = o.linfa ?? kit.liv.linfa_start;
  return { id: 'liv', nome: 'Liv', livello, hp: Math.max(1, Math.min(o.hp ?? L.hp_max, L.hp_max)), hp_max: L.hp_max, tetti: o.tetti, atk: L.atk, def: L.def, spd: L.spd,
    precisione: L.precisione, armatura: L.armatura, equip, ct: 0,
    linfa: Math.max(0, Math.min(linfa, L.linfa_max)), linfa_max: L.linfa_max, parata: false, scudo: null };
}

export function creaNemico(id: string, chiave: string, d: DatiNemico, livelloLiv: number): Nemico {
  if (d.precisione == null || d.armatura == null) throw new Error(`Nemico "${chiave}": Precisione e Armatura vanno calcolate prima (completaNemico)`);
  return { id, chiave, nome: d.nome, livello: d.livello === 'come_liv' ? livelloLiv : d.livello,
    hp: d.hp_max, hp_max: d.hp_max, atk: d.atk, def: d.def, spd: d.spd, precisione: d.precisione, armatura: d.armatura,
    equip: [], ct: 0, tag: [...d.tag], attacchi: d.attacchi.map((a) => ({ ...a })), ferite: 0, ferite_durata: 0, ferite_atk: 0, segnaposto: !!d.segnaposto };
}

export function creaBattaglia(kit: KitLiv, nemici: { chiave: string; dati: DatiNemico }[], o: OpzioniBattaglia): Battaglia {
  const liv = creaLiv(kit, { livello: o.livello_liv, equip: o.equip_liv, stat: o.stat_liv, linfa: o.linfa_iniziale, hp: o.hp_iniziale, tetti: o.tetti_liv });
  const lista = nemici.map((n, i) => creaNemico('n' + i, n.chiave, n.dati, liv.livello));
  // nomi uguali: "Nemico A", "Nemico B"
  const conta = new Map<string, number>();
  for (const n of lista) conta.set(n.nome, (conta.get(n.nome) ?? 0) + 1);
  const visti = new Map<string, number>();
  for (const n of lista) if ((conta.get(n.nome) ?? 0) > 1) {
    const k = visti.get(n.nome) ?? 0; visti.set(n.nome, k + 1); n.nome = `${n.nome} ${'ABCDEFGH'[k]}`;
  }
  return { kit, liv, nemici: lista, progressi: o.progressi ?? { squarcio: 0, eccesso_linfa: 0 },
    eventi_storia: new Set(o.eventi_storia ?? []), dado: o.dado, fine: null,
    obbligato: o.obbligato ? risolviObbligato(o.obbligato) : null, turni_liv: 0 };
}

// ---------------------------------------------------------------- utilità

export const vivi = (b: Battaglia) => b.nemici.filter((n) => n.hp > 0);
export const feriti = (b: Battaglia) => vivi(b).filter((n) => n.ferite >= 1);
export const isSquarcio = (n: Nemico) => n.tag.includes('squarcio');
export const isBoss = (n: Nemico) => n.tag.includes('boss');

/** Formula di danno (specifica 5). */
export function dannoBase(potenza: number, atk: number, def: number): number {
  return Math.max(Math.floor(potenza * atk) - def, 1);
}

export function feriteMax(b: Battaglia, n: Nemico): number {
  const f = b.kit.stati.ferita;
  return isSquarcio(n) ? f.cariche_max_squarcio : f.cariche_max;
}

/** Applica Ferite: ogni nuova carica rinnova la durata di tutte le cariche. */
function aggiungiFerite(b: Battaglia, n: Nemico, quante: number, atk: number, ev: Evento[]) {
  if (n.hp <= 0) return;
  const prima = n.ferite;
  n.ferite = Math.min(feriteMax(b, n), n.ferite + quante);
  n.ferite_durata = b.kit.stati.ferita.durata_turni;
  n.ferite_atk = atk;
  ev.push({ t: 'ferita', a: n.id, aggiunte: n.ferite - prima, totale: n.ferite, durata: n.ferite_durata });
}

/** Tutte le cariche spariscono (consumate, chiuse o bersaglio sconfitto). */
function azzeraFerite(n: Nemico) { n.ferite = 0; n.ferite_durata = 0; }

/** Danno per carica: 20% dell'ATK di chi ha applicato la Ferita, per difetto, minimo 1. */
export function dannoFeritaPerCarica(b: Battaglia, n: Nemico): number {
  return Math.max(1, Math.floor(n.ferite_atk * b.kit.stati.ferita.danno_percentuale_atk));
}

/** Danno da Ferita a inizio turno: per carica × cariche; i boss ne subiscono metà (per difetto, minimo 1). Ignora la difesa. */
export function dannoFerita(b: Battaglia, n: Nemico): number {
  const tot = dannoFeritaPerCarica(b, n) * n.ferite;
  return isBoss(n) ? Math.max(1, Math.floor(tot * b.kit.stati.ferita.riduzione_boss)) : tot;
}

function trova(b: Battaglia, id: string | undefined): Nemico {
  const n = b.nemici.find((x) => x.id === id && x.hp > 0);
  if (!n) throw new Error(`Bersaglio non valido: ${id}`);
  return n;
}

function tira(b: Battaglia, da: Combattente, a: Combattente, ev: Evento[]): Esito {
  const e = esitoTiro(b.kit, b.dado(), soglia(b.kit, da, a));
  ev.push({ t: 'tiro', da: da.id, a: a.id, esito: e });
  return e;
}

/** PV minimi di un nemico: negli scontri a esito obbligato i nemici non scendono sotto 1. */
const pvMinimiNemico = (b: Battaglia) => (b.obbligato ? 1 : 0);

/** Toglie PV al nemico e restituisce quanti ne ha tolti davvero. */
function colpisciNemico(b: Battaglia, n: Nemico, valore: number, critico: boolean, ev: Evento[], potenza?: number): number {
  const prima = n.hp;
  n.hp = Math.max(pvMinimiNemico(b), n.hp - valore);
  ev.push({ t: 'danno', a: n.id, valore, critico, ...(potenza !== undefined ? { potenza } : {}) });
  if (n.hp === 0) { azzeraFerite(n); ev.push({ t: 'sconfitto', chi: n.id }); }
  return prima - n.hp;
}

/** La linfa oltre il massimo non si perde: diventa eccesso, e ogni 10 punti lo squarcio cresce (nascosto). */
export function guadagnaLinfa(b: Battaglia, quanta: number, ev: Evento[]): number {
  const L = b.liv;
  const entra = Math.min(L.linfa_max - L.linfa, quanta);
  L.linfa += entra;
  const oltre = quanta - entra;
  if (oltre > 0) {
    b.progressi.eccesso_linfa += oltre;
    const per = b.kit.squarcio.eccesso_per_punto;
    while (b.progressi.eccesso_linfa >= per) {
      b.progressi.eccesso_linfa -= per;
      b.progressi.squarcio += 1;
      ev.push({ t: 'squarcio', valore: b.progressi.squarcio });
    }
  }
  return entra;
}

function controllaFine(b: Battaglia) {
  if (b.liv.hp <= 0) b.fine = 'sconfitta';
  else if (!vivi(b).length) b.fine = 'vittoria';
}

// ---------------------------------------------------------------- menu

export function sbloccata(b: Battaglia, id: IdAbilita): boolean {
  const s = b.kit.abilita[id].sblocco;
  if (!s || (s.livello_suggerito == null && s.evento_storia == null)) return true;
  const perLivello = s.livello_suggerito != null && b.liv.livello >= s.livello_suggerito;
  const perEvento = s.evento_storia != null && b.eventi_storia.has(s.evento_storia);
  return perLivello || perEvento; // basta uno dei due
}

export type MotivoNonDisponibile = 'linfa' | 'nessun_ferito';

export function disponibile(b: Battaglia, id: IdAbilita): { ok: true } | { ok: false; motivo: MotivoNonDisponibile } {
  if (b.liv.linfa < b.kit.abilita[id].costo) return { ok: false, motivo: 'linfa' };
  if (['assorbire', 'lama_di_sangue', 'scudo_cristallo', 'emorragia'].includes(id) && !feriti(b).length)
    return { ok: false, motivo: 'nessun_ferito' };
  return { ok: true };
}

/** Le voci del menu: le abilità non sbloccate non ci sono proprio. */
export function menu(b: Battaglia) {
  return ORDINE_ABILITA.filter((id) => sbloccata(b, id)).map((id) => ({ id, costo: b.kit.abilita[id].costo, ...disponibile(b, id) }));
}

/** Cosa deve scegliere il giocatore, in ordine. */
export function scelteRichieste(id: IdAbilita): ('fonte' | 'bersaglio')[] {
  const r: Record<IdAbilita, ('fonte' | 'bersaglio')[]> = { stocco: ['bersaglio'], assorbire: ['bersaglio'],
    lama_di_sangue: ['fonte', 'bersaglio'], parata: [], scudo_cristallo: ['fonte'], emorragia: [] };
  return r[id];
}

export function candidati(b: Battaglia, id: IdAbilita, ruolo: 'fonte' | 'bersaglio'): Nemico[] {
  if (ruolo === 'fonte' || id === 'assorbire') return feriti(b);
  return vivi(b);
}

// ---------------------------------------------------------------- abilità di Liv

export interface Scelta { bersaglio?: string; fonte?: string }

export function usaAbilita(b: Battaglia, id: IdAbilita, s: Scelta = {}): Evento[] {
  if (b.fine) throw new Error('La battaglia è finita');
  if (!sbloccata(b, id)) throw new Error(`Abilità non sbloccata: ${id}`);
  const d = disponibile(b, id);
  if (!d.ok) throw new Error(`Abilità non disponibile: ${id} (${d.motivo})`);
  // controlla le scelte prima di spendere linfa
  for (const r of scelteRichieste(id)) {
    const n = trova(b, s[r]);
    if (!candidati(b, id, r).includes(n)) throw new Error(`Scelta non valida per ${id}: ${r} ${s[r]}`);
  }
  const A = b.kit.abilita;
  const L = b.liv;
  const ev: Evento[] = [];
  const costo = A[id].costo;
  if (costo) { L.linfa -= costo; ev.push({ t: 'costo', linfa: costo }); } // pagato anche se l'azione manca

  if (id === 'stocco') {
    const n = trova(b, s.bersaglio), a = par(b, 'stocco', 'potenza', 'applica_ferita');
    const e = tira(b, L, n, ev);
    if (e !== 'mancato') {
      const crit = e === 'critico';
      colpisciNemico(b, n, dannoBase(a.potenza, L.atk, n.def) * (crit ? molt(b) : 1), crit, ev);
      aggiungiFerite(b, n, a.applica_ferita, L.atk, ev);
    }
  } else if (id === 'assorbire') {
    const n = trova(b, s.bersaglio), a = par(b, 'assorbire', 'potenza', 'cura_percentuale', 'molt_squarcio');
    const e = tira(b, L, n, ev);
    if (e !== 'mancato') {
      const crit = e === 'critico';
      const valore = dannoBase(a.potenza, L.atk, n.def) * (isSquarcio(n) ? a.molt_squarcio : 1) * (crit ? molt(b) : 1);
      // danno inflitto: non supera i PV che il bersaglio aveva ancora (decisione del 05/12/2026)
      const inflitto = colpisciNemico(b, n, valore, crit, ev);
      // Linfa = danno inflitto (già moltiplicato per squarcio e critico); PV = 25% del danno inflitto
      const entrata = guadagnaLinfa(b, inflitto, ev);
      ev.push({ t: 'linfa', valore: inflitto, entrata });
      const cura = Math.min(L.hp_max - L.hp, Math.floor(inflitto * a.cura_percentuale));
      L.hp += cura;
      ev.push({ t: 'cura', valore: cura });
      // poi consuma 1 carica di Ferita del bersaglio (decisione del 05/12/2026)
      if (n.hp > 0 && n.ferite > 0) {
        n.ferite -= 1;
        if (!n.ferite) n.ferite_durata = 0;
        ev.push({ t: 'ferita', a: n.id, aggiunte: -1, totale: n.ferite, durata: n.ferite_durata });
      }
    }
  } else if (id === 'lama_di_sangue') {
    const f = trova(b, s.fonte), n = trova(b, s.bersaglio), a = par(b, 'lama_di_sangue', 'potenza_base', 'potenza_per_carica');
    const e = tira(b, L, n, ev); // il tiro è contro il bersaglio, non contro la fonte
    if (e !== 'mancato') {
      const cariche = f.ferite;
      const potenza = arrotonda(a.potenza_base + a.potenza_per_carica * cariche);
      azzeraFerite(f);
      ev.push({ t: 'consuma_ferite', a: f.id, cariche });
      const crit = e === 'critico';
      colpisciNemico(b, n, dannoBase(potenza, L.atk, n.def) * (crit ? molt(b) : 1), crit, ev, potenza);
    }
  } else if (id === 'parata') {
    L.parata = true;
    ev.push({ t: 'parata' });
  } else if (id === 'scudo_cristallo') {
    const f = trova(b, s.fonte), a = par(b, 'scudo_cristallo', 'scudo_base', 'scudo_per_carica', 'durata_turni');
    const cariche = f.ferite;
    azzeraFerite(f);
    ev.push({ t: 'consuma_ferite', a: f.id, cariche });
    L.scudo = { valore: a.scudo_base + a.scudo_per_carica * cariche, turni: a.durata_turni }; // sostituisce, non somma
    ev.push({ t: 'scudo', valore: L.scudo.valore, turni: L.scudo.turni });
  } else if (id === 'emorragia') {
    const a = par(b, 'emorragia', 'potenza_base', 'potenza_per_carica');
    for (const n of feriti(b)) { // nessun tiro: colpisce sempre
      const potenza = arrotonda(a.potenza_base + a.potenza_per_carica * n.ferite);
      const cariche = n.ferite;
      colpisciNemico(b, n, dannoBase(potenza, L.atk, n.def), false, ev, potenza);
      azzeraFerite(n);
      ev.push({ t: 'consuma_ferite', a: n.id, cariche });
    }
  }
  controllaFine(b);
  contaTurnoLiv(b);
  return ev;
}

/** Scontro a esito obbligato con limite di turni: finisce dopo l'N-esima azione di Liv. */
function contaTurnoLiv(b: Battaglia) {
  b.turni_liv += 1;
  const o = b.obbligato;
  if (!b.fine && o && o.fine !== 'pv_zero' && o.turni != null && b.turni_liv >= o.turni) b.fine = 'interrotto';
}

const molt = (b: Battaglia) => b.kit.tiro_per_colpire.moltiplicatore_critico;
const arrotonda = (x: number) => Math.round(x * 1000) / 1000; // 1.5 + 0.3×3 = 2.4 esatto, non 2.4000000000000004

// ---------------------------------------------------------------- danni a Liv

/**
 * Applica a Liv un colpo andato a segno. Ordine (specifica 5ter):
 * danno base → critico ×2 → Parata ÷2 per difetto → minimo 1 → Scudo → PV.
 */
export function colpisciLiv(b: Battaglia, base: number, critico: boolean, ev: Evento[]): number {
  const L = b.liv;
  let d = base * (critico ? molt(b) : 1);
  const P = par(b, 'parata', 'riduzione_danni');
  if (L.parata) d = Math.floor(d * P.riduzione_danni);
  d = Math.max(1, d);
  let assorbito = 0;
  if (L.scudo) {
    assorbito = Math.min(L.scudo.valore, d);
    L.scudo.valore -= assorbito;
    d -= assorbito;
    if (L.scudo.valore <= 0) { L.scudo = null; ev.push({ t: 'scudo_rotto' }); }
  }
  // scontro obbligato "a turni": Liv non cade, lo scontro finisce allo scadere dei turni
  L.hp = Math.max(b.obbligato?.fine === 'turni' ? 1 : 0, L.hp - d);
  ev.push({ t: 'danno', a: 'liv', valore: d, critico, assorbito_scudo: assorbito, parata: L.parata });
  if (L.hp === 0) ev.push({ t: 'sconfitto', chi: 'liv' });
  return d;
}

/** Un attacco nemico contro Liv, con tiro, Parata, Scudo e contrattacco. */
export function attaccoNemico(b: Battaglia, n: Nemico, att: AttaccoNemico): Evento[] {
  const ev: Evento[] = [{ t: 'attacco', da: n.id, nome: att.nome, tipo: att.tipo }];
  const L = b.liv;
  const e = tira(b, n, L, ev);
  if (e !== 'mancato') {
    colpisciLiv(b, dannoBase(att.potenza, n.atk, L.def), e === 'critico', ev);
    contrattacco(b, n, att.tipo, ev);
  }
  controllaFine(b);
  return ev;
}

function contrattacco(b: Battaglia, n: Nemico, tipo: TipoAttacco, ev: Evento[]) {
  const L = b.liv;
  if (!L.parata || tipo !== 'mischia' || L.hp <= 0 || n.hp <= 0) return;
  const P = par(b, 'parata', 'potenza_contrattacco', 'applica_ferita');
  ev.push({ t: 'contrattacco', da: 'liv', a: n.id });
  const e = tira(b, L, n, ev);
  if (e === 'mancato') return; // nessuna Ferita; la riduzione della Parata resta
  const crit = e === 'critico';
  colpisciNemico(b, n, dannoBase(P.potenza_contrattacco, L.atk, n.def) * (crit ? molt(b) : 1), crit, ev);
  aggiungiFerite(b, n, P.applica_ferita, L.atk, ev);
}

/** Turno del nemico: per ora sceglie l'attacco a caso (l'intelligenza dei nemici arriva in Fase 5). */
export function turnoNemico(b: Battaglia, n: Nemico, caso: () => number = Math.random): Evento[] {
  const att = n.attacchi[Math.floor(caso() * n.attacchi.length)];
  return attaccoNemico(b, n, att);
}

// ---------------------------------------------------------------- turni

const attivi = (b: Battaglia): Combattente[] => [b.liv, ...vivi(b)].filter((c) => c.hp > 0);

/**
 * Ordine dei turni a carica (stile FFX): tutti accumulano carica secondo la velocità; agisce chi riempie per primo.
 * Il tempo avanza solo qui: mentre il giocatore sceglie, non scorre.
 * A parità, prima Liv, poi i nemici nell'ordine in cui sono schierati.
 */
export function prossimoTurno(b: Battaglia): Combattente | null {
  if (b.fine) return null;
  const lista = attivi(b);
  let chi = lista[0], attesa = Infinity;
  for (const c of lista) {
    const w = (CT_PIENA - c.ct) / c.spd;
    if (w < attesa - 1e-9) { attesa = w; chi = c; }
  }
  const passo = Math.max(0, attesa);
  for (const c of lista) c.ct += c.spd * passo;
  chi.ct -= CT_PIENA;
  return chi;
}

/** I prossimi n turni, senza cambiare lo stato (per la fila a schermo). */
export function anteprimaTurni(b: Battaglia, quanti: number): string[] {
  const copia = attivi(b).map((c) => ({ id: c.id, ct: c.ct, spd: c.spd }));
  const out: string[] = [];
  for (let i = 0; i < quanti && copia.length; i++) {
    let chi = copia[0], attesa = Infinity;
    for (const c of copia) { const w = (CT_PIENA - c.ct) / c.spd; if (w < attesa - 1e-9) { attesa = w; chi = c; } }
    for (const c of copia) c.ct += c.spd * Math.max(0, attesa);
    chi.ct -= CT_PIENA;
    out.push(chi.id);
  }
  return out;
}

/**
 * Inizio del turno.
 * Liv: finisce la Parata, il contatore dello Scudo scende (a 0 sparisce). La Linfa non si rigenera.
 * Nemico: le Ferite sanguinano (nessun tiro, ignora la difesa), poi la loro durata scende di 1.
 */
export function inizioTurno(b: Battaglia, c: Combattente): Evento[] {
  const ev: Evento[] = [];
  if (c.id === 'liv') {
    const L = b.liv;
    if (L.parata) { L.parata = false; ev.push({ t: 'fine_parata' }); }
    if (L.scudo) { L.scudo.turni -= 1; if (L.scudo.turni <= 0) { L.scudo = null; ev.push({ t: 'scudo_scaduto' }); } }
  } else {
    const n = c as Nemico;
    if (n.ferite > 0 && n.hp > 0) {
      const cariche = n.ferite;
      const valore = dannoFerita(b, n);
      n.hp = Math.max(pvMinimiNemico(b), n.hp - valore);
      ev.push({ t: 'sanguina', a: n.id, valore, cariche });
      if (n.hp === 0) { azzeraFerite(n); ev.push({ t: 'sconfitto', chi: n.id }); }
      else {
        // le Ferite durano 3 turni del bersaglio: a 0 si chiudono tutte
        n.ferite_durata -= 1;
        if (n.ferite_durata <= 0) { azzeraFerite(n); ev.push({ t: 'ferite_chiuse', a: n.id }); }
      }
    }
  }
  controllaFine(b);
  return ev;
}
