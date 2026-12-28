'use strict';
// Scheda Simulazione: dati storici raccolti e risultati dell'allenamento. Usa $, h, fmt, metti, tabella, manda, quando (app.js).
const NOMI_FONTI = { binance: 'Prezzi (Binance Vision)', bce: 'Cambio euro-dollaro (BCE)', fng: 'Indice paura/avidità (alternative.me)', hn: 'Titoli di Hacker News', gdelt: 'Notizie dal mondo (GDELT)' };
function archivioVista(a) {
  const oggi = Date.now(), q = a.totale ? a.fatti / a.totale : 0, anni = Object.entries(a.anni), stato = a.fatti === a.totale ? 'Tutto scaricato.' : a.acceso ? 'Scaricamento in corso.' : 'In pausa.';
  return [h('div', { class: 'pannello' }, h('p', {}, h('strong', {}, stato), ` ${fmt(a.fatti, 0)} file su ${fmt(a.totale, 0)}, ${fmt(a.byte / 1e6, 1)} MB.`), h('progress', { max: 1, value: q, 'aria-label': 'Avanzamento dello scaricamento' }),
    a.nota ? h('p', { class: 'giu' }, a.nota) : null,
    h('ul', { class: 'spiega' }, ...Object.entries(a.fonti).map(([k, f]) => h('li', {}, h('strong', {}, NOMI_FONTI[k] + ': '), `${fmt(f.fatti, 0)} di ${fmt(f.totale, 0)}`, a.errori[k] && a.fermi[k] > oggi ? `. ${a.errori[k]}: riprovo ${quando(a.fermi[k])}` : ''))),
    a.fatti === a.totale ? null : h('button', { class: 'secondario', 'data-chiave': 'archivio', onclick: async e => { e.target.disabled = true; try { await manda('/api/archivio', { acceso: !a.acceso }); } finally { simulazioneVista(); } } }, a.acceso ? 'Metti in pausa' : 'Scarica i dati')),
  anni.length ? tabella([['Anno'], ['Mercati', 1], ['Ore di prezzi', 1], ['Ore mancanti', 1], ['Ore con notizie', 1], ['Titoli Hacker News', 1], ['Giorni di indice', 1], ['Uso']],
    anni.map(([y, x]) => { const p = Object.entries(x.prezzi).filter(([k, v]) => k !== 'EUR' && v.ore), ore = p.reduce((s, [, v]) => s + v.ore, 0); return h('tr', {}, h('td', {}, y), h('td', { class: 'n' }, String(p.length)), h('td', { class: 'n' }, fmt(ore, 0)), h('td', { class: 'n' }, fmt(p.reduce((s, [, v]) => s + v.buchi, 0), 0)), h('td', { class: 'n' }, fmt(x.notizieOre, 0)), h('td', { class: 'n' }, fmt(x.storie, 0)), h('td', { class: 'n' }, fmt(x.indiceGiorni, 0)), h('td', {}, +y > a.liberoFino ? 'chiuso' : 'allenamento')); })) : null,
  h('p', { class: 'tenue sotto-tabella' }, 'Delle notizie si tengono solo ora, quantità, tono e temi, mai i testi. I social non hanno uno storico libero: le strategie che li usano non si possono valutare sul passato. Dati dei prezzi: Binance Vision, solo per uso personale.')].filter(Boolean);
}
async function simulazioneVista() {
  if ($('scheda-simulazione').hidden || document.hidden) return;
  try { const v = await fetch('/api/simulazione').then(r => r.json()); if (v.archivio) metti('archivio-box', JSON.stringify(v.archivio), () => archivioVista(v.archivio)); } catch { /* app spenta: lo dice già l'avviso */ }
}
addEventListener('scheda', simulazioneVista); setInterval(simulazioneVista, 20000); simulazioneVista();
