# ADR 0001 · Confini del tavolo locale

18 dicembre 2026 · Scelta applicata al prototipo b78666d

## Contesto

Prima di costruire il backend persistente vogliamo provare un incontro con due viste simultanee. La prova deve isolare i problemi di geometria e sincronizzazione.

## Decisioni e limiti

| Ambito | Prototipo verificato | Passaggio previsto |
|---|---|---|
| Servizio | Il plugin Vite accetta richieste sul loopback. Lo stato vive fino al riavvio. | DS-02 e DS-05 introducono Supabase, migrazioni e comandi transazionali. |
| Accesso | La chiave nel frammento del link abilita il DM. Tutti gli altri client controllano Lira. | DS-02 verifica invito e appartenenza. DS-22 filtra le viste prima della trasmissione. |
| Coordinate | Celle intere con origine zero, x verso destra e y verso il basso. F5 corrisponde a (5,4). | DS-03 versiona la geometria in millesimi di casella e verifica le trasformazioni inverse. |
| Rete | POST /table/command richiede la revisione corrente. GET /table/events trasmette l’intero stato via SSE. | DS-05 introduce ID idempotenti e canali privati. DS-06 verifica la riconciliazione. |
| Contenuti | La scena originale è fissa. Il prototipo non importa manuali. | DS-07 verifica diritti e revisioni. DS-11 applica i filtri di campagna. |

## Conseguenze

Non esporre Vite in rete e non inserire segreti del DM nella scena. Ricaricare una pagina recupera lo stato finché il processo resta attivo. Un conflitto di revisione impedisce due modifiche simultanee ma non restituisce l’esito originale di un comando ripetuto. La build statica richiede un servizio per le rotte HTTP e SSE.

[Roadmap e criteri di uscita](../roadmap.md)
