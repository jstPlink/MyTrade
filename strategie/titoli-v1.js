'use strict';
// Idea: le notizie buone o cattive possono muovere il mercato nelle ore successive.
// Segnale: tono medio dei titoli delle ultime 3 ore sopra +0,15, con almeno 6 titoli.
// Uscita: tono dei titoli sotto −0,1, 10 ore passate o −3%.
// Rischio: quando il titolo esce, il prezzo può essersi già mosso.
const { netto, pct, aspetta, compra, vendi } = require(process.env.BOT_BASE + '/indicatori');
module.exports = {
  nome: 'Titoli', versione: 1, capitaleLibero: true, fonti: 'notizie',
  inBreve: 'Compra dopo una serie di titoli positivi, esce quando i titoli diventano negativi.',
  bene: 'Va bene se il mercato reagisce con calma alle notizie.',
  male: 'Va male se ha già reagito.',
  decidi(m) {
    const s = m.notizie, n = netto(m), t = x => x.toFixed(2).replace('.', ',').replace('-', '−');
    if (m.btc > 0) {
      if (n <= -.03) return vendi(m, `Perdo il ${pct(-n)}: esco.`);
      if (m.ora - m.memoria.da > 10 * 3600_000) return vendi(m, 'Sono passate 10 ore: la notizia è vecchia.');
      if (!s.pronto || s.tono3 === null) return aspetta('Mancano le notizie: tengo senza decidere.');
      return s.tono3 < -.1 ? vendi(m, `I titoli sono diventati negativi (${t(s.tono3)}): vendo.`) : aspetta(`I titoli non sono negativi (${t(s.tono3)}): tengo.`);
    }
    if (!s.pronto) return aspetta(s.motivo + ' Sto ferma.');
    if (s.tono3 === null || s.n3 < 6) return aspetta(`Solo ${s.n3} titoli in 3 ore: troppo pochi.`);
    return s.tono3 > .15 ? compra(m.euro * .75, `${s.n3} titoli in 3 ore con tono positivo (${t(s.tono3)}): compro.`, () => { m.memoria.da = m.ora; }) : aspetta(`Tono dei titoli ${t(s.tono3)}: compro sopra 0,15.`);
  },
};
