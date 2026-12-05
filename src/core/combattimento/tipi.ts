import type { KitLiv } from '../dati';

export type TipoAttacco = 'mischia' | 'distanza' | 'linfa';
export type IdAbilita = 'stocco' | 'lama_di_sangue' | 'assorbire' | 'parata' | 'scudo_cristallo' | 'emorragia';
export const ORDINE_ABILITA: IdAbilita[] = ['stocco', 'assorbire', 'lama_di_sangue', 'parata', 'scudo_cristallo', 'emorragia'];

export interface Equipaggiamento { id: string; bonus_precisione: number; bonus_armatura: number }

export interface Combattente {
  id: string;
  nome: string;
  livello: number;
  hp: number; hp_max: number;
  atk: number; def: number; spd: number;
  precisione: number; armatura: number;
  equip: Equipaggiamento[];
  /** carica per l'ordine dei turni (stile FFX) */
  ct: number;
  /** tetti sul valore totale (statistica + equipaggiamento) usato nel tiro per colpire */
  tetti?: { precisione?: number; armatura?: number };
}

export interface Liv extends Combattente {
  linfa: number; linfa_max: number;
  parata: boolean;
  scudo: { valore: number; turni: number } | null;
}

export interface AttaccoNemico { id: string; nome: string; tipo: TipoAttacco; potenza: number }

export interface Nemico extends Combattente {
  chiave: string;
  tag: string[];
  ferite: number;
  /** turni del bersaglio che restano prima che le Ferite si chiudano (0 = nessuna Ferita) */
  ferite_durata: number;
  /** ATK di chi ha applicato le Ferite (Liv): decide il danno per carica */
  ferite_atk: number;
  attacchi: AttaccoNemico[];
  segnaposto: boolean;
}

/** Ciò che deve sopravvivere tra un combattimento e l'altro (finisce nel salvataggio). */
export interface Progressi { squarcio: number; eccesso_linfa: number }

/** Un d20: restituisce un intero da 1 a 20. Nei test si sostituisce con una sequenza fissa. */
export type Dado = () => number;

export type Esito = 'colpito' | 'mancato' | 'critico';

export interface Battaglia {
  kit: KitLiv;
  liv: Liv;
  nemici: Nemico[];
  progressi: Progressi;
  eventi_storia: Set<string>;
  dado: Dado;
  /** interrotto: scontro a esito obbligato chiuso allo scadere dei turni */
  fine: null | 'vittoria' | 'sconfitta' | 'interrotto';
  obbligato: ObbligatoRisolto | null;
  /** azioni compiute da Liv in questo scontro */
  turni_liv: number;
}

export interface ObbligatoRisolto { fine: 'pv_zero' | 'turni' | 'primo'; turni: number | null }

/** Ciò che succede, in ordine. L'interfaccia lo usa per animazioni e messaggi. */
export type Evento =
  | { t: 'costo'; linfa: number }
  | { t: 'tiro'; da: string; a: string; esito: Esito }
  | { t: 'danno'; a: string; valore: number; critico: boolean; assorbito_scudo?: number; parata?: boolean; potenza?: number }
  | { t: 'ferita'; a: string; aggiunte: number; totale: number; durata: number }
  | { t: 'ferite_chiuse'; a: string }
  | { t: 'consuma_ferite'; a: string; cariche: number }
  | { t: 'linfa'; valore: number; entrata: number }
  | { t: 'cura'; valore: number }
  | { t: 'parata' }
  | { t: 'scudo'; valore: number; turni: number }
  | { t: 'scudo_rotto' }
  | { t: 'scudo_scaduto' }
  | { t: 'fine_parata' }
  | { t: 'sanguina'; a: string; valore: number; cariche: number }
  | { t: 'attacco'; da: string; nome: string; tipo: TipoAttacco }
  | { t: 'contrattacco'; da: string; a: string }
  | { t: 'sconfitto'; chi: string }
  | { t: 'squarcio'; valore: number }; // nascosto: l'interfaccia non deve mostrarlo
