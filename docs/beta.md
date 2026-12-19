# Beta privata su Pages Free

Il rilascio parte con la modifica del workflow beta o dello script Auth su main, oppure manualmente da Actions su main. Richiede Verifica e Supabase locale riusciti sullo stesso commit. Il controllo si ferma se cambiano le migrazioni previste. Per aggiungerne una, riesaminare SQL e aggiornare elenco e controllo finale.

Il runner configura il sito Auth e aggiunge /access alle destinazioni, mantenendo quelle esistenti. Blocca le iscrizioni pubbliche. Il progetto deve disporre di una chiave pubblicabile. I segreti GitHub richiesti sono SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_ID, SUPABASE_DB_PASSWORD, CLOUDFLARE_API_TOKEN e CLOUDFLARE_ACCOUNT_ID. La build riceve solo URL e chiave pubblicabile di Supabase.

La distribuzione usa Direct Upload statico sul progetto dungeonspace, senza Functions o richieste di cambio piano. Il limite locale è 20.000 file di massimo 25 MiB ciascuno. In caso di esaurimento delle quote sospendere le pubblicazioni. Verificare /access e il rientro di un membro invitato. Per tornare indietro ripristinare il deployment precedente da Pages e conservare gli eventi del tavolo. Al primo rilascio, se manca un deployment precedente, pubblicare una pagina di manutenzione.
