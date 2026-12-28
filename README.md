# MyTrade

Gara tra 20 strategie a regole fisse e un agente Gemini, con **soldi finti** e prezzi veri di 22 mercati, tra cripto, azioni e indici (dati pubblici di Kraken). Legge social e notizie pubblici, ne misura il tono e le correlazioni con il prezzo. Non può fare ordini veri e non è un consiglio di investimento.

- In locale: `node server.js` (Node 22 o superiore, nessuna dipendenza), poi http://localhost:8765
- Con Docker: vedi [LEGGIMI-NAS.md](LEGGIMI-NAS.md)
- Test: `node test/prova.js`
- Come si scrive una strategia: [strategie/_LEGGIMI.md](strategie/_LEGGIMI.md)
