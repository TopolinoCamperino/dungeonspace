Seguire CONTRIBUTING.md. Una funzionalità per branch codex/. Dopo il commit eseguire pnpm feature:finish, verificare il push e aprire PR in bozza. Evitare push diretti su main e merge senza revisione.

Per GitHub Actions seguire [la guida ai runner](docs/runner.md). Usare solo runs-on: [self-hosted, Windows, X64] e Git Bash. Isolare i job e usare solo dati sintetici per Supabase locale. Se un job resta in coda, segnalare etichette e URL all’amministratore. Evitare fallback hosted, dati persistenti, cancellazioni di rilasci e riduzioni dei controlli. Non registrare macchine personali né condividere token con gli agenti.

Per la BETA leggere BETA.md nella radice e confrontarlo con Git e GitHub. Aggiornare il passaggio di consegne quando cambiano le decisioni, i risultati verificati, gli ostacoli o il prossimo lavoro da svolgere.
