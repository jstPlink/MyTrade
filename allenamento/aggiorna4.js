'use strict';
// Aggiorna il comportamento della generazione 4 con il voto nuovo e la rilancia su 2020, 2021 e 2022 (già visti). Regole in REGOLE-4B.md.
// Uso: node allenamento/aggiorna4.js → dati/allenamento/risultati/gen4b.json. La scelta finale è copiata a mano in gen4b.js e controllata da test/gen4b.js.
const path = require('path'), fs = require('fs'), os = require('os'), { Worker, isMainThread, parentPort } = require('worker_threads'), dati = require('./dati'), R = require('./rischio'), { voto, giudicabile } = require('./voto2');
const CASA = path.join(__dirname, '../dati/allenamento'), ANNI = [2020, 2021, 2022], MONETE = 1000, CALO = 25, media = dati.media, lista = g => require(`./gen${g}`).BOT.filter(b => b.decidi && b.id !== 'moneta'), IDS = lista(4).map(b => b.id);
// Le 24 possibilità di ogni bot: segnali della generazione 4 o della 3, importi per 1, 1,5 o 2, chiusura a fine mese sì o no, limite di perdita 10 o 20%. La prima è la generazione 4 di oggi.
const MENU = [4, 3].flatMap(segnali => [1, 1.5, 2].flatMap(importo => [true, false].flatMap(mese => [10, 20].map(limite => ({ segnali, importo, mese, limite })))));
function bot(id, o) { const b = lista(o.segnali).find(b => b.id === id), par = { ...b.par }; if (par.q1) { const k = Math.min(o.importo, 1 / par.q1); for (const q of ['q1', 'q2', 'q3']) par[q] *= k; } else par.quota = Math.min(1, par.quota * o.importo); return { ...b, par, decidi: (m, p) => b.decidi(m, p) }; }
const regole = o => ({ mese: o.mese, limite: o.limite }), archivi = {}, apri = y => { dati.giaCorso(CASA, y); if (!(y <= 2023)) throw new Error('Solo anni già visti.'); return archivi[y] ||= dati.apri(CASA + '/storico', y, y); };
const corre = (id, o, anno) => { const r = R.anno(bot(id, o), apri(anno), regole(o)); return { ...r, voto: voto(r), giudicabile: giudicabile(r) }; };

// Scelta di un bot guardando solo gli anni dati: deve migliorare il voto in ognuno, restare sotto il 25% di calo ed essere giudicabile. Tra quelle vince il voto medio più alto. Se nessuna ci riesce resta com'è.
function scegli(righe, anni) { const base = righe[0]; if (anni.some(y => !base[y].giudicabile)) return 0; let migliore = 0, v = -Infinity; righe.forEach((r, k) => { if (!k || !anni.every(y => r[y].giudicabile && r[y].caloMax < CALO && r[y].voto > base[y].voto)) return; const x = media(anni.map(y => r[y].voto)); if (x > v) { v = x; migliore = k; } }); return migliore; }

const lavori = {
  prova: ({ id, k, anno }) => corre(id, MENU[k], anno),
  // Monete con il ritmo, la durata e l'importo di QUESTO bot, con le stesse regole di fine mese e di limite.
  monete: ({ id, k, anno }) => { const o = MENU[k], D = apri(anno), z = regole(o), r = R.anno(bot(id, o), D, z, { giri: true }); if (!giudicabile(r)) return null; const ore = media(r.giri.map(g => (g.a - g.da) / dati.H)), quota = Math.min(1, media(r.giri.map(g => g.mio))), m = c => R.moneta({ compra: c, vende: 1 / Math.max(1, ore), quota, verso: 'su', libera: true });
    let c = Math.min(.5, r.giri.length / r.prove / 600); for (let n = 0; n < 4; n++) { let q = 0; for (let s = 1; s <= 8; s++) q += R.anno(m(c), D, z, { seme: 9000 + s }).su.n; c = Math.min(1, c * r.giri.length / Math.max(1, q / 8)); } const f = []; for (let s = 1; s <= MONETE; s++) f.push(voto(R.anno(m(c), D, z, { seme: s }))); return f; },
};
if (!isMainThread && require.main === module) parentPort.on('message', ({ n, tipo, x }) => { try { parentPort.postMessage({ n, r: lavori[tipo](x) }); } catch (e) { parentPort.postMessage({ n, errore: e.stack }); } });
function squadra(quanti) { const liberi = [], coda = [], attese = new Map(); let n = 0; const avanti = () => { while (liberi.length && coda.length) { const c = coda.shift(); attese.set(c.n, c); liberi.pop().postMessage({ n: c.n, tipo: c.tipo, x: c.x }); } }, w = Array.from({ length: quanti }, () => { const k = new Worker(__filename); k.on('message', m => { const p = attese.get(m.n); attese.delete(m.n); liberi.push(k); avanti(); m.errore ? p.no(new Error(m.errore)) : p.si(m.r); }); liberi.push(k); return k; });
  return { fai: (tipo, x) => new Promise((si, no) => { coda.push({ n: n++, tipo, x, si, no }); avanti(); }), chiudi: () => w.forEach(k => k.terminate()) }; }

async function corri() { const t0 = Date.now(), sq = squadra(Math.max(2, os.cpus().length - 3)), tab = {}, tutti = [];
  for (const id of IDS) { tab[id] = MENU.map(() => ({})); MENU.forEach((_, k) => ANNI.forEach(anno => tutti.push(sq.fai('prova', { id, k, anno }).then(r => { tab[id][k][anno] = r; })))); } await Promise.all(tutti);
  const finale = Object.fromEntries(IDS.map(id => [id, scegli(tab[id], ANNI)])), fuori = {}; for (const y of ANNI) fuori[y] = Object.fromEntries(IDS.map(id => [id, scegli(tab[id], ANNI.filter(x => x !== y))]));
  const fortuna = {}, att = []; for (const [nome, sc] of [['oggi', Object.fromEntries(IDS.map(id => [id, 0]))], ['nuova', finale]]) { fortuna[nome] = {}; for (const y of ANNI) { const o = fortuna[nome][y] = { bot: {} }; att.push(Promise.all(IDS.map(id => sq.fai('monete', { id, k: sc[id], anno: y }))).then(l => { const buoni = IDS.map((id, i) => [id, l[i]]).filter(x => x[1]); for (const [id, f] of buoni) o.bot[id] = (1 + f.filter(v => v >= tab[id][sc[id]][y].voto).length) / (1 + MONETE); const vero = media(buoni.map(([id]) => tab[id][sc[id]][y].voto)), g = Array.from({ length: MONETE }, (_, s) => media(buoni.map(x => x[1][s]))); o.gruppo = { voto: vero, moneta: media(g), p: (1 + g.filter(v => v >= vero).length) / (1 + MONETE), giudicati: buoni.length }; })); } } await Promise.all(att); sq.chiudi();
  fs.writeFileSync(path.join(CASA, 'risultati/gen4b.json'), JSON.stringify({ quando: new Date().toISOString(), secondi: Math.round((Date.now() - t0) / 1000), menu: MENU, tab, finale, fuori, fortuna })); console.log('scritto in', Math.round((Date.now() - t0) / 1000), 's'); }
module.exports = { MENU, IDS, bot, regole, scegli, corre, squadra };
if (isMainThread && require.main === module) corri().catch(e => { console.error(e); process.exit(1); });
