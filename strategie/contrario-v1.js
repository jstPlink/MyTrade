'use strict';
// Idea: comprare quando gli altri hanno paura e alleggerire quando sono euforici.
// Segnale: indice Fear & Greed: paura estrema = 80% investito, paura = 50%, neutro = 25%, avidità = 0.
// Uscita: riduce quando l’indice passa in una zona più alta.
// Rischio: la paura estrema può durare settimane mentre il prezzo scende.
const { aspetta, compra } = require(process.env.BOT_BASE + '/indicatori');
const ZONE = [[25, .8, 'paura estrema'], [45, .5, 'paura'], [55, .25, 'umore neutro'], [101, 0, 'avidità']];

module.exports = {
  nome: 'Contrario', versione: 1, capitaleLibero: true, fonti: 'indice Fear & Greed',
  inBreve: 'Più il mercato ha paura, più compra; quando torna l’avidità vende.',
  bene: 'Va bene se la paura era esagerata.',
  male: 'Va male se la paura era giustificata.',
  decidi(m) {
    if (m.indice === null) return aspetta('Manca l’indice paura/avidità: sto ferma.');
    const [, quota, nome] = ZONE.find(z => m.indice <= z[0]), adesso = m.btc * m.bid, vuole = m.budget * quota;
    if (m.memoria.zona === nome) return aspetta(`Indice ${m.indice} (${nome}): resto investita al ${quota * 100}%.`);
    const fatto = () => { m.memoria.zona = nome; }, d = vuole - adesso;
    if (Math.abs(d) < m.budget * .1) { fatto(); return aspetta(`Indice ${m.indice} (${nome}): sono già alla quota giusta.`); }
    return d > 0 ? compra(d, `Indice ${m.indice}, ${nome}: porto l’investimento al ${quota * 100}%.`, fatto) : { azione: 'vendi', btc: quota ? -d / m.bid : m.btc, motivo: `Indice ${m.indice}, ${nome}: riduco l’investimento al ${quota * 100}%.`, dopo: fatto };
  },
};
