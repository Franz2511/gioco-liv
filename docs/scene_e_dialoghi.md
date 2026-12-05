# Scene, dialoghi, personaggi e libri

Guida ai file di dati con cui si racconta la storia. Si modificano senza toccare il codice: all'avvio il gioco li controlla tutti e, se qualcosa non torna (un dialogo che non esiste, un'etichetta sbagliata…), mostra l'elenco dei problemi invece di partire.

| File | Contenuto |
| --- | --- |
| `public/data/mappe.json` | Elenco delle mappe di Tiled e punto d'inizio di una partita nuova |
| `public/data/personaggi.json` | Personaggi: nome, sprite, cosa succede quando Liv ci parla |
| `public/data/dialoghi.json` | Dialoghi |
| `public/data/scene.json` | Scene scriptate |
| `public/data/libri.json` | Libri del mondo |
| `public/data/testi_interfaccia.json` | Testi dei menu (nessuna storia) |

Come si disegnano le mappe: [`public/mappe/LEGGIMI.md`](../public/mappe/LEGGIMI.md).

## Flag di storia
I flag sono interruttori con un nome, salvati nella partita (per esempio `"incontro_col_saggio": true`). Li accendono dialoghi e scene; li leggono le condizioni. Servono anche a sbloccare le abilità: un'abilità con `"evento_storia": "nome"` in `liv_kit.json` si sblocca quando il flag `nome` è acceso.

### Condizioni
Si usano in dialoghi, scene e personaggi.

| Condizione | Vera quando |
| --- | --- |
| `{ "flag": "x" }` | il flag `x` è acceso (esiste e non è `false`, `0` o vuoto) |
| `{ "flag": "x", "uguale": "A" }` | il flag `x` vale esattamente `"A"` |
| `{ "non": condizione }` | la condizione è falsa |
| `{ "tutti": [ … ] }` | tutte le condizioni sono vere |
| `{ "almeno_uno": [ … ] }` | almeno una è vera |
| `{ "libro": "id" }` | il libro è nell'archivio |
| `{ "livello_minimo": 5 }` | Liv è almeno al livello 5 |
| `{ "esito": "sconfitta" }` | (solo nelle scene) l'ultimo combattimento della scena è finito così: `vittoria`, `sconfitta` o `interrotto` |

## Dialoghi (`dialoghi.json`)
Ogni dialogo è un elenco di nodi, letti dall'alto in basso.

| Nodo | Cosa fa |
| --- | --- |
| `{ "chi": "liv", "testo": "…" }` | Una battuta. `chi` è un id di `personaggi.json`; senza `chi` parla la voce narrante (nessun nome a schermo) |
| `{ "scelta": [ { "testo": "…", "vai": "etichetta", "imposta": { "flag": valore }, "se": condizione } ] }` | Il giocatore sceglie. `vai`, `imposta` e `se` sono facoltativi; un'opzione con `se` falsa non compare |
| `{ "etichetta": "nome" }` | Un punto a cui saltare |
| `{ "vai": "nome" }` | Salta all'etichetta |
| `{ "se": condizione, "vai": "nome" }` | Salta solo se la condizione è vera |
| `{ "imposta": { "flag": valore } }` | Accende o cambia flag |
| `{ "fine": true }` | Chiude il dialogo (anche l'ultimo nodo lo chiude) |

Il testo compare lettera per lettera; Invio lo completa subito, poi passa alla battuta successiva.

## Personaggi (`personaggi.json`)
```json
"anziano": {
  "nome": "[DA SCRIVERE]",
  "sprite": "png_mappa",
  "appare_se": { "non": { "flag": "anziano_partito" } },
  "parla": [
    { "se": { "flag": "gia_parlato" }, "dialogo": "anziano_dopo" },
    { "dialogo": "anziano_primo" }
  ]
}
```
- `sprite` è una chiave del manifest delle risorse (`risorse.json`).
- `parla`: vince la **prima** voce con la condizione vera. Al posto di `dialogo` si può avviare una `scena`.
- `appare_se`: facoltativo; il personaggio è sulla mappa solo se la condizione è vera.
- Il personaggio `liv` deve esistere sempre.

## Scene scriptate (`scene.json`)
Una scena è un elenco di comandi eseguiti in ordine: ognuno parte quando il precedente è finito. Durante una scena il giocatore non muove Liv.

| Comando | Esempio | Note |
| --- | --- | --- |
| `dialogo` | `{ "fai": "dialogo", "id": "saggio_1" }` | |
| `muovi` | `{ "fai": "muovi", "chi": "png_prova", "verso": "porta" }` | `verso`: un oggetto `punto` o `partenza` della mappa. In alternativa `"passi": [[2, 0], [0, -1]]` (in tile). Facoltativi `"velocita"` (pixel al secondo) e `"aspetta": false` (la scena prosegue mentre cammina). `chi` è `liv` o il nome dell'oggetto sulla mappa |
| `guarda` | `{ "fai": "guarda", "chi": "liv", "direzione": "su" }` | `giu`, `su`, `sinistra`, `destra` |
| `attendi` | `{ "fai": "attendi", "ms": 1000 }` | millisecondi |
| `dissolvenza` | `{ "fai": "dissolvenza", "verso": "nero", "ms": 800 }` | `nero` oscura, `scena` torna a vedere |
| `nero` | `{ "fai": "nero", "ms": 2500, "testo": "…" }` | Schermo nero per un po', con un testo facoltativo al centro. Se lo schermo non era già nero, alla fine torna a vedere di colpo |
| `musica` | `{ "fai": "musica", "brano": "prova_tensione", "ms": 1500 }` | Cambio di brano con dissolvenza incrociata; `"brano": null` = silenzio |
| `scuoti` | `{ "fai": "scuoti", "ms": 400 }` | Scuote lo schermo |
| `mostra` | `{ "fai": "mostra", "chi": "creatura_prova", "visibile": false }` | Fa comparire o sparire un personaggio (solo finché si resta sulla mappa: per sempre si usa `appare_se`) |
| `imposta` | `{ "fai": "imposta", "flag": { "x": true } }` | |
| `se` | `{ "fai": "se", "condizione": …, "allora": [ … ], "altrimenti": [ … ] }` | |
| `combattimento` | `{ "fai": "combattimento", "incontro": "verme", "obbligato": { "fine": "pv_zero" } }` | `incontro`: un incontro di `nemici_prova.json`. Senza `obbligato` è uno scontro normale (a 0 PV: game over). Con `obbligato` il giocatore non può vincere e la scena prosegue: vedi sotto |
| `libro` | `{ "fai": "libro", "id": "filastrocca" }` | Dà un libro a Liv |
| `riposo` | `{ "fai": "riposo" }` | PV pieni (Linfa piena se il Flusso dell'Oblio è attivo) e salvataggio |
| `mappa` | `{ "fai": "mappa", "mappa": "casa_lunga", "partenza": "letto" }` | Cambia mappa. Deve essere l'ultimo comando della scena |

### Combattimento a esito obbligato
`"obbligato": { "fine": "pv_zero" | "turni" | "primo", "turni": 4 }`
- `pv_zero` (predefinito): finisce quando Liv cade.
- `turni`: Liv non cade; finisce dopo `turni` azioni di Liv.
- `primo`: la prima delle due.

I nemici non scendono mai sotto 1 PV. Dopo lo scontro la scena può guardare com'è andata con `{ "esito": "sconfitta" }` o `{ "esito": "interrotto" }`. Regole complete: `docs/liv_kit_combattimento.md`, sezione 6ter.

## Libri del mondo (`libri.json`)
```json
"filastrocca": {
  "titolo": "[DA SCRIVERE]",
  "autore": null,
  "genere": "[DA SCRIVERE: mito]",
  "pagine": ["prima pagina", "seconda pagina"]
}
```
- I libri sono testi scritti da qualcuno **nel mondo** (miti, cronache, preghiere, diari), con punti di vista parziali o falsi. Mai spiegazioni oggettive della lore.
- `autore: null` = autore ignoto.
- Ogni elemento di `pagine` è una pagina a schermo; il testo va a capo da solo.
- Si raccolgono sulla mappa (oggetto `libro`) o con il comando di scena `libro`, e restano nell'archivio del menu (Esc → Libri), nell'ordine in cui sono stati trovati.

## Parole da non usare
Nei testi di gioco mai "elfi", "nani", "mana", "magia": un test automatico lo controlla. La risorsa si chiama Linfa.
