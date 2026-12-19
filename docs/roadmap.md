# Roadmap di DungeonSpace

18 dicembre 2026 · [Piano di sviluppo](../DungeonSpace-progetto.md) · [Decisioni tecniche](adr/0001-tavolo-locale.md) · [Issue aperte](https://github.com/TopolinoCamperino/dungeonspace/issues)

[Stato delle prove e decisione sulla beta](beta-review.md)

## Sequenza di lavoro iniziale

**Interfaccia guidata e coerenza visiva · [DS-26](https://github.com/TopolinoCamperino/dungeonspace/issues/31)**. Applicare i [criteri di interfaccia](../DungeonSpace-progetto.md#organizzazione-dellinterfaccia) durante ciascuna fase. Partire da accesso e inviti, proseguire con campagne, preparazione della mappa, tavolo, scheda e diario. Raccogliere le difficoltà osservate in DS-23 e nelle due sessioni DS-30.

1. **Consolidare il prototipo.** DS-08 coordina le revisioni. DS-09 riunisce i documenti. DS-01 completa i controlli di consegna. L'installazione da lockfile su Node 26.13.1 e pnpm 11.25.0 ha superato 4 test unitari, tipi, build e 4 test Chromium su `b78666d`.
2. **Proteggere la partita.** Dopo DS-01, avviare DS-02 per identità e permessi e DS-03 per la geometria. DS-04 può avanzare sulla scena. DS-05 richiede entrambi i contratti. DS-06 verifica la ripresa in due browser.
3. **Preparare la prima partita privata.** Catalogo e campagne possono procedere in parallelo dopo DS-02. La prova completa DS-23 richiede sia lo scontro sia la visibilità privata.
4. **Decidere la beta.** DS-25 richiede una decisione documentata per categoria. Se il riconoscimento fallisce, resta disponibile la preparazione manuale. DS-30 raccoglie i risultati delle due sessioni e delle prove operative.

## Come leggere la tabella

Ogni riga rimanda ai criteri di accettazione e alle prove dell’issue. Le dipendenze indicano i prerequisiti funzionali per chiuderla. Le basi Git delle PR possono avere un ordine diverso. Le priorità sono alte per P0–P1, medie per la prima partita P2–P4 e successive per la beta P5–P6. A e B sono referenti proposti secondo il piano. I codici C01–C71 seguono l’ordine delle caselle nella verifica del 18 dicembre. Le issue sono la fonte aggiornata sullo stato dei controlli.

| Fase | Issue | Dipende da | Referente | Controlli |
|---|---|---|---|---|
| P0 | [DS-08 · Coordinare revisioni, protezioni e integrazione delle PR](https://github.com/TopolinoCamperino/dungeonspace/issues/6) | — | A | C01, C02, C04, C05, C06, C07 |
| P0 | [DS-09 · Allineare piano, README e registro delle decisioni](https://github.com/TopolinoCamperino/dungeonspace/issues/7) | — | B | C03, C08, C09, C10, C11, C15 |
| P0 | [DS-01 · Completare i controlli di consegna e la CI](https://github.com/TopolinoCamperino/dungeonspace/issues/8) | — | A | C13, C14, C16, C17 |
| P0 | [DS-02 · Proteggere le campagne con inviti monouso e policy Supabase](https://github.com/TopolinoCamperino/dungeonspace/issues/9) | [DS-01](https://github.com/TopolinoCamperino/dungeonspace/issues/8) | A | C19, C20, C21, C22 |
| P1 | [DS-03 · Versionare la geometria e completare le collisioni](https://github.com/TopolinoCamperino/dungeonspace/issues/10) | [DS-01](https://github.com/TopolinoCamperino/dungeonspace/issues/8) | B | C23, C26, C27 |
| P1 | [DS-04 · Consolidare camera, selezione e accessibilità della scena](https://github.com/TopolinoCamperino/dungeonspace/issues/11) | [DS-03](https://github.com/TopolinoCamperino/dungeonspace/issues/10) | B | C24, C25, C28 |
| P1 | [DS-05 · Rendere persistenti e idempotenti i comandi del tavolo](https://github.com/TopolinoCamperino/dungeonspace/issues/12) | [DS-02](https://github.com/TopolinoCamperino/dungeonspace/issues/9), [DS-03](https://github.com/TopolinoCamperino/dungeonspace/issues/10) | A | C29, C31, C32 |
| P1 | [DS-06 · Ripristinare turno, porta e posizioni dopo una disconnessione](https://github.com/TopolinoCamperino/dungeonspace/issues/13) | [DS-04](https://github.com/TopolinoCamperino/dungeonspace/issues/11), [DS-05](https://github.com/TopolinoCamperino/dungeonspace/issues/12) | A | C30, C33, C34 |
| P2 | [DS-07 · Importare un catalogo autorizzato e riproducibile](https://github.com/TopolinoCamperino/dungeonspace/issues/14) | [DS-02](https://github.com/TopolinoCamperino/dungeonspace/issues/9) | A | C12, C39, C40, C41 |
| P2 | [DS-10 · Gestire campagne private, membri e home](https://github.com/TopolinoCamperino/dungeonspace/issues/15) | [DS-02](https://github.com/TopolinoCamperino/dungeonspace/issues/9) | B | C35 |
| P2 | [DS-11 · Filtrare il compendio per campagna e versione](https://github.com/TopolinoCamperino/dungeonspace/issues/16) | [DS-07](https://github.com/TopolinoCamperino/dungeonspace/issues/14), [DS-10](https://github.com/TopolinoCamperino/dungeonspace/issues/15) | B | C42 |
| P2 | [DS-12 · Pianificare, sospendere e riprendere le sessioni](https://github.com/TopolinoCamperino/dungeonspace/issues/17) | [DS-06](https://github.com/TopolinoCamperino/dungeonspace/issues/13), [DS-10](https://github.com/TopolinoCamperino/dungeonspace/issues/15), [DS-11](https://github.com/TopolinoCamperino/dungeonspace/issues/16) | A | C36, C37 |
| P2 | [DS-13 · Condividere diario e documenti con permessi individuali](https://github.com/TopolinoCamperino/dungeonspace/issues/18) | [DS-12](https://github.com/TopolinoCamperino/dungeonspace/issues/17) | B | C38 |
| P3 | [DS-14 · Implementare la scheda manuale e le formule versionate](https://github.com/TopolinoCamperino/dungeonspace/issues/19) | [DS-10](https://github.com/TopolinoCamperino/dungeonspace/issues/15) | B | C43, C45 |
| P3 | [DS-15 · Guidare la creazione e collegare il compendio alla scheda](https://github.com/TopolinoCamperino/dungeonspace/issues/20) | [DS-11](https://github.com/TopolinoCamperino/dungeonspace/issues/16), [DS-14](https://github.com/TopolinoCamperino/dungeonspace/issues/19) | B | C44 |
| P3 | [DS-16 · Separare personaggi, istanze dei mostri e token](https://github.com/TopolinoCamperino/dungeonspace/issues/21) | [DS-06](https://github.com/TopolinoCamperino/dungeonspace/issues/13), [DS-14](https://github.com/TopolinoCamperino/dungeonspace/issues/19) | A | C46 |
| P3 | [DS-17 · Registrare chat e tiri con destinatari autorizzati](https://github.com/TopolinoCamperino/dungeonspace/issues/22) | [DS-12](https://github.com/TopolinoCamperino/dungeonspace/issues/17) | A | C47 |
| P3 | [DS-18 · Completare il ciclo di combattimento e la ripresa](https://github.com/TopolinoCamperino/dungeonspace/issues/23) | [DS-13](https://github.com/TopolinoCamperino/dungeonspace/issues/18), [DS-15](https://github.com/TopolinoCamperino/dungeonspace/issues/20), [DS-16](https://github.com/TopolinoCamperino/dungeonspace/issues/21), [DS-17](https://github.com/TopolinoCamperino/dungeonspace/issues/22) | A | C48, C49 |
| P4 | [DS-19 · Conservare mappe private e varianti autorizzate](https://github.com/TopolinoCamperino/dungeonspace/issues/24) | [DS-02](https://github.com/TopolinoCamperino/dungeonspace/issues/9), [DS-07](https://github.com/TopolinoCamperino/dungeonspace/issues/14) | A | C50 |
| P4 | [DS-20 · Calibrare mappe e modificare muri e porte](https://github.com/TopolinoCamperino/dungeonspace/issues/25) | [DS-03](https://github.com/TopolinoCamperino/dungeonspace/issues/10), [DS-19](https://github.com/TopolinoCamperino/dungeonspace/issues/24) | B | C51, C52 |
| P4 | [DS-21 · Generare e pubblicare scene 3D revisionabili](https://github.com/TopolinoCamperino/dungeonspace/issues/26) | [DS-04](https://github.com/TopolinoCamperino/dungeonspace/issues/11), [DS-20](https://github.com/TopolinoCamperino/dungeonspace/issues/25) | B | C53, C54 |
| P4 | [DS-22 · Filtrare la scena per giocatore e gestire la nebbia](https://github.com/TopolinoCamperino/dungeonspace/issues/27) | [DS-05](https://github.com/TopolinoCamperino/dungeonspace/issues/12), [DS-13](https://github.com/TopolinoCamperino/dungeonspace/issues/18), [DS-21](https://github.com/TopolinoCamperino/dungeonspace/issues/26) | A | C55 |
| P4 | [DS-23 · Collaudare la prima partita privata completa](https://github.com/TopolinoCamperino/dungeonspace/issues/28) | [DS-18](https://github.com/TopolinoCamperino/dungeonspace/issues/23), [DS-22](https://github.com/TopolinoCamperino/dungeonspace/issues/27) | B | C56 |
| P5 | [DS-24 · Importare UVTT e gestire le elaborazioni delle mappe](https://github.com/TopolinoCamperino/dungeonspace/issues/29) | [DS-21](https://github.com/TopolinoCamperino/dungeonspace/issues/26) | A | C57, C59 |
| P5 | [DS-25 · Misurare il riconoscimento su 24 mappe autorizzate](https://github.com/TopolinoCamperino/dungeonspace/issues/30) | [DS-23](https://github.com/TopolinoCamperino/dungeonspace/issues/28), [DS-24](https://github.com/TopolinoCamperino/dungeonspace/issues/29) | B | C58, C60, C61 |
| P6 | [DS-26 · Verificare accessibilità e compatibilità dei dispositivi](https://github.com/TopolinoCamperino/dungeonspace/issues/31) | [DS-23](https://github.com/TopolinoCamperino/dungeonspace/issues/28) | B | C62 |
| P6 | [DS-27 · Misurare caricamento, latenza e stabilità grafica](https://github.com/TopolinoCamperino/dungeonspace/issues/32) | [DS-23](https://github.com/TopolinoCamperino/dungeonspace/issues/28) | B | C18, C63, C64, C65 |
| P6 | [DS-28 · Separare gli ambienti e monitorare consumi ed errori](https://github.com/TopolinoCamperino/dungeonspace/issues/33) | [DS-05](https://github.com/TopolinoCamperino/dungeonspace/issues/12), [DS-19](https://github.com/TopolinoCamperino/dungeonspace/issues/24) | A | C67, C68 |
| P6 | [DS-29 · Provare ripristino e ritorno alla versione precedente](https://github.com/TopolinoCamperino/dungeonspace/issues/34) | [DS-28](https://github.com/TopolinoCamperino/dungeonspace/issues/33) | A | C69, C70 |
| P6 | [DS-30 · Validare la beta in due sessioni e decidere il rilascio](https://github.com/TopolinoCamperino/dungeonspace/issues/35) | [DS-23](https://github.com/TopolinoCamperino/dungeonspace/issues/28), [DS-25](https://github.com/TopolinoCamperino/dungeonspace/issues/30), [DS-26](https://github.com/TopolinoCamperino/dungeonspace/issues/31), [DS-27](https://github.com/TopolinoCamperino/dungeonspace/issues/32), [DS-29](https://github.com/TopolinoCamperino/dungeonspace/issues/34) | A | C66, C71 |
