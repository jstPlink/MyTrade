'use strict';
// Chat con Gemini: domande del proprietario sulla gara. Gemini riceve una fotografia dei dati veri e risponde a parole.
// Non può lanciare, fermare o cambiare nulla. Domande e risposte restano in diario/chat-gemini.jsonl.
const L = require('./lezioni');
const FILE = 'chat-gemini.jsonl', n = (x, k = 2) => Number.isFinite(x) ? +x.toFixed(k) : null, viva = p => p.stato === 'in corso' || p.stato === 'in attesa';

class Chat {
  constructor({ gemini, consulente, motore, mercati, diario, ora = Date.now }) { Object.assign(this, { gemini, consulente, motore, mercati, diario, ora }); this.scambi = diario.letti(FILE).filter(x => typeof x.domanda === 'string').slice(-50); }
  // Le mosse di Gemini nell'ultima gara, dalla più recente. "Aspetta" senza spiegazione non si mostra.
  decisioni(quante = 40) {
    const mie = this.motore.prove.filter(p => /^gemini-/.test(p.file)), u = mie[mie.length - 1]; if (!u) return [];
    const g = u.gruppo || u.conGruppo, l = g ? mie.filter(p => p.gruppo === g || p.conGruppo === g) : [u];
    return l.flatMap(p => { const m = this.motore.mercatoDi(p), adesso = viva(p) && m && m.prezzo ? m.prezzo.ultimo : null;
      return ((p.memoria && p.memoria.storia) || []).filter(d => !(d.azione === 'aspetta' && !d.fiducia)).map(d => ({ ...d, mercato: p.mercato || 'BTC', nomeMercato: this.motore.nomeMercato(p), daAlloraPct: adesso ? (adesso / d.prezzo - 1) * 100 : null })); }).sort((a, b) => b.t - a.t).slice(0, quante);
  }
  stato() {
    const gara = this.motore.gara(), t = this.ora(), aperte = gara.filter(viva), s = { ora: new Date(t).toLocaleString('it-IT') };
    s.gara = gara.length ? { in_corso: aperte.length > 0, prove: gara.length, prove_aperte: aperte.length, iniziata_da_ore: n((t - Math.min(...gara.map(p => p.inizio))) / 3600_000, 1), ore_alla_fine: aperte.length ? n((Math.max(...aperte.map(p => p.fine)) - t) / 3600_000, 1) : 0, euro_finti_per_prova: gara[0].budget } : 'Nessuna gara avviata: i bot sono fermi e non ci sono risultati.';
    if (gara.length) {
      s.strategie_dalla_migliore = L.perStrategia(gara).map(x => ({ nome: x.nome, mercati: x.n, rendimento_medio_pct: n(x.media), contro_compra_e_tieni_punti: n(x.controFermo), contro_moneta_a_caso_punti: n(x.controMoneta), in_guadagno: x.positivi, operazioni: x.operazioni, commissioni_euro: n(x.commissioni) }));
      s.mercati_della_gara = L.perMercato(gara).map(x => ({ mercato: x.mercato, comprare_e_tenere_pct: n(x.fermoPct), media_dei_bot_pct: n(x.media), migliore: x.migliore && `${x.migliore.nome} ${n(x.migliore.guadagnoPct)}%` }));
      s.tuoi_portafogli = gara.filter(p => /^gemini-/.test(p.file)).map(p => ({ mercato: p.mercato, risultato_pct: n(p.guadagnoPct), investito: p.investita, stato: p.stato }));
    }
    s.stabilita_mercati_30_giorni_dal_piu_stabile = this.mercati.vista().filter(m => m.stabilita).map(m => ({ mercato: m.nome, tipo: m.tipo, oscillazione_tipica_al_giorno_pct: n(m.stabilita.volatilita), calo_massimo_pct: n(m.stabilita.caloMax), variazione_24h_pct: n(m.var24) }));
    const v = this.gemini.vista(), d = this.consulente.prossima();
    s.tuo_funzionamento = { stato: v.stato, analisi_oggi: v.domandeOggi, limite_analisi: v.limiteGiorno, prossima_analisi_tra_minuti: d ? n((d - t) / 60_000, 0) : null, ultimo_problema: v.ultimoErrore && v.ultimoErrore.testo };
    s.tuo_ultimo_pensiero = v.pensiero && { ore_fa: n((t - v.pensiero.t) / 3600_000, 1), testo: v.pensiero.testo };
    s.tue_decisioni = this.decisioni(30).map(x => ({ ore_fa: n((t - x.t) / 3600_000, 1), mercato: x.nomeMercato, azione: x.azione, quota: x.quota, eseguita: x.eseguita, motivo: x.motivo, prezzo_da_allora_pct: n(x.daAlloraPct) }));
    return s;
  }
  async chiedi(domanda) {
    domanda = String(domanda || '').replace(/\s+/g, ' ').trim();
    if (!domanda) throw new Error('Scrivi una domanda.');
    if (domanda.length > 600) throw new Error('La domanda è troppo lunga: al massimo 600 caratteri.');
    const risposta = await this.gemini.chat(domanda, this.stato(), this.scambi.slice(-4)), x = { t: this.ora(), domanda, risposta };
    this.scambi = this.scambi.concat(x).slice(-50);
    try { this.diario.aggiungi(FILE, x); } catch (e) { console.error('Chat: ' + e.message); }
    return x;
  }
  vista() { return { collegamento: this.gemini.vista(), staPensando: !!this.consulente.attesa, prossima: this.consulente.prossima(), portafogli: this.motore.gara().filter(p => /^gemini-/.test(p.file)).map(p => ({ mercato: p.mercato, guadagnoPct: p.guadagnoPct, fermoPct: p.fermoPct, investita: p.investita, stato: p.stato })), decisioni: this.decisioni(), scambi: this.scambi.slice(-30) }; }
}
module.exports = { Chat };
