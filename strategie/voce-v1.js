'use strict';
// Idea: se il tono dei social migliora rispetto al loro solito, può arrivare chi compra.
// Segnale: tono delle ultime 3 ore almeno 1,2 deviazioni sopra il normale, con almeno 15 post.
// Uscita: tono tornato sotto il normale, 12 ore passate o −3%.
// Rischio: il tono spesso segue il prezzo invece di anticiparlo; è misurato a parole, l’ironia inganna.
const { netto, pct, aspetta, compra, vendi } = require(process.env.BOT_BASE + '/indicatori');
module.exports = {
  nome: 'Voce', versione: 1, capitaleLibero: true, fonti: 'social',
  inBreve: 'Compra quando sui social il tono diventa molto più positivo del solito.',
  bene: 'Va bene se l’entusiasmo arriva prima del prezzo.',
  male: 'Va male se arriva dopo.',
  decidi(m) {
    const s = m.social, n = netto(m);
    if (m.btc > 0) {
      if (n <= -.03) return vendi(m, `Perdo il ${pct(-n)}: l’entusiasmo non è bastato.`);
      if (m.ora - m.memoria.da > 12 * 3600_000) return vendi(m, 'Sono passate 12 ore: esco.');
      if (!s.pronto || s.zTono === null) return aspetta('Mancano i social: non decido nulla, tengo quello che ho.');
      return s.zTono < 0 ? vendi(m, 'Il tono dei social è tornato sotto il normale: vendo.') : aspetta('Il tono dei social resta buono: tengo.');
    }
    if (!s.pronto) return aspetta(s.motivo + ' Sto ferma.');
    if (s.zTono === null || s.n3 < 15) return aspetta(`Solo ${s.n3} post in 3 ore: troppo pochi per giudicare il tono.`);
    return s.zTono >= 1.2 ? compra(m.euro * .7, `Tono dei social molto sopra il normale (${s.n3} post in 3 ore): compro.`, () => { m.memoria.da = m.ora; }) : aspetta(`Tono dei social nella norma (${s.zTono.toFixed(1).replace('.', ',')}, compro da 1,2).`);
  },
};
