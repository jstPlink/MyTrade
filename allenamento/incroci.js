'use strict';
// Test incrociati su un anno già visto. Due ricerche: combinazioni di elementi esterni (uno, due, tre, quattro) e bot che votano insieme (due, tre, quattro).
// Contro la fortuna: si cerca nei mesi dispari e si verifica nei mesi pari; tutta la ricerca viene rifatta centinaia di volte con i segnali spostati nel tempo,
// così restano uguali numero, durata e legami dei segnali ma sparisce ogni vero rapporto con il prezzo. Conta solo ciò che supera il migliore di quelle ricerche finte.
// Uso: node allenamento/incroci.js 2020
const fs = require('fs'), os = require('os'), path = require('path'), { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { apri, H, G, media, sd } = require('./dati'), { stati, MISURE } = require('./elementi'), S = require('./simula');
const PASSO = 4, ORIZZONTI = [24, 72, 168], FINTE = 500, FINTE_BOT = 100;
const casuale = seme => () => { seme = seme + 0x6D2B79F5 | 0; let t = Math.imul(seme ^ seme >>> 15, 1 | seme); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const quantile = (v, q) => { const s = v.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const scelte = (n, k, da = 0) => k === 0 ? [[]] : Array.from({ length: n - da }, (_, i) => da + i).flatMap(i => scelte(n, k - 1, i + 1).map(r => [i, ...r]));

// ---------- elementi ----------
function combinazioni() { const c = []; for (let k = 1; k <= 4; k++) for (const x of scelte(MISURE.length, k)) { if (new Set(x.map(i => MISURE[i].el)).size < k) continue; for (let b = 0; b < 1 << k; b++) c.push(x.map((m, j) => [m, b >> j & 1 ? 1 : -1])); } return c; }
function preparaElementi(D, E) {
  const st = stati(D, E), ids = Object.keys(D.mercati), N = (D.fine - D.inizio) / H, n = Math.floor(N / PASSO), mese = t => new Date(t).getUTCMonth();
  // Rendimento del prezzo dopo l'ora t, senza uscire dal mese: così ricerca e verifica non si toccano mai.
  const R = ORIZZONTI.map(h => ids.map(id => { const s = D.mercati[id]; return Float64Array.from({ length: n }, (_, j) => { const t = D.inizio + j * PASSO * H, i = s.posto.get(t), z = s.posto.get(t + (h - 1) * H); return i === undefined || z === undefined || mese(t + (h - 1) * H) !== mese(t) ? NaN : (s.c[z] / s.o[i] - 1) * 100; }); }));
  const meta = Int8Array.from({ length: n }, (_, j) => mese(D.inizio + j * PASSO * H) % 2); // 0: gennaio, marzo… (ricerca); 1: verifica
  for (const r of R) for (const v of r) for (const m of [0, 1]) { let s = 0, q = 0; for (let j = 0; j < n; j++) if (meta[j] === m && v[j] === v[j]) { s += v[j]; q++; } for (let j = 0; j < n; j++) if (meta[j] === m) v[j] -= s / q; } // in più o in meno rispetto alla media di quel mercato
  const comb = combinazioni(), liste = comb.map(c => { const l = []; ids.forEach((id, m) => { const v = c.map(([k, x]) => [st[id][MISURE[k].id], x]); for (let j = 0; j < n; j++) { const i = j * PASSO; let si = true; for (const [a, x] of v) if (a[i] !== x) { si = false; break; } if (si) l.push(m * n + j); } }); return Int32Array.from(l); });
  return { R, meta, n, comb, liste };
}
// Per ogni combinazione e orizzonte: differenza media e forza (t) nei mesi di ricerca e in quelli di verifica. I casi vicini nel tempo contano come uno solo.
function valuta(P, k, dettagli) {
  const { R, meta, n, liste } = P, out = [], blocchi = ORIZZONTI.map(h => Math.ceil(n / (h / PASSO))), S_ = new Float64Array(n + 1), Q = new Float64Array(n + 1);
  for (let c = 0; c < liste.length; c++) for (let h = 0; h < ORIZZONTI.length; h++) { const l = liste[c], b = ORIZZONTI[h] / PASSO, nb = blocchi[h]; S_.fill(0, 0, nb); Q.fill(0, 0, nb); const q = [0, 0], som = [0, 0];
    const mb = P.mb[h]; for (let i = 0; i < l.length; i++) { const m = l[i] / n | 0, j = (l[i] - m * n + k) % n, v = R[h][m][j]; if (v !== v) continue; const z = j / b | 0; S_[z] += v; Q[z]++; q[meta[j]]++; som[meta[j]] += v; }
    const t = [0, 0], nbv = [0, 0]; for (const x of [0, 1]) { if (!q[x]) continue; const m = som[x] / q[x]; let e = 0; for (let z = 0; z < nb; z++) if (Q[z] && mb[z] === x) { e += (S_[z] - m * Q[z]) ** 2; nbv[x]++; } if (nbv[x] >= 8 && e > 0) t[x] = m / (Math.sqrt(e) / q[x]) * Math.sqrt((nbv[x] - 1) / nbv[x]); }
    out.push(dettagli ? { c, h, casi: [...q], periodi: nbv, media: q.map((x, i) => x ? som[i] / x : null), t } : t); }
  return out; }
const buono = t => Math.abs(t[0]) >= 2 && Math.abs(t[1]) >= 2 && Math.sign(t[0]) === Math.sign(t[1]);

// ---------- bot che votano ----------
// Stato di ogni bot, ora per ora: dentro o fuori dal mercato se corresse da solo, senza il limite del 10% (che vale per chi investe davvero, cioè il gruppo).
function posizioni(bot, D) { const N = (D.fine - D.inizio) / H, r = {}; for (const id of Object.keys(D.mercati)) { const v = r[id] = new Uint8Array(N); for (const [da, a] of S.mesi(D.anno)) S.prova(bot, bot.par, D, id, da, a, 1, { senzaLimite: true, vedi: (t, dentro) => { v[(t - D.inizio) / H] = dentro ? 1 : 0; } }); } return r; }
// Il gruppo compra se la maggioranza è dentro, vende se la maggioranza è fuori, in parità non cambia. Una posizione per volta, 60% dei soldi.
const QUOTA = .6;
function gruppo(membri, d0, spostate = 0) { return { id: 'gruppo', nome: 'gruppo', par: {}, decidi(m) { const v = membri.map(x => x[m.mercato]), N = v[0].length, i = ((m.ora - d0) / H + spostate) % N; let si = 0; for (const x of v) si += x[i]; if (m.btc > 0) return si * 2 < v.length ? { azione: 'vendi', chiave: 'voto', btc: m.btc, motivo: 'La maggioranza è fuori dal mercato.' } : { azione: 'aspetta' }; return si * 2 > v.length ? { azione: 'compra', euro: m.euro * QUOTA, motivo: 'La maggioranza è dentro il mercato.' } : { azione: 'aspetta' }; } }; }
// Conto veloce, uguale a S.prova per chi compra e vende tutto insieme (lo controlla test/incroci.js).
function preparaBot(D, nomi) { const M = S.conti(), c = M.costi('cripto'), pr = []; S.mesi(D.anno).forEach(([da, a], me) => { for (const id of Object.keys(D.mercati)) { const s = D.mercati[id]; let i0 = s.posto.get(da); for (let t = da; i0 === undefined && t < da + 48 * H; t += H) i0 = s.posto.get(t); if (i0 === undefined || i0 < 720) continue; let z = i0; while (z < s.t.length && s.t[z] < a) z++; pr.push({ id, me, s, i0, z, meta: S.META[id] ?? .001 }); } }); return { pr, c, d0: D.inizio, N: (D.fine - D.inizio) / H, nomi }; }
function corri(B, membri, spost) {
  const { c, d0, N } = B, k = membri.length, som = new Float64Array(12), q = new Float64Array(12); let giri = 0;
  for (const p of B.pr) { const { s, i0, z } = p, v = membri.map(x => x[p.id]), su = (1 + p.meta) * (1 + c.s) * (1 + c.f), giu = (1 - p.meta) * (1 - c.s) * (1 - c.f); let euro = 500, btc = 0, chiusa = false;
    for (let i = i0; i < z; i++) { const bid = s.o[i] * giu; if (euro + btc * bid <= 450) { if (btc) { euro += btc * bid; btc = 0; } chiusa = true; break; } if (s.t[i] - s.t[i - 1] > 6 * H) continue;
      const j = ((s.t[i] - d0) / H + spost) % N; let si = 0; for (let x = 0; x < k; x++) si += v[x][j]; if (btc > 0) { if (si * 2 < k) { euro += btc * bid; btc = 0; } } else if (si * 2 > k) { const e = euro * QUOTA; btc = e / (s.o[i] * su); euro -= e; giri++; } }
    if (btc) euro += btc * s.c[z - 1] * giu; som[p.me] += (euro / 500 - 1) * 100; q[p.me]++; }
  const mesi = Array.from(som, (x, i) => x / q[i]), parte = r => { const v = mesi.filter((_, i) => i % 2 === r); return media(v) - .5 * sd(v); }; // media meno metà della variabilità: la stessa idea del voto, su sei mesi
  return { r: parte(0), v: parte(1), mesi, giri }; }

if (!isMainThread) { const D = apri(workerData.storico, workerData.anno, workerData.anno); let P, B, pos;
  parentPort.on('message', c => { try {
    if (c.tipo === 'el') { P ||= conBlocchi(preparaElementi(D, workerData.E)); parentPort.postMessage({ r: c.k.map(k => { const v = valuta(P, k); let m = 0, b = 0; for (const t of v) { m = Math.max(m, Math.abs(t[0])); b += buono(t); } let due = 0; for (const t of v) if (Math.sign(t[0]) === Math.sign(t[1])) due = Math.max(due, Math.min(Math.abs(t[0]), Math.abs(t[1]))); return { max: m, due, buoni: b }; }) }); }
    if (c.tipo === 'bot') { if (!B) { const g = botDi(workerData.gen); B = preparaBot(D); pos = g.map(b => posizioni(b, D)); } parentPort.postMessage({ r: c.k.map(k => { let m = -99, due = -99, b = 0; for (const x of workerData.squadre) { const r = corri(B, x.map(i => pos[i]), k); if (r.giri < 25) continue; m = Math.max(m, r.r); due = Math.max(due, Math.min(r.r, r.v)); b += r.r > 0 && r.v > 0; } return { max: m, due, buoni: b }; }) }); }
  } catch (e) { parentPort.postMessage({ errore: e.stack }); } }); }
const botDi = n => require(`./gen${n}.js`).BOT.filter(b => b.decidi);
function conBlocchi(P) { P.mb = ORIZZONTI.map(h => { const b = h / PASSO, nb = Math.ceil(P.n / b), r = new Int8Array(nb).fill(-1), q = Array.from({ length: nb }, () => [0, 0]); for (let j = 0; j < P.n; j++) q[j / b | 0][P.meta[j]]++; return r.map((_, z) => q[z][1] > q[z][0] ? 1 : 0); }); return P; }

function inParallelo(dati, lavori) { return new Promise((ok, male) => { const n = Math.max(1, Math.min(12, os.cpus().length - 4)), r = []; let k = 0, fatti = 0; const w = Array.from({ length: Math.min(n, lavori.length) }, () => new Worker(__filename, { workerData: dati })); const dai = x => { if (k < lavori.length) x.postMessage(lavori[k++]); }; for (const x of w) { x.on('error', male); x.on('message', m => { if (m.errore) { male(new Error(m.errore)); return; } r.push(...m.r); if (++fatti === lavori.length) { w.forEach(y => y.terminate()); ok(r); } else dai(x); }); dai(x); } }); }

async function principale() {
  const anno = +process.argv[2], casa = process.env.ALLENA_DATI || path.join(__dirname, '../dati/allenamento'); require('./dati').giaCorso(casa, anno); const storico = path.join(casa, 'storico'), E = JSON.parse(fs.readFileSync(path.join(casa, 'elementi', anno + '.json'), 'utf8')), gen = +(process.argv[3] || 2);
  try { os.setPriority(0, os.constants.priority.PRIORITY_LOW); } catch { /* resta normale */ }
  const D = apri(storico, anno, anno), P = conBlocchi(preparaElementi(D, E)), v = valuta(P, 0, true), dado = casuale(20201228), sposta = (n, min) => Math.floor(min + dado() * (n - 2 * min)), pezzi = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
  console.log(`Elementi: ${P.comb.length} combinazioni, ${v.length} test.`);
  const finte = await inParallelo({ storico, anno, E }, pezzi(Array.from({ length: FINTE }, () => sposta(P.n, 14 * 24 / PASSO)), 10).map(k => ({ tipo: 'el', k }))), soglia = quantile(finte.map(x => x.max), .95), sogliaDue = quantile(finte.map(x => x.due), .95);
  const nome = c => c.map(([m, x]) => x > 0 ? MISURE[m].alto : MISURE[m].basso), riga = x => ({ elementi: nome(P.comb[x.c]), chiave: P.comb[x.c].map(([m, y]) => [MISURE[m].id, y]), ore: ORIZZONTI[x.h], casi: x.casi, periodi: x.periodi, media: x.media, t: x.t, supera: Math.abs(x.t[0]) >= soglia && Math.sign(x.t[0]) === Math.sign(x.t[1]) && Math.abs(x.t[1]) >= 2 || Math.sign(x.t[0]) === Math.sign(x.t[1]) && Math.min(Math.abs(x.t[0]), Math.abs(x.t[1])) >= sogliaDue }), forza = x => Math.sign(x.t[0]) === Math.sign(x.t[1]) ? Math.min(Math.abs(x.t[0]), Math.abs(x.t[1])) : 0;
  const buoni = v.filter(x => buono(x.t)), elementi = { combinazioni: P.comb.length, perNumero: [1, 2, 3, 4].map(k => P.comb.filter(c => c.length === k).length), test: v.length, valutabili: v.filter(x => x.t[0] && x.t[1]).length, finte: FINTE, soglia, sogliaDue, massimo: Math.max(...v.map(x => Math.abs(x.t[0]))), massimoDue: Math.max(...v.map(forza)), buoni: buoni.length, buoniPerCaso: media(finte.map(x => x.buoni)), buoniPerCaso95: quantile(finte.map(x => x.buoni), .95), migliori: v.slice().sort((a, b) => forza(b) - forza(a)).slice(0, 15).map(riga), singoli: v.filter(x => P.comb[x.c].length === 1).map(riga) }; elementi.superano = v.map(riga).filter(x => x.supera).length;
  const g = botDi(gen), pos = g.map(b => posizioni(b, D)), B = preparaBot(D), squadre = [2, 3, 4].flatMap(k => scelte(g.length, k)), tutte = squadre.map(x => ({ x, ...corri(B, x.map(i => pos[i]), 0) })), attive = tutte.filter(x => x.giri >= 25); console.log(`Bot: ${squadre.length} squadre.`);
  const fb = await inParallelo({ storico, anno, gen, squadre }, pezzi(Array.from({ length: FINTE_BOT }, () => sposta(B.N, 14 * 24)), 3).map(k => ({ tipo: 'bot', k }))), sb = quantile(fb.map(x => x.max), .95), sbd = quantile(fb.map(x => x.due), .95), f2 = x => Math.min(x.r, x.v);
  const vista = x => ({ bot: x.x.map(i => g[i].nome), id: x.x.map(i => g[i].id), ricerca: x.r, verifica: x.v, mesi: x.mesi, giri: x.giri, supera: f2(x) >= sbd || x.r >= sb && x.v > 0 }), soli = g.map((b, i) => ({ x: [i], ...corri(B, [pos[i]], 0) }));
  const bot = { gen, squadre: squadre.length, perNumero: [2, 3, 4].map(k => squadre.filter(x => x.length === k).length), attive: attive.length, finte: FINTE_BOT, soglia: sb, sogliaDue: sbd, massimo: Math.max(...attive.map(x => x.r)), massimoDue: Math.max(...attive.map(f2)), buoni: attive.filter(x => x.r > 0 && x.v > 0).length, buoniPerCaso: media(fb.map(x => x.buoni)), buoniPerCaso95: quantile(fb.map(x => x.buoni), .95), migliori: attive.slice().sort((a, b) => f2(b) - f2(a)).slice(0, 15).map(vista), scelteInRicerca: attive.slice().sort((a, b) => b.r - a.r).slice(0, 5).map(vista), soli: soli.map(vista), superano: attive.map(vista).filter(x => x.supera).length };
  const out = { anno, creato: Date.now(), elementi, bot }, f = path.join(casa, 'risultati', `incroci-${anno}.json`); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(out)); return out;
}
module.exports = { combinazioni, preparaElementi, conBlocchi, valuta, posizioni, gruppo, preparaBot, corri, scelte, QUOTA, buono };
if (isMainThread && require.main === module) { const t0 = Date.now(); principale().then(o => { const f = (x, k = 2) => x == null ? '--' : (x >= 0 ? '+' : '') + x.toFixed(k); for (const k of ['elementi', 'bot']) { const { migliori, singoli, soli, scelteInRicerca, ...x } = o[k]; console.log(k, JSON.stringify(x, (_, y) => typeof y === 'number' ? +y.toFixed(2) : y)); }
  for (const x of o.elementi.migliori) console.log(x.supera ? '*' : ' ', x.ore + 'h', 't', x.t.map(y => f(y, 1)).join('/'), 'media', x.media.map(y => f(y, 1)).join('/'), 'periodi', x.periodi.join('/'), x.elementi.join(' + ')); for (const x of [...o.bot.migliori.slice(0, 10), ...o.bot.scelteInRicerca]) console.log(x.supera ? '*' : ' ', f(x.ricerca), f(x.verifica), 'giri', x.giri, x.bot.join('+')); console.log('soli', o.bot.soli.map(x => x.bot[0] + ' ' + f(x.ricerca, 1) + '/' + f(x.verifica, 1)).join(', ')); console.log(Math.round((Date.now() - t0) / 1000) + ' secondi'); }).catch(e => { console.error(e.stack); process.exitCode = 1; }); }
