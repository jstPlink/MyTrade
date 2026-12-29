# Tutti i bot inventati sul 2023: regole fissate prima dei risultati

Plinio il 29/12/2026: "prova tutti i bot inventati sul 2023 adesso". Al momento di questo commit nessun bot ha mai corso il 2023 e nessun suo prezzo è sul portatile. Si corre **una volta sola**, senza ritocchi dopo. Il 2024 e gli anni dopo restano chiusi.

## Cosa corre
1. Generazioni 1, 2, 3 e 4: passo 4 di `allena.js`, con le regole già scritte in REGOLE-2023.md. Poi la domanda sul tono dei social, come da quelle regole.
2. Generazione 4B, com'è in `gen4b.js`.
3. I 14 approcci, ognuno con la variante scelta allora su 2020 e 2021.
4. I bot del Laboratorio: 5 per iniziare, 12 complessi, 10 trovati dalla ricerca, 1 salvato da Plinio.
5. I 78 bot in positivo in tutti e tre gli anni, gli 89 in positivo con i segnali spostati e tutti i 40.000 della ricerca, per sapere quanto era facile guadagnare nel 2023.

500 euro finti, costi compresi, stessi conti degli altri anni.

## Come si giudica
- **La ricerca ha trovato qualcosa di vero** solo se tra i 78 la quota in positivo nel 2023 (almeno 10 giri) è più alta di quella degli 89 finti, con probabilità del caso sotto 0,05 (prova di Fisher a una coda). Si riporta anche la quota di tutti i 40.000.
- **Un bot è confermato** solo se guadagna, fa almeno 10 operazioni, ha calo massimo sotto il 25% e batte la Moneta con probabilità sotto 0,05 diviso il numero di bot del suo gruppo (10 della ricerca, 14 approcci, 12 complessi, 16 della 4B; 0,05 per gli altri).
- Se guadagna senza battere la Moneta si scrive "guadagna, ma come il caso". Accanto a ogni bot si riporta chi compra e tiene gli stessi mercati.
- **Generazioni**: si confrontano la media al mese e il voto della 4 con quelli di 1, 2, 3 e 4B.

## Buchi dei dati social, noti prima
Twitter finisce il 22 giugno. Di Reddit ci sono solo i post di dicembre. Hacker News c'è tutto l'anno ma con pochi titoli. La quantità ("se ne parla") viene solo da Reddit, quindi manca quasi sempre: i bot che la usano compreranno poco o niente, e non sarà colpa della regola.

## Impronte (sha256, prime 16 cifre)
- bot bloccati del Laboratorio e della ricerca: 53ef1891bc121bbf
- gen1.js: 5a5fd081954eadf3
- gen2.js: 78613a119c77c924
- gen3.js: 8b75bc3133aab79c
- gen4.js: 6e8d88307cddd5a9
- gen4b.js: d9892e38ac9b1c95
- aggiorna4.js: c79fcc5e15e31d42
- approcci.js: 3313ed95369210ff
- banco.js: 589102e79fa10a54
- simula.js: 40cd23e7a432b6c0
- rischio.js: 21e7ab2f557e313a
- voto2.js: 28d7e5308207663f
- gente.js: 4524fa0b6fe4060a
- gente-bot.js: d3c87c99f7e25742
- prova-gente.js: 66845b6d80d0ff4b
- ricerca.js: 9d7005273d575a97
- prova-2023.js: 4472d043faf66f4b
- laboratorio-motore.js: 5c25df8e0bd55689

## Esito

- **Ricerca**: nel 2023 restano in positivo 24 dei 78 bot (31%) e 40 degli 89 finti (45%). Fisher p = 0,98: la ricerca non aveva trovato nulla di vero. Dei dieci scelti 4 guadagnano con almeno 10 giri, 4 perdono, 2 non comprano mai. L'unico "solido", Fine mese prudente, perde il 22,5%.
- **Confermati**: solo Griglia 4B (+8,7%, calo 6%, 267 giri, p = 0,001 sotto la soglia 0,0031). Nel 2022 però aveva perso il 15,3% e nel 2020 e 2021 non batteva la Moneta.
- **Generazioni**: media al mese 1 −6,60%, 2 −0,50%, 3 −0,17%, 4 −0,14%, 4B −0,09%. La 4 è la meno peggio, ma in media nessuna cresce.
- **Approcci**: 9 su 14 guadagnano, nessuno batte la Moneta con la soglia registrata. **Complessi**: 4 su 12 guadagnano con almeno 10 giri, nessuno batte la Moneta.
- **Tono dei social**: voto medio −2,57 con il tono, −3,31 senza; date sbagliate −2,83; p = 0,060. Non supera la soglia del 5%.
- Chi comprava e teneva: Bitcoin +144%, 10 cripto +166%, 10 azioni +102%, SPY +18%.
