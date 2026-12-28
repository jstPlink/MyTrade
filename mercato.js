'use strict';
// Prezzi reali BTC/EUR dagli indirizzi pubblici di Kraken. Sola lettura: niente chiavi, niente conto.
const API = process.env.BOT_API || 'https://api.kraken.com';

async function chiedi(percorso) {
  const r = await fetch(API + percorso, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Kraken ha risposto ${r.status}`);
  const j = await r.json();
  if (j.error && j.error.length) throw new Error(j.error.join(', '));
  return j.result;
}
const serie = r => Object.entries(r).find(([k]) => k !== 'last')[1];
const candela = c => ({ t: c[0] * 1000, apre: +c[1], max: +c[2], min: +c[3], chiude: +c[4], volume: +c[6] });

class Mercato {
  constructor(ora = Date.now) { this.ora = ora; this.prezzo = null; this.candele = []; this.errore = null; this.ultimeCandele = 0; }

  async aggiorna() {
    try {
      const k = serie(await chiedi('/0/public/Ticker?pair=XBTEUR'));
      const p = { ultimo: +k.c[0], bid: +k.b[0], ask: +k.a[0], t: this.ora() };
      if (!(p.ultimo > 0 && p.bid > 0 && p.ask >= p.bid)) throw new Error('Prezzo non valido');
      this.prezzo = p;
      if (this.ora() - this.ultimeCandele > 60_000) {
        // L'ultima candela è ancora in formazione, quindi la scarto.
        this.candele = serie(await chiedi('/0/public/OHLC?pair=XBTEUR&interval=15')).slice(0, -1).map(candela);
        this.ultimeCandele = this.ora();
      }
      this.errore = null;
    } catch (e) {
      this.errore = e.message;
    }
  }

  // Candele per il grafico della pagina (solo lettura, non usate dai bot). Ricordo la risposta per 10 secondi.
  async grafico(coppia, minuti) {
    this.cacheGrafico = this.cacheGrafico || new Map();
    const chiave = coppia + minuti, vecchia = this.cacheGrafico.get(chiave);
    if (vecchia && Date.now() - vecchia.quando < 10_000) return vecchia.dati;
    const dati = serie(await chiedi(`/0/public/OHLC?pair=${coppia}&interval=${minuti}`)).map(candela);
    this.cacheGrafico.set(chiave, { quando: Date.now(), dati });
    return dati;
  }

  // Prezzo in un momento passato (Kraken conserva circa 7 giorni di candele da 15 minuti).
  async prezzoAl(t) {
    const c = serie(await chiedi('/0/public/OHLC?pair=XBTEUR&interval=15')).map(candela).find(c => c.t <= t && t < c.t + 900_000);
    return c ? c.apre + (c.chiude - c.apre) * ((t - c.t) / 900_000) : null;
  }
}
module.exports = { Mercato };
