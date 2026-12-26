# DungeonSpace

**Per contribuire:** [Come si lavora](docs/flusso.md). Ogni PR ha un link di prova e il merge in main pubblica il sito.

[Obiettivo della beta per i primi test](docs/beta-base.md) · [Stile definitivo · La lanterna](DESIGN.md)

[Piano di sviluppo](DungeonSpace-progetto.md) · [Roadmap e issue](docs/roadmap.md) · [Demo locale](docs/adr/0001-tavolo-locale.md) · [Architettura della beta](docs/adr/0003-beta-privata.md) · [Riferimento funzionale Roll20](roll20_documentazione_tecnica.md)

[Sito ufficiale](https://dungeonspace.pages.dev/access) · [Esito delle verifiche](docs/beta-review.md) · [Rilascio](docs/beta.md)

La registrazione è libera. Per entrare in una campagna esistente serve l’invito del master. La **Mappa di campagna** usa la scena pubblicata in 2D. **Apri tavolo** conserva la stanza dimostrativa 2D/3D con turni separati.

## Giocare sulla mappa pubblicata

1. Come master, apri **Mappe** e scegli una mappa dei manuali o caricane una tua. Controlla la griglia, disegna muri e porte e usa **Prepara la scena**. In **Scene** puoi collocare le pedine in anticipo e scegliere quando **Porta al tavolo**. Ogni scena conserva posizioni, aperture e viste condivise.
2. In **Vista giocatore** scegli un destinatario e condividi le zone visibili. Ripeti per ogni giocatore. Per le immagini condivise prima di questa versione occorre ripetere la condivisione per abilitare le pedine.
3. In **Pedine delle scene** aggiungi le schede assegnate. Entra in **Mappa di campagna**, seleziona la pedina e indica la casella con un clic o inserendo colonna e riga a partire da 1. Il master può ritirarla e ricollocarla.
4. Il controllore vede la propria pedina nelle zone rivelate. **Mostra agli altri** condivide nome e posizione con chi vede la zona del centro della pedina. I PF rimangono riservati al master e al controllore.
5. Seleziona una pedina e spostala di una casella ortogonale con i pulsanti o sulla mappa. Il master apre le porte numerate. La geometria resta riservata al master. Le posizioni si aggiornano ogni 2,5 secondi. Dopo una disconnessione controlla la posizione prima di ripetere un comando.

### Strumenti del tavolo

Usa **Seleziona** per scegliere una pedina e muoverla, **Sposta** per trascinare la vista ingrandita e **Misura** per indicare due caselle. La distanza in linea retta tra i centri non tiene conto di muri o costo di movimento. **Griglia** cambia solo la tua visualizzazione.

Su schermi stretti passa da **Turni** a **Chat**, **Scheda** o **Diario** sotto la mappa. In chat scrivi ad esempio `/r 1d20+3` e apri le opzioni per riservare il tiro ai master e a te. La scheda sul tavolo è consultabile. Per modificarla torna a **Campagne**. Il master può condividere singole voci del diario con un giocatore o con tutto il gruppo.

### Combattimento

Come master, avvia una sessione dalla campagna. Sulla mappa seleziona almeno due pedine già posizionate e assegna a ciascuna un’iniziativa. **Inizia scontro** fissa l’ordine fino a **Fine scontro**. Per un altro scontro nella stessa sessione puoi mantenere i valori precedenti oppure scegliere **Azzera iniziativa** e inserire solo i nuovi partecipanti. La cronologia resta intatta.

Il master può muovere tutte le pedine, applicare danni e cure alla scheda selezionata e passare al **Turno successivo**. I giocatori possono muovere solo la propria pedina di turno. L’ordine mostra a ciascuno solo le pedine visibili. Una pausa dalla campagna sospende lo scontro e conserva turno e round. Chiudere la sessione conclude lo scontro.

## Allineare una variante giocatore

In **Mappe › Le tue** scegli la mappa del master e la versione giocatori. Se hanno le stesse proporzioni coincidono da sole. Altrimenti apri **Allinea la versione giocatori**. Con **Allinea con punti comuni** indica due riferimenti lontani, prima A e poi B, nello stesso ordine su ciascuna immagine. Il browser calcola scala uniforme, rotazione e spostamento.

Se la variante è stata stirata o inclinata, attiva **Proporzioni diverse · usa tre punti**. I primi due riferimenti restano selezionati. Indica C su entrambe le immagini, lontano dalla linea tra A e B. Un triangolo ampio consente di correggere le due scale e l’inclinazione. Per un semplice ritaglio bastano due punti.

Verifica un altro incrocio sul bordo opposto. La trasformazione affine non corregge la prospettiva o le deformazioni locali. Porta il cursore al 100% per controllare la variante senza l’originale. Le zone esterne restano coperte. Conferma il ritaglio e salva. Il salvataggio conserva il PNG allineato, senza i punti di lavoro.

## Demo locale

Una stanza originale a griglia quadrata, due miniature, un passaggio e turni sincronizzati. Una singola istanza Vite serve tutti i browser sullo stesso computer.

## Prova in due finestre

Con Node 24 o 26 e pnpm 11.25.0 eseguire dalla radice

```sh
pnpm install --frozen-lockfile
pnpm dev
```

1. Aprire il link **Master** stampato nel terminale, completo del frammento finale riservato. Usare **Apri vista giocatore** per la seconda finestra sullo stesso computer. Chi apre il semplice indirizzo locale controlla Lira.
2. Con Lira in F5 provare a muoversi a destra. La porta chiusa blocca il passaggio. Aprirla come master e riprovare. Entrambe le finestre devono indicare G5.
3. Cambiare tra 2D e 3D. Cliccare una casella ortogonale vicina oppure usare le frecce a schermo, orientate secondo la pianta 2D. I cerchi indicano i passi consentiti.
4. Avanzare il turno dal master. Solo il master può muovere Varek. Ricaricare la finestra giocatore e controllare il turno. Ripristinare la scena dal master per ripetere.

## Limiti del prototipo

Il server locale conserva in memoria la scena fino al riavvio. Tutti i client giocatore condividono il controllo di Lira. Il conteggio online indica le connessioni. La chiave temporanea del master cambia al riavvio. Non esporre Vite su internet. La build statica usa Supabase. Il master può caricare un PNG autorizzato nel portale e importare la geometria UVTT.

## Hosting

Il sito usa [Cloudflare Pages esclusivamente sul piano gratuito](docs/adr/0002-cloudflare-pages-free.md) in un [unico ambiente online](docs/adr/0004-ambiente-unico.md). Si pubblica da solo a ogni merge in main. Le PR hanno un [link di prova](docs/flusso.md) sugli stessi dati. La demo con le rotte locali del tavolo resta sul computer di chi sviluppa.

## Verifica

Eseguire `pnpm exec playwright install chromium --only-shell` e poi `pnpm verify`. Se Vite è già attivo, usare un altro checkout per i test. La porta 5187 separata non evita il blocco del secondo processo. Fermare il server della demo cancella la partita in memoria.

Per i test e la pubblicazione vedere [CONTRIBUTING.md](CONTRIBUTING.md).

## Account e campagne

Per le decisioni di prodotto e le prove leggere [BETA.md](BETA.md).

La build statica apre il portale delle campagne. In sviluppo usare /access per il portale e / per la demo Vite. Definire in .env.local le variabili VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY con URL e chiave pubblicabile del progetto. Ogni variabile VITE è visibile al client. Usare soltanto la chiave pubblicabile con prefisso sb_publishable_.

Configurare Site URL e autorizzare il percorso /access del sito nelle destinazioni Auth. Il sito permette la registrazione libera e l’accesso con email e password. Ogni utente può creare campagne e ne diventa master. Il proprietario o il master genera nel portale un codice di campagna da inviare privatamente al destinatario. È possibile revocarlo dalla schermata di generazione. Il riscatto aggiunge la campagna all’elenco. Apri tavolo carica la scena della campagna dopo la verifica dei permessi. Il master assegna Lira a un giocatore tramite il suo identificativo. La scena predefinita comprende Lira e Varek. Turno, porta e posizioni sono salvati dal database a ogni comando accettato.

I messaggi privati di Realtime segnalano gli aggiornamenti. Il client rilegge lo stato anche al ritorno online, al rientro nella scheda e ogni 15 secondi. Se manca la conferma, usare Riprova comando nella stessa pagina per riutilizzare l’identificativo della richiesta. Ricaricando la scheda si recupera l’ultimo stato confermato, senza ripetere azioni in sospeso. Campagne torna all’elenco.
