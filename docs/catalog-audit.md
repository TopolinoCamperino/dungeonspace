# Verifica delle fonti · 19 dicembre 2026

## Tre manuali della beta

Con Node 24 o 26 eseguire `pnpm catalog:review` da una postazione privata. Il comando verifica le impronte SHA-256 di 37 file di [5etools-src](https://github.com/5etools-mirror-3/5etools-src/tree/01b77a4f43acd1de2822250d1046f1a4d83334ec/data) prima di creare una cartella nuova in `~/.dungeonspace/review`. Il file `review.json` rimane fuori dal repository, dalla build e da Supabase. Non inserirlo in una cartella servita dal web.

| Fonte | Capitoli | Incantesimi | Mostri | Oggetti diretti | Totale voci strutturate |
|---|---:|---:|---:|---:|---:|
| XPHB | 12 | 391 | 15 | 123 | 1.656 |
| XDMG | 12 | 0 | 2 | 584 | 808 |
| XMM | 5 | 0 | 503 | 1 | 519 |

Il controllo confronta ID e numero di capitoli con l’indice. XMM è uscito nel 2025 e appartiene alla famiglia di regole 2024. Il totale esclude i capitoli e comprende anche equipaggiamento, gruppi e varianti di oggetti, opzioni dei personaggi e regole. XPHB include 12 classi, 48 sottoclassi, 283 capacità di classe, 309 di sottoclasse, 16 background, 10 specie e 77 talenti. Per le varianti magiche la provenienza e la pagina sono in `inherits`. Il controllo rifiuta le copie non risolte. Ogni voce conserva percorso e indice originali, con identificatore univoco nella revisione.

## Controllo dei rimandi

In `review.json`, `references.links` indica la voce o il manuale di partenza, il percorso JSON nel file di origine, la posizione nella stringa e lo stato. Solo un abbinamento univoco ha una destinazione. Le capacità vengono distinte per classe, eventuale sottoclasse, livello e fonti. Le chiavi delle 1.602 voci iniziali sono conservate.

Alla revisione fissata risultano 16.035 occorrenze risolte, 31 senza corrispondenza (21 oggetti e 10 regole), 129 esterne, 46 prive di fonte, 105 di tipi non supportati e nessuna ambigua. Il controllo copre i tag testuali riconosciuti e i riferimenti strutturati alle capacità di classe e sottoclasse. Per i rimandi ai libri verifica il manuale, senza validare la sezione interna. Rimangono da esaminare le altre strutture annidate e le eccezioni. Nessun recupero automatico di fonti aggiuntive, immagini o traduzioni.

La copia privata contiene anche i rimandi irrisolti per l’ispezione. Prima di abilitare voci nel compendio verificare campi, riferimenti, attribuzione e visibilità per ruolo. La risoluzione di un collegamento non autorizza la pubblicazione.

## Prova del compendio su PostgreSQL in memoria

`pnpm catalog:check` scarica nuovamente i dati verificati e applica le migrazioni a un database PGlite temporaneo. Proietta 2.983 voci in un indice con nome, tipo, pagina e, quando applicabile, classe, sottoclasse, livello o grado di sfida. Verifica che ogni capacità di classe e sottoclasse abbia un rimando risolto, interroga le tre fonti come proprietario, prova un esempio per ogni categoria XPHB come giocatore e aggiunge un incantesimo a una scheda. Alla chiusura del processo il database viene scartato. La prova richiede rete e resta separata dalla CI sintetica.

La vista privata `beta_entries` filtra anche le assegnazioni di campagne esistenti. Solo XPHB, XDMG e XMM con regole 2024 e versione attiva possono alimentare il compendio e le nuove sessioni. Per i primi test XDMG e XMM sono riservati a master e proprietario. Il giocatore può consultare le voci pubbliche XPHB. Le sessioni storiche conservano i riferimenti registrati. L’esportazione usa la stessa risposta filtrata della ricerca. Le assegnazioni storiche restano memorizzate per un eventuale ripristino.

## Consultazione e download

Applicare la migrazione `20261220030100_compendium_pages.sql` prima del client aggiornato. In **Compendio** scegliere un manuale o una categoria, oppure cercare parte del nome. I risultati sono ordinati per nome e chiave di origine. Ogni pagina contiene fino a 25 voci. Il selettore centrale consente di saltare direttamente a una pagina. Aprire il codice del manuale per leggere versione e identificativo.

**Esporta risultati** richiede di nuovo tutte le corrispondenze autorizzate con gli stessi filtri in una singola lettura e salva `compendio.json`. Le autorizzazioni al momento del download possono differire da quelle dell’ultima ricerca. Il file contiene anche la categoria. L’operazione non include la copia di revisione o i rimandi grezzi. La funzione precedente `compendium` resta disponibile per i client esistenti con il limite di 100 risultati.

`pnpm catalog:check` confronta tutte le pagine con l’esportazione completa in memoria sia per il proprietario (2.983 voci, 120 pagine) sia per il giocatore (1.656 voci, 67 pagine). Questi conteggi riguardano il collaudo privato, senza distribuzione dei dati.

### Schede dettagliate SRD 5.2.1

Applicare le migrazioni `20261220230000_compendium_details.sql` e `20261221000100_compendium_equipment.sql`. Per preparare il supplemento occorrono una cartella di staging verificata, il PDF inglese fissato nel manifesto e il modulo `legacy/build/pdf.mjs` di `pdfjs-dist@5.4.624`, installabile in una cartella temporanea con `npm install --prefix PERCORSO_TEMPORANEO pdfjs-dist@5.4.624`.

```sh
node scripts/compendium-details.mjs CARTELLA_STAGING SRD.pdf PERCORSO_TEMPORANEO/node_modules/pdfjs-dist/legacy/build/pdf.mjs > dettagli.sql
```

Il generatore verifica il pacchetto e l'impronta del PDF. Usa il nome e la pagina verificati per individuare le schede corrispondenti nel PDF ufficiale. Controllare i dettagli prima di applicare `dettagli.sql` con una connessione amministrativa, dopo aver caricato il pacchetto SRD della stessa versione. Il supplemento si applica a tutte le campagne che hanno voci assegnate di quella versione, comprese quelle esistenti. La transazione richiede la presenza delle voci corrispondenti. Conservare il file generato fuori da Git e dagli ambienti di CI.

Le schede comprendono i dati di combattimento delle creature, gli effetti degli incantesimi e dei talenti, le proprietà degli oggetti e le opzioni dei personaggi disponibili nello SRD. Le 12 classi includono i livelli 1–20, le capacità, il multiclasse e la sottoclasse SRD. Le specie mostrano i tratti e presentano le tabelle degli antenati draconici, delle stirpi elfiche e dei retaggi immondi. Le tabelle ampie scorrono all'interno della scheda e i testi delle regole sono in inglese.

Il supplemento aggiunge 38 armi, 13 armature e scudi, 107 voci di equipaggiamento incluse cavalcature e veicoli, e 25 strumenti. Le voci seguono l'assegnazione della stessa versione del Manuale del Giocatore. Ricerca e download applicano le autorizzazioni della campagna. Le 865 voci del pacchetto originale e i loro riferimenti rimangono la base su cui opera l'assegnazione automatica. **Fonti e licenze** raccoglie l’attribuzione e il JSON include i dettagli delle voci esportate.

### Riferimenti alle sottoclassi del Manuale del Giocatore 2024

L’indice `catalog/xphb-subclasses.json` collega ciascuna delle 12 classi XPHB a quattro sottoclassi. Contiene nomi, pagine e nomi delle capacità raggruppati per livello. Il client lo consulta sulle sole classi XPHB 2024 restituite dal compendio e include gli stessi riferimenti nel JSON esportato. Per la sottoclasse SRD continua a mostrare le regole presenti nel supplemento. Per le altre tre indica la pagina del manuale e il [capitolo ufficiale](https://www.dndbeyond.com/sources/dnd/phb-2024/character-classes).

Per riprodurre l’indice usare `node scripts/compendium-subclasses.mjs > catalog/xphb-subclasses.json`. Il comando scarica i file alla revisione fissata, verifica le impronte e proietta i soli riferimenti. In alternativa accetta come argomento il `review.json` prodotto da `pnpm catalog:review` alla stessa revisione. Aggiornare le fonti secondo i criteri di verifica del catalogo.

## Pacchetto candidato per la beta privata

`pnpm catalog:stage` richiede Node 24 o 26, Python con `pypdf==6.21.4` e accesso alla rete. Impostare `DS_PYTHON` se l’eseguibile si chiama diversamente da `python`. Il comando prepara una nuova cartella in `~/.dungeonspace/staging` senza leggere credenziali Supabase o scrivere sul servizio. Richiede le migrazioni locali fino a `20261220030100_compendium_pages.sql`.

La fonte di ogni nome e valore di gioco rimane 5etools-src alla revisione fissata. La sezione `beta` di `sources.lock.json` identifica il [PDF inglese ufficiale SRD 5.2.1](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf), la [licenza](https://creativecommons.org/licenses/by/4.0/legalcode), il titolare e le impronte del documento, dell’attribuzione e dei record selezionati. Il PDF serve per confrontare i dati, individuare la pagina di riscontro ed estrarre l’attribuzione prescritta a pagina 1. L’attribuzione e le modifiche accompagnano ogni descrizione anche nel JSON esportato.

Il controllo richiede `srd52 === true`, la fonte attesa, il titolo su una riga distinta nella sezione pertinente e un solo blocco con i valori corrispondenti. Normalizza spazi, maiuscole e apostrofi. Non importa descrizioni editoriali, immagini, alias, traduzioni o collegamenti annidati. I campi elencati si aggiungono al nome e al tipo della voce.

| Manuale | Categoria | Voci | Campi verificati |
|---|---|---:|---|
| XPHB | Classi | 12 | Dado vita |
| XPHB | Specie | 9 | Velocità in piedi |
| XPHB | Background | 4 | Solo nome e tipo |
| XPHB | Talenti | 17 | Categoria |
| XPHB | Incantesimi | 318 | Livello e scuola |
| XDMG | Oggetti | 199 | Rarità |
| XMM | Creature | 306 | CA, PF medi e grado di sfida |

Il pacchetto contiene 865 voci delle 2.983 in revisione. Il collaudo esegue due attivazioni in PGlite, confronta le voci e gli incantesimi accessibili dal proprietario e dal giocatore, ritira la versione e verifica che la sua riattivazione fallisca. Il proprietario vede 865 voci, il giocatore 360. Il controllo automatico riguarda esclusivamente questi campi. La revisione del pacchetto resta distinta dalla sua attivazione.

### Controllo amministrativo

1. Esaminare `manifest.json`, inclusi provenienza, pagina SRD, modifiche, attribuzione e permessi di ciascuna voce. Conservare la cartella fuori dal web e da Git. Eseguire `pnpm catalog:verify PERCORSO_CARTELLA` con il codice revisionato. Il comando ricostruisce entrambi gli script SQL dai record verificati e li confronta col contenuto su disco.
2. Solo dopo revisione, su una connessione amministrativa dedicata all’ambiente privato, impostare `set ds.beta_campaign = 'UUID_DELLA_CAMPAGNA';` con l’UUID effettivo e caricare `activate.sql` nella stessa connessione. Controllare prima l’identità della campagna e le assegnazioni esistenti. Lo script usa una transazione, conserva le versioni esistenti e rifiuta l’attivazione se uno dei tre manuali è già assegnato con versione diversa.
3. Verificare ricerca, selezione di un incantesimo ed esportazione con account distinti. In caso di ritiro, `withdraw.sql` disabilita quella versione **per tutte le campagne**. Le assegnazioni restano memorizzate. Il ritiro non cancella le copie già scaricate o i dati storici nelle schede. Una modifica del manifesto blocca le nuove verifiche ma non interviene sui database remoti.

## Verifiche precedenti

La rilettura dell’[indice alla revisione fissata](https://github.com/5etools-mirror-3/5etools-src/blob/01b77a4f43acd1de2822250d1046f1a4d83334ec/data/generated/gendata-maps.json) con la formula del [piano](../DungeonSpace-progetto.md) conferma 2.312 immagini, 989 mapPlayer, 2.298 record con grid, 1.711 griglie quadrate di cui 1.658 con passo positivo, 828 mapRegions e 1.015 mapParent. Verificata anche la [revisione dell’archivio immagini](https://github.com/5etools-mirror-3/5etools-img/commit/3eebc33c11495623b6b5022c041fa086897e3822).

Il [README del codice sorgente](https://github.com/5etools-mirror-3/5etools-src/blob/01b77a4f43acd1de2822250d1046f1a4d83334ec/README.md) dichiara MIT. Nessun testo o immagine di terzi è stato abilitato. Per futuri candidati confrontare il contenuto puntuale con lo [SRD 5.2.1](https://www.dndbeyond.com/srd) e registrare provenienza, attribuzioni e modifiche secondo la [licenza indicata](https://creativecommons.org/licenses/by/4.0/).

Il campione nel manifesto ha ambito test. ReleaseStore pubblica su disco in una cartella dedicata con nome derivato dall’hash e seleziona la versione attiva tramite rinomina atomica. Il test di migrazione verifica il mantenimento dei riferimenti, il rifiuto degli ID orfani, il ritiro fra processi e il ritorno alla versione precedente. Il contenuto di test rimane separato dalla beta.

## Origini e classe nella scheda

Applicare la migrazione 20261220040100 prima di aggiornare il client. In Schede personaggio → Nuova scheda, il gruppo Origini e classe propone le sole voci XPHB attive e visibili ai giocatori della campagna. Si può scegliere una voce per categoria (classe, specie, background, talento) o lasciare i campi vuoti. Inserire a mano valori e bonus. La beta non calcola gli effetti delle scelte.

Ogni revisione conserva etichetta, identificatore, fonte, edizione e versione. Una voce ritirata resta consultabile nella cronologia e può rimanere invariata sulla stessa scheda per lo stesso giocatore. Prima di copiare o riassegnare la scheda, sostituirla o rimuoverla. Se il catalogo cambia durante la compilazione, usare Aggiorna opzioni e correggere le scelte rifiutate. La prova locale del pacchetto verifica anche il salvataggio e la rilettura di una voce per ciascuna categoria disponibile.

## Incantesimi sulla scheda

Applicare la migrazione 20261220050100 prima di aggiornare il client. Aprire una scheda, cercare il nome nella sezione Incantesimi e spuntare le voci desiderate. La ricerca ignora maiuscole e accenti. Il filtro Solo selezionati permette di controllare le scelte prima di indicare il motivo e salvare la revisione.

Le importazioni precedenti e le note restano nel campo modificabile Note sugli incantesimi. La beta non tenta di interpretare automaticamente il testo libero. Le nuove scelte sono distinte dalle note e conservano identificativo e nome raggruppati per versione XPHB 2024. Il server convalida i riferimenti, ricava l’elenco leggibile Incantesimi appresi e conserva le voci ritirate solo se già presenti nella revisione precedente della stessa scheda per lo stesso giocatore. La rimozione e il salvataggio impediscono di selezionare di nuovo una versione ritirata. La cronologia conserva i riferimenti originali.

Il collaudo del pacchetto in memoria verifica il salvataggio di tutti gli incantesimi in una sola scheda. La prova controlla la capienza del formato. La scelta degli incantesimi consentiti dalle regole resta al tavolo.
