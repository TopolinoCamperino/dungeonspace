# DungeonSpace · Passaggio di consegne della BETA privata

> **Nota per chi prosegue il lavoro**
> Aggiorna questo documento ogni volta che lo ritieni necessario, anche durante un’attività. Se cambiano una decisione, un risultato, un ostacolo o la prossima azione, annota subito cosa è cambiato e come verificarlo. Chi subentra deve poter ripartire da qui senza consultare la chat.

**20 dicembre 2026 · In sviluppo, in attesa di revisione.** Il gruppo di prova è composto da un master e due giocatori. L’obiettivo è completare e riprendere una partita senza perdita di dati, azioni duplicate o informazioni riservate esposte. Il sito già online può eseguire una versione precedente. Verificare sempre lo SHA distribuito prima di invitare i tester.

## Da dove ripartire

1. Leggere [AGENTS.md](AGENTS.md), [CONTRIBUTING.md](CONTRIBUTING.md) e i [criteri BETA approvati](https://github.com/TopolinoCamperino/dungeonspace/blob/03ad24e34007558ecc3790492935216a9dddb38c/docs/beta-base.md). Per le decisioni precedenti consultare [progetto](DungeonSpace-progetto.md), [roadmap](docs/roadmap.md) e [architettura](docs/adr/0003-beta-privata.md).
2. Eseguire `git status -sb`, `git fetch origin` e `git log -1 --oneline origin/main`. Confrontare con [PR aperte](https://github.com/TopolinoCamperino/dungeonspace/pulls) e [azioni GitHub](https://github.com/TopolinoCamperino/dungeonspace/actions). La fotografia qui sotto parte da `a30f482` ([#86](https://github.com/TopolinoCamperino/dungeonspace/pull/86)). I link alle revisioni permettono di consultare anche file assenti su main.
3. **Prossima attività** — proseguire su telefono dalla bozza fino al primo salvataggio, apprendimento di un incantesimo e ricarica. Confrontare nome, classe, note manuali, incantesimo e revisione. Verificare che un secondo giocatore non possa modificare la scheda. Per la scheda partire dalla [#105](https://github.com/TopolinoCamperino/dungeonspace/pull/105), per la navigazione dalla [#116](https://github.com/TopolinoCamperino/dungeonspace/pull/116) finché sono in revisione. Aggiornare le revisioni di collaudo dopo le modifiche.
4. Usare un branch `codex/` per funzionalità. Controllare il diff e la cronologia per dati riservati, fare il commit, eseguire `pnpm feature:finish`, verificare lo SHA remoto e aprire una PR in bozza dichiarando la base. Attendere CI e revisione. Nessun push diretto su main o merge senza revisione.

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
| Collaudo | [#98](https://github.com/TopolinoCamperino/dungeonspace/pull/98) → [#103](https://github.com/TopolinoCamperino/dungeonspace/pull/103) → [#104](https://github.com/TopolinoCamperino/dungeonspace/pull/104) → [#113](https://github.com/TopolinoCamperino/dungeonspace/pull/113) → [#114](https://github.com/TopolinoCamperino/dungeonspace/pull/114) → [#117](https://github.com/TopolinoCamperino/dungeonspace/pull/117) | La [#110](https://github.com/TopolinoCamperino/dungeonspace/pull/110) parte dalla [#104](https://github.com/TopolinoCamperino/dungeonspace/pull/104). I suoi due script della partita privata sono ripresi nella [#113](https://github.com/TopolinoCamperino/dungeonspace/pull/113). Confrontare i diff prima di integrare. |

## Cosa è stato provato

- **20 dicembre · Scheda e compendio su telefono.** Nella copia precedente a 360 × 800 il ritorno richiedeva circa cinque schermate di scorrimento. La [#116](https://github.com/TopolinoCamperino/dungeonspace/pull/116) (`codex/08-mobile-sheet-navigation`, `b4409a1`) aggiunge «Consulta il compendio» e «Vai alle schede». La [#117](https://github.com/TopolinoCamperino/dungeonspace/pull/117) (`codex/30-mobile-rehearsal`, `f19532f`) combina questa navigazione con le revisioni #105, #108 e #112. Superate in locale le due prove mirate su Chromium, Firefox e WebKit con giocatore e risposte simulate. Da tastiera il focus passa al pannello richiesto. Con il tocco si ritrovano nome e classe dopo aver consultato una voce. La bozza resta in memoria nella stessa pagina. Restano da verificare dispositivo fisico e salvataggio nel percorso mobile.
- [Prova integrata della PR 117 superata](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50621161579) su `f19532f`. Superati 36 test unitari, 21 prove Chromium e 38 tra Firefox e WebKit, con quattro prove saltate. Il [tentativo su `19fd397`](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50620552619) si era fermato al secondo accesso del master con errore 429. Il collaudo ora rispetta l’intervallo di un secondo tra invii allo stesso indirizzo configurato nel progetto temporaneo. Verificati cinque accessi via Mailpit, tre browser autenticati, ripristino del secondo round, ritrasmissione del danno e revoca. Nessuna modifica ai limiti del servizio remoto.
- [Prova integrata della PR 113](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50615929812) su `e42a5d0`. La copia combina [#111](https://github.com/TopolinoCamperino/dungeonspace/pull/111), [#108](https://github.com/TopolinoCamperino/dungeonspace/pull/108), [#112](https://github.com/TopolinoCamperino/dungeonspace/pull/112) e [#105](https://github.com/TopolinoCamperino/dungeonspace/pull/105). Superati 19 test Chromium e 34 tra Firefox e WebKit, con quattro prove saltate. Su Supabase locale con dati sintetici verificati inviti, tre browser autenticati, visibilità, movimenti, turni, PF, tiro condiviso, chat riservata, diario individuale e revoca. Dopo la perdita della conferma il master ricarica e ritenta il danno. Il controllo confronta revisione, PF, origini e incantesimi. La copia isolata del secondo round conserva scheda e posizioni.
- Prova privata locale della stessa composizione con PGlite e Chromium. Il master vede 865 voci, il giocatore 360. Verificati due PG, note manuali, incantesimi, avversario, ritiro delle fonti e nuova sessione. Le identità sono simulate. Il test autenticato in CI usa dati inventati.
- [Collaudo della posta locale superato](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50618308157) su `b114301`. Cinque accessi dal modulo con cinque nuovi messaggi in Mailpit per tre utenti, incluso il rientro in un altro browser. La registrazione pubblica viene respinta. L’errore 422 osservato su `b4fa944` e `4d26133` persisteva dopo il cambio di indirizzi. Nel progetto temporaneo è stato risolto abilitando il provider email con `auth.email.enable_signup = true` e mantenendo `auth.enable_signup = false`. Prima del rilascio verificare separatamente il provider remoto, il recapito esterno e le destinazioni di rientro.

## Come ripetere il collaudo

Usare un clone completo con Node 24 o 26, pnpm 11.25.0, Git e tar. Il branch di collaudo contiene lo script che assembla una copia temporanea. Avviare direttamente il suo client mostrerebbe solo una parte delle modifiche. Eseguire i comandi PowerShell seguenti dalla radice del clone. Il checkout corrente rimane invariato.

```powershell
$work = Join-Path $env:TEMP ("ds-review-" + [guid]::NewGuid())
git worktree add --detach $work f19532f8f30d66b9f46c7d05228098969eb1dc88
if ($LASTEXITCODE -ne 0) { throw "Revisione del collaudo assente" }
Push-Location $work
try {
  $build = node scripts/rehearse-beta.mjs
  if ($LASTEXITCODE -ne 0) { throw "Composizione fallita" }
  Set-Location $build
  Write-Output $build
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

Per ripetere solo le due prove di navigazione dalla copia combinata usare `pnpm exec playwright test access.spec mobile-catalog.spec -g "il giocatore consulta"`.

La copia in `$build` è temporanea. Tenere le modifiche permanenti nei branch sorgente. Dopo la prova si può rimuovere il solo worktree pulito con `git worktree remove $work`. Per Auth e ripristino seguire il [workflow integrato](https://github.com/TopolinoCamperino/dungeonspace/blob/f19532f8f30d66b9f46c7d05228098969eb1dc88/.github/workflows/rehearsal.yml) e la [guida](https://github.com/TopolinoCamperino/dungeonspace/blob/f19532f8f30d66b9f46c7d05228098969eb1dc88/docs/beta-rehearsal.md). Il workflow parte su push ai branch elencati. Verificare esplicitamente la presenza della prova integrata oltre a Verifica e Supabase locale. La copia usa trasformazioni testuali che richiedono un aggiornamento quando cambiano i sorgenti.

## Dati autorizzati per la prova

Fonte unica [5etools-src alla revisione fissata](https://github.com/5etools-mirror-3/5etools-src/tree/01b77a4f43acd1de2822250d1046f1a4d83334ec/data). Solo Player’s Handbook (XPHB), Dungeon Master’s Guide (XDMG) e Monster Manual (XMM) del regolamento 2024. XMM è stato pubblicato nel 2025. Niente recupero automatico da altre edizioni o supplementi. La verifica SRD 5.2.1 riguarda i campi selezionati. Le 2.983 voci dell’indice privato e le 865 del pacchetto hanno ambiti diversi. Il pacchetto non contiene il testo integrale dei manuali.

Dalla copia combinata seguire la [procedura del catalogo](https://github.com/TopolinoCamperino/dungeonspace/blob/488d28bf275cfd8b7962a68a23621bcfd59fb4a1/docs/catalog-audit.md). Per rigenerare il pacchetto usare `pnpm catalog:stage` con rete e Python con `pypdf==6.21.4`, poi `pnpm catalog:verify PERCORSO_CARTELLA` e `node scripts/test-private-party.mjs PERCORSO_CARTELLA`. Usare un percorso assoluto esterno al repository. Prima di ogni attivazione persistente controllare manifesto, attribuzioni, provenienza, permessi, ritiro e ripristino. Nessun pacchetto privato, segreto, codice di invito o link di accesso nei commit, nei log o in CI.

## Lavoro ancora aperto

- [ ] Confrontare accesso, campagne e tavolo con i tre mockup. Uniformare editor, compendio, schede, diario, chat, finestre, caricamento, errori e stati vuoti. Provare tastiera, schermi stretti, leggibilità e movimento ridotto.
- [ ] Completare la revisione delle PR, risolvere sovrapposizioni e portare le verifiche della copia temporanea sul codice integrato. Ripetere tutti i test sullo SHA effettivo. Controllare riferimenti indiretti, esportazioni, cronologia e separazione dei contenuti master.
- [ ] Verificare [rilascio privato](docs/beta.md), elenco e ordine delle migrazioni, provisioning del primo proprietario e account su invito. Provare [ripristino](docs/restore.md) e rollback isolati, inclusi Auth, permessi e file. Controllare quote e monitoraggio. Non distribuire la copia temporanea.
- [ ] Preparare per i tester identificativo della build, ambiente, istruzioni di accesso, problemi noti e modalità di segnalazione. Verificare l’email reale sul dominio privato, inviti distinti, rifiuto di estranei e riuso del codice.
- [ ] Il proprietario ha offerto una prova sul campo. Quando l’ambiente sarà pronto, chiedere un master e due giocatori su dispositivi diversi. Prima partita con mappa autorizzata, porta, ostacolo, due pedine, nemico, dadi, chat, diario privato, perdita di rete, chiusura, riepilogo e appuntamento. Seconda partita dallo stato salvato. Misurare ripresa, duplicati e visibilità dopo revoca. Compilare il [verbale anonimo](docs/beta-review.md) e confrontare i criteri BETA prima di ampliare il gruppo.
- [ ] Dopo i test rivalutare riconoscimento automatico delle mappe, illuminazione, visione automatica, piani collegati, miniature avanzate, automazioni estese e altre fonti.

## Aggiornamento del passaggio di consegne

A ogni consegna significativa aggiornare data, revisione, branch e PR, prove con link ai risultati, limiti, eventuali blocchi e prima azione utile. Distinguere il codice in revisione dalla versione distribuita. Conservare le decisioni tecniche nei documenti specifici e la cronologia delle modifiche in Git.
