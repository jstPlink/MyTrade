'use strict';
// La generazione 4B copiata a mano deve essere quella scelta dalle prove (se i risultati sono su questo computer) e cambiare solo cinque bot.
const assert = require('assert'), fs = require('fs'), path = require('path'), { CAMBI, opzione, BOT } = require('../allenamento/gen4b'), f = path.join(__dirname, '../dati/allenamento/risultati/gen4b.json');
assert.equal(BOT.length, 16); assert.equal(Object.keys(CAMBI).length, 5); assert(BOT.every(b => typeof b.regole.mese === 'boolean' && [10, 20].includes(b.regole.limite)));
if (fs.existsSync(f)) { const j = JSON.parse(fs.readFileSync(f, 'utf8')); for (const [id, i] of Object.entries(j.finale)) assert.deepEqual(opzione(id), j.menu[i], id); }
console.log('Generazione 4B: tutto a posto.');
