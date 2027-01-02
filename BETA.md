# DungeonSpace · BETA

## Decisioni di prodotto del 20 dicembre 2026

1. **Account personale.** Ogni persona può registrarsi liberamente con email e password. Lo stesso account serve per tutte le campagne. L’invito del master serve per entrare in una campagna esistente.
2. **Home personale.** In alto al centro si passa fra Personaggi, Campagne e Compendio. All’accesso si apre Campagne, con le sole proprie campagne, il ruolo in ciascuna e la prossima sessione. Da lì si può creare una campagna e accettare un invito. Personaggi raccoglie le schede della persona, Compendio i manuali. Gli strumenti di gioco appartengono alla campagna selezionata.
3. **Ruolo per campagna.** Una persona può essere giocatore in una campagna e master in un’altra. Chi crea una campagna ne diventa automaticamente master e proprietario. La proprietà abilita anche il trasferimento e l’eliminazione della campagna, dalla sua porta nella home.
4. **Creazione aperta a tutti gli utenti autenticati.** Anche chi partecipa solo come giocatore può creare una nuova campagna dalla home, senza interventi amministrativi.
5. **Navigazione per campagna.** Le mappe si preparano nella home, in **Mappe**, e appartengono all’account. Aprendo una campagna si trovano personaggi e regole, diario e calendario, mappe, gestione e inviti. Chat, tiri, pedine, scontri e comandi della sessione stanno solo al tavolo. Ogni funzione usa i dati e i permessi della campagna attiva. Le azioni riservate al master restano protette anche nel database. “Vai al tavolo” è l’unico ingresso alla partita. “Le mie campagne” riporta alla home.

## Un solo ambiente online

Decisione del 23 dicembre 2026. La [produzione](https://dungeonspace.pages.dev/access) riceve la stessa build dell’anteprima, con i 12 volumi R2, la creazione guidata e le schede collegate. Tutti gli utenti registrati, giocatori compresi, leggono tutti i volumi, inclusi mostri e contenuti per il master. La registrazione resta libera per i collaboratori. Ogni PR si prova dal proprio link prima del merge. Ogni integrazione in main va online dopo la CI verde. I dati attuali sono di prova. Prima delle sessioni reali tornare all’avvio manuale. Il vecchio indirizzo di anteprima reindirizza alla produzione. [Come si lavora](docs/flusso.md) descrive il percorso completo. Motivi nella [decisione tecnica](docs/adr/0004-ambiente-unico.md).

## Creazione del personaggio

“Nuova scheda” guida il giocatore al livello 1 in nove passaggi, dieci quando compare Magia. Il percorso è Classe → Specie → Background → Caratteristiche → Competenze → Talenti e privilegi → eventuale Magia → Equipaggiamento → Identità → Riepilogo e scheda. Nome obbligatorio, ritratto e dettagli narrativi facoltativi. Il motivo di creazione è automatico.

Provare Guerriero, Nano e Soldato. Controllare che dopo i privilegi si passi direttamente all’equipaggiamento. Tornare al background e scegliere Guida per attivare Magia. Provare anche Mago e Sapiente. Verificare che il riepilogo blocchi le scelte obbligatorie incomplete e che i rimandi conservino la bozza. Verificare i limiti delle abilità e scegliere un set da gioco. Provare lo stile di combattimento e tornare a Competenze dai pulsanti in alto. Scegliere per classe e background la dotazione o le monete. Acquisti, modifiche del denaro ed equipaggiamento indossato sono esclusi dalla creazione. Il peso riguarda gli oggetti con dati disponibili, le alternative testuali e i bonus situazionali richiedono verifica. Applicare di nuovo le dotazioni sostituisce inventario, armi e monete. Il set da gioco del Viandante si sceglie accanto alla dotazione, perché il background non ne dà la competenza.

Il modello di riferimento è la [scheda 2024](https://media.dndbeyond.com/compendium-images/phb/downloads/DnD_2024_Character-Sheet.pdf). I passaggi di creazione usano le selezioni del catalogo. Le scelte seguono le [regole di creazione](https://www.dndbeyond.com/sources/dnd/br-2024/creating-a-character), le [classi](https://www.dndbeyond.com/sources/dnd/br-2024/character-classes) e le [origini](https://www.dndbeyond.com/sources/dnd/br-2024/character-origins).

- Le tredici classi, incluso l’Artefice, propongono serie standard, dado vita, PF, salvezze, addestramento e magia iniziale. Il quarto passaggio offre Serie standard e Acquisto a punti. I bonus del background si sommano ai punteggi base. Le dieci specie propongono taglia, velocità e tratti di livello 1. Le origini del catalogo hanno precedenza sulla voce manuale.
- Verificare insieme al master le scelte di classe e specie, le lingue, l’equipaggiamento e le magie. Le indicazioni nel riepilogo permettono di tornare ai passaggi incompleti. Il tavolo può usare varianti e correzioni manuali. La scelta della sottoclasse si apre alla prima capacità di sottoclasse indicata nella progressione. Le 13 classi attuali la ottengono al livello 3. Avanzamento guidato e multiclasse restano fuori ambito.
- Il giocatore assegnatario e il master modificano i valori nella campagna. Svuotare un totale personalizzato di prova, percezione o magia ripristina il calcolo. Registrare il motivo per salvare una nuova revisione. Al tavolo la scheda mostra le stesse quattro pagine e serve per giocare: tiri visibili a tutti, attacchi, slot, risorse, dadi vita e riposi.

### Personaggio casuale

«Personaggio casuale», accanto a «Nuovo personaggio» e «Nuova scheda», genera in un clic una scheda completa di livello 1 e apre il riepilogo. «Genera a caso» fa lo stesso dal primo passaggio, anche quando si crea il personaggio per accettare un invito. «Genera un altro» sostituisce la bozza. Nulla viene salvato finché non si sceglie «Salva scheda». Ogni scelta si può cambiare tornando ai passaggi.

- **Coerenza.** Il background aumenta la caratteristica principale della classe. Bonus, abilità, dotazione, stile e maestrie seguono i punti di forza del personaggio. Nome, età, corporatura e prima lingua seguono la specie, la storia segue il background.
- **Pronto a giocare.** Armatura e scudo sono indossati se c’è l’addestramento, un’arma è impugnata, gli incantesimi del giorno sono preparati. PF, slot e usi delle capacità di classe sono al massimo.
- **Opzioni.** Tutte le 13 classi, con specie, background e talenti del solo Manuale del Giocatore: sono quelli di cui la scheda calcola gli effetti. Lo stile Difesa è escluso perché il suo bonus alla CA va aggiunto a mano.

Il pulsante compare solo nelle build con i manuali. `pnpm test:library` genera 200 personaggi dai manuali veri e li controlla con le stesse regole della creazione guidata.

### Scelte e cancellazione

Le abilità già assegnate non consumano le scelte di classe. I menu degli strumenti seguono le fonti selezionate. Skilled concede tre scelte complessive tra abilità e strumenti. Provare un Umano Guerriero per controllare i due menu distinti di talento e stile. I passaggi già raggiunti sono cliccabili. Cambiare un’origine richiede di riesaminare i passaggi successivi.

### Personaggi e campagne

Il personaggio appartiene al giocatore. Si crea dalla home anche senza campagne e gioca in una campagna alla volta.

- **Entrare.** Il codice di invito da giocatore chiede con quale personaggio libero entrare. Chi non ne ha lo crea subito. Finché non si sceglie, il codice resta valido e non si entra. Chi è invitato come master entra senza personaggio.
- **Ritirarsi.** «Ritira» rende libero il personaggio, con tutta la sua cronologia, e toglie le sue pedine. Può farlo il giocatore o il master, mai durante uno scontro. Il giocatore resta nella campagna. Un personaggio libero entra solo con un invito: per tornare serve un nuovo codice del master, anche per chi è già membro.
- **Fine della partecipazione.** Rimuovere un membro o eliminare la campagna lascia i personaggi ai giocatori. Se il personaggio è in uno scontro, l’accesso del membro finisce subito e la scheda resta al tavolo finché lo scontro si chiude e qualcuno la ritira.
- **Schede degli altri.** In «Schede personaggio» della campagna ogni giocatore consulta in sola lettura i personaggi di tutti, valori e PF compresi. Modifica, eliminazione e cronologia restano al giocatore e al master.
- **Schede del master.** I giocatori non le vedono. PNG e schede assegnate a un master restano della campagna e si eliminano con lei.
- **Eliminare.** Il giocatore elimina i propri personaggi, il master solo le schede della campagna. Servono due conferme. La cancellazione definitiva comprende revisioni e pedine e conserva il registro di combattimento. È bloccata per revisioni superate e durante uno scontro.

Le regole sono nella migrazione `20261224190000_free_characters.sql`. Le schede esistenti assegnate a un giocatore della campagna diventano sue e restano dove sono. Nessuna viene spostata o cancellata. Collaudare con dati sintetici.

### Punteggi iniziali

- **Serie standard** propone l’ordine della classe. Scegliendo un altro valore si scambiano due caratteristiche. I sei valori sono 15, 14, 13, 12, 10 e 8.
- **Acquisto a punti** parte da sei 8. Spendere 27 punti, al massimo 15 per caratteristica prima dei bonus. Passare a 14 e a 15 costa 2 punti per scatto, gli aumenti precedenti costano 1 punto ciascuno. Ridurre un valore rimborsa il costo. Il cambio di metodo conserva le due distribuzioni durante la creazione.
- Per i 65 background riconosciuti, scegliere +1 alle tre caratteristiche ammesse oppure +2 e +1 a due diverse. Cambiare background ripristina la ripartizione +1/+1/+1. Per un nome personalizzato non riconosciuto i bonus automatici sono zero.
- La scheda salva metodo, valori base e bonus in `data.abilities`. Dopo il salvataggio solo il master può correggere punteggi e modificatori, anche per i personaggi creati dalla home: serve prima portarli in campagna. Per cambiare le caratteristiche ammesse dal background rivolgersi al master. Le revisioni preesistenti restano leggibili.
- Per applicare il controllo sul server serve la migrazione `20261222010000_ability_scores.sql`. Coordinare il rilascio dei client che creano schede sullo stesso Supabase prima di applicarla. I client precedenti non inviano la distribuzione e la creazione da giocatore verrebbe rifiutata.

### Scheda e manuali R2

Nel sito, creazione e modifica usano direttamente lo stesso indice dei 12 volumi. In Guidata i primi tre passaggi offrono 13 classi, 19 specie e 65 background. Il background assegna il talento. Se prevede alternative, si sceglie una sola voce tra quelle concesse. In Talenti e privilegi l’Umano può aggiungere un talento d’origine e il Guerriero uno stile, ciascuno con il proprio contatore. Il cambio di background sostituisce il talento fisso. Verificare anche la lista di Iniziato alla magia. Le varianti si gestiscono in Libera. In Talenti e privilegi gli stili seguono il livello della classe, i talenti generali partono dal 4° e i doni epici dal 19°. Verificare gli ulteriori requisiti con il master. Al livello previsto dalla classe si vedono solo le sottoclassi compatibili tra le 76 disponibili. «Inserisci a mano» permette una variante personalizzata.

In modifica cercare fra 1.130 voci di equipaggiamento e filtrare per armi, armature e scudi, strumenti o volume. Tra le categorie si trovano anche linguaggi, capacità e talenti aggiuntivi. In Magia il grimorio permette di cercare fra 446 incantesimi per nome, livello e volume. Selezionare «Al grimorio», poi «Prepara dal grimorio». Le build senza manuali mantengono le scelte del catalogo della campagna.

La scheda conserva fonte, revisione e identificatore delle voci in `data.library`. Le scelte di campagna in `origins` e `spellbook` mantengono le proprie verifiche Supabase. Se si cambia origine, prevale l’ultima selezione. Il testo dei manuali viene letto dal pacchetto autorizzato o dalla cache. Se manca l’edizione, il riferimento rimane visibile.

**Modalità scheda.** La creazione usa Guidata. Il selettore di modalità è disponibile in modifica. Guidata filtra classe, livello, background, caratteristiche note e talenti collegati. Libera mostra tutte le sottoclassi e i talenti. Il cambio conserva grimorio, preparazioni, slot e bozza. Restano obbligatori i punteggi validi. Per le nove classi con progressione magica dei manuali, dal livello 2 al 20 si consultano i totali della classe e si controllano slot e livello delle magie. Sono indicazioni per una singola classe. Il master verifica preparazioni e bonus ai livelli superiori, multiclasse, stirpi, sottoclassi magiche, addestramento e requisiti di campagna. Al livello 1 per le classi riconosciute la guida blocca avanzamento e salvataggio per duplicati, livelli o totali incompatibili e limiti superati. In Guidata il riepilogo impedisce il salvataggio se mancano scelte obbligatorie riconosciute. Per le varianti scegliere Libera dopo il salvataggio. Restano i vincoli sui campi numerici e il massimo di 50 righe.

Dopo il salvataggio, in Magia usare livello 0 per i trucchetti e indicare «Origine magia» per specie e Iniziato alla magia. Se si lascia vuota l’origine, la guida prova a distribuire le magie del grimorio tra le fonti compatibili. Una fonte esplicita vincola la scelta. Scegliere le varianti nei passaggi Specie e Talenti e privilegi. Per Iniziato alla magia il background può fissare la lista. Le magie concesse non consumano una scelta di classe. I filtri della scheda usano le liste 2024 dei volumi supportati, mentre il lettore conserva i rimandi originali. Il libro del mago conta i nomi distinti di livello 1, incluse le preparazioni manuali. I riferimenti di campagna usano il livello della descrizione quando presente. R2 filtra per lista di classe e permette di estendere la ricerca per i bonus. Verificare al tavolo liste mancanti, varianti di specie, stirpi e lista scelta per il talento. Le magie inserite a mano richiedono nome e livello. Per correggere gli slot si possono applicare i totali della classe senza modificare quelli spesi.

Creare un Druido per verificare Parlare con gli Animali e un Ranger per verificare Marchio del Cacciatore. Il catalogo aggiunge le magie sempre preparate e i trucchetti conosciuti senza occupare il limite di preparazione. Durante la creazione si scelgono i trucchetti, le magie concesse e il libro del Mago. La preparazione ordinaria si gestisce dopo il salvataggio. Le dotazioni si applicano automaticamente a ogni selezione. Il riepilogo evidenzia in rosso i passaggi da completare.

La guida applica le opzioni degli ordini di druido e chierico, le competenze di classe e del background, le scelte di specie strutturate e i limiti di maestria durante la creazione. Verificare con il master le eccezioni testuali, le opzioni di campagna, le scelte multiple dello stesso talento, i requisiti sul danno delle magie e i bonus non descritti dai dati. La costruzione parte dal livello 1. Le modifiche successive conservano le scelte manuali.

Durante la creazione, i dati strutturati dei background aggiuntivi alimentano bonus, competenze e talento. La dotazione include le armi con il danno base. Dopo il salvataggio, per sostituire la CA usare «Indossa e aggiorna CA» su un’armatura base. Controllare con il master bonus situazionali, requisiti e scelte alternative. Scollegando una fonte restano i valori compilati e le preparazioni. Le altre categorie sono consultabili come riferimenti.

Per il collaudo a 360 px eseguire `node scripts/test-preview-catalog.mjs` dopo la [build R2](docs/manuali.md) con configurazione di test. Verificare che il Mago compili il libro e salvi la scheda. Preparare una magia dal libro dopo il salvataggio e verificare la sottoclasse al livello 3.

La scheda ha quattro pagine: **Personaggio** per giocare, **Capacità**, **Equipaggiamento** e **Magia**. Storia, aspetto e profilo stanno in un foglio facoltativo, «Storia e aspetto». Le pagine mostrano i dati e tirano le prove. Per cambiarli si usa «Modifica nella campagna», che registra il motivo e una nuova revisione. Con i manuali collegati la scheda ricava da sola privilegi per livello, gittata e maestria delle armi, peso degli oggetti, tempo, durata e componenti delle magie. Ciò che è scritto sulla scheda prevale. Un nome sottolineato apre la voce del manuale. Azioni bonus e reazioni sono riconosciute dal testo dei manuali: verificarle e aggiungere a mano quelle mancanti. Il multiclasse resta fuori ambito.

Nell’equipaggiamento scrivere un oggetto per riga, per esempio «Corda × 2 · Zaino». Nelle risorse «Ira 2/3 · riposo lungo» mostra gli usi rimasti e massimi. Il carico somma i pesi noti e segnala quanti oggetti ne sono privi.

La scheda completa si apre in una finestra interna alla pagina al primo salvataggio e da qualsiasi punto della carta nell’elenco. «Sgancia in una finestra» la sposta in una finestra del browser, che resta aperta anche passando alla mappa e si aggiorna ogni 10 secondi. «Riaggancia alla pagina» la riporta indietro. Con popup bloccati resta nella pagina e lo segnala. Provare chiusura, riapertura, tiri e modifica a 360 px e su desktop. Velocità e gittate numeriche sono in ft. Per le vecchie schede senza unità si assume la scala di gioco di 5 ft per 1,5 m. La conversione si registra alla modifica successiva. Le note libere e il testo originale dei manuali restano invariati.

## Consultazione dei manuali

La build R2 verifica tutte le 48 categorie. La prova Chromium apre un esempio per categoria a 360 px, comprese le azioni leggendarie di Adult Black Dragon, il collegamento agli effetti regionali, le proprietà della Lance e la tabella delle rarità. I controlli completi e i limiti sono descritti nel [collaudo del catalogo](docs/catalog-audit.md).

Il compendio online cerca solo nei 12 volumi R2 e raggruppa i risultati per categoria. Cercando Goblin si verificano 7 mostri, 2 carte e 1 lingua. I riferimenti storici e i permessi delle campagne restano invariati. Per pubblicare seguire la [procedura di rilascio](docs/beta.md).

I [manuali](docs/manuali.md) stanno in un solo bucket R2 privato. Ogni build seleziona i propri pacchetti per hash. La consultazione comprende 12 volumi, 4.849 voci in 48 categorie e 76 sottoclassi. Nei risultati visibili il token compare accanto al nome. Un clic apre il token a dimensione originale. Le varianti si consultano nella voce e negli incantesimi di evocazione collegati. Le altre immagini si aprono su richiesta. Il collaudo include Wolf e le tre forme di Summon Beast. Per i nuovi download richiede una sessione Supabase valida. La cache locale resta sul dispositivo.

Dalla classe o dalla capacità di livello 3 si aprono le sottoclassi disponibili con le capacità ordinate per livello. Gli incantesimi citati nelle capacità e nelle tabelle si consultano senza perdere la posizione. Le liste per classe sono raggruppate per livello e includono i trucchetti disponibili.

Verificare su telefono Mage Armor, Levitate, i potenziamenti di Eldritch Blast, i quattro patroni del Warlock, le 28 invocazioni del Warlock con i prerequisiti di Agonizing Blast, la lettura delle capacità di una sottoclasse, la riapertura dalla cache e la ricerca su XMM. Vedere [collaudo](docs/catalog-audit.md).

## Manuali e mappe della campagna

Alla creazione il master sceglie i manuali della campagna. Player’s Handbook, Dungeon Master’s Guide e Monster Manual sono sempre inclusi. Il proprietario o il master può cambiare la scelta in **Manuali della campagna**. Le campagne create prima della scelta conservano tutti i 12 volumi.

- Il compendio dentro la campagna mostra solo i manuali scelti. Ai giocatori non mostra creature, trappole, oggetti magici e avventure, né in campagna né al tavolo. Il compendio della home e la creazione dei personaggi usano tutti i volumi, perché un personaggio può essere libero.
- **Mappe › Dei manuali** elenca nella home tutte le mappe dei manuali, con la versione giocatori quando esiste. **Vedi originale** mostra l’immagine com’è, **Prepara** apre l’editor con la griglia del manuale già allineata.
- **Mappe › Le tue** carica le mappe del master in PNG, JPEG o WebP, fino a 40 MiB, 200 per account. Stanno nel bucket privato e le aprono solo chi le ha caricate e i master delle campagne in cui le usa. **Griglia**, nell’editor, fa coincidere le linee con le caselle disegnate. Le linee si spostano finché la mappa non ha muri, segni o pedine.
- **Una mappa, tutte le campagne dell’account.** Una mappa è pronta quando ha muri, luci o segni, oppure dopo **Fatto: usala nelle campagne**. Da lì è disponibile in ogni campagna di cui l’account è master, e a nessun altro. Chi prepara la mappa di un manuale ha la propria copia di muri e luci. Il disegno è uno solo: una modifica vale in tutte le campagne. Pedine, porte aperte, nebbia e buio restano di ciascuna campagna.
- Le altre campagne prendono l’ultima versione quando portano la mappa al tavolo. Dove la mappa è già al tavolo la modifica arriva subito, se chi la fa è master lì.
- **Mappe da preparare.** La campagna elenca a parte le mappe dell’account e dei suoi manuali che non hanno ancora muri e luci. Portarne una al tavolo apre l’Editor. I giocatori vedono la mappa di prima finché il master non preme **Salva e porta al tavolo**. Durante uno scontro la mappa non si cambia.
- **Editor al tavolo.** Dal menù **Layer** la voce **Editor** porta al tavolo gli strumenti della preparazione mentre si gioca. Ogni modifica arriva a tutti dopo meno di un secondo. La griglia non si cambia al tavolo.
- **Editor della mappa.** Si apre a tutto schermo ed è fatto come il tavolo: strumenti a icone a sinistra, comandi del momento sotto la mappa, un pannello per volta a destra. Muri a punti, a mano libera, seguendo il disegno o per stanze intere, porte, porte segrete, finestre, muretti, luci e gomma. **Aggancio** porta ogni linea su angoli e muri già fatti e sul muro disegnato, anche dipinto. `Alt` lo spegne per un momento. **Controllo** elenca le fessure da cui passerebbero vista e pedine. Una finestra ferma le pedine e non la vista, un muretto pure. Una luce è intensa fino al raggio scelto e fioca fino al doppio. Conta al tavolo solo nelle mappe buie.
- **Segni e note.** Si disegnano nell’editor, fino a 40 per mappa, e arrivano al tavolo con la mappa: solo per i master, oppure per tutti nelle zone scoperte. Al tavolo si spostano come gli altri testi. Cambiarli nell’editor li rimette al loro posto e lascia i contenuti aggiunti giocando. Se cambiano solo muri e luci restano dove sono.
- **Prova come giocatore** mostra la mappa dalla vista di una pedina. Tutto ciò che non vede è nero, come al tavolo. La prova mostra sempre la mappa illuminata.
- **Salvataggio della mappa.** Ogni modifica resta subito sul dispositivo e arriva da sola nel database alla prima pausa, al più una volta al minuto, e quando si chiude l’editor. Se un altro master ha salvato nel frattempo, l’editor lo dice e non sovrascrive niente finché non si preme **Salva comunque la mia versione**. Si possono riprendere le ultime 100 versioni.
- **Trovare i muri.** Fra gli automatismi dell’editor la ricerca propone muri e porte per tutta la mappa o per una zona, senza toccare ciò che il master ha già disegnato. Ogni tratto si può escludere prima di accettare. Se i muri sono colorati, il master ne indica uno con un clic. Nulla cambia al tavolo finché il master non accetta la proposta. La ricerca avviene nel browser di chi prepara la mappa: serve un computer, fino a un minuto. Una bozza contiene al massimo 1.500 tratti.
- Con la prima bozza salvata dopo una proposta il database conserva anche la proposta, gli eventuali clic, il passo della griglia e la versione della ricerca. Insieme all’ultima bozza della mappa mostra che cosa il master ha corretto, e servirà a migliorare la ricerca. Nessuna pagina la mostra, e sparisce con la mappa.
- Se manca una versione per i giocatori, questi vedono la stessa immagine nelle zone scoperte.
- **Nebbia.** Quando una mappa arriva al tavolo la prima volta, la pagina del master la divide in riquadri e li mette nel bucket privato. Il sito consegna a ogni giocatore solo i riquadri scoperti. Le mappe caricate prima del bucket non hanno nebbia: vanno caricate di nuovo.
- **Mappa buia.** La sceglie il master per ogni campagna, al tavolo in **Nebbia** o prima in **Mappe › Allestisci**. Le mappe restano illuminate finché non lo fa.
  - Muri e porte chiuse fermano luce e vista, le finestre no. Una luce posata esattamente su un muro illumina entrambi i lati.
  - Ogni giocatore vede ciò che i suoi personaggi vedono in quel momento, e niente resta scoperto, salvo la scelta qui sotto. Le creature al buio non compaiono, nemmeno nell’ordine dei turni.
  - La scurovisione viene dal campo **Sensi** della scheda, per esempio «Scurovisione 60 ft» o «Scurovisione 18 m», fino a 120 ft. Senza una distanza vale 60 ft. Le zone illuminate si vedono fino a **Vista dei personaggi**.
  - Al buio completo un personaggio senza scurovisione vede solo la propria casella, e il giocatore non può muoverlo dove non vede: gli serve una luce, o lo sposta il master.
  - **Torcia.** Nelle mappe buie il giocatore accende o spegne la torcia della propria pedina, il master quella di tutte. Fa luce intensa per 20 ft e fioca per altri 20, si muove con la pedina e serve a tutti quelli che la vedono. La torcia di una creatura nascosta non fa luce. Nelle mappe illuminate non cambia nulla.
  - **Personaggi del master.** Quelli che il master fa entrare nel gruppo, in **Pedine** o dalla pedina, contano come i personaggi dei giocatori: vista, torcia, scurovisione, zone esplorate e passaggio fra compagni. Di giorno scoprono la mappa per tutti. Al buio la loro torcia serve a tutti, anche con la scelta qui sotto, mentre ciò che vedono resta al gruppo e non passa ai singoli giocatori. Se il master li nasconde contano come creature nascoste. Gli altri PNG non cambiano, e i giocatori non leggono le schede di nessuno di loro.
  - **Ognuno con la sua torcia.** La sceglie il master, mappa per mappa. La torcia di una pedina serve solo al giocatore che la controlla. Le luci della mappa e le torce delle pedine senza giocatore valgono per tutti, la scurovisione non cambia. Di partenza è spenta.
  - **Ricorda le zone viste.** La sceglie il master, mappa per mappa. Le zone che un giocatore ha già visto restano sulla sua mappa in grigio, senza le creature e gli oggetti che ci sono ora. Ognuno ha i propri ricordi, che partono da quando la mappa è buia e da ciò che era già scoperto alla luce. Valgono le zone viste da dove la pedina si ferma, non quelle lungo il percorso. Il giocatore non può muoversi in una zona grigia. Se il master copre una zona, viene dimenticata. Di partenza è spenta.
  - **Azzera le zone esplorate.** Con i ricordi accesi il master lo trova nel menu della pedina di un personaggio. Vale solo nella mappa al tavolo e non si annulla. Restano ciò che si vede in quel momento, ciò che ricordano le altre pedine dello stesso giocatore e ciò che il master ha scoperto a mano. Le zone viste prima di questo comando non hanno una pedina: spariscono con il primo azzeramento di una pedina di quel giocatore.
  - Ciò che il master scopre a mano resta visibile finché non lo copre. Ciò che copre torna visibile quando qualcuno lo vede di nuovo.
- **Mappe**, nella campagna e al tavolo, raccoglie quelle pronte. **Allestisci** colloca pedine e porte senza che i giocatori vedano nulla. **Porta al tavolo** cambia mappa: quella lasciata conserva pedine, porte aperte e viste. **Azzera** le toglie da questa campagna e lascia muri e luci. Durante uno scontro il cambio è bloccato.
- Cambiare muri e porte non sposta le pedine, salvo un cambio di griglia.
- Togliere un manuale non elimina le mappe già preparate. Eliminare una campagna nemmeno: le mappe sono dell’account.

## Aree di effetto al tavolo

**Area** offre sfera, cilindro, cubo, cono, linea ed emanazione. Con la griglia attiva, le origini puntiformi si agganciano alle intersezioni e le caselle coperte per almeno metà si evidenziano. Senza griglia, il punto si sceglie liberamente. **Dimensioni e regole** permette di regolare i parametri, l’inclusione dell’origine e le eccezioni alla copertura totale.

Per un’emanazione, scegli la pedina che rappresenta la creatura o l’oggetto. Quando l’area deve durare, **Fissa sulla mappa** la conserva e segue la pedina. Per un effetto stazionario, disattiva **Segui la pedina d’origine** prima di fissarlo. Per un effetto istantaneo, risolvi l’effetto e chiudi lo strumento. I muri e le porte chiuse limitano l’area. La nebbia riguarda la visibilità. La stima della copertura parziale dietro ostacoli per le emanazioni usa un campionamento più fitto vicino al 50%.

Il tavolo calcola l’impronta sulla mappa in 2D. Il cilindro conserva anche altezza e base d’origine. Per bersagli a quote diverse, gittata, casi specifici di copertura, durata e attivazione, applica il testo dell’effetto. Il pannello dell’attacco permette di confermare i bersagli prima di tirare.

Durante il collaudo, verifica soglie del 50%, origine e direzione, movimento di una fonte grande tra due client, porte aperte e chiuse, e disegni salvati prima dell’aggiornamento. Con il link della PR, i nuovi disegni condivisi o fissati richiedono la migrazione che viene applicata alla pubblicazione. Questa parte si verifica con dati sintetici.

## Compendio automatico

Ogni nuova campagna riceve alla creazione i tre manuali della versione SRD 5.2.1 verificata. Il master può usare il compendio subito, senza importare dati o richiedere un’attivazione. Le campagne esistenti mantengono le proprie assegnazioni.

| Ruolo nella campagna | Manuali visibili | Voci |
| --- | --- | ---: |
| Master, incluso il proprietario | Player’s Handbook, Dungeon Master’s Guide e Monster Manual | 865 |
| Giocatore | Player’s Handbook | 360 |
| Utente esterno | Nessuno | 0 |

Questi permessi riguardano il catalogo Supabase, usato dalle funzioni del database e dalle build senza manuali. Non limitano la lettura dei volumi R2 online. Valgono anche per ricerca ed esportazione di quel catalogo. Master e giocatori possono scegliere fra 318 incantesimi. Le voci contengono i campi verificati del pacchetto, senza i testi integrali dei manuali.

La migrazione `20261220220000_default_compendium.sql` collega i manuali nella stessa transazione che crea la campagna. Se il pacchetto manca, è incompleto o è stato ritirato, la campagna viene creata senza manuali. Per un ambiente nuovo seguire la [procedura del catalogo](docs/catalog-audit.md) prima di creare le campagne di prova. Per cambiare versione verificare il nuovo pacchetto e fissarne identificativo e conteggi in una nuova migrazione.

## Configurazione temporanea delle prove

- Il [rilascio](docs/beta.md) parte da solo a ogni integrazione in main. Se i controlli falliscono il sito resta alla versione precedente.
- **Registrazione immediata senza conferma email**, scelta per le prove in assenza di SMTP esterno. Chiunque può dichiarare un indirizzo altrui. Il codice di campagna va consegnato in privato alla persona giusta. Prima di aprire il servizio a utenti reali, configurare SMTP, attivare la verifica email e verificare gli account di prova.
- Per gli account esistenti senza password usare “Accedi con un link”, poi “Imposta password” nel menu del proprio account, in alto a destra. Il servizio email predefinito è limitato al team Supabase. Registrazione e login con password funzionano senza invio di email.

## Collaudo da ripetere

1. Registrare due account di prova. Con il primo creare una campagna e invitare il secondo come giocatore.
2. Verificare che il secondo non veda la campagna prima del riscatto. Accettare l’invito senza personaggi, annullare la creazione e controllare di non essere entrati. Riprovare creando il personaggio, poi creare una seconda campagna.
3. Controllare i due ruoli nella stessa home. Passare da una campagna all’altra e verificare che schede, diario, inviti, mappe e permessi rimangano separati.
4. Aprire il compendio nelle due campagne. Verificare che ognuna mostri a ogni ruolo solo i manuali scelti e che un visitatore senza accesso non possa leggerli.
5. Uscire e rientrare con password. Ripetere la navigazione da telefono e desktop.
6. Da giocatore, creare una scheda di livello 1 nel popup. Consultare il compendio e tornare alla bozza, modificare un valore con “Indietro” e verificare riepilogo, PF iniziali e salvataggio. Ripetere a 360 px e verificare che una scheda annullata non appaia nell’elenco. Provare maestria, scudo, arma e incantesimo preparato, poi modificare un contatore da master e controllare la revisione del giocatore.
7. Da telefono, passare dal compendio al diario. Come master, compilare una voce privata, selezionare un destinatario e aprire la sua anteprima. Tornando alla vista master, verificare che titolo, testo e destinatario restino invariati anche se il salvataggio fallisce. Se il destinatario lascia la campagna, scegliere di nuovo la visibilità prima di salvare.
8. Al tavolo, scegliere un personaggio in “Scheda”, passare a chat e diario e tornare. La scelta deve restare.
9. Giocare una sessione intera con un master e due giocatori: avvio, gruppo sulla mappa, nebbia che si apre camminando e aprendo una porta, creatura nascosta e poi mostrata, iniziativa di ciascuno, un attacco con danni applicati, una caduta a zero PF, bottino, riposo lungo e chiusura con riepilogo. Ripetere le parti del giocatore da telefono.
10. Dalla home ritirare un personaggio, modificarlo da libero e portarlo in un’altra campagna. Verificare che la prima non lo mostri più e che la cronologia sia completa.

Il 20 dicembre 2026 la prova con due account temporanei e due campagne ha confermato registrazione, creazione, isolamento prima dell’invito, riscatto e visualizzazione dei due ruoli nella stessa home. Verificato anche il rientro con password. Account e campagne di prova sono stati rimossi.

La [prova isolata](docs/restore.md) con dati sintetici ha confermato il ripristino dopo revoca, i due PNG e il diario individuale. Chromium a 1440 e 360 px ha verificato il passaggio da giocatore a master in una seconda campagna e il ritorno ai soli manuali autorizzati. Il job Supabase locale prova anche la copia delle identità e il rientro con password. Restano separati il collaudo sul dispositivo fisico e il ritorno alla build precedente di Pages.

## Stato dell’integrazione

La [#133](https://github.com/TopolinoCamperino/dungeonspace/pull/133) ha riunito 27 PR, compresa la #122. La [#134](https://github.com/TopolinoCamperino/dungeonspace/pull/134) ha introdotto account, home e la migrazione `20261220212000_create_campaign.sql`. La #139 verifica 28 migrazioni su main. Il manifest include anche `20261220230000` e `20261221000100` della #141, già presenti nel database dalla prova del 21 dicembre. Con quella della #142 le migrazioni sono 31. Tutte sono applicate al database online dal 23 dicembre, con il primo rilascio dell’ambiente unico. Il rilascio è automatico e controlla il manifest completo. Le due partite sono rinviate. Prima di svolgerle decidere se [tornare all’avvio manuale](docs/beta.md#tornare-allavvio-manuale).

Per proseguire consultare [come si lavora](docs/flusso.md), [rilascio](docs/beta.md), [guida ai tester](docs/beta-tester.md) e [piano storico delle PR](docs/consolidamento-pr.md). La [cronologia dei collaudi della #128](https://github.com/TopolinoCamperino/dungeonspace/blob/8c441c5fb4081e351524f9ce7bf3c7ac085900c8/BETA.md) documenta anche il lavoro sui runner Windows e sul diario. La configurazione Windows è superata. Per i workflow usare i [runner Ubuntu standard di GitHub](docs/runner.md). Prima del merge controllare gli esiti di Verifica e Supabase locale sulla PR.

Aggiornare questo file quando cambiano le decisioni di prodotto, le prove, gli ostacoli o il prossimo rilascio. Per branch, controlli e merge seguire [CONTRIBUTING.md](CONTRIBUTING.md).
