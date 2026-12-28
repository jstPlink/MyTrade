'use strict';
// Idea: gruppo di controllo: decide a caso. Se le altre non fanno meglio di così, le loro regole non servono.
// Segnale: un dado con seme fisso, uno per ora: 1 su 6 per comprare.
// Uscita: lo stesso dado: 1 su 10 per vendere.
// Rischio: è pura fortuna, nel bene e nel male.
const { aspetta, compra, vendi } = require(process.env.BOT_BASE + '/indicatori');
const dado = n => { let x = (n ^ 0x5bd1e995) >>> 0; x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d); x = Math.imul(x ^ (x >>> 12), 0x297a2d39); return ((x ^ (x >>> 15)) >>> 0) / 4294967296; };
// Ogni gara e ogni mercato hanno i loro tiri, sempre gli stessi a parità di prova.
const seme = m => [...((m.mercato && m.mercato.id) || 'BTC')].reduce((s, c) => Math.imul(s, 31) + c.charCodeAt(0) | 0, Math.floor(m.inizio / 60_000));

module.exports = {
  nome: 'Moneta', versione: 1, capitaleLibero: true, fonti: 'nessuna',
  inBreve: 'Compra e vende a caso: serve da confronto per tutte le altre.',
  bene: 'Va bene solo per fortuna.',
  male: 'Va male solo per sfortuna.',
  decidi(m) {
    const ora = Math.floor((m.ora - m.inizio) / 3600_000);
    if (m.memoria.tirato === ora) return aspetta(m.btc > 0 ? 'Il dado ha detto di tenere, per ora.' : 'Il dado ha detto di restare fuori, per ora.');
    m.memoria.tirato = ora; const d = dado(seme(m) + ora);
    if (m.btc > 0) return d < 1 / 10 ? vendi(m, 'Il dado dice di vendere.') : aspetta('Il dado dice di tenere.');
    return d < 1 / 6 ? compra(m.euro * .8, 'Il dado dice di comprare.') : aspetta('Il dado dice di restare fuori.');
  },
};
