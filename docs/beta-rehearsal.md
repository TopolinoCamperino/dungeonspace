# Collaudo integrato della BETA privata

Questa prova temporanea riunisce in una directory temporanea di sistema le revisioni di accesso (#90), dashboard e tavolo (#98), catalogo e scheda (#102). Le revisioni esatte sono fissate in `scripts/rehearse-beta.mjs`. Occorrono un clone completo con i tre commit, Git, tar, Node 24 o 26 e pnpm 11.25.0.

1. Dalla radice eseguire `node scripts/rehearse-beta.mjs` ed entrare nella nuova cartella indicata in uscita. La copia contiene i sorgenti tracciati. Non copiare file di ambiente o contenuti privati.
2. Eseguire `pnpm install --frozen-lockfile`, installare i browser Playwright, poi avviare `pnpm verify` e `pnpm e2e:extra`.
3. Per la prova con utenti autenticati usare il workflow **Prova BETA integrata** sul branch di collaudo. Il runner avvia un progetto Supabase locale vuoto, esegue le prove SQL e crea account sintetici. Il client viene ricompilato con la chiave pubblicabile locale e servito da Vite Preview. Nessuna pubblicazione esterna.

## Punti da preservare nella revisione congiunta

- Usare il modulo di ingresso guidato, mantenendo la selezione della campagna e il ripristino del tavolo. Mostrare il suggerimento per la prima campagna solo dopo un caricamento riuscito a elenco vuoto.
- Tenere la destinazione di navigazione e il focus sul compendio paginato. Identificare la griglia della mappa tramite il nome accessibile anche quando il logo è visibile.
- Verificare che il personaggio creato e modificato dal giocatore mantenga le quattro scelte dopo il combattimento, con una sola nuova revisione e un solo danno applicato dopo la perdita della conferma. Tenere entrambe le suite di accesso e le prove a tre client.

La prova copre queste revisioni e usa un catalogo sintetico. Dopo la revisione delle PR, trasferire le verifiche di riconnessione e build nel collaudo ordinario, rimuovere la composizione temporanea e ripetere il percorso sulla build effettivamente destinata ai tester. Restano separati la verifica del pacchetto privato dei manuali, il ripristino dei dati e il via libera alla distribuzione.

Nel secondo round la prova ripristina i dati in un database separato e confronta la revisione e il contenuto della scheda, il round e le posizioni di entrambe le pedine. Il confronto delle tabelle e dei PNG resta attivo. Questo controllo non ricostruisce le identità Auth e i privilegi dell’ambiente remoto.
