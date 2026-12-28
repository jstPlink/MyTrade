# Più rischio e vendite al ribasso: lavoro in pausa

Sospeso il 28/12/2026 alle 23:40 su richiesta di Plinio, da riprendere il 29/12 verso le 9. **Nessuna prova è ancora stata corsa: non esiste alcun risultato.** Solo simulazione, solo 2020, 2021 e 2022 (già visti). Il 2023 e gli anni dal 2024 restano chiusi.

## Disegno, deciso prima dei risultati
- Bot: i 16 della generazione 3 e i 16 della generazione 4 (Moneta esclusa).
- **A, più rischio** (32 combinazioni per generazione): limite di perdita 10%, 20%, 35%, nessuno; importo attuale o massimo disponibile; leva 1 o 2; chiusura a fine mese sì o no.
- **B, ribasso** (64 combinazioni per generazione): solo ribasso o acquisto più ribasso; importo del ribasso metà o intero; uscita se il prezzo sale dell'8% o del 15%; limite 10%, 20%, 35%, nessuno; chiusura a fine mese sì o no. Leva 1.
- In tutto 192 combinazioni, 3 anni, 16 bot ciascuna, più lo stress sul finanziamento.
- Il ribasso si apre solo se il prezzo e Bitcoin sono sotto la loro media di 30 giorni. Usa la stessa regola del bot letta allo specchio (prezzo diventa 1/prezzo). Dura al massimo 10 giorni.
- Costi: commissioni attuali più finanziamento 0,03% al giorno. Stress con il triplo; aggiungere anche 0,12% al giorno, il valore dell'esempio nelle pagine di Kraken (le tariffe per moneta non le ho verificate).
- Liquidazione dentro l'ora, al prezzo peggiore dell'ora. Si contano le perdite oltre la somma puntata.
- **Scelta**, per ciascuna generazione: voto medio più alto su 2020 e 2021, con calo massimo medio sotto il 25% in entrambi gli anni e almeno 12 bot su 16 sotto il 25%.
- **Verifica sul 2022**: quella che conta è la generazione 3, perché la 4 è stata scritta dopo aver visto il 2022.
- **Fortuna**: 200 Monete lente, con lo stesso ritmo, durata e importi medi dei bot, che possono anche andare al ribasso. Due versioni: verso a caso, e verso secondo la tendenza lunga. Vale la soglia più severa delle due (95%).

## Fatto
- `rischio.js`: prima bozza del simulatore con leva, ribasso, liquidazione e mesi senza chiusura. **Mai eseguita, da provare.**

## Da fare, in ordine
1. Correggere in `rischio.js` il conteggio delle commissioni d'apertura del ribasso, contate due volte nel totale mostrato, e il commento che ne parla.
2. Scrivere `test/rischio.js`: con le impostazioni attuali deve dare gli stessi numeri di `simula.js` per le generazioni 3 e 4; poi casi a mano per leva, ribasso, finanziamento, liquidazione e assenza di lettura del futuro.
3. Completare questo file con le impronte dei file, prima di guardare i risultati.
4. Correre le prove su più processi, poi scelta su 2020 e 2021 e verifica sul 2022.
5. Pagina locale leggibile sul portatile e rapporto a Plinio, comprese le cose andate male.

Nessuna pubblicazione su GitHub fino al 4 gennaio 2027 alle 19:05.
