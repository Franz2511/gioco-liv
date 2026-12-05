/**
 * Tipi e controlli dei file di dati. I numeri stanno in public/data/*.json, mai nel codice.
 * I controlli servono a scoprire subito un errore di battitura in un file di dati,
 * invece di ritrovarselo a metà partita.
 */
export interface AbilitaDati {
  costo: number;
  sblocco?: { livello_suggerito: number | null; evento_storia: string | null };
  [campo: string]: unknown;
}

export interface KitLiv {
  liv: { hp_max: number; atk: number; def: number; spd: number; precisione: number; armatura: number; linfa_max: number; linfa_start: number };
  tiro_per_colpire: { dado: number; soglia_base: number; soglia_min: number; soglia_max: number; diff_livello_max: number;
    critico_naturale: number; mancato_naturale: number; moltiplicatore_critico: number };
  equip_esempio: Record<string, { bonus_precisione: number; bonus_armatura: number }>;
  passive: { flusso_oblio: { effetto: string; attivo: boolean } };
  stati: { ferita: { cariche_max: number; cariche_max_squarcio: number; danno_percentuale_atk: number; durata_turni: number; riduzione_boss: number; ignora_difesa: boolean } };
  abilita: Record<'stocco' | 'lama_di_sangue' | 'assorbire' | 'parata' | 'scudo_cristallo' | 'emorragia', AbilitaDati>;
  squarcio: { eccesso_per_punto: number };
}

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

/** Restituisce l'elenco dei problemi del kit (vuoto se è valido). */
export function problemiKit(k: unknown): string[] {
  const p: string[] = [];
  if (!k || typeof k !== 'object') return ['il file non contiene un oggetto'];
  const o = k as Record<string, any>;
  const servono = (sezione: string, campi: string[], tipo: 'numero' | 'booleano' = 'numero') => {
    const s = sezione.split('.').reduce<any>((a, c) => (a == null ? a : a[c]), o);
    if (!s || typeof s !== 'object') { p.push(`manca la sezione "${sezione}"`); return; }
    for (const c of campi) {
      const ok = tipo === 'numero' ? num(s[c]) : typeof s[c] === 'boolean';
      if (!ok) p.push(`"${sezione}.${c}" deve essere un ${tipo}`);
    }
  };
  servono('liv', ['hp_max', 'atk', 'def', 'spd', 'precisione', 'armatura', 'linfa_max', 'linfa_start']);
  servono('tiro_per_colpire', ['dado', 'soglia_base', 'soglia_min', 'soglia_max', 'diff_livello_max', 'critico_naturale', 'mancato_naturale', 'moltiplicatore_critico']);
  servono('passive.flusso_oblio', ['attivo'], 'booleano');
  servono('stati.ferita', ['cariche_max', 'cariche_max_squarcio', 'danno_percentuale_atk', 'durata_turni', 'riduzione_boss']);
  servono('squarcio', ['eccesso_per_punto']);
  for (const id of ['stocco', 'lama_di_sangue', 'assorbire', 'parata', 'scudo_cristallo', 'emorragia']) {
    const a = o.abilita?.[id];
    if (!a) { p.push(`manca l'abilità "${id}"`); continue; }
    if (!num(a.costo)) p.push(`"abilita.${id}.costo" deve essere un numero`);
    if (a.sblocco !== undefined) {
      const s = a.sblocco;
      if (!s || typeof s !== 'object') p.push(`"abilita.${id}.sblocco" non valido`);
      else {
        if (s.livello_suggerito !== null && !num(s.livello_suggerito)) p.push(`"abilita.${id}.sblocco.livello_suggerito" deve essere un numero o null`);
        if (s.evento_storia !== null && typeof s.evento_storia !== 'string') p.push(`"abilita.${id}.sblocco.evento_storia" deve essere un testo o null`);
      }
    }
  }
  const L = o.liv;
  if (L && num(L.linfa_start) && num(L.linfa_max) && L.linfa_start > L.linfa_max) p.push('linfa_start supera linfa_max');
  const t = o.tiro_per_colpire;
  if (t && num(t.soglia_min) && num(t.soglia_max) && t.soglia_min > t.soglia_max) p.push('soglia_min supera soglia_max');
  return p;
}

// ---------------------------------------------------------------- nemici

export interface FileNemici {
  nemici: Record<string, import('./combattimento/battaglia').DatiNemico>;
  incontri: Record<string, string[]>;
}

const TIPI_ATTACCO = ['mischia', 'distanza', 'linfa'];

/** Problemi nel file dei nemici (vuoto se è valido). */
export function problemiNemici(f: unknown): string[] {
  const p: string[] = [];
  const o = f as Partial<FileNemici>;
  if (!o || typeof o !== 'object' || !o.nemici || typeof o.nemici !== 'object') return ['manca "nemici"'];
  for (const [k, n] of Object.entries(o.nemici)) {
    for (const c of ['hp_max', 'atk', 'def', 'spd'] as const)
      if (!num((n as unknown as Record<string, unknown>)[c])) p.push(`"${k}.${c}" deve essere un numero`);
    for (const c of ['precisione', 'armatura'] as const) // facoltative: se mancano si calcolano dal livello
      if (n[c] != null && !num(n[c])) p.push(`"${k}.${c}" deve essere un numero`);
    if (n.livello !== 'come_liv' && !num(n.livello)) p.push(`"${k}.livello" deve essere un numero o "come_liv"`);
    if (typeof n.nome !== 'string' || !n.nome) p.push(`"${k}.nome" mancante`);
    if (!Array.isArray(n.tag)) p.push(`"${k}.tag" deve essere un elenco`);
    if (!Array.isArray(n.attacchi) || !n.attacchi.length) p.push(`"${k}" non ha attacchi`);
    else for (const a of n.attacchi) {
      if (!TIPI_ATTACCO.includes(a.tipo)) p.push(`"${k}.${a.id}": tipo "${a.tipo}" non valido (mischia, distanza, linfa)`);
      if (!num(a.potenza)) p.push(`"${k}.${a.id}.potenza" deve essere un numero`);
    }
  }
  for (const [k, lista] of Object.entries(o.incontri ?? {}))
    for (const id of lista) if (!o.nemici[id]) p.push(`incontro "${k}": nemico "${id}" inesistente`);
  return p;
}
