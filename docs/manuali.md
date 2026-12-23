# Manuali su R2

`pnpm build:release` crea la build del [sito unico](adr/0004-ambiente-unico.md). Per pubblicarla seguire la [procedura di rilascio](beta.md).

I manuali stanno nel bucket privato `dungeonspace-preview` (WEUR). Il nome è storico: conservare il bucket. Pages ospita indice e applicazione. Il Worker serve solo gli hash della build, con GET dopo verifica della sessione Supabase. HEAD verifica la presenza degli oggetti senza restituire testo. I file già verificati restano nella cache IndexedDB condivisa del browser anche dopo il logout. Non usare questo percorso per dati delle campagne.

## Compilazione e prova privata

Se GitHub non restituisce l’indice completo, il runner legge i sottoalberi della stessa revisione in ordine e verifica ogni SHA prima di salvare l’indice. Usare Node 24, pnpm 11.25.0, Chromium e circa 7 GB liberi. `pnpm build:release` crea l’indice di base in `.local` e include automaticamente `catalog:r2`. Solo l’indice completo arriva in dist. I pacchetti restano fuori da Pages. In Bash eseguire il collaudo con configurazione sintetica.

```bash
pnpm install --frozen-lockfile
pnpm exec playwright install chromium --only-shell
VITE_SUPABASE_URL=https://ds-test.supabase.co VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_synthetic_preview_test pnpm test:library
```

Il test e la pubblicazione verificano con lo stesso codice le rotte, il Worker, l’indice, gli hash dei pacchetti e degli archivi e gli intervalli delle singole risorse. Un errore interrompe il processo prima degli upload. Controllare 12 volumi, 4.849 voci, 30 pacchetti e 4.484 risorse. Aggiornare le attese in packages/domain/preview-index.ts solo dopo revisione delle fonti. La CI delle PR esegue la prova senza segreti di rilascio.

## Raccolta

Ai tre manuali 2024 si aggiungono Arcana Unleashed, Ravenloft The Horrors Within, Eberron Forge of the Artificer, Heroes of Faerûn, Adventures in Faerûn, Deadfall, Dragon Delves (dieci avventure), Eve of Ruin e Rime of the Frostmaiden. Le schede ereditate incorporano solo i dati delle varianti richieste. I dati tecnici di Foundry sono esclusi. Le 4.484 risorse comprendono illustrazioni, mappe, miniature, segnalini, copertine e PDF. Il Worker usa intervalli di byte dei pacchetti R2 e consente solo percorsi indicizzati. Non abilitare la scrittura dal browser.
