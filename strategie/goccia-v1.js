'use strict';
// Idea: non indovinare il momento: comprare poco e spesso, qualunque cosa succeda.
// Segnale: l’orologio: un dodicesimo del budget ogni 3 ore.
// Uscita: nessuna, tiene fino alla fine.
// Rischio: segue il mercato anche quando scende.
const { aspetta, compra } = require(process.env.BOT_BASE + '/indicatori');
module.exports = {
  nome: 'Goccia', versione: 1, capitaleLibero: true, fonti: 'prezzo',
  inBreve: 'Compra un dodicesimo del budget ogni 3 ore, sempre, e non vende mai.',
  bene: 'Va bene se il prezzo scende e poi risale.',
  male: 'Va male se scende e basta.',
  decidi(m) {
    const fatte = m.memoria.fatte || 0, prossima = m.inizio + fatte * 3 * 3600_000;
    if (fatte >= 12) return aspetta('Ho completato i 12 acquisti: tengo fino alla fine.');
    return m.ora >= prossima ? compra(fatte === 11 ? m.euro : m.budget / 12, `Acquisto ${fatte + 1} di 12, a orario fisso.`, () => { m.memoria.fatte = fatte + 1; }) : aspetta(`Fatti ${fatte} acquisti su 12, il prossimo tra ${Math.ceil((prossima - m.ora) / 60_000)} minuti.`);
  },
};
