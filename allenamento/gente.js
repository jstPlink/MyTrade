'use strict';
// La voce della gente per l'allenamento: Reddit (per ora), Twitter (solo il giorno, senza ora) e Hacker News, dai conteggi in dati/allenamento/social. Mai autori né testi.
// Regole fissate il 28/12/2026, prima di vedere qualunque effetto sul 2020:
//  - un'ora di Reddit o Hacker News si usa solo quando è finita da almeno un'ora; un giorno di tweet solo dall'una di notte del giorno dopo;
//  - ogni fonte si confronta con la propria normalità dei 30 giorni prima. Di Twitter si usa solo il tono: la quantità dipende da come fu raccolto l'archivio;
//  - "fiducia" è la media degli scostamenti di tono delle fonti disponibili, "folla" lo scostamento della quantità di Reddit nelle ultime 24 ore.
const fs = require('fs'), path = require('path'), { H, G, media, sd, controlla } = require('./dati');
const leggi = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
const RIFERIMENTO = 30, MIN_GIORNI = 14, MIN_TESTI = 20;

// Serie orarie con somme progressive: n = quanti testi, s = somma dei toni.
class Conteggi {
  constructor(da, a) { this.da = da; this.ore = Math.round((a - da) / H); this.k = {}; this.visti = new Float64Array(this.ore); }
  metti(t, k, n, s) { const i = Math.floor((t - this.da) / H); if (i < 0 || i >= this.ore) return; const x = this.k[k] ||= { n: new Float64Array(this.ore), s: new Float64Array(this.ore) }; x.n[i] += n; x.s[i] += s; }
  chiudi() { for (const x of Object.values(this.k)) for (const c of ['n', 's']) { const p = new Float64Array(this.ore + 1); for (let i = 0; i < this.ore; i++) p[i + 1] = p[i] + x[c][i]; x['p' + c] = p; } const p = new Float64Array(this.ore + 1); for (let i = 0; i < this.ore; i++) p[i + 1] = p[i] + (this.visti[i] > 0 ? 1 : 0); this.pv = p; return this; }
  // Le "ore" ore che finiscono all'indice i escluso.
  tratto(k, i, ore) { const x = this.k[k], j = i - ore; return !x || j < 0 || i > this.ore ? null : { n: x.pn[i] - x.pn[j], s: x.ps[i] - x.ps[j], coperte: this.pv[i] - this.pv[j] }; }
}
function reddit(casa, anni, da, a) {
  const r = new Conteggi(da, a); for (const y of anni) { const d = path.join(casa, 'reddit', String(y)); if (!fs.existsSync(d)) continue; for (const f of fs.readdirSync(d)) { if (!f.endsWith('.json')) continue; const j = leggi(path.join(d, f)); for (const [h, o] of Object.entries(j.ore)) for (const [k, b] of Object.entries(o)) r.metti(h * 1000, k, b[0], b[1]); for (const [h, n] of Object.entries(j.tutto)) { const i = Math.floor((h * 1000 - da) / H); if (i >= 0 && i < r.ore) r.visti[i] += n; } } } return r.chiudi();
}
const perGiorno = (da, a) => { const c = new Map(); return { metti(t, k, n, s) { const g = Math.floor(t / G) * G; if (g < da || g >= a) return; const x = c.get(g) || {}; const b = x[k] ||= [0, 0]; b[0] += n; b[1] += s; c.set(g, x); }, dai: (g, k) => (c.get(g) || {})[k] || null, giorni: c }; };
function tweet(casa, anni, da, a) { const r = perGiorno(da, a); for (const y of anni) for (const tipo of ['giorno', 'ora']) { const j = leggi(path.join(casa, `tweet-${tipo}-${y}.json`)); if (j) for (const [h, o] of Object.entries(j.ore)) for (const [k, b] of Object.entries(o)) r.metti(h * 1000, k, b[0], b[1]); } return r; }
function hacker(storico, anni, da, a) { const r = perGiorno(da, a); for (const y of anni) for (let m = 1; m <= 12; m++) { const j = leggi(path.join(storico, String(y), `hn-${String(m).padStart(2, '0')}.json`)); if (j) for (const [t, v] of j.storie) r.metti(t, 'cripto', 1, v); } return r; }

// Spostamento delle date in cerchio: un numero vale per tutto l'anno; un elenco [{ da, a, k }] (giorni) gira dentro ogni periodo, così i mesi senza dati restano senza dati.
const girato = (g, k, giorni) => { if (typeof k === 'number') return (g + k) % giorni; const b = k.find(x => g >= x.da && g < x.a); return b ? b.da + (g - b.da + b.k) % (b.a - b.da) : g; };
const scarto = (x, v, minimo) => v.length < MIN_GIORNI ? null : (x - media(v)) / Math.max(sd(v), minimo);
// spostato: per la prova contro il caso il segnale si fa scorrere in cerchio dentro l'anno di tanti giorni.
function apri(casa, storico, anno, permesso, { spostato = 0, fonti = ['reddit', 'twitter', 'hn'] } = {}) {
  controlla(anno, permesso); const inizio = Date.UTC(anno, 0, 1), fine = Date.UTC(anno + 1, 0, 1), da = inizio - 45 * G, anni = [anno - 1, anno];
  const R = reddit(casa, anni, da, fine), T = tweet(casa, anni, da, fine), N = hacker(storico, anni, da, fine), memo = new Map(), giorno = (S, k, g, min) => { const b = S.dai(g, k); return b && b[0] >= min ? b[1] / b[0] : null; };
  const diGiorno = (S, t, k, min) => { const g = Math.floor((t - H) / G) * G - G, x = giorno(S, k, g, min), v = []; for (let j = 1; j <= RIFERIMENTO; j++) { const y = giorno(S, k, g - j * G, min); if (y !== null) v.push(y); } return x === null ? null : scarto(x, v, .01); };
  function vero(t, id) {
    const i = Math.round((t - H - da) / H), x = (k, j) => { const r = R.tratto(k, j, 24); return r && r.coperte >= 20 ? r : null; };
    let k = id, v = [], w = [], u = null; for (const prova of [id, 'cripto']) { k = prova; u = x(k, i); v = []; w = []; if (!u || u.n < MIN_TESTI) continue; for (let j = 1; j <= RIFERIMENTO; j++) { const y = x(k, i - 24 * j); if (y && y.n >= MIN_TESTI) { v.push(y.s / y.n); w.push(Math.log1p(y.n)); } } if (v.length >= MIN_GIORNI) break; }
    const tonoR = u && u.n >= MIN_TESTI ? scarto(u.s / u.n, v, .005) : null, folla = u && u.n >= MIN_TESTI ? scarto(Math.log1p(u.n), w, .1) : null;
    let tw = null; for (const q of [id, 'cripto']) if (tw === null) tw = diGiorno(T, t, q, 15); const hn = diGiorno(N, t, 'cripto', 5), usate = [fonti.includes('reddit') ? tonoR : null, fonti.includes('twitter') ? tw : null, fonti.includes('hn') ? hn : null].filter(z => z !== null);
    // Per Voce, Folla e Controcorrente: le stesse misure di social.js dal vivo (ultima ora e ultime 3 ore contro le 72 prima), su tutto ciò che parla di cripto.
    const c = []; for (let j = 0; j < 72; j++) { const y = R.tratto('cripto', i - j, 1); c.push(y && y.coperte ? y : null); } const prima = c.slice(1).filter(Boolean); let vivo = { pronto: false, motivo: 'Mancano i social.' };
    if (c[0] && prima.length >= 24) { const p3 = c.slice(0, 3).filter(Boolean), n3 = p3.reduce((s, y) => s + y.n, 0), tn = prima.filter(y => y.n >= 3).map(y => y.s / y.n), lv = prima.map(y => Math.log1p(y.n)); vivo = { pronto: true, n: c[0].n, n3, z: (Math.log1p(c[0].n) - media(lv)) / Math.max(sd(lv), .2), zTono: n3 && tn.length >= 5 ? (p3.reduce((s, y) => s + y.s, 0) / n3 - media(tn)) / Math.max(sd(tn), .05) : null }; }
    return { fiducia: usate.length ? media(usate) : null, folla, reddit: tonoR, twitter: tw, hn, n: u ? u.n : 0, di: k, vivo };
  }
  const giorni = Math.round((fine - inizio) / G), gira = t => { if (!spostato) return t; const g = Math.floor((t - inizio) / G); return inizio + girato(g, spostato, giorni) * G + (t - inizio) % G; };
  return { segnale(t, id) { const q = gira(t), k = q + id; let s = memo.get(k); if (!s) memo.set(k, s = vero(q, id)); return s; }, sposta(n) { spostato = n; }, R, T, N };
}
module.exports = { apri, Conteggi, girato };
