'use strict';
// Storico lungo: prezzi giornalieri BTC/EUR da Binance (dati pubblici, dal 2020) e analisi su
//  - quanto durano le fasi dell'indice paura/avidità;
//  - cosa è successo a Bitcoin attorno a Natale e Capodanno, anno per anno.
// Sono statistiche sul passato con pochi campioni: servono a farsi un'idea, non a prevedere.
const fs = require('fs');
const path = require('path');

const G = 86400_000;
const zona = v => v <= 25 ? 'paura estrema' : v <= 45 ? 'paura' : v < 55 ? 'neutrale' : v < 75 ? 'avidità' : 'euforia';
const mediana = xs => { if (!xs.length) return null; const s = xs.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const media = xs => xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null;

async function scaricaGiornaliero(dati, ora = Date.now()) {
  const file = path.join(dati, 'storico-btceur.json');
  let c = []; try { c = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* prima volta */ }
  const ultima = c.length ? c[c.length - 1][0] : 0;
  if (c.length && fs.existsSync(file) && ora - fs.statSync(file).mtimeMs < 6 * 3600_000) return c;
  let da = c.length ? ultima + G : Date.UTC(2020, 0, 1);
  while (da < ora) {
    const r = await fetch(`https://api.binance.com/api/v3/klines?symbol=BTCEUR&interval=1d&startTime=${da}&limit=1000`, { signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error('Binance ha risposto ' + r.status);
    const k = await r.json(); if (!Array.isArray(k) || !k.length) break;
    for (const x of k) if (x[0] + G <= ora && (!c.length || x[0] > c[c.length - 1][0])) c.push([x[0], +x[1], +x[2], +x[3], +x[4], +x[5]]); // solo giorni chiusi
    da = k[k.length - 1][0] + G; if (k.length < 1000) break;
  }
  fs.mkdirSync(dati, { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(c)); fs.renameSync(file + '.tmp', file);
  return c;
}
const comeCandele = c => c.map(([t, apre, max, min, chiude, volume]) => ({ t, apre, max, min, chiude, volume }));

// Periodi consecutivi nella stessa zona dell'indice.
function periodi(fng) {
  const out = [];
  for (const f of fng) {
    const z = zona(f.valore), u = out[out.length - 1];
    if (u && u.zona === z && f.giorno - u.a <= G * 1.5) { u.a = f.giorno; u.giorni++; u.min = Math.min(u.min, f.valore); u.max = Math.max(u.max, f.valore); }
    else out.push({ zona: z, da: f.giorno, a: f.giorno, giorni: 1, min: f.valore, max: f.valore });
  }
  return out;
}

function analisiFasi(fng, candele) {
  if (!fng.length) return null;
  const px = new Map(candele.map(c => [c.t, c.chiude])), runs = periodi(fng), corrente = runs[runs.length - 1], ultimo = fng[fng.length - 1].giorno;
  const mese = runs.filter(r => r.a >= ultimo - 30 * G).map(r => ({ ...r, da: Math.max(r.da, ultimo - 30 * G) }));
  const zoneMese = {}; for (const r of mese) zoneMese[r.zona] = (zoneMese[r.zona] || 0) + Math.round((r.a - r.da) / G) + 1;
  const stesse = runs.slice(0, -1).filter(r => r.zona === corrente.zona), durate = stesse.map(r => r.giorni);
  const gia = stesse.filter(r => r.giorni >= corrente.giorni);
  const finiscono = gia.filter(r => r.giorni <= corrente.giorni + 7).length;
  const dopo = h => stesse.map(r => { const a = px.get(r.a), b = px.get(r.a + h * G); return a && b ? (b / a - 1) * 100 : null; }).filter(x => x !== null);
  const d7 = dopo(7), d30 = dopo(30);
  return {
    corrente: { zona: corrente.zona, giorni: corrente.giorni, da: corrente.da, min: corrente.min, max: corrente.max },
    mese, zoneMese,
    storia: { periodiPassati: stesse.length, durataMediana: mediana(durate), durataMedia: media(durate), durataMax: durate.length ? Math.max(...durate) : null,
      giaDurati: gia.length, finitiEntro7: finiscono, quotaFinitiEntro7: gia.length ? finiscono / gia.length * 100 : null,
      dopo7: { n: d7.length, mediaPct: media(d7), positiviPct: d7.length ? d7.filter(x => x > 0).length / d7.length * 100 : null },
      dopo30: { n: d30.length, mediaPct: media(d30), positiviPct: d30.length ? d30.filter(x => x > 0).length / d30.length * 100 : null } },
    anniDati: Math.round((ultimo - fng[0].giorno) / G / 365 * 10) / 10,
  };
}

// Natale e Capodanno: confronto anno per anno con dati reali (candele giornaliere chiuse).
function festivita(candele, fng) {
  const px = new Map(candele.map(c => [c.t, c])), fg = new Map(fng.map(f => [f.giorno, f.valore]));
  const U = (y, m, d) => Date.UTC(y, m - 1, d);
  const ret = (a, b) => { const x = px.get(a), y = px.get(b); return x && y ? (y.chiude / x.apre - 1) * 100 : null; };
  const giorni = (a, b) => { const o = []; for (let t = a; t <= b; t += G) { const c = px.get(t); if (c) o.push(c); } return o; };
  const anni = [], primo = new Date(candele[0].t).getUTCFullYear();
  for (let y = primo; y <= new Date(candele[candele.length - 1].t).getUTCFullYear() - 1; y++) {
    const nat = giorni(U(y, 12, 24), U(y + 1, 1, 2)), prima = giorni(U(y, 12, 24) - 60 * G, U(y, 12, 23));
    if (nat.length < 10 || prima.length < 40) continue;
    const vol = xs => media(xs.map(c => (c.max / c.min - 1) * 100)), val = nat.map(c => fg.get(c.t)).filter(v => v !== undefined);
    anni.push({ anno: y, verso: ret(U(y, 12, 1), U(y, 12, 23)), natale: ret(U(y, 12, 24), U(y + 1, 1, 2)), gennaio: ret(U(y + 1, 1, 3), U(y + 1, 1, 31)),
      escursioneMedia: vol(nat), escursioneNormale: vol(prima), volumeRapporto: media(nat.map(c => c.volume)) / media(prima.map(c => c.volume)), indiceMedio: val.length ? media(val) : null });
  }
  // Tutte le finestre di 10 giorni nella storia: base di confronto.
  const tutte = []; for (let i = 0; i + 9 < candele.length; i += 5) tutte.push((candele[i + 9].chiude / candele[i].apre - 1) * 100);
  const riepilogo = k => { const v = anni.map(a => a[k]).filter(x => x !== null); return { n: v.length, positivi: v.filter(x => x > 0).length, mediaPct: media(v), medianaPct: mediana(v) }; };
  const u = anni[anni.length - 1], serie = u ? giorni(U(u.anno, 12, 15), U(u.anno + 1, 1, 5)).map((c, i, l) => [c.t, c.chiude, i ? (c.chiude / l[i - 1].chiude - 1) * 100 : 0, fg.get(c.t) ?? null]) : [];
  return { anni, ultimoAnno: u ? { anno: u.anno, serie } : null,
    riepilogo: { verso: riepilogo('verso'), natale: riepilogo('natale'), gennaio: riepilogo('gennaio') },
    base10giorni: { n: tutte.length, positiviPct: tutte.filter(x => x > 0).length / tutte.length * 100, mediaPct: media(tutte) },
    volatilitaPiuAlta: anni.filter(a => a.escursioneMedia > a.escursioneNormale).length };
}

module.exports = { scaricaGiornaliero, comeCandele, periodi, analisiFasi, festivita, zona };
