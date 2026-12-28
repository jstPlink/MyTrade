'use strict';
// Motore della simulazione: portafoglio finto, ordini finti, prezzi veri.
// Nessuna funzione di questo file invia ordini a un exchange.
const fs = require('fs');
const path = require('path');

const MIN_ORDINE = 5; // euro
const VECCHIO_MS = 60_000; // con un prezzo più vecchio di così non si opera
const BUCO_MS = 5 * 60_000; // pausa oltre la quale si segnala "app spenta"
const DURATA_MAX = 744; // ore: 31 giorni
const PARTI = 3; // il budget è diviso in 3 parti: mai tutto subito
const ore2 = t => new Date(t).toLocaleString('it-IT', { weekday: 'short', hour: '2-digit', minute: '2-digit' });

function scriviSicuro(file, testo) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, testo);
  // Su Windows un antivirus può bloccare la rinomina per un istante.
  for (let i = 0; ; i++) {
    try { fs.renameSync(tmp, file); return; }
    catch (e) { if (i >= 5) { fs.copyFileSync(tmp, file); return; } }
  }
}

const ASSENTE = { pronto: false, motivo: 'Dati non disponibili.' };
const famiglia = f => f.replace(/-v\d+\.js$/, '');
const soloCripto = s => /social|notizie|indice/.test(s.fonti || '') && !s.richiede; // segnali che parlano di cripto: sulle azioni non dicono nulla
const viva = p => p.stato === 'in corso' || p.stato === 'in attesa';

class Motore {
  constructor({ base, dati, impostazioni, mercato, mercati = null, ora = Date.now, contesto = null, consulente = null }) {
    this.contesto = contesto; // funzione: segnali social, notizie e indice, uguali per tutte le strategie
    this.consulente = consulente; // facoltativo: decisioni da un modulo esterno (consulente.js), solo sul portafoglio finto
    dati = path.resolve(dati); // require vuole percorsi completi
    this.dirStrategie = path.join(base, 'strategie');
    this.dirProve = path.join(dati, 'prove');
    this.dirRapporti = path.join(dati, 'rapporti');
    for (const d of [this.dirProve, this.dirRapporti]) fs.mkdirSync(d, { recursive: true });
    this.imp = impostazioni;
    this.mercati = mercati || { BTC: mercato }; // un mercato per identificativo; le prove vecchie sono tutte su BTC
    this.ora = ora;
    this.moduli = new Map(); this.vivi = new Map(); /* valore di adesso, tra un punto salvato e l'altro */ this.memoStat = new WeakMap();
    this.prove = [];
    this.inCorso = false;
    for (const f of fs.readdirSync(this.dirProve).filter(f => f.endsWith('.json'))) {
      try { const p = JSON.parse(fs.readFileSync(path.join(this.dirProve, f), 'utf8')); if (!viva(p)) this.snellisci(p); this.prove.push(p); }
      catch (e) { console.error(`Prova illeggibile, la salto: ${f} (${e.message})`); }
    }
    this.prove.sort((a, b) => a.inizio - b.inizio || a.numero - b.numero);
    // Ultimo segno di vita dell'app: le prove si salvano ogni tanto, questo ogni minuto. Così un riavvio veloce non sembra una lunga pausa.
    this.fileBattito = path.join(dati, 'battito.json'); this.battito = 0;
    try { const b = +JSON.parse(fs.readFileSync(this.fileBattito, 'utf8')).t; if (b <= this.ora()) for (const p of this.prove) if (p.stato === 'in corso' && p.ultimoGiro < b) p.ultimoGiro = b; } catch { /* prima volta */ }
  }

  mercatoDi(p) { return this.mercati[p.mercato || 'BTC']; }
  nomeMercato(p) { const m = this.mercatoDi(p); return (m && m.nome) || (p.mercato && p.mercato !== 'BTC' ? p.mercato : 'Bitcoin'); }
  // Le prove di gruppo finite tengono in memoria solo un disegno ridotto dell'andamento; su disco resta tutto.
  snellisci(p) { if ((p.gruppo || p.conGruppo) && p.punti.length > 120) { const k = Math.ceil(p.punti.length / 100), u = p.punti.length - 1; p.punti = p.punti.filter((_, i) => i % k === 0 || i === u); } }

  // ---------- strategie ----------
  carica(file) {
    const m = fs.statSync(file).mtimeMs;
    const c = this.moduli.get(file);
    if (c && c.m === m) return c.mod;
    delete require.cache[require.resolve(file)];
    const mod = require(file);
    for (const k of ['nome', 'versione', 'inBreve', 'decidi']) if (!mod[k]) throw new Error(`manca "${k}"`);
    this.moduli.set(file, { m, mod });
    return mod;
  }

  strategie() {
    return fs.readdirSync(this.dirStrategie).filter(f => f.endsWith('.js')).sort().map(f => {
      try {
        const s = this.carica(path.join(this.dirStrategie, f));
        return { file: f, nome: s.nome, versione: s.versione, inBreve: s.inBreve, bene: s.bene || '', male: s.male || '', fonti: s.fonti || 'prezzo', soloCripto: soloCripto(s), richiede: s.richiede || null, disponibile: !s.richiede || !!(this.consulente && this.consulente.disponibile()) };
      } catch (e) { return { file: f, errore: e.message }; }
    }).map((s, _, tutte) => ({ ...s, superata: !s.errore && tutte.some(o => !o.errore && famiglia(o.file) === famiglia(s.file) && o.versione > s.versione) }));
  }

  // ---------- conti ----------
  costi(tipo) { return { f: (tipo === 'azione' ? this.imp.commissioneAzioniPct ?? this.imp.commissionePct : this.imp.commissionePct) / 100, s: this.imp.scivolamentoPct / 100 }; }

  // Quanto resterebbe in tasca vendendo tutto adesso, costi compresi.
  valore(p, euro, btc, bid) { return euro + btc * bid * (1 - p.costi.s) * (1 - p.costi.f); }

  // Soldi tenuti da parte per le parti non ancora sbloccate (prove vecchie, senza parti: nessuna riserva).
  riservato(p) { return p.sbloccate ? p.budget * (PARTI - p.sbloccate) / PARTI : 0; }
  disponibile(p) { return Math.max(0, p.euro - this.riservato(p)); }

  compra(p, euro, prezzo, motivo) {
    euro = Math.min(euro, this.disponibile(p));
    if (!(euro >= MIN_ORDINE)) return false;
    const px = prezzo.ask * (1 + p.costi.s);
    const netto = euro / (1 + p.costi.f);
    const btc = netto / px;
    p.euro = Math.max(0, p.euro - euro);
    p.btc += btc;
    p.costoCarico += euro;
    p.operazioni.push({ t: this.ora(), tipo: 'compra', euro, btc, prezzo: px, commissione: euro - netto, motivo });
    return true;
  }

  vendi(p, btc, prezzo, motivo, { finale = false, speso, t = this.ora() } = {}) {
    btc = Math.min(btc, p.btc);
    if (p.btc - btc < 1e-8) btc = p.btc; // niente briciole
    const px = prezzo.bid * (1 - p.costi.s);
    const lordo = btc * px;
    if (!(btc > 0) || (!finale && lordo < MIN_ORDINE)) return false;
    const commissione = lordo * p.costi.f;
    const quota = btc / p.btc;
    // Chi compra a più riprese può indicare quanto aveva speso per questa parte.
    const carico = quota === 1 ? p.costoCarico : Number.isFinite(speso) ? Math.min(speso, p.costoCarico) : p.costoCarico * quota;
    p.btc = quota === 1 ? 0 : p.btc - btc;
    p.costoCarico -= carico;
    const euro = lordo - commissione;
    p.euro += euro;
    p.operazioni.push({ t, tipo: 'vendi', euro, btc, prezzo: px, commissione, guadagno: euro - carico, motivo });
    return true;
  }

  // ---------- ciclo di vita ----------
  lancia(file, ore = this.imp.durataOre, { budget = this.imp.budgetEuro, perditaMaxPct = this.imp.perditaMaxPct ?? 5, gruppo = null, conGruppo = null, mercato = 'BTC' } = {}) {
    ore = +ore; budget = Math.round(+budget * 100) / 100; perditaMaxPct = +perditaMaxPct;
    if (!(ore >= 1 && ore <= DURATA_MAX)) throw new Error('La durata deve essere tra 1 ora e 31 giorni.');
    if (!Object.hasOwn(this.mercati, mercato)) throw new Error('Mercato non valido.');
    if (!(budget >= 30 && budget <= 1_000_000)) throw new Error('L’importo deve essere tra 30 e 1.000.000 €.');
    if (!(perditaMaxPct >= 0.5 && perditaMaxPct <= 90)) throw new Error('La perdita massima deve essere tra 0,5% e 90%.');
    if (path.basename(file) !== file || !file.endsWith('.js')) throw new Error('Strategia non valida.');
    const origine = path.join(this.dirStrategie, file);
    if (!fs.existsSync(origine)) throw new Error('Strategia non trovata.');
    const s = this.carica(origine);
    const M = this.mercati[mercato], prezzo = M.prezzo;
    if (soloCripto(s) && M.tipo === 'azione') throw new Error(`${s.nome} usa segnali sulle cripto: non si lancia sulle azioni.`);
    if (!prezzo || prezzo.largo || this.ora() - prezzo.t > VECCHIO_MS) throw new Error(`Manca un prezzo affidabile di ${M.nome || 'Bitcoin'}. Riprova tra qualche secondo.`);
    const t = this.ora();
    const n = this.prove.reduce((m, p) => Math.max(m, p.numero), 0) + 1;
    const id = `prova-${String(n).padStart(3, '0')}-${file.slice(0, -3)}${mercato === 'BTC' ? '' : '-' + mercato}`;
    // Copia congelata: cambiare il file originale non tocca le prove già partite.
    // In una gara la copia è una sola per strategia, uguale per tutti i mercati.
    const codice = `${gruppo || conGruppo ? `gara-${gruppo || conGruppo}-${file.slice(0, -3)}` : id}.strategia.js`, copia = path.join(this.dirProve, codice);
    if (!fs.existsSync(copia)) fs.copyFileSync(origine, copia);
    const costi = this.costi(M.tipo);
    const p = {
      id, numero: n, mercato, codice, file, nome: s.nome, versione: s.versione,
      stato: 'in corso', inizio: t, fine: t + ore * 3600_000, durataOre: ore, perditaMaxPct, budget, costi, gruppo, conGruppo, autoChiudi: true, picco: budget, caloMax: 0,
      // Le strategie con capitaleLibero decidono da sole quanto investire; le altre sbloccano il budget in 3 parti.
      sbloccate: s.capitaleLibero ? null : 1, sblocchi: s.capitaleLibero ? [] : [{ t, n: 1, motivo: 'Partenza: uso solo la prima parte su 3.' }], notaTranche: '',
      euro: budget, btc: 0, costoCarico: 0,
      // Termine di paragone: tutto investito subito nello stesso mercato, poi fermo.
      btcFermo: budget / (1 + costi.f) / (prezzo.ask * (1 + costi.s)),
      prezzoInizio: prezzo.ultimo, memoria: {}, operazioni: [], punti: [], buchi: [],
      ultimoGiro: t, ultimaCandela: 0, pensiero: 'Appena partito, sto guardando il mercato.', errore: null,
    };
    this.prove.push(p);
    this.punto(p, prezzo);
    this.salva(p);
    return p;
  }

  // Lancia insieme l'ultima versione di ogni strategia su ogni mercato scelto, alle stesse condizioni. Chi ha già una prova aperta viene saltato:
  // premere due volte non crea doppioni (qui non c'è nessuna attesa, quindi due richieste non si possono intrecciare).
  lanciaTutte(ore, { mercati = ['BTC'], ...opzioni } = {}) {
    if (!Array.isArray(mercati) || !mercati.length || !mercati.every(m => typeof m === 'string' && Object.hasOwn(this.mercati, m))) throw new Error('Scegli almeno un mercato.');
    mercati = [...new Set(mercati)];
    const gruppo = this.ora(), lanciate = [], saltate = [], nonCollegate = [], errori = [], aperte = new Set(this.prove.filter(viva).map(p => famiglia(p.file) + '|' + (p.mercato || 'BTC')));
    for (const s of this.strategie()) {
      if (s.errore) { errori.push(`${s.file}: ${s.errore}`); continue; }
      if (s.superata) continue;
      if (!s.disponibile) { nonCollegate.push(s.nome); continue; }
      for (const mercato of mercati) {
        if (s.soloCripto && this.mercati[mercato].tipo === 'azione') continue;
        if (aperte.has(famiglia(s.file) + '|' + mercato)) { saltate.push(s.nome); continue; }
        try { lanciate.push(this.lancia(s.file, ore, { ...opzioni, gruppo, mercato }).id); }
        catch (e) { errori.push(`${s.nome}: ${e.message}`); }
      }
    }
    if (!lanciate.length && !saltate.length && errori.length) throw new Error(errori[0]);
    return { lanciate, saltate, nonCollegate, errori };
  }

  // Chi è stato collegato a gara iniziata (Gemini) parte da solo, alle stesse condizioni ma con il suo orario.
  // Una volta sola per gara: se è già stato lanciato in quella gara, anche se ha finito, non riparte.
  lanciaRitardatari() {
    const gara = this.prove.filter(p => p.gruppo && viva(p)).sort((a, b) => b.gruppo - a.gruppo)[0]; if (!gara) return null;
    const della = this.prove.filter(p => p.gruppo === gara.gruppo || p.conGruppo === gara.gruppo), ids = [];
    for (const s of this.strategie()) {
      if (!s.richiede || s.errore || s.superata || !s.disponibile || this.prove.some(p => famiglia(p.file) === famiglia(s.file) && (viva(p) || della.includes(p)))) continue;
      for (const mercato of new Set(della.map(p => p.mercato || 'BTC'))) try { ids.push(this.lancia(s.file, gara.durataOre, { budget: gara.budget, perditaMaxPct: gara.perditaMaxPct, conGruppo: gara.gruppo, mercato }).id); } catch (e) { console.error(`${s.nome} su ${mercato}: ${e.message}`); }
    }
    return ids.length ? ids : null;
  }

  foto(p, prezzo, t) { const r = x => Math.round(x * 100) / 100; return [t, r(this.valore(p, p.euro, p.btc, prezzo.bid)), r(this.valore(p, 0, p.btcFermo, prezzo.bid)), prezzo.ultimo]; }
  punto(p, prezzo, t = this.ora()) { this.vivi.delete(p.id); p.punti.push(this.foto(p, prezzo, t)); }
  adesso(p) { return this.vivi.get(p.id) || p.punti[p.punti.length - 1]; }

  salva(p) {
    scriviSicuro(path.join(this.dirProve, p.id + '.json'), JSON.stringify(p));
  }

  // Dopo la scadenza con perdita oltre il limite il bot non vende da solo: l'utente può dargli altro tempo.
  prolunga(id, ore) {
    ore = +ore;
    const p = this.prove.find(p => p.id === id && p.stato === 'in attesa');
    if (!p) throw new Error('Questa prova non è in attesa di una decisione.');
    if (!(ore >= 1 && ore <= DURATA_MAX)) throw new Error('La durata deve essere tra 1 ora e 31 giorni.');
    const t = this.ora();
    p.fine = t + ore * 3600_000; p.stato = 'in corso'; p.ultimoGiro = t; p.attesaDal = null;
    p.pensiero = `Prolungata di ${ore} ore: riprendo a lavorare.`;
    this.salva(p);
  }

  // Nuova scadenza, uguale per tutte le prove aperte: si può allungare o accorciare.
  cambiaScadenza(fine) {
    fine = Math.round(+fine); const t = this.ora(), vive = this.prove.filter(viva);
    if (!vive.length) throw new Error('Non ci sono prove aperte.');
    if (!(fine >= t + 10 * 60_000)) throw new Error('La nuova scadenza deve essere almeno 10 minuti da adesso. Per finire subito usa “Chiudi tutte adesso”.');
    if (fine > t + DURATA_MAX * 3600_000) throw new Error('La nuova scadenza può essere al massimo tra 31 giorni.');
    for (const p of vive) {
      (p.scadenze = p.scadenze || []).push({ t, prima: p.fine, dopo: fine });
      p.fine = fine; p.durataOre = (fine - p.inizio) / 3600_000;
      if (p.stato === 'in attesa') { p.stato = 'in corso'; p.attesaDal = null; p.ultimoGiro = t; }
      this.salva(p);
    }
    return { cambiate: vive.length, fine };
  }

  // Chiude tutte le prove aperte. Dove manca un prezzo affidabile la prova scade adesso e si chiude appena il prezzo torna.
  chiudiTutte() {
    const t = this.ora(); let chiuse = 0, rimandate = 0;
    for (const p of this.prove.filter(viva)) {
      const x = this.mercatoDi(p) && this.mercatoDi(p).prezzo;
      if (x && !x.largo && t - x.t <= VECCHIO_MS) { this.chiudi(p, x, 'fermata', 'Chiusa insieme a tutte le altre: vendo tutto.'); chiuse++; }
      else { p.fine = Math.min(p.fine, t); p.stato = 'in corso'; p.pensiero = 'Da chiudere: aspetto un prezzo affidabile.'; this.salva(p); rimandate++; }
    }
    return { chiuse, rimandate };
  }

  // Parti del budget: la 1ª subito; la 2ª a metà tempo se l'andamento è accettabile; la 3ª (dopo il 75% del tempo)
  // solo se la direzione del prezzo è chiara e in salita.
  andamentoChiaro(p, candele) {
    const c = candele.filter(k => k.t >= p.inizio - 900_000);
    if (c.length < 8) return { ovvio: false, testo: 'ho troppe poche candele per capire la direzione' };
    let percorso = 0;
    for (let i = 1; i < c.length; i++) percorso += Math.abs(c[i].chiude - c[i - 1].chiude);
    const netto = c[c.length - 1].chiude / c[0].apre - 1, efficienza = percorso ? Math.abs(c[c.length - 1].chiude - c[0].apre) / percorso : 0;
    const soglia = Math.max(0.01, 1.5 * 2 * (p.costi.f + p.costi.s)), pc = x => (x * 100).toFixed(1).replace('.', ',') + '%';
    const ovvio = netto >= soglia && efficienza >= 0.25;
    return { ovvio, testo: `dall'inizio il prezzo ${netto >= 0 ? 'è salito' : 'è sceso'} del ${pc(Math.abs(netto))} e la direzione è ${efficienza >= 0.25 ? 'abbastanza netta' : 'incerta'} (serve almeno +${pc(soglia)} e direzione netta)` };
  }

  tranche(p, prezzo, ora, candele) {
    if (!p.sbloccate || p.sbloccate >= PARTI) { p.notaTranche = p.sbloccate ? 'Tutte e 3 le parti sono in uso.' : ''; return; }
    const durata = p.durataOre * 3600_000, trascorso = (ora - p.inizio) / durata;
    const perdita = Math.max(0, (1 - this.valore(p, p.euro, p.btc, prezzo.bid) / p.budget) * 100);
    const sblocca = (n, motivo) => { p.sbloccate = n; p.sblocchi.push({ t: ora, n, motivo }); p.pensiero = motivo; };
    for (let i = 0; i < 2 && p.sbloccate < PARTI; i++) {
      if (p.sbloccate === 1) {
        if (trascorso < 0.5) { p.notaTranche = `Uso la parte 1 di 3. La 2ª si decide a metà tempo (${ore2(p.inizio + durata / 2)}).`; return; }
        if (perdita > p.perditaMaxPct) { p.notaTranche = `Tengo ferma la parte 2: sto già perdendo il ${perdita.toFixed(1).replace('.', ',')}%, oltre il limite del ${p.perditaMaxPct}%.`; return; }
        sblocca(2, `A metà tempo l'andamento è accettabile (perdita ${perdita.toFixed(1).replace('.', ',')}%): sblocco la parte 2 su 3.`);
      } else {
        if (trascorso < 0.75) { p.notaTranche = `Uso 2 parti su 3. La 3ª si valuta dopo il 75% del tempo (${ore2(p.inizio + durata * 0.75)}), solo se il risultato è chiaro.`; return; }
        const a = this.andamentoChiaro(p, candele);
        if (!a.ovvio) { p.notaTranche = `Tengo ferma la parte 3: ${a.testo}.`; return; }
        if (perdita > p.perditaMaxPct) { p.notaTranche = `Tengo ferma la parte 3: sto perdendo il ${perdita.toFixed(1).replace('.', ',')}%, oltre il limite.`; return; }
        sblocca(3, `Il risultato della finestra sembra chiaro (${a.testo}): sblocco l'ultima parte.`);
      }
    }
    p.notaTranche = 'Tutte e 3 le parti sono in uso.';
  }

  ferma(id) {
    const p = this.prove.find(p => p.id === id && (p.stato === 'in corso' || p.stato === 'in attesa'));
    if (!p) throw new Error('Questa prova è già conclusa.');
    const prezzo = this.mercatoDi(p) && this.mercatoDi(p).prezzo;
    if (!prezzo || prezzo.largo || this.ora() - prezzo.t > VECCHIO_MS) throw new Error('Manca un prezzo aggiornato per chiudere la prova. Riprova tra poco.');
    this.chiudi(p, prezzo, 'fermata', 'Prova fermata a mano: vendo tutto.');
  }

  chiudi(p, prezzo, stato, motivo, t = this.ora()) {
    if (p.btc > 0) this.vendi(p, p.btc, prezzo, motivo, { finale: true, t });
    p.stato = stato;
    p.chiusura = t;
    p.pensiero = motivo;
    this.punto(p, prezzo, t);
    this.salva(p);
    if (p.gruppo || p.conGruppo) this.snellisci(p); // per le gare c'è un rapporto solo, scritto dall'analista
    else this.rapporto(p);
  }

  async giro() {
    if (this.inCorso) return;
    this.inCorso = true;
    try {
      const attive = this.prove.filter(p => p.stato === 'in corso');
      try { this.segnali = attive.length && this.contesto ? this.contesto() : null; } catch (e) { this.segnali = null; console.error('Segnali: ' + e.message); }
      let i = 0;
      for (const p of attive) {
        if (++i % 25 === 0) await new Promise(r => setImmediate(r)); // con centinaia di prove la pagina deve poter rispondere
        try { await this.giroProva(p); }
        catch (e) { if (p.errore !== e.message) console.error(`${p.id}: ${e.message}`); p.errore = e.message; }
      }
      // Le prove scadute in attesa di decisione non operano, ma il loro valore continua a essere seguito.
      if (this.consulente && this.consulente.parti) this.consulente.parti(attive.filter(p => p.stato === 'in corso' && /^gemini-/.test(p.file)).length); // una domanda sola per tutti i mercati
      const ora = this.ora();
      for (const p of this.prove.filter(p => p.stato === 'in attesa')) {
        const prezzo = this.mercatoDi(p) && this.mercatoDi(p).prezzo;
        if (prezzo && ora - prezzo.t <= VECCHIO_MS && ora - p.punti[p.punti.length - 1][0] >= 60_000) { this.punto(p, prezzo); this.salva(p); }
      }
      if (attive.length && ora - this.battito >= 60_000) { this.battito = ora; try { scriviSicuro(this.fileBattito, JSON.stringify({ t: ora })); } catch (e) { console.error('Battito: ' + e.message); } }
    } finally { this.inCorso = false; }
  }

  async giroProva(p) {
    if (p.stato !== 'in corso') return; // chiusa mentre il giro era a metà
    const ora = this.ora(), M = this.mercatoDi(p);
    if (!M) { p.errore = 'Questo mercato non è più disponibile.'; return; }
    const prezzo = M.prezzo;
    if (!prezzo || ora - prezzo.t > VECCHIO_MS) return; // senza prezzo fresco il bot sta fermo
    if (prezzo.largo) { // mercato fermo o con troppa differenza tra compra e vendi: nessuna operazione, neppure alla scadenza
      p.pensiero = 'Il mercato è fermo o ha pochi scambi: aspetto un prezzo affidabile.';
      if (ora < p.fine) p.ultimoGiro = ora; else p.attesaPrezzo = true;
      return;
    }

    if (ora >= p.fine) {
      let finale = prezzo, motivo = 'Il tempo è finito: vendo tutto.';
      if (p.attesaPrezzo) motivo = 'Alla scadenza il mercato era fermo: ho venduto al primo prezzo affidabile.';
      else if (ora - p.fine > BUCO_MS) {
        // L'app era spenta alla scadenza: recupero il prezzo di quel momento.
        const storico = await M.prezzoAl(p.fine);
        if (storico) finale = { ultimo: storico, bid: storico, ask: storico, t: p.fine };
        else motivo += ' L’app era spenta alla scadenza e uso il prezzo attuale, quindi il risultato è approssimativo.';
      }
      if (p.stato !== 'in corso') return; // fermata mentre aspettavo il prezzo
      if (!p.attesaPrezzo && ora - p.ultimoGiro > BUCO_MS) p.buchi.push([p.ultimoGiro, Math.min(ora, p.fine)]);
      const perdita = (1 - this.valore(p, p.euro, p.btc, finale.bid) / p.budget) * 100;
      if (!p.autoChiudi && p.perditaMaxPct != null && perdita > p.perditaMaxPct) {
        // Perdita oltre il limite fissato: non vendo da solo, decide l'utente.
        p.stato = 'in attesa'; p.attesaDal = ora; p.ultimoGiro = ora;
        p.pensiero = `Il tempo è finito ma sto perdendo il ${perdita.toFixed(1).replace('.', ',')}%, più del ${p.perditaMaxPct}% che hai fissato: non vendo da solo. Decidi tu se chiudere o dare più tempo.`;
        this.punto(p, prezzo); this.salva(p);
        return;
      }
      this.chiudi(p, finale, 'conclusa', motivo, p.fine);
      return;
    }

    if (ora - p.ultimoGiro > BUCO_MS) p.buchi.push([p.ultimoGiro, ora]);
    p.ultimoGiro = ora;
    if (p.autoChiudi) {
      const v = this.valore(p, p.euro, p.btc, prezzo.bid), perdita = (1 - v / p.budget) * 100;
      p.picco = Math.max(p.picco, v); p.caloMax = Math.max(p.caloMax, (1 - v / p.picco) * 100);
      if (perdita >= p.perditaMaxPct) return this.chiudi(p, prezzo, 'chiusa per perdita', `Ho perso il ${perdita.toFixed(1).replace('.', ',')}%, il limite era ${String(p.perditaMaxPct).replace('.', ',')}%: vendo tutto e mi fermo.`);
    }

    const candele = M.candele;
    this.tranche(p, prezzo, ora, candele);
    let operato = false;
    if (candele.length >= 60) {
      const ultima = candele[candele.length - 1].t;
      const s = this.carica(path.join(this.dirProve, p.codice || `${p.id}.strategia.js`));
      try {
        const x = (M.tipo !== 'azione' && this.segnali) || {}, d = s.decidi({
          mercato: { id: p.mercato || 'BTC', nome: M.nome || 'Bitcoin', tipo: M.tipo || 'cripto' },
          candele, prezzo: prezzo.ultimo, bid: prezzo.bid, ask: prezzo.ask,
          euro: this.disponibile(p), btc: p.btc, budget: p.sbloccate ? p.budget * p.sbloccate / PARTI : p.budget,
          prezzoCarico: p.btc > 0 ? p.costoCarico / p.btc : null,
          // Prezzo a cui rivendendo si va in pari, costi compresi.
          pareggio: p.btc > 0 ? p.costoCarico / p.btc / ((1 - p.costi.s) * (1 - p.costi.f)) : null,
          costoGiro: 2 * (p.costi.f + p.costi.s),
          nuovaCandela: ultima !== p.ultimaCandela, memoria: p.memoria, ora, inizio: p.inizio, fine: p.fine, perditaMaxPct: p.perditaMaxPct,
          social: x.social || ASSENTE, notizie: x.notizie || ASSENTE, impara: x.impara || [], indice: x.indice ?? null,
          consiglia: dati => this.consulente ? this.consulente.chiedi(p.id, dati, p.mercato || 'BTC') : { azione: 'aspetta', motivo: 'Nessun consulente esterno collegato.', nuova: false },
        });
        p.errore = null;
        if (d && d.motivo) p.pensiero = String(d.motivo);
        if (d && d.azione === 'compra' && Number.isFinite(d.euro)) operato = this.compra(p, d.euro, prezzo, p.pensiero);
        if (d && d.azione === 'vendi' && Number.isFinite(d.btc)) operato = this.vendi(p, d.btc, prezzo, p.pensiero, { speso: d.speso });
        // La strategia aggiorna la sua memoria solo se l'ordine è andato a buon fine.
        if (operato && typeof d.dopo === 'function') d.dopo(p.operazioni[p.operazioni.length - 1]);
      } catch (e) {
        p.errore = `Errore nella strategia: ${e.message}`;
      }
      p.ultimaCandela = ultima;
    }
    const ultimoPunto = p.punti[p.punti.length - 1];
    if (operato || ora - ultimoPunto[0] >= Math.max(60_000, Math.min(30 * 60_000, p.durataOre * 3600_000 / 350))) { this.punto(p, prezzo); this.salva(p); } else this.vivi.set(p.id, this.foto(p, prezzo, ora)); // circa 350 punti per prova: con centinaia di prove si scrive poco sul disco
  }

  // ---------- riepiloghi ----------
  statistiche(p) { // ricalcolate solo se è cambiato qualcosa
    const u = this.adesso(p), firma = [u[0], u[1], p.punti.length, p.operazioni.length, p.buchi.length, p.caloMax].join(), v = this.memoStat.get(p);
    if (v && v.firma === firma) return v.s;
    const s = this.calcolaStatistiche(p); this.memoStat.set(p, { firma, s }); return s;
  }
  calcolaStatistiche(p) {
    const u = this.adesso(p);
    let max = p.budget, calo = 0;
    for (const [, v] of p.punti) { if (v > max) max = v; calo = Math.max(calo, (max - v) / max); }
    if (p.caloMax) calo = Math.max(calo, p.caloMax / 100); // misurato a ogni giro, più fine dei punti salvati
    const vendite = p.operazioni.filter(o => o.tipo === 'vendi');
    return {
      valore: u[1], fermo: u[2],
      guadagno: u[1] - p.budget, guadagnoPct: (u[1] / p.budget - 1) * 100,
      fermoPct: (u[2] / p.budget - 1) * 100,
      caloMaxPct: calo * 100,
      commissioni: p.operazioni.reduce((s, o) => s + o.commissione, 0),
      acquisti: p.operazioni.length - vendite.length, vendite: vendite.length,
      venditeInGuadagno: vendite.filter(o => o.guadagno > 0).length,
      oreSpento: p.buchi.reduce((s, [a, b]) => s + b - a, 0) / 3600_000,
    };
  }

  rapporto(p) {
    const s = this.statistiche(p);
    const d = t => new Date(t).toLocaleString('it-IT');
    const n = (x, k = 2) => x.toFixed(k).replace('.', ',');
    const righe = p.operazioni.map(o => `| ${d(o.t)} | ${o.tipo} | ${n(o.prezzo)} | ${n(o.euro)} | ${n(o.btc, 8)} | ${n(o.commissione)} | ${o.guadagno === undefined ? '' : n(o.guadagno)} | ${o.motivo.replace(/\|/g, '/')} |`);
    scriviSicuro(path.join(this.dirRapporti, p.id + '.md'), `# ${p.nome} v${p.versione}, prova ${p.numero}

- Stato: ${p.stato}
- Dal ${d(p.inizio)} al ${d(p.chiusura)}
- Denaro finto iniziale: ${n(p.budget)} € (${p.sbloccate ? `parti usate: ${p.sbloccate} su 3` : 'capitale gestito dalla strategia'}, perdita massima: ${p.perditaMaxPct ?? 'n/d'}%)
- **Valore finale: ${n(s.valore)} € (${n(s.guadagnoPct)}%)**
- Mercato: ${this.nomeMercato(p)}
- Comprando e tenendo ${this.nomeMercato(p)}: ${n(s.fermo)} € (${n(s.fermoPct)}%)
- Calo massimo durante la prova: ${n(s.caloMaxPct)}%
- Commissioni pagate: ${n(s.commissioni)} €
- Acquisti: ${s.acquisti}. Vendite: ${s.vendite}, di cui in guadagno: ${s.venditeInGuadagno}
- Prezzo: da ${n(p.prezzoInizio)} € a ${n(p.punti[p.punti.length - 1][3])} €
- Ore con l'app spenta o senza connessione: ${n(s.oreSpento, 1)}
- Costi simulati: commissione ${n(p.costi.f * 100)}%, scivolamento ${n(p.costi.s * 100)}%
- Codice usato: dati/prove/${p.codice || p.id + '.strategia.js'}
- Andamento minuto per minuto: dati/prove/${p.id}.json, campo "punti" = [tempo, valore bot, valore comprando e tenendo, prezzo]

## Operazioni

| Quando | Tipo | Prezzo € | Euro | Quantità | Commissione € | Guadagno netto € | Motivo |
|---|---|---|---|---|---|---|---|
${righe.join('\n')}
`);
  }

  // La gara in corso (prove aperte e quelle già finite dello stesso lancio) oppure, se non c'è, l'ultima finita.
  gara() {
    const vive = this.prove.filter(viva), ult = this.prove[this.prove.length - 1], g = vive.reduce((m, p) => Math.max(m, p.gruppo || p.conGruppo || 0), 0) || (!vive.length && ult && (ult.gruppo || ult.conGruppo)) || 0;
    return this.brevi(p => viva(p) || (g && (p.gruppo === g || p.conGruppo === g)));
  }
  // Riga breve di una prova: senza andamento e senza operazioni, per elenchi e classifiche.
  breve(p) {
    const s = this.statistiche(p);
    return { id: p.id, numero: p.numero, file: p.file, nome: p.nome, versione: p.versione, mercato: p.mercato || 'BTC', stato: p.stato, inizio: p.inizio, fine: p.fine, chiusura: p.chiusura || null, durataOre: p.durataOre || null, budget: p.budget, perditaMaxPct: p.perditaMaxPct ?? null, gruppo: p.gruppo || null, conGruppo: p.conGruppo || null, investita: p.btc > 0, errore: p.errore, ...s };
  }
  brevi(filtro = () => true) { return this.prove.filter(filtro).map(p => this.breve(p)); }
  dettaglio(id) { const p = this.prove.find(p => p.id === id); return p ? this.vista([p])[0] : null; }

  vista(quali = this.prove) {
    const passo = p => Math.max(1, Math.ceil(p.punti.length / 200));
    return quali.map(p => {
      const k = passo(p), last = p.punti.length - 1;
      return {
        mercato: p.mercato || 'BTC', nomeMercato: this.nomeMercato(p), id: p.id, numero: p.numero, file: p.file, nome: p.nome, versione: p.versione, stato: p.stato,
        inizio: p.inizio, fine: p.fine, chiusura: p.chiusura || null, budget: p.budget,
        euro: p.euro, btc: p.btc, pensiero: p.pensiero, errore: p.errore, buchi: p.buchi,
        durataOre: p.durataOre || null, perditaMaxPct: p.perditaMaxPct ?? null, gruppo: p.gruppo || null, conGruppo: p.conGruppo || null, sbloccate: p.sbloccate || null, sblocchi: p.sblocchi || [], notaTranche: p.notaTranche || '', attesaDal: p.attesaDal || null,
        punti: p.punti.filter((_, i) => i % k === 0 || i === last).concat(this.vivi.has(p.id) ? [this.vivi.get(p.id)] : []),
        operazioni: p.operazioni, ...this.statistiche(p),
      };
    }).reverse();
  }
}

module.exports = { Motore, famiglia, viva, soloCripto };
