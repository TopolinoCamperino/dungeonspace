# Beta privata per i primi test

La priorità è la solidità della partita con un master e due giocatori. Questo perimetro precede le estensioni della [roadmap](roadmap.md). Applicare [Il Grimorio Sommerso](../DESIGN.md) a tutti i flussi. La build è pronta per i tester quando il percorso seguente è ripetibile su un ambiente privato con tre account separati.

## Catalogo

Fonte unica per i dati dei manuali, [5etools-src alla revisione fissata](https://github.com/5etools-mirror-3/5etools-src/blob/01b77a4f43acd1de2822250d1046f1a4d83334ec/data/books.json). La famiglia di regole è 2024. L’anno di pubblicazione è un dato distinto.

| Codice | Manuale | Pubblicazione |
|---|---|---|
| XPHB | Player’s Handbook | 17 settembre 2024 |
| XDMG | Dungeon Master’s Guide | 12 novembre 2024 |
| XMM | Monster Manual | 18 febbraio 2025 |

Applicare la lista chiusa in importazione, ricerca, selezione delle fonti, schede ed esportazioni. Verificare anche i riferimenti indiretti. Segnalare quelli mancanti senza recuperare automaticamente altre edizioni o supplementi. Conservare per ogni voce fonte, revisione, identificativo e percorso. Seguire la [verifica dei contenuti](catalog-audit.md) prima di distribuire i dati. Tenere il campione sintetico confinato ai test. Escludere dai client dei giocatori informazioni riservate al master.

## Prova di accettazione

- [ ] Il master apre una campagna privata. Due giocatori entrano con inviti distinti. Un estraneo e il riuso del codice vengono respinti.
- [ ] Ogni giocatore può trovare le voci consentite, compilare la propria scheda, lanciare dadi e consultare chat e diario. Verificare l’assenza di fonti esterne ai tre manuali.
- [ ] Il master prepara una mappa a griglia con una porta e un ostacolo, assegna le due pedine e configura un nemico. I giocatori vedono solo quanto condiviso anche dopo un rientro.
- [ ] Il gruppo compie un movimento consentito, prova un passaggio vietato, apre la porta e completa un round. Verificare sul secondo client turno, posizioni, PF e risultati dei tiri.
- [ ] Interrompere la rete durante un’azione e ritentare. Controllare che danno e turno avanzino una sola volta. Riaprire su un secondo dispositivo e confrontare lo stato salvato.
- [ ] Concludere la sessione, salvare il riepilogo, fissare il prossimo incontro e rientrare. Revocare un membro e controllare che perda l’accesso anche dopo ricarica.
- [ ] Identificare build e ambiente, documentare i risultati, i problemi aperti e le istruzioni per i tester senza includere dati privati. Verificare il recupero su ambiente isolato.

## Dopo i primi test

Rinviare riconoscimento automatico delle mappe, illuminazione dinamica, visione automatica, piani collegati, personalizzazione avanzata delle miniature, automazioni estese di regole e ampliamento del catalogo. Mantenere il percorso manuale 2D completo e verificare la compatibilità delle viste 3D già disponibili.
