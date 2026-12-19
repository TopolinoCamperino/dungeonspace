# ADR 0003 · Contratti della beta privata

19 dicembre 2026 · Decisione adottata per la beta su invito

## Confini

La [demo locale](0001-tavolo-locale.md) conserva lo stato solo nel processo Vite. La PR #4, codex/05-live-room, precede la #5 e anticipa parte di DS-06. Le rotte /table e la chiave temporanea del master valgono solo sul loopback.

Il client statico su [Pages Free](0002-cloudflare-pages-free.md) usa Supabase Auth, PostgreSQL, RLS e Realtime. Un amministratore invita il primo proprietario e inizializza la campagna una sola volta. I nuovi membri richiedono un account verificato e il codice monouso della campagna. La rimozione revoca l’accesso alla campagna e cambia canale. L’account resta utilizzabile per altre campagne.

## Stato e sincronizzazione

Le celle partono da zero, con x a destra e y verso il basso. F5 corrisponde a (5,4). La calibrazione converte pixel e millesimi di casella. La geometria statica e lo stato dinamico restano separati. La scena predefinita consente un movimento ortogonale alla volta.

La RPC table_command serializza le richieste della campagna, verifica ruolo, controllo del personaggio e revisione. A parità di utente, campagna, richiesta e contenuto, il server può restituire lo snapshot già salvato. Il canale privato comunica il cambiamento. Il client recupera i dati tramite read_table, anche dopo riconnessione. Le viste raster individuali sono separate dai file del master.

## Contenuti

Il catalogo usa identificatore di fonte, versione ed edizione. Il manifesto sources.lock.json documenta il campione sintetico. La ricerca usa le fonti della campagna e il ruolo corrente. Prima di attivare materiale esterno servono verifica dei diritti, tracciabilità e prova di revoca. Le formule della scheda manual-v1 sono versionate separatamente.

Il [riferimento funzionale](../../roll20_documentazione_tecnica.md) orienta i flussi di gioco. Macro e comandi Mod restano fuori dalla beta. La [verifica della beta](../beta-review.md) distingue prove automatiche e collaudi ancora da svolgere.
