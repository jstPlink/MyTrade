'use strict';
// "Analista": ogni 2 ore scrive un messaggio sull'umore del mercato, con regole fisse sui dati che l'app legge davvero
// (Fear & Greed, titoli, prezzo Kraken, conteggi dei social). Non è un agente che ragiona e non legge X né Reddit.
// I messaggi sono spunti da valutare, non consigli: non lancia né ferma nessun bot.
const fs = require('fs');
const path = require('path');

const L = require('./lezioni');
const DUE_ORE = 2 * 3600_000;
const etichetta = v => v <= 25 ? 'paura estrema' : v <= 45 ? 'paura' : v < 55 ? 'neutrale' : v < 75 ? 'avidità' : 'euforia';
const pct = (x, k = 1) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(k).replace('.', ',') + '%';

const NOMI_SEGNALI = { 'social-tono': 'Il tono dei social', 'social-volume': 'Il numero di post', 'notizie-tono': 'Il tono delle notizie', 'notizie-volume': 'Il numero di notizie' };

// d: { prezzo, var24hPct, fng: [[t, v]...], analisi, titoli: {ultime24h, mediaPunteggio24h, totaleRaccolti}, prove: n. bot in corso }
function scrivi(d) {
  const righe = [], spunti = [];
  if (d.prezzo) righe.push(`Bitcoin vale ${Math.round(d.prezzo).toLocaleString('it-IT')} €${d.var24hPct === null ? '' : ` (${pct(d.var24hPct)} in 24 ore)`}.`);
  const f = d.fng, ora = f && f.length ? f[f.length - 1][1] : null;
  if (ora !== null) {
    const prima = f.length > 7 ? f[f.length - 8][1] : null;
    righe.push(`L’indice paura/avidità è ${ora} su 100 (${etichetta(ora)})${prima === null ? '' : `, una settimana fa era ${prima}`}.`);
    const r7 = d.analisi && d.analisi.righe.find(x => x.giorni === 7);
    if (ora <= 25) spunti.push('C’è paura estrema. Nel passato questo a volte ha preceduto un rimbalzo, ma' + (r7 && r7.dopoPaura.n ? ` sui dati dell’app (${r7.dopoPaura.n} giorni simili, media ${pct(r7.dopoPaura.mediaPct)} in 7 giorni) è un segnale debole` : ' i dati sono pochi') + ': da sola non basta per comprare.');
    else if (ora >= 75) spunti.push('C’è euforia. Di solito i bot che comprano per inseguire la salita rischiano di entrare tardi: vale la pena guardare il calo massimo di Tendenza.');
    else spunti.push('L’umore è nella zona di mezzo: non c’è un segnale forte dall’indice.');
    if (prima !== null && Math.abs(ora - prima) >= 15) spunti.push(`L’indice si è mosso di ${Math.abs(ora - prima)} punti in una settimana: l’umore cambia in fretta, un’altra ragione per non decidere su un solo giorno.`);
  } else righe.push('Non riesco ancora a leggere l’indice paura/avidità.');
  const t = d.titoli;
  if (t && t.ultime24h) {
    const m = t.mediaPunteggio24h, tono = m > 0.1 ? 'positivo' : m < -0.1 ? 'negativo' : 'neutro';
    righe.push(`Nelle ultime 24 ore ci sono ${t.ultime24h} titoli di notizie, di tono ${tono}.`);
    if (t.totaleRaccolti < 200) spunti.push(`I titoli raccolti sono ${t.totaleRaccolti}: troppo pochi per dire se anticipano il prezzo. Per ora sono solo contesto.`);
  } else righe.push('Nelle ultime 24 ore non ho titoli nuovi da leggere.');
  if (d.var24hPct !== null && Math.abs(d.var24hPct) >= 4) spunti.push(`Il prezzo si è mosso del ${pct(d.var24hPct)} in un giorno: mercato nervoso, le commissioni (circa 1,64% per giro sulle cripto) pesano di più se il bot opera spesso.`);
  if (d.prove) spunti.push(`Hai ${d.prove} ${d.prove === 1 ? 'prova' : 'prove'} in corso: lascia finire prima di cambiare idea, e confronta sempre il risultato con “compra e tieni”.`);
  else spunti.push('Non hai prove in corso: se vuoi confrontare più bot, lanciali insieme così vedono lo stesso mercato.');
  const so = d.social;
  if (so) {
    const g = so.social;
    if (g.pronto) righe.push(`Sui social letti ci sono ${g.n24} post in 24 ore, di tono ${g.tono3 > .08 ? 'positivo' : g.tono3 < -.08 ? 'negativo' : 'neutro'} nelle ultime 3 ore${g.x24 ? `; ${g.x24} citano X/Twitter` : ''}.`);
    else righe.push(g.motivo);
    if (g.pronto && g.z >= 2) spunti.push(`Sui social si parla molto più del solito (${g.n} post nell’ultima ora letta contro ${String(g.normale).replace('.', ',')} di media): spesso succede insieme a un movimento del prezzo, non prima.`);
    const forti = Object.entries(so.correlazioni).flatMap(([k, l]) => l.filter(x => x.oltreIlCaso && x.ritardo > 0).map(x => ({ k, ...x }))).sort((a, b) => Math.abs(b.r) - Math.abs(a.r))[0];
    if (forti) spunti.push(`${NOMI_SEGNALI[forti.k]} si è mosso prima del prezzo di ${forti.ritardo} ${forti.ritardo === 1 ? 'ora' : 'ore'} (legame ${forti.r.toFixed(2).replace('.', ',')} su ${forti.n} ore). Correlazione non è causa: va rivisto con altri dati.`);
  }
  const f2 = d.fasi;
  if (f2 && ora !== null) {
    const c = f2.corrente, s = f2.storia;
    if (c.giorni >= 5 && s.periodiPassati) spunti.push(`La fase di ${c.zona} dura da ${c.giorni} giorni. In passato le fasi uguali sono durate in mediana ${Math.round(s.durataMediana)} giorni (massimo ${s.durataMax}); una già lunga come questa è capitata ${s.giaDurati} ${s.giaDurati === 1 ? 'volta' : 'volte'}: pochi casi per fidarsi.`);
  }
  const kpi = [];
  if (d.prezzo) kpi.push({ e: 'Bitcoin', v: Math.round(d.prezzo).toLocaleString('it-IT') + ' €', s: d.var24hPct === null ? '' : pct(d.var24hPct) + ' in 24 ore', tono: d.var24hPct > 0 ? 'su' : d.var24hPct < 0 ? 'giu' : '' });
  if (ora !== null) kpi.push({ e: 'Paura / avidità', v: String(ora), s: etichetta(ora), tono: ora <= 45 ? 'giu' : ora >= 55 ? 'su' : '' });
  if (t) kpi.push({ e: 'Titoli (24 ore)', v: String(t.ultime24h), s: t.ultime24h ? (t.mediaPunteggio24h > 0.1 ? 'tono positivo' : t.mediaPunteggio24h < -0.1 ? 'tono negativo' : 'tono neutro') : 'nessuno nuovo', tono: t.mediaPunteggio24h > 0.1 ? 'su' : t.mediaPunteggio24h < -0.1 ? 'giu' : '' });
  kpi.push({ e: 'Prove in corso', v: String(d.prove || 0), s: d.prove ? 'bot al lavoro' : 'nessun bot', tono: '' });
  const umore = ora === null ? 'neutro' : ora <= 45 ? 'paura' : ora >= 55 ? 'euforia' : 'neutro';
  const titolo = ora === null ? 'Aggiornamento del mercato' : ora <= 25 ? 'Mercato spaventato' : ora >= 75 ? 'Mercato euforico' : 'Mercato tranquillo';
  return { titolo, umore, kpi, righe, spunti };
}

class Analista {
  constructor({ dati, sentimento, mercato, motore, diario = null, social = null, ora = Date.now }) {
    this.social = social;
    this.diario = diario; this.file = path.join(dati, 'analista.json'); this.sentimento = sentimento; this.mercato = mercato; this.motore = motore; this.ora = ora; this.messaggi = []; this.gruppi = [];
    try { const j = JSON.parse(fs.readFileSync(this.file, 'utf8')); this.messaggi = j.messaggi || []; this.gruppi = j.gruppi || []; } catch { /* prima volta */ }
  }

  salva() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file + '.tmp', JSON.stringify({ messaggi: this.messaggi, gruppi: this.gruppi })); fs.renameSync(this.file + '.tmp', this.file);
  }

  // Quando tutte le prove lanciate insieme sono finite: classifica e lezioni, una volta sola, qui e in diario/lezioni.md.
  tiraLeSomme() {
    const nomi = Object.fromEntries(Object.entries(this.motore.mercati).map(([k, m]) => [k, m.nome || k]));
    for (const g of L.gruppiConclusi(this.motore.brevi())) {
      const k = L.chiaveGruppo(g); if (this.gruppi.includes(k)) continue;
      this.gruppi.push(k);
      const f = this.diario && this.diario.file('lezioni.md');
      if (f && fs.existsSync(f) && fs.readFileSync(f, 'utf8').includes(`## Prove ${k} chiuse`)) { this.salva(); continue; } // già scritte dalla versione precedente
      if (new Set(g.map(p => p.mercato)).size > 1) {
        const s = L.sommeGara(g, nomi), t = this.ora();
        this.messaggi = this.messaggi.concat({ t, tipo: 'somme', titolo: `Le somme su ${g.length} prove`, umore: 'neutro', kpi: s.strategie.slice(0, 4).map((x, i) => ({ e: `${i + 1}ª ${x.nome}`, v: pct(x.media, 2), s: `media su ${x.n} mercati`, tono: x.media > 0 ? 'su' : x.media < 0 ? 'giu' : '' })), righe: s.righe, spunti: s.spunti }).slice(-500);
        this.salva();
        if (this.diario) try { this.diario.accoda('lezioni.md', L.paginaGara(g, s, nomi, t)); } catch (e) { console.error('Lezioni: ' + e.message); }
        continue;
      }
      const s = L.somme(this.motore.vista(this.motore.prove.filter(p => g.some(q => q.id === p.id)))), t = this.ora();
      this.messaggi = this.messaggi.concat({ t, tipo: 'somme', titolo: `Le somme su ${g.length} prove`, umore: 'neutro', kpi: s.ord.slice(0, 4).map((p, i) => ({ e: `${i + 1}ª ${p.nome}`, v: pct(p.guadagnoPct, 2), s: `compra e tieni ${pct(p.fermoPct, 2)}`, tono: p.guadagnoPct > 0 ? 'su' : p.guadagnoPct < 0 ? 'giu' : '' })), righe: s.righe, spunti: s.spunti }).slice(-500);
      this.salva();
      if (this.diario) try { this.diario.accoda('lezioni.md', L.pagina(g, s, t)); } catch (e) { console.error('Lezioni: ' + e.message); }
    }
  }

  controlla() {
    this.tiraLeSomme();
    const giri = this.messaggi.filter(m => m.tipo !== 'somme'), ultimo = giri.length ? giri[giri.length - 1].t : 0;
    if (this.ora() - ultimo < DUE_ORE) return null;
    const s = this.sentimento.vista();
    if (!s.fng.length || !this.mercato.prezzo) return null; // aspetto i dati veri, non scrivo a vuoto
    const c = this.mercato.candele, var24 = c.length >= 96 ? (this.mercato.prezzo.ultimo / c[c.length - 96].chiude - 1) * 100 : null;
    const m = { t: this.ora(), ...scrivi({ prezzo: this.mercato.prezzo.ultimo, var24hPct: var24, fng: s.fng, analisi: s.analisi, titoli: s.titoli, fasi: s.fasi, social: this.social && this.social.vista(), prove: this.motore.prove.filter(p => p.stato === 'in corso' || p.stato === 'in attesa').length }) };
    this.messaggi = this.messaggi.concat(m).slice(-500);
    this.salva();
    if (this.diario) try { this.aggiornaDiario(m, s); } catch (e) { console.error('Diario: ' + e.message); }
    return m;
  }

  // Archivio dei messaggi (mai cancellato) e documento "prossime scelte", riscritto a ogni messaggio.
  aggiornaDiario(m, s) {
    const aperta = p => p.stato === 'in corso' || p.stato === 'in attesa', prove = this.motore.brevi(aperta), tante = prove.length > 40;
    // Con centinaia di prove si scrive la media di ogni strategia, non una riga per prova.
    const medie = tante ? L.perStrategia(prove).map(x => ({ nome: x.nome, mercati: x.n, mediaPct: x.media, controFermo: x.controFermo, controMoneta: x.controMoneta })) : null;
    const bot = tante ? [] : this.motore.vista(this.motore.prove.filter(aperta)).map(p => ({ prova: p.numero, nome: `${p.nome} v${p.versione}`, stato: p.stato, valore: p.valore, budget: p.budget, guadagnoPct: p.guadagnoPct, parti: p.sbloccate, pensiero: p.pensiero }));
    const kpi = k => (m.kpi.find(x => x.e === k) || {}).v;
    const riassunto = `${m.titolo} · Bitcoin ${kpi('Bitcoin') || 'n/d'} · indice ${kpi('Paura / avidità') || 'n/d'} · ${(m.kpi.find(x => x.e.startsWith('Titoli')) || {}).s || ''}`;
    this.diario.aggiungi('messaggi.jsonl', { t: m.t, riassunto, messaggio: m, bot, ...(medie ? { medie } : {}), fasi: s.fasi && s.fasi.corrente, articoli24h: s.titoli.ultime24h });
    const d = t => new Date(t).toLocaleString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const storico = this.diario.letti('messaggi.jsonl'), ultimi = storico.slice(-30).reverse();
    const attesa = prove.filter(p => p.stato === 'in attesa');
    this.diario.scrivi('prossime-scelte.md', `# Prossime scelte

Aggiornato dal messaggio di ${d(m.t)}. Il file si riscrive da solo ogni 2 ore: non modificarlo a mano (le tue note vanno nell'app, scheda Social).
Sono spunti da valutare, non consigli di investimento.

## Da decidere adesso
${attesa.length ? attesa.map(p => `- **Prova ${p.numero}, ${p.nome}:** scaduta con una perdita oltre il limite (${p.guadagnoPct.toFixed(1).replace('.', ',')}% contro un limite del ${p.perditaMaxPct}%). Vendere tutto o dare più tempo?`).join('\n') : '- Nessuna prova in attesa di una tua decisione.'}
${m.spunti.map(x => `- ${x}`).join('\n')}

## Situazione al momento del messaggio
${m.righe.map(x => `- ${x}`).join('\n')}

## Bot al lavoro
${medie ? `- ${prove.length} prove aperte. Media di ogni strategia:\n` + medie.map(x => `- ${x.nome}: ${x.mediaPct.toFixed(2).replace('.', ',')}% su ${x.mercati} mercati`).join('\n') : bot.length ? bot.map(b => `- Prova ${b.prova}, ${b.nome}: ${b.valore.toFixed(2).replace('.', ',')} € su ${b.budget} € (${b.guadagnoPct.toFixed(1).replace('.', ',')}%)${b.parti ? `, parti usate ${b.parti} su 3` : ''}${b.stato === 'in attesa' ? ', **in attesa di decisione**' : ''}. Pensa: ${b.pensiero}`).join('\n') : '- Nessun bot in corso.'}

## Ultimi messaggi (da quello più recente)
${ultimi.map(x => `- ${d(x.t)}: ${x.riassunto}`).join('\n')}

## Dove trovare lo storico completo
Tutto in questa cartella, una riga per voce, mai cancellato:
- \`messaggi.jsonl\`: ogni messaggio delle 2 ore, con lo stato dei bot (${storico.length} finora)
- \`articoli.jsonl\`: articoli letti, con link, tono, spinta e parere automatico
- \`titoli.jsonl\`: titoli di Cointelegraph
- \`note.jsonl\`: link e pareri che scrivi tu nell'app
`);
  }

  vista() { const u = this.messaggi.filter(m => m.tipo !== 'somme').pop(); return { ogniOre: 2, prossimo: (u ? u.t : this.ora()) + DUE_ORE, messaggi: this.messaggi.slice(-50).reverse() }; }
}
module.exports = { Analista, scrivi, NOMI_SEGNALI };
