# Consolidamento delle PR di DungeonSpace

> **Documento storico.** Serve solo a recuperare contributi dalle PR precedenti alla #133, che ne ha riunite 27. Le indicazioni su anteprima, Windows, avvio dei rilasci e numero di migrazioni sono superate. Per lavorare seguire [Come si lavora](flusso.md) e verificare lo stato su GitHub.

Fotografia del 20 dicembre 2026, prima della PR che aggiunge questo piano. Base `origin/main` a `a30f482`. Tutte le 44 PR erano bozze, 11 verso main e 33 verso un altro branch. La tabella riporta la base GitHub dichiarata. I gruppi seguono anche i merge già presenti nella storia Git.

## Decisione proposta

Sospendere l’estensione delle catene e iniziare dalla revisione della #111 e della #105. Dedicare un collaboratore al tavolo e l’altro al catalogo, con possibilità di scambiarsi le revisioni. Evitare sia 44 merge indipendenti sia un unico merge della #129 da 93 file. Le integrazioni già costruite permettono di riutilizzare le risoluzioni dei conflitti.

La storia della #111 contiene 10 punte di PR, quella della #122 ne contiene 28 e quella della #129 ne contiene 33, contando sempre la PR stessa. Le altre 11 richiedono una decisione separata. La presenza di un commit nella storia non garantisce che una modifica sia rimasta intatta.

Al rilevamento, 41 PR avevano esito positivo per Verifica e Supabase locale sull’ultimo SHA negli eventi pull_request. Anche Mappe sintetiche era verde su #125 e #126. Nessuna esecuzione PR trovata per #1. Controlli ancora in coda per #128 e #129. Ricontrollare su GitHub prima di ogni decisione. Questi esiti riguardano le basi di allora.

## Ordine di lavoro

### A. Tavolo, inviti e accesso — 10 PR

Rivedere #94 → #95 → #96 → #97 → #98 → #106, poi #90 → #107 e #87. Usare #111 come punto di integrazione. La simulazione di #106 con #107 segnala conflitti in `apps/web/access.tsx`, `scripts/test-scope.mjs` e `tests/e2e/access.spec.ts`. Anche #87 tocca lo stesso test di ambito. Verificare nella #111 i due percorsi di accesso, la perdita di conferma a tre account e il movimento del muro. Non ricreare manualmente i merge già risolti.

### B. Catalogo e schede — 7 PR

Rivedere #92 → #93 → #99 → #100 → #101 → #102 → #105. Verificare con dati sintetici visibilità per ruolo, esportazione, fonti e separazione tra note e incantesimi. La fusione simulata di #105 con #111 è pulita. Dopo A, rivalutare il diff di B contro main aggiornato e provare entrambe le funzioni insieme.

### C. Prova integrata — 11 PR aggiuntive

Dopo A e B, usare #122 come punto di integrazione. Rivedere #108 per la revoca, #109 → #112 per ripetizione delle azioni e iniziativa, #116 per la navigazione e #103 → #104 → #113 → #114 → #117 → #119 per la prova a tre utenti. Verificare il ripristino, il ritiro delle fonti, il salvataggio mobile e i permessi sulla build comune. La base dichiarata #116 da sola non descrive tutto ciò che entra nella #122.

### D. Windows e correzioni finali — 5 PR

Dopo C, procedere con #123 → #126 → #127 → #128 → #129. Controllare zoom, selezione della scheda e isolamento delle bozze del diario tra utenti. Per #126 confrontare anche #125. Per #128 confrontare #124 e aggiornare le indicazioni di consegna al commit effettivo. Conservare le regole di revisione e della BETA. Per i workflow mantenere [Ubuntu standard di GitHub](runner.md) anche quando si recuperano modifiche dai vecchi branch Windows. Ricontrollare i conflitti con la PR che introduce questo piano.

**Prima della #126 fermarsi per la verifica di rilascio.** Modificare `beta.yml` su main può attivare la pubblicazione dopo Verifica. La #129 contiene 26 migrazioni, mentre il controllo in `beta.yml` ne elenca ancora 17. Esaminare in ordine le nove nuove migrazioni, dall’introduzione del catalogo alla pulizia dell’iniziativa. Provare applicazione da zero, aggiornamento e ripristino su dati sintetici. Concordare separatamente il rilascio e l’aggiornamento dell’elenco e della verifica finale della cronologia. Conservare i controlli. Se il rilascio deve attendere, separare le modifiche a beta.yml prima del merge. Verificare che ogni job usi `ubuntu-latest`.

### E. Contributi esterni alla catena — 4 PR

- #88 → #89. La #89 si combina con #129 senza conflitti testuali. Rivedere in ordine e collaudare allineamento a due e tre punti insieme all’editor della #87.
- #91. Conservare criteri e riferimenti visivi della BETA. Risolvere il conflitto in README.md con #129 e controllare i collegamenti della guida.
- #120. La simulazione con #129 è pulita. Verificare la guida dei tester contro la versione consolidata e le istruzioni della #128 prima di invitare utenti.

### F. Decisioni esplicite — 7 PR

| PR | Azione proposta prima di una chiusura |
| --- | --- |
| #1 | Conflitti con main nei due documenti iniziali. Confrontare le differenze con la documentazione corrente e recuperare eventuali requisiti mancanti. |
| #110 | Confrontare con #113 e #122. I file party-browser.mjs e test-private-party.mjs coincidono tra #110 e #113. Con #129 restano conflitti nel workflow rehearsal, nella guida e nello script. Recuperare solo eventuali prove mancanti. |
| #115 → #118 → #124 | #128 riprende la guida. Confrontare BETA.md, README.md e AGENTS.md, conservare le istruzioni ancora valide e collegare il risultato alle tre PR. |
| #125 | #126 riprende la configurazione Windows con modifiche a Mailpit e ripristino. Verificare le differenze dei workflow e degli script. Evitare un secondo passaggio della beta su main. |
| #121 | Proposta superata. Tutti i collaboratori possono integrare le proprie PR secondo [CONTRIBUTING.md](../CONTRIBUTING.md). |

## Verifica di ogni passaggio

1. Aggiornare le PR e gli SHA. Confrontare ogni contributo con la sua base e il risultato aggregato con main. Per riprodurre le simulazioni usare `git merge-tree --write-tree <base> <punta>` senza modificare il checkout. In caso di SHA cambiato rifare il confronto.
2. Concordare la destinazione della PR di integrazione prima di cambiarne la base. Se il diff è troppo grande, integrare prima i prefissi già revisionati e verificare il residuo. Preservare gli antenati, ripetere `pnpm verify` e attendere la CI verde sulla nuova base prima del merge.
3. Dopo l’integrazione controllare ogni SHA con `git merge-base --is-ancestor <sha> origin/main` e verificare il comportamento finale. Per modifiche riprese senza la stessa storia confrontare i file e i test. Documentare la copertura prima di proporre la chiusura delle PR rimaste aperte.
4. Aggiornare le basi dipendenti, verificare i worktree e concordare la pulizia dei branch. Riesaminare il numero di PR attive a ogni gruppo fino a tornare entro sei.

## Inventario iniziale

| PR | SHA | Base | Gruppo | Obiettivo |
| --- | --- | --- | --- | --- |
| [#1](https://github.com/TopolinoCamperino/dungeonspace/pull/1) | ebf2319 | main | F | Documentazione progettuale DungeonSpace |
| [#87](https://github.com/TopolinoCamperino/dungeonspace/pull/87) | 7b1e6b9 | main | A | Spostare segmenti e singoli estremi sulla mappa |
| [#88](https://github.com/TopolinoCamperino/dungeonspace/pull/88) | 071b5cf | main | E | Allineare la variante giocatore con due punti comuni |
| [#89](https://github.com/TopolinoCamperino/dungeonspace/pull/89) | bae0459 | #88 | E | Correggere le proporzioni della variante con tre punti comuni |
| [#90](https://github.com/TopolinoCamperino/dungeonspace/pull/90) | cdbddd9 | main | A | Accesso guidato e criteri visivi per DungeonSpace |
| [#91](https://github.com/TopolinoCamperino/dungeonspace/pull/91) | 03ad24e | main | E | Il Grimorio Sommerso e criteri per la beta privata |
| [#92](https://github.com/TopolinoCamperino/dungeonspace/pull/92) | f9766d3 | main | B | Verificare e importare in locale i tre manuali della beta |
| [#93](https://github.com/TopolinoCamperino/dungeonspace/pull/93) | a9de2fa | #92 | B | Limitare la beta ai tre manuali e verificare il compendio per ruolo |
| [#94](https://github.com/TopolinoCamperino/dungeonspace/pull/94) | 42fc293 | main | A | Tavolo 2D con mappa pubblicata e pedine della campagna |
| [#95](https://github.com/TopolinoCamperino/dungeonspace/pull/95) | f8d22d3 | #94 | A | Iniziativa, turni e PF sulla mappa di campagna |
| [#96](https://github.com/TopolinoCamperino/dungeonspace/pull/96) | 8374c56 | #95 | A | Prova a tre account con perdita della conferma di rete |
| [#97](https://github.com/TopolinoCamperino/dungeonspace/pull/97) | d033775 | #96 | A | Il Grimorio Sommerso nella dashboard delle campagne |
| [#98](https://github.com/TopolinoCamperino/dungeonspace/pull/98) | 4b239f0 | #97 | A | Il Grimorio Sommerso sul tavolo di campagna |
| [#99](https://github.com/TopolinoCamperino/dungeonspace/pull/99) | 5498433 | #93 | B | Verificare l’indice privato 2024 e i rimandi tra le voci |
| [#100](https://github.com/TopolinoCamperino/dungeonspace/pull/100) | 958f8e6 | #99 | B | Consultazione ed esportazione completa del compendio per ruolo |
| [#101](https://github.com/TopolinoCamperino/dungeonspace/pull/101) | dea5585 | #100 | B | Preparazione del pacchetto privato con verifica SRD 5.2.1 |
| [#102](https://github.com/TopolinoCamperino/dungeonspace/pull/102) | ceaf6b6 | #101 | B | Collegare le origini del personaggio al catalogo XPHB |
| [#103](https://github.com/TopolinoCamperino/dungeonspace/pull/103) | 10e7746 | #98 | C | Prova integrata della BETA con tre account su build compilata |
| [#104](https://github.com/TopolinoCamperino/dungeonspace/pull/104) | 2ede54b | #103 | C | Verificare i tre manuali durante partita, ripristino e ritiro |
| [#105](https://github.com/TopolinoCamperino/dungeonspace/pull/105) | 488d28b | #102 | B | Cercare e selezionare più incantesimi con fonti separate dalle note |
| [#106](https://github.com/TopolinoCamperino/dungeonspace/pull/106) | ac94151 | #98 | A | Gestire e revocare gli inviti in attesa dalla dashboard |
| [#107](https://github.com/TopolinoCamperino/dungeonspace/pull/107) | 4d8a34b | #90 | A | Accesso illustrato del Grimorio Sommerso |
| [#108](https://github.com/TopolinoCamperino/dungeonspace/pull/108) | 6df4d32 | #106 | C | Allineare la revoca degli inviti alla visibilità del master |
| [#109](https://github.com/TopolinoCamperino/dungeonspace/pull/109) | 6333e24 | #98 | C | Evitare danni e cure duplicati dopo una conferma persa |
| [#110](https://github.com/TopolinoCamperino/dungeonspace/pull/110) | 885bc9b | #104 | F | Verificare il grimorio della #105 dopo ripristino e ritiro |
| [#111](https://github.com/TopolinoCamperino/dungeonspace/pull/111) | 82b8390 | #106 | A | Risolvere i conflitti di accesso, dashboard ed editor |
| [#112](https://github.com/TopolinoCamperino/dungeonspace/pull/112) | ef116d6 | #109 | C | Azzerare l’iniziativa tra due scontri senza perdere lo storico |
| [#113](https://github.com/TopolinoCamperino/dungeonspace/pull/113) | e42a5d0 | #104 | C | Verificare insieme ingresso, inviti e incantesimi della BETA |
| [#114](https://github.com/TopolinoCamperino/dungeonspace/pull/114) | b114301 | #113 | C | Collaudare il percorso email di ogni partecipante |
| [#115](https://github.com/TopolinoCamperino/dungeonspace/pull/115) | c2cba99 | main | F | Passaggio di consegne della BETA nella radice del progetto |
| [#116](https://github.com/TopolinoCamperino/dungeonspace/pull/116) | b4409a1 | #111 | C | Passare dalla scheda al compendio e tornare alla bozza |
| [#117](https://github.com/TopolinoCamperino/dungeonspace/pull/117) | f19532f | #114 | C | Verificare su telefono il ritorno alla bozza con la classe scelta |
| [#118](https://github.com/TopolinoCamperino/dungeonspace/pull/118) | 53a8d3e | #115 | F | Aggiornare BETA.md dopo le prove mobili |
| [#119](https://github.com/TopolinoCamperino/dungeonspace/pull/119) | 8e2088a | #117 | C | Verificare salvataggio mobile, incantesimo e permessi tra giocatori |
| [#120](https://github.com/TopolinoCamperino/dungeonspace/pull/120) | 87bc6c9 | main | E | Preparare la guida per le due partite della BETA privata |
| [#121](https://github.com/TopolinoCamperino/dungeonspace/pull/121) | 13e8652 | main | F | Autorizzazione del proprietario per una singola PR con CI verde |
| [#122](https://github.com/TopolinoCamperino/dungeonspace/pull/122) | 12450f9 | #116 | C | Riunire le dipendenze BETA e collaudare il commit integrato |
| [#123](https://github.com/TopolinoCamperino/dungeonspace/pull/123) | a7a11f4 | #122 | D | Mantenere accessibile il ripristino dello zoom sui telefoni stretti |
| [#124](https://github.com/TopolinoCamperino/dungeonspace/pull/124) | e72062d | #118 | F | Aggiornare BETA con il collaudo del commit integrato e la guida ai tester |
| [#125](https://github.com/TopolinoCamperino/dungeonspace/pull/125) | 2bfaf83 | main | F | CI e rilasci sul runner self-hosted Windows X64 |
| [#126](https://github.com/TopolinoCamperino/dungeonspace/pull/126) | 3aca42d | #123 | D | Verificare la BETA integrata sul runner Windows |
| [#127](https://github.com/TopolinoCamperino/dungeonspace/pull/127) | 69f3085 | #126 | D | Mantenere la scheda scelta tra chat e diario |
| [#128](https://github.com/TopolinoCamperino/dungeonspace/pull/128) | a06d7dd | #127 | D | Conservare il passaggio di consegne sulla BETA Windows |
| [#129](https://github.com/TopolinoCamperino/dungeonspace/pull/129) | b8fe152 | #128 | D | Proteggere la bozza privata del diario durante l’anteprima |
