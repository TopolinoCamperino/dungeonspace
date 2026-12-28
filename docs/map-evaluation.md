# Riconoscimento delle pareti

Il workflow Mappe sintetiche genera 24 PNG originali con maschere di riferimento e pubblica i risultati nel riepilogo di Actions. I casi 0–2 di ciascun gruppo servono per la taratura, i casi 3–5 per la valutazione. Non modificare la soglia in base ai risultati di valutazione.

La prova OpenCV usa soglia e trasformata di Hough. La copertura è la quota di pixel della linea di riferimento con un rilevamento entro quattro pixel per asse su una griglia da 32. Questa approssimazione quadrata non equivale alla distanza euclidea. I passaggi indebiti misurano due attraversamenti vietati della parete principale. Il prototipo non classifica porte, quindi manca l’unica porta di ogni caso.

Per dungeon, edifici, caverne e superfici aperte resta attivo il disegno manuale. Mancano tempi umani, confronto con [Auto-Wall](https://github.com/ThreeHats/auto-wall) e convalida su mappe rappresentative. Ripetere gli stessi casi registrando minuti attivi e correzioni prima di abilitare una categoria. Le prove sono isolate dalle bozze delle campagne.

## Proposta dei muri nell’editor

`packages/domain/walls.ts` non deriva dal prototipo Hough. Parte dall’inchiostro scuro (o dal colore indicato con un clic), stima dalla mappa quanto sono scuri e spessi i muri, toglie titoli e cornici, e usa le caselle disegnate per distinguere pavimento e roccia. Le porte sono i rettangoli bianchi con bordo scuro che uniscono due muri. Gli edifici dipinti, senza inchiostro nero, passano da `packages/domain/straight.ts`: cerca fasce lunghe di bordi paralleli, orizzontali o verticali, e tiene solo quelle che vanno da un muro a un altro, così banconi e tappeti restano fuori. Il suo risultato sostituisce quello dell’inchiostro solo se nella mappa non ci sono porte bianche e se quasi tutto l’inchiostro sta dentro l’edificio trovato. Muri curvi o obliqui, in questo stile, non sono riconosciuti. Dove un muro cambia aspetto per la larghezza di una porta viene proposta una porta: è un indizio, da controllare.

Quando i risultati cambiano, aumentare `engine`: ogni proposta conservata riporta la versione che l’ha prodotta.

Le regole sono state scelte su mappe dei manuali che non stanno nel repository. Su quattro mappe di Icewind Dale con muri tracciati a mano, entro un quarto di casella:

| Mappa           | Muri trovati | Tratti sbagliati, in caselle |
| --------------- | ------------ | ---------------------------- |
| Gem mine        | 98,7%        | 3                            |
| Verbeeg Lair    | 92,9%        | 0                            |
| Duergar Outpost | 93,3%        | 14                           |
| Elven Tomb      | 97,8%        | 8                            |

Le altre prove sono a occhio: su 12 mappe mai usate per scegliere le regole, 7 richiedono pochi ritocchi, 3 sono riconosciute in parte e 2 no. I limiti noti sono le mappe all’aperto (alberi, rocce e rive), i mobili disegnati con tratti spessi, e le porte aperte o colorate.

La ricerca dei muri dipinti è stata messa a punto su una sola mappa, un edificio nella neve: trova tutti e sei i muri con caselle da 35, 50 e 70 pixel, anche ruotando, scurendo, rimpicciolendo o ritagliando l’immagine. Sulle 31 mappe di prova precedenti il risultato non cambia. Serve provarla su altre mappe dello stesso stile.
