# Misure del tavolo locale

Eseguire `node scripts/measure.mjs` su checkout isolato con Chromium installato. Due contesti del browser, una richiesta HTTP del master seguita dalla conferma visibile nel DOM del giocatore tramite SSE. La misura include il tempo di Playwright. L'avvio misura il passaggio dal portale alla disponibilità della posizione del primo token. Il portale non ha richiesto il modulo del tavolo.

19 dicembre 2026 · Chromium 160.0.8195.19 · SwiftShader · 1920 × 1080 · loopback · 200 comandi porta per prova.

| Risorse 3D | Avvio | Mediana | p95 | Massimo |
|---|---:|---:|---:|---:|
| Ricostruzione completa | 505 ms | 334 ms | 684 ms | 743 ms |
| Renderer e scena statica riutilizzati | 477 ms | 167 ms | 343 ms | 508 ms |

Una sola esecuzione per versione sullo stesso host. Il risultato non certifica la soglia sulla rete della beta. Mancano misure con sei utenti, 40 token, 300 segmenti, texture 4096² e GPU integrata, oltre alle prove di durata e memoria.
