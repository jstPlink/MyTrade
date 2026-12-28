'use strict';
// Idea: un movimento con molti scambi conta più di uno con pochi.
// Segnale: mezz’ora con volumi almeno 3 volte il normale e prezzo in salita di almeno lo 0,3%.
// Uscita: quando nelle ultime 3 ore gli scambi in discesa superano di 1,5 volte quelli in salita, o −3%.
// Rischio: i grandi volumi segnano anche la fine di un movimento.
const { mediana, netto, pct, aspetta, compra, vendi } = require(process.env.BOT_BASE + '/indicatori');
module.exports = {
  nome: 'Volume', versione: 1, capitaleLibero: true, fonti: 'prezzo e volumi',
  inBreve: 'Segue i movimenti accompagnati da molti più scambi del solito.',
  bene: 'Va bene se entrano compratori importanti.',
  male: 'Va male se il picco di scambi è l’ultimo della salita.',
  decidi(m) {
    const c = m.candele, u = c.slice(-2), normale = mediana(c.slice(-194, -2).map(k => k.volume)) || 0, volte = normale ? (u[0].volume + u[1].volume) / 2 / normale : 0, mossa = u[1].chiude / u[0].apre - 1;
    if (m.btc > 0) {
      const n = netto(m), x = c.slice(-12), su = x.filter(k => k.chiude > k.apre).reduce((s, k) => s + k.volume, 0), giu = x.filter(k => k.chiude < k.apre).reduce((s, k) => s + k.volume, 0);
      if (n <= -.03) return vendi(m, `Perdo il ${pct(-n)}: esco.`);
      return giu > su * 1.5 && m.ora - m.memoria.da > 3 * 3600_000 ? vendi(m, 'Adesso gli scambi più forti sono in vendita: esco.') : aspetta('Gli acquisti reggono: tengo.');
    }
    return volte >= 3 && mossa >= .003 ? compra(m.euro * .85, `Scambi ${volte.toFixed(1).replace('.', ',')} volte il normale con prezzo in salita: compro.`, () => { m.memoria.da = m.ora; }) : aspetta(`Scambi a ${volte.toFixed(1).replace('.', ',')} volte il normale: ne servono 3 con prezzo in salita.`);
  },
};
