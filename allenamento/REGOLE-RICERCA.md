# Ricerca automatica nel Laboratorio: regole scritte prima dei risultati

Solo simulazione, soldi finti. Richiesta di Plinio: provare tante combinazioni e trovarne una decina in positivo nel 2020, 2021 e 2022. Il 2023 e gli anni dopo restano chiusi.

1. **Ricerca**: 40.000 bot tirati a caso (seme fisso) con tutti i parametri del Laboratorio. Nessun ritocco dopo aver visto i risultati. Ogni anno parte da 500 euro, costi compresi.
2. **Positivo**: guadagna in tutti e tre gli anni e fa almeno 10 giri in ognuno.
3. **Controllo sul caso**: gli stessi 40.000 bot, con gli stessi mercati, stop e importi, ma con i segnali presi da un altro periodo dello stesso anno (da 133 a 231 giorni più in là, in giro, a multipli di 7). Quanti risultano "positivi" così è ciò che dà il caso.
4. **Esame**: scelgo guardando solo 2020 e 2021 (positivi in entrambi, almeno 10 giri, ordinati per voto medio) e conto quanti restano positivi nel 2022: primi 10, primi 100, tutti. Confronto con la quota di tutti i bot e con i segnali spostati.
5. **Solido**, tra i positivi: calo massimo sotto il 30% ogni anno; ancora positivo ogni anno con costi doppi; ancora positivo ogni anno senza il mercato che ha reso di più; ancora positivo senza leva; almeno 6 varianti su 10, con i numeri spostati a caso fino al 20%, positive in tutti e tre gli anni.
6. **Scelta dei dieci**: ordino per voto dell'anno peggiore e prendo un bot solo se i suoi 36 mesi hanno correlazione sotto 0,6 con quelli già presi. Prima i solidi; se non bastano completo con positivi non solidi, e lo dichiaro.
7. **Limiti**: cercando tra 40.000 bot sugli stessi tre anni i risultati dei dieci sono gonfiati dalla scelta stessa. Nessuna promessa sul futuro: solo un anno mai visto può confermarli. Monete e azioni sono famose oggi.

## Correzione dopo il primo giro

Il primo giro (83 positivi con segnali veri, 94 con segnali spostati) non vale: due risultati erano troppo belli e ho controllato ogni prezzo di vendita. Il motore aveva un errore: se un bot aggiungeva soldi in discesa e aveva lo stop che segue "solo dopo un guadagno", poteva vendere sopra il prezzo di mercato. Corretto il motore, aggiunti un test e `ricerca-verifica.js`. La ricerca è stata rifatta uguale: stessi 40.000 bot, stesse regole, stesse soglie.

## Esito (secondo giro, conti corretti)

- Positivi in tutti e tre gli anni: 78 su 40.000 con i segnali veri, 89 su 40.000 con i segnali spostati. La ricerca non trova più di quanto dia il caso.
- Scelti guardando solo 2020 e 2021 (3.072): nel 2022 ne restano positivi 0 dei primi 10, 3 dei primi 100, 78 in tutto (2,5%). Tra tutti i bot la quota nel 2022 è 5,8%.
- Dei 78: 10 reggono costi doppi, 25 reggono senza il loro mercato migliore, 8 reggono con i numeri ritoccati, 1 regge tutto.
