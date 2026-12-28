'use strict';
// Grafico a candele dal vivo, con zoom animato quando cambi periodo.
// Usa le funzioni di app.js ($, h, fmt, eu, segno, quando, tono).
const PERIODI = [
  ['6 ore', 5, 72], ['1 giorno', 15, 96], ['2 giorni', 15, 192],
  ['1 settimana', 60, 168], ['1 mese', 240, 180], ['1 anno', 1440, 365],
];
const gr = { mercato: 'BTC', periodo: 2, dati: null, mercati: {}, operazioni: [], vecchio: null, raf: 0, animando: false, ultimo: null };
const ridotto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp = (a, b, e) => a + (b - a) * e;

function nitido(min, max, n = 5) { // passo "tondo" per l'asse dei prezzi
  const grezzo = (max - min) / n, e = Math.pow(10, Math.floor(Math.log10(grezzo))), f = grezzo / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e;
}
const ora2 = t => new Date(t).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const giorno = t => new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
const giornoAnno = t => new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: '2-digit' });
const hhmm = t => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

// Parte visibile di un periodo: i dati, l'intervallo e l'area (tempo e prezzo) che occupano.
function vista(dati, periodo) {
  const [, minuti, quante] = PERIODI[periodo], c = dati.slice(-quante);
  let min = Math.min(...c.map(k => k[3])), max = Math.max(...c.map(k => k[2]));
  const aria = (max - min) * 0.06 || max * 0.01;
  return { c, minuti, dom: { t0: c[0][0], t1: c[c.length - 1][0] + minuti * 60000, y0: min - aria, y1: max + aria } };
}

const GEO = () => { const L = Math.max(320, $('mercato-box').clientWidth - 16); return { L, A: 360, sx: 74, dx: 64, su: 12, giu: 26 }; };

function candeleStrato(v, dom, geo, opacita) {
  const { L, A, sx, dx, su, giu } = geo, W = L - sx - dx, dt = v.minuti * 60000;
  const x = t => sx + (t - dom.t0) / (dom.t1 - dom.t0) * W, y = p => su + (dom.y1 - p) / (dom.y1 - dom.y0) * (A - su - giu);
  const larg = Math.max(1, Math.min(14, dt / (dom.t1 - dom.t0) * W * 0.7)), g = h('g', { opacity: opacita });
  for (const k of v.c) {
    if (k[0] + dt < dom.t0 || k[0] > dom.t1) continue;
    const cx = x(k[0] + dt / 2), su_ = k[4] >= k[1], col = su_ ? 'var(--su)' : 'var(--giu)';
    g.append(h('line', { x1: cx, x2: cx, y1: y(k[2]), y2: y(k[3]), stroke: col }),
      h('rect', { x: cx - larg / 2, y: Math.min(y(k[1]), y(k[4])), width: larg, height: Math.max(1, Math.abs(y(k[1]) - y(k[4]))), fill: col }));
  }
  return g;
}

// strati: [[vista, opacità], ...]. Disegna assi, candele, ultimo prezzo e operazioni dei bot.
function costruisciSvg(strati, dom, geo, ultimo, dec, interattivo) {
  const { L, A, sx, dx, su, giu } = geo, W = L - sx - dx;
  const x = t => sx + (t - dom.t0) / (dom.t1 - dom.t0) * W, y = p => su + (dom.y1 - p) / (dom.y1 - dom.y0) * (A - su - giu);
  const svg = h('svg', { viewBox: `0 0 ${L} ${A}`, role: 'img', 'aria-label': `Grafico ${gr.mercati[gr.mercato] || ''}: ultimo prezzo ${eu(ultimo[4], dec)}` });
  const id = 'clip' + Math.random().toString(36).slice(2, 7);
  svg.append(h('defs', {}, h('clipPath', { id }, h('rect', { x: sx, y: su, width: W, height: A - su - giu }))));
  const passo = nitido(dom.y0, dom.y1);
  for (let v = Math.ceil(dom.y0 / passo) * passo; v <= dom.y1; v += passo)
    svg.append(h('line', { x1: sx, x2: L - dx, y1: y(v), y2: y(v), stroke: 'var(--riga)' }), h('text', { x: sx - 8, y: y(v) + 4, 'text-anchor': 'end' }, fmt(v, dec) + ' €'));
  const span = dom.t1 - dom.t0, nx = Math.max(2, Math.floor(W / 110));
  for (let j = 0; j <= nx; j++) {
    const t = dom.t0 + span * j / nx, et = span < 36 * 3600_000 ? hhmm(t) : span < 20 * 86400_000 ? giorno(t) + ' ' + hhmm(t) : span < 200 * 86400_000 ? giorno(t) : giornoAnno(t);
    svg.append(h('text', { x: Math.min(L - dx, Math.max(sx + 20, x(t))), y: A - 6, 'text-anchor': 'middle' }, et));
  }
  const area = h('g', { 'clip-path': `url(#${id})` });
  for (const [v, op] of strati) if (op > 0.01) area.append(candeleStrato(v, dom, geo, op));
  svg.append(area);
  const yu = Math.max(su, Math.min(A - giu, y(ultimo[4])));
  svg.append(h('line', { x1: sx, x2: L - dx, y1: yu, y2: yu, stroke: 'var(--blu)', 'stroke-dasharray': '4 4' }), h('rect', { x: L - dx + 2, y: yu - 10, width: dx - 4, height: 20, fill: 'var(--blu)' }),
    h('text', { x: L - dx / 2, y: yu + 4, 'text-anchor': 'middle', style: 'fill:#fff;font-weight:600' }, fmt(ultimo[4], dec)));
  let nOp = 0;
  for (const o of gr.operazioni) {
    if (o.t < dom.t0 || o.t > dom.t1) continue;
    nOp++;
    const cx = x(o.t), cy = y(o.prezzo), comp = o.tipo === 'compra', s = 7;
    area.append(h('path', { d: comp ? `M${cx} ${cy - s}L${cx + s} ${cy + s}L${cx - s} ${cy + s}Z` : `M${cx} ${cy + s}L${cx + s} ${cy - s}L${cx - s} ${cy - s}Z`, fill: comp ? 'var(--blu)' : 'var(--testo)', stroke: 'var(--pista)', 'stroke-width': 1.5 },
      h('title', {}, `${o.nome}: ${comp ? 'compra' : 'vende'} a ${eu(o.prezzo, dec)}, ${ora2(o.t)}`)));
  }
  svg.nOp = nOp;
  return svg;
}

function disegna(animazione) {
  const box = $('mercato-box'), nuovo = vista(gr.dati, gr.periodo);
  if (nuovo.c.length < 2) return box.replaceChildren(h('p', { class: 'tenue' }, 'Pochi dati per questo mercato.'));
  const geo = GEO(), { c, minuti, dom } = nuovo, ultimo = c[c.length - 1];
  const dec = dom.y1 > 1000 ? 0 : dom.y1 > 10 ? 2 : dom.y1 > 1 ? 3 : 4;
  let svg = costruisciSvg([[nuovo, 1]], dom, geo, ultimo, dec, true);
  const tip = h('div', { class: 'tip', hidden: true });
  const mirino = h('line', { y1: geo.su, y2: geo.A - geo.giu, stroke: 'var(--tenue)', visibility: 'hidden' });
  const W = geo.L - geo.sx - geo.dx, dt = minuti * 60000, x = t => geo.sx + (t - dom.t0) / (dom.t1 - dom.t0) * W;
  const attacca = s => {
    s.append(mirino);
    s.addEventListener('pointermove', e => {
      const r = s.getBoundingClientRect(), vx = (e.clientX - r.left) / r.width * geo.L, t = dom.t0 + (vx - geo.sx) / W * (dom.t1 - dom.t0);
      const i = Math.max(0, Math.min(c.length - 1, Math.floor((t - dom.t0) / dt))), k = c[i], v = (k[4] / k[1] - 1) * 100;
      mirino.setAttribute('x1', x(k[0] + dt / 2)); mirino.setAttribute('x2', x(k[0] + dt / 2)); mirino.setAttribute('visibility', 'visible');
      tip.replaceChildren(h('div', {}, ora2(k[0])), h('div', {}, 'Apre ', h('strong', {}, eu(k[1], dec)), ' · Chiude ', h('strong', {}, eu(k[4], dec))),
        h('div', {}, 'Massimo ' + eu(k[2], dec) + ' · Minimo ' + eu(k[3], dec)), h('div', { class: tono(v) }, segno(v, q => fmt(q, 2)) + '% in questa candela'));
      tip.hidden = false;
      const px = x(k[0] + dt / 2) / geo.L * r.width;
      tip.style.left = (px > r.width / 2 ? px - tip.offsetWidth - 12 : px + 14) + 'px';
    });
    s.addEventListener('pointerleave', () => { tip.hidden = true; mirino.setAttribute('visibility', 'hidden'); });
  };
  attacca(svg);
  const var_ = (ultimo[4] / c[0][1] - 1) * 100, alto = Math.max(...c.map(k => k[2])), basso = Math.min(...c.map(k => k[3]));
  const scatola = h('div', { class: 'grafico mercato' },
    h('div', { class: 'riga-mercato' },
      h('div', {}, h('strong', { class: 'cifra piccola' }, eu(ultimo[4], dec)), ' ', h('span', { class: tono(var_) }, `${segno(var_, q => fmt(q, 1))}% in ${PERIODI[gr.periodo][0].replace(/ \(.*/, '')}`)),
      h('div', { class: 'tenue' }, `Massimo ${eu(alto, dec)} · Minimo ${eu(basso, dec)}`)),
    svg,
    h('div', { class: 'legenda', style: 'padding-left:0' }, h('span', {}, h('i', { style: 'border-color:var(--su)' }), 'Candela verde: il prezzo è salito'), h('span', {}, h('i', { style: 'border-color:var(--giu)' }), 'Candela rossa: è sceso'),
      h('span', {}, `Ogni candela = ${minuti >= 1440 ? '1 giorno' : minuti >= 60 ? minuti / 60 + (minuti === 60 ? ' ora' : ' ore') : minuti + ' minuti'}`),
      svg.nOp ? h('span', {}, '▲ compra dei bot · ▼ vende dei bot') : null), tip);
  box.querySelector('.grafico')?.remove(); box.append(scatola);
  gr.ultimo = { dom, minuti };

  // Zoom animato dal periodo precedente a quello nuovo: asse del tempo e dei prezzi scorrono insieme.
  if (animazione && !ridotto()) {
    const vec = animazione, durata = 520, inizio = performance.now(), stessa = vec.minuti === minuti;
    gr.animando = true; scatola.classList.add('animando');
    const frame = adesso => {
      const p = Math.min(1, (adesso - inizio) / durata), e = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      const d = { t0: lerp(vec.dom.t0, dom.t0, e), t1: lerp(vec.dom.t1, dom.t1, e), y0: lerp(vec.dom.y0, dom.y0, e), y1: lerp(vec.dom.y1, dom.y1, e) };
      // Stessa candela: basta il periodo più ampio. Candele diverse: dissolvenza dal vecchio al nuovo.
      const strati = stessa ? [[vec.c.length > c.length ? vec : nuovo, 1]] : [[vec, 1 - e], [nuovo, e]];
      const s = costruisciSvg(strati, d, geo, ultimo, dec, false);
      scatola.querySelector('svg').replaceWith(s);
      if (p < 1) gr.raf = requestAnimationFrame(frame);
      else { gr.animando = false; scatola.classList.remove('animando'); s.replaceWith(svg); }
    };
    cancelAnimationFrame(gr.raf);
    gr.raf = requestAnimationFrame(frame);
    scatola.querySelector('svg').replaceWith(costruisciSvg([[vec, 1]], vec.dom, geo, ultimo, dec, false));
  }
}

function pulsanti() {
  const box = $('mercato-box');
  if (box.querySelector('.scelte')) { // già creati: aggiorno solo quale è premuto
    box.querySelectorAll('.scelte button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(gr.periodo))));
    return;
  }
  const gruppo = (g, testo, voci, cambia) => h('div', { class: 'scelte', role: 'group', 'aria-label': testo },
    ...voci.map(([nome, v]) => h('button', { class: 'scelta', 'data-g': g, 'data-v': String(v), 'aria-pressed': 'false', onclick: () => cambia(v) }, nome)));
  box.prepend(
    h('label', { class: 'campo-mercato' }, 'Mercato ', h('select', { id: 'grafico-mercato', onchange: e => cambiaMercato(e.target.value) }, ...Object.entries(gr.mercati).map(([k, n]) => h('option', { value: k, selected: k === gr.mercato }, n)))),
    gruppo('p', 'Periodo', PERIODI.map((p, i) => [p[0], i]), v => {
      if (v === gr.periodo) return;
      gr.vecchio = gr.dati && gr.ultimo ? { ...vista(gr.dati, gr.periodo), dom: gr.ultimo.dom, minuti: gr.ultimo.minuti } : null; // com'era disegnato adesso
      if (gr.vecchio) gr.vecchio.c = vista(gr.dati, gr.periodo).c;
      gr.periodo = v; pulsanti(); carica(true);
    }));
  pulsanti();
}

function cambiaMercato(v) {
  if (v === gr.mercato) return;
  gr.mercato = v; gr.dati = null; gr.vecchio = null; gr.operazioni = []; $('mercato-box').querySelector('.grafico')?.remove(); if ($('grafico-mercato')) $('grafico-mercato').value = v; carica(true);
}
async function carica(forza) {
  if ($('scheda-mercati').hidden || (!forza && document.hidden)) return;
  if (!forza && (gr.animando || document.querySelector('.grafico.mercato svg:hover'))) return;
  const periodo = gr.periodo, minuti = PERIODI[periodo][1], mercato = gr.mercato;
  try {
    const g = await fetch(`/api/grafico?mercato=${mercato}&minuti=${minuti}`).then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.errore); return j; });
    if (mercato !== gr.mercato || periodo !== gr.periodo) return; // nel frattempo hai cambiato scelta
    const primo = !Object.keys(gr.mercati).length;
    gr.mercati = g.mercati; gr.dati = g.candele; gr.operazioni = g.operazioni;
    if (primo) pulsanti();
    const vec = gr.vecchio; gr.vecchio = null;
    $('mercato-box').querySelector('.mercato-errore')?.remove();
    disegna(vec);
  } catch (e) {
    if (!Object.keys(gr.mercati).length) { gr.mercati = { BTC: 'Bitcoin' }; pulsanti(); }
    gr.vecchio = null;
    $('mercato-box').querySelector('.mercato-errore')?.remove();
    $('mercato-box').append(h('p', { class: 'tenue grafico mercato-errore', role: 'alert' }, 'Non riesco a caricare il grafico: ' + e.message));
  }
}
carica(true); setInterval(() => carica(), 10000);
let attesaG; addEventListener('resize', () => { clearTimeout(attesaG); attesaG = setTimeout(() => gr.dati && !gr.animando && disegna(), 200); });
addEventListener('scheda', () => { if (!gr.dati) carica(true); });
