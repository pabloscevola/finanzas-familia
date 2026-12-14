/* Finanzas Familia — motor de veredictos (F1).
   Reglas fijas y repetibles: la misma entrada da la misma salida en la app, en el servidor (Apps Script, copia que sube
   privado/herramientas/clasp-push.sh) y en la línea de comandos (tools/motor-cli.js). Lo calcula y guarda el servidor una vez
   por día, con cierres; los celulares muestran lo guardado. Diseño: privado/analisis/MOTOR-propuesta-fable.md; decisiones y
   parámetros de la familia: privado/NOTAS.md, "Motor de veredictos". Cambiar una regla, un corte o un peso sube VERSION y pasa
   por el backtest antes de publicarse.
   Sin pantalla, sin red y sin datos. Usa NUCLEO (nucleo.js), que se carga antes. Sin encadenamiento opcional ni fusión de nulos. */
var MOTOR = (function () {
'use strict';
const VERSION = '2.2.0';

/* ───────── Parámetros (los cortes de cada factor no se calibran; ver la sección 5.5 del diseño) ───────── */
const PARAM = {
  // Peso de cada bloque por modelo y horizonte.
  pesos: {
    empresa: { corto: { calidad: 20, valuacion: 15, tendencia: 65 }, mediano: { calidad: 40, valuacion: 30, tendencia: 30 }, largo: { calidad: 45, valuacion: 35, tendencia: 20 } },
    accionAR: { corto: { calidad: 15, tendencia: 60, pais: 25 }, mediano: { calidad: 30, tendencia: 45, pais: 25 }, largo: { calidad: 40, tendencia: 35, pais: 25 } },
    cripto: { corto: { tendencia: 70, ciclo: 30 }, mediano: { tendencia: 60, ciclo: 40 }, largo: { tendencia: 50, ciclo: 50 } },
    criptoOtra: { corto: { tendencia: 70, ciclo: 30 }, mediano: { tendencia: 70, ciclo: 30 }, largo: { tendencia: 70, ciclo: 30 } },
    indice: { corto: { regimen: 100 }, mediano: { regimen: 100 }, largo: { regimen: 100 } }
  },
  // Umbrales sobre el puntaje suavizado: para entrar y para salir (banda).
  fuera: { comprar: 35, comprarSale: 20, evitar: 5, evitarSale: 15 },
  cartera: { acumular: 35, acumularSale: 20, esperar: 0, esperarSale: 10, reducir: -25, reducirSale: -15, vender: -45, venderSale: -35 },
  calidadMinComprar: 0, pesoMaxAcumular: 0.75,
  ema: 10, confirmar: 3, confirmarLargo: 10, permanencia: 5, arranque: 30,
  coberturaMin: 0.6, diasHabilesViejo: 4, diasViejoCripto: 3, ruedasMin: 260,
  quiebreCalidad: -60, cuchilloTendencia: -50, concentracionReducir: 1.25, eventoRuedas: 5, brechaMax: 0.03, brechaDudosa: 0.15,
  volumenTope: 0.1, liquidezMin: 0.25, calidadCaida: 40,
  banda200: 0.02, cierresRegimen: 3,
  niveles: { lado: 5, ruedas: 250, ladoSem: 3, semanas: 156, tolATR: 0.5, tolPct: 0.0075, fuerte: 3, vida: 250, vidaSem: 52,
    peso: { pivote: 1, pivoteSem: 2, media50: 1, media200: 2, poc: 2, area: 1, vwap: 1, fibo: 1, extremo: 2 } },
  plan: { zonaAbajoATR: 0.25, zonaArribaATR: 1, stopATR: 3, bajoSoporteATR: 1, stopMax: { corto: 0.10, mediano: 0.15, largo: 0.25 }, stopMinLargo: 0.15,
    rbMin: 2, vida: 10, bandaPisoATR: 0.5, tp2R: 3.5, salidaATR: 3, bandaZonaATR: 1, rupturaCerca: 0.03, rupturaATR: 0.25, rupturaVol: 1.5 },
  indiceCaida: 0.25, umbralIndiceAmplio: 0.5,
  indicesAmplios: ['SPY', 'VOO', 'IVV', 'SPLG', 'VTI', 'ITOT', 'SCHB', 'QQQ', 'QQQM', 'DIA', 'IWM', 'RSP', 'MDY', 'VT', 'ACWI', 'VEA', 'EFA', 'IEFA', 'EEM', 'VWO', 'IEMG'],
  // Inversos, apalancados y de volatilidad: no son índices para acumular. Pierden valor con el tiempo (se rebalancean todos los días o
  // renuevan futuros), suba o baje lo que siguen: fuera de la cartera EVITAR; en la cartera, REDUCIR. Los cinco primeros tienen cedear.
  etfNoIndice: ['SH', 'PSQ', 'SPXL', 'TQQQ', 'VXX', 'SDS', 'SPXU', 'SPXS', 'SQQQ', 'QID', 'DOG', 'DXD', 'SDOW', 'RWM', 'TZA', 'SSO', 'UPRO', 'QLD', 'DDM', 'UDOW', 'UWM', 'TNA',
    'SOXL', 'SOXS', 'TECL', 'TECS', 'FAS', 'FAZ', 'LABU', 'LABD', 'TMF', 'TMV', 'TBT', 'UVXY', 'VIXY', 'SVXY', 'BITX', 'SBIT', 'NVDL', 'TSLL'],
  etfConocidos: ['SPY', 'QQQ', 'DIA', 'IWM', 'EEM', 'EWZ', 'XLF', 'XLE', 'XLK', 'XLV', 'XLI', 'XLP', 'XLU', 'XLY', 'XLB', 'GLD', 'SLV', 'ARKK', 'VOO', 'VTI', 'EFA', 'FXI', 'EWJ', 'IBIT', 'ETHA', 'USO', 'SMH', 'TLT', 'HYG'],
  // Lo que decide la familia: Config.motor lo pisa (los costos de cada cuenta van ahí, no en este archivo público). Costos por lado.
  config: { v: 1, riesgo: 0.02, calor: 0.06, desliz: 1.35, horizonteDef: 'mediano', esperarResultados: true,
    costoClase: { cedear: 0.0068, accion: 0.0068, cripto: 0.005, stable: 0.005, bono: 0.0051, on: 0.0051, letra: 0.0025, fci: 0 },
    costoPlataforma: {} }
};
const ETIQUETA = { comprar: 'COMPRAR', acumular: 'ACUMULAR', mantener: 'MANTENER', esperar: 'ESPERAR CONFIRMACIÓN', reducir: 'REDUCIR', vender: 'VENDER', evitar: 'EVITAR', sin: 'SIN VEREDICTO' };
const CORTO = { comprar: 'Comprar', acumular: 'Acumular', mantener: 'Mantener', esperar: 'Esperar', reducir: 'Reducir', vender: 'Vender', evitar: 'Evitar', sin: 'Sin veredicto' };
const GRUPO = { comprar: 'COMPRAR', acumular: 'COMPRAR', mantener: 'MANTENER', esperar: 'ESPERAR', reducir: 'VENDER', vender: 'VENDER', evitar: 'VENDER', sin: 'SIN' };
const ORDEN_CARTERA = ['vender', 'reducir', 'esperar', 'mantener', 'acumular'];
const NOM_BLOQUE = { calidad: 'Calidad', valuacion: 'Valuación', tendencia: 'Tendencia', pais: 'País', ciclo: 'Ciclo', regimen: 'Régimen' };
const HORIZONTES = ['corto', 'mediano', 'largo'];

/* ───────── Ayudas ───────── */
const red = x => x == null || !isFinite(x) ? null : Number(Number(x).toPrecision(6));
const r1 = x => x == null || !isFinite(x) ? null : Math.round(x * 10) / 10;
const r2 = x => x == null || !isFinite(x) ? null : Math.round(x * 100) / 100;
const num = (x, d) => NUCLEO.numS(x, d);
const pctT = (x, d) => x == null || !isFinite(x) ? '—' : (x < 0 ? '−' : '') + Math.abs(x * 100).toFixed(d == null ? 0 : d).replace('.', ',') + '%';
const ppT = x => (x >= 0 ? '+' : '−') + Math.abs(x * 100).toFixed(1).replace('.', ',') + ' pp';
/** Porcentaje de una banda de la política: con un decimal solo si hace falta (15%; 7,5%). */
const pctB = x => pctT(x, x != null && isFinite(x) && Math.abs(x * 100 - Math.round(x * 100)) > 0.05 ? 1 : 0);
const vecesT = x => num(x, 1) + ' veces';
const pT = (x, mon) => (mon || 'US$') + ' ' + NUCLEO.fmtP(x);
const ddmm = f => f ? f.slice(8, 10) + '/' + f.slice(5, 7) : '';
const clon = o => o == null ? o : JSON.parse(JSON.stringify(o));
/** Puntos de −2 a +2 con cuatro cortes (de +2 a −1). bajo: menor es mejor. null sin dato. */
function escalon(x, cortes, bajo) {
  if (x == null || !isFinite(x)) return null;
  for (let k = 0; k < 4; k++) if (bajo ? x <= cortes[k] : x >= cortes[k]) return 2 - k;
  return -2;
}
/** Un factor: puntos null = sin dato (sale del bloque y baja la cobertura). */
function fac(k, nombre, valor, puntos, peso, frase, extra) {
  return Object.assign({ k, nombre, valor: valor == null || !isFinite(valor) ? null : red(valor), puntos: puntos == null ? null : puntos, peso, frase: frase || '' }, extra || {});
}
function cfgDe(param) {
  const C = Object.assign({}, PARAM.config, param || {});
  C.costoClase = Object.assign({}, PARAM.config.costoClase, (param && param.costoClase) || {});
  C.costoPlataforma = Object.assign({}, PARAM.config.costoPlataforma, (param && param.costoPlataforma) || {});
  return C;
}
/** Días hábiles (lunes a viernes) entre dos fechas. */
function habilesEntre(a, b) {
  let n = 0, f = a;
  for (let i = 0; i < 40 && f < b; i++) { f = NUCLEO.restarDias(f, -1); const w = new Date(f + 'T12:00:00Z').getUTCDay(); if (w !== 0 && w !== 6) n++; }
  return n;
}

/* ───────── Series ───────── */
/** Velas [[fecha, apertura, máximo, mínimo, cierre, volumen]] a arrays, con medias de 50 y 200 y ATR de 14 (de cierres si no hay máximo y mínimo). */
function prep(L) {
  const N = NUCLEO, F = [], O = [], H = [], Lo = [], C = [], V = [];
  for (const x of L || []) { const c = Number(x[4]); if (!(c > 0) || !x[0]) continue; F.push(String(x[0]).slice(0, 10)); C.push(c); O.push(Number(x[1]) || c); H.push(Math.max(Number(x[2]) || c, c)); Lo.push(Math.min(Number(x[3]) || c, c)); V.push(Number(x[5]) || 0); }
  const B = { F, O, H, L: Lo, C, V, n: C.length, ohlc: H.some((h, i) => h !== Lo[i]), conVol: V.some(v => v > 0) };
  B.s50 = N.sma(C, 50); B.s200 = N.sma(C, 200); B.atr = N.rma(N.trueRange(H, Lo, C), 14);
  return B;
}
/** Régimen con banda y cierres seguidos: 1 alcista, −1 bajista, 0 sin dato. Solo mira el pasado. */
function regimenes(B) {
  const out = new Array(B.n).fill(0), b = PARAM.banda200, k = PARAM.cierresRegimen; let st = 0, up = 0, dn = 0;
  for (let i = 0; i < B.n; i++) {
    const m = B.s200[i]; if (m == null) continue;
    if (B.C[i] > m * (1 + b)) { up++; dn = 0; } else if (B.C[i] < m * (1 - b)) { dn++; up = 0; } else { up = 0; dn = 0; }
    if (!st) st = B.C[i] >= m ? 1 : -1;
    if (up >= k) st = 1; if (dn >= k) st = -1;
    out[i] = st;
  }
  return out;
}
/** Máximo de los máximos del último año hasta i. */
function max52(B, i) { const i0 = Math.max(0, NUCLEO.idxHasta(B.F, NUCLEO.restarDias(B.F[i], 365)) + 1); let m = -Infinity, im = i0; for (let j = i0; j <= i; j++) if (B.H[j] > m) { m = B.H[j]; im = j; } return { v: m, i: im }; }
function min52(B, i) { const i0 = Math.max(0, NUCLEO.idxHasta(B.F, NUCLEO.restarDias(B.F[i], 365)) + 1); let m = Infinity, im = i0; for (let j = i0; j <= i; j++) if (B.L[j] < m) { m = B.L[j]; im = j; } return { v: m, i: im }; }
/** Cierre de una serie [fechas, cierres] en una fecha (el último hasta ella, con hasta 10 días de distancia). */
function cierreEn(F, C, f) { const i = NUCLEO.idxHasta(F, f); return i >= 0 && NUCLEO.diasEntre(F[i], f) <= 10 ? C[i] : null; }
/** Retorno de 12 meses sin el último (de hace 365 días a hace 30). */
function ret12_1(F, C, f) { const a = cierreEn(F, C, NUCLEO.restarDias(f, 365)), b = cierreEn(F, C, NUCLEO.restarDias(f, 30)); return a > 0 && b > 0 ? b / a - 1 : null; }

/* ───────── Modelos ───────── */
const esFinanciera = F => { const T = F.ttm || {}, B = F.balance || {}; return (T.ventas == null || T.operativo == null) && B.activos > 0 && B.patrimonio > 0 && B.activos / B.patrimonio >= 6; };
const subDe = (a, D) => String((D && D.sub && D.sub.ticker) || (a && (a.subyacente || a.idFuente || a.id)) || '').toUpperCase();
/** 'empresa' | 'financiera' | 'indice' | 'accionAR' | 'cripto' | 'stable' | 'efectivo' | 'sinModelo'. */
function modeloDe(a, D, F) {
  const cl = a && a.clase;
  if (cl === 'cedear') {
    const tipo = D && D.sub && D.sub.tipo, sub = subDe(a, D);
    if (tipo === 'ETF' || PARAM.etfNoIndice.indexOf(sub) >= 0 || (!tipo && PARAM.etfConocidos.indexOf(sub) >= 0)) return 'indice';
    return F && esFinanciera(F) ? 'financiera' : 'empresa';
  }
  if (cl === 'accion') return 'accionAR';
  if (cl === 'cripto') return 'cripto';
  if (cl === 'stable') return 'stable';
  if (cl === 'efectivo') return 'efectivo';
  return 'sinModelo';
}
/** Serie sobre la que se calcula la técnica y los niveles: en los cedears, la acción en EE. UU. en US$; en las acciones argentinas, el precio al CCL. */
function serieBase(a, D, modelo) {
  if (modelo === 'empresa' || modelo === 'financiera' || modelo === 'indice') { const v = NUCLEO.velasSub(D); return v.length ? { velas: v, de: 'sub', nombre: 'la acción en EE. UU. (' + subDe(a, D) + ')' } : null; }
  if (modelo === 'accionAR') return D && D.usd && D.usd.length ? { velas: D.usd, de: 'ccl', nombre: 'el precio en US$ al CCL de cada día' } : null;
  if (modelo === 'cripto' || modelo === 'stable') return D && D.serie && D.serie.length ? { velas: D.serie, de: 'propia', nombre: 'el precio en US$ (sin la vela del día, que cierra a las 21 h)' } : null;
  return null;
}

/* ───────── Factores ───────── */
function factoresCalidad(F, modelo) {
  const N = NUCLEO, T = F.ttm || {}, B = F.balance || {}, A = F.anual || {}, L = [];
  const neto = T.neto, op = T.operativo, conOp = op != null;
  if (modelo === 'financiera') {
    const roe = B.patrimonio > 0 && neto != null ? neto / B.patrimonio : null;
    L.push(fac('c1', 'Rentabilidad del patrimonio', roe, escalon(roe, [0.15, 0.10, 0.06, 0]), 60, roe == null ? '' : 'rentabilidad del patrimonio de ' + pctT(roe), { fmt: 'pct', cortes: [0.15, 0.10, 0.06, 0] }));
    const g = N.cagr(A.neto, 3);
    L.push(fac('c3', 'Crecimiento de la ganancia (3 años)', g, escalon(g, [0.15, 0.08, 0.03, 0]), 40, g == null ? '' : 'la ganancia crece ' + pctT(g) + ' por año', { fmt: 'pct', cortes: [0.15, 0.08, 0.03, 0] }));
    return L;
  }
  // C1: rentabilidad del capital invertido (resultado operativo después de impuestos; sin él, la ganancia neta).
  const ic = B.patrimonio != null && B.deuda != null ? B.patrimonio + B.deuda - (B.caja || 0) - (B.invCP || 0) : null, nopat = conOp ? op * 0.79 : neto;
  let roic = null, p1 = null;
  if (ic != null && nopat != null) { if (ic <= 0) p1 = nopat > 0 ? 2 : -2; else { roic = nopat / ic; p1 = escalon(roic, [0.2, 0.12, 0.06, 0]); } }
  L.push(fac('c1', 'Rentabilidad del capital', roic, p1, 30, p1 == null ? '' : roic == null ? 'capital invertido negativo con ' + (nopat > 0 ? 'ganancia' : 'pérdida') : 'rentabilidad del capital de ' + pctT(roic) + (conOp ? '' : ' (con la ganancia neta)'),
    { fmt: 'pct', cortes: [0.2, 0.12, 0.06, 0], falta: ic == null ? 'falta la deuda o el patrimonio' : '' }));
  // C2: margen operativo de los últimos doce meses contra su mediana de 5 ejercicios.
  const mg = (o, v) => v > 0 && o != null ? o / v : null, ms = [];
  const n = (A.fin || []).length;
  for (let i = Math.max(0, n - 5); i < n; i++) { const m = mg(conOp ? (A.operativo || [])[i] : (A.neto || [])[i], (A.ventas || [])[i]); if (m != null) ms.push(m); }
  const mHoy = mg(conOp ? op : neto, T.ventas);
  let d2 = null; if (mHoy != null && ms.length >= 3) { const s = ms.slice().sort((a, b) => a - b), med = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; d2 = mHoy - med; }
  L.push(fac('c2', 'Margen contra su historia', d2, escalon(d2, [0.03, 0.01, -0.01, -0.03]), 15, d2 == null ? '' : 'margen ' + (conOp ? 'operativo' : 'neto') + ' de ' + pctT(mHoy) + ', ' + ppT(d2) + ' contra su mediana de 5 años', { fmt: 'pp', cortes: [0.03, 0.01, -0.01, -0.03] }));
  // C3: crecimiento de las ventas en 3 ejercicios.
  const g3 = N.cagr(A.ventas, 3);
  L.push(fac('c3', 'Crecimiento de las ventas (3 años)', g3, escalon(g3, [0.15, 0.08, 0.03, 0]), 20, g3 == null ? '' : 'ventas que crecen ' + pctT(g3) + ' por año', { fmt: 'pct', cortes: [0.15, 0.08, 0.03, 0] }));
  // C4: deuda neta / EBITDA (sin resultado operativo: ganancia neta + amortizaciones, más exigente).
  let x4 = null, p4 = null; const dn = B.deuda != null ? B.deuda - (B.caja || 0) - (B.invCP || 0) : null, eb = conOp ? op + (T.da || 0) : neto != null ? neto + (T.da || 0) : null;
  if (dn != null && eb != null) { if (eb <= 0) p4 = dn > 0 ? -2 : 0; else if (dn <= 0) { x4 = dn / eb; p4 = 2; } else { x4 = dn / eb; p4 = escalon(x4, [0, 1, 2.5, 4], true); } }
  L.push(fac('c4', 'Deuda neta / EBITDA', x4, p4, 20, p4 == null ? '' : dn <= 0 ? 'caja neta (sin deuda neta)' : eb <= 0 ? 'deuda neta con EBITDA negativo' : 'deuda neta de ' + vecesT(x4) + ' el EBITDA' + (conOp ? '' : ' (aproximado)'),
    { fmt: 'veces', bajo: true, cortes: [0, 1, 2.5, 4], falta: dn == null ? 'falta la deuda' : '' }));
  // C5: flujo libre / ganancia neta.
  let x5 = null, p5 = null; const fcf = T.fco != null ? T.fco - (T.capex || 0) : null;
  if (fcf != null && neto != null) { if (fcf < 0) p5 = -2; else if (neto <= 0) p5 = 1; else { x5 = fcf / neto; p5 = escalon(x5, [1, 0.8, 0.5, 0]); } }
  L.push(fac('c5', 'Flujo libre / ganancia', x5, p5, 15, p5 == null ? '' : fcf < 0 ? 'flujo libre negativo' : neto <= 0 ? 'flujo libre positivo con pérdida contable' : 'el flujo libre es ' + num(x5, 2) + ' veces la ganancia', { fmt: 'veces', cortes: [1, 0.8, 0.5, 0] }));
  return L;
}
function factoresValuacion(F, precio, y10, modelo) {
  const N = NUCLEO, M = N.multiplos(F, precio), T = F.ttm || {}, A = F.anual || {}, L = [];
  const sinCap = M.capDudosa ? 'la cantidad de acciones no corresponde a la clase que cotiza' : 'falta la cantidad de acciones o el precio';
  // V1: rendimiento del flujo libre (en financieras, de la ganancia) menos la tasa a 10 años de EE. UU.
  const y = modelo === 'financiera' ? (M.cap && T.neto != null ? T.neto / M.cap : null) : M.fcfY, x1 = y != null && y10 != null ? y - y10 : null;
  L.push(fac('v1', modelo === 'financiera' ? 'Rendimiento de la ganancia contra el bono' : 'Rendimiento del flujo libre contra el bono', x1, escalon(x1, [0.02, 0, -0.02, -0.035]), 40,
    x1 == null ? '' : (modelo === 'financiera' ? 'la ganancia rinde ' : 'el flujo libre rinde ') + pctT(y, 1) + ', ' + ppT(x1) + ' contra el bono a 10 años', { fmt: 'pp', cortes: [0.02, 0, -0.02, -0.035], falta: !M.cap ? sinCap : y10 == null ? 'falta la tasa a 10 años' : '' }));
  // V2: EV/EBITDA con cortes absolutos (universo.json llega en la F2); financieras: precio / valor libro.
  if (modelo === 'financiera') L.push(fac('v2', 'Precio / valor libro', M.pb, escalon(M.pb, [1, 1.5, 2.5, 4], true), 30, M.pb == null ? '' : 'cotiza a ' + vecesT(M.pb) + ' su valor libro', { fmt: 'veces', bajo: true, cortes: [1, 1.5, 2.5, 4], falta: !M.cap ? sinCap : '' }));
  else {
    const conOp = T.operativo != null, conDA = T.da != null, eb = conOp ? T.operativo + (T.da || 0) : T.neto != null ? T.neto + (T.da || 0) : null;
    const cortes = conOp && conDA ? [8, 12, 18, 25] : [10, 15, 22, 30], x2 = M.ev != null && eb > 0 ? M.ev / eb : null, p2 = M.ev != null && eb != null && eb <= 0 ? -2 : escalon(x2, cortes, true);
    const nom = conOp && conDA ? 'EV/EBITDA' : conOp ? 'EV / resultado operativo' : 'EV / (ganancia + amortizaciones)';
    L.push(fac('v2', nom, x2, p2, 30, p2 == null ? '' : x2 == null ? nom + ' negativo' : nom + ' de ' + vecesT(x2), { fmt: 'veces', bajo: true, cortes, falta: !M.cap ? sinCap : M.ev == null ? 'falta la deuda' : '' }));
  }
  // V3: precio por crecimiento (P/E con capitalización / ganancia neta, sobre el crecimiento de la ganancia en 3 ejercicios).
  const g = N.cagr(A.neto, 3); let x3 = null, p3 = null;
  if (M.cap && T.neto != null) { if (T.neto <= 0) p3 = -2; else if (g != null) { if (g <= 0) p3 = -2; else { x3 = M.cap / T.neto / (g * 100); p3 = escalon(x3, [1, 1.5, 2.5, 4], true); } } }
  L.push(fac('v3', 'Precio por crecimiento (PEG)', x3, p3, 30, p3 == null ? '' : T.neto <= 0 ? 'sin ganancia' : g <= 0 ? 'P/E de ' + num(M.cap / T.neto, 1) + ' sin crecimiento de la ganancia' : 'PEG de ' + num(x3, 2) + ' (P/E ' + num(M.cap / T.neto, 1) + ', ganancia +' + pctT(g).replace('−', '') + ' por año)',
    { fmt: 'veces', bajo: true, cortes: [1, 1.5, 2.5, 4], falta: !M.cap ? sinCap : g == null && T.neto > 0 ? 'falta la historia de la ganancia' : '' }));
  return { L, M };
}
/** Tendencia en la vela i. X: { B, reg, ref (serie de referencia preparada), refNom, modelo, esBTC }. */
function factoresTendencia(X, i) {
  const B = X.B, c = B.C[i], L = [], hist = i + 1 >= PARAM.ruedasMin, faltaH = hist ? '' : 'menos de ' + PARAM.ruedasMin + ' ruedas de historial';
  // T1: régimen contra la media de 200 y su pendiente (en índices, con banda y 3 cierres).
  let p1 = null, x1 = null, fr1 = '';
  const m = B.s200[i], m20 = i >= 20 ? B.s200[i - 20] : null;
  if (hist && m != null && m20 != null) {
    x1 = c / m - 1; const sube = m > m20;
    if (X.modelo === 'indice') { const st = X.reg[i]; p1 = st > 0 ? (sube ? 2 : 1) : st < 0 ? (sube ? -1 : -2) : null; fr1 = 'régimen ' + (st > 0 ? 'alcista' : 'bajista') + ' (' + pctT(x1, 1) + ' contra la media de 200, que ' + (sube ? 'sube' : 'baja') + ')'; }
    else if (Math.abs(x1) < PARAM.banda200) { p1 = 0; fr1 = 'a ' + pctT(Math.abs(x1), 1) + ' de la media de 200'; }
    else { p1 = x1 > 0 ? (sube ? 2 : 1) : (sube ? -1 : -2); fr1 = (x1 > 0 ? 'cotiza ' + pctT(x1, 1) + ' sobre' : 'cotiza ' + pctT(-x1, 1) + ' debajo de') + ' su media de 200, que ' + (sube ? 'sube' : 'baja'); }
  }
  L.push(fac('t1', X.modelo === 'indice' ? 'Régimen' : 'Régimen (media de 200)', x1, p1, X.modelo === 'indice' ? 100 : 40, fr1, { fmt: 'media200', media: red(m), sube: m != null && m20 != null ? m > m20 : null, falta: faltaH || (m == null ? 'menos de 200 ruedas' : '') }));
  if (X.modelo === 'indice') return L;
  // T2: fuerza relativa de 12 meses sin el último.
  const f = B.F[i], r = hist ? ret12_1(B.F, B.C, f) : null;
  let x2 = null, p2 = null, fr2 = '', falta2 = faltaH;
  if (X.esBTC) { x2 = r; p2 = escalon(r, [0.30, 0.10, -0.05, -0.20]); fr2 = r == null ? '' : 'rindió ' + pctT(r) + ' en 12 meses (sin el último)'; }
  else if (r != null && X.ref) { const rr = ret12_1(X.ref.F, X.ref.C, f); if (rr != null) { x2 = r - rr; p2 = escalon(x2, [0.15, 0.05, -0.05, -0.15]); fr2 = ppT(x2) + ' contra ' + X.refNom + ' en 12 meses (sin el último)'; } else falta2 = 'falta la serie de ' + X.refNom; }
  else if (!X.ref && !falta2) falta2 = 'falta la serie de ' + X.refNom;
  L.push(fac('t2', 'Fuerza relativa (12 meses)', x2, p2, 35, fr2, { fmt: X.esBTC ? 'pct' : 'pp', cortes: X.esBTC ? [0.30, 0.10, -0.05, -0.20] : [0.15, 0.05, -0.05, -0.15], falta: falta2 }));
  // T3: cercanía al máximo de 52 semanas.
  const mx = max52(B, i), x3 = hist && mx.v > 0 ? c / mx.v : null;
  L.push(fac('t3', 'Cercanía al máximo de 52 semanas', x3, escalon(x3, [0.95, 0.85, 0.75, 0.60]), 25, x3 == null ? '' : x3 >= 0.995 ? 'en su máximo de 52 semanas' : 'a ' + pctT(1 - x3) + ' de su máximo de 52 semanas', { fmt: 'max52', max: red(mx.v), cortes: [0.95, 0.85, 0.75, 0.60], falta: faltaH }));
  return L;
}
/** País: riesgo país contra su media de 200 ruedas (banda de 5%) y su variación. */
function factoresPais(RP, f) {
  let p = null, x = null, fr = '', falta = 'falta el riesgo país';
  if (RP && RP.F.length > 220) {
    const j = NUCLEO.idxHasta(RP.F, f);
    if (j >= 200 && NUCLEO.diasEntre(RP.F[j], f) <= 10) {
      const v = RP.C[j], med = RP.m[j]; x = v / med - 1; falta = '';
      if (x < -0.05) { p = j >= 60 && v < RP.C[j - 60] ? 2 : 1; fr = 'riesgo país de ' + num(v, 0) + ', ' + pctT(-x) + ' debajo de su media de 200' + (p === 2 ? ' y bajando' : ''); }
      else if (x > 0.05) { p = j >= 20 && v >= RP.C[j - 20] * 1.15 ? -2 : -1; fr = 'riesgo país de ' + num(v, 0) + ', ' + pctT(x) + ' sobre su media de 200' + (p === -2 ? ' y con una suba de 15% o más en 20 ruedas' : ''); }
      else { p = 0; fr = 'riesgo país de ' + num(v, 0) + ', cerca de su media de 200'; }
    }
  }
  return [fac('p1', 'Riesgo país', x, p, 100, fr, { fmt: 'pct', falta })];
}
/** Ciclo de cripto: MVRV de BTC y miedo y codicia. */
function factoresCiclo(ref) {
  const mv = ref && ref.mvrv && ref.mvrv.v, fg = ref && ref.fng && ref.fng.v;
  return [fac('k1', 'MVRV de BTC', mv, escalon(mv, [1, 1.5, 2.5, 3.5], true), 80, mv == null ? '' : 'MVRV de BTC de ' + num(mv, 2), { fmt: 'num', bajo: true, cortes: [1, 1.5, 2.5, 3.5], falta: mv == null ? 'falta el MVRV' : '' }),
    fac('k2', 'Miedo y codicia', fg, fg == null ? null : fg <= 20 ? 1 : fg >= 80 ? -1 : 0, 20, fg == null ? '' : 'miedo y codicia en ' + num(fg, 0) + (fg <= 20 ? ' (miedo extremo)' : fg >= 80 ? ' (codicia extrema)' : ''), { fmt: 'num', falta: fg == null ? 'falta el índice de miedo y codicia' : '' })];
}
/** Bloque: 50 × Σ(peso × puntos) / Σ(peso con dato). Con menos de la mitad del peso disponible, falta. */
function bloque(factores) {
  let w = 0, wd = 0, s = 0;
  for (const f of factores) { w += f.peso; if (f.puntos != null) { wd += f.peso; s += f.peso * f.puntos; } }
  const cob = w ? wd / w : 0;
  return { p: cob >= 0.5 && wd ? r1(50 * s / wd) : null, cob: r2(cob), factores };
}
function total(bloques, pesos) {
  let w = 0, wd = 0, s = 0, cob = 0;
  for (const k in pesos) { w += pesos[k]; const b = bloques[k]; if (b && b.p != null) { wd += pesos[k]; s += pesos[k] * b.p; cob += pesos[k] * b.cob; } }
  return { puntaje: wd ? s / wd : null, cobertura: w ? cob / w : 0 };
}

/* ───────── Niveles ───────── */
/** Soportes y resistencias por racimos (pivotes confirmados, medias, extremos, volumen, VWAP y Fibonacci). B: serie preparada; u: última vela. */
function niveles(B, u) {
  const N = NUCLEO, P = PARAM.niveles, c = B.C[u], atr = B.atr[u], cand = [];
  if (atr == null || !(c > 0)) return null;
  const add = (p, w, de, ref) => { if (p > 0 && isFinite(p) && w > 0) cand.push({ p, w, de, ref: ref == null ? p : ref }); };
  // Pivotes diarios: el mínimo (o máximo) de 5 velas a cada lado; se conocen 5 ruedas después.
  for (let i = Math.max(P.lado, u - P.ruedas); i <= u - P.lado; i++) {
    let lo = true, hi = true;
    for (let j = i - P.lado; j <= i + P.lado; j++) { if (B.L[j] < B.L[i]) lo = false; if (B.H[j] > B.H[i]) hi = false; }
    const w = P.peso.pivote * Math.pow(0.5, (u - i) / P.vida);
    if (lo) add(B.L[i], w, 'pivote'); if (hi) add(B.H[i], w, 'pivote');
  }
  // Pivotes semanales (3 velas a cada lado, 156 semanas).
  const W = prep(N.agruparVelas(B.F.map((f, i) => [f, B.O[i], B.H[i], B.L[i], B.C[i], B.V[i]]), 'S')), nw = W.n, pivSem = { lo: [], hi: [] };
  for (let i = Math.max(P.ladoSem, nw - P.semanas); i <= nw - 1 - P.ladoSem; i++) {
    let lo = true, hi = true;
    for (let j = i - P.ladoSem; j <= i + P.ladoSem; j++) { if (W.L[j] < W.L[i]) lo = false; if (W.H[j] > W.H[i]) hi = false; }
    const w = P.peso.pivoteSem * Math.pow(0.5, (nw - 1 - i) / P.vidaSem);
    if (lo) { add(W.L[i], w, 'pivote semanal'); pivSem.lo.push(i); } if (hi) { add(W.H[i], w, 'pivote semanal'); pivSem.hi.push(i); }
  }
  add(B.s50[u], P.peso.media50, 'media de 50'); add(B.s200[u], P.peso.media200, 'media de 200');
  const mx = max52(B, u), mn = min52(B, u);
  add(mx.v, P.peso.extremo, 'máximo de 52 semanas'); add(mn.v, P.peso.extremo, 'mínimo de 52 semanas');
  if (B.conVol && B.ohlc) {
    const pv = N.perfilVol(B, Math.max(0, u - 249), u);
    if (pv) { add(pv.pocP, P.peso.poc, 'mayor volumen'); add(pv.vaLo, P.peso.area, 'borde del área de valor'); add(pv.vaHi, P.peso.area, 'borde del área de valor'); }
    const v1 = N.vwapDesde(B, mn.i)[u], v2 = N.vwapDesde(B, mx.i)[u];
    add(v1, P.peso.vwap, 'VWAP desde el mínimo'); add(v2, P.peso.vwap, 'VWAP desde el máximo');
  }
  // Fibonacci del último tramo entre pivotes semanales (50% y 61,8%); su extensión 1,618 sirve para el segundo objetivo.
  let ext = null;
  const ih = pivSem.hi[pivSem.hi.length - 1], il = pivSem.lo[pivSem.lo.length - 1];
  if (ih != null && il != null && W.H[ih] > W.L[il]) {
    const hi = W.H[ih], lo = W.L[il], d = hi - lo, sube = ih > il;
    for (const r of [0.5, 0.618]) add(sube ? hi - d * r : lo + d * r, P.peso.fibo, 'Fibonacci ' + num(r * 100, 1).replace(',0', '') + '%');
    ext = sube ? lo + d * 1.618 : null;
  }
  // Racimos: precios a menos de max(0,5 ATR; 0,75%) se unen; el nivel es el promedio ponderado.
  const tol = Math.max(P.tolATR * atr, P.tolPct * c), R = [];
  cand.sort((a, b) => a.p - b.p);
  let cur = null;
  for (const x of cand) {
    if (cur && x.p - cur.max <= tol && x.p - cur.min <= 2 * tol) { /* sin encadenar: un racimo no pasa de dos tolerancias de ancho */ cur.sw += x.w; cur.spw += x.p * x.w; cur.max = x.p; cur.de[x.de] = (cur.de[x.de] || 0) + 1; }
    else { cur = { min: x.p, max: x.p, sw: x.w, spw: x.p * x.w, de: {} }; cur.de[x.de] = 1; R.push(cur); }
  }
  const out = R.map(r => ({ p: red(r.spw / r.sw), min: red(r.min), max: red(r.max), fuerza: r2(r.sw), fuerte: r.sw >= P.fuerte, de: Object.keys(r.de).map(k => r.de[k] > 1 ? k + ' (' + r.de[k] + ')' : k) }));
  // ATR semanal y último pivote semanal de mínimo, para el horizonte largo.
  const atrW = W.atr[nw - 1], ipl = pivSem.lo.length ? pivSem.lo[pivSem.lo.length - 1] : null, iph = pivSem.hi.length ? pivSem.hi[pivSem.hi.length - 1] : null;
  return { precio: c, atr: red(atr), atrSem: red(atrW), tol: red(tol), ext: red(ext), pivSemMin: ipl == null ? null : red(W.L[ipl]), pivSemMax: iph == null ? null : red(W.H[iph]),
    soportes: out.filter(r => r.p < c).sort((a, b) => b.p - a.p), resistencias: out.filter(r => r.p > c).sort((a, b) => a.p - b.p), W };
}

/* ───────── Plan: zona de entrada, invalidación y objetivos ───────── */
function plan(B, u, Nv, horizonte, costo, previo) {
  const P = PARAM.plan, c = B.C[u], atr = Nv ? Nv.atr : null;
  if (!Nv || !(atr > 0)) return { modo: null, motivo: 'sin ATR para calcular niveles' };
  const sube50 = u >= 10 && B.s50[u] != null && B.s50[u - 10] != null && B.s50[u] > B.s50[u - 10];
  const resF = Nv.resistencias.filter(r => r.fuerte), sopF = Nv.soportes.filter(s => s.fuerte);
  // Ruptura: resistencia fuerte a menos de 3% arriba: cierre sobre R + 0,25 ATR con volumen de 1,5 veces el promedio.
  const rCerca = resF.find(r => r.p <= c * (1 + P.rupturaCerca));
  const ruptura = rCerca ? { nivel: rCerca.p, disparo: red(rCerca.p + P.rupturaATR * atr) } : null;
  if (B.s200[u] != null && c < B.s200[u]) {
    // Giro: sin zona; disparo con cierre sobre la media de 50 subiendo o sobre el último pivote semanal de máximo.
    const cand = [B.s50[u] > c ? B.s50[u] : null, Nv.pivSemMax > c ? Nv.pivSemMax : null].filter(x => x != null);
    const d = cand.length ? red(Math.min.apply(null, cand)) : null;
    return { modo: 'giro', disparo: d, disparoTxt: d == null ? 'cierre sobre la media de 50 con la media subiendo' : 'cierre sobre ' + pT(d) + (d === red(B.s50[u]) ? ' (media de 50)' : ' (último máximo semanal)') + (sube50 ? '' : ', con la media de 50 subiendo'), ruptura: null };
  }
  // Ruptura de hoy: cierre sobre una resistencia fuerte (que ahora quedó debajo) + 0,25 ATR, viniendo de abajo, con volumen de 1,5 veces el de 20 ruedas.
  let vm = 0; if (u >= 21 && B.conVol) { for (let i = u - 20; i < u; i++) vm += B.V[i]; vm /= 20; }
  const rot = vm > 0 && B.V[u] >= P.rupturaVol * vm ? sopF.find(s => c >= s.p + P.rupturaATR * atr && B.C[u - 1] < s.p + P.rupturaATR * atr) : null;
  const S = rot || sopF[0];
  if (!S) return { modo: null, motivo: 'no hay un soporte fuerte debajo del precio', ruptura };
  const zona = rot ? [red(rot.p), red(c)] : [red(S.p - P.zonaAbajoATR * atr), red(S.p + P.zonaArribaATR * atr)], e = zona[1];
  let stop = Math.min(S.min - P.bajoSoporteATR * atr, e - P.stopATR * atr);
  if (horizonte === 'largo' && Nv.pivSemMin != null && Nv.atrSem > 0) stop = Math.min(Nv.pivSemMin - Nv.atrSem, e * (1 - P.stopMinLargo));
  const dist = (e - stop) / e, max = P.stopMax[horizonte] || P.stopMax.mediano;
  const base = { modo: rot ? 'ruptura' : 'retroceso', soporte: S.p, zona, entrada: e, ruptura: rot ? null : ruptura };
  if (!(stop > 0) || dist > max) return Object.assign(base, { stop: red(stop), pctStop: r2(dist), sinPlan: 'el stop queda a ' + pctT(dist) + ' de la entrada, más que el ' + pctT(max) + ' del horizonte ' + horizonte });
  const Rr = e - stop, cst = 2 * costo * e, tpMin = e + 2 * Rr + 3 * cst; // objetivo mínimo: 2 a 1 neto de costos
  let tp1, rbFalla = null;
  const sobre = resF.filter(r => r.p > e && !(rot && r.p <= B.H[u] * 1.002)); // en la ruptura, el máximo del mismo día no es resistencia
  if (sobre.length && sobre[0].p < tpMin) { tp1 = sobre[0].p; rbFalla = { resistencia: sobre[0].p, maxCompra: red((tp1 + 2 * stop) / (3 + 6 * costo)) }; }
  else { const r = sobre.find(x => x.p >= tpMin); tp1 = r ? r.p : tpMin; }
  const sig = sobre.filter(r => r.p > tp1 * 1.0001);
  let tp2 = sig.length ? sig[0].p : Math.min(e + P.tp2R * Rr, Nv.ext && Nv.ext > tp1 ? Nv.ext : Infinity);
  if (!(tp2 > tp1)) tp2 = null;
  const rb = (tp1 - e - cst) / (e - stop + cst);
  // En la zona: entra con un cierre dentro; sale recién con un cierre a más de 1 ATR del techo (o debajo del piso).
  const antes = !!(previo && previo.enZona);
  const enZona = rot ? true : c >= zona[0] && (antes ? c <= e + P.bandaZonaATR * atr : c <= e);
  return Object.assign(base, { stop: red(stop), pctStop: r2(dist), tp1: red(tp1), tp2: red(tp2), rb: r2(rb), rbFalla, enZona, maxCompra: rbFalla ? rbFalla.maxCompra : null });
}
/**
 * Stop vigente de una posición con plan, rueda por rueda desde la entrada: en el objetivo 1 sube a la entrada y después sigue al
 * mayor cierre − 3 ATR (nunca baja). antes[i]: el stop que regía durante la rueda i (el que quedó con el cierre anterior).
 */
function gestion(B, u, pl) {
  if (!pl || !(pl.stop > 0)) return null;
  let s = pl.stop, toco = false, maxC = -Infinity, i0 = -1;
  const antes = {};
  for (let i = 0; i <= u; i++) {
    if (!(B.F[i] > pl.fecha)) continue;
    if (i0 < 0) i0 = i;
    antes[i] = s;
    maxC = Math.max(maxC, B.C[i]);
    if (!toco && pl.tp1 > 0 && B.H[i] >= pl.tp1) toco = true;
    if (toco) s = Math.max(s, pl.entrada || 0, maxC - PARAM.plan.salidaATR * (B.atr[i] || 0));
  }
  return { stop: red(s), tocoTp1: toco, i0, antes };
}
/**
 * Invalidación por cierres: dos cierres diarios seguidos debajo del stop que regía cada día (en largo, el cierre de una semana completa).
 * Una semana está completa cuando ya hay una rueda de la semana siguiente, o el último día es viernes (domingo si la serie tiene fines de semana, como cripto).
 */
function invalidada(B, u, g, horizonte) {
  if (!g || g.i0 < 0) return null;
  if (horizonte === 'largo') {
    const sem = NUCLEO.semanaDe, dia = f => new Date(f + 'T12:00:00Z').getUTCDay();
    const finde = B.F.slice(Math.max(0, u - 14), u + 1).some(f => dia(f) === 0 || dia(f) === 6);
    for (let i = g.i0; i <= u; i++) {
      const ultima = i < u ? sem(B.F[i + 1]) !== sem(B.F[i]) : dia(B.F[i]) === (finde ? 0 : 5);
      if (ultima && B.C[i] < g.antes[i]) return { fecha: B.F[i], txt: 'cerró la semana del ' + ddmm(sem(B.F[i])) + ' debajo del stop' };
    }
    return null;
  }
  for (let i = g.i0 + 1; i <= u; i++) if (B.C[i] < g.antes[i] && B.C[i - 1] < g.antes[i - 1]) return { fecha: B.F[i], txt: 'cerró dos ruedas seguidas debajo del stop (' + ddmm(B.F[i - 1]) + ' y ' + ddmm(B.F[i]) + ')' };
  return null;
}
/** Riesgo abierto de una posición en US$: valor × distancia al stop × desliz de la salida por cierres. */
function riesgoAbierto(valorUSD, precio, stop, cfg) {
  const C = cfgDe(cfg);
  return precio > 0 && stop > 0 && stop < precio ? valorUSD * (precio - stop) / precio * C.desliz : 0;
}
/** Factor para pasar un precio del diario (moneda de) a la moneda en que cotiza el activo (a), con el MEP. null si hace falta el MEP y no está. */
function factorMoneda(de, a, mep) {
  if (!de || !a || de === a) return 1;
  if (!(mep > 0)) return null;
  return de === 'USD' && a === 'ARS' ? mep : de === 'ARS' && a === 'USD' ? 1 / mep : 1;
}
function nivelesDe(e) { try { return e && e.nivelesMotor ? (typeof e.nivelesMotor === 'string' ? JSON.parse(e.nivelesMotor) : e.nivelesMotor) : null; } catch (x) { return null; } }
function cierreDeVelas(V, f) { for (let i = (V || []).length - 1; i >= 0; i--) { const g = String(V[i][0]).slice(0, 10); if (g === f) return Number(V[i][4]); if (g < f) return null; } return null; }
/**
 * Plan de una posición del diario en la moneda de la serie del motor. Con los niveles del motor (anotada con "Anotar con este plan"),
 * esos, reescalados si la serie cambió de base (split); si no, el stop y el objetivo propios, pasados a la moneda del activo y a la
 * serie del motor con la relación de hoy entre las dos. o: { moneda (la del activo), mep, velas (la serie del motor) }.
 */
function planDiario(e, cierreBase, cierreLocal, o) {
  if (!e) return null;
  o = o || {};
  const N = nivelesDe(e);
  if (N && N.stop > 0) {
    let k = 1;
    if (N.cierre > 0 && N.fecha && o.velas) { const c0 = cierreDeVelas(o.velas, N.fecha); if (c0 > 0 && Math.abs(c0 / N.cierre - 1) > 0.2) k = c0 / N.cierre; }
    return { fecha: e.fEntrada, entrada: red(N.entrada * k), stop: red(N.stop * k), tp1: N.tp1 ? red(N.tp1 * k) : null, calidad: N.calidad == null ? null : N.calidad, de: 'motor', escala: k === 1 ? null : r2(k) };
  }
  if (!(Number(e.stop) > 0)) return null;
  const m = factorMoneda(e.moneda, o.moneda, o.mep); if (m == null) return null;
  const k = (cierreLocal > 0 && cierreBase > 0 ? cierreBase / cierreLocal : 1) * m;
  return { fecha: e.fEntrada, entrada: red(Number(e.pEntrada) * k), stop: red(Number(e.stop) * k), tp1: Number(e.objetivo) > 0 ? red(Number(e.objetivo) * k) : null, calidad: null, de: 'propio' };
}

/* ───────── Clasificación con memoria ───────── */
/** Estado por puntaje con banda: entra con un umbral y sale con otro. */
function porPuntaje(s, prev, enCartera) {
  if (!enCartera) {
    const U = PARAM.fuera;
    if (prev === 'comprar' && s >= U.comprarSale) return 'comprar';
    if (prev === 'evitar' && s < U.evitarSale) return 'evitar';
    return s >= U.comprar ? 'comprar' : s < U.evitar ? 'evitar' : 'esperar';
  }
  const U = PARAM.cartera;
  const raw = s < U.vender ? 'vender' : s < U.reducir ? 'reducir' : s < U.esperar ? 'esperar' : s >= U.acumular ? 'acumular' : 'mantener';
  const ir = ORDEN_CARTERA.indexOf(raw), ip = ORDEN_CARTERA.indexOf(prev);
  if (prev === 'acumular' && s >= U.acumularSale) return 'acumular';
  if (ip >= 0 && ir > ip) { // mejora: se sale del estado de abajo recién pasando su banda
    if (prev === 'vender' && s < U.venderSale) return 'vender';
    if (prev === 'reducir' && s < U.reducirSale) return 'reducir';
    if (prev === 'esperar' && s < U.esperarSale) return 'esperar';
  }
  return raw;
}
/** Equivalencias al entrar o salir de la cartera. */
function pasarA(est, enCartera) {
  if (!est) return null;
  if (enCartera) return { comprar: 'acumular', esperar: 'esperar', evitar: 'esperar' }[est] || est;
  return { acumular: 'comprar', mantener: 'esperar', esperar: 'esperar', reducir: 'evitar', vender: 'evitar' }[est] || est;
}
/** Un paso diario: suavizado, banda, confirmación (3 cierres; 10 en largo) y permanencia mínima (5 ruedas). */
function paso(E, f, puntaje, enCartera, horizonte, idxDe) {
  const k = 2 / (PARAM.ema + 1);
  E.sEma = E.sEma == null ? puntaje : E.sEma + k * (puntaje - E.sEma);
  if (!E.base) { E.base = porPuntaje(E.sEma, null, enCartera); E.desde = f; E.pend = null; E.nPend = 0; E.fecha = f; return E; }
  const obj = porPuntaje(E.sEma, E.base, enCartera), need = horizonte === 'largo' ? PARAM.confirmarLargo : PARAM.confirmar;
  if (obj === E.base) { E.pend = null; E.nPend = 0; }
  else {
    if (obj === E.pend) E.nPend++; else { E.pend = obj; E.nPend = 1; }
    const ruedas = E.ultCambio ? idxDe(f) - idxDe(E.ultCambio) : Infinity;
    if (E.nPend >= need && ruedas >= PARAM.permanencia) { E.base = obj; E.desde = f; E.ultCambio = f; E.pend = null; E.nPend = 0; }
  }
  E.fecha = f;
  return E;
}

/* ───────── Tamaño por riesgo ───────── */
/**
 * Con la política (o.politica, motor 2.2.0) el total es el largo plazo y los topes salen de ella: lo que le falta a la clase para su
 * máximo (`politica`, que reemplaza al tope de cripto de los umbrales), una acción contra su tope, y la plataforma contra el tope de su
 * tipo de custodia y todos los exchanges juntos, sobre el patrimonio financiero. Sin política, los umbrales de siempre.
 */
function tamano(o) {
  const C = o.cfg, K = o.cartera, Pk = o.politica || null, de = Pk ? ' del largo plazo' : ' de la cartera';
  if (!K || !(K.totalUSD > 0)) return { sin: Pk ? 'sin largo plazo medido' : 'sin cartera de inversiones medida' };
  const T = K.totalUSD, notas = [];
  let r = C.riesgo;
  const fondoMitad = o.fondo === 'mitad', bajista = o.regimen < 0;
  if (fondoMitad || bajista) { r = r / 2; notas.push(fondoMitad ? 'mitad de tamaño: el fondo de emergencia está entre 3 meses y la meta' : 'mitad de tamaño: régimen general bajista (' + o.refNom + ' debajo de su media de 200)'); }
  const dNom = o.indice ? PARAM.indiceCaida : (o.entrada - o.stop) / o.entrada, dist = o.indice ? dNom + 2 * o.costo : dNom * C.desliz + 2 * o.costo;
  if (!(dist > 0)) return { sin: 'sin distancia al stop' };
  const topes = [{ k: 'riesgo', usd: r * T / dist, txt: 'riesgo de ' + pctT(r, 1) + de }];
  // Con política, lo que no es una acción (índices amplios, cripto, oro) no tiene tope propio: lo limita el máximo de su clase.
  if (!(Pk && o.clasePol && !o.esAccion)) topes.push({ k: 'concentracion', usd: o.umbral * T - o.valorActual, txt: !Pk ? 'tope de ' + pctT(o.umbral) + ' por activo' : o.esAccion ? 'tope de ' + pctB(o.umbral) + ' del largo plazo por acción' : 'tope de ' + pctB(o.umbral) + ' del largo plazo' });
  if (Pk) {
    const CP = o.clasePol;
    if (CP) topes.push({ k: 'politica', usd: CP.max * T - CP.valor, txt: 'lo que le falta a ' + CP.n + ' para su máximo de ' + pctB(CP.max) + ' del largo plazo' });
    const fin = Pk.finUSD > 0 ? Pk.finUSD : 0, cu = Pk.custodia || {}, TP = (Pk.topes && Pk.topes.plataforma) || {};
    const enCuenta = !!(o.plataforma && K.plataformas[o.plataforma] != null), tipo = enCuenta ? cu[o.plataforma] || 'broker' : o.clase === 'cripto' ? 'exchange' : null;
    if (fin > 0 && enCuenta && TP[tipo] != null) topes.push({ k: 'plataforma', usd: TP[tipo] * fin - K.plataformas[o.plataforma], txt: 'tope de ' + pctB(TP[tipo]) + ' del patrimonio financiero en ' + (tipo === 'broker' ? 'un broker' : tipo === 'presta' ? 'una plataforma que presta los fondos' : 'un exchange') });
    if (fin > 0 && tipo && tipo !== 'broker' && Pk.topes.exchanges != null) {
      let ex = 0; for (const c in K.plataformas) if ((cu[c] || 'broker') !== 'broker') ex += K.plataformas[c];
      topes.push({ k: 'exchanges', usd: Pk.topes.exchanges * fin - ex, txt: 'tope de ' + pctB(Pk.topes.exchanges) + ' del patrimonio financiero entre todos los exchanges' });
    }
  } else {
    if (o.clase === 'cripto') topes.push({ k: 'clase', usd: o.umbralCripto * T - (K.clases.cripto || 0), txt: 'tope de ' + pctT(o.umbralCripto) + ' en cripto' });
    if (o.plataforma && K.plataformas[o.plataforma] != null) topes.push({ k: 'plataforma', usd: o.umbralPlat * T - K.plataformas[o.plataforma], txt: 'tope de ' + pctT(o.umbralPlat) + ' por plataforma' });
  }
  if (o.liquidezUSD != null) topes.push({ k: 'liquidez', usd: o.liquidezUSD, txt: o.fondo === 'bajo' ? 'solo el efectivo de las cuentas de inversión (fondo de emergencia bajo)' : 'liquidez invertible' });
  if (o.volumenUSD != null) topes.push({ k: 'volumen', usd: PARAM.volumenTope * o.volumenUSD, txt: '10% del volumen diario en BYMA' });
  if (!o.indice && C.calor > 0) topes.push({ k: 'calor', usd: (C.calor * T - (K.calorUSD || 0)) / (dNom * C.desliz), txt: 'riesgo abierto total de ' + pctT(C.calor) + (Pk ? de : '') });
  topes.forEach(t => { t.usd = Math.max(0, t.usd); });
  const lim = topes.reduce((a, b) => b.usd < a.usd ? b : a);
  const pos = lim.usd;
  let cantidad = null;
  if (o.precioLocal > 0) cantidad = o.local === 'ARS' ? Math.floor(pos * o.mep / o.precioLocal) : Math.floor(pos / o.precioLocal * 1e6) / 1e6;
  const out = { riesgoPct: r, riesgoUSD: red(r * T), distancia: red(dist), posUSD: Math.round(pos), pctCartera: r2(pos / T), cantidad, limitante: lim.k, limitanteTxt: lim.txt,
    topes: topes.map(t => ({ k: t.k, usd: Math.round(t.usd), txt: t.txt })), notas, porRiesgo: Math.round(topes[0].usd) };
  if (Pk) out.sobre = 'largo'; // el porcentaje es del largo plazo, no de todas las cuentas de inversión
  return out;
}

/* ───────── Evaluar ───────── */
/**
 * Veredicto de un activo en un plazo (evaluarHz) o en los tres (evaluar). ctx:
 * { hoy, activo, horizonte (en evaluar, el de la posición abierta del diario, si hay), serie (serieActivo), ref: { spy, btc (velas), y10: {v, f}, riesgoPais: [[f, v]], ccl: [[f, v]], mvrv: {v, f}, fng: {v, f} },
 *   fund, resultados: { fecha } | { estado }, cartera (carteraLiteDe + fondoMeses, fondoMeta, fondoFecha, liquidezInvertibleUSD, calorUSD, umbrales),
 *   posicion: { plan } (del diario), precioLocal: [fecha, precio], mep, previo (estado guardado), config (Config.motor) }
 */
/** La serie con el tipo de la acción en EE. UU. (ETF o no) del día anterior si hoy no vino (Yahoo caído: data912 no lo trae). */
function conTipo(D, previo) {
  D = D || {};
  const t = previo && previo.tipo;
  return D.sub && !D.sub.tipo && t ? Object.assign({}, D, { sub: Object.assign({}, D.sub, { tipo: t }) }) : D;
}
function evaluarHz(ctx) {
  const N = NUCLEO, cfg = cfgDe(ctx.config), a = ctx.activo || {}, id = a.id, hoy = ctx.hoy, D = conTipo(ctx.serie, ctx.previo), F = ctx.fund && ctx.fund.ttm ? ctx.fund : null;
  const horizonte = HORIZONTES.indexOf(ctx.horizonte) >= 0 ? ctx.horizonte : cfg.horizonteDef;
  const K = ctx.cartera || null, x = K && K.activos ? K.activos[id] : null, enCartera = !!(x && x.usd > 0.5);
  const modelo = modeloDe(a, D, F), faltan = [];
  const out = { v: VERSION, cfgV: cfg.v, activo: id, fecha: hoy, modelo, horizonte, enCartera, faltan };
  if (modelo === 'sinModelo' || modelo === 'efectivo' || (modelo === 'stable' && !enCartera)) {
    return Object.assign(out, { estado: 'sin', veredicto: 'SIN', etiqueta: ETIQUETA.sin, accion: modelo === 'stable' ? 'Las stablecoins solo se evalúan cuando están en la cartera.' : 'El modelo de bonos, ON, letras y FCI llega después.', puntaje: null, cobertura: 0, bloques: {}, compuertas: [], memoria: null });
  }
  const SB = serieBase(a, D, modelo);
  const Bf = prep(SB ? SB.velas : []);
  // Sin la vela de hoy si es de un día que todavía no cerró (cripto: la cierra Coinbase a las 21 h).
  if (!Bf.n) { faltan.push('el historial de ' + (SB ? SB.nombre : 'precios')); return Object.assign(out, sinDatos(out, 'No hay historial de precios para evaluarlo.')); }
  const B = Bf, u = B.n - 1, fecha = B.F[u], mon = 'US$';
  out.fecha = fecha; out.serie = SB.nombre;
  const viejo = modelo === 'cripto' || modelo === 'stable' ? N.diasEntre(fecha, hoy) > PARAM.diasViejoCripto : habilesEntre(fecha, hoy) > PARAM.diasHabilesViejo;
  if (viejo) faltan.push('precio al día (el último es del ' + ddmm(fecha) + ')');

  /* Stablecoins: solo compuertas (paridad y plataforma). */
  if (modelo === 'stable') {
    const fuera = B.C.slice(-3).filter(c => c < 0.995 || c > 1.005).length === 3, U = Object.assign({}, N.UMBRALES_DEF, (K && K.umbrales) || {});
    const PkS = K.politica || null, finS = PkS && PkS.finUSD > 0 ? PkS.finUSD : 0, topeS = c => ((PkS.topes && PkS.topes.plataforma) || {})[(PkS.custodia || {})[c] || 'broker'];
    const platAlta = Object.keys(x.cuentas).filter(c => PkS ? finS > 0 && topeS(c) != null && K.plataformas[c] / finS > topeS(c) : K.plataformas[c] / K.totalUSD >= U.plataforma);
    const est = fuera ? 'reducir' : 'mantener';
    return Object.assign(out, { estado: est, veredicto: GRUPO[est], etiqueta: ETIQUETA[est], puntaje: null, cobertura: 1, bloques: {},
      accion: fuera ? 'Perdió la paridad tres cierres seguidos (' + num(B.C[u], 4) + '): pasar a otra stablecoin o a dólares.' : 'Mantener: conserva la paridad (' + num(B.C[u], 4) + ').' + (platAlta.length ? (PkS ? ' Ojo: la plataforma pasa el ' + pctB(topeS(platAlta[0])) + ' del patrimonio financiero.' : ' Ojo: la plataforma pasa el ' + pctT(U.plataforma) + ' de la cartera.') : ''),
      compuertas: [{ k: 'paridad', dura: true, pasa: !fuera, txt: fuera ? 'fuera de 0,995–1,005 tres cierres seguidos' : 'dentro de 0,995–1,005' }], memoria: null, tesis: { aFavor: [], enContra: [], resumen: '' }, riesgos: [] });
  }

  /* Contexto de la técnica. */
  const esBTC = modelo === 'cripto' && String(id).toUpperCase() === 'BTC', refV = modelo === 'cripto' ? (esBTC ? null : ctx.ref && ctx.ref.btc) : ctx.ref && ctx.ref.spy;
  const refB = refV && refV.length ? prep(refV) : null, refNom = modelo === 'cripto' ? 'BTC' : 'el S&P 500 (SPY)';
  const X = { B, reg: regimenes(B), ref: refB, refNom, modelo, esBTC };
  const regRef = refB ? regimenes(refB) : null, regimenGral = modelo === 'cripto' && esBTC ? X.reg[u] : regRef ? regRef[regRef.length - 1] : 0;
  let RP = null;
  if (modelo === 'accionAR' && ctx.ref && ctx.ref.riesgoPais && ctx.ref.riesgoPais.length) {
    const rp = ctx.ref.riesgoPais.filter(z => z && z[1] > 0); RP = { F: rp.map(z => String(z[0]).slice(0, 10)), C: rp.map(z => Number(z[1])) }; RP.m = N.sma(RP.C, 200);
  }
  const y10 = ctx.ref && ctx.ref.y10 && ctx.ref.y10.v != null ? ctx.ref.y10.v : null;
  const pesos = PARAM.pesos[modelo === 'financiera' ? 'empresa' : modelo === 'cripto' && !esBTC && String(id).toUpperCase() !== 'ETH' ? 'criptoOtra' : modelo][horizonte];
  const calidadF = F && (modelo === 'empresa' || modelo === 'financiera') ? factoresCalidad(F, modelo) : null;
  if ((modelo === 'empresa' || modelo === 'financiera') && !F) faltan.push('los balances de la empresa (docs/fund)');
  if (modelo === 'accionAR') faltan.push('los balances (las acciones argentinas todavía no tienen calidad)');
  if (modelo === 'cripto' && !(ctx.ref && ctx.ref.mvrv)) faltan.push('el MVRV de BTC');
  const ciclo = modelo === 'cripto' ? factoresCiclo(ctx.ref) : null;
  const evalEn = i => {
    const bl = {};
    if (pesos.calidad != null) bl.calidad = bloque(calidadF || [fac('c0', 'Balances', null, null, 100, '', { falta: modelo === 'accionAR' ? 'sin balances de acciones argentinas' : 'sin balances' })]);
    if (pesos.valuacion != null) bl.valuacion = F ? bloque(factoresValuacion(F, B.C[i], y10, modelo).L) : bloque([fac('v0', 'Valuación', null, null, 100, '', { falta: 'sin balances' })]);
    if (pesos.tendencia != null) bl.tendencia = bloque(factoresTendencia(X, i));
    if (pesos.regimen != null) bl.regimen = bloque(factoresTendencia(X, i));
    if (pesos.pais != null) bl.pais = bloque(factoresPais(RP, B.F[i]));
    if (pesos.ciclo != null) bl.ciclo = bloque(ciclo);
    const t = total(bl, pesos);
    return { bl, puntaje: t.puntaje, cobertura: t.cobertura };
  };

  /* Memoria: arranca recorriendo las últimas 30 ruedas; después, un paso por cada vela nueva. */
  const idxDe = f => N.idxHasta(B.F, f);
  let prev = ctx.previo && ctx.previo.v && String(ctx.previo.v).split('.')[0] === VERSION.split('.')[0] ? clon(ctx.previo) : null;
  if (prev && prev.fecha === fecha && prev.antes !== undefined) prev = prev.antes; // otra corrida del mismo día: parte del estado anterior
  if (prev && prev.fecha > fecha) prev = null;
  // Estado guardado por otra versión del motor (de la misma mayor): sirve, pero lo que cambie hoy puede ser la regla nueva y no el mercado.
  const otraVersion = prev && prev.v && prev.v !== VERSION ? String(prev.v) : null;
  let E = prev ? clon(prev) : { sEma: null, base: null };
  if (prev) { delete E.antes; if (prev.enCartera !== enCartera) { E.base = pasarA(E.base, enCartera); E.pend = null; E.nPend = 0; } }
  const antes = prev ? clon(E) : null;
  const iPrev = prev ? idxDe(prev.fecha) : -1;
  let i0 = prev ? iPrev + 1 : u - PARAM.arranque + 1;
  if (u - i0 + 1 > PARAM.arranque) { i0 = u - PARAM.arranque + 1; E = { sEma: null, base: null }; }
  i0 = Math.max(0, i0);
  let hoyEv = null;
  for (let i = i0; i <= u; i++) {
    const ev = evalEn(i);
    if (i === u) hoyEv = ev;
    if (ev.puntaje == null || ev.cobertura < PARAM.coberturaMin) continue; // un día con datos incompletos no mueve el suavizado
    paso(E, B.F[i], ev.puntaje, enCartera, horizonte, idxDe);
  }
  if (!hoyEv) hoyEv = evalEn(u);
  const bl = hoyEv.bl;
  const bloquesOut = {};
  for (const k in pesos) { const b = bl[k]; bloquesOut[k] = { nombre: NOM_BLOQUE[k], p: b ? b.p : null, peso: pesos[k], cob: b ? b.cob : 0, factores: b ? b.factores : [] }; }
  for (const k in bl) for (const f of bl[k].factores) if (f.puntos == null && f.falta && faltan.indexOf(f.falta) < 0 && !/^(sin balances|menos de \d+ ruedas)/.test(f.falta)) faltan.push(f.falta);
  out.puntajeHoy = hoyEv.puntaje == null ? null : r1(hoyEv.puntaje);
  out.puntaje = E.sEma == null ? null : r1(E.sEma);
  out.cobertura = r2(hoyEv.cobertura);
  out.bloques = bloquesOut;
  out.precio = red(B.C[u]); out.moneda = mon;

  /* Niveles, plan y gestión. */
  const costo = (() => { if (x) { const c = Object.keys(x.cuentas).sort((p, q) => x.cuentas[q] - x.cuentas[p])[0]; if (c && cfg.costoPlataforma[c] != null) return cfg.costoPlataforma[c]; } const v = cfg.costoClase[a.clase]; return v == null ? 0.007 : v; })();
  const Nv = modelo === 'indice' ? null : niveles(B, u);
  let pl = modelo === 'indice' ? { modo: 'acumular' } : plan(B, u, Nv, horizonte, costo, prev);
  // Plan vigente: con la entrada habilitada, los niveles quedan fijos hasta que el precio sale de la zona (1 ATR arriba del techo o
  // medio ATR debajo del piso), pasan 10 ruedas o el puntaje deja de ser de compra. Así el veredicto no cambia porque se movió un soporte.
  const compraBase = E.base === 'comprar' || E.base === 'acumular';
  let pv = prev && prev.planVivo ? prev.planVivo : null;
  if (pv && (!compraBase || idxDe(fecha) - idxDe(pv.f) > PARAM.plan.vida || B.C[u] > pv.zona[1] + PARAM.plan.bandaZonaATR * (B.atr[u] || 0) || B.C[u] < pv.zona[0] - PARAM.plan.bandaPisoATR * (B.atr[u] || 0) || B.C[u] <= pv.stop)) pv = null;
  if (pv) pl = Object.assign({}, pl, { modo: pv.modo || 'retroceso', soporte: pv.soporte, zona: pv.zona, entrada: pv.entrada, stop: pv.stop, pctStop: r2((pv.entrada - pv.stop) / pv.entrada), tp1: pv.tp1, tp2: pv.tp2, rb: pv.rb, rbFalla: null, sinPlan: null, maxCompra: null, enZona: true, vigenteDesde: pv.f });
  else if (compraBase && (pl.modo === 'retroceso' || pl.modo === 'ruptura') && !pl.sinPlan && pl.enZona && pl.rb >= PARAM.plan.rbMin) pv = { f: fecha, modo: pl.modo, soporte: pl.soporte, zona: pl.zona, entrada: pl.entrada, stop: pl.stop, tp1: pl.tp1, tp2: pl.tp2, rb: pl.rb };
  E.planVivo = pv;
  const posPlan = ctx.posicion && ctx.posicion.plan ? ctx.posicion.plan : null;
  const g = enCartera && posPlan && modelo !== 'indice' ? gestion(B, u, posPlan) : null, inv = g ? invalidada(B, u, g, horizonte) : null;
  const tend = bl.tendencia || bl.regimen, t1 = tend ? tend.factores.find(f => f.k === 't1') : null;

  /* Compuertas. */
  const U = Object.assign({}, N.UMBRALES_DEF, (K && K.umbrales) || {}), amplio = modelo === 'indice' && PARAM.indicesAmplios.indexOf(subDe(a, D)) >= 0;
  // La política (motor 2.2.0; K.politica lo arma contextoDe con Config.politica): el total es el largo plazo, una acción (cedear de empresa,
  // ETF que no es índice amplio o acción argentina) tiene su tope propio y lo demás (índices amplios, cripto, oro) se limita por el máximo
  // de su clase. Los topes de la política solo frenan compras: lo que una clase tiene de más lo decide la política (Config.politica.sobre),
  // no un REDUCIR del motor. Sin política, los umbrales de siempre.
  const Pk = K && K.politica ? K.politica : null, clPol = Pk ? N.claseDe(a, { mapa: Pk.mapa || {} }, PARAM.indicesAmplios) : null, CP = Pk && Pk.clases && Pk.clases[clPol] ? Pk.clases[clPol] : null;
  const esAccion = !!CP && (clPol === 'acciones' || clPol === 'argentina') && (a.clase === 'cedear' || a.clase === 'accion'), porClase = !!CP && !esAccion;
  const xUsd = x ? (Pk && Pk.activos && Pk.activos[id] ? Pk.activos[id].usd : x.usd) : 0, deK = Pk ? ' del largo plazo' : ' de la cartera';
  const umbral = CP ? (esAccion ? Pk.topes.accion : CP.max) : amplio ? Math.max(U.activo, PARAM.umbralIndiceAmplio) : U.activo, peso = enCartera && K.totalUSD > 0 ? xUsd / K.totalUSD : 0;
  const G = [], gate = (k, dura, pasa, txt, extra) => { const o = Object.assign({ k, dura, pasa, txt }, extra || {}); G.push(o); return o; };
  const calidad = bl.calidad ? bl.calidad.p : null;
  const corta = B.n < PARAM.ruedasMin;
  if (corta) faltan.push('historial de ' + PARAM.ruedasMin + ' ruedas (hay ' + B.n + ')');
  const gDatos = gate('datos', true, out.cobertura >= PARAM.coberturaMin && !viejo && !corta, viejo ? 'el último precio es del ' + ddmm(fecha) : corta ? 'hay ' + B.n + ' ruedas de historial (hacen falta ' + PARAM.ruedasMin + ')' : 'cobertura de ' + pctT(out.cobertura) + ' (hace falta ' + pctT(PARAM.coberturaMin) + ')');
  // Índices (motor 2.1.0): se acumulan los amplios y los que tienen tendencia de fondo positiva (régimen alcista: T1 con puntos a favor);
  // los inversos, apalancados y de volatilidad no son índices para acumular.
  const noIndice = modelo === 'indice' && PARAM.etfNoIndice.indexOf(subDe(a, D)) >= 0, idxOk = amplio || !!(t1 && t1.puntos > 0);
  if (modelo === 'indice') {
    gate('producto', true, !noIndice, noIndice ? 'producto inverso o apalancado: pierde valor con el tiempo' : 'no es inverso ni apalancado');
    gate('tendencia', true, idxOk, amplio ? 'índice amplio: se acumula con cualquier tendencia' : !t1 || t1.puntos == null ? 'tendencia de fondo sin medir' : (idxOk ? 'tendencia de fondo positiva: ' : 'tendencia de fondo negativa: ') + t1.frase);
  }
  const quiebre = calidadF ? (calidad != null && calidad <= PARAM.quiebreCalidad) || (F.ttm.neto < 0 && F.ttm.fco != null && F.ttm.fco - (F.ttm.capex || 0) < 0 && F.balance && F.balance.deuda != null && F.balance.deuda - (F.balance.caja || 0) - (F.balance.invCP || 0) > 0) : false;
  const gQuiebre = gate('quiebre', true, !quiebre, quiebre ? (calidad != null && calidad <= PARAM.quiebreCalidad ? 'calidad de ' + num(calidad, 0) : 'pérdida, flujo libre negativo y deuda neta') : 'sin quiebre de calidad');
  const caidaCal = posPlan && posPlan.calidad != null && calidad != null && posPlan.calidad - calidad >= PARAM.calidadCaida;
  const gInv = gate('invalidacion', true, !inv && !caidaCal, inv ? inv.txt + ' (' + pT(g.stop) + ')' : caidaCal ? 'la calidad cayó de ' + num(posPlan.calidad, 0) + ' a ' + num(calidad, 0) + ' desde la entrada' : g ? 'stop vigente ' + pT(g.stop) + (g.tocoTp1 ? ' (subió después del objetivo 1)' : '') : 'sin plan anotado en el diario', { stop: g ? g.stop : null });
  // Con política, lo que no es una acción (índices amplios, cripto, oro) no tiene tope propio: lo frena el máximo de su clase (compuerta "politica").
  const gConc = gate('concentracion', true, porClase || peso < umbral, porClase ? 'pesa ' + pctT(peso, 1) + ' del largo plazo; sin tope propio (lo limita el máximo de su clase)' : Pk ? 'pesa ' + pctT(peso, 1) + ' del largo plazo; tope ' + pctB(umbral) + (esAccion ? ' por acción' : '') : 'pesa ' + pctT(peso, 1) + ' de la cartera; tope ' + pctT(umbral), { peso: r2(peso), umbral });
  if (Pk) {
    // La clase en su máximo o arriba: no se compra más de esa clase (COMPRAR pasa a ESPERAR y ACUMULAR a MANTENER).
    const pc = CP && K.totalUSD > 0 ? CP.valor / K.totalUSD : null, enTope = pc != null && pc >= CP.max - 0.0005;
    gate('politica', true, !enTope, !CP ? 'no entra en ninguna clase de la política' : pc == null ? 'sin largo plazo medido' : enTope ? 'la clase está en su tope (' + CP.n + ': ' + pctB(pc) + ' de ' + pctB(CP.max) + ')' : CP.n + ': ' + pctB(pc) + ' del largo plazo; máximo ' + pctB(CP.max),
      { clase: clPol, peso: pc == null ? null : Math.round(pc * 1e4) / 1e4, max: CP ? CP.max : null });
  }
  const fondoM = K && K.fondoMeses != null ? Number(K.fondoMeses) : null, fondoMeta = K && K.fondoMeta ? Number(K.fondoMeta) : 6;
  const fondo = fondoM == null ? null : fondoM < 3 ? 'bajo' : fondoM < fondoMeta ? 'mitad' : 'ok', fondoFalta = !!K && fondoM == null;
  if (fondoFalta) faltan.push('la medición del fondo de emergencia (se actualiza al abrir Inversiones en la app)');
  else if (K && K.fondoViejo) faltan.push('una medición reciente del fondo de emergencia (la última es del ' + ddmm(K.fondoFecha) + ')');
  // Sin política, el tope de cripto de los umbrales (solo las monedas). Con política lo reemplaza la compuerta de arriba, con el máximo de la
  // clase cripto, que también cuenta los cedears de ETF de bitcoin y de ether (IBIT, ETHA).
  if (!Pk) { const pesoCripto = K && K.totalUSD > 0 ? (K.clases.cripto || 0) / K.totalUSD : 0; gate('clase', true, !(modelo === 'cripto' && pesoCripto >= U.cripto), 'cripto es ' + pctT(pesoCripto) + ' de la cartera; tope ' + pctT(U.cripto)); }
  const cuchillo = t1 && t1.puntos === -2 && tend.p != null && tend.p <= PARAM.cuchilloTendencia && modelo !== 'indice';
  gate('cuchillo', true, !cuchillo, cuchillo ? 'tendencia de ' + num(tend.p, 0) + ' con la media de 200 bajando' : 'sin caída fuerte');
  const calor = K && K.totalUSD > 0 ? (K.calorUSD || 0) / K.totalUSD : 0;
  gate('calor', true, calor < cfg.calor, 'riesgo abierto de ' + pctT(calor, 1) + deK + '; tope ' + pctT(cfg.calor));
  gate('calidad', true, !(calidadF && calidad != null && calidad < PARAM.calidadMinComprar), calidad == null ? 'sin calidad' : 'calidad de ' + num(calidad, 0));
  // Blandas
  const rbOk = modelo === 'indice' || ((pl.modo === 'retroceso' || pl.modo === 'ruptura') && !pl.sinPlan && pl.rb >= PARAM.plan.rbMin && pl.enZona);
  gate('rb', false, rbOk, modelo === 'indice' ? 'sin stop: acumula' : !pl.modo ? 'sin plan: ' + pl.motivo : pl.modo === 'giro' ? 'tendencia bajista: hace falta el giro' : pl.sinPlan ? 'sin plan: ' + pl.sinPlan : pl.rbFalla ? 'la resistencia de ' + pT(pl.rbFalla.resistencia) + ' deja una relación de ' + num(pl.rb, 1) + ' (hace falta 2)' : !pl.enZona ? 'fuera de la zona de entrada (' + pT(pl.zona[0]) + '–' + pT(pl.zona[1]) + ')' : 'relación riesgo/beneficio de ' + num(pl.rb, 1));
  const res = ctx.resultados || null, fRes = res && res.fecha ? res.fecha : null, ruedasRes = fRes && fRes >= hoy ? habilesEntre(hoy, fRes) : null;
  if ((modelo === 'empresa' || modelo === 'financiera') && cfg.esperarResultados !== false) {
    if (res && res.estado === 'falla') faltan.push('la fecha de resultados (Nasdaq no respondió)');
    gate('evento', false, !(ruedasRes != null && ruedasRes <= PARAM.eventoRuedas), fRes ? 'resultados el ' + ddmm(fRes) + (ruedasRes != null ? ' (en ' + ruedasRes + ' ruedas)' : '') : 'sin fecha de resultados cercana', { fecha: fRes });
  }
  // Brecha del cedear: dólar implícito contra el CCL del mismo día. La especie en dólares (D) se compara con la paridad directa
  // (precio × ratio / acción = 1): contra el CCL daba −99,9% y la dejaba sin veredicto.
  let brecha = null, cclImpl = null;
  if (a.clase === 'cedear' && Number(a.ratio) > 0 && D.serie && D.serie.length && D.sub && D.sub.serie) {
    const S2 = {}; for (const z of D.sub.serie) S2[z[0]] = z[1];
    for (let i = D.serie.length - 1; i >= Math.max(0, D.serie.length - 10); i--) { const f = D.serie[i][0]; if (S2[f]) { cclImpl = D.serie[i][4] * Number(a.ratio) / S2[f]; const cc = a.moneda === 'USD' ? 1 : ctx.ref && ctx.ref.ccl ? cierreEn(ctx.ref.ccl.map(z => z[0]), ctx.ref.ccl.map(z => z[1]), f) : null; if (cc) brecha = cclImpl / cc - 1; break; } }
    if (brecha != null && Math.abs(brecha) > PARAM.brechaDudosa) faltan.push('un ratio o precio confiable del cedear (brecha de ' + pctT(brecha) + ')');
    gate('brecha', false, !(brecha != null && brecha > PARAM.brechaMax), brecha == null ? 'sin brecha calculada' : a.moneda === 'USD' ? 'precio ' + pctT(brecha, 1) + ' contra la paridad' : 'dólar implícito ' + pctT(brecha, 1) + ' contra el CCL', { brecha: r2(brecha) });
  } else if (a.clase === 'cedear' && !(Number(a.ratio) > 0)) faltan.push('el ratio del cedear');

  /* Tamaño. */
  const local = a.moneda === 'USD' ? 'USD' : 'ARS', pLoc = ctx.precioLocal && ctx.precioLocal[1] > 0 ? Number(ctx.precioLocal[1]) / (Number(a.base) || 1) : null;
  let volumenUSD = null;
  if ((a.clase === 'cedear' || a.clase === 'accion') && D.serie && D.serie.length > 20 && ctx.mep > 0) { const L = D.serie.slice(-20); volumenUSD = L.reduce((s, z) => s + (Number(z[5]) || 0) * z[4], 0) / 20 / ctx.mep; }
  const entradaT = modelo === 'indice' ? B.C[u] : pl.entrada, stopT = modelo === 'indice' ? null : pl.stop;
  // Con política, el efectivo de las cuentas de inversión cuenta sin la parte asignada a emergencia o a previsibles: esa plata no es para comprar.
  const efectivo = K ? (Pk && Pk.efectivoUSD != null ? Math.max(0, Pk.efectivoUSD) : K.efectivoUSD || 0) : 0;
  const liq = K ? (fondo === 'bajo' ? efectivo : (K.liquidezInvertibleUSD == null ? null : Math.max(0, K.liquidezInvertibleUSD) + efectivo)) : null;
  const plat = x ? Object.keys(x.cuentas).sort((p, q) => x.cuentas[q] - x.cuentas[p])[0] : null;
  if (Pk && !(Pk.finUSD > 0) && (plat || modelo === 'cripto')) faltan.push('el patrimonio financiero, para medir el tope por plataforma (se mide al abrir Inversiones en la app, con los saldos del balance)');
  const TAM = (modelo === 'indice' || (entradaT > 0 && stopT > 0 && entradaT > stopT)) ? tamano({ cfg, cartera: K, fondo, regimen: regimenGral, refNom: modelo === 'cripto' ? 'BTC' : 'SPY', indice: modelo === 'indice', entrada: entradaT, stop: stopT, costo,
    umbral, valorActual: xUsd, clase: modelo === 'cripto' ? 'cripto' : a.clase, umbralCripto: U.cripto, plataforma: plat, umbralPlat: U.plataforma, liquidezUSD: liq, volumenUSD, politica: Pk, clasePol: CP, esAccion,
    precioLocal: modelo === 'indice' || a.clase === 'cedear' || a.clase === 'accion' ? pLoc : B.C[u], local: a.clase === 'cedear' || a.clase === 'accion' ? local : 'USD', mep: ctx.mep }) : null;
  if (TAM && !TAM.sin && TAM.porRiesgo > 0 && volumenUSD != null) gate('liquidez', false, PARAM.volumenTope * volumenUSD >= PARAM.liquidezMin * TAM.porRiesgo, 'volumen medio en BYMA de US$ ' + num(volumenUSD / 1000, 0) + ' mil por día');
  const gFondo = gate('fondo', true, !fondoFalta && !(fondo === 'bajo' && TAM && !TAM.sin && TAM.posUSD < 1), fondoFalta ? 'falta medir el fondo de emergencia: cargá los saldos y la meta de emergencia (se mide al abrir Inversiones en la app)' : fondoM == null ? 'sin medir (sin cartera)' : 'el fondo de emergencia cubre ' + num(fondoM, 1) + ' meses (meta ' + num(fondoMeta, 0) + ')' + (fondo === 'bajo' ? ': solo se compra rotando lo invertido' : ''));

  const sinMargen = !!(TAM && !TAM.sin && TAM.posUSD < 1);
  gate('tamano', true, !sinMargen, sinMargen ? 'sin margen para comprar (límite: ' + TAM.limitanteTxt + ')' : TAM && !TAM.sin ? 'tamaño posible de US$ ' + NUCLEO.numAR(TAM.posUSD, 0) : 'sin tamaño calculado');

  /* Veredicto final: el estado por puntaje, con las compuertas. */
  let est = E.base || (enCartera ? 'mantener' : 'esperar'), motivo = 'puntaje';
  if (modelo === 'indice') { est = idxOk ? (enCartera ? 'acumular' : 'comprar') : (enCartera ? 'mantener' : 'esperar'); motivo = idxOk ? 'índice' : 'tendencia'; }
  const bajar = e => { const i = ORDEN_CARTERA.indexOf(e); return i > 0 ? ORDEN_CARTERA[i - 1] : e; };
  const compra = () => est === 'comprar' || est === 'acumular';
  const frenar = k => { if (est === 'comprar') { est = 'esperar'; motivo = k; } else if (est === 'acumular') { est = 'mantener'; motivo = k; } };
  if (!gDatos.pasa) { est = 'esperar'; motivo = 'datos'; }
  if (!gQuiebre.pasa) { est = enCartera ? bajar(est === 'esperar' && motivo === 'datos' ? 'esperar' : est) : 'evitar'; motivo = 'quiebre'; }
  if (noIndice) { est = enCartera ? 'reducir' : 'evitar'; motivo = 'producto'; }
  if (!gInv.pasa) { est = 'vender'; motivo = 'invalidacion'; }
  if (enCartera && !porClase && umbral > 0 && peso >= umbral * PARAM.concentracionReducir && ORDEN_CARTERA.indexOf(est) > ORDEN_CARTERA.indexOf('reducir')) { est = 'reducir'; motivo = 'concentracion'; }
  if (compra()) {
    // El fondo de emergencia va al final: si además falla otra cosa (la relación riesgo/beneficio, el evento…), ese es el motivo que se
    // muestra. Medir el fondo no alcanzaría para comprar.
    for (const k of ['concentracion', 'politica', 'clase', 'cuchillo', 'calor', 'calidad', 'rb', 'tamano', 'evento', 'brecha', 'liquidez', 'fondo']) {
      const o = G.find(z => z.k === k); if (!o || o.pasa) continue;
      if (k === 'concentracion' && est === 'comprar') continue;
      frenar(k); break;
    }
    // "Ya pesa cerca del tope": para un activo con tope propio. Lo que se limita por su clase suma hasta el máximo de la clase, con el tramo recortado.
    if (est === 'acumular' && !porClase && peso >= PARAM.pesoMaxAcumular * umbral) frenar('peso');
  }
  out.estado = est; out.veredicto = GRUPO[est]; out.etiqueta = ETIQUETA[est]; out.motivo = motivo;
  out.compuertas = G.map(z => Object.assign({}, z));
  out.regimen = { de: modelo === 'cripto' ? 'BTC' : 'SPY', alcista: regimenGral > 0 ? true : regimenGral < 0 ? false : null };

  /* Niveles para mostrar y traducción a pesos. */
  let enPesos = null;
  if (a.clase === 'cedear' && cclImpl > 0 && Number(a.ratio) > 0) enPesos = { tipo: 'cedear', k: cclImpl / Number(a.ratio), ccl: red(cclImpl), ratio: Number(a.ratio) };
  else if (a.clase === 'accion' && ctx.ref && ctx.ref.ccl && ctx.ref.ccl.length) { const c = ctx.ref.ccl[ctx.ref.ccl.length - 1][1]; if (c > 0) enPesos = { tipo: 'accion', k: c, ccl: red(c) }; }
  const aPesos = v => enPesos && v != null ? Math.round(v * enPesos.k * 100) / 100 : null;
  out.niveles = Nv ? { moneda: mon, de: SB.nombre, precio: red(B.C[u]), atr: Nv.atr, atrPct: r2(Nv.atr / B.C[u] * 100) / 100, media50: red(B.s50[u]), media200: red(B.s200[u]),
    soportes: Nv.soportes.slice(0, 3).map(s => ({ p: s.p, fuerza: s.fuerza, fuerte: s.fuerte, de: s.de })), resistencias: Nv.resistencias.slice(0, 3).map(s => ({ p: s.p, fuerza: s.fuerza, fuerte: s.fuerte, de: s.de })) } : null;
  out.plan = modelo === 'indice' ? { modo: 'acumular' } : clon(pl);
  if (out.plan) { delete out.plan.W; if (enPesos && out.plan.zona) out.plan.enPesos = { zona: out.plan.zona.map(aPesos), stop: aPesos(out.plan.stop), tp1: aPesos(out.plan.tp1), tp2: aPesos(out.plan.tp2), maxCompra: aPesos(out.plan.maxCompra), ccl: enPesos.ccl, tipo: enPesos.tipo }; }
  out.gestion = g ? { stop: g.stop, tocoTp1: g.tocoTp1, de: posPlan.de, stopPesos: aPesos(g.stop), tp1: posPlan.tp1 || null } : null;
  out.tamano = TAM;
  out.brecha = brecha == null ? null : r2(brecha * 1000) / 1000;

  /* Tesis, riesgos, acción y regla para avisar. */
  out.tesis = tesis(bloquesOut, pesos);
  if (modelo === 'indice') {
    if (noIndice) out.tesis.enContra.unshift('producto inverso o apalancado: pierde valor con el tiempo'); else if (amplio) out.tesis.aFavor.unshift('índice amplio: se acumula con cualquier tendencia');
    out.tesis.resumen = noIndice ? 'Producto inverso o apalancado: no es un índice para acumular.' : amplio ? 'Índice amplio: se acumula siempre.' : idxOk ? 'Tendencia de fondo positiva: se acumula.' : 'Tendencia de fondo negativa: espera.';
  }
  out.riesgos = modelo === 'indice' ? riesgosIndice(t1, { noIndice, amplio, idxOk, enCartera, regimenGral, peso, umbral, deK, porClase }) : sensibilidad(bloquesOut, pesos, E, enCartera, est, { B, u, g, peso, umbral, ruedasRes, fRes, pl, deK, porClase });
  // Qué lo cambiaría, por la política: la clase en su tope (lo que frena la compra) o a menos de dos puntos de su máximo.
  { const gp = G.filter(z => z.k === 'politica')[0];
    if (gp && gp.peso != null && gp.max != null && CP) {
      if (!gp.pasa && motivo === 'politica') out.riesgos.unshift({ k: 'politica', si: 'Si ' + CP.n + ' baja de ' + pctB(gp.max) + ' del largo plazo (hoy ' + pctB(gp.peso) + '), vuelve a ' + (enCartera ? 'ACUMULAR' : 'COMPRAR'), pasaA: enCartera ? 'acumular' : 'comprar' });
      else if (gp.pasa && gp.peso >= gp.max - 0.02 && (est === 'comprar' || est === 'acumular')) out.riesgos.push({ k: 'politica', si: 'Con ' + CP.n + ' en ' + pctB(gp.max) + ' del largo plazo deja de sumar (hoy ' + pctB(gp.peso) + ')', pasaA: enCartera ? 'mantener' : 'esperar' });
    } }
  out.accion = accionTxt(out, pl, g, inv, { enPesos, aPesos, peso, umbral, x, xUsd, K, est, fRes, amplio, deK });
  out.regla = reglaDe(out, pl, g, est);
  if (calidadF && calidad != null) out.calidadHoy = calidad;

  /* Memoria y cambio. */
  const finalAntes = prev ? prev.final : null, bueno = prev ? (prev.ultBueno !== undefined ? prev.ultBueno : prev.final) : null;
  const cambio = finalAntes && finalAntes !== est ? { de: finalAntes, a: est, motivo, deBueno: bueno || null } : null;
  if (cambio && otraVersion) cambio.version = otraVersion;
  E.ultBueno = motivo === 'datos' ? bueno || null : est; E.tipo = (D.sub && D.sub.tipo) || null;
  E.final = est; E.finalDesde = cambio ? fecha : prev ? prev.finalDesde || prev.desde || fecha : est === E.base ? E.desde || fecha : fecha;
  E.enZona = !!pl.enZona; E.enCartera = enCartera; E.v = VERSION; E.fecha = fecha; E.antes = antes;
  out.desde = E.finalDesde; out.cambio = cambio;
  out.memoria = { sEma: r2(E.sEma), base: E.base, pend: E.pend || null, nPend: E.nPend || 0, confirmar: horizonte === 'largo' ? PARAM.confirmarLargo : PARAM.confirmar };
  out.estadoMotor = redondearEstado(E);
  return out;
}
/* ───────── Los tres plazos ───────── */
// Fuera de la cartera, el principal sale de mediano y largo (a igual veredicto, mediano). El corto plazo es solo información: en el
// backtest no dejó ganancia después de costos (0,19 R por operación; 0,08 fuera de la muestra). No es el principal ni avisa, salvo que
// sea el plazo de una posición del diario (y ahí tampoco avisa un COMPRAR o un ACUMULAR).
const PLAZO_PREF = ['mediano', 'largo'];
const RANGO_ENTRADA = { comprar: 0, acumular: 0, mantener: 1, esperar: 2, reducir: 3, evitar: 4, vender: 4, sin: 5 };
const yLista = L => L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' y ' + L[L.length - 1];
/** "a mediano y largo plazo". */
const aPlazo = L => 'a ' + yLista(L) + ' plazo';
/** Lo propio de cada plazo: sin los niveles ni los factores (son los mismos en los tres; cambian los pesos de los bloques). */
function compacto(o) {
  const c = {};
  for (const k of ['estado', 'veredicto', 'etiqueta', 'motivo', 'puntaje', 'puntajeHoy', 'desde', 'cambio', 'accion', 'plan', 'gestion', 'tamano', 'regla', 'tesis', 'riesgos', 'compuertas', 'memoria']) if (o[k] !== undefined) c[k] = clon(o[k]);
  if (o.bloques) { c.bloques = {}; for (const k in o.bloques) c.bloques[k] = { p: o.bloques[k].p, peso: o.bloques[k].peso }; }
  return c;
}
/** "Comprar a mediano y largo plazo; esperar a corto plazo." (primero el principal). R: salida de cada plazo. */
function resumenTxt(R, ppal) {
  const G = [], de = {};
  for (const h of [ppal].concat(HORIZONTES.filter(x => x !== ppal))) { const e = R[h].estado; if (!de[e]) { de[e] = []; G.push(e); } de[e].push(h); }
  if (G.length === 1) return (CORTO[G[0]] || G[0]) + ' en los tres plazos.';
  return G.map((e, i) => { const t = (CORTO[e] || e).toLowerCase() + ' ' + aPlazo(HORIZONTES.filter(h => de[e].indexOf(h) >= 0)); return i ? t : t.charAt(0).toUpperCase() + t.slice(1); }).join('; ') + '.';
}
/**
 * Veredicto en los tres plazos (corto, mediano y largo), cada uno con su memoria, su plan, su stop y su tamaño: las reglas de
 * cada plazo son las de evaluarHz. La salida es la del plazo principal, con los tres en `horizontes`, el resumen y los cambios.
 * Principal: el de la posición abierta del diario (ctx.horizonte); si no hay, en la cartera el de Config.motor (mediano) y fuera de
 * ella el mejor para entrar entre mediano y largo (COMPRAR antes que ESPERAR y EVITAR; a igual veredicto, mediano). El corto es información.
 * Estado (previo y estadoMotor): { v, tipo, hz: { corto, mediano, largo } }.
 */
function evaluar(ctx) {
  const cfg = cfgDe(ctx.config), pv = ctx.previo || null;
  const P = pv && pv.hz && String(pv.v || '').split('.')[0] === VERSION.split('.')[0] ? pv.hz : {};
  const serie = conTipo(ctx.serie, pv), R = {};
  for (const h of HORIZONTES) R[h] = evaluarHz(Object.assign({}, ctx, { horizonte: h, serie, previo: P[h] || null }));
  const pos = HORIZONTES.indexOf(ctx.horizonte) >= 0 ? ctx.horizonte : null, enCartera = !!R.mediano.enCartera;
  let ppal = pos || (enCartera ? (HORIZONTES.indexOf(cfg.horizonteDef) >= 0 ? cfg.horizonteDef : 'mediano') : null);
  if (!ppal) for (const h of PLAZO_PREF) if (!ppal || RANGO_ENTRADA[R[h].estado] < RANGO_ENTRADA[R[ppal].estado]) ppal = h;
  const o = clon(R[ppal]); delete o.estadoMotor;
  const igual = HORIZONTES.filter(h => R[h].estado === o.estado);
  o.porPosicion = !!pos;
  o.horizontes = {}; for (const h of HORIZONTES) o.horizontes[h] = compacto(R[h]);
  o.resumen = { estado: o.estado, hz: pos ? [pos] : igual, todos: !pos && igual.length === HORIZONTES.length, txt: resumenTxt(R, ppal) };
  o.cambios = [];
  for (const h of HORIZONTES) if (R[h].cambio) o.cambios.push(Object.assign({ h }, R[h].cambio, { avisa: cambioAvisable(R[h]) && (!pos || h === pos) && !(h === 'corto' && (pos !== 'corto' || GRUPO[R[h].cambio.a] === 'COMPRAR')) }));
  const E = {}; let hay = false;
  for (const h of HORIZONTES) if (R[h].estadoMotor) { E[h] = R[h].estadoMotor; hay = true; }
  if (hay) o.estadoMotor = { v: VERSION, tipo: (E[ppal] || E.mediano || {}).tipo || null, hz: E };
  return o;
}
/**
 * Aviso de los cambios de veredicto: los que avisan (cambioAvisable) en cualquiera de los tres plazos; con una posición del diario,
 * solo los de su plazo. { titulo, cuerpo } o null.
 */
function avisoDe(o) {
  const L = ((o && o.cambios) || []).filter(c => c.avisa); if (!L.length) return null;
  const por = k => { const G = [], M = {}; for (const c of L) { const e = k(c); if (!M[e]) { M[e] = []; G.push(e); } M[e].push(c.h); } return G.map(e => ({ e, hz: M[e] })); };
  return { titulo: o.activo + ': ' + por(c => c.a).map(g => ETIQUETA[g.e] + ' ' + aPlazo(g.hz)).join(' · '),
    cuerpo: 'Antes: ' + por(c => c.deBueno || c.de).map(g => ETIQUETA[g.e] + (L.length > 1 ? ' (' + yLista(g.hz) + ')' : '')).join('; ') + '. El plan y el motivo están en Análisis.' };
}
function redondearEstado(E) { const o = clon(E); if (o.sEma != null) o.sEma = Math.round(o.sEma * 1e4) / 1e4; if (o.antes && o.antes.sEma != null) o.antes.sEma = Math.round(o.antes.sEma * 1e4) / 1e4; if (o.antes) delete o.antes.antes; return o; }
function sinDatos(out, txt) { return { estado: 'esperar', veredicto: 'ESPERAR', etiqueta: ETIQUETA.esperar, motivo: 'datos', accion: txt, puntaje: null, cobertura: 0, bloques: {}, compuertas: [{ k: 'datos', dura: true, pasa: false, txt }], tesis: { aFavor: [], enContra: [], resumen: '' }, riesgos: [], memoria: null }; }

/** Los tres factores que más empujan a favor y en contra, con su número. */
function tesis(bloques, pesos) {
  const L = [];
  for (const k in bloques) { const b = bloques[k]; if (b.p == null) continue; const wf = b.factores.reduce((s, f) => s + (f.puntos != null ? f.peso : 0), 0); for (const f of b.factores) if (f.puntos != null && f.puntos !== 0 && f.frase) L.push({ k: f.k, bloque: k, frase: f.frase, impacto: pesos[k] * f.peso / wf * f.puntos }); }
  const aFavor = L.filter(z => z.impacto > 0).sort((p, q) => q.impacto - p.impacto).slice(0, 3).map(z => z.frase), enContra = L.filter(z => z.impacto < 0).sort((p, q) => p.impacto - q.impacto).slice(0, 3).map(z => z.frase);
  const bs = Object.keys(bloques).filter(k => bloques[k].p != null).map(k => ({ k, p: bloques[k].p, w: bloques[k].peso }));
  const mas = bs.filter(b => b.p > 0).sort((p, q) => q.p * q.w - p.p * p.w)[0], menos = bs.filter(b => b.p < 0).sort((p, q) => p.p * p.w - q.p * q.w)[0];
  const resumen = [mas ? 'Lo sostiene ' + NOM_BLOQUE[mas.k].toLowerCase() + ' (' + (mas.p > 0 ? '+' : '') + num(mas.p, 0) + ')' : '', menos ? 'lo frena ' + NOM_BLOQUE[menos.k].toLowerCase() + ' (' + num(menos.p, 0) + ')' : ''].filter(Boolean).join('; ');
  return { aFavor, enContra, resumen: resumen ? resumen.charAt(0).toUpperCase() + resumen.slice(1) + '.' : '' };
}
/** Texto del corte que cambia los puntos de un factor (dir −1: baja un escalón; +1: sube). */
function condicion(f, dir) {
  const p = f.puntos, nuevo = p + dir;
  if (nuevo < -2 || nuevo > 2) return null;
  if (f.k === 't1' && f.media > 0) {
    const m = f.media, b = PARAM.banda200;
    if (dir < 0) return p === 2 ? 'si la media de 200 (' + pT(m) + ') empieza a bajar' : p === 1 ? 'si cierra a menos de 2% de la media de 200 (debajo de ' + pT(m * (1 + b)) + ')' : p === 0 ? 'si cierra debajo de ' + pT(m * (1 - b)) + ' (2% bajo la media de 200)' : p === -1 ? 'si la media de 200 empieza a bajar' : null;
    return p === -2 ? 'si la media de 200 (' + pT(m) + ') empieza a subir' : p === -1 ? 'si cierra sobre ' + pT(m * (1 - b)) + ' (a menos de 2% de la media de 200)' : p === 0 ? 'si cierra sobre ' + pT(m * (1 + b)) + ' (2% sobre la media de 200)' : p === 1 ? 'si la media de 200 empieza a subir' : null;
  }
  if (!f.cortes) return null;
  const idx = dir < 0 ? 2 - p : 1 - p; // corte que separa el escalón actual del nuevo
  if (idx < 0 || idx > 3) return null;
  const c = f.cortes[idx], fm = v => f.fmt === 'pct' ? pctT(v) : f.fmt === 'pp' ? ppT(v) : f.fmt === 'veces' ? vecesT(v) : f.fmt === 'max52' ? pT(v * f.max) + ' (' + pctT(v) + ' del máximo)' : num(v, 2);
  const peor = (dir < 0) !== !!f.bajo; // el valor baja (o sube si menor es mejor)
  if (f.fmt === 'max52') return dir < 0 ? 'si cae debajo de ' + fm(c) : 'si cierra sobre ' + fm(c);
  return 'si ' + f.nombre.toLowerCase() + (peor ? ' baja de ' : ' pasa ') + fm(c);
}
/** Próximo umbral desde un estado: el más cercano al puntaje suavizado, hacia arriba o hacia abajo. */
function umbralesDeEstado(base, enCartera) {
  const U = PARAM.fuera, V = PARAM.cartera;
  const T = enCartera ? { acumular: [[V.acumularSale, -1, 'mantener']], mantener: [[V.acumular, 1, 'acumular'], [V.esperar, -1, 'esperar']], esperar: [[V.esperarSale, 1, 'mantener'], [V.reducir, -1, 'reducir']],
    reducir: [[V.reducirSale, 1, 'esperar'], [V.vender, -1, 'vender']], vender: [[V.venderSale, 1, 'reducir']] }
    : { comprar: [[U.comprarSale, -1, 'esperar']], esperar: [[U.comprar, 1, 'comprar'], [U.evitar, -1, 'evitar']], evitar: [[U.evitarSale, 1, 'esperar']] };
  return T[base] || [];
}
/** Qué lo cambia: cada factor un escalón arriba o abajo (primero los que cruzan un umbral) y las compuertas a punto de activarse. */
function sensibilidad(bloques, pesos, E, enCartera, est, o) {
  const L = [], base = E.base, s0 = E.sEma == null ? 0 : E.sEma, ums = base ? umbralesDeEstado(base, enCartera) : [];
  const um = ums.slice().sort((p, q) => Math.abs(p[0] - s0) - Math.abs(q[0] - s0))[0];
  if (base) for (const k in bloques) {
    const b = bloques[k]; if (b.p == null) continue;
    for (const f of b.factores) {
      if (f.puntos == null) continue;
      for (const dir of [-1, 1]) {
        const txt = condicion(f, dir); if (!txt) continue;
        const pts = f.puntos; f.puntos = pts + dir;
        const nb = {}; for (const kk in bloques) nb[kk] = kk === k ? bloque(bloques[kk].factores) : { p: bloques[kk].p, cob: bloques[kk].cob };
        const t = total(nb, pesos); f.puntos = pts;
        if (t.puntaje == null) continue;
        const a = porPuntaje(t.puntaje, base, enCartera), cruza = a !== base;
        if (cruza || (um && Math.sign(t.puntaje - s0) === um[1])) L.push({ k: f.k, si: txt, puntaje: t.puntaje, pasaA: cruza ? a : um[2], cruza, d: cruza ? Math.abs(t.puntaje - s0) : -Math.abs(t.puntaje - s0) });
      }
    }
  }
  const cr = L.filter(z => z.cruza).sort((p, q) => p.d - q.d), nc = L.filter(z => !z.cruza).sort((p, q) => p.d - q.d);
  const out = cr.slice(0, 3).map(z => ({ k: z.k, si: z.si + ', el puntaje pasa a ' + num(z.puntaje, 0) + ' y, sostenido, a ' + ETIQUETA[z.pasaA], pasaA: z.pasaA }));
  if (out.length < 2 && um) for (const z of nc.slice(0, 2 - out.length)) out.push({ k: z.k, si: z.si + ', el puntaje pasa a ' + num(z.puntaje, 0) + ' (' + ETIQUETA[um[2]] + ' pide ' + (um[1] > 0 ? 'al menos ' : 'menos de ') + num(um[0], 0) + ' sostenido)', pasaA: um[2] });
  if (o.g && o.g.stop > 0 && o.B.C[o.u] - o.g.stop <= (o.B.atr[o.u] || 0)) out.unshift({ k: 'stop', si: 'Si cierra dos ruedas debajo de ' + pT(o.g.stop) + ' (el stop), pasa a VENDER', pasaA: 'vender' });
  else if (o.pl && o.pl.modo === 'retroceso' && !o.pl.sinPlan && !o.pl.enZona && (est === 'esperar' || est === 'comprar' || est === 'mantener')) out.push({ k: 'zona', si: 'Si retrocede a la zona ' + pT(o.pl.zona[0]) + '–' + NUCLEO.fmtP(o.pl.zona[1]) + ' con el puntaje de compra, la entrada queda habilitada', pasaA: 'comprar' });
  else if (o.pl && o.pl.modo === 'giro' && o.pl.disparo) out.push({ k: 'giro', si: 'Si da ' + o.pl.disparoTxt.replace(/^cierre/, 'un cierre') + ', la tendencia deja de ser bajista para el plan', pasaA: null });
  if (!o.porClase && o.peso > 0 && o.peso >= o.umbral - 0.02 && o.peso < o.umbral) out.push({ k: 'concentracion', si: 'Con ' + pctT(o.umbral) + (o.deK || ' de la cartera') + ' deja de sumar (hoy ' + pctT(o.peso, 1) + ')', pasaA: 'mantener' });
  if (o.fRes && o.ruedasRes != null && o.ruedasRes > PARAM.eventoRuedas && o.ruedasRes <= 8) out.push({ k: 'evento', si: 'Desde 5 ruedas antes de los resultados del ' + ddmm(o.fRes) + ', las compras nuevas esperan', pasaA: 'esperar' });
  return out.map(z => Object.assign(z, { si: z.si.charAt(0).toUpperCase() + z.si.slice(1) }));
}
/**
 * Qué cambia el veredicto de un índice: la tendencia de fondo (la media de 200 con banda de 2% y 3 cierres seguidos). En los amplios
 * no cambia (se acumulan siempre; en régimen bajista, compras a la mitad) y en los inversos y apalancados tampoco.
 */
function riesgosIndice(t1, X) {
  const out = [], m = t1 && t1.media > 0 ? t1.media : null, b = PARAM.banda200, n = PARAM.cierresRegimen;
  if (X.noIndice) out.push({ k: 'producto', si: 'No cambia con el precio: es un producto inverso o apalancado, que pierde valor con el tiempo', pasaA: null });
  else if (X.amplio) out.push({ k: 'regimen', si: 'Es un índice amplio: se acumula con cualquier tendencia. ' + (X.regimenGral < 0 ? 'Cuando el S&P 500 (SPY) vuelva a régimen alcista, las compras dejan de ir a la mitad' : 'Si el S&P 500 (SPY) pasa a régimen bajista, las compras van a la mitad'), pasaA: null });
  else if (m && X.idxOk) out.push({ k: 't1', si: 'Si cierra ' + n + ' ruedas seguidas debajo de ' + pT(m * (1 - b)) + ' (2% bajo la media de 200), la tendencia de fondo pasa a negativa y el veredicto, a ' + ETIQUETA[X.enCartera ? 'mantener' : 'esperar'], pasaA: X.enCartera ? 'mantener' : 'esperar' });
  else if (m) out.push({ k: 't1', si: 'Si cierra ' + n + ' ruedas seguidas sobre ' + pT(m * (1 + b)) + ' (2% sobre la media de 200), la tendencia de fondo pasa a positiva y el veredicto, a ' + ETIQUETA[X.enCartera ? 'acumular' : 'comprar'], pasaA: X.enCartera ? 'acumular' : 'comprar' });
  if (!X.noIndice && !X.porClase && X.peso > 0 && X.peso >= X.umbral - 0.02 && X.peso < X.umbral) out.push({ k: 'concentracion', si: 'Con ' + pctT(X.umbral) + (X.deK || ' de la cartera') + ' deja de sumar (hoy ' + pctT(X.peso, 1) + ')', pasaA: 'mantener' });
  return out;
}
function accionTxt(o, pl, g, inv, X) {
  const est = o.estado, ps = (v) => X.enPesos && v != null ? ' ($ ' + NUCLEO.fmtP(X.aPesos(v)) + ')' : '', rango = (a, b) => pT(a) + '–' + NUCLEO.fmtP(b) + (X.enPesos ? ' ($ ' + NUCLEO.fmtP(X.aPesos(a)) + '–' + NUCLEO.fmtP(X.aPesos(b)) + ')' : '');
  const t = o.tamano && !o.tamano.sin && o.tamano.posUSD > 0 ? ' Hasta US$ ' + NUCLEO.numAR(o.tamano.posUSD, 0) + (o.tamano.cantidad > 0 ? ' (' + NUCLEO.numAR(o.tamano.cantidad, o.tamano.cantidad < 10 ? 4 : 0) + (o.enPesos ? '' : '') + ')' : '') + '.' : '';
  const stopTxt = pl && pl.stop ? ' Stop ' + pT(pl.stop) + ps(pl.stop) + ' (dos cierres debajo)' : '';
  if (o.modelo === 'indice') {
    if (est === 'comprar' || est === 'acumular') return (est === 'comprar' ? 'Comprar' : 'Sumar') + ' por tramos: ' + (X.amplio ? 'el índice amplio se acumula siempre' : 'tendencia de fondo positiva') + (o.regimen.alcista === false ? ', más chico con el S&P 500 en régimen bajista' : '') + '.' + t;
    if (o.motivo === 'producto') return (est === 'reducir' ? 'Vender la mitad: ' : 'No entrar: ') + motivoTxt(o) + '.';
    if (est === 'reducir') return 'Vender hasta bajar al ' + pctT(X.umbral) + X.deK + ' (hoy ' + pctT(X.peso, 1) + '): unos US$ ' + NUCLEO.numAR(Math.max(0, X.xUsd - X.umbral * X.K.totalUSD), 0) + '.';
    return (o.enCartera ? 'Mantener sin sumar: ' : 'Esperar: ') + motivoTxt(o) + '.';
  }
  switch (est) {
    case 'comprar': case 'acumular': {
      const verbo = est === 'comprar' ? 'comprar' : 'sumar', sigue = pl.vigenteDesde && pl.vigenteDesde !== o.fecha ? 'Sigue la entrada del ' + ddmm(pl.vigenteDesde) + ': ' : '';
      const que = pl.modo === 'ruptura' ? verbo + ' la ruptura de ' + pT(pl.soporte) + ' (cerró arriba con volumen), hasta ' + pT(pl.zona[1]) + ps(pl.zona[1]) : verbo + ' entre ' + rango(pl.zona[0], pl.zona[1]);
      return (sigue ? sigue + que : que.charAt(0).toUpperCase() + que.slice(1)) + '.' + stopTxt + ', objetivo ' + pT(pl.tp1) + ps(pl.tp1) + '.' + t;
    }
    case 'evitar': return 'No entrar: ' + motivoTxt(o) + '.';
    case 'vender': return o.motivo === 'invalidacion' ? 'Vender todo: ' + (inv ? inv.txt + ' (' + pT(g.stop) + ')' : 'se rompió la tesis') + '.' : 'Vender todo: ' + motivoTxt(o) + '.';
    case 'reducir': return o.motivo === 'concentracion' ? 'Vender hasta bajar al ' + pctT(X.umbral) + X.deK + ' (hoy ' + pctT(X.peso, 1) + '): unos US$ ' + NUCLEO.numAR(Math.max(0, X.xUsd - X.umbral * X.K.totalUSD), 0) + '.' : 'Vender la mitad: ' + motivoTxt(o) + '.';
    case 'mantener': return 'Mantener' + (o.motivo !== 'puntaje' ? ' sin sumar: ' + motivoTxt(o) : '') + '.' + (g ? ' Invalidación ' + pT(g.stop) + ps(g.stop) + ' (dos cierres debajo).' : pl && pl.stop && !pl.sinPlan ? ' Stop sugerido ' + pT(pl.stop) + ps(pl.stop) + '.' : '');
    default: return (o.enCartera ? 'Mantener sin sumar: ' : 'Esperar: ') + motivoTxt(o) + '.' + (o.enCartera && g ? ' Invalidación ' + pT(g.stop) + ps(g.stop) + '.' : '');
  }
}
function motivoTxt(o) {
  const G = k => (o.compuertas || []).find(z => z.k === k) || {}, pl = o.plan || {};
  switch (o.motivo) {
    case 'datos': return 'faltan datos (' + (o.faltan.slice(0, 3).join(', ') || G('datos').txt) + ')';
    case 'quiebre': return 'se rompió la calidad (' + G('quiebre').txt + ')';
    case 'concentracion': return G('concentracion').txt;
    case 'peso': return 'ya pesa ' + pctT(G('concentracion').peso, 1) + (G('politica').k ? ' del largo plazo' : ' de la cartera') + ', cerca del tope';
    case 'clase': return G('clase').txt;
    case 'politica': return G('politica').txt;
    case 'cuchillo': return 'caída fuerte; disparo: ' + (pl.disparoTxt || 'cierre sobre la media de 50 con la media subiendo');
    case 'calor': return G('calor').txt;
    case 'calidad': return 'la calidad no alcanza (' + G('calidad').txt + ')';
    case 'fondo': return G('fondo').txt;
    case 'producto': return G('producto').txt;
    case 'tendencia': {
      const t = ((o.bloques && o.bloques.regimen && o.bloques.regimen.factores) || []).find(f => f.k === 't1');
      return 'tendencia de fondo negativa' + (t && t.media > 0 ? '; vuelve a ' + (o.enCartera ? 'ACUMULAR' : 'COMPRAR') + ' con ' + PARAM.cierresRegimen + ' cierres seguidos sobre ' + pT(t.media * (1 + PARAM.banda200)) + ' (2% sobre la media de 200)' : '');
    }
    case 'tamano': return G('tamano').txt.replace(/^sin margen/, 'no hay margen');
    case 'rb':
      if (pl.modo === 'giro') return 'tendencia bajista; disparo: ' + pl.disparoTxt;
      if (!pl.modo) return pl.motivo || 'sin plan';
      if (pl.sinPlan) return pl.sinPlan;
      if (pl.rbFalla) return (o.enCartera ? 'sumar' : 'comprar') + ' solo hasta ' + pT(pl.rbFalla.maxCompra) + ': la resistencia de ' + pT(pl.rbFalla.resistencia) + ' deja poco recorrido' + (pl.ruptura ? '; o la ruptura, con un cierre sobre ' + pT(pl.ruptura.disparo) + ' con volumen' : '');
      return 'el retroceso a la zona ' + pT(pl.zona[0]) + '–' + pT(pl.zona[1]) + (pl.ruptura ? ' o la ruptura con un cierre sobre ' + pT(pl.ruptura.disparo) + ' con volumen' : '');
    case 'evento': return 'los resultados del ' + ddmm(G('evento').fecha);
    case 'brecha': return 'que la brecha del cedear baje de 3% (hoy ' + pctT(G('brecha').brecha, 1) + ')';
    case 'liquidez': return 'poco volumen en BYMA para la posición (' + G('liquidez').txt + ')';
    default: {
      const s = o.puntaje;
      const rs = o.tesis && o.tesis.resumen ? ' (' + o.tesis.resumen.replace(/\.$/, '').replace(/^./, z => z.toLowerCase()) + ')' : '';
      if (o.estado === 'evitar' || o.estado === 'vender' || o.estado === 'reducir') return 'puntaje de ' + num(s, 0) + rs + (o.estado === 'evitar' && pl.modo === 'giro' ? '; disparo para revisarlo: ' + pl.disparoTxt : '');
      return 'el puntaje (' + num(s, 0) + ') no alcanza: hace falta +35 sostenido' + (pl.modo === 'giro' ? '; disparo: ' + pl.disparoTxt : '');
    }
  }
}
/** Regla para "Avisarme" (Config.reglasInv), sobre la serie del motor (cierre_sobre / cierre_bajo). */
function reglaDe(o, pl, g, est) {
  if (g && g.stop > 0) return { tipo: 'cierre_bajo', valor: g.stop, nota: 'Stop del plan' };
  if (!pl || o.modelo === 'indice') return null;
  if (est === 'comprar' || est === 'acumular') return pl.stop ? { tipo: 'cierre_bajo', valor: pl.stop, nota: 'Stop del motor' } : null;
  if (pl.modo === 'giro' && pl.disparo) return { tipo: 'cierre_sobre', valor: pl.disparo, nota: 'Giro: disparo del motor' };
  if (pl.modo === 'retroceso' && pl.zona && !pl.sinPlan) return o.precio > pl.zona[1] ? { tipo: 'cierre_bajo', valor: pl.zona[1], nota: 'Entrada en la zona del motor' } : pl.ruptura ? { tipo: 'cierre_sobre', valor: pl.ruptura.disparo, nota: 'Ruptura: disparo del motor' } : null;
  if (pl.ruptura) return { tipo: 'cierre_sobre', valor: pl.ruptura.disparo, nota: 'Ruptura: disparo del motor' };
  return null;
}

/** Tickers posibles del archivo de balances (docs/fund): el de la acción en EE. UU., y con guion antes de la clase (BRKB → BRK-B). */
function tickersSec(a, id) {
  const t = String((a && (a.subyacente || a.idFuente)) || id || '').toUpperCase().replace(/\./g, '-');
  return /^[A-Z]{4,5}$/.test(t) ? [t, t.slice(0, -1) + '-' + t.slice(-1)] : [t];
}

/* ───────── Contexto: lo mismo en el servidor, la app y las pruebas ───────── */
/** Posición abierta del diario de un activo (la más reciente). */
function diarioAbierto(d, id) {
  const L = ((d.inv && d.inv.diario) || []).filter(e => e && e.activo === id && !e.fSalida && !e.borrado).sort((p, q) => String(q.fEntrada).localeCompare(String(p.fEntrada)));
  return L[0] || null;
}
/** Plazo de la posición abierta del diario, o null: el motor evalúa los tres y ese es el principal. La lista de seguimiento no tiene plazo. */
function horizonteDe(d, id) {
  const e = diarioAbierto(d, id), h = e && e.horizonte;
  return HORIZONTES.indexOf(h) >= 0 ? h : null;
}
/**
 * Precio de hoy de un activo en US$, en la serie del motor: el de la acción en EE. UU. si se conoce (o.usd[id]); si no, el precio local
 * con el ratio del cedear y el CCL (sin CCL, el MEP). null si no se puede (un cedear sin ratio, o sin tipo de cambio).
 */
function precioUSDDe(a, pLocal, o) {
  o = o || {};
  const u = o.usd && Number(o.usd[a.id]); if (u > 0) return u;
  const p = Number(pLocal) / (Number(a.base) || 1), fx = a.moneda === 'USD' ? 1 : o.ccl > 0 ? Number(o.ccl) : o.mep > 0 ? Number(o.mep) : 0;
  if (!(p > 0) || !(fx > 0)) return null;
  if (a.clase === 'cedear') return Number(a.ratio) > 0 ? p * Number(a.ratio) / fx : null;
  return a.clase === 'accion' || a.clase === 'cripto' || a.clase === 'stable' ? p / fx : null;
}
/**
 * Riesgo abierto de la cartera en US$ (posiciones del diario con stop): valor × distancia al stop × desliz.
 * Con los niveles del motor (en US$), la distancia se mide en dólares: el precio de hoy en US$ contra el stop del plan. Medida con el
 * precio en pesos contra un stop en pesos fijado el día de la entrada, una suba del dólar con la acción quieta agrandaba sola la
 * distancia. Solo sin niveles del motor (stop propio) queda la cuenta en la moneda de la posición.
 * o: { ccl (el de hoy), usd: { activo: precio de hoy en US$ en la serie del motor } }.
 */
function calorDe(d, K, hoy, cfg, mep, o) {
  let t = 0;
  for (const id in K.activos) {
    const e = diarioAbierto(d, id); if (!e) continue;
    const a = NUCLEO.activoEn(d, id), p = NUCLEO.precioEnDe(d, id, hoy); if (!p || !a) continue;
    const N = nivelesDe(e);
    if (N && N.stop > 0) {
      const pu = precioUSDDe(a, p[1], { usd: o && o.usd, ccl: o && o.ccl, mep });
      if (pu > 0) { t += riesgoAbierto(K.activos[id].usd, pu, N.stop, cfg); continue; }
    }
    const m = factorMoneda(e.moneda, a.moneda === 'USD' ? 'USD' : 'ARS', mep); if (m == null) continue;
    let st = (Number(e.stop) || 0) * m;
    if (N && N.stop > 0 && N.entrada > 0 && Number(e.pEntrada) > 0) st = Number(e.pEntrada) * m * N.stop / N.entrada;
    if (st > 0) t += riesgoAbierto(K.activos[id].usd, p[1], st, cfg);
  }
  return t;
}
/**
 * La política para el motor (2.2.0): lo que evaluarHz y tamano necesitan de Config.politica, medido sobre la cartera K (carteraLiteDe) con
 * NUCLEO.politicaDe, la misma cuenta de la tarjeta "Política" de la app. null sin Config.politica: el motor da lo de antes.
 * { totalUSD (el largo plazo: las cuentas de inversión menos lo asignado a emergencia y a previsibles), carteraUSD, reservadoUSD,
 *   clases: { id: { n, valor, obj, min, max } }, activos: { id: { clase, usd } } (sin lo reservado), efectivoUSD (el efectivo de las cuentas
 *   que no está reservado), mapa, topes, custodia: { cuenta: tipo }, finUSD (el patrimonio financiero que midió la app, o null) }.
 * Quien arma la cartera a mano (el backtest, las pruebas) puede pasar ese mismo objeto en cartera.politica.
 */
function politicaK(d, K, mc) {
  const N = NUCLEO, Pol = K ? N.politicaDe(d, K, { amplios: PARAM.indicesAmplios }) : null; if (!Pol) return null;
  const P = Pol.P, clases = {}, custodia = {};
  let ef = 0;
  for (const c of Pol.clases) {
    if (c.estado === 'fuera') continue;
    clases[c.id] = { n: c.n, valor: c.valor, obj: c.obj, min: c.min, max: c.max };
    if (c.id === 'dolares') for (const z of c.activos) if (N.EFECTIVO[z.id]) ef += z.usd;
  }
  for (const c of N.invDeD(d).cuentas) custodia[c.id] = P.custodia[c.id] || (c.modo === 'saldos' ? 'exchange' : 'broker');
  return { totalUSD: Pol.totalUSD, carteraUSD: Pol.carteraUSD, reservadoUSD: Pol.reservadoUSD, clases, activos: Pol.activos, efectivoUSD: ef, mapa: P.mapa, topes: P.topes, custodia,
    finUSD: mc && Number(mc.finUSD) > 0 ? Number(mc.finUSD) : null };
}
/**
 * Entrada de evaluar() a partir de los datos de la app (getData). o: { hoy, mep, serie, fund, ref, resultados, previo }.
 * Config.motorCtx (lo escribe la app): fondo de emergencia en meses y su meta, la liquidez invertible en US$ y, para los topes por
 * plataforma de la política, el patrimonio financiero en US$ del último balance (finUSD).
 * Con Config.politica, el total de la cartera (K.totalUSD) pasa a ser el largo plazo (K.carteraUSD guarda el de todas las cuentas).
 */
function contextoDe(d, id, o) {
  const N = NUCLEO, cfg = (d.cfg && d.cfg.motor) || null, hoy = o.hoy, mep = Number(o.mep) || 0, a = N.activoEn(d, id) || { id, clase: 'otro', moneda: 'USD', base: 1 };
  const K = mep > 0 ? N.carteraLiteDe(d, hoy, mep) : null, mc = (d.cfg && d.cfg.motorCtx) || null, mcOk = !!(mc && mc.actualizado);
  if (K) {
    K.umbrales = N.umbralesDe(d);
    K.fondoMeses = mcOk && mc.fondoMeses != null ? Number(mc.fondoMeses) : null; K.fondoMeta = mcOk && mc.fondoMeta ? Number(mc.fondoMeta) : null;
    K.liquidezInvertibleUSD = mcOk && mc.liquidezInvertibleUSD != null ? Number(mc.liquidezInvertibleUSD) : null;
    K.fondoFecha = mcOk ? String(mc.actualizado).slice(0, 10) : null; K.fondoViejo = mcOk && N.diasEntre(K.fondoFecha, hoy) > 45; // la última medición sirve, marcada vieja
    const Pk = politicaK(d, K, mcOk ? mc : null);
    if (Pk) { K.politica = Pk; K.carteraUSD = K.totalUSD; K.totalUSD = Pk.totalUSD; }
  }
  const D = conTipo(o.serie, o.previo), e = diarioAbierto(d, id), modelo = modeloDe(a, D, o.fund), SB = serieBase(a, D, modelo), pl = N.precioEnDe(d, id, hoy);
  const cierreBase = SB && SB.velas.length ? Number(SB.velas[SB.velas.length - 1][4]) : null, cierreLocal = pl ? pl[1] / (Number(a.base) || 1) : null;
  if (K) { // riesgo abierto en dólares: el activo que se evalúa, con el cierre de su serie; los demás, con su precio local, el ratio y el CCL
    const L = o.ref && o.ref.ccl, ccl = L && L.length ? Number(L[L.length - 1][1]) : 0, usd = {};
    if (cierreBase > 0) usd[id] = cierreBase;
    K.calorUSD = calorDe(d, K, hoy, cfg, mep, { ccl, usd });
  }
  return { hoy, activo: a, horizonte: horizonteDe(d, id), serie: o.serie, ref: o.ref || {}, fund: o.fund || null, resultados: o.resultados || null, cartera: K,
    posicion: e && K && K.activos[id] ? { id: e.id, plan: planDiario(e, cierreBase, cierreLocal, { moneda: a.moneda === 'USD' ? 'USD' : 'ARS', mep, velas: SB ? SB.velas : null }) } : null, precioLocal: pl, mep, previo: o.previo || null, config: cfg };
}
/** Fila de la pestaña Veredictos y de VeredictosHist (las dos las escribe el servidor). En la historia, el estado y el puntaje de cada plazo. */
function filas(o, ctx) {
  const B = o.bloques || {}, otro = B.pais || B.ciclo || B.regimen || null, pl = o.plan || {};
  const salida = Object.assign({}, o); delete salida.estadoMotor;
  return {
    actual: { activo: o.activo, fecha: o.fecha, veredicto: o.veredicto, etiqueta: o.etiqueta, desde: o.desde || '', puntaje: o.puntaje == null ? '' : o.puntaje, cobertura: o.cobertura == null ? '' : o.cobertura,
      horizonte: o.horizonte, modelo: o.modelo, motorV: o.v, salida: JSON.stringify(salida), estado: o.estadoMotor ? JSON.stringify(o.estadoMotor) : '' },
    hist: { id: o.fecha + '|' + o.activo, fecha: o.fecha, activo: o.activo, veredicto: o.veredicto, etiqueta: o.etiqueta, puntaje: o.puntaje == null ? '' : o.puntaje, puntajeHoy: o.puntajeHoy == null ? '' : o.puntajeHoy,
      calidad: B.calidad && B.calidad.p != null ? B.calidad.p : '', valuacion: B.valuacion && B.valuacion.p != null ? B.valuacion.p : '', tendencia: B.tendencia && B.tendencia.p != null ? B.tendencia.p : '',
      otro: otro && otro.p != null ? otro.p : '', cobertura: o.cobertura == null ? '' : o.cobertura, precio: o.precio == null ? '' : o.precio, moneda: o.moneda || '',
      refPrecio: ctx && ctx.precioLocal ? ctx.precioLocal[1] : '', entrada: pl.entrada || '', stop: pl.stop || '', tp1: pl.tp1 || '', motorV: o.v,
      cambio: o.cambios ? o.cambios.map(c => c.h + ' ' + c.de + '>' + c.a).join('; ') : o.cambio ? o.cambio.de + '>' + o.cambio.a : '', horizonte: o.horizonte || '',
      horizontes: o.horizontes ? JSON.stringify(HORIZONTES.reduce((m, h) => { const x = o.horizontes[h]; m[h] = [x.estado, x.puntaje == null ? null : x.puntaje]; return m; }, {})) : '' }
  };
}
/** Si un cambio de veredicto merece aviso: todos, salvo las salidas blandas de COMPRAR o ACUMULAR (la zona, el evento, la brecha). */
function cambioAvisable(o) {
  if (!o || !o.cambio) return false;
  // 'politica' (la clase llegó a su tope) es como 'peso' y 'tamano': no queda lugar. Que una compra se frene por eso no avisa; cuando vuelve a COMPRAR, sí.
  const c = o.cambio, blandas = ['rb', 'evento', 'brecha', 'liquidez', 'peso', 'tamano', 'politica'], de = c.deBueno || c.de;
  if (c.motivo === 'datos' || de === c.a) return false; // una falla de datos de un día no avisa, ni al irse ni al volver
  if (c.version && c.a !== 'vender' && c.a !== 'reducir') return false; // el día que cambia la versión del motor, lo que cambia por la regla nueva no avisa (una venta, sí)
  return !((de === 'comprar' && c.a === 'esperar') || (de === 'acumular' && c.a === 'mantener')) || blandas.indexOf(c.motivo) < 0;
}

return { VERSION, PARAM, ETIQUETA, CORTO, GRUPO, NOM_BLOQUE, HORIZONTES, escalon, prep, regimenes, modeloDe, serieBase, factoresCalidad, factoresValuacion, factoresTendencia, factoresPais, factoresCiclo,
  bloque, total, niveles, plan, gestion, invalidada, riesgoAbierto, nivelesDe, planDiario, factorMoneda, porPuntaje, pasarA, paso, tamano, evaluar, evaluarHz, tesis, sensibilidad, cfgDe,
  tickersSec, diarioAbierto, horizonteDe, precioUSDDe, calorDe, politicaK, contextoDe, filas, cambioAvisable, avisoDe, resumenTxt };
})();
