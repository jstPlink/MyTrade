# 2022: regole fissate prima dei risultati

Scritte il 28/12/2026, prima di aprire i dati del 2022 ai bot. Dopo la corsa non si cambiano.

## Cosa corre
1. Il passo 3 dell'allenamento: la generazione 3 sul 2022, con le generazioni 1 e 2 come metro di paragone.
2. I 16 bot della generazione 3 (Moneta esclusa: è il controllo a caso) in due versioni: com'è, e "compra solo se il tono è buono". Non corrono la regola della folla né i bot nati per i social.

## La regola del tono
È quella del 2020 e del 2021, senza modifiche. Il tono è la media degli scostamenti di Reddit, Twitter e Hacker News dai loro 30 giorni prima. Sotto zero il bot non compra; le vendite non cambiano. Se il dato manca, il bot si comporta come sempre.

## La domanda principale
Il voto medio dei 16 bot con il tono è migliore che con i social messi su date sbagliate (200 spostamenti di almeno 15 giorni)? La soglia è 5%, come prima. Per il singolo bot vale la probabilità corretta per il numero di prove, sempre al 5%.

Il confronto con la versione senza tono si riporta comunque, ma da solo non è una prova: comprare meno può alzare il voto anche senza alcun merito dei social.

## I buchi
L'archivio di Reddit per il 2022 finisce in estate e non ha i commenti di aprile. I periodi si decidono solo dalla presenza dei dati:
- mese pieno: almeno il 90% delle ore ha post e almeno il 90% ha commenti;
- mese parziale: c'è qualcosa, ma meno di così;
- mese senza: niente Reddit (possono restare Twitter e Hacker News).

I tre periodi si riportano separati. Il risultato di tutto l'anno resta quello principale, anche se un periodo da solo va meglio.

**Unica differenza dal 2020 e 2021:** le date si spostano dentro il periodo con Reddit e dentro quello senza, non da uno all'altro. Altrimenti si confronterebbero mesi diversi invece di date diverse.

## Seconda domanda, nata dal 2021
Dopo un tono buono su Reddit il prezzo sale nei 3 giorni seguenti? Nel 2021 era un indizio. Conta come confermato solo se il legame è positivo e la sua probabilità corretta è sotto il 5%.

## Impronte dei file (sha256, prime 16 cifre)
- gen3.js: 8b75bc3133aab79c
- gente.js: 4524fa0b6fe4060a
- gente-bot.js: d3c87c99f7e25742
- prova-gente.js: e709662b27bcc210
- simula.js: 40cd23e7a432b6c0
