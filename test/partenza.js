'use strict';
// Partenza programmata: all'ora giusta, una volta sola, mai sopra una gara aperta.
const { fs, path, assert, cartella, avvia } = require('./comune'), { Partenza } = require('../partenza');
avvia('Partenza programmata', async () => {
  const dati = cartella('part'), f = path.join(dati, 'partenza.json'), T = 1e12; let ora = T, chiamate = [], prezzo = true; const m = id => ({ id, nome: id, get prezzo() { return prezzo || id === 'BTC' ? { t: ora } : null; } });
  const motore = { prove: [], lanciaTutte(ore, o) { chiamate.push([ore, o]); return { lanciate: [1, 2], saltate: [], nonCollegate: [], errori: [] }; } }, nuova = () => new Partenza({ dati, motore, mercati: { tutti: [m('BTC'), m('ETH')] }, ora: () => ora });
  const programma = () => { chiamate = []; motore.prove = []; ora = T; prezzo = true; fs.writeFileSync(f, JSON.stringify({ quando: T + 60_000, ore: 168, budget: 500, perdita: 10, stato: 'programmata' })); };
  assert.equal(nuova().controlla(), null); assert.equal(nuova().vista(), null);
  programma(); nuova().controlla(); assert.equal(chiamate.length, 0, 'non prima dell’ora'); ora += 60_000; assert.equal(nuova().controlla().lanciate, 2); assert.deepEqual(chiamate[0], [168, { budget: 500, perditaMaxPct: 10, mercati: ['BTC', 'ETH'] }]); nuova().controlla(); ora += 60_000; nuova().controlla(); assert.equal(chiamate.length, 1, 'una volta sola, anche dopo un riavvio');
  programma(); motore.lanciaTutte = () => { chiamate.push(JSON.parse(fs.readFileSync(f)).stato); throw new Error('x'); }; ora += 60_000; assert.match(nuova().controlla().nota, /Errore/); assert.deepEqual(chiamate, ['avviata'], 'segnata prima di lanciare'); nuova().controlla(); assert.equal(chiamate.length, 1); motore.lanciaTutte = (o, x) => { chiamate.push(x); return { lanciate: [1], saltate: [], nonCollegate: [], errori: [] }; };
  programma(); prezzo = false; ora += 60_000; assert.equal(nuova().controlla(), null, 'aspetta i prezzi'); ora += 10 * 60_000; assert.match(nuova().controlla().nota, /Senza prezzo: ETH/); assert.deepEqual(chiamate[0].mercati, ['BTC']);
  programma(); motore.prove = [{ stato: 'in corso' }]; ora += 60_000; assert.equal(nuova().controlla().stato, 'saltata'); assert.equal(chiamate.length, 0);
  programma(); ora += 5 * 3600_000; assert.equal(nuova().controlla().stato, 'saltata'); programma(); nuova().annulla(); ora += 60_000; nuova().controlla(); assert.equal(chiamate.length, 0); assert.throws(() => nuova().annulla()); fs.rmSync(dati, { recursive: true });
});
