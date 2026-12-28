'use strict';
// Idea: gli strappi improvvisi a volte continuano per qualche ora.
// Segnale: +0,8% in un’ora, con le ultime 4 candele quasi tutte in salita.
// Uscita: a tempo: dopo 5 ore, oppure +2% o −3% netti (i costi pesano già 1,6 punti, quindi circa −1,4% di prezzo).
// Rischio: si compra in alto; molte operazioni costano molto.
const { var_, netto, pct, aspetta, compra, vendi } = require(process.env.BOT_BASE + '/indicatori');
module.exports = {
  nome: 'Scatto', versione: 1, capitaleLibero: true, fonti: 'prezzo',
  inBreve: 'Entra negli strappi di un’ora ed esce in fretta, al massimo dopo 5 ore.',
  bene: 'Va bene se lo strappo prosegue.',
  male: 'Va male se è solo una fiammata.',
  decidi(m) {
    const g = m.memoria;
    if (m.btc > 0) {
      const n = netto(m), ore = (m.ora - g.da) / 3600_000;
      if (n >= .02 || n <= -.03 || ore >= 5) return vendi(m, n >= .02 ? `Obiettivo raggiunto: +${pct(n)}.` : ore >= 5 ? 'Sono passate 5 ore: esco comunque.' : `Lo strappo è fallito (−${pct(-n)}).`, () => { g.pausa = m.ora + 2 * 3600_000; });
      return aspetta(`Cavalco lo strappo da ${Math.floor(ore)} ore.`);
    }
    const v = var_(m.candele, 4), su = m.candele.slice(-4).filter(c => c.chiude > c.apre).length;
    if (m.ora < (g.pausa || 0)) return aspetta('Pausa di 2 ore dopo l’ultima uscita.');
    return v >= .008 && su >= 3 ? compra(m.euro * .7, `Strappo del ${pct(v)} in un’ora: entro per poco.`, () => { g.da = m.ora; }) : aspetta('Nessuno strappo: serve almeno +0,8% in un’ora.');
  },
};
