'use strict';
// Simulatore a passi di un'ora. Acquisti, vendite, commissioni e valore sono le funzioni del motore vero (motore.js), non copie.
// All'ora t il bot vede solo candele già chiuse; l'ordine parte al primo prezzo dell'ora t, con differenza compra/vendi e scivolamento.
// Come nella gara dal vivo ogni prova dura un mese (31 giorni è il massimo), ha 500 € finti e si chiude da sola se perde il 10%.
const path = require('path'), { Motore } = require('../motore'), { H, G, media, sd } = require('./dati');
const imp = require('../impostazioni.json'), BUDGET = 500, PERDITA_MAX = 10, RINCORSA = 720;
// Metà della differenza tra compra e vendi. Stima prudente: circa il doppio di quella misurata su Kraken il 28/12/2026, almeno 0,02%.
const META = { BTC: .0002, ETH: .0002, SOL: .0004, XRP: .0004, ADA: .0005, LTC: .0004, LINK: .0007, DOGE: .0005, ZEC: .0008, NEAR: .0008 };

function conti() { const m = Object.create(Motore.prototype); m.imp = imp; m.adessoT = 0; m.ora = () => m.adessoT; return m; }
const regime = (s, i) => { if (i < 168) return 'fermo'; const v = s.c[i] / s.c[i - 168] - 1; return v > .05 ? 'salita' : v < -.05 ? 'discesa' : 'fermo'; }; // ultimi 7 giorni, noto in quel momento
const mesi = anno => Array.from({ length: 12 }, (_, m) => [Date.UTC(anno, m, 1), Date.UTC(anno, m + 1, 1)]);

// Una prova: un bot, un mercato, un mese.
function prova(bot, par, D, id, da, a, seme = 0, { senzaLimite = false, vedi = null } = {}) {
  const s = D.mercati[id]; if (!s) return null; let i0 = s.posto.get(da); for (let t = da; i0 === undefined && t < da + 48 * H; t += H) i0 = s.posto.get(t); if (i0 === undefined || i0 < RINCORSA) return null; // mercato non ancora nato o troppo giovane
  const M = conti(), costi = M.costi('cripto'), meta = META[id] ?? .001, p = { budget: BUDGET, euro: BUDGET, btc: 0, costoCarico: 0, costi, operazioni: [], sbloccate: null };
  const quota = x => ({ ultimo: x, bid: x * (1 - meta), ask: x * (1 + meta) }), guida = D.mercati.BTC;
  const btcFermo = BUDGET / (1 + costi.f) / (quota(s.o[i0]).ask * (1 + costi.s)), giorni = [], fermi = [], giri = [], memoria = {}; let picco = BUDGET, calo = 0, chiusa = null, aperto = null, investite = 0, ore = 0, errori = 0, ultimoValore = BUDGET;
  const segna = (tipo, chiave, t, i, motivo) => { const o = p.operazioni[p.operazioni.length - 1];
    if (tipo === 'compra') { if (!aperto) aperto = { da: t, prezzo: o.prezzo, regime: regime(s, i), alto: 0, basso: 0, speso: 0, motivo }; aperto.speso += o.euro; }
    else { const g = o.guadagno / (o.euro - o.guadagno); giri.push({ mercato: id, speso: o.euro - o.guadagno, da: aperto.da, a: t, entra: aperto.prezzo, esce: o.prezzo, regime: aperto.regime, pct: g * 100, euro: o.guadagno, alto: aperto.alto * 100, basso: aperto.basso * 100, uscita: chiave, perche: aperto.motivo, fine: motivo }); if (!(p.btc > 0)) aperto = null; } };
  let i = i0; for (; i < s.t.length && s.t[i] < a; i++) {
    const t = s.t[i], px = quota(s.o[i]), k = i - 1; M.adessoT = t; ore++;
    const v = M.valore(p, p.euro, p.btc, px.bid); ultimoValore = v; picco = Math.max(picco, v); calo = Math.max(calo, 1 - v / picco);
    const g = Math.floor((t - da) / G); giorni[g] = v / BUDGET; fermi[g] = M.valore(p, 0, btcFermo, px.bid) / BUDGET;
    if (chiusa) continue;
    if (aperto) { const n = px.bid * (1 - costi.s) * (1 - costi.f) / (p.costoCarico / p.btc) - 1; aperto.alto = Math.max(aperto.alto, n); aperto.basso = Math.min(aperto.basso, n); investite++; }
    if (vedi && i > i0) vedi(s.t[k], p.btc > 0); // posizione tenuta durante l'ora k, dopo l'eventuale ordine
    if (!senzaLimite && (1 - v / BUDGET) * 100 >= PERDITA_MAX) { if (p.btc > 0) { M.vendi(p, p.btc, px, 'Perso il 10%: chiudo.', { finale: true }); segna('vendi', 'limite 10%', t, k, 'Perdita massima della prova raggiunta.'); } chiusa = t; continue; }
    if (t - s.t[k] > 6 * H) continue; // appena finito un buco nei prezzi: aspetto una candela nuova
    const noto = quota(s.c[k]), x = D.segnali(t), m = { prezzo: noto.ultimo, bid: noto.bid, ask: noto.ask, euro: M.disponibile(p), btc: p.btc, budget: BUDGET, pareggio: p.btc > 0 ? p.costoCarico / p.btc / ((1 - costi.s) * (1 - costi.f)) : null, costoGiro: 2 * (costi.f + costi.s), ora: t, inizio: da, fine: a, memoria, seme, mercato: id, notizie: x.notizie, impara: x.impara, indice: x.indice, gente: D.gente ? D.gente.segnale(t, id) : null, s, i: k, guida, ig: guida ? guida.posto.get(s.t[k]) : undefined };
    const d = bot.decidi(m, par); if (!d || d.azione === 'aspetta') continue;
    if (d.azione === 'compra' && Number.isFinite(d.euro) && M.compra(p, d.euro, px, d.motivo)) { segna('compra', null, t, k, d.motivo); if (d.dopo) d.dopo(p.operazioni[p.operazioni.length - 1]); }
    else if (d.azione === 'vendi' && Number.isFinite(d.btc) && M.vendi(p, d.btc, px, d.motivo, { speso: d.speso })) { segna('vendi', d.chiave || 'segnale', t, k, d.motivo); if (d.dopo) d.dopo(p.operazioni[p.operazioni.length - 1]); }
    else if (!['compra', 'vendi'].includes(d.azione)) errori++;
  }
  const z = i - 1, fin = quota(s.c[z]); M.adessoT = Math.min(a, s.t[z] + H); // fine mese: vendo all'ultimo prezzo noto
  if (p.btc > 0) { M.vendi(p, p.btc, fin, 'Fine del mese.', { finale: true }); segna('vendi', 'fine mese', M.adessoT, z, 'La prova del mese è finita.'); }
  const fermo = M.valore(p, 0, btcFermo, fin.bid) / BUDGET; giorni[giorni.length - 1] = p.euro / BUDGET; fermi[fermi.length - 1] = fermo;
  return { id, pct: (p.euro / BUDGET - 1) * 100, fermo: (fermo - 1) * 100, giorni, fermi, calo: calo * 100, chiusa: !!chiusa, giri, commissioni: p.operazioni.reduce((x, o) => x + o.commissione, 0), operazioni: p.operazioni.length, investite, ore, errori };
}

// ---------- punteggio ----------
// Premia la crescita media stabile. Formula fissata il 28/12/2026, prima di vedere qualunque risultato, uguale per tutti:
//   il minore tra mediana dei mesi e media senza il mese migliore, meno metà della variabilità, meno un decimo del calo massimo,
//   più o meno un punto per i mesi in guadagno contro quelli in perdita, più o meno mezzo punto per i mercati in guadagno contro quelli in perdita.
// Fortuna alla pari: quanto rende in più ogni giro rispetto a comprare in un'ora qualunque dello stesso mese e mercato, tenendo per lo stesso tempo.
// Senza costi da entrambe le parti: misura solo se il momento scelto era buono. I giri nati lo stesso giorno contano come un'osservazione sola, perché le cripto si muovono insieme.
function allaPari(giri, D) {
  // Chi compra a pezzi non ha un momento solo da giudicare: per lui la misura manca.
  const memo = new Map(), x = giri.map(g => { const s = D.mercati[g.mercato], d = new Date(g.da), da = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1), a = Math.min(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1), D.fine), n = Math.max(1, Math.round((g.a - g.da) / H)), k = g.mercato + da + '-' + n; let m = memo.get(k);
    if (m === undefined) { let somma = 0, q = 0; for (let t = da; t + n * H <= a; t += H) { const i = s.posto.get(t), j = s.posto.get(t + (n - 1) * H); if (i === undefined || j === undefined) continue; somma += s.c[j] / s.o[i] - 1; q++; } memo.set(k, m = q ? somma / q : null); }
    return m === null ? null : { giorno: Math.floor(g.da / G), v: (g.esce / g.entra - 1 + 2 * (META[g.mercato] + imp.scivolamentoPct / 100) - m) * 100 }; }).filter(Boolean);
  if (x.length < 2) return { vantaggio: null, errore: null }; const v = media(x.map(y => y.v)), g = {}; for (const y of x) g[y.giorno] = (g[y.giorno] || 0) + y.v - v; return { vantaggio: v, errore: Math.sqrt(Object.values(g).reduce((s, y) => s + y * y, 0)) / x.length };
}
const mediana = v => { const s = v.slice().sort((a, b) => a - b), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };
function punteggio(mensili, caloMax, mercati) {
  const n = mensili.length, senza = n > 1 ? (mensili.reduce((s, x) => s + x, 0) - Math.max(...mensili)) / (n - 1) : mensili[0], saldo = v => v.length ? (v.filter(x => x > .001).length - v.filter(x => x < -.001).length) / v.length : 0;
  return Math.min(mediana(mensili), senza) - .5 * sd(mensili) - .1 * caloMax + saldo(mensili) + .5 * saldo(mercati);
}
const caloDi = serie => { let max = 1, c = 0; for (const x of serie) { max = Math.max(max, x); c = Math.max(c, 1 - x / max); } return c * 100; };

// Un bot per un anno intero su tutti i mercati: dodici mesi, media semplice dei mercati aperti in quel mese.
function anno(bot, par, D, { seme = 0, dettagli = true, segui = null } = {}) {
  const ids = Object.keys(D.mercati), mens = [], fermi = [], curva = [], curvaF = [], perM = {}, giri = []; let base = 1, baseF = 1, comm = 0, op = 0, inv = 0, ore = 0, chiuse = 0, prove = 0;
  for (const [da, a] of mesi(D.anno)) {
    const l = ids.map(id => { if (segui) segui(da, id); return prova(bot, par, D, id, da, a, seme); }).filter(Boolean); if (!l.length) continue;
    const g = Math.round((a - da) / G); for (let k = 0; k < g; k++) { const val = (r, c) => { for (let j = Math.min(k, r[c].length - 1); j >= 0; j--) if (r[c][j] !== undefined) return r[c][j]; return 1; }; curva.push(base * media(l.map(r => val(r, 'giorni')))); curvaF.push(baseF * media(l.map(r => val(r, 'fermi')))); }
    const p = media(l.map(r => r.pct)), f = media(l.map(r => r.fermo)); mens.push(p); fermi.push(f); base *= 1 + p / 100; baseF *= 1 + f / 100;
    for (const r of l) { const m = perM[r.id] ||= { v: 1, f: 1, op: 0 }; m.v *= 1 + r.pct / 100; m.f *= 1 + r.fermo / 100; m.op += r.operazioni; giri.push(...r.giri); comm += r.commissioni; op += r.operazioni; inv += r.investite; ore += r.ore; chiuse += r.chiusa; prove++; }
  }
  const riassunto = (m, c, quali) => ({ mesi: m, media: media(m), mediana: mediana(m), senzaMigliore: (m.reduce((s, x) => s + x, 0) - Math.max(...m)) / (m.length - 1), variabilita: sd(m), positivi: m.filter(x => x > .001).length, negativi: m.filter(x => x < -.001).length, caloMax: caloDi(c), totale: (c[c.length - 1] - 1) * 100, mercatiPositivi: quali.filter(x => x > .001).length, mercati: quali.length, punteggio: punteggio(m, caloDi(c), quali) });
  const mm = Object.fromEntries(Object.entries(perM).map(([k, m]) => [k, { pct: (m.v - 1) * 100, fermo: (m.f - 1) * 100, op: m.op }]));
  const r = { ...riassunto(mens, curva, Object.values(mm).map(m => m.pct)), operazioni: op, giri: giri.length, vinti: giri.filter(g => g.pct > 0).length, medioGiro: giri.length ? media(giri.map(g => g.pct)) : 0, commissioniPct: comm / (prove * BUDGET) * 100, investito: ore ? inv / ore * 100 : 0, chiuse, prove, ferma: giri.length < prove / 4 }; // meno di un giro ogni 4 prove: troppo poco per giudicare
  if (dettagli) { Object.assign(r, bot.aPezzi ? { vantaggio: null, errore: null } : allaPari(giri, D)); r.perMercato = mm; r.fermo = riassunto(fermi, curvaF, Object.values(mm).map(m => m.fermo)); r.elencoGiri = giri; }
  return r;
}
const raggruppa = (giri, chiave) => { const m = {}; for (const g of giri) { const x = m[g[chiave]] ||= { n: 0, vinti: 0, somma: 0, alto: 0, basso: 0, ore: 0 }; x.n++; x.vinti += g.pct > 0; x.somma += g.pct; x.alto += g.alto; x.basso += g.basso; x.ore += (g.a - g.da) / H; } for (const x of Object.values(m)) { x.medio = x.somma / x.n; x.alto /= x.n; x.basso /= x.n; x.ore /= x.n; delete x.somma; } return m; };
module.exports = { allaPari, prova, anno, punteggio, raggruppa, mesi, conti, regime, META, BUDGET, PERDITA_MAX, mediana };
