'use strict';
// Idea: il prezzo tende a tornare verso il valore medio pagato da tutti nella giornata.
// Segnale: prezzo oltre 2 deviazioni sotto la media delle 24 ore pesata sui volumi, e lontano almeno quanto costa operare.
// Uscita: ritorno alla media, oppure −4%.
// Rischio: quando cambia il livello del mercato, la media insegue il prezzo e il ritorno non arriva.
const { media, dev, netto, pct, aspetta, compra, vendi } = require(process.env.BOT_BASE + '/indicatori');
module.exports = {
  nome: 'Elastico', versione: 1, capitaleLibero: true, fonti: 'prezzo',
  inBreve: 'Compra quando il prezzo è troppo lontano dalla media pagata nelle ultime 24 ore e vende al ritorno.',
  bene: 'Va bene in un mercato stabile.',
  male: 'Va male se il prezzo si sposta su un livello nuovo.',
  decidi(m) {
    const c = m.candele.slice(-96), vol = c.reduce((s, k) => s + k.volume, 0), vwap = vol ? c.reduce((s, k) => s + (k.max + k.min + k.chiude) / 3 * k.volume, 0) / vol : media(c.map(k => k.chiude));
    const s = dev(c.map(k => k.chiude)), z = s ? (m.prezzo - vwap) / s : 0, spazio = vwap / m.prezzo - 1;
    if (m.btc > 0) { const n = netto(m); return n <= -.04 ? vendi(m, `Perdo il ${pct(-n)}: l’elastico si è rotto.`) : m.prezzo >= vwap ? vendi(m, `Il prezzo è tornato alla media (${Math.round(vwap)} €): vendo.`) : aspetta(`Aspetto il ritorno verso ${Math.round(vwap)} €.`); }
    return z < -2 && spazio > m.costoGiro + .002 ? compra(m.euro * .8, `Prezzo ${pct(spazio)} sotto la media di 24 ore: compro il ritorno.`) : aspetta(`Distanza dalla media: ${z.toFixed(1).replace('.', ',')} deviazioni, compro sotto −2 se il margine copre i costi.`);
  },
};
