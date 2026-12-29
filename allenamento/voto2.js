'use strict';
// Voto nuovo, fissato il 29/12/2026 prima di usarlo. Il vecchio (simula.punteggio) dava 0 a chi stava fermo e un numero negativo a chi cresceva con normali alti e bassi.
// Adesso conta quanto si cresce RISPETTO agli alti e bassi: dimezzare gli importi non cambia il voto, quindi stare quasi fermi non è più un vantaggio.
//   crescita = media dei mesi senza il mese migliore, divisa per la variabilità dei mesi (minimo 0,5 punti, così un bot quasi immobile resta vicino a zero)
//   più mezzo punto per i mesi in guadagno contro quelli in perdita, più un quarto per i mercati, meno un punto ogni 25 punti di calo oltre il 25%.
// Chi fa meno di un giro ogni 4 prove non riceve voto: non si può giudicare.
const { sd } = require('./dati'), saldo = v => v.length ? (v.filter(x => x > .001).length - v.filter(x => x < -.001).length) / v.length : 0;
const giudicabile = r => r.su.n + r.giu.n >= r.prove / 4;
function voto(r) { const m = r.mesi, senza = (m.reduce((s, x) => s + x, 0) - Math.max(...m)) / (m.length - 1); return senza / Math.max(.5, sd(m)) + .5 * saldo(m) + .25 * saldo(r.mercati) - Math.max(0, r.caloMax - 25) / 25; }
module.exports = { voto, giudicabile };
