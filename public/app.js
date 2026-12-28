'use strict';
// Sessione scaduta o password cambiata: si torna alla schermata della password.
const fetchVera = window.fetch.bind(window); window.fetch = async (...a) => { const r = await fetchVera(...a); if (r.status === 401) location.reload(); return r; };
const $ = id => document.getElementById(id);
const fmt = (x, k = 2) => x.toLocaleString('it-IT', { minimumFractionDigits: k, maximumFractionDigits: k, useGrouping: 'always' });
const eu = (x, k = 2) => fmt(x, k) + ' €';
const segno = (x, f) => (x > 0 ? '+' : x < 0 ? '−' : '') + f(Math.abs(x));
const quando = t => new Date(t).toLocaleString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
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
  const L = innerWidth <= 760 ? largo - 48 : largo - 48 - 280 - 16, A = 220, sx = 52, dx = 14, su = 10, giu = 24;
  const tutti = p.punti.flatMap(q => [q[1], q[2]]).concat(p.budget);
  let min = Math.min(...tutti), max = Math.max(...tutti);
  const aria = Math.max((max - min) * 0.12, p.budget * 0.004); min -= aria; max += aria;
  const x = t => sx + (t - p.inizio) / (p.fine - p.inizio) * (L - sx - dx);
  const y = v => su + (max - v) / (max - min) * (A - su - giu);
  const linea = i => p.punti.map((q, k) => (k ? 'L' : 'M') + x(q[0]).toFixed(1) + ' ' + y(q[i]).toFixed(1)).join('');
  const passo = [1, 2, 5, 10, 20, 50, 100, 200].find(s => (max - min) / s <= 5) || 500;
  const svg = h('svg', { viewBox: `0 0 ${L} ${A}`, role: 'img', 'aria-label': `Andamento: il bot vale ${eu(p.valore)}, comprando e tenendo Bitcoin ${eu(p.fermo)}` });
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
      h('span', {}, h('i', { class: 'tratto', style: 'border-color:var(--fermo)' }), 'Comprare Bitcoin e tenerlo fermo'),
      p.buchi.length ? h('span', {}, 'Zone grigie: app spenta o senza connessione') : null), tip);
  svg.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect(), vx = (e.clientX - r.left) / r.width * L;
    const q = p.punti.reduce((a, b) => Math.abs(x(b[0]) - vx) < Math.abs(x(a[0]) - vx) ? b : a);
    mirino.setAttribute('x1', x(q[0])); mirino.setAttribute('x2', x(q[0])); mirino.setAttribute('visibility', 'visible');
    tip.replaceChildren(h('div', {}, quando(q[0])),
      h('div', {}, h('i', { style: 'border-color:var(--blu)' }), h('strong', {}, eu(q[1])), ' il bot'),
      h('div', {}, h('i', { style: 'border-color:var(--fermo)' }), h('strong', {}, eu(q[2])), ' tenendolo fermo'),
      h('div', { class: 'tenue' }, 'Bitcoin a ' + eu(q[3], 0)));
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
      h('thead', {}, h('tr', {}, h('th', {}, 'Quando'), h('th', {}, 'Cosa'), h('th', { class: 'n' }, 'Euro'), h('th', { class: 'n' }, 'Prezzo Bitcoin'), h('th', { class: 'n' }, 'Guadagno'), h('th', {}, 'Perché'))),
      h('tbody', {}, ...[...p.operazioni].reverse().map(o => h('tr', {},
        h('td', {}, quando(o.t)), h('td', {}, o.tipo === 'compra' ? 'Compra' : 'Vende'),
        h('td', { class: 'n' }, eu(o.euro)), h('td', { class: 'n' }, eu(o.prezzo, 0)),
        h('td', { class: 'n ' + tono(o.guadagno || 0) }, o.guadagno === undefined ? '' : segno(o.guadagno, eu)), h('td', {}, o.motivo)))))));
  return d;
}

function scheda(p, ora) {
  const attesa = p.stato === 'in attesa', viva = p.stato === 'in corso' || attesa, diff = p.valore - p.fermo;
  const conf = Math.abs(diff) < 0.01 ? 'Finora è pari a comprare Bitcoin e tenerlo fermo.'
    : `${eu(Math.abs(diff))} ${diff > 0 ? 'in più' : 'in meno'} che comprando Bitcoin e tenendolo fermo.`;
  return h('article', { class: 'prova' },
    h('div', { class: 'sopra' },
      h('div', { class: 'dati' },
        h('h3', {}, `${p.nome}, versione ${p.versione}`),
        h('p', { class: 'tenue' }, attesa ? `Prova ${p.numero}, scaduta: aspetta la tua decisione` : viva ? `Prova ${p.numero}, mancano ${durata(p.fine - ora)}` : `Prova ${p.numero}, ${p.stato} ${quando(p.chiusura)}`),
        h('p', { class: 'cifra' }, eu(p.valore)),
        h('p', { class: tono(p.guadagno) }, `${segno(p.guadagno, eu)} (${segno(p.guadagnoPct, x => fmt(x, 1))}%) su ${eu(p.budget, 0)}`),
        h('p', { class: 'confronto' }, conf),
        viva ? h('p', { class: 'confronto tenue' }, p.btc > 0 ? `Ha ${eu(p.euro)} e ${fmt(p.btc, 5)} Bitcoin.` : `Ha ${eu(p.euro)}, nessun Bitcoin.`) : null),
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
    h('div', {}, h('p', {}, s.inBreve), h('p', { class: 'quando' }, `${s.bene} ${s.male} Usa: ${s.fonti}.`)),
    h('button', { 'data-chiave': 'via-' + s.file, onclick: async e => {
      const importo = +$('importo').value, perdita = +$('perdita').value;
      if (!(importo >= 30 && importo <= 1000000)) return alert('L’importo deve essere tra 30 e 1.000.000 €.');
      if (!(perdita >= 0.5 && perdita <= 90)) return alert('La perdita massima deve essere tra 0,5% e 90%.');
      e.target.disabled = true;
      try { await manda('/api/lancia', { strategia: s.file, ore: +$('durata').value, budget: importo, perdita }); await aggiorna(true); $('corso').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
      catch (x) { alert(x.message); }
      e.target.disabled = false;
    } }, 'Lancia questo bot'));
}

// Classifica: le prove aperte insieme alle ultime finite dello stesso lancio.
let scelta = null;
function classifica(gara, ora) {
  const ord = gara.slice().sort((a, b) => b.guadagnoPct - a.guadagnoPct || a.numero - b.numero), pc = (x, k = 2) => segno(x, v => fmt(v, k)) + '%';
  return [h('div', { class: 'scorri' }, h('table', { class: 'classifica' },
    h('thead', {}, h('tr', {}, h('th', { class: 'n' }, '#'), h('th', {}, 'Strategia'), h('th', { class: 'n' }, 'Rendimento'), h('th', { class: 'n' }, 'Contro compra e tieni'), h('th', { class: 'n' }, 'Commissioni'), h('th', { class: 'n' }, 'Calo massimo'), h('th', { class: 'n' }, 'Operazioni'), h('th', {}, 'Stato'))),
    h('tbody', {}, ...ord.map((p, i) => h('tr', { class: p.id === scelta ? 'scelta-riga' : null },
      h('td', { class: 'n' }, String(i + 1)),
      h('td', {}, h('button', { class: 'leggero', 'data-chiave': 'riga-' + p.id, 'aria-expanded': String(p.id === scelta), onclick: () => { scelta = scelta === p.id ? null : p.id; aggiorna(true); } }, `${p.nome} v${p.versione}`), p.conGruppo ? h('span', { class: 'tenue' }, ` partita dopo, ${quando(p.inizio)}`) : null),
      h('td', { class: 'n ' + tono(p.guadagnoPct) }, pc(p.guadagnoPct)), h('td', { class: 'n ' + tono(p.guadagnoPct - p.fermoPct) }, pc(p.guadagnoPct - p.fermoPct)),
      h('td', { class: 'n' }, eu(p.commissioni)), h('td', { class: 'n' }, fmt(p.caloMaxPct, 1) + '%'), h('td', { class: 'n' }, String(p.acquisti + p.vendite)),
      h('td', {}, p.stato === 'in corso' ? (p.btc > 0 ? 'investita' : 'in attesa di comprare') : p.stato)))))),
  h('p', { class: 'tenue' }, 'Premi il nome di una strategia per vedere grafico, operazioni e motivo dell’ultima scelta.')];
}

const firme = {};
function metti(id, firma, crea) { // ridisegna solo ciò che è cambiato, senza perdere il fuoco
  if (firme[id] === firma) return;
  firme[id] = firma;
  const chiave = document.activeElement && document.activeElement.dataset.chiave;
  $(id).replaceChildren(...crea());
  if (chiave) { const b = [...$(id).querySelectorAll('[data-chiave]')].find(b => b.dataset.chiave === chiave); if (b) b.focus({ preventScroll: true }); }
}

async function aggiorna(subito) {
  if (!subito && document.querySelector('.grafico svg:hover')) return; // non muovere il grafico mentre lo leggi
  let s;
  try { s = await fetch('/api/stato').then(r => r.json()); }
  catch { $('avviso').hidden = false; $('avviso').textContent = 'L’app non risponde. Quando riparte, i bot riprendono da dove erano.'; return; }
  $('avviso').hidden = !s.errore;
  $('versione').hidden = false; $('versione').textContent = `v${s.versioni[0].v}`; $('versione').setAttribute('aria-label', `Versione ${s.versioni[0].v}: vedi gli aggiornamenti`);
  metti('versioni-box', JSON.stringify(s.versioni), () => s.versioni.map((x, i) => h('details', i ? {} : { open: true }, h('summary', {}, `Versione ${x.v}, ${x.data.split('-').reverse().join('/')}${i ? '' : ' (in uso)'}`), h('ul', {}, ...x.novita.map(n => h('li', {}, n))))));
  if (s.errore) $('avviso').textContent = `Non riesco a leggere i prezzi da Kraken (${s.errore}). I bot aspettano, riprovo da solo.`;
  if (s.prezzo) {
    $('prezzo').textContent = eu(s.prezzo.ultimo, 0);
    if (s.candele.length >= 96) { const v = (s.prezzo.ultimo / s.candele[0][1] - 1) * 100; $('var').textContent = `${segno(v, x => fmt(x, 1))}% in 24 ore`; }
  }
  $('comm').textContent = `${fmt(s.impostazioni.commissionePct)}%`;
  const vive = s.prove.filter(p => p.stato === 'in corso' || p.stato === 'in attesa'), finite = s.prove.filter(p => p.stato !== 'in corso' && p.stato !== 'in attesa');
  $('finite').hidden = !finite.length;
  const gruppo = vive.reduce((g, p) => Math.max(g, p.gruppo || 0), 0) || (finite[0] && finite[0].gruppo) || 0;
  const gara = s.prove.filter(p => vive.includes(p) || (gruppo && (p.gruppo === gruppo || p.conGruppo === gruppo)));
  $('corso').hidden = !gara.length;
  if (gara.length) {
    const fine = Math.max(...gara.map(p => p.fine));
    $('classifica-intro').textContent = vive.length ? `${vive.length} ${vive.length === 1 ? 'prova aperta' : 'prove aperte'}, mancano ${durata(fine - s.ora)}. Comprando e tenendo Bitcoin: ${segno(gara[0].fermoPct, x => fmt(x, 2))}%.` : 'Prove finite: le somme sono nella scheda Analista.';
    metti('classifica', scelta + JSON.stringify(gara.map(p => [p.id, p.valore, p.fermo, p.stato, p.operazioni.length, p.caloMaxPct])), () => classifica(gara, s.ora));
  }
  const vista = gara.find(p => p.id === scelta);
  metti('dettaglio', vista ? innerWidth + JSON.stringify(vista) + Math.floor(s.ora / 60000) : '', () => vista ? [scheda(vista, s.ora)] : []);
  $('avvia-tutte').disabled = !s.prezzo;
  metti('lista-finite', innerWidth + JSON.stringify(finite), () => finite.slice(0, 60).map(p => h('details', { open: aperti.has('f' + p.id), ontoggle: e => { if (e.target !== e.currentTarget) return; if (e.target.open) { aperti.add('f' + p.id); if (!e.target.querySelector('.prova')) e.target.append(scheda(p, s.ora)); } else aperti.delete('f' + p.id); } }, h('summary', { 'data-chiave': 'fin-' + p.id }, `Prova ${p.numero}, ${p.nome} v${p.versione}: ${segno(p.guadagnoPct, x => fmt(x, 2))}% (compra e tieni ${segno(p.fermoPct, x => fmt(x, 2))}%), ${p.stato}`))));
  metti('strategie', JSON.stringify(s.strategie), () => s.strategie.filter(x => !x.superata).map(cartaStrategia));
  const inAttesa = vive.filter(p => p.stato === 'in attesa').length;
  $('badge-bot').hidden = !inAttesa; $('badge-bot').textContent = inAttesa;
}
// Schede (in basso): analizzare e lanciare, social, pareri.
const SCHEDE = ['bot', 'social', 'pareri'];
function mostra(nome, spostaFuoco) {
  if (!SCHEDE.includes(nome)) nome = 'bot';
  for (const n of SCHEDE) {
    $('scheda-' + n).hidden = n !== nome;
    const t = $('tab-' + n); t.setAttribute('aria-selected', String(n === nome)); t.tabIndex = n === nome ? 0 : -1;
    if (n === nome && spostaFuoco) t.focus();
  }
  if (location.hash !== '#' + nome) history.replaceState(null, '', '#' + nome);
  dispatchEvent(new Event('resize')); // i grafici si ridisegnano con la larghezza giusta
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
  try { const r = await manda('/api/lancia-tutte', { ore: 48, budget: 500, perdita: 10 });
    $('esito-tutte').textContent = [r.lanciate.length ? `Partite ${r.lanciate.length} strategie.` : 'Nessuna nuova partenza.', r.saltate.length ? `${r.saltate.length} erano già in corso.` : '', r.nonCollegate.length ? `${r.nonCollegate.join(', ')}: non collegato, partirà da solo quando aggiungi la chiave.` : '', r.errori.length ? 'Non partite: ' + r.errori.join('; ') : ''].filter(Boolean).join(' ');
    await aggiorna(true); }
  catch (x) { $('esito-tutte').textContent = x.message; }
  b.disabled = false;
});
$('versione').addEventListener('click', e => { e.preventDefault(); mostra('bot'); $('versioni').scrollIntoView(); });
addEventListener('hashchange', () => mostra(location.hash.slice(1)));
mostra(location.hash.slice(1));
aggiorna(); setInterval(() => aggiorna(), 5000);
let attesa; addEventListener('resize', () => { clearTimeout(attesa); attesa = setTimeout(() => aggiorna(true), 200); });
