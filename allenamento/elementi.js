'use strict';
// Elementi esterni che possono muovere il prezzo: leva, economia, Bitcoin e borsa, stablecoin, scambi e orari, notizie.
// Ogni dato vale solo dal momento in cui era pubblico. Uso: node allenamento/elementi.js 2020 (scarica un solo anno, più la coda di quello prima).
// Fonti: Binance Vision (CC BY-NC-SA 4.0), Coin Metrics Community (CC BY-NC 4.0), Bureau of Labor Statistics, Dipartimento del Tesoro e Federal Reserve (pubblico dominio),
// eToro con le chiavi dell'app (candele settimanali dell'indice S&P 500). FRED è escluso: le sue condizioni vietano l'uso per addestrare programmi.
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process'), { H, G, controlla } = require('./dati');
const due = n => String(n).padStart(2, '0'), utc = s => Date.parse(s + 'Z');
// Riunioni della Fed. Quelle programmate si conoscevano in anticipo; quelle straordinarie di marzo 2020 solo dopo.
const FED = { 2020: { note: ['2020-01-29T19:00', '2020-04-29T18:00', '2020-06-10T18:00', '2020-07-29T18:00', '2020-09-16T18:00', '2020-11-05T19:00', '2020-12-16T19:00'], sorpresa: ['2020-03-03T15:00', '2020-03-15T21:00'] },
  2021: { note: ['2021-01-27T19:00', '2021-03-17T18:00', '2021-04-28T18:00', '2021-06-16T18:00', '2021-07-28T18:00', '2021-09-22T18:00', '2021-11-03T18:00', '2021-12-15T19:00'], sorpresa: [] } };
const LEVA = ['BTC', 'ETH', 'SOL', 'XRP', 'ADA', 'LTC', 'LINK', 'DOGE', 'ZEC', 'NEAR'];

async function scarica(anno, file, nas) {
  const { apriZip } = require('../archivio'), get = async (u, t = 'text') => { const r = await fetch(u, { signal: AbortSignal.timeout(40_000), headers: { 'user-agent': 'Mozilla/5.0 MyTrade' } }); if (r.status === 404) return null; if (!r.ok) throw new Error(`${new URL(u).host} ha risposto ${r.status}`); return t === 'text' ? r.text() : Buffer.from(await r.arrayBuffer()); };
  const e = { anno, leva: {} };
  await Promise.all(LEVA.map(async k => { const l = []; for (const [y, m] of [[anno - 1, 12], ...Array.from({ length: 12 }, (_, i) => [anno, i + 1])]) { const z = await get(`https://data.binance.vision/data/futures/um/monthly/fundingRate/${k}USDT/${k}USDT-fundingRate-${y}-${due(m)}.zip`, 'zip'); if (z) for (const r of apriZip(z).split('\n')) { const x = r.split(','); if (/^\d{13}/.test(x[0]) && Number.isFinite(+x[2])) l.push([+x[0], +x[2]]); } } e.leva[k] = l.sort((a, b) => a[0] - b[0]); }));
  const cm = JSON.parse(await get(`https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=usdt,usdc&metrics=SplyCur&start_time=${anno - 1}-11-01&end_time=${anno}-12-31&frequency=1d&page_size=10000`)).data, g = {}; for (const x of cm) (g[Date.parse(x.time)] ||= {})[x.asset] = +x.SplyCur; e.stablecoin = Object.entries(g).filter(([, x]) => x.usdt && x.usdc).map(([t, x]) => [+t, x.usdt + x.usdc]).sort((a, b) => a[0] - b[0]);
  e.rendimento = []; for (const y of [anno - 1, anno]) for (const r of (await get(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${y}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${y}&page&_format=csv`)).split('\n')) { const x = r.replace(/"/g, '').split(','); if (/^\d\d\//.test(x[0])) { const [m, d, a] = x[0].split('/'); e.rendimento.push([Date.UTC(a, m - 1, d), +x[x.length - 3]]); } } e.rendimento.sort((a, b) => a[0] - b[0]); // decennale: terzultima colonna
  const cpi = (await (await fetch('https://api.bls.gov/publicAPI/v1/timeseries/data/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ seriesid: ['CUUR0000SA0'], startyear: String(anno - 2), endyear: String(anno) }), signal: AbortSignal.timeout(40_000) })).json()).Results.series[0].data.filter(x => /^M(0[1-9]|1[0-2])$/.test(x.period)), idx = Object.fromEntries(cpi.map(x => [x.year + x.period.slice(1), +x.value]));
  const pagina = (await get(`https://www.bls.gov/schedule/${anno}/home.htm`)).replace(/<[^>]+>/g, ' ').replace(/&\w+;/g, ' ').replace(/\s+/g, ' '), mm = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  e.inflazione = []; for (const x of pagina.matchAll(/(\w+) (\d{1,2}), (\d{4}) 0?8:30 AM Consumer Price Index for (\w+) (\d{4})/g)) { const m = mm.indexOf(x[1]), d = +x[2], a = +x[3], M = mm.indexOf(x[4]), A = +x[5], estate = a === 2020 ? Date.UTC(a, m, d) >= Date.UTC(2020, 2, 8) && Date.UTC(a, m, d) < Date.UTC(2020, 10, 1) : Date.UTC(a, m, d) >= Date.UTC(a, 2, 14) && Date.UTC(a, m, d) < Date.UTC(a, 10, 7), v = idx[A + due(M + 1)], p = idx[A - 1 + due(M + 1)]; if (v && p) e.inflazione.push([Date.UTC(a, m, d, estate ? 12 : 13, 30), (v / p - 1) * 100]); }
  const js = `const {Chiavi}=require('/app/chiavi');const c=new Chiavi({dati:'/app/dati'});fetch('https://public-api.etoro.com/api/v1/market-data/instruments/27/history/candles/asc/OneWeek/1000',{headers:{'x-api-key':c.prendi('ETORO_API_KEY'),'x-user-key':c.prendi('ETORO_USER_KEY'),'x-request-id':require('crypto').randomUUID()}}).then(r=>r.json()).then(j=>console.log(JSON.stringify((j.candles[0].candles||j.candles).map(x=>[Date.parse(x.fromDate),x.close]))))`;
  const r = spawnSync('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=12', ...nas.ssh, 'docker exec -i mytrade node -'], { input: js, encoding: 'utf8', windowsHide: true }); e.borsa = r.status === 0 ? JSON.parse(r.stdout).filter(x => x[0] >= Date.UTC(anno - 1, 6, 1) && x[0] + 6 * G < Date.UTC(anno + 1, 0, 1)) : []; // niente oltre l'anno chiesto
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(e)); return e;
}

// Le misure. alto e basso: cosa vogliono dire i due stati. Con "terzi" lo stato confronta il valore con i 30 giorni precedenti dello stesso mercato.
const MISURE = [
  { id: 'leva', el: 'leva', alto: 'leva alta: chi scommette sul rialzo paga molto', basso: 'leva bassa o al ribasso' },
  { id: 'dollaro', el: 'economia', alto: 'dollaro in calo da una settimana', basso: 'dollaro in salita da una settimana' },
  { id: 'tassi', el: 'economia', alto: 'interessi USA in salita', basso: 'interessi USA in calo' },
  { id: 'inflazione', el: 'economia', alto: 'ultima inflazione USA in salita', basso: 'ultima inflazione USA in calo' },
  { id: 'annunci', el: 'economia', alto: 'annuncio di Fed o inflazione entro 24 ore', basso: 'annuncio appena uscito (24 ore)' },
  { id: 'bitcoin', el: 'bitcoin e borsa', alto: 'Bitcoin forte nella settimana', basso: 'Bitcoin debole nella settimana' },
  { id: 'borsa', el: 'bitcoin e borsa', alto: 'borsa USA sopra la media di 10 settimane', basso: 'borsa USA sotto la media di 10 settimane' },
  { id: 'stablecoin', el: 'stablecoin', alto: 'stablecoin in forte aumento', basso: 'stablecoin quasi ferme' },
  { id: 'scambi', el: 'scambi e orari', alto: 'scambi alti', basso: 'scambi bassi' },
  { id: 'orario', el: 'scambi e orari', alto: 'ore della borsa USA', basso: 'fine settimana' },
  { id: 'notizie', el: 'notizie', alto: 'molte notizie sulle cripto', basso: 'poche notizie sulle cripto' },
  { id: 'tono', el: 'notizie', alto: 'notizie positive', basso: 'notizie negative' },
];
const primoDopo = (l, t) => { let a = 0, b = l.length; while (a < b) { const m = a + b >> 1; l[m][0] <= t ? a = m + 1 : b = m; } return a; }; // quanti elementi hanno tempo <= t

// Stati ora per ora: +1 alto, -1 basso, 0 normale o sconosciuto. Per l'ora t si usano solo dati pubblici prima di t.
function stati(D, E) {
  controlla(E.anno, D.anno); const N = (D.fine - D.inizio) / H, out = {}, terzi = v => { const r = new Int8Array(N); for (let i = 0; i < N; i++) { if (!Number.isFinite(v[i])) continue; const p = []; for (let k = i - 8; k >= Math.max(0, i - 720); k -= 8) if (Number.isFinite(v[k])) p.push(v[k]); if (p.length < 30) continue; let sotto = 0; for (const x of p) sotto += x < v[i]; r[i] = sotto / p.length >= .67 ? 1 : sotto / p.length <= .33 ? -1 : 0; } return r; }, ore = f => Float64Array.from({ length: N }, (_, i) => f(D.inizio + i * H, i) ?? NaN);
  const eur = D.eurusd, fed = FED[E.anno] || { note: [], sorpresa: [] }, noti = [...fed.note.map(utc), ...E.inflazione.map(x => x[0])], usciti = [...noti, ...fed.sorpresa.map(utc)], btc = D.mercati.BTC;
  const media24 = f => ore((t, i) => { let s = 0, n = 0; for (let k = 0; k < 24 && i - k >= 0; k++) { const x = f(D.segnali(t - k * H).notizie); if (Number.isFinite(x)) { s += x; n++; } } return n >= 6 ? s / n : null; });
  const comuni = {
    dollaro: terzi(ore(t => { const a = eur(t - H), b = eur(t - 7 * G); return a && b ? a[1] / b[1] - 1 : null; })),
    tassi: Int8Array.from(ore(t => { const k = primoDopo(E.rendimento, t - G - H); if (k < 21) return 0; const d = E.rendimento[k - 1][1] - E.rendimento[k - 21][1]; return d > .05 ? 1 : d < -.05 ? -1 : 0; })),
    inflazione: Int8Array.from(ore(t => { const k = primoDopo(E.inflazione, t - H); return k < 2 ? 0 : Math.sign(E.inflazione[k - 1][1] - E.inflazione[k - 2][1]); })),
    annunci: Int8Array.from(ore(t => noti.some(x => x > t && x - t <= G) ? 1 : usciti.some(x => x <= t - H && t - x <= G) ? -1 : 0)),
    borsa: Int8Array.from(ore(t => { const k = primoDopo(E.borsa, t - 6 * G); if (k < 10) return 0; const l = E.borsa.slice(k - 10, k).map(x => x[1]); return l[9] > l.reduce((a, b) => a + b, 0) / 10 ? 1 : -1; })),
    bitcoin: terzi(ore(t => { const i = btc.posto.get(t - H), j = btc.posto.get(t - 7 * G); return i !== undefined && j !== undefined ? btc.c[i] / btc.c[j] - 1 : null; })),
    stablecoin: terzi(ore(t => { const k = primoDopo(E.stablecoin, t - 2 * G); return k > 7 ? E.stablecoin[k - 1][1] / E.stablecoin[k - 8][1] - 1 : null; })),
    orario: Int8Array.from(ore(t => { const d = new Date(t), g = d.getUTCDay(), h = d.getUTCHours(); return g === 0 || g === 6 ? -1 : h >= 14 && h < 21 ? 1 : 0; })),
    notizie: terzi(media24(x => x.pronto ? x.z : NaN)), tono: terzi(media24(x => x.pronto && x.zTono !== null ? x.zTono : NaN)),
  };
  for (const [id, s] of Object.entries(D.mercati)) { const f = E.leva[id] || [];
    out[id] = { ...comuni, leva: terzi(ore(t => { const k = primoDopo(f, t - 60_000); if (k < 9 || t - f[k - 1][0] > 2 * G) return null; let x = 0; for (let j = k - 9; j < k; j++) x += f[j][1]; return x / 9; })),
      scambi: terzi(ore(t => { const i = s.posto.get(t - H); if (i === undefined || i < 24) return null; let x = 0; for (let k = 0; k < 24; k++) x += s.v[i - k] * s.c[i - k]; return x; })) }; }
  return out;
}
module.exports = { scarica, stati, MISURE, FED };
if (require.main === module) { const anno = +process.argv[2], casa = process.env.ALLENA_DATI || path.join(__dirname, '../dati/allenamento'); scarica(anno, path.join(casa, 'elementi', anno + '.json'), JSON.parse(fs.readFileSync(path.join(casa, 'nas.json'), 'utf8'))).then(e => { const d = x => new Date(x).toISOString().slice(0, 10); for (const [k, l] of [...Object.entries(e.leva).map(([k, l]) => ['leva ' + k, l]), ...['stablecoin', 'rendimento', 'inflazione', 'borsa'].map(k => [k, e[k]])]) console.log(k.padEnd(12), l.length, l.length ? d(l[0][0]) + ' → ' + d(l[l.length - 1][0]) + ' ultimo ' + l[l.length - 1][1] : 'assente'); }).catch(e => { console.error(e.message); process.exitCode = 1; }); }
