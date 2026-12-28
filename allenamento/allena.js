'use strict';
// Allenamento un anno alla volta, sul portatile. Avvio: doppio clic su Allena.bat (o: node allenamento/allena.js).
// Ogni avvio fa UN passo e si ferma. Tra un anno e l'altro si legge l'analisi e si scrive la generazione dopo (genN.js); poi si riavvia.
// Si può interrompere quando si vuole (Ctrl+C o chiudendo la finestra): i pezzi già calcolati restano e si riparte da lì.
//   --verifica      rifà l'ultimo anno finito con la generazione appena scritta accanto alle vecchie: controlla l'effetto delle modifiche (anno già visto)
//   --misura        misura quanto durerebbe, senza salvare né mostrare risultati
//   --senza-notizie procede anche se le notizie dell'anno non sono complete (il buco resta scritto nei risultati)
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const PASSI = [ // gen: generazioni in gara; anno: quello nuovo; l'ultima generazione della lista è quella da giudicare
  { n: 1, anno: 2020, gen: [1] }, { n: 2, anno: 2021, gen: [1, 2] }, { n: 3, anno: 2022, gen: [1, 2, 3] }, { n: 4, anno: 2023, gen: [1, 2, 3, 4] },
  { n: 5, anno: 2020, gen: [5], visto: true }, { n: 6, anno: 2021, gen: [5], visto: true },
];
const permessoDi = p => p.verifica ? p.anno : p.visto ? 2023 : p.anno, SEMI = 200, FETTA = 20, RITOCCHI = [.6, .8, 1.25, 1.6], INTERRUTTORI = new Set(['soloInUtile']);
const { NOMI } = require('./dati'), MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const base = path.join(__dirname, '..'), fileGen = n => path.join(process.env.ALLENA_GEN || __dirname, `gen${n}.js`), sha = f => crypto.createHash('sha256').update(fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n')).digest('hex');
const valutabili = g => g.BOT.filter(b => b.decidi);

// Varianti per capire se un numero sta in una zona stabile: si cambia un solo parametro per volta.
function varianti(par) { const v = []; for (const [k, x] of Object.entries(par)) { if (INTERRUTTORI.has(k) || typeof x !== 'number' || !x) continue; for (const f of RITOCCHI) { let y = x * f; if (Number.isInteger(x) && x >= 2) y = Math.max(1, Math.round(y)); else y = +y.toPrecision(3); if (/^(quota|q\d|si|no|chiusura|calma|successo)$/.test(k)) y = Math.min(1, y); if (y !== x && !v.some(z => z.k === k && z.y === y)) v.push({ k, y }); } } return v; }
function compiti(p) {
  const l = []; for (const n of p.gen) { const g = require(fileGen(n)); for (const b of valutabili(g)) { l.push({ id: `g${n}-${b.id}`, tipo: 'bot', gen: n, bot: b.id }); if (n === p.gen[p.gen.length - 1] && !b.caso && !p.visto) varianti(b.par).forEach((v, i) => l.push({ id: `g${n}-${b.id}-v${i}`, tipo: 'variante', gen: n, bot: b.id, ...v })); } }
  for (let s = 0; s < SEMI; s += FETTA) l.push({ id: `caso-${s}`, tipo: 'caso', da: s });
  return l;
}

if (!isMainThread) { // ---------- un aiutante ----------
  const { apri } = require('./dati'), { anno } = require('./simula'), D = apri(workerData.storico, workerData.anno, workerData.permesso), gen = {};
  const G = n => gen[n] ||= require(fileGen(n)), trova = (n, id) => G(n).BOT.find(b => b.id === id);
  parentPort.on('message', c => { try {
    let r; if (c.tipo === 'bot') { const b = trova(c.gen, c.bot); r = anno(b, b.par, D, { segui: (da, id) => parentPort.postMessage({ dove: `${b.nome} gen. ${c.gen}, ${MESI[new Date(da).getUTCMonth()]}, ${NOMI[id] || id}` }) }); }
    if (c.tipo === 'variante') { const b = trova(c.gen, c.bot); r = anno(b, { ...b.par, [c.k]: c.y }, D, { dettagli: false }); }
    if (c.tipo === 'caso') { const b = trova(1, 'moneta'); r = Array.from({ length: FETTA }, (_, i) => { const x = anno(b, b.par, D, { seme: c.da + i + 1, dettagli: false }); return { punteggio: x.punteggio, media: x.media, totale: x.totale }; }); }
    parentPort.postMessage({ id: c.id, r }); } catch (e) { parentPort.postMessage({ id: c.id, errore: e.stack }); } });
  parentPort.postMessage({ pronto: true, copertura: D.copertura, oreNotizie: D.oreNotizie });
} 

const no = t => { throw Object.assign(new Error(t), { previsto: true }); };
const scrivi = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(d)); fs.renameSync(f + '.tmp', f); };
const leggi = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const tempo = s => s < 1.5 ? "1 secondo" : s < 90 ? `${Math.round(s)} secondi` : `${Math.round(s / 60)} minuti`;

const TAR = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:/Windows', 'System32', 'tar.exe') : 'tar'; // quello di Git non capisce i percorsi con C:
function tubo(da, a, cwd) { return new Promise((ok, male) => { const x = spawn(da[0], da.slice(1), { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }), y = spawn(a[0], a.slice(1), { cwd, stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true }); let e = '', cx; y.stderr.on('data', t => e += t); x.on('error', male); y.on('error', male); y.stdin.on('error', () => {}); x.stdout.pipe(y.stdin); x.on('close', c => cx = c); y.on('close', c => cx || c ? male(new Error(e || `errore ${cx || c}`)) : ok()); }); }
// Dal NAS arriva solo l'anno del passo e quello prima. nas.json sta fuori dal repository: { "ssh": ["-p", "...", "utente@indirizzo"], "cartella": "..." }
async function porta(nas, casa, anni) { const dir = path.join(casa, 'storico'); fs.mkdirSync(dir, { recursive: true }); await tubo(['ssh', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=12', ...nas.ssh, `cd ${nas.cartella}/dati/storico && tar czf - --exclude='*.tmp' ${anni.map(Number).join(' ')}`], [TAR, 'xzf', '-'], dir); }
async function manda(nas, file) { const nome = path.basename(file); await new Promise((ok, male) => { const x = spawn('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=12', ...nas.ssh, `mkdir -p ${nas.cartella}/dati/allenamento && cat > ${nas.cartella}/dati/allenamento/${nome}.tmp && mv ${nas.cartella}/dati/allenamento/${nome}.tmp ${nas.cartella}/dati/allenamento/${nome}`], { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true }); x.on('error', male); x.on('close', c => c ? male(new Error('il NAS non ha accettato il file')) : ok()); x.stdin.on('error', () => {}); fs.createReadStream(file).pipe(x.stdin); }); }

function manca(storico, anni, annoNuovo) { const { Archivio, ESTERNI } = require('../archivio'), a = new Archivio({ dati: path.dirname(storico) }); return a.lavori().filter(l => anni.includes(l.anno) && l.fonte !== 'hn' && !ESTERNI.includes(l.fonte) && !(l.fonte === 'gdelt' && l.anno !== annoNuovo) && !fs.existsSync(path.join(storico, l.id))); }

// Fa girare i compiti su più processori, lasciandone liberi alcuni e con priorità bassa.
function esegui(lista, { storico, anno, permesso, aiutanti, fatto, ogni = () => {}, dove = () => {} }) {
  return new Promise((ok, male) => { let k = 0, finiti = 0, info = null; const w = [];
    const fine = e => { for (const x of w) x.terminate(); e ? male(e) : ok(info); }; if (!lista.length) aiutanti = 1;
    for (let i = 0; i < Math.min(aiutanti, Math.max(1, lista.length)); i++) { const x = new Worker(__filename, { workerData: { storico, anno, permesso } }); w.push(x); x.on('error', fine);
      x.on('message', m => { if (m.dove) return dove(m.dove); if (m.errore) return fine(new Error(m.id + ': ' + m.errore)); if (m.pronto) info ||= { copertura: m.copertura, oreNotizie: m.oreNotizie, partenza: Date.now() }; else { fatto(m.id, m.r); finiti++; ogni(finiti, lista.length); if (finiti === lista.length) return fine(); } if (k < lista.length) x.postMessage(lista[k++]); else if (!lista.length) fine(); }); } });
}
const quantile = (v, q) => { const s = v.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
// Una dozzina di operazioni vere da guardare a mano: le tre migliori, le tre peggiori e sei prese a intervalli regolari.
function esempi(giri) { const o = giri.slice().sort((a, b) => b.pct - a.pct), t = giri.slice().sort((a, b) => a.da - b.da), l = new Set([...o.slice(0, 3), ...o.slice(-3)]); for (let i = 0; i < 6 && t.length; i++) l.add(t[Math.floor((i + .5) * t.length / 6)]); return [...l].sort((a, b) => a.da - b.da); }

function componi(p, ris, info, extra) {
  const { raggruppa } = require('./simula'), caso = Object.entries(ris).filter(([k]) => k.startsWith('caso-')).flatMap(([, r]) => r); let fermo;
  const generazioni = p.gen.map(n => { const g = require(fileGen(n)); return { gen: n, nota: g.nota, impronta: sha(fileGen(n)), bot: g.BOT.map(b => { if (!b.decidi) return { id: b.id, nome: b.nome, nonValutabile: `Serve lo storico dei ${b.serve}, che non esiste in forma libera.`, idea: b.idea }; const { elencoGiri, fermo: f, ...r } = ris[`g${n}-${b.id}`]; fermo ||= f; if (b.usa === 'notizie' && info.oreNotizie < 4380) return { id: b.id, nome: b.nome, nonValutabile: `Vive di notizie e per il ${p.anno} ce ne sono solo per ${info.oreNotizie} ore.`, idea: b.testi(b.par).idea, scheda: b.scheda() }; return { id: b.id, nome: b.nome, scheda: b.scheda(), cambi: g.cambi[b.id] || null, ris: r, uscite: raggruppa(elencoGiri, 'uscita'), regimi: raggruppa(elencoGiri, 'regime'), esempi: esempi(elencoGiri) }; }) }; });
  return { passo: p.n, anno: p.anno, giaVisto: !!p.visto, creato: Date.now(), generazioni, fermo, caso: { prove: caso.length, punteggio: quantile(caso.map(x => x.punteggio), .5), soglia: quantile(caso.map(x => x.punteggio), .95), media: quantile(caso.map(x => x.media), .5), mediaSoglia: quantile(caso.map(x => x.media), .95) }, copertura: info.copertura, oreNotizie: info.oreNotizie, ...extra };
}

async function principale() {
  const casa = process.env.ALLENA_DATI || path.join(base, 'dati', 'allenamento'), storico = path.join(casa, 'storico'), ris = path.join(casa, 'risultati'), misura = process.argv.includes('--misura');
  const finito = PASSI.filter(x => !x.visto && fs.existsSync(path.join(ris, `passo-${x.n}.json`))).pop(), verifica = process.argv.includes('--verifica'); if (verifica && !finito) no('Serve prima un anno finito.');
  const p = verifica ? { n: finito.n + 'b', anno: finito.anno, gen: [...finito.gen, finito.gen[finito.gen.length - 1] + 1], visto: true, verifica: true } : PASSI.find(p => !fs.existsSync(path.join(ris, `passo-${p.n}.json`)));
  if (process.argv.includes('--lezioni')) { // dopo l'analisi: manda alla pagina cosa ha imparato ogni bot e cosa cambia. Non fa correre nulla.
    const u = PASSI.filter(x => !x.visto && fs.existsSync(path.join(ris, `passo-${x.n}.json`))).pop(), g = u && u.gen[u.gen.length - 1] + 1; if (!u || !fs.existsSync(fileGen(g))) no('Serve prima un anno finito e la generazione nuova.');
    const f = path.join(ris, `lezioni-${u.n}.json`), x = require(fileGen(g)); scrivi(f, { anno: u.anno, gen: g, nota: x.nota, bot: x.BOT.filter(b => x.cambi[b.id]).map(b => ({ id: b.id, nome: b.nome, ...x.cambi[b.id] })) }); const nas = leggi(path.join(casa, 'nas.json')); if (nas) for (const y of [f, ...['esperimenti', 'incroci'].map(k => path.join(ris, `${k}-${u.anno}.json`)), path.join(ris, `incroci-${u.anno - 1}.json`), path.join(ris, `gente-${u.anno - 1}.json`), path.join(ris, `gente-${u.anno}.json`)].filter(y => fs.existsSync(y))) await manda(nas, y); console.log(`Lezioni del ${u.anno} pubblicate.`); return; }
  if (!p) { console.log('Tutti i passi sono finiti. Il 2024 resta chiuso finché Plinio non dà il via.'); return; }
  const mancanti = p.gen.filter(n => !fs.existsSync(fileGen(n)));
  if (mancanti.length && verifica) no(`Manca la generazione ${mancanti[0]}.`);
  if (mancanti.length) { const u = PASSI[p.n - 2]; console.log(`Il ${u.anno} è finito. Adesso va analizzato e va scritta la generazione ${mancanti[0]}: chiedi a Claude di farlo, poi riapri questo file per ${p.visto ? 'la prova finale' : 'il ' + p.anno}.`); return; }
  console.log(`Passo ${p.n} di ${PASSI.length}: ${verifica ? `controllo delle modifiche sul ${p.anno}, anno già visto` : p.visto ? `prova finale sul ${p.anno}, anno già visto` : `anno ${p.anno}, mai visto dalla generazione ${p.gen[p.gen.length - 1]}`}.`);
  const registro = path.join(casa, 'congelate.json'), congelate = leggi(registro) || {};
  for (const n of p.gen) if (congelate[n] && congelate[n].sha !== sha(fileGen(n))) no(`La generazione ${n} è cambiata dopo essere stata provata: così il confronto non vale. Va rimessa com’era.`);
  if (process.stdin.isTTY && !verifica && !misura && p.n > 1) { const r = await new Promise(ok => { const l = require('readline').createInterface({ input: process.stdin, output: process.stdout }); l.question(`Adesso parte il ${p.anno}. Scrivi SI e premi Invio per farlo partire: `, x => { l.close(); ok(x); }); }); if (!/^s[iì]$/i.test(r.trim())) { console.log('Non è partito nulla.'); return; } }
  const nas = leggi(path.join(casa, 'nas.json')), anni = [p.anno - 1, p.anno];
  if (manca(storico, anni, p.anno).length && nas) { console.log('Prendo i dati dal NAS…'); try { await porta(nas, casa, anni); } catch (e) { console.log('Il NAS non risponde: ' + String(e.message).trim().split('\n').pop()); } }
  const m = manca(storico, anni, p.anno), prezzi = m.filter(l => l.fonte !== 'gdelt'), news = m.filter(l => l.fonte === 'gdelt');
  if (prezzi.length) no(`Mancano ancora ${prezzi.length} file di prezzi o indici: lo scaricamento sul NAS non è finito. Riprova più tardi.`);
  if (news.length && !misura && !process.argv.includes('--senza-notizie')) no(`Mancano ancora ${news.length} giorni di notizie del ${p.anno}: lo scaricamento sul NAS non è finito. Riprova più tardi.`);
  const aiutanti = Math.max(1, Math.min(12, os.cpus().length - 4)); try { os.setPriority(0, os.constants.priority.PRIORITY_LOW); } catch { /* resta normale */ }
  const dir = path.join(casa, 'lavoro', `passo-${p.n}-${crypto.createHash('sha256').update([...p.gen.map(n => sha(fileGen(n))), ...['bot', 'simula', 'dati'].map(f => sha(path.join(__dirname, f + '.js')))].join()).digest('hex').slice(0, 12)}`), opz = { storico, anno: p.anno, permesso: permessoDi(p), aiutanti };
  // Le generazioni vecchie devono comportarsi esattamente come quando sono state provate, anche se il codice comune è cresciuto.
  for (const n of p.gen) if (congelate[n]) { const prima = PASSI.find(x => x.gen.includes(n)), r = {}; if (verifica || prima.n >= p.n) continue; await esegui(compiti({ ...prima, gen: [n], visto: true }).filter(c => c.tipo === 'bot'), { ...opz, anno: prima.anno, fatto: (id, x) => r[id] = x.totale }); if (JSON.stringify(Object.entries(r).sort()) !== JSON.stringify(congelate[n].totali)) no(`La generazione ${n} oggi dà risultati diversi da allora: qualcosa nel codice comune l’ha cambiata.`); }
  const lista = verifica ? compiti(p).filter(c => c.tipo !== 'variante') : compiti(p);
  if (misura) { // un campione di ogni tipo di lavoro, con tutti gli aiutanti accesi: niente risultati, solo tempi
    const campione = [...lista.filter(c => c.tipo === 'bot'), ...lista.filter(c => c.tipo === 'variante').filter((_, i) => i % 8 === 0), ...lista.filter(c => c.tipo === 'caso').slice(0, 2)], t0 = Date.now(), info = await esegui(campione, { ...opz, fatto() {} }), avvio = (info.partenza - t0) / 1000, resto = (Date.now() - info.partenza) / 1000;
    const peso = l => l.reduce((s, c) => s + (c.tipo === 'caso' ? FETTA : 1), 0), un = resto / peso(campione); console.log(`Misura con ${aiutanti} processori su ${os.cpus().length}: caricamento ${tempo(avvio)}, poi ${un.toFixed(2)} secondi per ogni bot su un anno intero.`);
    for (const x of PASSI.slice(p.n - 1)) console.log(`  Passo ${x.n} (${x.anno}${x.visto ? ', già visto' : ''}): circa ${tempo(avvio + un * peso(compiti({ ...x, gen: x.gen.map(() => p.gen[0]) }).filter((c, i, l) => l.indexOf(c) === i)))}`); return; }
  const fatti = {}; for (const c of lista) { const r = leggi(path.join(dir, c.id + '.json')); if (r) fatti[c.id] = r; } const restano = lista.filter(c => !fatti[c.id]), t0 = Date.now(); if (Object.keys(fatti).length) console.log(`Riprendo: ${Object.keys(fatti).length} pezzi già pronti.`);
  let detto = 0, quota = '0% fatto', sta = ''; const riga = forza => { if (!forza && Date.now() - detto < 150) return; detto = Date.now(); process.stdout.write('\r  ' + `${quota}${sta ? ' · ' + sta : ''}`.slice(0, 100).padEnd(100)); }; const info = await esegui(restano, { ...opz, fatto: (id, r) => { fatti[id] = r; scrivi(path.join(dir, id + '.json'), r); }, dove: x => { sta = x; riga(); }, ogni: (n, tot) => { quota = `${Math.round((lista.length - tot + n) / lista.length * 100)}% fatto${n < tot ? `, mancano circa ${tempo((Date.now() - t0) / n * (tot - n) / 1000)}` : ''}`; if (n === tot) sta = ''; riga(n === tot); } });
  console.log(''); const out = componi(p, fatti, info, { notizieMancanti: news.length, durataSec: Math.round((Date.now() - t0) / 1000), aiutanti });
  if (verifica) for (const n of p.gen) if (congelate[n]) for (const [k, t] of congelate[n].totali) if (finito.gen[finito.gen.length - 1] === n && fatti[k].totale !== t) no(`La generazione ${n} non ridà gli stessi risultati di prima: ${k}.`);
  // L'analisi per scrivere la generazione dopo: resta sul portatile, con tutte le operazioni e le varianti provate.
  if (!p.visto) { const n = p.gen[p.gen.length - 1], analisi = {}; for (const c of lista) if (c.gen === n) { const a = analisi[c.bot] ||= { varianti: [] }; if (c.tipo === 'bot') a.base = fatti[c.id]; else { const r = fatti[c.id]; a.varianti.push({ k: c.k, y: c.y, punteggio: r.punteggio, media: r.media, giri: r.giri, caloMax: r.caloMax }); } } scrivi(path.join(casa, 'analisi', `passo-${p.n}.json`), analisi); }
  if (!verifica) for (const n of p.gen) congelate[n] ||= { sha: sha(fileGen(n)), totali: Object.entries(fatti).filter(([k]) => k.startsWith(`g${n}-`) && lista.find(c => c.id === k).tipo === 'bot').map(([k, r]) => [k, r.totale]).sort() }; scrivi(registro, congelate);
  const f = path.join(ris, `passo-${p.n}.json`); scrivi(f, out); let suNas = false; if (nas) try { await manda(nas, f); suNas = true; } catch (e) { console.log('Non sono riuscito a mandare i risultati al NAS: ' + e.message); }
  if (verifica) { console.log(`Fatto: controllo del ${p.anno} con la generazione ${p.gen[p.gen.length - 1]}.${suNas ? ' I risultati sono nell’app, scheda Simulazione.' : ''}`); return; }
  const prossimo = PASSI[p.n]; console.log(`Fatto. ${suNas ? 'I risultati sono nell’app, scheda Simulazione.' : 'I risultati sono salvati qui: ' + f}\n${!prossimo ? 'Era l’ultimo passo. Il 2024 resta chiuso.' : prossimo.gen.every(n => fs.existsSync(fileGen(n))) ? 'Riapri questo file per il passo dopo.' : `Adesso chiedi a Claude di analizzare il ${p.anno} e scrivere la generazione ${prossimo.gen[prossimo.gen.length - 1]}. Poi riapri questo file.`}`);
}
if (isMainThread && require.main === module) principale().catch(e => { console.error('\n' + (e.previsto ? e.message : e.stack)); process.exitCode = 1; });
module.exports = { PASSI, varianti, compiti, permessoDi, esegui, componi, fileGen };
