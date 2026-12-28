'use strict';
const { pct } = require(process.env.BOT_BASE + '/indicatori');
const FETTE = 5;       // divide il budget in 5 acquisti
const PASSO = 0.01;    // compra una fetta a ogni calo dell'1%
const GUADAGNO = 0.005; // vende ogni fetta con almeno lo 0,5% netto

module.exports = {
  nome: 'Griglia', versione: 1,
  inBreve: 'Divide i soldi in 5 parti, compra un po’ a ogni calo dell’1% e rivende ogni parte appena guadagna.',
  bene: 'Va bene se il prezzo oscilla su e giù.',
  male: 'Va male se il prezzo crolla: resta con tutti i Bitcoin in mano.',
  decidi(m) {
    const fette = m.memoria.fette || (m.memoria.fette = []); // {btc, speso, prezzo}
    const costoVendita = m.costoGiro / 2;
    const pronta = fette.findIndex(f => f.btc * m.bid * (1 - costoVendita) >= f.speso * (1 + GUADAGNO));
    if (pronta >= 0) {
      return { azione: 'vendi', btc: fette[pronta].btc, speso: fette[pronta].speso, motivo: `Una parte comprata a ${Math.round(fette[pronta].prezzo)} € è in guadagno: la vendo.`, dopo() { fette.splice(pronta, 1); m.memoria.riferimento = m.prezzo; } };
    }
    const piuBasso = fette.length ? Math.min(...fette.map(f => f.prezzo)) : Infinity;
    // Senza Bitcoin in mano il riferimento segue il prezzo verso l'alto.
    if (!fette.length && m.memoria.riferimento) m.memoria.riferimento = Math.max(m.memoria.riferimento, m.prezzo);
    const soglia = fette.length ? piuBasso * (1 - PASSO) : m.memoria.riferimento ? m.memoria.riferimento * (1 - PASSO) : Infinity;
    if (fette.length < FETTE && m.ask <= soglia) {
      const euro = Math.min(m.euro, m.budget / FETTE);
      const motivo = fette.length || m.memoria.riferimento ? `Il prezzo è sceso ancora dell’${pct(PASSO)}: compro un’altra parte.` : 'Parto comprando la prima delle 5 parti.';
      return { azione: 'compra', euro, motivo, dopo(o) { fette.push({ btc: o.btc, speso: o.euro, prezzo: o.prezzo }); } };
    }
    if (fette.length === FETTE) return { azione: 'aspetta', motivo: 'Ho usato tutte le 5 parti: aspetto che il prezzo risalga.' };
    return { azione: 'aspetta', motivo: `Ho ${fette.length === 1 ? '1 parte' : fette.length + ' parti'} su ${FETTE}. Compro ancora sotto ${Math.round(soglia)} €.` };
  },
};
