# Lavoro su DungeonSpace

Per GitHub Actions seguire [la guida ai runner](docs/runner.md). Usare solo `runs-on: ubuntu-latest` standard di GitHub e Bash. Isolare i job e usare solo dati sintetici per Supabase locale. Se un job resta in coda, segnalare etichetta e URL all’amministratore. Evitare runner a pagamento o autogestiti, dati persistenti, cancellazioni di rilasci e riduzioni dei controlli. Non registrare macchine personali né condividere token con gli agenti.

Prima di aprire un branch, aggiornare i riferimenti Git e controllare PR aperte, basi, dipendenze, file condivisi e CI. Dare precedenza a revisioni, correzioni e integrazioni già avviate. Durante il consolidamento consultare [il piano delle PR](docs/consolidamento-pr.md) e verificarlo su GitHub.

- Riunire le modifiche correlate a un unico obiettivo verificabile con test e documentazione. Partire da `origin/main`, salvo dipendenza dichiarata.
- Puntare a 4–6 PR aperte complessive, bozze incluse. Oltre sei, privilegiare il completamento. Motivare eccezioni e catene, che non devono superare tre PR per i nuovi lavori.
- Verificare lo SHA remoto e aggiornare la PR esistente se presente. Ogni collaboratore può integrare la propria PR dopo aver verificato il diff e la CI verde sull’ultimo commit e sulla base corrente.
- Il merge in main avvia il [rilascio automatico](docs/beta.md), migrazioni comprese. Integrare solo ciò che può andare online subito.
- Niente force push. Non chiudere PR, eliminare branch o avviare rilasci a mano senza autorizzazione. Prima della pulizia verificare PR dipendenti, commit esclusivi e worktree attivi.

Seguire CONTRIBUTING.md. Una funzionalità per branch codex/. Dopo il commit eseguire pnpm feature:finish, verificare il push e aprire PR in bozza. Evitare push diretti su main.

Per le decisioni di prodotto leggere [BETA.md](BETA.md) e aggiornarlo quando cambiano requisiti, collaudi o condizioni di rilascio.
