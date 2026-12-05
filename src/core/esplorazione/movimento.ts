import type { Direzione } from '../regia';

/* Movimento libero in 8 direzioni (decisione del 05/12/2026): la velocità in diagonale non è più alta. */

export interface Tasti { su: boolean; giu: boolean; sinistra: boolean; destra: boolean }

export function velocita(t: Tasti, v: number): { vx: number; vy: number } {
  const dx = (t.destra ? 1 : 0) - (t.sinistra ? 1 : 0);
  const dy = (t.giu ? 1 : 0) - (t.su ? 1 : 0);
  if (!dx && !dy) return { vx: 0, vy: 0 };
  const k = v / Math.hypot(dx, dy);
  return { vx: dx * k, vy: dy * k };
}

/**
 * Direzione in cui guarda il personaggio (4 direzioni, per sprite e interazione).
 * In diagonale tiene quella che aveva, se è una delle due componenti: così non "sfarfalla".
 */
export function direzioneDa(vx: number, vy: number, prima: Direzione): Direzione {
  if (!vx && !vy) return prima;
  const oriz: Direzione = vx > 0 ? 'destra' : 'sinistra';
  const vert: Direzione = vy > 0 ? 'giu' : 'su';
  if (vx && vy) return prima === oriz || prima === vert ? prima : Math.abs(vx) > Math.abs(vy) ? oriz : vert;
  return vx ? oriz : vert;
}

export const VERSORE: Record<Direzione, [number, number]> = { giu: [0, 1], su: [0, -1], sinistra: [-1, 0], destra: [1, 0] };

/** Il punto davanti al personaggio, dove si cerca qualcosa con cui interagire. */
export function puntoDavanti(x: number, y: number, d: Direzione, distanza: number): { x: number; y: number } {
  const [ux, uy] = VERSORE[d];
  return { x: x + ux * distanza, y: y + uy * distanza };
}

/** Direzione da un punto verso un altro (per far voltare un personaggio verso Liv). */
export function direzioneVerso(dx: number, dy: number): Direzione {
  return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'destra' : 'sinistra') : (dy >= 0 ? 'giu' : 'su');
}
