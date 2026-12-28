'use strict';
// Idea: far ragionare un modello linguistico (Gemini, piano gratuito) su tutti i mercati insieme, con una sola domanda per giro.
// Segnale: la sua risposta, controllata su uno schema fisso; al massimo mezza cassa per acquisto. Nessuna risposta = aspetta.
// Uscita: quando decide lui, oppure il limite di perdita del motore.
// Rischio: può sbagliare con sicurezza, cambiare idea spesso e farsi influenzare dai testi. Non prevede il futuro.
const { chiusure, ema, rsi, sma, dev, var_, netto, orarie, aspetta } = require(process.env.BOT_BASE + '/indicatori');
const n = (x, k = 2) => x === null || !Number.isFinite(x) ? null : +x.toFixed(k), px = x => +x.toPrecision(5); // prezzi grandi e piccoli

module.exports = {
  nome: 'Gemini', versione: 2, capitaleLibero: true, richiede: 'gemini', fonti: 'prezzo e Gemini; sulle cripto anche social, notizie e indice',
  inBreve: 'Un modello linguistico legge gli stessi dati delle altre e decide ragionando su tutti i mercati insieme; spiega le sue scelte nella scheda Gemini.',
  bene: 'Va bene se sa pesare segnali diversi insieme.',
  male: 'Va male se è convinto di una storia sbagliata.',
  decidi(m) {
    const storia = m.memoria.storia || (m.memoria.storia = []);
    const r = m.consiglia(() => {
      const v = chiusure(m.candele), valore = m.euro + m.btc * m.bid * (1 - m.costoGiro / 2), g = x => ({ pronto: x.pronto, voci_ultima_ora: x.n ?? null, voci_ora_normale: x.normale ?? null, tono_3_ore: x.tono3 ?? null, quantita_scarto_dal_normale: x.z ?? null, tono_scarto_dal_normale: x.zTono ?? null });
      return {
        nome: m.mercato.nome, tipo: m.mercato.tipo, ore_alla_fine: n((m.fine - m.ora) / 3600_000, 1), costo_giro_pct: n(m.costoGiro * 100), perdita_massima_pct: m.perditaMaxPct,
        prezzo: { adesso: px(m.prezzo), var_1h_pct: n(var_(m.candele, 4) * 100), var_6h_pct: n(var_(m.candele, 24) * 100), var_24h_pct: n(var_(m.candele, 96) * 100), var_7g_pct: v.length > 672 ? n(var_(m.candele, 672) * 100) : null, max_24h: px(Math.max(...m.candele.slice(-96).map(c => c.max))), min_24h: px(Math.min(...m.candele.slice(-96).map(c => c.min))), chiusure_ogni_2_ore: orarie(m.candele).slice(-24).filter((_, i) => i % 2).map(c => px(c.chiude)) },
        indicatori: { rsi_15min: n(rsi(v), 0), medie_3h_su_12h_pct: n((ema(v, 12) / ema(v, 48) - 1) * 100), scarto_da_media_50h_pct: n((m.prezzo / sma(v, 200) - 1) * 100), oscillazione_24h_pct: n(dev(v.slice(-96)) / sma(v, 96) * 100), volume_1h_su_media: n(m.candele.slice(-4).reduce((s, c) => s + c.volume, 0) / 4 / (sma(m.candele.map(c => c.volume), 96) || 1)) },
        portafoglio_finto: { euro: n(m.euro), valore_posseduto: n(m.btc * m.bid), risultato_totale_pct: n((valore / m.budget - 1) * 100), risultato_posizione_pct: m.btc > 0 ? n(netto(m) * 100) : null },
        // I segnali sulle cripto sono gli stessi per tutte: si mandano una volta sola, con Bitcoin.
        ...(m.mercato.id === 'BTC' ? { segnali_cripto: { indice_paura_0_100: m.indice, social: g(m.social), notizie: g(m.notizie), correlazioni_con_ora_successiva: m.impara.map(x => ({ segnale: x.segnale, r: x.r, campioni: x.n })) } } : {}),
        decisioni_passate: storia.filter(d => d.azione !== 'aspetta').slice(-4).map(d => ({ ore_fa: n((m.ora - d.t) / 3600_000, 1), azione: d.azione, quota: d.quota, eseguita: d.eseguita, motivo: d.motivo, prezzo_da_allora_pct: n((m.prezzo / d.prezzo - 1) * 100) })),
      };
    });
    if (!r.nuova) return aspetta(r.motivo);
    const d = { t: m.ora, azione: r.azione, quota: r.quota, fiducia: r.fiducia, motivo: r.motivo, segnali: r.segnali, prezzo: m.prezzo, eseguita: false };
    storia.push(d); if (storia.length > 60) storia.shift();
    const dice = 'Il motivo è nella scheda Gemini.', dopo = () => { d.eseguita = true; };
    if (r.azione === 'compra') return { azione: 'compra', euro: m.euro * r.quota, motivo: `Gemini ha deciso di comprare. ${dice}`, dopo };
    if (r.azione === 'vendi' && m.btc > 0) return { azione: 'vendi', btc: m.btc * r.quota, motivo: `Gemini ha deciso di vendere. ${dice}`, dopo };
    return aspetta(`Gemini ha deciso di aspettare. ${dice}`);
  },
};
