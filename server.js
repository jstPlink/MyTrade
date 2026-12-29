'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { spawn } = require('child_process');
const { Motore } = require('./motore');
const { Mercati } = require('./mercati');
const { Chat } = require('./chat');
const { Sentimento } = require('./sentimento');
const { Analista } = require('./analista');
const { Notizie } = require('./notizie');
const { Diario } = require('./diario');
const { Social } = require('./social');
const { chiaveTitolo, elencoFonti } = require('./fonti');
const { Chiavi } = require('./chiavi');
const { Gemini } = require('./gemini');
const { Consulente } = require('./consulente');
const { Accesso } = require('./accesso');
const { Archivio } = require('./archivio');
const { Partenza } = require('./partenza');
const { Laboratorio } = require('./laboratorio');

const base = __dirname;
process.env.BOT_BASE = base; // le strategie, anche quelle congelate, trovano così indicatori.js
const impostazioni = JSON.parse(fs.readFileSync(path.join(base, 'impostazioni.json'), 'utf8'));
const versioni = JSON.parse(fs.readFileSync(path.join(base, 'versioni.json'), 'utf8')); // la prima è quella in uso
const porta = +(process.env.BOT_PORTA || impostazioni.porta);
// Uso normale: solo questo computer. Su Docker/NAS: BOT_HOST=0.0.0.0 e BOT_PASSWORD obbligatoria (senza, il server non parte).
const hostAscolto = process.env.BOT_HOST || '127.0.0.1';
const password = process.env.BOT_PASSWORD || '';
const soloLocale = ['127.0.0.1', 'localhost', '::1'].includes(hostAscolto);
if (!soloLocale && !password) { console.error('BOT_HOST apre il server alla rete: imposta anche BOT_PASSWORD (altrimenti chiunque in casa potrebbe comandare i bot).'); process.exit(1); }
const indirizzo = process.env.BOT_INDIRIZZO || `http://localhost:${porta}`;
const mercati = new Mercati(), mercato = mercati.mappa.BTC; // Bitcoin serve anche a social, notizie e analista
const dati = process.env.BOT_DATI || path.join(base, 'dati');
const accesso = password ? new Accesso({ password, dati }) : null; // sul PC, senza password, non serve
const chiavi = new Chiavi();
const social = new Social({ dati, mercato, fonti: elencoFonti({ chiavi }) });
const conf = impostazioni.gemini || {};
const gemini = new Gemini({ chiavi, dati, testi: () => social.testi(), alGiorno: Math.min(96, Math.max(1, +conf.domandeAlGiorno || 48)), chatAlGiorno: Math.min(50, Math.max(1, +conf.chatAlGiorno || 20)) });
const consulente = new Consulente({ fornitore: gemini, ogniMs: (+conf.ogniMinuti || 30) * 60_000 });
// Stato dei collegamenti con chiave, senza mai mostrare le chiavi.
const collegamenti = () => {
  const s = social.stati.etoro, k = !!(chiavi.prendi('ETORO_API_KEY') && chiavi.prendi('ETORO_USER_KEY'));
  const etoro = !k ? { stato: 'chiave mancante', nota: 'Scrivi ETORO_API_KEY e ETORO_USER_KEY nel file .env sul NAS, poi riavvia con docker compose up -d.' } : s.errore ? { stato: /40[13]/.test(s.errore) ? 'chiave rifiutata' : /429/.test(s.errore) ? 'limite raggiunto' : 'errore', nota: s.errore + '.' } : s.ultimoOk && !s.spenta ? { stato: 'collegato', nota: s.nota || '', ultimoOk: s.ultimoOk } : { stato: 'non provato', nota: '' };
  return { etoro, gemini: gemini.vista() };
};
const ultimaProva = {};
// Segnali per le strategie: calcolati una volta e uguali per tutte. L'indice vale solo se è recente.
const contesto = () => { const f = sentimento.fng[sentimento.fng.length - 1]; return { ...social.perStrategie(), indice: f && Date.now() - f.giorno < 50 * 3600_000 ? f.valore : null }; };
const motore = new Motore({ base, dati, impostazioni, mercati: mercati.mappa, contesto, consulente });
const diario = new Diario(process.env.BOT_DIARIO || path.join(base, 'diario'));
const sentimento = new Sentimento({ dati, mercato, diario });
const notizie = new Notizie({ dati, mercato, diario });
const analista = new Analista({ dati, sentimento, mercato, motore, diario, social });
const candeleBorsa = async () => { // S&P 500 settimanale da eToro, solo lettura
  const a = chiavi.prendi('ETORO_API_KEY'), u = chiavi.prendi('ETORO_USER_KEY'); if (!a || !u) throw Object.assign(new Error('borsa: mancano le chiavi di eToro'), { attesa: 3600_000 });
  const r = await fetch('https://public-api.etoro.com/api/v1/market-data/instruments/27/history/candles/asc/OneWeek/1000', { signal: AbortSignal.timeout(30_000), headers: { 'x-api-key': a, 'x-user-key': u, 'x-request-id': require('crypto').randomUUID() } }); if (!r.ok) throw new Error(`borsa: eToro ha risposto ${r.status}`);
  const j = await r.json(); return (j.candles[0].candles || j.candles).map(x => [Date.parse(x.fromDate), x.close]);
};
const archivio = new Archivio({ dati, candeleBorsa });
const laboratorio = new Laboratorio({ dati });
const partenza = new Partenza({ dati, motore, mercati }); // dati storici per l'allenamento: scarica solo se acceso dalla scheda Simulazione
const chat = new Chat({ gemini, consulente, motore, mercati, diario });

const FILE = { '/analisi-ui.js': ['analisi-ui.js', 'text/javascript'], '/settori-dati.js': ['settori-dati.js', 'text/javascript'], '/settori-ui.js': ['settori-ui.js', 'text/javascript'], '/simulazione-ui.js': ['simulazione-ui.js', 'text/javascript'], '/mercati-ui.js': ['mercati-ui.js', 'text/javascript'], '/gemini-ui.js': ['gemini-ui.js', 'text/javascript'], '/risorse': ['risorse.html', 'text/html'], '/sentimento.js': ['sentimento-ui.js', 'text/javascript'], '/social-ui.js': ['social-ui.js', 'text/javascript'], '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/laboratorio-ui.js': ['laboratorio-ui.js', 'text/javascript'], '/laboratorio-motore.js': ['laboratorio-motore.js', 'text/javascript'], '/laboratorio-pronti.js': ['laboratorio-pronti.js', 'text/javascript'], '/laboratorio-lavoro.js': ['laboratorio-lavoro.js', 'text/javascript'], '/ordina.js': ['ordina.js', 'text/javascript'], '/stile.css': ['stile.css', 'text/css'], '/grafici.js': ['grafici.js', 'text/javascript'] };
const MINUTI = [5, 15, 60, 240, 1440];
const testate = tipo => ({ 'content-type': tipo + '; charset=utf-8', 'cache-control': 'no-store' });
const corto = (k, v) => typeof v === 'number' && !Number.isInteger(v) && v > -1e6 && v < 1e6 ? +v.toPrecision(8) : v;
function manda(res, stato, tipo, testo) { // compresso: con centinaia di prove la pagina resta leggera anche sul telefono
  if (testo.length > 2000 && /\bgzip\b/.test(res.req.headers['accept-encoding'] || '')) { res.writeHead(stato, { ...testate(tipo), 'content-encoding': 'gzip', vary: 'accept-encoding' }); return res.end(zlib.gzipSync(testo, { level: 4 })); }
  res.writeHead(stato, testate(tipo)); res.end(testo);
}
const invia = (res, stato, dati) => manda(res, stato, 'application/json', JSON.stringify(dati, corto));
// La pagina porta scritta la sua versione, anche negli indirizzi dei file: dopo un aggiornamento nulla resta vecchio.
const pubblico = f => fs.readFileSync(path.join(base, 'public', f), 'utf8').replaceAll('{{versione}}', versioni[0].v);
const nomiMercati = Object.fromEntries(mercati.tutti.map(m => [m.id, m.nome]));

const server = http.createServer(async (req, res) => {
  try {
    const url = req.url.split('?')[0];
    if (url === '/salute') return invia(res, 200, { ok: true }); // per il controllo di Docker: non mostra nulla
    if (accesso) {
      res.setHeader('x-frame-options', 'DENY');
      if (req.method !== 'GET' && !accesso.stessoSito(req)) return invia(res, 403, { errore: 'Accesso negato' });
      if (req.method === 'POST' && url === '/api/entra') {
        if (!(req.headers['content-type'] || '').startsWith('application/json')) return invia(res, 415, { errore: 'Formato non valido' });
        let corpo = '', d = null; for await (const c of req) { corpo += c; if (corpo.length > 5000) return invia(res, 413, { errore: 'Richiesta troppo grande' }); }
        try { d = JSON.parse(corpo); } catch { return invia(res, 400, { errore: 'Formato non valido' }); }
        const e = accesso.entra(req, d && d.password);
        if (e.cookie) { res.setHeader('set-cookie', e.cookie); return invia(res, 200, { ok: true }); }
        if (e.stato === 429) { res.setHeader('retry-after', e.attendi); return invia(res, 429, { errore: `Troppi tentativi. Riprova tra ${e.attendi < 90 ? e.attendi + ' secondi' : Math.ceil(e.attendi / 60) + ' minuti'}.` }); }
        return invia(res, 401, { errore: 'Password sbagliata.' });
      }
      if (!accesso.valido(req) && !(req.method === 'GET' && url === '/stile.css')) {
        if (req.method === 'GET' && (url === '/' || url === '/risorse')) { return manda(res, 401, 'text/html', pubblico('entra.html')); }
        return invia(res, 401, { errore: 'Serve la password' });
      }
      if (url === '/api/sessione') return invia(res, 200, { ok: true });
    } else {
      // Solo questo computer, solo questa pagina: un sito esterno non può comandare i bot.
      const host = req.headers.host;
      if (host !== `localhost:${porta}` && host !== `127.0.0.1:${porta}`) return invia(res, 403, { errore: 'Accesso negato' });
    }
    if (req.method === 'GET' && FILE[url]) {
      const [f, tipo] = FILE[url];
      return manda(res, 200, tipo, pubblico(f));
    }
    if (req.method === 'GET' && url === '/api/stato') {
      const gara = motore.gara(), dentro = new Set(gara.map(p => p.id)), c = mercato.candele, gare = new Map(); // solo righe brevi: grafico e operazioni si chiedono una prova alla volta
      for (const p of motore.prove) if (!dentro.has(p.id) && (p.gruppo || p.conGruppo)) { const k = p.gruppo || p.conGruppo, g = gare.get(k) || { gruppo: k, prove: 0, fine: 0 }; g.prove++; g.fine = Math.max(g.fine, p.chiusura || p.fine); gare.set(k, g); }
      return invia(res, 200, {
        app: 'BotTrading', versioni, ora: Date.now(), partenza: partenza.vista(), impostazioni, prezzo: mercato.prezzo, errore: mercato.errore, var24: mercato.prezzo && c.length >= 96 ? (mercato.prezzo.ultimo / c[c.length - 96].chiude - 1) * 100 : null,
        mercati: mercati.tutti.map(m => ({ id: m.id, nome: m.nome, tipo: m.tipo, pronto: !!(m.prezzo && !m.prezzo.largo && Date.now() - m.prezzo.t < 60_000) })),
        strategie: motore.strategie(), gara, finite: motore.brevi(p => !dentro.has(p.id) && !p.gruppo && !p.conGruppo).reverse().slice(0, 100), gare: [...gare.values()].sort((a, b) => b.gruppo - a.gruppo),
      });
    }
    if (req.method === 'GET' && url === '/api/prova') { const p = motore.dettaglio(new URL(req.url, indirizzo).searchParams.get('id')); return p ? invia(res, 200, p) : invia(res, 404, { errore: 'Prova non trovata' }); }
    if (req.method === 'GET' && url === '/api/gara') { const g = +new URL(req.url, indirizzo).searchParams.get('gruppo'); return invia(res, 200, { gara: g ? motore.brevi(p => p.gruppo === g || p.conGruppo === g) : [] }); }
    if (req.method === 'GET' && url === '/api/mercati') { const g = motore.gara(); return invia(res, 200, { mercati: mercati.vista(g.length ? Math.min(...g.map(p => p.inizio)) : null), cambio: mercati.cambio }); }
    if (req.method === 'GET' && url === '/api/gemini') return invia(res, 200, chat.vista());
    if (req.method === 'GET' && url === '/api/simulazione') { const dir = path.join(dati, 'allenamento'), q = new URL(req.url, indirizzo).searchParams, lez = q.get('lezioni'), n = lez ?? q.get('passo'), f = x => path.join(dir, `${lez === null ? 'passo' : 'lezioni'}-${x}.json`);
      const ex = q.get('extra'); if (ex !== null) { const x = path.join(dir, ex + '.json'); return /^(incroci|esperimenti|gente)-20\d\d$/.test(ex) && fs.existsSync(x) ? manda(res, 200, 'application/json', fs.readFileSync(x, 'utf8')) : invia(res, 404, { errore: 'Risultato non trovato' }); }
      if (n !== null) return /^[1-9]b?$/.test(n) && fs.existsSync(f(n)) ? manda(res, 200, 'application/json', fs.readFileSync(f(n), 'utf8')) : invia(res, 404, { errore: 'Passo non trovato' }); // scritti da allenamento/allena.js
      return invia(res, 200, { archivio: archivio.vista(), passi: [1, '1b', 2, '2b', 3, '3b', 4, '4b', 5, 6].filter(x => fs.existsSync(f(x))).map(x => ({ passo: x, extra: Object.fromEntries(['esperimenti', 'incroci', 'gente'].map(k => [k, path.join(dir, `${k}-${2019 + (x < 5 || (k === 'gente' && typeof x === 'string') ? parseInt(x) : 0)}.json`)]).filter(([, p]) => fs.existsSync(p)).map(([k, p]) => [k, fs.statSync(p).mtimeMs])), quando: fs.statSync(f(x)).mtimeMs, lezioni: fs.existsSync(path.join(dir, `lezioni-${x}.json`)) ? fs.statSync(path.join(dir, `lezioni-${x}.json`)).mtimeMs : null })) }); }
    if (req.method === 'GET' && url === '/api/laboratorio') return invia(res, 200, laboratorio.vista());
    if (req.method === 'GET' && url === '/api/laboratorio/dati') { if (!laboratorio.manda(req, res)) invia(res, 404, { errore: 'Manca il file dei dati' }); return; }
    if (req.method === 'GET' && url === '/api/social') return invia(res, 200, social.vista());
    if (req.method === 'GET' && url === '/api/collegamenti') return invia(res, 200, collegamenti());
    if (req.method === 'GET' && url === '/api/note') return invia(res, 200, { note: diario.letti('note.jsonl').slice(-50).reverse() });
    if (req.method === 'GET' && url === '/api/notizie') return invia(res, 200, await notizie.vista());
    if (req.method === 'GET' && url === '/api/analista') return invia(res, 200, analista.vista());
    if (req.method === 'GET' && url === '/api/sentimento') return invia(res, 200, sentimento.vista());
    if (req.method === 'GET' && url === '/api/grafico') {
      const q = new URL(req.url, indirizzo).searchParams, id = q.get('mercato') || 'BTC', minuti = +(q.get('minuti') || 15);
      if (!Object.hasOwn(nomiMercati, id) || !MINUTI.includes(minuti)) return invia(res, 400, { errore: 'Mercato o intervallo non valido' });
      try { const candele = (await mercati.mappa[id].grafico(minuti)).map(c => [c.t, c.apre, c.max, c.min, c.chiude, c.volume]), g = new Set(motore.gara().filter(p => p.mercato === id).map(p => p.id));
        return invia(res, 200, { mercato: id, minuti, mercati: nomiMercati, candele, operazioni: motore.prove.filter(p => g.has(p.id)).flatMap(p => p.operazioni.map(o => ({ nome: p.nome, t: o.t, tipo: o.tipo, prezzo: o.prezzo }))) }); }
      catch (e) { return invia(res, 502, { errore: 'Kraken non risponde: ' + e.message }); }
    }
    if (req.method === 'POST' && ['/api/lancia', '/api/lancia-tutte', '/api/ferma', '/api/prolunga', '/api/nota', '/api/prova-collegamento', '/api/scadenza', '/api/chiudi-tutte', '/api/chiedi', '/api/archivio', '/api/annulla-partenza', '/api/laboratorio/salva', '/api/laboratorio/elimina'].includes(url)) {
      if (!(req.headers['content-type'] || '').startsWith('application/json')) return invia(res, 415, { errore: 'Formato non valido' });
      let corpo = '';
      for await (const c of req) { corpo += c; if (corpo.length > 1e4) return invia(res, 413, { errore: 'Richiesta troppo grande' }); }
      const d = JSON.parse(corpo);
      try {
        if (url === '/api/lancia' && motore.strategie().some(x => x.file === d.strategia && x.superata)) return invia(res, 400, { errore: 'Di questa strategia c’è una versione più nuova: lancia quella.' });
        if (url === '/api/lancia') return invia(res, 200, { id: motore.lancia(String(d.strategia), d.ore, { budget: d.budget, perditaMaxPct: d.perdita, mercato: d.mercato ?? 'BTC' }).id });
        if (url === '/api/lancia-tutte') return invia(res, 200, motore.lanciaTutte(d.ore ?? 48, { budget: d.budget ?? 500, perditaMaxPct: d.perdita ?? 10, mercati: d.mercati ?? mercati.tutti.map(m => m.id) }));
        if (url === '/api/annulla-partenza') { partenza.annulla(); return invia(res, 200, partenza.vista()); }
        if (url === '/api/laboratorio/salva') return invia(res, 200, laboratorio.salva(d));
        if (url === '/api/laboratorio/elimina') return invia(res, 200, laboratorio.elimina(d.id));
        if (url === '/api/scadenza') return invia(res, 200, motore.cambiaScadenza(d.fine));
        if (url === '/api/chiudi-tutte') return d.conferma === true ? invia(res, 200, motore.chiudiTutte()) : invia(res, 400, { errore: 'Manca la conferma.' });
        if (url === '/api/archivio') { if (d.acceso === true) archivio.accendi(); else archivio.pausaAdesso(); return invia(res, 200, { acceso: archivio.acceso }); }
        if (url === '/api/chiedi') return invia(res, 200, await chat.chiedi(d.domanda));
        if (url === '/api/prova-collegamento') {
          if (!['etoro', 'gemini'].includes(d.servizio)) return invia(res, 400, { errore: 'Servizio non valido.' });
          if (Date.now() - (ultimaProva[d.servizio] || 0) < 10_000) return invia(res, 429, { errore: 'Aspetta 10 secondi prima di riprovare.' });
          ultimaProva[d.servizio] = Date.now();
          if (d.servizio === 'gemini') await gemini.prova(); else await social.provaFonte('etoro');
          return invia(res, 200, collegamenti());
        }
        if (url === '/api/nota') {
          const testo = String(d.testo || '').trim().slice(0, 2000), link = String(d.link || '').trim().slice(0, 500);
          if (!testo && !link) return invia(res, 400, { errore: 'Scrivi un parere o incolla un link.' });
          if (link && !/^https?:\/\//i.test(link)) return invia(res, 400, { errore: 'Il link deve iniziare con http:// o https://' });
          diario.aggiungi('note.jsonl', { t: Date.now(), testo, link, fonte: String(d.fonte || '').slice(0, 60) });
          return invia(res, 200, { ok: true });
        }
        if (url === '/api/prolunga') { motore.prolunga(String(d.id), d.ore); return invia(res, 200, { ok: true }); }
        motore.ferma(String(d.id));
        return invia(res, 200, { ok: true });
      } catch (e) { return invia(res, 400, { errore: e.message }); }
    }
    invia(res, 404, { errore: 'Non trovato' });
  } catch (e) { if (!res.headersSent) invia(res, 500, { errore: e.message }); else res.end(); }
});

function apriBrowser() {
  if (process.platform === 'win32' && !process.env.BOT_NOBROWSER) spawn('cmd', ['/c', 'start', '', indirizzo], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
}

server.on('error', async e => {
  if (e.code !== 'EADDRINUSE') throw e;
  const mia = await fetch(indirizzo + '/api/stato').then(r => r.json()).then(j => j.app === 'BotTrading').catch(() => false);
  if (mia) { console.log('MyTrade è già acceso: apro la pagina.'); apriBrowser(); }
  else console.log(`La porta ${porta} è usata da un altro programma. Cambia "porta" in impostazioni.json e riprova.`);
  process.exitCode = 1;
});

server.listen(porta, hostAscolto, async () => {
  console.log(`\n  MyTrade è acceso: ${indirizzo}${soloLocale ? '\n  Lascia aperta questa finestra: chiudendola i bot si fermano.' : '\n  Aperto alla rete, protetto da password.'}\n  I soldi sono finti, i prezzi sono veri.\n`);
  apriBrowser();
  // Social e notizie girano per conto loro: se una fonte è lenta o cade, i bot non se ne accorgono.
  let vistiTitoli = 0, vistiArticoli = 0;
  const passa = () => { // titoli e articoli già scaricati entrano nell'analisi senza altre richieste
    const comeVoci = l => l.map(x => ({ id: 'n' + chiaveTitolo(x.titolo), t: x.t, testo: x.titolo }));
    if (sentimento.ultimoTitoli !== vistiTitoli && (sentimento.titoli.length || sentimento.errori.titoli)) { vistiTitoli = sentimento.ultimoTitoli; const l = sentimento.titoli.slice(-60); social.ingerisci('cointelegraph', comeVoci(l), { da: l.length ? l[Math.max(0, l.length - 30)].t : 0, errore: sentimento.errori.titoli }); }
    const cadute = Object.keys(notizie.errori).filter(k => /^Google|^Decrypt/.test(k));
    if (notizie.ultimo !== vistiArticoli && (notizie.articoli.length || cadute.length)) { vistiArticoli = notizie.ultimo; social.ingerisci('google-news', comeVoci(notizie.articoli), { da: Date.now() - 7 * 86400_000, nota: cadute.length ? 'Non rispondono: ' + cadute.join(', ') : '', errore: cadute.length > 2 ? notizie.errori[cadute[0]] : null }); }
  };
  const errore = e => console.error('Umore: ' + e.message);
  const umore = async () => {
    social.aggiorna().catch(errore);
    await Promise.allSettled([sentimento.aggiorna(), notizie.aggiorna()]);
    if (gemini.daProvare()) await gemini.prova().catch(errore); // chiave appena aggiunta o pausa finita: controllo da solo
    try { if (gemini.vista().stato === 'collegato' && mercato.prezzo) motore.lanciaRitardatari(); passa(); analista.controlla(); } catch (e) { errore(e); }
    setTimeout(umore, 60_000);
  };
  if (!process.env.BOT_NOUMORE) { umore(); archivio.parti(); setInterval(() => archivio.parti(), 60_000); }
  const giro = async () => { try { await mercati.aggiorna(); await motore.giro(); } catch (e) { console.error('Giro: ' + e.message); } try { const p = partenza.controlla(); if (p) console.log(`Partenza programmata: ${p.stato}, ${p.lanciate ?? 0} prove. ${p.nota || ''}`); } catch (e) { console.error('Partenza: ' + e.message); } setTimeout(giro, +(process.env.BOT_GIRO_MS || 10_000)); };
  giro();
});

// Docker manda SIGTERM allo spegnimento: si salva e si chiude subito.
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { try { for (const p of motore.prove) if (p.stato === 'in corso') motore.salva(p); social.salva(true); } catch (e) { console.error(e.message); } server.close(); process.exit(0); });
