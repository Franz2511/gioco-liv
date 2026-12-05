import type { KitLiv } from '../dati';
import type { Combattente, Dado, Esito } from './tipi';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const somma = (c: Combattente, campo: 'bonus_precisione' | 'bonus_armatura') => c.equip.reduce((s, e) => s + e[campo], 0);

/** Precisione e Armatura totali: statistica + equipaggiamento, fermate al tetto totale se c'è (specifica 2bis). */
export const precisioneTotale = (c: Combattente) => Math.min(c.precisione + somma(c, 'bonus_precisione'), c.tetti?.precisione ?? Infinity);
export const armaturaTotale = (c: Combattente) => Math.min(c.armatura + somma(c, 'bonus_armatura'), c.tetti?.armatura ?? Infinity);

/** Soglia del tiro per colpire (specifica 5bis). */
export function soglia(kit: KitLiv, attaccante: Combattente, bersaglio: Combattente): number {
  const t = kit.tiro_per_colpire;
  const diff = clamp(bersaglio.livello - attaccante.livello, -t.diff_livello_max, t.diff_livello_max);
  const s = t.soglia_base + armaturaTotale(bersaglio) + diff - precisioneTotale(attaccante);
  return clamp(s, t.soglia_min, t.soglia_max);
}

/** Esito di un tiro già fatto. */
export function esitoTiro(kit: KitLiv, tiro: number, sogliaTiro: number): Esito {
  const t = kit.tiro_per_colpire;
  if (tiro === t.mancato_naturale) return 'mancato';
  if (tiro === t.critico_naturale) return 'critico';
  return tiro >= sogliaTiro ? 'colpito' : 'mancato';
}

/** d20 vero, per il gioco. */
export const d20: Dado = () => 1 + Math.floor(Math.random() * 20);

/** Dado prevedibile per i test: restituisce i valori in ordine e protesta se finiscono. */
export function dadoFisso(...valori: number[]): Dado & { usati: () => number } {
  let i = 0;
  const f = (() => {
    if (i >= valori.length) throw new Error('dadoFisso: tiri finiti (un\'azione ha tirato più del previsto)');
    return valori[i++];
  }) as Dado & { usati: () => number };
  f.usati = () => i;
  return f;
}
