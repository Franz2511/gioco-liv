import type { KitLiv } from './dati';
import { statistiche, type DatiCrescita, type SchedaLiv } from './crescita';

/* Riposo (punti di salvataggio, casa lunga, locande) e Linfa che resta tra un combattimento e l'altro. */

export interface RisorseLiv { hp: number; hp_max: number; linfa: number; linfa_max: number }

/**
 * Riposo: i PV tornano al massimo. La Linfa torna al massimo solo grazie al Flusso dell'Oblio:
 * con flusso_oblio_attivo = false resta com'è.
 */
export function riposa(r: RisorseLiv, flussoAttivo: boolean): void {
  r.hp = r.hp_max;
  if (flussoAttivo) r.linfa = r.linfa_max;
}

/** Linfa con cui Liv entra nel prossimo scontro: quella salvata, oppure linfa_start nel primo scontro del gioco. */
export function linfaDiPartenza(kit: KitLiv, salvata: number | null, linfaMax: number): number {
  return Math.max(0, Math.min(salvata ?? kit.liv.linfa_start, linfaMax));
}

/** Il flag di storia, con il valore predefinito del kit se il salvataggio non lo ha ancora. */
export function flussoAttivo(kit: KitLiv, flag: Record<string, unknown>): boolean {
  const v = flag.flusso_oblio_attivo;
  return typeof v === 'boolean' ? v : kit.passive.flusso_oblio.attivo;
}

/** Riposo fuori dal combattimento, sulla scheda di Liv nella partita. */
export function riposaScheda(kit: KitLiv, cr: DatiCrescita, s: SchedaLiv, flusso: boolean): void {
  const st = statistiche(kit, cr, s);
  const r = { hp: s.hp ?? st.hp_max, hp_max: st.hp_max, linfa: linfaDiPartenza(kit, s.linfa, st.linfa_max), linfa_max: st.linfa_max };
  riposa(r, flusso);
  s.hp = r.hp;
  // senza Flusso la Linfa non cambia (se Liv non ha ancora combattuto, resta quella di partenza)
  if (flusso || s.linfa != null) s.linfa = r.linfa;
}
