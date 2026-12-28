# Come è fatta una strategia

Un file `.js` in questa cartella = un bot da lanciare nell'app (basta ricaricare la pagina).
Esporta `nome`, `versione`, `inBreve`, `bene`, `male` e la funzione `decidi(m)`, chiamata circa ogni 10 secondi.

`m` contiene:
- `prezzo`, `bid`, `ask`: prezzo attuale BTC/EUR
- `candele`: fino a 719 candele chiuse da 15 minuti `{t, apre, max, min, chiude, volume}`
- `nuovaCandela`: vero la prima volta che si vede una nuova candela
- `euro`, `btc`, `budget`: il portafoglio
- `prezzoCarico`, `pareggio`: costo medio e prezzo a cui si va in pari (null senza BTC)
- `costoGiro`: costo di comprare + vendere, es. 0.0164 = 1,64%
- `memoria`: oggetto salvato su disco, per ricordare cose tra una chiamata e l'altra
- `ora`: millisecondi

Restituisce una di queste:
- `{ azione: 'compra', euro, motivo }`
- `{ azione: 'vendi', btc, motivo }` (con `speso`, facoltativo: quanto era costata la parte venduta)
- `{ azione: 'aspetta', motivo }`

`dopo(operazione)`, facoltativo, viene eseguito solo se l'ordine è andato a buon fine.
`motivo` è la frase che l'utente legge: italiano semplice.

## Aggiunte del 28/12/2026
Campi facoltativi: `capitaleLibero: true` (decide da sola quanto investire, niente 3 parti), `fonti` (testo mostrato nella pagina), `richiede: 'gemini'` (parte solo se il servizio è collegato).
Una versione più alta con lo stesso nome di file (`griglia-v2.js`) fa diventare "superata" quella prima: resta leggibile ma non si lancia.

`m` contiene anche:
- `inizio`, `fine`, `perditaMaxPct`: orari e limite della prova
- `social`, `notizie`: `{ pronto, motivo, n, n3, normale, tono, tono3, z, zTono }`. Se `pronto` è falso la strategia deve stare ferma e dirlo (`motivo`)
- `impara`: legame misurato tra ogni segnale e il prezzo dell'ora dopo, `{ segnale, n, r, adesso }`
- `indice`: paura/avidità 0–100, oppure null
- `consiglia(dati)`: chiede a Gemini; risponde subito, `nuova: true` solo quando c'è una decisione da eseguire
