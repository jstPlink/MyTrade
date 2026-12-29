'use strict';
// Le prove di REGOLE-RISCHIO.md: più rischio (A) e ribasso (B), sui tre anni già corsi. Tutte le combinazioni sono scritte qui, prima dei risultati.
// Uso: node allenamento/prova-rischio.js            (corre tutto e scrive dati/allenamento/risultati/rischio.json)
const path = require('path'), fs = require('fs'), os = require('os'), { Worker, isMainThread, parentPort } = require('worker_threads'), dati = require('./dati'), R = require('./rischio');
const CASA = path.join(__dirname, '../dati/allenamento'), ANNI = [2020, 2021, 2022], GEN = [3, 4], LIMITI = [10, 20, 35, null], COSTI = [.0003, .0009, .0012], MONETE = 1000, media = dati.media;
const A = LIMITI.flatMap(limite => ['attuale', 'massimo'].flatMap(importo => [1, 2].flatMap(leva => [true, false].map(mese => ({ limite, importo, leva, mese, verso: 'su' })))));
const B = LIMITI.flatMap(limite => ['entrambi', 'giu'].flatMap(verso => [.5, 1].flatMap(quotaGiu => [.08, .15].flatMap(stopGiu => [true, false].map(mese => ({ limite, importo: 'attuale', leva: 1, mese, verso, quotaGiu, stopGiu }))))));
const REGOLE = [...A, ...B], bots = g => require(`./gen${g}`).BOT.filter(b => b.decidi && b.id !== 'moneta'), quantile = (v, q) => v.slice().sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(q * v.length))];
const magro = ({ mesi, ...r }) => ({ ...r, mesi: mesi.map(x => +x.toFixed(3)) });

const archivi = {}, apri = y => { dati.giaCorso(CASA, y); if (!(y <= 2022)) throw new Error('Solo anni già visti.'); return archivi[y] ||= dati.apri(CASA + '/storico', y, y); };
const lavori = {
  regola: ({ gen, anno, k, costo }) => { const z = { ...REGOLE[k], giornaliero: costo }, D = apri(anno); return bots(gen).map(b => ({ id: b.id, ...magro(R.anno(b, D, z)) })); },
  // Ritmo dei bot che entrano ed escono in un colpo solo, con la regola scelta; poi monete con lo stesso ritmo, tarate in tre passate.
  monete: ({ gen, anno, k, libera, da, a, ritmo }) => { const z = REGOLE[k], D = apri(anno);
    if (!ritmo) { const l = bots(gen).filter(b => !b.aPezzi).map(b => R.anno(b, D, z, { giri: true })), g = l.flatMap(r => r.giri), prove = l.reduce((s, r) => s + r.prove, 0), bersaglio = g.length / prove, ore = media(g.map(x => (x.a - x.da) / dati.H)), quota = Math.min(1, media(g.map(x => x.mio)));
      let compra = bersaglio / 500; for (let n = 0; n < 3; n++) { const m = R.moneta({ compra, vende: 1 / ore, quota, verso: z.verso, libera }); let q = 0, p = 0; for (let s = 1; s <= 12; s++) { const r = R.anno(m, D, z, { seme: 9000 + s }); q += r.su.n + r.giu.n; p += r.prove; } compra = Math.min(1, compra * bersaglio / Math.max(q / p, 1e-6)); } return { compra, vende: 1 / ore, quota, bersaglio, ore }; }
    const m = R.moneta({ ...ritmo, verso: z.verso, libera }), f = []; for (let s = da; s < a; s++) { const r = R.anno(m, D, z, { seme: s }); f.push([r.punteggio, r.media, r.caloMax]); } return f; },
};
if (!isMainThread && require.main === module) parentPort.on('message', ({ n, tipo, x }) => { try { parentPort.postMessage({ n, r: lavori[tipo](x) }); } catch (e) { parentPort.postMessage({ n, errore: e.stack }); } });

function squadra(quanti) { const liberi = [], coda = [], attese = new Map(); let n = 0; const w = Array.from({ length: quanti }, () => { const k = new Worker(__filename); k.on('message', m => { const p = attese.get(m.n); attese.delete(m.n); liberi.push(k); avanti(); m.errore ? p.no(new Error(m.errore)) : p.si(m.r); }); liberi.push(k); return k; }); const avanti = () => { while (liberi.length && coda.length) { const c = coda.shift(); attese.set(c.n, c); liberi.pop().postMessage({ n: c.n, tipo: c.tipo, x: c.x }); } };
  return { fai: (tipo, x) => new Promise((si, no) => { coda.push({ n: n++, tipo, x, si, no }); avanti(); }), chiudi: () => w.forEach(k => k.terminate()) }; }

// La scelta usa solo 2020 e 2021. ammessa: calo medio sotto 25% in entrambi gli anni e almeno 12 bot su 16 sotto 25% in ciascuno.
const ammessa = l => [2020, 2021].every(y => media(l[y].map(b => b.caloMax)) < 25 && l[y].filter(b => b.caloMax < 25).length >= 12), voto = (l, anni) => media(anni.map(y => media(l[y].map(b => b.punteggio))));
function scegli(tab, quali) { return quali.filter(k => ammessa(tab[k])).sort((a, b) => voto(tab[b], [2020, 2021]) - voto(tab[a], [2020, 2021]))[0] ?? null; }

async function corri() {
  const t0 = Date.now(), sq = squadra(Math.max(2, os.cpus().length - 3)), ris = {}, stress = {}; let fatti = 0; const tutti = []; const conto = p => p.then(r => { if (++fatti % 100 === 0) console.log(`${fatti} fatti in ${Math.round((Date.now() - t0) / 1000)} s`); return r; });
  for (const gen of GEN) { ris[gen] = REGOLE.map(() => ({})); stress[gen] = {}; for (const costo of COSTI) { if (costo !== COSTI[0]) stress[gen][costo] = REGOLE.map(() => ({})); REGOLE.forEach((z, k) => { if (costo !== COSTI[0] && z.verso === 'su' && z.leva === 1) return; for (const anno of ANNI) tutti.push(conto(sq.fai('regola', { gen, anno, k, costo })).then(r => { (costo === COSTI[0] ? ris[gen] : stress[gen][costo])[k][anno] = r; })); }); } }
  await Promise.all(tutti); console.log('regole finite', Math.round((Date.now() - t0) / 1000), 's');
  const idx = REGOLE.map((_, k) => k), oggi = REGOLE.findIndex(z => z.limite === 10 && z.importo === 'attuale' && z.leva === 1 && z.mese && z.verso === 'su'), scelte = {}, fortuna = {};
  for (const gen of GEN) { const s = scelte[gen] = { oggi, A: scegli(ris[gen], idx.filter(k => REGOLE[k].verso === 'su')), B: scegli(ris[gen], idx.filter(k => REGOLE[k].verso !== 'su')), tutto: scegli(ris[gen], idx) }; fortuna[gen] = {};
    for (const k of new Set(Object.values(s).filter(k => k !== null))) { fortuna[gen][k] = {}; for (const anno of ANNI) { const o = fortuna[gen][k][anno] = {}; for (const libera of REGOLE[k].verso === 'su' ? [true] : [true, false]) { const ritmo = await sq.fai('monete', { gen, anno, k, libera }), pezzi = []; for (let d = 0; d < MONETE; d += 50) pezzi.push(sq.fai('monete', { gen, anno, k, libera, ritmo, da: d + 1, a: d + 51 })); const f = (await Promise.all(pezzi)).flat(), v = f.map(x => x[0]), bb = ris[gen][k][anno], p = x => (1 + v.filter(y => y >= x).length) / (1 + v.length);
      o[libera ? 'libera' : 'tendenza'] = { ritmo, voto: media(v), media: media(f.map(x => x[1])), calo: media(f.map(x => x[2])), soglia95: quantile(v, .95), sogliaTutti: quantile(v, .95 ** (1 / 16)), pGruppo: p(media(bb.map(b => b.punteggio))), pBot: Object.fromEntries(bb.map(b => [b.id, p(b.punteggio)])) }; } } } console.log('fortuna gen', gen, Math.round((Date.now() - t0) / 1000), 's'); }
  sq.chiudi(); const fuori = { quando: new Date().toISOString(), secondi: Math.round((Date.now() - t0) / 1000), regole: REGOLE, costi: COSTI, anni: ANNI, risultati: ris, stress, scelte, fortuna }; fs.writeFileSync(path.join(CASA, 'risultati/rischio.json'), JSON.stringify(fuori)); console.log('scritto in', fuori.secondi, 's');
}
module.exports = { REGOLE, A, B, scegli, ammessa, voto };
if (isMainThread && require.main === module) corri().catch(e => { console.error(e); process.exit(1); });
