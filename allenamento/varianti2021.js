'use strict';
// Varianti sperimentali per il 2021, decise e pubblicate PRIMA di leggere qualunque dato del 2021, usando solo ciò che si è visto nel 2020.
// Plinio ha chiesto più libertà su importi, quantità di operazioni e mercati. Dopo la corsa questo file non si tocca più.
const { H, G } = require('./dati'), { pct } = require('./bot'), g2 = require('./gen2'), IN = require('./incroci');
const regola = id => g2.BOT.find(b => b.id === id), var_ = (m, id, n) => { const s = m.s(id), i = m.i(id); return i >= n ? s.c[i] / s.c[i - n] - 1 : null; }, sopra = (m, id, n) => { const s = m.s(id), i = m.i(id); return s.c[i] > s.sma(n)[i]; };

// Gira tra i mercati: a ogni scadenza tiene i migliori secondo una misura del passato. Vende chi esce dalla scelta, compra chi entra; chi resta non si tocca.
const rotazione = (id, nome, tipo, p, testo) => ({ id, nome, tipo, scheda: testo, scegliMercato: true, par: p, decidi(m) {
  if ((m.t - m.da) % (p.ogni * G)) return; let l = m.vivi.map(id => [id, var_(m, id, p.guarda * 24)]).filter(x => x[1] !== null);
  if (p.trend) l = l.filter(([id, v]) => v > 0 && sopra(m, id, 168)); if (p.btc && !sopra(m, 'BTC', 168)) l = [];
  l.sort((a, b) => p.calmi ? m.s(a[0]).ampiezza(168)[m.i(a[0])] - m.s(b[0]).ampiezza(168)[m.i(b[0])] : p.deboli ? a[1] - b[1] : b[1] - a[1]); const v = l.slice(0, p.quanti).map(x => x[0]);
  for (const id of Object.keys(m.pos)) if (!v.includes(id)) m.vendi(id, 'rotazione', 'Non è più tra i mercati scelti.'); for (const id of v) if (!m.pos[id]) m.compra(id, m.valore * p.quota * (p.calmo ? Math.min(1, p.calmo / m.s(id).ampiezza(24)[m.i(id)]) : 1), `Scelto: ${pct(l.find(x => x[0] === id)[1])} in ${p.guarda} giorni.`); } });

// Una regola della generazione 2 che cerca occasioni su tutti i mercati con un solo portafoglio. Se arrivano più segnali insieme preferisce il mercato più forte della settimana.
const itinerante = (id, nome, tipo, base, p, testo) => { const b = regola(base), par = { ...b.par, ...p.par }; return { id, nome, tipo, scheda: testo, scegliMercato: true, par: { ...p }, decidi(m) {
  const ordine = m.vivi.slice().sort((a, b) => (var_(m, b, 168) ?? 0) - (var_(m, a, 168) ?? 0));
  for (const passo of ['vendi', 'compra']) for (const id of ordine) { const q = m.pos[id]; if ((passo === 'vendi') !== !!q) continue; const s = m.s(id), i = m.i(id), noto = m.px(id, s.c[i]), x = m.D.segnali(m.t), btc = m.s('BTC');
    if (passo === 'compra' && p.volumi) { const v = k => { let y = 0; for (let j = 0; j < 24; j++) y += s.v[k - j] * s.c[k - j]; return y; }, ora = v(i); let sotto = 0; for (let k = 1; k <= 30; k++) sotto += v(i - 24 * k) < ora; if (sotto / 30 <= .33) continue; }
    const d = b.decidi({ prezzo: noto.ultimo, bid: noto.bid, ask: noto.ask, euro: 1, btc: q ? q.p.btc : 0, budget: 1, pareggio: q ? q.p.costoCarico / q.p.btc / ((1 - m.costi.s) * (1 - m.costi.f)) : null, costoGiro: m.costoGiro, ora: m.t, inizio: m.da, memoria: m.mem[id] ||= {}, seme: 1, mercato: id, notizie: x.notizie, impara: x.impara, indice: x.indice, s, i, guida: btc, ig: btc.posto.get(m.t - H) }, par);
    if (d.azione === 'vendi') { if (m.vendi(id, d.chiave, d.motivo)) d.dopo(); } else if (d.azione === 'compra' && Object.keys(m.pos).length < p.posti && m.compra(id, m.valore * p.quota * d.euro / par.quota, d.motivo)) d.dopo(); } } }; };

// Gruppo di bot della generazione 2 che votano, mercato per mercato: si prova come i bot normali.
const squadra = (id, nome, bot, testo) => ({ id, nome, tipo: 'squadre', scheda: testo, squadra: bot, prepara: D => IN.gruppo(bot.map(x => IN.posizioni(regola(x), D)), D.inizio) });

const VARIANTI = [
  // Scelta e rotazione dei mercati
  rotazione('forti-3', 'I tre più forti', 'mercati', { guarda: 28, ogni: 7, quanti: 3, quota: .3, trend: true }, 'Ogni settimana tiene i tre mercati saliti di più in 28 giorni, solo se sono in salita. 30% dei soldi per ciascuno.'),
  rotazione('forte-1', 'Il più forte', 'mercati', { guarda: 28, ogni: 7, quanti: 1, quota: .6, trend: true, calmo: .01 }, 'Ogni settimana tiene solo il mercato salito di più in 28 giorni, con al massimo il 60% dei soldi, meno se è agitato.'),
  rotazione('forti-btc', 'Forti se Bitcoin sale', 'mercati', { guarda: 14, ogni: 7, quanti: 3, quota: .25, trend: true, btc: true, calmo: .01 }, 'Come i tre più forti, guardando 14 giorni e solo se Bitcoin è sopra la sua media di una settimana.'),
  rotazione('calmi-3', 'I tre più calmi in salita', 'mercati', { guarda: 28, ogni: 7, quanti: 3, quota: .3, trend: true, calmi: true }, 'Tra i mercati in salita tiene i tre che oscillano meno.'),
  rotazione('deboli-2', 'I due rimasti indietro', 'mercati', { guarda: 7, ogni: 7, quanti: 2, quota: .25, deboli: true, btc: true, calmo: .01 }, 'Ogni settimana compra i due mercati andati peggio, ma solo se Bitcoin sale. È l’idea opposta alle altre.'),
  itinerante('rottura-gira', 'Rottura itinerante', 'mercati', 'rottura', { posti: 3, quota: .3 }, 'La regola di Rottura cercata su tutti i mercati, al massimo tre insieme, 30% dei soldi per acquisto.'),
  itinerante('tendenza-gira', 'Tendenza itinerante', 'mercati', 'tendenza', { posti: 3, quota: .3 }, 'La regola di Tendenza su tutti i mercati, al massimo tre insieme, 30% per acquisto.'),
  itinerante('medie-gira', 'Medie lente itinerante', 'mercati', 'medie-lente', { posti: 5, quota: .18 }, 'La regola di Medie lente su tutti i mercati, al massimo cinque insieme, 18% per acquisto.'),
  // Quantità di operazioni
  itinerante('rottura-lenta', 'Rottura rara', 'frequenza', 'rottura', { posti: 3, quota: .3, par: { massimo: 240, minimo: 96 } }, 'Come Rottura itinerante, ma con massimi di 10 giorni e minimi di 4: poche operazioni.'),
  itinerante('rottura-veloce', 'Rottura frequente', 'frequenza', 'rottura', { posti: 3, quota: .3, par: { massimo: 48, minimo: 24, pausaPerdita: 12 } }, 'Come Rottura itinerante, ma con massimi di 2 giorni e minimi di uno: molte operazioni.'),
  // Importo per operazione
  itinerante('rottura-poco', 'Rottura, importi piccoli', 'importi', 'rottura', { posti: 5, quota: .1 }, 'Come Rottura itinerante, ma con il 10% dei soldi per acquisto e cinque mercati insieme.'),
  itinerante('rottura-tanto', 'Rottura, importi grandi', 'importi', 'rottura', { posti: 2, quota: .5 }, 'Come Rottura itinerante, ma con metà dei soldi per acquisto e due mercati insieme.'),
  { id: 'tieni-calmo', nome: 'Tieni con misura', tipo: 'importi', scegliMercato: false, scheda: 'Tiene sempre tutti i mercati in parti uguali e una volta al giorno esce da quelli che oscillano oltre il doppio del loro solito, per rientrare quando si calmano.', par: { agitato: 2 }, decidi(m) { if ((m.t - m.da) % G) return; const n = m.vivi.length; for (const id of m.vivi) { const s = m.s(id), i = m.i(id), x = s.ampiezza(24)[i] / s.ampiezza(720)[i]; if (m.pos[id] && x > this.par.agitato) m.vendi(id, 'mercato agitato', 'Oscilla oltre il doppio del solito.'); else if (!m.pos[id] && x < this.par.agitato * .75) m.compra(id, m.valore * .9 / n, 'Mercato tranquillo: lo tengo.'); } } },
  // Dai test incrociati sul 2020. Nessuno superava la soglia della fortuna: entrano come ipotesi.
  squadra('voto-4a', 'Squadra Medie, Scatto, Griglia, Goccia', ['medie-lente', 'scatto', 'griglia', 'goccia'], 'Compra se almeno tre su quattro sono dentro il mercato, vende se almeno tre sono fuori. Era la squadra più regolare nelle due metà del 2020.'),
  squadra('voto-4b', 'Squadra Medie, Rottura, Volume, Allievo', ['medie-lente', 'rottura', 'volume', 'allievo'], 'Stesso voto a quattro, senza bot che comprano comunque.'),
  squadra('voto-2', 'Squadra Medie e Goccia', ['medie-lente', 'goccia'], 'Compra se sono d’accordo entrambi, vende se sono fuori entrambi.'),
  itinerante('rottura-scambi', 'Rottura con scambi veri', 'elementi', 'rottura', { posti: 3, quota: .3, volumi: true }, 'Come Rottura itinerante, ma non compra se gli scambi delle ultime 24 ore sono tra il terzo più basso del mese. Nel 2020 dopo gli scambi bassi il prezzo andava spesso peggio.'),
];
module.exports = { anno: 2021, VARIANTI };
