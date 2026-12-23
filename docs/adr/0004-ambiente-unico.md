# ADR 0004 · Un solo ambiente online

23 dicembre 2026 · Decisione adottata · [DS-28](https://github.com/TopolinoCamperino/dungeonspace/issues/33)

## Contesto

Il progetto è a uso personale del gruppo. Anteprima e produzione condividevano già il database Supabase e il bucket R2, ma avevano compendi, schede e procedure di rilascio diversi. L’anteprima non proteggeva i dati e raddoppiava il lavoro.

## Decisione

- La produzione pubblica la stessa build dell’anteprima, `pnpm build:release`. Il punto di partenza è la revisione `58a60eb` della #142, online in anteprima dal 23 dicembre.
- Ogni utente registrato legge tutti i 12 volumi, senza distinzione tra master e giocatore. La registrazione resta libera per il lavoro dei collaboratori. Da rivedere insieme ai diritti sui manuali prima di allargare l’accesso.
- Pages Free serve i file statici. Un Worker in `/catalog-data/*` legge il bucket privato dopo aver verificato la sessione Supabase. Le richieste al Worker consumano la quota gratuita. Se si esaurisce, sospendere i rilasci e mantenere il piano Free.
- Il rilascio resta manuale, da main, con CI verde e approvazione. Le prove si fanno in locale e in CI. Questa scelta sostituisce il criterio di staging separato di DS-28.

## Passaggi

1. Integrare la #142 e questo intervento, senza rilasciare.
2. Avviare e verificare il [rilascio](../beta.md), che salva una copia cifrata del database prima delle migrazioni e reindirizza il vecchio indirizzo di anteprima alla produzione.
3. Con una modifica successiva rimuovere i workflow Anteprima Pages e Verifica accesso R2 preview, i relativi script e i secret inutilizzati. Mantenere gli script condivisi con il rilascio, tra cui `preview-artifacts.mjs`, `preview-upload.mjs` e `preview-r2.mjs`.
4. **Conservare il bucket `dungeonspace-preview`.** Nonostante il nome contiene i manuali usati dalla produzione. Conservare anche `deploy/preview/wrangler.toml`, che lo collega al sito.

## Ritorno alla versione precedente

Ripristinare il deployment precedente da Pages. Il database mantiene la migrazione `20261222010000_ability_scores.sql`. Con il vecchio client i giocatori non potrebbero creare nuove schede, quindi preferire una correzione in avanti.
