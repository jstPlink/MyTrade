# Più rischio e vendite al ribasso: regole fissate prima dei risultati

Scritte il 29/12/2026 prima di correre le prove. Solo simulazione, solo 2020, 2021 e 2022 (già visti). Il 2023 e gli anni dal 2024 restano chiusi. Dopo la corsa queste regole non si cambiano.

## Cosa si prova
Bot: i 16 della generazione 3 e i 16 della generazione 4 (Moneta esclusa). Per ogni generazione 96 combinazioni, 192 in tutto:
- **A, più rischio (32):** limite di perdita 10%, 20%, 35%, nessuno; importo attuale o massimo disponibile (tutti i soldi, senza riduzione quando il mercato è agitato); leva 1 o 2; chiusura a fine mese sì o no.
- **B, ribasso (64):** acquisto più ribasso, o solo ribasso; importo del ribasso metà o intero; uscita se il prezzo sale dell'8% o del 15%; limite 10%, 20%, 35%, nessuno; chiusura a fine mese sì o no. Leva 1, importi attuali.

Se una prova raggiunge il limite resta ferma fino al mese dopo. Senza chiusura a fine mese le posizioni passano al mese successivo e il limite si misura dall'inizio di ogni mese.

## Il ribasso
- Si apre solo se il prezzo e Bitcoin sono sotto la loro media di 30 giorni.
- Usa la stessa regola del bot letta allo specchio: il prezzo diventa 1/prezzo, le notizie buone diventano cattive, la paura diventa avidità.
- Dura al massimo 10 giorni. Il bot ha una sola posizione alla volta.

## Costi e incidenti
- Commissioni e scivolamento attuali, più finanziamento 0,03% al giorno su ribasso e leva 2. Stress con 0,09% e 0,12% al giorno.
- Lo 0,12% è l'esempio nelle pagine di Kraken (0,02% ogni 4 ore). Le tariffe vere per moneta non sono state verificate.
- Chiusura forzata se resta meno del 5% del valore: si esegue al prezzo peggiore dell'ora, più l'1%. Si contano le perdite oltre la somma puntata.

## Scelta, verifica, fortuna
- **Scelta**, per ogni generazione, solo su 2020 e 2021: il voto medio più alto dei 16 bot, con calo massimo medio sotto il 25% in entrambi gli anni e almeno 12 bot su 16 sotto il 25%. Una scelta per A, una per B, una per tutto.
- **Verifica sul 2022.** Conta la generazione 3: la 4 è stata scritta dopo aver visto il 2022.
- **Fortuna:** 1000 Monete con lo stesso ritmo, durata e importo medi dei bot, sotto la stessa combinazione. Due versioni: verso a caso, e verso secondo la tendenza lunga. Vale la più severa. Il voto medio dei 16 bot si confronta con le Monete singole; per un bot solo la soglia è corretta per 16 prove.
- Con 192 combinazioni la migliore sembra buona anche per caso: la scelta non è una prova, la verifica sul 2022 lo è di più, ma su un solo anno di discesa.

## Controllo del simulatore
Con le regole di oggi rischio.js dà gli stessi numeri di simula.js in 96 confronti su 96 (32 bot, 3 anni, dati veri).

## Impronte dei file (sha256, prime 16 cifre)
- rischio.js: 0dda8738e5ed398c
- prova-rischio.js: 5e6dba286e72d423
- gen3.js: 8b75bc3133aab79c
- gen4.js: 6e8d88307cddd5a9
- simula.js: 40cd23e7a432b6c0

Nessuna pubblicazione su GitHub fino al 4 gennaio 2027 alle 19:05.
