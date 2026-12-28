'use strict';
// Archivio che cresce soltanto: link, articoli, pareri e messaggi restano anche dopo i riavvii e non vengono mai cancellati.
// File in diario/: articoli.jsonl, titoli.jsonl, messaggi.jsonl, note.jsonl (una riga JSON per voce) e prossime-scelte.md.
const fs = require('fs');
const path = require('path');

class Diario {
  constructor(dir) { this.dir = dir; this.chiavi = new Map(); fs.mkdirSync(dir, { recursive: true }); }
  file(nome) { return path.join(this.dir, nome); }
  letti(nome) { // righe già archiviate (le righe rovinate si saltano)
    try { return fs.readFileSync(this.file(nome), 'utf8').split('\n').filter(Boolean).map(r => { try { return JSON.parse(r); } catch { return null; } }).filter(Boolean); }
    catch { return []; }
  }
  aggiungi(nome, riga) { fs.appendFileSync(this.file(nome), JSON.stringify({ salvato: Date.now(), ...riga }) + '\n'); }
  // Aggiunge solo le voci non ancora presenti, riconosciute da chiaveFn(riga).
  archivia(nome, righe, chiaveFn) {
    if (!this.chiavi.has(nome)) this.chiavi.set(nome, new Set(this.letti(nome).map(chiaveFn)));
    const visti = this.chiavi.get(nome); let n = 0;
    for (const r of righe) { const k = chiaveFn(r); if (visti.has(k)) continue; visti.add(k); this.aggiungi(nome, r); n++; }
    return n;
  }
  accoda(nome, testo) { fs.appendFileSync(this.file(nome), testo); }
  scrivi(nome, testo) { const f = this.file(nome); fs.writeFileSync(f + '.tmp', testo); fs.renameSync(f + '.tmp', f); }
}
module.exports = { Diario };
