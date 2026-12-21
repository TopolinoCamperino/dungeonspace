# Manuali su R2 nella preview

Solo la variante R2 usa il bucket privato `dungeonspace-preview` (WEUR). Pages ospita indice e applicazione. Il Worker serve solo gli hash della build, con GET dopo verifica della sessione Supabase. HEAD verifica la presenza degli oggetti senza restituire testo. I file già verificati restano nella cache IndexedDB condivisa del browser anche dopo il logout. Non usare questo percorso per dati delle campagne.

## Procedura manuale

Dalla radice pulita della versione da pubblicare esportare le due variabili pubbliche VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY della preview. Usare Wrangler 4.59.1 autenticato nell’account del progetto. In Bash indicare in WRANGLER_JS il percorso assoluto di `wrangler/bin/wrangler.js` nell’installazione npm.

```bash
pnpm build:preview
pnpm catalog:r2
node scripts/upload-preview-books.mjs "$WRANGLER_JS"
SHA=$(git rev-parse HEAD)
(cd deploy/preview && node "$WRANGLER_JS" pages deploy ../../dist --project-name=dungeonspace --branch=preview --commit-hash="$SHA")
```

Fermarsi a qualsiasi errore e controllare prima del deploy che la preview non sia cambiata. Il secondo comando confronta ogni dettaglio con la revisione GitHub verificata e prepara i pacchetti in `.local/books` fuori da Pages. Il terzo carica solo quelli indicizzati e ricontrolla ogni hash remoto. Non eliminare file di build precedenti usati da anteprime ancora attive.

Per la prova locale usare una build distinta con URL https://ds-test.supabase.co e chiave sb_publishable_synthetic_preview_test. Dopo i primi due comandi eseguire `node scripts/test-preview-catalog.mjs`. Chromium usa sessione sintetica e pacchetti locali. Online controllare HEAD, rifiuto di GET anonimo e lettura con sessione valida. Per ripristinare il lettore GitHub rieseguire la build di anteprima standard e pubblicarla dalla radice senza configurazione R2. Il workflow statico esistente non pubblica la variante R2.
