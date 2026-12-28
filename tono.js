'use strict';
// Tono di un testo con un dizionario pesato, inglese e italiano, più gergo cripto e emoji. È un conteggio di parole con
// regole per negazioni e rafforzativi: NON capisce il significato, l'ironia o le citazioni.
const PESI = {
  // inglese
  surge: 2, soar: 2, rally: 2, rallies: 2, skyrocket: 2.5, breakout: 1.5, 'all-time high': 2.5, ath: 2, bull: 1.5, bulls: 1.5, bullish: 2, gain: 1, gains: 1.2, gained: 1, rise: 1, rises: 1, rising: 1, rose: 1, climb: 1, climbs: 1,
  jump: 1.2, jumps: 1.2, rebound: 1.5, rebounds: 1.5, recover: 1, recovers: 1, recovery: 1, adopt: 1, adoption: 1.2, adopts: 1, approve: 1.2, approves: 1.2, approved: 1.2, approval: 1.2, inflow: 1.5, inflows: 1.5, accumulate: 1.2, accumulating: 1.2, accumulation: 1.2,
  buy: .8, buying: .8, bought: .8, undervalued: 1.2, optimistic: 1.5, optimism: 1.5, strong: .8, profit: 1, profits: 1, outperform: 1.2, upgrade: 1, upgraded: 1, partnership: .8, win: .8, winning: 1, great: 1, good: .7, love: .8, record: .8, support: .4, boom: 1.5, green: .8,
  crash: -2.5, crashes: -2.5, crashed: -2.5, crashing: -2.5, plunge: -2, plunges: -2, plunged: -2, plummet: -2, plummets: -2, drop: -1.2, drops: -1.2, dropped: -1.2, fall: -1, falls: -1, falling: -1, fell: -1, slump: -1.5, slumps: -1.5, tumble: -1.5, tumbles: -1.5, sink: -1.2, sinks: -1.2,
  bear: -1.5, bears: -1.5, bearish: -2, dump: -1.8, dumps: -1.8, dumping: -1.8, dumped: -1.8, collapse: -2.5, collapses: -2.5, collapsed: -2.5, hack: -2, hacked: -2.2, hackers: -1.8, exploit: -1.8, exploited: -2, stolen: -2, theft: -2, scam: -2, scams: -2, scammer: -2, fraud: -2, ponzi: -2.2, rugpull: -2.5, rugged: -2.2,
  ban: -1.5, bans: -1.5, banned: -1.5, lawsuit: -1.5, sues: -1.5, sued: -1.5, liquidated: -1.8, liquidation: -1.5, liquidations: -1.5, bankrupt: -2.2, bankruptcy: -2.2, outflow: -1.5, outflows: -1.5, selloff: -1.8, 'sell-off': -1.8, sell: -.8, selling: -.9, sold: -.7, fear: -1.2, fears: -1.2, panic: -2, worry: -1, worried: -1, warning: -1, warns: -1, warn: -1, risk: -.6, risks: -.6,
  loss: -1.2, losses: -1.2, losing: -1.2, lost: -1, weak: -1, recession: -1.8, inflation: -.5, crisis: -1.8, overvalued: -1.2, bubble: -1.2, worthless: -2, dead: -1.5, bad: -.9, terrible: -1.8, red: -.8, threat: -1, probe: -.8, uncertain: -.8, uncertainty: -.9,
  // gergo cripto
  moon: 1.8, mooning: 2, hodl: 1, hodling: 1, wagmi: 1.8, 'diamond hands': 1.5, 'buy the dip': 1.5, btfd: 1.5, 'to the moon': 1.8, pump: .8, pumping: 1, bullrun: 2, 'bull run': 1.8, 'short squeeze': 1.5,
  rekt: -2, ngmi: -1.8, fud: -.8, 'paper hands': -1, 'rug pull': -2.5, 'dead cat': -1.8, 'bull trap': -2, 'death cross': -1.8, 'golden cross': 1.8, capitulation: -1.5, 'exit liquidity': -1.8, bagholder: -1.5, bagholders: -1.5,
  // italiano
  rialzo: 1.5, rialzi: 1.5, rialzista: 2, sale: 1, salgono: 1, salita: 1.2, crescita: 1.2, cresce: 1, vola: 1.8, volano: 1.8, balzo: 1.5, rimbalzo: 1.2, rimbalza: 1.2, ripresa: 1.2, guadagno: 1, guadagni: 1, guadagna: 1, massimi: 1.2, compra: .8, comprare: .8, acquisti: .8, accumulo: 1, ottimismo: 1.5, fiducia: 1, positivo: 1, positiva: 1, ottimo: 1.2, approvato: 1.2, approvazione: 1.2, adozione: 1.2, bene: .6,
  crollo: -2.5, crolla: -2.5, crollano: -2.5, crollato: -2.5, ribasso: -1.5, ribassi: -1.5, ribassista: -2, scende: -1, scendono: -1, discesa: -1.2, calo: -1.2, cala: -1.2, cali: -1.2, perdita: -1.2, perdite: -1.2, perde: -1, persi: -1, truffa: -2.2, truffe: -2.2, furto: -2, rubati: -2, attacco: -1.5, hackerato: -2.2, paura: -1.3, panico: -2, rischio: -.6, rischi: -.6, crisi: -1.8, recessione: -1.8, vendere: -.8, vendite: -.8, vendi: -.8, divieto: -1.5, vietato: -1.5, bolla: -1.2, negativo: -1, negativa: -1, male: -.8, fallimento: -2.2, minimi: -1.2, incertezza: -.9, allarme: -1.3, tonfo: -2,
  '🚀': 1.8, '🌕': 1.2, '📈': 1.5, '💎': 1, '🐂': 1.5, '🟢': .8, '📉': -1.5, '🐻': -1.5, '🔴': -.8, '💀': -1.2, '🩸': -1.5, '😱': -1.2,
};
const NEGA = new Set(['not', 'no', 'never', 'without', 'isnt', 'arent', 'wasnt', 'dont', 'doesnt', 'didnt', 'wont', 'cant', 'cannot', 'aint', 'hardly', 'non', 'mai', 'senza', 'nessun', 'nessuna', 'né']);
const FORTE = new Set(['very', 'extremely', 'huge', 'massive', 'super', 'really', 'molto', 'fortissimo', 'enorme', 'davvero', 'forte']);
const LUNGHE = Object.keys(PESI).filter(k => /[ -]/.test(k)).sort((a, b) => b.length - a.length);
const EMOJI = Object.keys(PESI).filter(k => /[^\x00-\u024f]/.test(k));

const testoPulito = s => String(s || '').replace(/<br\s*\/?>|<\/p>/gi, ' . ').replace(/<[^>]*>/g, ' ').replace(/&#0?39;|&apos;|&#x27;/gi, "'").replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

// Da -1 (molto negativo) a +1 (molto positivo); 0 = neutro o nessuna parola conosciuta.
function tono(testo) {
  let t = testoPulito(testo).toLowerCase().replace(/https?:\/\/\S+/g, ' ').replace(/[’`]/g, "'"), somma = 0;
  for (const e of EMOJI) { const n = Math.min(3, t.split(e).length - 1); somma += n * PESI[e]; }
  for (const f of LUNGHE) if (t.includes(f)) { t = t.split(f).join(' ' + f.replace(/[ -]/g, '_') + ' '); }
  let nega = 0, forte = 1;
  for (const p of t.match(/[\p{L}_]+(?:'[\p{L}]+)*|[.!?;:,]/gu) || []) {
    if (/^[.!?;:]$/.test(p)) { nega = 0; forte = 1; continue; }
    if (p === ',') { nega = 0; continue; }
    const w = p.replace(/'/g, '');
    if (NEGA.has(w)) { nega = 4; continue; }
    if (FORTE.has(w)) { forte = 1.5; continue; }
    const peso = PESI[LUNGHE.find(f => f.replace(/[ -]/g, '_') === p) || (Object.hasOwn(PESI, w) ? w : '')];
    if (peso) { somma += (nega > 0 ? -.6 : 1) * forte * peso; forte = 1; }
    if (nega > 0) nega--;
  }
  return somma ? Math.round(somma / Math.sqrt(somma * somma + 6) * 1000) / 1000 : 0;
}

const TEMI = {
  prezzo: /\b(price|rally|crash|dump|pump|chart|support|resistance|breakout|dip|ath|prezzo|rialzo|ribasso|crollo|grafico)\b/i,
  etf: /\b(etfs?|blackrock|fidelity|grayscale|microstrategy|saylor|institutional|istituzional\w*|treasury compan\w*)\b/i,
  banche_centrali: /\b(fed|fomc|powell|ecb|bce|interest rates?|rate cuts?|inflation|inflazione|tassi|cpi|recession\w*)\b/i,
  regole: /\b(sec|regulat\w*|congress|senate|lawsuit|mica|consob|tax\w*|tasse|legge|ban(?:s|ned)?)\b/i,
  sicurezza: /\b(hack\w*|exploit\w*|stolen|scams?|fraud|phishing|truff\w*|furt\w*|rug ?pull)\b/i,
  borsa: /\b(stocks?|nasdaq|s&p ?500|wall street|dow jones|earnings|borsa|azioni|piazza affari|ftse)\b/i,
  altcoin: /\b(ethereum|eth|solana|xrp|dogecoin|cardano|altcoins?|memecoins?)\b/i,
  tecnologia: /\b(lightning|mining|miners?|quantum|wallets?|self.custody|node|halving|minatori)\b/i,
};
const temi = t => { const s = testoPulito(t); return Object.keys(TEMI).filter(k => TEMI[k].test(s)); };
const CRIPTO = /\b(bitcoins?|btc|crypto\w*|ethereum|solana|criptovalut\w*|cripto|stablecoins?|blockchain|altcoins?|dogecoin|xrp)\b|\$btc\b|\$eth\b/i;
const FINANZA = /\b(nasdaq|stock market|stocks|s&p ?500|wall street|dow jones|federal reserve|fomc|rate cuts?|interest rates|piazza affari|borsa|mercati finanziari|bond yields?|recession)\b/i;
const pertinente = t => CRIPTO.test(t) || FINANZA.test(t);
// Il testo cita o linka X/Twitter? Serve a contare quanto se ne parla altrove: X non viene mai letto.
const citaX = t => /https?:\/\/(?:www\.|mobile\.)?(?:x|twitter|fxtwitter|vxtwitter|fixupx|xcancel)\.com\/|\b(?:on|via|su) (?:x|twitter)\b|\btweet(?:s|ed)?\b/i.test(t);
module.exports = { tono, temi, pertinente, citaX, testoPulito, TEMI: Object.keys(TEMI) };
