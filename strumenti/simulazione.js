'use strict';
// Prova accelerata su prezzi storici veri (Binance BTC/EUR, candele da 15 minuti) in finestre di 48 ore.
// Serve a vedere che le strategie si comportano in modo diverso e senza errori: NON prevede guadagni.
// I segnali social e notizie sono INVENTATI (di allora non ne esiste uno storico): i risultati di chi li usa non dicono nulla sul loro valore.
// node strumenti/simulazione.js [scadenza AAAA-MM-GG]
const fs = require('fs'), os = require('os'), path = require('path'), base = path.join(__dirname, '..'); process.env.BOT_BASE = base;
const { Motore } = require('../motore'), Q = 900_000, H = 4 * Q, G = 24 * H;
(async () => {
  const fine = Date.parse((process.argv[2] || '2026-12-27') + 'T09:00:00Z'), inizio = fine - 48 * H;
  const j = u => fetch(u, { signal: AbortSignal.timeout(20_000) }).then(r => { if (!r.ok) throw new Error('risposta ' + r.status); return r.json(); });
  const c = (await j(`https://api.binance.com/api/v3/klines?symbol=BTCEUR&interval=15m&startTime=${inizio - 8 * G + Q}&endTime=${fine + Q}&limit=1000`)).map(k => ({ t: k[0], apre: +k[1], max: +k[2], min: +k[3], chiude: +k[4], volume: +k[5] }));
  const fng = (await j('https://api.alternative.me/fng/?limit=0&format=json')).data.map(x => [x.timestamp * 1000, +x.value]);
  let ora = inizio, px = 0, seme = Math.floor(fine / 1e7) % 2147483646 + 1, a = [0, 0]; const caso = () => (seme = seme * 16807 % 2147483647) / 2147483647 * 2 - 1, i0 = c.findIndex(k => k.t >= inizio); let i = i0;
  const segnale = v => ({ pronto: true, ore: 60, n: 30, n3: 90, normale: 28, tono: v / 10, tono3: v / 10, z: v + caso() * .3, zTono: v, x: 0 });
  const mercato = { get prezzo() { return { ultimo: px, bid: px * .99995, ask: px * 1.00005, t: ora }; }, candele: [], prezzoAl: async () => px };
  const dati = fs.mkdtempSync(path.join(os.tmpdir(), 'sim-')), contesto = () => { const f = fng.find(x => x[0] <= ora); return { social: segnale(a[0]), notizie: segnale(a[1]), impara: [{ segnale: 'social-tono', n: 120, r: .25, adesso: a[0] }], indice: f ? f[1] : null }; };
  const mot = new Motore({ base, dati, impostazioni: { budgetEuro: 500, durataOre: 48, commissionePct: .8, scivolamentoPct: .02 }, mercato, ora: () => ora, contesto });
  px = c[i].apre; mercato.candele = c.slice(0, i); mot.lanciaTutte(48, { budget: 500, perditaMaxPct: 10 });
  for (; i < c.length && ora <= fine + Q; i++) { // dentro ogni candela: apertura, i due estremi, chiusura
    const k = c[i], punti = k.chiude >= k.apre ? [k.apre, k.min, k.max] : [k.apre, k.max, k.min]; mercato.candele = c.slice(Math.max(0, i - 719), i);
    if (i % 4 === 0) a = a.map(v => v * .8 + caso() * 1.1); for (let p = 0; p < 3; p++) { ora = k.t + p * 300_000 + 1000; px = punti[p]; await mot.giro(); }
  }
  const v = mot.vista().sort((x, y) => y.guadagnoPct - x.guadagnoPct), brutti = v.filter(p => p.errore || !['conclusa', 'chiusa per perdita'].includes(p.stato));
  console.log(`${new Date(inizio).toISOString().slice(0, 10)} compra-e-tieni ${v[0].fermoPct.toFixed(1)}% | ` + v.map(p => `${p.nome} v${p.versione} ${p.guadagnoPct.toFixed(1)}% (${p.acquisti})`).join(', ') + ` | errori: ${brutti.length}${brutti.map(p => ' ' + p.nome + ':' + p.errore + '/' + p.stato)}`);
  process.exitCode = brutti.length ? 1 : 0;
})().catch(e => { console.error(e.message); process.exit(1); });
