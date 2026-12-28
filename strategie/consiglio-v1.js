'use strict';
// Idea: nessun segnale è affidabile da solo: si decide a maggioranza.
// Segnale: 7 voti: tendenza, media lunga, forza, spinta di 6 ore, indice di paura, tono social, tono notizie. Compra con almeno il 65% dei voti disponibili (minimo 5 presenti).
// Uscita: favorevoli sotto il 35%, o −4%.
// Rischio: segnali simili votano insieme e la maggioranza arriva tardi.
const { chiusure, ema, rsi, sma, var_, netto, pct, aspetta, compra, vendi } = require(process.env.BOT_BASE + '/indicatori');
module.exports = {
  nome: 'Consiglio', versione: 1, capitaleLibero: true, fonti: 'prezzo, indice, social e notizie',
  inBreve: 'Sette segnali diversi votano; compra solo con una maggioranza netta.',
  bene: 'Va bene quando i segnali sono d’accordo.',
  male: 'Va male se la maggioranza arriva tardi.',
  decidi(m) {
    const v = chiusure(m.candele), f = rsi(v), voti = [ema(v, 12) > ema(v, 48), m.prezzo > sma(v, 200), f > 45 && f < 70, var_(m.candele, 24) > .003];
    if (m.indice !== null) voti.push(m.indice <= 30);
    if (m.social.pronto && m.social.zTono !== null) voti.push(m.social.zTono > .3);
    if (m.notizie.pronto && m.notizie.tono3 !== null) voti.push(m.notizie.tono3 > .05);
    const si = voti.filter(Boolean).length, q = si / voti.length, n = netto(m), testo = `${si} voti favorevoli su ${voti.length}`;
    if (m.btc > 0) return n <= -.04 ? vendi(m, `Perdo il ${pct(-n)}: il consiglio si è sbagliato.`) : q < .35 ? vendi(m, `Solo ${testo}: vendo.`) : aspetta(`${testo}: tengo.`);
    if (voti.length < 5) return aspetta(`Votano solo in ${voti.length}: mancano indice, social e notizie. Sto ferma.`);
    return q >= .65 ? compra(m.euro * .85, `${testo}: compro.`) : aspetta(`${testo}: non basta.`);
  },
};
