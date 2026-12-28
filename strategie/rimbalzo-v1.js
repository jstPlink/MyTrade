'use strict';
const { chiusure, rsi, pct } = require(process.env.BOT_BASE + '/indicatori');
const STOP = 0.04;

module.exports = {
  nome: 'Rimbalzo', versione: 1,
  inBreve: 'Compra dopo un calo brusco, sperando che il prezzo risalga.',
  bene: 'Va bene se dopo i cali il prezzo torna su in fretta.',
  male: 'Va male se il calo è l’inizio di una discesa lunga.',
  decidi(m) {
    const forza = rsi(chiusure(m.candele)); // 0 = vendite in massa, 100 = acquisti in massa
    const f = Math.round(forza);
    if (m.btc > 0) {
      const netto = m.bid / m.pareggio - 1;
      if (netto <= -STOP) return { azione: 'vendi', btc: m.btc, motivo: `Sono in perdita del ${pct(-netto)}: il rimbalzo non arriva, esco.`, dopo() { m.memoria.attesa = true; } };
      if (netto > 0.004 && forza > 55) return { azione: 'vendi', btc: m.btc, motivo: `Il prezzo è rimbalzato: incasso circa ${pct(netto)} al netto dei costi.` };
      return { azione: 'aspetta', motivo: netto > 0 ? 'Sono in guadagno, aspetto che il rimbalzo si completi.' : 'Ho comprato sul calo, aspetto che il prezzo risalga.' };
    }
    if (forza > 50) m.memoria.attesa = false;
    if (m.memoria.attesa) return { azione: 'aspetta', motivo: 'Sono uscito in perdita: aspetto che il mercato si calmi.' };
    if (forza < 30) return { azione: 'compra', euro: m.euro, motivo: `Calo brusco (forza del mercato ${f} su 100): compro.` };
    return { azione: 'aspetta', motivo: `Nessun calo brusco: forza del mercato ${f} su 100, compro sotto 30.` };
  },
};
