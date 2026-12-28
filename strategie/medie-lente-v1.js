'use strict';
// Idea: stare investiti solo quando il periodo è favorevole, senza cercare il momento perfetto.
// Segnale: prezzo sopra la media di 50 ore di almeno lo 0,5%.
// Uscita: prezzo sotto la stessa media di almeno l’1%.
// Rischio: reagisce tardi in entrambi i sensi.
const { chiusure, sma, pct, aspetta, compra, vendi } = require(process.env.BOT_BASE + '/indicatori');
module.exports = {
  nome: 'Medie lente', versione: 1, capitaleLibero: true, fonti: 'prezzo',
  inBreve: 'Resta investita finché il prezzo sta sopra la media di 50 ore; opera pochissimo.',
  bene: 'Va bene nelle fasi lunghe.',
  male: 'Va male se il prezzo balla attorno alla media.',
  decidi(m) {
    const d = m.prezzo / sma(chiusure(m.candele), 200) - 1, testo = `${pct(Math.abs(d))} ${d >= 0 ? 'sopra' : 'sotto'} la media di 50 ore`;
    if (m.btc > 0) return d < -.01 ? vendi(m, `Prezzo ${testo}: il periodo è cambiato, vendo.`) : aspetta(`Prezzo ${testo}: resto investita.`);
    return d > .005 ? compra(m.euro, `Prezzo ${testo}: periodo favorevole, investo tutto.`) : aspetta(`Prezzo ${testo}: resto in euro.`);
  },
};
