# Accesso alle campagne

DS-02 introduce lo schema e le funzioni del backend. La demo Vite resta locale. Il workflow Beta Pages Free verifica le migrazioni e le impostazioni Auth. Il workflow Canali privati della beta usa l’API di gestione per verificare e applicare private_only esclusivamente sul progetto della beta con registrazioni chiuse. La prova del 19 dicembre sulla prima campagna è nella [run di inizializzazione](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50504462494).

## Installazione locale

Con Docker e Supabase CLI 2.122.1, eseguire `supabase start` dalla radice del progetto su una nuova istanza. Per riprodurre le prove usare la configurazione di [Mailpit](../scripts/supabase-mailpit.toml) solo in locale. Disattivare **Allow public access** nelle impostazioni Realtime prima di esporre un ambiente. Il file di configurazione locale non aggiorna il servizio remoto.

1. Registrarsi con email e password. Selezionare **Nuova campagna** nella home. La funzione `create_campaign(title)` ricava il proprietario da `auth.uid()`. Il ruolo master del creatore deriva da `campaigns.owner_id`.
2. Con la sessione del proprietario chiamare `invite_member(cid, email_address, member_role, lifetime)`. La durata predefinita è un giorno, il massimo sette. I DM possono invitare giocatori. Solo il proprietario nomina i DM.
3. Trasmettere il codice della campagna al destinatario in privato. Conservare solo invite_id per `revoke_invite(cid, invitation)`. L’utente con email confermata legge campagna e ruolo con `invite_preview(code)`, che non consuma l’invito, poi chiama `join_campaign(code, hero)`. Un giocatore indica un proprio personaggio libero, altrimenti riceve PT422 o PT409 e l’invito resta valido. Chi è già membro può usare un nuovo invito per tornare con un personaggio: il suo ruolo non cambia. `redeem_invite(code)` rimane per le pagine aperte prima dell’aggiornamento. Il portale /access gestisce il login e la generazione e il riscatto del codice. Durante le prove Supabase considera l’email confermata automaticamente per le prove. Seguire le precauzioni in [BETA.md](../BETA.md).
4. Il proprietario chiama `remove_member(cid, member)` per revocare l’accesso alla campagna. Le altre campagne rimangono accessibili. Il JWT Auth resta valido, le policy rileggono l’appartenenza a ogni accesso. Per disconnettere un account globalmente serve un intervento Auth separato.

## Personaggi

In `ds_private.sheets` le schede con `personal` appartengono al giocatore e `campaign_id` indica dove gioca, nullo se libero. Tutte le revisioni seguono la campagna attuale. `my_characters()` elenca le proprie, `party_sheets(cid)` dà a un giocatore l’ultima revisione dei personaggi degli altri, senza motivo né cronologia e senza le schede dei master, `release_character(cid, sid)` lo ritira. `set_companion(cid, piece, joined)` fa entrare nel gruppo, o ne toglie, la pedina di una scheda del master. `save_sheet`, `sheets` e `delete_sheet` accettano `cid` nullo per i personaggi liberi. Un personaggio in uno scontro non si ritira: PT409.

## Dati privati

Applicare le migrazioni 20261220060100 e 20261220060200 prima del client con la gestione degli inviti in attesa. La funzione `pending_invites(cid)` restituisce identificativo, destinatario, ruolo e scadenza dei soli inviti attivi. Il proprietario vede anche gli inviti precedenti alla migrazione. I master possono vedere e revocare solo i propri inviti per giocatori, registrati a partire dalla migrazione. Per lo stesso mittente, campagna e indirizzo normalizzato, una nuova emissione con un invito ancora valido restituisce PT409. Recuperare l’elenco e revocare il vecchio invito prima di riprovare. Non memorizzare il codice nel browser o nei log.

Il bucket campaign-private riserva i percorsi `<campaign_id>/...` a proprietario e DM. Le scritture passano dal servizio autorizzato. Su Realtime usare solo Broadcast privati con topic `campaign:<channel_id>`. Il server deve rileggere il canale corrente prima di ogni invio e pubblicare solo notifiche di aggiornamento. Alla rimozione il canale cambia per evitare nuovi invii alle vecchie sottoscrizioni. I membri rimasti devono acquisire il nuovo identificativo. Nessuna chiave amministrativa nel browser.

## Verifiche

`pnpm test:db` esegue le migrazioni in un database PostgreSQL in memoria con schemi minimi di Auth, Storage e Realtime. Il job Supabase locale avvia uno stack vuoto e prova anche due riscatti concorrenti. Lo script test-invites.sh crea utenti sintetici e va eseguito soltanto sul runner temporaneo. Per le prove transazionali locali usare `psql -X -v ON_ERROR_STOP=1 -f supabase/tests/access.sql` con la connessione locale.

Il rollback dei test SQL è automatico. Per annullare una futura distribuzione preservare prima i dati e preparare una migrazione compensativa.
