import { problemiCondizione, valuta, type Condizione, type StatoStoria } from './storia';

/* =====================================================================================
   Personaggi (public/data/personaggi.json): nome, sprite sulla mappa e cosa succede
   quando Liv ci parla. La prima voce di "parla" con la condizione vera vince.
   ===================================================================================== */

export interface VoceParla { se?: Condizione; dialogo?: string; scena?: string }

export interface Personaggio {
  nome: string;
  /** chiave nel manifest delle risorse */
  sprite: string;
  parla?: VoceParla[];
  /** se c'è, il personaggio compare sulla mappa solo quando la condizione è vera */
  appare_se?: Condizione;
}

export interface FilePersonaggi { personaggi: Record<string, Personaggio> }

/** Cosa fa il personaggio quando Liv gli parla, adesso. null: niente. */
export function cosaDice(p: Personaggio, s: StatoStoria): { dialogo?: string; scena?: string } | null {
  const v = (p.parla ?? []).find((x) => valuta(x.se, s));
  return v ? { dialogo: v.dialogo, scena: v.scena } : null;
}

export function problemiPersonaggi(f: unknown, r: { dialoghi: string[]; scene: string[]; immagini: string[] }): string[] {
  const ps = (f as FilePersonaggi | null)?.personaggi;
  if (!ps || typeof ps !== 'object') return ['manca "personaggi"'];
  const p: string[] = [];
  if (!ps.liv) p.push('manca il personaggio "liv"');
  for (const [id, x] of Object.entries(ps)) {
    const d = `personaggio "${id}"`;
    if (typeof x?.nome !== 'string' || !x.nome) p.push(`${d}: manca il nome`);
    if (!r.immagini.includes(x?.sprite)) p.push(`${d}: sprite "${x?.sprite}" non è nel manifest delle risorse`);
    p.push(...problemiCondizione(x?.appare_se, d + ', appare_se'));
    (x?.parla ?? []).forEach((v, i) => {
      const dd = `${d}, parla ${i + 1}`;
      if ((v.dialogo == null) === (v.scena == null)) p.push(`${dd}: serve "dialogo" oppure "scena"`);
      if (v.dialogo != null && !r.dialoghi.includes(v.dialogo)) p.push(`${dd}: dialogo "${v.dialogo}" inesistente`);
      if (v.scena != null && !r.scene.includes(v.scena)) p.push(`${dd}: scena "${v.scena}" inesistente`);
      p.push(...problemiCondizione(v.se, dd));
    });
  }
  return p;
}
