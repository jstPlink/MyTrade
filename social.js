'use strict';
// Raccoglie i segnali dalle fonti (fonti.js) e li confronta con il prezzo. Conserva SOLO conteggi per quarto d'ora:
// numero di post, somma dei toni, citazioni di X, temi. Autori e testi non vengono salvati: pochi testi recenti restano in
// memoria per qualche ora (mai su disco), solo per l'agente Gemini e solo dalle fonti in TESTI_OK.
// Correlazione non è causa: qui si misura se due cose si sono mosse insieme, non perché.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { tono, temi, citaX } = require('./tono');
const { elencoFonti } = require('./fonti');

const MIN = 60_000, H = 60 * MIN, Q = 15 * MIN, G = 24 * H;
const TIENI = 30 * G, TIENI_VISTI = 9 * G, MIN_ORE = 6, MIN_CAMPIONI = 48, RITARDI = [-6, -3, -1, 0, 1, 3, 6];
// Fuori: eToro e 4chan (solo aggregati per scelta) e Mastodon, che chiede di non usare i suoi contenuti con i modelli linguistici.
const TESTI_OK = ['bluesky', 'hackernews', 'rss-cripto', 'rss-finanza', 'cointelegraph', 'google-news'];
// Via link, menzioni, email e numeri lunghi: restano solo le parole.
const anonimo = s => s.replace(/(?:https?:\/\/|www\.)\S+/gi, '').replace(/\S+@\S+\.\S+/g, '').replace(/@[\w.-]+/g, '').replace(/\b[\w-]+(?:\.[\w-]+)*\.(?:com|social|xyz|io|net|org|eth)\b\S*/gi, '').replace(/\b(?:0x[a-f0-9]{8,}|(?:bc1|[13])[a-z0-9]{24,})\b/gi, '').replace(/\+?\d[\d\s().-]{7,}\d/g, '').replace(/[<>{}\[\]`\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
const hash = s => crypto.createHash('sha1').update(String(s)).digest('base64').slice(0, 14);
const media = v => v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0;
const sd = v => { const m = media(v); return v.length > 1 ? Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1)) : 0; };
const tondo = (x, k = 3) => x === null || !Number.isFinite(x) ? null : +x.toFixed(k);

function pearson(a, b) {
  const ma = media(a), mb = media(b); let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; }
  return aa > 1e-12 && bb > 1e-18 ? ab / Math.sqrt(aa * bb) : null;
}
// serie: Map ora -> valore ; rendimenti: Map ora -> variazione del prezzo in quell'ora.
// Ritardo +k: il segnale dell'ora h con il prezzo dell'ora h+k (i social vengono PRIMA). Ritardo -k: viene prima il prezzo.
function correlazione(serie, rendimenti, k) {
  const a = [], b = [];
  for (const [h, v] of serie) { const r = rendimenti.get(h + k * H); if (v !== null && r !== undefined) { a.push(v); b.push(r); } }
  const n = a.length, r = n >= 3 ? pearson(a, b) : null;
  return { ritardo: k, n, r: n >= MIN_CAMPIONI ? tondo(r) : null, sufficienti: n >= MIN_CAMPIONI, oltreIlCaso: n >= MIN_CAMPIONI && r !== null && Math.abs(r) > 3 / Math.sqrt(n), grezzo: r };
}

class Social {
  constructor({ dati, mercato = null, ora = Date.now, fonti = elencoFonti() }) {
    Object.assign(this, { mercato, ora, fonti }); this.file = path.join(dati, 'social.json');
    this.secchi = {}; this.copertura = {}; this.visti = {}; this.prezzi = {}; this.stati = {}; this.cache = new Map(); this.salvato = 0; this.sporco = false; this.recenti = [];
    try { const j = JSON.parse(fs.readFileSync(this.file, 'utf8')); for (const k of ['secchi', 'copertura', 'visti', 'prezzi', 'stati']) if (j[k] && typeof j[k] === 'object') this[k] = j[k]; } catch { /* prima volta */ }
    for (const f of fonti) { this.secchi[f.id] ||= {}; const s = this.stati[f.id] || {}; this.stati[f.id] = { ultimoOk: s.ultimoOk || 0, errori: 0, errore: null, prossimo: 0, nota: '' }; }
  }

  // ---------- raccolta ----------
  // Fa partire le letture dovute. Ogni fonte va per conto suo: una che cade o è lenta non ferma le altre né i bot.
  aggiorna() {
    const ora = this.ora(), attese = [];
    for (const f of this.fonti) {
      const s = this.stati[f.id];
      if (f.interna || s.inCorso) continue;
      if (f.leggi.configurata && !f.leggi.configurata()) { s.spenta = true; s.errore = null; s.errori = 0; s.prossimo = 0; continue; }
      s.spenta = false;
      if (f.leggi.chiaviNuove && s.errori && f.leggi.chiaviNuove()) s.prossimo = 0;
      if (ora < s.prossimo) continue;
      s.inCorso = true;
      attese.push(Promise.resolve().then(() => f.leggi()).then(r => this.ingerisci(f.id, r.voci, { da: r.da, campione: r.campione, nota: r.nota }))
        .catch(e => this.fallita(f, e)).finally(() => { s.inCorso = false; }));
    }
    this.segnaPrezzi();
    return Promise.all(attese).then(() => this.salva());
  }

  fallita(f, e) { // attesa crescente: x2 a ogni errore di fila, al massimo 6 ore (o quanto chiede il sito)
    const s = this.stati[f.id]; s.errori++; s.errore = String(e.message || 'errore').slice(0, 160);
    s.prossimo = this.ora() + Math.min(6 * H, Math.max(f.ogni * 2 ** Math.min(s.errori, 6), e.attendi || 0));
  }

  ingerisci(id, voci, { da = 0, campione = false, nota = '', errore = null } = {}) {
    const f = this.fonti.find(x => x.id === id), s = this.stati[id], ora = this.ora(), ogni = f.ogni || 30 * MIN;
    if (errore) { s.errore = String(errore).slice(0, 160); return 0; }
    // Buco: app spenta o fonte caduta più a lungo di quanto la pagina letta riesca a coprire. Il conteggio riparte da lì.
    const buco = !this.copertura[id] || (ora - s.ultimoOk > 2.5 * ogni + Q && (campione || da > s.ultimoOk));
    if (buco) this.copertura[id] = campione ? ora : da || ora;
    let nuovi = 0; const sec = this.secchi[id];
    for (const v of voci) {
      if (!(v.t > ora - 8 * G && v.t <= ora + 5 * MIN)) continue;
      const corto = v.testo.toLowerCase().replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim(), chiavi = [hash(v.id)];
      if (corto.length > 40) chiavi.push(hash(corto.slice(0, 200))); // lo stesso testo ripetuto (spam, copie) conta una volta
      if (chiavi.some(k => this.visti[k])) continue;
      for (const k of chiavi) this.visti[k] = Math.round(ora / 1000);
      const t = Math.floor(v.t / Q) * Q, b = sec[t] ||= [0, 0, 0, {}];
      b[0]++; b[1] = tondo(b[1] + tono(v.testo)); if (citaX(v.testo)) b[2]++;
      for (const x of temi(v.testo)) b[3][x] = (b[3][x] || 0) + 1;
      if (TESTI_OK.includes(id) && v.t > ora - 6 * H) this.recenti.push({ t: v.t, fonte: id, testo: anonimo(v.testo) });
      nuovi++;
    }
    this.recenti = this.recenti.filter(x => x.t > ora - 6 * H).sort((a, b) => b.t - a.t).slice(0, 200);
    Object.assign(s, { ultimoOk: ora, errori: 0, errore: null, prossimo: ora + ogni, nota });
    if (nuovi) this.sporco = true; this.cache.clear();
    return nuovi;
  }

  // Una ventina di frasi, un po' da ogni fonte, dalle più recenti: per l'agente, sempre come contenuto non fidato.
  testi(max = 18) {
    const per = TESTI_OK.map(f => this.recenti.filter(x => x.fonte === f && x.testo.length > 25)), out = [];
    for (let i = 0; out.length < max && per.some(l => l[i]); i++) for (const l of per) if (l[i] && out.length < max) out.push({ tipo: this.fonti.find(f => f.id === l[i].fonte)?.gruppo === 'social' ? 'post' : 'notizia', ore_fa: +((this.ora() - l[i].t) / H).toFixed(1), testo: l[i].testo });
    return out;
  }

  // Lettura immediata di una fonte, per il pulsante "Prova collegamento".
  async provaFonte(id) { const s = this.stati[id]; if (!s.inCorso) { s.prossimo = 0; const altre = this.fonti; try { this.fonti = altre.filter(f => f.id === id); var p = this.aggiorna(); } finally { this.fonti = altre; } await p; } }

  segnaPrezzi() { // chiusura di ogni ora intera, dalle candele da 15 minuti che l'app ha già
    for (const c of (this.mercato && this.mercato.candele) || []) if (c.t % H === 3 * Q) this.prezzi[c.t - 3 * Q] = c.chiude;
  }

  salva(forza) {
    const ora = this.ora(); if (!forza && (!this.sporco || ora - this.salvato < 5 * MIN)) return;
    for (const f of Object.keys(this.secchi)) for (const t of Object.keys(this.secchi[f])) if (+t < ora - TIENI) delete this.secchi[f][t];
    for (const k of Object.keys(this.visti)) if (this.visti[k] * 1000 < ora - TIENI_VISTI) delete this.visti[k];
    for (const t of Object.keys(this.prezzi)) if (+t < ora - TIENI) delete this.prezzi[t];
    try {
      const stati = Object.fromEntries(Object.entries(this.stati).map(([k, s]) => [k, { ultimoOk: s.ultimoOk }]));
      fs.writeFileSync(this.file + '.tmp', JSON.stringify({ secchi: this.secchi, copertura: this.copertura, visti: this.visti, prezzi: this.prezzi, stati })); fs.renameSync(this.file + '.tmp', this.file);
      this.salvato = ora; this.sporco = false;
    } catch (e) { console.error('Social: ' + e.message); }
  }

  // ---------- analisi ----------
  viva(f, ora = this.ora()) { const s = this.stati[f.id]; return !s.spenta && s.ultimoOk > 0 && ora - s.ultimoOk < 3 * (f.ogni || 30 * MIN) + 30 * MIN; }

  // Serie di ore che finiscono in "fine", dalla più vecchia. Ogni fonte è confrontata con la PROPRIA normalità, così una
  // fonte che si aggiunge o cade non sposta il livello. vol = scostamento del numero di post; tono = scostamento del tono.
  composita(gruppo, fine, ore, soloVive = true) {
    const fonti = this.fonti.filter(f => f.gruppo === gruppo && this.copertura[f.id] && (!soloVive || this.viva(f, fine + Q)) && fine - this.copertura[f.id] >= MIN_ORE * H);
    const righe = Array.from({ length: ore }, (_, i) => ({ t: fine - (ore - i) * H, n: 0, somma: 0, x: 0, temi: {}, dv: [], dt: 0 }));
    for (const f of fonti) {
      const sec = this.secchi[f.id], mie = [];
      for (const r of righe) {
        if (r.t < this.copertura[f.id]) continue;
        let n = 0, s = 0, x = 0;
        for (let t = r.t; t < r.t + H; t += Q) { const b = sec[t]; if (!b) continue; n += b[0]; s += b[1]; x += b[2]; for (const [k, v] of Object.entries(b[3])) r.temi[k] = (r.temi[k] || 0) + v; }
        mie.push([r, n, s]); r.n += n; r.somma += s; r.x += x;
      }
      const mv = media(mie.map(m => Math.log1p(m[1]))), tot = mie.reduce((s, m) => s + m[1], 0), mt = tot ? mie.reduce((s, m) => s + m[2], 0) / tot : 0;
      if (tot >= 3) for (const [r, n, s] of mie) { r.dv.push(Math.log1p(n) - mv); r.dt += s - n * mt; }
    }
    return { fonti: fonti.map(f => f.id), righe: righe.map(r => ({ t: r.t, n: r.n, x: r.x, temi: r.temi, tonoGrezzo: r.n ? r.somma / r.n : null, vol: r.dv.length ? media(r.dv) : null, tono: r.n >= 3 ? r.dt / r.n : null })) };
  }

  // L'ultima ora già letta (con un quarto d'ora di margine per i ritardi) contro le ore precedenti, fino a 3 giorni.
  adesso(gruppo) {
    const fine = Math.floor((this.ora() - Q) / Q) * Q, c = this.composita(gruppo, fine, 72), nomi = gruppo === 'social' ? 'I social' : 'Le notizie';
    const buone = c.righe.filter(r => r.vol !== null);
    if (buone.length < MIN_ORE) { const attive = this.fonti.some(f => f.gruppo === gruppo && this.viva(f)); return { pronto: false, motivo: attive ? `${nomi} hanno ancora poche ore di dati (ne servono almeno ${MIN_ORE}).` : `${nomi} non sono disponibili adesso.` }; }
    const u = c.righe[c.righe.length - 1], prima = buone.slice(0, -1), p3 = c.righe.slice(-3), n3 = p3.reduce((s, r) => s + r.n, 0);
    const tn = prima.filter(r => r.tono !== null).map(r => r.tono), dt3 = n3 ? p3.reduce((s, r) => s + (r.tono || 0) * r.n, 0) / n3 : null;
    return { pronto: true, fonti: c.fonti, ore: buone.length, n: u.n, n3, normale: tondo(media(prima.map(r => r.n)), 1), tono: tondo(u.tonoGrezzo),
      tono3: n3 ? tondo(p3.reduce((s, r) => s + (r.tonoGrezzo || 0) * r.n, 0) / n3) : null,
      z: u.vol === null ? null : tondo((u.vol - media(prima.map(r => r.vol))) / Math.max(sd(prima.map(r => r.vol)), .2), 2),
      zTono: dt3 === null || tn.length < 5 ? null : tondo((dt3 - media(tn)) / Math.max(sd(tn), .05), 2), x: u.x };
  }

  rendimenti() {
    const m = new Map(); for (const k of Object.keys(this.prezzi)) { const h = +k, p = this.prezzi[h - H]; if (p) m.set(h, this.prezzi[h] / p - 1); }
    return m;
  }
  seriePerCorrelazione() {
    const fine = Math.floor((this.ora() - Q) / H) * H, r = {};
    for (const g of ['social', 'notizie']) { const c = this.composita(g, fine, TIENI / H, false).righe; r[g + '-tono'] = new Map(c.map(x => [x.t, x.tono])); r[g + '-volume'] = new Map(c.map(x => [x.t, x.vol])); }
    return r;
  }
  correlazioni() {
    return this.ricorda('corr', 5 * MIN, () => { const serie = this.seriePerCorrelazione(), ren = this.rendimenti(); return Object.fromEntries(Object.entries(serie).map(([k, s]) => [k, RITARDI.map(d => correlazione(s, ren, d))])); });
  }
  // Per la strategia che impara: legame tra segnale e prezzo dell'ora DOPO, usando solo ore già finite, e valore attuale del segnale.
  impara() {
    const serie = this.seriePerCorrelazione(), ren = this.rendimenti();
    return Object.entries(serie).map(([segnale, s]) => {
      const c = correlazione(s, ren, 1), v = [...s.values()].filter(x => x !== null), ultimo = [...s.values()].pop();
      return { segnale, n: c.n, r: tondo(c.grezzo), adesso: ultimo === null || ultimo === undefined || !this.fonti.some(f => segnale.startsWith(f.gruppo) && this.viva(f)) ? null : tondo((ultimo - media(v)) / (sd(v) || 1), 2) };
    });
  }

  ricorda(k, ms, crea) { const c = this.cache.get(k), ora = this.ora(); if (c && ora - c.t < ms) return c.v; const v = crea(); this.cache.set(k, { t: ora, v }); return v; }
  // Quello che ricevono le strategie: uguale per tutte, calcolato una volta al minuto.
  perStrategie() { return this.ricorda('strat', MIN, () => ({ social: this.adesso('social'), notizie: this.adesso('notizie'), impara: this.impara() })); }

  vista() {
    return this.ricorda('vista', MIN, () => {
      const ora = this.ora(), fine = Math.floor((ora - Q) / Q) * Q, ren = this.rendimenti();
      const gruppo = g => { const c = this.composita(g, fine, 48), g24 = c.righe.slice(-24), t = {}; for (const r of g24) for (const [k, v] of Object.entries(r.temi)) t[k] = (t[k] || 0) + v;
        return { ...this.adesso(g), serie: c.righe.map(r => [r.t, r.vol === null ? null : r.n, tondo(r.tonoGrezzo)]), temi: Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 6), n24: g24.reduce((s, r) => s + r.n, 0), x24: g24.reduce((s, r) => s + r.x, 0) }; };
      return { ora, minCampioni: MIN_CAMPIONI, orePrezzo: ren.size, social: gruppo('social'), notizie: gruppo('notizie'),
        correlazioni: Object.fromEntries(Object.entries(this.correlazioni()).map(([k, l]) => [k, l.map(({ grezzo: _g, ...x }) => x)])),
        fonti: this.fonti.map(f => { const s = this.stati[f.id], sec = this.secchi[f.id]; let n = 0; for (let t = Math.floor(ora / Q) * Q; t > ora - G; t -= Q) n += sec[t] ? sec[t][0] : 0;
          return { id: f.id, nome: f.nome, gruppo: f.gruppo, ogniMin: f.interna ? null : f.ogni / MIN, stato: s.spenta ? 'spenta' : s.errore ? 'errore' : s.ultimoOk ? 'attiva' : 'in partenza', errore: s.errore, nota: s.nota || '', ultimoOk: s.ultimoOk || null, prossimo: s.errori ? s.prossimo : null, post24h: n, copertaDa: this.copertura[f.id] || null }; }) };
    });
  }
}
module.exports = { anonimo, Social, correlazione, pearson, MIN_CAMPIONI, RITARDI };
