'use strict';
const { chiusure, ema, pct } = require(process.env.BOT_BASE + '/indicatori');
const STOP = 0.03; // vende se perde il 3% dal punto più alto

module.exports = {
  nome: 'Tendenza', versione: 1,
  inBreve: 'Compra quando il prezzo sta salendo e vende quando la salita si esaurisce.',
  bene: 'Va bene se Bitcoin prende una direzione e la mantiene.',
  male: 'Va male se il prezzo sale e scende di continuo.',
  decidi(m) {
    const v = chiusure(m.candele);
    const distanza = ema(v, 12) / ema(v, 48) - 1; // ultime 3 ore contro ultime 12
    if (m.btc > 0) {
      m.memoria.picco = Math.max(m.memoria.picco || 0, m.prezzo);
      const calo = 1 - m.prezzo / m.memoria.picco;
      if (calo >= STOP) return { azione: 'vendi', btc: m.btc, motivo: `Il prezzo è sceso del ${pct(calo)} dal punto più alto: esco per limitare i danni.`, dopo() { m.memoria.picco = 0; m.memoria.attesa = true; } };
      if (distanza < -0.001) return { azione: 'vendi', btc: m.btc, motivo: 'La salita si è esaurita: vendo.', dopo() { m.memoria.picco = 0; } };
      return { azione: 'aspetta', motivo: 'Ho Bitcoin e la salita regge: li tengo.' };
    }
    if (distanza <= 0) m.memoria.attesa = false; // dopo un'uscita d'emergenza serve una salita nuova
    if (m.memoria.attesa) return { azione: 'aspetta', motivo: 'Sono uscito da poco: aspetto che parta una nuova salita.' };
    if (distanza > 0.003) return { azione: 'compra', euro: m.euro, motivo: `Il prezzo recente è ${pct(distanza)} sopra la media delle ultime ore: compro.` };
    return { azione: 'aspetta', motivo: distanza > 0 ? 'Il prezzo sale, ma troppo poco per coprire i costi: aspetto.' : 'Il prezzo non sta salendo: aspetto in euro.' };
  },
};
