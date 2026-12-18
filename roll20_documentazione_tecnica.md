# Roll20 — Documentazione tecnica e funzionale

**Versione:** 1.0 · **Data:** 18 dicembre 2026 · **Lingua:** italiano

## 1. Scopo e metodologia

Analisi del Virtual Tabletop (VTT) Roll20, indipendente dal sistema di gioco, destinata a master, amministratori e sviluppatori. I nomi inglesi facilitano la ricerca nell'interfaccia. Le fonti sono prevalentemente ufficiali e sono richiamate con identificatori [S1–S18]. Non è stato eseguito un collaudo autenticato del prodotto: la descrizione riguarda il comportamento documentato, non il codice proprietario, gli endpoint privati o una riproduzione pixel-perfect. Le sezioni indicate come modello concettuale sono elaborazioni analitiche.

## 2. Indice

- [Architettura funzionale](#3-architettura-funzionale)
- [Portale e configurazione](#4-portale-e-configurazione)
- [Interfaccia VTT](#5-interfaccia-vtt)
- [Pagine e livelli](#6-pagine-e-livelli)
- [Personaggi e token](#7-personaggi-e-token)
- [Diario e risorse](#8-diario-e-risorse)
- [Illuminazione](#9-illuminazione-e-visibilità)
- [Chat, dadi e iniziativa](#10-chat-dadi-e-iniziativa)
- [Automazioni](#11-macro-e-automazioni)
- [Integrazioni](#12-collegamenti-e-integrazioni)
- [Sviluppo](#13-sviluppo-e-mod-api)
- [Permessi e piani](#14-permessi-e-piani)
- [Flussi operativi](#15-flussi-operativi)
- [Diagnostica e collaudo](#16-diagnostica-e-collaudo)
- [Modello dati](#17-modello-dati-concettuale)
- [Fonti](#18-fonti-e-collegamenti)
- [Limiti e manutenzione](#19-limiti-e-manutenzione-del-documento)

## 3. Architettura funzionale

Roll20 è un servizio web per sessioni di gioco condivise. Il portale gestisce account, campagne e contenuti; il VTT è l'ambiente interattivo di gioco. Le regole dipendono dal sistema e dalla scheda scelta: non esiste un motore universale che applichi automaticamente ogni regola.

```mermaid
flowchart TD
 A[Account] --> B[Portale]
 B --> C[Campagna / Game Details]
 C --> D[Game Settings]
 C --> E[VTT]
 C --> F[Inviti e forum]
 E --> G[Pagine e livelli]
 E --> H[Journal e personaggi]
 E --> I[Chat e dadi]
 E --> J[Audio e video]
 E --> K[Macro e Mods]
 L[Marketplace / Compendium] --> C
 M[Dungeon Scrawl] --> G
```

Il diagramma rappresenta dipendenze funzionali, non la topologia dei server. Il browser presenta lo stato condiviso della campagna secondo i permessi dell'utente. Il servizio gestisce la persistenza dei contenuti; WebRTC è documentato per la comunicazione audiovisiva [S1, S12]. Non si assume che il trasporto degli aggiornamenti della mappa utilizzi un protocollo specifico.

## 4. Portale e configurazione

### 4.1 Navigazione esterna

| Area | Funzione |
|---|---|
| Home / Games / My Games | Elenco delle campagne e accesso alle partite |
| Create New Game | Nome, scelta scheda, eventuale modulo iniziale |
| Game Details | Lancio VTT, descrizione, partecipanti, organizzazione sessioni |
| Settings / Game Settings | Configurazione generale, scheda, compendi e impostazioni predefinite disponibili |
| Marketplace | Acquisizione di avventure, mappe, asset e manuali |
| Characters | Gestione di personaggi anche fuori dalla campagna |
| Community / Forums | Discussioni e supporto della comunità |
| Account | Profilo, preferenze, abbonamento |

Le voci possono essere raggruppate diversamente a seconda della lingua e del rilascio. [S1, S4, S5]

### 4.2 Creazione della campagna

1. Accedere al portale e creare una partita.
2. Definire nome e sistema di scheda. Se necessario scegliere un modulo compatibile.
3. Aprire Game Details e controllare Game Settings.
4. Configurare condivisione e selezione dei compendi, se disponibili.
5. Invitare i giocatori mediante il collegamento della partita.
6. Avviare il VTT e preparare scene, personaggi e risorse.

### 4.3 Livelli di configurazione

| Ambito | Esempi | Responsabile |
|---|---|---|
| Account | Profilo, abbonamento, libreria personale | Utente |
| Campagna | Scheda, compendio, contenuti acquistati | Creator |
| Pagina | Dimensioni, griglia, scala, illuminazione | GM |
| Oggetto/token | Posizione, barre, controllo, visione | GM o controllore autorizzato |
| Personaggio | Attributi, scheda, accessi | GM / giocatore autorizzato |
| Sessione locale | Zoom, preferenze audiovisive, scorciatoie | Utente |

Cambiare scheda in una campagna esistente può alterare la compatibilità degli attributi e delle macro. Effettuare una copia di prova prima della migrazione.

## 5. Interfaccia VTT

Schema orientativo, non screenshot:

```text
+-----------------------------------------------------------+
|                  Area superiore / Page Toolbar            |
+----------+--------------------------------+---------------+
| Toolbar  |                                | Sidebar       |
| strumenti|        MAPPA / TABLETOP        | Chat          |
|          |                                | Art Library   |
| livelli  |      token, testi, disegni     | Journal       |
| GM       |                                | Compendium    |
|          |                                | Jukebox       |
|          |                                | Collections   |
|          |                                | Settings      |
+----------+--------------------------------+---------------+
| Ritratti / controlli sessione / Macro Quick Bar            |
+-----------------------------------------------------------+
```

### 5.1 Toolbar sinistra

La guida ufficiale del luglio 2026 descrive questi strumenti [S2]:

| Voce | Uso |
|---|---|
| Settings | Comandi rapidi, inclusa condivisione del link |
| Select | Selezione, spostamento e manipolazione degli oggetti |
| Pan | Traslazione della vista senza muovere oggetti |
| Draw | Disegno libero e geometrico |
| Text | Annotazioni sulla scena |
| Measure | Misura secondo la scala della pagina |
| Dice | Interfaccia per il lancio dei dadi |
| Turn Order | Gestione dell'ordine di azione |
| Place Pin | Marcatori informativi sulla scena |
| Hide/Reveal Mask | Mascheramento manuale da parte del GM |
| Lighting | Inserimento di sorgenti e portali |
| Dynamic Lighting | Configurazione della visibilità dinamica |
| Effects | Effetti grafici e particellari |
| Layer selector | Scelta del livello di lavoro del GM |

### 5.2 Sidebar destra

| Scheda | Operazioni principali |
|---|---|
| Chat | Messaggi, risultati dadi, sussurri, comandi |
| Art Library | Ricerca, caricamento e trascinamento asset |
| Journal | Personaggi, handout, cartelle, PDF compatibili |
| Compendium | Ricerca regole e contenuti del sistema |
| Jukebox | Tracce audio, playlist, riproduzione |
| Collections | Macro, mazzi e tabelle casuali |
| Settings | Preferenze utente, controlli sessione e funzioni GM |

### 5.3 Interazioni contestuali

- Click: selezione; trascinamento: movimento o inserimento di risorse.
- Doppio click su token: impostazioni, se autorizzati.
- Menu contestuale: operazioni come ordine grafico, livello, iniziativa e altre opzioni dipendenti dall'oggetto.
- Controlli radiali o contestuali: barre, indicatori, stato del token.
- Finestre di schede e handout: consultazione e modifica secondo permessi.

### 5.4 Scorciatoie avanzate

Quando abilitate e con focus sul VTT: `s` selezione, `a` pan, `p` pagine, `y` iniziativa, `d` dadi, `c` chat, `j` diario, `w` sidebar. Consultare [S6] per la mappatura completa; layout tastiera e focus possono influenzare il comportamento.

## 6. Pagine e livelli

Una pagina rappresenta una scena. Il GM può preparare più pagine e scegliere quella visibile ai giocatori tramite il Player Ribbon. La pagina osservata dal GM può differire da quella assegnata al gruppo.

### 6.1 Impostazioni pagina

- Nome e dimensioni in unità di griglia.
- Griglia quadrata, esagonale o altri tipi supportati; possibilità di disabilitarla.
- Scala e unità di misura; colore e aspetto della griglia.
- Opzioni di sfondo e visibilità disponibili nella versione utilizzata.
- Illuminazione dinamica, se abilitata dal piano.

### 6.2 Livelli

| Livello | Contenuto | Visibilità |
|---|---|---|
| Map & Background | Terreno e immagini statiche | Giocatori, salvo maschere |
| Objects & Tokens | Miniature e oggetti interattivi | Secondo visibilità e controllo |
| GM Info Overlay | Note, avversari nascosti, preparazione | GM |
| Dynamic Lighting | Geometrie di occlusione, portali e strumenti luce | Editing GM |
| Foreground | Elementi grafici sovrapposti, ove disponibile | Dipende dalle impostazioni |

Il livello è distinto dall'ordine Z interno: due oggetti sullo stesso livello possono sovrapporsi in ordine diverso. [S7, S8]

### 6.3 Preparazione di una mappa

Creare la pagina, impostare dimensioni e scala, inserire l'immagine sul livello mappa, allinearla alla griglia, aggiungere token sul livello oggetti, predisporre informazioni nascoste sul livello GM e verificare la vista giocatore. Per mappe con griglia già stampata, confrontare più caselle per ridurre gli errori cumulativi di allineamento.

## 7. Personaggi e token

Un personaggio è un record persistente nel Journal; un token è una sua possibile rappresentazione grafica su una pagina. Più token possono rappresentare lo stesso personaggio.

| Campo | Funzione |
|---|---|
| Name | Identificazione |
| Represents Character | Collegamento token-personaggio |
| Controlled By | Chi può manipolare il personaggio/token |
| In Player's Journals | Chi può consultare il record |
| Default Token | Modello utilizzato quando si trascina il personaggio sulla scena |
| Bar 1–3 | Valore corrente, massimo, eventuale attributo associato |
| Status markers | Condizioni o stati visuali |
| Vision / Light | Parametri di visione e emissione luminosa |
| Bio & Info / GM Notes | Descrizione e informazioni riservate |

I nomi degli attributi dipendono dalla scheda. Una barra collegata a un attributo condiviso può aggiornare più token dello stesso personaggio; per mostri indipendenti usare barre non collegate se si vogliono punti ferita separati.

### 7.1 Configurazione consigliata

Creare personaggio, assegnare permessi, compilare la scheda, inserire il token, collegare Represents Character, configurare barre e visione, salvare il Default Token e trascinare una nuova istanza per verificare la configurazione.

### 7.2 Schede

Le schede forniscono campi, calcoli, pulsanti di tiro e interfacce specifiche per il regolamento. Alcune includono procedure guidate di creazione (Charactermancer). Non tutte le schede supportano le medesime funzioni. [S1, S9]

## 8. Diario e risorse

- **Character:** dati del personaggio, scheda, attributi, capacità.
- **Handout:** testo, immagini, informazioni condivisibili e note riservate.
- **Folder:** organizzazione gerarchica delle risorse.
- **PDF:** consultazione interna, soggetta al piano e ai limiti applicabili; verificare la guida specifica [S10].
- **Art Library:** asset personali e contenuti disponibili, da inserire sulla scena.
- **Compendium:** regole e record consultabili; alcune schede consentono importazione tramite drag-and-drop.
- **Jukebox:** gestione del sottofondo sonoro e delle playlist.
- **Collections:** macro, mazzi di carte, tabelle casuali con pesi.

### 8.1 Collegamenti interni

Un handout può fungere da indice della campagna. Dove l'editor lo supporta, usare collegamenti alle voci Journal e link web. La presenza di un link non deve essere considerata un'autorizzazione: verificare i permessi della destinazione. Evitare di condividere note GM o URL d'invito in documenti pubblici.

## 9. Illuminazione e visibilità

Distinguere maschera manuale (GM decide cosa mostrare) da Dynamic Lighting (visibilità calcolata in base alla scena e ai token). La seconda richiede un piano compatibile.

### 9.1 Dipendenze

```text
Pagina con Dynamic Lighting attivo
  + barriere / porte / finestre
  + token con Vision attiva
  + controllo assegnato al giocatore
  + luce ambientale, sorgenti o visione speciale
  = scena osservabile dal giocatore
```

### 9.2 Configurazione

| Opzione | Effetto |
|---|---|
| Daylight Mode | Illuminazione ambientale |
| Explorer Mode | Conservazione visiva delle zone esplorate |
| GM Darkness Opacity | Aspetto dell'oscurità per il master |
| Darkness Effect | Resa grafica dell'oscurità |
| Update Vision on Token Drop | Aggiornamento visione al rilascio |
| Lines Block Movement | Limitazione del movimento attraverso barriere |
| Token Vision | Abilita la visione del token |
| Night Vision | Visione speciale con distanza configurabile |
| Bright / Low Light | Emissione di luce con portate configurabili |

### 9.3 Beta dicembre 2026

La documentazione ufficiale del 14 dicembre segnala una beta per Plus, Pro ed Elite: modifica delle barriere, hotbar dedicata, Switchboard, Halo Controls e preset luce. Alcune geometrie legacy non sono ancora modificabili con i nuovi strumenti. Il GM può usare Player View per controllare la prospettiva del giocatore; attenzione, l'esplorazione effettuata durante questa modalità può alterare lo stato di Explorer Mode. [S3, S11]

## 10. Chat, dadi e iniziativa

### 10.1 Comandi di esempio

```text
/roll 1d20+5
/r 2d6+3
/gmroll 1d20+4
/w gm Messaggio riservato
/me apre la porta
[[2d6+3]]
[[2d20kh1+5]]
[[2d20kl1+5]]
```

`kh1` conserva il risultato più alto; `kl1` quello più basso. I tiri inline possono essere inseriti nel testo. I sussurri e i tiri riservati hanno destinatari diversi dai messaggi pubblici. La chat mantiene uno storico: la pulizia della vista locale non equivale alla cancellazione dell'archivio. [S13]

### 10.2 Turn Tracker

Selezionare i token da inserire, aggiungere le iniziative, ordinare i risultati, avanzare i turni e rimuovere i partecipanti al termine. È possibile utilizzare un tiro con `&{tracker}` per alimentare l'ordine di turno nel contesto appropriato. Il tracker non applica da solo tutte le regole del combattimento.

## 11. Macro e automazioni

Le macro sono scorciatoie per comandi; le ability appartengono al personaggio e possono essere esposte come Token Actions. Non sono equivalenti a codice JavaScript arbitrario.

| Sintassi | Significato |
|---|---|
| `#NomeMacro` | Richiamo di macro |
| `@{selected|strength_mod}` | Attributo del token selezionato |
| `@{target|token_name}` | Nome del token scelto come bersaglio |
| `%{NomePersonaggio|NomeAbility}` | Richiamo di ability |
| `?{Bonus|0}` | Richiesta di input |
| `[[1d20+5]]` | Tiro inline |
| `&{template:default}` | Template di output generico |

Esempio originale, da adattare ai nomi reali della scheda:

```text
&{template:default} {{name=Prova}} {{Personaggio=@{selected|token_name}}} {{Risultato=[[1d20+?{Bonus|0}]]}}
```

Creazione: Collections → aggiunta macro → nome e comandi → prova → eventuale condivisione e attivazione nella Quick Bar. Le Token Actions appaiono nel contesto del token selezionato quando configurate. [S14]

## 12. Collegamenti e integrazioni

| Sistema | Collegamento | Limiti da considerare |
|---|---|---|
| Inviti | URL univoco della campagna | Non pubblicare senza intenzione |
| Marketplace | Moduli e addon applicati alle partite | Licenza, compatibilità, titolarità |
| Compendium | Consultazione e importazione nella scheda | Sistema, acquisti e condivisione |
| Roll20 Characters | Gestione e trasferimento personaggi | Non presumere sincronizzazione live |
| Dungeon Scrawl | Sincronizzazione mappa verso Roll20 | Unidirezionale, griglia quadrata |
| Voice & Video | WebRTC integrato | Permessi browser e banda |
| Discord | Possibile canale vocale esterno; verificare eventuali funzioni Activity nella guida corrente | Non equivale a sincronizzazione dei dati di gioco |
| GitHub | Repository di schede e script pubblici | Non è accesso al backend proprietario |
| Transmogrifier | Trasferimento di risorse tra campagne compatibili | Piano e tipi di oggetto supportati |

### 12.1 Dungeon Scrawl

La connessione permette di associare una mappa a una pagina. Gli aggiornamenti del disegno vengono inviati verso Roll20; token e barriere creati in Roll20 non tornano a Dungeon Scrawl. La mappa collegata occupa lo sfondo del livello mappa. [S15]

### 12.2 Audio/video

Il sistema documentato usa WebRTC peer-to-peer. Configurare microfono, videocamera e autorizzazioni del sito; con gruppi numerosi considerare l'aumento della banda. Chrome e Firefox sono indicati come browser supportati. [S12]

### 12.3 Contenuti commerciali

Un modulo è tipicamente una base di campagna già predisposta; un addon aggiunge risorse a una campagna. Il compendio offre dati consultabili e, dove supportato, importabili. L'acquisto non implica libertà di redistribuzione degli asset fuori dalla piattaforma.

## 13. Sviluppo e Mod API

### 13.1 Superfici di estensione

| Superficie | Tecnologia | Ambito |
|---|---|---|
| Macro | Linguaggio comandi Roll20 | Chat e tiri |
| Character sheet classica | HTML, CSS, Sheet Workers JS | Interfaccia e attributi |
| Mod Scripts | JavaScript in sandbox | Oggetti ed eventi della campagna |
| Compendium integration | Metadati e campi compatibili | Importazione dati nella scheda |

La documentazione delle schede classiche non va automaticamente applicata alle schede di nuova generazione. Verificare la tecnologia effettiva della scheda scelta.

### 13.2 Scheda personalizzata classica

Percorso documentato: Games → My Games → Game Details → Settings → Game Settings → Character Sheet Template → Custom. L'editor offre HTML, CSS, traduzioni e anteprima. È soggetto a filtri di sicurezza e richiede un piano compatibile. [S9]

```html
<label>Forza <input type="number" name="attr_strength" value="10"></label>
<label>Modificatore <input type="number" name="attr_strength_mod" readonly></label>
<script type="text/worker">
on('change:strength sheet:opened', function () {
  getAttrs(['strength'], function (v) {
    const n = Number(v.strength || 10);
    setAttrs({strength_mod: Math.floor((n - 10) / 2)});
  });
});
</script>
```

Esempio didattico originale per un regolamento d20; non collaudato. I worker operano attraverso le API dedicate agli attributi e non sono normali script DOM della pagina. L'integrazione con il compendio classico usa metadati `sheet.json` e destinazioni di importazione dichiarate. [S16]

### 13.3 Mod API: oggetti e funzioni

| Funzione | Scopo |
|---|---|
| `on(event, callback)` | Registrazione eventi |
| `getObj(type, id)` | Recupero oggetto |
| `findObjs(filter)` | Ricerca per proprietà |
| `createObj(type, attrs)` | Creazione oggetto supportato |
| `obj.get(key)` / `obj.set(key,value)` | Lettura e modifica |
| `obj.remove()` | Eliminazione |
| `Campaign()` | Accesso all'oggetto campagna |
| `sendChat(who, message)` | Invio messaggio |
| `playerIsGM(id)` | Controllo ruolo GM |
| `log(value)` | Diagnostica sandbox |
| `state` | Persistenza dati script |

Eventi comuni: `ready`, `chat:message`, `add:graphic`, `change:graphic`, `destroy:graphic`, `change:attribute`. Oggetti documentati includono `graphic`, `character`, `attribute`, `ability`, `handout`, `page`, `macro`, `door`, `window`, `pin`, `path` e `pathv2`. Non tutte le operazioni sono ammesse su ogni tipo. La documentazione distingue sandbox 1.0 e 1.5. [S17, S18]

### 13.4 Esempio Mod con controllo autorizzazioni

```javascript
on('ready', () => {
  state.TechDemo = state.TechDemo || { calls: 0 };
});
on('chat:message', msg => {
  if (msg.type !== 'api' || msg.content.trim() !== '!tech-status') return;
  if (!playerIsGM(msg.playerid)) return;
  state.TechDemo = state.TechDemo || { calls: 0 };
  state.TechDemo.calls += 1;
  sendChat('TechDemo', '/w gm Esecuzioni: ' + state.TechDemo.calls);
});
```

Esempio originale non eseguito: installare solo in una campagna di prova tramite la sezione Mod Scripts disponibile al Creator. Il comando `!tech-status` è riservato al GM. Evitare collisioni nello spazio `state`, validare gli input, limitare le modifiche massive e prevedere procedure di ripristino.

### 13.5 Limiti di integrazione

La Mod API non va interpretata come una REST API pubblica utilizzabile liberamente da un server esterno. Non si presume accesso al filesystem, alle credenziali, al database, a richieste HTTP arbitrarie o ai protocolli privati del VTT. Per un progetto di integrazione usare soltanto interfacce documentate e verificare i termini del servizio.

## 14. Permessi e piani

| Operazione | Creator | Co-GM | Player |
|---|---|---|---|
| Configurazione generale e benefici piano | Sì | Limitata | No |
| Gestione pagine e livelli GM | Sì | Sì | No |
| Gestione personaggi e permessi | Sì | Sì | Solo risorse autorizzate |
| Controllo token | Sì | Sì | Se assegnato |
| Chat e dadi | Sì | Sì | Sì |
| Script Mod | Con piano idoneo | Se abilitati nella partita | Uso dei comandi consentiti |

Il Creator è unico; il Co-GM ha ampi privilegi di modifica. I benefici della partita dipendono principalmente dal piano del Creator. [S4]

| Funzione | Free | Plus | Pro | Elite |
|---|---|---|---|---|
| VTT di base | Sì | Sì | Sì | Sì |
| Dynamic Lighting | No | Sì | Sì | Sì |
| Mod API e schede custom | No | No | Sì | Verificare piano |

La tabella non è un listino esaustivo. Quote, prezzi, vantaggi Elite, PDF e trasferimenti vanno verificati sulla pagina di abbonamento corrente; non sono stati rilevati direttamente.

## 15. Flussi operativi

### 15.1 Sessione del GM

Preparazione campagna → pagine → asset → personaggi → permessi → visibilità → inviti → verifica Player View → avvio sessione → gestione turni e chat → salvataggio delle note.

### 15.2 Sessione del giocatore

Invito → autenticazione → ingresso nella campagna → apertura scheda autorizzata → verifica audio → controllo token → tiri e interazioni → aggiornamento scheda.

### 15.3 Collegamento tra elementi

Esempio: un giocatore controlla il personaggio Arin; il token sulla pagina Taverna rappresenta Arin; la barra 1 è associata all'attributo HP della scheda; una macro legge un attributo di Arin; il GM gestisce la visibilità della pagina. Il cambiamento di un attributo può riflettersi sulla barra collegata. Il token è un'istanza grafica, non una seconda scheda indipendente.

## 16. Diagnostica e collaudo

| Problema | Controlli |
|---|---|
| Giocatore non vede la scena | Player Ribbon, pagina assegnata, maschera, luce |
| Token non controllabile | Represents Character, Controlled By, livello |
| Scheda non visibile | In Player's Journals e permessi |
| Barra aggiorna altri mostri | Collegamento allo stesso attributo condiviso |
| Tiro macro fallisce | Token selezionato, nome attributo, sintassi, query |
| Compendio non importa | Compatibilità scheda, contenuti abilitati, licenze |
| Audio/video non funziona | Permessi sito, dispositivi, browser, rete |
| Mappa lenta | Dimensioni asset, complessità scena, barriere, effetti |
| Script non risponde | Piano, sandbox, console, eventi, errori JS |
| Menu differente | Ruolo, lingua, rollout, beta o versione legacy |

### 16.1 Checklist di accettazione (da eseguire)

- [ ] Un nuovo giocatore entra tramite invito valido.
- [ ] Il giocatore vede solo i personaggi e handout assegnati.
- [ ] Il livello GM non è esposto al giocatore.
- [ ] Il cambio pagina porta il gruppo alla scena prevista.
- [ ] Un token autorizzato è spostabile, uno non autorizzato no.
- [ ] Le barre collegate aggiornano gli attributi previsti.
- [ ] Le macro producono risultati pubblici o privati come previsto.
- [ ] Il tracker conserva l'ordine impostato durante i turni.
- [ ] La visione rispetta muri, porte e sorgenti luminose.
- [ ] Le risorse del compendio sono accessibili solo nei limiti previsti.
- [ ] I comandi Mod riservati rifiutano utenti non autorizzati.
- [ ] Ricaricando la pagina si ritrova lo stato persistente atteso.

## 17. Modello dati concettuale

```mermaid
erDiagram
 ACCOUNT ||--o{ MEMBERSHIP : participates
 GAME ||--o{ MEMBERSHIP : includes
 GAME ||--o{ PAGE : contains
 GAME ||--o{ CHARACTER : contains
 GAME ||--o{ HANDOUT : contains
 GAME ||--o{ MACRO : contains
 GAME ||--o{ CHAT_MESSAGE : records
 PAGE ||--o{ GRAPHIC : contains
 PAGE ||--o{ BARRIER : contains
 CHARACTER o|--o{ GRAPHIC : represented_by
 CHARACTER ||--o{ ATTRIBUTE : has
 CHARACTER ||--o{ ABILITY : has
```

Schema logico proposto per comprendere il dominio, non schema fisico Roll20. Una eventuale implementazione analoga dovrebbe separare identità, appartenenza e ruolo, stato persistente della campagna, stato di sessione, risorse multimediali, permessi di lettura/scrittura e proiezioni di visibilità per utente. Validare le autorizzazioni lato server; nascondere un controllo nell'interfaccia non è sufficiente.

## 18. Fonti e collegamenti

Fonti ufficiali consultate tramite ricerca web il 18 dicembre 2026:

- [S1 — Roll20 Crash Course](https://help.roll20.net/hc/en-us/articles/360039223834-Roll20-Crash-Course)
- [S2 — Toolbar Overview](https://help.roll20.net/hc/en-us/articles/360039674753-Toolbar-Overview)
- [S3 — Page Settings for Dynamic Lighting](https://help.roll20.net/hc/en-us/articles/360052521913-Page-Settings-For-Dynamic-Lighting)
- [S4 — Invite, Promote and Manage Players](https://help.roll20.net/hc/en-us/articles/29620515876375-Invite-Promote-and-Manage-Players)
- [S5 — Roll20 Characters](https://help.roll20.net/hc/en-us/articles/360037258594-Roll20-Characters)
- [S6 — Advanced Hotkeys](https://help.roll20.net/hc/en-us/articles/360039178974-Advanced-Hotkeys)
- [S7 — Tabletop Overview](https://help.roll20.net/hc/en-us/articles/360039734913-Tabletop-Overview)
- [S8 — Reazioni e livelli](https://help.roll20.net/hc/it/articles/32901366352919-Reazioni)
- [S9 — Intro to Sheet Development](https://help.roll20.net/hc/en-us/articles/360037773413-Intro-to-Sheet-Development)
- [S10 — PDF nel Journal](https://help.roll20.net/hc/it/articles/7711746351639-In-Journal-PDFs-On-Roll20)
- [S11 — Token Settings for Dynamic Lighting](https://help.roll20.net/hc/en-us/articles/360051754954-Token-Settings-for-Dynamic-Lighting)
- [S12 — Integrated Voice and Video](https://help.roll20.net/hc/en-us/articles/360041544734-Integrated-Voice-and-Video)
- [S13 — Chat di testo](https://help.roll20.net/hc/it/articles/360039675093-Chat-di-testo)
- [S14 — Macros & Token Actions](https://help.roll20.net/hc/en-us/articles/360037256794-Macros-Token-Actions)
- [S15 — Collegarsi a Roll20 da Dungeon Scrawl](https://help.roll20.net/hc/it/articles/29069123512471-Collegarsi-a-Roll20)
- [S16 — Compendium Integration](https://help.roll20.net/hc/en-us/articles/360043790493-Compendium-Integration)
- [S17 — Mod Scripts: Function Documentation](https://help.roll20.net/hc/en-us/articles/360037772833-Mod-Scripts-Function-Documentation)
- [S18 — Mod Scripts: Objects](https://help.roll20.net/hc/en-us/articles/360037772793-Mod-Scripts-Objects)

### Portali di riferimento

- [Roll20](https://roll20.net/)
- [Help Center italiano](https://help.roll20.net/hc/it)
- [Marketplace](https://marketplace.roll20.net/)
- [Wiki della comunità](https://wiki.roll20.net/)
- [Repository schede](https://github.com/Roll20/roll20-character-sheets)
- [Repository script](https://github.com/Roll20/roll20-api-scripts)
- [Dungeon Scrawl](https://www.dungeonscrawl.com/)

## 19. Limiti e manutenzione del documento

Questo documento è una base tecnica trasversale, non un inventario verificato di ogni dialogo e sottomenù. Non include screenshot autenticati, misure prestazionali, prezzi verificati, analisi del traffico di rete o test degli esempi di codice. Alcune guide ufficiali conservano riferimenti a interfacce precedenti; la beta di dicembre 2026 può cambiare. Per una specifica di implementazione definitiva occorre verificare le singole funzioni con account Creator, Co-GM e Player e registrare versione, piano, schermata e risultato dei test.
