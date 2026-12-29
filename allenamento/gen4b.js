'use strict';
// Generazione 4B: la 4 aggiornata con il voto nuovo (REGOLE-4B.md). Cinque bot cambiano, gli altri undici restano come nella 4: nessuna delle 24 possibilità li migliorava in tutti e tre gli anni.
// Scelta fatta da aggiorna4.js su 2020, 2021 e 2022, anni già visti. Non è collegata all'app né al 2023.
const { bot, IDS, MENU } = require('./aggiorna4');
const CAMBI = {
  'medie-lente': { segnali: 4, importo: 1, mese: false, limite: 20 },
  molla: { segnali: 4, importo: 1, mese: false, limite: 10 },
  rimbalzo: { segnali: 3, importo: 1, mese: false, limite: 10 },
  consiglio: { segnali: 4, importo: 1, mese: false, limite: 10 },
  griglia: { segnali: 4, importo: 1, mese: false, limite: 20 },
};
const opzione = id => ({ ...MENU[0], ...CAMBI[id] });
module.exports = { CAMBI, opzione, BOT: IDS.map(id => ({ ...bot(id, opzione(id)), regole: { mese: opzione(id).mese, limite: opzione(id).limite } })) };
