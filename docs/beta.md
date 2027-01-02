# Rilascio e link di prova

Dettagli tecnici della pubblicazione. Per il lavoro quotidiano leggere [Come si lavora](flusso.md). Requisiti in [BETA.md](../BETA.md).

**Ogni merge in main va online da solo**, migrazioni comprese. Beta Pages Free compila, poi `scripts/release-gate.mjs` decide se attendere Verifica e Supabase locale, che ripartono su main.

- **Pubblica subito** se il codice unito è identico a quello della PR, la PR conteneva l’ultimo main e tutti i suoi controlli sono verdi. La ripetizione finisce a sito già aggiornato: se fallisce, Verifica o Supabase locale risultano rosse su main e serve una correzione.
- **Attende la ripetizione** in ogni altro caso o dubbio, e quando `supabase/` è diversa dalla versione online. Se un controllo fallisce il sito resta alla versione precedente.

Il registro del passaggio indica il motivo dell’attesa. Se main avanza prima della pubblicazione, il rilascio lascia il posto al commit più recente e risulta **annullato**, non riuscito. Per ripetere un rilascio usare **Re-run** o l’avvio manuale da Actions su main.

Il runner legge Auth e si ferma se mancano la registrazione libera, il provider email, la conferma automatica, il sito https://dungeonspace.pages.dev o la destinazione /access su quel dominio. Conserva la posta predefinita. Il progetto deve disporre di una chiave pubblicabile. I segreti GitHub richiesti sono SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_ID, SUPABASE_DB_PASSWORD, CLOUDFLARE_API_TOKEN e CLOUDFLARE_ACCOUNT_ID. La build riceve solo URL e chiave pubblicabile di Supabase.

La distribuzione usa Direct Upload sul progetto dungeonspace, senza richieste di cambio piano. Un [Worker limitato a /catalog-data e /campaign-maps](adr/0004-ambiente-unico.md) legge i manuali dal bucket R2 privato. Il limite locale è 20.000 file di massimo 25 MiB ciascuno. In caso di esaurimento delle quote sospendere le pubblicazioni. Per tornare indietro ripristinare il deployment precedente da Pages e conservare gli eventi del tavolo.

## Link di prova delle PR

Ogni PR dal repository pubblica la propria versione su `https://pr-NUMERO.dungeonspace.pages.dev/access`. Il workflow **Link di prova** scrive l’indirizzo in un commento, lo aggiorna a ogni push e rimuove le versioni alla chiusura. Non attende la CI, che resta necessaria per il merge.

Il link usa il database e i manuali del sito ufficiale. Non applica migrazioni e non carica manuali: il commento avvisa se la PR li cambia. Le PR in conflitto con la base e quelle da fork non ricevono il link.

## Ordine del rilascio

1. Il runner compila con la configurazione pubblica e verifica pacchetti e archivi. La prova dei manuali con una build sintetica gira in parallelo, nel job `library` di Verifica.
2. Se l’indice dei manuali online coincide con la build salta R2, perché gli hash indicano il contenuto. Altrimenti, o se non riesce a leggerlo, controlla tutti gli oggetti e carica quelli assenti. Per forzare il controllo eseguire `scripts/preview-upload.mjs`. Un errore ferma il rilascio prima del database.
3. **Copia di sicurezza, solo se ci sono nuove migrazioni.** `scripts/backup-db.sh` salva schema e dati in `backups/` nel bucket R2 privato, cifrati con SUPABASE_DB_PASSWORD, poi rilegge e decifra la copia. Senza una copia valida il rilascio si ferma. Se si cambia la password del database conservare quella precedente, che serve per aprire le vecchie copie.
4. Applica le migrazioni, pubblica il sito e lo controlla. Tra i due passaggi il vecchio client può non riuscire a creare schede.
5. Far ricaricare le pagine aperte, poi creare una scheda di prova e aprire un manuale come giocatore.

Il token CLOUDFLARE_API_TOKEN deve poter scrivere su Pages e R2. La build legge i manuali [dal bucket](manuali.md#da-dove-arrivano). Scarica circa 2 GB da 5etools solo quando i manuali cambiano.

## Migrazioni

Le migrazioni raggiungono il database online solo con il rilascio da main. Per aggiungerne una:

1. Creare il file in `supabase/migrations` con una versione successiva all’ultima e i relativi test.
2. Aggiungere il nome in fondo a `scripts/beta-migrations.txt`. Il rilascio si ferma se l’elenco non coincide con i file locali e, dopo l’applicazione, con il database.
3. Mantenere la compatibilità con il client online: tra migrazione e pubblicazione passano alcuni secondi e le pagine già aperte restano alla versione precedente. Anche i link delle altre PR usano subito il nuovo schema.

## Tornare all’avvio manuale

Serve una decisione del proprietario, prima di usare dati da conservare.

1. Togliere `push` da `.github/workflows/beta.yml` e lasciare `workflow_dispatch`.
2. In `scripts/migrate-db.sh` eseguire `backup-db.sh` anche senza nuove migrazioni.
3. Decidere se i link di prova possono ancora usare il database ufficiale.
4. Aggiornare i test in `tests/unit/beta-release.test.ts`, [Come si lavora](flusso.md), [BETA.md](../BETA.md) e AGENTS.md.

## Link di accesso

Registrazione e login con password non inviano email. Il servizio predefinito di Supabase, usato per i link, scrive solo agli indirizzi del team e ha un limite di due email all’ora. Per altri destinatari configurare un [provider SMTP](https://supabase.com/docs/guides/auth/auth-smtp).

## Segnalazioni di rilascio

Il test locale usa Vite con servizi sul loopback. La CI genera account sintetici nel servizio effimero. I segreti della beta sono usati solo nei passaggi del rilascio dedicati a ciascun provider. Non copiare le credenziali remote nei file di sviluppo.

Il registro della build riporta SHA, ID di esecuzione, numero di file, peso totale e dimensione massima. A 16.000 file, 20 MiB per file o 50 MiB complessivi scatta un avviso interno. Il superamento dei limiti statici blocca il caricamento. Queste misure non coprono traffico della beta, spazio database, CPU e utilizzo di Realtime. Controllare i pannelli dei provider prima di ampliare il gruppo, sospendendo gli inviti in prossimità delle quote gratuite.

## Controllo della pubblicazione

Dopo il caricamento su Pages, `release-check.mjs --live` confronta con la build i byte di `/access`, dello script principale e dell’indice dei manuali. Controlla che ogni pacchetto e ogni archivio R2 sia raggiungibile e che la lettura anonima riceva 401. Ripete le prove fino a 15 volte per consentire la propagazione. Dopo il rilascio aprire una voce con un account registrato, perché il controllo non prova la lettura autenticata. Il controllo non apre una sessione e non invia email. Se fallisce, il caricamento può essere già avvenuto. Verificare la distribuzione attiva e la cache prima di ripetere il rilascio. Il controllo non annulla le migrazioni.

## Preparare la prima partita con due giocatori

Nel [sito](https://dungeonspace.pages.dev/access) ogni partecipante crea il proprio account con email e password. Chi organizza la partita sceglie **Nuova campagna** dalla home. Il portale genera i codici della campagna. Non invia email.

1. Apri la campagna e scegli **Invita un partecipante** fra gli strumenti. Inserisci l’email usata dal giocatore per accedere. Se sei proprietario, lascia il ruolo **Giocatore**.
2. Premi **Genera codice**, poi **Copia codice** e condividilo in privato con quel giocatore. Il codice dura 24 ore ed è monouso. Con **Nuovo invito** ripeti la procedura per il secondo giocatore.
3. Ogni giocatore accede con la propria email, inserisce il proprio codice in **Hai un codice?**, fra le campagne, e sceglie con quale personaggio entrare. Se non ne ha uno libero lo crea in quel momento. Dopo il riscatto, aggiorna l’elenco delle campagne per vedere i nuovi membri.
4. Se la connessione cade, premi **Riprova**: l’elenco si rilegge anche riaprendo **Invita un partecipante**. Il proprietario vede tutti gli inviti attivi. Un master vede quelli generati da lui per i giocatori. L’elenco mostra destinatario, ruolo e scadenza nell’ora locale.
5. Se hai perso il codice o sbagliato indirizzo, scegli **Revoca** e **Conferma revoca**, poi genera un nuovo codice. Dopo la chiusura del pannello il codice precedente non è recuperabile. Se il giocatore è già entrato, il proprietario può rimuoverlo da **Impostazioni**, sulla porta della campagna nella home.

## Caricare una mappa

Nella home, in **Mappe › Le tue**, seleziona un’immagine PNG, JPEG o WebP fino a 40 MiB. Il browser la riduce a 4.096 pixel per lato e 8.388.608 pixel complessivi, toglie i metadati e la invia al bucket privato. Se il nome del file contiene le caselle, per esempio `Cripta 30x20`, la griglia è già proposta. Conserva gli originali sul dispositivo. La versione giocatori è facoltativa: se contiene informazioni riservate, lascia vuoto il campo.
