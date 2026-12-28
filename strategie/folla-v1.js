'use strict';
// Idea: quando tutti parlano di cripto all’improvviso, qualcosa sta succedendo.
// Segnale: numero di post oltre 2 deviazioni sopra il normale; il prezzo dell’ultima ora dice da che parte stare.
// Uscita: quando l’attenzione torna normale (dopo almeno 2 ore), o −3%.
// Rischio: il picco di post arriva spesso a movimento già finito.
const { var_, netto, pct, aspetta, compra, vendi } = require(process.env.BOT_BASE + '/indicatori');
module.exports = {
  nome: 'Folla', versione: 1, capitaleLibero: true, fonti: 'social',
  inBreve: 'Guarda quanti post escono, non cosa dicono: compra nei picchi di attenzione se il prezzo sale.',
  bene: 'Va bene se il picco è l’inizio di un movimento.',
  male: 'Va male se la folla arriva per ultima.',
  decidi(m) {
    const s = m.social, n = netto(m), v = var_(m.candele, 4);
    if (m.btc > 0) {
      if (n <= -.03) return vendi(m, `Perdo il ${pct(-n)}: esco.`);
      if (!s.pronto || s.z === null) return aspetta('Mancano i social: tengo senza decidere.');
      return s.z < .5 && m.ora - m.memoria.da > 2 * 3600_000 ? vendi(m, 'L’attenzione è tornata normale: esco.') : aspetta('C’è ancora molta attenzione: tengo.');
    }
    if (!s.pronto || s.z === null) return aspetta((s.motivo || 'Dati social insufficienti.') + ' Sto ferma.');
    if (s.z < 2) return aspetta(`Attenzione normale: ${s.n} post nell’ultima ora letta.`);
    return v > .001 ? compra(m.euro * .75, `Picco di post (${s.n} in un’ora) con prezzo in salita: compro.`, () => { m.memoria.da = m.ora; }) : aspetta('Picco di post ma il prezzo non sale: resto a guardare.');
  },
};
