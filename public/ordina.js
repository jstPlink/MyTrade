'use strict';
// Tabelle ordinabili: clic (o Invio) sull'intestazione di una colonna. Il primo clic mette i numeri dal più alto e i testi dalla A; il secondo inverte.
// Vale per ogni tabella con intestazione, anche quelle disegnate dopo. L'ordine scelto resta quando la pagina ridisegna la stessa tabella.
(() => {
  const scelte = new Map(), ultime = new WeakMap(), MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'], pulisci = s => s.replace(/\s+/g, ' ').trim();
  // Numeri italiani: 1.234,5  +1,3%  −0,9%  12 su 16. Date: 29/12/2026, 10:05 oppure 29/12.
  function valore(td) {
    const t = pulisci(td?.dataset.ordine ?? td?.textContent ?? ''); if (!t || /^([—–-]|n\/d)$/i.test(t)) return null;
    let m = t.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/); if (m) return Date.UTC(m[3] ? +m[3] + (m[3].length === 2 ? 2000 : 0) : 2000, m[2] - 1, +m[1], m[4] || 0, m[5] || 0, m[6] || 0);
    // "lun 29 dic, 10:05" oppure "29 dic 2022, 10:05". Se manca l'anno vale quello che porta la data più vicina a oggi.
    if (m = t.match(/^(?:[a-zìù]{3,9}\.? )?(\d{1,2}) (gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)[a-z]*\.?(?: (\d{4}))?(?:,? (?:alle )?(\d{1,2}):(\d{2}))?/i)) { const d = y => Date.UTC(y, MESI.indexOf(m[2].toLowerCase()), +m[1], m[4] || 0, m[5] || 0), y = new Date().getFullYear(); return m[3] ? d(+m[3]) : [y - 1, y, y + 1].map(d).sort((a, b) => Math.abs(a - Date.now()) - Math.abs(b - Date.now()))[0]; }
    if (m = t.match(/^(\d[\d.]*) su (\d[\d.]*)/)) { const [x, y] = [m[1], m[2]].map(v => +v.replace(/\./g, '')); return y ? x / y : 0; } // "5 su 10", "1 su 200": conta la quota
    // Durate in ore: "3 giorni", "2 g 5 h", "12 ore", "40 min".
    if (/^\d[\d.,]* ?(giorn[io]|g|or[ae]|h|minut[io]|min)\b/i.test(t)) { let tot = 0; for (const x of t.matchAll(/(\d[\d.]*(?:,\d+)?) ?(giorn[io]|g|or[ae]|h|minut[io]|min)\b/gi)) tot += +x[1].replace(/\./g, '').replace(',', '.') * (/^g/i.test(x[2]) ? 24 : /^m/i.test(x[2]) ? 1 / 60 : 1); return tot; }
    if (m = t.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/)) return m[1] * 3600 + m[2] * 60 + +(m[3] || 0);
    if (m = t.match(/^(?:oltre|circa|meno di|più di)?\s*([+\-−–]?)\s*(?:€\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?(?=$|[\s%€×x·(/])/i)) { const n = +(m[2].replace(/\./g, '') + '.' + (m[3] || 0)); const u = t.match(/\d\s*(mila|mln|milion|mrd|miliard)/i), k = !u ? 1 : /mila/i.test(u[1]) ? 1e3 : /^mil?l?ion|mln/i.test(u[1]) ? 1e6 : 1e9; return (/[-−–]/.test(m[1]) ? -n : n) * k; }
    return t.toLocaleLowerCase('it');
  }
  // Colonna vera di ogni intestazione, contando le celle unite. Solo le intestazioni di una colonna sola sono cliccabili.
  function colonne(tab) { const occupate = [], l = []; [...tab.tHead.rows].forEach((r, i) => { let c = 0; for (const th of r.cells) { while (occupate[i]?.[c]) c++; for (let a = 0; a < th.rowSpan; a++) for (let b = 0; b < th.colSpan; b++) (occupate[i + a] ||= [])[c + b] = true; if (th.colSpan === 1 && i + th.rowSpan === tab.tHead.rows.length) l.push([th, c]); c += th.colSpan; } }); return l; }
  const cella = (r, c) => { let k = 0; for (const x of r.cells) { if (c < k + x.colSpan) return x; k += x.colSpan; } }, unita = r => [...r.cells].some(c => c.rowSpan > 1);
  const chiave = tab => { const box = tab.closest('[id]'), firma = pulisci(tab.tHead.textContent) + '|' + pulisci(tab.caption?.textContent || ''); const d = tab.closest('details')?.querySelector('summary[data-chiave]')?.dataset.chiave; return (box ? box.id : '') + '|' + (d || '') + '|' + firma; };
  function ordina(tab) { const s = scelte.get(chiave(tab)); if (!s) return; const segno = s.su ? 1 : -1;
    for (const b of tab.tBodies) { const righe = [...b.rows]; if (righe.length < 2 || righe.some(unita)) continue; const v = righe.map((r, i) => [r, valore(cella(r, s.c)), i]);
      v.sort((x, y) => x[1] === null || y[1] === null ? (x[1] === null) - (y[1] === null) || x[2] - y[2] : (typeof x[1] !== typeof y[1] ? (typeof x[1] === 'number' ? -1 : 1) : segno * (typeof x[1] === 'number' ? x[1] - y[1] : x[1].localeCompare(y[1], 'it'))) || x[2] - y[2]);
      if (v.some((x, i) => x[0] !== righe[i])) { const attivo = document.activeElement; b.append(...v.map(x => x[0])); if (b.contains(attivo)) attivo.focus({ preventScroll: true }); } }
    segna(tab); }
  function segna(tab) { const s = scelte.get(chiave(tab)); for (const [th, c] of colonne(tab)) { const x = s && s.c === c ? (s.su ? 'ascending' : 'descending') : 'none'; if (th.getAttribute('aria-sort') !== x) th.setAttribute('aria-sort', x); } }
  function prepara(tab) { if (!tab.tHead || !tab.tBodies.length || tab.dataset.fissa !== undefined) return;
    for (const [th, c] of colonne(tab)) { if (th.dataset.ordina !== undefined || !pulisci(th.textContent)) continue; th.dataset.ordina = c; th.classList.add('ordinabile'); th.tabIndex = 0; th.title ||= 'Ordina per questa colonna';
      const vai = () => { const k = chiave(tab), s = scelte.get(k); scelte.set(k, s && s.c === c ? { c, su: !s.su } : { c, su: typeof [...tab.tBodies[0].rows].map(r => valore(cella(r, c))).find(x => x !== null) === 'string' }); ordina(tab); };
      th.addEventListener('click', e => { if (!e.target.closest('a,button,input,select')) vai(); }); th.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); vai(); } }); }
    ordina(tab); segna(tab); }
  const tutte = () => { for (const t of document.querySelectorAll('table')) { const n = t.rows.length + ':' + t.innerHTML.length; if (ultime.get(t) === n) continue; prepara(t); ultime.set(t, t.rows.length + ':' + t.innerHTML.length); } };
  const tocca = r => r.target.parentElement?.closest('table') || r.target.closest?.('table') || [...r.addedNodes].some(x => x.nodeType === 1 && (x.matches('table') || x.querySelector('table')));
  let atteso = false; new MutationObserver(l => { if (!atteso && l.some(tocca)) { atteso = true; queueMicrotask(() => { atteso = false; tutte(); }); } }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  const stile = document.createElement('style'); stile.textContent = '.ordinabile{cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:manipulation}.ordinabile::after{content:"↕";opacity:.4;margin-left:.35em;font-weight:400}.ordinabile[aria-sort=ascending]::after{content:"↑";opacity:1;font-weight:700}.ordinabile[aria-sort=descending]::after{content:"↓";opacity:1;font-weight:700}.ordinabile:hover{text-decoration:underline;text-underline-offset:3px}.ordinabile:focus-visible{outline:2px solid currentColor;outline-offset:-2px}'; (document.head || document.documentElement).append(stile);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tutte); else tutte();
})();
