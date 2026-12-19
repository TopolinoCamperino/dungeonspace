# Beta privata su Pages Free

Il rilascio parte con la modifica del workflow beta o dello script Auth su main, oppure manualmente da Actions su main. Richiede Verifica e Supabase locale riusciti sullo stesso commit. Il controllo si ferma se cambiano le migrazioni previste. Per aggiungerne una, riesaminare SQL e aggiornare elenco e controllo finale.

Il runner configura il sito Auth e aggiunge /access alle destinazioni, mantenendo quelle esistenti. Blocca le iscrizioni pubbliche. Il progetto deve disporre di una chiave pubblicabile. I segreti GitHub richiesti sono SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_ID, SUPABASE_DB_PASSWORD, CLOUDFLARE_API_TOKEN e CLOUDFLARE_ACCOUNT_ID. La build riceve solo URL e chiave pubblicabile di Supabase.

La distribuzione usa Direct Upload statico sul progetto dungeonspace, senza Functions o richieste di cambio piano. Il limite locale è 20.000 file di massimo 25 MiB ciascuno. In caso di esaurimento delle quote sospendere le pubblicazioni. Verificare /access e il rientro di un membro invitato. Per tornare indietro ripristinare il deployment precedente da Pages e conservare gli eventi del tavolo. Al primo rilascio, se manca un deployment precedente, pubblicare una pagina di manutenzione.

## Segnalazioni di rilascio

Il test locale usa Vite con servizi sul loopback. La CI genera account sintetici nel servizio effimero. I segreti della beta sono usati solo nei passaggi del rilascio dedicati a ciascun provider. Non copiare le credenziali remote nei file di sviluppo.

Il registro della build riporta SHA, ID di esecuzione, numero di file, peso totale e dimensione massima. A 16.000 file, 20 MiB per file o 50 MiB complessivi scatta un avviso interno. Il superamento dei limiti statici blocca il caricamento. Queste misure non coprono traffico della beta, spazio database, CPU e utilizzo di Realtime. Controllare i pannelli dei provider prima di ampliare il gruppo, sospendendo gli inviti in prossimità delle quote gratuite.

## Controllo della pubblicazione

Dopo il caricamento su Pages, la pipeline confronta la risposta di `/access` con l’indice HTML della build. Ripete la richiesta fino a 15 volte per consentire la propagazione. Il controllo non apre una sessione e non invia email. Se fallisce, il caricamento può essere già avvenuto. Verificare la distribuzione attiva e la cache prima di ripetere il rilascio. Il controllo non annulla le migrazioni.
