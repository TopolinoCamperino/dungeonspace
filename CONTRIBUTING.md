# Consegna di una funzionalità

Il percorso completo, dalla PR al sito, è in [Come si lavora](docs/flusso.md). Qui le regole di consegna e revisione.

Usare Node 24 o 26 e pnpm 11.25.0. Installare con `pnpm install --frozen-lockfile` e `pnpm exec playwright install chromium --only-shell`. Avviare con `pnpm dev`.

## Prima di iniziare

1. Eseguire `git fetch origin` e consultare le [PR aperte](https://github.com/TopolinoCamperino/dungeonspace/pulls). Contare anche le bozze. Verificare chi sta lavorando sugli stessi file, quali basi sono ancora in revisione e quali controlli sono bloccati. Per le PR precedenti alla #133 consultare [il piano storico](docs/consolidamento-pr.md).
2. Scegliere un risultato che il collega possa verificare in autonomia. Tenere insieme codice, test, documentazione e correzioni dello stesso comportamento. Separare interventi indipendenti o con rischi di rilascio diversi. Se esiste già una PR adatta, coordinarsi con l’autore prima di aggiornarla.
3. Per due collaboratori puntare a 4–6 PR aperte in totale, senza un minimo obbligatorio. Oltre sei, dare precedenza ogni giorno alle revisioni e ai blocchi. Motivare nella PR eventuali eccezioni, per esempio una regressione urgente o un intervento di consolidamento. Puntare a 1–3 giorni per PR. Se dura di più, indicare il blocco e la prossima azione.

## Branch e dipendenze

Creare `codex/numero-descrizione` da `origin/main` aggiornato. Se una dipendenza è indispensabile, partire dal branch padre e puntare la PR a quel branch. Dichiarare numero della PR padre, motivo e destinazione finale. Preferire due livelli e limitare le nuove catene a tre PR, inclusa la prima. Se ne servirebbe una quarta, completare prima la base. Ridurre le catene esistenti senza estenderle.

Integrare dalla base verso le dipendenti. Prima di rimuovere un branch padre, verificare la destinazione delle figlie e aggiornare la base su GitHub se necessario. Dopo ogni integrazione aggiornare i riferimenti, confrontare i commit e il diff residuo con la nuova base, risolvere eventuali conflitti e ripetere i controlli. Preferire merge che conservano gli antenati nelle catene. Se la storia è cambiata, verificare anche le modifiche equivalenti prima di riproporle.

## Consegna e revisione

- Registrare solo i file necessari. Dopo il commit eseguire `pnpm feature:finish`. Su checkout pulito verifica origin HTTPS, branch, file sensibili comuni, diff, test, tipi, build ed E2E e pubblica il branch se i controlli riescono. Verificare che lo SHA remoto coincida con `git rev-parse HEAD`. Niente force push o push diretti su `main`.
- Aprire o aggiornare la PR in bozza con obiettivo, base, dipendenze, prove eseguite, rischi e controlli mancanti. Indicare se la PR aggiunge migrazioni o cambia i manuali. Provare il risultato dal [link di prova](docs/flusso.md) della PR e correggere sulla stessa PR. La revisione da parte di un collega è facoltativa.
- Ogni collaboratore può rivedere e integrare autonomamente la propria PR dopo aver verificato il diff e il superamento di tutti i controlli previsti sull’ultimo commit e sulla base corrente. Ricontrollare dopo modifiche alla base o al codice. Il merge in main pubblica il sito e applica le nuove migrazioni al database online. Integrare solo ciò che può andare online subito.
- Dopo l’integrazione attendere **Beta Pages Free** e verificare il sito ufficiale. Prima di chiudere PR sovrapposte, documentare dove è finito ogni contributo e collegare il commit integrato. Eliminare branch solo con autorizzazione, dopo aver escluso dipendenze, lavoro esclusivo e worktree ancora in uso con `git worktree list`.

Usare `pnpm verify` per il solo collaudo. Ogni migrazione richiede test delle policy e l’aggiornamento di `scripts/beta-migrations.txt`.

## Agenti in cloud

Nelle sessioni cloud, per esempio Claude Code sul web, la versione predefinita di Node può essere diversa e Playwright non può scaricare i browser. Usare lo stesso comando attraverso lo script:

```bash
bash scripts/cloud.sh feature:finish
```

Lo script sceglie Node 24, usa il Chromium già installato, installa le dipendenze ed esegue **tutti i controlli** prima del push. Può durare diversi minuti: avviarlo in background se i comandi hanno un limite di tempo. Funziona anche con `verify` e gli altri comandi pnpm. Se Node o Chromium sono altrove, impostare `DS_NODE_BIN` (cartella `bin`) e `DS_CHROMIUM` (eseguibile).

- Usare un branch `codex/numero-descrizione` anche se la sessione ne propone un altro.
- Se il comando non può completarsi per un limite dell’ambiente, non modificarlo e non saltare test. Eseguire ciò che è possibile, dichiarare nella PR controlli mancanti e motivo, e integrare solo con la CI verde.

## Verifiche DS-01

`pnpm verify` esegue Oxlint, test unitari, controllo Supabase, tipi, build e Chromium. La CI aggiunge Firefox e WebKit. Per riprodurre le prove aggiuntive installare i browser con `pnpm exec playwright install firefox webkit` ed eseguire `pnpm e2e:extra`. Chromium deve mostrare il 3D. Sugli altri browser senza WebGL2 la prova attraversa la porta sulla pianta semplificata.

Con DS-02, pnpm test:db applica le migrazioni in PostgreSQL embedded. La CI aggiunge una prova su Supabase locale da zero e due riscatti concorrenti. Vedere [Accesso alle campagne](supabase/README.md).

Prima del commit controllare `git diff --cached`, inclusi file di configurazione, fixture e URL. Prima della consegna esaminare anche i commit intermedi con `git log -p origin/main..HEAD` per escludere credenziali, chiavi privilegiate, dati privati e asset riservati. Se un segreto è stato registrato, fermarsi, revocarlo e rimuoverlo dalla storia da pubblicare. Lo script controlla solo alcuni formati. Per uno SHA già presente sul branch remoto salta il push. Per ripetere i test usare `pnpm verify`.

## GitHub Actions

Usare i [runner Ubuntu standard di GitHub](docs/runner.md) per tutti i job. Prima di aprire la PR controllare con `git grep -n runs-on -- .github/workflows` che ogni job usi `ubuntu-latest`. Quando si aggiornano branch precedenti conservare le prove e scartare le impostazioni specifiche di Windows.
