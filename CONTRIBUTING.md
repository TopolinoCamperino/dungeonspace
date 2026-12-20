# Consegna di una funzionalità

Usare Node 24 o 26 e pnpm 11.25.0. Installare con `pnpm install --frozen-lockfile` e `pnpm exec playwright install chromium --only-shell`. Avviare con `pnpm dev`.

Creare un branch codex/numero-descrizione da origin/main aggiornato o, per dipendenze in revisione, dalla PR precedente dichiarando la base. Registrare solo i file necessari. Eseguire `pnpm feature:finish` dopo il commit. Su checkout pulito verifica origin HTTPS, branch, file sensibili comuni, diff, test, tipi, build ed E2E e pubblica il branch se i controlli riescono. Il controllo dei file non sostituisce la revisione dei segreti. Nessun force push. Aprire PR in bozza, attendere la CI e la revisione del secondo collaboratore, salvo l’eccezione descritta sotto. Per PR concatenate riallineare la base dopo ogni integrazione.

Usare `pnpm verify` per il solo collaudo. Aggiungere i test delle policy e delle migrazioni quando viene introdotto Supabase.

## Autorizzazione del proprietario

Il proprietario del repository può autorizzare esplicitamente il merge di una singola PR senza la revisione del secondo collaboratore. L’autorizzazione deve identificare la PR. Prima del merge verificare che tutti i controlli CI previsti per quella PR siano stati eseguiti con successo sull’ultimo commit e che GitHub consenta il merge. L’eccezione non si estende alle altre PR della catena e non autorizza push diretti su main.

## Verifiche DS-01

`pnpm verify` esegue Oxlint, test unitari, controllo Supabase, tipi, build e Chromium. La CI aggiunge Firefox e WebKit. Per riprodurre le prove aggiuntive installare i browser con `pnpm exec playwright install firefox webkit` ed eseguire `pnpm e2e:extra`. Chromium deve mostrare il 3D. Sugli altri browser senza WebGL2 la prova attraversa la porta sulla pianta semplificata.

Con DS-02, pnpm test:db applica le migrazioni in PostgreSQL embedded. La CI aggiunge una prova su Supabase locale da zero e due riscatti concorrenti. Vedere [Accesso alle campagne](supabase/README.md).

Prima del commit controllare `git diff --cached`, inclusi file di configurazione, fixture e URL. Prima della consegna esaminare anche i commit intermedi con `git log -p origin/main..HEAD` per escludere credenziali, chiavi privilegiate, dati privati e asset riservati. Se un segreto è stato registrato, fermarsi, revocarlo e rimuoverlo dalla storia da pubblicare. Lo script controlla solo alcuni formati. Per uno SHA già presente sul branch remoto salta il push. Per ripetere i test usare `pnpm verify`.
