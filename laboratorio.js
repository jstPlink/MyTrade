'use strict';
// Scheda Laboratorio: il server tiene solo i bot salvati e consegna il file dei dati. I conti li fa il browser di chi guarda, mai il NAS.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { pulisci } = require('./public/laboratorio-motore');
const MASSIMO = 200, CESTINO = 50;
class Laboratorio {
  constructor({ dati }) { this.dir = path.join(dati, 'laboratorio'); this.file = path.join(this.dir, 'bot.json'); this.fileDati = path.join(dati, 'allenamento', 'laboratorio.bin.gz'); this.bot = []; this.cestino = [];
    let t = null; try { t = fs.readFileSync(this.file, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (t !== null) try { const j = JSON.parse(t); this.bot = j.bot.map(b => ({ id: String(b.id), quando: +b.quando || 0, prove: +b.prove || 0, bot: pulisci(b.bot) })); this.cestino = Array.isArray(j.cestino) ? j.cestino : []; } catch { fs.copyFileSync(this.file, this.file + '.rovinato'); } } // un file rovinato non spegne l'app e non si perde
  scrivi() { fs.mkdirSync(this.dir, { recursive: true }); fs.writeFileSync(this.file + '.nuovo', JSON.stringify({ bot: this.bot, cestino: this.cestino })); fs.renameSync(this.file + '.nuovo', this.file); }
  vista() { return { bot: this.bot, dati: fs.existsSync(this.fileDati) }; }
  salva({ id, bot, prove }) { const b = pulisci(bot), n = Math.max(0, Math.min(1e6, Math.round(+prove) || 0)); let x = this.bot.find(y => y.id === id); if (!x) { if (this.bot.length >= MASSIMO) throw new Error(`Puoi salvare al massimo ${MASSIMO} bot: elimina quelli che non usi.`); this.bot.push(x = { id: 'b-' + crypto.randomUUID().slice(0, 8) }); } Object.assign(x, { quando: Date.now(), prove: n, bot: b }); this.scrivi(); return x; }
  elimina(id) { const i = this.bot.findIndex(y => y.id === id); if (i < 0) throw new Error('Bot non trovato.'); this.cestino = [...this.cestino, ...this.bot.splice(i, 1)].slice(-CESTINO); this.scrivi(); return { ok: true }; }
  // Il file è già compresso: si manda a pezzi, senza tenerlo in memoria. Se il browser ha già questa versione non si rimanda.
  manda(req, res) { let s; try { s = fs.statSync(this.fileDati); } catch { return false; } const etag = `"${s.size}-${Math.round(s.mtimeMs)}"`, t = { etag, 'cache-control': 'private, no-cache', vary: 'accept-encoding' }; if (req.headers['if-none-match'] === etag) { res.writeHead(304, t); res.end(); return true; }
    res.writeHead(200, { ...t, 'content-type': 'application/octet-stream', 'content-encoding': 'gzip', 'content-length': s.size }); const f = fs.createReadStream(this.fileDati); f.on('error', () => res.destroy()); res.on('close', () => f.destroy()); f.pipe(res); return true; }
}
module.exports = { Laboratorio };
