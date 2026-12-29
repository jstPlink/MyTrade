'use strict';
// Il calcolo del Laboratorio, fuori dalla pagina: così la pagina resta fluida e il NAS non lavora.
const v = new URL(self.location).searchParams.get('v'); importScripts('/laboratorio-motore.js?v=' + v); let D = null;
self.onmessage = async e => { const { tipo, id, bot, opzioni } = e.data;
  try {
    if (tipo === 'dati') { const r = await fetch('/api/laboratorio/dati?v=' + v); if (!r.ok) throw new Error(r.status === 404 ? 'mancano' : 'Il file dei dati non arriva (' + r.status + ').'); D = LAB.leggi(await r.arrayBuffer()); return self.postMessage({ id, dati: { anni: D.anni, mercati: Object.values(D.m).map(m => ({ id: m.id, nome: m.nome, tipo: m.tipo })) } }); }
    const t = performance.now(), r = LAB.prova(D, bot, opzioni); self.postMessage({ id, ris: r, ms: performance.now() - t });
  } catch (x) { self.postMessage({ id, errore: x.message }); } };
