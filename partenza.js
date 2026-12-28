'use strict';
// Partenza programmata della gara: una sola volta, all'ora scritta in dati/partenza.json, anche se nessuno è collegato.
// Il file si segna "avviata" PRIMA di lanciare: se l'app si spegne proprio in quel momento la gara non può partire due volte.
const fs = require('fs'), path = require('path');
const MIN = 60_000, ATTESA_PREZZI = 10 * MIN, RITARDO_MAX = 3 * 60 * MIN;
class Partenza {
  constructor({ dati, motore, mercati, ora = Date.now }) { Object.assign(this, { file: path.join(dati, 'partenza.json'), motore, mercati, ora }); }
  leggi() { try { return JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { return null; } }
  scrivi(p) { fs.writeFileSync(this.file + '.tmp', JSON.stringify(p)); fs.renameSync(this.file + '.tmp', this.file); return p; }
  vista() { const p = this.leggi(); return p && { quando: p.quando, ore: p.ore, stato: p.stato, nota: p.nota || '', lanciate: p.lanciate ?? null }; }
  annulla() { const p = this.leggi(); if (!p || p.stato !== 'programmata') throw new Error('Non c’è una partenza da annullare.'); return this.scrivi({ ...p, stato: 'annullata' }); }
  controlla() {
    const p = this.leggi(), ora = this.ora(); if (!p || p.stato !== 'programmata' || !(ora >= p.quando)) return null;
    if (ora > p.quando + RITARDO_MAX) return this.scrivi({ ...p, stato: 'saltata', nota: 'L’app era spenta all’ora prevista.' });
    if (this.motore.prove.some(x => ['in corso', 'in attesa'].includes(x.stato))) return this.scrivi({ ...p, stato: 'saltata', nota: 'C’erano già prove aperte.' });
    const tutti = this.mercati.tutti.filter(m => !p.mercati || p.mercati.includes(m.id)), pronti = tutti.filter(m => m.prezzo && !m.prezzo.largo && ora - m.prezzo.t < MIN);
    if (pronti.length < tutti.length && ora < p.quando + ATTESA_PREZZI || !pronti.length) return null; // aspetta che tutti i mercati abbiano un prezzo fresco, al massimo dieci minuti
    this.scrivi({ ...p, stato: 'avviata', avvio: ora });
    try { const r = this.motore.lanciaTutte(p.ore, { budget: p.budget, perditaMaxPct: p.perdita, mercati: pronti.map(m => m.id) }); return this.scrivi({ ...p, stato: 'avviata', avvio: ora, lanciate: r.lanciate.length, nota: [pronti.length < tutti.length ? 'Senza prezzo: ' + tutti.filter(m => !pronti.includes(m)).map(m => m.nome).join(', ') + '.' : '', r.nonCollegate.length ? 'Non collegati: ' + r.nonCollegate.join(', ') + '.' : '', r.errori.length ? 'Errori: ' + r.errori.slice(0, 5).join('; ') : ''].filter(Boolean).join(' ') }); }
    catch (e) { return this.scrivi({ ...p, stato: 'avviata', avvio: ora, lanciate: 0, nota: 'Errore: ' + e.message }); }
  }
}
module.exports = { Partenza };
