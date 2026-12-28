'use strict';
// Fa da filtro tra un consulente esterno (gemini.js) e il portafoglio FINTO di una strategia. La strategia chiama
// m.consiglia(...) a ogni giro e riceve subito la risposta: una decisione nuova, una volta sola, oppure "aspetta".
// La domanda parte in sottofondo e non rallenta gli altri bot. Errore, ritardo o risposta fuori schema = "aspetta".
const AZIONI = ['compra', 'vendi', 'aspetta'], SEGNALI = ['prezzo', 'tendenza', 'volatilita', 'volumi', 'social', 'notizie', 'indice_paura', 'correlazioni', 'testi', 'portafoglio', 'costi', 'decisioni_passate'];
const CAMPI = ['azione', 'quota', 'fiducia', 'motivo', 'segnali'], QUOTA_MAX = .5;
const ASPETTA = motivo => ({ azione: 'aspetta', quota: 0, fiducia: 0, motivo, segnali: [], nuova: false });

// Schema fisso. Restituisce la decisione pulita, oppure null se anche un solo campo non torna.
function valida(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r) || Object.keys(r).length !== CAMPI.length || !CAMPI.every(c => Object.hasOwn(r, c))) return null;
  const n = x => typeof x === 'number' && x >= 0 && x <= 1;
  if (!AZIONI.includes(r.azione) || !n(r.quota) || !n(r.fiducia) || typeof r.motivo !== 'string' || !r.motivo.trim() || r.motivo.length > 1500) return null;
  if (!Array.isArray(r.segnali) || r.segnali.length > SEGNALI.length || !r.segnali.every(s => SEGNALI.includes(s))) return null;
  if (r.azione === 'aspetta' ? r.quota !== 0 : r.quota <= 0) return null;
  if (r.azione === 'compra' && r.quota > QUOTA_MAX) return null;
  return { azione: r.azione, quota: r.quota, fiducia: r.fiducia, motivo: r.motivo.replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 300), segnali: [...new Set(r.segnali)] };
}

class Consulente {
  constructor({ fornitore, ogniMs = 30 * 60_000, scadeMs = 10 * 60_000, tempoMs = 60_000, ora = Date.now }) { Object.assign(this, { fornitore, ogniMs: Math.max(15 * 60_000, ogniMs), scadeMs, tempoMs, ora }); this.voci = new Map(); }
  disponibile() { return this.fornitore.disponibile(); }
  chiedi(chi, dati) {
    const t = this.ora(); let v = this.voci.get(chi); if (!v) this.voci.set(chi, v = { chiesta: -Infinity });
    if (!v.attesa && t - v.chiesta >= this.ogniMs && this.fornitore.puoChiedere()) {
      v.chiesta = t; let tm; const stop = new AbortController();
      const tempo = new Promise((_, ko) => { tm = setTimeout(() => { stop.abort(); ko(new Error('tempo')); }, this.tempoMs); });
      const domanda = Promise.resolve().then(() => this.fornitore.domanda(typeof dati === 'function' ? dati() : dati, stop.signal));
      domanda.catch(() => {}); // se arriva dopo il tempo massimo non interessa più
      v.attesa = Promise.race([domanda, tempo]).then(r => { const d = valida(r); if (d) { v.risposta = d; v.data = this.ora(); } else this.fornitore.scartata('risposta fuori schema'); },
        e => { if (e.message === 'tempo') this.fornitore.scartata('nessuna risposta in tempo'); }).finally(() => { clearTimeout(tm); v.attesa = null; });
    }
    if (v.risposta && t - v.data <= this.scadeMs) { const d = v.risposta; v.risposta = null; return { ...d, nuova: true }; }
    v.risposta = null;
    return ASPETTA(v.attesa ? 'Sta ragionando.' : this.fornitore.messaggio());
  }
}
module.exports = { Consulente, valida, SEGNALI, QUOTA_MAX };
