'use strict';
/*
 * Fechas de presentación de resultados de los próximos 10 días hábiles (calendario de Nasdaq) para el motor de veredictos.
 * Corre de lunes a viernes antes de la evaluación de las 19 h (.github/workflows/resultados.yml) y deja docs/fund/resultados.json.
 * Nasdaq no responde a los pedidos que salen de Google, y UrlFetchApp no tiene límite de espera: por eso no lo pide el servidor.
 *
 * Solo guarda los tickers de los cedears (lista de Comafi, estimados y balances de docs/fund), para que el archivo sea chico.
 * Formato: { fuente, generado, fechas: [días pedidos], fallas: [días sin respuesta], mapa: { TICKER: primera fecha } }; el ticker va
 * con guion antes de la clase (BRK-B), igual que los archivos de balances.
 * Si no respondió ningún día, no se toca el archivo anterior y el paso termina con error (visible en Actions).
 *
 * Uso local: node tools/resultados-nasdaq.js
 */
const fs = require('fs'), path = require('path');
const FUND = path.join(__dirname, '..', 'docs', 'fund'), OUT = path.join(FUND, 'resultados.json');
const DIAS = 10, ESPERA_MAX = 20000;
const espera = ms => new Promise(r => setTimeout(r, ms));
const fechaAR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const sumarDia = f => new Date(Date.parse(f + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
/** Forma única del ticker en docs/fund: la clase con guion, como los archivos de balances (BRK.B y BRK/B → BRK-B). */
const tk = s => String(s || '').toUpperCase().replace(/[/.]/g, '-').trim();

/** Tickers que puede pedir el motor: los de la lista de cedears (id y acción de origen) y los que tienen balances. */
function universo() {
  const U = new Set();
  try {
    const C = JSON.parse(fs.readFileSync(path.join(FUND, 'cedears.json'), 'utf8'));
    for (const L of [C.lista || {}, (C.estimados && C.estimados.lista) || {}]) for (const id in L) { U.add(tk(id)); if (L[id].o) U.add(tk(L[id].o)); }
  } catch (e) { console.error('Sin lista de cedears: ' + e.message); }
  for (const f of fs.readdirSync(FUND)) if (/^[A-Z0-9.\-]+\.json$/.test(f) && f !== 'cedears.json') U.add(tk(f.slice(0, -5)));
  return U;
}

async function dia(f) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch('https://api.nasdaq.com/api/calendar/earnings?date=' + f, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', Accept: 'application/json' },
        signal: AbortSignal.timeout(ESPERA_MAX)
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const J = await r.json();
      if (!J || !J.data) throw new Error('respuesta sin datos');
      return (J.data.rows || []).map(x => tk(x && x.symbol)).filter(Boolean);
    } catch (e) { console.error(f + ' (intento ' + (i + 1) + '): ' + (e.message || e)); await espera(2000 * (i + 1)); }
  }
  return null;
}

(async () => {
  const U = universo(), fechas = [];
  for (let f = fechaAR(); fechas.length < DIAS; f = sumarDia(f)) { const w = new Date(f + 'T12:00:00Z').getUTCDay(); if (w !== 0 && w !== 6) fechas.push(f); }
  const mapa = {}, fallas = [];
  for (const f of fechas) {
    const S = await dia(f);
    if (!S) { fallas.push(f); continue; }
    for (const s of S) if (U.has(s) && !mapa[s]) mapa[s] = f;
    await espera(500);
  }
  if (fallas.length === fechas.length) { console.error('Nasdaq no respondió ningún día: queda el archivo anterior.'); process.exit(1); }
  const orden = {}; Object.keys(mapa).sort().forEach(k => { orden[k] = mapa[k]; });
  // Si no cambió nada, no se reescribe (así el proceso no hace un commit sin novedades).
  try { const P = JSON.parse(fs.readFileSync(OUT, 'utf8')); if (JSON.stringify([P.fechas, P.fallas, P.mapa]) === JSON.stringify([fechas, fallas, orden])) { console.log('Sin cambios'); return; } } catch (e) {}
  fs.writeFileSync(OUT, JSON.stringify({ fuente: 'Nasdaq, calendario de resultados', generado: new Date().toISOString(), fechas, fallas, mapa: orden }) + '\n');
  console.log(`${fechas[0]} a ${fechas[fechas.length - 1]}: ${Object.keys(orden).length} cedears con resultados` + (fallas.length ? `; sin respuesta: ${fallas.join(', ')}` : ''));
})().catch(e => { console.error(e.message || e); process.exit(1); });
