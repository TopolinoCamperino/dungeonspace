# Collaudo integrato della BETA privata

La prova parte dalla navigazione mobile tra scheda e compendio basata sulla #111, che riunisce l’ingresso del Grimorio Sommerso, la dashboard con gli inviti e l’editor. Integra in una cartella temporanea il catalogo e la scheda con gli incantesimi (#105), i permessi di revoca (#108) e il tavolo con ritrasmissione dei danni e azzeramento dell’iniziativa (#109 e #112). Le prove del pacchetto privato sono allineate alla #110. Occorrono un clone completo con le revisioni fissate in `scripts/rehearse-beta.mjs`, Git, tar, Node 24 o 26 e pnpm 11.25.0.

1. Dalla radice eseguire `node scripts/rehearse-beta.mjs` ed entrare nella nuova cartella indicata in uscita. La copia contiene i sorgenti tracciati. Non copiare file di ambiente o contenuti privati.
2. Eseguire `pnpm install --frozen-lockfile`, installare i browser Playwright, poi avviare `pnpm verify` e `pnpm e2e:extra`.
3. Per la prova con utenti autenticati usare il workflow **Prova BETA integrata** sul branch di collaudo. Il runner avvia un progetto Supabase locale vuoto, esegue le prove SQL e crea account sintetici. Il client viene ricompilato con la chiave pubblicabile locale e servito da Vite Preview. Nessuna pubblicazione esterna.

Ogni nuova finestra parte senza sessione, anche al rientro da un secondo dispositivo. Il browser invia il modulo di accesso per uno dei tre account sintetici e apre il link ricevuto nella nuova email su Mailpit. La prova controlla destinatario, ritorno su `/access` e accesso alla dashboard. Il master crea un invito e lo revoca dopo una ricarica. Solo il progetto temporaneo accetta il ritorno sulla porta 5191 e consente invii ravvicinati. La posta resta nel runner. Prima della distribuzione verificare separatamente il recapito del provider ai tester e il ritorno sul dominio privato.

## Prova in partita con il pacchetto privato

Nella copia temporanea, dopo aver installato le dipendenze e Chromium, eseguire `node scripts/test-private-party.mjs "<directory di staging>"`. Indicare il percorso assoluto esterno al repository prodotto da `pnpm catalog:stage`. Il programma verifica il pacchetto contro il manifesto fissato prima di attivarlo nel database in memoria. Usare `node scripts/test-private-party.mjs --synthetic` per ripetere lo stesso scenario con sette voci inventate, come in CI. Lasciare libera la porta locale 5192.

Il pacchetto previsto comprende 865 voci con campi selezionati. Le 360 voci XPHB sono disponibili ai giocatori. Il master vede anche XMM e XDMG. Il test simula la trascrizione di CA e PF di un avversario e la preparazione di una nota privata su un oggetto. Entrambi i giocatori scelgono le origini e apprendono un incantesimo.

Al secondo round il programma chiude PGlite e ricarica una copia in memoria. Ripete la richiesta di danno e confronta stato del tavolo, revisioni delle schede, catalogo e permessi. Chromium mostra la build compilata in tre contesti successivi con identità simulate. Le letture di compendio, tavolo e schede passano attraverso le funzioni PostgreSQL del progetto. Infine il ritiro locale delle fonti deve bloccare nuovi import e conservare le scelte precedenti e la provenienza della sessione conclusa.

Il percorso con Auth e PostgREST rimane una prova separata su Supabase locale con dati sintetici. Nessun pacchetto privato viene caricato in CI.

## Punti da preservare nella revisione congiunta

- Usare il modulo di ingresso guidato, mantenendo la selezione della campagna e il ripristino del tavolo. Mostrare il suggerimento per la prima campagna solo dopo un caricamento riuscito a elenco vuoto.
- Tenere la destinazione di navigazione e il focus sul compendio paginato. Identificare la griglia della mappa tramite il nome accessibile anche quando il logo è visibile.
- Dopo la perdita della conferma, ripetere la richiesta con la vecchia versione del tavolo e attendere il rifiuto. Ricaricare la pagina del master e applicare di nuovo lo stesso danno dalla scheda della pedina. Verificare che il personaggio mantenga le quattro origini e il registro degli incantesimi, con una sola nuova revisione e un solo danno applicato.

La prova copre queste revisioni e usa un catalogo sintetico. Dopo la revisione delle PR, trasferire le verifiche di riconnessione e build nel collaudo ordinario, rimuovere la composizione temporanea e ripetere il percorso sulla build effettivamente destinata ai tester. Restano separati la verifica del pacchetto privato dei manuali, il ripristino dei dati e il via libera alla distribuzione.

Nel secondo round la prova ripristina i dati in un database separato e confronta la revisione e il contenuto della scheda, il round e le posizioni di entrambe le pedine. Il confronto delle tabelle e dei PNG resta attivo. Questo controllo non ricostruisce le identità Auth e i privilegi dell’ambiente remoto.

Prima del trasferimento di proprietà, il giocatore crea una scheda a 360 × 800, consulta il compendio, salva, apprende un incantesimo e ricarica. Confrontare le due revisioni, la classe e le note manuali. Il secondo giocatore non deve vedere la scheda né lo storico. Le richieste di modifica e di riassegnazione devono restituire HTTP 403 e lasciare intatte entrambe le revisioni.
