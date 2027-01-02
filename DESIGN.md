# DungeonSpace · La lanterna

Direzione visiva dell’intera applicazione, scelta dal proprietario il 24 dicembre 2026 fra tre proposte ispirate a Vermis. Sostituisce Il Grimorio Sommerso. Lo schermo è buio e viola, e la luce gialla indica dove agire. Le immagini mostrano l’applicazione con dati di esempio.

## Accesso

![Sala d’ingresso con la porta e i guardiani](docs/design/accesso.png)

L’ingresso è una sala ottagonale in 3D, costruita da `chamber.ts` senza illustrazioni e resa come un’incisione. Il modulo sta al centro, appeso alla porta. Ogni modalità è una porta diversa: la grata per creare un account, il portone per accedere, la lastra di pietra per il link via email. Cambiare modalità gira la vista. Su telefono si può anche scorrere di lato.

Una luce senza sorgente visibile segue il puntatore o il dito e getta ombre vere. Ogni campo valido accende la ciotola di un guardiano e sfila una sbarra dal portone. I guardiani seguono la luce, si voltano mentre si scrive la password e tornano a guardare se la si mostra. Bussare sopra il modulo equivale a inviarlo. Un errore fa vacillare la luce. Dopo l’accesso la porta si apre e la si attraversa.

La sala è soltanto decorativa. Ogni azione resta nel modulo, che funziona anche da tastiera e con un lettore di schermo. Con movimento ridotto nulla si muove da solo e si entra subito. Senza WebGL o senza scheda grafica rimane `chamber.jpg`, un’immagine della stessa sala: rifarla quando cambia la scena. Sui dispositivi lenti spariscono prima le ombre, poi scende la risoluzione, infine la scena si ferma.

## Home

In alto al centro quattro nomi, Personaggi, Campagne, Mappe e Compendio, e una lanterna appesa che illumina quello scelto (`home.tsx`). Cambiare sezione fa oscillare la lanterna e scorrere la vista di lato, come fra stanze affiancate. Si usano anche le frecce. Ogni stanza resta come la si è lasciata. Dentro una campagna il selettore non compare.

![Personaggi della home](docs/design/personaggi.png)

Personaggi usa le stesse carte delle campagne, senza porte. Un segno indica se il personaggio è libero, ○, o in quale campagna gioca, ●. Anche la scelta di chi entra con un invito mostra le carte, spente per chi è già impegnato. Le porte restano il segno delle campagne.

## Campagne

![Sala dei portoni con la campagna illuminata](docs/design/campagne.png)

Ogni campagna è un arco piatto affacciato sul proprio paesaggio. L’ultima aperta sul dispositivo è la più grande, le altre le stanno accanto. Qui non c’è profondità né prospettiva: tutto il movimento resta sul piano del disegno. Il paesaggio dell’arco principale è sempre vivo, gli altri si animano quando li si indica, mentre la luce risale il bordo e compare l’invito a sceglierli. Scegliere un arco lo porta in grande a sinistra, scambiandolo con quello che c’era. Da lì si apre la campagna, che riempie l’arco di luce. Chi la possiede trova anche le impostazioni e l’eliminazione, confermata scrivendo il nome. L’elenco si aggiorna da solo al ritorno sulla pagina e ogni minuto. L’arco del codice di invito accende un segno per ogni carattere. Quello di una nuova campagna si costruisce pietra dopo pietra mentre se ne scrive il nome.

In alto a destra di ogni pagina, anche al tavolo, un sigillo con l’iniziale apre il menu dell’utente (`user-menu.tsx`): indirizzo dell’account, password e uscita. Ogni nuova funzione legata all’utenza va lì, non nelle pagine delle campagne.

I paesaggi sono vivi. `scene.ts` anima le illustrazioni con una maschera, `*-mask.png`, che indica nei tre canali vicinanza, acqua e luce. L’abbazia ha acqua, nebbia e lucciole, il bosco foglie che cadono, la torre pioggia e un fulmine quando la si tocca. Nella scelta delle campagne la luce segue il puntatore. Dentro una campagna no: lo sfondo non si deforma e si muovono soltanto nebbia, lucciole, foglie e pioggia. Nessuna area della campagna usa il puntatore come luce. Una nuova illustrazione richiede la propria maschera. Usare immagini prive di segreti.

## Banco della campagna

![Banco con gli strumenti come oggetti](docs/design/banco.png)

Gli strumenti sono oggetti incisi su un banco di legno, disegnati in `relics.tsx`. Ognuno si muove quando lo si indica. Sceglierlo apre il suo capitolo e sposta gli altri di lato, sempre a portata. Resta aperto un solo capitolo per volta. Il banco è l’unica strada per gli strumenti: nessun collegamento doppio nella testata, sulla copertina o dentro un altro capitolo. Ogni oggetto mantiene il nome scritto e resta un elemento `details`, quindi funziona da tastiera.

## Tavolo

![Mappa con il menù del tasto destro su una creatura](docs/design/tavolo.png)

Dare precedenza alla mappa e ridurre cornici e pannelli. Ogni cosa ha un solo posto: turni e pedine in alto, strumenti a sinistra, ciò che serve ora in una barra ad altezza fissa sotto la mappa, un solo pannello per volta a destra, che si può chiudere. Il pannello mostra solo le voci utili al ruolo e ha un solo titolo, uguale al nome del suo pulsante. Su telefono strumenti e voci stanno in basso e il pannello si apre a richiesta.

- **Icone.** I pulsanti del tavolo sono icone di un solo tratto (`board-icons.tsx`), con il nome letto ad alta voce e mostrato quando li si indica. Restano a parole solo le voci dei menù, i nomi propri come le condizioni e i moduli lunghi.
- **Menù.** Il tasto destro, o un dito fermo, apre un menù corto su ciò che si indica (`board-menu.tsx`). Per una pedina: attaccarla, prenderla di mira, aggiungerla alla selezione, più PF, scheda e Mostra o Nascondi. La barra sotto la mappa mostra invece tutte le azioni della selezione, senza un pulsante per le altre. Le azioni di una pedina sono scritte una volta sola in `pieceItems`. Un filetto divide le sezioni per scopo: combattimento, turni, stato e scheda, visibilità, posizione, aspetto, rimozione. Una nuova azione va aggiunta lì, con la sua sezione (`part`). Entra anche nel menù (`menu`) solo se dipende da dove si clicca. Il menù di una casella riguarda quella casella: zoom, griglia, scene e pannelli restano nei loro posti. Tutto ciò che è nel menù deve essere raggiungibile anche da tastiera.

- **Pedine.** Si trascinano o si mandano con un clic. Le orme mostrano il percorso attorno a muri e altre pedine. Il cammino è una sequenza di passi, ognuno verificato dal database. Le frecce muovono di una casella, «Casella precisa» colloca per colonna e riga. Bordo lavanda per i compagni, tratteggiato per chi è nascosto ai giocatori, spento per chi è a terra. La grandezza segue la taglia.
- **Punti ferita.** Un cerchio sul bordo della pedina, mai una barra (`Vitality`). Si svuota in senso orario dall’alto: la lunghezza dice quanti PF restano, il colore lo ripete. Verde `#86B86B`, arancione `#EC8F4E` da metà in giù, rosso `#E2483D` da un quarto. Chi non può conoscere i PF vede una linea sottile, intera o spezzata per chi è ferito. All’interno resta il bordo che distingue compagni, creature e selezione.
- **Porte.** Il master le apre anche dalla mappa.
- **Nebbia.** Ciò che non è scoperto resta notte per i giocatori e in penombra per il master. I comandi stanno nella barra sotto la mappa, mai sopra le caselle.
- **Layer.** Dal basso: mappa, pedine, master, sopra (`board-layers.tsx`). Una pedina sta sul layer del master quando non è mostrata, senza un secondo stato. Testi e immagini si prendono solo dal layer in uso, così non intralciano le pedine. Un disegno si prende dal contorno, non dall’interno, perché un’area grande coprirebbe tutto. «Cambia layer» è un solo comando per ogni cosa (`layerItem`). Il layer cambia solo quando lo si sceglie, o tornando a una pedina dalla mappa o da sopra. Quando non è quello delle pedine lo dicono il pulsante acceso e la barra. Ciò che è del master non arriva mai al browser dei giocatori: lo toglie il database.
- **Mappa.** La rotella ingrandisce verso il puntatore. Trascinare lo sfondo, o tenere premuto il tasto destro, la sposta. Al 100% si vede tutta.
- **Turno.** Durante uno scontro la sala si oscura, le pedine portano luce e una fiammella in cima alla pedina, con un chiarore tenue, passa a chi agisce, insieme al testo «Turno di…». Il segno sta sulla pedina e non copre le caselle vicine. Fuori dallo scontro le mappe conservano i colori originali.
- **Dadi.** Ogni tiro, dalla chat o dalla scheda, rotola sullo schermo di chi lo vede. Il risultato arriva sempre dal database e resta scritto nella chat.
- **Ferite.** Danni e cure salgono dalla pedina colpita.

Rendere distinguibili turno, selezione e controllo della pedina anche senza colore. Mostrare le azioni consentite dal ruolo e solo comandi funzionanti.

## Editor della mappa

Preparare una mappa usa gli stessi posti del tavolo (`editor.tsx`): strumenti a sinistra, comandi del momento sotto la mappa, un pannello per volta a destra. Occupa tutto lo schermo e si chiude con la freccia in alto a sinistra. I pulsanti sono icone di `board-icons.tsx`, con il nome accanto quando li si indica. Restano a parole le voci dei menù e i moduli dei pannelli.

- **Chi disegna male disegna bene.** Ogni strumento corregge la mano (`plan-magnet.ts`): angoli, muri già fatti, muro disegnato, griglia, in quest’ordine. Un’etichetta accanto al puntatore dice che cosa ha attirato la linea. `Alt` spegne l’aggancio, `Maiusc` tiene i 45°. Dopo una correzione resta sempre un modo per riavere il proprio tratto.
- **Colori.** Muro lavanda `#C7A5FF`, finestra azzurra tratteggiata, muretto verde a punti, porta arancione e porta segreta rosa con la loro icona. Il tratto della linea ripete ciò che dice il colore. Ciò che è solo proposto è giallo e tratteggiato. Le fessure hanno un cerchio rosso.
- **Automatismi.** Propongono e non cambiano nulla da soli. Ciò che il master ha già disegnato non si tocca.
- **Prova come giocatore.** Quello che la pedina non vede è notte piena, mai penombra: chi prepara deve vedere esattamente ciò che vedranno i giocatori.
- **Al tavolo.** La voce «Editor» del menù Layer mette l’editor al posto della mappa (`live-editor`), non sopra: turni in alto e pannello a destra restano in uso. Le pedine si vedono e non si toccano. La griglia non si cambia, perché sposterebbe le pedine. I tasti dell’editor tacciono mentre si scrive altrove.
- **Mappa da preparare.** Portarla al tavolo apre lo stesso editor, con un solo pulsante scritto: «Salva e porta al tavolo». Tornare indietro lascia al tavolo la mappa di prima.
- **Salvataggio.** Non c’è niente da ricordare: lo stato sta sotto il titolo e l’icona per salvare serve solo a chi ha fretta.

La geometria sta in `packages/domain/plan-edit.ts`, senza pagina né immagini. Lì una casella misura sempre 60 unità, qualunque sia la mappa: ogni distanza dell’aggancio dipende da questo.

## Schede e compendio

![Creazione guidata con la figura del personaggio](docs/design/scheda.png)

`figure.tsx` disegna un avventuriero che prende forma con la scheda: la specie cambia la sagoma, la classe ciò che impugna, l’armatura e lo scudo si aggiungono, i sei punteggi aprono i petali alle sue spalle. Il volto resta in ombra. Compare nelle carte dell’elenco, nell’intestazione della scheda, nel foglio «Storia e aspetto» e accanto alla creazione guidata, dove una candela segna ogni passaggio. È decorativa: tutti i dati restano scritti.

Tutta la carta apre la scheda completa in una finestra interna (`sheet-window.tsx`). Si può sganciare in una finestra del browser, per esempio su un secondo schermo accanto alla mappa, e riagganciare senza perdere i capitoli aperti. Si possono sganciare più schede. Al tavolo l’elenco le apre già sganciate, e il tavolo presta loro i propri comandi (`tableSheet`): la scheda resta la stessa entrando e uscendo.

![Prima pagina della scheda](docs/design/foglio.png)

La scheda si consulta in quattro pagine, ordinate per frequenza d’uso: Personaggio, Capacità, Equipaggiamento, Magia. Intestazione e linguette restano uguali su tutte. La prima riassume ciò che serve al tavolo e rimanda ai dettagli senza ripeterne le descrizioni. I moduli sono in `sheet-parts.tsx`, le pagine in `sheet-leaves.tsx`, i colori in `sheet-leaves.css`. Ogni stato si legge anche senza colore: ○ ● ◆ per le competenze, cerchi pieni e vuoti con il numero accanto per gli usi, testo per gli slot esauriti o non disponibili. Sotto i 540 px di larghezza le colonne si impilano. Niente pergamena né illustrazioni dietro ai dati.

![Compendio come tomo aperto](docs/design/compendio.png)

Il compendio è un tomo aperto su due pagine. Cambiare pagina volta un foglio, i segnalibri filtrano le categorie più usate e una voce aperta occupa entrambe le pagine.

## Movimento

L’applicazione è pensata per il browser del computer. Ogni animazione deve rispondere a un gesto o raccontare un cambiamento, e non deve ritardare un comando salvo il passaggio attraverso una porta. Con movimento ridotto si passa subito allo stato finale, i dadi non rotolano e i paesaggi restano fermi. `graphics.ts` esclude le scene WebGL senza scheda grafica.

## Regole comuni

| Uso | Scelta |
|---|---|
| Superfici | Notte `#0E0B13`, pannelli `#191422`, evidenza `#2A2136` |
| Testi | Osso `#E6DCCB`, secondari lavanda `#B3A2C6` |
| Azione primaria, turno e focus | Zolfo `#EFB850` con testo notte |
| Bordi | `#806E96` per i controlli, `#4A3C5E` per i filetti |
| Pericolo | Testo `#FFB29A` e indicazione esplicita per errori |
| Titoli | Grenze Gotisch, da 20 px in su, peso 400 |
| Testo, comandi e valori | Grenze, 400 e 600 |

I due caratteri sono distribuiti con il sito, con licenza SIL Open Font License 1.1. Riservare la grana alle immagini. Avatar e icone devono avere un’alternativa leggibile. I contenuti e i controlli restano elementi dell’applicazione, senza testo incorporato nelle immagini.

Verificare su desktop, tablet e telefono. Controllare contrasto, tastiera, focus, modalità a movimento ridotto, bersagli tattili, assenza di sovrapposizioni e stati di caricamento, errore, disconnessione e recupero. Usare Emil Design Engineering e Impeccable come supporto al lavoro frontend.
