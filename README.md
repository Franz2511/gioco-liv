# Liv

JRPG a turni in stile Final Fantasy classico, ambientato nel mondo di Francesco.
Obiettivo: un primo episodio completo (capitolo 0 + capitolo 1) giocabile da un link nel browser e pubblicabile su itch.io.

- Regole del combattimento: [`docs/liv_kit_combattimento.md`](docs/liv_kit_combattimento.md)
- Il piano di sviluppo e la lore del mondo non sono pubblici (contengono spoiler): li tiene Francesco.

## Giocare
Il modo più semplice: apri il link di GitHub Pages del progetto (lo trovi nella pagina del repository, sezione **Deployments** o **Settings → Pages**).
Ogni volta che il ramo `main` cambia, il gioco viene ricostruito e pubblicato lì da solo.

### Arena di prova (Fase 1)
| Tasto | Cosa fa |
| --- | --- |
| Frecce | Scorrono il menu e i bersagli |
| Invio / Z / Spazio | Conferma (oppure clic col mouse) |
| Esc / X | Torna indietro |
| L | Scorciatoia: Liv passa al livello 1 → 5 → 10 → 15 con tutti i punti da spendere, e nuova battaglia |
| S | Schermata della crescita: distribuisci i punti (R lì dentro prova la riallocazione) |
| R | Riposo e salvataggio: PV pieni, e Linfa piena se il Flusso dell'Oblio è attivo |
| F | Attiva o disattiva il Flusso dell'Oblio (flag di storia) |
| E | Cambia incontro (misto, solo base, solo creature dello squarcio) |
| N | Nuova battaglia |

I nemici dell'arena sono segnaposto (`public/data/nemici_prova.json`). La partita si salva nel browser solo riposando (R); se Liv cade si torna all'ultimo salvataggio.

## Avviarlo sul proprio computer
Serve [Node.js](https://nodejs.org/) versione 20 o più recente (pulsante "LTS").

1. Apri un terminale nella cartella del progetto.
2. La prima volta, scarica le dipendenze:
   ```
   npm install
   ```
3. Avvia il gioco:
   ```
   npm run dev
   ```
4. Apri nel browser l'indirizzo che compare (di solito `http://localhost:5173`).
   Se modifichi un file, la pagina si aggiorna da sola.

Altri comandi:

| Comando | Cosa fa |
| --- | --- |
| `npm test` | Esegue i test automatici |
| `npm run build` | Crea la versione da pubblicare nella cartella `dist/` (per itch.io: si carica il contenuto di `dist/` come zip) |
| `npm run preview` | Apre in locale la versione creata con `build` |

## Cartelle
| Cartella | Contenuto |
| --- | --- |
| `src/` | Codice del gioco (TypeScript + Phaser 3) |
| `src/core/` | Regole e sistemi senza grafica (dati, salvataggio, poi combattimento) |
| `src/scenes/` | Le scene di Phaser (schermate del gioco) |
| `public/data/` | **File di dati**: statistiche, abilità, nemici, testi. Si modificano senza toccare il codice |
| `public/mappe/` | Mappe disegnate con [Tiled](https://www.mapeditor.org/), in formato JSON |
| `public/grafica/` | Sprite e immagini |
| `test/` | Test automatici (Vitest) |
| `docs/` | Documenti di progetto |

## Salvataggi
Il gioco salva nel browser (localStorage). Se il browser non lo permette (per esempio in navigazione privata), il gioco funziona lo stesso, ma i progressi si perdono chiudendo la pagina.
