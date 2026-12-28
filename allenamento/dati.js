'use strict';
// Lettura dei dati storici per l'allenamento. Due serrature: non si apre mai un anno oltre quello del passo in corso, e mai il 2024 o dopo.
const fs = require('fs'), path = require('path');
const H = 3600_000, G = 24 * H, ULTIMO = 2023, MERCATI = ['BTC', 'ETH', 'SOL', 'XRP', 'ADA', 'LTC', 'LINK', 'DOGE', 'ZEC', 'NEAR'];
const NOMI = { BTC: 'Bitcoin', ETH: 'Ethereum', SOL: 'Solana', XRP: 'XRP', ADA: 'Cardano', LTC: 'Litecoin', LINK: 'Chainlink', DOGE: 'Dogecoin', ZEC: 'Zcash', NEAR: 'Near' };
const due = n => String(n).padStart(2, '0'), media = v => v.reduce((s, x) => s + x, 0) / v.length, sd = v => { const m = media(v); return Math.sqrt(media(v.map(x => (x - m) ** 2))); };

function controlla(anno, permesso) { if (!(anno <= permesso)) throw new Error(`Il ${anno} è chiuso: in questo passo si può leggere solo fino al ${permesso}.`); if (anno > ULTIMO) throw new Error(`Il ${anno} è chiuso: dal ${ULTIMO + 1} serve il via di Plinio.`); }

// Test incrociati ed esperimenti studiano solo anni che le generazioni hanno già corso: il risultato del passo dev'esserci.
function giaCorso(casa, anno) { controlla(anno, ULTIMO); if (!fs.existsSync(path.join(casa, 'risultati', `passo-${anno - 2019}.json`))) throw new Error(`Il ${anno} è chiuso: prima deve correre con l'allenamento.`); }

// Misure su candele già chiuse. Ogni serie nella posizione i usa solo le candele da 0 a i.
class Serie {
  constructor(id, candele) { this.id = id; this.t = candele.map(k => k[0]); ['o', 'h', 'l', 'c', 'v'].forEach((n, j) => { this[n] = Float64Array.from(candele, k => k[j + 1]); }); this.memo = new Map(); this.posto = new Map(this.t.map((t, i) => [t, i])); }
  crea(k, f) { let s = this.memo.get(k); if (!s) this.memo.set(k, s = f()); return s; }
  ema(n) { return this.crea('ema' + n, () => { const k = 2 / (n + 1), r = new Float64Array(this.c.length); let e = this.c[0]; for (let i = 0; i < r.length; i++) r[i] = e += k * (this.c[i] - e); return r; }); }
  sma(n) { return this.crea('sma' + n, () => { const r = new Float64Array(this.c.length).fill(NaN); let s = 0; for (let i = 0; i < r.length; i++) { s += this.c[i]; if (i >= n) s -= this.c[i - n]; if (i >= n - 1) r[i] = s / n; } return r; }); }
  dev(n) { return this.crea('dev' + n, () => { const r = new Float64Array(this.c.length).fill(NaN), m = this.sma(n); for (let i = n - 1; i < r.length; i++) { let s = 0; for (let j = i - n + 1; j <= i; j++) s += (this.c[j] - m[i]) ** 2; r[i] = Math.sqrt(s / n); } return r; }); }
  rsi(n = 14) { return this.crea('rsi' + n, () => { const r = new Float64Array(this.c.length).fill(NaN); let su = 0, giu = 0; for (let i = 1; i < r.length; i++) { const d = this.c[i] - this.c[i - 1], a = Math.max(d, 0), b = Math.max(-d, 0); if (i <= n) { su += a / n; giu += b / n; } else { su = (su * (n - 1) + a) / n; giu = (giu * (n - 1) + b) / n; } if (i >= n) r[i] = su + giu ? 100 * su / (su + giu) : 50; } return r; }); }
  estremo(n, alto) { return this.crea((alto ? 'max' : 'min') + n, () => { const v = alto ? this.h : this.l, r = new Float64Array(v.length).fill(NaN); for (let i = n - 1; i < v.length; i++) { let x = v[i]; for (let j = i - n + 1; j < i; j++) x = alto ? Math.max(x, v[j]) : Math.min(x, v[j]); r[i] = x; } return r; }); }
  vwap(n) { return this.crea('vwap' + n, () => { const r = new Float64Array(this.c.length).fill(NaN); let a = 0, b = 0; const p = i => (this.h[i] + this.l[i] + this.c[i]) / 3 * this.v[i]; for (let i = 0; i < r.length; i++) { a += p(i); b += this.v[i]; if (i >= n) { a -= p(i - n); b -= this.v[i - n]; } if (i >= n - 1) r[i] = b > 0 ? a / b : this.c[i]; } return r; }); }
  volNormale(n) { return this.crea('vol' + n, () => { const r = new Float64Array(this.c.length).fill(NaN); for (let i = n; i < r.length; i++) r[i] = Array.from(this.v.subarray(i - n, i)).sort((a, b) => a - b)[n >> 1]; return r; }); } // mediana delle n ore PRIMA
  ampiezza(n) { return this.crea('amp' + n, () => { const r = new Float64Array(this.c.length).fill(NaN); let s = 0; for (let i = 0; i < r.length; i++) { s += this.h[i] / this.l[i] - 1; if (i >= n) s -= this.h[i - n] / this.l[i - n] - 1; if (i >= n - 1) r[i] = s / n; } return r; }); }
}

const leggi = (dir, anno, nome) => { try { return JSON.parse(fs.readFileSync(path.join(dir, String(anno), nome), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

// Cambio dollari-euro dell'ora: EURUSDT di Binance; prima che esistesse, l'ultimo cambio BCE di un giorno già finito.
function cambio(dir, anni) {
  const ore = new Map(), bce = []; for (const y of anni) { for (let m = 1; m <= 12; m++) { const d = leggi(dir, y, `prezzi-EUR-${due(m)}.json`); if (d && d.candele) for (const k of d.candele) ore.set(k[0], [k[1], k[4]]); } const b = leggi(dir, y, 'cambio-bce.json'); if (b) bce.push(...b.giorni); }
  const memo = new Map(); return t => { let x = ore.get(t); if (x) return x; if (memo.has(t)) return memo.get(t); for (let k = 1; k <= 72 && !x; k++) { const p = ore.get(t - k * H); if (p) x = [p[1], p[1]]; } if (!x) { let u = null; for (const [g, v] of bce) if (g + G <= t) u = v; x = u ? [u, u] : null; } memo.set(t, x); return x; };
}

// Segnali dalle notizie per ogni ora t: usano solo ore finite da almeno un'ora, come farebbe un'app che le legge dal vivo.
function notizie(dir, anni, btc, da, a) {
  const o = new Map(); for (const y of anni) for (let t = Date.UTC(y, 0, 1); t < Date.UTC(y + 1, 0, 1); t += G) { const g = new Date(t), d = leggi(dir, y, `gdelt-${due(g.getUTCMonth() + 1)}${due(g.getUTCDate())}.json`); if (d) for (const [t, x] of Object.entries(d.ore)) o.set(+t, x); }
  const r = new Map(), NO = { pronto: false }; let ultimoImpara = null;
  const vol = t => { const x = o.get(t); return x ? Math.log1p(x[1] ? x[0] / x[1] * 10_000 : x[0]) : null; }, ton = t => { const x = o.get(t); return x && x[0] >= 1 && Number.isFinite(x[2]) ? x[2] : null; };
  for (let t = da; t < a; t += H) {
    const u = t - 2 * H, pv = [], pt = []; for (let k = 1; k <= 72; k++) { const v = vol(u - k * H), w = ton(u - k * H); if (v !== null) pv.push(v); if (w !== null) pt.push(w); }
    const v = vol(u); if (v === null || pv.length < 48) { r.set(t, { notizie: NO, impara: [] }); continue; }
    let n3 = 0, s = 0; for (let k = 0; k < 3; k++) { const x = o.get(u - k * H); if (x) { n3 += x[0]; s += x[0] * (x[2] || 0); } }
    const z = (v - media(pv)) / Math.max(sd(pv), .2), zTono = n3 >= 6 && pt.length >= 24 ? (s / n3 - media(pt)) / Math.max(sd(pt), .05) : null;
    // Legame tra segnale e prezzo dell'ora DOPO, negli ultimi 14 giorni già finiti.
    const impara = [['notizie-volume', vol, v], ['notizie-tono', ton, ton(u)]].map(([segnale, f, adesso]) => {
      const A = [], B = []; for (let k = 2; k <= 337; k++) { const h = u - k * H, x = f(h), i = btc.posto.get(h + H); if (x !== null && i > 0 && btc.t[i - 1] === h) { A.push(x); B.push(btc.c[i] / btc.c[i - 1] - 1); } }
      if (A.length < 100) return { segnale, n: A.length, r: null, adesso: null }; const ma = media(A), mb = media(B), sa = sd(A), sb = sd(B); let c = 0; for (let i = 0; i < A.length; i++) c += (A[i] - ma) * (B[i] - mb); return { segnale, n: A.length, r: sa && sb ? c / A.length / sa / sb : 0, adesso: adesso === null || !sa ? null : (adesso - ma) / sa };
    });
    r.set(t, { notizie: { pronto: true, n: o.get(u)[0], n3, z, zTono }, impara });
  }
  return r;
}

// Tutto ciò che serve per simulare un anno: 60 giorni di rincorsa dall'anno prima, poi l'anno. permesso: ultimo anno leggibile in questo passo.
function apri(dir, anno, permesso, soloMercati = MERCATI) {
  controlla(anno, permesso); const anni = [anno - 1, anno], inizio = Date.UTC(anno, 0, 1), fine = Date.UTC(anno + 1, 0, 1), da = inizio - 60 * G, eur = cambio(dir, anni), mercati = {}, copertura = {};
  for (const id of soloMercati) {
    const c = []; for (const y of anni) for (let m = 1; m <= 12; m++) { if (Date.UTC(y, m, 1) <= da) continue; const d = leggi(dir, y, `prezzi-${id}-${due(m)}.json`); if (!d) { if (y >= 2020 || m > 10) throw new Error(`Mancano i prezzi di ${id} di ${due(m)}/${y}: lo scaricamento non è finito.`); continue; }
      for (const [t, a, h, l, z, v] of d.candele || []) { if (t < da || t >= fine || !(v > 0)) continue; const f = eur(t); if (!f) continue; const o = a / f[0], x = z / f[1], k = 2 / (f[0] + f[1]); c.push([t, o, Math.max(h * k, o, x), Math.min(l * k, o, x), x, v]); } }
    if (c.length) { mercati[id] = new Serie(id, c); const nell = c.filter(k => k[0] >= inizio); copertura[id] = { ore: nell.length, da: nell.length ? nell[0][0] : null }; }
  }
  const indice = new Map(); for (const y of anni) { const d = leggi(dir, y, 'fng.json'); if (d) for (const [g, v] of d.giorni) indice.set(g, v); }
  const btc = mercati.BTC, seg = btc ? notizie(dir, anni, btc, inizio, fine) : new Map();
  const segnali = t => { const g = Math.floor((t - H) / G) * G, s = seg.get(t) || { notizie: { pronto: false }, impara: [] }; return { ...s, indice: indice.get(g) ?? indice.get(g - G) ?? null }; }; // l'indice del giorno vale dall'una di notte
  const memo = new Map(); return { anno, inizio, fine, mercati, eurusd: eur, copertura, segnali: t => { let s = memo.get(t); if (!s) memo.set(t, s = segnali(t)); return s; }, oreNotizie: [...seg.values()].filter(s => s.notizie.pronto).length };
}
module.exports = { apri, Serie, MERCATI, NOMI, ULTIMO, H, G, media, sd, controlla, giaCorso };
