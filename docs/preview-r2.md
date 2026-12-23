# Manuali su R2

Produzione e anteprima usano la stessa build, creata da `pnpm build:release`. Per pubblicare in produzione seguire la [procedura di rilascio](beta.md). I passaggi sull’alias di anteprima valgono fino alla sua [dismissione](adr/0004-ambiente-unico.md).

Le configurazioni Pages di preview e produzione condividono il bucket privato `dungeonspace-preview` (WEUR). Pages ospita indice e applicazione. Il Worker serve solo gli hash della build, con GET dopo verifica della sessione Supabase. HEAD verifica la presenza degli oggetti senza restituire testo. I file già verificati restano nella cache IndexedDB condivisa del browser anche dopo il logout. Non usare questo percorso per dati delle campagne.

## Compilazione e prova privata

Se GitHub non restituisce l’indice completo, il runner legge i sottoalberi della stessa revisione in ordine e verifica ogni SHA prima di salvare l’indice. Usare Node 24, pnpm 11.25.0, Chromium e circa 7 GB liberi. `pnpm build:preview` crea l’indice di base in `.local` e include automaticamente `catalog:r2`. Solo l’indice completo arriva in dist. I pacchetti restano fuori da Pages. In Bash eseguire il collaudo con configurazione sintetica.

```bash
pnpm install --frozen-lockfile
pnpm exec playwright install chromium --only-shell
VITE_SUPABASE_URL=https://ds-test.supabase.co VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_synthetic_preview_test pnpm test:preview
```

Il test e la pubblicazione verificano con lo stesso codice le rotte, il Worker, l’indice, gli hash dei pacchetti e degli archivi e gli intervalli delle singole risorse. Un errore interrompe il processo prima degli upload. Controllare 12 volumi, 4.849 voci, 30 pacchetti e 4.484 risorse. Aggiornare le attese in packages/domain/preview-index.ts solo dopo revisione delle fonti. La CI delle PR esegue la prova senza segreti di rilascio.

## Pubblicazione autorizzata

1. Integrare prima il workflow R2 su main. Verificare diff, CI, branch e compatibilità SQL. La migrazione 20261222010000 blocca la creazione dai vecchi client. Tenere il database condiviso alla versione precedente finché tutti i client attivi inviano la distribuzione, oppure isolare Supabase. Il deploy Pages non applica SQL.
2. Controllare branch e SHA completo prima del dispatch. L’ambiente GitHub `preview` è riservato a main e non richiede una seconda approvazione. Verificare che il titolo dell’esecuzione riporti la revisione scelta. Il runner accede a Supabase Auth con i secret `PREVIEW_TEST_EMAIL` e `PREVIEW_TEST_PASSWORD` solo dopo la build, maschera il JWT temporaneo e lo passa al collaudo. Il logout con `scope=local` chiude solo quella sessione anche in caso di errore. Il token di accesso può restare valido fino alla scadenza.
3. Dal checkout pulito e pubblicato eseguire `pnpm deploy:preview --check` per controllare Git e il workflow senza contattare Cloudflare. La prova non verifica credenziali, approvazioni o stato di Supabase. Per avviare una pubblicazione autorizzata eseguire **`pnpm deploy:preview`** con GitHub CLI autenticata. Verificare la conclusione di Anteprima Pages in Actions. Il comando locale richiede che il workflow coincida con main. Anche un dispatch manuale da main con branch e sha passa per lo stesso gruppo di concorrenza. Il runner verifica lo SHA autorizzato prima del checkout, esegue il collaudo sintetico e ricompila con configurazione pubblica reale.
4. Il runner usa Wrangler 4.59.1. Se pacchetti e indice dei media sono già presenti, rilegge tramite la preview autenticata i 30 pacchetti e ogni intervallo distinto, con al massimo tre richieste contemporanee. Verifica gli hash delle risorse e ricostruisce i 52 archivi per confrontarne gli hash, senza scrivere su R2. Un errore interrompe il deploy. Per contenuti nuovi seguire la [verifica dei permessi](preview.md). Prima del login il workflow usa Wrangler con `PREVIEW_R2_API_TOKEN` se presente, altrimenti con `CLOUDFLARE_API_TOKEN`, rilegge gli oggetti e carica quelli assenti. Il deploy Pages accetta soltanto l’hash del catalogo verificato dal passaggio R2. Non elimina quelli precedenti. Usa lo stesso modulo del workflow per leggere fino a quattro pagine da 25 deployment. Registra gli ID di preview e produzione prima della compilazione, li ricontrolla prima degli upload, verifica un deployment isolato e ricontrolla gli alias prima di pubblicare su preview. Per ciascun deploy accetta solo un nuovo ID, anche se esiste già una pubblicazione dello stesso SHA. Confronta manifest, HTML, JavaScript e indice, verifica HEAD dei pacchetti, rifiuto anonimo e lettura autenticata e ricontrolla produzione.
5. Con un profilo senza cache e un account di prova verificare sull’alias 65 background, Dagger, Backlash e un dettaglio. Evitare salvataggi su Supabase condiviso. Se fallisce un controllo fermarsi e confrontare gli ID con il log. Per il ripristino autorizzare la revisione R2 compatibile su un branch verificato e ripetere la procedura. Evitare pubblicazioni statiche e comandi diretti sull’alias.

## Raccolta

Ai tre manuali 2024 si aggiungono Arcana Unleashed, Ravenloft The Horrors Within, Eberron Forge of the Artificer, Heroes of Faerûn, Adventures in Faerûn, Deadfall, Dragon Delves (dieci avventure), Eve of Ruin e Rime of the Frostmaiden. Le schede ereditate incorporano solo i dati delle varianti richieste. I dati tecnici di Foundry sono esclusi. Le 4.484 risorse comprendono illustrazioni, mappe, miniature, segnalini, copertine e PDF. Il Worker usa intervalli di byte dei pacchetti R2 e consente solo percorsi indicizzati. Non abilitare la scrittura dal browser.
