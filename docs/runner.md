# Runner Windows di DungeonSpace

Tutti gli otto workflow usano esattamente `runs-on: [self-hosted, Windows, X64]` con Git Bash. In Settings → Actions → Runners controllare che il runner del repository sia online con queste tre etichette. Non servono etichette personalizzate. Senza una macchina disponibile i job restano in coda. I vecchi branch possono ancora usare runner hosted finché non vengono aggiornati.

## Installazione e verifica

1. Usare Windows x64 dedicato alla CI. Come stima iniziale prevedere 4 vCPU, 16 GiB RAM e 60 GiB liberi su SSD inclusi Docker e browser. Verificare i picchi reali. Chromium usa SwiftShader per WebGL2.
2. Installare Git for Windows con Bash e xxd, PowerShell, GitHub CLI, jq, curl, client PostgreSQL (psql), Docker con container Linux e virtualizzazione attiva (per esempio Docker Desktop con WSL2). Il servizio deve avere accesso al motore Docker anche dopo riavvio. Installare i componenti multimediali richiesti da WebKit su Windows N o Server. Rendere disponibili i programmi nel PATH dell’account del runner e riavviare il servizio dopo ogni modifica.
3. Per nuove installazioni seguire Settings → Actions → Runners → New self-hosted runner → Windows x64. Verificare SHA-256 dell’archivio, estrarlo in una directory breve dedicata e usare config.cmd con URL del repository e token temporaneo mostrati da GitHub. Mantenere le etichette standard. Non registrare due volte la stessa macchina. Per VM monouso usare --ephemeral e run.cmd con ricambio esterno dopo ogni job, anche in caso di crash. Per un servizio già installato controllare lo stato con PowerShell `Get-Service actions.runner.*`.
4. Verificare in Git Bash con l’account effettivo del runner.

~~~bash
for tool in git gh jq curl psql xxd docker sha256sum cmp; do
  command -v "$tool" || exit 1
done
test "$(docker info --format '{{.OSType}}')" = linux
~~~

Consentire accesso in uscita a GitHub Actions e artefatti, registri npm, PyPI, Docker, download Playwright, Supabase e Cloudflare, incluso PostgreSQL per i rilasci. Tenere libere le porte locali 5187, 5191 e quelle dello stack Supabase incluse 54321 e 54322. Bloccare accessi esterni alle porte di test.

| Workflow | Dipendenze e verifiche |
| --- | --- |
| check | Node 24, pnpm 11.25.0, Oxlint, Vitest, PGlite, tipi, build, Playwright Chromium, Firefox e WebKit |
| database | Docker Linux, Supabase CLI 2.122.1, psql, xxd, Node e Chromium. Migrazioni, riscatti concorrenti, autenticazione, sessione e ripristino |
| map-benchmark | Python 3.12, venv, OpenCV headless 4.12.0.88, NumPy 2.2.6, riepilogo e artefatto per 7 giorni |
| beta | gh, jq, Git, Node, pnpm, Supabase CLI, Wrangler 4.59.1, curl e cmp. Vedere [beta](beta.md) per i segreti |
| db-release | Git e Supabase CLI per la revisione DS-02 fissata |
| pages-setup, private-realtime, supabase-readonly | Node 24 per i primi due, Bash e curl per la query in sola lettura |

I workflow installano Node, pnpm, browser, Python e CLI Supabase e Wrangler secondo necessità. Consentire la scrittura nella cache strumenti e nella directory temporanea. Non installare pnpm o Wrangler globalmente per tutti gli utenti.

## Concorrenza e sicurezza

Un agente esegue un job alla volta. Non avviare più agenti sullo stesso stack Docker o sulle stesse porte. Per aumentare la capacità usare VM indipendenti con le stesse etichette. Le nuove revisioni di una PR o di un branch di lavoro annullano le verifiche superate dello stesso evento. Push e PR restano distinti. I rilasci DB condividono il blocco dungeonspace-db-release.

La beta attende fino a dieci minuti Supabase locale. Con un solo runner può trovarsi davanti al test in coda. Se scade, attendere entrambi gli esiti positivi sullo SHA corrente di main prima del rilancio manuale. Il merge di beta.yml può pubblicare automaticamente la beta.

Le etichette non isolano i job. Un runner persistente può conservare modifiche di una PR e compromettere i segreti dei job successivi. Usare VM pulite per job, senza profili personali, credenziali permanenti, accesso alla LAN o dischi condivisi. La deregistrazione non cancella la VM. Limitare la scrittura a collaboratori fidati, mantenere la revisione dei workflow e le protezioni di main. Richiedere approvazione per contributi esterni, senza segreti o token in scrittura per fork. Non eseguire codice non fidato sul runner dei rilasci. Consultare [sicurezza](https://docs.github.com/en/actions/reference/security/secure-use) e [gestione runner](https://docs.github.com/en/actions/reference/runners/self-hosted-runners).

## Collaudo e manutenzione

Per la BETA integrata lasciare libere anche le porte 5191 e 5192 per le anteprime e 54324 per Mailpit. Verifica esegue la partita sintetica dopo i tre browser. Supabase locale copia la configurazione Mailpit prima di assegnare il progetto univoco. Sia il ripristino sia il confronto del secondo round devono usare il contenitore della stessa esecuzione e dello stesso tentativo. Verificare nel log i cinque accessi dalla posta locale, i salvataggi su mobile e il ripristino. Nessun pacchetto del catalogo privato sul runner.

Controllare runner assegnato, esito di Verifica, Supabase locale e Mappe sintetiche e relativo artefatto dalla PR. Per la produzione usare il controllo Supabase in sola lettura da main. Evitare rilasci di prova.

Monitorare code, durata, disco, RAM e log diagnostici protetti. Dopo interruzioni controllare con docker ps -a eventuali residui dungeonspace-ci-<run_id>-<attempt>. Fermare solo il progetto sintetico identificato. Evitare pulizie globali. Aggiornare Windows, Git, Docker e runner tra i job, mantenere l’aggiornamento automatico e ripetere il collaudo dopo il riavvio. In caso di compromissione isolare la macchina, revocare le credenziali esposte e ripartire da un’immagine verificata.
