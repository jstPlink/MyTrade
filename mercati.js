'use strict';
// Prezzi veri dagli indirizzi pubblici di Kraken: sola lettura, niente chiavi, niente conto.
// Cripto in euro. Azioni ed ETF sono "xStocks": token che seguono il titolo, scambiati in dollari anche di notte e nel fine settimana;
// qui diventano euro con il cambio EUR/USD dello stesso momento.
const API = process.env.BOT_API || 'https://api.kraken.com';
const Q = 900_000, G = 86400_000, PER_GIRO = 6; // al massimo 6 letture di candele a giro, per restare nei limiti di Kraken
const LARGO = 0.015; // con una differenza tra compra e vendi oltre l'1,5% non si opera

const c = (id, nome, coppia) => ({ id, nome, coppia, tipo: 'cripto' }), a = (id, nome) => ({ id, nome, coppia: id + 'xUSD', tipo: 'azione' });
const LISTA = [
  c('BTC', 'Bitcoin', 'XBTEUR'), c('ETH', 'Ethereum', 'ETHEUR'), c('SOL', 'Solana', 'SOLEUR'), c('XRP', 'XRP', 'XRPEUR'), c('ADA', 'Cardano', 'ADAEUR'), c('LTC', 'Litecoin', 'LTCEUR'),
  c('LINK', 'Chainlink', 'LINKEUR'), c('DOGE', 'Dogecoin', 'XDGEUR'), c('ZEC', 'Zcash', 'ZECEUR'), c('NEAR', 'Near', 'NEAREUR'), c('TAO', 'Bittensor', 'TAOEUR'), c('HYPE', 'Hyperliquid', 'HYPEEUR'),
  a('NVDA', 'Nvidia'), a('AAPL', 'Apple'), a('GOOGL', 'Google'), a('AMZN', 'Amazon'), a('META', 'Meta'), a('TSLA', 'Tesla'), a('MSTR', 'Strategy'), a('SPY', 'Indice S&P 500'), a('QQQ', 'Indice Nasdaq 100'), a('GLD', 'Oro'),
];

async function chiedi(percorso) {
  const r = await fetch(API + percorso, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Kraken ha risposto ${r.status}`);
  const j = await r.json();
  if (j.error && j.error.length) throw new Error(j.error.join(', '));
  return j.result;
}
const serie = r => Object.entries(r).find(([k]) => k !== 'last')[1];
const candela = (k, f = 1) => ({ t: k[0] * 1000, apre: k[1] * f, max: k[2] * f, min: k[3] * f, chiude: k[4] * f, volume: +k[6] });
const pulita = k => k.replace(/^[XZ](\w{3})Z(EUR|USD)$/, '$1$2'); // XXBTZEUR → XBTEUR
const classe = m => m.tipo === 'azione' ? '&asset_class=tokenized_asset' : '';
const dev = v => { const m = v.reduce((s, x) => s + x, 0) / v.length; return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length); };

// Quanto è stabile un mercato, dalle candele di un giorno: variazione tipica, calo massimo, ampiezza media della giornata.
function stabilita(giorni, n = 30) {
  const g = giorni.slice(-n - 1); if (g.length < 8) return null;
  const r = g.slice(1).map((x, i) => x.chiude / g[i].chiude - 1); let max = 0, calo = 0;
  for (const x of g) { max = Math.max(max, x.chiude); calo = Math.max(calo, 1 - x.chiude / max); }
  return { giorni: r.length, volatilita: dev(r) * 100, caloMax: calo * 100, ampiezza: g.slice(1).reduce((s, x) => s + (x.max - x.min) / x.apre, 0) / r.length * 100, variazione: (g[g.length - 1].chiude / g[0].chiude - 1) * 100 };
}

// Le stesse misure durante la gara, dalle candele di un quarto d'ora (Kraken ne conserva circa 7 giorni).
function inGara(candele, da) {
  const c = candele.filter(k => k.t >= da); if (c.length < 8) return null;
  const r = c.slice(1).map((x, i) => x.chiude / c[i].chiude - 1); let max = 0, calo = 0;
  for (const x of c) { max = Math.max(max, x.max); calo = Math.max(calo, 1 - x.min / max); }
  return { ore: c.length / 4, volatilita: dev(r) * Math.sqrt(96) * 100, caloMax: calo * 100 };
}

class Mercato {
  constructor(voce, casa) { Object.assign(this, voce, { casa, tolto: false, prezzo: null, candele: [], giorni: [], errore: null, provata: 0, provataG: 0 }); }
  fattore() { return this.tipo === 'azione' ? (this.casa.cambio ? 1 / this.casa.cambio : NaN) : 1; }
  async leggi(minuti) {
    const f = this.fattore(); if (!(f > 0)) throw new Error('Manca il cambio euro-dollaro');
    return serie(await chiedi(`/0/public/OHLC?pair=${this.coppia}&interval=${minuti}${classe(this)}`)).map(k => candela(k, f));
  }
  // I token delle azioni possono fermarsi (fine settimana, feste): quattro ore senza un solo scambio = mercato fermo.
  fermo() { return this.tipo === 'azione' && this.candele.length >= 16 && this.candele.slice(-16).every(k => !k.volume); }
  daLeggere(ora) { const u = this.candele[this.candele.length - 1]; return ora - this.provata > 30_000 && (!u || ora >= u.t + 2 * Q + 8000); }
  // Candele per i grafici (non usate dai bot). Ricordo la risposta per 10 secondi.
  async grafico(minuti) {
    this.cache = this.cache || new Map(); const v = this.cache.get(minuti);
    if (v && Date.now() - v.quando < 10_000) return v.dati;
    const dati = await this.leggi(minuti); this.cache.set(minuti, { quando: Date.now(), dati }); return dati;
  }
  // Prezzo in un momento passato (Kraken conserva circa 7 giorni di candele da 15 minuti).
  async prezzoAl(t) {
    const trova = l => l.find(k => k.t <= t && t < k.t + Q), k = trova(this.candele) || trova(await this.grafico(15));
    return k ? k.apre + (k.chiude - k.apre) * ((t - k.t) / Q) : null;
  }
}

class Mercati {
  constructor({ ora = Date.now, lista = LISTA } = {}) { this.ora = ora; this.cambio = null; this.tutti = lista.map(v => new Mercato(v, this)); this.mappa = Object.fromEntries(this.tutti.map(m => [m.id, m])); }
  async prezzi(gruppo, extra = []) {
    const r = await chiedi(`/0/public/Ticker?pair=${gruppo.map(m => m.coppia).concat(extra).join(',')}${classe(gruppo[0])}`);
    return new Map(Object.entries(r).map(([k, v]) => [pulita(k), v]));
  }
  segna(gruppo, prezzi) {
    for (const m of gruppo) {
      const k = prezzi.get(m.coppia), f = m.fattore(), p = k && { ultimo: k.c[0] * f, bid: k.b[0] * f, ask: k.a[0] * f, t: this.ora() };
      if (!p || !(p.ultimo > 0 && p.bid > 0 && p.ask >= p.bid)) { m.errore = 'Prezzo non valido'; continue; } // resta quello vecchio, che dopo un minuto non vale più
      p.largo = p.ask / p.bid - 1 > LARGO || m.fermo(); m.prezzo = p; m.errore = null;
    }
  }
  async aggiorna() {
    const cripto = this.tutti.filter(m => m.tipo === 'cripto' && !m.tolto), azioni = this.tutti.filter(m => m.tipo === 'azione' && !m.tolto);
    const prova = async (gruppo, extra) => { if (!gruppo.length) return; try { const p = await this.prezzi(gruppo, extra), e = p.get('EURUSD'); if (e) { const x = (+e.b[0] + +e.a[0]) / 2; if (x > .5 && x < 2) this.cambio = x; } this.segna(gruppo, p); } catch (e) {
      for (const m of gruppo) m.errore = e.message;
      if (/Unknown asset pair/i.test(e.message) && gruppo.length > 1) for (const m of gruppo) try { await this.prezzi([m]); } catch (x) { if (/Unknown asset pair/i.test(x.message)) { m.tolto = true; m.errore = 'Kraken non offre più questo mercato'; } } // uno solo tolto non deve bloccare gli altri
    } };
    await Promise.all([prova(cripto, azioni.length ? ['EURUSD'] : []), prova(azioni)]);
    const ora = this.ora(), coda = this.tutti.filter(m => !m.tolto && m.daLeggere(ora)).map(m => [m, 15]).concat(this.tutti.filter(m => !m.tolto && ora - m.provataG > (m.giorni.length ? 6 * 3600_000 : 5 * 60_000)).map(m => [m, 1440])).slice(0, PER_GIRO);
    await Promise.all([0, 1].map(async i => { for (let k = i; k < coda.length; k += 2) { const [m, min] = coda[k];
      if (min === 15) m.provata = ora; else m.provataG = ora;
      try { const l = (await m.leggi(min)).slice(0, -1); if (min === 15) m.candele = l; else m.giorni = l; } // l'ultima candela è ancora in formazione: la scarto
      catch (e) { m.errore = e.message; } } }));
  }
  // Per la pagina: ordinati dal più stabile.
  vista(da = null) { // da: inizio della gara, per misurare anche quello che è successo da allora
    const l = this.tutti.map(m => { const n = m.candele.length, p = m.prezzo; return { id: m.id, nome: m.nome, tipo: m.tipo, prezzo: p && p.ultimo, vecchio: !p || this.ora() - p.t > 60_000, spreadPct: p && (p.ask / p.bid - 1) * 100, fermo: m.fermo(), largo: !!(p && p.largo), errore: m.errore, var24: p && n >= 96 ? (p.ultimo / m.candele[n - 96].chiude - 1) * 100 : null, stabilita: stabilita(m.giorni), gara: da ? inGara(m.candele, da) : null }; });
    return l.sort((x, y) => (x.stabilita ? x.stabilita.volatilita : 1e9) - (y.stabilita ? y.stabilita.volatilita : 1e9));
  }
}
module.exports = { Mercati, Mercato, LISTA, stabilita };
