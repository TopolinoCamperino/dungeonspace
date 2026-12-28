# Runner di GitHub Actions

Usare `runs-on: ubuntu-latest` e Bash in tutti i workflow. Ogni job riceve una macchina Linux temporanea. Nel repository pubblico i [runner standard di GitHub](https://docs.github.com/en/billing/concepts/product-billing/github-actions) hanno minuti gratuiti. Evitare runner maggiorati e macchine autogestite.

## Controlli

- **Verifica** esegue i passaggi di `pnpm verify` e la partita sintetica. Le prove E2E girano in job paralleli, due per ciascuno di Chromium, Firefox e WebKit: ogni prova parte una volta per browser. Se una metà diventa molto più lunga dell’altra, correggere `PWTEST_SHARD_WEIGHTS`. Una PR occupa circa 10 job e il piano gratuito ne esegue [20 insieme](https://docs.github.com/en/actions/reference/limits): non aumentare le parti senza rifare il conto. Questi job usano l’immagine ufficiale di Playwright, che contiene già browser e librerie: aggiornarne la versione insieme a `@playwright/test`. Negli altri job Chromium usa le librerie del runner e resta nella cache di Actions. Evitare `--with-deps`: il server dei pacchetti Ubuntu può bloccarsi. Con un prefisso npm locale aggiungere la sottocartella `bin` al PATH.
- Verifica e Supabase locale partono sulle PR e su main. Un branch senza PR non viene controllato: aprire una bozza.
- **Supabase locale** richiede Docker Linux, psql e xxd. Usare un progetto distinto per esecuzione e tentativo, Mailpit locale e soli dati sintetici. Mantenere le prove di ripristino e la pulizia con `supabase stop --no-backup` anche in caso di errore.
- **Link di prova** pubblica la versione della PR e ne scrive l’indirizzo in un commento. Il job `library` di Verifica prova i manuali con dati sintetici.
- Controllare tutti i job sull’ultimo commit della PR. **Mappe sintetiche** parte manualmente o quando la PR cambia il benchmark o il relativo workflow.
- Se un job resta in coda, controllare evento, concorrenza e [stato di Actions](https://www.githubstatus.com/). Segnalare all’amministratore URL del job, SHA ed etichetta richiesta. Se un vecchio branch richiede Windows, aggiornarlo prima di una nuova esecuzione. Conservare tutti i controlli.

## Pubblicazione

Mantenere i permessi minimi, i vincoli su repository e branch e i blocchi di concorrenza dei rilasci. Non esporre segreti nei log o nelle prove delle PR. Non avviare pubblicazioni per collaudare un runner. Il [rilascio](beta.md) parte a ogni integrazione in main e pubblica solo codice che ha superato le due verifiche, nella PR o su main.
