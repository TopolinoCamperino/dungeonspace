# Manuali su R2

`pnpm build:release` crea la build del [sito unico](adr/0004-ambiente-unico.md). Per pubblicarla seguire la [procedura di rilascio](beta.md).

I manuali stanno nel bucket privato `dungeonspace-preview` (WEUR). Il nome è storico: conservare il bucket. Pages ospita indice e applicazione. Il Worker serve solo gli hash della build, con GET dopo verifica della sessione Supabase. HEAD verifica la presenza degli oggetti senza restituire testo. I file già verificati restano nella cache IndexedDB condivisa del browser anche dopo il logout. Non usare questo percorso per dati delle campagne: le mappe dei master hanno [il loro](#mappe-dei-master).

## Da dove arrivano

Il bucket è l’unica fonte di controlli e rilasci. Oltre a pacchetti e archivi contiene `source/HASH.json`: i testi originali e l’indice delle immagini. `scripts/library-source.json` fissa le revisioni di 5etools e l’hash di questa copia.

- `node scripts/library-fetch.mjs` la legge dal bucket. Nei workflow gira prima di installare le dipendenze, l’unico momento in cui il token è presente. Il repository è pubblico: non passare i manuali attraverso artefatti o cache di Actions.
- `pnpm catalog:source` è il primo passo di `build:release`. Con la copia corretta non fa nulla. Senza, per esempio in locale, in una PR da fork o prima del primo caricamento, la ricrea da 5etools scaricando circa 2 GB e si ferma se l’hash non coincide.
- Il rilascio carica nel bucket la copia assente, per ultima.

Per aggiornare i manuali cambiare le revisioni in `scripts/library-source.json` e gli hash in `beta-books.mjs`, `beta-entries.json` e `beta-fluff.json`, eseguire `node scripts/library-source.mjs --update` e aprire una PR. Solo le prove di quella PR e il suo rilascio leggono da 5etools.

## Compilazione e prova privata

Per ricreare la copia, se GitHub non restituisce l’indice completo il runner legge i sottoalberi della stessa revisione in ordine e verifica ogni SHA. Servono circa 7 GB liberi. Usare Node 24, pnpm 11.25.0 e Chromium. `pnpm build:release` crea l’indice di base in `.local` e include automaticamente `catalog:r2`. Solo l’indice completo arriva in dist. I pacchetti restano fuori da Pages. In Bash eseguire il collaudo con configurazione sintetica.

```bash
pnpm install --frozen-lockfile
pnpm exec playwright install chromium --only-shell
VITE_SUPABASE_URL=https://ds-test.supabase.co VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_synthetic_preview_test pnpm test:library
```

Il test e la pubblicazione verificano con lo stesso codice le rotte, il Worker, l’indice, gli hash dei pacchetti e degli archivi e gli intervalli delle singole risorse. Un errore interrompe il processo prima degli upload. Controllare 12 volumi, 4.849 voci, 30 pacchetti e 4.484 risorse. Aggiornare le attese in packages/domain/preview-index.ts solo dopo revisione delle fonti. La CI delle PR esegue la prova senza segreti di rilascio.

## Indice delle mappe

`scripts/library-maps.mjs` ricava dai testi l’elenco delle mappe e lo scrive in `catalog.json`: titolo, capitolo, versione giocatori, miniatura e griglia. Il rilascio si ferma se non trova 249 mappe e 235 versioni giocatori. Aggiornare le attese in `scripts/preview-r2.mjs` dopo la revisione delle fonti. Il database conserva solo i percorsi delle mappe preparate. Quando si aggiunge un volume, inserirlo anche in `packages/domain/manuals.ts`, da cui la creazione della campagna prende la scelta.

## Mappe dei master

Le mappe caricate stanno nello stesso bucket, in `campaign/CARTELLA/MAPPA/` con le parti `dm`, `player` e `thumb`. La cartella è l’account che le ha caricate, o la campagna per quelle caricate prima del gennaio 2027. I riquadri di ogni mappa, anche dei manuali, stanno in `campaign/MAPPA/tiles`. Il Worker serve le parti da `/campaign-maps/CARTELLA/MAPPA/PARTE`, con la campagna al posto della cartella per i riquadri, e a ogni richiesta chiede al database `campaign_map_access` con la sessione dell’utente. Scrive solo chi ha caricato la mappa, leggono anche i master delle campagne in cui la usa. Un giocatore riceve sempre 404 e vede solo ciò che il master condivide.

1. `add_campaign_map` crea la riga e annuncia i file attesi. Da quel momento il bucket accetta `dm`, `player` e `thumb`, solo immagini, massimo 8 MiB l’una.
2. `finish_campaign_map` rende visibile la mappa e chiude la scrittura. `tiles` resta riscrivibile, fino a 16 MiB, anche per le mappe dei manuali.
3. Eliminare una mappa lascia gli indirizzi in `ds_private.discarded_maps`. Il sito chiama `POST /campaign-maps/clean`, che cancella i file e li segna come puliti. Se la chiamata fallisce si ripete alla prossima apertura di **Mappe › Le tue**.

Limiti: 200 mappe per account e 100 caricamenti al giorno per utente. Le mappe salvate prima nel database restano utilizzabili. La copia cifrata del database non comprende le immagini del bucket.

## Raccolta

Ai tre manuali 2024 si aggiungono Arcana Unleashed, Ravenloft The Horrors Within, Eberron Forge of the Artificer, Heroes of Faerûn, Adventures in Faerûn, Deadfall, Dragon Delves (dieci avventure), Eve of Ruin e Rime of the Frostmaiden. Le schede ereditate incorporano solo i dati delle varianti richieste. I dati tecnici di Foundry sono esclusi. Le 4.484 risorse comprendono illustrazioni, mappe, miniature, segnalini, copertine e PDF. Il Worker usa intervalli di byte dei pacchetti R2 e consente solo percorsi indicizzati. Non abilitare la scrittura dal browser.
