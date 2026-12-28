'use strict';
// Idea: se il prezzo tocca un nuovo minimo ma la spinta a vendere è più debole di prima, la discesa può essere stanca.
// Segnale: minimo delle ultime 6 ore sotto quello delle 18 precedenti, con RSI più alto di almeno 4 punti.
// Uscita: RSI sopra 62 in guadagno, oppure −3%.
// Rischio: una discesa forte può mostrare più divergenze di fila.
const { chiusure, rsi, netto, pct, aspetta, compra, vendi } = require(process.env.BOT_BASE + '/indicatori');
module.exports = {
  nome: 'Divergenza', versione: 1, capitaleLibero: true, fonti: 'prezzo',
  inBreve: 'Cerca minimi del prezzo in cui la spinta a vendere si sta esaurendo.',
  bene: 'Va bene alla fine di una discesa.',
  male: 'Va male se la discesa ha ancora forza.',
  decidi(m) {
    const v = chiusure(m.candele), f = rsi(v);
    if (m.btc > 0) { const n = netto(m); return n <= -.03 ? vendi(m, `Perdo il ${pct(-n)}: la discesa non era finita.`) : f > 62 && n > .003 ? vendi(m, `Ripresa completata: +${pct(n)} netto.`) : aspetta('Aspetto che la ripresa maturi.'); }
    if (!m.nuovaCandela) return aspetta(m.memoria.dice || 'Cerco una discesa che si stanca.');
    const minimo = (da, a) => { let k = da; for (let i = da; i < a; i++) if (v[i] < v[k]) k = i; return k; }, L = v.length, a = minimo(L - 96, L - 24), b = minimo(L - 24, L);
    const ra = rsi(v.slice(0, a + 1)), rb = rsi(v.slice(0, b + 1));
    if (v[b] < v[a] && rb > ra + 4 && rb < 45 && b < L - 1) return compra(m.euro * .8, `Nuovo minimo ma vendite più deboli (forza da ${Math.round(ra)} a ${Math.round(rb)}): compro.`);
    m.memoria.dice = v[b] < v[a] ? 'Nuovo minimo, ma le vendite sono ancora forti.' : 'Nessun nuovo minimo da valutare.';
    return aspetta(m.memoria.dice);
  },
};
