'use strict';
// Ogni strategia da sola: in 4 mercati inventati conclude senza errori e coi conti giusti; il suo segnale la fa comprare;
// senza la sua fonte sta ferma e lo dice. node test/strategie.js [numero del mercato]
const { fs, path, assert, base, H, T0, Q, mondo, corri, quadra, avvia } = require('./comune');
const no = { pronto: false, motivo: 'I social non sono disponibili adesso.' };
const mercati = { piatto: () => 42000, sale: h => 42000 * (1 + 0.002 * h), crolla: h => 42000 * Math.exp(-0.005 * Math.max(0, h)), oscilla: h => 42000 * (1 + 0.025 * Math.sin(h / 2.5)) };
const g = (h, k = 1) => ({ pronto: true, ore: 60, n: 20, n3: 60, normale: 15, tono: .2 * Math.sin(h / 3), tono3: .2 * Math.sin(h / 3) * k, z: 2.5 * Math.sin(h / 4), zTono: 2 * Math.sin(h / 3) * k, x: 1 });
const contesto = h => ({ social: g(h), notizie: g(h, -1), impara: [{ segnale: 'social-tono', n: 100, r: .4, adesso: 2 * Math.sin(h / 3) }], indice: 15 });
const file = fs.readdirSync(path.join(base, 'strategie')).filter(f => f.endsWith('.js') && !/^gemini/.test(f));

avvia('Strategie', async () => {
  const scelti = process.argv[2] ? [Object.keys(mercati)[+process.argv[2]]] : Object.keys(mercati);
  for (const nome of scelti) for (const con of [true, false]) {
    const w = mondo(mercati[nome], { contesto: con ? contesto : () => ({ social: no, notizie: no, impara: [], indice: null }), volume: h => 1 + 3 * (Math.sin(h * 1.7) > .8) }), mot = w.crea();
    const mie = con ? file : file.filter(f => /social|notizie|indice/.test(require('../strategie/' + f).fonti || '')); if (!con) assert(mie.length >= 6); // quelle di solo prezzo farebbero la stessa prova due volte
    mie.forEach(f => mot.lancia(f, 48, { perditaMaxPct: 90 })); await corri(w, mot, 48.1, 240_000); const righe = [];
    for (const p of mot.prove) { assert.equal(p.errore, null, p.file + ': ' + p.errore); assert.equal(p.stato, 'conclusa'); assert.equal(p.chiusura - p.inizio, 48 * H); quadra(p);
      assert(fs.existsSync(path.join(w.dati, 'rapporti', p.id + '.md'))); const s = mot.statistiche(p); righe.push(`${p.file.replace('.js', '')} ${s.guadagnoPct.toFixed(1)}%/${s.acquisti}`);
      if (!con && /^(voce|folla|titoli|contrario|controcorrente|allievo)-/.test(p.file)) assert.equal(p.operazioni.length, 0, p.file + ' senza fonte deve stare ferma'); }
    console.log(`${nome}, ${con ? 'con' : 'senza'} social:`, righe.join('  '));
  }
  if (process.argv[2] && process.argv[2] !== '0') return;
  // Il segnale giusto fa comprare; il segnale assente fa dire perché.
  const candele = Array.from({ length: 700 }, (_, i) => ({ t: T0 - (700 - i) * Q, apre: 42000, max: 42050, min: 41950, chiude: 42000, volume: 1 }));
  const m = x => ({ candele, prezzo: 42000, bid: 41999.5, ask: 42000.5, euro: 500, btc: 0, budget: 500, prezzoCarico: null, pareggio: null, costoGiro: .0164, nuovaCandela: true, memoria: {}, ora: T0, inizio: T0, fine: T0 + 48 * H, social: no, notizie: no, impara: [], indice: null, ...x });
  const S = f => require('../strategie/' + f), forte = { ...g(1), z: 3, zTono: 2.5, tono: .4, tono3: .4 };
  for (const [f, x] of [['voce-v1', { social: forte }], ['titoli-v1', { notizie: forte }], ['contrario-v1', { indice: 10 }], ['allievo-v1', { impara: [{ segnale: 'social-tono', n: 200, r: .5, adesso: 2.5 }] }]]) {
    assert.equal(S(f).decidi(m(x)).azione, 'compra', f); const d = S(f).decidi(m()); assert.equal(d.azione, 'aspetta', f); assert(d.motivo.length > 15, f); }
  assert.equal(S('allievo-v1').decidi(m({ impara: [{ segnale: 'social-tono', n: 10, r: .9, adesso: 3 }] })).azione, 'aspetta', 'con pochi campioni non opera');
  // La Moneta decide a caso ma sempre allo stesso modo a parità di prova.
  assert.deepEqual(S('moneta-v1').decidi(m()).azione, S('moneta-v1').decidi(m()).azione);
});
