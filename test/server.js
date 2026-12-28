'use strict';
// L'app vera su una porta provvisoria, con Kraken, eToro e Gemini finti: chiavi mai visibili, lancio doppio, chiave aggiunta dopo.
const { fs, path, assert, base, cartella, finto, avvia } = require('./comune'), { spawn } = require('child_process');
const K = { e: 'etoro-api-SEGRETA', u: 'etoro-user-SEGRETA', g: 'gemini-SEGRETA' };
avvia('Server', async () => {
  const Q = 900, kr = await finto(req => { const t = Math.floor(Date.now() / 1000 / Q) * Q; return { corpo: { error: [], result: /Ticker/.test(req.url) ? { X: { c: ['42000'], b: ['41999'], a: ['42001'] } } : { X: Array.from({ length: 700 }, (_, i) => [t - (699 - i) * Q, '42000', '42100', '41900', '42000', '0', '1', 5]), last: 1 } } }; });
  let rifiuta = true; const et = await finto(req => rifiuta ? { stato: 401, corpo: { x: req.headers['x-api-key'] } } : { corpo: /search/.test(req.url) ? { items: [{ internalSymbolFull: new URL(req.url, 'http://x').searchParams.get('internalSymbolFull'), instrumentId: 5 }] } : [{ id: 1, created: new Date().toISOString(), message: { text: 'Bitcoin bullish' } }] });
  const ge = await finto(req => req.headers['x-goog-api-key'] === K.g ? { corpo: req.method === 'GET' ? { name: 'm' } : { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ azione: 'aspetta', quota: 0, fiducia: .5, motivo: 'Mercato fermo.', segnali: ['prezzo'] }) }] } }] } } : { stato: 403, corpo: {} });
  const d = cartella('srv'), chiavi = path.join(d, 'chiavi.env'), porta = 18000 + process.pid % 2000, U = 'http://127.0.0.1:' + porta; let reg = '';
  const app = spawn(process.execPath, [path.join(base, 'server.js')], { env: { ...process.env, BOT_PORTA: porta, BOT_HOST: '127.0.0.1', BOT_PASSWORD: '', BOT_NOBROWSER: '1', BOT_NOUMORE: '1', BOT_GIRO_MS: '300', BOT_DATI: path.join(d, 'dati'), BOT_DIARIO: path.join(d, 'diario'), BOT_CHIAVI_ENV: chiavi, BOT_API: kr.url, BOT_API_ETORO: et.url, BOT_API_GEMINI: ge.url } });
  app.stdout.on('data', x => reg += x); app.stderr.on('data', x => reg += x); const uscite = [];
  const get = async v => { const r = await fetch(U + v), t = await r.text(); uscite.push(t); return r.headers.get('content-type').includes('json') ? JSON.parse(t) : t; }, post = async (v, b, h = {}) => { const r = await fetch(U + v, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) }), t = await r.text(); uscite.push(t); return { stato: r.status, ...JSON.parse(t) }; };
  try {
    for (let i = 0; i < 60; i++) { try { if ((await get('/api/stato')).prezzo) break; } catch { /* si sta accendendo */ } await new Promise(r => setTimeout(r, 150)); }
    let c = await get('/api/collegamenti'); assert.equal(c.etoro.stato, 'chiave mancante'); assert.equal(c.gemini.stato, 'chiave mancante');
    const [a, b] = await Promise.all([post('/api/lancia-tutte', {}), post('/api/lancia-tutte', {})]); assert.equal(a.lanciate.length + b.lanciate.length, 20, 'doppio clic: niente doppioni'); assert.deepEqual(a.nonCollegate, ['Gemini']);
    let s = await get('/api/stato'); assert.equal(s.prove.length, 20); assert(s.prove.every(p => p.budget === 500 && p.perditaMaxPct === 10 && p.fine - p.inizio === 48 * 3600_000)); assert.equal((await post('/api/lancia', { strategia: 'griglia-v1.js' })).stato, 400);
    const num = x => x.v.split('.').reduce((n, k) => n * 1000 + +k, 0); assert(s.versioni.every((x, i, l) => /^\d+\.\d+\.\d+$/.test(x.v) && x.novita.length && (!i || num(l[i - 1]) > num(x))), 'versioni in ordine, la più nuova in cima');
    fs.writeFileSync(chiavi, `ETORO_API_KEY = "${K.e}"\r\nETORO_USER_KEY=${K.u}\r\nGEMINI_API_KEY='${K.g}'\r\n`); // chiavi aggiunte ad app accesa
    c = await post('/api/prova-collegamento', { servizio: 'gemini' }); assert.equal(c.gemini.stato, 'collegato'); c = await post('/api/prova-collegamento', { servizio: 'etoro' }); assert.equal(c.etoro.stato, 'chiave rifiutata'); assert.equal((await post('/api/prova-collegamento', { servizio: 'etoro' })).stato, 429); assert.equal((await post('/api/prova-collegamento', { servizio: 'altro' })).stato, 400);
    assert.equal((await post('/api/lancia', { strategia: 'gemini-v1.js', ore: 48, budget: 500, perdita: 10 })).stato, 200);
    for (let i = 0; i < 40; i++) { const x = (await get('/api/analista')).agente; if (x && x.decisioni.length) break; await new Promise(r => setTimeout(r, 200)); } assert.equal((await get('/api/analista')).agente.decisioni[0].motivo, 'Mercato fermo.');
    for (const v of ['/', '/risorse', '/app.js', '/social-ui.js', '/api/social', '/api/stato', '/api/collegamenti', '/api/sentimento', '/api/note']) await get(v);
    for (const v of ['/segreti/chiavi.env', '/chiavi.js', '/api/chat', '/api/agenti', '/api/reddit', '/..%2fsegreti']) assert.equal((await fetch(U + v)).status, 404, v);
    for (const p of ['/', '/app.js', '/social-ui.js']) assert(!/Parla con i bot|\/api\/chat|reddit/i.test(await get(p)), p);
    assert(!/SEGRETA/.test(uscite.join() + reg), 'una chiave è uscita'); assert([...et.visti, ...ge.visti].every(v => !/SEGRETA/.test(v.url + v.corpo))); for (const f of fs.readdirSync(path.join(d, 'dati'), { recursive: true })) { const x = path.join(d, 'dati', f); if (fs.statSync(x).isFile()) assert(!/SEGRETA/.test(fs.readFileSync(x, 'utf8')), f); }
  } catch (e) { console.error(reg); throw e; } finally { app.kill(); kr.chiudi(); et.chiudi(); ge.chiudi(); }
});
