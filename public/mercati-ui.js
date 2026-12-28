'use strict';
// Scheda Mercati: quali si muovono meno e quali di più. Usa $, h, fmt, eu, pc, tono, dec, metti (app.js) e cambiaMercato (grafici.js).
function tabellaStabilita(l) {
  const con = l.filter(m => m.stabilita), max = Math.max(...con.map(m => m.stabilita.volatilita), 1), gara = l.some(m => m.gara);
  if (!con.length) return [h('p', { class: 'tenue' }, 'Sto leggendo i prezzi degli ultimi 30 giorni: ci vogliono un paio di minuti.')];
  const primo = con[0], ultimo_ = con[con.length - 1];
  return [h('div', { class: 'in-breve' }, h('strong', {}, `Il più stabile è ${primo.nome}: `), `di solito si muove del ${fmt(primo.stabilita.volatilita, 1)}% al giorno. Il più mosso è ${ultimo_.nome}, con il ${fmt(ultimo_.stabilita.volatilita, 1)}%.`),
    tabella([['#', 1], ['Mercato'], ['Prezzo', 1], ['24 ore', 1], ['Movimento tipico al giorno'], ['Calo massimo', 1], ['In 30 giorni', 1], ...(gara ? [['Movimento in gara', 1], ['Calo in gara', 1]] : []), ['Compra/vendi', 1]],
      l.map((m, i) => { const s = m.stabilita; return h('tr', {}, h('td', { class: 'n' }, String(i + 1)), h('td', {}, h('button', { class: 'leggero', 'data-chiave': 'mer-' + m.id, onclick: () => { cambiaMercato(m.id); $('mercato-box').scrollIntoView({ block: 'nearest' }); } }, m.nome), h('span', { class: 'tenue' }, m.vecchio ? 'prezzo non aggiornato' : m.fermo ? 'mercato fermo' : m.tipo === 'azione' ? 'azione o indice' : 'cripto')),
        h('td', { class: 'n' }, m.prezzo ? eu(m.prezzo, dec(m.prezzo)) : 'n/d'), h('td', { class: 'n ' + tono(m.var24 || 0) }, pc(m.var24, 1)),
        h('td', {}, s ? h('div', { class: 'barra-riga' }, h('span', { class: 'barra-m', style: `width:${Math.max(4, s.volatilita / max * 90).toFixed(0)}px` }), fmt(s.volatilita, 1) + '%') : 'n/d'), h('td', { class: 'n' }, s ? '−' + fmt(s.caloMax, 1) + '%' : 'n/d'), h('td', { class: 'n ' + tono(s ? s.variazione : 0) }, s ? pc(s.variazione, 1) : 'n/d'),
        ...(gara ? [h('td', { class: 'n' }, m.gara ? fmt(m.gara.volatilita, 1) + '%' : 'presto'), h('td', { class: 'n' }, m.gara ? '−' + fmt(m.gara.caloMax, 1) + '%' : 'presto')] : []), h('td', { class: 'n' }, m.spreadPct == null ? 'n/d' : fmt(m.spreadPct, 2) + '%')); })),
    h('ul', { class: 'spiega' }, h('li', {}, h('strong', {}, 'Movimento tipico: '), 'quanto cambia il prezzo in un giorno normale, in su o in giù.'), h('li', {}, h('strong', {}, 'Calo massimo: '), 'la discesa più grande dal punto più alto, negli ultimi 30 giorni.'), h('li', {}, h('strong', {}, 'Compra/vendi: '), 'la differenza tra i due prezzi, un costo che i bot pagano davvero.'))];
}
async function mercatiVista() {
  if ($('scheda-mercati').hidden || document.hidden) return;
  try { const v = await fetch('/api/mercati').then(r => r.json()); if (v.mercati) metti('stabilita-box', JSON.stringify(v), () => tabellaStabilita(v.mercati)); } catch { /* app spenta: lo dice già l'avviso */ }
}
addEventListener('scheda', mercatiVista); setInterval(mercatiVista, 20000); mercatiVista();
