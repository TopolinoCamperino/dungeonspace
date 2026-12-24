# DungeonSpace · La lanterna

Direzione visiva dell’intera applicazione, scelta dal proprietario il 24 dicembre 2026 fra tre proposte ispirate a Vermis. Sostituisce Il Grimorio Sommerso. Lo schermo è buio e viola, e la luce gialla indica dove agire. Le immagini mostrano l’applicazione con dati di esempio.

## Accesso

![Sala d’ingresso con la porta e i guardiani](docs/design/accesso.png)

L’ingresso è una sala ottagonale in 3D, costruita da `chamber.ts` senza illustrazioni e resa come un’incisione. Il modulo sta al centro, appeso alla porta. Ogni modalità è una porta diversa: la grata per creare un account, il portone per accedere, la lastra di pietra per il link via email. Cambiare modalità gira la vista. Su telefono si può anche scorrere di lato.

Una luce senza sorgente visibile segue il puntatore o il dito e getta ombre vere. Ogni campo valido accende la ciotola di un guardiano e sfila una sbarra dal portone. I guardiani seguono la luce, si voltano mentre si scrive la password e tornano a guardare se la si mostra. Bussare sopra il modulo equivale a inviarlo. Un errore fa vacillare la luce. Dopo l’accesso la porta si apre e la si attraversa.

La sala è soltanto decorativa. Ogni azione resta nel modulo, che funziona anche da tastiera e con un lettore di schermo. Con movimento ridotto nulla si muove da solo e si entra subito. Senza WebGL o senza scheda grafica rimane `chamber.jpg`, un’immagine della stessa sala: rifarla quando cambia la scena. Sui dispositivi lenti spariscono prima le ombre, poi scende la risoluzione, infine la scena si ferma.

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
