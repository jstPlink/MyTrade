'use strict';
// Accesso con una sola password (BOT_PASSWORD), senza nome utente. Il controllo è tutto sul server.
// Il cookie contiene scadenza, un numero casuale e una firma: mai la password. La firma dipende dalla password e da un segreto
// casuale salvato nei dati, quindi regge ai riavvii e smette di valere quando la password cambia.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const NOME = 'mytrade', DURATA = 30 * 86400_000, MIN = 60_000;

class Accesso {
  constructor({ password, dati, ora = Date.now }) {
    this.ora = ora; const file = path.join(dati, 'sessione.key'); let segreto = '';
    try { segreto = fs.readFileSync(file, 'utf8').trim(); } catch { /* prima volta */ }
    if (!/^[a-f0-9]{64}$/.test(segreto)) {
      segreto = crypto.randomBytes(32).toString('hex');
      try { fs.mkdirSync(dati, { recursive: true }); fs.writeFileSync(file, segreto, { mode: 0o600 }); } catch { console.error('Accesso: non riesco a salvare la sessione, al riavvio servirà di nuovo la password.'); }
    }
    this.chiave = crypto.createHmac('sha256', segreto).update('mytrade\0' + password).digest();
    this.attesa = this.impronta(password); this.visitatori = new Map(); this.tutti = { errori: 0, fino: 0 };
  }
  impronta(x) { return crypto.createHmac('sha256', this.chiave).update('p\0' + x).digest(); }
  firma(x) { return crypto.createHmac('sha256', this.chiave).update('s\0' + x).digest('hex'); }

  valido(req) {
    for (const c of (req.headers.cookie || '').split(';')) {
      const m = /^\s*mytrade=(\d{13}\.[a-f0-9]{32})\.([a-f0-9]{64})\s*$/.exec(c); if (!m) continue;
      const t = parseInt(m[1], 10);
      if (crypto.timingSafeEqual(Buffer.from(this.firma(m[1])), Buffer.from(m[2])) && t > this.ora() && t <= this.ora() + DURATA) return true;
    }
    return false;
  }

  // Richieste di comando solo dalla pagina stessa: un altro sito non può usare la sessione aperta.
  stessoSito(req) {
    const s = req.headers['sec-fetch-site']; if (s) return s === 'same-origin' || s === 'none';
    const o = req.headers.origin; if (!o) return true;
    try { return [req.headers.host, req.headers['x-forwarded-host']].includes(new URL(o).host); } catch { return false; }
  }

  // Tentativi sbagliati: attesa crescente per visitatore e, siccome l'indirizzo può essere falso, anche in totale.
  // Il limite riguarda solo l'ingresso: chi ha già una sessione non se ne accorge.
  entra(req, password) {
    const ora = this.ora(), chi = [req.socket.remoteAddress, req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || ''].join('|').slice(0, 200);
    const v = this.visitatori.get(chi) || { errori: 0, fino: 0 }, fino = Math.max(v.fino, this.tutti.fino);
    if (ora < fino) return { stato: 429, attendi: Math.ceil((fino - ora) / 1000) };
    if (typeof password === 'string' && crypto.timingSafeEqual(this.impronta(password), this.attesa)) {
      this.visitatori.delete(chi); this.tutti = { errori: 0, fino: 0 };
      const x = `${ora + DURATA}.${crypto.randomBytes(16).toString('hex')}`;
      return { stato: 200, cookie: `${NOME}=${x}.${this.firma(x)}; Path=/; Max-Age=${DURATA / 1000}; HttpOnly; SameSite=Strict${this.https(req) ? '; Secure' : ''}` };
    }
    v.errori++; if (v.errori >= 5) v.fino = ora + Math.min(60 * MIN, MIN / 2 * 2 ** (v.errori - 5));
    const t = this.tutti; t.errori++; if (t.errori >= 20) t.fino = ora + Math.min(15 * MIN, MIN * 2 ** (t.errori - 20));
    this.visitatori.delete(chi); this.visitatori.set(chi, v); if (this.visitatori.size > 1000) this.visitatori.delete(this.visitatori.keys().next().value);
    return { stato: 401 };
  }
  https(req) { return !!req.socket.encrypted || /^https/i.test(req.headers['x-forwarded-proto'] || '') || /"scheme":"https"/.test(req.headers['cf-visitor'] || ''); }
}
module.exports = { Accesso };
