'use strict';
// Fa da filtro tra un consulente esterno (gemini.js) e i portafogli FINTI. Ogni prova chiama m.consiglia(...) a ogni giro e riceve
// subito la risposta: una decisione nuova, una volta sola, oppure "aspetta". Alla fine del giro il motore chiama parti():
// una domanda SOLA per tutti i mercati, in sottofondo, che non rallenta gli altri bot.
// Errore, ritardo o risposta fuori schema = "aspetta". Le decisioni si controllano una per una: quelle sbagliate si buttano.
const AZIONI = ['compra', 'vendi', 'aspetta'], SEGNALI = ['prezzo', 'tendenza', 'volatilita', 'volumi', 'social', 'notizie', 'indice_paura', 'correlazioni', 'testi', 'portafoglio', 'costi', 'decisioni_passate'];
const CAMPI = ['azione', 'quota', 'fiducia', 'motivo', 'segnali'], QUOTA_MAX = .5;
const ASPETTA = motivo => ({ azione: 'aspetta', quota: 0, fiducia: 0, motivo, segnali: [], nuova: false });
const testo = (x, n) => x.replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const oggetto = (r, campi) => !!r && typeof r === 'object' && !Array.isArray(r) && Object.keys(r).length === campi.length && campi.every(c => Object.hasOwn(r, c));

// Una decisione. Restituisce quella pulita, oppure null se anche un solo campo non torna.
function valida(r) {
  if (!oggetto(r, CAMPI)) return null;
  const n = x => typeof x === 'number' && x >= 0 && x <= 1;
  if (!AZIONI.includes(r.azione) || !n(r.quota) || !n(r.fiducia) || typeof r.motivo !== 'string' || !r.motivo.trim() || r.motivo.length > 1500) return null;
  if (!Array.isArray(r.segnali) || r.segnali.length > SEGNALI.length || !r.segnali.every(s => SEGNALI.includes(s))) return null;
  if (r.azione === 'aspetta' ? r.quota !== 0 : r.quota <= 0) return null;
  if (r.azione === 'compra' && r.quota > QUOTA_MAX) return null;
  return { azione: r.azione, quota: r.quota, fiducia: r.fiducia, motivo: testo(r.motivo, 300), segnali: [...new Set(r.segnali)] };
}
// La risposta intera: { pensiero, decisioni: [{ mercato, ...decisione }] }. I mercati non chiesti o ripetuti si scartano.
function validaTutte(r, mercati) {
  if (!oggetto(r, ['pensiero', 'decisioni']) || typeof r.pensiero !== 'string' || !Array.isArray(r.decisioni) || r.decisioni.length > 200) return null;
  const buone = new Map(); let scartate = 0;
  for (const d of r.decisioni) {
    const { mercato, ...resto } = d && typeof d === 'object' ? d : {}, v = mercati.includes(mercato) && !buone.has(mercato) ? valida(resto) : null;
    if (v) buone.set(mercato, v); else scartate++;
  }
  if (!buone.size && scartate) return null;
  return { pensiero: testo(r.pensiero, 600), buone, scartate };
}

class Consulente {
  constructor({ fornitore, ogniMs = 30 * 60_000, scadeMs = 10 * 60_000, tempoMs = 90_000, ora = Date.now }) { Object.assign(this, { fornitore, ogniMs: Math.max(15 * 60_000, ogniMs), scadeMs, tempoMs, ora }); this.voci = new Map(); this.chiesta = -Infinity; this.attesa = null; }
  disponibile() { return this.fornitore.disponibile(); }
  prossima() { return this.voci.size ? Math.max(this.ora(), this.chiesta + this.ogniMs) : null; }
  chiedi(chi, dati, mercato = 'BTC') {
    const t = this.ora(); let v = this.voci.get(chi); if (!v) this.voci.set(chi, v = {});
    Object.assign(v, { dati, mercato, vista: t });
    if (v.risposta && t - v.data <= this.scadeMs) { const d = v.risposta; v.risposta = null; return { ...d, nuova: true }; }
    v.risposta = null;
    return ASPETTA(this.attesa ? 'Sta ragionando.' : this.fornitore.messaggio());
  }
  // attesi: quante prove dovrebbero chiedere. All'avvio i prezzi arrivano un po' alla volta: si aspettano tutti, al massimo 3 minuti.
  parti(attesi = 0) {
    const t = this.ora(); for (const [k, v] of this.voci) if (t - v.vista > 10 * 60_000) this.voci.delete(k); // prove finite
    const chi = [...this.voci.values()].filter(v => t - v.vista < 60_000);
    if (!chi.length || this.attesa || t - this.chiesta < this.ogniMs || !this.fornitore.puoChiedere()) return;
    if (chi.length < attesi) { this.incompleta = this.incompleta || t; if (t - this.incompleta < 3 * 60_000) return; }
    this.incompleta = 0;
    this.chiesta = t; let tm; const stop = new AbortController(), mercati = [...new Set(chi.map(v => v.mercato))];
    const tempo = new Promise((_, ko) => { tm = setTimeout(() => { stop.abort(); ko(new Error('tempo')); }, this.tempoMs); });
    const domanda = Promise.resolve().then(() => this.fornitore.domanda({ mercati: chi.map(v => ({ mercato: v.mercato, ...(typeof v.dati === 'function' ? v.dati() : v.dati) })) }, stop.signal));
    domanda.catch(() => {}); // se arriva dopo il tempo massimo non interessa più
    this.attesa = Promise.race([domanda, tempo]).then(r => {
      const d = validaTutte(r, mercati); if (!d) return this.fornitore.scartata('risposta fuori schema');
      const data = this.ora(); for (const v of chi) { v.risposta = d.buone.get(v.mercato) || { azione: 'aspetta', quota: 0, fiducia: 0, motivo: 'Nessuna mossa proposta su questo mercato.', segnali: [] }; v.data = data; }
      if (this.fornitore.riuscita) this.fornitore.riuscita(d.pensiero, d.scartate);
    }, e => { this.chiesta = Math.min(t, t - this.ogniMs + 15 * 60_000); // andata male: si riprova dopo 15 minuti, non dopo un giro intero
      if (e.message === 'tempo') this.fornitore.scartata('nessuna risposta in tempo'); }).finally(() => { clearTimeout(tm); this.attesa = null; });
  }
}
module.exports = { Consulente, valida, validaTutte, SEGNALI, QUOTA_MAX };
