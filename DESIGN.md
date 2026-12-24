# DungeonSpace · La lanterna

Direzione visiva dell’intera applicazione, scelta dal proprietario il 24 dicembre 2026 fra tre proposte ispirate a Vermis. Sostituisce Il Grimorio Sommerso. Lo schermo è buio e viola, e la luce gialla indica dove agire. Le immagini mostrano l’applicazione con dati di esempio.

## Accesso

![Accesso con viandante e cripta](docs/design/accesso.png)

Il viandante introduce il mondo di gioco. Su schermi larghi il modulo occupa la parte sinistra. Su telefono viene prima dell’illustrazione.

L’illustrazione è una scena viva, disegnata in WebGL da `threshold.tsx` sopra `crypt.jpg`. La luce segue il puntatore o il dito e scopre frasi nascoste, l’acqua si increspa al tocco. Il volto apre gli occhi quando si scrive l’email, li chiude davanti alla password e li riapre se la si mostra. La porta si illumina man mano che i campi sono completi, e cliccarla equivale a inviare il modulo. Un errore fa vacillare la luce. Dopo l’accesso si attraversa la porta.

La scena è soltanto decorativa. Ogni azione resta nel modulo, che funziona anche da tastiera e con un lettore di schermo. Con movimento ridotto la luce resta ferma e si entra subito. Senza WebGL rimane l’illustrazione. Sui dispositivi lenti la risoluzione scende e poi la scena si ferma. `crypt-depth.jpg` contiene profondità, acqua e nebbia nei canali rosso, verde e blu: se cambia l’illustrazione, va rifatta insieme alle coordinate di occhi e porta.

## Campagne

![Campagne come porte ad arco](docs/design/campagne.png)

Ogni campagna è una porta. L’ultima aperta sul dispositivo è grande e illuminata, le altre restano in penombra fino al passaggio del puntatore o al focus. L’arco vuoto accoglie il codice di invito. Usare copertine prive di segreti. Su telefono la porta illuminata occupa tutta la larghezza e le altre si dispongono a coppie.

## Tavolo

![Mappa e strumenti di sessione](docs/design/tavolo.png)

Dare precedenza alla mappa e ridurre cornici e pannelli. Strumenti sotto la mappa, turni e pannello per chat, scheda e diario a destra. Una candela accesa e un alone sulla mappa indicano il turno, insieme al testo «Turno di…». Mantenere i colori originali delle mappe caricate. Rendere distinguibili turno, selezione e controllo della pedina anche senza colore. Su schermi stretti aprire un pannello alla volta conservando il contesto. Mostrare le azioni consentite dal ruolo e solo comandi funzionanti.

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
