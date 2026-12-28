'use strict';
// Idea: alcune fasce della giornata potrebbero essere migliori di altre.
// Segnale: dalle ultime 7 giornate sceglie le 8 ore consecutive andate meglio, solo se positive in almeno 4 giorni su 7.
// Uscita: alla fine della fascia.
// Rischio: 7 giorni sono pochissimi: la fascia migliore può esserlo per caso. Il guadagno medio può non coprire i costi, ed è proprio ciò che si vuole vedere.
const { orarie, media, pct, aspetta, compra, vendi } = require(process.env.BOT_BASE + '/indicatori');
const LUNGA = 8;
function migliore(candele) {
  const o = orarie(candele), per = new Map(o.map(k => [k.t, k])), fasce = [];
  for (let h = 0; h < 24; h++) {
    const r = []; for (const k of o) if (new Date(k.t).getUTCHours() === h) { const f = per.get(k.t + (LUNGA - 1) * 3600_000); if (f) r.push(f.chiude / k.apre - 1); }
    if (r.length >= 5) fasce.push({ h, media: media(r), su: r.filter(x => x > 0).length, n: r.length });
  }
  return fasce.filter(f => f.su / f.n >= .57 && f.media > .002).sort((a, b) => b.media - a.media)[0] || null;
}
const nomeOra = h => new Date(Date.UTC(2026, 11, 28, h)).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' });

module.exports = {
  nome: 'Orologio', versione: 1, capitaleLibero: true, fonti: 'prezzo',
  inBreve: 'Impara dall’ultima settimana quali 8 ore del giorno sono andate meglio e investe solo in quelle.',
  bene: 'Va bene se le abitudini orarie si ripetono.',
  male: 'Va male se erano un caso.',
  decidi(m) {
    const g = m.memoria, h = new Date(m.ora).getUTCHours();
    if (m.btc > 0) return m.ora >= g.esci ? vendi(m, 'La fascia oraria è finita: vendo.', () => { g.fascia = null; }) : aspetta('Sono nella fascia oraria scelta: tengo.');
    if (m.nuovaCandela || g.fascia === undefined) g.fascia = migliore(m.candele);
    if (!g.fascia) return aspetta('Nessuna fascia oraria è stata abbastanza buona nell’ultima settimana.');
    return h === g.fascia.h ? compra(m.euro * .8, `Inizia la fascia migliore della settimana (media ${pct(g.fascia.media)}, positiva ${g.fascia.su} volte su ${g.fascia.n}).`, () => { g.esci = Math.floor(m.ora / 3600_000) * 3600_000 + LUNGA * 3600_000; }) : aspetta(`Compro alle ${nomeOra(g.fascia.h)}, quando inizia la fascia migliore della settimana.`);
  },
};
