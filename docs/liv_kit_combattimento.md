# Specifica: kit di combattimento di Liv

Gioco a turni in stile Final Fantasy classico. Questo documento definisce risorse, stati e abilità della protagonista Liv. Tutti i valori numerici sono parametri di bilanciamento: tenerli in una configurazione dati, non scritti nel codice.

## 1. Principio di design

Liv può manipolare la linfa (il sangue) solo tramite contatto o ferita.
Ciclo di gioco: lo Stocco applica Ferite, le abilità di linfa consumano o sfruttano le Ferite.

## 2. Statistiche base di Liv (livello 1)

| Statistica | ID | Valore | Note |
| --- | --- | --- | --- |
| Punti vita | `hp_max` | 220 | Bassi: è una duellante |
| Attacco | `atk` | 30 | Medio |
| Difesa | `def` | 10 | Bassa |
| Velocità | `spd` | 40 | Alta: agisce spesso |
| Precisione | `precisione` | 4 | Alta: è una duellante, colpisce dove vuole |
| Armatura | `armatura` | 2 | Bassa: quanto è difficile colpirla. Diversa dalla Difesa |
| Linfa massima | `linfa_max` | 100 | Risorsa delle abilità |
| Linfa iniziale | `linfa_start` | 50 | Solo nel primo combattimento del gioco (vedi 3.1) |

Questi sono i valori del livello 1. Come crescono salendo di livello: sezione 2bis.

**Equipaggiamento iniziale:** nessuno. Nel capitolo 0 Liv è una bambina; riceve lo stocco durante gli anni con il saggio (scena 0.4). I valori della tabella sono senza equipaggiamento.

## 2bis. Crescita di Liv

Livello massimo nel primo episodio: **15**. Tutti i numeri di questa sezione stanno in `public/data/crescita.json`.

### Crescita automatica
A ogni livello guadagnato: **+10 PV** (`hp_max`) e **+2 Linfa massima** (`linfa_max`).

### Punti statistica
A ogni livello guadagnato: **4 punti**. Il giocatore li distribuisce in una schermata dedicata, con l'anteprima dei valori prima di confermare. Può anche tenerli da parte.

| Attributo | Effetto per acquisto | Costo | Tetto |
| --- | --- | --- | --- |
| Vigore | +10 PV | 1 punto | nessuno |
| Forza | +2 ATK | 1 punto | nessuno |
| Tempra | +1 DIF | 1 punto | nessuno |
| Rapidità | +1 VEL | 1 punto | VEL massima 55 |
| Sangue | +5 Linfa max | 1 punto | nessuno |
| Precisione | +1 Precisione | 3 punti | Precisione massima 10 |
| Armatura | +1 Armatura | 3 punti | Armatura massima 7 |

- I nomi degli attributi sono provvisori: li conferma Francesco.
- I tetti della tabella valgono per la statistica che Liv sviluppa con i punti (base + acquisti).
- L'equipaggiamento (`bonus_precisione`, `bonus_armatura`) si somma oltre quel tetto, ma il valore finale usato nel tiro per colpire (statistica + equipaggiamento) ha un **tetto totale**: **Precisione 12**, **Armatura 9**.

### Riallocazione
Un personaggio specifico (`[DA DEFINIRE con Francesco, ipotesi: una salassatrice]`) azzera tutti i punti spesi e li restituisce da ridistribuire. La crescita automatica non viene toccata. Ha un costo `[SEGNAPOSTO: valuta o oggetto raro]`. Disponibile dal capitolo 1.

### Esperienza
- Punti per passare dal livello L al successivo: **20 × L + 10**.
- Punti dati da un nemico sconfitto: **8 × livello del nemico**. Creature dello squarcio: **+50%** (arrotondato per difetto).
- L'esperienza si guadagna solo vincendo lo scontro. Al livello massimo non si accumula più.

## 3. Risorse

### 3.1 Linfa
- Valore intero tra 0 e `linfa_max`.
- **Non si rigenera da sola durante il combattimento**: si ottiene solo con Assorbire e con gli oggetti.
- **Non si azzera tra un combattimento e l'altro**: Liv inizia ogni scontro con la Linfa che aveva alla fine del precedente (mai oltre `linfa_max`). `linfa_start` vale solo per il primo combattimento del gioco.
- Un'abilità con costo maggiore della Linfa disponibile non è selezionabile.

### 3.2 Flusso dell'Oblio (`flusso_oblio`): effetto di riposo
- Quando Liv riposa (punti di salvataggio, casa lunga, locande): i PV tornano al massimo e, grazie al Flusso dell'Oblio, anche la Linfa torna al massimo.
- Non dà Linfa durante il combattimento.
- Flag `flusso_oblio_attivo` (bool, default `true`, salvato con i flag di storia). Se `false`, il riposo ricarica i PV ma **non** la Linfa. Serve alla storia: il legame con l'Oblio può spezzarsi.

### 3.3 Contatore Squarcio (`squarcio`) — variabile globale nascosta
- Intero, parte da 0, persiste tra i combattimenti (salvataggio di gioco).
- Quando Liv riceve Linfa oltre `linfa_max`, l'eccesso non va perso: si accumula in `eccesso_linfa`.
- Ogni 10 punti di `eccesso_linfa`: `squarcio += 1` e `eccesso_linfa -= 10`.
- Il giocatore non vede questo valore, né l'eccesso.
- Ogni volta che `squarcio` aumenta, a schermo compare per 5 secondi, in rosso e in dissolvenza, la scritta "Gli squarci aumentano". Nessun numero: il giocatore capisce solo che qualcosa sta accadendo.
- Anche il Flusso dell'Oblio non si nomina mai a schermo: al riposo la Linfa torna piena e basta.
- Effetti (da implementare in seguito): aumenta frequenza e forza degli incontri con le creature dello squarcio; condiziona il finale.

### 3.3bis PV tra un combattimento e l'altro, salvataggio e game over
- I PV **non** si ricaricano tra uno scontro e l'altro, come nei vecchi Final Fantasy: Liv inizia ogni scontro con i PV che aveva alla fine del precedente.
- PV e Linfa tornano al massimo solo con il riposo (3.2) e con gli oggetti.
- Si salva ai punti di salvataggio (il riposo). Tutto ciò che succede dopo resta in memoria fino al salvataggio successivo.
- Se Liv arriva a 0 PV: **game over** e ritorno all'ultimo salvataggio.

### 3.4 Ordine dei turni
- A carica, come in Final Fantasy X: ogni personaggio accumula carica in base alla propria `spd` e agisce quando la carica è piena. Chi è più veloce agisce più spesso.
- Il tempo **non scorre** mentre il giocatore sceglie l'azione.
- A schermo è sempre visibile l'ordine dei prossimi turni.

## 4. Stato: Ferita (`ferita`)

Stato applicato ai nemici.

| Campo | Valore |
| --- | --- |
| Cariche massime (nemici normali) | 3 |
| Cariche massime (creature dello squarcio) | 5 |
| Danno per carica | 20% dell'ATK di chi l'ha applicata (Liv), arrotondato per difetto, minimo 1. Non dipende dai PV del bersaglio |
| Momento del danno | Inizio del turno del bersaglio |
| Durata | 3 turni del bersaglio. Ogni nuova carica applicata rinnova la durata di **tutte** le cariche a 3. Quando la durata arriva a 0, tutte le cariche spariscono |
| Boss (`tag: boss`) | Subisce metà del danno da Ferita (per difetto, minimo 1) |

- Le cariche oltre il massimo vengono ignorate, ma il tentativo di applicarle rinnova comunque la durata.
- Il danno da Ferita ignora la difesa.
- Ordine a inizio turno del bersaglio: prima il danno, poi la durata scende di 1 (quindi le Ferite fanno danno per 3 turni).
- Esempio: Liv con ATK 30, 3 cariche → 6 a carica, 18 per turno; contro un boss 9.

## 5. Formula di danno

```
danno = floor(potenza * atk_attaccante) - def_bersaglio
danno = max(danno, 1)
```

`potenza` è un moltiplicatore (1.0 = 100%).

### 5ter. Ordine del calcolo del danno subito
Per ogni colpo andato a segno, nell'ordine:
1. danno base (formula sopra, già con il minimo 1);
2. critico: ×2;
3. Parata: ÷2, arrotondato per difetto;
4. minimo 1: il danno non scende mai sotto 1, anche dopo la Parata;
5. lo Scudo di cristallo assorbe quanto può;
6. il resto va ai PV.

Se lo Scudo assorbe tutto, i PV non scendono: il minimo 1 vale per il danno del colpo, non per i PV persi.

## 5bis. Tiro per colpire (d20 nascosto)

Vale per **tutti** i personaggi, Liv e nemici, con le stesse regole. Il tiro non viene mai mostrato al giocatore: vede solo "colpito", "mancato" o "critico".

### Statistiche coinvolte
- `precisione` (attaccante): più è alta, più è facile colpire.
- `armatura` (bersaglio): più è alta, più è difficile essere colpiti. È separata da `def`, che riduce solo il danno.
- `livello` di attaccante e bersaglio.
- Equipaggiamento: ogni oggetto può avere `bonus_precisione` e `bonus_armatura` (interi, anche negativi), sommati alla statistica relativa.

### Formula
```
diff_livello = clamp(livello_bersaglio - livello_attaccante, -5, +5)

soglia = 10
       + (armatura_bersaglio + bonus_armatura_equip_bersaglio)
       + diff_livello
       - (precisione_attaccante + bonus_precisione_equip_attaccante)

soglia = clamp(soglia, 2, 20)

tiro = d20 casuale (1-20)
```

### Esito
| Tiro | Esito |
| --- | --- |
| 1 naturale | Mancato, sempre |
| 20 naturale | Critico, sempre a segno: danno finale ×2 |
| tiro ≥ soglia | Colpito |
| tiro < soglia | Mancato |

- Probabilità di colpire = (21 − soglia) / 20. Esempio: soglia 9 → 60%.
- Il clamp 2-20 garantisce che nessun colpo sia mai certo (l'1 manca sempre) e nessuno impossibile (il 20 colpisce sempre).
- Critico: calcolare il danno normale con la formula del punto 5, poi moltiplicare per 2.
- Tutto ciò che deriva dal danno inflitto segue il critico: un Assorbire critico raddoppia anche la Linfa e i PV recuperati.

### Quali azioni tirano
| Azione | Tira il d20? |
| --- | --- |
| Stocco | Sì |
| Lama di sangue | Sì, contro il bersaglio (non contro la fonte) |
| Assorbire | Sì |
| Contrattacco della Parata | Sì |
| Attacchi dei nemici | Sì |
| Emorragia | No, colpisce sempre |
| Scudo di cristallo | No, non è un attacco |
| Danno da Ferita a inizio turno | No, colpisce sempre |

### Regola unica per i colpi mancati
Se un'azione manca: il costo in Linfa viene pagato comunque, e l'azione non ha **nessun** altro effetto. Quindi:
- Stocco mancato: nessuna Ferita applicata.
- Lama di sangue mancata: le Ferite della fonte **non** vengono consumate.
- Assorbire mancato: nessuna Linfa né PV recuperati.
- Contrattacco mancato: nessuna Ferita applicata. La riduzione dei danni della Parata resta comunque attiva.

## 6. Tag nemico: creatura dello squarcio (`tag: squarcio`)

I nemici con questo tag sono contenitori di linfa rubata.
- Assorbire: danno ×2. La Linfa recuperata è pari al danno inflitto (già raddoppiato): in totale ×2, non ×4.
- Ferita: massimo 5 cariche invece di 3.

### 6bis. Tag nemico: boss (`tag: boss`)
- Ferita: subisce metà del danno da Ferita (arrotondato per difetto, minimo 1).

### 6ter. Scontri a esito obbligato
Uno scontro che il giocatore non può vincere e che fa proseguire la storia anche in sconfitta (classico dei vecchi FF). Si dichiara nella scena scriptata che lo avvia (`public/data/scene.json`, comando `combattimento` con `obbligato`).
- I nemici non scendono mai sotto 1 PV (né con i colpi né con le Ferite).
- Come finisce (`obbligato.fine`):
  - `pv_zero` (**predefinito**, se non è scritto): finisce quando Liv arriva a 0 PV.
  - `turni`: Liv non scende sotto 1 PV; lo scontro finisce dopo `turni` azioni di Liv.
  - `primo`: finisce alla prima delle due cose (Liv a 0 PV oppure `turni` azioni di Liv).
- Esito: `sconfitta` (Liv a 0 PV) oppure `interrotto` (turni scaduti). La scena può proseguire in modo diverso secondo l'esito.
- Niente game over e niente esperienza. Se Liv è arrivata a 0 PV, torna a PV pieni; se lo scontro è stato interrotto, i PV restano quelli che ha. `[DA CONFERMARE con Francesco]`
- Assorbire su un nemico a 1 PV non toglie PV, quindi non dà Linfa.

## 7. Abilità

### 7.1 Stocco (`stocco`) — attacco base
| Campo | Valore |
| --- | --- |
| Costo | 0 Linfa |
| Bersaglio | Un nemico |
| Potenza | 1.0 |
| Effetto | Applica 1 carica di Ferita al bersaglio |

### 7.2 Lama di sangue (`lama_di_sangue`)
| Campo | Valore |
| --- | --- |
| Costo | 15 Linfa |
| Requisito | Esiste almeno un nemico con Ferita ≥ 1 |
| Selezione | Il giocatore sceglie due cose: la **fonte** (un nemico con Ferita) e il **bersaglio** (qualsiasi nemico, anche la fonte stessa) |
| Potenza | 1.5 + 0.3 × cariche di Ferita della fonte |
| Effetto | Azzera tutte le cariche di Ferita della fonte, poi infligge il danno al bersaglio |

Lore: il sangue uscito da un corpo diventa una lama cristallizzata che Liv può scagliare contro chiunque.

### 7.3 Assorbire (`assorbire`)
| Campo | Valore |
| --- | --- |
| Costo | 0 Linfa |
| Requisito | Il bersaglio ha Ferita ≥ 1 |
| Bersaglio | Un nemico |
| Potenza | 0.6 |
| Effetto 1 | Liv recupera Linfa pari al danno inflitto. Il danno inflitto non supera i PV che il bersaglio aveva ancora |
| Effetto 2 | Liv recupera PV pari al 25% del danno inflitto (arrotondato per difetto) |
| Bonus squarcio | Contro `tag: squarcio`: danno ×2; la Linfa recuperata resta pari al danno inflitto (quindi raddoppia con lui, totale ×2) |
| Eccesso | La Linfa oltre `linfa_max` va in `eccesso_linfa` (vedi 3.3) |

Dopo aver calcolato il proprio effetto, **consuma 1 carica di Ferita** del bersaglio (se il bersaglio è ancora vivo). Se era l'ultima, la Ferita sparisce. Se Assorbire manca, non consuma nulla.

### 7.4 Parata (`parata`)
| Campo | Valore |
| --- | --- |
| Costo | 5 Linfa |
| Bersaglio | Liv stessa |
| Durata | Fino all'inizio del turno successivo di Liv |
| Effetto 1 | Tutti i danni subiti da Liv sono dimezzati (arrotondati per difetto, minimo 1: vedi 5ter) |
| Effetto 2 | Se Liv è colpita da un attacco in mischia: contrattacca subito l'attaccante con potenza 0.5 e gli applica 1 carica di Ferita |

- Il contrattacco scatta una volta per ogni attacco in mischia ricevuto.
- Gli attacchi a distanza e di linfa vengono dimezzati ma non provocano contrattacco.
- Ogni attacco nemico deve avere un campo `tipo: mischia | distanza | linfa`. A schermo il tipo `linfa` si chiama "Linfa". La parola "magia" non si usa, né nei dati né nei testi.

## 7bis. Abilità sbloccabili con la crescita

Ogni abilità ha un campo `sblocco` con due opzioni: un livello (`livello_suggerito`) oppure un evento di storia (`evento_storia`, ID da definire). Il gioco deve supportare entrambe. Se sono indicati tutti e due, **basta uno dei due**.

### 7.5 Scudo di cristallo (`scudo_cristallo`)
| Campo | Valore |
| --- | --- |
| Sblocco | Livello suggerito 5 |
| Costo | 10 Linfa |
| Requisito | Esiste almeno un nemico con Ferita ≥ 1 |
| Selezione | Il giocatore sceglie la **fonte** (un nemico con Ferita) |
| Effetto 1 | Azzera tutte le cariche di Ferita della fonte |
| Effetto 2 | Liv ottiene uno scudo che assorbe danni pari a 20 + 15 × cariche consumate |
| Durata | Contatore che parte da 3 all'uso; scende di 1 all'inizio di ogni turno successivo di Liv; a 0 lo scudo sparisce. Sparisce anche se il suo valore arriva a 0 |

- Lo scudo assorbe i danni prima dei PV e prima della riduzione della Parata (applicare la Parata al danno, poi sottrarre dallo scudo).
- Un nuovo Scudo di cristallo sostituisce quello attivo, non si somma.
- Lore: il sangue del nemico si cristallizza attorno a Liv come un'armatura.

### 7.6 Emorragia (`emorragia`)
| Campo | Valore |
| --- | --- |
| Sblocco | Livello suggerito 10 |
| Costo | 35 Linfa |
| Requisito | Esiste almeno un nemico con Ferita ≥ 1 |
| Bersaglio | Tutti i nemici con Ferita ≥ 1 |
| Potenza | Per ogni bersaglio: 0.8 + 0.4 × le sue cariche di Ferita |
| Effetto | Ogni bersaglio subisce il proprio danno, poi tutte le sue Ferite vengono azzerate |

- I nemici senza Ferita non vengono colpiti.
- Lore: Liv fa esplodere verso l'esterno il sangue di ogni ferita aperta sul campo.

## 7ter. Nemici
Precisione e Armatura dei nemici crescono con il loro livello L:
- nemici base: `precisione` = 2 + floor((L − 1) / 3), `armatura` = 3 + floor((L − 1) / 4);
- creature dello squarcio: `precisione` = 3 + floor((L − 1) / 3), `armatura` = 1 + floor((L − 1) / 4).

PV, ATK e DIF sono segnaposto per tipo di nemico, marcati `[SEGNAPOSTO]`, finché Francesco non definisce i nemici veri. Il livello dei nemici di prova è uguale a quello di Liv.

## 8. Dati di esempio (JSON)

```json
{
  "liv": {
    "hp_max": 220, "atk": 30, "def": 10, "spd": 40,
    "precisione": 4, "armatura": 2,
    "linfa_max": 100, "linfa_start": 50
  },
  "tiro_per_colpire": {
    "dado": 20, "soglia_base": 10,
    "soglia_min": 2, "soglia_max": 20,
    "diff_livello_max": 5,
    "critico_naturale": 20, "mancato_naturale": 1, "moltiplicatore_critico": 2
  },
  "equip_esempio": {
    "stocco_base": { "bonus_precisione": 1, "bonus_armatura": 0 }
  },
  "passive": {
    "flusso_oblio": { "effetto": "riposo_ricarica_linfa", "attivo": true }
  },
  "stati": {
    "ferita": {
      "cariche_max": 3, "cariche_max_squarcio": 5,
      "danno_percentuale_atk": 0.2, "durata_turni": 3, "riduzione_boss": 0.5, "ignora_difesa": true
    }
  },
  "abilita": {
    "stocco":         { "costo": 0,  "potenza": 1.0, "applica_ferita": 1 },
    "lama_di_sangue": { "costo": 15, "potenza_base": 1.5, "potenza_per_carica": 0.3 },
    "assorbire":      { "costo": 0,  "potenza": 0.6, "cura_percentuale": 0.25, "molt_squarcio": 2 },
    "parata":         { "costo": 5,  "riduzione_danni": 0.5, "potenza_contrattacco": 0.5, "applica_ferita": 1 },
    "scudo_cristallo": { "costo": 10, "scudo_base": 20, "scudo_per_carica": 15, "durata_turni": 3,
                         "sblocco": { "livello_suggerito": 5, "evento_storia": null } },
    "emorragia":       { "costo": 35, "potenza_base": 0.8, "potenza_per_carica": 0.4,
                         "sblocco": { "livello_suggerito": 10, "evento_storia": null } }
  },
  "squarcio": { "eccesso_per_punto": 10 }
}
```

## 9. Criteri di verifica (test)

1. Stocco su un nemico con 3 Ferite (nemico normale): le cariche restano 3.
2. Stocco su una creatura dello squarcio con 3 Ferite: le cariche diventano 4.
3. Lama di sangue con fonte a 3 Ferite: potenza = 1.5 + 0.9 = 2.4; la fonte torna a 0 Ferite.
4. Assorbire su un nemico senza Ferita: non selezionabile.
5. Liv con 95 Linfa usa Assorbire e recupera 20: Linfa = 100, `eccesso_linfa` = 15, `squarcio` +1, `eccesso_linfa` = 5.
6. Parata attiva, attacco in mischia da 40: Liv subisce 20, l'attaccante subisce il contrattacco e ottiene 1 Ferita.
7. Nessun aumento di Linfa all'inizio del turno di Liv (decisione del 05/12/2026: la rigenerazione per turno non esiste più).
8. Il danno minimo di qualsiasi attacco è sempre 1.
9. Scudo di cristallo con fonte a 2 Ferite: scudo = 20 + 30 = 50; la fonte torna a 0 Ferite.
10. Scudo da 50 con Parata attiva, attacco da 40: danno dimezzato a 20, lo scudo scende a 30, PV invariati.
11. Emorragia con nemico A a 3 Ferite, nemico B a 1 Ferita, nemico C a 0: A subisce potenza 2.0, B potenza 1.2, C nessun danno; A e B tornano a 0 Ferite.
12. Abilità con `sblocco` non soddisfatto: non compare nel menu.
13. Liv (livello 3, precisione 4, nessun equip) attacca un nemico livello 3 con armatura 3: soglia = 10 + 3 + 0 − 4 = 9.
14. Stesso attacco contro un nemico livello 10: diff_livello limitata a +5, soglia = 14.
15. Soglia calcolata 0: viene portata a 2. Soglia calcolata 25: viene portata a 20.
16. Tiro 1 con soglia 2: mancato. Tiro 20 con soglia 20: critico, danno ×2.
17. Lama di sangue mancata con fonte a 3 Ferite: 15 Linfa spese, la fonte resta a 3 Ferite, nessun danno.
18. Emorragia e danno da Ferita non eseguono mai il tiro.
19. Parata attiva, contrattacco mancato: il danno subito da Liv resta dimezzato, nessuna Ferita applicata all'attaccante.

### Criteri aggiunti dalle decisioni del 04/12/2026
20. Parata attiva, colpo da 1: Liv subisce 1, non 0.
21. Critico da 40 con Parata e Scudo da 50: 40 ×2 = 80, ÷2 = 40, lo scudo scende a 10, PV invariati.
22. Assorbire critico contro una creatura dello squarcio: danno = base ×2 (squarcio) ×2 (critico); Linfa recuperata = quel danno; PV recuperati = 25% di quel danno.
23. Scudo di cristallo usato: contatore 3; dopo tre inizi di turno di Liv lo scudo non c'è più.
24. Abilità con sia livello sia evento: si sblocca se è soddisfatto uno dei due.
25. Attacco nemico di tipo `linfa` con Parata attiva: dimezzato, nessun contrattacco.

### Criteri aggiunti dalle decisioni del 05/12/2026
26. Assorbire su un nemico con 10 PV e danno calcolato 18: Linfa recuperata 10, PV recuperati 2.
27. Ogni livello dà esattamente 4 punti, +10 PV e +2 Linfa max.
28. Non si può superare nessun tetto (VEL 55, Precisione 10, Armatura 7).
29. Precisione e Armatura costano 3 punti per +1.
30. Dopo la riallocazione i punti disponibili sono pari a tutti quelli spesi, e le statistiche tornano ai valori base più la crescita automatica.
31. Esperienza: dal livello L al successivo servono 20 × L + 10 punti; un nemico dà 8 × livello, +50% se creatura dello squarcio.
32. Nemici: Precisione e Armatura seguono le formule della sezione 7ter.
33. Riposo con `flusso_oblio_attivo = true`: PV e Linfa pieni.
34. Riposo con `flusso_oblio_attivo = false`: PV pieni, Linfa invariata.
35. La Linfa a fine scontro è quella di inizio dello scontro successivo; `linfa_start` solo nel primo.
36. Tetti totali (statistica + equipaggiamento): Precisione 12, Armatura 9.
37. Al tetto dei punti (Precisione 10, Armatura 7) l'equipaggiamento si somma fino al tetto totale: 10 + 4 → 12; 7 + 5 → 9.
38. Sotto il tetto totale l'equipaggiamento si somma per intero.
39. I PV a fine scontro sono quelli di inizio dello scontro successivo.
40. Liv a 0 PV: sconfitta e ritorno all'ultimo salvataggio (livello, PV, squarcio come al salvataggio).
41. Liv con ATK 30: 3 cariche di Ferita = 18 danni per turno (6 a carica).
42. Un nemico con 2 Ferite e durata 1 riceve una nuova carica: 3 cariche, durata di nuovo 3.
43. Assorbire su un nemico con 1 Ferita: effetto calcolato normalmente, poi il nemico resta con 0 cariche.
44. Boss con 3 Ferite da Liv con ATK 30: 9 danni per turno.

### Criteri aggiunti con la Fase 2 (scontri a esito obbligato, 05/12/2026)
45. Senza `fine`, uno scontro obbligato finisce a 0 PV di Liv.
46. In uno scontro obbligato i nemici non scendono sotto 1 PV, nemmeno con le Ferite: il giocatore non può vincere.
47. `pv_zero`: quando Liv arriva a 0 PV lo scontro finisce in sconfitta.
48. `turni`: Liv non scende sotto 1 PV; dopo N azioni di Liv lo scontro finisce come interrotto.
49. `primo`: finisce alla prima delle due condizioni.
50. `turni` e `primo` senza un numero di turni ≥ 1 sono un errore nei dati.

## 10. Registro delle decisioni
| Data | Decisione |
| --- | --- |
| 04/12/2026 | Assorbire contro creature dello squarcio: totale ×2 (Linfa = danno inflitto già raddoppiato). |
| 04/12/2026 | Danno minimo 1 anche dopo la Parata. |
| 04/12/2026 | Ordine del calcolo: base → critico → Parata → minimo 1 → Scudo → PV. |
| 04/12/2026 | Assorbire critico raddoppia anche Linfa e PV recuperati. |
| 04/12/2026 | Turni a carica stile FFX, tempo fermo durante la scelta, ordine dei prossimi turni a schermo. |
| 04/12/2026 | Scudo di cristallo: contatore da 3, scende all'inizio di ogni turno successivo di Liv. |
| 04/12/2026 | Sblocco: basta livello oppure evento. |
| 04/12/2026 | Liv inizia senza equipaggiamento; lo stocco arriva nella scena 0.4. |
| 04/12/2026 | Nemici: valori segnaposto (vedi 7ter). |
| 04/12/2026 | Tipo di attacco `magia` rinominato `linfa`; a schermo "Linfa". |
| 05/12/2026 | Assorbire: il danno inflitto (e quindi Linfa e PV recuperati) non supera i PV rimasti al bersaglio. |
| 05/12/2026 | Flusso dell'Oblio e squarcio mai mostrati; quando lo squarcio sale compare per 5 secondi "Gli squarci aumentano". |
| 05/12/2026 | Lama di sangue: il bersaglio può essere anche la fonte. |
| 05/12/2026 | Crescita di Liv: livello massimo 15, crescita automatica, punti statistica, riallocazione, esperienza (sezione 2bis). |
| 05/12/2026 | Nemici: Precisione e Armatura in base al livello (sezione 7ter). |
| 05/12/2026 | Niente rigenerazione di Linfa a ogni turno. La Linfa resta tra uno scontro e l'altro. Il Flusso dell'Oblio diventa un effetto di riposo (Linfa piena al riposo, se il flag è attivo). |
| 05/12/2026 | I PV restano tra uno scontro e l'altro; il riposo li ricarica. A 0 PV: game over e ritorno all'ultimo salvataggio. |
| 05/12/2026 | Tetti totali con l'equipaggiamento: Precisione 12, Armatura 9 (sopra i tetti dei punti, 10 e 7). |
| 05/12/2026 | Ferita: danno per carica 20% dell'ATK di Liv (non più 3% dei PV), durata 3 turni rinnovata da ogni nuova carica; Assorbire consuma 1 carica; tag `boss` con metà del danno da Ferita. |
| 05/12/2026 | Scontri a esito obbligato: nei dati si sceglie se finiscono a 0 PV di Liv, dopo N turni o alla prima delle due; predefinito a 0 PV (sezione 6ter). |
