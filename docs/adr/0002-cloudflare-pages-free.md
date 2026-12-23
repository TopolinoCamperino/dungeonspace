# ADR 0002 · Cloudflare Pages Free per il frontend

18 dicembre 2026 · Decisione confermata · [DS-28](https://github.com/TopolinoCamperino/dungeonspace/issues/33)

## Vincolo di spesa

Il frontend deve restare sempre su Cloudflare Pages **Free**. Escludere upgrade, componenti a pagamento e acquisti automatici. Se le quote cambiano o diventano insufficienti, sospendere le nuove pubblicazioni, ridurre i consumi e mantenere il piano gratuito. Verificare separatamente i costi del backend.

## Configurazione prevista

- Usare la radice del repository, Node 24, pnpm 11.25.0 e il lockfile congelato. Eseguire `pnpm build` e pubblicare soltanto `dist/` su HTTPS.
- Consentire il rilascio da `main` dopo CI verde. Le uniche altre pubblicazioni sono i [link di prova delle PR](../flusso.md), rimossi alla chiusura. Non pubblicare credenziali, contenuti riservati o asset del DM.
- Usare Pages per i file statici. Auth, comandi, persistenza e dati privati restano nel backend previsto su Supabase. Unica eccezione, il Worker dei manuali descritto nella [decisione 0004](0004-ambiente-unico.md).
- Rinviare la pubblicazione finché il client dipende dalle rotte locali `/table` del plugin Vite. Prima del rilascio, collaudare accessi e ripresa tramite il backend remoto e verificare il ritorno alla versione precedente.

## Controlli prima della pubblicazione

Controllare il piano attivo e i [limiti ufficiali di Pages](https://developers.cloudflare.com/pages/platform/limits/). Al momento della decisione il piano Free consente 500 build mensili, una per volta, fino a 20.000 file per sito e 25 MiB per file. Controllare il consumo mensile e confrontare il contenuto di `dist/` con le soglie aggiornate. Se una verifica fallisce, bloccare il rilascio.

## Configurazione del progetto

Il workflow [Configura Cloudflare Pages](../../.github/workflows/pages-setup.yml) verifica l’accesso tramite i secret GitHub Actions `CLOUDFLARE_ACCOUNT_ID` e `CLOUDFLARE_API_TOKEN` con permesso Pages Edit sull’account scelto. Crea `dungeonspace` in modalità Direct Upload se assente, verifica il branch di produzione `main` e riporta il sottodominio assegnato. Se il progetto esiste, lo controlla senza modificarlo.

Il primo avvio avviene dal branch di configurazione. Dopo il merge è possibile ripetere il controllo da Actions su main. Il workflow non esegue checkout, build o deploy e non gestisce piani o fatturazione. L’indirizzo assegnato diventa utilizzabile con la prima pubblicazione. Prima di attivare i rilasci verificare il piano Free dal pannello Cloudflare.
