'use strict';
// Stato delle fonti (scheda Social) e legame tra social, notizie e prezzo (scheda Analista).
// Usa $, h, fmt, segno, tono, quando (app.js) e metti2, kpi (sentimento-ui.js). Tutto passa da h(), che scrive solo testo.
const TEMI_NOMI = { prezzo: 'prezzo', etf: 'ETF e grandi investitori', banche_centrali: 'banche centrali', regole: 'regole', sicurezza: 'truffe e sicurezza', borsa: 'borsa', altcoin: 'altre criptovalute', tecnologia: 'tecnologia' };
const SEGNALI = { 'social-tono': 'Tono dei social', 'social-volume': 'Quantità di post', 'notizie-tono': 'Tono delle notizie', 'notizie-volume': 'Quantità di notizie' };
const STATI = { attiva: 'attiva', errore: 'non risponde', spenta: 'spenta', 'in partenza': 'in partenza' };

function tabellaFonti(v) {
  return [h('div', { class: 'scorri' }, h('table', { class: 'tab-fonti' }, h('thead', {}, h('tr', {}, h('th', {}, 'Fonte'), h('th', {}, 'Stato'), h('th', { class: 'n' }, 'Voci in 24 ore'), h('th', {}, 'Lettura'))),
    h('tbody', {}, ...v.fonti.map(f => h('tr', {}, h('td', {}, f.nome), h('td', {}, h('span', { class: 'stato ' + f.stato.replace(' ', '-') }, STATI[f.stato])), h('td', { class: 'n' }, fmt(f.post24h, 0)),
      h('td', { class: 'tenue' }, f.stato === 'spenta' ? 'Si accende da sola quando le chiavi sono nel file .env.' : [f.errore ? f.errore + '.' : '', f.prossimo ? `Riprovo ${quando(f.prossimo)}.` : f.ultimoOk ? `Ultima ${quando(f.ultimoOk)}${f.ogniMin ? `, ogni ${f.ogniMin} minuti` : ''}.` : '', f.nota].filter(Boolean).join(' '))))))),
  h('p', { class: 'tenue' }, 'X/Twitter non è collegato perché si paga per ogni post letto. Di 4chan e degli altri social mostro solo numeri complessivi.')];
}
function barreOre(serie, nome) {
  const L = 480, A = 90, w = L / serie.length, max = Math.max(1, ...serie.map(s => s[1] || 0));
  const svg = h('svg', { viewBox: `0 0 ${L} ${A}`, class: 'barre-ore', role: 'img', preserveAspectRatio: 'none', 'aria-label': `${nome}: voci per ora nelle ultime 48 ore` });
  serie.forEach(([t, n, to], i) => { if (n) svg.append(h('rect', { x: i * w + .5, y: A - n / max * A, width: w - 1, height: n / max * A, fill: to > .08 ? 'var(--su)' : to < -.08 ? 'var(--giu)' : 'var(--fermo)' }, h('title', {}, `${quando(t)}: ${n} voci`))); });
  return svg;
}
function gruppoSocial(nome, g) {
  const parola = x => x === null ? 'n/d' : x > .08 ? 'positivo' : x < -.08 ? 'negativo' : 'neutro';
  return h('div', { class: 'carta-q' }, h('h3', {}, nome),
    g.pronto ? h('div', { class: 'kpi-griglia' }, kpi('Nelle ultime 24 ore', fmt(g.n24, 0), g.z === null ? '' : g.z >= 2 ? 'ora molto più del solito' : g.z <= -2 ? 'ora molto meno del solito' : 'ritmo normale'), kpi('Tono, ultime 3 ore', parola(g.tono3), `${g.n3} voci`, g.tono3 > .08 ? 'su' : g.tono3 < -.08 ? 'giu' : '')) : h('p', { class: 'tenue' }, g.motivo),
    barreOre(g.serie, nome), h('p', { class: 'tenue' }, 'Una barra per ora, ultime 48 ore. Verde: tono positivo, rosso: negativo.'),
    g.temi.length ? h('div', { class: 'chips' }, ...g.temi.map(([t, n]) => h('span', { class: 'chip tema' }, `${TEMI_NOMI[t] || t}: ${n}`))) : null,
    g.x24 ? h('p', { class: 'tenue' }, `${g.x24} citano o linkano X/Twitter.`) : null);
}
function tabellaLegami(v) {
  const rit = v.correlazioni['social-tono'].map(x => x.ritardo), et = k => k > 0 ? `${k} h prima del prezzo` : k < 0 ? `${-k} h dopo il prezzo` : 'stessa ora';
  const tutte = Object.entries(v.correlazioni), forti = tutte.flatMap(([k, l]) => l.filter(x => x.oltreIlCaso).map(x => ({ k, ...x }))), ok = tutte.some(([, l]) => l.some(x => x.sufficienti));
  const verdetto = !ok ? `Dati insufficienti: servono almeno ${v.minCampioni} ore in comune tra segnale e prezzo.` : !forti.length ? 'Per ora nessun segnale è legato al prezzo più di quanto capiti per caso.' : `Legami oltre il caso: ${forti.map(x => `${SEGNALI[x.k].toLowerCase()} (${et(x.ritardo)})`).join(', ')}. ${forti.some(x => x.ritardo > 0) ? 'Vanno ricontrollati con altri dati prima di fidarsi.' : 'Nessuno arriva prima del prezzo, quindi non aiutano a prevederlo.'}`;
  return [h('div', { class: 'in-breve', style: 'border-color:var(--blu)' }, h('strong', {}, 'In breve: '), verdetto),
    h('div', { class: 'scorri' }, h('table', { class: 'tab-fonti' }, h('thead', {}, h('tr', {}, h('th', {}, 'Segnale'), ...rit.map(k => h('th', { class: 'n' }, et(k))))),
      h('tbody', {}, ...tutte.map(([k, l]) => h('tr', {}, h('td', {}, SEGNALI[k]), ...l.map(x => h('td', { class: 'n ' + (x.oltreIlCaso ? 'forte ' + tono(x.r) : '') }, x.sufficienti && x.r !== null ? segno(x.r, q => fmt(q, 2)) : 'insufficienti', h('br'), h('span', { class: 'tenue' }, `${x.n} ore`)))))))),
    h('p', { class: 'tenue' }, 'Va da −1 a +1: vicino a 0 vuol dire nessun legame. In grassetto solo i valori difficili da ottenere per caso. Il tono è stimato contando parole positive e negative: ironia e doppi sensi lo ingannano.')];
}
async function social() {
  let v; try { v = await fetch('/api/social').then(r => r.json()); } catch { return; }
  if (!v.fonti) return;
  metti2('fonti-box', JSON.stringify(v.fonti), () => tabellaFonti(v));
  metti2('social-box', JSON.stringify([v.social, v.notizie, v.correlazioni]), () => [h('div', { class: 'due' }, gruppoSocial('Social', v.social), gruppoSocial('Notizie', v.notizie)), ...tabellaLegami(v)]);
}
social(); setInterval(social, 60000);

// ---------- collegamenti con chiave (eToro, Gemini) e decisioni dell'agente ----------
const SERVIZI = { etoro: ['eToro', 'Legge i post su Bitcoin, altre criptovalute e principali indici.'], gemini: ['Gemini', 'L’agente che ragiona, concorrente numero 21.'] };
function disegnaCollegamenti(c) {
  return [h('div', { class: 'due' }, ...Object.entries(SERVIZI).map(([k, [nome, cosa]]) => { const s = c[k];
    return h('div', { class: 'carta-q' }, h('h3', {}, nome), h('p', {}, h('span', { class: 'stato ' + (s.stato === 'collegato' ? 'attiva' : ['chiave rifiutata', 'errore', 'limite raggiunto'].includes(s.stato) ? 'errore' : '') }, s.stato)), h('p', { class: 'tenue' }, cosa),
      s.nota ? h('p', {}, s.nota) : null, s.modello ? h('p', { class: 'tenue' }, `Modello ${s.modello}, ${s.domandeOggi} domande oggi su ${s.limiteGiorno}.`) : null,
      h('button', { class: 'secondario', 'data-chiave': 'prova-' + k, onclick: async e => { const b = e.currentTarget; b.disabled = true; b.textContent = 'Provo…'; try { mostraCollegamenti(await manda('/api/prova-collegamento', { servizio: k })); } catch (x) { alert(x.message); } b.disabled = false; b.textContent = 'Prova collegamento'; } }, 'Prova collegamento')); })),
    h('p', { class: 'tenue' }, 'Le chiavi stanno solo nel file .env sul NAS e non compaiono mai qui.')];
}
function mostraCollegamenti(c) { metti2('collegamenti-box', JSON.stringify(c) + Date.now(), () => disegnaCollegamenti(c)); }
let ultimiColl = '';
async function collegamenti() { try { const c = await fetch('/api/collegamenti').then(r => r.json()), f = JSON.stringify(c); if (c.gemini && f !== ultimiColl) { ultimiColl = f; mostraCollegamenti(c); } } catch { /* app spenta */ } }
async function agente() {
  let a; try { a = (await fetch('/api/analista').then(r => r.json())).agente; } catch { return; }
  $('agente').hidden = !a; if (!a) return;
  metti2('agente-box', JSON.stringify(a), () => a.decisioni.length ? a.decisioni.map(d => h('article', { class: 'art ' + (d.azione === 'compra' ? 'pos' : d.azione === 'vendi' ? 'neg' : 'neu') },
    h('div', { class: 'art-riga' }, h('strong', {}, d.azione === 'aspetta' ? 'Aspetta' : `${d.azione === 'compra' ? 'Compra' : 'Vendi'} il ${fmt(d.quota * 100, 0)}%${d.eseguita ? '' : ' (non eseguito)'}`), h('span', { class: 'tenue art-data' }, `${quando(d.t)} · fiducia ${fmt(d.fiducia * 100, 0)}% · Bitcoin a ${eu(d.prezzo, 0)}`)),
    h('p', {}, d.motivo), h('div', { class: 'chips' }, ...d.segnali.map(s => h('span', { class: 'chip tema' }, s.replace(/_/g, ' ')))))) : [h('p', { class: 'tenue' }, 'Nessuna decisione ancora: la prima arriva pochi minuti dopo la partenza.')]);
}
collegamenti(); agente(); setInterval(() => { collegamenti(); agente(); }, 30000);
