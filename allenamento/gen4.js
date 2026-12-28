'use strict';
// Generazione 4: ha imparato dal 2020, dal 2021 e dal 2022, niente altro. Parte dalla generazione 3 e cambia poche cose per bot.
// Lezione comune: nel 2022 la settimana di Bitcoin non bastava. Le salite dentro una discesa lunga duravano pochi giorni. Adesso quasi tutti guardano il mese.
// Ogni modifica è rimasta solo se migliora il voto in tutti e tre gli anni già visti. Scartate quelle che "miglioravano" soltanto smettendo di comprare.
// Ogni bot corre anche in versione "compra solo se il tono della gente è buono" (gente-bot.js): è un confronto, non la regola principale.
const { crea } = require('./bot'), g3 = require('./gen3');
const vecchio = id => g3.BOT.find(b => b.id === id), mese = 720;
const evolvi = (id, nuovi, voci = {}) => { const { decidi, scheda, aPezzi, par, testi, ...b } = vecchio(id); return crea({ ...b, par: { ...par, ...nuovi }, testi: p => ({ ...testi(p), ...voci }), ...(aPezzi && { decidi }) }); };
const lunga = 'In una discesa lunga resta fuori, anche quando il prezzo rimbalza per qualche giorno.';

const BOT = [
  evolvi('tendenza', { fondo: mese, guida: mese }, { discesa: lunga }),
  evolvi('medie-lente', { fondo: mese }, { discesa: lunga }),
  evolvi('rottura', { guida: 336 }, { discesa: 'Resta fuori se Bitcoin è sotto la sua media di due settimane.' }),
  evolvi('molla', { finestra: 120, guida: 336 }, { discesa: 'Non compra: serve uno scatto in alto, con Bitcoin sopra la sua media di due settimane.' }),
  evolvi('scatto', { chiusura: .875 }, { strappi: 'È la sua situazione, ma solo se lo strappo chiude quasi al massimo dell’ora: vuol dire che chi compra non si è ancora fermato.' }),
  evolvi('volume', { guida: 336 }, { discesa: 'Resta fuori se Bitcoin è sotto la sua media di due settimane.' }),
  evolvi('rimbalzo', { calmo: .007 }),
  evolvi('divergenza', { guida: mese }, { discesa: 'In una discesa lunga resta fuori. Compra solo un calo breve che rallenta, con il prezzo e Bitcoin ancora sopra la media di un mese.' }),
  evolvi('elastico', { crollo: .08 }, { strappi: 'Compra dopo uno strappo in basso, alla prima ora di ripresa, ma non se in un giorno il prezzo ha perso più dell’8%. Bitcoin deve essere sopra la sua media di un mese.' }),
  evolvi('orologio', { guida: 1152 }, { discesa: 'Resta fuori se Bitcoin è sotto la sua media di 48 giorni.' }),
  evolvi('consiglio', { fondo: mese }, { discesa: lunga }),
  evolvi('titoli', { fondo: mese, guida: mese }, { discesa: 'Non compra, neppure con notizie buone: prezzo e Bitcoin devono essere sopra la media di un mese.' }),
  evolvi('allievo', { quota: .3 }),
  evolvi('contrario', { q1: .24, q2: .18, q3: .12 }, { discesa: 'L’indice scende: compra di più, ma al massimo il 24% dei soldi, così regge anche un calo molto grande.' }),
  evolvi('griglia', { guadagno: .06, passo: .08 }),
  evolvi('goccia', { quota: .28 }, { discesa: 'Compra e tiene lo stesso. Con quasi tre quarti dei soldi in euro regge un calo di circa il 35% prima di chiudere.' }),
  ...['moneta', 'voce', 'folla', 'controcorrente'].map(vecchio),
];
const attese = { ...g3.attese };
// I numeri vengono dal 2022 della generazione 3 (passo-3.json). Il controllo delle modifiche è stato fatto su 2020, 2021 e 2022: anni già visti.
const cambi = {
  tendenza: { imparato: 'Mese medio −2,7%. Proprio i giri nati in una settimana di salita perdevano di più, in media il 4%.', cambiato: 'Compra solo se il prezzo e Bitcoin sono sopra la loro media di un mese, non più di una settimana.', perche: 'Una settimana buona dentro una discesa lunga inganna. Con il mese i giri del 2022 quasi si dimezzano e il voto migliora in tutti e tre gli anni.', prova: 'Se il filtro lungo salva dalle discese senza far perdere l’inizio delle salite.' },
  'medie-lente': { imparato: 'Mese medio −2,9%. 189 giri su 253 si sono chiusi sul segnale di uscita, in media a −4,9%.', cambiato: 'Compra solo se il prezzo è sopra la sua media di un mese.', perche: 'È una delle poche modifiche che alza sia il voto sia il guadagno in tutti e tre gli anni.', prova: 'Se resta la più redditizia negli anni buoni perdendo meno in quelli cattivi.' },
  rottura: { imparato: 'I nuovi massimi in mercati già saliti perdevano in media il 3%: erano le ultime fiammate.', cambiato: 'Guarda Bitcoin su due settimane invece che su una.', perche: 'Voto e guadagno migliorano in tutti e tre gli anni. Con un mese il guadagno scendeva negli anni buoni.', prova: 'Se due settimane bastano a riconoscere i massimi falsi.' },
  molla: { imparato: 'Mese medio −1,4%: 120 giri su 139 chiusi sul segnale, in media a −2,8%, dopo meno di due giorni.', cambiato: 'Finestra da 72 a 120 ore. Guarda Bitcoin su due settimane.', perche: 'Più tempo per crescere e meno falsi scatti: voto e guadagno migliorano in tutti e tre gli anni.', prova: 'Se cinque giorni sono la misura giusta della calma.' },
  scatto: { imparato: 'Quasi in pari (−0,2% al mese) perché compra poco. 23 giri su 58 sono finiti sulla protezione, a −9,3%.', cambiato: 'L’ora dello strappo deve chiudere almeno all’87,5% della sua altezza, prima era il 70%.', perche: 'Uno strappo che arretra subito è più debole. Il miglioramento è piccolo ma presente in tutti e tre gli anni.', prova: 'Se la forza della chiusura distingue gli strappi buoni.' },
  volume: { imparato: 'Mese medio −0,75%. I giri nati in una settimana di salita perdevano il 2,3%.', cambiato: 'Guarda Bitcoin su due settimane invece che su una.', perche: 'Il voto migliora in tutti e tre gli anni; il guadagno cambia poco nel 2020 e nel 2021.', prova: 'Se gli scambi eccezionali valgono solo dentro una salita più matura.' },
  rimbalzo: { imparato: 'Mese medio −0,6%, 3 mesi su 12 in guadagno. L’idea riscritta non ha battuto il caso.', cambiato: 'Compra meno quando il prezzo oscilla molto: soglia dall’1 allo 0,7% all’ora.', perche: 'Non ho trovato una regola di ingresso migliore. Riduco il rischio: nel 2020 e nel 2021 guadagna un po’ meno.', prova: 'Se l’idea merita di restare. Se perde ancora va tolta.' },
  divergenza: { imparato: 'Solo 28 giri, e 18 sono finiti sulla protezione a −9,2%.', cambiato: 'Compra solo se anche Bitcoin è sopra la sua media di un mese.', perche: 'Un calo che rallenta vale poco se scende tutto il mercato. Migliora in tutti e tre gli anni, nel 2021 di pochissimo.', prova: 'Se con così pochi giri si può ancora giudicare.' },
  elastico: { imparato: 'Mese medio −0,6%: 21 giri su 65 sono finiti sulla protezione a −9,6%.', cambiato: 'Non compra se in un giorno il prezzo ha perso più dell’8%.', perche: 'I crolli veri continuano. Il guadagno quasi non cambia, il voto migliora in tutti e tre gli anni.', prova: 'Se separare i cali normali dai crolli basta a coprire i costi.' },
  orologio: { imparato: 'Mese medio −1%: 16 giri chiusi dalla protezione, in media a −12%.', cambiato: 'Guarda Bitcoin su 48 giorni invece che su 7.', perche: 'Il voto migliora in tutti e tre gli anni. È una prova debole: con 30 giorni peggiorava nel 2020 e nel 2021.', prova: 'Se il filtro lungo è utile davvero o se è stato un caso.' },
  consiglio: { imparato: 'Mese medio −2,9% con 448 giri: comprava anche in discesa, dove perdeva il 3,4% a giro.', cambiato: 'Compra solo se il prezzo è sopra la sua media di un mese.', perche: 'Nel 2022 i giri quasi si dimezzano. Voto e guadagno migliorano in tutti e tre gli anni.', prova: 'Se il voto di più segnali serve ancora, una volta tolte le discese.' },
  titoli: { imparato: 'L’unico bot in pari nel 2022. Fuori dalle salite però i suoi giri perdevano: −2,2% con il mercato fermo.', cambiato: 'Compra solo se il prezzo e Bitcoin sono sopra la loro media di un mese.', perche: 'Una notizia buona conta di più in un mercato che sale. Voto e guadagno migliorano in tutti e tre gli anni.', prova: 'Se le notizie aggiungono qualcosa. I giri sono pochi, quindi il giudizio sarà incerto.' },
  allievo: { imparato: 'Ha perso tutti i 16 giri, quasi tutti in agosto: ha creduto a un legame nato per caso.', cambiato: 'Investe il 30% dei soldi invece del 50%.', perche: 'Con una soglia più severa non comprava mai, e un bot che non compra non si può giudicare. Riduco solo il danno.', prova: 'Se esiste almeno un anno in cui il suo segnale regge.' },
  contrario: { imparato: 'Mese medio −2,3%: 24 prove su 120 chiuse in perdita, quando la paura è durata mesi.', cambiato: 'Quote da 30, 20 e 15% a 24, 18 e 12%.', perche: 'Il voto migliora in tutti e tre gli anni. Nel 2020 guadagna un po’ meno.', prova: 'Se comprare nella paura rende qualcosa quando il mercato riparte.' },
  griglia: { imparato: '506 giri vinti su 625, ma quelli rimasti a fine mese perdevano l’11,6%.', cambiato: 'Gradini dal 6 all’8% e guadagno dal 4 al 6% per parte.', perche: 'Compra più in basso e incassa di più per volta. Voto e guadagno migliorano in tutti e tre gli anni.', prova: 'Se gradini così larghi trovano ancora abbastanza occasioni.' },
  goccia: { imparato: 'Mese medio −3,8%, il peggiore: segue il mercato e 44 prove su 120 si sono chiuse in perdita.', cambiato: 'Investe il 28% dei soldi invece del 35%.', perche: 'È solo un rischio più piccolo: guadagna meno negli anni buoni e perde meno in quelli cattivi.', prova: 'Niente di nuovo: serve come confronto per chi sceglie il momento.' },
};
module.exports = { gen: 4, attese, cambi, BOT,
  nota: 'Il 2022 è stato il primo anno di discesa: comprare e tenere ha perso il 76%. La generazione 3 ha perso in media l’1,5% al mese, meno delle precedenti, ma nessun bot è cresciuto battendo la fortuna. La generazione 4 guarda la tendenza più lunga prima di comprare e investe meno dove l’idea non ha ancora dato prove. Le modifiche migliorano il voto in tutti e tre gli anni già visti: è un controllo, non una promessa. Il tono dei social non è nella regola principale, perché nel 2022 non ha aiutato più del caso; ogni bot corre anche con quel filtro, per confronto.' };
