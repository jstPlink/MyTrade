# MyTrade sul NAS

Solo soldi finti: l'app non può fare ordini veri. Il NAS scarica da GitHub un'immagine già pronta. Nella cartella di MyTrade servono solo `docker-compose.yaml` e `.env`; `dati`, `diario` e `segreti` li crea l'app.

## 1. Prima installazione
Copia `docker-compose.yaml` e `.env.example` nella cartella, rinomina il secondo in `.env` e scrivi `BOT_PASSWORD`. Poi:
```
docker compose pull && docker compose up -d
```

## 2. Aggiornamento
A ogni modifica su GitHub parte la costruzione dell'immagine (scheda Actions, qualche minuto). Quando è verde, sul NAS:
```
cd /volume1/docker/mytrade && docker compose pull && docker compose up -d
```
Password, chiavi, dati e prove in corso restano. L'app non si aggiorna da sola. La versione in uso si legge accanto al titolo.

### Cambiare la password
Nel file `.env` modifica la riga `BOT_PASSWORD=`, poi `docker compose up -d`. Tutti i dispositivi dovranno scrivere quella nuova. La riga `BOT_UTENTE`, se c'è, non serve più.
Ogni dispositivo resta collegato 30 giorni. Dopo 5 errori bisogna aspettare, sempre di più.

## 3. Chiavi di eToro e Gemini (facoltative)
Stanno nello stesso file `.env` della password, sul NAS.
1. **Crea la chiave di Gemini:** apri https://aistudio.google.com/apikey, entra con il tuo account Google, crea una chiave API e copiala. Usa un progetto **senza fatturazione**: con la fatturazione attiva le domande si pagano.
2. **Prepara le righe vuote** nel `.env`. Il comando aggiunge solo quelle che mancano e non cambia né mostra le altre; si può rilanciare:
   ```
   cd /volume1/docker/mytrade && [ -f .env ] && for k in ETORO_API_KEY ETORO_USER_KEY GEMINI_API_KEY; do grep -q "^$k=" .env || { [ -z "$(tail -c1 .env)" ] || echo >> .env; echo "$k=''" >> .env; }; done
   ```
3. **Scrivi le chiavi:** `nano .env` (oppure `vi .env`, o l'editor di testo del NAS). Metti ogni chiave tra gli apici, senza spazi. In nano si salva con Ctrl+O e Invio, si esce con Ctrl+X.
   Per eToro usa, se puoi scegliere, chiavi di **sola lettura**: MyTrade legge soltanto.
4. **Ricarica**, ogni volta che cambi il `.env`. `docker compose restart` non basta, perché non rilegge il file:
   ```
   docker compose up -d
   ```
   Se esiste anche `segreti/chiavi.env`, vincono le chiavi scritte lì.
5. Nella pagina, scheda **Social**, riquadro **Collegamenti con chiave**, premi **Prova collegamento**:
   - **collegato**: funziona
   - **chiave mancante**: la riga non c'è, è vuota o l'app non è stata riavviata
   - **chiave rifiutata**: chiave copiata male, scaduta o senza permesso
   - **limite raggiunto**: aspetta, riparte da solo

## 4. Far partire la gara
Nella scheda **Gara** scegli durata, importo, perdita massima e mercati, poi premi **Avvia**: 20 strategie su 22 mercati, ognuna con il suo portafoglio finto. Se Gemini è collegato parte anche lui.
Meglio collegare Gemini **prima** di premere. Se lo colleghi dopo, parte da solo con la stessa durata e la classifica lo segnala.
I bot che usano i social hanno bisogno di circa 6 ore di dati: all'inizio stanno fermi e lo scrivono. Se vuoi una gara più equa, aggiorna l'app e avvia la gara il giorno dopo.

## 5. Tornare a una versione precedente
Su GitHub, in Packages, ogni versione ha la sua etichetta, per esempio `2.1.0`. Aggiungi al file `.env` la riga `IMMAGINE=ghcr.io/jstplink/mytrade:2.1.0` e lancia `docker compose up -d`. Per tornare all'ultima, togli la riga.

## Comandi utili
- Vedere cosa fa: `docker compose logs -f`
- Fermare: `docker compose stop`. Il tempo delle prove scorre anche ad app spenta.

## Sicurezza
- In casa la pagina è in http, non cifrata. Da fuori usa solo il tunnel in https e **non aprire la porta sul router**. Se la pagina si raggiunge da Internet, la password è l'unica difesa: semplice da ricordare va bene, ma non una ovvia come `1234`.
- Dai post di eToro si usano solo conteggi. A Gemini arrivano prezzi, numeri, il portafoglio finto e qualche frase pubblica senza nomi né link. Con il piano gratuito Google può usare quello che riceve per migliorare i suoi prodotti; per chi sta in Europa le sue condizioni prevedono regole più strette.
