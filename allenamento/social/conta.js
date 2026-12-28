'use strict';
// Legge i testi già filtrati (una riga JSON per testo) e restituisce solo conteggi per ora e mercato: quanti, somma dei toni, quanti con un tono, temi.
// Usa lo stesso tono.js dell'app dal vivo. Autori e testi non escono da qui. Legge una riga alla volta: i tweet di un anno non stanno in memoria.
const fs = require('fs'), { tono, temi } = require('../../tono'), { mercati } = require('./comunita');
const ore = {}, H = 3600; let letti = 0;
(async () => {
  // Si taglia solo su \n: readline spezzerebbe anche sui separatori Unicode che a volte stanno dentro i testi.
  let coda = ''; const una = r => { if (!r) return; const { t, s, x } = JSON.parse(r), h = Math.floor(t / H) * H, v = tono(x), te = temi(x), o = ore[h] ||= {}; letti++;
    for (const k of mercati(s, x)) { const b = o[k] ||= [0, 0, 0, {}]; b[0]++; b[1] += v; if (v) b[2]++; for (const n of te) b[3][n] = (b[3][n] || 0) + 1; }
  };
  for await (const b of fs.createReadStream(process.argv[2], { encoding: 'utf8', highWaterMark: 1 << 20 })) { const l = (coda + b).split('\n'); coda = l.pop(); l.forEach(una); } una(coda);
  for (const o of Object.values(ore)) for (const b of Object.values(o)) b[1] = Math.round(b[1] * 1000) / 1000;
  process.stdout.write(JSON.stringify({ letti, ore }));
})().catch(e => { console.error(e); process.exit(1); });
