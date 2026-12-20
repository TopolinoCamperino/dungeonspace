# Lavoro su DungeonSpace

Prima di aprire un branch, aggiornare i riferimenti Git e controllare PR aperte, basi, dipendenze, file condivisi e CI. Dare precedenza a revisioni, correzioni e integrazioni già avviate. Durante il consolidamento consultare [il piano delle PR](docs/consolidamento-pr.md) e verificarlo su GitHub.

- Riunire le modifiche correlate a un unico obiettivo verificabile con test e documentazione. Partire da `origin/main`, salvo dipendenza dichiarata.
- Puntare a 4–6 PR aperte complessive, bozze incluse. Oltre sei, privilegiare il completamento. Motivare eccezioni e catene, che non devono superare tre PR per i nuovi lavori.
- Verificare lo SHA remoto e aggiornare la PR esistente se presente. Prima del merge servono CI verde sull’ultima revisione e revisione favorevole del secondo collaboratore.
- Niente force push. Non chiudere PR, eliminare branch, integrare o rilasciare senza autorizzazione. Prima della pulizia verificare PR dipendenti, commit esclusivi e worktree attivi.

Seguire CONTRIBUTING.md. Una funzionalità per branch codex/. Dopo il commit eseguire pnpm feature:finish, verificare il push e aprire PR in bozza. Evitare push diretti su main e merge senza revisione.
