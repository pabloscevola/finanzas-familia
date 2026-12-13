'use strict';
/*
 * Lista oficial de cedears (programas de Banco Comafi, el depositario) para la app: ratio, ticker en el mercado de origen,
 * mercado y nombre. Corre los lunes con los balances de la SEC (.github/workflows/balances-sec.yml) y deja
 * docs/fund/cedears.json. Son datos públicos.
 *
 * Si la página de Comafi, data912 (paneles de BYMA y de EE. UU.) o ArgentinaDatos (dólar CCL) no responden o cambian de formato,
 * no se toca el archivo anterior y el paso termina con error (visible en Actions): queda el de la semana pasada.
 *
 * Comprobación semanal del ratio (E3): con el panel en vivo, el ratio implícito es CCL × acción en EE. UU. (data912; si no la tiene,
 * Yahoo) / cedear en pesos. Si
 * difiere más de 10% del oficial, hubo operaciones ese día y redondeado da otro número, el programa queda con `dudoso: true`, el
 * oficial en `rOficial`, el implícito en `imp` y como ratio a usar (`r`) el implícito redondeado (HWM: oficial 1, implícito 52).
 * `dudosos` es la lista de la semana. Un ratio a usar que cambia (por la lista o por la comprobación) queda en `cambios` con la fecha;
 * también el de un estimado (con operaciones esa semana, más de 10% y otro número redondeado), con `estimado: true`. La app y el servidor
 * avisan con eso que falta cargar el cambio de ratio de un cedear de la cartera (etapa 9).
 *
 * La lista de Comafi no trae todos los cedears (faltan ETF como SPY y programas nuevos como ANT). Para todo lo que cotiza en el panel
 * en vivo de BYMA, tiene precio en EE. UU. y no está en la lista, `estimados` trae el ratio implícito, redondeado. La app lo muestra
 * como estimado y pide confirmarlo; no lo usa como dato oficial.
 *
 * Dos programas figuran en la lista con un id distinto del ticker de BYMA (Travelers: TRV, cotiza como TRVV; Xerox: XRX, como XROX):
 * quedan con el ticker de BYMA (ID_BYMA) y el de la lista en `idLista`.
 *
 * `acciones` trae las acciones argentinas de BYMA (sin las especies en dólares), para que la app las reconozca al sumarlas.
 * Las especies salen de la regla de docs/nucleo.js (basesBYMA), la misma de la app, el servidor y los balances de la SEC.
 *
 * Uso local: node tools/cedears-comafi.js [archivo.html] [--salida archivo.json]   (con un archivo, lo lee en lugar de pedir la página)
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const URL_COMAFI = 'https://www.comafi.com.ar/custodiaglobal/Programas-CEDEARs-2483.note.aspx';
const URL_CCL = 'https://api.argentinadatos.com/v1/cotizaciones/dolares/contadoconliqui';
const OUT = path.join(__dirname, '..', 'docs', 'fund', 'cedears.json');
const NUCLEO = (() => { const c = {}; vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'docs', 'nucleo.js'), 'utf8') + '\nthis.NUCLEO = NUCLEO;', c); return c.NUCLEO; })();
/** Mercados de EE. UU.: ahí el ticker de origen sirve para buscar la acción en US$. */
const MERCADOS_EEUU = /^(New York|NYSE|NASDAQ|OTC)/i;
const COLUMNAS = ['programa', 'alcance', 'ratio', 'isin', 'caja', 'id de mercado', 'ticker', 'isin', 'valor', 'pa', 'mercado'];
/** Acciones de EE. UU. que cambiaron de ticker y la lista de Comafi todavía tiene con el viejo: ticker viejo → nuevo, con la fecha. */
const RENOMBRADOS = { GOLD: { o: 'B', fecha: '2025-05-09', nota: 'Barrick cotiza en Nueva York como B' } };
/** Programas que la lista de Comafi trae con un id que no es el ticker con que cotizan en BYMA: id de la lista → ticker de BYMA. */
const ID_BYMA = { TRV: 'TRVV', XRX: 'XROX' };
/** Diferencia entre el ratio oficial y el implícito desde la que el oficial se marca como dudoso. */
const DUDOSO_DIF = 0.10;

const texto = s => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/\s+/g, ' ').trim();
const nombre = s => s.toLowerCase().replace(/(^|[\s\-.&(/])([a-záéíóúñ])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Inc|Corp|Co|Ltd|Plc|Sa|Ag|Se|Nv|Adr|Etf|Spdr)\b/g, w => /^(Adr|Etf|Spdr|Sa|Ag|Se|Nv|Plc)$/.test(w) ? w.toUpperCase() : w);
const espera = ms => new Promise(r => setTimeout(r, ms));
const fechaAR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
async function json(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (finanzas-familia)' }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(url.split('/')[2] + ': ' + r.status);
  return r.json();
}
/** Ratio redondeado al entero más cercano, o a la fracción 1/n si es menor que 1. */
const redondear = imp => { const r = imp >= 1 ? Math.round(imp) : 1 / Math.round(1 / imp); return Number(r.toPrecision(6)); };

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

/**
 * Precios del día: {ccl, ars: {id: precio en pesos}, ops: {id: operaciones}, us: {ticker: US$}, stocks: [tickers de acciones]}.
 * Lanza un error si data912 o ArgentinaDatos no responden o vienen vacíos: así no se pisa el archivo de la semana pasada.
 */
async function precios(pedir) {
  const [C, U, D, A] = await Promise.all([pedir('https://data912.com/live/arg_cedears'), pedir('https://data912.com/live/usa_stocks'), pedir(URL_CCL), pedir('https://data912.com/live/arg_stocks')]);
  if (!Array.isArray(C) || C.length < 100) throw new Error('data912: el panel de cedears vino vacío o corto');
  if (!Array.isArray(U) || U.length < 100) throw new Error('data912: el panel de EE. UU. vino vacío o corto');
  const ultimo = Array.isArray(D) && D.length ? D[D.length - 1] : null, ccl = ultimo ? Number(ultimo.venta) : 0;
  if (!(ccl > 0)) throw new Error('ArgentinaDatos: sin dólar CCL');
  const ars = {}, ops = {}, us = {};
  C.forEach(x => { const t = String(x.symbol || '').toUpperCase(); if (/^[A-Z0-9.]{1,8}$/.test(t) && Number(x.c) > 0) { ars[t] = Number(x.c); ops[t] = Number(x.q_op) || 0; } });
  U.forEach(x => { if (Number(x.c) > 0) us[String(x.symbol).toUpperCase()] = Number(x.c); });
  const stocks = (Array.isArray(A) ? A : []).map(x => String(x.symbol || '')).filter(t => /^[A-Z0-9]{1,6}$/.test(t));
  if (stocks.length < 20) throw new Error('data912: la lista de acciones vino corta (' + stocks.length + ')');
  return { ccl, fechaCcl: ultimo.fecha || '', ars, ops, us, stocks };
}

/** Precio en EE. UU. de Yahoo para los programas con operaciones que data912 no tiene (ADR como AZN, ETF de sector): completa P.us. */
async function completarUS(lista, P, yahoo) {
  if (!yahoo) return 0;
  let n = 0;
  for (const id of Object.keys(lista).sort()) {
    const o = (lista[id].o || '').toUpperCase();
    if (!o || P.us[o] || !(P.ars[id] > 0) || !(P.ops[id] > 0)) continue;
    const p = await yahoo(o); await espera(yahoo === precioYahoo ? 150 : 0);
    if (p > 0) { P.us[o] = p; n++; }
  }
  return n;
}

/**
 * Comprobación del ratio oficial con los precios del día. Cambia `lista` en el lugar: los dudosos quedan con r (a usar), rOficial,
 * imp, dudoso y desde. Un dudoso de la semana pasada con el mismo oficial sigue igual si hoy no se puede comparar (sin operaciones o
 * sin precio) o si el implícito está a menos de 10% del que se usa (para que no salte de 52 a 51). Devuelve los ids dudosos.
 */
function revisarRatios(lista, P, ant, hoy) {
  const A = (ant && ant.lista) || {}, out = [];
  for (const id in lista) {
    const x = lista[id], prev = A[id], previo = prev && prev.dudoso && prev.rOficial === x.r ? prev : null;
    const pus = x.o ? P.us[x.o.toUpperCase()] : 0, pars = P.ars[id], hubo = (P.ops[id] || 0) > 0;
    let imp = pus > 0 && pars > 0 && hubo ? P.ccl * pus / pars : null;
    if (imp != null && !(imp > 0.01 && imp < 1000)) imp = null; // precio raro (BAC trae la especie en dólares)
    let nuevo = null;
    if (imp == null) { if (previo) nuevo = { r: previo.r, imp: previo.imp, desde: previo.desde }; }
    else if (Math.abs(imp / x.r - 1) > DUDOSO_DIF && redondear(imp) !== x.r) {
      nuevo = previo && Math.abs(imp / previo.r - 1) <= DUDOSO_DIF ? { r: previo.r, imp: Number(imp.toPrecision(4)), desde: previo.desde } : { r: redondear(imp), imp: Number(imp.toPrecision(4)), desde: hoy };
    }
    if (nuevo) { Object.assign(x, { rOficial: x.r, r: nuevo.r, imp: nuevo.imp, dudoso: true, desde: nuevo.desde }); out.push(id); }
  }
  return out.sort();
}

/** Ratio implícito de todo lo que cotiza en el panel de BYMA, no está en la lista y tiene precio en EE. UU. (data912 o Yahoo): {id: {r, imp, o}}. */
async function estimar(lista, P, yahoo) {
  const out = {}, ids = NUCLEO.basesBYMA(Object.keys(P.ars), Object.keys(lista)).filter(t => !lista[t]);
  for (const id of ids) {
    const o = RENOMBRADOS[id] ? RENOMBRADOS[id].o : id;
    let p = P.us[o];
    if (!p && yahoo) { p = await yahoo(o); await espera(yahoo === precioYahoo ? 150 : 0); }
    if (!(p > 0)) continue;
    const imp = P.ccl * p / P.ars[id];
    if (!(imp > 0.01 && imp < 1000)) continue;
    out[id] = { r: redondear(imp), imp: Number(imp.toPrecision(4)), o };
  }
  return out;
}

/** Arma docs/fund/cedears.json. o: {html, pedir (json), yahoo, out, hoy}; sin html, pide la página de Comafi. */
async function main(o = {}) {
  const pedir = o.pedir || json, out = o.out || OUT, hoy = o.hoy || fechaAR(), yahoo = o.yahoo === undefined ? precioYahoo : o.yahoo;
  let html = o.html;
  if (html == null) {
    const r = await fetch(URL_COMAFI, { headers: { 'User-Agent': 'Mozilla/5.0 (finanzas-familia; lista de cedears)' }, signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error('Comafi respondió ' + r.status);
    html = new TextDecoder('latin1').decode(await r.arrayBuffer()); // la página mezcla codificaciones: los tickers y ratios son ASCII
  }
  const lista = leerTabla(html);
  for (const id in lista) { const n = RENOMBRADOS[lista[id].o]; if (n) { lista[id].oLista = lista[id].o; lista[id].o = n.o; } }
  for (const id in ID_BYMA) if (lista[id] && !lista[ID_BYMA[id]]) { lista[ID_BYMA[id]] = Object.assign(lista[id], { idLista: id }); delete lista[id]; }
  const P = await precios(pedir); // si falla, no se escribe nada
  let ant = null; try { ant = JSON.parse(fs.readFileSync(out, 'utf8')); } catch (e) { /* primera vez */ }
  await completarUS(lista, P, yahoo);
  const dudosos = revisarRatios(lista, P, ant, hoy);
  const estimados = await estimar(lista, P, yahoo);
  // Un estimado sin operaciones esa semana tiene un precio que puede ser viejo: queda el de la semana anterior.
  const antE = (ant && ant.estimados && ant.estimados.lista) || {};
  for (const id in estimados) if (!(P.ops[id] > 0) && antE[id]) estimados[id] = antE[id];
  const acciones = NUCLEO.accionesBase(P.stocks);
  const cambios = (ant && ant.cambios) || [];
  if (ant && ant.lista) for (const id in lista) {
    const a = ant.lista[id], x = lista[id];
    if (a && a.r !== x.r) cambios.unshift(Object.assign({ id, antes: a.r, ahora: x.r, fecha: hoy }, x.dudoso ? { dudoso: true, oficial: x.rOficial, imp: x.imp } : {}));
  }
  // Los estimados también (SPY no está en la lista de Comafi y es la posición más grande): con operaciones, más de 10% y otro número redondeado.
  if (ant) for (const id in estimados) {
    const a = antE[id], x = estimados[id];
    if (a && a.r !== x.r && P.ops[id] > 0 && Math.abs(x.imp / a.r - 1) > DUDOSO_DIF) cambios.unshift({ id, antes: a.r, ahora: x.r, fecha: hoy, estimado: true, imp: x.imp });
  }
  // Lo que cambia todas las semanas (el implícito) no cuenta como cambio de la lista.
  const sinImp = L => JSON.stringify(Object.keys(L || {}).map(k => { const c = Object.assign({}, L[k]); delete c.imp; return [k, c]; }));
  const igual = ant && sinImp(ant.lista) === sinImp(lista);
  const J = { fuente: 'Banco Comafi, programas CEDEAR', url: URL_COMAFI, revisado: hoy, cambiado: igual ? ant.cambiado : hoy, cambios: cambios.slice(0, 50), lista,
    dudosos: { fecha: hoy, ccl: P.ccl, ids: dudosos }, renombrados: RENOMBRADOS, estimados: { fecha: hoy, ccl: P.ccl, lista: estimados }, acciones };
  fs.writeFileSync(out, JSON.stringify(J) + '\n');
  const nuevosC = cambios.filter(x => x.fecha === hoy);
  console.log(Object.keys(lista).length + ' programas, ' + dudosos.length + ' dudosos' + (dudosos.length ? ' (' + dudosos.join(', ') + ')' : '') + ', ' + Object.keys(estimados).length + ' estimados, ' + acciones.length + ' acciones' +
    (igual ? ', lista sin cambios' : '') + (nuevosC.length ? '; ratios cambiados: ' + nuevosC.map(x => x.id).join(', ') : ''));
  return J;
}
if (require.main === module) {
  const i = process.argv.indexOf('--salida'), salida = i > 0 ? process.argv[i + 1] : null, arch = process.argv.slice(2).filter((x, k, L) => x !== '--salida' && L[k - 1] !== '--salida')[0];
  main({ html: arch ? fs.readFileSync(arch, 'latin1') : null, out: salida || OUT }).catch(e => { console.error('Lista de cedears: ' + e.message); process.exit(1); });
}
module.exports = { leerTabla, revisarRatios, estimar, precios, redondear, main, RENOMBRADOS, ID_BYMA };
