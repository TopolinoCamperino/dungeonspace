# Runner condivisi di DungeonSpace

Il repository privato usa esclusivamente runner self-hosted Linux x64. Un solo host fisico può servire tutti i collaboratori e gli agenti tramite VM indipendenti. Ogni VM accetta un solo job. Predisporre il ricambio automatico prima del merge. Senza runner idonei le esecuzioni restano in coda e possono scadere. Anche questa PR richiede le nuove etichette. Aggiornare i branch precedenti che conservano workflow hosted.

## Capacità e dipendenze

Usare Ubuntu 24.04 LTS x86-64. Come stima iniziale per VM prevedere 4 vCPU, 8 GiB di RAM e 40 GiB liberi su SSD per CI, 2 vCPU, 4 GiB e 20 GiB per release, oltre alle risorse dell’hypervisor. Misurare i picchi con browser, immagini Docker e build a freddo. Chromium usa SwiftShader per WebGL2. Verificare che il test 3D passi anche senza GPU fisica.

| Etichetta aggiuntiva | Workflow | Strumenti e prove |
| --- | --- | --- |
| dungeonspace-ci | check | Node 24, pnpm 11.25.0, Oxlint, Vitest, PGlite, tipi, build, Playwright Chromium, Firefox e WebKit |
| dungeonspace-ci | database | Docker, Supabase CLI 2.122.1, psql, xxd, Node e Chromium. Migrazioni, riscatti concorrenti, autenticazione, sessione e ripristino |
| dungeonspace-ci | map-benchmark | Python 3.12, pip, OpenCV headless 4.12.0.88, NumPy 2.2.6, riepilogo e artefatto per 7 giorni |
| dungeonspace-release | beta | gh, jq, Git, Node, pnpm, Supabase CLI, Wrangler 4.59.1, curl e cmp. Vedere [beta](beta.md) per i segreti |
| dungeonspace-release | db-release | Git e Supabase CLI per la revisione DS-02 fissata |
| dungeonspace-release | pages-setup, private-realtime, supabase-readonly | Node 24 per i primi due, Bash e curl per la query in sola lettura |

Riservare almeno uno slot per ciascuna etichetta. Preferire due slot CI per eseguire insieme Verifica e Supabase locale su main. La beta può aspettare fino a dieci minuti il secondo esito occupando lo slot release. Con code lunghe, aumentare gli slot CI e, se scade l’attesa, verificare entrambi gli esiti e lo SHA corrente prima del rilancio manuale. Push e PR verificano revisioni diverse. Solo le PR e i push di branch diversi da main annullano automaticamente verifiche superate dello stesso tipo e riferimento. La beta e DS-02 mantengono il gruppo comune dungeonspace-db-release. Conservare anche i gruppi Pages e Realtime.

## Preparare le immagini

1. Isolare le VM da LAN, metadati cloud, host e altre VM. Bloccare ingressi e consentire DNS, HTTPS verso [GitHub e i domini richiesti](https://docs.github.com/en/actions/reference/runners/self-hosted-runners), mirror Ubuntu, registri npm, PyPI, Docker e Supabase, download Playwright e, per release, Supabase e Cloudflare inclusa la connessione PostgreSQL al progetto. Lasciare libere nella VM le porte 5187, 5191 e quelle dello stack Supabase locale incluse 54321 e 54322. Impedire accessi esterni anche alle porte pubblicate da Docker.
2. Creare un utente dedicato runner e preparare una base pulita. Esempio come root su Ubuntu standard con universe abilitato.

~~~bash
apt-get update
apt-get install -y ca-certificates curl git gh jq unzip tar gzip xz-utils diffutils sudo
useradd --create-home --shell /bin/bash runner
install -d -o runner -g runner /opt/hostedtoolcache /home/runner/actions-runner
~~~

3. Solo nelle VM CI usa e getta installare le dipendenze di sistema. Playwright usa sudo senza interazione per --with-deps. Sia Docker sia sudo consentono il controllo completo della VM. Vietare mount dell’host, socket Docker esterni, credenziali permanenti e cache scrivibili condivise.

~~~bash
apt-get install -y docker.io postgresql-client xxd
systemctl enable --now docker
usermod -aG docker runner
echo 'runner ALL=(ALL) NOPASSWD: ALL' > /etc/sudoers.d/runner-ci
chmod 0440 /etc/sudoers.d/runner-ci
visudo -cf /etc/sudoers.d/runner-ci
~~~

4. Scaricare l’archivio Linux x64 da Settings → Actions → Runners → New self-hosted runner. Verificare SHA-256 con il valore pubblicato, estrarre come runner in ~/actions-runner ed eseguire bin/installdependencies.sh come root. Salvare l’immagine prima della registrazione. Node, Python e le CLI applicative vengono installati dai workflow. Mantenere scrivibile la tool cache locale per setup-node, npm globale e [setup-python](https://github.com/actions/setup-python/blob/main/docs/advanced-usage.md).

## Registrare ogni nuova VM

L’amministratore configura un supervisore esterno che ricrea le VM dopo ciascun job. Usare un token di registrazione temporaneo del solo repository dalla pagina Runners, oppure generarlo tramite GitHub App dal supervisore. Tenere la chiave dell’app fuori dalle VM. Come runner in una nuova sessione Bash, scegliere una sola etichetta in base all’immagine.

~~~bash
set -eu
cd ~/actions-runner
export AGENT_TOOLSDIRECTORY=/opt/hostedtoolcache
label=dungeonspace-ci  # oppure dungeonspace-release
if [ "$label" = dungeonspace-ci ]; then
  sudo -n true
  docker info >/dev/null
  psql --version
  command -v xxd
fi
read -rsp 'Token temporaneo GitHub: ' registration
./config.sh --unattended --ephemeral --url https://github.com/TopolinoCamperino/dungeonspace \
  --token "$registration" --name "$label-$(cat /proc/sys/kernel/random/uuid)" --labels "$label"
unset registration
exec ./run.sh
~~~

Conservare le etichette predefinite self-hosted, linux e x64. In automazione fornire il token su stdin protetto senza tracciare il comando. Il supervisore deve distruggere disco, volumi e VM anche dopo crash, cancellazione o timeout e sostituirli da immagine pulita. Prevedere un watchdog esterno per istanze bloccate. La deregistrazione automatica di GitHub lascia intatto il disco.

## Sicurezza, collaudo e manutenzione

Le etichette instradano i job e possono essere richieste da chi modifica un workflow. Applicare lo stesso isolamento a entrambe le immagini. Limitare la scrittura a collaboratori fidati, mantenere la revisione dei workflow e le protezioni di main. Richiedere approvazione per contributi esterni e disabilitare segreti e token in scrittura per fork. Non usare pull_request_target per eseguire codice delle PR. Prima di aprire il repository al pubblico rivalutare il [modello di sicurezza](https://docs.github.com/en/actions/reference/security/secure-use).

- In Settings verificare stato online ed etichette. Nella PR controllare runner e risultati di Verifica, Supabase locale e Mappe sintetiche, incluso l’artefatto. Provare due aggiornamenti ravvicinati e verificare la sostituzione delle VM. Per release usare Verifica Supabase in sola lettura da main dopo l’integrazione. Evitare prove di scrittura in produzione.
- Il merge modifica beta.yml e può pubblicare la beta automaticamente dopo i due controlli su main. Coordinare la finestra di rilascio. Verificare migrazioni e smoke test Pages.
- Monitorare coda, durata, spazio, RAM, errori Docker e ricambio delle VM. Inviare i log diagnostici del runner a un archivio protetto con redazione dei segreti e conservazione limitata. In caso di coda verificare tutte le etichette, connettività, supervisore e versione runner.
- Applicare patch a OS, Docker e runner nell’immagine e collaudare un nuovo clone prima di ruotare gli slot inattivi. Lasciare attivi gli aggiornamenti automatici. In caso di compromissione isolare l’host, disabilitare i runner, revocare le credenziali esposte e ripartire da immagini verificate. Per guasti ripristinare l’ultima immagine sicura mantenendo etichette e controlli.
