'use strict';
// Archivio storico per l'allenamento: prezzi a 1 ora, notizie (solo conteggi e tono), indice paura/avidità. Scarica piano, un file per volta,
// e riprende da dove era rimasto: un file già presente non si riscarica. I dati stanno in dati/storico/<anno>/, mai nel repository.
// Dal 2024 in poi i dati si conservano ma restano chiusi: l'allenamento non li può leggere (vedi allenamento/dati.js).
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const { tono, temi } = require('./tono');
const H = 3600_000, G = 24 * H, PRIMO = 2020, LIBERO_FINO = 2023, SPAZIO_MIN = 2e9;
// Binance Vision, uso personale non commerciale (CC BY-NC-SA 4.0). Prezzi in USDT, convertiti in euro da chi li legge.
const COPPIE = { BTC: 'BTCUSDT', ETH: 'ETHUSDT', SOL: 'SOLUSDT', XRP: 'XRPUSDT', ADA: 'ADAUSDT', LTC: 'LTCUSDT', LINK: 'LINKUSDT', DOGE: 'DOGEUSDT', ZEC: 'ZECUSDT', NEAR: 'NEARUSDT', EUR: 'EURUSDT' };
const HOST = { binance: 'https://data.binance.vision', gdelt: 'https://data.gdeltproject.org', hn: 'https://hn.algolia.com', fng: 'https://api.alternative.me', bce: 'https://data-api.ecb.europa.eu' };
const PAUSA = { binance: 400, gdelt: 1000, hn: 3000, fng: 3000, bce: 3000 };
const CRIPTO = /\b(bitcoins?|btc|crypto\w*|ethereum|criptovalut\w*|cripto)\b/i;
const due = n => String(n).padStart(2, '0'), attendi = ms => new Promise(r => setTimeout(r, ms));
const compatta = t => new Date(t).toISOString().slice(0, 19).replace(/[-:T]/g, '');

function apriZip(b) { // un solo file dentro lo zip
  let f = b.length - 22; while (f >= 0 && b.readUInt32LE(f) !== 0x06054b50) f--; if (f < 0) throw new Error('zip rovinato');
  const c = b.readUInt32LE(f + 16), metodo = b.readUInt16LE(c + 10), n = b.readUInt32LE(c + 20), l = b.readUInt32LE(c + 42), da = l + 30 + b.readUInt16LE(l + 26) + b.readUInt16LE(l + 28), x = b.subarray(da, da + n);
  return (metodo === 0 ? x : zlib.inflateRawSync(x)).toString('utf8');
}

class Archivio {
  constructor({ dati, ora = Date.now, chiedi = (...a) => fetch(...a), pausa = PAUSA }) {
    Object.assign(this, { dir: path.join(dati, 'storico'), ora, chiedi, pausa }); this.fermi = {}; this.errori = {}; this.gira = false; this.nota = '';
  }
  file(l) { return path.join(this.dir, l.id); }
  get acceso() { return fs.existsSync(path.join(this.dir, 'acceso')); }
  accendi() { fs.mkdirSync(this.dir, { recursive: true }); fs.writeFileSync(path.join(this.dir, 'acceso'), ''); this.parti(); }
  pausaAdesso() { fs.rmSync(path.join(this.dir, 'acceso'), { force: true }); }

  // Tutto quello che serve, in ordine: prima gli anni dell'allenamento, poi quelli chiusi.
  lavori() {
    const ora = this.ora(), o = new Date(ora), annoOra = o.getUTCFullYear(), l = [], blocco = (da, a) => {
      for (let y = da; y <= a; y++) l.push({ id: `${y}/fng.json`, fonte: 'fng', anno: y }, { id: `${y}/cambio-bce.json`, fonte: 'bce', anno: y });
      for (let y = da; y <= a; y++) for (let m = y < PRIMO ? 11 : 1; m <= 12; m++) if (Date.UTC(y, m, 8) < ora) for (const k of Object.keys(COPPIE)) l.push({ id: `${y}/prezzi-${k}-${due(m)}.json`, fonte: 'binance', anno: y, mese: m, mercato: k });
      for (let y = Math.max(da, PRIMO); y <= a; y++) for (let m = 1; m <= 12; m++) if (Date.UTC(y, m, 2) < ora) l.push({ id: `${y}/hn-${due(m)}.json`, fonte: 'hn', anno: y, mese: m });
      for (let y = Math.max(da, PRIMO); y <= Math.min(a, LIBERO_FINO); y++) for (let t = Date.UTC(y, 0, 1); t < Date.UTC(y + 1, 0, 1) && t + 2 * G < ora; t += G) { const o = new Date(t), m = o.getUTCMonth() + 1, d = o.getUTCDate(); l.push({ id: `${y}/gdelt-${due(m)}${due(d)}.json`, fonte: 'gdelt', anno: y, mese: m, giorno: d }); } // le notizie degli anni chiusi si scaricano quando serviranno
    };
    blocco(PRIMO - 1, LIBERO_FINO); blocco(LIBERO_FINO + 1, annoOra); // il 2019 dà solo novembre e dicembre, per scaldare gli indicatori
    return l.filter(x => !(x.anno >= annoOra && ['fng', 'bce'].includes(x.fonte)));
  }

  async prendi(fonte, via, tipo = 'json') {
    const r = await this.chiedi(HOST[fonte] + via, { signal: AbortSignal.timeout(60_000) });
    if (r.status === 404) return null;
    if (!r.ok) throw Object.assign(new Error(`${fonte} ha risposto ${r.status}`), { attesa: r.status === 429 ? Math.max(120, +r.headers.get('retry-after') || 0) * 1000 : 0 });
    if (tipo === 'zip') return Buffer.from(await r.arrayBuffer());
    const t = await r.text(); if (tipo === 'testo') return t;
    try { return JSON.parse(t); } catch { throw Object.assign(new Error(`${fonte}: ${/limit/i.test(t) ? 'chiede di rallentare' : 'risposta non valida'}`), { attesa: 120_000 }); }
  }

  async binance(l) {
    const c = COPPIE[l.mercato], via = `/data/spot/monthly/klines/${c}/1h/${c}-1h-${l.anno}-${due(l.mese)}.zip`, z = await this.prendi('binance', via, 'zip');
    if (!z) return { assente: true }; // il mercato non esisteva ancora su Binance
    const s = await this.prendi('binance', via + '.CHECKSUM', 'testo'); if (!s || s.trim().split(/\s/)[0] !== crypto.createHash('sha256').update(z).digest('hex')) throw new Error('binance: il controllo del file non torna');
    const candele = apriZip(z).split('\n').filter(r => /^\d/.test(r)).map(r => { const x = r.split(','); return [+x[0] > 1e14 ? +x[0] / 1000 : +x[0], +x[1], +x[2], +x[3], +x[4], +x[5]]; });
    if (!candele.length || candele.some(k => k.some(v => !Number.isFinite(v)) || k[0] % H || !(k[3] > 0 && k[2] >= k[3]))) throw new Error('binance: candele non valide');
    return { candele };
  }
  // Elenco pubblico degli articoli (GDELT Article List, file da scaricare in blocco dal 1/1/2020). Per ogni ora leggo solo i file dei primi 5 minuti,
  // un campione sempre uguale (circa un quarto): tengo quanti articoli erano, quanti sulle cripto e il loro tono medio, con lo stesso dizionario dell'app dal vivo.
  async gdelt(l) {
    const ore = {}, visti = new Set(), giorno = Date.UTC(l.anno, l.mese - 1, l.giorno), coda = Array.from({ length: 24 * 5 }, (_, i) => giorno + Math.floor(i / 5) * H + (i % 5 + 1) * 60_000);
    const lavora = async () => { for (let t; (t = coda.shift()) !== undefined;) {
      const z = await this.prendi('gdelt', `/gdeltv3/gal/${compatta(t)}.gal.json.gz`, 'zip'); if (!z) continue; // in quel minuto non c'è un file
      const o = ore[Math.floor(t / H) * H] ||= [0, 0, 0]; let testo; try { testo = zlib.gunzipSync(z).toString('utf8'); } catch { throw new Error('gdelt: file rovinato'); }
      for (const r of testo.split('\n')) { if (!r) continue; o[1]++; if (!CRIPTO.test(r)) continue; let x; try { x = JSON.parse(r); } catch { continue; } const k = String(x.title || '').toLowerCase().trim(); if (!['en', 'it'].includes(x.lang) || !CRIPTO.test(k) || visti.has(k)) continue; visti.add(k); o[0]++; o[2] += tono(k); }
    } };
    await Promise.all([lavora(), lavora(), lavora()]); // tre alla volta
    for (const o of Object.values(ore)) o[2] = o[0] ? +(o[2] / o[0]).toFixed(4) : null;
    return { ore };
  }
  async hn(l) { // titoli letti e subito ridotti a: ora, tono, temi
    const da = Date.UTC(l.anno, l.mese - 1, 1) / 1000, a = Date.UTC(l.anno, l.mese, 1) / 1000, visti = new Map(); let tagliato = false;
    for (const q of ['bitcoin', 'cryptocurrency']) {
      const j = await this.prendi('hn', `/api/v1/search_by_date?tags=story&query=${q}&numericFilters=created_at_i>=${da},created_at_i<${a}&hitsPerPage=1000&attributesToRetrieve=title,created_at_i&attributesToHighlight=`);
      if (!j || !Array.isArray(j.hits)) throw new Error('hn: risposta non valida'); if (j.nbHits > j.hits.length) tagliato = true;
      for (const x of j.hits) visti.set(x.objectID, [x.created_at_i * 1000, tono(x.title), temi(x.title)]); await attendi(this.pausa.hn);
    }
    return { storie: [...visti.values()].sort((x, y) => x[0] - y[0]), tagliato };
  }
  async fng(l) { const j = await this.prendi('fng', '/fng/?limit=0'); return { giorni: j.data.map(x => [x.timestamp * 1000, +x.value]).filter(x => new Date(x[0]).getUTCFullYear() === l.anno).sort((a, b) => a[0] - b[0]) }; }
  async bce(l) { // dollari per un euro, cambio ufficiale del giorno: serve prima che EURUSDT esistesse
    const t = await this.prendi('bce', `/service/data/EXR/D.USD.EUR.SP00.A?format=csvdata&startPeriod=${l.anno}-01-01&endPeriod=${l.anno}-12-31`, 'testo'), r = t.trim().split(/\r?\n/).map(x => x.split(',')), d = r[0].indexOf('TIME_PERIOD'), v = r[0].indexOf('OBS_VALUE');
    if (d < 0 || v < 0) throw new Error('bce: risposta non valida'); return { giorni: r.slice(1).map(x => [Date.parse(x[d]), +x[v]]).filter(x => x[1] > 0) };
  }

  spazio() { try { const s = fs.statfsSync(this.dir); return s.bavail * s.bsize; } catch { return Infinity; } }
  async parti() { // fonti diverse in parallelo, ognuna con la sua pausa; un errore ferma per un po' solo quella fonte
    if (this.gira || !this.acceso) return; this.gira = true;
    try {
      const mancano = this.lavori().filter(l => !fs.existsSync(this.file(l)));
      await Promise.all(Object.keys(HOST).map(async fonte => {
        let male = 0;
        for (const l of mancano.filter(x => x.fonte === fonte)) for (;;) {
          if (!this.acceso) return;
          if (this.spazio() < SPAZIO_MIN) { this.nota = 'Poco spazio libero sul disco: mi sono fermato.'; return; }
          try {
            const d = await this[fonte](l), f = this.file(l); fs.mkdirSync(path.dirname(f), { recursive: true });
            fs.writeFileSync(f + '.tmp', JSON.stringify(d)); fs.renameSync(f + '.tmp', f); male = 0; delete this.errori[fonte]; delete this.fermi[fonte]; this.conta = null; await attendi(this.pausa[fonte]); break;
          } catch (e) { // attesa che raddoppia, fino a un'ora
            const ms = Math.min(H, Math.max(e.attesa || 0, 30_000) * 2 ** Math.min(male++, 6)); this.errori[fonte] = String(e.message).slice(0, 160); this.fermi[fonte] = this.ora() + ms;
            for (let r = ms; r > 0 && this.acceso; r -= 5000) await attendi(Math.min(5000, r));
          }
        }
      }));
    } finally { this.gira = false; }
  }

  // Copertura reale, anno per anno: quante ore ci sono, dove mancano, quanto spazio occupano.
  vista() {
    if (this.conta && this.ora() - this.contaT < 5 * 60_000) return { ...this.conta, acceso: this.acceso, nota: this.nota, errori: this.errori, fermi: this.fermi };
    const lavori = this.lavori(), fonti = {}, anni = {}; let byte = 0, fatti = 0;
    for (const l of lavori) {
      const f = fonti[l.fonte] ||= { fatti: 0, totale: 0 }; f.totale++; let testo; try { testo = fs.readFileSync(this.file(l), 'utf8'); } catch { continue; }
      f.fatti++; fatti++; byte += testo.length; if (l.anno < PRIMO) continue;
      const d = JSON.parse(testo), a = anni[l.anno] ||= { prezzi: {}, notizieOre: 0, storie: 0, indiceGiorni: 0 }, oreMese = (Date.UTC(l.anno, l.mese, 1) - Date.UTC(l.anno, l.mese - 1, 1)) / H;
      if (l.fonte === 'binance') { const p = a.prezzi[l.mercato] ||= { ore: 0, attese: 0, da: null, buchi: 0 }; if (d.candele) { const c = d.candele, da = p.da === null ? c[0][0] : Date.UTC(l.anno, l.mese - 1, 1); p.da ??= c[0][0]; p.ore += c.length; p.attese += p.da === c[0][0] ? (Date.UTC(l.anno, l.mese, 1) - da) / H : oreMese; p.buchi = p.attese - p.ore; } }
      if (l.fonte === 'gdelt') a.notizieOre += Object.keys(d.ore).length; if (l.fonte === 'hn') a.storie += d.storie.length; if (l.fonte === 'fng') a.indiceGiorni = d.giorni.length;
    }
    this.conta = { fatti, totale: lavori.length, byte, fonti, anni, liberoFino: LIBERO_FINO }; this.contaT = this.ora();
    return this.vista();
  }
}
module.exports = { apriZip, Archivio, apriZip, COPPIE, LIBERO_FINO, PRIMO };
