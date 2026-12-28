'use strict';
// Allenamento: conti uguali al motore, nessuna lettura del futuro, anni chiusi, e ogni bot fa ciò che dice la sua scheda.
const { fs, path, assert, cartella, avvia } = require('./comune'), { apri, Serie, H, G, controlla } = require('../allenamento/dati'), S = require('../allenamento/simula'), { PASSI, permessoDi, varianti } = require('../allenamento/allena');
const gens = fs.readdirSync(path.join(__dirname, '../allenamento')).filter(f => /^gen\d+\.js$/.test(f)).sort().map(f => require('../allenamento/' + f));
const A = 2020, T = Date.UTC(A, 0, 1), due = n => String(n).padStart(2, '0');
// Un archivio inventato: andamento(ore dall'inizio dell'anno, mercato) → prezzo in dollari.
function archivio(andamento, { mercati = ['BTC', 'ETH'], buco = () => false, vol = () => 10, tono = () => 0 } = {}) {
  const d = cartella('all'), w = (y, n, x) => { fs.mkdirSync(path.join(d, String(y)), { recursive: true }); fs.writeFileSync(path.join(d, String(y), n), JSON.stringify(x)); };
  for (const [y, da] of [[A - 1, 11], [A, 1]]) for (let m = da; m <= 12; m++) for (const k of [...mercati, 'EUR']) { const c = []; for (let t = Date.UTC(y, m - 1, 1); t < Date.UTC(y, m, 1); t += H) { const h = (t - T) / H; if (k !== 'EUR' && buco(h, k)) continue; const a = k === 'EUR' ? 1 : andamento(h, k), b = k === 'EUR' ? 1 : andamento(h + 1, k); c.push([t, a, Math.max(a, b) * 1.0005, Math.min(a, b) * .9995, b, vol(h)]); } w(y, `prezzi-${k}-${due(m)}.json`, { candele: c }); }
  for (const y of [A - 1, A]) { const g = []; for (let t = Date.UTC(y, 0, 1); t < Date.UTC(y + 1, 0, 1); t += G) g.push([t, 20 + Math.round((t - T) / G) % 3 * 25]); w(y, 'fng.json', { giorni: g }); }
  for (let n = 0; n < 366; n++) { const ore = {}, g = new Date(T + n * G); for (let k = 0; k < 24; k++) ore[+g + k * H] = [40 + 10 * Math.sin(k), 9000, tono(n * 24 + k)]; w(A, `gdelt-${due(g.getUTCMonth() + 1)}${due(g.getUTCDate())}.json`, { ore }); } return d; }
const onda = h => 1000 * (1 + .06 * Math.sin(h / 40) + .02 * Math.sin(h / 7) + .01 * Math.sin(h * 1.3));

avvia('Allenamento', async () => {
  // Serrature.
  assert.throws(() => controlla(2021, 2020), /chiuso/); assert.throws(() => controlla(2024, 2024), /chiuso/); assert(PASSI.every(p => p.anno <= 2023 && permessoDi(p) <= 2023)); assert(PASSI.filter(p => !p.visto).every(p => permessoDi(p) === p.anno));
  const dir = archivio(onda, { tono: h => 2 * Math.sin(h / 9) }), D = apri(dir, A, A, ['BTC', 'ETH']); assert.throws(() => apri(dir, 2021, 2020), /chiuso/);
  // I conti tornano: rifaccio il saldo dalle sole operazioni, con le commissioni del motore.
  const [da, a] = S.mesi(A)[2]; for (const g of gens) for (const b of g.BOT.filter(b => b.decidi)) { const r = S.prova(b, b.par, D, 'BTC', da, a, 1); assert.equal(r.errori, 0, b.id); assert(Math.abs(r.giri.reduce((s, x) => s + x.euro, 0) - r.pct * 5) < 1e-6, b.id + ': i guadagni non quadrano'); assert(r.pct > -35 && r.giri.every(x => x.a >= x.da)); }
  // Tenere fermo rende quanto il prezzo, meno i costi.
  { const goccia = gens[0].BOT.find(b => b.id === 'goccia'), r = S.prova(goccia, { parti: 1, ogni: 1 }, D, 'BTC', da, a); assert(Math.abs(r.pct - r.fermo) < 1e-6, 'comprare tutto subito = compra e tieni'); }
  // Fortuna alla pari: chi compra sempre a caso non ha vantaggio; chi compra il minimo dell'onda sì.
  { const giri = [], s = D.mercati.BTC; for (let k = 0; k < 700; k += 7) { const i = s.posto.get(da + k * H); giri.push({ mercato: 'BTC', da: da + k * H, a: da + (k + 5) * H, entra: s.o[i], esce: s.c[i + 4] }); } const x = S.allaPari(giri, D); assert(Math.abs(x.vantaggio - 2 * (S.META.BTC + .0002) * 100) < 3 * x.errore, JSON.stringify(x)); const y = S.allaPari(giri.filter(g => g.esce > g.entra * 1.01), D); assert(y.vantaggio > 2 * y.errore); }
  // Nessuna lettura del futuro: se cambio tutto dopo un certo momento, le decisioni prese prima restano identiche.
  { const taglio = (da + 20 * G - T) / H, altra = archivio((h, k) => h > taglio ? onda(h) * (1 + (h - taglio) * .002) : onda(h, k), { tono: h => h >= taglio ? 9 : 2 * Math.sin(h / 9), vol: h => h >= taglio ? 99 : 10 }), E = apri(altra, A, A, ['BTC', 'ETH']), T0 = T + taglio * H;
    for (const g of gens) for (const b of g.BOT.filter(b => b.decidi)) { const f = X => S.prova(b, b.par, X, 'BTC', da, a, 3).giri.map(x => [x.da, x.a, x.entra, x.esce]), p = f(D).filter(x => x[1] < T0), q = f(E).filter(x => x[1] < T0); assert.deepEqual(p, q, `${b.id} (gen ${g.gen}) usa dati futuri`); } fs.rmSync(altra, { recursive: true }); }
  // Buchi nei prezzi: niente errori, niente operazioni nelle ore mancanti.
  { const x = archivio(onda, { buco: h => h > 1500 && h < 1520 || h % 97 === 0 }), E = apri(x, A, A, ['BTC']), manca = new Set(); for (let t = da; t < a; t += H) if (!E.mercati.BTC.posto.has(t)) manca.add(t); assert(manca.size > 20); for (const g of gens) for (const b of g.BOT.filter(b => b.decidi)) for (const y of S.prova(b, b.par, E, 'BTC', da, a).giri) assert(!manca.has(y.da) && (y.uscita === 'fine mese' || !manca.has(y.a))); fs.rmSync(x, { recursive: true }); }
  // Punteggio: premia la crescita stabile, non il colpo singolo.
  const piatto = Array(12).fill(1), colpo = [...Array(11).fill(0), 12]; assert(S.punteggio(piatto, 1, [5, 5]) > S.punteggio(colpo, 1, [5, 5]) + 1); assert.equal(S.punteggio(Array(12).fill(0), 0, [0, 0]), 0); assert(S.punteggio(piatto, 1, [5, 5]) > S.punteggio(piatto, 20, [5, 5]));

  // Le casistiche delle schede. Situazioni inventate: cosa fa ogni bot negli 8 giorni dopo l'inizio di marzo.
  const h0 = (da - T) / H, mosso = h => 1 + .0015 * Math.sin(h * 1.1) + .001 * Math.sin(h * 2.3), casi = {
    salita: h => 1000 * mosso(h) * Math.exp(.0025 * Math.max(0, h - h0 - 24)), discesa: h => 1000 * mosso(h) * Math.exp(-.0025 * Math.max(0, h - h0 - 24)), fermo: h => 1000 * mosso(h),
    'strappo su': h => 1000 * mosso(h) * (h > h0 + 60 ? 1.05 : 1), 'strappo giù': h => 1000 * mosso(h) * (h > h0 + 60 ? .93 + .02 * Math.min(1, Math.max(0, (h - h0 - 64) / 20)) : 1) };
  casi['discesa stanca'] = h => 1000 * mosso(h) * (h < h0 + 40 ? 1 : h < h0 + 52 ? 1 - .008 * (h - h0 - 40) : h < h0 + 60 ? .904 + .002 * (h - h0 - 52) : h < h0 + 66 ? .92 - .0035 * (h - h0 - 60) : .899 + .0008 * Math.min(60, h - h0 - 66)); casi['notizie buone'] = casi.fermo;
  const esiti = {}; for (const [nome, f] of Object.entries(casi)) { const dd = archivio(f, { mercati: ['BTC'], tono: h => (nome === 'notizie buone' && h > h0 + 60 && h < h0 + 72 ? 3 : 0) + .3 * Math.sin(h), vol: h => /strappo/.test(nome) && Math.floor(h - h0) === 60 ? 80 : 10 }), E = apri(dd, A, A, ['BTC']); esiti[nome] = b => S.prova(b, b.par, E, 'BTC', da, da + 8 * G); fs.rmSync(dd, { recursive: true }); }
  for (const g of gens) { assert(g.attese, `gen ${g.gen}: mancano le attese`); for (const b of g.BOT.filter(b => b.decidi && !b.caso)) { const att = g.attese[b.id]; assert(att, `${b.id}: casistiche non dichiarate`);
    for (const [caso, vuole] of Object.entries(att)) { const r = esiti[caso](b), compra = r.giri.length > 0; assert.equal(compra, vuole !== 'fuori', `gen ${g.gen} ${b.id}, ${caso}: la scheda dice "${vuole}" ma ${compra ? 'ha comprato' : 'è rimasto fuori'}`); if (vuole === 'esce') assert(r.giri[0].uscita !== 'fine mese', `${b.id}, ${caso}: doveva uscire`); } }
    for (const b of g.BOT.filter(b => b.decidi)) { const s = b.scheda(); assert.equal(s.voci.length, 10); assert(s.voci.every(v => v[1].length > 5 && !/undefined|NaN|\bnull\b/.test(v[1])), b.id); for (const [k, x] of Object.entries(b.par)) assert(Number.isFinite(x), `${b.id}.${k}`); assert(b.caso || varianti(b.par).length > 3); } }
  for (const g of gens.filter(g => g.gen > 1)) for (const b of g.BOT.filter(b => b.decidi && !b.caso)) for (const k of ['imparato', 'cambiato', 'perche', 'prova']) assert(g.cambi[b.id] && g.cambi[b.id][k] && g.cambi[b.id][k].length > 10, `gen ${g.gen} ${b.id}: manca "${k}"`);
  // Dati mancanti: senza notizie Titoli e Allievo restano fermi, senza indice anche Contrario.
  { const base = { ...D, segnali: () => ({ notizie: { pronto: false }, impara: [], indice: null }) }; for (const id of ['titoli', 'allievo', 'contrario']) { const b = gens[0].BOT.find(b => b.id === id); assert.equal(S.prova(b, b.par, base, 'BTC', da, a).giri.length, 0, id); } }
  assert(gens[0].BOT.filter(b => !b.decidi).map(b => b.id).join() === 'voce,folla,controcorrente'); fs.rmSync(dir, { recursive: true });
});
