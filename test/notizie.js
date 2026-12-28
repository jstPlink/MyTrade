'use strict';
// Umore, articoli, analista, storico e diario: node test/notizie.js
const { fs, path, assert, avvia } = require('./comune'), os = require('os');
avvia('Notizie', async () => {
  // Umore del mercato: punteggio dei titoli, lettura del feed, legame con il prezzo.
  { const S = require('../sentimento');
    assert.equal(S.punteggio('Bitcoin surges to record high'), 1); assert.equal(S.punteggio('Exchange hacked after crash'), -1); assert.equal(S.punteggio('Neutral news'), 0);
    const rss = '<rss><channel><item><title><![CDATA[Bitcoin rallies]]></title><link>https://x/1</link><pubDate>Wed, 23 Dec 2026 10:00:00 +0000</pubDate></item><item><title>Senza data</title><link>https://x/2</link></item></channel></rss>';
    const it = S.leggiRss(rss); assert.equal(it.length, 1); assert.equal(it[0].titolo, 'Bitcoin rallies');
    const g = 86400_000, f = [], p = []; for (let i = 0; i < 80; i++) { f.push({ giorno: i * g, valore: i % 100 }); p.push({ giorno: i * g, chiude: 100 + i }); }
    const a = S.analisi(f, p, [1]); assert.equal(a.righe[0].n, 79); assert(Number.isFinite(a.righe[0].correlazione)); assert(a.verdetto); }
  { const { scrivi } = require('../analista'), g = 86400_000, f = Array.from({ length: 10 }, (_, i) => [i * g, 12 + i]);
    const m = scrivi({ prezzo: 44000, var24hPct: -5, fng: f, analisi: null, titoli: { ultime24h: 5, mediaPunteggio24h: -0.4, totaleRaccolti: 5 }, prove: 1 });
    assert.equal(m.titolo, 'Mercato spaventato'); assert(m.righe.length >= 3 && m.spunti.length >= 3); assert(m.righe.join().includes('44.000'));
    assert(scrivi({ prezzo: null, var24hPct: null, fng: [], analisi: null, titoli: null, prove: 0 }).spunti.length >= 1); }
  // Articoli, settimana ricostruita, durata delle fasi, festività.
  { const N = require('../notizie'), St = require('../storico'), H = 3600_000, G = 86400_000;
    const e = N.valuta('Spot Bitcoin ETFs see record inflows as BlackRock adds'); assert.equal(e.spinta, 'acquisto'); assert(e.tono >= 1); assert(e.temi.includes('etf'));
    const h = N.valuta('Exchange hacked, millions stolen in theft'); assert(h.tono <= -1); assert.equal(h.spinta, 'vendita'); assert(h.parere.length > 20);
    const f = N.leggiFeed('<rss><channel><item><title>Bitcoin falls - CoinDesk</title><link>https://x/1</link><pubDate>Wed, 23 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>');
    assert.equal(f[0].titolo, 'Bitcoin falls'); assert.equal(f[0].fonte, 'CoinDesk');
    const ora = Date.UTC(2026, 11, 23, 12), orarie = Array.from({ length: 24 * 8 }, (_, i) => { const t = ora - (24 * 8 - i) * H, v = 40000 + i * 10; return { t, apre: v, max: v + 5, min: v - 5, chiude: v + 10 }; });
    const arts = [{ id: 'a', t: ora - 30 * H, tono: 2, spinta: 'acquisto', temi: ['etf'] }, { id: 'b', t: ora - 2 * H, tono: -1, spinta: 'vendita', temi: [] }];
    const w = N.settimana(arts, orarie, ora); assert.equal(w.length, 7); assert(w.every(g => Number.isFinite(g.pct) && g.forte)); assert(w.some(g => g.articoli === 1));
    assert(N.reazione({ t: ora - 30 * H }, orarie, ora) > 0); assert.equal(N.reazione({ t: ora - H }, orarie, ora), null);
    const fng = Array.from({ length: 40 }, (_, i) => ({ giorno: i * G, valore: i < 10 ? 10 : i < 15 ? 50 : 15 })), c = fng.map((x, i) => ({ t: x.giorno, apre: 100 + i, max: 102 + i, min: 99 + i, chiude: 101 + i, volume: 1 }));
    const r = St.periodi(fng); assert.deepEqual(r.map(x => x.giorni), [10, 5, 25]);
    const fa = St.analisiFasi(fng, c); assert.equal(fa.corrente.zona, 'paura estrema'); assert.equal(fa.corrente.giorni, 25); assert.equal(fa.storia.periodiPassati, 1); assert.equal(fa.storia.durataMax, 10);
    const dec = []; for (let y = 2020; y <= 2022; y++) for (let t = Date.UTC(y, 10, 1); t < Date.UTC(y + 1, 1, 15); t += G) dec.push({ t, apre: 100, max: 103, min: 99, chiude: 101 + (t % 7), volume: 5 });
    const fe = St.festivita(dec, []); assert.equal(fe.anni.length, 3); assert(fe.anni.every(a => Number.isFinite(a.natale))); assert(fe.ultimoAnno.serie.length > 10); }
  // Diario: archivio che cresce soltanto, senza doppioni, e sopravvive ai riavvii.
  { const { Diario } = require('../diario'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diario-'));
    let d = new Diario(dir); assert.equal(d.archivia('a.jsonl', [{ id: 1 }, { id: 2 }, { id: 1 }], r => r.id), 2);
    d = new Diario(dir); assert.equal(d.archivia('a.jsonl', [{ id: 2 }, { id: 3 }], r => r.id), 1); assert.equal(d.letti('a.jsonl').length, 3);
    fs.appendFileSync(path.join(dir, 'a.jsonl'), 'riga rovinata\n'); assert.equal(d.letti('a.jsonl').length, 3);
    d.aggiungi('note.jsonl', { testo: 'ciao' }); d.scrivi('x.md', 'ok'); assert.equal(fs.readFileSync(path.join(dir, 'x.md'), 'utf8'), 'ok'); }
});
