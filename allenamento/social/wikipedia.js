'use strict';
// Quante persone aprono la voce di Wikipedia in inglese di ogni mercato, giorno per giorno (dati pubblici CC0, dal 2015, senza chiave). Solo un numero al giorno. Uso: node wikipedia.js <cartella>
const fs = require('fs'), path = require('path'), G = 86400_000;
const VOCI = { BTC: 'Bitcoin', ETH: 'Ethereum', SOL: 'Solana_(blockchain_platform)', XRP: 'Ripple_(payment_protocol)', ADA: 'Cardano_(blockchain_platform)', LTC: 'Litecoin', LINK: 'Chainlink_(blockchain_oracle)', DOGE: 'Dogecoin', ZEC: 'Zcash', NEAR: 'Near_Protocol', cripto: 'Cryptocurrency', NVDA: 'Nvidia', AAPL: 'Apple_Inc.', GOOGL: 'Google', AMZN: 'Amazon_(company)', META: 'Meta_Platforms', TSLA: 'Tesla,_Inc.', MSTR: 'MicroStrategy', SPY: 'S%26P_500', QQQ: 'Nasdaq-100', GLD: 'Gold_as_an_investment', borsa: 'Stock_market' };
(async () => {
  const dir = path.join(process.argv[2], 'wikipedia'), ieri = new Date(Date.now() - 2 * G); fs.mkdirSync(dir, { recursive: true }); const s = d => d.toISOString().slice(0, 10).replace(/-/g, '') + '00', out = {};
  for (const [id, v] of Object.entries(VOCI)) {
    const chiedi = () => fetch(`https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${v}/daily/2019110100/${s(ieri)}`, { headers: { 'user-agent': 'historical-pageviews-script/1.0 (personal research)' }, signal: AbortSignal.timeout(60_000) }); let r = await chiedi(); for (let k = 0; r.status === 429 && k < 4; k++) { await new Promise(ok => setTimeout(ok, Math.max(+r.headers.get('retry-after') || 0, 30 * (k + 1)) * 1000)); r = await chiedi(); }
    if (r.status === 404) { console.log(id, 'nessun dato'); continue; } if (!r.ok) throw new Error(id + ' ' + r.status); const j = await r.json();
    for (const x of j.items) { const t = Date.UTC(+x.timestamp.slice(0, 4), +x.timestamp.slice(4, 6) - 1, +x.timestamp.slice(6, 8)), y = new Date(t).getUTCFullYear(); ((out[y] ||= {})[id] ||= []).push([t, x.views]); }
    console.log(id, j.items.length, j.items[0].timestamp.slice(0, 8)); await new Promise(ok => setTimeout(ok, 3000));
  }
  for (const [y, d] of Object.entries(out)) fs.writeFileSync(path.join(dir, y + '.json'), JSON.stringify(d));
})().catch(e => { console.error(e.message); process.exit(1); });
