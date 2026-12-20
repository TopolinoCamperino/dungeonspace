# DungeonSpace · BETA

## Decisioni di prodotto del 20 dicembre 2026

1. **Account personale.** Ogni persona può registrarsi liberamente con email e password. Lo stesso account serve per tutte le campagne. L’invito del master serve per entrare in una campagna esistente.
2. **Home personale.** Dopo l’accesso si vedono solo le proprie campagne, il ruolo in ciascuna e la prossima sessione. Dalla home si può creare una campagna, accettare un invito e gestire la password. Gli strumenti di gioco appartengono alla campagna selezionata.
3. **Ruolo per campagna.** Una persona può essere giocatore in una campagna e master in un’altra. Chi crea una campagna ne diventa automaticamente master e proprietario. La proprietà abilita anche il trasferimento e l’eliminazione della campagna.
4. **Creazione aperta a tutti gli utenti autenticati.** Anche chi partecipa solo come giocatore può creare una nuova campagna dalla home, senza interventi amministrativi.
5. **Navigazione per campagna.** Aprendo una campagna si trovano personaggi e regole, gruppo e sessioni, tavolo e mappe, gestione e inviti. Ogni funzione usa i dati e i permessi della campagna attiva. Le azioni riservate al master restano protette anche nel database. “Le mie campagne” riporta alla home.

## Configurazione temporanea delle prove

- [Apri l’anteprima](https://preview.dungeonspace.pages.dev/access). Anteprima e beta usano lo stesso progetto Supabase e condividono account e dati. Usare esclusivamente dati di prova.
- **Registrazione immediata senza conferma email**, scelta per le prove in assenza di SMTP esterno. Chiunque può dichiarare un indirizzo altrui. Il codice di campagna va consegnato in privato alla persona giusta. Prima di aprire il servizio a utenti reali, configurare SMTP, attivare la verifica email e verificare gli account di prova.
- Per gli account esistenti senza password usare “Accedi con un link”, poi “Imposta password” nella home. Il servizio email predefinito è limitato al team Supabase. Registrazione e login con password funzionano senza invio di email.

## Collaudo da ripetere

1. Registrare due account di prova. Con il primo creare una campagna e invitare il secondo come giocatore.
2. Verificare che il secondo non veda la campagna prima del riscatto. Accettare l’invito e creare una seconda campagna.
3. Controllare i due ruoli nella stessa home. Passare da una campagna all’altra e verificare che schede, diario, inviti, mappe e permessi rimangano separati.
4. Uscire e rientrare con password. Ripetere la navigazione da telefono e desktop.

Il 20 dicembre 2026 la prova in anteprima con due account temporanei e due campagne ha confermato registrazione, creazione, isolamento prima dell’invito, riscatto e visualizzazione dei due ruoli nella stessa home. Verificato anche il rientro con password. Account e campagne di prova sono stati rimossi.

## Stato dell’integrazione

La [#133](https://github.com/TopolinoCamperino/dungeonspace/pull/133) ha riunito 27 PR, compresa la #122. La [#134](https://github.com/TopolinoCamperino/dungeonspace/pull/134) ha introdotto account, home e la migrazione `20261220212000_create_campaign.sql`. Prima del rilascio riallineare il controllo delle migrazioni di `beta.yml` e la configurazione di `beta-auth.mjs`, che disattiva la registrazione. Concordare il rilascio separatamente.

Per proseguire consultare [anteprima](docs/preview.md), [guida ai tester](docs/beta-tester.md) e [piano di consolidamento](docs/consolidamento-pr.md). La [cronologia dei collaudi della #128](https://github.com/TopolinoCamperino/dungeonspace/blob/8c441c5fb4081e351524f9ce7bf3c7ac085900c8/BETA.md) documenta anche il lavoro sui runner Windows e sul diario. Quando si integra quella PR, conservare le decisioni di prodotto qui sopra.

Aggiornare questo file quando cambiano le decisioni di prodotto, le prove, gli ostacoli o il prossimo rilascio. Per branch, controlli e merge seguire [CONTRIBUTING.md](CONTRIBUTING.md).
