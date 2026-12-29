# Bot aggiornati (generazione 4B): regole fissate prima dei risultati

Scritte il 29/12/2026, dopo la richiesta di Plinio: "aggiorna il comportamento e rilancia sugli anni passati 2020 2021 e 2022". Solo simulazione. Il 2023 e gli anni dal 2024 restano chiusi. La generazione 4 non cambia: resta il confronto.

## Perché
Le prove sul rischio hanno mostrato un difetto del voto: premiava chi stava quasi fermo. Con quel voto la generazione 4 aveva ridotto alcuni importi, quindi le sue scelte vanno riviste.

## Il voto nuovo (voto2.js)
Crescita media dei mesi senza il migliore, divisa per gli alti e bassi; più i mesi e i mercati in guadagno; meno i cali oltre il 25%. Ridurre gli importi non migliora più il voto. Chi opera troppo poco non riceve voto. Si mostrano sia il voto vecchio sia quello nuovo.

## Cosa può cambiare
Per ogni bot 24 possibilità (384 in tutto): segnali della generazione 4 o della 3; importi per 1, 1,5 o 2; chiusura a fine mese sì o no; limite di perdita 10% o 20%. Niente leva e niente ribasso: nelle prove del 29/12 non hanno aiutato.

Una possibilità sostituisce quella di oggi solo se migliora il voto nuovo in **tutti** gli anni guardati, con calo massimo sotto il 25%. Tra quelle vince il voto medio più alto. Se nessuna ci riesce il bot resta com'è.

## Controllo onesto
La versione finale guarda tutti e tre gli anni, quindi lì andrà meglio per forza. Per capire quanto vale il metodo, per ogni anno rifaccio la scelta guardando **solo gli altri due** e la provo su quello lasciato fuori. È questo il numero da guardare. Non è una prova del tutto pulita: i segnali delle generazioni 3 e 4 erano già stati scritti guardando questi anni.

## Fortuna
1000 Monete per ogni bot e anno, con lo stesso ritmo, durata, importo e regole di quel bot. Soglia 5%: per il gruppo dei bot, e per il singolo bot divisa per il numero di bot giudicati.

## Impronte dei file (sha256, prime 16 cifre)
- voto2.js: 28d7e5308207663f
- aggiorna4.js: c1864dec14eda95c
- rischio.js: db27e0297008be53 (rispetto a REGOLE-RISCHIO.md aggiunge solo il risultato per mercato)
- gen3.js: 8b75bc3133aab79c
- gen4.js: 6e8d88307cddd5a9
