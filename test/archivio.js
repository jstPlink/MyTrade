'use strict';
// Scaricatore dell'archivio con siti finti: riprende, rispetta i limiti, controlla i file, non salva testi, dichiara i buchi.
const { fs, path, assert, cartella, avvia } = require('./comune'), zlib = require('zlib'), crypto = require('crypto');
const { Archivio, apriZip, COPPIE } = require('../archivio');
function zip(testo) { const d = zlib.deflateRawSync(Buffer.from(testo)), n = Buffer.from('a.csv'), l = Buffer.alloc(30), c = Buffer.alloc(46), e = Buffer.alloc(22); l.writeUInt32LE(0x04034b50); l.writeUInt16LE(8, 8); l.writeUInt16LE(n.length, 26); c.writeUInt32LE(0x02014b50); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt16LE(n.length, 28); e.writeUInt32LE(0x06054b50); e.writeUInt32LE(30 + n.length + d.length, 16); return Buffer.concat([l, n, d, c, n, e]); }
avvia('Archivio', async () => {
  assert.equal(apriZip(zip('ciao')), 'ciao');
  const H = 3600_000, ora = Date.UTC(2021, 0, 20), dati = cartella('arch'), viste = []; let limita = 2, rotto = 1;
  const risp = (corpo, stato = 200, h = {}) => new Response(typeof corpo === 'string' || Buffer.isBuffer(corpo) ? corpo : JSON.stringify(corpo), { status: stato, headers: h });
  const chiedi = async (u, o) => { viste.push(u);
    if (/spot\/daily/.test(u)) { if (/CHECKSUM/.test(u)) return risp(crypto.createHash('sha256').update(giorno(u)).digest('hex') + '  a.zip'); return risp(giorno(u)); }
    if (/fundingRate/.test(u)) return risp(zip(`calc_time,h,r\n${Date.UTC(2020, 5, 1)},8,0.0001`)); if (/coinmetrics/.test(u)) return risp({ data: ['usdt', 'usdc'].map(asset => ({ asset, time: '2020-06-01T00:00:00Z', SplyCur: '5' })) }); if (/treasury/.test(u)) return risp('Date,"5 Yr","10 Yr"\n01/03/2020,1,1.8\n'); if (/api.bls/.test(u)) return risp({ Results: { series: [{ data: [{ year: '2020', period: 'M06', value: '102' }, { year: '2019', period: 'M06', value: '100' }, { year: '2018', period: 'M06', value: '100' }] }] } }); if (/bls.gov/.test(u)) return risp('<b>July 14, 2020 08:30 AM</b> Consumer Price Index for June 2020'); if (/federalreserve/.test(u)) return risp('<h4>2021 FOMC Meetings</h4> January 26-27 Statement April/May 30-1 <h4>2020 FOMC Meetings</h4> March 17-18*');
    if (/klines/.test(u)) { const [, c, y, m] = u.match(/klines\/(\w+)\/1h\/\w+-1h-(\d+)-(\d+)/); if (c === 'SOLUSDT') return risp('', 404); const t = Date.UTC(+y, m - 1, 1), n = (Date.UTC(+y, +m, 1) - t) / H, z = zip(Array.from({ length: n }, (_, i) => i === 5 ? '' : `${t + i * H},1,2,0.5,1.5,10,x`).filter(Boolean).join('\n'));
      if (!/CHECKSUM/.test(u)) return risp(z); return risp((c === 'ADAUSDT' && rotto-- > 0 ? 'sbagliato' : crypto.createHash('sha256').update(z).digest('hex')) + '  a.zip'); }
    if (/gdelt/.test(u)) { if (limita-- > 0) return risp('troppo', 429); const m = +u.match(/(\d\d)00\.gal/)[1]; if (m === 5) return risp('', 404); return risp(zlib.gzipSync([{ title: 'Bitcoin crash SEGRETO', lang: 'en' }, { title: 'Bitcoin crash SEGRETO', lang: 'en' }, { title: 'Weather', lang: 'en' }, { title: 'Bitcoin rally ' + u, lang: 'zh' }].map(x => JSON.stringify(x)).join('\n'))); }
    if (/hn\./.test(u)) return risp({ nbHits: 1, hits: [{ objectID: '1', title: 'Bitcoin crash SEGRETO', created_at_i: Date.UTC(2020, 0, 5) / 1000 }] });
    if (/fng/.test(u)) return risp({ data: [{ timestamp: String(Date.UTC(2020, 0, 1) / 1000), value: '37' }, { timestamp: String(Date.UTC(2019, 0, 1) / 1000), value: '10' }] });
    return risp('KEY,TIME_PERIOD,OBS_VALUE\nx,2020-01-02,1.12\n'); };
  const giorno = u => { const t = Date.parse(u.match(/(\d{4}-\d\d-\d\d)\.zip/)[1]); return zip(Array.from({ length: 24 }, (_, i) => `${t + i * H},1,2,0.5,1.5,10,x`).join('\n')); };
  const a = new Archivio({ dati, ora: () => ora, chiedi, pausa: { binance: 0, gdelt: 0, hn: 0, fng: 0, bce: 0, esterni: 0 }, candeleBorsa: async () => [[Date.UTC(2020, 5, 1), 3000], [Date.UTC(2021, 0, 25), 9]] });
  await a.parti(); assert.equal(viste.length, 0, 'spento non scarica');
  const vero = global.setTimeout; global.setTimeout = (f, ms, ...x) => vero(f, Math.min(ms, 1), ...x); // le attese lunghe passano subito
  try { a.accendi(); while (a.gira) await new Promise(r => vero(r, 5)); } finally { global.setTimeout = vero; }
  const v = a.vista(); assert.equal(v.fatti, v.totale); assert.deepEqual(v.errori, {}); assert.equal(rotto <= 0, true); assert(!a.lavori().some(l => l.anno > 2021)); assert.equal(new Set(a.lavori().map(l => l.id)).size, v.totale);
  assert.equal(v.anni[2020].prezzi.BTC.buchi, 12, 'un buco al mese dichiarato'); assert.equal(v.anni[2020].prezzi.SOL.ore, 0); assert.equal(v.anni[2020].indiceGiorni, 1); assert.equal(v.anni[2020].notizieOre, 366 * 24); { const g = JSON.parse(fs.readFileSync(path.join(a.dir, '2020/gdelt-0101.json'))).ore, o = Object.values(g); assert.equal(o.reduce((s, x) => s + x[0], 0), 1, 'lo stesso titolo conta una volta, le altre lingue no'); assert.equal(o[0][1], 16); assert(o.some(x => x[2] < 0)); }
  const testi = fs.readdirSync(a.dir, { recursive: true }).filter(f => f.endsWith('.json')).map(f => fs.readFileSync(path.join(a.dir, f), 'utf8')).join(); assert(!/SEGRETO/.test(testi), 'nessun testo salvato');
  { const el = (y, x) => JSON.parse(fs.readFileSync(path.join(a.dir, `${y}/el-${x}.json`))).dati; assert.deepEqual(el(2020, 'inflazione'), [[Date.UTC(2020, 6, 14, 12, 30), 2.0000000000000018]]); assert.deepEqual(el(2021, 'fed'), [Date.UTC(2021, 0, 27, 19), Date.UTC(2021, 4, 1, 18)]); assert.equal(el(2020, 'borsa').length, 1); assert.equal(el(2020, 'leva').BTC.length, 13);
    const gen = JSON.parse(fs.readFileSync(path.join(a.dir, '2021/prezzi-BTC-01.json'))).candele; assert.equal(gen.length, 18 * 24, 'il mese in corso si compone coi giorni finiti da almeno sei ore'); }
  for (const f of fs.readdirSync(path.join(a.dir, '2021'))) fs.utimesSync(path.join(a.dir, '2021', f), ora / 1000, ora / 1000);
  const n = viste.length; await a.parti(); assert.equal(viste.length, n, 'quello che c’è non si riscarica'); fs.rmSync(path.join(a.dir, '2020/prezzi-BTC-01.json')); await a.parti(); assert.equal(viste.length, n + 2); assert(Object.keys(COPPIE).length === 11);
  const tutti = new Archivio({ dati, ora: () => Date.UTC(2026, 11, 28) }).lavori(), primoChiuso = tutti.findIndex(l => l.anno > 2023); assert(tutti.slice(primoChiuso).every(l => l.anno > 2023), 'prima gli anni di allenamento');
});
