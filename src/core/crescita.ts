import type { KitLiv } from './dati';
import type { DatiNemico } from './combattimento/battaglia';
import type { Battaglia } from './combattimento/tipi';

/* Crescita di Liv, esperienza e scala dei nemici (specifica 2bis e 7ter). Solo regole, nessuna grafica. */

export type IdStat = 'hp_max' | 'atk' | 'def' | 'spd' | 'precisione' | 'armatura' | 'linfa_max';
export type StatLiv = Record<IdStat, number>;
export const ORDINE_STAT: IdStat[] = ['hp_max', 'linfa_max', 'atk', 'def', 'spd', 'precisione', 'armatura'];

export interface Attributo {
  nome: string; stat: IdStat; per_acquisto: number; costo: number;
  /** tetto della statistica sviluppata con i punti */
  tetto: number | null;
  /** tetto del valore finale, statistica + equipaggiamento (solo dove serve) */
  tetto_totale?: number | null;
}

export interface DatiCrescita {
  livello_max: number;
  automatica: Partial<StatLiv>;
  punti_per_livello: number;
  attributi: Record<string, Attributo>;
  riallocazione: Record<string, string>;
  esperienza: { per_livello_molt: number; per_livello_base: number; nemico_per_livello: number; bonus_squarcio: number };
  nemici: { base: { precisione: number; armatura: number }; squarcio: { precisione: number; armatura: number };
    precisione_ogni_livelli: number; armatura_ogni_livelli: number };
}

/** Ciò che va salvato di Liv: livello, esperienza verso il prossimo livello, punti da spendere, acquisti fatti. */
export interface SchedaLiv {
  livello: number; esperienza: number; punti_liberi: number; acquisti: Record<string, number>;
  /** Linfa rimasta alla fine dell'ultimo scontro; null prima del primo scontro del gioco (vale linfa_start). */
  linfa: number | null;
  /** PV rimasti alla fine dell'ultimo scontro; null = pieni. */
  hp: number | null;
}

/** Acquisti in sospeso nella schermata, non ancora confermati. */
export type Bozza = Record<string, number>;

export const schedaNuova = (): SchedaLiv => ({ livello: 1, esperienza: 0, punti_liberi: 0, acquisti: {}, linfa: null, hp: null });

// ---------------------------------------------------------------- statistiche

/** Statistiche di Liv: base + crescita automatica + acquisti (+ eventuale bozza per l'anteprima). */
export function statistiche(kit: KitLiv, cr: DatiCrescita, s: SchedaLiv, bozza: Bozza = {}): StatLiv {
  const L = kit.liv;
  const st: StatLiv = { hp_max: L.hp_max, atk: L.atk, def: L.def, spd: L.spd, precisione: L.precisione, armatura: L.armatura, linfa_max: L.linfa_max };
  for (const [k, v] of Object.entries(cr.automatica)) st[k as IdStat] += (v ?? 0) * (s.livello - 1);
  for (const [id, a] of Object.entries(cr.attributi)) st[a.stat] += ((s.acquisti[id] ?? 0) + (bozza[id] ?? 0)) * a.per_acquisto;
  return st;
}

export const costoBozza = (cr: DatiCrescita, b: Bozza) =>
  Object.entries(b).reduce((t, [id, n]) => t + n * (cr.attributi[id]?.costo ?? 0), 0);

export type MotivoNo = 'punti' | 'tetto';

/** Si può aggiungere un acquisto di questo attributo alla bozza? */
export function puoAggiungere(kit: KitLiv, cr: DatiCrescita, s: SchedaLiv, b: Bozza, id: string): { ok: true } | { ok: false; motivo: MotivoNo } {
  const a = cr.attributi[id];
  if (!a) throw new Error(`Attributo sconosciuto: ${id}`);
  if (costoBozza(cr, b) + a.costo > s.punti_liberi) return { ok: false, motivo: 'punti' };
  if (a.tetto != null && statistiche(kit, cr, s, { ...b, [id]: (b[id] ?? 0) + 1 })[a.stat] > a.tetto) return { ok: false, motivo: 'tetto' };
  return { ok: true };
}

/** Conferma la bozza. Rifiuta (eccezione) se costa troppo o supera un tetto: lo stato non cambia. */
export function confermaBozza(kit: KitLiv, cr: DatiCrescita, s: SchedaLiv, b: Bozza): void {
  for (const [id, n] of Object.entries(b)) {
    if (!cr.attributi[id]) throw new Error(`Attributo sconosciuto: ${id}`);
    if (!Number.isInteger(n) || n < 0) throw new Error(`Quantità non valida per ${id}: ${n}`);
  }
  const costo = costoBozza(cr, b);
  if (costo > s.punti_liberi) throw new Error(`Punti insufficienti: servono ${costo}, ce ne sono ${s.punti_liberi}`);
  const st = statistiche(kit, cr, s, b);
  for (const [id, a] of Object.entries(cr.attributi))
    if (a.tetto != null && (b[id] ?? 0) > 0 && st[a.stat] > a.tetto) throw new Error(`${a.nome}: supera il tetto ${a.tetto}`);
  for (const [id, n] of Object.entries(b)) if (n) s.acquisti[id] = (s.acquisti[id] ?? 0) + n;
  s.punti_liberi -= costo;
}

/** Riallocazione: restituisce tutti i punti spesi. La crescita automatica resta. Restituisce i punti resi. */
export function rialloca(cr: DatiCrescita, s: SchedaLiv): number {
  const resi = costoBozza(cr, s.acquisti);
  s.punti_liberi += resi;
  s.acquisti = {};
  return resi;
}

/** Tetti sul valore finale (statistica + equipaggiamento), per il tiro per colpire. */
export function tettiTotali(cr: DatiCrescita): { precisione?: number; armatura?: number } {
  const t: { precisione?: number; armatura?: number } = {};
  for (const a of Object.values(cr.attributi))
    if (a.tetto_totale != null && (a.stat === 'precisione' || a.stat === 'armatura')) t[a.stat] = a.tetto_totale;
  return t;
}

// ---------------------------------------------------------------- esperienza

export const espPerLivello = (cr: DatiCrescita, livello: number) =>
  cr.esperienza.per_livello_molt * livello + cr.esperienza.per_livello_base;

export const espNemico = (cr: DatiCrescita, livello: number, squarcio: boolean) =>
  Math.floor(cr.esperienza.nemico_per_livello * livello * (squarcio ? 1 + cr.esperienza.bonus_squarcio : 1));

/** Esperienza di una battaglia vinta: somma dei nemici sconfitti. Una sconfitta non dà nulla. */
export function espBattaglia(cr: DatiCrescita, b: Battaglia): number {
  if (b.fine !== 'vittoria') return 0;
  return b.nemici.filter((n) => n.hp <= 0).reduce((t, n) => t + espNemico(cr, n.livello, n.tag.includes('squarcio')), 0);
}

/** Aggiunge esperienza e fa salire di livello quante volte serve. Restituisce i livelli guadagnati. */
export function aggiungiEsperienza(cr: DatiCrescita, s: SchedaLiv, punti: number): number {
  let saliti = 0;
  if (s.livello >= cr.livello_max) { s.esperienza = 0; return 0; }
  s.esperienza += punti;
  while (s.livello < cr.livello_max && s.esperienza >= espPerLivello(cr, s.livello)) {
    s.esperienza -= espPerLivello(cr, s.livello);
    s.livello += 1;
    s.punti_liberi += cr.punti_per_livello;
    saliti += 1;
  }
  if (s.livello >= cr.livello_max) s.esperienza = 0;
  return saliti;
}

/** Solo per l'arena di prova: porta Liv a un livello con tutti i punti da spendere. */
export function schedaAlLivello(cr: DatiCrescita, livello: number): SchedaLiv {
  const L = Math.max(1, Math.min(cr.livello_max, livello));
  return { livello: L, esperienza: 0, punti_liberi: (L - 1) * cr.punti_per_livello, acquisti: {}, linfa: null, hp: null };
}

// ---------------------------------------------------------------- nemici

/** Precisione e Armatura di un nemico secondo il suo livello (7ter). */
export function statNemico(cr: DatiCrescita, livello: number, squarcio: boolean) {
  const base = squarcio ? cr.nemici.squarcio : cr.nemici.base;
  return {
    precisione: base.precisione + Math.floor((livello - 1) / cr.nemici.precisione_ogni_livelli),
    armatura: base.armatura + Math.floor((livello - 1) / cr.nemici.armatura_ogni_livelli),
  };
}

/** Completa i dati di un nemico: livello effettivo e, se mancano, Precisione e Armatura dalla formula. */
export function completaNemico(cr: DatiCrescita, d: DatiNemico, livelloLiv: number): DatiNemico {
  const livello = d.livello === 'come_liv' ? livelloLiv : d.livello;
  const s = statNemico(cr, livello, d.tag.includes('squarcio'));
  return { ...d, livello, precisione: d.precisione ?? s.precisione, armatura: d.armatura ?? s.armatura };
}

// ---------------------------------------------------------------- controlli

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const intero = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0;

export function problemiCrescita(c: unknown): string[] {
  const o = c as Partial<DatiCrescita>;
  if (!o || typeof o !== 'object') return ['non è un oggetto'];
  const p: string[] = [];
  if (!intero(o.livello_max) || !o.livello_max) p.push('"livello_max" non valido');
  if (!intero(o.punti_per_livello)) p.push('"punti_per_livello" non valido');
  if (!o.attributi || !Object.keys(o.attributi).length) p.push('mancano gli "attributi"');
  else for (const [id, a] of Object.entries(o.attributi)) {
    if (!ORDINE_STAT.includes(a.stat)) p.push(`attributo "${id}": statistica "${a.stat}" sconosciuta`);
    if (!num(a.per_acquisto)) p.push(`attributo "${id}": "per_acquisto" non valido`);
    if (!intero(a.costo) || !a.costo) p.push(`attributo "${id}": "costo" non valido`);
    if (a.tetto !== null && !num(a.tetto)) p.push(`attributo "${id}": "tetto" deve essere un numero o null`);
    if (a.tetto_totale != null && (!num(a.tetto_totale) || (a.tetto != null && a.tetto_totale < a.tetto)))
      p.push(`attributo "${id}": "tetto_totale" deve essere un numero non inferiore a "tetto"`);
  }
  const e = o.esperienza;
  if (!e || !num(e.per_livello_molt) || !num(e.per_livello_base) || !num(e.nemico_per_livello) || !num(e.bonus_squarcio))
    p.push('"esperienza" incompleta');
  const n = o.nemici;
  if (!n || !n.base || !n.squarcio || !num(n.precisione_ogni_livelli) || !num(n.armatura_ogni_livelli)) p.push('"nemici" incompleto');
  return p;
}

export function problemiScheda(s: unknown): string[] {
  const o = s as Partial<SchedaLiv>;
  if (!o || typeof o !== 'object') return ['scheda di Liv mancante'];
  const p: string[] = [];
  if (!intero(o.livello) || !o.livello) p.push('livello non valido');
  if (!intero(o.esperienza)) p.push('esperienza non valida');
  if (!intero(o.punti_liberi)) p.push('punti liberi non validi');
  if (o.linfa !== null && !intero(o.linfa)) p.push('linfa non valida');
  if (o.hp !== null && !intero(o.hp)) p.push('PV non validi');
  if (!o.acquisti || typeof o.acquisti !== 'object') p.push('acquisti non validi');
  else for (const [k, v] of Object.entries(o.acquisti)) if (!intero(v)) p.push(`acquisti "${k}" non valido`);
  return p;
}
