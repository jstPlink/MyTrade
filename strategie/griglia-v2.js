'use strict';
// Idea: comprare a gradini nei cali e rivendere ogni gradino in guadagno. Dalla v1: a parità di regole, la prova con parti da 100 € ha reso più di quella con parti da 33 €, quindi qui le parti sono 4 da un quarto del budget.
// Segnale: gradini larghi quanto il mercato si muove davvero (tra 0,8% e 2%), non un 1% fisso; nessun acquisto se il prezzo è crollato di oltre il 4% in 12 ore.
// Uscita: ogni parte si vende da sola con almeno lo 0,8% netto.
// Rischio: in una discesa lunga resta con tutte le parti in mano.
const { pct, media, var_, aspetta, compra } = require(process.env.BOT_BASE + '/indicatori');
const PARTI = 4, GUADAGNO = 0.008;

module.exports = {
  nome: 'Griglia', versione: 2, capitaleLibero: true, fonti: 'prezzo',
  inBreve: 'Quattro parti grandi: compra a gradini larghi quanto si muove il mercato e rivende ogni parte in guadagno.',
  bene: 'Va bene se il prezzo oscilla.',
  male: 'Va male in una discesa lunga.',
  decidi(m) {
    const fette = m.memoria.fette || (m.memoria.fette = []), costo = m.costoGiro / 2;
    const i = fette.findIndex(f => f.btc * m.bid * (1 - costo) >= f.speso * (1 + GUADAGNO));
    if (i >= 0) return { azione: 'vendi', btc: fette[i].btc, speso: fette[i].speso, motivo: `La parte comprata a ${Math.round(fette[i].prezzo)} € è in guadagno netto: la vendo.`, dopo() { fette.splice(i, 1); m.memoria.rif = m.prezzo; } };
    const ampiezza = media(m.candele.slice(-96).map(c => c.max / c.min - 1)), passo = Math.min(.02, Math.max(.008, ampiezza * 3));
    if (!fette.length && m.memoria.rif) m.memoria.rif = Math.max(m.memoria.rif, m.prezzo);
    const soglia = fette.length ? Math.min(...fette.map(f => f.prezzo)) * (1 - passo) : m.memoria.rif ? m.memoria.rif * (1 - passo) : Infinity;
    if (fette.length === PARTI) return aspetta('Ho usato tutte e 4 le parti: aspetto che il prezzo risalga.');
    if (var_(m.candele, 48) < -.04) return aspetta('Il prezzo sta crollando: non compro altre parti finché non si calma.');
    if (m.ask <= soglia) return compra(m.budget / PARTI, fette.length || m.memoria.rif ? `Il prezzo è sceso di un gradino (${pct(passo)}): compro una parte.` : 'Compro la prima delle 4 parti.', o => fette.push({ btc: o.btc, speso: o.euro, prezzo: o.prezzo }));
    return aspetta(`Ho ${fette.length} parti su ${PARTI}. Compro sotto ${Math.round(soglia)} € (gradino ${pct(passo)}).`);
  },
};
