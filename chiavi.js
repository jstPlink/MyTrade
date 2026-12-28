'use strict';
// Chiavi facoltative: dal file .env (passate da docker-compose) oppure da segreti/chiavi.env, che se c'è ha la precedenza e viene
// riletto quando cambia. Non escono mai da qui se non
// nell'intestazione delle richieste al loro servizio: niente pagina, niente registri, niente indirizzi.
const fs = require('fs');
const path = require('path');
const NOMI = ['ETORO_API_KEY', 'ETORO_USER_KEY', 'GEMINI_API_KEY', 'GEMINI_MODELLO'];

class Chiavi {
  constructor(file = process.env.BOT_CHIAVI_ENV || path.join(__dirname, 'segreti', 'chiavi.env'), ambiente = process.env) {
    this.ambiente = interpreta(NOMI.map(n => `${n}=${String(ambiente[n] || '').replace(/[\r\n]/g, ' ')}`).join('\n'));
    this.file = file; this.firma = null; this.valori = {}; }
  tutte() {
    let firma = ''; try { const s = fs.statSync(this.file); firma = s.mtimeMs + ':' + s.size; } catch { /* il file non c'è */ }
    if (firma !== this.firma) { this.firma = firma; this.valori = {}; if (firma) try { this.valori = interpreta(fs.readFileSync(this.file, 'utf8')); } catch { this.firma = null; } }
    return this.valori;
  }
  prendi(nome) { return this.tutte()[nome] || this.ambiente[nome] || ''; }
}
function interpreta(testo) { // tollera BOM, fine riga Windows, spazi, virgolette, "export" e righe di commento
  const v = {};
  for (const riga of testo.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_]+)\s*=\s*(.*?)\s*$/.exec(riga); if (!m) continue;
    const nome = m[1].toUpperCase(), x = m[2].replace(/^(["'“”‘’])(.*?)["'“”‘’](?:\s+#.*)?$/, '$2').replace(/\s+#.*$/, '').trim();
    if (NOMI.includes(nome) && /^[\x21-\x7e]{1,2000}$/.test(x)) v[nome] = x; // un valore con spazi o caratteri strani non può essere una chiave
  }
  return v;
}
module.exports = { Chiavi, interpreta };
