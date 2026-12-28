'use strict';
// Scheda Social e messaggi dell'analista. Usa le funzioni di app.js ($, h, fmt, eu, segno, tono, quando).
const ZONE = [['paura estrema', 'var(--z1)', 0, 25], ['paura', 'var(--z2)', 25, 45], ['neutrale', 'var(--z3)', 45, 55], ['avidità', 'var(--z4)', 55, 75], ['euforia', 'var(--z5)', 75, 100]];
const zonaDi = v => ZONE.find(z => v <= z[3]) || ZONE[4];
const colZona = v => zonaDi(v)[1];
const p1 = x => segno(x, v => fmt(v, 1)) + '%';
const giornoBreve = t => new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
const giornoNome = t => new Date(t).toLocaleDateString('it-IT', { weekday: 'long' });
const ore = t => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const freccia = x => x > 0.05 ? '▲' : x < -0.05 ? '▼' : '■';
const chip = (testo, cls = '', titolo) => h('span', { class: 'chip ' + cls, title: titolo || null }, testo);
const kpi = (etichetta, valore, sotto, cls = '') => h('div', { class: 'kpi' }, h('span', { class: 'kpi-e' }, etichetta), h('strong', { class: 'kpi-v ' + cls }, valore), sotto ? h('span', { class: 'kpi-s' }, sotto) : null);
function metti2(id, firma, crea) { const e = $(id); if (e.dataset.firma === firma) return; e.dataset.firma = firma; e.replaceChildren(...crea()); }

// ---------- Paura e avidità ----------
function quadrante(v) {
  const R = 90, cx = 110, cy = 105, ang = x => Math.PI * (1 - x / 100), pt = (x, r) => [cx + r * Math.cos(ang(x)), cy - r * Math.sin(ang(x))];
  const arco = (a, b) => { const [x0, y0] = pt(a, R), [x1, y1] = pt(b, R), [x2, y2] = pt(b, R - 22), [x3, y3] = pt(a, R - 22); return `M${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${R - 22} ${R - 22} 0 0 0 ${x3} ${y3}Z`; };
  const [nx, ny] = pt(v, R - 30), z = zonaDi(v);
  const svg = h('svg', { viewBox: '0 0 220 135', role: 'img', 'aria-label': `Indice ${v} su 100: ${z[0]}`, class: 'quadrante' });
  for (const [, c, a, b] of ZONE) svg.append(h('path', { d: arco(a + .6, b - .6), fill: c }));
  svg.append(h('line', { x1: cx, y1: cy, x2: nx, y2: ny, stroke: 'var(--testo)', 'stroke-width': 3, 'stroke-linecap': 'round' }), h('circle', { cx, cy, r: 6, fill: 'var(--testo)' }),
    h('text', { x: 14, y: 128, 'text-anchor': 'middle' }, '0'), h('text', { x: 206, y: 128, 'text-anchor': 'middle' }, '100'));
  return h('div', { class: 'quadrante-box' }, svg, h('strong', { class: 'quadrante-num', style: `color:${z[1]}` }, String(v)), h('span', { class: 'quadrante-lab', style: `color:${z[1]}` }, z[0]));
}

function strisciaMese(mese, fng) {
  const ultimi = fng.slice(-31), L = 620, A = 60, w = L / ultimi.length;
  const svg = h('svg', { viewBox: `0 0 ${L} ${A + 18}`, role: 'img', 'aria-label': 'Indice paura e avidità, ultimi 31 giorni', class: 'striscia' });
  ultimi.forEach(([t, v], i) => svg.append(h('rect', { x: i * w + 1, y: A - v / 100 * A, width: w - 2, height: Math.max(2, v / 100 * A), fill: colZona(v), rx: 2 }, h('title', {}, `${giornoBreve(t)}: ${v} (${zonaDi(v)[0]})`))));
  svg.append(h('text', { x: 0, y: A + 14 }, giornoBreve(ultimi[0][0])), h('text', { x: L, y: A + 14, 'text-anchor': 'end' }, 'oggi'));
  return svg;
}

function disegnaFng(s) {
  const f = s.fng, ult = f[f.length - 1], fa = s.fasi, a = s.analisi;
  if (!ult) return [h('p', { class: 'tenue' }, s.errori.fng ? 'Non riesco a leggere l’indice: ' + s.errori.fng : 'Carico…')];
  const z = zonaDi(ult[1]), cor = fa && fa.corrente, st = fa && fa.storia;
  const blocchi = [h('div', { class: 'kpi-griglia', style: 'margin-bottom:14px' },
    cor && st && st.periodiPassati ? kpi('Durata tipica di una fase così', `${Math.round(st.durataMediana)} ${Math.round(st.durataMediana) === 1 ? 'giorno' : 'giorni'}`, `mediana su ${st.periodiPassati} fasi, la più lunga ${st.durataMax} giorni`) : null,
    cor && st ? kpi('Quante fasi lunghe come questa', String(st.giaDurati), st.giaDurati ? `di quelle passate, ${st.finitiEntro7} finite entro 7 giorni` : 'mai successo prima: dati insufficienti', st.giaDurati < 5 ? 'attenzione' : '') : null,
    st && st.dopo7.n ? kpi('Bitcoin nei 7 giorni dopo una fase uguale', p1(st.dopo7.mediaPct), `in media; in rialzo nel ${fmt(st.dopo7.positiviPct, 0)}% dei casi (${st.dopo7.n} casi)`, tono(st.dopo7.mediaPct)) : null,
    st && st.dopo30.n ? kpi('…e nei 30 giorni dopo', p1(st.dopo30.mediaPct), `in rialzo nel ${fmt(st.dopo30.positiviPct, 0)}% dei casi`, tono(st.dopo30.mediaPct)) : null)];
  blocchi.push(h('div', { class: 'carta-q' }, h('h3', {}, 'Ultimo mese, giorno per giorno'),
    h('div', { class: 'riga-indice' }, h('strong', { class: 'indice-num', style: `color:${z[1]}` }, String(ult[1])), h('span', { class: 'indice-zona', style: `color:${z[1]}` }, z[0]), cor ? h('span', { class: 'tenue' }, `da ${cor.giorni} ${cor.giorni === 1 ? 'giorno' : 'giorni'}`) : null),
    strisciaMese(fa && fa.mese, f),
    h('div', { class: 'legenda-zone' }, ...ZONE.map(([n, c]) => h('span', {}, h('i', { style: `background:${c}` }), n)))));
  if (cor) blocchi.push(h('div', { class: 'in-breve', style: `border-color:${z[1]}` }, h('strong', {}, 'In breve: '),
    `l’indice è a ${ult[1]}, ${z[0]}, da ${cor.giorni} giorni` + (cor.min !== cor.max ? ` (tra ${cor.min} e ${cor.max})` : '') + '. ' +
    (st && st.periodiPassati ? `Negli ultimi ${fmt(fa.anniDati, 0)} anni una fase simile è durata in mediana ${Math.round(st.durataMediana)} giorni, ma ce ne sono state di molto lunghe (massimo ${st.durataMax}). ` : '') +
    (a ? a.verdetto : '')));
  return blocchi;
}

// ---------- Articoli e settimana ----------
const TONI = { '-2': ['Molto negativo', 'neg2'], '-1': ['Negativo', 'neg'], '0': ['Neutro', 'neu'], '1': ['Positivo', 'pos'], '2': ['Molto positivo', 'pos2'] };
const SPINTE = { acquisto: ['Spinta all’acquisto', 'pos'], vendita: ['Spinta alla vendita', 'neg'], incertezza: ['Incertezza', 'inc'], neutra: ['Nessuna spinta', 'neu'] };
let filtro = 'tutti', quanti = 20, ultimaNotizie = null;

function articolo(a, nomi, corto) {
  const [tn, tc] = TONI[a.tono], [sn, sc] = SPINTE[a.spinta];
  return h('article', { class: 'art ' + tc },
    h('div', { class: 'art-riga' }, h('a', { href: a.link, target: '_blank', rel: 'noopener noreferrer', class: 'art-titolo' }, a.titolo), h('span', { class: 'tenue art-data' }, `${a.fonte} · ${quando(a.t)}`)),
    h('div', { class: 'chips' }, chip(`${freccia(a.tono)} ${tn}`, tc), chip(sn, sc), ...a.temi.map(t => chip(nomi[t], 'tema')),
      a.reazione !== null && a.reazione !== undefined ? chip(`Prezzo dopo 3 ore: ${p1(a.reazione)}`, 'reaz ' + tono(a.reazione), 'Come si è mosso Bitcoin nelle 3 ore dopo la pubblicazione. Non prova che la notizia sia la causa.') : null),
    corto ? null : h('p', { class: 'parere' }, a.parere));
}

function disegnaSettimana(n) {
  const sett = n.settimana, mappa = new Map(n.articoli.map(a => [a.id, a]));
  const validi = sett.filter(g => g.pct !== undefined), tot = validi.length ? (validi[validi.length - 1].chiude / validi[0].apre - 1) * 100 : null;
  const meglio = validi.slice().sort((a, b) => b.pct - a.pct)[0], peggio = validi.slice().sort((a, b) => a.pct - b.pct)[0], sm = n.sommario;
  const testa = h('div', { class: 'in-breve', style: 'border-color:var(--blu)' }, h('strong', {}, 'In breve: '),
    tot === null ? 'dati dei prezzi non disponibili.' : `negli ultimi 7 giorni Bitcoin ha fatto ${p1(tot)}. Giorno migliore ${giornoNome(meglio.t)} (${p1(meglio.pct)}), peggiore ${giornoNome(peggio.t)} (${p1(peggio.pct)}). `,
    sm.articoli ? `Ho letto ${sm.articoli} titoli: ${sm.spinte.vendita} spingono alla vendita, ${sm.spinte.acquisto} all’acquisto, ${sm.spinte.incertezza} parlano di incertezza.` : 'Non ci sono articoli da leggere.');
  const carte = sett.map(g => {
    const c = g.pct === undefined ? '' : tono(g.pct), tot2 = g.articoli || 1, sp = g.spinte;
    return h('div', { class: 'giorno' },
      h('div', { class: 'giorno-testa' }, h('strong', {}, giornoNome(g.t)), h('span', { class: 'tenue' }, giornoBreve(g.t) + (g.parziale ? ' (in corso)' : ''))),
      g.pct === undefined ? h('p', { class: 'tenue' }, 'Prezzi non disponibili.') : h('div', {},
        h('div', { class: 'giorno-var ' + c }, `${freccia(g.pct)} ${p1(g.pct)}`),
        h('div', { class: 'tenue' }, `da ${fmt(g.apre, 0)} a ${fmt(g.chiude, 0)} €`),
        g.serie && g.serie.length > 1 ? lineetta(g.serie, c) : null,
        h('div', { class: 'tenue' }, `Minimo ${fmt(g.min, 0)} · massimo ${fmt(g.max, 0)} (${fmt(g.escursionePct, 1)}%)`),
        g.forte ? h('div', { class: 'mossa ' + tono(g.forte.pct) }, `Mossa più forte: ${p1(g.forte.pct)} tra le ${ore(g.forte.da)} e le ${ore(g.forte.a)}`) : null),
      h('div', { class: 'barra-spinte', role: 'img', 'aria-label': `Titoli: ${sp.acquisto} acquisto, ${sp.vendita} vendita, ${sp.incertezza} incertezza, ${sp.neutra} neutri` },
        ...['acquisto', 'vendita', 'incertezza', 'neutra'].filter(k => sp[k]).map(k => h('span', { class: 'b-' + k, style: `flex:${sp[k]}`, title: `${SPINTE[k][0]}: ${sp[k]}` }))),
      h('div', { class: 'tenue' }, g.articoli ? `${g.articoli} titoli · tono ${g.tonoMedio > 0.15 ? 'positivo' : g.tonoMedio < -0.15 ? 'negativo' : 'neutro'}` : 'Nessun titolo trovato'),
      h('div', { class: 'chips' }, ...g.temi.map(t => chip(t.nome, 'tema'))),
      (g.principali && g.principali.length) || (g.durante && g.durante.length) ? h('details', {}, h('summary', {}, 'Cosa dicevano i titoli'),
        g.durante && g.durante.length ? h('p', { class: 'tenue' }, 'Usciti durante la mossa più forte (non è detto che ne siano la causa):') : null,
        ...(g.durante || []).map(i => mappa.get(i)).filter(Boolean).map(a => articolo(a, n.nomiTemi, false)),
        h('p', { class: 'tenue' }, 'I più marcati del giorno:'),
        ...g.principali.map(i => mappa.get(i)).filter(Boolean).map(a => articolo(a, n.nomiTemi, false))) : null);
  });
  return [testa, h('div', { class: 'giorni' }, ...carte)];
}
function lineetta(v, c) {
  const L = 200, A = 36, min = Math.min(...v), max = Math.max(...v), x = i => i / (v.length - 1) * L, y = q => 3 + (max - q) / ((max - min) || 1) * (A - 6);
  return h('svg', { viewBox: `0 0 ${L} ${A}`, class: 'lineetta ' + c, 'aria-hidden': 'true', preserveAspectRatio: 'none' }, h('path', { d: v.map((q, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(q).toFixed(1)).join(''), fill: 'none', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' }));
}

function disegnaArticoli(n) {
  const f = { tutti: () => true, positivi: a => a.tono > 0, negativi: a => a.tono < 0, acquisto: a => a.spinta === 'acquisto', vendita: a => a.spinta === 'vendita', incertezza: a => a.spinta === 'incertezza' }[filtro];
  const lista = n.articoli.filter(f), l = n.legame;
  return [
    h('div', { class: 'in-breve', style: 'border-color:var(--fermo)' }, h('strong', {}, 'Come leggere queste schede: '), `qui sotto i ${n.articoli.length} più recenti o citati nei giorni; tutti i ${n.totale} letti nella settimana sono salvati in diario/articoli.jsonl. `, 'La valutazione è automatica, a parole chiave, su titolo e breve riassunto (non sull’articolo intero), quindi può sbagliare. “Prezzo dopo 3 ore” mostra cosa ha fatto Bitcoin dopo la pubblicazione, ma non prova che la notizia ne sia la causa. ',
      l.n ? `Sui ${l.n} articoli con reazione misurata: dopo i titoli positivi ${l.dopoPositivi.mediaPct === null ? 'n/d' : p1(l.dopoPositivi.mediaPct)} (${l.dopoPositivi.n}), dopo i negativi ${l.dopoNegativi.mediaPct === null ? 'n/d' : p1(l.dopoNegativi.mediaPct)} (${l.dopoNegativi.n}). ${l.verdetto}` : ''),
    h('div', { class: 'scelte', role: 'group', 'aria-label': 'Filtro articoli' }, ...[['tutti', 'Tutti'], ['positivi', 'Positivi'], ['negativi', 'Negativi'], ['acquisto', 'Spinta all’acquisto'], ['vendita', 'Spinta alla vendita'], ['incertezza', 'Incertezza']].map(([k, nome]) =>
      h('button', { class: 'scelta', 'aria-pressed': String(filtro === k), onclick: () => { filtro = k; quanti = 20; disegnaTutto(); } }, `${nome} (${n.articoli.filter({ tutti: () => true, positivi: a => a.tono > 0, negativi: a => a.tono < 0, acquisto: a => a.spinta === 'acquisto', vendita: a => a.spinta === 'vendita', incertezza: a => a.spinta === 'incertezza' }[k]).length})`))),
    ...lista.slice(0, quanti).map(a => articolo(a, n.nomiTemi, false)),
    lista.length > quanti ? h('button', { class: 'secondario', onclick: () => { quanti += 20; disegnaTutto(); } }, `Mostra altri (${lista.length - quanti})`) : (lista.length ? null : h('p', { class: 'tenue' }, 'Nessun articolo con questo filtro.'))];
}

// ---------- Festività ----------
function barreDiverse(valori, L, A, colore) { // valori: [etichetta, numero]
  const max = Math.max(...valori.map(v => Math.abs(v[1])), 1), w = L / valori.length, zero = A / 2;
  const svg = h('svg', { viewBox: `0 0 ${L} ${A + 16}`, class: 'barre', role: 'img' });
  svg.append(h('line', { x1: 0, x2: L, y1: zero, y2: zero, stroke: 'var(--riga)' }));
  valori.forEach(([e, v, ex], i) => { const hh = Math.abs(v) / max * (A / 2 - 14);
    svg.append(h('rect', { x: i * w + w * .15, y: v >= 0 ? zero - hh : zero, width: w * .7, height: Math.max(1, hh), fill: v >= 0 ? 'var(--su)' : 'var(--giu)', rx: 2 }, h('title', {}, `${e}: ${p1(v)}${ex ? ' ' + ex : ''}`)),
      h('text', { x: i * w + w / 2, y: v >= 0 ? zero - hh - 4 : zero + hh + 12, 'text-anchor': 'middle', class: 'val' }, valori.length <= 12 ? fmt(v, 1) : ''), valori.length <= 12 ? h('text', { x: i * w + w / 2, y: A + 13, 'text-anchor': 'middle' }, e) : null); });
  return svg;
}
function disegnaFestivita(s) {
  const f = s.festivita;
  if (!f) return [h('p', { class: 'tenue' }, s.errori.storico ? 'Non riesco a leggere lo storico dei prezzi: ' + s.errori.storico : 'Carico lo storico dei prezzi…')];
  const r = f.riepilogo.natale, b = f.base10giorni, ua = f.ultimoAnno;
  const out = [h('div', { class: 'in-breve', style: 'border-color:var(--blu)' }, h('strong', {}, 'In breve: '),
    `tra Natale e il 2 gennaio Bitcoin è salito in ${r.positivi} anni su ${r.n} (media ${p1(r.mediaPct)}, mediana ${p1(r.medianaPct)}). Per confronto, una finestra qualsiasi di 10 giorni è positiva nel ${fmt(b.positiviPct, 0)}% dei casi. Solo ${r.n} anni di dati: è un indizio, non una regola. La variazione tra un anno e l’altro è enorme (da ${p1(Math.min(...f.anni.map(a => a.natale)))} a ${p1(Math.max(...f.anni.map(a => a.natale)))}).`)];
  out.push(h('div', { class: 'fest-griglia' },
    h('div', { class: 'carta-q' }, h('h3', {}, 'Natale → 2 gennaio, anno per anno'), barreDiverse(f.anni.map(a => [String(a.anno), a.natale]), 360, 150)),
    h('div', { class: 'carta-q' }, h('h3', {}, 'Dal 1° al 23 dicembre, anno per anno'), barreDiverse(f.anni.map(a => [String(a.anno), a.verso]), 360, 150))));
  out.push(h('div', { class: 'scorri' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Anno'), h('th', { class: 'n' }, 'Verso Natale'), h('th', { class: 'n' }, 'Natale–2 gen'), h('th', { class: 'n' }, 'Gennaio dopo'), h('th', { class: 'n' }, 'Oscillazione giornaliera'), h('th', { class: 'n' }, 'Volumi'), h('th', { class: 'n' }, 'Indice medio'))),
    h('tbody', {}, ...f.anni.map(a => h('tr', {}, h('td', {}, String(a.anno)), h('td', { class: 'n ' + tono(a.verso) }, p1(a.verso)), h('td', { class: 'n ' + tono(a.natale) }, p1(a.natale)), h('td', { class: 'n ' + tono(a.gennaio) }, a.gennaio === null ? 'n/d' : p1(a.gennaio)),
      h('td', { class: 'n' }, `${fmt(a.escursioneMedia, 1)}% (normale ${fmt(a.escursioneNormale, 1)}%)`), h('td', { class: 'n' }, `${fmt(a.volumeRapporto, 1)}×`), h('td', { class: 'n' }, a.indiceMedio === null ? 'n/d' : fmt(a.indiceMedio, 0))))))),
  h('p', { class: 'tenue' }, `Nelle feste le oscillazioni giornaliere sono state più ampie del normale in ${f.volatilitaPiuAlta} anni su ${f.anni.length}; “Volumi” confronta gli scambi con i 60 giorni prima (1× = normale).`));
  if (ua && ua.serie.length > 5) out.push(h('div', { class: 'carta-q' }, h('h3', {}, `Lo scorso anno nel dettaglio: dal 15 dicembre ${ua.anno} al 5 gennaio ${ua.anno + 1}`), barreDiverse(ua.serie.map(x => [giornoBreve(x[0]), x[2], x[3] === null ? '' : `(indice ${x[3]})`]), 640, 130)));
  return out;
}

// ---------- caricamento ----------
let datiS = null, datiN = null;
function disegnaTutto() {
  if (datiS) {
    metti2('fng-box', JSON.stringify([datiS.fng.at(-1), datiS.fasi && datiS.fasi.corrente, datiS.analisi && datiS.analisi.verdetto]), () => disegnaFng(datiS));
    metti2('festivita-box', JSON.stringify(datiS.festivita ? datiS.festivita.anni : datiS.errori), () => disegnaFestivita(datiS));
  }
  if (datiN) {
    $('settimana-box').dataset.firma = ''; metti2('settimana-box', JSON.stringify(datiN.settimana) + datiN.articoli.length, () => disegnaSettimana(datiN));
    $('articoli-box').dataset.firma = ''; metti2('articoli-box', filtro + quanti + datiN.articoli.length + JSON.stringify(datiN.legame), () => disegnaArticoli(datiN));
    const err = Object.entries(datiN.errori); $('errori-notizie').hidden = !err.length;
    $('errori-notizie').textContent = err.length ? 'Alcune fonti non rispondono (' + err.map(([k, v]) => `${k}: ${v}`).join('; ') + '). Riprovo da solo.' : '';
  }
}
async function umore() {
  try { datiS = await fetch('/api/sentimento').then(r => r.json()); } catch { /* app spenta */ }
  try { datiN = await fetch('/api/notizie').then(r => r.json()); } catch { /* app spenta */ }
  if (!(document.querySelector('#scheda-social .art:hover'))) disegnaTutto();
}
umore(); setInterval(umore, 60000);

// ---------- note dell'utente ----------
async function note() {
  let r; try { r = await fetch('/api/note').then(x => x.json()); } catch { return; }
  metti2('note-box', JSON.stringify(r), () => r.note.length ? r.note.map(n => h('article', { class: 'art neu' },
    h('p', { class: 'tenue art-data' }, quando(n.t)), n.testo ? h('p', {}, n.testo) : null,
    n.link ? h('a', { href: n.link, target: '_blank', rel: 'noopener noreferrer' }, n.link) : null)) : [h('p', { class: 'tenue' }, 'Nessuna nota ancora.')]);
}
$('form-nota').addEventListener('submit', async e => {
  e.preventDefault();
  try { await manda('/api/nota', { testo: $('nota-testo').value, link: $('nota-link').value }); $('nota-testo').value = ''; $('nota-link').value = ''; note(); }
  catch (x) { alert(x.message); }
});
note();

// ---------- messaggi dell'analista ----------
const UMORE = { paura: ['Mercato spaventato', 'z-paura'], euforia: ['Mercato euforico', 'z-euforia'], neutro: ['Mercato tranquillo', 'z-neutro'] };
async function analista() {
  let a;
  try { a = await fetch('/api/analista').then(r => r.json()); } catch { return; }
  const box = $('analista-box'), firma = JSON.stringify(a);
  if (box.dataset.firma === firma) return;
  box.dataset.firma = firma;
  const ora = t => new Date(t).toLocaleString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  box.replaceChildren(
    h('p', { class: 'tenue' }, a.messaggi.length ? `Prossimo messaggio verso le ${new Date(a.prossimo).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}.` : 'Il primo messaggio arriva appena l’app ha letto i dati (di solito entro un minuto).'),
    ...a.messaggi.map((m, i) => h('article', { class: 'messaggio-bello ' + (m.umore ? UMORE[m.umore][1] : 'z-neutro') },
      h('div', { class: 'msg-testa' }, h('div', {}, h('h3', {}, m.titolo), h('span', { class: 'tenue' }, ora(m.t))), i === 0 ? chip('Ultimo', 'nuovo') : null),
      m.kpi ? h('div', { class: 'kpi-griglia kpi4' }, ...m.kpi.map(k => kpi(k.e, k.v, k.s, k.tono))) : null,
      h('div', { class: 'msg-righe' }, ...m.righe.map(r => h('p', {}, r))),
      m.spunti.length ? h('div', { class: 'spunti' }, h('h4', {}, 'Da valutare'), ...m.spunti.map((x, j) => h('div', { class: 'spunto' }, h('span', { class: 'num' }, String(j + 1)), h('p', {}, x)))) : null)));
}
analista(); setInterval(analista, 60000);
