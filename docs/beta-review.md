# Verifica della beta privata

19 dicembre 2026 · [Checklist delle 30 issue](roadmap.md) · [Stato aggiornato](https://github.com/TopolinoCamperino/dungeonspace/issues)

**Aggiornamento del 20 dicembre** — la registrazione è libera in anteprima. Le campagne restano su invito. Vedere [BETA.md](../BETA.md). Le prove automatiche rendono riproducibili i flussi principali. Per ampliare il gruppo mancano le due partite reali, i dispositivi fisici e il collaudo operativo completo.

## Prove e limiti

| Ambito | Prova disponibile | Verifica ancora necessaria |
|---|---|---|
| Consegna | [CI di main](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50459799825), Chromium, Firefox e WebKit | Protezioni GitHub e revisione ordinaria dopo la checklist |
| Hosting | [Primo rilascio Pages Free](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50460439248), HTTP 200 su / e /access | Accesso del primo proprietario e ricezione email |
| Tavolo | [Due browser autenticati](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50458859103), riallineamento in 630 ms in una prova | Ripartenza del servizio e ripresa sotto 5 s su un secondo dispositivo |
| Campagna | [Tre identità sintetiche](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50460976462), visibilità, danno idempotente, pausa e riepilogo | Partita completa con due giocatori reali |
| Catalogo | Import ripetibile su tre voci originali e filtri lato server | Licenze, versioni e pubblicazione persistente delle fonti abilitate |
| Scene | Bozza, anteprima, revisione e vista raster distinta per destinatario | Unione muri, allineamento varianti, pedine sul renderer, rete e cache dopo revoca |
| Riconoscimento | [24 casi sintetici](https://github.com/TopolinoCamperino/dungeonspace/actions/runs/50461409353) | Confronto Auto-Wall e tempo umano. Restare in modalità manuale per ogni categoria |
| Prestazioni | [200 azioni locali](performance.md), p95 di 343 ms dopo il riuso della scena | Sei utenti nella stessa regione, GPU integrata, 40 token, 300 segmenti, 4096² e stabilità prolungata |
| Operatività | [Soglie statiche](beta.md) e [procedura di recupero isolata](restore.md) | Monitoraggio remoto, ripristino completo e rollback su ambiente separato |

## Verbale per le due sessioni

Prima di confermare gli appuntamenti, completare i dati della [guida per il gruppo](beta-tester.md) con la versione verificata e comunicare in privato il canale di assistenza. Registrare i dati senza email, codici d’invito, token, chat private o mappe del gruppo. Allegare i risultati all’[issue DS-30](https://github.com/TopolinoCamperino/dungeonspace/issues/35).

| Dato | Sessione 1 | Sessione 2 |
|---|---|---|
| Stato | Da svolgere | Da svolgere |
| Build, browser e dispositivi | — | — |
| Minuti di preparazione e correzioni del master | — | — |
| Interruzioni, secondi di ripresa e duplicati | — | — |
| Vista privata, documento e revoca dopo rientro | — | — |
| Passaggi al 2D e motivo | — | — |
| Stato finale, riepilogo e appuntamento successivo | — | — |

Prima della prima prova selezionare una mappa autorizzata con variante priva di segreti. Preparare una porta, un passaggio vietato e un documento per un solo giocatore. Verificare l’assenza di informazioni riservate sul secondo client e ripetere dopo disconnessione. Durante la seconda prova ripartire dallo stato salvato e confrontare turno, PF, diario e visibilità. Registrare separatamente eventuali interventi manuali.

Riconsiderare illuminazione dinamica, visibilità automatica e piani collegati dopo le due sessioni. Nessuna estensione del piano Cloudflare è prevista.
