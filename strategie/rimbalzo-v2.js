'use strict';
// Idea: comprare dopo un calo brusco. Dalla v1: l’unica prova era in guadagno del 5% circa sulla somma investita ma usava solo un terzo dei soldi, e la v1 incassa già allo 0,4%.
// Segnale: forza (RSI) scesa sotto 30 e poi risalita di almeno 5 punti: si compra la ripresa, non la caduta.
// Uscita: lascia correre: vende quando il guadagno arretra di 1 punto dal massimo, oppure a -3,5%.
// Rischio: falsi rimbalzi dentro una discesa.
const { chiusure, rsi, pct, netto, aspetta, compra, vendi } = require(process.env.BOT_BASE + '/indicatori');
module.exports = {
  nome: 'Rimbalzo', versione: 2, capitaleLibero: true, fonti: 'prezzo',
  inBreve: 'Dopo un calo brusco aspetta il primo segno di ripresa, compra e lascia correre il guadagno.',
  bene: 'Va bene se il rimbalzo è ampio.',
  male: 'Va male se la ripresa è finta.',
  decidi(m) {
    const f = rsi(chiusure(m.candele)), g = m.memoria;
    if (m.btc > 0) {
      const n = netto(m); g.max = Math.max(g.max ?? n, n);
      if (n <= -.035) return vendi(m, `Perdo il ${pct(-n)}: il rimbalzo non è arrivato, esco.`, () => { g.max = undefined; g.fondo = 100; });
      if (g.max > .012 && n < g.max - .01 && n > 0) return vendi(m, `Il guadagno era arrivato al ${pct(g.max)} e sta calando: incasso ${pct(n)}.`, () => { g.max = undefined; g.fondo = 100; });
      return aspetta(`Seguo il rimbalzo: adesso ${n >= 0 ? '+' : '−'}${pct(Math.abs(n))} netto.`);
    }
    g.fondo = f > 50 ? 100 : Math.min(g.fondo ?? 100, f);
    if (g.fondo < 30 && f >= g.fondo + 5) return compra(m.euro * .9, `La forza era scesa a ${Math.round(g.fondo)} e ora risale a ${Math.round(f)}: compro la ripresa.`);
    return aspetta(g.fondo < 30 ? `Calo brusco in corso (forza ${Math.round(f)}): aspetto che risalga.` : `Nessun calo brusco: forza ${Math.round(f)} su 100.`);
  },
};
