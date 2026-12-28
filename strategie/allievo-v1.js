'use strict';
// Idea: non fissare la regola: misurarla. Ogni ora ricalcola quale segnale (tono o quantità, social o notizie) è stato più legato al prezzo dell’ora dopo.
// Segnale: legame con almeno 36 ore di dati e più forte di 2/√n; compra se il segnale di adesso indica salita.
// Uscita: quando la previsione si inverte, dopo almeno 3 ore, o −3%.
// Rischio: provando 4 segnali se ne trova spesso uno buono per caso; un legame passato può sparire.
const { netto, pct, aspetta, compra, vendi } = require(process.env.BOT_BASE + '/indicatori');
const NOMI = { 'social-tono': 'il tono dei social', 'social-volume': 'il numero di post', 'notizie-tono': 'il tono delle notizie', 'notizie-volume': 'il numero di notizie' };

module.exports = {
  nome: 'Allievo', versione: 1, capitaleLibero: true, fonti: 'social, notizie e prezzo',
  inBreve: 'Impara in corsa quale segnale ha anticipato il prezzo e segue quello, finché funziona.',
  bene: 'Va bene se il legame trovato è vero.',
  male: 'Va male se era una coincidenza.',
  decidi(m) {
    const buoni = m.impara.filter(x => x.n >= 36 && x.r !== null && Math.abs(x.r) > 2 / Math.sqrt(x.n) && x.adesso !== null).sort((a, b) => Math.abs(b.r) - Math.abs(a.r)), b = buoni[0], n = netto(m), spinta = b ? b.r * b.adesso : 0;
    if (m.btc > 0) {
      if (n <= -.03) return vendi(m, `Perdo il ${pct(-n)}: avevo imparato male.`);
      return b && spinta < -.1 && m.ora - m.memoria.da > 3 * 3600_000 ? vendi(m, `Ora ${NOMI[b.segnale]} indica discesa: vendo.`) : aspetta(b ? `Seguo ${NOMI[b.segnale]}: per ora tengo.` : 'Il legame non è più affidabile: tengo senza decidere.');
    }
    if (!b) { const max = Math.max(0, ...m.impara.map(x => x.n)); return aspetta(max < 36 ? `Sto ancora imparando: ${max} ore di dati su 36.` : 'Nessun segnale è stato legato al prezzo più del caso: resto ferma.'); }
    return spinta > .15 ? compra(m.euro * .7, `Finora ${NOMI[b.segnale]} ha anticipato il prezzo (legame ${b.r.toFixed(2).replace('.', ',')} su ${b.n} ore) e ora indica salita.`, () => { m.memoria.da = m.ora; }) : aspetta(`Seguo ${NOMI[b.segnale]} (legame ${b.r.toFixed(2).replace('.', ',')}): adesso non indica salita.`);
  },
};
