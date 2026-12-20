# DungeonSpace · Passaggio di consegne della BETA privata

> **Nota per chi prosegue il lavoro**
> Aggiorna questo documento ogni volta che lo ritieni necessario, anche durante un’attività. Se cambiano una decisione, un risultato, un ostacolo o la prossima azione, annota subito cosa è cambiato e come verificarlo. Chi subentra deve poter ripartire da qui senza consultare la chat.

**20 dicembre 2026 · In sviluppo, in attesa di revisione.** Il gruppo di prova è composto da un master e due giocatori. L’obiettivo è completare e riprendere una partita senza perdita di dati, azioni duplicate o informazioni riservate esposte. Il sito già online può eseguire una versione precedente. Verificare sempre lo SHA distribuito prima di invitare i tester.

## Da dove ripartire

1. Leggere [AGENTS.md](AGENTS.md), [CONTRIBUTING.md](CONTRIBUTING.md) e i [criteri BETA approvati](https://github.com/TopolinoCamperino/dungeonspace/blob/03ad24e34007558ecc3790492935216a9dddb38c/docs/beta-base.md). Per le decisioni precedenti consultare [progetto](DungeonSpace-progetto.md), [roadmap](docs/roadmap.md) e [architettura](docs/adr/0003-beta-privata.md).
2. Eseguire `git status -sb`, `git fetch origin` e `git log -1 --oneline origin/main`. Confrontare con [PR aperte](https://github.com/TopolinoCamperino/dungeonspace/pulls) e [azioni GitHub](https://github.com/TopolinoCamperino/dungeonspace/actions). La fotografia qui sotto parte da `a30f482` ([#86](https://github.com/TopolinoCamperino/dungeonspace/pull/86)). I link alle revisioni permettono di consultare anche file assenti su main.
3. **Prossima attività** — partire dalla [#123](https://github.com/TopolinoCamperino/dungeonspace/pull/123) e verificare il percorso su telefono da scheda e compendio a diario e chat. Controllare focus, leggibilità, movimento ridotto, errori e conservazione delle bozze al cambio di pannello. Per la parte operativa estendere la prova di ripristino a identità, permessi e file e collaudare il rollback in isolamento.
4. Usare un branch `codex/` per funzionalità. Controllare il diff e la cronologia per dati riservati, fare il commit, eseguire `pnpm feature:finish`, verificare lo SHA remoto e aprire una PR in bozza dichiarando la base. Attendere CI e revisione. Nessun push diretto su main. La [#121](https://github.com/TopolinoCamperino/dungeonspace/pull/121) (`codex/30-owner-review`, `13e8652`) documenta la scelta del proprietario. Può autorizzare esplicitamente una singola PR con CI verde senza il secondo revisore. L’autorizzazione ricevuta per la [#122](https://github.com/TopolinoCamperino/dungeonspace/pull/122) riguarda soltanto i merge locali sul branch di integrazione.

## Mappa delle modifiche in revisione

La freccia indica la base della PR successiva. Le righe descrivono dipendenze, non un ordine automatico di merge. Dopo ogni integrazione ricontrollare la base, i diff residui e le migrazioni.

| Area | Catena e ultimo riferimento | Attenzione |
| --- | --- | --- |
| Stile e perimetro | [#91](https://github.com/TopolinoCamperino/dungeonspace/pull/91) | [Il Grimorio Sommerso e tre mockup](https://github.com/TopolinoCamperino/dungeonspace/blob/03ad24e34007558ecc3790492935216a9dddb38c/DESIGN.md) sono il riferimento definitivo. Applicare Impeccable ed Emil Design Engineering al frontend. |
| Mappe | [#87](https://github.com/TopolinoCamperino/dungeonspace/pull/87) e, separatamente, [#88](https://github.com/TopolinoCamperino/dungeonspace/pull/88) → [#89](https://github.com/TopolinoCamperino/dungeonspace/pull/89) | Spostamento dei segmenti incluso nella [#111](https://github.com/TopolinoCamperino/dungeonspace/pull/111). Allineamento delle varianti tramite punti comuni e trasformazione affine fuori dal percorso minimo. |
| Ingresso | [#90](https://github.com/TopolinoCamperino/dungeonspace/pull/90) → [#107](https://github.com/TopolinoCamperino/dungeonspace/pull/107) | Include l’illustrazione della cripta e il modulo responsive. Già ripreso nella [#111](https://github.com/TopolinoCamperino/dungeonspace/pull/111). |
| Tavolo e campagne | [#94](https://github.com/TopolinoCamperino/dungeonspace/pull/94) → [#95](https://github.com/TopolinoCamperino/dungeonspace/pull/95) → [#96](https://github.com/TopolinoCamperino/dungeonspace/pull/96) → [#97](https://github.com/TopolinoCamperino/dungeonspace/pull/97) → [#98](https://github.com/TopolinoCamperino/dungeonspace/pull/98) → [#106](https://github.com/TopolinoCamperino/dungeonspace/pull/106) → [#111](https://github.com/TopolinoCamperino/dungeonspace/pull/111) → [#116](https://github.com/TopolinoCamperino/dungeonspace/pull/116) | Mappa pubblicata, turni, tre client, dashboard, pannelli del tavolo, inviti, integrazione con ingresso ed editor. |
| Permessi | [#106](https://github.com/TopolinoCamperino/dungeonspace/pull/106) → [#108](https://github.com/TopolinoCamperino/dungeonspace/pull/108) | Verificare che ogni master possa revocare solo gli inviti consentiti. |
| Combattimento | [#98](https://github.com/TopolinoCamperino/dungeonspace/pull/98) → [#109](https://github.com/TopolinoCamperino/dungeonspace/pull/109) → [#112](https://github.com/TopolinoCamperino/dungeonspace/pull/112) | Ripetizione della richiesta di danno o cura e azzeramento dell’iniziativa tra scontri. |
| Dati e schede | [#92](https://github.com/TopolinoCamperino/dungeonspace/pull/92) → [#93](https://github.com/TopolinoCamperino/dungeonspace/pull/93) → [#99](https://github.com/TopolinoCamperino/dungeonspace/pull/99) → [#100](https://github.com/TopolinoCamperino/dungeonspace/pull/100) → [#101](https://github.com/TopolinoCamperino/dungeonspace/pull/101) → [#102](https://github.com/TopolinoCamperino/dungeonspace/pull/102) → [#105](https://github.com/TopolinoCamperino/dungeonspace/pull/105) | Import, filtri per ruolo, riferimenti, paginazione, selezione dei campi, origini e incantesimi. |
| Collaudo | [#98](https://github.com/TopolinoCamperino/dungeonspace/pull/98) → [#103](https://github.com/TopolinoCamperino/dungeonspace/pull/103) → [#104](https://github.com/TopolinoCamperino/dungeonspace/pull/104) → [#113](https://github.com/TopolinoCamperino/dungeonspace/pull/113) → [#114](https://github.com/TopolinoCamperino/dungeonspace/pull/114) → [#117](https://github.com/TopolinoCamperino/dungeonspace/pull/117) → [#119](https://github.com/TopolinoCamperino/dungeonspace/pull/119) | La [#110](https://github.com/TopolinoCamperino/dungeonspace/pull/110) parte dalla [#104](https://github.com/TopolinoCamperino/dungeonspace/pull/104). I suoi due script della partita privata sono ripresi nella [#113](https://github.com/TopolinoCamperino/dungeonspace/pull/113). Confrontare i diff prima di integrare. |

## Integrazione e rilascio

- La [#122](https://github.com/TopolinoCamperino/dungeonspace/pull/122) (`codex/30-beta-integration`, `12450f9`) parte dalla [#116](https://github.com/TopolinoCamperino/dungeonspace/pull/116) e riunisce #105, #108, #112 e #119. Risolti i conflitti di `sheets.tsx` e `compendium.tsx`. Le prove usano il checkout del commit nei due workflow ordinari. Controllare le basi delle PR collegate prima di integrarle.
- Ultima [pubblicazione Pages verificata dal workflow](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50516906954) su `a30f482`. La #122 mantiene inalterate le 17 migrazioni di main e aggiunge nove file in ordine da `20261220000100_beta_catalog.sql` a `20261220060300_clear_initiative.sql`. Il workflow di rilascio controlla ancora le 17 originali. Rivedere l’elenco, la verifica finale, il provider email e il piano di ripristino prima di un rilascio dedicato. Nessuna autorizzazione alla distribuzione della copia di collaudo.
- La [#120](https://github.com/TopolinoCamperino/dungeonspace/pull/120) (`codex/30-tester-guide`, `b9fd29f`) prepara la [guida alle due partite](https://github.com/TopolinoCamperino/dungeonspace/blob/b9fd29f36b60b5be1976bfcc04b143384b9a7e38/docs/beta-tester.md). Mancano la build approvata, l’ambiente verificato, le prove di posta esterna e gli appuntamenti. Nessun invito inviato.
- La [#123](https://github.com/TopolinoCamperino/dungeonspace/pull/123) (`codex/09-mobile-controls`, `a7a11f4`) parte dalla #122. A 320 px il comando di ripristino dello zoom era nascosto. Verificati localmente su Chromium, Firefox e WebKit i sette comandi da almeno 44 × 44 px e il ritorno dal 150% al 100% con la tastiera. Sotto i 320 px gli strumenti passano a due righe. Nella [prova WebKit su Linux](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50623848073) su `dcd1b4d` la combinazione Maiusc+Tab non riportava il focus sul pulsante. Su WebKit Linux il test usa il focus diretto e verifica Invio. Sugli altri browser e su WebKit locale per Windows verifica anche Maiusc+Tab. Resta da controllare la tabulazione su un dispositivo fisico.

## Cosa è stato provato

- **Commit integrato `12450f9`**. [Verifica](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50623374828) superata con 36 test unitari, 21 prove Chromium, 38 tra Firefox e WebKit, quattro saltate e partita sintetica a tre ruoli. [Supabase locale](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50623374913) ha verificato cinque accessi via posta locale, ripristino di dati applicativi e PNG in cinque secondi sul runner, secondo round, salvataggio mobile e isolamento delle schede. Restano da provare il recupero completo e la posta esterna.
- [Salvataggio mobile autenticato](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50622584434) della [#119](https://github.com/TopolinoCamperino/dungeonspace/pull/119) (`codex/30-mobile-save`, `8e2088a`). Chromium a 360 × 800 con tre account sintetici su Supabase locale. Dopo due salvataggi e una ricarica confermati nome, classe, nota manuale e incantesimo. Il secondo giocatore non vede scheda e storico. Modifica e riassegnazione restituiscono 403 e lo storico resta invariato.
- **20 dicembre · Scheda e compendio su telefono.** Nella copia precedente a 360 × 800 il ritorno richiedeva circa cinque schermate di scorrimento. La [#116](https://github.com/TopolinoCamperino/dungeonspace/pull/116) (`codex/08-mobile-sheet-navigation`, `b4409a1`) aggiunge «Consulta il compendio» e «Vai alle schede». La [#117](https://github.com/TopolinoCamperino/dungeonspace/pull/117) (`codex/30-mobile-rehearsal`, `f19532f`) combina questa navigazione con le revisioni #105, #108 e #112. Superate in locale le due prove mirate su Chromium, Firefox e WebKit con giocatore e risposte simulate. Da tastiera il focus passa al pannello richiesto. Con il tocco si ritrovano nome e classe dopo aver consultato una voce. La bozza resta in memoria nella stessa pagina. Resta la prova su dispositivo fisico.
- [Prova integrata della PR 117 superata](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50621161579) su `f19532f`. Superati 36 test unitari, 21 prove Chromium e 38 tra Firefox e WebKit, con quattro prove saltate. Il [tentativo su `19fd397`](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50620552619) si era fermato al secondo accesso del master con errore 429. Il collaudo ora rispetta l’intervallo di un secondo tra invii allo stesso indirizzo configurato nel progetto temporaneo. Verificati cinque accessi via Mailpit, tre browser autenticati, ripristino del secondo round, ritrasmissione del danno e revoca. Nessuna modifica ai limiti del servizio remoto.
- [Prova integrata della PR 113](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50615929812) su `e42a5d0`. La copia combina [#111](https://github.com/TopolinoCamperino/dungeonspace/pull/111), [#108](https://github.com/TopolinoCamperino/dungeonspace/pull/108), [#112](https://github.com/TopolinoCamperino/dungeonspace/pull/112) e [#105](https://github.com/TopolinoCamperino/dungeonspace/pull/105). Superati 19 test Chromium e 34 tra Firefox e WebKit, con quattro prove saltate. Su Supabase locale con dati sintetici verificati inviti, tre browser autenticati, visibilità, movimenti, turni, PF, tiro condiviso, chat riservata, diario individuale e revoca. Dopo la perdita della conferma il master ricarica e ritenta il danno. Il controllo confronta revisione, PF, origini e incantesimi. La copia isolata del secondo round conserva scheda e posizioni.
- Prova privata locale della stessa composizione con PGlite e Chromium. Il master vede 865 voci, il giocatore 360. Verificati due PG, note manuali, incantesimi, avversario, ritiro delle fonti e nuova sessione. Le identità sono simulate. Il test autenticato in CI usa dati inventati.
- [Collaudo della posta locale superato](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50618308157) su `b114301`. Cinque accessi dal modulo con cinque nuovi messaggi in Mailpit per tre utenti, incluso il rientro in un altro browser. La registrazione pubblica viene respinta. L’errore 422 osservato su `b4fa944` e `4d26133` persisteva dopo il cambio di indirizzi. Nel progetto temporaneo è stato risolto abilitando il provider email con `auth.email.enable_signup = true` e mantenendo `auth.enable_signup = false`. Prima del rilascio verificare separatamente il provider remoto, il recapito esterno e le destinazioni di rientro.

## Come ripetere il collaudo

Per la [#122](https://github.com/TopolinoCamperino/dungeonspace/pull/122) usare Node 24 o 26 e pnpm 11.25.0. Il worktree separato lascia invariato il checkout corrente.

```powershell
$work = Join-Path $env:TEMP ("ds-review-" + [guid]::NewGuid())
git worktree add --detach $work 12450f95f741433c3d9f8d0261c7769be57d14b4
if ($LASTEXITCODE -ne 0) { throw "Revisione del collaudo assente" }
Push-Location $work
try {
  pnpm install --frozen-lockfile
  if ($LASTEXITCODE -ne 0) { throw "Installazione fallita" }
  pnpm exec playwright install chromium firefox webkit
  if ($LASTEXITCODE -ne 0) { throw "Browser mancanti" }
  pnpm verify
  if ($LASTEXITCODE -ne 0) { throw "Verifica fallita" }
  pnpm e2e:extra
  if ($LASTEXITCODE -ne 0) { throw "Verifica browser fallita" }
  node scripts/test-private-party.mjs --synthetic
  if ($LASTEXITCODE -ne 0) { throw "Prova privata sintetica fallita" }
} finally {
  Pop-Location
}
```

Per ripetere solo le prove di navigazione eseguire nel worktree `pnpm exec playwright test access.spec mobile-catalog.spec -g "il giocatore consulta"`. Per Auth, salvataggio e ripristino vedere [Supabase locale](https://github.com/TopolinoCamperino/dungeonspace/blob/12450f95f741433c3d9f8d0261c7769be57d14b4/.github/workflows/database.yml) e la [guida integrata](https://github.com/TopolinoCamperino/dungeonspace/blob/12450f95f741433c3d9f8d0261c7769be57d14b4/docs/beta-rehearsal.md). Dopo le prove si può rimuovere il worktree pulito con `git worktree remove $work`. Lo script di composizione temporanea resta nello storico della #119.

## Dati autorizzati per la prova

Fonte unica [5etools-src alla revisione fissata](https://github.com/5etools-mirror-3/5etools-src/tree/01b77a4f43acd1de2822250d1046f1a4d83334ec/data). Solo Player’s Handbook (XPHB), Dungeon Master’s Guide (XDMG) e Monster Manual (XMM) del regolamento 2024. XMM è stato pubblicato nel 2025. Niente recupero automatico da altre edizioni o supplementi. La verifica SRD 5.2.1 riguarda i campi selezionati. Le 2.983 voci dell’indice privato e le 865 del pacchetto hanno ambiti diversi. Il pacchetto non contiene il testo integrale dei manuali.

Dal checkout della #122 seguire la [procedura del catalogo](https://github.com/TopolinoCamperino/dungeonspace/blob/488d28bf275cfd8b7962a68a23621bcfd59fb4a1/docs/catalog-audit.md). Per rigenerare il pacchetto usare `pnpm catalog:stage` con rete e Python con `pypdf==6.21.4`, poi `pnpm catalog:verify PERCORSO_CARTELLA` e `node scripts/test-private-party.mjs PERCORSO_CARTELLA`. Usare un percorso assoluto esterno al repository. Prima di ogni attivazione persistente controllare manifesto, attribuzioni, provenienza, permessi, ritiro e ripristino. Nessun pacchetto privato, segreto, codice di invito o link di accesso nei commit, nei log o in CI.

## Lavoro ancora aperto

- [x] Confrontati accesso, campagne e tavolo con i tre mockup della #91 su Chromium a 1440, 768, 360 e 320 px, con movimento ridotto. La mappa sintetica consente di confrontare i comandi e la disposizione, non la resa di una mappa reale.
- [ ] Uniformare editor, compendio, schede, diario, chat, finestre, caricamento, errori e stati vuoti. Provare tastiera, schermi stretti, leggibilità e movimento ridotto.
- [x] Portate le verifiche della copia temporanea sul commit integrato della #122 e risolti i conflitti tra #105 e #116.
- [ ] Completare la revisione delle PR e ricontrollare le sovrapposizioni dopo ogni integrazione. Ripetere tutti i test sullo SHA effettivo. Controllare riferimenti indiretti, esportazioni, cronologia e separazione dei contenuti master.
- [ ] Verificare [rilascio privato](docs/beta.md), elenco e ordine delle migrazioni, provisioning del primo proprietario e account su invito. Provare [ripristino](docs/restore.md) e rollback isolati, inclusi Auth, permessi e file. Controllare quote e monitoraggio. Non distribuire la copia temporanea.
- [x] Preparate nella #120 le istruzioni di accesso, i limiti noti, le attività delle due partite e le modalità di segnalazione.
- [ ] Completare la guida con l’identificativo della build e l’ambiente verificato. Verificare l’email reale sul dominio privato, inviti distinti, rifiuto di estranei e riuso del codice.
- [ ] Il proprietario ha offerto una prova sul campo. Quando l’ambiente sarà pronto, chiedere un master e due giocatori su dispositivi diversi. Prima partita con mappa autorizzata, porta, ostacolo, due pedine, nemico, dadi, chat, diario privato, perdita di rete, chiusura, riepilogo e appuntamento. Seconda partita dallo stato salvato. Misurare ripresa, duplicati e visibilità dopo revoca. Compilare il [verbale anonimo](docs/beta-review.md) e confrontare i criteri BETA prima di ampliare il gruppo.
- [ ] Dopo i test rivalutare riconoscimento automatico delle mappe, illuminazione, visione automatica, piani collegati, miniature avanzate, automazioni estese e altre fonti.

## Aggiornamento del passaggio di consegne

A ogni consegna significativa aggiornare data, revisione, branch e PR, prove con link ai risultati, limiti, eventuali blocchi e prima azione utile. Distinguere il codice in revisione dalla versione distribuita. Conservare le decisioni tecniche nei documenti specifici e la cronologia delle modifiche in Git.
