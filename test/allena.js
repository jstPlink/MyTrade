'use strict';
// Il giro completo dell'allenamento su un archivio inventato: si ferma dove deve, riprende, non accetta generazioni ritoccate.
const { fs, path, assert, base, cartella, avvia } = require('./comune'), { execFile } = require('child_process'), { MERCATI, H, G } = require('../allenamento/dati');
const casa = process.argv[2] || cartella('allena'), gen = cartella('gen'), due = n => String(n).padStart(2, '0');
const w = (y, n, x) => { fs.mkdirSync(path.join(casa, 'storico', String(y)), { recursive: true }); fs.writeFileSync(path.join(casa, 'storico', String(y), n), JSON.stringify(x)); };
const corri = (...a) => new Promise(ok => execFile(process.execPath, [path.join(base, 'allenamento/allena.js'), ...a], { env: { ...process.env, ALLENA_DATI: casa, ALLENA_GEN: gen } }, (e, o, s) => ok(o + s)));
avvia('Giro di allenamento', async () => {
  for (const f of ['bot.js', 'gen1.js']) fs.copyFileSync(path.join(base, 'allenamento', f), path.join(gen, f));
  for (const [y, da] of [[2019, 11], [2020, 1]]) { for (let m = da; m <= 12; m++) for (const [i, k] of [...MERCATI, 'EUR'].entries()) { const c = [], p = t => { const h = t / H; return k === 'EUR' ? 1.1 : (100 + i) * (1 + .1 * Math.sin(h / (60 + 9 * i)) + .03 * Math.sin(h / 9 + i) + .01 * Math.sin(h * 1.7 + i)); }; for (let t = Date.UTC(y, m - 1, 1); t < Date.UTC(y, m, 1); t += H) { const a = p(t), b = p(t + H); c.push([t, a, Math.max(a, b) * 1.001, Math.min(a, b) * .999, b, 10 + 30 * (Math.sin(t / H * 2.1) > .97)]); } w(y, `prezzi-${k}-${due(m)}.json`, { candele: c }); }
    const g = []; for (let t = Date.UTC(y, 0, 1); t < Date.UTC(y + 1, 0, 1); t += G) g.push([t, 50 + Math.round(40 * Math.sin(t / G / 9))]); w(y, 'fng.json', { giorni: g }); w(y, 'cambio-bce.json', { giorni: [[Date.UTC(y, 0, 2), 1.1]] }); }
  let o = await corri(); assert(/Mancano ancora 366 giorni di notizie/.test(o), o); assert(!fs.existsSync(path.join(casa, 'risultati')));
  for (let n = 0; n < 366; n++) { const ore = {}, g = new Date(Date.UTC(2020, 0, 1 + n)); for (let k = 0; k < 24; k++) ore[+g + k * H] = [40 + 20 * Math.sin((n * 24 + k) / 5), 9000, .5 * Math.sin((n * 24 + k) / 11)]; w(2020, `gdelt-${due(g.getUTCMonth() + 1)}${due(g.getUTCDate())}.json`, { ore }); }
  o = await corri('--misura'); assert(/Passo 6 \(2021, già visto\)/.test(o), o); assert(!fs.existsSync(path.join(casa, 'risultati')), 'la misura non salva risultati');
  o = await corri(); assert(/scrivere la generazione 2/.test(o), o); const f = path.join(casa, 'risultati/passo-1.json'), r1 = JSON.parse(fs.readFileSync(f)); assert.equal(r1.generazioni[0].bot.length, 20); assert.equal(r1.generazioni[0].bot.filter(b => b.nonValutabile).length, 3); assert.equal(r1.caso.prove, 200); assert(r1.caso.soglia >= r1.caso.punteggio); assert(r1.generazioni[0].bot.every(b => !b.ris || b.ris.mesi.length === 12));
  assert(/va scritta la generazione 2/.test(await corri()), 'senza la generazione 2 non va avanti');
  // Interrotto a metà: i pezzi già pronti restano e il risultato finale è identico.
  fs.rmSync(f); const lavoro = path.join(casa, 'lavoro', fs.readdirSync(path.join(casa, 'lavoro'))[0]); for (const [i, x] of fs.readdirSync(lavoro).entries()) if (i % 3) fs.rmSync(path.join(lavoro, x)); o = await corri(); assert(/Riprendo: \d+ pezzi/.test(o), o); const r2 = JSON.parse(fs.readFileSync(f)), senza = ({ creato: _a, durataSec: _b, ...x }) => x; assert.deepEqual(senza(r2), senza(r1));
  // Una generazione già provata non si può ritoccare.
  fs.rmSync(f); fs.appendFileSync(path.join(gen, 'gen1.js'), '\n// ritocco'); assert(/è cambiata dopo essere stata provata/.test(await corri())); if (process.argv[2]) fs.writeFileSync(f, JSON.stringify(r1)); else fs.rmSync(casa, { recursive: true }); fs.rmSync(gen, { recursive: true });
});
