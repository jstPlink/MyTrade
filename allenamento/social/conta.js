'use strict';
// Legge i testi già filtrati (una riga JSON per testo) e restituisce solo conteggi per ora e mercato: quanti, somma dei toni, quanti con un tono, temi.
// Usa lo stesso tono.js dell'app dal vivo. Autori e testi non escono da qui.
const fs = require('fs'), { tono, temi } = require('../../tono'), { mercati } = require('./comunita');
const ore = {}, H = 3600; let letti = 0;
for (const r of fs.readFileSync(process.argv[2], 'utf8').split('\n')) {
  if (!r) continue; const { t, s, x } = JSON.parse(r), h = Math.floor(t / H) * H, v = tono(x), te = temi(x), o = ore[h] ||= {}; letti++;
  for (const k of mercati(s, x)) { const b = o[k] ||= [0, 0, 0, {}]; b[0]++; b[1] += v; if (v) b[2]++; for (const n of te) b[3][n] = (b[3][n] || 0) + 1; }
}
for (const o of Object.values(ore)) for (const b of Object.values(o)) b[1] = Math.round(b[1] * 1000) / 1000;
process.stdout.write(JSON.stringify({ letti, ore }));
