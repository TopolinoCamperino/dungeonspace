# Riconoscimento delle pareti

Il workflow Mappe sintetiche genera 24 PNG originali con maschere di riferimento e pubblica i risultati nel riepilogo di Actions. I casi 0–2 di ciascun gruppo servono per la taratura, i casi 3–5 per la valutazione. Non modificare la soglia in base ai risultati di valutazione.

La prova OpenCV usa soglia e trasformata di Hough. La copertura è la quota di pixel della linea di riferimento con un rilevamento entro quattro pixel per asse su una griglia da 32. Questa approssimazione quadrata non equivale alla distanza euclidea. I passaggi indebiti misurano due attraversamenti vietati della parete principale. Il prototipo non classifica porte, quindi manca l’unica porta di ogni caso.

Per dungeon, edifici, caverne e superfici aperte resta attivo il disegno manuale. Mancano tempi umani, confronto con [Auto-Wall](https://github.com/ThreeHats/auto-wall) e convalida su mappe rappresentative. Ripetere gli stessi casi registrando minuti attivi e correzioni prima di abilitare una categoria. Le prove sono isolate dalle bozze delle campagne.
