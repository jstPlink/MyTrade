'use strict';
// Conti, ciclo di vita, limite di perdita, lancio di gruppo: node test/motore.js
const { fs, path, assert, base, H, cartella, mondo, corri, quadra, avvia } = require('./comune');
const { viva } = require('../motore');
// Prova come quelle create prima dell'aggiornamento: nessuna chiusura automatica, alla scadenza può restare "in attesa".
const vecchia = p => { delete p.autoChiudi; return p; };

avvia('Motore', async () => {
  const mercati = { piatto: () => 42000, sale: h => 42000 * (1 + 0.002 * h), crolla: h => 42000 * Math.exp(-0.005 * Math.max(0, h)), oscilla: h => 42000 * (1 + 0.025 * Math.sin(h / 2.5)) };
  // Prezzo fermo: comprare e rivendere deve costare esattamente commissioni e scivolamento.
  { const w = mondo(() => 42000), mot = w.crea(), p = mot.lancia('griglia-v1.js');
    p.sbloccate = 3; mot.compra(p, 500, w.m.prezzo, 'x'); mot.vendi(p, p.btc, w.m.prezzo, 'x'); quadra(p);
    const atteso = 500 / 1.008 / (42000.5 * 1.0002) * 41999.5 * 0.9998 * 0.992; assert(Math.abs(p.euro - atteso) < 1e-9); }
  // Riavvio a metà, poi app spenta fin oltre la scadenza: chiude all'ora e al prezzo giusti.
  { const w = mondo(mercati.sale); let mot = w.crea(); const id = mot.lancia('tendenza-v1.js').id;
    await corri(w, mot, 10); const btc = mot.prove[0].btc; assert(btc > 0);
    mot = w.crea(); assert.equal(mot.prove[0].id, id); await corri(w, mot, 1); assert.equal(mot.prove[0].buchi.length, 0);
    w.avanza(60 * 3600_000); mot = w.crea(); await mot.giro();
    const p = mot.prove[0]; assert.equal(p.stato, 'conclusa'); assert.equal(p.chiusura, p.fine); assert.equal(p.buchi.length, 1);
    assert(Math.abs(p.punti.at(-1)[3] - w.px(p.fine)) < 1e-6); quadra(p); }
  // Senza prezzo il bot non opera e riprende da solo.
  { const w = mondo(mercati.sale), mot = w.crea(), p = mot.lancia('tendenza-v1.js'); w.m.giu = true; await corri(w, mot, 1); assert.equal(p.operazioni.length, 0); assert.throws(() => mot.lancia('tendenza-v1.js')); w.m.giu = false; await corri(w, mot, 1); assert.equal(p.buchi.length, 1); assert(p.operazioni.length); mot.ferma(p.id); assert.equal(p.stato, 'fermata'); quadra(p); }
  { const w = mondo(mercati.sale), mot = w.crea(); assert.throws(() => mot.lancia('../server.js')); }
  // Lancio di gruppo: tutte alle stesse condizioni, le v1 superate restano fuori, la seconda pressione non crea doppioni.
  { const w = mondo(mercati.oscilla), mot = w.crea(), s = mot.strategie(); assert(s.every(x => !x.errore));
    const attive = s.filter(x => !x.superata && !x.richiede); assert.equal(attive.length, 20); assert.deepEqual(s.filter(x => x.superata).map(x => x.file), ['gemini-v1.js', 'griglia-v1.js', 'rimbalzo-v1.js', 'tendenza-v1.js']);
    const r = mot.lanciaTutte(48, { budget: 500, perditaMaxPct: 10 }); assert.equal(r.lanciate.length, 20); assert.deepEqual(r.nonCollegate, ['Gemini']); assert.deepEqual(r.errori, []);
    assert.equal(new Set(mot.prove.map(p => [p.inizio, p.fine, p.budget, p.perditaMaxPct, p.gruppo, p.btcFermo].join())).size, 1, 'stesse condizioni per tutte');
    const r2 = mot.lanciaTutte(48, { budget: 500, perditaMaxPct: 10 }); assert.equal(r2.lanciate.length, 0); assert.equal(r2.saltate.length, 20); assert.equal(mot.prove.length, 20);
    const mot2 = w.crea(); assert.equal(mot2.lanciaTutte(48).lanciate.length, 0, 'nessun doppione neppure dopo un riavvio'); }
  // Una prova oltre la perdita massima si chiude da sola, anche a metà tempo; le altre continuano.
  { const w = mondo(h => 42000 * (h < 2 ? 1 : Math.exp(-0.02 * (h - 2)))), mot = w.crea(); mot.lanciaTutte(48, { budget: 500, perditaMaxPct: 10 });
    const p = mot.lancia('tendenza-v1.js', 48, { perditaMaxPct: 10 }); p.sbloccate = null; fs.writeFileSync(path.join(w.dati, 'prove', p.id + '.strategia.js'), "module.exports = { nome: 'Ferma', versione: 1, inBreve: 'x', decidi: () => ({ azione: 'aspetta', motivo: 'tengo' }) };"); mot.compra(p, 500, w.m.prezzo, 'prova'); await corri(w, mot, 9);
    assert.equal(p.stato, 'chiusa per perdita'); assert.equal(p.btc, 0); quadra(p); const perso = (1 - p.euro / p.budget) * 100; assert(perso >= 10 && perso < 10.2, 'perdita ' + perso);
    assert(fs.readFileSync(path.join(w.dati, 'rapporti', p.id + '.md'), 'utf8').length > 100); const n = p.operazioni.length; await corri(w, mot, 1); assert.equal(p.operazioni.length, n);
    assert(mot.prove.some(viva), 'le altre continuano'); }
  // Chi si collega a gara iniziata parte una volta sola, con il suo orario e le stesse condizioni.
  { let pronto = false; const w = mondo(mercati.piatto, { consulente: { disponibile: () => pronto, chiedi: () => ({ azione: 'aspetta', motivo: 'x', nuova: false }) } }), mot = w.crea();
    assert.equal(mot.lanciaRitardatari(), null); mot.lanciaTutte(5, { budget: 700, perditaMaxPct: 8 }); await corri(w, mot, 2); assert.equal(mot.lanciaRitardatari(), null); pronto = true; const [id] = mot.lanciaRitardatari(), p = mot.prove.find(x => x.id === id);
    assert.equal(p.budget, 700); assert.equal(p.perditaMaxPct, 8); assert.equal(p.conGruppo, mot.prove[0].gruppo); assert.equal(p.gruppo, null); assert.equal(p.fine - p.inizio, 5 * H); assert.equal(mot.lanciaRitardatari(), null);
    mot.ferma(id); assert.equal(mot.lanciaRitardatari(), null, 'fermata a mano: non riparte da sola'); }
  // Importo variabile, 3 parti, stop alla perdita.
  { const w = mondo(mercati.sale), mot = w.crea();
    assert.throws(() => mot.lancia('tendenza-v1.js', 48, { budget: 10 })); assert.throws(() => mot.lancia('tendenza-v1.js', 48, { perditaMaxPct: 0 }));
    const p = mot.lancia('tendenza-v1.js', 48, { budget: 300 }); assert.equal(p.budget, 300);
    await corri(w, mot, 5); assert(p.btc > 0); assert(p.euro >= 200 - 1e-6, 'ha usato più della prima parte'); assert.equal(p.sbloccate, 1);
    await corri(w, mot, 20); assert.equal(p.sbloccate, 2); assert(p.euro >= 100 - 1e-6, 'ha toccato la 3ª parte troppo presto');
    await corri(w, mot, 16); assert.equal(p.sbloccate, 3); assert.equal(p.sblocchi.length, 3); quadra(p); }
  { const w = mondo(mercati.piatto), mot = w.crea(), p = mot.lancia('tendenza-v1.js', 48, { budget: 300 });
    await corri(w, mot, 40); assert.equal(p.sbloccate, 2, 'la 3ª parte non deve sbloccarsi senza direzione chiara'); }
  { const w = mondo(mercati.crolla), mot = w.crea(), p = vecchia(mot.lancia('griglia-v1.js', 48, { perditaMaxPct: 1 }));
    await corri(w, mot, 30); assert.equal(p.sbloccate, 1, 'con perdita oltre il limite la 2ª parte resta ferma'); assert(p.notaTranche.includes('ferma'));
    await corri(w, mot, 18.1); assert.equal(p.stato, 'in attesa'); assert(p.btc > 0, 'non deve vendere da solo'); assert(!p.chiusura);
    const n = p.operazioni.length; await corri(w, mot, 2); assert.equal(p.operazioni.length, n); assert(p.punti.at(-1)[0] > p.fine);
    mot.prolunga(p.id, 2); assert.equal(p.stato, 'in corso'); assert.equal(p.buchi.length, 0);
    await corri(w, mot, 2.1); assert.equal(p.stato, 'in attesa');
    mot.ferma(p.id); assert.equal(p.stato, 'fermata'); assert.equal(p.btc, 0); quadra(p); }
  // Più mercati insieme: portafogli separati, costi propri, segnali cripto lontani dalle azioni, nessun doppione.
  { const { Analista } = require('../analista'), { Diario } = require('../diario'), M = ['BTC', 'ETH', 'NVDA'], w = mondo(mercati.oscilla, { mercati: M }), mot = w.crea(), r = mot.lanciaTutte(168, { mercati: M }), crypto = mot.strategie().filter(x => x.soloCripto).length; assert.equal(crypto, 6 + 1);
    assert.equal(r.lanciate.length, 60 - crypto); assert.equal(mot.lanciaTutte(48, { mercati: M }).lanciate.length, 0); assert.equal(new Set(mot.prove.map(p => p.id)).size, mot.prove.length); assert.throws(() => mot.lanciaTutte(48, { mercati: ['constructor'] })); assert.throws(() => mot.lanciaTutte(48, { mercati: [] })); assert.throws(() => mot.lancia('voce-v1.js', 48, { mercato: 'NVDA' }));
    assert(mot.prove.every(p => p.costi.f === (p.mercato === 'NVDA' ? .0025 : .008))); assert(fs.readdirSync(path.join(w.dati, 'prove')).filter(f => f.endsWith('.strategia.js')).length === 20);
    // Scadenza di tutte: si allunga e si accorcia; limiti controllati.
    const f = w.ora + 100 * H; assert.equal(mot.cambiaScadenza(f).cambiate, r.lanciate.length); assert(mot.prove.every(p => p.fine === f)); assert.throws(() => mot.cambiaScadenza(w.ora)); assert.throws(() => mot.cambiaScadenza(NaN)); assert.throws(() => mot.cambiaScadenza(w.ora + 800 * H)); assert(w.crea().prove.every(p => p.fine === f), 'resta dopo un riavvio');
    mot.cambiaScadenza(w.ora + 3 * H); await corri(w, mot, 2); w.mercati.NVDA.fermo = true; const ops = mot.prove.filter(p => p.mercato === 'NVDA').map(p => p.operazioni.length); await corri(w, mot, 1.5);
    assert(mot.prove.every(p => p.mercato === 'NVDA' ? p.stato === 'in corso' : p.stato === 'conclusa'), 'mercato fermo: nessuna vendita a prezzo inventato'); assert.deepEqual(mot.prove.filter(p => p.mercato === 'NVDA').map(p => p.operazioni.length), ops);
    const a = new Analista({ dati: w.dati, sentimento: { vista: () => ({ fng: [] }) }, mercato: w.m, motore: mot, diario: new Diario(cartella('dg')), ora: () => w.ora }); a.controlla(); assert.equal(a.messaggi.length, 0); w.mercati.NVDA.fermo = false; await corri(w, mot, .1); mot.prove.forEach(quadra); assert(mot.prove.every(p => p.stato === 'conclusa'));
    a.controlla(); a.controlla(); assert.equal(a.messaggi.length, 1); assert(a.messaggi[0].righe[0].includes('su 3 mercati')); assert(fs.readFileSync(a.diario.file('lezioni.md'), 'utf8').includes('Moneta')); assert.equal(mot.gara().length, r.lanciate.length); }
  { const w = mondo(mercati.sale, { mercati: ['BTC', 'NVDA'] }), mot = w.crea(); mot.lanciaTutte(48, { mercati: ['BTC', 'NVDA'] }); await corri(w, mot, 3); w.mercati.NVDA.fermo = true; const r = mot.chiudiTutte(); assert(r.chiuse === 20 && r.rimandate === 13); w.mercati.NVDA.fermo = false; await corri(w, mot, .1); assert(!mot.prove.some(viva)); mot.prove.forEach(quadra); assert.throws(() => mot.cambiaScadenza(w.ora + H)); }
  // Le somme finali: classifica scritta una volta sola quando tutte hanno finito, anche dopo un riavvio.
  { const { Diario } = require('../diario'), { Analista } = require('../analista'), dir = cartella('di'), w = mondo(mercati.oscilla), mot = w.crea();
    const crea = m => new Analista({ dati: w.dati, sentimento: { vista: () => ({ fng: [] }) }, mercato: w.m, motore: m, diario: new Diario(dir), ora: () => w.ora }); let a = crea(mot);
    mot.lanciaTutte(3); await corri(w, mot, 2.9); a.controlla(); assert.equal(a.messaggi.length, 0); await corri(w, mot, .2); a.controlla(); a.controlla();
    assert.equal(a.messaggi.length, 1); assert.equal(a.messaggi[0].titolo, 'Le somme su 20 prove'); assert(a.messaggi[0].righe.concat(a.messaggi[0].spunti).join().includes('Moneta'));
    a = crea(w.crea()); a.controlla(); assert.equal(a.messaggi.length, 1); assert.equal(fs.readFileSync(path.join(dir, 'lezioni.md'), 'utf8').split('## Prove').length, 2); }
});
