'use strict';
// Le somme alla fine di un gruppo di prove: classifica e lezioni, con regole fisse sui numeri. Le usa l'analista.
const eu = (x, k = 2) => x.toLocaleString('it-IT', { minimumFractionDigits: k, maximumFractionDigits: k }) + ' €';
const pc = (x, k = 1) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(k).replace('.', ',') + '%';
const INSIEME_MS = 5 * 60_000;
const viva = p => p.stato === 'in corso' || p.stato === 'in attesa';

// Che tipo di mercato c'è stato tra il primo e l'ultimo punto della prova.
function regime(punti) {
  const px = punti.map(q => q[3]).filter(Number.isFinite);
  if (px.length < 3) return { tipo: 'troppo breve per dirlo', netto: 0, escursione: 0 };
  let percorso = 0; for (let i = 1; i < px.length; i++) percorso += Math.abs(px[i] - px[i - 1]);
  const netto = px[px.length - 1] / px[0] - 1, eff = percorso ? Math.abs(px[px.length - 1] - px[0]) / percorso : 0, escursione = Math.max(...px) / Math.min(...px) - 1;
  const tipo = netto >= .02 && eff >= .25 ? 'salita netta' : netto <= -.02 && eff >= .25 ? 'discesa netta' : Math.abs(netto) < .01 && escursione < .02 ? 'laterale' : 'altalena';
  return { tipo, netto: netto * 100, escursione: escursione * 100 };
}

// Gruppi di prove lanciate insieme (stesso "gruppo", o entro 5 minuti per quelle vecchie) e tutte concluse.
function gruppiConclusi(prove) {
  const gruppi = [];
  for (const p of prove.slice().sort((a, b) => a.inizio - b.inizio)) {
    const g = gruppi.find(g => p.gruppo ? g[0].gruppo === p.gruppo : !g[0].gruppo && !p.conGruppo && !g[0].conGruppo && p.inizio - g[0].inizio <= INSIEME_MS);
    if (g) g.push(p); else gruppi.push([p]);
  }
  return gruppi.filter(g => (g.length > 1 || g[0].conGruppo) && !g.some(viva)); // chi è partito in ritardo ha le sue somme
}
const chiaveGruppo = g => g.map(p => p.numero).sort((a, b) => a - b).join(', ');

function somme(gruppo) {
  const ord = gruppo.slice().sort((a, b) => b.guadagnoPct - a.guadagnoPct), n = ord.length, primo = ord[0], ultimo = ord[n - 1], r = regime(ord.reduce((a, b) => a.punti.length > b.punti.length ? a : b).punti);
  const battuti = ord.filter(p => p.valore > p.fermo).length, positivi = ord.filter(p => p.guadagnoPct > 0).length, ferme = ord.filter(p => !p.acquisti), caso = ord.findIndex(p => /^moneta-/.test(p.file));
  const righe = [`Il mercato è stato “${r.tipo}”: Bitcoin ${pc(r.netto)}, oscillazione massima ${pc(r.escursione).slice(1)}.`,
    n === 1 ? `${primo.nome} v${primo.versione}, partita dopo le altre, ha chiuso a ${pc(primo.guadagnoPct)} contro ${pc(primo.fermoPct)} di compra e tieni nello stesso periodo.` : `Prima ${primo.nome} v${primo.versione} (${pc(primo.guadagnoPct)}), ultima ${ultimo.nome} v${ultimo.versione} (${pc(ultimo.guadagnoPct)}).`,
    n === 1 ? null : `${positivi} strategie su ${n} hanno chiuso in guadagno, ${battuti} hanno fatto meglio di comprare e tenere Bitcoin (${pc(primo.fermoPct)}).`,
    `Commissioni pagate in tutto: ${eu(ord.reduce((s, p) => s + p.commissioni, 0))}.`].filter(Boolean);
  const spunti = [];
  if (caso >= 0) spunti.push(`La Moneta, che decide a caso, è arrivata ${caso + 1}ª su ${n}: ${caso < n / 2 ? 'molte strategie non hanno fatto meglio della fortuna.' : 'chi le sta davanti ha fatto meglio del caso, ma una prova sola non basta a dimostrarlo.'}`);
  const care = ord.filter(p => p.commissioni / p.budget > .03); if (care.length) spunti.push(`Hanno operato troppo spesso (commissioni oltre il 3% dell’importo): ${care.map(p => p.nome).join(', ')}.`);
  const perse = ord.filter(p => p.stato === 'chiusa per perdita'); if (perse.length) spunti.push(`Chiuse dal limite di perdita: ${perse.map(p => p.nome).join(', ')}.`);
  if (ferme.length) spunti.push(`Non hanno mai operato: ${ferme.map(p => p.nome).join(', ')}. O mancavano i dati, o le regole sono troppo severe.`);
  spunti.push('È un solo campione, in un solo tipo di mercato: prima di scegliere le migliori conviene rilanciarle tutte in un altro periodo.');
  return { ord, righe, spunti, regime: r };
}
function pagina(gruppo, s, quando) {
  return `\n## Prove ${chiaveGruppo(gruppo)} chiuse il ${new Date(quando).toLocaleString('it-IT')}\n\n${s.righe.map(x => '- ' + x).join('\n')}\n\n${s.ord.map((p, i) => `${i + 1}. **${p.nome} v${p.versione} · prova ${p.numero}**: ${pc(p.guadagnoPct, 2)} (compra e tieni ${pc(p.fermoPct, 2)}), ${p.acquisti} acquisti, ${p.vendite} vendite, commissioni ${eu(p.commissioni)}, calo massimo ${pc(p.caloMaxPct).replace('+', '')}`).join('\n')}\n\n${s.spunti.map(x => '- ' + x).join('\n')}\n\nSono regole fisse sui numeri della prova, non conclusioni.\n`;
}
module.exports = { regime, gruppiConclusi, chiaveGruppo, somme, pagina };
