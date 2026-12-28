'use strict';
// Umore del mercato da fonti pubbliche, sola lettura, senza chiavi né account:
//  - Fear & Greed Index (alternative.me): un numero 0-100 al giorno, con storia lunga.
//  - Titoli di Cointelegraph (feed RSS pubblico): li contiamo e diamo un punteggio a parole chiave.
// I social stanno in fonti.js e social.js.
const fs = require('fs');
const path = require('path');
const { scaricaGiornaliero, comeCandele, analisiFasi, festivita } = require('./storico');

const POS = ['surge', 'rally', 'soar', 'jump', 'gain', 'bull', 'record', 'adopt', 'approve', 'inflow', 'breakout', 'rebound', 'recover', 'boom', 'rise', 'climb', 'upgrade', 'partnership', 'launch'];
const NEG = ['crash', 'plunge', 'drop', 'fall', 'bear', 'hack', 'scam', 'ban', 'lawsuit', 'sell-off', 'selloff', 'liquidat', 'fear', 'dump', 'slump', 'collapse', 'fraud', 'outflow', 'exploit', 'drain', 'sink', 'tumble', 'warn', 'risk'];

// Da -1 (tutto negativo) a +1 (tutto positivo): parole cercate come inizio di parola.
function punteggio(titolo) {
  const t = String(titolo).toLowerCase(), conta = l => l.filter(w => new RegExp('\\b' + w).test(t)).length;
  const s = conta(POS) - conta(NEG);
  return Math.max(-1, Math.min(1, s));
}

function leggiRss(xml) {
  const val = (b, tag) => { const m = b.match(new RegExp(`<${tag}[^>]*>\\s*(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?\\s*</${tag}>`)); return m ? m[1].trim() : ''; };
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => ({ titolo: val(m[1], 'title'), link: val(m[1], 'link'), t: Date.parse(val(m[1], 'pubDate')) || 0 }))
    .filter(x => x.titolo && x.link && x.t);
}

const corr = (a, b) => {
  const n = a.length, ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
  return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0;
};

// fng: [{giorno, valore}] ; prezzi: [{giorno, chiude}] (un valore al giorno, giorno = timestamp UTC a mezzanotte).
// Per ogni distanza chiede: quando l'indice era alto/basso, cosa ha fatto il prezzo nei giorni dopo?
function analisi(fng, prezzi, orizzonti = [1, 3, 7]) {
  const px = new Map(prezzi.map(p => [p.giorno, p.chiude])), g = 86400_000;
  const righe = orizzonti.map(h => {
    const v = [], r = [];
    for (const f of fng) { const a = px.get(f.giorno), b = px.get(f.giorno + h * g); if (a && b) { v.push(f.valore); r.push((b / a - 1) * 100); } }
    const media = xs => xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null;
    const paura = r.filter((_, i) => v[i] <= 25), euforia = r.filter((_, i) => v[i] >= 75);
    return { giorni: h, n: v.length, correlazione: v.length >= 3 ? corr(v, r) : null,
      dopoPaura: { n: paura.length, mediaPct: media(paura) }, dopoEuforia: { n: euforia.length, mediaPct: media(euforia) } };
  });
  const forte = righe.some(x => x.n >= 60 && x.correlazione !== null && Math.abs(x.correlazione) >= 0.3);
  return { righe, verdetto: forte ? 'Sul passato si vede un legame, ma non è una prova: serve ripeterlo su periodi diversi.'
    : 'Sul passato il legame è debole o assente: l’umore da solo non basta per prevedere il prezzo.' };
}

class Sentimento {
  constructor({ dati, mercato, diario = null, intervalloMs = 15 * 60_000 }) {
    this.diario = diario; this.dati = dati; this.file = path.join(dati, 'sentimento.json'); this.fasi = null; this.festivita = null; this.mercato = mercato; this.intervalloMs = intervalloMs;
    this.fng = []; this.titoli = []; this.errori = {}; this.analisi = null; this.ultimoFng = 0;
    try { this.titoli = JSON.parse(fs.readFileSync(this.file, 'utf8')).titoli || []; } catch { /* prima volta */ }
  }

  async aggiorna() {
    await Promise.all([this.leggiFng(), this.leggiTitoli()]);
  }

  async leggiFng() {
    if (Date.now() - this.ultimoFng < 3600_000) return;
    try {
      const r = await fetch('https://api.alternative.me/fng/?limit=0', { signal: AbortSignal.timeout(10_000) });
      if (!r.ok) throw new Error('risposta ' + r.status);
      const j = await r.json();
      this.fng = j.data.map(d => ({ giorno: +d.timestamp * 1000, valore: +d.value })).filter(d => d.valore >= 0 && d.valore <= 100).sort((a, b) => a.giorno - b.giorno);
      const candele = await this.mercato.grafico('XBTEUR', 1440);
      this.analisi = analisi(this.fng, candele.map(c => ({ giorno: Math.floor(c.t / 86400_000) * 86400_000, chiude: c.chiude })));
      this.ultimoFng = Date.now(); delete this.errori.fng;
    } catch (e) { this.errori.fng = e.message; return; }
    try { // storico lungo da Binance: durata delle fasi e festività
      const c = comeCandele(await scaricaGiornaliero(this.dati));
      this.fasi = analisiFasi(this.fng, c); this.festivita = c.length > 400 ? festivita(c, this.fng) : null; delete this.errori.storico;
    } catch (e) { this.errori.storico = e.message; }
  }

  async leggiTitoli() {
    if (this.ultimoTitoli && Date.now() - this.ultimoTitoli < this.intervalloMs) return;
    this.ultimoTitoli = Date.now();
    try {
      const r = await fetch('https://cointelegraph.com/rss', { signal: AbortSignal.timeout(10_000), headers: { 'user-agent': 'MyTrade (lettura pubblica, 1 richiesta ogni 15 min)' } });
      if (!r.ok) throw new Error('risposta ' + r.status);
      const visti = new Set(this.titoli.map(x => x.link)), nuovi = leggiRss(await r.text()).filter(x => !visti.has(x.link));
      if (nuovi.length) {
        this.titoli = this.titoli.concat(nuovi.map(x => ({ ...x, punteggio: punteggio(x.titolo), fonte: 'Cointelegraph' }))).sort((a, b) => a.t - b.t).slice(-3000);
        if (this.diario) this.diario.archivia('titoli.jsonl', this.titoli, x => x.link);
        fs.mkdirSync(path.dirname(this.file), { recursive: true });
        fs.writeFileSync(this.file + '.tmp', JSON.stringify({ titoli: this.titoli })); fs.renameSync(this.file + '.tmp', this.file);
      }
      delete this.errori.titoli;
    } catch (e) { this.errori.titoli = e.message; }
  }

  vista() {
    const ora = Date.now(), ultimi = h => this.titoli.filter(x => x.t > ora - h * 3600_000);
    const media = xs => xs.length ? xs.reduce((s, x) => s + x.punteggio, 0) / xs.length : null;
    return {
      fng: this.fng.slice(-120).map(f => [f.giorno, f.valore]), analisi: this.analisi, fasi: this.fasi, festivita: this.festivita, errori: this.errori,
      titoli: { ultime24h: ultimi(24).length, mediaPunteggio24h: media(ultimi(24)), totaleRaccolti: this.titoli.length, primoRaccolto: this.titoli[0] ? this.titoli[0].t : null,
        recenti: this.titoli.slice(-12).reverse().map(x => ({ titolo: x.titolo, link: x.link, t: x.t, punteggio: x.punteggio, fonte: x.fonte })) },
    };
  }
}
module.exports = { Sentimento, punteggio, leggiRss, analisi };
