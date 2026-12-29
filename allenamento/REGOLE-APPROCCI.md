# Quattordici approcci nuovi: regole scritte prima dei risultati

Solo simulazione, soldi finti. Anni 2020, 2021 e 2022. Il 2023 e gli anni dopo restano chiusi. Niente leva, niente ribasso.

## Banco di prova
- Un solo portafoglio da 500 euro per anno, che può tenere cripto e azioni insieme. Una decisione al giorno, alle 13 UTC.
- Cripto: le 10 di sempre, prezzi orari. Azioni e fondi: NVDA, AAPL, GOOGL, AMZN, META, TSLA, MSTR, SPY, QQQ, GLD, un prezzo al giorno, comprati all'apertura e convertiti in euro. Dividendi esclusi.
- Costi: gli stessi dell'app per le cripto; per le azioni commissione dell'app più uno scarto dello 0,05% e lo scivolamento.
- La memoria di chi impara passa da un anno al successivo, mai all'indietro.
- Gli approcci, le 4 varianti ciascuno, i premi e le punizioni sono in `approcci.js`. In tutto 56 varianti.

## Scelta e verifica
1. Il voto è quello nuovo (`voto2.js`): crescita media dei mesi, senza il migliore, divisa per gli alti e bassi, con punti tolti ai cali oltre il 25%.
2. Per ogni approccio si sceglie la variante con il voto medio più alto su 2020 e 2021. Servono almeno 6 operazioni l'anno.
3. Il 2022 serve solo a verificare la variante scelta. Non si cambia più nulla dopo averlo visto.
4. Un approccio è **promosso** solo se nel 2022, tutte insieme: guadagna in media al mese; ha voto sopra zero; calo massimo sotto il 25%; almeno 6 operazioni; batte la Moneta con probabilità del caso sotto 0,05/14 = 0,0036.
5. Se passa tutto tranne la Moneta è **da seguire**, non promosso.

## Moneta
- Principale ("date"): le stesse mosse, con gli stessi importi e mercati, spostate di 15-349 giorni nello stesso anno. Sono tutti gli spostamenti possibili.
- Secondaria ("tutto"): anche i mercati vengono scambiati a caso, 665 prove.
- Per l'Asta la Moneta compra al prezzo di mercato e non a quello dell'offerta: il confronto è meno preciso.

## Confronti senza scelte
Compra e tieni: Bitcoin, le 10 cripto, SPY, le 10 azioni, metà cripto e metà azioni.

## Limiti dichiarati prima
- Ho scritto gli approcci sapendo com'erano andati in generale questi anni (2022 in forte discesa): il 2022 non è un esame del tutto pulito.
- Le azioni e le cripto dell'elenco sono famose oggi, quindi favorite dal senno di poi. Per questo conta il confronto con chi compra e tiene le stesse.
- Tre anni sono pochi. Prima di vedere i rendimenti ho corretto l'ora della decisione dalle 14 alle 13 UTC, perché d'estate la borsa apre alle 13:30.
