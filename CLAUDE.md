# MyTrade (ex BotTrading): note per Claude Code

App locale che lancia bot di trading con denaro **finto** su prezzi **reali** (22 mercati: 12 cripto e 10 azioni/ETF, dati pubblici Kraken). Rispondi in italiano, con parole semplici: l'utente vuole un'app facile da capire.

## Cosa ha chiesto l'utente (dalla chat del 23/12/2026)
- Bot che studiano il mercato e provano acquisti e vendite di Bitcoin con soldi finti.
- Ogni nuovo bot parte con 500 €. Ogni prova dura 2 giorni.
- Alla fine di una prova l'utente chiederà modifiche e nuove versioni dei bot.
- Ha chiesto se esistono bot che guadagnano poco ma in modo stabile. Risposta data: nessuno pubblico e affidabile. Non promettere guadagni e non presentare una prova di 2 giorni come dimostrazione.
- L'app gira sul NAS con Docker (vedi Pubblicazione).

## Pubblicazione
- Il codice sta su GitHub (`jstPlink/MyTrade`, pubblico). A ogni push su `main` il workflow `docker.yml` lancia i test e pubblica `ghcr.io/jstplink/mytrade:latest`. Il NAS scarica solo l'immagine: `docker compose pull && docker compose up -d`.
- **Versione (chiesta dall'utente, 28/12/2026): ogni aggiornamento ha il suo numero.** Prima del commit aggiungere in cima a `versioni.json` la nuova voce con le novità in parole semplici: `x.y.Z` correzioni, `x.Y.0` novità, `X.0.0` cambi che toccano dati o uso. Commit che inizia con `vX.Y.Z`, poi tag git uguale. L'app la mostra accanto al titolo e in fondo alla scheda "Gara"; l'immagine prende la stessa etichetta.
- Repository pubblico: mai password, chiavi, indirizzi del NAS, dati o diario.
- Le strategie sono dentro l'immagine: per aggiungerne una serve un push.

## Regole
- Solo simulazione. Non aggiungere ordini reali, chiavi API o conti di exchange senza una richiesta esplicita dell'utente, e in quel caso spiegare prima i rischi.
- **Mai modificare una strategia già usata**: creare un nuovo file, es. `strategie/griglia-v2.js`, con `versione: 2`. Così v1 e v2 si confrontano nella stessa finestra di tempo.
- Le prove in corso usano una copia congelata della strategia (`dati/prove/<id>.strategia.js`). `indicatori.js` invece è condiviso: aggiungere funzioni nuove, non cambiare quelle esistenti.
- Non toccare i file in `dati/` mentre l'app è accesa. Non cancellarli: sono i risultati.
- `diario/` è l'archivio che cresce soltanto (articoli, titoli, messaggi dell'analista, note dell'utente in `.jsonl`, più `prossime-scelte.md` che l'app riscrive a ogni messaggio). Non cancellarlo né accorciarlo: serve a rianalizzare in futuro cause e contenuti. Prima di proporre nuove versioni dei bot leggi `diario/prossime-scelte.md`.
- Cambiare `motore.js`, `mercati.js`, `server.js` o `impostazioni.json` richiede di chiudere e riaprire l'app (le prove riprendono; la pausa viene segnata se supera 5 minuti). In locale, per una nuova strategia basta ricaricare la pagina.
- Nessuna dipendenza npm: solo Node 22 (serve WebSocket per Bluesky).
- Dopo ogni modifica: `node test/prova.js` deve finire con "Tutto a posto."

## Come preparare una nuova versione
1. Leggi `dati/rapporti/*.md` (uno per prova finita) e, se serve, i `punti` nel JSON in `dati/prove/`.
2. Confronta sempre con "comprando e tenendo Bitcoin", non solo con i 500 €. Guarda anche commissioni, calo massimo e ore di app spenta.
3. Cambia **una cosa sola** per versione, e spiega all'utente cosa e perché.
4. Evita di adattare i numeri a una singola prova: 2 giorni sono pochissimi dati. Meglio ripetere e lanciare v1 e v2 insieme.
5. Formato delle strategie: `strategie/_LEGGIMI.md`.

## Struttura
- `Avvia BotTrading.bat`: avvio con doppio clic, apre http://localhost:8765
- `server.js`: pagina e comandi, giro ogni 10 secondi
- `test/`: `prova.js` lancia tutto in parallelo; `strumenti/simulazione.js` prova le strategie su prezzi storici
- `mercati.js`: elenco dei mercati, prezzi e candele da Kraken, misure di stabilità
- `chat.js`: chat con Gemini, solo domande e risposte
- `motore.js`: portafogli, ordini simulati, scadenza a 48 ore, salvataggio, rapporti
- `strategie/`: un file = un bot lanciabile
- `public/`: la schermata
- `impostazioni.json`: 500 €, 48 ore, commissione cripto 0,80% e azioni 0,25%, scivolamento 0,02%

## Scelte da conoscere
- **Versione 3.0.0 (28/12/2026, chiesta dall'utente):** ogni strategia ha una prova separata per ogni mercato (campo `mercato`, assente = BTC nelle prove vecchie). Lancio di gruppo, scadenza e chiusura per tutte insieme (`lanciaTutte`, `cambiaScadenza`, `chiudiTutte`), massimo 31 giorni.
- **Azioni:** sono i token xStocks di Kraken in dollari (`asset_class=tokenized_asset`), convertiti con EUR/USD. Commissione ufficiale Kraken Pro 0,08% (kraken.com/pro/fees, 28/12/2026); in `impostazioni.json` c'è 0,25% per tenere conto del cambio, che è una stima. Con 4 ore senza scambi o differenza compra/vendi oltre l'1,5% il mercato è "fermo": nessuna operazione, neppure alla scadenza. Scartati perché poco scambiati: SMCI, NFLX, V, LLY, AVGO, XLE.
- **Strategie con social, notizie o indice:** solo sulle cripto (`soloCripto`), perché i segnali parlano di cripto.
- **Molte prove:** circa 350 punti per prova, una copia del codice per gara (`gara-…strategia.js`), un rapporto solo per gara in `diario/lezioni.md`, `dati/battito.json` per riconoscere le pause. `/api/stato` manda solo righe brevi; grafico e operazioni da `/api/prova?id=`.
- **Gemini v2:** una domanda sola per tutti i mercati, ogni decisione controllata da sola (`validaTutte`). La chat ha 20 domande al giorno separate, non muove nulla e resta in `diario/chat-gemini.jsonl`. Se il modello principale dà 503 o tace, risponde `RISERVA` (anch'esso gratuito); mai per aggirare un limite 429.
- **Pagina:** gli script condividono i nomi globali: mai due funzioni con lo stesso nome (lo controlla `test/server.js`).
- **Aggiornamento del 28/12/2026, chiesto dall'utente:** tolta la chat con i bot e i loro messaggi; restano solo le sezioni dell'analista. 20 strategie da lanciare insieme per 48 ore ("Avvia tutte per 48 ore", 500 €, perdita massima 10%) più Gemini.
- **Social (`fonti.js`, `social.js`, `tono.js`):** su disco solo conteggi per quarto d'ora, mai testi né autori. Tono a dizionario pesato, non un modello. Correlazioni orarie con ritardi da −6 a +6 ore, minimo 48 campioni. X/Twitter, Reddit e StockTwits NON sono collegati (accesso a pagamento o vietato): non aggirare i blocchi.
- **Chiavi (`chiavi.js`):** nel file `.env` (scelta dell'utente, 28/12/2026) o, in alternativa, in `segreti/chiavi.env`. Mai leggerle, stamparle o chiederle in chat; non devono finire in pagina, registri o indirizzi.
- **Gemini (`gemini.js`, `consulente.js`, `strategie/gemini-v2.js`):** solo piano gratuito, una domanda ogni 30 minuti (mai meno di 15), 48 al giorno (`impostazioni.json`). Schema fisso controllato da `valida`; ogni errore vale "aspetta". I testi pubblici sono non fidati e restano separati dalle istruzioni. A Gemini non vanno i testi di eToro, 4chan e Mastodon. Provato solo con un servizio finto.
- **eToro (`fonti.js`):** solo GET (ricerca strumenti e feed). Il formato vero dei post non è stato visto: `postEtoro` cerca i campi con prudenza. Provato con chiavi vere il 28/12/2026: legge i post.
- **Accesso (`accesso.js`, 28/12/2026):** solo password (`BOT_PASSWORD`), niente nome utente né finestra del browser; cookie firmato di 30 giorni, segreto in `dati/sessione.key`. I vecchi cicli automatici (spenti, fuori da questa cartella) usavano utente e password: se si riattivano vanno adattati a `POST /api/entra`.
- **Limite di perdita:** le prove nuove (`autoChiudi`) si chiudono da sole; "in attesa" esiste solo per quelle create prima.
- **Fonti dati (dicembre 2026):** notizie = Google News RSS (una richiesta per giorno), Cointelegraph, Decrypt; valutazione a parole chiave su titolo e riassunto (`notizie.js`), non LLM. Storico prezzi lungo = Binance klines BTCEUR giornalieri dal 2020 (`storico.js`, cache in `dati/storico-btceur.json`). Indice = alternative.me. Altre fonti: vedi sopra.
- **Importo, parti e stop (23/12/2026, valgono solo per le strategie senza `capitaleLibero`, cioè le v1):** l'importo è scelto a ogni lancio (30–1.000.000 €, default 500). Il motore (non le strategie) divide il budget in 3 parti: la 1ª subito; la 2ª a metà tempo se la perdita non supera il limite; la 3ª dopo il 75% del tempo solo se il prezzo è salito almeno max(1%, 1,5× costo giro) con direzione netta (efficienza ≥ 0,25) e la perdita è sotto il limite. Alle strategie arrivano `euro` e `budget` già limitati alle parti sbloccate, quindi le strategie v1 non sono cambiate. Alla scadenza, se la perdita supera la "perdita massima" scelta (default 5%), la prova va in stato `in attesa`: non vende, l'utente sceglie "Vendi tutto e chiudi" o "Dai più tempo". Interpretazione mia di una richiesta scritta in modo poco chiaro: da confermare con l'utente. Le prove nate prima di questa modifica non hanno parti né limite.
- **Schede:** Gara, Mercati, Gemini, Social, Analista. L'analista scrive ogni 2 ore con regole fisse (`analista.js`) e a fine gara la classifica con le lezioni (`lezioni.js`, `diario/lezioni.md`: leggerlo prima di proporre nuove versioni). Le decisioni di Gemini si leggono nella scheda Gemini.
- Commissione 0,80%: tariffa Kraken Pro per ordini immediati al livello più basso (verificata a dicembre 2026). Un giro compra+vendi costa circa l'1,64%, quindi i bot che operano spesso partono svantaggiati. Exchange diversi hanno tariffe diverse: si cambia in `impostazioni.json` e vale per le prove nuove.
- Si compra al prezzo di vendita del mercato (ask) e si vende a quello di acquisto (bid).
- Il valore mostrato è sempre "se vendessi tutto adesso", costi compresi, anche per il confronto con chi tiene Bitcoin fermo.
- I 2 giorni scorrono anche ad app spenta. Se la scadenza arriva ad app spenta, si usa il prezzo storico di quel momento (disponibile per circa 7 giorni).
- Le tre strategie v1 (Tendenza, Rimbalzo, Griglia) sono punti di partenza da manuale, superate dalle v2. Sono state verificate solo su mercati inventati, per controllare i conti: **non** su dati storici reali.

## Allenamento sul passato (dal 28/12/2026)
- **Chi fa cosa:** il NAS scarica e conserva i dati (`archivio.js`, `dati/storico/<anno>/`, si accende dalla scheda Simulazione); il portatile allena (`allenamento/Allena.bat`, un passo per avvio); i risultati tornano nel NAS (`dati/allenamento/passo-N.json`) e si leggono nella scheda Simulazione. L'indirizzo del NAS sta solo in `dati/allenamento/nas.json`, fuori dal repository.
- **Un anno alla volta (scelta dell'utente):** gen 1 corre il 2020, gen 2 il 2021, gen 3 il 2022, gen 4 il 2023, tutte insieme alle generazioni precedenti congelate. La gen 5, che ha imparato anche dal 2023, rifà 2020 e 2021 senza cambiare: è etichettata "anno già visto". Conta solo il voto di ogni generazione sul suo anno nuovo. **Il 2024 e gli anni dopo restano chiusi finché l'utente non dà il via.** L'allenamento si avvia solo quando l'utente dice che è al PC.
- **Scrivere la generazione dopo:** leggere solo `dati/allenamento/analisi/passo-N.json` (base, uscite, regimi, varianti dei parametri) e i dati degli anni già corsi; copiare `genN.js` in `genN+1.js`; cambiare poche regole per bot, con un motivo, e scriverlo in `cambi[id] = { imparato, cambiato, perche, prova }`; `node allenamento/allena.js --lezioni` lo pubblica nella scheda Simulazione senza far correre nulla; `node allenamento/allena.js --verifica` rifà l'ultimo anno con la generazione nuova accanto alle vecchie (`passo-Nb.json`, anno già visto: controlla solo che le modifiche abbiano effetto, non si ripete per alzare i numeri); poi si aspetta il via dell'utente; preferire zone dove anche i valori vicini vanno bene, mai il singolo valore migliore; aggiornare `attese`. Poi `node test/allenamento.js`: controlla che codice e scheda dicano la stessa cosa e che nessuno legga il futuro. Se una generazione peggiora si dice. I `genN.js` già provati non si toccano (impronta in `congelate.json`).
- **Regole del simulatore:** candele di un'ora chiuse, ordine al primo prezzo dell'ora dopo, funzioni di conto prese da `motore.js`, prove di un mese da 500 € con limite di perdita 10%, differenza compra/vendi stimata (`META`). Il voto (`punteggio` in `simula.js`) è stato fissato prima di vedere qualunque risultato: non cambiarlo per far vincere qualcuno.
- **Notizie storiche:** elenco articoli di GDELT (`data.gdeltproject.org/gdeltv3/gal`), solo i file dei primi 5 minuti di ogni ora (circa 13 GB di traffico per anno, pochi MB salvati); tono col dizionario dell'app. La ricerca di GDELT (`api.gdeltproject.org`) limitava la connessione: non usarla per questo.
- **Fortuna alla pari (`allaPari` in `simula.js`):** la Moneta perde soprattutto per i costi, quindi chi opera poco la batte sempre. Un bot "batte la fortuna" solo se i suoi ingressi rendono più di ingressi a caso nello stesso mese e mercato con la stessa durata, oltre due errori. Il voto non è cambiato.
- **Esperimenti (`varianti2021.js`, `portafoglio.js`, `esperimenti.js`):** varianti decise e pubblicate prima di leggere l'anno, un portafoglio solo che sceglie mercati, importi e frequenza. `node allenamento/esperimenti.js 2021` corre una volta sola e confronta ognuna con 2000 gemelli a caso; con N confronti la soglia è 0,05/N. Non toccare le varianti dopo la corsa.
- **Test incrociati (`elementi.js`, `incroci.js`):** leva, economia, borsa, stablecoin, volumi, notizie, da soli e fino a 4 insieme, e squadre di bot che votano; ricerca nei mesi dispari, verifica nei pari, soglia della fortuna con segnali spostati nel tempo. FRED escluso: i suoi termini vietano questo uso. Nel 2020 nessuna combinazione ha superato la soglia.
- **Dati fino a oggi:** l'archivio scarica anche 2024 e oltre, ma `dati.js` (`ULTIMO`, `controlla`, `giaCorso`) impedisce a simulatore, esperimenti e test incrociati di leggerli. Gli elementi esterni stanno in `el-*.json` (`fonti-elementi.js`). L'anno e il mese in corso si riaggiornano ogni giorno.
- **Voce della gente:** `allenamento/social/` scarica gli archivi (Reddit, tweet, Wikipedia) in `dati/allenamento/social` e tiene solo conteggi per ora e mercato: mai autori o testi, mai nel repo, mai a Gemini. `gente.js` ne fa i segnali, `gente-bot.js` le regole (fissate prima dei risultati), `prova-gente.js` il confronto con e senza e la prova con le date spostate. Punteggi e numero di risposte di Reddit non si usano: sono arrivati dopo.
- **Partenza programmata (`partenza.js`):** `dati/partenza.json` con `{ quando, ore, budget, perdita, stato: "programmata" }`; parte una volta sola.
- **Limiti noti:** solo 10 cripto (Bittensor e Hyperliquid su Binance non c'erano prima del 2024); azioni assenti finché l'utente non crea un account Alpaca gratuito (eToro dà al massimo 1000 candele); social senza storico: tre strategie "non valutabili"; Gemini escluso perché può conoscere il passato.
