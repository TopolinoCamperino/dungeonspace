# Consegna di una funzionalità

Usare Node 24 o 26 e pnpm 11.25.0. Installare con `pnpm install --frozen-lockfile` e `pnpm exec playwright install chromium --only-shell`. Avviare con `pnpm dev`.

Creare un branch codex/numero-descrizione da origin/main aggiornato o, per dipendenze in revisione, dalla PR precedente dichiarando la base. Registrare solo i file necessari. Eseguire `pnpm feature:finish` dopo il commit. Su checkout pulito verifica origin HTTPS, branch, file sensibili comuni, diff, test, tipi, build ed E2E e pubblica il branch se i controlli riescono. Il controllo dei file non sostituisce la revisione dei segreti. Nessun force push. Aprire PR in bozza, attendere CI e revisione del secondo collaboratore. Per PR concatenate riallineare la base dopo ogni integrazione.

Usare `pnpm verify` per il solo collaudo. Aggiungere i test delle policy e delle migrazioni quando viene introdotto Supabase.
