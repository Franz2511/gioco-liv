# Mappe (Tiled)

Le mappe si disegnano con [Tiled](https://www.mapeditor.org/) (gratuito) e si salvano in formato **JSON** (`.tmj`) in questa cartella. Per aggiungerne una, scrivila in `public/data/mappe.json` con un id e un nome (il nome compare sullo schermo quando Liv entra).

Le mappe di prova `prova_esterno.tmj` e `prova_interno.tmj` sono un buon punto di partenza: aprile in Tiled e guarda come sono fatte.

## Regole
- **Mappa → Proprietà**: orientamento *ortogonale*, tile di **32×32** pixel, mappa **non infinita**.
- **Tileset incorporato** nella mappa (in Tiled: icona "Incorpora tileset" nel pannello dei tileset). Le immagini dei tileset vanno in `public/grafica/`.
- **Collisioni**: nel tileset, seleziona i tile su cui non si cammina (muri, acqua, tronchi…) e aggiungi la proprietà personalizzata `collisione` (booleana, spuntata).
- Proprietà della mappa (facoltativa): `musica`, con la chiave di un brano di `public/data/risorse.json`.

## Strati
| Nome | Tipo | Contenuto |
| --- | --- | --- |
| `terreno` | tile | Obbligatorio. Il suolo e tutto ciò che sta sotto ai personaggi |
| `sopra` | tile | Facoltativo. Ciò che copre i personaggi (chiome degli alberi, travi, tetti visti da sotto) |
| `oggetti` | oggetti | Obbligatorio. Gli oggetti elencati qui sotto |

Altri strati di tile si disegnano sotto ai personaggi, nell'ordine di Tiled.

## Oggetti
Ogni oggetto ha una **Classe** (in Tiled: campo "Classe" o "Tipo") e a volte delle proprietà personalizzate. Per i personaggi e i libri basta un **punto** (dove poggiano i piedi); uscite, inneschi e riposo sono **rettangoli**.

| Classe | Nome | Proprietà | Cosa fa |
| --- | --- | --- | --- |
| `partenza` | obbligatorio, unico | `direzione` (facoltativa: `giu`, `su`, `sinistra`, `destra`) | Dove compare Liv entrando nella mappa |
| `punto` | obbligatorio | | Un punto con un nome, per i movimenti delle scene |
| `uscita` | | `mappa`, `partenza` | Liv ci entra e passa all'altra mappa, alla partenza indicata |
| `personaggio` | il nome usato dalle scene | `id` (da `personaggi.json`) | Un personaggio con cui parlare |
| `libro` | | `id` (da `libri.json`) | Un libro da raccogliere |
| `innesco` | obbligatorio | `scena`, `una_volta` (booleana) | Quando Liv ci entra parte la scena. Con `una_volta` succede una sola volta per partita |
| `interazione` | | `scena` | Una scena che parte quando Liv lo esamina (Invio) |
| `riposo` | | | Punto di riposo: PV pieni e salvataggio |

All'avvio il gioco controlla ogni mappa: se manca qualcosa o un riferimento è sbagliato, mostra l'elenco dei problemi.
