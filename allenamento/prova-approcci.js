'use strict';
// Prova dei 14 approcci nuovi. Regole in REGOLE-APPROCCI.md, scritte prima. Uso: node allenamento/prova-approcci.js [--controlli]
// --controlli: solo verifiche tecniche (niente futuro, numeri validi), senza mostrare rendimenti.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads'), fs = require('fs'), path = require('path'), B = require('./banco'), { APPROCCI, CONFRONTI } = require('./approcci');
const TUTTI = [...APPROCCI, ...CONFRONTI], FUORI = path.join(__dirname, '../dati/allenamento/risultati/approcci.json'), SPOSTATE = 335, MESCOLATE = 665;
const scegli = r => r.map((x, i) => [i, [2020, 2021].every(y => x[y].giudicabile) ? (x[2020].voto + x[2021].voto) / 2 : -Infinity]).sort((a, b) => b[1] - a[1])[0][0];
if (isMainThread) {
  const controlli = process.argv.includes('--controlli'), coda = [...TUTTI.keys()].sort((a, b) => (TUTTI[b].id === 'memoria') - (TUTTI[a].id === 'memoria')), fatti = {}; let vivi = 6;
  for (let k = 0; k < 6; k++) { const w = new Worker(__filename, { workerData: { controlli } }); w.on('message', m => { if (m.id) fatti[m.id] = m; const i = coda.shift(); w.postMessage(i === undefined ? null : i); }); w.on('error', e => { console.error(e); process.exit(1); }); w.on('exit', () => { if (--vivi) return; if (Object.keys(fatti).length !== TUTTI.length) { console.error('Mancano dei risultati.'); process.exit(1); }
    if (controlli) { const male = Object.values(fatti).filter(x => x.male); console.log(male.length ? 'MALE: ' + JSON.stringify(male) : `Controlli a posto su ${TUTTI.length} approcci e confronti: nessuno legge il futuro, numeri validi.`); process.exit(male.length ? 1 : 0); }
    fs.writeFileSync(FUORI, JSON.stringify(Object.fromEntries(TUTTI.map(a => [a.id, fatti[a.id]])))); console.log('Scritto ' + FUORI); }); }
} else {
  const D = B.apri(), taglio = D.anno(2021)[0] + 150, E = workerData.controlli ? B.apri(taglio) : null; parentPort.postMessage({});
  parentPort.on('message', i => { if (i === null) return parentPort.close(); const a = TUTTI[i];
    if (workerData.controlli) { let male = 0; for (const p of a.varianti) { const f = Z => { const r = B.corri(Z, a, p); if (!B.ANNI.every(y => Number.isFinite(r[y].voto) && r[y].mesi.length === 12)) male++; return JSON.stringify([r[2020].mosse, r[2021].mosse.filter(x => x[0] < 150)]); }; if (f(D) !== f(E)) male++; } return parentPort.postMessage({ id: a.id, male }); }
    const r = a.varianti.map(p => B.corri(D, a, p)), scelta = a.varianti.length > 1 ? scegli(r) : 0, caso = {}; if (a.varianti.length > 1) for (const y of B.ANNI) { const x = r[scelta][y]; caso[y] = {}; for (const [nome, n, mescola] of [['date', SPOSTATE, false], ['tutto', MESCOLATE, true]]) { const v = []; let m = 0; for (let s = 0; s < n; s++) { const z = B.moneta(D, x.mosse, y, s, mescola); v.push(z.voto); m += z.media / n; } caso[y][nome] = { voto: v.reduce((s, z) => s + z, 0) / n, media: m, p: (1 + v.filter(z => z >= x.voto).length) / (n + 1) }; } }
    parentPort.postMessage({ id: a.id, scelta, varianti: a.varianti, anni: r.map(x => Object.fromEntries(B.ANNI.map(y => { const { mosse, ...z } = x[y]; return [y, { ...z, cambi: mosse.length }]; }))), caso }); });
}
