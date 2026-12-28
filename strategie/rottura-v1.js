'use strict';
// Idea: quando il prezzo supera il massimo di un giorno intero, spesso chi aspettava compra.
// Segnale: chiusura sopra il massimo delle 24 ore precedenti.
// Uscita: chiusura sotto il minimo delle ultime 8 ore.
// Rischio: le rotture false sono frequenti.
const { aspetta, compra, vendi } = require(process.env.BOT_BASE + '/indicatori');
module.exports = {
  nome: 'Rottura', versione: 1, capitaleLibero: true, fonti: 'prezzo',
  inBreve: 'Compra quando il prezzo supera il massimo delle ultime 24 ore, vende sotto il minimo delle ultime 8.',
  bene: 'Va bene se la rottura dà il via a un movimento lungo.',
  male: 'Va male con le rotture false.',
  decidi(m) {
    const c = m.candele, u = c[c.length - 1].chiude, tetto = Math.max(...c.slice(-97, -1).map(k => k.max)), piano = Math.min(...c.slice(-33, -1).map(k => k.min));
    if (m.btc > 0) return u < piano ? vendi(m, `Sotto il minimo delle 8 ore (${Math.round(piano)} €): esco.`) : aspetta(`Tengo finché il prezzo resta sopra ${Math.round(piano)} €.`);
    return u > tetto ? compra(m.euro * .95, `Superato il massimo di 24 ore (${Math.round(tetto)} €): compro.`) : aspetta(`Compro solo sopra ${Math.round(tetto)} €, il massimo delle 24 ore.`);
  },
};
