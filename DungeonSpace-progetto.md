# DungeonSpace | Piano di sviluppo del tavolo virtuale

**Decisione per i primi test.** Il [perimetro della beta](docs/beta-base.md) e lo [stile definitivo Il Grimorio Sommerso](DESIGN.md) prevalgono sulle alternative descritte nel piano iniziale. Il catalogo è limitato a XPHB, XDMG e XMM da 5etools-src.

**Revisione 2 · 18 dicembre 2026 · Team di due sviluppatori · Prototipo locale in revisione**

**Stato della consegna.** La prova F5 → G5 tra master 2D e giocatore 3D è riuscita sul commit `b78666d`. Il tavolo usa memoria di processo e un solo giocatore condiviso. L’accesso privato e il ripristino dopo riavvio restano aperti. Il seguito distingue gli obiettivi del prodotto dalle [scelte del prototipo](docs/adr/0001-tavolo-locale.md).

**[Roadmap, priorità e dipendenze su GitHub](docs/roadmap.md)**

[Prodotto](#1-prodotto) · [Dati](#2-dati-e-manuali) · [Mappe](#3-dalla-mappa-alla-scena) · [Architettura](#4-architettura) · [Contratti](#5-contratti-e-permessi) · [Sviluppo](#6-piano-di-sviluppo) · [Git](#7-flusso-git) · [Collaudo](#8-collaudo-e-rilascio)

## 1. Prodotto

DungeonSpace è una webapp proprietaria per preparare e giocare campagne private su invito con le regole revisionate di D&D 2024, indicate internamente come `dnd-2024`. Il master (DM) prepara la scena una volta. Allo stesso tavolo un giocatore può usare la vista dall'alto e un altro la vista 3D. Una porta aperta, un tiro o un cambio di turno valgono per tutti gli utenti autorizzati, anche dopo una disconnessione.

**Decisione di investimento.** Costruire subito un piccolo incontro con entrambe le viste. Usare il tempo necessario al DM per ottenere una scena giocabile come misura di successo della ricostruzione. Se il riconoscimento automatico fallisce, conservare il valore del lavoro con un editor di pareti e porte che genera comunque il 3D.

### Prima partita da rendere possibile

1. Il DM crea una campagna privata, seleziona edizione e fonti consentite, invita due giocatori e pianifica una sessione con data, fuso e note riservate.
2. Un giocatore crea il PG, sceglie le opzioni consentite, consulta una voce del compendio e trascina un incantesimo sulla scheda. L'altro riceve un personaggio già pronto.
3. Il DM seleziona una mappa, controlla scala e variante giocatore, corregge una porta, piazza due esemplari dello stesso mostro e verifica l'anteprima di ciascun giocatore.
4. Si gioca un incontro con iniziativa, movimento, dadi, danni e condizioni. Un giocatore passa al 3D a metà turno. Il DM rivela una stanza e condivide un documento.
5. Il gruppo sospende e riprende dalla stessa posizione. Il DM chiude la sessione, pubblica il riepilogo e prepara la successiva conservando le schede.

### Organizzazione dell'interfaccia

**Qualità dell’interfaccia · DS-26.** Ogni flusso deve far capire dove ci si trova, quale azione compiere e come rimediare a un errore. L’identità visiva riprende la cartografia del tavolo. Titoli in carattere serif, testo operativo ad alta leggibilità, fondi petrolio, avorio per i contenuti e ottone per l’azione principale. Usare componenti e termini coerenti tra portale, editor e tavolo. Riservare il colore di allarme ai problemi, sempre accompagnato da testo.

Verificare ogni passaggio con tastiera, puntatore e touch. Controllare contrasto, focus visibile, riduzione del movimento e assenza di scorrimento orizzontale nei moduli a 360 px. Provare caricamento, assenza di dati, errore e conferma con testi reali. Nelle due sessioni di beta annotare dove un nuovo giocatore ha bisogno di spiegazioni per entrare, trovare la scheda, tirare e riprendere la partita.

| Area | Azioni principali | Vincolo progettuale |
|---|---|---|
| Home | Riprendi partita, campagne, inviti, prossime date | Ultima scena accessibile per utente |
| Campagna | Membri, fonti, sessioni, diario, schede, scene, archivio | Separare preparazione e partita in corso |
| Compendio | Ricerca per nome, tipo, fonte, livello, filtri edizione | Ogni risultato indica provenienza e versione |
| Preparazione DM | Libreria, calibrazione, ostacoli, luci, incontri, anteprima | Bozza separata dalla revisione pubblicata |
| Tavolo | Scena centrale, strumenti contestuali, ordine dei turni, pannello scheda/chat/diario | Cambio vista locale, azioni comuni da tastiera e puntatore |
| Fine sessione | Salvataggio, note DM, riepilogo condivisibile, prossima data | Pubblicazione esplicita, cronologia consultabile |

Dal [documento tecnico Roll20](./roll20_documentazione_tecnica.md) adottiamo la distinzione tra configurazione di campagna, pagina ed elemento (§§4–6), tra personaggio e token (§7), tra diario e permessi (§8), tra nebbia manuale e visione calcolata (§9). I flussi e i controlli dei §§15–17 diventano test. L'interfaccia e il codice saranno originali. Il riferimento è incluso nel repository. Le macro e i comandi Mod restano fuori dalla prima versione.

**Perimetro della prima versione giocabile.** Desktop e tablet orizzontale, interfaccia italiana, contenuti nella lingua disponibile con alias di ricerca, griglia quadrata, un piano attivo, sessione sincrona, gestione assistita delle regole. Su telefono dare priorità a scheda, tiri e diario. Rinviare voce/video integrati, marketplace, mod eseguibili, simulazione fisica, terreno libero tridimensionale e piena automazione di ogni eccezione. Usare un link esterno per la chiamata.

### Regole e schede

- La scheda manuale deve restare sempre utilizzabile. Prevedere caratteristiche, competenza, abilità, salvezze, CA, PF e PF temporanei, velocità, iniziativa, equipaggiamento, attacchi, incantesimi, slot, risorse, condizioni, riposi e salvezze contro morte.
- Il percorso guidato parte dal livello 1 con specie, background, classe, talenti, lingue e dotazione. Prima estensione fino al livello 5 con sottoclasse, avanzamento e scelte pendenti. Consentire valori manuali motivati per livelli superiori, multiclasse e opzioni ancora prive di automazione.
- Modellare separatamente dati inseriti, modificatori e valori derivati. Ogni totale mostra il calcolo. Una modifica manuale conserva motivo, autore e valore precedente. I testi del compendio rimangono descrittivi finché una funzione testata li supporta.
- Registrare per ogni capacità il grado di supporto `reference | roll | assisted | automated`. Priorità a prove, vantaggio/svantaggio, attacchi, danni e cure confermati, concentrazione, maestrie delle armi e uso delle risorse. Effetti con scelta o reazione aprono una richiesta al tavolo. Il DM può correggere con un comando compensativo.
- Test di regressione su schede sintetiche con modificatori negativi, bonus duplicati, condizioni sovrapposte, cambio di livello e riposo. Versionare le formule separatamente dal catalogo. Nessun aggiornamento silenzioso durante la partita.

## 2. Dati e manuali

### Riscontro sui repository richiesti

Entrambi i riferimenti esaminati indicano v2.42.0. Salvare i due SHA in un manifesto di importazione e verificare ogni collegamento anche quando le versioni coincidono.

| Origine | Revisione esaminata | Uso |
|---|---|---|
| [5etools-src](https://github.com/5etools-mirror-3/5etools-src/tree/01b77a4f43acd1de2822250d1046f1a4d83334ec/data) | `01b77a4f43acd1de2822250d1046f1a4d83334ec` | Metadati, dati strutturati, relazioni tra risorse |
| [5etools-img](https://github.com/5etools-mirror-3/5etools-img/tree/3eebc33c11495623b6b5022c041fa086897e3822) | `3eebc33c11495623b6b5022c041fa086897e3822` | Risoluzione selettiva dei percorsi immagine autorizzati |

- [books.json](https://github.com/5etools-mirror-3/5etools-src/blob/main/data/books.json) e [adventures.json](https://github.com/5etools-mirror-3/5etools-src/blob/main/data/adventures.json) alimentano la libreria. Distinguere la fonte editoriale dalla compatibilità con il regolamento.
- Gli indici [spells](https://github.com/5etools-mirror-3/5etools-src/blob/main/data/spells/index.json) e [bestiary](https://github.com/5etools-mirror-3/5etools-src/blob/main/data/bestiary/index.json) separano `XPHB` da `PHB` e `XMM` da `MM`. Proporre XPHB, XDMG e XMM come famiglia revisionata, abilitando solo le voci disponibili e autorizzate. Una vecchia avventura può fornire una scena senza attivare tutte le opzioni 2014.
- L'[indice delle mappe](https://github.com/5etools-mirror-3/5etools-src/blob/01b77a4f43acd1de2822250d1046f1a4d83334ec/data/generated/gendata-maps.json) collega fonte, capitolo, immagini e talvolta aree. Verificato il percorso di una miniatura in `5etools-img` tramite `hrefThumbnail.path` per Cragmaw Hideout. La verifica puntuale non garantisce la disponibilità dell'intero archivio.

### Diritti e distribuzione

Il [README del progetto sorgente](https://github.com/5etools-mirror-3/5etools-src#license) indica MIT. Valutare separatamente codice, dati editoriali, marchi, traduzioni e illustrazioni di terzi. La pubblicazione su GitHub e l'acquisto di un manuale da soli non documentano un diritto di redistribuzione sul servizio. Vedere [licenze su GitHub](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository).

Per la prima distribuzione usare dai repository richiesti solo materiale verificato. Confrontare le voci candidate con lo [SRD 5.2.1 ufficiale](https://www.dndbeyond.com/srd) e rispettare [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), incluse attribuzioni e modifiche. I campi `srd52` e `basicRules2024` osservati in [spells-xphb.json](https://github.com/5etools-mirror-3/5etools-src/blob/main/data/spells/spells-xphb.json) sono indizi per la selezione. Verificare anche i singoli campi e gli eventuali riferimenti aggiuntivi.

Per le mappe ufficiali verificare i permessi di elaborazione, conservazione, trasformazione 3D e condivisione prima degli usi corrispondenti. Registrare titolare, prova, ambito, scadenza e attribuzione. Bloccare gli usi senza copertura. In assenza di autorizzazione, sviluppare e collaudare con mappe originali o licenziate. Prima della commercializzazione far verificare licenze e presentazione del marchio. Il piano non presuppone che l'intero catalogo possa essere offerto agli utenti.

### Importatore ripetibile

1. Un job amministrativo legge `sources.lock.json` con SHA, percorsi ammessi, hash e versione degli adattatori. Acquisisce solo i file necessari. Nessun download diretto dai mirror durante la sessione.
2. Validare struttura e limiti con Zod. Creare adattatori distinti per fonti, incantesimi, creature, oggetti, classi, opzioni e mappe. Risolvere rimandi, ereditarietà e varianti con rilevamento dei cicli. Convertire marcatori di testo in nodi sicuri, senza eseguire script o HTML.
3. Conservare un ID interno stabile e una chiave esterna composta da tipo, fonte, nome canonico e discriminanti del tipo. Gestire rinomine con alias espliciti. Mantenere distinte le ristampe. Isolare i record ambigui e produrre un rapporto con percorso, errore e conteggi.
4. Caricare in staging. Verificare diritti, collegamenti, conflitti tra edizioni e differenze rispetto alla versione precedente. Pubblicare atomicamente una versione immutabile. Ripetendo l'import degli stessi input si devono ottenere gli stessi ID, hash e conteggi.
5. Il DM seleziona versione e fonti con ambiti distinti per consultazione, creazione PG e risorse DM. Applicare i filtri anche a ricerca, autocomplete, link diretti ed export. Una fonte disabilitata blocca nuove scelte. Mostrare le dipendenze prima di migrare le schede esistenti, preservando i valori di gioco nei limiti dei diritti.
6. Un aggiornamento presenta anteprima e possibilità di ritorno alla versione precedente. La revoca di un diritto prevale sul blocco di versione e invalida anche cache e derivati. Conservare nel repository del prodotto solo adattatori, manifesti e campioni sintetici.

## 3. Dalla mappa alla scena

**Obiettivo concordato.** Conservare l'illustrazione originale come pavimento, aggiungere pareti, porte e miniature 3D modificabili. La camera può orbitare, avvicinarsi o tornare alla verticale. Altezza delle pareti e materiali sono parametri scelti dal DM. Gli arredi disegnati restano inizialmente parte della texture. Si tratta di una scena 3D con logica tattica prevalentemente planare, spesso detta 2,5D.

### Cosa si può ricavare davvero

Conteggio effettuato sull'indice sopra indicato, appiattendo `chapters[].images[]` per ogni fonte. Sono **immagini**, comprese varianti della stessa scena. Il conteggio è riproducibile con questo frammento Node eseguito dalla radice di un checkout della revisione sorgente.

```js
const maps = require('./data/generated/gendata-maps.json')
const images = Object.values(maps).flatMap(b => b.chapters.flatMap(c => c.images ?? []))
const count = test => images.filter(test).length
console.log(images.length, count(i => i.imageType === 'mapPlayer'),
  count(i => i.grid), count(i => i.grid?.type === 'square'),
  count(i => i.grid?.type === 'square' && i.grid.size > 0),
  count(i => i.mapRegions), count(i => i.mapParent))
```

| Riscontro | Implicazione |
|---|---|
| 2.312 immagini, di cui 989 `mapPlayer` | Cercare prima la variante giocatore. Richiedere conferma visiva del DM |
| 2.298 con `grid`, incluse 536 con tipo `none` | La sola presenza del campo non garantisce una calibrazione |
| 1.711 quadrate, 1.658 con passo positivo | Buon punto di partenza. Scartare dalla conversione tattica automatica scale regionali e unità incompatibili |
| 828 con `mapRegions`, 1.015 con `mapParent` | Collegare aree al diario del DM e allineare varianti. I poligoni possono attraversare pareti o escludere corridoi |

Nell'indice esaminato mancano campi standard di primo livello per segmenti di muro, stato delle porte e altezze. Una pianta non determina il retro degli oggetti, il soffitto o la pendenza delle scale. Il riconoscimento automatico è plausibile per dungeon regolari ad alto contrasto. Caverne, boschi, ombre pittoriche e piani sovrapposti richiederanno più correzioni. Nessuna percentuale di successo è stata ancora misurata.

### Componenti disponibili e lavoro originale

| Strumento | Come utilizzarlo | Lavoro di DungeonSpace |
|---|---|---|
| [Universal VTT](https://arkenforge.com/universal-vtt-files/) | Importare quando disponibili linee di vista, portali, griglia e luci da file compatibili | Interpretare coordinate e varianti, distinguere blocco visivo e fisico, assegnare altezze |
| [Auto-Wall](https://github.com/ThreeHats/auto-wall) | Confrontare l'estrazione da immagini e l'export UVTT su campioni autorizzati | Verificare licenza, dipendenze, costi e qualità prima di integrare. Preferire inizialmente lo scambio file |
| [OpenCV](https://docs.opencv.org/4.x/d9/db0/tutorial_hough_lines.html) | Soglie, bordi, trasformata di Hough e contorni per stimare segmenti | Rimuovere la griglia solo nell'immagine di analisi, unire i doppi bordi, trovare varchi, gestire gli errori |
| [Three.js](https://threejs.org/docs/pages/WebGLRenderer) e modelli GLB originali | Geometrie, materiali, camera, selezione e animazione | Generatore parametrico, editor, visibilità per utente, prestazioni e sincronizzazione |
| Editor manuale proprietario | Disegno rapido su mappa, aggancio a vertici e griglia, annulla/ripeti | Serve per ogni metodo di importazione e costituisce il riferimento per misurare il tempo risparmiato |

### Procedura di conversione

1. **Acquisizione.** Controllare formato reale, dimensioni decodificate, hash, fonte e autorizzazioni. Conservare separatamente originale DM e versione condivisibile. Se manca una versione sicura, consentire al DM di preparare una copia ripulita o usare una pianta neutra. Mai inviare automaticamente l'originale DM.
2. **Calibrazione.** Leggere passo, offset, unità e scala. In mancanza di dati, il DM seleziona due incroci e indica quante caselle li separano. Verificare su almeno dieci caselle e sul bordo opposto. Stimare traslazione, rotazione e scala tra varianti con punti omologhi, chiedere conferma se cambiano ritaglio o proporzioni. Salvare una trasformazione per immagine.
3. **Proposta.** Usare prima geometria UVTT se disponibile, poi metadati e analisi raster. Produrre segmenti candidati, aperture e punteggio di confidenza. Conservare il motivo della proposta. Su una mappa a griglia eliminare solo le linee periodiche sottili dalla copia di analisi. Interrompere il rilevamento se la griglia viene interpretata come una rete di pareti.
4. **Revisione.** Evidenziare le incertezze. Il DM può unire, dividere, spostare o cancellare muri, convertire un tratto in porta, definirne cerniera, stato e segretezza, modificare spessore e altezza. Per le miniature può cambiare modello, base, dimensioni, orientamento, quota e controllore. Tenere bloccati gli elementi corretti quando si rigenera una zona.
5. **Costruzione.** Applicare al piano la texture calibrata. Estrudere i segmenti escludendo le aperture, aggiungere ante con perno, raggruppare pareti statiche per settore e riutilizzare le geometrie ripetute. Usare miniature semplici con anello colorato come alternativa ai GLB. Dissolvere le pareti davanti alla camera solo dopo aver calcolato ciò che il giocatore può vedere.
6. **Pubblicazione.** Validare sovrapposizioni, aperture fuori muro, token dentro ostacoli e allineamento. Provare due percorsi e l'anteprima giocatore. Pubblicare una revisione atomica. Una nuova analisi crea una bozza e conserva la revisione in gioco. Per tornare indietro verificare le posizioni correnti dei token.
7. **Esecuzione.** Salvare geometria e stato logico. Rigenerare le mesh localmente. Chiave della cache di analisi composta da hash dell'immagine, calibrazione, versione algoritmo e parametri. Job annullabili con avanzamento e ripresa. Errori di analisi lasciano disponibile l'editor.

### Esperimento decisivo prima di investire in IA

Preparare 24 piante autorizzate divise equamente tra dungeon ortogonali, edifici arredati, caverne e superfici aperte. Usarne 12 per tarare e 12 per valutare, separando gli stili dello stesso autore ove possibile. Un collaboratore annota muri e porte, l'altro controlla passaggi e tempi. Alternare l'ordine dei metodi per ridurre l'effetto memoria.

Confrontare tracciamento manuale, Auto-Wall con import UVTT e prototipo OpenCV. Registrare per mappa tempo di calcolo, minuti attivi del DM, lunghezza delle pareti correttamente individuata entro 0,15 caselle, falsi positivi, porte mancanti e falsi passaggi. Verificare dopo la revisione un elenco prestabilito di percorsi consentiti e vietati.

**Soglia proposta.** Abilitare in beta il riconoscimento per una categoria solo se dimezza il tempo mediano attivo del DM rispetto al manuale, senza errori residui sui percorsi di controllo. Pubblicare anche i singoli risultati dato il campione ridotto. Altrimenti offrire calibrazione ed estrusione automatica su disegno manuale. Valutare segmentazione addestrata solo dopo aver raccolto esempi utilizzabili, stimato il costo di annotazione e misurato i limiti dei metodi semplici.

## 4. Architettura

**Scelta consigliata per due persone.** Monorepo TypeScript, applicazione React con Vite, backend modulare e Supabase gestito. Una sola applicazione web e un solo schema di gioco. Iniziare con importazioni da CLI e introdurre un processo di calcolo separato quando serve l'analisi raster.

| Ambito | Scelta | Perché e quando rivalutarla |
|---|---|---|
| Interfaccia | React, TypeScript strict, Vite, React Router, CSS Modules e componenti accessibili Radix | Tavolo interattivo dietro login. Il rendering HTML sul server ha priorità bassa |
| Stato | TanStack Query per letture, Zustand per selezione, camera e strumenti | Lo stato confermato proviene dal server. Evitare aggiornamenti React a ogni fotogramma |
| Rendering | Three.js diretto in un componente isolato, camera ortografica e prospettica, WebGL2 | Un solo sistema di selezione e coordinate. In 2D disattivare estrusioni, ombre e modelli. Canvas 2D minimale per hardware incompatibile |
| Alternative grafiche | Babylon.js se servono più strumenti di motore integrati, PixiJS per un eventuale client solo 2D | Adottarli solo dopo misure che giustifichino il costo di una seconda implementazione |
| Servizi | Supabase Auth, PostgreSQL, Storage privato, Realtime Broadcast e Presence | Relazioni e transazioni adatte a schede e campagne. Misurare connessioni, traffico e storage prima di cambiare piano |
| Comandi | Edge Functions TypeScript sottili, funzioni SQL transazionali, Zod ai confini | Evitare più scritture indipendenti per una sola azione. Eseguire i calcoli costosi fuori dalle transazioni |
| Ricerca | PostgreSQL full-text e pg_trgm, indici su tipo, versione e fonte | Alias e ricerca approssimata senza mantenere un secondo indice esterno |
| Calcolo mappe | Python, OpenCV, processo in container e coda iniziale in Postgres | Separare la CPU dal tavolo. Passare a coda dedicata solo con arretrato misurato |
| Test e consegna | pnpm workspaces, Vitest, pgTAP, Playwright, GitHub Actions | Test di dominio, isolamento DB e partite con più browser riproducibili |

**Alternativa a Supabase.** PostgreSQL gestito, servizio Node/Fastify con WebSocket e storage S3 compatibile se serve controllo operativo più fine. Prima di migrare, misurare la latenza del percorso comando → conferma e il costo per ora di gioco. Se il problema riguarda solo le stanze live, spostare solo quelle su un servizio persistente. Per un gioco a turni evitare inizialmente un server fisico a frequenza fissa.

```text
apps/web              interfaccia, tavolo, strumenti del master
packages/domain       tipi, regole pure, comandi ed eventi
packages/scene        coordinate, collisioni, visibilità, geometria
packages/renderer     Three.js, risorse GPU, camera, selezione
packages/import       adattatori 5etools, manifesti, validazione
supabase/migrations   schema, policy, funzioni transazionali
supabase/functions    autenticazione richieste, regole, proiezioni
workers/maps          analisi opzionale e conversione UVTT
tests/e2e             DM, giocatori, estraneo, riconnessione
docs/adr              decisioni tecniche con motivazione e data
```

Tenere `domain` e `scene` indipendenti da DOM, Three.js e Supabase. L'interfaccia comunica intenzioni al servizio di gioco. Il renderer riceve esclusivamente la proiezione autorizzata. Isolare i tipi generati dal database negli adattatori.

## 5. Contratti e permessi

### Modello relazionale iniziale

Usare UUID, date UTC, fuso IANA per appuntamenti e chiavi esterne coerenti con la campagna. Tabelle operative con `campaign_id` e vincoli composti per impedire riferimenti tra campagne. Aggiungere `revision` alle entità modificabili. Riservare JSONB ai payload variabili validati e versionati.

| Area | Tabelle e relazioni principali |
|---|---|
| Identità | `profiles` collega Auth. `campaigns` contiene proprietario e regolamento. `memberships` unica per campagna e utente. `invites` contiene hash del codice, scadenza, destinatario, consumo e revoca |
| Catalogo | `catalog_releases`, `sources`, `entries`, `entry_links`, `rights`, `campaign_sources` con ambiti. Una campagna fissa una release |
| Sessioni | `sessions` con stato pianificata, attiva, sospesa o conclusa. Indice parziale per una sola attiva per campagna. `journal_entries`, `journal_grants`, `messages`, `rolls` con destinatari |
| Schede | `actors` per PG e singoli PNG, `actor_controllers`, `actor_items`, `actor_effects`, `resources`. Un modello del bestiario genera istanze con PF distinti |
| Mappe | `assets`, `scenes`, `scene_revisions`, `map_jobs`, `tokens`, `door_states`, `fog_regions`. Il token riferisce un actor e una scena. Due token dello stesso PG condividono PF |
| Scontri | `encounters`, `participants` con iniziativa e ordine stabile, round e partecipante corrente. Mantenere separati ordine di turno e ordine di disegno |
| Affidabilità | `commands` con chiave unica per campagna, autore e ID richiesta. `events` con sequenza interna, `snapshots` e `outbox` per notifiche dopo commit |

### Coordinate condivise

Salvare le coordinate orizzontali in millesimi di casella interi, origine nell'incrocio calibrato, x verso destra e y verso il basso. La quota h usa la stessa unità. Con griglia allineata, `x = round(1000 × (px − origineX) / passoPx)`. In Three.js usare `(x, h, y) / 1000`. La misura reale per casella è configurabile. Il primo profilo propone 5 piedi e distanza orizzontale a diagonali uniformi. Rendere esplicita la convenzione del tavolo per il movimento verticale.

Esempio sintetico di geometria pubblicabile, con una porta di una casella. Il generatore sottrae l'apertura dalla parete. Apertura e chiusura durante la sessione aggiornano lo stato dinamico.

```json
{
  "schemaVersion": 1,
  "grid": {"originPx": [32, 24], "stepPx": 96, "feetPerCell": 5},
  "walls": [
    {"id": "w1", "a": [0, 0], "b": [6000, 0], "height": 2000, "thickness": 100,
     "blocksMove": true, "blocksSight": true}
  ],
  "doors": [
    {"id": "d1", "wallId": "w1", "from": 2000, "to": 3000, "hinge": "start"}
  ]
}
```

Per ogni movimento verificare l'intero percorso, l'ingombro della base, gli spigoli, le porte e il costo del terreno. Il renderer può anticipare il trascinamento con una sagoma. Il server conferma la posizione finale oppure ripristina quella valida. Mostrare al DM un avviso per superamento del movimento disponibile e registrare eventuali deroghe. Volare sopra ostacoli e interagire tra piani diversi restano decisioni manuali nella prima versione.

### Concorrenza e ripresa

1. Il client invia a `POST /commands` un ID univoco, campagna, tipo, revisione attesa e payload. Esempio di tipo `MoveToken` con scena, token e percorso. L'identità proviene dalla sessione autenticata.
2. Il servizio valida schema, ruolo, controllo del token e stato dell'incontro. Ricalcola le regole su dati server. Una funzione SQL ricontrolla permessi e revisioni interessate sotto lock, applica le modifiche, salva evento, esito e notifica nella stessa transazione. Una richiesta duplicata autorizzata restituisce l'esito originale.
3. Un conflitto restituisce `409` e richiede una nuova lettura. Un'azione vietata restituisce un errore generico senza svelare informazioni segrete. Due avanzamenti simultanei sullo stesso turno producono un solo cambio.
4. Usare [Broadcast privato](https://supabase.com/docs/guides/realtime/subscribing-to-database-changes) per segnalare aggiornamenti ai destinatari. Nella prima versione notificare solo l'invalidazione della vista, poi rileggere la proiezione autorizzata. Presence serve per lo stato online. Non persistere ogni pixel del trascinamento.
5. A ingresso e riconnessione, sottoscrivere il canale, caricare la vista corrente e ripeterla se arriva un'invalidazione durante la lettura. Riconciliare periodicamente anche in caso di notifiche perse. Mai ripetere un tiro con un nuovo ID per un timeout.
6. Generare i dadi sul server con casualità crittografica e distribuzione uniforme. Parser limitato a espressioni consentite, limiti su numero e facce, niente `eval`. Salvare dadi singoli, modificatori, visibilità ed esito. Collegare danno e consumo risorse all'azione confermata.

### Privacy del tavolo

Registrazione solo tramite inviti monouso a scadenza, creati dal proprietario o dal DM autorizzato. Il primo proprietario viene configurato in fase di installazione. Nessuna directory pubblica delle campagne.

| Operazione | Proprietario / DM | Giocatore | Estraneo |
|---|---|---|---|
| Gestire proprietà e cancellazione campagna | Solo proprietario | No | No |
| Preparare scene, manuali, segreti e incontri | Sì | No | No |
| Leggere diario e schede | Tutti quelli della campagna | Solo condivisi o assegnati | No |
| Muovere token e usare risorse | Tutti, con correzioni registrate | Solo controllati e autorizzati | No |
| Visione di gioco | Completa o anteprima | Proiezione personale | Nessuna |

- Abilitare [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security) sulle tabelle esposte e policy su Storage e canali privati. Tenere stato completo, note DM e log interni in schema privato. Negare scritture dirette che aggirano i comandi. Chiavi privilegiate solo lato server.
- Un giocatore può ispezionare rete, cache e scena grafica. Una maschera nera nel browser da sola lascia leggibile la mappa intera. Per nebbia riservata inviare tasselli ritagliati o oscurati sul server, pareti visibili e soli token ammessi. Una porta segreta appare come tratto continuo, senza ID della porta. Usare gli stessi filtri per minimappa, iniziativa, chat, esportazioni e anteprima.
- Nella prima versione il DM rivela zone manualmente. Poi calcolare sul server poligoni di visibilità usando segmenti, porte, luce e sensi. Separare esplorato da visibile ora. La camera 3D non amplia la conoscenza del giocatore.
- Limitare durata e ambito degli URL firmati. Revocare accessi e canali alla rimozione di un membro. I file già ricevuti non sono recuperabili. Trattare testi e file come input non fidati, limitare dimensioni, vietare riferimenti esterni nei modelli e ripulire i log.

## 6. Piano di sviluppo

Stime indicative in settimane di calendario per due persone a tempo pieno, da aggiornare dopo P1. Ogni riga è un obiettivo, ogni funzionalità interna ha un proprio branch. A e B sono responsabilità iniziali scambiabili. Entrambi revisionano le modifiche dell'altro.

| Fase | Durata | Collaboratore A | Collaboratore B | Condizione di uscita |
|---|---:|---|---|---|
| P0 · Fondazioni | 1 | Repo, CI, ambiente Supabase locale, inviti | App Vite, dominio scena, campioni originali | Installazione da zero, test automatici, un estraneo respinto |
| P1 · Prova verticale | 2 | Comandi, ruoli, sincronizzazione e ripresa | Stanza 2D/3D, muro, porta, due miniature | DM e giocatore in viste diverse attraversano la stessa porta solo quando aperta |
| P2 · Campagna | 2–3 | Sessioni, diario, permessi, catalogo versionato | Portale, filtri fonti, ricerca, preparazione sessione | Creazione, invito, selezione fonti e ripresa su altro browser |
| P3 · Schede e scontro | 3–4 | Regole, dadi, iniziativa, risorse, log | Scheda, compendio collegato, chat, azioni token | Incontro completo con PG e due PNG indipendenti, sospensione e ripresa |
| P4 · Editor e partita privata | 2–3 | Asset privati, nebbia manuale, proiezioni | Calibrazione, pareti, porte, miniature, annulla e pubblica | Prima partita reale su mappa autorizzata, nessun segreto nei client |
| P5 · Conversione assistita | 2–3 | Import mappe, UVTT, job e misure | OpenCV, proposte e correzione selettiva | Rapporto sui 24 casi e decisione per categoria |
| P6 · Beta stabile | 2 | Ripristino, controlli accessi, telemetria | Prestazioni, accessibilità, browser e fallback | Due sessioni complete senza perdita di stato e ripristino provato |

**Orizzonte iniziale.** 10–13 settimane per la partita privata fino a P4, 14–18 per la beta con esperimento di riconoscimento. La stima presuppone un sottoinsieme autorizzato di contenuti, scheda manuale completa e automazioni limitate. Sono esclusi tempi per diritti, catalogazione manuale estesa e addestramento di modelli. Dopo P1 provare anche una mappa illustrata complessa per anticipare i rischi di P5.

### Prime sette issue e dipendenze funzionali

La sequenza delle PR fotografa il prototipo. La PR #4 ha anticipato la sincronizzazione locale senza DS-02 e la PR #5 dipende da quella stanza. Il ramo codex/05-live-room ha preceduto DS-04. Il servizio locale in memoria usa /table/command e /table/events. La beta usa Supabase Auth e le RPC read_table e table_command con verifica di appartenenza, revisione e identificativo della richiesta. Vedere [ADR 0003](docs/adr/0003-beta-privata.md). La tabella indica i prerequisiti per chiudere le issue.

| ID | Branch | Dipende da | Risultato verificabile |
|---|---|---|---|
| DS-01 | `codex/01-bootstrap` | — | Workspace, versioni fissate, CI, script di verifica e pubblicazione |
| DS-02 | `codex/02-campaign-access` | 01 | Migrazioni, invito monouso, test incrociato fra campagne |
| DS-03 | `codex/03-scene-schema` | 01 | Schema v1, trasformazioni reversibili, test di collisione |
| DS-04 | `codex/04-scene-views` | 03 | Stessa scena in due viste, selezione stabile e camera locale |
| DS-05 | `codex/05-live-room` | 02, 03 | Stanza locale nella #4, persistenza e idempotenza nella #46 |
| DS-06 | `codex/06-door-state` | 04, 05 | Turno minimo persistente, porta sincronizzata, blocco e passaggio verificati in due browser |
| DS-07 | `codex/07-catalog-import` | 02 | Import ripetibile, collisioni tra edizioni e controllo diritti |

## 7. Flusso Git

**Repository** [TopolinoCamperino/dungeonspace](https://github.com/TopolinoCamperino/dungeonspace), privato, branch predefinito `main`, commit iniziale `59aaaf7`. Il checkout usa già `origin` via HTTPS. Al 18 dicembre il piano iniziale è nella PR #1 e il codice nelle PR #2 → #3 → #4 → #5. Seguire [CONTRIBUTING.md](CONTRIBUTING.md) e [AGENTS.md](AGENTS.md).

### Regola di consegna di una funzionalità

1. Aprire una issue con obiettivo, criteri di accettazione, test, dipendenze e referente. Creare da `origin/main` aggiornato un branch `codex/<id>-<descrizione>`. Se la dipendenza è in revisione, partire dal suo branch, dichiarare la base nella PR e riallinearla dopo ogni integrazione. Una modifica funzionale per PR. Coordinare le migrazioni prima di modificare lo stesso schema.
2. Usare `pnpm feature:finish` come comando di completamento obbligatorio per sviluppatori e agenti. Verificare lo SHA remoto dopo il push. Dopo aver completato la funzione, creare commit mirati ed eseguire il comando come ultimo passo automatico del lavoro. Nessuna selezione indiscriminata di file.
3. Lo script controlla remote, branch, albero pulito e presenza di commit oltre `origin/main`. Il controllo non rileva se il branch è già pubblicato. Memorizza SHA e branch, cerca segreti e asset vietati, esegue `pnpm verify` e ricontrolla SHA, branch e albero pulito. Se tutto passa, esegue automaticamente `git push --set-upstream origin HEAD` sul branch corrente. Vietare main, master, HEAD scollegato e push forzati. Se il remoto è avanzato, integrare le modifiche, risolvere i conflitti e ripetere i test.
4. `pnpm verify` esegue lint, test unitari, controllo migrazioni, tipi, build ed E2E Chromium. DS-02 aggiunge un database locale da zero e test delle policy. Fallimento o dipendenza mancante interrompono il push e mostrano come riprovare. Un hook `pre-push` può richiamare lo stesso controllo per i push manuali, senza invocare di nuovo il push.
5. GitHub Actions ripete i controlli su push e pull request con Node 24. La CI aggiunge Firefox e WebKit. Aprire una PR in bozza con riepilogo, prove, migrazioni e procedura di ritorno. Con la CI verde, l’autore può integrare la propria PR seguendo [CONTRIBUTING.md](CONTRIBUTING.md).
6. Richiedere a un amministratore di verificare la disponibilità delle [protezioni per branch privati](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) nel piano corrente e configurare verifiche obbligatorie e divieto di force push su main. Se il piano non lo permette, applicare la stessa procedura nel team esplicitandone il limite.

Il push automatico parte localmente alla conclusione della funzione. La CI remota può verificare solo commit già arrivati su GitHub. Separare quindi push, merge e rilascio. Evitare un push a ogni salvataggio, che esporrebbe anche modifiche parziali. Nessun deploy di produzione dai branch di lavoro.

## 8. Collaudo e rilascio

### Criteri di accettazione della beta

- [ ] Un invito scaduto, revocato o già usato fallisce. Un membro estraneo non legge dati neppure conoscendo UUID e percorsi.
- [ ] Abilitando solo le fonti revisionate, una voce omonima 2014 rimane esclusa anche via API. Due import identici non duplicano voci. Una versione difettosa si può ritirare.
- [ ] Un PG appare in due scene con gli stessi PF. Due creature dello stesso modello perdono PF indipendentemente. Un giocatore privo di controllo non può modificarle.
- [ ] Doppio clic o retry dopo timeout non duplicano danni, tiri o avanzamenti di turno. Un tiro riservato resta assente dai messaggi pubblici.
- [ ] Una porta chiusa ferma il token anche trascinandolo oltre la parete. Apertura e passaggio sono identici in entrambe le viste. Il cambio camera conserva selezione, posizione e turno.
- [ ] Una mappa priva di griglia si calibra a mano. Una senza versione giocatore resta privata fino alla preparazione di una vista sicura. Rigenerare una stanza conserva le correzioni bloccate.
- [ ] Ispezionando traffico, cache, texture e mesh di un giocatore non emergono originali DM, annotazioni nascoste, nemici invisibili o porte segrete. Verificare anche la riconnessione.
- [ ] Il DM chiude e riapre il browser durante lo scontro e ritrova round, risorse, condizioni, porte e nebbia. La sessione successiva conserva il diario.
- [ ] La perdita del contesto WebGL permette il ritorno alla vista essenziale. Comandi principali utilizzabili da tastiera, contrasto e simboli leggibili senza affidarsi solo al colore.

### Obiettivi da misurare, non risultati acquisiti

Scenario comune con un DM, cinque giocatori, 40 token, 300 segmenti e mappa da 4096 × 4096 pixel. Registrare browser, GPU, risoluzione e rete. Provare Chromium, Firefox e WebKit, più Safari su tablet reale prima di dichiararne il supporto.

| Misura | Obiettivo iniziale | Reazione se fallisce |
|---|---|---|
| Conferma azione visibile su secondo client nella stessa regione | p95 entro 350 ms su 200 azioni | Separare tempi DB, notifica e lettura. Ridurre payload e aggiornare solo i settori modificati |
| Fluidità a 1080p su portatile con GPU integrata di riferimento | 30 fps in 3D e 50 fps in 2D durante il movimento | Ridurre ombre, pixel ratio e modelli. Usare istanze e texture a tasselli |
| Ripresa dopo ritorno della rete | Entro 5 s con asset in cache, zero azioni duplicate | Ridurre dimensione della vista e verificare la riconciliazione |
| Stabilità | 2 ore e 20 cambi scena senza crescita persistente delle risorse GPU | Rilasciare texture, materiali, geometrie e listener a ogni smontaggio |

### Gestione operativa

- Ambienti locale, test e produzione separati. Hosting statico HTTPS su [Cloudflare Pages, esclusivamente piano Free](docs/adr/0002-cloudflare-pages-free.md) e progetto Supabase in regione vicina al gruppo. Usare dati sintetici nelle anteprime. Conservare segreti nei gestori degli ambienti e fornire un file di esempio privo di credenziali.
- Prima della beta misurare storage delle varianti, traffico in uscita, connessioni simultanee, messaggi e minuti CPU per mappa. Stimare il costo mensile da tali consumi e dalle tariffe del piano scelto. Impostare allarmi di spesa e quote per caricamento.
- Backup separati di database e file, con verifica periodica di ripristino in ambiente isolato. Obiettivi iniziali di perdita massima di 24 ore in caso di disastro e ripristino entro 4 ore, da confermare con una prova. Salvare ogni azione confermata durante il normale funzionamento.
- Migrazioni additive compatibili con il client precedente. Provare il ritorno alla build precedente e conservare una copia prima di interventi distruttivi. Registrare errori con ID richiesta e versione, escludendo chat, note, token di invito e contenuti protetti.
- Dopo due sessioni raccogliere minuti di preparazione, interruzioni, azioni corrette dal DM e motivi per cui si torna al 2D. Dare precedenza ai problemi che interrompono il tavolo. Valutare poi visibilità dinamica, livelli collegati, illuminazione, creazione guidata estesa e pacchetti di arredi.

**Prima dimostrazione superata in locale.** Due browser aperti sulla stessa stanza originale, un muro con porta e due miniature. Il DM modifica l'apertura in 2D, il giocatore la attraversa in 3D, ricarica la pagina e ritrova posizione e turno. Questa prova verifica insieme la parte distintiva del prodotto e la solidità dello stato condiviso.
