'use strict';
// Idea: dopo una calma insolita il mercato tende a muoversi di colpo.
// Segnale: oscillazioni delle ultime 5 ore tra le più piccole degli ultimi 3 giorni, poi chiusura sopra la fascia normale.
// Uscita: ritorno sotto la media delle 5 ore.
// Rischio: la molla può scattare verso il basso subito dopo.
const { chiusure, dev, sma, aspetta, compra, vendi } = require(process.env.BOT_BASE + '/indicatori');
const larghezza = (v, fine) => { const x = v.slice(fine - 20, fine); return dev(x) / sma(x, 20); };

module.exports = {
  nome: 'Molla', versione: 1, capitaleLibero: true, fonti: 'prezzo',
  inBreve: 'Aspetta che il mercato sia insolitamente calmo e compra se esce verso l’alto.',
  bene: 'Va bene se dopo la calma parte un movimento.',
  male: 'Va male se il movimento si spegne subito.',
  decidi(m) {
    const v = chiusure(m.candele), u = v[v.length - 1], x = v.slice(-20), centro = sma(x, 20), alto = centro + 2 * dev(x), g = m.memoria;
    if (m.btc > 0) return u < centro ? vendi(m, 'Il prezzo è rientrato sotto la media: la spinta è finita.') : aspetta('La spinta continua: tengo.');
    if (m.nuovaCandela || g.calma === undefined) {
      const ora = larghezza(v, v.length - 1), storia = []; for (let i = v.length - 1; i > 20 && storia.length < 72; i -= 4) storia.push(larghezza(v, i));
      if (storia.filter(s => s < ora).length / storia.length <= .25) g.calma = m.ora; else g.calma ??= 0;
    }
    if (m.ora - g.calma > 4 * 3600_000) return aspetta('Il mercato non è abbastanza calmo.');
    return u > alto ? compra(m.euro * .85, 'Dopo la calma il prezzo è scattato in alto: compro.') : aspetta(`Mercato molto calmo: compro se supera ${Math.round(alto)} €.`);
  },
};
