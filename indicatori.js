'use strict';
// Medie e misure usate dalle strategie.
const chiusure = c => c.map(x => x.chiude);
function ema(v, n) { const k = 2 / (n + 1); let e = v[0]; for (let i = 1; i < v.length; i++) e += k * (v[i] - e); return e; }
function rsi(v, n = 14) { // metodo di Wilder
  let su = 0, giu = 0;
  for (let i = 1; i <= n; i++) { const d = v[i] - v[i - 1]; if (d > 0) su += d; else giu -= d; }
  su /= n; giu /= n;
  for (let i = n + 1; i < v.length; i++) { const d = v[i] - v[i - 1]; su = (su * (n - 1) + Math.max(d, 0)) / n; giu = (giu * (n - 1) + Math.max(-d, 0)) / n; }
  return su + giu === 0 ? 50 : 100 * su / (su + giu);
}
const euro = x => x.toLocaleString('it-IT', { maximumFractionDigits: x >= 1000 ? 0 : x >= 10 ? 2 : 4 }) + ' €'; // prezzi grandi e piccoli
const pct = x => (x * 100).toFixed(1).replace('.', ',') + '%';
// Aggiunte per le strategie v2 e successive (quelle sopra non vanno cambiate: le usano le prove vecchie).
const media = v => v.reduce((s, x) => s + x, 0) / v.length;
const sma = (v, n) => media(v.slice(-n));
const dev = v => { const m = media(v); return Math.sqrt(media(v.map(x => (x - m) ** 2))); };
const mediana = v => { const s = v.slice().sort((a, b) => a - b); return s[s.length >> 1]; };
const var_ = (c, n) => c[c.length - 1].chiude / c[c.length - 1 - n].chiude - 1; // variazione nelle ultime n candele da 15 minuti
const netto = m => m.btc > 0 ? m.bid / m.pareggio - 1 : 0; // guadagno se vendessi ora, costi compresi
const orarie = c => { const o = []; for (const k of c) { const t = Math.floor(k.t / 3600_000) * 3600_000, u = o[o.length - 1]; if (u && u.t === t) { u.max = Math.max(u.max, k.max); u.min = Math.min(u.min, k.min); u.chiude = k.chiude; u.volume += k.volume; u.pezzi++; } else o.push({ ...k, t, pezzi: 1 }); } return o.filter(x => x.pezzi === 4); };
const aspetta = motivo => ({ azione: 'aspetta', motivo });
const compra = (euro, motivo, dopo) => ({ azione: 'compra', euro, motivo, dopo });
const vendi = (m, motivo, dopo) => ({ azione: 'vendi', btc: m.btc, motivo, dopo });
module.exports = { chiusure, ema, rsi, pct, euro, media, sma, dev, mediana, var_, netto, orarie, aspetta, compra, vendi };
