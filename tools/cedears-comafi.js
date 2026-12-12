'use strict';
/*
 * Lista oficial de cedears (programas de Banco Comafi, el depositario) para la app: ratio, ticker en el mercado de origen,
 * mercado y nombre. Corre los lunes con los balances de la SEC (.github/workflows/balances-sec.yml) y deja
 * docs/fund/cedears.json. Son datos públicos. Si un ratio cambió desde la corrida anterior, queda en `cambios`.
 *
 * Si la página no responde o cambia de formato, no se toca el archivo anterior y el paso termina con error (visible en Actions).
 *
 * La lista de Comafi no trae todos los cedears (faltan ETF como SPY y programas nuevos). Para los que cotizan en BYMA y no
 * están, `estimados` trae el ratio implícito: dólar CCL × precio en EE. UU. / precio del cedear en pesos, redondeado.
 * La app lo muestra como estimado y pide confirmarlo; no lo usa como dato oficial.
 *
 * `acciones` trae las acciones argentinas de BYMA (sin las especies en dólares), para que la app las reconozca al sumarlas.
 *
 * Uso local: node tools/cedears-comafi.js [archivo.html]   (con un archivo, lo lee en lugar de pedir la página y no estima)
 */
const fs = require('fs'), path = require('path');
const URL_COMAFI = 'https://www.comafi.com.ar/custodiaglobal/Programas-CEDEARs-2483.note.aspx';
const OUT = path.join(__dirname, '..', 'docs', 'fund', 'cedears.json');
/** Mercados de EE. UU.: ahí el ticker de origen sirve para buscar la acción en US$. */
const MERCADOS_EEUU = /^(New York|NYSE|NASDAQ|OTC)/i;
const COLUMNAS = ['programa', 'alcance', 'ratio', 'isin', 'caja', 'id de mercado', 'ticker', 'isin', 'valor', 'pa', 'mercado'];

const texto = s => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/\s+/g, ' ').trim();
const nombre = s => s.toLowerCase().replace(/(^|[\s\-.&(/])([a-záéíóúñ])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Inc|Corp|Co|Ltd|Plc|Sa|Ag|Se|Nv|Adr|Etf|Spdr)\b/g, w => /^(Adr|Etf|Spdr|Sa|Ag|Se|Nv|Plc)$/.test(w) ? w.toUpperCase() : w);
const espera = ms => new Promise(r => setTimeout(r, ms));
const fechaAR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
async function json(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (finanzas-familia)' } });
  if (!r.ok) throw new Error(url.split('/')[2] + ': ' + r.status);
  return r.json();
}

/** Filas de la tabla de programas: {id: {n (nombre), r (ratio), o (ticker en EE. UU.), m (mercado)}}. El país no va: la página lo trae mal codificado. Lanza un error si el formato no es el esperado. */
function leerTabla(html) {
  const tabla = (/<table class="tableCedear">([\s\S]*?)<\/table>/.exec(html) || [])[1];
  if (!tabla) throw new Error('No está la tabla de programas');
  const filas = tabla.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) || [], celdas = f => (f.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/g) || []).map(texto);
  const cab = celdas(filas[0] || '').map(c => c.toLowerCase());
  COLUMNAS.forEach((c, i) => { if (!cab[i] || cab[i].indexOf(c) < 0) throw new Error('Cambió el formato de la tabla (columna ' + (i + 1) + ': "' + (cab[i] || '') + '")'); });
  const out = {};
  for (const f of filas.slice(1)) {
    const c = celdas(f); if (c.length < 11) continue;
    const m = /^(\d+(?:[.,]\d+)?)\s*:\s*(\d+(?:[.,]\d+)?)$/.exec(c[2]), id = c[5].toUpperCase();
    if (!m || !/^[A-Z0-9.]{1,10}$/.test(id)) continue;
    const r = Number(m[1].replace(',', '.')) / Number(m[2].replace(',', '.'));
    const o = c[6].toUpperCase().replace(/ US$/, '').replace('/', '.');
    const eeuu = MERCADOS_EEUU.test(c[10]) && /^[A-Z0-9.-]{1,10}$/.test(o);
    out[id] = { n: nombre(c[0]).replace(/[^ -~áéíóúüñÁÉÍÓÚÜÑ]/g, '').trim(), r: Number(r.toPrecision(6)), o: eeuu ? o : '', m: c[10] };
  }
  if (Object.keys(out).length < 150) throw new Error('La tabla trae solo ' + Object.keys(out).length + ' programas');
  return out;
}

/** Precio de una acción o ETF de EE. UU. en Yahoo (el último). */
async function precioYahoo(t) {
  try {
    const J = await json('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(t.split('.').join('-')) + '?range=5d&interval=1d');
    return Number(J.chart.result[0].meta.regularMarketPrice) || null;
  } catch (e) { return null; }
}
/** Ratio implícito de los cedears de BYMA que no están en la lista oficial: {ccl, estimados: {id: {r, imp, o}}}. */
async function estimados(lista) {
  const [C, U, D] = await Promise.all([json('https://data912.com/live/arg_cedears'), json('https://data912.com/live/usa_stocks'), json('https://dolarapi.com/v1/dolares/contadoconliqui')]);
  const ccl = Number(D.venta), ars = {}, us = {}, out = {};
  if (!(ccl > 0)) throw new Error('sin dólar CCL');
  C.forEach(x => { const t = String(x.symbol || ''); if (/^[A-Z0-9]{1,6}$/.test(t) && Number(x.c) > 0) ars[t] = Number(x.c); });
  U.forEach(x => { if (Number(x.c) > 0) us[String(x.symbol)] = Number(x.c); });
  // Las especies en dólares (terminan en D o C) son el mismo cedear.
  const ids = Object.keys(ars).filter(t => !lista[t] && !(/[DC]$/.test(t) && (ars[t.slice(0, -1)] || lista[t.slice(0, -1)]))).sort();
  for (const id of ids) {
    let p = us[id];
    if (!p) { p = await precioYahoo(id); await espera(150); }
    if (!(p > 0)) continue;
    const imp = ccl * p / ars[id];
    if (!(imp > 0.01 && imp < 1000)) continue;
    const r = imp >= 1 ? Math.round(imp) : 1 / Math.round(1 / imp);
    out[id] = { r: Number(r.toPrecision(6)), imp: Number(imp.toPrecision(4)), o: id };
  }
  return { ccl, estimados: out };
}

/**
 * Acciones argentinas que cotizan en BYMA, sin las especies en dólares: las que terminan en D (GGALD, TGSUD) salvo la que tiene
 * la suya con DD (YPFD, en pesos; YPFDD, en dólares), y las de cable (C) de otra que está (REITC; CARC es una acción).
 */
async function accionesBYMA() {
  const L = (await json('https://data912.com/live/arg_stocks')).map(x => String(x.symbol || '')).filter(t => /^[A-Z0-9]{1,6}$/.test(t)), T = new Set(L);
  const out = L.filter(t => /D$/.test(t) ? T.has(t + 'D') : !(/C$/.test(t) && T.has(t.slice(0, -1)))).sort();
  if (out.length < 20) throw new Error('la lista vino corta (' + out.length + ')');
  return out;
}

async function main() {
  let html;
  if (process.argv[2]) html = fs.readFileSync(process.argv[2], 'latin1');
  else {
    const r = await fetch(URL_COMAFI, { headers: { 'User-Agent': 'Mozilla/5.0 (finanzas-familia; lista de cedears)' } });
    if (!r.ok) throw new Error('Comafi respondió ' + r.status);
    html = new TextDecoder('latin1').decode(await r.arrayBuffer()); // la página mezcla codificaciones: los tickers y ratios son ASCII
  }
  const lista = leerTabla(html), hoy = fechaAR();
  let ant = null; try { ant = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch (e) { /* primera vez */ }
  let E = { ccl: null, estimados: (ant && ant.estimados && ant.estimados.lista) || {} }, fechaE = (ant && ant.estimados && ant.estimados.fecha) || '';
  if (!process.argv[2]) { try { E = await estimados(lista); fechaE = hoy; } catch (e) { console.error('Estimados: ' + e.message); } }
  let acciones = (ant && ant.acciones) || [];
  if (!process.argv[2]) { try { acciones = await accionesBYMA(); } catch (e) { console.error('Acciones: ' + e.message); } }
  const cambios = (ant && ant.cambios) || [];
  if (ant && ant.lista) for (const id in lista) { const a = ant.lista[id]; if (a && a.r !== lista[id].r) cambios.unshift({ id, antes: a.r, ahora: lista[id].r, fecha: hoy }); }
  const igual = ant && JSON.stringify(ant.lista) === JSON.stringify(lista);
  const J = { fuente: 'Banco Comafi, programas CEDEAR', url: URL_COMAFI, revisado: hoy, cambiado: igual ? ant.cambiado : hoy, cambios: cambios.slice(0, 50), lista,
    estimados: { fecha: fechaE, ccl: E.ccl, lista: E.estimados }, acciones };
  fs.writeFileSync(OUT, JSON.stringify(J) + '\n');
  console.log(Object.keys(lista).length + ' programas, ' + Object.keys(E.estimados).length + ' estimados, ' + acciones.length + ' acciones' + (igual ? ', lista sin cambios' : '') +
    (cambios.length && cambios[0].fecha === hoy ? '; ratios cambiados: ' + cambios.filter(x => x.fecha === hoy).map(x => x.id).join(', ') : ''));
}
if (require.main === module) main().catch(e => { console.error('Lista de cedears: ' + e.message); process.exit(1); });
module.exports = { leerTabla };
