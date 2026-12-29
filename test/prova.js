'use strict';
// Tutti i test insieme, in parallelo: node test/prova.js (deve finire con "Tutto a posto.")
const { spawn } = require('child_process'), path = require('path');
const giri = [['motore.js'], ['notizie.js'], ['social.js'], ['gemini.js'], ['server.js'], ['accesso.js'], ['archivio.js'], ['partenza.js'], ['gente.js'], ['allenamento.js'], ['allena.js'], ['incroci.js'], ['rischio.js'], ['gen4b.js'], ['laboratorio.js'], ['strategie.js', '0'], ['strategie.js', '1'], ['strategie.js', '2'], ['strategie.js', '3']];
Promise.all(giri.map(([f, ...a]) => new Promise(ok => { const p = spawn(process.execPath, [path.join(__dirname, f), ...a]); let t = ''; p.stdout.on('data', x => t += x); p.stderr.on('data', x => t += x); p.on('close', c => { process.stdout.write(t); ok(c === 0); }); })))
  .then(r => { console.log(r.every(Boolean) ? 'Tutto a posto.' : `${r.filter(x => !x).length} gruppi di test NON riusciti.`); process.exitCode = r.every(Boolean) ? 0 : 1; });
