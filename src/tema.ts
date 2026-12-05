/* =====================================================================================
   TEMA — fonte unica per colori, font, misure, cornici, animazioni ed effetti
   (DIREZIONE_ESTETICA.md di Francesco, sezione 7). Nessuna schermata scrive colori o font a mano.
   ===================================================================================== */

/** Risoluzione della tela: l'interfaccia è disegnata a questa risoluzione, nitida. */
export const SCHERMO = { larghezza: 1920, altezza: 1080 } as const;

/**
 * Il mondo è pixel art: si ragiona in "pixel del mondo" su una griglia 480×270
 * e si ingrandisce sempre di un multiplo intero, con filtro nearest neighbour.
 */
export const PIXEL = {
  scala: 4,                 // 1 pixel del mondo = 4 pixel dello schermo
  personaggio_altezza: 48,  // pixel del mondo
  tile: 32,                 // pixel del mondo
} as const;

/** Palette (sezione 4). Numeri per la grafica, stringhe per il testo: usare COLORE e TINTA. */
const PALETTE = {
  linfa: 0xb8322a,
  linfa_luce: 0xe8a54b,
  oro_antico: 0xc9a45c,
  bronzo_scuro: 0x6e5233,
  fondo_pannelli: 0x16110d,
  testo: 0xede3d1,
  testo_spento: 0x8a7f6e,
  vuoto: 0x2a1b3d,
  vuoto_luce: 0x9fc3d9,
  pericolo: 0xd9534f,
  positivo: 0x8fbf7a,
  // di servizio
  nero: 0x000000,
  fondo_scena: 0x0b0812,
  fondo_barra: 0x2a2018,
} as const;

export type NomeColore = keyof typeof PALETTE;
/** Colore numerico, per Graphics e forme. */
export const TINTA: Record<NomeColore, number> = PALETTE;
/** Colore in formato CSS, per i testi. */
export const COLORE = Object.fromEntries(
  Object.entries(PALETTE).map(([k, v]) => [k, '#' + v.toString(16).padStart(6, '0')]),
) as Record<NomeColore, string>;

/** Font (sezione 6): Cinzel per titoli e numeri, Alegreya Sans per il testo. Inclusi nel gioco, nessun download esterno. */
export const FONT = {
  titoli: '"Cinzel", Georgia, serif',
  testo: '"Alegreya Sans", "Trebuchet MS", sans-serif',
  numeri: '"Cinzel", Georgia, serif',
} as const;

/**
 * Le sole tre dimensioni di testo (regola 6bis: massimo tre per schermata).
 * grande = titoli e numeri dei colpi; normale = testo; piccolo = note e aiuti.
 */
export const TESTO = { grande: 48, normale: 32, piccolo: 24 } as const;
export type Dimensione = keyof typeof TESTO;

/** Griglia di spaziatura: tutto è multiplo di 8 (regola 6bis). */
export const GRIGLIA = 8;
export const g = (n: number) => n * GRIGLIA;

/** Finestre (sezione 6). */
export const FINESTRA = {
  opacita_fondo: 0.88,      // 85-90%
  spessore_cornice: 2,
  raggio_angoli: 8,         // angoli leggermente smussati
  ornamento: 10,            // lato dei piccoli ornamenti agli angoli
  margine_interno: g(2),
  ombra: { scostamento: 6, opacita: 0.45, sfumatura: 3 },
} as const;

/** Durate delle animazioni in millisecondi (regola 6bis). */
export const ANIMAZIONE = {
  dissolvenza: 200,          // tra schermate e all'apertura delle finestre (150-250)
  cursore_passo: 120,        // spostamento morbido del cursore
  cursore_pulsazione: 600,   // pulsazione sull'opzione scelta
  barre: 350,                // PV e Linfa che salgono o scendono
  numero_salita: 220,        // rimbalzo dei numeri dei colpi
  numero_durata: 900,
  avviso: 1600,              // messaggi come "Punti insufficienti": compaiono e svaniscono
  avviso_squarci: 5000,      // "Gli squarci aumentano"
  passo_eventi: 420,         // pausa tra un evento di combattimento e il successivo
  testo_carattere: 22,       // dialoghi: una lettera ogni 22 ms
  nome_mappa: 2600,          // il nome della mappa resta a schermo, poi svanisce
  passo_camminata: 150,      // cambio di fotogramma mentre si cammina
} as const;

/** Esplorazione: misure in pixel del mondo. */
export const ESPLORAZIONE = {
  velocita: 96,              // pixel del mondo al secondo (3 tile al secondo)
  distanza_interazione: 18,  // quanto davanti a Liv si cerca qualcosa con cui interagire
  raggio_interazione: 16,
  corpo: { larghezza: 16, altezza: 10 }, // area dei piedi che urta i muri
} as const;

/**
 * Effetti: tutti regolabili e disattivabili da qui (sezione 3).
 * Quelli marcati "da fare" arriveranno con la passata estetica prima della Fase 3.
 */
export const EFFETTI = {
  scuotimento: { attivo: true, intensita: 0.006, durata: 160 },  // scuotimento dello schermo sui colpi forti
  lampo_critico: { attivo: true, durata: 140 },                  // lampo sul critico
  pausa_impatto: { attivo: true, durata: 70 },                   // brevissima pausa all'impatto dei colpi forti
  bagliore_linfa: { attivo: true },                              // leggero bagliore della barra Linfa
  vignettatura: { attivo: false, intensita: 0.3 },               // da fare
  grana: { attivo: false },                                      // da fare
  parallasse: { attivo: false },                                 // da fare
  sfocatura_profondita: { attivo: false },                       // da fare
  luci_dinamiche: { attivo: false },                             // da fare (normal map)
  bloom: { attivo: false },                                      // da fare
  particelle: { attivo: false, densita: 1 },                     // da fare
  tilt_shift: { attivo: false },                                 // da fare (solo esplorazione)
} as const;

/** Soglia sotto cui una barra PV diventa "Pericolo". */
export const PV_BASSI = 0.3;

/** Un colpo è "forte" (scuotimento e pausa d'impatto) se toglie almeno questa quota dei PV massimi. */
export const COLPO_FORTE = 0.15;

/** Stile di testo pronto all'uso. */
export function stile(dim: Dimensione = 'normale', colore: NomeColore = 'testo', famiglia: keyof typeof FONT = 'testo') {
  return { fontFamily: FONT[famiglia], fontSize: `${TESTO[dim]}px`, color: COLORE[colore] };
}

/** Contorno scuro per i numeri del combattimento. */
export const CONTORNO = { stroke: COLORE.nero, strokeThickness: 6 } as const;
