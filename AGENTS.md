# Lavoro su DungeonSpace

**Leggere prima [Come si lavora](docs/flusso.md).** È il riferimento unico per persone e agenti:

1. Branch `codex/` da `origin/main` aggiornato, poi PR in bozza.
2. Ogni PR riceve in un commento un link di prova, aggiornato a ogni push. Provare e correggere lì, prima del merge.
3. Il merge in main **pubblica da solo il sito ufficiale**, migrazioni comprese. Integrare solo con CI verde e solo ciò che può andare online subito.
4. Link e sito condividono database e manuali. Non esiste più un ambiente di anteprima: non ricrearlo e non cancellare il bucket `dungeonspace-preview`.

Per GitHub Actions seguire [la guida ai runner](docs/runner.md). Usare solo `runs-on: ubuntu-latest` standard di GitHub e Bash. Isolare i job e usare solo dati sintetici per Supabase locale. Se un job resta in coda, segnalare etichetta e URL all’amministratore. Evitare runner a pagamento o autogestiti, dati persistenti, cancellazioni di rilasci e riduzioni dei controlli. Non registrare macchine personali né condividere token con gli agenti.

Prima di aprire un branch, aggiornare i riferimenti Git e controllare PR aperte, basi, dipendenze, file condivisi e CI. Dare precedenza a revisioni, correzioni e integrazioni già avviate. Per le PR precedenti alla #133 consultare [il piano storico](docs/consolidamento-pr.md) e verificarlo su GitHub.

- Riunire le modifiche correlate a un unico obiettivo verificabile con test e documentazione. Partire da `origin/main`, salvo dipendenza dichiarata.
- Puntare a 4–6 PR aperte complessive, bozze incluse. Oltre sei, privilegiare il completamento. Motivare eccezioni e catene, che non devono superare tre PR per i nuovi lavori.
- Verificare lo SHA remoto e aggiornare la PR esistente se presente. Ogni collaboratore può integrare la propria PR dopo aver verificato il diff e la CI verde sull’ultimo commit e sulla base corrente.
- Niente force push. Non chiudere PR, eliminare branch o avviare rilasci a mano senza autorizzazione. Prima della pulizia verificare PR dipendenti, commit esclusivi e worktree attivi.

Seguire CONTRIBUTING.md. Una funzionalità per branch codex/. Dopo il commit eseguire `pnpm feature:finish`, o `bash scripts/cloud.sh feature:finish` [in una sessione cloud](CONTRIBUTING.md#agenti-in-cloud), verificare il push e aprire PR in bozza. Evitare push diretti su main.

Per le decisioni di prodotto leggere [BETA.md](BETA.md) e aggiornarlo quando cambiano requisiti, collaudi o condizioni di rilascio.
