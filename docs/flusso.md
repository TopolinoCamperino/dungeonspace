# Come si lavora su DungeonSpace

**Questa è la guida di riferimento per persone e agenti.** Se un altro documento dice qualcosa di diverso sul flusso, vale questa pagina. In vigore dal 23 dicembre 2026.

## In breve

```text
branch codex/ → PR → link di prova → correzioni → CI verde → merge in main → online da solo
```

| Passaggio | Cosa succede | Attesa indicativa |
| --- | --- | --- |
| Apri la PR | Un commento riporta il link di prova della PR | 3 minuti |
| Fai push di una correzione | Lo stesso link mostra la nuova versione | 3 minuti |
| Integri in main | Il [sito ufficiale](https://dungeonspace.pages.dev/access) si aggiorna da solo | 2 minuti, circa 10 se cambia il database |

## Passo per passo

1. **Parti da main aggiornato.** Esegui `git fetch origin`, controlla le [PR aperte](https://github.com/TopolinoCamperino/dungeonspace/pulls) e crea `codex/numero-descrizione` da `origin/main`.
2. **Sviluppa e consegna.** Per ritocchi rapidi usa `pnpm dev`. Dopo il commit esegui `pnpm feature:finish` (gli [agenti in cloud](../CONTRIBUTING.md#agenti-in-cloud) usano `bash scripts/cloud.sh feature:finish`) e apri la PR in bozza. Regole in [CONTRIBUTING.md](../CONTRIBUTING.md).
3. **Prova dal link.** Apri `https://pr-NUMERO.dungeonspace.pages.dev/access`, scritto nel commento della PR. Accedi con email e password. Il commento indica il commit pubblicato.
4. **Correggi sulla stessa PR.** Ogni push aggiorna il link. Non serve integrare per provare.
5. **Integra quando va bene.** Servono CI verde sull’ultimo commit e base corrente. **Il merge in main è la pubblicazione.** Integra solo ciò che può andare online subito.
6. **Controlla il sito ufficiale** quando **Beta Pages Free** è verde in [Actions](https://github.com/TopolinoCamperino/dungeonspace/actions/workflows/beta.yml). Il link della PR viene rimosso alla chiusura.

## Regole da ricordare

- **I dati sono unici.** Link di prova e sito ufficiale usano lo stesso database e gli stessi manuali. Ciò che modifichi o elimini dal link cambia anche sul sito. Oggi i dati sono di prova.
- **Le migrazioni si applicano solo con il merge in main.** Mai a mano sul database online. Se una PR ne aggiunge una, il link può non funzionare nelle parti che ne dipendono. Provala con Supabase locale e nella CI, poi segui [come aggiungerla](beta.md#migrazioni).
- **Il link non sostituisce la CI.** Arriva prima dei controlli e può mostrare una versione che non li supera.
- **Non esiste più un ambiente di anteprima.** Non ricrearlo. Il bucket `dungeonspace-preview` va conservato: contiene i manuali del sito e i backup.

## Se qualcosa non va

| Problema | Cosa fare |
| --- | --- |
| Manca il link | Controlla **Link di prova** nella PR. Le PR in conflitto con la base e quelle da fork non lo ricevono |
| Il link mostra la versione vecchia | Confronta il commit nel commento, poi ricarica la pagina |
| Un controllo di main fallisce | Se **Beta Pages Free** è verde il sito è già aggiornato e può avere un difetto intermittente. Altrimenti resta alla versione precedente. Correggi con una nuova PR, o usa **Re-run** se l’errore è del runner |
| **Beta Pages Free** risulta annullato | Quel commit non è stato pubblicato: main è avanzato. Controlla il rilascio più recente |
| Il sito ufficiale ha un difetto | Correggi con una nuova PR. Per un blocco grave ripristina da Pages il deployment precedente. Il database non torna indietro |

## Prima delle partite vere

Finché i dati sono di prova, ogni merge va online subito. Prima di usare dati da conservare occorre una decisione del proprietario per tornare all’avvio manuale e alla copia del database a ogni rilascio. Passaggi in [beta.md](beta.md#tornare-allavvio-manuale).

## Dove trovare il resto

[Consegna e revisione](../CONTRIBUTING.md) · [Rilascio e link nel dettaglio](beta.md) · [Decisioni di prodotto](../BETA.md) · [Manuali su R2](manuali.md) · [Runner](runner.md) · [Backup](restore.md) · [Perché un solo ambiente](adr/0004-ambiente-unico.md)
