'use strict';
// Idea: seguire la salita, ma solo se è appena iniziata. Dalla v1: nella prova vecchia ha comprato a circa 46.900 € dopo che il prezzo era già salito del 6%.
// Segnale: media di 3 ore sopra quella di 12 e in aumento, con prezzo non più del 2% sopra la media delle ultime 24 ore.
// Uscita: media veloce sotto la lenta di 0,3% (la v1 usciva a 0,1%) o discesa del 3% dal massimo.
// Rischio: in un mercato che oscilla paga commissioni a ogni falso avvio.
const { chiusure, ema, sma, pct, aspetta, compra, vendi } = require(process.env.BOT_BASE + '/indicatori');
module.exports = {
  nome: 'Tendenza', versione: 2, capitaleLibero: true, fonti: 'prezzo',
  inBreve: 'Segue la salita solo se è appena partita: se il prezzo è già corso troppo, non la insegue.',
  bene: 'Va bene all’inizio di una salita duratura.',
  male: 'Va male se il prezzo cambia direzione di continuo.',
  decidi(m) {
    const v = chiusure(m.candele), d = ema(v, 12) / ema(v, 48) - 1, g = m.memoria;
    if (m.btc > 0) {
      g.picco = Math.max(g.picco || 0, m.prezzo); const calo = 1 - m.prezzo / g.picco;
      if (calo >= .03) return vendi(m, `Sceso del ${pct(calo)} dal massimo: esco.`, () => { g.picco = 0; g.usata = true; });
      if (d < -.003) return vendi(m, 'La salita è finita: vendo.', () => { g.picco = 0; g.usata = true; });
      return aspetta('La salita regge: tengo.');
    }
    if (d <= 0) g.usata = false; // ogni salita si prova una volta sola
    const corsa = m.prezzo / sma(v, 96) - 1;
    if (g.usata) return aspetta('Ho già provato questa salita: aspetto la prossima.');
    if (d > .002 && d > ema(v.slice(0, -4), 12) / ema(v.slice(0, -4), 48) - 1) return corsa <= .02 ? compra(m.euro * .9, `Salita appena partita (${pct(corsa)} sopra la media di 24 ore): compro.`) : aspetta(`Il prezzo è già corso troppo (${pct(corsa)} sopra la media di 24 ore): non lo inseguo.`);
    return aspetta('Nessuna salita nuova.');
  },
};
