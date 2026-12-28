'use strict';
// Come è fatto un bot dell'allenamento. Le protezioni (perdita, traguardo, guadagno che arretra, tempo, pausa, crollo, tendenza di fondo)
// sono scritte una volta sola qui: la scheda in italiano nasce dagli stessi numeri che usa il codice, quindi non può dire una cosa diversa.
const H = 3600_000;
const n1 = (x, k = 1) => { const t = x.toFixed(k).replace('.', ','); return t.includes(',') ? t.replace(/,?0+$/, '') : t; }, pct = (x, k = 1) => n1(x * 100, k) + '%';
const aspetta = motivo => ({ azione: 'aspetta', motivo }), netto = m => m.btc > 0 ? m.bid / m.pareggio - 1 : 0;
const var_ = (m, n) => m.s.c[m.i] / m.s.c[m.i - n] - 1; // variazione nelle ultime n ore chiuse
const vendiTutto = (m, chiave, motivo) => ({ azione: 'vendi', chiave, btc: m.btc, motivo, dopo: () => { const g = m.memoria; for (const k of Object.keys(g)) if (k.startsWith('_')) delete g[k]; g.uscito = m.ora; } });

// Numeri di protezione che ogni bot può avere nei suoi parametri. Se manca, quella protezione non c'è.
const PROTEZIONI = {
  stop: p => `Se la perdita netta arriva al ${pct(p.stop)}, vende tutto.`,
  traguardo: p => `Se il guadagno netto arriva al ${pct(p.traguardo)}, vende tutto.`,
  insegue: p => `Quando il guadagno netto ha superato il ${pct(p.insegue)}, vende se arretra di ${n1(p.arretra * 100)} punti dal suo massimo${p.soloInUtile ? ', ma solo finché è ancora in guadagno' : ''}.`,
  caloPrezzo: p => `Vende se il prezzo scende del ${pct(p.caloPrezzo)} dal punto più alto visto dopo l’acquisto.`,
  sottoPrezzo: p => `Se il prezzo scende del ${pct(p.sottoPrezzo)} sotto quello d’acquisto vende tutto. Conta il prezzo, non i costi.`,
  oreMax: p => `Dopo ${p.oreMax} ore vende comunque.`,
  oreMin: p => `Il segnale di uscita vale solo dopo ${p.oreMin} ore dall’acquisto; le altre protezioni valgono subito.`,
  pausa: p => `Dopo una vendita resta fuori ${p.pausa} ore.`,
  pausaPerdita: p => `Dopo una vendita in perdita resta fuori ${p.pausaPerdita} ore, per non riprovare subito lo stesso errore.`,
  crollo: p => `Non compra se nelle ultime 24 ore il prezzo è sceso più del ${pct(p.crollo)}.`,
  fondo: p => `Compra solo se il prezzo è sopra la sua media delle ultime ${p.fondo} ore (tendenza di fondo in salita).`,
  guida: p => `Compra solo se anche Bitcoin è sopra la sua media delle ultime ${p.guida} ore.`,
  calmo: p => `Se nelle ultime 24 ore il prezzo oscilla in media più del ${pct(p.calmo)} all’ora compra in proporzione di meno: con un’oscillazione doppia, metà dei soldi.`,
  nervoso: p => `Non compra se l’oscillazione media oraria delle ultime 24 ore supera il ${pct(p.nervoso)}.`,
};

function decidi(m, p, def) {
  const g = m.memoria, s = m.s, i = m.i;
  if (m.btc > 0) {
    const n = netto(m), ore = (m.ora - g._da) / H, vendi = (...x) => { const v = vendiTutto(...x), f = v.dopo; return { ...v, dopo() { f(); g.persa = n < 0; } }; }; g._max = Math.max(g._max ?? n, n); g._picco = Math.max(g._picco ?? 0, m.prezzo);
    if (p.stop && n <= -p.stop) return vendi(m, 'perdita', `Perdo il ${pct(-n)}: esco.`);
    if (p.traguardo && n >= p.traguardo) return vendi(m, 'traguardo', `Guadagno netto del ${pct(n)}: incasso.`);
    if (p.insegue && g._max >= p.insegue && n <= g._max - p.arretra && (!p.soloInUtile || n > 0)) return vendi(m, 'guadagno in calo', `Il guadagno era ${pct(g._max)} e ora è ${pct(n)}: esco.`);
    if (p.caloPrezzo && m.prezzo <= g._picco * (1 - p.caloPrezzo)) return vendi(m, 'calo dal massimo', `Prezzo sceso del ${pct(1 - m.prezzo / g._picco)} dal massimo: esco.`);
    if (p.sottoPrezzo && m.prezzo <= g._pagato * (1 - p.sottoPrezzo)) return vendi(m, 'perdita', `Prezzo sceso del ${pct(1 - m.prezzo / g._pagato)} dall’acquisto: esco.`);
    if (p.oreMax && ore >= p.oreMax) return vendi(m, 'tempo', `Sono passate ${Math.round(ore)} ore: esco.`);
    const r = (!p.oreMin || ore >= p.oreMin) && def.esce ? def.esce(m, p, n, ore) : null;
    return r ? vendi(m, 'segnale', r) : aspetta('Tengo.');
  }
  if (p.pausa && g.uscito && m.ora - g.uscito < p.pausa * H) { if (def.osserva) def.osserva(m, p); return aspetta('Pausa dopo l’ultima vendita.'); }
  if (p.pausaPerdita && g.persa && m.ora - g.uscito < p.pausaPerdita * H) { if (def.osserva) def.osserva(m, p); return aspetta('Pausa dopo una perdita.'); }
  const r = def.entra(m, p); if (!r) return aspetta('Nessun segnale.');
  if (p.crollo && var_(m, 24) < -p.crollo) return aspetta('Il prezzo sta crollando: non compro.');
  if (p.fondo && !(m.prezzo > s.sma(p.fondo)[i])) return aspetta('La tendenza di fondo non è in salita.');
  if (p.guida && !(m.guida && m.guida.c[m.ig] > m.guida.sma(p.guida)[m.ig])) return aspetta('Bitcoin non è in salita.');
  if (p.nervoso && s.ampiezza(24)[i] > p.nervoso) return aspetta('Mercato troppo nervoso.');
  return { azione: 'compra', euro: m.euro * p.quota * (p.calmo ? Math.min(1, p.calmo / s.ampiezza(24)[i]) : 1), motivo: r, dopo: () => { g._da = m.ora; g._pagato = m.prezzo; g._picco = m.prezzo; if (def.comprato) def.comprato(m, p); } };
}

const VOCI = [['idea', 'Idea'], ['entra', 'Quando compra'], ['quanto', 'Quanto compra'], ['esce', 'Quando vende'], ['salita', 'Se il mercato sale'], ['discesa', 'Se il mercato scende'], ['fermo', 'Se il mercato è fermo'], ['strappi', 'Con uno strappo improvviso'], ['notizie', 'Con le notizie'], ['mancanti', 'Se mancano dati']];
const SEMPRE = 'La prova dura un mese e parte da 500 € finti. Se perde il 10% vende tutto e resta ferma fino al mese dopo. A fine mese vende comunque. Guarda i prezzi una volta all’ora: in un crollo veloce può perdere più dei limiti scritti qui.';

// def: { id, nome, par, testi(p), entra(m,p), esce(m,p,n,ore) } oppure { ..., decidi(m,p) } per chi compra a pezzi.
function crea(def) {
  const par = Object.freeze({ ...def.par });
  const scheda = (p = par) => { const t = def.testi(p), prot = Object.keys(PROTEZIONI).filter(k => p[k] && !def.decidi), uscite = ['stop', 'traguardo', 'insegue', 'caloPrezzo', 'sottoPrezzo', 'oreMax', 'oreMin'], freni = ['pausa', 'pausaPerdita', 'crollo', 'fondo', 'guida', 'nervoso'];
    const f = l => prot.filter(k => l.includes(k)).map(k => PROTEZIONI[k](p)), voci = { ...t };
    if (!def.decidi) { voci.entra = [t.entra, ...f(freni)].join(' '); voci.esce = [t.esce, ...f(uscite)].filter(Boolean).join(' '); voci.quanto ??= [`Il ${pct(p.quota, 0)} dei soldi disponibili, in un solo acquisto. Finché ha qualcosa in mano non compra altro.`, ...f(['calmo'])].join(' '); }
    voci.notizie ??= 'Non le guarda.'; voci.mancanti ??= 'Se manca il prezzo di un’ora non fa nulla in quell’ora. Dopo un buco di oltre 6 ore aspetta la prima candela nuova.';
    return { voci: VOCI.map(([k, titolo]) => { if (!voci[k]) throw new Error(`${def.id}: manca la voce "${titolo}"`); return [titolo, voci[k]]; }), sempre: SEMPRE }; };
  return { ...def, par, scheda, aPezzi: !!def.decidi && !def.caso, decidi: (m, p = par) => def.decidi ? def.decidi(m, p) : decidi(m, p, def) };
}
module.exports = { crea, aspetta, vendi: vendiTutto, netto, var_, pct, n1, H, PROTEZIONI };
