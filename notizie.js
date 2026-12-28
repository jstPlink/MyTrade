'use strict';
// Articoli degli ultimi 7 giorni (Google News RSS, un'interrogazione per giorno + Cointelegraph/Decrypt) con una
// valutazione automatica a parole chiave: temi, tono, spinta (acquisto/vendita/incertezza) e reazione del prezzo.
// Legge solo titolo e breve riassunto del feed, non l'articolo intero, quindi può sbagliare. Sola lettura, nessuna chiave.
const fs = require('fs');
const path = require('path');

const TEMI = [
  { id: 'etf', nome: 'ETF e grandi investitori', re: /\betfs?\b|inflows?|outflows?|institution|blackrock|fidelity|grayscale|treasury (?:buy|purchase|firm|compan)|strategy (?:buy|bought|adds)|saylor|microstrategy/, pos: 'Si parla di soldi dei grandi investitori in entrata.', neg: 'Si parla di soldi dei grandi investitori in uscita o frenati.', conta: 'I flussi dei grandi fondi muovono molta liquidità.' },
  { id: 'macro', nome: 'Economia e banche centrali', re: /\bfed\b|federal reserve|inflation|interest rates?|rate (?:cut|hike)|\bcpi\b|tariffs?|recession|powell|\becb\b|nasdaq|s&p|stock market|jobs report|treasury yield|dollar/, pos: 'Il contesto economico descritto aiuta gli investimenti rischiosi.', neg: 'Il contesto economico descritto spaventa chi investe in asset rischiosi.', conta: 'Tassi e inflazione cambiano la voglia di rischio di tutti i mercati.' },
  { id: 'regole', nome: 'Regole e politica', re: /\bsec\b|regulat|lawmakers?|congress|senate|\bbill\b|\bban\b|bans\b|lawsuit|court|\btax|\bmica\b|\bcftc\b|trump|government|legislation|policy/, pos: 'Si parla di regole o decisioni politiche favorevoli.', neg: 'Si parla di divieti, cause o regole che frenano il settore.', conta: 'Le regole decidono chi può comprare e con quali limiti.' },
  { id: 'sicurezza', nome: 'Hack e sicurezza', re: /hack|exploit|stolen|theft|breach|drain|scam|fraud|rug ?pull|vulnerab|attack/, pos: 'Si parla di sicurezza migliorata.', neg: 'Si parla di furti o attacchi: la fiducia cala.', conta: 'Gli hack fanno perdere fiducia, soprattutto sugli exchange.' },
  { id: 'quantum', nome: 'Rischio tecnologico (quantum)', re: /quantum/, pos: 'Si parla di soluzioni al rischio dei computer quantistici.', neg: 'Si parla del rischio che i computer quantistici minaccino la sicurezza di Bitcoin.', conta: 'È un timore di lungo periodo che pesa sull’umore.' },
  { id: 'mining', nome: 'Mining', re: /mining|miners?\b|hash ?rate/, pos: 'Si parla di mining in salute.', neg: 'Si parla di minatori in difficoltà o di restrizioni.', conta: 'I minatori vendono spesso i Bitcoin che producono.' },
  { id: 'adozione', nome: 'Adozione e aziende', re: /adopt|partnership|integrat|accepts?\b|payments?\b|stablecoin|tokeniz|launch(?:es)?\b|\bbanks?\b/, pos: 'Si parla di nuovi usi o nuovi partner.', neg: 'Si parla di progetti che rallentano o si fermano.', conta: 'Più uso reale vuol dire più domanda nel tempo.' },
  { id: 'mercato', nome: 'Prezzo e posizioni', re: /price|rall(?:y|ies)|surge|crash|plunge|liquidat|whales?\b|\bshorts?\b|\blongs?\b|resistance|support|\bbull|\bbear|\$\d/, pos: 'Si parla di prezzo in salita o di scommesse al rialzo.', neg: 'Si parla di prezzo in calo o di posizioni liquidate.', conta: 'Le liquidazioni a catena amplificano i movimenti.' },
  { id: 'altcoin', nome: 'Altre criptovalute', re: /ethereum|\beth\b|solana|\bxrp\b|cardano|dogecoin|altcoins?|memecoins?/, pos: 'Si parla di altre monete in crescita.', neg: 'Si parla di altre monete in calo.', conta: 'Spesso seguono Bitcoin, con oscillazioni più ampie.' },
  { id: 'exchange', nome: 'Exchange e aziende', re: /exchange|coinbase|binance|kraken|gemini|robinhood|\bipo\b|bankrupt/, pos: 'Si parla di buoni risultati di piattaforme e aziende.', neg: 'Si parla di guai di piattaforme e aziende.', conta: 'I problemi degli exchange colpiscono la fiducia di tutti.' },
];
const FORTI_POS = ['surge', 'soar', 'rally', 'rallies', 'record', 'all-time high', 'breakout', 'approve', 'approval', 'inflow', 'adopt'];
const POS = ['gain', 'rise', 'climb', 'rebound', 'recover', 'bull', 'upgrade', 'partnership', 'launch', 'support', 'accumulat', 'buy', 'jump', 'boom', 'pares gains'];
const FORTI_NEG = ['theft', 'attack', 'breach', 'crash', 'plunge', 'collapse', 'hack', 'exploit', 'stolen', 'ban', 'lawsuit', 'liquidat', 'bankrupt', 'fraud', 'dump', 'drain'];
const NEG = ['drop', 'fall', 'slump', 'sink', 'tumble', 'bear', 'fear', 'warn', 'risk', 'outflow', 'sell-off', 'selloff', 'slows', 'freeze', 'halt', 'concern', 'uncertain', 'threat', 'probe', 'delay', 'struggle', 'subdued', 'painful', 'brace'];
const ACQ = ['inflow', 'accumulat', 'buy', 'buying', 'adopt', 'approv', 'record', 'whales buy', 'demand', 'bought', 'adds'];
const VEN = ['theft', 'outflow', 'sell-off', 'selloff', 'liquidat', 'dump', 'ban', 'hack', 'crash', 'plunge', 'sells', 'selling', 'bankrupt', 'exits', 'drain'];
const INC = ['warn', 'may ', 'could', 'risk', 'probe', 'delay', 'uncertain', 'volatil', 'await', 'ahead of', 'concern', 'debate', 'brace', 'fear', 'struggle', 'subdued'];

const ha = (t, lista) => lista.filter(w => new RegExp('\\b' + w.replace(/[-]/g, '[- ]')).test(t)).length;
const pulisci = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&(?:nbsp|amp|quot|#\d+|#x[0-9a-f]+|lt|gt|apos);/gi, c => ({ '&amp;': '&', '&quot;': '"', '&lt;': '<', '&gt;': '>' }[c.toLowerCase()] || ' ')).replace(/\s+/g, ' ').trim();

// Valutazione di un articolo: { temi, tono (-2..2), spinta, parere }
function valuta(titolo, sommario = '') {
  const t = (titolo + ' ' + titolo + ' ' + pulisci(sommario)).toLowerCase(); // il titolo pesa il doppio
  const tono = Math.max(-2, Math.min(2, Math.round((2 * ha(t, FORTI_POS) + ha(t, POS) - 2 * ha(t, FORTI_NEG) - ha(t, NEG)) / 2)));
  const temi = TEMI.map(x => [x, (t.match(new RegExp(x.re.source, 'g')) || []).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([x]) => x);
  const acq = ha(t, ACQ), ven = ha(t, VEN), inc = ha(t, INC);
  const spinta = acq > ven ? 'acquisto' : ven > acq ? 'vendita' : acq && ven ? 'incertezza' : inc ? 'incertezza' : 'neutra';
  const tema = temi[0];
  const dice = tema ? (tono > 0 ? tema.pos : tono < 0 ? tema.neg : `${tema.nome}: nessun segnale netto.`) : 'Notizia di contesto sul settore.';
  const effetto = { acquisto: 'Può sostenere la domanda.', vendita: 'Può aumentare la pressione di vendita.', incertezza: 'Aumenta l’incertezza, di solito frena chi vuole entrare.', neutra: 'Per il mercato è contesto, non un segnale.' }[spinta];
  return { temi: temi.map(x => x.id), tono, spinta, parere: `${dice} ${tema && tema.conta && spinta !== 'neutra' ? tema.conta + ' ' : ''}${effetto}` };
}
const NOMI_TEMI = Object.fromEntries(TEMI.map(x => [x.id, x.nome]));

function leggiFeed(xml) {
  const val = (b, tag) => { const m = b.match(new RegExp(`<${tag}[^>]*>\\s*(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?\\s*</${tag}>`)); return m ? m[1].trim() : ''; };
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => {
    let titolo = pulisci(val(m[1], 'title')), fonte = val(m[1], 'source') ? pulisci(val(m[1], 'source')) : '';
    const g = titolo.match(/^(.*) - ([^-]{2,40})$/); // Google News: "Titolo - Testata"
    if (g && !fonte) { titolo = g[1]; fonte = g[2]; }
    return { titolo, fonte, link: val(m[1], 'link'), t: Date.parse(val(m[1], 'pubDate')) || 0, sommario: pulisci(val(m[1], 'description')).slice(0, 300) };
  }).filter(x => x.titolo && x.link && x.t);
}
const chiaveTitolo = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 70);

const g24 = 86400_000, giornoLocale = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// candele orarie: [{t, apre, max, min, chiude}] ; articoli già valutati. Ritorna i giorni ricostruiti.
function settimana(articoli, orarie, ora = Date.now(), giorni = 7) {
  const out = [];
  for (let k = giorni - 1; k >= 0; k--) {
    const rif = new Date(ora - k * g24), chiave = giornoLocale(rif.getTime());
    const c = orarie.filter(x => giornoLocale(x.t) === chiave);
    const arts = articoli.filter(a => giornoLocale(a.t) === chiave);
    const giorno = { chiave, t: c.length ? c[0].t : rif.getTime(), articoli: arts.length };
    if (c.length >= 2) {
      const apre = c[0].apre, chiude = c[c.length - 1].chiude, max = Math.max(...c.map(x => x.max)), min = Math.min(...c.map(x => x.min));
      let forte = null;
      for (let i = 0; i + 3 <= c.length; i++) { const r = c[i + 2].chiude / c[i].apre - 1; if (!forte || Math.abs(r) > Math.abs(forte.pct)) forte = { da: c[i].t, a: c[i + 2].t + 3600_000, pct: r }; }
      Object.assign(giorno, { serie: c.map(x => Math.round(x.chiude)), apre, chiude, max, min, pct: (chiude / apre - 1) * 100, escursionePct: (max / min - 1) * 100, parziale: k === 0, forte: forte && { da: forte.da, a: forte.a, pct: forte.pct * 100 } });
      if (forte) giorno.durante = arts.filter(a => a.t >= forte.da - 2 * 3600_000 && a.t <= forte.a).sort((a, b) => Math.abs(b.tono) - Math.abs(a.tono)).slice(0, 2).map(a => a.id);
    }
    giorno.tonoMedio = arts.length ? arts.reduce((s, a) => s + a.tono, 0) / arts.length : null;
    giorno.spinte = { acquisto: 0, vendita: 0, incertezza: 0, neutra: 0 }; for (const a of arts) giorno.spinte[a.spinta]++;
    const conta = {}; for (const a of arts) for (const t of a.temi) conta[t] = (conta[t] || 0) + 1;
    giorno.temi = Object.entries(conta).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, n]) => ({ id, nome: NOMI_TEMI[id], n }));
    giorno.principali = arts.slice().sort((a, b) => Math.abs(b.tono) - Math.abs(a.tono) || b.t - a.t).slice(0, 3).map(a => a.id);
    out.push(giorno);
  }
  return out;
}

// Dopo un articolo: come si è mosso il prezzo nelle 3 ore successive?
function reazione(a, orarie, ora = Date.now()) {
  const fine = a.t + 3 * 3600_000; if (fine > ora - 3600_000) return null;
  const i = orarie.findIndex(c => c.t <= a.t && a.t < c.t + 3600_000), j = orarie.findIndex(c => c.t <= fine && fine < c.t + 3600_000);
  if (i < 0 || j < 0 || j <= i) return null;
  return (orarie[j].apre / orarie[i].apre - 1) * 100;
}

function legameTonoPrezzo(articoli) {
  const v = articoli.filter(a => a.reazione !== null && a.reazione !== undefined);
  const media = xs => xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null;
  const pos = v.filter(a => a.tono > 0), neg = v.filter(a => a.tono < 0);
  return { n: v.length, dopoPositivi: { n: pos.length, mediaPct: media(pos.map(a => a.reazione)) }, dopoNegativi: { n: neg.length, mediaPct: media(neg.map(a => a.reazione)) },
    verdetto: v.length < 30 ? 'Pochi articoli per dire se il tono anticipa il prezzo.' : pos.length >= 10 && neg.length >= 10 && media(pos.map(a => a.reazione)) - media(neg.map(a => a.reazione)) > 0.3 ? 'Dopo i titoli positivi il prezzo è andato un po’ meglio che dopo quelli negativi, ma può essere un caso (il prezzo muove anche le notizie).' : 'Non si vede una differenza chiara tra prezzo dopo titoli positivi e negativi.' };
}

class Notizie {
  constructor({ dati, mercato, diario = null }) { this.diario = diario; this.file = path.join(dati, 'notizie.json'); this.mercato = mercato; this.articoli = []; this.errori = {}; this.ultimo = 0; this.giri = 0;
    try { this.articoli = JSON.parse(fs.readFileSync(this.file, 'utf8')).articoli || []; } catch { /* prima volta */ } }

  async scarica(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(12_000), headers: { 'user-agent': 'MyTrade (lettura pubblica, poche richieste ogni 30 min)' } });
    if (!r.ok) throw new Error('risposta ' + r.status);
    return leggiFeed(await r.text());
  }

  async aggiorna() {
    if (Date.now() - this.ultimo < 30 * 60_000) return;
    this.ultimo = Date.now(); this.errori = {};
    const ora = Date.now(), urls = [['Cointelegraph', 'https://cointelegraph.com/rss/tag/bitcoin'], ['Decrypt', 'https://decrypt.co/feed']];
    // Google News: un'interrogazione per giorno. I giorni passati si scaricano una volta sola, oggi e ieri a ogni giro.
    const primoGiro = this.giri === 0 || !this.articoli.length;
    for (let k = 7; k >= 0; k--) {
      if (!primoGiro && k > 1) continue;
      const d = new Date(ora - k * g24), n = new Date(ora - (k - 1) * g24), f = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
      urls.push([`Google News ${f(d)}`, `https://news.google.com/rss/search?q=bitcoin+after:${f(d)}+before:${f(n)}&hl=en-US&gl=US&ceid=US:en`]);
    }
    const visti = new Set(this.articoli.map(a => chiaveTitolo(a.titolo))), nuovi = [];
    for (const [nome, url] of urls) {
      try {
        for (const x of await this.scarica(url)) {
          if (x.t < ora - 8 * g24 || x.t > ora + 3600_000) continue;
          const c = chiaveTitolo(x.titolo); if (visti.has(c)) continue; visti.add(c);
          nuovi.push({ id: c.replace(/ /g, '-').slice(0, 60) + '-' + (x.t / 1000 | 0), titolo: x.titolo, fonte: x.fonte || nome.replace(/ \d.*/, ''), link: x.link, t: x.t, ...valuta(x.titolo, x.sommario) });
        }
      } catch (e) { this.errori[nome] = e.message; }
      await new Promise(r => setTimeout(r, 400)); // gentile con i server
    }
    this.giri++;
    this.articoli = this.articoli.concat(nuovi).filter(a => a.t > ora - 9 * g24).sort((a, b) => a.t - b.t).slice(-1500);
    // Archivio permanente: ogni articolo letto resta, anche quando esce dalla finestra dei 9 giorni.
    if (this.diario) try { this.diario.archivia('articoli.jsonl', this.articoli, a => a.id); } catch (e) { this.errori.diario = e.message; }
    if (nuovi.length) { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file + '.tmp', JSON.stringify({ articoli: this.articoli })); fs.renameSync(this.file + '.tmp', this.file); }
  }

  async vista() {
    const ora = Date.now(); let orarie = [];
    try { orarie = (await this.mercato.grafico('XBTEUR', 60)).map(c => ({ t: c.t, apre: c.apre, max: c.max, min: c.min, chiude: c.chiude })); } catch (e) { this.errori.prezzi = e.message; }
    const arts = this.articoli.filter(a => a.t > ora - 7 * g24).map(a => ({ ...a, reazione: reazione(a, orarie, ora) }));
    const sett = settimana(arts, orarie, ora);
    const sommario = { articoli: arts.length, tonoMedio: arts.length ? arts.reduce((s, a) => s + a.tono, 0) / arts.length : null, spinte: { acquisto: 0, vendita: 0, incertezza: 0, neutra: 0 } };
    for (const a of arts) sommario.spinte[a.spinta]++;
    const idUsati = new Set(sett.flatMap(g => [...(g.principali || []), ...(g.durante || [])]));
    return { settimana: sett, sommario, totale: arts.length, legame: legameTonoPrezzo(arts), nomiTemi: NOMI_TEMI, errori: this.errori,
      articoli: arts.slice().sort((a, b) => b.t - a.t).slice(0, 80).concat(arts.filter(a => idUsati.has(a.id))).filter((a, i, l) => l.findIndex(b => b.id === a.id) === i).map(({ sommario: _s, ...a }) => a) };
  }
}
module.exports = { Notizie, valuta, leggiFeed, settimana, reazione, legameTonoPrezzo };
