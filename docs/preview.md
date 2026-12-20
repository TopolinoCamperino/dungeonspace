# Anteprima della PR #122

Apri [DungeonSpace in anteprima](https://preview.dungeonspace.pages.dev/access) con un account esistente. La pagina è pubblica. L'accesso resta su invito e può richiedere un nuovo login su questo indirizzo.

**Beta e anteprima condividono Supabase.** Le modifiche a campagne, mappe e altri dati sono visibili in entrambe, comprese le eliminazioni. Per le prove usa una campagna dedicata.

## Ripubblicazione

Da GitHub seleziona **Actions → Anteprima Pages → Run workflow** e scegli `main`. Il runner Windows compila il commit indicato da `PREVIEW_SHA` in [preview.yml](../.github/workflows/preview.yml), pubblica sul branch Pages `preview` e confronta HTML e JavaScript online con la build. Il workflow usa i secret della beta per leggere la configurazione Supabase e pubblicare su Cloudflare. Non applica migrazioni e non cambia Auth.

Per provare una nuova versione, verifica la compatibilità con il database condiviso e aggiorna tramite PR lo SHA completo di un commit già controllato. Un push alla #122 non cambia l'anteprima.

Prima del prossimo rilascio beta, allineare le migrazioni su `main` e il controllo in `beta.yml` alle 26 già applicate su DungeonSpace. La versione iniziale di `main` ne prevede 17.
