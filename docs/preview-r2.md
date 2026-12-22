# Manuali su R2 nella preview

Le configurazioni Pages di preview e produzione condividono il bucket privato `dungeonspace-preview` (WEUR). Pages ospita indice e applicazione. Il Worker serve solo gli hash della build, con GET dopo verifica della sessione Supabase. HEAD verifica la presenza degli oggetti senza restituire testo. I file già verificati restano nella cache IndexedDB condivisa del browser anche dopo il logout. Non usare questo percorso per dati delle campagne.

## Procedura manuale

Dalla radice pulita della versione da pubblicare esportare le due variabili pubbliche VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY della preview. Preferire il [workflow di preview](preview.md). Per le operazioni manuali usare Wrangler 4.59.1 con CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN configurati per la sola operazione autorizzata. Se il token Pages dispone anche del permesso di scrittura R2, usarlo per entrambi i passaggi. In Bash indicare in WRANGLER_JS il percorso assoluto di `wrangler/bin/wrangler.js` nell’installazione npm.

```bash
pnpm build:preview
pnpm catalog:r2
node scripts/upload-media.mjs "$WRANGLER_JS"
node scripts/upload-preview-books.mjs "$WRANGLER_JS"
SHA=$(git rev-parse HEAD)
(cd deploy/preview && node "$WRANGLER_JS" pages deploy ../../dist --project-name=dungeonspace --branch=preview --commit-hash="$SHA")
```

Fermarsi a qualsiasi errore e controllare prima del deploy che la preview non sia cambiata. Il secondo comando scarica le risorse delle revisioni fissate, incluse le carte richiamate esplicitamente da XDMG. Riservare circa 7 GB locali. Confronta ogni dettaglio con la revisione GitHub verificata e prepara i pacchetti in `.local/books` fuori da Pages. I due comandi di caricamento pubblicano solo quelli indicizzati e ricontrollano ogni hash remoto. Non eliminare file di build precedenti usati da anteprime ancora attive.

Per la prova locale usare una build distinta con URL https://ds-test.supabase.co e chiave sb_publishable_synthetic_preview_test. Dopo i primi due comandi eseguire `node scripts/test-preview-catalog.mjs`. Chromium usa sessione sintetica e pacchetti locali. Online controllare HEAD, rifiuto di GET anonimo e lettura con sessione valida. Per ripristinare il lettore GitHub rieseguire la build di anteprima standard e pubblicarla dalla radice senza configurazione R2. Il workflow statico esistente non pubblica la variante R2. Per preparare la variante di produzione, esportare VITE_LIBRARY=r2 e usare pnpm build seguito da node scripts/build-catalog.mjs al posto di pnpm build:preview. Il rilascio in produzione rimane separato e richiede autorizzazione.

## Raccolta

Ai tre manuali 2024 si aggiungono Arcana Unleashed, Ravenloft The Horrors Within, Eberron Forge of the Artificer, Heroes of Faerûn, Adventures in Faerûn, Deadfall, Dragon Delves (dieci avventure), Eve of Ruin e Rime of the Frostmaiden. Le schede ereditate incorporano solo i dati delle varianti richieste. I dati tecnici di Foundry sono esclusi. Le 4.484 risorse comprendono illustrazioni, mappe, miniature, segnalini, copertine e PDF. Il Worker usa intervalli di byte dei pacchetti R2 e consente solo percorsi indicizzati. Non abilitare la scrittura dal browser.
