# Anteprima di DungeonSpace

**In dismissione.** La produzione usa la stessa build secondo la [decisione sull’ambiente unico](adr/0004-ambiente-unico.md). Questa procedura resta disponibile fino alla verifica del primo rilascio.

Apri [DungeonSpace in anteprima](https://preview.dungeonspace.pages.dev/access). Registrati con email e password o accedi al tuo account. Per gli account senza password usa **Accedi con un link**, poi **Imposta password** dalla home. La conferma email è sospesa per le prove, come descritto in [BETA.md](../BETA.md).

**Beta e anteprima condividono Supabase.** Le modifiche a campagne, mappe e altri dati sono visibili in entrambe, comprese le eliminazioni. Per le prove usa una campagna dedicata.

## Link di accesso

Usa l’indirizzo dell’account già abilitato. Il codice della campagna non crea un account. Controlla anche lo spam e apri il messaggio più recente. Attendi almeno un minuto prima di richiedere un altro link.

Il servizio email predefinito di Supabase è limitato agli indirizzi del team Supabase. Il limite configurato è di due email all’ora per l’intero progetto, condiviso con la beta. Per inviare email a tester esterni, configurare un [provider SMTP](https://supabase.com/docs/guides/auth/auth-smtp) in Supabase Auth con mittente verificato e adeguare il limite di invio. Le credenziali restano sul server.

## Permessi per i nuovi contenuti

Wrangler usa `PREVIEW_R2_API_TOKEN` se configurato nell’ambiente GitHub `preview`. Se manca, usa `CLOUDFLARE_API_TOKEN` del repository, già utilizzato da Pages. Dopo un rifiuto non cambia credenziale. Serve **Workers R2 Storage → Edit** sul solo account del progetto. [Cloudflare](https://developers.cloudflare.com/r2/api/tokens/) applica il permesso REST a tutti i bucket dell’account. Quando si usa il token condiviso, anche gli altri workflow che lo ricevono dispongono di questi permessi. Prima di pubblicare, controllare il codice della revisione e avviare **Verifica accesso R2 preview** da `main`. Il test crea un oggetto sintetico casuale sotto `checks/`, confronta i byte e lo rimuove, senza avviare Pages o Supabase. Se il runner viene interrotto, verificare la chiave del test nel log.

Il workflow di preview esegue il passaggio di upload R2 solo quando cambiano i contenuti. Lo script da `main` verifica gli hash e carica solo chiavi assenti sotto `catalog/` e `media/`. Un errore di accesso interrompe il deploy. Nessuna cancellazione di contenuti precedenti.

## Ripubblicazione

Dal branch pulito esegui `pnpm deploy:preview --check` per verificare SHA remoto e workflow senza avviare Actions. Dopo la verifica SQL usa `pnpm deploy:preview` con GitHub CLI autenticata. Consulta la [procedura R2](preview-r2.md) per i controlli.

Da **Actions → Anteprima Pages → Run workflow** scegli `main` e indica il branch R2 e il suo SHA completo. Prima di avviare il workflow, verifica SHA e diff della PR, esito della CI e compatibilità con il database condiviso. L’ambiente `preview` accetta solo esecuzioni da `main` e prosegue senza approvazione manuale. Il runner verifica i riferimenti remoti e la corrispondenza del workflow, poi esegue le prove sintetiche e la build. Serve una revisione che includa `scripts/deploy-preview.mjs`.

Per identificare gli alias il runner legge fino a 100 deployment in [pagine da 25](https://developers.cloudflare.com/pages/configuration/api/). Se l’alias preview manca o è ambiguo, la pubblicazione si ferma.

Il runner usa `PREVIEW_TEST_EMAIL` e `PREVIEW_TEST_PASSWORD` solo per l’accesso a Supabase Auth. Maschera il JWT temporaneo e chiude la sessione di prova anche se il collaudo fallisce. Non applica migrazioni e non modifica la configurazione Auth.

Per il [rilascio in produzione](beta.md) verificare le migrazioni previste e approvare separatamente il deployment su GitHub.
