# Anteprima di DungeonSpace

Apri [DungeonSpace in anteprima](https://preview.dungeonspace.pages.dev/access). Registrati con email e password o accedi al tuo account. Per gli account senza password usa **Accedi con un link**, poi **Imposta password** dalla home. La conferma email è sospesa per le prove, come descritto in [BETA.md](../BETA.md).

**Beta e anteprima condividono Supabase.** Le modifiche a campagne, mappe e altri dati sono visibili in entrambe, comprese le eliminazioni. Per le prove usa una campagna dedicata.

## Link di accesso

Usa l’indirizzo dell’account già abilitato. Il codice della campagna non crea un account. Controlla anche lo spam e apri il messaggio più recente. Attendi almeno un minuto prima di richiedere un altro link.

Il servizio email predefinito di Supabase è limitato agli indirizzi del team Supabase. Il limite configurato è di due email all’ora per l’intero progetto, condiviso con la beta. Per inviare email a tester esterni, configurare un [provider SMTP](https://supabase.com/docs/guides/auth/auth-smtp) in Supabase Auth con mittente verificato e adeguare il limite di invio. Le credenziali restano sul server.

## Ripubblicazione

Da GitHub seleziona **Actions → Anteprima Pages → Run workflow** e scegli `main`. Il runner Ubuntu standard di GitHub compila il commit indicato da `PREVIEW_SHA` in [preview.yml](../.github/workflows/preview.yml), pubblica sul branch Pages `preview` e confronta HTML e JavaScript online con la build. Il workflow usa i secret della beta per leggere la configurazione Supabase e pubblicare su Cloudflare. Non applica migrazioni e non cambia Auth.

Per provare una nuova versione, verifica la compatibilità con il database condiviso e aggiorna tramite PR lo SHA completo di un commit già controllato. La pubblicazione è manuale.

Prima del prossimo rilascio beta, allineare le migrazioni su `main` e il controllo in `beta.yml` alle 28 previste per questa versione. Il controllo in `beta.yml` ne prevede ancora 17.
