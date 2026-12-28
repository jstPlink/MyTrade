'use strict';
// Idea: se il prezzo scende ma le persone restano fiduciose, il calo potrebbe essere passeggero.
// Segnale: prezzo −1% in 4 ore mentre il tono dei social è pari o sopra il normale.
// Uscita: prezzo tornato al livello di partenza con guadagno, tono crollato o −3%.
// Rischio: chi è già investito resta ottimista anche quando ha torto.
const { var_, netto, pct, aspetta, compra, vendi } = require(process.env.BOT_BASE + '/indicatori');
module.exports = {
  nome: 'Controcorrente', versione: 1, capitaleLibero: true, fonti: 'social e prezzo',
  inBreve: 'Compra quando il prezzo scende ma il tono dei social non peggiora.',
  bene: 'Va bene se il calo è passeggero.',
  male: 'Va male se i social si illudono.',
  decidi(m) {
    const s = m.social, n = netto(m), v = var_(m.candele, 16);
    if (m.btc > 0) {
      if (n <= -.03) return vendi(m, `Perdo il ${pct(-n)}: i social si illudevano.`);
      if (n >= .012) return vendi(m, `Il prezzo è risalito: incasso ${pct(n)} netto.`);
      if (!s.pronto || s.zTono === null) return aspetta('Mancano i social: tengo senza decidere.');
      return s.zTono < -1 ? vendi(m, 'Anche i social hanno perso fiducia: esco.') : aspetta('I social restano fiduciosi: aspetto la risalita.');
    }
    if (!s.pronto || s.zTono === null || s.n3 < 8) return aspetta((s.pronto ? 'Troppo pochi post per giudicare il tono.' : s.motivo) + ' Sto ferma.');
    if (v > -.01) return aspetta('Il prezzo non è sceso abbastanza (serve −1% in 4 ore).');
    return s.zTono >= 0 ? compra(m.euro * .7, `Prezzo −${pct(-v)} in 4 ore ma social non peggiorati: compro.`) : aspetta('Il prezzo scende e anche i social peggiorano: resto fuori.');
  },
};
