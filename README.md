# DungeonSpace

**Per contribuire:** [Come si lavora](docs/flusso.md). Ogni PR ha un link di prova e il merge in main pubblica il sito.

[Obiettivo della beta per i primi test](docs/beta-base.md) · [Stile definitivo · La lanterna](DESIGN.md)

[Piano di sviluppo](DungeonSpace-progetto.md) · [Roadmap e issue](docs/roadmap.md) · [Demo locale](docs/adr/0001-tavolo-locale.md) · [Architettura della beta](docs/adr/0003-beta-privata.md) · [Riferimento funzionale Roll20](roll20_documentazione_tecnica.md)

[Sito ufficiale](https://dungeonspace.pages.dev/access) · [Esito delle verifiche](docs/beta-review.md) · [Rilascio](docs/beta.md)

La registrazione è libera. Per entrare in una campagna esistente serve l’invito del master. **Vai al tavolo** apre la scena pubblicata in 2D.

## Giocare sulla mappa pubblicata

1. Nella home apri **Mappe** e scegli una mappa dei manuali o caricane una tua. **Vedi originale** la mostra com’è. Con **Prepara** controlli la griglia, disegni muri, porte e luci e provi la mappa come un giocatore. Poi premi **Fatto: usala nelle campagne**. Da quel momento è pronta in tutte le campagne di cui sei master. Nella campagna, in **Mappe**, scegli quando **Porta al tavolo**. Le mappe ancora senza muri e luci stanno in **Da preparare**: portandone una al tavolo si apre l’Editor, e i giocatori vedono la mappa di prima finché non premi **Salva e porta al tavolo**. Puoi anche usare **Allestisci** per collocare le pedine in anticipo. Ogni campagna conserva le proprie posizioni, aperture e viste.
2. I giocatori vedono solo ciò che i personaggi scoprono. La vista si apre attorno alle loro pedine, fino a muri e porte chiuse, e resta scoperta. Con **Nebbia** il master scopre o copre altre caselle trascinando sulla mappa, per tutto il gruppo o per un solo giocatore, e sceglie quanto lontano vedono i personaggi. Se la mappa non ha muri, la vista è un cerchio.

   Con **Mappa buia**, in **Nebbia** o in **Mappe › Allestisci**, contano le luci messe nell’editor. Ogni giocatore vede solo ciò che il suo personaggio vede in quel momento: le zone illuminate e quelle entro la sua scurovisione. Il resto è nero, anche se ci è appena passato. La luce fioca e il buio visto con la scurovisione appaiono in penombra. Le mappe sono illuminate finché il master non le rende buie. Al buio ogni pedina può portare una torcia: sceglila e premi **Accendi la torcia**. Accanto a **Mappa buia** il master ha due scelte: **Ognuno con la sua torcia** fa vedere a ogni giocatore solo con le torce delle proprie pedine, **Ricorda le zone viste** lascia in grigio sulla mappa le zone già viste. Per far dimenticare a una pedina ciò che ha esplorato, il master la sceglie e preme **Azzera le zone esplorate**.
3. Premi **Vai al tavolo** e **Inizia la sessione**. In **Pedine** premi **Porta tutto il gruppo** e clicca la casella d’arrivo. Dalla stessa scheda aggiungi creature dal Monster Manual o inventate. Restano nascoste finché non scegli **Mostra agli altri**.
4. Tutto il gruppo vede le pedine dei personaggi nelle zone scoperte. I PF sono visibili solo al master e a chi gioca il personaggio. Gli altri leggono se una pedina è ferita o a terra. Il cerchio colorato intorno alla pedina si svuota con i PF: verde, arancione da metà in giù, rosso da un quarto. Per gli altri è una linea sottile, intera o spezzata se la pedina è ferita. Una fiammella in cima al cerchio indica di chi è il turno.
5. Trascina la pedina, oppure selezionala e clicca la destinazione. La pedina si aggancia alla griglia dal suo centro: il riquadro mostra le caselle che occuperà, anche quando è più grande di una. Una pedina grande segue il punto da cui la prendi, e un clic su una casella accanto la sposta di una sola casella. Il percorso aggira muri e creature, diagonali comprese. Se una porta chiusa lo interrompe, la pedina si ferma prima. Il master può ignorare i muri con il **fantasma** sotto la mappa e apre le porte dalla mappa. I giocatori ricevono solo muri e porte delle zone scoperte. Una porta segreta sembra un muro finché non viene aperta.

### Muoversi al tavolo

| Dove | Che cosa trovi |
| --- | --- |
| **In alto** | per il master la mappa al tavolo, da cui passare a un’altra. Poi round, turno, comandi dello scontro e le pedine della mappa in ordine di iniziativa. Fuori dall’ordine tre o più copie uguali occupano un posto solo |
| **A sinistra** | **Seleziona**, **Sposta**, **Misura**, **Area** per coni, sfere, cubi e linee, **Indica** per mostrare un punto a tutti, **Nebbia** per il master, **Griglia** e zoom |
| **Sotto la mappa** | le azioni della pedina scelta, oppure le opzioni dello strumento in uso |
| **A destra** | un pannello per volta. Premi di nuovo la sua icona per chiuderlo e dare spazio alla mappa |

I pulsanti sono icone: fermati sopra con il mouse per leggerne il nome. Una casella vale 5 piedi, anche in diagonale.

**Pedine fuori dalla mappa.** In fondo alla riga in alto il master trova quelle **da collocare**: scegline una, o **Tutto il gruppo**, e clicca la casella. I personaggi mostrano il ritratto della loro scheda.

**Personaggi del master.** Un personaggio assegnato al master nasce come PNG: resta nascosto, non scopre la mappa e la sua torcia non fa luce finché è nascosto. Con **Fai entrare nel gruppo**, in **Pedine** o nella barra della sua pedina, si comporta come gli altri: compare a tutti, scopre la mappa, illumina con la torcia e i compagni gli passano accanto. Nelle mappe buie ciò che vede da solo compare in **Guarda come il gruppo**, non sullo schermo dei giocatori. **Togli dal gruppo** lo fa tornare un PNG.

**Trascinare dal pannello.** In **Pedine** il master prende un personaggio, un PNG o una creatura trovata nel manuale e la lascia sulla casella: il riquadro mostra dove arriva e quanto occupa. Si trascinano anche **Porta tutto il gruppo**, **Aggiungi una copia** e **Aggiungi e colloca**, con nome, PF e numero di copie scritti nel modulo. Un PNG già sulla mappa ne aggiunge una copia. `Esc`, o lasciare fuori dalla mappa, annulla. Sul telefono si trascina dal ritratto o dal pulsante, il resto della riga scorre.

**Attaccare.** Dalla pedina che attacca scegli **Attacca…**, clicca il bersaglio e poi l’arma. Oppure premi con il tasto destro sul bersaglio e scegli **Attacca con**, che usa la pedina scelta o il tuo personaggio.

**Attacco ad area.** Dalla pedina scegli **Attacca…** e poi **Attacco ad area**: scegli il soffio, il trucchetto o l’incantesimo, disegna l’area e premi **Attacca chi è dentro**. Forma e misura arrivano dalla scheda quando sono scritte. Puoi togliere un bersaglio, cambiare danni, salvezza e CD, oppure partire direttamente dallo strumento **Area**.

**Misurare a più punti.** Con **Misura** ogni clic aggiunge un punto e la linea continua da lì: sulla mappa leggi la lunghezza di ogni tratto e il totale. Clicca di nuovo l’ultimo punto, o premi **Termina la linea**, per chiuderla: il clic dopo ne inizia un’altra. **Togli l’ultimo punto**, o `Backspace`, torna indietro di uno, `Esc` cancella tutta la linea.

**Misure e aree.** Gli altri le vedono mentre le disegni, con il tuo nome. Nella barra sotto la mappa puoi tenerle per te, fissarle sulla mappa o togliere quelle fissate. Ognuno toglie le proprie, il master tutte.

**Layer.** Il master lavora su quattro livelli, scelti dal pulsante **Layer** a sinistra o con `L`.

| Layer | Che cosa contiene | Chi lo vede |
| --- | --- | --- |
| **Sopra** | tetti e coperture, sopra le pedine | tutti, nelle zone scoperte. Diventa trasparente per chi ha sotto la propria pedina |
| **Master** | pedine nascoste, note, immagini e disegni privati | solo i master |
| **Pedine** | le pedine mostrate, le aree e le misure fissate | tutti. Le pedine solo nelle zone scoperte |
| **Mappa** | testi e immagini sotto le pedine | tutti, nelle zone scoperte |

**Editor mentre si gioca.** Nel menù **Layer** la voce **Editor** porta al tavolo gli strumenti dell’editor. Ogni modifica arriva ai giocatori dopo meno di un secondo, senza salvare. Turni, chat e schede restano dove sono. **Torna alle pedine** riprende la partita. Le modifiche valgono per la mappa, quindi anche nelle altre campagne in cui la usi.

**Cambia layer** è lo stesso comando per tutto: clicca una pedina, un testo, un’immagine o un disegno e lo trovi nella barra sotto la mappa. Le pedine, anche più insieme, stanno su **Pedine** o **Master**: **Mostra agli altri** e **Nascondi agli altri** fanno lo stesso con un clic. Si scelgono sulla mappa da entrambi. Testi e immagini si aggiungono dalla barra sotto la mappa quando si lavora su **Mappa**, **Master** o **Sopra**, oppure con il tasto destro e **Aggiungi qui**. Si prendono solo dal proprio layer: si trascinano, si spostano con le frecce, si ingrandiscono dalla barra. Un disegno fissato nasce sul layer in uso. Si sceglie cliccandone il contorno dal suo layer, oppure da qualsiasi layer con il tasto destro e **Scegli un disegno**. Sul layer **Master** nessuno vede ciò che disegni. L’occhio accanto a un layer lo toglie solo dal tuo schermo. **Guarda come il gruppo** mostra la mappa come la vedono i giocatori. Ogni scena accetta sessanta contenuti e conserva i propri. Muri, porte e nebbia restano nei loro strumenti.

**Più pedine insieme.** Il master tiene premuto `Maiusc` e clicca le pedine, oppure trascina un riquadro sulla mappa. Dal gruppo di copie in alto c’è **Seleziona tutte**. Sul telefono scegli una pedina, tieni premuta la seconda e usa **Aggiungi alla selezione**. Il gruppo si sposta mantenendo la formazione, anche con le frecce, e riceve insieme PF, condizioni e visibilità.

**Annullare.** Il master riporta indietro l’ultima azione del tavolo, anche di un giocatore, con **Annulla** a sinistra o `Ctrl Z`. Il nome dell’azione compare fermandosi sul pulsante. **Ripeti** o `Ctrl Y` la rifà. Valgono spostamenti, PF, condizioni, porte, turni e scontro, fino a trenta azioni. Tiri, messaggi, nebbia, bottino e contenuti dei layer restano. Cambiare scena, chiudere la sessione o eliminare una pedina azzera l’elenco. Se nel frattempo la scheda è cambiata, l’azione non si annulla.

**Tasto destro.** Su una pedina apre un menù corto: attacco, bersaglio, selezione, PF, scheda e **Mostra** o **Nascondi agli altri**. Tutte le altre azioni, come condizioni, layer, casella precisa, ordine dei turni ed eliminazione, stanno nella barra sotto la mappa: clicca la pedina e le trovi divise in sezioni. Sul telefono la barra scorre di lato. Su una porta la apre o la chiude. Su una casella sposta o colloca pedine, misura, disegna un’area, indica un punto e, per il master, gestisce la nebbia. Trascinando con il tasto destro si sposta la mappa. Mentre collochi una pedina, il tasto destro annulla. Sul telefono tieni premuto.

**Tastiera.** `S` seleziona, `T` sposta, `M` misura, `A` area, `I` indica, `N` nebbia, `L` layer, `G` griglia, `+` `-` `0` zoom, frecce per muovere la pedina scelta, `Ctrl Z` annulla, `Esc` per lasciare, `Maiusc F10` per il menù.

Il pannello cambia con il ruolo.

| | Master | Giocatore |
| --- | --- | --- |
| **Chat** | messaggi e tiri, con i danni da applicare ai bersagli | messaggi e tiri, senza la CA delle creature |
| **Scheda** | l’elenco di tutti i personaggi | il proprio, da giocare, e quelli dei compagni in lettura |
| **Pedine** | gruppo, creature dei manuali e inventate, da trascinare sulla mappa | assente |
| **Mappe** | allestisce e porta al tavolo le mappe pronte | assente |
| **Bottino** | aggiunge, toglie e divide le monete | prende per il proprio personaggio |
| **Diario** | scrive e sceglie chi legge | legge ciò che riceve |
| **Manuali** | tutte le voci dei manuali scelti | le voci per i giocatori |
| **Sessione** | avvio, pausa, riposi, registro e chiusura | chi è collegato e riepilogo precedente |

Chat, scheda, diario e sessione funzionano anche senza una mappa pubblicata. Ognuno sceglie il proprio **Nome al tavolo** dal menu dell’account.

### Tiri e risorse

**Scheda** elenca i personaggi. Un nome apre la scheda completa in una finestra separata, da tenere anche su un altro schermo: se ne possono aprire più di una e i tiri arrivano al tavolo. Se il browser blocca la finestra, o sul telefono, la scheda si apre sopra il tavolo.

Dalla scheda si tirano prove, salvezze e attacchi. Scegli **Vantaggio**, **Svantaggio** o **Segreto** prima del tiro: la barra dei dadi è una sola e vale per chat, schede e attacchi. Vantaggio e svantaggio valgono per un tiro, **Segreto** resta finché non lo togli. Con **Prendi di mira** l’attacco viene confrontato con la CA del bersaglio, poi il master applica il danno intero, dimezzato o doppio. Slot, privilegi, dadi vita e PF si aggiornano sulla scheda. Il master cambia i PF dalla pedina anche senza una sessione in corso. In chat scrivi `/r 1d20+3`, oppure apri **Tiro libero, danni e cure** per i dadi che non sono sulla scheda.

Un attacco ad area tira i danni una volta sola. Ogni giocatore tira la salvezza del proprio personaggio dalla chat, il master quella delle creature o di chi manca. Il danno di ciascuno è già intero, dimezzato o nullo secondo l’esito: il master può cambiarlo prima di **Applica i danni**. I giocatori non vedono i bersagli nascosti né i bonus delle creature.

Anche ogni creatura ha la sua scheda, che apre solo il master con **Apri la scheda** sulla pedina. Quelle dei manuali tirano attacchi, danni successivi, tratti, salvezze, prove, abilità e incantesimi. Un’azione senza dadi viene annunciata in chat, solo ai master se la pedina è nascosta. Usi al giorno, ricariche e azioni leggendarie si contano per ogni pedina e le leggendarie tornano da sole all’inizio del suo turno. Per una creatura inventata apri la sua scheda e scegli **Compila la scheda**: vale anche per le sue copie.

### Combattimento

Ogni giocatore tira la propria iniziativa e il master quella delle creature. **Inizia scontro** fissa l’ordine. Il giocatore chiude il turno con **Fine del mio turno**, il master può sempre passare al successivo o tornare al precedente. Chi arriva dopo entra nell’ordine con il proprio tiro. Durante lo scontro il master trascina una pedina nella riga in alto per cambiarle posto, oppure usa `Maiusc` e le frecce, o i pulsanti nella barra della pedina. Chi sta agendo continua il suo turno. Le creature a zero PF vengono saltate. Dopo **Fine scontro** servono nuovi tiri.

Le condizioni possono avere una durata in turni. Un danno a chi è in concentrazione ricorda il tiro salvezza e la sua CD. A zero PF il personaggio cade privo di sensi e tira contro la morte. **Sospendi** conserva turno e round, chiudere la sessione conclude lo scontro.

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

Configurare Site URL e autorizzare il percorso /access del sito nelle destinazioni Auth. Il sito permette la registrazione libera e l’accesso con email e password. Ogni utente può creare campagne e ne diventa master. Il proprietario o il master genera nel portale un codice di campagna da inviare privatamente al destinatario. È possibile revocarlo dalla schermata di generazione. Il riscatto aggiunge la campagna all’elenco. Vai al tavolo carica la scena pubblicata dopo la verifica dei permessi.

I messaggi privati di Realtime segnalano gli aggiornamenti. Il client rilegge lo stato anche al ritorno online, al rientro nella scheda e ogni 15 secondi. Se manca la conferma, usare Riprova comando nella stessa pagina per riutilizzare l’identificativo della richiesta. Ricaricando la scheda si recupera l’ultimo stato confermato, senza ripetere azioni in sospeso. Campagne torna all’elenco.
