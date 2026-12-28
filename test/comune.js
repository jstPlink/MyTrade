'use strict';
// Attrezzi dei test: mercato inventato, orologio finto, servizi finti. Nessun test usa la rete vera.
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), assert = require('assert');
const base = path.join(__dirname, '..'); process.env.BOT_BASE = base;
const { Motore } = require('../motore');
const imp = { budgetEuro: 500, durataOre: 48, commissionePct: 0.8, scivolamentoPct: 0.02, commissioneAzioniPct: 0.25 }, Q = 900_000, H = 4 * Q, T0 = Math.floor(1.8e12 / H) * H;
const cartella = n => fs.mkdtempSync(path.join(os.tmpdir(), 'mt-' + n + '-'));

// Le candele di un quarto d'ora già chiuso non cambiano: si calcolano una volta sola, così i test sono veloci.
function mondo(andamento, extra = {}) {
  let ora = T0, cq = -1, cc; const px = t => andamento((t - T0) / H), memo = new Map(), vol = extra.volume || (() => 1);
  const candela = t => { let c = memo.get(t); if (!c) { const a = px(t), b = px(t + Q), m = px(t + Q / 2); memo.set(t, c = { t, apre: a, chiude: b, max: Math.max(a, b, m), min: Math.min(a, b, m), volume: vol((t - T0) / H) }); } return c; };
  const m = { get prezzo() { const p = px(ora); return m.giu ? null : { ultimo: p, bid: p - 0.5, ask: p + 0.5, t: ora }; },
    get candele() { const f = Math.floor(ora / Q) * Q; if (f !== cq) { cq = f; cc = []; for (let t = f - 700 * Q; t < f; t += Q) cc.push(candela(t)); } return cc; }, prezzoAl: async t => px(t) };
  const dati = cartella('d'), AZIONI = ['NVDA', 'SPY'], mercati = extra.mercati && Object.fromEntries(extra.mercati.map(id => [id, id === 'BTC' ? m : { nome: id, tipo: AZIONI.includes(id) ? 'azione' : 'cripto', fermo: false, get prezzo() { const p = m.prezzo; return p && { ...p, bid: p.ultimo * .9999, ask: p.ultimo * 1.0001, largo: this.fermo }; }, get candele() { return m.candele; }, prezzoAl: m.prezzoAl }]));
  return { m, mercati, dati, px, crea: () => new Motore({ base, dati, impostazioni: imp, mercato: m, mercati, ora: () => ora, contesto: extra.contesto && (() => extra.contesto((ora - T0) / H)), consulente: extra.consulente }), avanza: ms => { ora += ms; }, get ora() { return ora; } };
}
async function corri(w, mot, ore, passo = 60_000) { for (let i = 0; i < ore * H / passo; i++) { w.avanza(passo); await mot.giro(); } }
function quadra(p) { // rifà i conti dalle sole operazioni
  let e = p.budget, b = 0;
  for (const o of p.operazioni) { if (o.tipo === 'compra') { e -= o.euro; b += o.btc; } else { e += o.euro; b -= o.btc; } assert(e > -1e-6 && b > -1e-9, 'saldo negativo'); }
  assert(Math.abs(e - p.euro) < 1e-6 && Math.abs(b - p.btc) < 1e-9, 'i saldi non quadrano');
  if (!['in corso', 'in attesa'].includes(p.stato)) { assert.equal(p.btc, 0); const g = p.operazioni.reduce((s, o) => s + (o.guadagno || 0), 0); assert(Math.abs(p.budget + g - p.euro) < 1e-6, 'guadagni non quadrano'); }
}
// Servizio finto su questo computer. risposta(req, corpo) → { stato, corpo, attesa, testate }
async function finto(risposta) {
  const visti = [], srv = http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', async () => { visti.push({ url: req.url, metodo: req.method, h: req.headers, corpo: b }); const r = await risposta(req, b, visti.length); if (r.attesa) await new Promise(k => setTimeout(k, r.attesa)); res.writeHead(r.stato || 200, { 'content-type': 'application/json', ...r.testate }); res.end(typeof r.corpo === 'string' ? r.corpo : JSON.stringify(r.corpo ?? {})); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return { visti, url: 'http://127.0.0.1:' + srv.address().port, chiudi: () => { srv.closeAllConnections(); srv.close(); } };
}
const avvia = (nome, f) => f().then(() => console.log(nome + ': tutto a posto.')).catch(e => { console.error(nome, e); process.exit(1); });
module.exports = { fs, path, assert, base, imp, Q, H, T0, cartella, mondo, corri, quadra, finto, avvia };
