'use strict';
// Fa correre le varianti sperimentali di un anno, una volta sola. Uso: node allenamento/esperimenti.js 2021 [--prova-codice 2020]
// Ogni variante si confronta con gemelli a caso (stessi importi, durate e mese). Con molte varianti qualcuna va bene per fortuna: la soglia tiene conto di quante sono.
const fs = require('fs'), path = require('path'), { apri } = require('./dati'), S = require('./simula'), P = require('./portafoglio');
function corri(v, D, budget) { if (!v.squadra) return P.anno(v, D, { budget }); const b = v.prepara(D); return S.anno(b, b.par, D); }
function principale(anno, D, bot = []) {
  const { VARIANTI } = require(`./varianti${anno}.js`), ids = Object.keys(D.mercati), nM = m => ids.filter(id => (D.mercati[id].posto.get(Date.UTC(D.anno, m, 1)) ?? -1) >= 720).length;
  // Per i bot che corrono mercato per mercato ogni prova vale una fetta uguale del totale di quel mese.
  const quota = v => g => v.scegliMercato !== undefined ? g.speso / 500 : g.speso / 500 / Math.max(1, nM(new Date(g.da).getUTCMonth()));
  const conta = VARIANTI.length + bot.filter(b => !b.aPezzi).length, giudica = (v, r) => { const { elencoGiri, ...x } = r; if (v.aPezzi) return { ...x, caso: null, uscite: S.raggruppa(elencoGiri, 'uscita') }; const g = P.gemelli(elencoGiri, D, r.media, { quota: quota(v), scegliMercato: !!v.scegliMercato }); return { ...x, caso: { ...g, batte: g.prob <= .05, batteTutti: g.prob <= .05 / conta }, uscite: S.raggruppa(elencoGiri, 'uscita'), giriEsempio: elencoGiri.slice().sort((a, b) => b.pct - a.pct).filter((_, i, l) => i < 3 || i >= l.length - 3) }; };
  const varianti = VARIANTI.map(v => ({ id: v.id, nome: v.nome, tipo: v.tipo, scheda: v.scheda, ris: giudica(v, corri(v, D)) }));
  // Effetto dell'importo: la stessa variante con budget diversi. In percentuale cambia solo quando gli ordini scendono sotto il minimo.
  const importi = ['rottura-poco', 'forti-3'].map(id => { const v = VARIANTI.find(x => x.id === id); return v && { id, nome: v.nome, righe: [50, 100, 500, 5000].map(b => { const r = corri(v, D, b); return { budget: b, media: r.media, giri: r.giri, euroAnno: r.mesi.reduce((s, x) => s + x * b / 100, 0) }; }) }; }).filter(Boolean);
  return { anno: D.anno, creato: Date.now(), varianti, bot: bot.map(b => ({ id: b.id, nome: b.nome, ris: giudica({ aPezzi: b.aPezzi }, S.anno(b, b.par, D)) })), importi, soglia: .05 / conta, attesePerCaso: .05 * conta, confronti: conta };
}
module.exports = { principale, corri };
if (require.main === module) {
  const anno = +process.argv[2], prova = process.argv.indexOf('--prova-codice'), y = prova > 0 ? +process.argv[prova + 1] : anno, casa = process.env.ALLENA_DATI || path.join(__dirname, '../dati/allenamento'), f = path.join(casa, 'risultati', `esperimenti-${anno}.json`);
  if (prova < 0 && fs.existsSync(f)) { console.error(`Gli esperimenti del ${anno} hanno già corso: si fa una volta sola.`); process.exit(1); }
  require('./dati').giaCorso(casa, y); const D = apri(path.join(casa, 'storico'), y, y), o = principale(anno, D, require('./gen2').BOT.filter(b => b.decidi && !b.caso)); if (prova < 0) { fs.writeFileSync(f, JSON.stringify(o)); console.log('Per mandarli alla pagina: node allenamento/allena.js --lezioni'); }
  const s = (x, k = 1) => (x >= 0 ? '+' : '') + x.toFixed(k); for (const v of [...o.varianti, ...o.bot]) { const r = v.ris; console.log(v.id.padEnd(16), 'voto', s(r.punteggio), 'media', s(r.media, 2), 'mediana', s(r.mediana), 'calo', r.caloMax.toFixed(0), 'giri', r.giri, 'comm', r.commissioniPct.toFixed(1), 'inv', r.investito.toFixed(0) + '%', 'chiuse', r.chiuse + '/' + r.prove, r.caso ? `caso ${s(r.caso.media, 2)} max95 ${s(r.caso.alto)} prob ${r.caso.prob.toFixed(3)} ${r.caso.batteTutti ? '**' : r.caso.batte ? '*' : ''}` : 'a pezzi: non misurabile', '|', r.mesi.map(x => s(x, 0)).join(' ')); }
  console.log(JSON.stringify(o.importi.map(x => [x.id, ...x.righe.map(r => `${r.budget}€ ${s(r.media, 2)}% giri ${r.giri} ${s(r.euroAnno, 0)}€`)]))); console.log('attese buone per caso', o.attesePerCaso);
}
