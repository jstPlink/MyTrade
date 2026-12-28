'use strict';
// Fonti pubbliche lette dall'app, sola lettura. Ogni fonte restituisce { voci: [{ id, t, testo }], da } dove "da" è l'istante
// da cui la fonte è coperta senza buchi. I nomi degli autori non vengono mai restituiti; i testi servono solo al calcolo.
const crypto = require('crypto');
const { pertinente, testoPulito } = require('./tono');
const UA = 'MyTrade/2 (uso personale, sola lettura, poche richieste)';
const MIN = 60_000, H = 60 * MIN;

async function scarica(url, { tipo = 'json', headers = {}, timeout = 12_000, max = 6e6, redirect = 'follow' } = {}) {
  const r = await fetch(url, { redirect, signal: AbortSignal.timeout(timeout), headers: { 'user-agent': UA, ...headers } });
  if (!r.ok) {
    const e = new Error('risposta ' + r.status); e.stato = r.status;
    const ra = r.headers.get('retry-after'); if (ra) e.attendi = (/^\d+$/.test(ra) ? +ra * 1000 : Date.parse(ra) - Date.now()) || 0;
    try { await r.body?.cancel(); } catch { /* già chiuso */ }
    throw e;
  }
  const testo = await r.text();
  if (testo.length > max) throw new Error('risposta troppo grande');
  return tipo === 'json' ? JSON.parse(testo) : testo;
}
const pausa = ms => new Promise(r => setTimeout(r, ms));

// Hashtag pubblici di un'istanza Mastodon che li apre anche a chi non ha un account.
function mastodon(host, tag) {
  return async () => {
    const voci = []; let da = 0, ok = 0, ultimo;
    for (const g of tag) {
      try {
        const l = await scarica(`https://${host}/api/v1/timelines/tag/${encodeURIComponent(g)}?limit=40`); ok++;
        const date = l.map(p => Date.parse(p.created_at)).filter(Boolean);
        if (l.length >= 40 && date.length) da = Math.max(da, Math.min(...date)); // la pagina era piena: prima di qui mancano dei post
        for (const p of l) if (!p.account?.bot) voci.push({ id: p.uri || p.id, t: Date.parse(p.created_at), testo: testoPulito(p.content) + (p.card?.url ? ' ' + p.card.url : '') });
      } catch (e) { ultimo = e; if (e.stato === 429) break; }
      await pausa(700);
    }
    if (!ok) throw ultimo;
    return { voci, da };
  };
}

// /biz/: una sola richiesta per giro (il catalogo). Contiene i thread attivi e le loro ultime risposte.
async function biz() {
  const j = await scarica('https://a.4cdn.org/biz/catalog.json');
  const voci = j.flatMap(p => p.threads || []).filter(t => !t.sticky).flatMap(t => [t, ...(t.last_replies || [])].map(p => ({ id: 'biz' + p.no, t: p.time * 1000, testo: testoPulito((p.sub || '') + ' . ' + (p.com || '')) })));
  return { voci: voci.filter(v => pertinente(v.testo)), da: 0, campione: true };
}

// API ufficiale di Hacker News: si chiedono solo le storie nuove dall'ultimo giro.
function hackerNews() {
  let ultimo = 0;
  return async () => {
    const ids = await scarica('https://hacker-news.firebaseio.com/v0/newstories.json');
    const nuovi = ids.filter(i => i > ultimo).slice(0, ultimo ? 60 : 40), voci = [];
    for (let i = 0; i < nuovi.length; i += 5) {
      for (const x of await Promise.all(nuovi.slice(i, i + 5).map(n => scarica(`https://hacker-news.firebaseio.com/v0/item/${+n}.json`).catch(() => null)))) if (x && x.title) voci.push({ id: 'hn' + x.id, t: x.time * 1000, testo: testoPulito(x.title) + ' ' + (x.url || '') });
      await pausa(200);
    }
    if (ids.length) ultimo = Math.max(ultimo, ...ids);
    return { voci: voci.filter(v => pertinente(v.testo)), da: voci.length ? Math.min(...voci.map(v => v.t)) : 0 };
  };
}

// Jetstream: il flusso pubblico ufficiale di Bluesky. Si ascolta un minuto ogni 5, per non scaricare tutto il traffico.
const JET = ['wss://jetstream2.us-east.bsky.network/subscribe', 'wss://jetstream1.us-west.bsky.network/subscribe'];
function bluesky({ durata = MIN, WS = globalThis.WebSocket, indirizzi = JET } = {}) {
  let giro = 0;
  return () => new Promise((ok, ko) => {
    if (!WS) return ko(new Error('WebSocket non disponibile: serve Node 22'));
    const ws = new WS(indirizzi[giro++ % indirizzi.length] + '?wantedCollections=app.bsky.feed.post'), voci = []; let letti = 0, finito = false;
    const chiudi = err => { if (finito) return; finito = true; clearTimeout(tm); clearTimeout(tv); try { ws.close(); } catch { /* già chiuso */ } if (err) ko(err); else ok({ voci, da: 0, campione: true }); };
    const tm = setTimeout(() => chiudi(letti ? null : new Error('nessun dato dal flusso')), durata), tv = setTimeout(() => { if (!letti) chiudi(new Error('nessuna risposta')); }, Math.min(15_000, durata));
    ws.onerror = () => chiudi(letti ? null : new Error('collegamento non riuscito'));
    ws.onclose = () => chiudi(letti ? null : new Error('collegamento chiuso'));
    ws.onmessage = e => {
      letti++;
      try {
        const m = JSON.parse(e.data), r = m.commit && m.commit.operation === 'create' && m.commit.record;
        if (!r || typeof r.text !== 'string') return;
        const testo = r.text + ' ' + (r.embed?.external?.uri || '');
        if (pertinente(testo)) voci.push({ id: 'bs' + m.commit.cid, t: Math.floor(m.time_us / 1000) || Date.now(), testo });
      } catch { /* messaggio non leggibile: lo salto */ }
    };
  });
}

function rss(elenco) {
  const { leggiFeed } = require('./notizie');
  return async () => {
    const voci = []; let ok = 0, ultimo, da = 0; const cadute = [];
    for (const [nome, url] of elenco) {
      try { const l = leggiFeed(await scarica(url, { tipo: 'testo' })); if (!l.length) throw new Error('nessuna voce'); ok++; da = Math.max(da, Math.min(...l.map(x => x.t))); for (const x of l) voci.push({ id: 'n' + chiaveTitolo(x.titolo), t: x.t, testo: x.titolo + ' . ' + x.sommario }); }
      catch (e) { ultimo = e; cadute.push(`${nome}: ${e.message}`); }
      await pausa(300);
    }
    if (!ok) throw ultimo;
    return { voci, da, nota: cadute.length ? 'Non rispondono: ' + cadute.join('; ') : '' };
  };
}
const chiaveTitolo = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 70);

// eToro: API ufficiale, solo lettura (ricerca strumenti e feed dei post). Spento finché mancano le chiavi.
// MAI PROVATO CON CHIAVI VERE: il formato della risposta non è documentato in modo leggibile, quindi si cercano i campi con prudenza.
const SIMBOLI = ['BTC', 'ETH', 'SOL', 'XRP', 'ADA', 'SPX500', 'NSDQ100'];
function etoro({ chiavi = null, base = process.env.BOT_API_ETORO || 'https://public-api.etoro.com', simboli = SIMBOLI, attesa = 500 } = {}) {
  const ids = {}; let usata = '';
  const prendi = () => { const a = chiavi && chiavi.prendi('ETORO_API_KEY'), u = chiavi && chiavi.prendi('ETORO_USER_KEY'); return a && u ? { a, u } : null; };
  const leggi = async () => {
    const k = prendi(); if (!k) throw new Error('chiavi mancanti');
    usata = k.a + '|' + k.u;
    // Gli errori hanno solo testi scritti qui: quelli originali potrebbero contenere pezzi della richiesta.
    const errore = (testo, stato, attendi) => Object.assign(new Error(testo), { stato, attendi });
    const get = async via => {
      try { return await scarica(base + via, { redirect: 'error', headers: { 'x-api-key': k.a, 'x-user-key': k.u, 'x-request-id': crypto.randomUUID() } }); }
      catch (e) {
        if (e.stato === 401) throw errore('eToro rifiuta le chiavi (401): controlla che siano copiate bene, attive e nel campo giusto', 401);
        if (e.stato === 403) throw errore('eToro non permette questa lettura con la tua chiave (403): potrebbe servire un altro permesso', 403);
        if (e.stato === 429) throw errore('eToro chiede di rallentare (429)', 429, e.attendi);
        throw errore(e.stato ? `eToro ha risposto ${e.stato}` : 'eToro non raggiungibile o risposta illeggibile', e.stato);
      }
    };
    const voci = [], senza = []; let lette = 0, formato = null;
    for (const s of simboli) {
      try {
        if (!ids[s]) {
          const j = await get(`/api/v1/market-data/search?internalSymbolFull=${encodeURIComponent(s)}`), l = Array.isArray(j) ? j : j.items || j.Items || [];
          const x = l.find(i => (i.internalSymbolFull || i.InternalSymbolFull) === s), id = x && (x.instrumentId ?? x.InstrumentId ?? x.instrumentID ?? x.InstrumentID ?? x.internalInstrumentId);
          if (!/^\d+$/.test(String(id))) { senza.push(s); continue; }
          ids[s] = id; await pausa(attesa);
        }
        voci.push(...postEtoro(await get(`/api/v1/feeds/markets/${ids[s]}?take=20`))); lette++;
      } catch (e) { if ([401, 403, 429].includes(e.stato)) throw e; if (/formato/.test(e.message)) formato = e; senza.push(s); }
      await pausa(attesa);
    }
    if (!lette) throw formato || errore('eToro non ha dato post per nessuno strumento');
    return { voci, da: 0, campione: true, nota: senza.length ? 'Senza post: ' + senza.join(', ') : '' };
  };
  leggi.configurata = () => !!prendi();
  leggi.chiaviNuove = () => { const k = prendi(); return !!k && k.a + '|' + k.u !== usata; };
  return leggi;
}
// Cerca in una risposta sconosciuta gli oggetti che hanno un testo, una data e un codice.
function postEtoro(j) {
  const out = [];
  const visita = (o, prof) => {
    if (!o || typeof o !== 'object' || prof > 7 || out.length >= 100) return;
    if (Array.isArray(o)) return o.forEach(x => visita(x, prof + 1));
    const testo = [o.message?.text, o.message, o.text, o.content, o.body].find(x => typeof x === 'string' && x.trim()), quando = [o.created, o.createdAt, o.createdDate, o.occurredAt, o.date, o.timestamp].find(x => x), t = typeof quando === 'number' ? (quando < 1e12 ? quando * 1000 : quando) : Date.parse(quando), id = o.id ?? o.postId;
    if (testo && t && id != null) { out.push({ id: 'et' + id, t, testo: testoPulito(testo) }); return; }
    Object.values(o).forEach(x => visita(x, prof + 1));
  };
  visita(j, 0);
  if (!out.length && !(Array.isArray(j) ? !j.length : Object.values(j || {}).some(x => Array.isArray(x) && !x.length))) throw new Error('formato dei post eToro non riconosciuto');
  return out;
}

const elencoFonti = ({ chiavi = null } = {}) => [
  { id: 'mastodon', nome: 'Mastodon (mastodon.social)', gruppo: 'social', ogni: 10 * MIN, leggi: mastodon('mastodon.social', ['bitcoin', 'crypto', 'ethereum', 'btc', 'cryptocurrency', 'stocks', 'stockmarket']) },
  { id: 'mastodon-it', nome: 'Mastodon Italia (mastodon.uno)', gruppo: 'social', ogni: 15 * MIN, leggi: mastodon('mastodon.uno', ['bitcoin', 'criptovalute', 'borsa', 'finanza']) },
  { id: 'bluesky', nome: 'Bluesky (campione: 1 minuto ogni 5)', gruppo: 'social', ogni: 5 * MIN, leggi: bluesky() },
  { id: '4chan', nome: '4chan /biz/', gruppo: 'social', ogni: 10 * MIN, leggi: biz },
  { id: 'hackernews', nome: 'Hacker News', gruppo: 'social', ogni: 15 * MIN, leggi: hackerNews() },
  { id: 'etoro', nome: 'eToro', gruppo: 'social', ogni: 15 * MIN, leggi: etoro({ chiavi }) },
  { id: 'rss-cripto', nome: 'Notizie cripto (CoinDesk, The Block, Bitcoin Magazine, CryptoSlate, Criptovaluta.it)', gruppo: 'notizie', ogni: 15 * MIN, leggi: rss([['CoinDesk', 'https://www.coindesk.com/arc/outboundfeeds/rss/'], ['The Block', 'https://www.theblock.co/rss.xml'], ['Bitcoin Magazine', 'https://bitcoinmagazine.com/feed'], ['CryptoSlate', 'https://cryptoslate.com/feed/'], ['Criptovaluta.it', 'https://www.criptovaluta.it/feed']]) },
  { id: 'rss-finanza', nome: 'Notizie di finanza (CNBC, MarketWatch, Il Sole 24 Ore)', gruppo: 'notizie', ogni: 15 * MIN, leggi: rss([['CNBC', 'https://www.cnbc.com/id/100003114/device/rss/rss.html'], ['MarketWatch', 'https://feeds.content.dowjones.io/public/rss/mw_topstories'], ['Il Sole 24 Ore', 'https://www.ilsole24ore.com/rss/finanza.xml']]) },
  // Queste due le scaricano già sentimento.js e notizie.js: qui arrivano senza altre richieste.
  { id: 'cointelegraph', nome: 'Cointelegraph', gruppo: 'notizie', interna: true },
  { id: 'google-news', nome: 'Google News, Decrypt', gruppo: 'notizie', interna: true },
];
module.exports = { elencoFonti, SIMBOLI, scarica, mastodon, biz, hackerNews, bluesky, rss, etoro, postEtoro, chiaveTitolo, MIN, H };
