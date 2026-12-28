'use strict';
// Scheda Gemini: funziona?, cosa pensa, cosa ha deciso, e la chat. Tutto passa da h(), che scrive solo testo.
const PRONTE = ['Cosa sta funzionando meglio?', 'Cosa stai pensando adesso?', 'Quali mercati sono più stabili?', 'Dove hai sbagliato finora?'];
let attende = null;
const kpiG = (e, v, s, c = '') => h('div', { class: 'kpi' }, h('span', { class: 'kpi-e' }, e), h('strong', { class: 'kpi-v ' + c }, v), h('span', { class: 'kpi-s' }, s));
function statoGemini(v) {
  const c = v.collegamento, ok = c.stato === 'collegato';
  return [h('div', { class: 'gemini-riga' }, h('span', { class: 'stato ' + (ok ? 'attiva' : 'errore') }, ok ? 'Funziona' : c.stato), h('span', { class: 'tenue' }, c.ultimoOk ? `Ultima risposta riuscita: ${quando(c.ultimoOk)}.` : 'Non ha ancora risposto.'), h('span', { class: 'tenue' }, `Domande tue oggi: ${c.chatOggi} su ${c.chatGiorno}.`), c.risposto ? h('span', { class: 'tenue' }, `Ha risposto: ${c.risposto}.`) : null),
    c.nota ? h('p', { class: ok ? 'tenue' : 'giu' }, c.nota) : null].filter(Boolean);
}
function messaggi(v) {
  const l = v.scambi.flatMap(x => [h('div', { class: 'bolla mia' }, h('p', {}, x.domanda)), h('div', { class: 'bolla' }, h('span', { class: 'tenue' }, `Gemini, ${quando(x.t)}`), ...x.risposta.split(/\n+/).filter(Boolean).map(r => h('p', {}, r)))]);
  if (attende) l.push(h('div', { class: 'bolla mia' }, h('p', {}, attende)), h('div', { class: 'bolla' }, h('p', { class: 'tenue' }, 'Sta rispondendo…')));
  return l.length ? l : [h('p', { class: 'tenue vuoto' }, 'Nessuna domanda finora. Scrivine una o usa quelle pronte qui sotto.')];
}
function lavoro(v) {
  const c = v.collegamento, p = v.portafogli, m = p.length ? p.reduce((a, x) => a + x.guadagnoPct, 0) / p.length : null, f = p.length ? p.reduce((a, x) => a + x.fermoPct, 0) / p.length : null;
  return [h('div', { class: 'kpi-griglia kpi4' }, kpiG('Prossima analisi', !v.prossima ? 'nessuna' : v.staPensando ? 'in corso' : new Date(v.prossima).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }), v.prossima ? 'ogni 30 minuti circa' : 'parte con la gara'), kpiG('Analisi di oggi', `${c.domandeOggi} su ${c.limiteGiorno}`, 'separate dalle tue domande'),
      kpiG('I suoi portafogli', p.length ? pc(m) : 'n/d', p.length ? `media su ${p.length} mercati` : 'non è in gara', tono(m || 0)), kpiG('Compra e tieni', p.length ? pc(f) : 'n/d', 'stessi mercati', tono(f || 0))),
    h('div', { class: 'pensa' }, h('span', { class: 'pensa-e' }, c.pensiero ? `Ultimo pensiero, ${quando(c.pensiero.t)}` : 'Ultimo pensiero'), h('p', {}, c.pensiero ? c.pensiero.testo : 'Il primo arriva pochi minuti dopo la partenza della gara.')),
    c.ultimoErrore ? h('p', { class: 'tenue' }, `Ultimo problema, ${quando(c.ultimoErrore.t)}: ${c.ultimoErrore.testo}`) : null,
    h('h3', { class: 'titoletto' }, 'Ultime decisioni'),
    ...(v.decisioni.length ? v.decisioni.map(d => h('article', { class: 'art ' + (d.azione === 'compra' ? 'pos' : d.azione === 'vendi' ? 'neg' : 'neu') },
      h('div', { class: 'art-riga' }, h('strong', {}, `${d.nomeMercato}: ${d.azione === 'aspetta' ? 'aspetta' : `${d.azione} il ${fmt(d.quota * 100, 0)}%${d.eseguita ? '' : ' (non eseguito)'}`}`), h('span', { class: 'tenue art-data' }, `${quando(d.t)}, fiducia ${fmt(d.fiducia * 100, 0)}%${d.daAlloraPct == null ? '' : `, prezzo da allora ${pc(d.daAlloraPct, 1)}`}`)), h('p', {}, d.motivo))) : [h('p', { class: 'tenue' }, 'Nessuna decisione ancora.')])].filter(Boolean);
}
let ultimaG = null;
function disegnaGemini(v) {
  if (v) ultimaG = v; if (!ultimaG) return; v = ultimaG;
  metti('gemini-stato', JSON.stringify(v.collegamento), () => statoGemini(v));
  const f = attende + JSON.stringify(v.scambi); if ($('chat-box').dataset.f !== f) { $('chat-box').dataset.f = f; $('chat-box').replaceChildren(...messaggi(v)); $('chat-box').scrollTop = 1e9; }
  metti('gemini-box', JSON.stringify([v.collegamento, v.prossima && Math.floor(v.prossima / 60000), v.staPensando, v.decisioni, v.portafogli]), () => lavoro(v));
}
async function geminiVista() { if ($('scheda-gemini').hidden || document.hidden) return; try { const v = await fetch('/api/gemini').then(r => r.json()); if (v.collegamento) disegnaGemini(v); } catch { /* app spenta */ } }
async function chiediGemini(testo) {
  testo = testo.trim(); if (!testo || attende) return;
  attende = testo; $('esito-chat').textContent = ''; $('domanda').value = ''; $('form-chat').querySelector('button').disabled = true; disegnaGemini();
  try { await manda('/api/chiedi', { domanda: testo }); attende = null; }
  catch (e) { attende = null; $('esito-chat').textContent = e.message; $('domanda').value = testo; }
  $('form-chat').querySelector('button').disabled = false; disegnaGemini(); await geminiVista();
}
$('domande-pronte').append(...PRONTE.map(t => h('button', { class: 'scelta', type: 'button', onclick: () => chiediGemini(t) }, t)));
$('form-chat').addEventListener('submit', e => { e.preventDefault(); chiediGemini($('domanda').value); });
$('domanda').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); chiediGemini($('domanda').value); } });
addEventListener('scheda', geminiVista); setInterval(geminiVista, 15000); geminiVista();
