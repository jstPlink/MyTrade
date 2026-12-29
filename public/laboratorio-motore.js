'use strict';
// Motore del Laboratorio: prova un bot fatto di parametri sugli anni dal 2020 al 2023. SOLO SIMULAZIONE, soldi finti.
// Gira nel browser, in un processo a parte (laboratorio-lavoro.js): il NAS serve solo il file dei dati e la gara non se ne accorge.
// Regole dei conti:
//  - si decide con ciò che si sapeva all'inizio dell'ora e si compra al prezzo di apertura di quell'ora, più scarto e commissione;
//  - se nella stessa ora il prezzo tocca sia la perdita sia il guadagno, vale la perdita. Se apre già oltre lo stop, si esce al prezzo di apertura;
//  - le azioni hanno una candela al giorno: si comprano e si vendono all'apertura, gli stop si controllano sul minimo e sul massimo del giorno;
//  - ribasso e leva pagano un costo al giorno e si chiudono a forza quando la garanzia è quasi finita.
(function (fuori) {
  const H = 3600_000, G = 24 * H, MIN = 5, MANTIENE = .05, PENALE = .01, SCIVOLO = .0002, COMM = { cripto: .008, azione: .0025 }, PRESTITO = .0003;
  const num = (def, min, max, passo = 1) => ({ def, min, max, passo }), giorni = (def, max = 60) => num(def, 1, max), pct = (def, max = 90) => num(def, 0, max, .5), z = def => num(def, -3, 4, .1), scelta = (def, voci) => ({ def, voci });
  const GUIDE = scelta('BTC', { BTC: 'Bitcoin', SPY: 'la borsa USA' });
  // Le condizioni: la frase è quella che si legge nella pagina, i campi tra graffe sono modificabili. f riceve (contesto, mercato, ora, valori).
  const COND = {
    sale: ['Prezzo', 'è salito di almeno {x}% in {n} giorni', { x: pct(5), n: giorni(7) }, (K, m, h, p) => K.v(m, 'var', p.n, h) >= p.x / 100],
    scende: ['Prezzo', 'è sceso di almeno {x}% in {n} giorni', { x: pct(5), n: giorni(7) }, (K, m, h, p) => K.v(m, 'var', p.n, h) <= -p.x / 100],
    massimo: ['Prezzo', 'supera il massimo dei {n} giorni prima', { n: giorni(20) }, (K, m, h, p) => K.v(m, 'supera', p.n, h) > 0],
    minimo: ['Prezzo', 'scende sotto il minimo dei {n} giorni prima', { n: giorni(20) }, (K, m, h, p) => K.v(m, 'rompe', p.n, h) > 0],
    dalmassimo: ['Prezzo', 'è almeno il {x}% sotto il massimo di {n} giorni', { x: pct(15), n: giorni(30) }, (K, m, h, p) => K.v(m, 'dalmax', p.n, h) <= -p.x / 100],
    vicinomassimo: ['Prezzo', 'è a meno del {x}% dal massimo di {n} giorni', { x: pct(5), n: giorni(30) }, (K, m, h, p) => K.v(m, 'dalmax', p.n, h) > -p.x / 100],
    dalminimo: ['Prezzo', 'è risalito di almeno {x}% dal minimo di {n} giorni', { x: pct(5), n: giorni(10) }, (K, m, h, p) => K.v(m, 'dalmin', p.n, h) >= p.x / 100],
    sopramedia: ['Tendenza', 'è sopra la sua media di {n} giorni', { n: giorni(30) }, (K, m, h, p) => K.v(m, 'media', p.n, h) > 0],
    sottomedia: ['Tendenza', 'è sotto la sua media di {n} giorni', { n: giorni(30) }, (K, m, h, p) => K.v(m, 'media', p.n, h) < 0],
    lontanogiu: ['Tendenza', 'è almeno il {x}% sotto la sua media di {n} giorni', { x: pct(10), n: giorni(20) }, (K, m, h, p) => K.v(m, 'media', p.n, h) <= -p.x / 100],
    lontanosu: ['Tendenza', 'è almeno il {x}% sopra la sua media di {n} giorni', { x: pct(10), n: giorni(20) }, (K, m, h, p) => K.v(m, 'media', p.n, h) >= p.x / 100],
    mediesu: ['Tendenza', 'la media di {a} giorni è sopra quella di {b}', { a: giorni(5), b: giorni(20) }, (K, m, h, p) => K.v(m, 'media', p.a, h, true) > K.v(m, 'media', p.b, h, true)],
    mediegiu: ['Tendenza', 'la media di {a} giorni è sotto quella di {b}', { a: giorni(5), b: giorni(20) }, (K, m, h, p) => K.v(m, 'media', p.a, h, true) < K.v(m, 'media', p.b, h, true)],
    rsibasso: ['Tendenza', 'la forza (RSI) di {n} giorni è sotto {x}: ha venduto troppo', { n: giorni(14, 30), x: num(30, 1, 99) }, (K, m, h, p) => K.v(m, 'rsi', p.n, h) < p.x],
    rsialto: ['Tendenza', 'la forza (RSI) di {n} giorni è sopra {x}: ha comprato troppo', { n: giorni(14, 30), x: num(70, 1, 99) }, (K, m, h, p) => K.v(m, 'rsi', p.n, h) > p.x],
    volumialti: ['Scambi e agitazione', 'gli scambi dell’ultimo giorno sono almeno {x} volte il normale di {n} giorni', { x: num(2, .1, 20, .1), n: giorni(20) }, (K, m, h, p) => K.v(m, 'volumi', p.n, h) >= p.x],
    volumibassi: ['Scambi e agitazione', 'gli scambi dell’ultimo giorno sono sotto {x} volte il normale di {n} giorni', { x: num(.7, .1, 20, .1), n: giorni(20) }, (K, m, h, p) => K.v(m, 'volumi', p.n, h) < p.x],
    calmo: ['Scambi e agitazione', 'si muove meno del {x}% al giorno, contando {n} giorni', { x: pct(4), n: giorni(20, 30) }, (K, m, h, p) => K.v(m, 'agita', p.n, h) < p.x / 100],
    mosso: ['Scambi e agitazione', 'si muove più del {x}% al giorno, contando {n} giorni', { x: pct(4), n: giorni(20, 30) }, (K, m, h, p) => K.v(m, 'agita', p.n, h) > p.x / 100],
    stretto: ['Scambi e agitazione', 'negli ultimi 5 giorni si muove meno del {x}% del suo normale', { x: num(60, 5, 300, 5) }, (K, m, h, p) => K.v(m, 'agita', 5, h) < K.v(m, 'agita', 30, h) * p.x / 100],
    paura: ['Umore del mercato', 'la gente ha paura: indice sotto {x} su 100', { x: num(25, 1, 99) }, (K, m, h, p) => K.glob('paura', h) < p.x],
    avidita: ['Umore del mercato', 'la gente è euforica: indice sopra {x} su 100', { x: num(75, 1, 99) }, (K, m, h, p) => K.glob('paura', h) > p.x],
    guidasale: ['Umore del mercato', '{r} è salita di almeno {x}% in {n} giorni', { r: GUIDE, x: pct(3), n: giorni(7) }, (K, m, h, p) => K.v(p.r, 'var', p.n, h) >= p.x / 100],
    guidascende: ['Umore del mercato', '{r} è scesa di almeno {x}% in {n} giorni', { r: GUIDE, x: pct(3), n: giorni(7) }, (K, m, h, p) => K.v(p.r, 'var', p.n, h) <= -p.x / 100],
    guidasopra: ['Umore del mercato', '{r} è sopra la media di {n} giorni', { r: GUIDE, n: giorni(30) }, (K, m, h, p) => K.v(p.r, 'media', p.n, h) > 0],
    guidasotto: ['Umore del mercato', '{r} è sotto la media di {n} giorni', { r: GUIDE, n: giorni(30) }, (K, m, h, p) => K.v(p.r, 'media', p.n, h) < 0],
    moltisu: ['Umore del mercato', 'almeno il {x}% dei mercati scelti è sopra la media di {n} giorni', { x: num(60, 1, 100, 5), n: giorni(20) }, (K, m, h, p) => K.larghezza(p.n, h) >= p.x / 100],
    pochisu: ['Umore del mercato', 'meno del {x}% dei mercati scelti è sopra la media di {n} giorni', { x: num(40, 1, 100, 5), n: giorni(20) }, (K, m, h, p) => K.larghezza(p.n, h) < p.x / 100],
    migliori: ['Confronto tra mercati', 'è tra i {k} mercati scelti che vanno meglio da {n} giorni', { k: num(3, 1, 20), n: giorni(20) }, (K, m, h, p) => K.posto(m, p.n, h, true) <= p.k],
    peggiori: ['Confronto tra mercati', 'è tra i {k} mercati scelti che vanno peggio da {n} giorni', { k: num(3, 1, 20), n: giorni(20) }, (K, m, h, p) => K.posto(m, p.n, h, false) <= p.k],
    tonobuono: ['Social e notizie', 'il tono dei social è sopra {x} (0 = normale, 1 = molto meglio)', { x: z(.5) }, (K, m, h, p) => K.social('tono', m, h) > p.x],
    tonocattivo: ['Social e notizie', 'il tono dei social è sotto {x} (0 = normale, −1 = molto peggio)', { x: z(-.5) }, (K, m, h, p) => K.social('tono', m, h) < p.x],
    follatanta: ['Social e notizie', 'se ne parla molto: quantità sopra {x} (0 = normale)', { x: z(1) }, (K, m, h, p) => K.social('folla', m, h) > p.x],
    follapoca: ['Social e notizie', 'se ne parla poco: quantità sotto {x} (0 = normale)', { x: z(0) }, (K, m, h, p) => K.social('folla', m, h) < p.x],
    notiziebuone: ['Social e notizie', 'il tono delle notizie è sopra {x} (0 = normale)', { x: z(.5) }, (K, m, h, p) => K.glob('notizie.tono', h) > p.x],
    notiziecattive: ['Social e notizie', 'il tono delle notizie è sotto {x} (0 = normale)', { x: z(-.5) }, (K, m, h, p) => K.glob('notizie.tono', h) < p.x],
    notizietante: ['Social e notizie', 'ci sono molte notizie: quantità sopra {x} (0 = normale)', { x: z(1) }, (K, m, h, p) => K.glob('notizie.quante', h) > p.x],
    giorno: ['Calendario', 'oggi è {g}', { g: scelta('feriale', { feriale: 'un giorno tra lunedì e venerdì', festivo: 'sabato o domenica', lunedi: 'lunedì', venerdi: 'venerdì', inizio: 'uno dei primi 5 giorni del mese', fine: 'uno degli ultimi 5 giorni del mese' }) }, (K, m, h, p) => { const d = new Date(K.da + h * H), w = d.getUTCDay(), g = d.getUTCDate(); return { feriale: w > 0 && w < 6, festivo: w === 0 || w === 6, lunedi: w === 1, venerdi: w === 5, inizio: g <= 5, fine: new Date(+d + 5 * G).getUTCMonth() !== d.getUTCMonth() }[p.g]; }],
  };
  const CRIPTO = ['BTC', 'ETH', 'SOL', 'XRP', 'ADA', 'LTC', 'LINK', 'DOGE', 'ZEC', 'NEAR'], AZIONI = ['NVDA', 'AAPL', 'GOOGL', 'AMZN', 'META', 'TSLA', 'MSTR', 'SPY', 'QQQ', 'GLD'];
  const LATO = { attivo: true, modo: 0, cond: [], modoEsci: 1, esci: [], guadagno: null, perdita: 10, insegue: null, dopo: 0, giorni: null, finite: false };
  const VUOTO = { nome: 'Bot nuovo', nota: '', mercati: CRIPTO, ogni: 24, soldi: 500, su: LATO, giu: { ...LATO, attivo: false }, tipoImporto: 'quota', importo: 20, posizioni: 5, ordine: 'forti', leva: 1, levaGiu: 1, aggiunte: 0, aggiungiOgni: 5, aggiungiVerso: 'sale', metaA: null, metaParte: 50, premio: 0, punizione: 0, pausaPerdita: 0, serie: 0, serieGiorni: 7, fermaCalo: null, fermaGiorni: 0, fineMese: false, costi: 1 };
  // Limiti di ogni numero: [minimo, massimo]. null = si può lasciare vuoto (spento).
  const LIMITI = { soldi: [50, 1e6], importo: [.1, 1e6], posizioni: [1, 20], leva: [1, 10], levaGiu: [1, 10], aggiunte: [0, 10], aggiungiOgni: [.5, 90], metaA: [.5, 1000, null], metaParte: [5, 95], premio: [0, 200], punizione: [0, 90], pausaPerdita: [0, 90], serie: [0, 20], serieGiorni: [1, 90], fermaCalo: [1, 95, null], fermaGiorni: [0, 365], costi: [0, 5] }, LIMITI_LATO = { modo: [0, 12], modoEsci: [0, 12], guadagno: [.5, 1000, null], perdita: [.5, 95, null], insegue: [.5, 95, null], dopo: [0, 500], giorni: [1, 365, null] };
  const fra = (x, [a, b, vuoto], def) => { if (vuoto === null && (x === null || x === '' || x === undefined)) return null; x = Number(x); return Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : def; };
  // Qualunque cosa arrivi (file, server, pagina) diventa un bot valido, con soli campi conosciuti.
  function pulisci(b) {
    b = b && typeof b === 'object' ? b : {}; const testo = (x, n, d) => (typeof x === 'string' ? x : d).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) || d, uno = (x, l, d) => l.includes(x) ? x : d, r = { nome: testo(b.nome, 60, VUOTO.nome), nota: testo(b.nota, 400, '') };
    const l = Array.isArray(b.mercati) ? b.mercati : VUOTO.mercati; r.mercati = [...CRIPTO, ...AZIONI].filter(x => l.includes(x)); r.ogni = uno(Number(b.ogni), [1, 4, 24], 24);
    for (const [k, lim] of Object.entries(LIMITI)) r[k] = fra(b[k] === undefined ? VUOTO[k] : b[k], lim, VUOTO[k]); for (const k of ['posizioni', 'aggiunte', 'serie']) r[k] = Math.round(r[k]);
    r.tipoImporto = uno(b.tipoImporto, ['quota', 'euro', 'rischio'], 'quota'); r.ordine = uno(b.ordine, ['forti', 'deboli', 'calmi', 'elenco'], 'forti'); r.aggiungiVerso = uno(b.aggiungiVerso, ['sale', 'scende'], 'sale'); r.fineMese = b.fineMese === true;
    const lista = v => (Array.isArray(v) ? v : []).filter(c => c && Object.hasOwn(COND, c.id)).slice(0, 12).map(c => { const o = { id: c.id }; for (const [k, f] of Object.entries(COND[c.id][2])) o[k] = f.voci ? (Object.hasOwn(f.voci, c[k]) ? c[k] : f.def) : fra(c[k] === undefined ? f.def : c[k], [f.min, f.max], f.def); return o; });
    for (const lato of ['su', 'giu']) { const x = b[lato] && typeof b[lato] === 'object' ? b[lato] : VUOTO[lato], o = r[lato] = { attivo: x.attivo === undefined ? VUOTO[lato].attivo : x.attivo === true, cond: lista(x.cond), esci: lista(x.esci), finite: x.finite === true }; for (const [k, lim] of Object.entries(LIMITI_LATO)) o[k] = fra(x[k] === undefined ? LATO[k] : x[k], lim, LATO[k]); o.modo = Math.round(o.modo); o.modoEsci = Math.round(o.modoEsci); }
    return r;
  }
  const it = x => typeof x === 'number' ? String(+x.toFixed(4)).replace('.', ',').replace('-', '−') : x, frase = c => COND[c.id][1].replace(/\{(\w+)\}/g, (_, k) => { const f = COND[c.id][2][k]; return f.voci ? f.voci[c[k]] : it(c[k]); });

  // ---------- dati ----------
  function leggi(buf) { // ArrayBuffer già decompresso
    const n = new DataView(buf).getUint32(0, true), T = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); if (T.anni.some(y => y > 2023)) throw new Error('Il file dei dati contiene anni chiusi.'); let p = 4 + n; const s = {};
    for (const [nome, tipo, l] of T.serie) { s[nome] = tipo === 'f32' ? new Float32Array(buf, p, l) : new Int16Array(buf, p, l); p += Math.ceil(s[nome].byteLength / 4) * 4; } return prepara(T, s);
  }
  function prepara(T, s) {
    const D = { da: T.da, ore: T.ore, anni: T.anni, m: {}, glob: s, apre: s['borsa.apre'] || new Float32Array(0) }, N = T.ore, ap = D.apre;
    const giornoBorsa = new Int32Array(N + 1).fill(-1), noto = new Int32Array(N + 1).fill(-1), chiude = new Int32Array(N + 1).fill(-1); for (let d = 0; d < ap.length; d++) { giornoBorsa[ap[d]] = d; chiude[ap[d] + 6] = d; for (let h = ap[d] + 7; h <= (d + 1 < ap.length ? ap[d + 1] + 6 : N); h++) noto[h] = d; }
    for (const m of T.mercati) { const q = k => s[m.id + '.' + k], x = { ...m, per: m.tipo === 'cripto' ? 24 : 1, comm: COMM[m.tipo], scivolo: m.scarto + SCIVOLO, o: q('o'), v: Float32Array.from(q('v')) }, c = x.c = Float32Array.from(q('c')), hh = x.h = Float32Array.from(q('h')), ll = x.l = Float32Array.from(q('l'));
      for (let i = 1; i < c.length; i++) if (!(c[i] > 0) && c[i - 1] > 0) { c[i] = hh[i] = ll[i] = c[i - 1]; x.v[i] = 0; } x.primo = c.findIndex(v => v > 0);
      if (m.tipo === 'cripto') { x.apre = x.chiude = null; x.noto = h => h - 1; x.barra = h => x.o[h] > 0 ? h : -1; x.fine = h => x.o[h] > 0 ? h : -1; } else { x.noto = h => noto[h]; x.barra = h => giornoBorsa[h]; x.fine = h => chiude[h]; }
      const pr = x.poi = new Float32Array(N + 1); let u = c[c.length - 1]; pr[N] = u; for (let h = N - 1; h >= 0; h--) { const b = x.barra(h); if (b >= 0) u = x.o[b]; pr[h] = u; } if (m.tipo === 'cripto') for (let h = 0; h < x.primo; h++) pr[h] = NaN; // primo prezzo a cui si può operare da quell'ora in poi
      D.m[m.id] = x; }
    D.memo = new Map(); return D;
  }
  // Indicatori: il valore nella posizione i usa solo le candele da 0 a i.
  const IND = {
    var(x, n) { const c = x.c, r = new Float32Array(c.length).fill(NaN); for (let i = n * x.per; i < r.length; i++) r[i] = c[i] / c[i - n * x.per] - 1; return r; },
    estremo(x, n, alto) { const v = alto ? x.h : x.l, w = n * x.per, r = new Float32Array(v.length).fill(NaN), q = new Int32Array(v.length); let a = 0, b = 0; for (let i = Math.max(0, x.primo); i < v.length; i++) { while (b > a && (alto ? v[q[b - 1]] <= v[i] : v[q[b - 1]] >= v[i])) b--; q[b++] = i; if (q[a] <= i - w) a++; if (i >= x.primo + w - 1) r[i] = v[q[a]]; } return r; },
    supera(x, n) { const e = IND.estremo(x, n, true); return Float32Array.from(x.c, (c, i) => i ? c - e[i - 1] : NaN); }, rompe(x, n) { const e = IND.estremo(x, n, false); return Float32Array.from(x.c, (c, i) => i ? e[i - 1] - c : NaN); },
    dalmax(x, n) { const e = IND.estremo(x, n, true); return Float32Array.from(x.c, (c, i) => c / e[i] - 1); }, dalmin(x, n) { const e = IND.estremo(x, n, false); return Float32Array.from(x.c, (c, i) => c / e[i] - 1); },
    livello(x, n) { const c = x.c, w = n * x.per, r = new Float32Array(c.length).fill(NaN); let s = 0; for (let i = Math.max(0, x.primo); i < r.length; i++) { s += c[i]; if (i >= x.primo + w) s -= c[i - w]; if (i >= x.primo + w - 1) r[i] = s / w; } return r; },
    media(x, n) { const e = IND.livello(x, n); return Float32Array.from(x.c, (c, i) => c / e[i] - 1); },
    rsi(x, n) { const c = x.c, p = x.per, r = new Float32Array(c.length).fill(NaN); for (let i = Math.max(0, x.primo) + n * p; i < r.length; i++) { let su = 0, giu = 0; for (let j = 0; j < n; j++) { const d = c[i - j * p] - c[i - j * p - p]; if (d > 0) su += d; else giu -= d; } r[i] = su + giu ? 100 * su / (su + giu) : 50; } return r; },
    agita(x, n) { const c = x.c, p = x.per, r = new Float32Array(c.length).fill(NaN); for (let i = Math.max(0, x.primo) + n * p; i < r.length; i++) { let s = 0, q = 0; for (let j = 0; j < n; j++) { const d = c[i - j * p] / c[i - j * p - p] - 1; s += d; q += d * d; } r[i] = Math.sqrt(Math.max(0, q / n - (s / n) ** 2)); } return r; },
    volumi(x, n) { const p = x.per, a = new Float64Array(x.v.length + 1); for (let i = 0; i < x.v.length; i++) a[i + 1] = a[i] + (x.v[i] || 0); return Float32Array.from(x.v, (_, i) => i < x.primo + (n + 1) * p ? NaN : (a[i + 1] - a[i + 1 - p]) / Math.max(1e-9, (a[i + 1 - p] - a[i + 1 - p - n * p]) / n)); },
  };
  function contesto(D, mercati) {
    const ind = (m, nome, n) => { const k = m + nome + n; let r = D.memo.get(k); if (!r) { if (D.memo.size > 260) D.memo.clear(); D.memo.set(k, r = IND[nome](D.m[m], n)); } return r; }, larg = new Map(), posti = new Map(), g = (nome, h) => { const x = D.glob[nome]; return !x || x[h] === -32768 ? NaN : x[h] / 100; };
    const v = (m, nome, n, h, livello) => { const i = D.m[m].noto(h); return i < 0 ? NaN : ind(m, livello ? 'livello' : nome, n)[i]; };
    return { da: D.da, v, glob: g, social: (tipo, m, h) => g(`${tipo}.${D.m[m].tipo === 'cripto' ? m : 'cripto'}`, h),
      larghezza(n, h) { const k = n * 1e6 + h; let r = larg.get(k); if (r === undefined) { let s = 0, t = 0; for (const m of mercati) { const x = v(m, 'media', n, h); if (x === x) { t++; s += x > 0; } } larg.set(k, r = t ? s / t : NaN); } return r; },
      posto(m, n, h, su) { const k = (n * 1e6 + h) * (su ? 1 : -1); let r = posti.get(k); if (!r) posti.set(k, r = mercati.map(x => [x, v(x, 'var', n, h)]).filter(x => x[1] === x[1]).sort((a, b) => su ? b[1] - a[1] : a[1] - b[1]).map(x => x[0])); const i = r.indexOf(m); return i < 0 ? NaN : i + 1; } };
  }
  const vale = (l, quante, K, m, h) => { if (!l.length) return false; const serve = quante ? Math.min(quante, l.length) : l.length; let si = 0; for (let i = 0; i < l.length; i++) { if (COND[l[i].id][3](K, m, h, l[i])) si++; if (si >= serve) return true; if (si + l.length - i - 1 < serve) return false; } return false; };

  const medio = v => v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0;
  // Lo stesso voto di allenamento/voto2.js: crescita dei mesi senza il migliore, divisa per gli alti e bassi, con punti tolti ai cali oltre il 25%.
  function voto(mesi, calo) { const m = medio(mesi), sd = Math.sqrt(medio(mesi.map(x => (x - m) ** 2))), senza = (mesi.reduce((s, x) => s + x, 0) - Math.max(...mesi)) / (mesi.length - 1), saldo = (mesi.filter(x => x > .001).length - mesi.filter(x => x < -.001).length) / mesi.length; return senza / Math.max(.5, sd) + .5 * saldo - Math.max(0, calo - 25) / 25; }
  const confini = (D, y) => [Math.round((Date.UTC(y, 0, 1) - D.da) / H), Math.min(D.ore, Math.round((Date.UTC(y + 1, 0, 1) - D.da) / H))];

  function anno(D, b, y, sposta = 0, minimo = MIN) { // sposta: solo per i controlli sul caso, i segnali arrivano da tot giorni più in là nello stesso anno
    if (!D.anni.includes(y)) throw new Error(`Il ${y} è chiuso.`); const [h0, h1] = confini(D, y), Q = h => sposta ? h0 + (h - h0 + sposta * 24) % (h1 - h0) : h, K = contesto(D, b.mercati), pos = new Map(), giri = [], gambe = [], curva = [], mesi = [], motivi = {}, perM = {}, mult = {}, pausa = {}, ult = {};
    let euro = b.soldi, comm = 0, fin = 0, op = 0, liquidate = 0, picco = euro, piccoH = h0, caloDa = h0, caloA = h0, calo = 0, inizioMese = euro, mese = 0, inv = 0, perse = 0, fermoFino = -1, chiudiTutto = false, valore = euro; const ORD = { forti: (m, h) => -K.v(m, 'var', 20, h), deboli: (m, h) => K.v(m, 'var', 20, h), calmi: (m, h) => K.v(m, 'agita', 20, h), elenco: () => 0 }[b.ordine], S = m => D.m[m].scivolo * b.costi, F = m => D.m[m].comm * b.costi;
    const stima = (p, prezzo) => { const x = prezzo * (1 - p.dir * S(p.m)); return p.base + p.dir * p.pezzi * (x - p.entra) - p.fin - F(p.m) * p.pezzi * x; };
    const apri = (m, dir, e, prezzo, h, agg) => { e = Math.min(e, euro); if (!(e >= minimo)) return false; const lev = dir > 0 ? b.leva : b.levaGiu, x = prezzo * (1 + dir * S(m)), N = e * lev, pezzi = N / (1 + F(m)) / x, c = N - N / (1 + F(m)); euro -= e; comm += c; op++; let p = pos.get(m); if (!p) pos.set(m, p = { m, dir, pezzi: 0, base: 0, messi: 0, fin: 0, entra: 0, da: h, agg: 0, lev, ultimo: x, meglio: x, meta: false, gambe: [] });
      p.entra = (p.entra * p.pezzi + x * pezzi) / (p.pezzi + pezzi); p.pezzi += pezzi; p.base += e - c; p.messi += e; p.ultimo = x; if (agg) p.agg++; p.gambe.push({ m, dir, lev, da: h, frac: e / Math.max(valore, 1) }); return true; };
    const chiudi = (p, parte, prezzo, h, motivo, dentro) => { const x = prezzo * (1 - p.dir * S(p.m)), lordo = p.pezzi * x * parte; let v = Math.max(0, stima(p, prezzo) * parte); const messi = p.messi * parte, g = v - messi; euro += v; comm += lordo * F(p.m); op++;
      giri.push({ m: p.m, dir: p.dir, da: p.da, a: h, entra: p.entra, esce: x, pct: g / messi * 100, euro: g, motivo }); const q = motivi[motivo] ||= [0, 0, 0]; q[0]++; q[1] += g > 0; q[2] += g; const z = perM[p.m] ||= [0, 0, 0]; z[0]++; z[1] += g > 0; z[2] += g; for (const k of p.gambe) gambe.push({ ...k, a: h + (dentro ? 1 : 0), frac: k.frac * parte });
      if (parte < 1) { for (const k of ['pezzi', 'base', 'messi', 'fin']) p[k] *= 1 - parte; for (const k of p.gambe) k.frac *= 1 - parte; return; }
      pos.delete(p.m); mult[p.m] = Math.min(3, Math.max(.2, (mult[p.m] ?? 1) * (g > 0 ? 1 + b.premio / 100 : 1 - b.punizione / 100))); if (g < 0) { if (b.pausaPerdita) pausa[p.m] = h + b.pausaPerdita * 24; perse++; if (b.serie && perse >= b.serie) { fermoFino = Math.max(fermoFino, h + b.serieGiorni * 24); perse = 0; } } else perse = 0; };
    for (let h = h0; h < h1; h++) {
      const d = new Date(D.da + h * H), M = d.getUTCMonth(); if (M !== mese) { mesi.push((valore / inizioMese - 1) * 100); inizioMese = Math.max(valore, 1e-9); mese = M; }
      const oraCripto = b.ogni === 24 ? h % 24 === 13 : b.ogni === 4 ? h % 4 === 1 : true;
      // 1. All'apertura: stop già superati, uscite decise dalle regole.
      for (const p of [...pos.values()]) { const x = D.m[p.m], i = x.barra(h); if (i < 0) continue; const o = x.o[i], L = p.dir > 0 ? b.su : b.giu; ult[p.m] = o;
        if (chiudiTutto) { chiudi(p, 1, o, h, 'freno del bot'); continue; } const st = stop(p, L); if (st && (o - st[0]) * p.dir <= 0) { chiudi(p, 1, o, h, st[1]); continue; }
        if (b.fineMese && new Date(D.da + p.da * H).getUTCMonth() !== M) { chiudi(p, 1, o, h, 'fine mese'); continue; } if (L.giorni && h - p.da >= L.giorni * 24) { chiudi(p, 1, o, h, 'tempo scaduto'); continue; }
        if (x.tipo === 'cripto' && !oraCripto) continue; if (L.esci.length && vale(L.esci, L.modoEsci, K, p.m, Q(h))) { chiudi(p, 1, o, h, 'regola di uscita'); continue; } if (L.finite && !vale(L.cond, L.modo, K, p.m, Q(h))) { chiudi(p, 1, o, h, 'condizioni finite'); continue; }
        if (p.agg < b.aggiunte && h > p.da && h > fermoFino) { const r = p.dir * (o / p.ultimo - 1) * 100; if (b.aggiungiVerso === 'sale' ? r >= b.aggiungiOgni : r <= -b.aggiungiOgni) apri(p.m, p.dir, misura(p.m, p.dir, h), o, h, true); } }
      if (chiudiTutto && !pos.size) { chiudiTutto = false; picco = valore = euro; piccoH = h; }
      // 2. Nuovi acquisti.
      if (h > fermoFino && !chiudiTutto && pos.size < b.posizioni) { const c = []; for (const m of b.mercati) { if (pos.has(m) || pausa[m] > h) continue; const x = D.m[m]; if (x.tipo === 'cripto' && !oraCripto) continue; const i = x.barra(h); if (i < 0 || i <= x.primo) continue; const dir = b.su.attivo && vale(b.su.cond, b.su.modo, K, m, Q(h)) ? 1 : b.giu.attivo && vale(b.giu.cond, b.giu.modo, K, m, Q(h)) ? -1 : 0; if (dir) { const w = ORD(m, Q(h)); c.push([m, dir, w === w ? w : 1e9, x.o[i]]); } }
        if (c.length) { c.sort((a, z) => a[2] - z[2]); for (const [m, dir, , o] of c) { if (pos.size >= b.posizioni) break; if (apri(m, dir, misura(m, dir, h), o, h)) ult[m] = o; } } }
      // 3. Dentro l'ora (per le azioni, a fine giornata): garanzia finita, perdita, metà guadagno, guadagno. In quest'ordine, il più prudente.
      let dentro = 0; for (const p of [...pos.values()]) { const x = D.m[p.m], i = x.fine(h); if (p.dir < 0 || p.lev > 1) { const c = (p.dir < 0 ? p.pezzi : p.pezzi * (1 - 1 / p.lev)) * ult[p.m] * PRESTITO / 24 * b.costi; p.fin += c; fin += c; }
        if (i >= 0) { const L = p.dir > 0 ? b.su : b.giu, male = p.dir > 0 ? x.l[i] : x.h[i], bene = p.dir > 0 ? x.h[i] : x.l[i], st = stop(p, L); if (st && (x.o[i] - st[0]) * p.dir < 0) st[0] = x.o[i]; // mai a un prezzo migliore di quello di mercato
          if (st && (male - st[0]) * p.dir <= 0 && !((p.dir < 0 || p.lev > 1) && stima(p, st[0]) <= MANTIENE * p.pezzi * st[0])) { chiudi(p, 1, st[0], h, st[1], true); continue; }
          if ((p.dir < 0 || p.lev > 1) && stima(p, male) <= MANTIENE * p.pezzi * male) { liquidate++; chiudi(p, 1, male * (1 - p.dir * PENALE), h, 'garanzia finita', true); continue; }
          if (b.metaA && !p.meta && (bene / (p.entra * (1 + p.dir * b.metaA / 100)) - 1) * p.dir > 0) { p.meta = true; chiudi(p, b.metaParte / 100, p.entra * (1 + p.dir * b.metaA / 100), h, 'incassa una parte', true); }
          if (L.guadagno) { const t = p.entra * (1 + p.dir * L.guadagno / 100); if (t > 0 && (bene - t) * p.dir > 0) { chiudi(p, 1, t, h, 'guadagno raggiunto', true); continue; } }
          if ((bene - p.meglio) * p.dir > 0) { p.meglio = bene; if (p.dir * (bene / p.entra - 1) * 100 >= L.dopo) p.segue = true; } ult[p.m] = x.c[i]; } dentro += stima(p, ult[p.m]); }
      valore = euro + dentro; if (valore > picco) { picco = valore; piccoH = h; } const cq = 1 - valore / picco; if (cq > calo) { calo = cq; caloDa = piccoH; caloA = h; } inv += valore > 0 ? Math.min(1, dentro / valore) : 0; if (b.fermaCalo && !chiudiTutto && h > fermoFino && cq * 100 >= b.fermaCalo && pos.size) { chiudiTutto = true; fermoFino = b.fermaGiorni ? h + b.fermaGiorni * 24 : h1; } else if (b.fermaCalo && cq * 100 >= b.fermaCalo && !pos.size && h > fermoFino) { fermoFino = b.fermaGiorni ? h + b.fermaGiorni * 24 : h1; picco = valore; piccoH = h; }
      if ((h - h0) % 24 === 23) curva.push(valore / b.soldi);
    }
    for (const p of [...pos.values()]) chiudi(p, 1, ult[p.m], h1, 'fine anno'); mesi.push((euro / inizioMese - 1) * 100); curva[curva.length - 1] = euro / b.soldi; caloPieno();
    function caloPieno() { let mx = 1, su = h0; curva.forEach((x, i) => { const h = Math.min(h1 - 1, h0 + i * 24 + 23); if (x > mx) { mx = x; su = h; } if (1 - x / mx > calo + 1e-12) { calo = 1 - x / mx; caloDa = su; caloA = h; } }); }
    function stop(p, L) { let s = null; if (L.perdita) s = [p.entra * (1 - p.dir * L.perdita / 100), 'perdita massima']; if (L.insegue && (!L.dopo || p.segue) && p.dir * (p.meglio / p.entra - 1) * 100 >= L.dopo) { const t = p.meglio * (1 - p.dir * L.insegue / 100); if (!s || (t - s[0]) * p.dir > 0) s = [t, 'stop che segue']; } return s; }
    function misura(m, dir, h) { let e; const lev = dir > 0 ? b.leva : b.levaGiu, L = dir > 0 ? b.su : b.giu; if (b.tipoImporto === 'euro') e = b.importo; else if (b.tipoImporto === 'quota') e = valore * Math.min(100, b.importo) / 100; else { const dist = L.perdita ? L.perdita / 100 : 2 * (K.v(m, 'agita', 20, Q(h)) || .05); e = valore * b.importo / 100 / (dist * lev); } return Math.min(e * (mult[m] ?? 1), valore); }
    const n = giri.length; return { anno: y, totale: (euro / b.soldi - 1) * 100, finale: euro, mesi, media: medio(mesi), voto: voto(mesi, calo * 100), calo: calo * 100, caloDa, caloA, operazioni: op, giri, n, vinti: giri.filter(g => g.euro > 0).length, ribassi: giri.filter(g => g.dir < 0).length, commissioni: comm, prestito: fin, liquidate, investito: inv / (h1 - h0) * 100, curva, motivi, perM, gambe };
  }
  // Compra e tieni: tutti i mercati scelti in parti uguali, dal primo giorno dell'anno all'ultimo.
  function tieni(D, b, y) { const [h0, h1] = confini(D, y), l = b.mercati.map(m => D.m[m]).filter(x => x.poi[h0] > 0 && (x.tipo !== 'cripto' || x.primo < h0)); if (!l.length) return null; const p0 = l.map(x => x.poi[h0]), costo = l.map(x => (1 + x.comm * b.costi) * (1 + x.scivolo * b.costi)), esce = l.map(x => (1 - x.comm * b.costi) * (1 - x.scivolo * b.costi)), curva = [], mesi = []; let inizio = 1, calo = 0, mx = 1, mese = 0, v = 1;
    for (let h = h0 + 23; h < h1; h += 24) { v = medio(l.map((x, i) => { const j = x.noto(h + 1), c = x.c[j]; const parte = x.tipo === 'azione' && h < D.apre[D.apre.findIndex(a => a >= h0)] + 6 ? p0[i] : c; return parte / p0[i] / costo[i] * esce[i]; })); const M = new Date(D.da + h * H).getUTCMonth(); if (M !== mese) { mesi.push((curva[curva.length - 1] / inizio - 1) * 100); inizio = curva[curva.length - 1]; mese = M; } curva.push(v); mx = Math.max(mx, v); calo = Math.max(calo, 1 - v / mx); } mesi.push((v / inizio - 1) * 100); return { totale: (v - 1) * 100, calo: calo * 100, curva, mesi, voto: voto(mesi, calo * 100) }; }
  // Moneta: le stesse mosse, con gli stessi importi e la stessa durata, spostate in altri giorni dello stesso anno (tutti gli spostamenti da 15 giorni in su).
  function moneta(D, b, y, gambe) {
    const [h0, h1] = confini(D, y), L = h1 - h0, gg = L / 24, lista = gambe.slice().sort((a, z) => a.a - z.a).map(g => ({ ...g, x: D.m[g.m], costo: 2 * (D.m[g.m].comm + D.m[g.m].scivolo) * b.costi * g.lev, prestito: PRESTITO / 24 * b.costi * (g.dir < 0 ? g.lev : g.lev - 1) }));
    const rende = (g, a, z) => { const p = g.x.poi[a], q = z >= h1 ? g.x.c[g.x.noto(h1)] : g.x.poi[z]; return p > 0 && q > 0 ? g.lev * g.dir * (q / p - 1) : 0; };
    const corri = k => { let v = 1; for (const g of lista) { const da = h0 + (g.da - h0 + k * 24) % L, dura = g.a - g.da, a = da + dura; let r = a <= h1 ? rende(g, da, a) : (1 + rende(g, da, h1)) * (1 + rende(g, h0, a - L)) - 1; r = Math.max(-1, r - g.costo - g.prestito * dura); v *= Math.max(0, 1 + g.frac * r); } return (v - 1) * 100; };
    const vero = corri(0); let s = 0, n = 0, meglio = 0; for (let k = 15; k <= gg - 15; k++) { const x = corri(k); s += x; n++; if (x >= vero - 1e-9) meglio++; } return { media: s / n, p: (1 + meglio) / (n + 1), n };
  }
  // L'obiettivo: almeno +15% in un anno partendo da 300 €. I mesi da +5% sono solo un dato da guardare.
  const META = { anno: 15, mese: 5, soldi: 300, minimo: 10 };
  function obiettivo(l) { const mesi = l.flatMap(x => x.mesi); return { media: medio(mesi), peggiore: Math.min(...mesi), su: mesi.filter(x => x > .001).length, mesi: mesi.length, anni: l.length, bene: l.filter(x => x.totale >= META.anno).length, forti: mesi.filter(x => x >= META.mese).length }; }
  function prova(D, bot, { anni = D.anni, caso = true, soldi = null, minimo = MIN } = {}) { const b = pulisci(soldi ? { ...bot, soldi } : bot), r = {}; if (!b.mercati.length) throw new Error('Scegli almeno un mercato.'); if (!(b.su.attivo && b.su.cond.length) && !(b.giu.attivo && b.giu.cond.length)) throw new Error('Aggiungi almeno una condizione per comprare.'); for (const y of anni) { const x = anno(D, b, y, 0, minimo); x.tieni = tieni(D, b, y); x.moneta = caso && x.n >= 10 ? moneta(D, b, y, x.gambe) : null; delete x.gambe; r[y] = x; } return r; }
  const API = { META, obiettivo, COND, VUOTO, LATO, CRIPTO, AZIONI, LIMITI, LIMITI_LATO, pulisci, frase, leggi, prepara, anno, tieni, moneta, prova, voto, confini, H };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else fuori.LAB = API;
})(typeof self !== 'undefined' ? self : this);
