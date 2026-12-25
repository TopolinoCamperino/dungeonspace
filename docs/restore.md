# Prova di recupero isolata

La CI esegue scripts/test-restore.sh nel container locale dopo la sessione sintetica. Esporta public e ds_private con pg_dump e salva il PNG di prova a parte. Ripristina i dati applicativi elencati nello script in un secondo database effimero e confronta gli hash delle righe ordinate e i byte del PNG. Una differenza interrompe la CI. Il runner registra i secondi trascorsi senza pubblicare copie degli archivi.

Lo stesso test trasferisce direttamente fra i due database le tabelle sintetiche auth.users e auth.identities. Confronta gli hash e richiede tre identità email confermate associate alla campagna. Le sessioni non vengono copiate. Il rientro con password usa lo stack locale originale.

Con `node scripts/test-private-party.mjs --synthetic` si salva separatamente una copia PGlite completa, si revoca un membro e si ricarica la copia in memoria. Si confrontano entrambi i PNG, le voci private, i diritti sui manuali nelle due campagne, lo stato del secondo round e il danno ritrasmesso. Le identità in PGlite sono simulate. Queste prove non ricostruiscono il servizio Auth o Storage remoto e non pubblicano il client precedente su Pages. Le copie di produzione richiedono una destinazione privata separata, un criterio di conservazione e una prova completa di riassociazione delle identità. Il test locale non dimostra ancora una perdita massima di 24 ore o un ripristino completo in quattro ore.

Per il ritorno al client precedente vedere [Beta](beta.md). Conservare il database con le modifiche additive e verificare accesso, lettura dello stato e revoca prima di riaprire gli inviti.

## Aprire una copia del rilascio

Scaricare l’oggetto indicato nel log del rilascio con `wrangler r2 object get`, impostare SUPABASE_DB_PASSWORD con la password usata quel giorno e decifrare su un computer privato.

```bash
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass env:SUPABASE_DB_PASSWORD -in backup.tgz.enc -out backup.tgz
```

L’archivio contiene `schema.sql` e `data.sql`, compresi i dati degli account. Provare il ripristino su un progetto separato. Non copiare questi file nel repository o negli artefatti di Actions.

## Copia precedente all’azzeramento del 25 dicembre 2026

La migrazione `20261225190000_reset_players.sql` ha eliminato campagne e personaggi di tutti gli utenti, conservando account e compendio. I dati precedenti sono solo nella copia salvata da quel rilascio. Dopo averla ripristinata altrove non applicare di nuovo questa migrazione, che li cancellerebbe.
