'use strict';
// Banco del rischio: con le regole di oggi è uguale a simula.js; leva, ribasso, costi e liquidazione tornano con i conti a mano; nessuna lettura del futuro.
const { fs, path, assert, cartella, avvia } = require('./comune'), { apri, H, G } = require('../allenamento/dati'), S = require('../allenamento/simula'), R = require('../allenamento/rischio');
const A = 2020, T = Date.UTC(A, 0, 1), due = n => String(n).padStart(2, '0'), quasi = (a, b, m) => assert(Math.abs(a - b) < 1e-7 * Math.max(1, Math.abs(b)), `${m}: ${a} invece di ${b}`);
function archivio(f) { const d = cartella('ris'), w = (y, n, x) => { fs.mkdirSync(path.join(d, String(y)), { recursive: true }); fs.writeFileSync(path.join(d, String(y), n), JSON.stringify(x)); };
  for (const [y, da] of [[A - 1, 11], [A, 1]]) for (let m = da; m <= 12; m++) for (const k of ['BTC', 'ETH', 'EUR']) { const c = []; for (let t = Date.UTC(y, m - 1, 1); t < Date.UTC(y, m, 1); t += H) { const h = (t - T) / H, a = k === 'EUR' ? 1 : f(h), b = k === 'EUR' ? 1 : f(h + 1); c.push([t, a, Math.max(a, b) * 1.0005, Math.min(a, b) * .9995, b, 100 + 50 * Math.sin(h / 5)]); } w(y, `prezzi-${k}-${due(m)}.json`, { candele: c }); }
  for (const y of [A - 1, A]) { const g = []; for (let t = Date.UTC(y, 0, 1); t < Date.UTC(y + 1, 0, 1); t += G) g.push([t, 20 + Math.round((t - T) / G) % 3 * 25]); w(y, 'fng.json', { giorni: g }); }
  for (let n = 0; n < 366; n++) { const ore = {}, g = new Date(T + n * G); for (let k = 0; k < 24; k++) ore[+g + k * H] = [40 + 10 * Math.sin(k), 9000, 2 * Math.sin((n * 24 + k) / 9)]; w(A, `gdelt-${due(g.getUTCMonth() + 1)}${due(g.getUTCDate())}.json`, { ore }); }
  return [d, apri(d, A, A, ['BTC', 'ETH'])]; }
const onda = h => 1000 * (1 + .12 * Math.sin(h / 300) + .06 * Math.sin(h / 40) + .02 * Math.sin(h / 7) + .01 * Math.sin(h * 1.3)), meseDi = m => [[Date.UTC(A, m, 1), Date.UTC(A, m + 1, 1)]];
// Un bot che apre una volta sola tutto e non chiude mai.
const unico = { id: 'uno', par: {}, decidi: m => m.memoria.fatto ? null : { azione: 'compra', euro: m.euro, dopo() { m.memoria.fatto = true; } } };
avvia('Rischio e ribasso', async () => {
  const [d1, D] = archivio(onda), bots = [3, 4].flatMap(g => require('../allenamento/gen' + g).BOT.filter(b => b.decidi && b.id !== 'moneta').map(b => [g, b]));
  // 1. Uguale a oggi.
  for (const [g, b] of bots) { const a = S.anno(b, b.par, D), r = R.anno(b, D); for (const k of ['punteggio', 'media', 'caloMax', 'totale', 'chiuse', 'prove']) quasi(r[k], a[k], `gen ${g} ${b.id} ${k}`); assert.equal(r.su.n, a.giri, b.id); quasi(r.commissioni, a.commissioniPct, b.id + ' commissioni'); assert.equal(r.giu.n + r.liquidate + r.oltre, 0); }
  // 2. Conti a mano: prezzo fermo tranne una discesa o una salita regolare a marzo.
  const F = R.F, X = R.X, me = S.META.BTC, h0 = (Date.UTC(A, 2, 1) - T) / H, n = 31 * 24, forma = q => h => 1000 * (h <= h0 ? 1 : h >= h0 + n ? 1 + q : 1 + q * (h - h0) / n);
  const una = (q, z) => { const [d, E] = archivio(forma(q)); const r = R.corsa({ ...unico, libero: true }, {}, E, 'BTC', meseDi(2), { ...R.OGGI, limite: null, ...z }, 0)[0]; fs.rmSync(d, { recursive: true }); return r; };
  const p0 = 1000, giu1 = una(-.3, { verso: 'giu', stopGiu: 9, oreGiu: 1e9, giornaliero: 0 }), px = p0 * (1 - me) * (1 - X), pz = 500 / (1 + F) / px; assert.equal(giu1.giri.length, 1); quasi(giu1.finale, 500 + pz * px * (1 - F) - pz * 700 * (1 + me) * (1 + X) * (1 + F), 'ribasso che guadagna'); assert(giu1.pct > 27 && giu1.pct < 29);
  quasi(giu1.commissioni, (pz * px * F + pz * 700 * (1 + me) * (1 + X) * F) / 5, 'commissioni del ribasso contate una volta');
  const costa = una(-.3, { verso: 'giu', stopGiu: 9, oreGiu: 1e9, giornaliero: .001 }); assert(costa.finale < giu1.finale); let f = 0; for (let k = 0; k < n; k++) f += pz * forma(-.3)(h0 + k) * .001 / 24; quasi(giu1.finale - costa.finale, f, 'finanziamento');
  const leva = una(.3, { leva: 2, giornaliero: 0 }), pl = 1000 / (1 + F) / (p0 * (1 + me) * (1 + X)); quasi(leva.finale, pl * 1300 * (1 - me) * (1 - X) * (1 - F) - 500, 'leva 2'); assert(leva.pct > 55);
  // 3. Protezioni e liquidazione.
  const st = una(.3, { verso: 'giu', stopGiu: .08, oreGiu: 1e9 }); assert.equal(st.giri[0].uscita, 'risalita'); assert(st.pct < -8 && st.pct > -12); const te = una(-.3, { verso: 'giu', stopGiu: 9, oreGiu: 48 }); assert.equal(te.giri[0].uscita, 'tempo ribasso'); assert.equal(te.giri[0].a - te.giri[0].da, 48 * H);
  const lq = una(-.7, { leva: 2 }); assert.equal(lq.liquidate, 1); assert(lq.pct < -85 && lq.pct > -110, String(lq.pct)); const lg = una(1.5, { verso: 'giu', stopGiu: 9, oreGiu: 1e9 }); assert.equal(lg.liquidate, 1); assert(una(-.7, {}).liquidate === 0);
  { const [d, E] = archivio(h => h < h0 + 100 ? 1000 : 2600), r = R.corsa({ ...unico, libero: true }, {}, E, 'BTC', meseDi(2), { ...R.OGGI, limite: null, verso: 'giu', stopGiu: 9, oreGiu: 1e9 }, 0)[0]; assert.equal(r.oltre, 1); assert(r.finale < 0 && Math.abs(r.finale + r.oltreEuro) < 1e-6, 'perdita oltre la puntata'); fs.rmSync(d, { recursive: true }); }
  // 4. Il ribasso parte solo con la tendenza lunga in discesa; le posizioni non chiuse a fine mese passano al mese dopo.
  const s = D.mercati.BTC; let giu = 0; for (const [, b] of bots) for (const mese of [true, false]) { const r = R.anno(b, D, { verso: 'entrambi', mese, limite: 35 }, { giri: true }); assert(Number.isFinite(r.punteggio), b.id); for (const g of r.giri.filter(g => g.giu)) { giu++; const m = D.mercati[g.mercato], i = m.posto.get(g.da) - 1; assert(m.c[i] < m.sma(720)[i] && s.c[i] < s.sma(720)[i], b.id); } if (!mese) assert(!r.giri.some(g => g.uscita === 'fine mese' && g.a < Date.UTC(A, 11, 31)), b.id); } assert(giu > 50, 'troppo pochi ribassi nel test: ' + giu);
  { const r = R.corsa(unico, {}, D, 'BTC', S.mesi(A).slice(2), { ...R.OGGI, limite: null, mese: false }, 0); assert.equal(r.length, 10); assert.equal(r.reduce((k, x) => k + x.giri.length, 0), 1); quasi(r.reduce((k, x) => k * (1 + x.pct / 100), 1), r[9].finale / 500, 'mesi di fila'); }
  // 5. Nessuna lettura del futuro: cambio i prezzi dopo un momento, le aperture precedenti restano uguali.
  { const taglio = h0 + 24 * 20, T0 = T + taglio * H, [d, E] = archivio(h => h > taglio ? onda(h) * (1 + (h - taglio) * .003) : onda(h)), z = { ...R.OGGI, verso: 'entrambi', limite: 35, leva: 2 }; for (const [, b] of bots) { const q = Z => R.corsa(b, b.par, Z, 'BTC', meseDi(2), z, 0)[0].giri.map(g => [g.da, g.a, g.giu, g.entra, g.esce]).filter(g => g[1] < T0); assert.deepEqual(q(D), q(E), b.id + ' usa dati futuri'); } fs.rmSync(d, { recursive: true }); }
  fs.rmSync(d1, { recursive: true });
});
