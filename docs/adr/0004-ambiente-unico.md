# ADR 0004 · Un solo ambiente online

23 dicembre 2026 · Decisione adottata · [DS-28](https://github.com/TopolinoCamperino/dungeonspace/issues/33)

## Contesto

Il progetto è a uso personale del gruppo. Anteprima e produzione condividevano già il database Supabase e il bucket R2, ma avevano compendi, schede e procedure di rilascio diversi. L’anteprima non proteggeva i dati e raddoppiava il lavoro.

## Decisione

- La produzione pubblica la stessa build dell’anteprima, `pnpm build:release`. Il punto di partenza è la revisione `58a60eb` della #142, online in anteprima dal 23 dicembre.
- Ogni utente registrato legge tutti i 12 volumi, senza distinzione tra master e giocatore. La registrazione resta libera per il lavoro dei collaboratori. Da rivedere insieme ai diritti sui manuali prima di allargare l’accesso.
- Pages Free serve i file statici. Un Worker in `/catalog-data/*` legge il bucket privato dopo aver verificato la sessione Supabase. Le richieste al Worker consumano la quota gratuita. Se si esaurisce, sospendere i rilasci e mantenere il piano Free.
- Lo stesso Worker serve in `/campaign-maps/*` le [mappe dei master](../manuali.md#mappe-dei-master). Qui i permessi li decide il database, campagna per campagna.
- Ogni integrazione in main pubblica il sito dopo la CI verde, senza approvazione. Il gruppo prova le funzionalità online, perché i dati attuali sono di prova. Prima delle sessioni reali tornare all’avvio manuale togliendo `push` da beta.yml. Per provare prima del merge, ogni PR riceve un link temporaneo sugli stessi dati, rimosso alla chiusura. Questa scelta sostituisce il criterio di staging separato di DS-28.

## Conseguenze

- Il flusso per persone e agenti è in [Come si lavora](../flusso.md).
- I link di prova possono modificare i dati ufficiali. Accettato finché i dati sono di prova.
- Rimossi i workflow, gli script e le guide dell’anteprima. Il suo vecchio indirizzo reindirizza alla produzione.
- **Conservare il bucket `dungeonspace-preview`.** Nonostante il nome contiene i manuali usati dalla produzione e le copie cifrate del database. `deploy/preview/wrangler.toml` lo collega al sito.
- `preview-artifacts.mjs`, `preview-upload.mjs` e `preview-r2.mjs` mantengono il nome storico e fanno parte del rilascio.

## Ritorno alla versione precedente

Ripristinare il deployment precedente da Pages. Il database mantiene la migrazione `20261222010000_ability_scores.sql`. Con il vecchio client i giocatori non potrebbero creare nuove schede, quindi preferire una correzione in avanti.
