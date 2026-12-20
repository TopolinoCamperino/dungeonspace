# Verifica delle fonti · 19 dicembre 2026

## Tre manuali della beta

Con Node 24 o 26 eseguire `pnpm catalog:review` da una postazione privata. Il comando verifica le impronte SHA-256 dei sette file di [5etools-src](https://github.com/5etools-mirror-3/5etools-src/tree/01b77a4f43acd1de2822250d1046f1a4d83334ec/data) prima di creare una cartella nuova in `~/.dungeonspace/review`. Il file `review.json` rimane fuori dal repository, dalla build e da Supabase. Non inserirlo in una cartella servita dal web.

| Fonte | Capitoli | Incantesimi | Mostri | Oggetti |
|---|---:|---:|---:|---:|
| XPHB | 12 | 391 | 0 | 123 |
| XDMG | 12 | 0 | 0 | 584 |
| XMM | 5 | 0 | 503 | 1 |

Il controllo confronta ID e numero di capitoli con l’indice. XMM è uscito nel 2025 e appartiene alla famiglia di regole 2024. Le tre colonne di voci strutturate contano soltanto i record diretti degli elenchi importati. Il filtro conserva il percorso e la posizione originali. I rimandi nei capitoli e i campi ereditati rimangono grezzi. Nessun recupero di fonti aggiuntive, immagini o traduzioni. Prima di abilitare voci nel compendio verificare campi, riferimenti, attribuzione e visibilità per ruolo. La copia di revisione non è una release del catalogo.

## Verifiche precedenti

La rilettura dell’[indice alla revisione fissata](https://github.com/5etools-mirror-3/5etools-src/blob/01b77a4f43acd1de2822250d1046f1a4d83334ec/data/generated/gendata-maps.json) con la formula del [piano](../DungeonSpace-progetto.md) conferma 2.312 immagini, 989 mapPlayer, 2.298 record con grid, 1.711 griglie quadrate di cui 1.658 con passo positivo, 828 mapRegions e 1.015 mapParent. Verificata anche la [revisione dell’archivio immagini](https://github.com/5etools-mirror-3/5etools-img/commit/3eebc33c11495623b6b5022c041fa086897e3822).

Il [README del codice sorgente](https://github.com/5etools-mirror-3/5etools-src/blob/01b77a4f43acd1de2822250d1046f1a4d83334ec/README.md) dichiara MIT. Nessun testo o immagine di terzi è stato abilitato. Per futuri candidati confrontare il contenuto puntuale con lo [SRD 5.2.1](https://www.dndbeyond.com/srd) e registrare provenienza, attribuzioni e modifiche secondo la [licenza indicata](https://creativecommons.org/licenses/by/4.0/).

Il campione nel manifesto ha ambito test. ReleaseStore pubblica su disco in una cartella dedicata con nome derivato dall’hash e seleziona la versione attiva tramite rinomina atomica. Il test di migrazione verifica il mantenimento dei riferimenti, il rifiuto degli ID orfani, il ritiro fra processi e il ritorno alla versione precedente. Il contenuto di test rimane separato dalla beta.
