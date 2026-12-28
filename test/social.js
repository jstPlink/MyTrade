'use strict';
// Tono, fonti con risposte finte ed errori, correlazione, assenza di dati futuri, eToro con servizio finto: node test/social.js
const { fs, path, assert, cartella, H, Q, T0, finto, avvia } = require('./comune');
const { tono, temi, pertinente, citaX } = require('../tono'), F = require('../fonti'), { Social, correlazione, pearson, anonimo } = require('../social'), { Chiavi, interpreta } = require('../chiavi');
const MIN = 60_000, vera = globalThis.fetch;

avvia('Social', async () => {
  { // Tono
    for (const s of ['Bitcoin to the moon, so bullish 🚀', 'Bitcoin vola, nuovo record storico', 'Great rally, buying more BTC']) assert(tono(s) > .2, s);
    for (const s of ['Bitcoin crash, I lost everything', 'Exchange hacked, panic selling', 'Bitcoin crolla, paura sui mercati', 'This is a bull trap']) assert(tono(s) < -.2, s + tono(s));
    assert(tono('not bullish at all on bitcoin') < tono('bullish on bitcoin')); assert.equal(tono(''), 0); assert.equal(tono('Bitcoin block 900000'), 0); assert(Math.abs(tono('moon '.repeat(500))) <= 1);
    assert(pertinente('I bought bitcoin today')); assert(!pertinente('My cat sleeps')); assert(citaX('look https://x.com/a/status/1')); assert(!citaX('box.com is ok')); assert(Array.isArray(temi('ETF inflows'))); }
  { // Fonti pubbliche: risposta giusta, pagina ostile, limite di richieste, risposta rotta
    const visti = []; let modo = 'ok'; const t = new Date().toISOString();
    globalThis.fetch = async (url, o) => { visti.push(String(url)); if (modo === '429') return new Response('', { status: 429, headers: { 'retry-after': '120' } }); if (modo === 'rotta') return new Response('<html>errore'); if (modo === 'giu') throw new TypeError('fetch failed');
      if (/mastodon/.test(url)) return new Response(JSON.stringify([{ uri: 'u1', created_at: t, account: { acct: 'mario.rossi', bot: false }, content: '<p>Bitcoin <script>alert(1)</script>bullish</p>' }, { uri: 'u2', created_at: t, account: { acct: 'robot', bot: true }, content: 'bitcoin' }]));
      if (/4cdn/.test(url)) return new Response(JSON.stringify([{ threads: [{ no: 1, sticky: 1, time: 1, com: 'bitcoin' }, { no: 2, time: Date.now() / 1000 | 0, sub: 'BTC', com: 'bitcoin crash', name: 'Anon', last_replies: [{ no: 3, time: Date.now() / 1000 | 0, com: 'cats' }] }] }]));
      if (/newstories/.test(url)) return new Response('[7,8]'); if (/item/.test(url)) return new Response(JSON.stringify({ id: +/(\d+)\.json/.exec(url)[1], title: 'Bitcoin news', time: Date.now() / 1000 | 0, by: 'pippo' }));
      return new Response(`<rss><channel><item><title>Bitcoin rallies</title><link>https://a/1</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`); };
    const m = await F.mastodon('mastodon.test', ['bitcoin'])(); assert.equal(m.voci.length, 1); assert(!/<|mario/.test(JSON.stringify(m))); const b = await F.biz(); assert.equal(b.voci.length, 1);
    const hn = F.hackerNews(); assert.equal((await hn()).voci.length, 2); const n = visti.length; await hn(); assert.equal(visti.length, n + 1, 'le storie già viste non si richiedono'); assert.equal((await F.rss([['A', 'https://a/f']])()).voci.length, 1);
    for (const x of ['429', 'rotta', 'giu']) { modo = x; for (const f of [F.mastodon('mastodon.test', ['bitcoin']), F.biz, F.hackerNews(), F.rss([['A', 'https://a/f']])]) await assert.rejects(f(), e => x !== '429' || (e.stato === 429 && e.attendi === 120_000)); }
    globalThis.fetch = vera; }
  { // Bluesky: solo i post che parlano di cripto o mercati, nessun autore; silenzio = errore
    class WS { constructor(u) { this.u = u; setTimeout(() => { for (const x of WS.msg) this.onmessage({ data: x }); }, 5); } close() {} }
    const post = x => JSON.stringify({ did: 'did:plc:segreto', time_us: Date.now() * 1000, commit: { operation: 'create', cid: 'c' + x, record: { text: x } } }); WS.msg = [post('bitcoin bullish'), post('my cat'), 'non json'];
    const r = await F.bluesky({ durata: 60, WS })(); assert.equal(r.voci.length, 1); assert(!JSON.stringify(r).includes('did:plc')); WS.msg = []; await assert.rejects(F.bluesky({ durata: 40, WS })()); }
  { // Raccolta: doppioni una volta sola, niente testi né autori su disco, attesa crescente, una fonte caduta non ferma le altre
    let ora = T0, chiamate = 0; const dati = cartella('s'), fonti = [{ id: 'buona', nome: 'B', gruppo: 'social', ogni: 10 * MIN, leggi: async () => ({ voci: [{ id: 1, t: ora - MIN, testo: 'Bitcoin bullish parola-segretissima, che bella giornata di mercato' }], da: ora - 9 * H }) }, { id: 'rotta', nome: 'R', gruppo: 'notizie', ogni: 10 * MIN, leggi: async () => { chiamate++; throw new Error('risposta 500'); } }];
    const s = new Social({ dati, mercato: null, ora: () => ora, fonti }); await s.aggiorna(); assert.equal(s.stati.buona.errore, null); assert.equal(s.stati.rotta.errore, 'risposta 500'); await s.aggiorna(); assert.equal(chiamate, 1);
    const attese = []; for (let i = 0; i < 8; i++) { attese.push(s.stati.rotta.prossimo - ora); ora = s.stati.rotta.prossimo; await s.aggiorna(); } assert.deepEqual(attese.slice(0, 3), [20 * MIN, 40 * MIN, 80 * MIN]); assert(attese.at(-1) <= 6 * H);
    s.salva(true); const disco = fs.readFileSync(path.join(dati, 'social.json'), 'utf8'); assert(!disco.includes('segretissima')); assert.equal(Object.values(s.secchi.buona).reduce((a, b) => a + b[0], 0), 1);
    assert.equal(new Social({ dati, mercato: null, ora: () => ora, fonti }).secchi.buona !== undefined, true); assert.equal(s.vista().fonti.find(f => f.id === 'rotta').stato, 'errore'); assert.equal(s.adesso('notizie').pronto, false); }
  { // Correlazione: trova il ritardo giusto nel verso giusto, dice quando i dati non bastano, non scambia il caso per un legame
    assert(Math.abs(pearson([1, 2, 3, 4], [2, 4, 6, 8]) - 1) < 1e-9); const ore = 400, x = new Map(), y = new Map(); let se = 7; const caso = () => (se = se * 16807 % 2147483647) / 2147483647 - .5;
    for (let i = 0; i < ore; i++) x.set(T0 + i * H, caso()); for (let i = 3; i < ore; i++) y.set(T0 + i * H, x.get(T0 + (i - 3) * H) + caso() * .3);
    const c = d => correlazione(x, y, d); assert(c(3).r > .8 && c(3).oltreIlCaso, 'il segnale precede il prezzo di 3 ore'); for (const d of [-3, 0, 1]) assert(!c(d).oltreIlCaso, 'ritardo ' + d); assert(c(3).n > 390);
    const pochi = new Map([...x].slice(0, 20)), k = correlazione(pochi, y, 0); assert.equal(k.r, null); assert(k.n < 48); }
  { // Nessun dato futuro: aggiungere post e prezzi dopo "adesso" non cambia nulla di quello che ricevono le strategie
    const crea = futuro => { let ora = T0; const f = [{ id: 'a', nome: 'A', gruppo: 'social', ogni: 10 * MIN, leggi: async () => ({ voci: [], da: 0 }) }], s = new Social({ dati: cartella('f'), mercato: null, ora: () => ora, fonti: f }); s.copertura.a = T0 - 80 * H; s.stati.a.ultimoOk = T0; const caso = i => { const v = Math.sin(i * 12.9898 + 78.2) * 43758.5; return v - Math.floor(v); }; // dipende solo dall'indice
      for (let i = -80 * 4; i < (futuro ? 80 : 0); i++) s.secchi.a[T0 + i * Q] = [1 + Math.floor(caso(i) * 6), caso(i + .5) - .5, 0, {}]; for (let i = -80; i < (futuro ? 20 : 0); i++) s.prezzi[T0 + i * H] = 42000 + caso(i * 7) * 500; return s; };
    const a = crea(false), b = crea(true); assert.equal(a.adesso('social').pronto, true); assert.deepEqual(a.perStrategie(), b.perStrategie()); assert(a.impara().every(x => x.n > 40 || x.segnale.startsWith('notizie'))); }
  { // Testi per l'agente: ripuliti, solo dalle fonti ammesse, solo in memoria
    assert.equal(anonimo('Ciao @mario scrivi a a.b@c.it o https://x.com/z https vedi mario.bsky.social 0x1234567890abcdef +39 333 1234567 ok'), 'Ciao scrivi a o https vedi ok');
    const f = ['bluesky', 'etoro', '4chan', 'mastodon'].map(id => ({ id, nome: id, gruppo: 'social', ogni: 10 * MIN, leggi: async () => ({ voci: [] }) })), s = new Social({ dati: cartella('t'), mercato: null, ora: () => T0, fonti: f });
    for (const x of f) s.ingerisci(x.id, [{ id: x.id, t: T0 - MIN, testo: `Bitcoin sale molto oggi secondo ${x.id} e altri @pippo` }]); assert.equal(s.testi().length, 1); assert(s.testi()[0].testo.includes('bluesky') && !s.testi()[0].testo.includes('pippo')); }
  { // Chiavi: spazi, virgolette, fine riga Windows, rilettura senza riavvio
    const v = interpreta('\uFEFF# commento\r\n ETORO_API_KEY = "abc123" \r\nexport GEMINI_API_KEY=\'k-1\' # mia\r\netoro_user_key=u=/+1\r\nGEMINI_MODELLO=\r\nALTRO=x\r\nbrutta riga'); assert.deepEqual(v, { ETORO_API_KEY: 'abc123', GEMINI_API_KEY: 'k-1', ETORO_USER_KEY: 'u=/+1' });
    const file = path.join(cartella('k'), 'chiavi.env'), k = new Chiavi(file); assert.equal(k.prendi('GEMINI_API_KEY'), ''); fs.writeFileSync(file, 'GEMINI_API_KEY=prima'); assert.equal(k.prendi('GEMINI_API_KEY'), 'prima'); fs.writeFileSync(file, 'GEMINI_API_KEY=seconda!'); assert.equal(k.prendi('GEMINI_API_KEY'), 'seconda!'); fs.unlinkSync(file); assert.equal(k.prendi('GEMINI_API_KEY'), ''); }
  { // Chiavi dal file .env, passate da Docker
    const file = path.join(cartella('k'), 'chiavi.env'), k = new Chiavi(file, { GEMINI_API_KEY: " 'g-1' ", ETORO_API_KEY: 'e-1', ETORO_USER_KEY: '', PATH: 'x' }); assert.equal(k.prendi('GEMINI_API_KEY'), 'g-1'); assert.equal(k.prendi('ETORO_API_KEY'), 'e-1'); assert.equal(k.prendi('ETORO_USER_KEY'), ''); assert.equal(k.prendi('PATH'), ''); fs.writeFileSync(file, 'GEMINI_API_KEY=g-2'); assert.equal(k.prendi('GEMINI_API_KEY'), 'g-2'); }
  { // eToro finto: chiavi solo nelle intestazioni, solo GET, codici presi dalla ricerca, errori chiari
    const A = 'chiave-api-segreta-1', U = 'chiave-utente-segreta-2'; let modo = 'ok';
    const srv = await finto(req => { if (modo !== 'ok' && modo !== 'strana') return { stato: +modo, corpo: { errore: 'chiave ' + req.headers['x-api-key'] }, testate: { 'retry-after': '60' } };
      const u = new URL(req.url, 'http://x'); if (u.pathname.endsWith('/search')) { const s = u.searchParams.get('internalSymbolFull'); return { corpo: { items: s === 'XRP' ? [{ internalSymbolFull: 'XRPX', instrumentId: 9 }] : [{ internalSymbolFull: s + 'EXTRA', instrumentId: 1 }, { internalSymbolFull: s, instrumentId: 100 + s.length }] } }; }
      return { corpo: modo === 'strana' ? { boh: [{ x: 1 }] } : { discussions: [{ id: req.url, post: { id: 'p' + req.url, created: new Date().toISOString(), owner: { username: 'mario.rossi' }, message: { text: 'Bitcoin bullish <b>ora</b>' } } }] } }; });
    const chiavi = { v: {}, prendi(n) { return this.v[n] || ''; } }, leggi = F.etoro({ chiavi, base: srv.url, attesa: 0 }); assert.equal(leggi.configurata(), false); await assert.rejects(leggi()); assert.equal(srv.visti.length, 0, 'senza chiavi nessuna richiesta');
    chiavi.v = { ETORO_API_KEY: A, ETORO_USER_KEY: U }; const r = await leggi(); assert(r.voci.length >= 5); assert(!JSON.stringify(r).includes('mario')); assert(r.nota.includes('XRP'), 'simbolo non esatto: non lo uso'); assert(!srv.visti.some(v => v.url.includes('/9?')));
    assert(srv.visti.every(v => v.metodo === 'GET' && v.h['x-api-key'] === A && v.h['x-user-key'] === U && v.h['x-request-id'] && !v.url.includes('segreta'))); assert(srv.visti.every(v => /^\/api\/v1\/(market-data\/search|feeds\/markets\/)/.test(v.url)));
    for (const [m, re] of [['401', /rifiuta le chiavi/], ['403', /non permette/], ['429', /rallentare/], ['500', /non ha dato post/], ['strana', /formato/]]) { modo = m; const n = srv.visti.length; await assert.rejects(leggi(), e => re.test(e.message) && !e.message.includes('segreta')); if (['401', '403', '429'].includes(m)) assert.equal(srv.visti.length, n + 1, 'si ferma alla prima'); }
    // Dentro Social: la chiave corretta dopo un rifiuto viene riprovata subito.
    modo = '401'; let ora = Date.now(); const s = new Social({ dati: cartella('e'), mercato: null, ora: () => ora, fonti: [{ id: 'etoro', nome: 'eToro', gruppo: 'social', ogni: 15 * MIN, leggi }] }); await s.aggiorna(); assert(/401/.test(s.stati.etoro.errore)); const n = srv.visti.length; await s.aggiorna(); assert.equal(srv.visti.length, n); modo = 'ok'; chiavi.v = { ...chiavi.v, ETORO_USER_KEY: U + 'b' }; await s.aggiorna(); assert.equal(s.stati.etoro.errore, null); assert.equal(s.testi().length, 0, 'i testi eToro non vanno a Gemini');
    srv.chiudi(); }
});
