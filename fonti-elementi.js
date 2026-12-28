'use strict';
// Elementi esterni ai prezzi, un anno per file: leva, stablecoin, interessi USA, inflazione USA, riunioni della Fed, borsa USA.
// Li usano l'archivio del NAS (scarica e conserva) e allenamento/elementi.js. FRED è escluso: le sue condizioni vietano l'uso per addestrare programmi.
const G = 24 * 3600_000, due = n => String(n).padStart(2, '0');
const LEVA = ['BTC', 'ETH', 'SOL', 'XRP', 'ADA', 'LTC', 'LINK', 'DOGE', 'ZEC', 'NEAR'], MESI = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const testo = h => h.replace(/<[^>]+>/g, ' ').replace(/&#?\w+;/g, ' ').replace(/\s+/g, ' ');
// Ora di New York → UTC, ora legale compresa.
function newYork(a, m, d, h, min = 0) { const u = Date.UTC(a, m, d, h + 5, min); return +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(u) === h ? u : u - 3600_000; }

// chiedi: come fetch. apriZip: quello di archivio.js. candeleBorsa: candele settimanali dell'S&P 500 da eToro, con le chiavi di chi chiama.
function crea({ chiedi = (...a) => fetch(...a), apriZip, candeleBorsa }) {
  const get = async (u, zip) => { const r = await chiedi(u, { signal: AbortSignal.timeout(60_000), headers: { 'user-agent': 'Mozilla/5.0 MyTrade' } }); if (r.status === 404) return null; if (!r.ok) throw Object.assign(new Error(`${new URL(u).host} ha risposto ${r.status}`), { attesa: r.status === 429 ? 120_000 : 0 }); return zip ? Buffer.from(await r.arrayBuffer()) : r.text(); };
  const pieno = (l, nome) => { if (!l.length) throw new Error(`${nome}: risposta senza dati`); return l; };
  return {
    async leva(anno, ora = Date.now()) {
      const e = {}; for (const k of LEVA) { const l = []; for (const [y, m] of [[anno - 1, 12], ...Array.from({ length: 12 }, (_, i) => [anno, i + 1])]) { if (Date.UTC(y, m, 1) > ora) break; const z = await get(`https://data.binance.vision/data/futures/um/monthly/fundingRate/${k}USDT/${k}USDT-fundingRate-${y}-${due(m)}.zip`, true); if (z) for (const r of apriZip(z).split('\n')) { const x = r.split(','); if (/^\d{13}/.test(x[0]) && Number.isFinite(+x[2])) l.push([+x[0], +x[2]]); } } e[k] = l.sort((a, b) => a[0] - b[0]); }
      return e;
    },
    async stablecoin(anno) {
      const cm = JSON.parse(await get(`https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=usdt,usdc&metrics=SplyCur&start_time=${anno - 1}-11-01&end_time=${anno}-12-31&frequency=1d&page_size=10000`)).data, g = {}; for (const x of cm) (g[Date.parse(x.time)] ||= {})[x.asset] = +x.SplyCur;
      return pieno(Object.entries(g).filter(([, x]) => x.usdt && x.usdc).map(([t, x]) => [+t, x.usdt + x.usdc]).sort((a, b) => a[0] - b[0]), 'stablecoin');
    },
    async rendimento(anno) { // Tesoro USA, titolo a dieci anni: la colonna si cerca per nome
      const l = []; for (const y of [anno - 1, anno]) { const r = (await get(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${y}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${y}&page&_format=csv`)).replace(/"/g, '').split('\n').map(x => x.trim().split(',')), k = r[0].findIndex(x => /^10 Yr$/i.test(x)); if (k < 0) throw new Error('rendimento: colonna non trovata'); for (const x of r) if (/^\d\d\//.test(x[0]) && +x[k] > 0) { const [m, d, a] = x[0].split('/'); l.push([Date.UTC(a, m - 1, d), +x[k]]); } }
      return pieno(l.sort((a, b) => a[0] - b[0]), 'rendimento');
    },
    async inflazione(anno) { // variazione in un anno, con l'istante in cui è stata pubblicata
      const r = await chiedi('https://api.bls.gov/publicAPI/v1/timeseries/data/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ seriesid: ['CUUR0000SA0'], startyear: String(anno - 2), endyear: String(anno) }), signal: AbortSignal.timeout(60_000) }); if (!r.ok) throw new Error(`BLS ha risposto ${r.status}`);
      const s = (await r.json()).Results?.series?.[0]?.data; if (!s) throw new Error('inflazione: BLS non ha dato i valori'); const idx = Object.fromEntries(s.filter(x => /^M(0[1-9]|1[0-2])$/.test(x.period)).map(x => [x.year + x.period.slice(1), +x.value])), pagina = testo(await get(`https://www.bls.gov/schedule/${anno}/home.htm`) || ''), l = [];
      for (const x of pagina.matchAll(/(\w+) (\d{1,2}), (\d{4}) 0?8:30 AM Consumer Price Index for (\w+) (\d{4})/g)) { const m = MESI.indexOf(x[1]), M = due(MESI.indexOf(x[4]) + 1), v = idx[x[5] + M], p = idx[x[5] - 1 + M]; if (v && p) l.push([newYork(+x[3], m, +x[2], 8, 30), (v / p - 1) * 100]); }
      return anno >= new Date().getUTCFullYear() ? l : pieno(l, 'inflazione'); // a gennaio il primo dato non è ancora uscito
    },
    async fed(anno) { // istante della decisione: secondo giorno della riunione, ore 14 di New York. La pagina parte dal 2021.
      const p = testo(await get('https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm') || ''), i = p.indexOf(`${anno} FOMC Meetings`); if (i < 0) throw new Error('fed: anno non trovato'); const j = p.slice(i + 20).search(/20\d\d FOMC Meetings/), q = p.slice(i + 18, j < 0 ? undefined : i + 20 + j), l = [];
      const num = s => MESI.findIndex(x => x.startsWith(s.slice(0, 3))); for (const x of q.matchAll(/\b([A-Z][a-z]{2,8})(?:\/([A-Z][a-z]{2,8}))? (\d{1,2})-(\d{1,2})\*?(?! \((?:notation|unscheduled|cancelled))(?=[ *])/g)) { const m = num(x[2] || x[1]); if (m >= 0) l.push(newYork(anno, m, +x[4], 14)); }
      return pieno([...new Set(l)].sort((a, b) => a - b), 'fed');
    },
    async borsa(anno) { return (await candeleBorsa()).filter(x => x[0] >= Date.UTC(anno - 1, 6, 1) && x[0] + 6 * G < Date.UTC(anno + 1, 0, 1)); }, // niente oltre l'anno chiesto
  };
}
module.exports = { crea, newYork, LEVA };
