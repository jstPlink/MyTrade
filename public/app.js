'use strict';
// Sessione scaduta o password cambiata: si torna alla schermata della password.
const fetchVera = window.fetch.bind(window); window.fetch = async (...a) => { const r = await fetchVera(...a); if (r.status === 401) location.reload(); return r; };
const $ = id => document.getElementById(id);
const fmt = (x, k = 2) => x.toLocaleString('it-IT', { minimumFractionDigits: k, maximumFractionDigits: k, useGrouping: 'always' });
const eu = (x, k = 2) => fmt(x, k) + ' €';
const segno = (x, f) => (x > 0 ? '+' : x < 0 ? '−' : '') + f(Math.abs(x));
const quando = t => new Date(t).toLocaleString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const dec = x => x >= 1000 ? 0 : x >= 10 ? 2 : 4; // decimali per prezzi grandi e piccoli
const tono = x => x > 0.005 ? 'su' : x < -0.005 ? 'giu' : '';

function h(tag, attr = {}, ...figli) {
  const svg = ['svg', 'path', 'line', 'text', 'circle', 'rect', 'g', 'defs', 'clipPath', 'title'].includes(tag);
  const e = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...figli.filter(f => f != null));
  return e;
}

async function manda(url, dati) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(dati) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.errore);
  return j;
}

function durata(ms) {
  const m = Math.max(0, Math.round(ms / 60000)), g = Math.floor(m / 1440), o = Math.floor(m % 1440 / 60);
  return [g && (g === 1 ? '1 giorno' : g + ' giorni'), o && (o === 1 ? '1 ora' : o + ' ore'), !g && (m % 60 || !o) && (m % 60) + ' min'].filter(Boolean).join(' e ');
}

// L'asse va sempre dalla partenza al traguardo della prova: la linea avanza lungo la pista.
function grafico(p) {
  const largo = document.querySelector('main').clientWidth;
  const L = Math.max(280, innerWidth <= 760 ? largo - 48 : $('corso').clientWidth - 280 - 16), A = 220, sx = 52, dx = 14, su = 10, giu = 24;
  const tutti = p.punti.flatMap(q => [q[1], q[2]]).concat(p.budget);
  let min = Math.min(...tutti), max = Math.max(...tutti);
  const aria = Math.max((max - min) * 0.12, p.budget * 0.004); min -= aria; max += aria;
  const x = t => sx + (t - p.inizio) / (p.fine - p.inizio) * (L - sx - dx);
  const y = v => su + (max - v) / (max - min) * (A - su - giu);
  const linea = i => p.punti.map((q, k) => (k ? 'L' : 'M') + x(q[0]).toFixed(1) + ' ' + y(q[i]).toFixed(1)).join('');
  const passo = [1, 2, 5, 10, 20, 50, 100, 200].find(s => (max - min) / s <= 5) || 500;
  const svg = h('svg', { viewBox: `0 0 ${L} ${A}`, role: 'img', 'aria-label': `Andamento: il bot vale ${eu(p.valore)}, comprando e tenendo ${p.nomeMercato} ${eu(p.fermo)}` });
  for (let v = Math.ceil(min / passo) * passo; v <= max; v += passo) {
    if (Math.abs(y(v) - y(p.budget)) > 1) svg.append(h('line', { x1: sx, x2: L - dx, y1: y(v), y2: y(v), stroke: 'var(--riga)' }));
    svg.append(h('text', { x: sx - 8, y: y(v) + 4, 'text-anchor': 'end' }, fmt(v, 0) + ' €'));
  }
  svg.append(h('line', { x1: sx, x2: L - dx, y1: y(p.budget), y2: y(p.budget), stroke: 'var(--fermo)', 'stroke-width': 1 }));
  for (const [a, b] of p.buchi) svg.append(h('rect', { x: x(a), y: su, width: Math.max(2, x(b) - x(a)), height: A - su - giu, fill: 'var(--riga)', opacity: .7 }));
  ['partenza', 'a metà', 'fine'].forEach((s, i) => {
    const px = sx + i / 2 * (L - sx - dx);
    svg.append(h('line', { x1: px, x2: px, y1: su, y2: A - giu, stroke: 'var(--riga)' }), h('text', { x: px, y: A - 6, 'text-anchor': ['start', 'middle', 'end'][i] }, s));
  });
  svg.append(
    h('path', { d: linea(2), fill: 'none', stroke: 'var(--fermo)', 'stroke-width': 2, 'stroke-dasharray': '6 4', 'vector-effect': 'non-scaling-stroke' }),
    h('path', { d: linea(1), fill: 'none', stroke: 'var(--blu)', 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }));
  const u = p.punti[p.punti.length - 1];
  svg.append(h('circle', { cx: x(u[0]), cy: y(u[1]), r: 5, fill: 'var(--blu)', stroke: 'var(--pista)', 'stroke-width': 2 }));

  const mirino = h('line', { y1: su, y2: A - giu, stroke: 'var(--tenue)', visibility: 'hidden' });
  svg.append(mirino);
  const tip = h('div', { class: 'tip', hidden: true });
  const scatola = h('div', { class: 'grafico' }, svg,
    h('div', { class: 'legenda' }, h('span', {}, h('i', { style: 'border-color:var(--blu)' }), 'Il bot'),
      h('span', {}, h('i', { class: 'tratto', style: 'border-color:var(--fermo)' }), `Comprare ${p.nomeMercato} e tenere fermo`),
      p.buchi.length ? h('span', {}, 'Zone grigie: app spenta o senza connessione') : null), tip);
  svg.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect(), vx = (e.clientX - r.left) / r.width * L;
    const q = p.punti.reduce((a, b) => Math.abs(x(b[0]) - vx) < Math.abs(x(a[0]) - vx) ? b : a);
    mirino.setAttribute('x1', x(q[0])); mirino.setAttribute('x2', x(q[0])); mirino.setAttribute('visibility', 'visible');
    tip.replaceChildren(h('div', {}, quando(q[0])),
      h('div', {}, h('i', { style: 'border-color:var(--blu)' }), h('strong', {}, eu(q[1])), ' il bot'),
      h('div', {}, h('i', { style: 'border-color:var(--fermo)' }), h('strong', {}, eu(q[2])), ' tenendolo fermo'),
      h('div', { class: 'tenue' }, `${p.nomeMercato} a ` + eu(q[3], dec(q[3]))));
    tip.hidden = false;
    const px = x(q[0]) / L * r.width + 8;
    tip.style.left = (px > r.width / 2 ? px - tip.offsetWidth - 10 : px + 12) + 'px';
  });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; mirino.setAttribute('visibility', 'hidden'); });
  return scatola;
}

const aperti = new Set();
function operazioni(p) {
  if (!p.operazioni.length) return h('p', { class: 'tenue' }, p.stato === 'in corso' || p.stato === 'in attesa' ? 'Nessuna operazione finora.' : 'Nessuna operazione.');
  const d = h('details', { open: aperti.has(p.id), ontoggle: e => e.target.open ? aperti.add(p.id) : aperti.delete(p.id) },
    h('summary', { 'data-chiave': 'op-' + p.id }, `Vedi le operazioni (${p.operazioni.length})`),
    h('p', { class: 'tenue' }, `Commissioni pagate finora: ${eu(p.commissioni)}. Calo massimo: ${fmt(p.caloMaxPct, 1)}%.`),
    h('div', { class: 'scorri' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Quando'), h('th', {}, 'Cosa'), h('th', { class: 'n' }, 'Euro'), h('th', { class: 'n' }, 'Prezzo'), h('th', { class: 'n' }, 'Guadagno'), h('th', {}, 'Perché'))),
      h('tbody', {}, ...[...p.operazioni].reverse().map(o => h('tr', {},
        h('td', {}, quando(o.t)), h('td', {}, o.tipo === 'compra' ? 'Compra' : 'Vende'),
        h('td', { class: 'n' }, eu(o.euro)), h('td', { class: 'n' }, eu(o.prezzo, dec(o.prezzo))),
        h('td', { class: 'n ' + tono(o.guadagno || 0) }, o.guadagno === undefined ? '' : segno(o.guadagno, eu)), h('td', {}, o.motivo)))))));
  return d;
}

function scheda(p, ora) {
  const attesa = p.stato === 'in attesa', viva = p.stato === 'in corso' || attesa, diff = p.valore - p.fermo;
  const conf = Math.abs(diff) < 0.01 ? `Finora è pari a comprare ${p.nomeMercato} e tenere fermo.`
    : `${eu(Math.abs(diff))} ${diff > 0 ? 'in più' : 'in meno'} che comprando ${p.nomeMercato} e tenendo fermo.`;
  return h('article', { class: 'prova' },
    h('div', { class: 'sopra' },
      h('div', { class: 'dati' },
        h('h3', {}, `${p.nome} v${p.versione} su ${p.nomeMercato}`),
        h('p', { class: 'tenue' }, attesa ? `Prova ${p.numero}, scaduta: aspetta la tua decisione` : viva ? `Prova ${p.numero}, mancano ${durata(p.fine - ora)}` : `Prova ${p.numero}, ${p.stato} ${quando(p.chiusura)}`),
        h('p', { class: 'cifra' }, eu(p.valore)),
        h('p', { class: tono(p.guadagno) }, `${segno(p.guadagno, eu)} (${segno(p.guadagnoPct, x => fmt(x, 1))}%) su ${eu(p.budget, 0)}`),
        h('p', { class: 'confronto' }, conf),
        viva ? h('p', { class: 'confronto tenue' }, p.btc > 0 ? `Ha ${eu(p.euro)} e ${fmt(p.btc, 5)} di ${p.nomeMercato}.` : `Ha ${eu(p.euro)}, niente investito.`) : null),
      grafico(p)),
    h('p', { class: 'pensiero' }, h('strong', {}, viva ? 'Cosa sta facendo: ' : 'Com’è finita: '), p.pensiero),
    viva && p.notaTranche ? h('p', { class: 'pensiero tenue' }, h('strong', {}, `Parti del budget (${p.sbloccate} su 3 in uso): `), p.notaTranche) : null,
    attesa ? h('div', { class: 'decisione' },
      h('p', {}, h('strong', {}, 'Serve una decisione. '), `Perdita attuale ${fmt(Math.max(0, -p.guadagnoPct), 1)}%, il tuo limite era ${fmt(p.perditaMaxPct, 1)}%. Il bot non ha venduto.`),
      h('div', { class: 'azioni' },
        h('button', { 'data-chiave': 'chiudi-' + p.id, onclick: async () => {
          if (!confirm(`Vendo tutto adesso e chiudo la prova di ${p.nome}? Il risultato è ${segno(p.guadagno, eu)}.`)) return;
          try { await manda('/api/ferma', { id: p.id }); } catch (e) { alert(e.message); } aggiorna(true);
        } }, 'Vendi tutto e chiudi'),
        h('label', {}, 'Oppure dagli altre ', h('select', { id: 'proroga-' + p.id }, ...[[2, '2 ore'], [6, '6 ore'], [12, '12 ore'], [24, '24 ore'], [48, '48 ore']].map(([o, n]) => h('option', { value: o, selected: o === 24 }, n)))),
        h('button', { class: 'secondario', 'data-chiave': 'proroga-' + p.id, onclick: async () => {
          try { await manda('/api/prolunga', { id: p.id, ore: +$('proroga-' + p.id).value }); } catch (e) { alert(e.message); } aggiorna(true);
        } }, 'Dai più tempo'))) : null,
    p.errore ? h('p', { class: 'pensiero giu' }, p.errore) : null,
    h('div', { class: 'piede' }, operazioni(p),
      viva && !attesa ? h('button', { class: 'leggero', 'data-chiave': 'stop-' + p.id, onclick: async () => {
        if (!confirm(`Fermo ${p.nome} adesso? Venderà tutto e la prova non potrà riprendere.`)) return;
        try { await manda('/api/ferma', { id: p.id }); } catch (e) { alert(e.message); } aggiorna(true);
      } }, 'Ferma la prova') : null));
}

function cartaStrategia(s) {
  if (s.errore) return h('div', { class: 'strategia' }, h('h3', {}, s.file), h('p', { class: 'giu' }, 'Non funziona: ' + s.errore));
  return h('div', { class: 'strategia' },
    h('div', {}, h('h3', {}, s.nome), h('small', {}, 'versione ' + s.versione)),
    h('div', {}, h('p', {}, s.inBreve), h('p', { class: 'quando' }, `${s.bene} ${s.male} Usa: ${s.fonti}.${s.soloCripto ? ' Solo sulle cripto.' : ''}`)),
    h('button', { 'data-chiave': 'via-' + s.file, onclick: async e => {
      const b = e.target; b.disabled = true;
      try { await manda('/api/lancia', { strategia: s.file, mercato: $('mercato-solo').value, ...condizioni() }); await aggiorna(true); $('corso').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
      catch (x) { alert(x.message); }
      b.disabled = false;
    } }, 'Lancia da sola'));
}

// Classifica: media di ogni strategia su tutti i mercati, oppure le singole prove di un mercato o di una strategia.
let scelta = null, filtroM = '', filtroS = '';
const pc = (x, k = 2) => x == null ? 'n/d' : segno(x, v => fmt(v, k)) + '%', viva = p => p.stato === 'in corso' || p.stato === 'in attesa';
const media = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null, nomeM = id => (ultimo && (ultimo.mercati.find(m => m.id === id) || {}).nome) || id;
const statoBreve = p => p.stato === 'in corso' ? (p.investita ? 'investita' : 'aspetta di comprare') : p.stato;
function tabella(testate, righe) { return h('div', { class: 'scorri' }, h('table', { class: 'classifica' }, h('thead', {}, h('tr', {}, ...testate.map(([t, n]) => h('th', { class: n ? 'n' : null }, t)))), h('tbody', {}, ...righe))); }
function medieStrategie(gara) {
  const caso = new Map(gara.filter(p => p.file.startsWith('moneta-')).map(p => [p.mercato, p.guadagnoPct])), g = new Map();
  for (const p of gara) { const k = p.nome + ' v' + p.versione; if (!g.has(k)) g.set(k, []); g.get(k).push(p); }
  return [...g].map(([nome, l]) => { const ord = l.slice().sort((a, b) => b.guadagnoPct - a.guadagnoPct); return { nome, chiave: l[0].nome, n: l.length, media: media(l.map(p => p.guadagnoPct)), fermo: media(l.map(p => p.guadagnoPct - p.fermoPct)), caso: l[0].file.startsWith('moneta-') ? null : media(l.filter(p => caso.has(p.mercato)).map(p => p.guadagnoPct - caso.get(p.mercato))), positivi: l.filter(p => p.guadagnoPct > 0).length, comm: l.reduce((a, p) => a + p.commissioni, 0), calo: media(l.map(p => p.caloMaxPct)), op: l.reduce((a, p) => a + p.acquisti + p.vendite, 0), migliore: ord[0] }; }).sort((a, b) => b.media - a.media);
}
function classifica(gara) {
  if (!filtroM && !filtroS) return [tabella([['#', 1], ['Strategia'], ['Media', 1], ['Contro compra e tieni', 1], ['Contro Moneta', 1], ['In guadagno', 1], ['Mercato migliore'], ['Commissioni', 1], ['Calo massimo medio', 1], ['Operazioni', 1]],
    medieStrategie(gara).map((x, i) => h('tr', {}, h('td', { class: 'n' }, String(i + 1)), h('td', {}, h('button', { class: 'leggero', 'data-chiave': 'med-' + x.nome, onclick: () => { filtroS = x.chiave; aggiorna(true); } }, x.nome)),
      h('td', { class: 'n forte ' + tono(x.media) }, pc(x.media)), h('td', { class: 'n ' + tono(x.fermo) }, pc(x.fermo)), h('td', { class: 'n ' + tono(x.caso || 0) }, x.caso === null ? '' : pc(x.caso)), h('td', { class: 'n' }, `${x.positivi} su ${x.n}`), h('td', {}, `${nomeM(x.migliore.mercato)} `, h('span', { class: 'inline ' + tono(x.migliore.guadagnoPct) }, pc(x.migliore.guadagnoPct))),
      h('td', { class: 'n' }, eu(x.comm)), h('td', { class: 'n' }, fmt(x.calo, 1) + '%'), h('td', { class: 'n' }, String(x.op))))),
    h('p', { class: 'tenue sotto-tabella' }, 'Ogni riga è la media dei portafogli di quella strategia, uno per mercato. La Moneta decide a caso: chi non la supera non ha dimostrato nulla. Chi non ha ancora operato resta a zero. Premi un nome per vedere i singoli mercati.')];
  const ord = gara.filter(p => (!filtroM || p.mercato === filtroM) && (!filtroS || p.nome === filtroS)).sort((a, b) => b.guadagnoPct - a.guadagnoPct || a.numero - b.numero);
  if (!ord.length) return [h('p', { class: 'tenue vuoto' }, 'Nessuna prova con questi filtri.')];
  return [tabella([['#', 1], [filtroS && !filtroM ? 'Mercato' : 'Strategia'], ['Rendimento', 1], ['Compra e tieni', 1], ['Differenza', 1], ['Commissioni', 1], ['Calo massimo', 1], ['Operazioni', 1], ['Stato']],
    ord.map((p, i) => h('tr', { class: p.id === scelta ? 'scelta-riga' : null }, h('td', { class: 'n' }, String(i + 1)),
      h('td', {}, h('button', { class: 'leggero', 'data-chiave': 'riga-' + p.id, 'aria-expanded': String(p.id === scelta), onclick: async () => { scelta = scelta === p.id ? null : p.id; await aggiorna(true); if (scelta) $('dettaglio').scrollIntoView({ block: 'nearest' }); } }, filtroS && !filtroM ? nomeM(p.mercato) : `${p.nome} v${p.versione}`), p.conGruppo ? h('span', { class: 'tenue' }, `partita dopo, ${quando(p.inizio)}`) : null),
      h('td', { class: 'n forte ' + tono(p.guadagnoPct) }, pc(p.guadagnoPct)), h('td', { class: 'n' }, pc(p.fermoPct)), h('td', { class: 'n ' + tono(p.guadagnoPct - p.fermoPct) }, pc(p.guadagnoPct - p.fermoPct)),
      h('td', { class: 'n' }, eu(p.commissioni)), h('td', { class: 'n' }, fmt(p.caloMaxPct, 1) + '%'), h('td', { class: 'n' }, String(p.acquisti + p.vendite)), h('td', {}, p.errore ? h('span', { class: 'giu' }, 'errore') : statoBreve(p))))),
    h('p', { class: 'tenue sotto-tabella' }, 'Premi un nome per vedere grafico, operazioni e motivo dell’ultima scelta.')];
}
function opzioni(id, voci, valore) { metti(id, JSON.stringify([voci, valore]), () => voci.map(([v, n]) => h('option', { value: v, selected: v === valore }, n))); $(id).value = valore; }

const firme = {};
function metti(id, firma, crea) { // ridisegna solo ciò che è cambiato, senza perdere il fuoco
  if (firme[id] === firma) return;
  firme[id] = firma;
  const chiave = document.activeElement && document.activeElement.dataset.chiave;
  $(id).replaceChildren(...crea());
  if (chiave) { const b = [...$(id).querySelectorAll('[data-chiave]')].find(b => b.dataset.chiave === chiave); if (b) b.focus({ preventScroll: true }); }
}

const VERSIONE = document.querySelector('meta[name=versione]').content;
const scrivendo = () => /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
let ultimo = null, inCorso = false, ancora = false;
async function aggiorna(subito) {
  if (!subito && (document.hidden || document.querySelector('#dettaglio svg:hover'))) return; // non muovere il grafico mentre lo leggi
  if (inCorso) { ancora = ancora || subito; return; }
  inCorso = true; try { await disegnaPagina(); } finally { inCorso = false; } if (ancora) { ancora = false; await aggiorna(true); }
}
async function disegnaPagina() {
  let s, d = null;
  try { const r = await fetch('/api/stato'); if (!r.ok) throw 0; s = await r.json(); if (scelta && s.gara.some(p => p.id === scelta)) d = await fetch('/api/prova?id=' + encodeURIComponent(scelta)).then(r => r.ok ? r.json() : null); }
  catch { $('avviso').hidden = false; $('avviso').textContent = 'L’app non risponde. Quando riparte, i bot riprendono da dove erano.'; return; }
  if (s.versioni[0].v !== VERSIONE && !scrivendo()) return location.reload(); // l'app è stata aggiornata: ricarico la pagina nuova
  ultimo = s; $('avviso').hidden = !s.errore;
  metti('versioni-box', JSON.stringify(s.versioni), () => s.versioni.map((x, i) => h('details', i ? {} : { open: true }, h('summary', {}, `Versione ${x.v}, ${x.data.split('-').reverse().join('/')}${i ? '' : ' (in uso)'}`), h('ul', {}, ...x.novita.map(n => h('li', {}, n))))));
  if (s.errore) $('avviso').textContent = `Non riesco a leggere i prezzi da Kraken (${s.errore}). I bot aspettano, riprovo da solo.`;
  if (s.prezzo) { $('prezzo').textContent = eu(s.prezzo.ultimo, 0); if (s.var24 !== null) $('var').textContent = `${pc(s.var24, 1)} in 24 ore`; }
  $('comm').textContent = `${fmt(s.impostazioni.commissionePct)}%`; $('comm-azioni').textContent = `${fmt(s.impostazioni.commissioneAzioniPct)}%`;
  const vive = s.gara.filter(viva), gara = s.gara;
  $('corso').hidden = !gara.length; $('niente-gara').hidden = !!gara.length; $('scadenza').hidden = !vive.length;
  if (gara.length) {
    const mercati = [...new Set(gara.map(p => p.mercato))], strategie = [...new Set(gara.map(p => p.nome))].sort();
    if (filtroM && !mercati.includes(filtroM)) filtroM = ''; if (filtroS && !strategie.includes(filtroS)) filtroS = '';
    opzioni('filtro-mercato', [['', `Tutti (${mercati.length})`], ...mercati.map(m => [m, nomeM(m)])], filtroM); opzioni('filtro-strategia', [['', `Tutte (${strategie.length})`], ...strategie.map(x => [x, x])], filtroS);
    $('classifica-intro').textContent = vive.length ? `${fmt(vive.length, 0)} prove aperte${gara.length > vive.length ? ` su ${fmt(gara.length, 0)}` : ''}, ${mercati.length === 1 ? 'un mercato' : mercati.length + ' mercati'}. Finiscono ${quando(Math.max(...vive.map(p => p.fine)))}, tra ${durata(Math.max(...vive.map(p => p.fine)) - s.ora)}.` : 'Prove finite: le somme sono nella scheda Analista.';
    const tutto = gara.reduce((a, p) => a + p.valore, 0), messi = gara.reduce((a, p) => a + p.budget, 0), fermo = gara.reduce((a, p) => a + p.fermo, 0);
    metti('numeri-gara', JSON.stringify([tutto, messi, fermo, vive.length]), () => [['Valore di tutti i bot', eu(tutto, 0), `su ${eu(messi, 0)} finti`, ''], ['Media dei bot', pc((tutto / messi - 1) * 100), 'costi compresi', tono(tutto - messi)], ['Compra e tieni', pc((fermo / messi - 1) * 100), 'stessi mercati, senza bot', tono(fermo - messi)], ['In guadagno', `${gara.filter(p => p.guadagnoPct > 0).length} su ${gara.length}`, 'prove', '']].map(([e, v, x, t]) => h('div', { class: 'kpi' }, h('span', { class: 'kpi-e' }, e), h('strong', { class: 'kpi-v ' + t }, v), h('span', { class: 'kpi-s' }, x))));
    metti('classifica', [scelta, filtroM, filtroS].join('|') + JSON.stringify(gara.map(p => [p.id, p.valore, p.fermo, p.stato, p.acquisti + p.vendite, p.caloMaxPct, p.investita])), () => classifica(gara));
  }
  metti('dettaglio', d ? innerWidth + JSON.stringify(d) + Math.floor(s.ora / 60000) : '', () => d ? [scheda(d, s.ora)] : []);
  moduloLancio(s);
  metti('lista-finite', JSON.stringify([s.finite, s.gare]), () => [...s.gare.map(g => apribile('g' + g.gruppo, `Gara del ${quando(g.gruppo)}: ${g.prove} prove, finita ${quando(g.fine)}`, async () => { const r = await fetch('/api/gara?gruppo=' + g.gruppo).then(r => r.json()); return tabella([['Strategia'], ['Mercati', 1], ['Media', 1], ['Contro compra e tieni', 1], ['Contro Moneta', 1]], medieStrategie(r.gara).map(x => h('tr', {}, h('td', {}, x.nome), h('td', { class: 'n' }, String(x.n)), h('td', { class: 'n ' + tono(x.media) }, pc(x.media)), h('td', { class: 'n ' + tono(x.fermo) }, pc(x.fermo)), h('td', { class: 'n' }, x.caso === null ? '' : pc(x.caso))))); })),
    ...s.finite.map(p => apribile('f' + p.id, `Prova ${p.numero}, ${p.nome} v${p.versione} su ${nomeM(p.mercato)}: ${pc(p.guadagnoPct)} (compra e tieni ${pc(p.fermoPct)}), ${p.stato}`, async () => scheda(await fetch('/api/prova?id=' + encodeURIComponent(p.id)).then(r => r.json()), ultimo.ora)))]);
  $('finite').hidden = !s.finite.length && !s.gare.length;
  metti('strategie', JSON.stringify(s.strategie), () => s.strategie.filter(x => !x.superata).map(cartaStrategia));
  const inAttesa = vive.filter(p => p.stato === 'in attesa').length;
  $('badge-bot').hidden = !inAttesa; $('badge-bot').textContent = inAttesa;
}
function apribile(chiave, titolo, contenuto) { // il contenuto si chiede solo quando apri
  const carica = async e => { if (e.dataset.pieno) return; e.dataset.pieno = 1; try { e.append(await contenuto()); } catch { delete e.dataset.pieno; } };
  const d = h('details', { open: aperti.has(chiave), ontoggle: e => { if (e.target !== d) return; if (d.open) { aperti.add(chiave); carica(d); } else aperti.delete(chiave); } }, h('summary', { 'data-chiave': chiave }, titolo)); return d;
}

// ---------- lancio di gruppo e scadenza ----------
const scelti = () => [...document.querySelectorAll('#scelta-mercati input:checked')].map(i => i.value);
const oreScelte = () => $('durata').value === 'altra' ? +$('ore-altra').value : +$('durata').value;
function contaPartenze() {
  if (!ultimo) return; const m = scelti().map(id => ultimo.mercati.find(x => x.id === id)).filter(Boolean), st = ultimo.strategie.filter(x => !x.superata && !x.errore && x.disponibile), aperte = new Set(ultimo.gara.filter(viva).map(p => p.nome + '|' + p.mercato));
  let n = 0, gia = 0; for (const x of st) for (const y of m) { if (x.soloCripto && y.tipo === 'azione') continue; if (aperte.has(x.nome + '|' + y.id)) gia++; else n++; }
  $('avvia-tutte').disabled = !n || !ultimo.prezzo; $('avvia-tutte').textContent = n ? `Avvia ${n} prove insieme` : 'Niente da avviare';
  const pochi = m.filter(x => !x.pronto).length;
  $('conto-lancio').textContent = !m.length ? 'Scegli almeno un mercato.' : [n ? `${st.length} strategie su ${m.length} ${m.length === 1 ? 'mercato' : 'mercati'}, ${eu(n * (+$('importo').value || 0), 0)} finti in tutto.` : '', gia ? `${gia} sono già in corso e non si ripetono.` : '', pochi ? `${pochi} ${pochi === 1 ? 'mercato non ha' : 'mercati non hanno'} ancora un prezzo affidabile: aspetta qualche secondo.` : ''].filter(Boolean).join(' ');
}
function moduloLancio(s) {
  const gruppi = [['cripto', 'Cripto'], ['azione', 'Azioni, indici e oro']];
  metti('partenza-box', JSON.stringify(s.partenza), () => !s.partenza || !['programmata', 'saltata'].includes(s.partenza.stato) ? [] : s.partenza.stato === 'saltata' ? [h('p', {}, 'La partenza programmata non è avvenuta. ' + s.partenza.nota)] : [h('p', {}, h('strong', {}, `La gara parte da sola: ${quando(s.partenza.quando)}. `), `Dura ${s.partenza.ore / 24} giorni, su tutti i mercati.`), h('button', { onclick: async () => { if (!confirm('Annullo la partenza programmata?')) return; try { await manda('/api/annulla-partenza', {}); } catch (e) { alert(e.message); } aggiorna(true); } }, 'Annulla la partenza')]);
  metti('scelta-mercati', JSON.stringify(s.mercati.map(m => [m.id, m.nome])), () => gruppi.map(([t, n]) => h('fieldset', {}, h('legend', {}, n), ...s.mercati.filter(m => m.tipo === t).map(m => h('label', { class: 'spunta' }, h('input', { type: 'checkbox', value: m.id, checked: true, 'data-tipo': t, onchange: contaPartenze }), m.nome)))));
  if (!$('mercato-solo').options.length) $('mercato-solo').append(...s.mercati.map(m => h('option', { value: m.id }, m.nome)));
  contaPartenze();
}
for (const [id, t] of [['m-tutti', null], ['m-cripto', 'cripto'], ['m-azioni', 'azione']]) $(id).addEventListener('click', () => { document.querySelectorAll('#scelta-mercati input').forEach(i => { i.checked = !t || i.dataset.tipo === t; }); contaPartenze(); });
$('durata').addEventListener('change', () => { $('campo-ore').hidden = $('durata').value !== 'altra'; });
$('importo').addEventListener('input', contaPartenze);
$('filtro-mercato').addEventListener('change', e => { filtroM = e.target.value; scelta = null; e.target.blur(); aggiorna(true); }); $('filtro-strategia').addEventListener('change', e => { filtroS = e.target.value; scelta = null; e.target.blur(); aggiorna(true); });
function condizioni() {
  const budget = +$('importo').value, perdita = +$('perdita').value, ore = oreScelte();
  if (!(budget >= 30 && budget <= 1000000)) throw new Error('L’importo deve essere tra 30 e 1.000.000 €.');
  if (!(perdita >= 0.5 && perdita <= 90)) throw new Error('La perdita massima deve essere tra 0,5% e 90%.');
  if (!(ore >= 1 && ore <= 744)) throw new Error('La durata deve essere tra 1 ora e 31 giorni (744 ore).');
  return { budget, perdita, ore };
}
const perCampo = t => { const d = new Date(t - new Date(t).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
async function nuovaScadenza(fine) {
  try { const r = await manda('/api/scadenza', { fine }); $('esito-scadenza').textContent = `Fatto: ${r.cambiate} prove finiscono ${quando(r.fine)}.`; } catch (e) { $('esito-scadenza').textContent = e.message; }
  await aggiorna(true);
}
const fineAttuale = () => Math.max(...ultimo.gara.filter(viva).map(p => p.fine));
for (const b of document.querySelectorAll('[data-sposta]')) b.addEventListener('click', () => nuovaScadenza(fineAttuale() + b.dataset.sposta * 3600_000));
$('nuova-fine').addEventListener('focus', () => { if (!$('nuova-fine').value && ultimo) $('nuova-fine').value = perCampo(fineAttuale()); });
$('cambia-fine').addEventListener('click', () => { const t = new Date($('nuova-fine').value).getTime(); if (!t) { $('esito-scadenza').textContent = 'Scegli prima data e ora.'; return; } nuovaScadenza(t); });
$('chiudi-tutte').addEventListener('click', async () => {
  const n = ultimo.gara.filter(viva).length; if (!confirm(`Chiudo adesso tutte le ${n} prove aperte? Ogni bot vende tutto e non può riprendere.`)) return;
  try { const r = await manda('/api/chiudi-tutte', { conferma: true }); $('esito-tutte').textContent = `Chiuse ${r.chiuse} prove.${r.rimandate ? ` Altre ${r.rimandate} si chiudono appena il loro mercato ha un prezzo affidabile.` : ''}`; } catch (e) { alert(e.message); }
  await aggiorna(true);
});

// ---------- schede in basso ----------
const SCHEDE = ['bot', 'mercati', 'analisi', 'gemini', 'social', 'pareri', 'simulazione', 'laboratorio'];
function mostra(nome, spostaFuoco) {
  if (nome === 'settori') { nome = 'analisi'; window.APRI_SETTORI = true; } // vecchio indirizzo
  if (!SCHEDE.includes(nome)) nome = 'bot';
  for (const n of SCHEDE) {
    $('scheda-' + n).hidden = n !== nome;
    const t = $('tab-' + n); t.setAttribute('aria-selected', String(n === nome)); t.tabIndex = n === nome ? 0 : -1;
    if (n === nome && spostaFuoco) t.focus();
  }
  $('tab-' + nome).scrollIntoView({ block: 'nearest', inline: 'center' }); // sul telefono la barra scorre
  if (location.hash !== '#' + nome) history.replaceState(null, '', '#' + nome);
  dispatchEvent(new Event('scheda')); dispatchEvent(new Event('resize')); // i grafici si ridisegnano con la larghezza giusta
}
for (const n of SCHEDE) {
  $('tab-' + n).addEventListener('click', () => { mostra(n); scrollTo(0, 0); });
  $('tab-' + n).addEventListener('keydown', e => {
    const i = SCHEDE.indexOf(n), k = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (k) { e.preventDefault(); mostra(SCHEDE[(i + k + SCHEDE.length) % SCHEDE.length], true); }
  });
}
$('avvia-tutte').addEventListener('click', async e => {
  const b = e.currentTarget; if (b.disabled) return; b.disabled = true; $('esito-tutte').textContent = 'Avvio…';
  try { const r = await manda('/api/lancia-tutte', { ...condizioni(), mercati: scelti() });
    $('esito-tutte').textContent = [r.lanciate.length ? `Partite ${r.lanciate.length} prove.` : 'Nessuna nuova partenza.', r.saltate.length ? `${r.saltate.length} erano già in corso.` : '', r.nonCollegate.length ? `${r.nonCollegate.join(', ')}: non collegato, partirà da solo quando la chiave funziona.` : '', r.errori.length ? 'Non partite: ' + r.errori.slice(0, 5).join('; ') : ''].filter(Boolean).join(' ');
    await aggiorna(true); }
  catch (x) { $('esito-tutte').textContent = x.message; }
  contaPartenze();
});
$('versione').addEventListener('click', e => { e.preventDefault(); mostra('bot'); $('versioni').scrollIntoView(); });
addEventListener('hashchange', () => mostra(location.hash.slice(1)));
mostra(location.hash.slice(1));
aggiorna(true); setInterval(() => aggiorna(), 10000); document.addEventListener('visibilitychange', () => { if (!document.hidden) aggiorna(); });
let attesa; addEventListener('resize', () => { clearTimeout(attesa); attesa = setTimeout(() => aggiorna(true), 200); });
