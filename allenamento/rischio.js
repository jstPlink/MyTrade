'use strict';
// Banco di prova per rischi più alti e per le vendite al ribasso. SOLO SIMULAZIONE, sugli anni già corsi. Non tocca simula.js né le generazioni congelate.
// Con limite 10%, importi attuali, leva 1, chiusura a fine mese e solo acquisto dà gli stessi numeri di simula.js (test/rischio.js lo controlla).
//
// Ribasso: la "regola speculare" di un bot è la stessa regola letta su un mercato allo specchio, dove il prezzo è 1/prezzo: ogni salita diventa una discesa.
// Anche Bitcoin come guida, il tono delle notizie e l'indice della paura si leggono allo specchio. I soldi invece si contano sul prezzo vero.
const S = require('./simula'), { Serie, H, G, media } = require('./dati'), imp = require('../impostazioni.json');
const BUDGET = S.BUDGET, RINCORSA = 720, MINIMO = 5, F = imp.commissionePct / 100, X = imp.scivolamentoPct / 100, LUNGA = 720, MANTIENE = .05, PENALE = .01;
// Situazione di oggi. limite: perdita % che ferma la prova (null = mai). importo: 'attuale' o 'massimo'. verso: 'su', 'entrambi', 'giu'.
const OGGI = { limite: 10, importo: 'attuale', leva: 1, mese: true, verso: 'su', quotaGiu: 1, stopGiu: .15, oreGiu: 240, giornaliero: .0003 };

const specchi = new WeakMap();
function specchio(s) { let x = specchi.get(s); if (!x) { const c = s.t.map((t, i) => [t, 1 / s.o[i], 1 / s.l[i], 1 / s.h[i], 1 / s.c[i], s.v[i]]); specchi.set(s, x = new Serie(s.id, c)); } return x; }
const segnaliGiu = x => ({ notizie: x.notizie.pronto ? { ...x.notizie, zTono: x.notizie.zTono === null ? null : -x.notizie.zTono } : x.notizie, impara: x.impara.map(y => ({ ...y, r: y.r === null ? null : -y.r })), indice: x.indice === null ? null : 100 - x.indice });

// Massimo disponibile: tutti i soldi e nessuna riduzione quando il mercato è agitato. Il Contrario tiene le proporzioni tra le sue tre zone.
function parametri(bot, importo) { const p = { ...bot.par }; if (importo !== 'massimo') return p; if (p.q1) { const k = 1 / p.q1; for (const q of ['q1', 'q2', 'q3']) p[q] *= k; } else p.quota = 1; delete p.calmo; return p; }

// Una posizione. mio = soldi messi, lordo = pezzi, debito = soldi presi in prestito (rialzo) o incasso da restituire in pezzi (ribasso, col segno meno).
const vale = (q, bid, ask) => q.giu ? -q.debito - q.pezzi * ask * (1 + X) * (1 + F) : q.pezzi * bid * (1 - X) * (1 - F) - q.debito;

// Una corsa su un mercato: un mese solo, oppure tutto l'anno di fila se le posizioni non si chiudono a fine mese.
function corsa(bot, par, D, id, mesi, z, seme) {
  const s = D.mercati[id]; if (!s) return []; const da0 = mesi[0][0]; let i0 = s.posto.get(da0); for (let t = da0; i0 === undefined && t < da0 + 48 * H; t += H) i0 = s.posto.get(t); if (i0 === undefined || i0 < RINCORSA) return null;
  const meta = S.META[id] ?? .001, guida = D.mercati.BTC, sp = z.verso !== 'su' ? specchio(s) : null, gp = z.verso !== 'su' ? specchio(guida) : null, bid = x => x * (1 - meta), ask = x => x * (1 + meta), fuori = [];
  let euro = BUDGET, pos = null, budget = BUDGET; const mem = { su: {}, giu: {} }, versi = bot.dado ? ['su'] : z.verso === 'su' ? ['su'] : z.verso === 'giu' ? ['giu'] : ['su', 'giu']; let i = i0, commissioni = 0;
  const costo = c => { commissioni += c; };
  const apri = (giu, e, x, t, m) => { e = Math.min(e, euro); if (!(e >= MINIMO)) return null; const px = giu ? bid(x) * (1 - X) : ask(x) * (1 + X), leva = giu ? 1 : z.leva, N = e * leva, pezzi = N / (1 + F) / px; euro = Math.max(0, euro - e); costo(giu ? pezzi * px * F : N - N / (1 + F));
    if (!pos) pos = { giu, pezzi: 0, debito: 0, mio: 0, carico: 0, visti: 0, da: t, entra: px, segnale: s.c[i - 1] }; pos.pezzi += pezzi; pos.mio += e; pos.carico += e; pos.debito += giu ? -(e + pezzi * px * (1 - F)) : N - e;
    const visti = giu ? e / (1 + F) / (ask(1 / x) * (1 + X)) : pezzi / leva; pos.visti += visti; return { euro: e, btc: visti, prezzo: giu ? ask(1 / x) * (1 + X) : px }; };
  // Ribasso: vende pezzi per e/(1+F) e paga la commissione sull'incasso; alla chiusura li ricompra e paga di nuovo. Costa come un giro al rialzo.
  const chiudi = (parte, b, a, t, chiave, finale) => { const q = pos, v = vale(q, b, a) * parte, lordo = q.pezzi * parte * (q.giu ? a : b); if (!finale && lordo < MINIMO) return false; const mio = q.mio * parte; euro += v; costo(lordo * (q.giu ? 1 + X : 1 - X) * F);
    r.giri.push({ mercato: id, giu: q.giu, da: q.da, a: t, entra: q.entra, esce: q.giu ? a * (1 + X) : b * (1 - X), pct: (v / mio - 1) * 100, euro: v - mio, mio: mio / budget, uscita: chiave }); if (v < 0) { r.oltre++; r.oltreEuro -= v; }
    if (parte >= 1 - 1e-9) pos = null; else for (const k of ['pezzi', 'mio', 'carico', 'debito', 'visti']) q[k] *= 1 - parte; return true; };
  // Uscita decisa dal banco e non dal bot: la memoria del bot si pulisce come dopo una sua vendita.
  const pulisci = (g, t, persa) => { for (const k of Object.keys(g)) if (k.startsWith('_')) delete g[k]; if (g.fette) g.fette = []; g.uscito = t; g.persa = persa; };
  let r = null; const liberi = { su: s, giu: sp }, guide = { su: guida, giu: gp };
  for (const [da, a] of mesi) {
    const j0 = s.posto.get(da) ?? i; r = { id, da, giorni: [], fermi: [], giri: [], oltre: 0, oltreEuro: 0, liquidate: 0, chiusa: false, investite: 0, ore: 0, commissioni: 0, finanziamento: 0 }; commissioni = 0;
    const m0 = euro + (pos ? vale(pos, bid(s.o[i]), ask(s.o[i])) : 0); budget = Math.max(0, m0); let ferma = !(budget >= MINIMO), ult = i, fermo0 = null;
    for (; i < s.t.length && s.t[i] < a; i++) { ult = i;
      const t = s.t[i], x = s.o[i], k = i - 1, b = bid(x), k0 = pos; fermo0 ??= budget / (1 + F) / (ask(x) * (1 + X)); r.ore++;
      const v = euro + (pos ? vale(pos, b, ask(x)) : 0), g = Math.floor((t - da) / G); r.giorni[g] = m0 > 0 ? v / m0 : 1; r.fermi[g] = budget > 0 ? fermo0 * b * (1 - X) * (1 - F) / budget : 1;
      if (ferma) continue; if (pos) r.investite++;
      if (z.limite !== null && (1 - v / budget) * 100 >= z.limite - 1e-12) { if (pos) { const giu = pos.giu; chiudi(1, b, ask(x), t, 'limite', true); pulisci(mem[giu ? 'giu' : 'su'], t, true); } r.chiusa = ferma = true; continue; }
      if (t - s.t[k] > 6 * H) continue;
      const c = s.c[k]; if (pos && pos.giu) { const su = c / pos.segnale - 1, tardi = t - pos.da >= z.oreGiu * H; if (su >= z.stopGiu || tardi) { const persa = vale(pos, b, ask(x)) < pos.mio; if (chiudi(1, b, ask(x), t, su >= z.stopGiu ? 'risalita' : 'tempo ribasso', true)) pulisci(mem.giu, t, persa); } }
      const seg = D.segnali(t);
      if (!(k0 && !pos)) for (const verso of pos ? [bot.dado ? 'su' : pos.giu ? 'giu' : 'su'] : versi) {
        const giu = verso === 'giu', w = liberi[verso], gu = guide[verso], ig = guida.posto.get(s.t[k]), n = w.c[k], y = giu ? segnaliGiu(seg) : seg, sotto = () => c < s.sma(LUNGA)[k] && ig !== undefined && guida.c[ig] < guida.sma(LUNGA)[ig];
        const par1 = pos ? (giu ? n * (1 - meta) / (vale(pos, bid(c), ask(c)) / pos.mio) : pos.carico * z.leva / pos.pezzi / ((1 - X) * (1 - F))) : null;
        const m = { prezzo: n, bid: n * (1 - meta), ask: n * (1 + meta), euro, btc: pos ? pos.visti : 0, budget, pareggio: par1, costoGiro: 2 * (F + X), ora: t, inizio: z.mese ? da : da0, fine: a, memoria: mem[verso], seme, mercato: id, notizie: y.notizie, impara: y.impara, indice: y.indice, gente: D.gente ? D.gente.segnale(t, id) : null, s: w, i: k, guida: gu, ig, giuAdesso: sotto };
        const d = bot.decidi(m, par); if (!d || d.azione === 'aspetta') continue;
        if (d.azione === 'compra' && Number.isFinite(d.euro)) { const alGiu = bot.dado ? d.giu : giu; if (alGiu && !bot.libero && !sotto()) continue; const o = apri(alGiu, d.euro * (alGiu ? z.quotaGiu : 1), x, t); if (o) { if (d.dopo) d.dopo(o); break; } }
        else if (d.azione === 'vendi' && Number.isFinite(d.btc) && pos) { const parte = pos.visti - d.btc < 1e-8 * pos.visti ? 1 : d.btc / pos.visti; if (chiudi(parte, b, ask(x), t, d.chiave || 'segnale', false) && d.dopo) d.dopo(); }
      }
      if (pos && (pos.giu || z.leva > 1)) { // costo del prestito e chiusura forzata dentro l'ora, al prezzo peggiore dell'ora
        const costoOra = pos.pezzi * x * z.giornaliero / 24; pos.debito += costoOra; r.finanziamento += costoOra;
        const peggio = pos.giu ? s.h[i] : s.l[i]; if (vale(pos, bid(peggio), ask(peggio)) <= MANTIENE * pos.pezzi * peggio) { const giu = pos.giu, p = peggio * (giu ? 1 + PENALE : 1 - PENALE); chiudi(1, bid(p), ask(p), t + H, 'liquidazione', true); r.liquidate++; pulisci(mem[giu ? 'giu' : 'su'], t, true); }
      }
    }
    if (!r.ore) continue; const fin = s.c[ult], tf = Math.min(a, s.t[ult] + H), ultimo = da === mesi[mesi.length - 1][0];
    if (pos && (z.mese || ultimo)) chiudi(1, bid(fin), ask(fin), tf, 'fine mese', true);
    const mf = euro + (pos ? vale(pos, bid(fin), ask(fin)) : 0); r.pct = m0 > 0 ? (mf / m0 - 1) * 100 : 0; r.fermo = fermo0 && budget > 0 ? (fermo0 * bid(fin) * (1 - X) * (1 - F) / budget - 1) * 100 : 0; r.giorni[r.giorni.length - 1] = 1 + r.pct / 100; r.fermi[r.fermi.length - 1] = 1 + r.fermo / 100; r.commissioni = budget > 0 ? commissioni / budget * 100 : 0; r.finanziamento = budget > 0 ? r.finanziamento / budget * 100 : 0; r.finale = mf; fuori.push(r);
  }
  return fuori;
}

const caloDi = serie => { let max = 1, c = 0; for (const x of serie) { max = Math.max(max, x); c = Math.max(c, 1 - x / max); } return c * 100; };
// Un bot, un anno, tutti i mercati. Stessi conti di simula.anno: media semplice dei mercati aperti in ogni mese, stessa formula del voto.
function anno(bot, D, opz = {}, { seme = 0, giri = false } = {}) {
  const z = { ...OGGI, ...opz }, par = parametri(bot, z.importo), mm = S.mesi(D.anno), perMese = mm.map(() => []);
  for (const id of Object.keys(D.mercati)) { if (z.mese) mm.forEach((m, k) => { const l = corsa(bot, par, D, id, [m], z, seme); if (l) perMese[k].push(...l); }); else for (let k = 0; k < 12; k++) { const l = corsa(bot, par, D, id, mm.slice(k), z, seme); if (l) { l.forEach(r => perMese[mm.findIndex(m => m[0] === r.da)].push(r)); break; } } }
  const mesi = [], curva = [], perM = {}, tutti = []; let base = 1, comm = 0, fin = 0, prove = 0, chiuse = 0, liquidate = 0, oltre = 0, oltreEuro = 0, inv = 0, ore = 0;
  perMese.forEach((l, k) => { if (!l.length) return; const g = Math.round((mm[k][1] - mm[k][0]) / G); for (let d = 0; d < g; d++) curva.push(base * media(l.map(r => { for (let j = Math.min(d, r.giorni.length - 1); j >= 0; j--) if (r.giorni[j] !== undefined) return r.giorni[j]; return 1; })));
    const p = media(l.map(r => r.pct)); mesi.push(p); base *= 1 + p / 100; for (const r of l) { perM[r.id] = (perM[r.id] ?? 1) * (1 + r.pct / 100); comm += r.commissioni; fin += r.finanziamento; prove++; chiuse += r.chiusa; liquidate += r.liquidate; oltre += r.oltre; oltreEuro += r.oltreEuro; inv += r.investite; ore += r.ore; tutti.push(...r.giri); } });
  const calo = caloDi(curva), su = tutti.filter(g => !g.giu), giu = tutti.filter(g => g.giu), q = l => ({ n: l.length, vinti: l.filter(g => g.pct > 0).length, medio: l.length ? media(l.map(g => g.pct)) : 0, euro: l.reduce((s, g) => s + g.euro, 0), ore: l.length ? media(l.map(g => (g.a - g.da) / H)) : 0, uscite: l.reduce((o, g) => { const u = o[g.uscita] ||= [0, 0]; u[0]++; u[1] += g.euro; return o; }, {}) });
  return { mercati: Object.values(perM).map(v => (v - 1) * 100), punteggio: S.punteggio(mesi, calo, Object.values(perM).map(v => (v - 1) * 100)), media: media(mesi), caloMax: calo, totale: (curva[curva.length - 1] - 1) * 100, mesi, peggiore: Math.min(...mesi), prove, chiuse, liquidate, oltre, oltreEuro, commissioni: comm / prove, finanziamento: fin / prove, investito: inv / ore * 100, su: q(su), giu: q(giu), ...(giri && { giri: tutti }) };
}

// Moneta lenta: compra e vende a caso con lo stesso ritmo e gli stessi importi medi dei bot. Se il verso lo permette, un secondo dado sceglie rialzo o ribasso.
// libera = il verso è a caso; altrimenti segue la tendenza lunga come i bot (ribasso solo se prezzo e Bitcoin sono sotto la media di 30 giorni).
function moneta({ compra, vende, quota, verso, libera }) {
  const dado = (m, k) => { let x = (m.seme * 7919 + Math.floor(m.ora / H) * 31 + k * 104729 + [...m.mercato].reduce((s, c) => Math.imul(s, 131) + c.charCodeAt(0) | 0, 7)) >>> 0; x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d); x = Math.imul(x ^ (x >>> 12), 0x297a2d39); return ((x ^ (x >>> 15)) >>> 0) / 4294967296; };
  return { id: 'moneta', nome: 'Moneta', caso: true, dado: true, libero: libera, par: { quota }, decidi(m, p) { if (m.btc > 0) return dado(m, 0) < vende ? { azione: 'vendi', chiave: 'caso', btc: m.btc } : null; if (!(dado(m, 0) < compra)) return null;
    const giu = verso === 'su' ? false : verso === 'giu' ? true : libera ? dado(m, 1) < .5 : m.giuAdesso(); return { azione: 'compra', giu, euro: m.euro * p.quota }; } };
}
module.exports = { anno, corsa, moneta, specchio, parametri, vale, OGGI, F, X };
