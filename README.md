# DungeonSpace

[Piano di sviluppo](DungeonSpace-progetto.md) · [Roadmap e issue](docs/roadmap.md) · [Decisioni tecniche](docs/adr/0001-tavolo-locale.md) · [Riferimento funzionale Roll20](roll20_documentazione_tecnica.md)

Prototipo locale del tavolo condiviso. Una stanza originale a griglia quadrata, due miniature, un passaggio e turni sincronizzati. Una singola istanza Vite serve tutti i browser sullo stesso computer.

## Prova in due finestre

Con Node 24 o 26 e pnpm 11.25.0 eseguire dalla radice

```sh
pnpm install --frozen-lockfile
pnpm dev
```

1. Aprire il link **Master** stampato nel terminale, completo del frammento finale riservato. Usare **Apri vista giocatore** per la seconda finestra sullo stesso computer. Chi apre il semplice indirizzo locale controlla Lira.
2. Con Lira in F5 provare a muoversi a destra. La porta chiusa blocca il passaggio. Aprirla come master e riprovare. Entrambe le finestre devono indicare G5.
3. Cambiare tra 2D e 3D. Cliccare una casella ortogonale vicina oppure usare le frecce a schermo, orientate secondo la pianta 2D. I cerchi indicano i passi consentiti.
4. Avanzare il turno dal master. Solo il master può muovere Varek. Ricaricare la finestra giocatore e controllare il turno. Ripristinare la scena dal master per ripetere.

## Limiti del prototipo

Il server locale conserva in memoria la scena fino al riavvio. Tutti i client giocatore condividono il controllo di Lira. Il conteggio online indica le connessioni. La chiave temporanea del master cambia al riavvio. Non esporre Vite su internet. La build statica richiede un backend compatibile con le rotte /table. Auth, inviti, salvataggio Supabase, campagne e import delle mappe sono ancora da implementare.

## Hosting previsto

Il frontend userà [Cloudflare Pages esclusivamente sul piano gratuito](docs/adr/0002-cloudflare-pages-free.md). La pubblicazione resta sospesa finché le rotte locali del tavolo dipendono da Vite.

## Verifica

Eseguire `pnpm exec playwright install chromium --only-shell` e poi `pnpm verify`. Se Vite è già attivo, usare un altro checkout per i test. La porta 5187 separata non evita il blocco del secondo processo. Fermare il server della demo cancella la partita in memoria.

Per i test e la pubblicazione vedere [CONTRIBUTING.md](CONTRIBUTING.md).
