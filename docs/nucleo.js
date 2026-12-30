/* Finanzas Familia — núcleo de cálculo compartido por la app y el servidor.
   La app lo carga antes de app.js. El servidor (Apps Script) recibe una copia al publicar con
   privado/herramientas/clasp-push.sh, así las alertas y los avisos dan lo mismo en los dos lados.
   Solo cálculos: sin pantalla, sin red y sin datos. Las funciones "…De" reciben los datos tal como los arma getData().
   Sin encadenamiento opcional ni fusión de nulos: tiene que andar igual en el navegador y en Apps Script. */
var NUCLEO = (function () {
'use strict';
const pad = n => String(n).padStart(2, '0');
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/* ───────── Fechas y TIR ───────── */
const restarDias = (f, n) => new Date(Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10) - n)).toISOString().slice(0, 10);
const diasEntre = (a, b) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 864e5);
function addMeses(f, m) { const y = +f.slice(0, 4), mo = +f.slice(5, 7) - 1 + m, d = f.slice(8, 10); return (y + Math.floor(mo / 12)) + '-' + pad(((mo % 12) + 12) % 12 + 1) + '-' + d; }
const sigHabil = f => { let d = new Date(f + 'T12:00:00Z'); do d = new Date(d.getTime() + 864e5); while ([0, 6].includes(d.getUTCDay())); return d.toISOString().slice(0, 10); };
/** Índice del último dato con fecha <= f (o -1). */
const idxHasta = (F, f) => { let lo = 0, hi = F.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (F[m] <= f) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
/** TIR (XIRR) de flujos [[fecha, monto]] con signo del lado del inversor: tasa anual efectiva, o null si no hay solución. */
function tir(cf) {
  if (cf.length < 2 || !cf.some(c => c[1] > 0) || !cf.some(c => c[1] < 0)) return null;
  const f0 = cf[0][0], t = cf.map(c => diasEntre(f0, c[0]) / 365), vpn = x => cf.reduce((s, c, i) => s + c[1] / Math.pow(1 + x, t[i]), 0);
  let lo = -0.9999, hi = 1, vlo = vpn(lo), vhi = vpn(hi);
  while (vlo * vhi > 0 && hi < 1e6) { hi *= 4; vhi = vpn(hi); }
  if (!isFinite(vlo) || !isFinite(vhi) || vlo * vhi > 0) return null;
  for (let k = 0; k < 200; k++) { const mid = (lo + hi) / 2, v = vpn(mid); if (Math.abs(v) < 1e-9 || hi - lo < 1e-12) return mid; if (v * vlo > 0) { lo = mid; vlo = v; } else hi = mid; }
  return (lo + hi) / 2;
}

/* ───────── Indicadores técnicos (mismas fórmulas y parámetros por defecto que TradingView) ───────── */
/** Media móvil simple de n ruedas (null hasta tener n datos). */
function sma(x, n) {
  const out = new Array(x.length).fill(null); let s = 0;
  for (let i = 0; i < x.length; i++) { s += x[i]; if (i >= n) s -= x[i - n]; if (i >= n - 1) out[i] = s / n; }
  return out;
}
/** Media móvil exponencial: arranca con la simple de los primeros n datos válidos. */
function ema(x, n) {
  const out = new Array(x.length).fill(null), k = 2 / (n + 1); let prev = null, cnt = 0, s = 0;
  for (let i = 0; i < x.length; i++) {
    if (x[i] == null) continue;
    if (prev == null) { s += x[i]; cnt++; if (cnt === n) { prev = s / n; out[i] = prev; } continue; }
    prev = x[i] * k + prev * (1 - k); out[i] = prev;
  }
  return out;
}
/** Media simple que respeta los huecos: null si falta algún dato de la ventana. */
function smaN(x, n) {
  const out = new Array(x.length).fill(null);
  for (let i = n - 1; i < x.length; i++) { let s = 0, ok = true; for (let j = i - n + 1; j <= i; j++) { if (x[j] == null) { ok = false; break; } s += x[j]; } if (ok) out[i] = s / n; }
  return out;
}
/** Media de Wilder (RMA): arranca con la simple de n datos seguidos y después (anterior × (n − 1) + dato) / n. */
function rma(x, n) {
  const out = new Array(x.length).fill(null); let prev = null, cnt = 0, s = 0;
  for (let i = 0; i < x.length; i++) {
    if (x[i] == null) { if (prev == null) { cnt = 0; s = 0; } continue; }
    if (prev == null) { s += x[i]; cnt++; if (cnt === n) { prev = s / n; out[i] = prev; } continue; }
    prev = (prev * (n - 1) + x[i]) / n; out[i] = prev;
  }
  return out;
}
function ventana(x, n, f) { const out = new Array(x.length).fill(null); for (let i = n - 1; i < x.length; i++) { let m = x[i]; for (let j = i - n + 1; j < i; j++) m = f(m, x[j]); out[i] = m; } return out; }
const maxV = (x, n) => ventana(x, n, Math.max), minV = (x, n) => ventana(x, n, Math.min);
/** Rango verdadero: el mayor entre máximo − mínimo y la distancia de cada uno al cierre anterior (la primera vela, máximo − mínimo). */
const trueRange = (H, L, C) => C.map((_, i) => i ? Math.max(H[i] - L[i], Math.abs(H[i] - C[i - 1]), Math.abs(L[i] - C[i - 1])) : H[i] - L[i]);
/** ADX con +DI y −DI de Wilder. */
function dmi(H, L, C, n = 14) {
  const N = C.length, pdm = [null], mdm = [null];
  for (let i = 1; i < N; i++) { const up = H[i] - H[i - 1], dn = L[i - 1] - L[i]; pdm.push(up > dn && up > 0 ? up : 0); mdm.push(dn > up && dn > 0 ? dn : 0); }
  const tr = rma(trueRange(H, L, C), n), p = rma(pdm, n), m = rma(mdm, n), pdi = new Array(N).fill(null), mdi = new Array(N).fill(null), dx = new Array(N).fill(null);
  for (let i = 0; i < N; i++) {
    if (!tr[i] || p[i] == null) continue;
    pdi[i] = 100 * p[i] / tr[i]; mdi[i] = 100 * m[i] / tr[i];
    dx[i] = 100 * Math.abs(pdi[i] - mdi[i]) / ((pdi[i] + mdi[i]) || 1);
  }
  return { pdi, mdi, adx: rma(dx, n) };
}
/** SAR parabólico (0,02; 0,02; 0,2), con el mismo arranque que TradingView. `alza`: el SAR está debajo del precio. */
function sarParab(H, L, C, ini = 0.02, inc = 0.02, tope = 0.2) {
  const N = C.length, sar = new Array(N).fill(null), alza = new Array(N).fill(null);
  let res = null, mm = null, acc = null, below = null;
  for (let i = 1; i < N; i++) {
    let primera = false;
    if (i === 1) { if (C[1] > C[0]) { below = true; mm = H[1]; res = L[0]; } else { below = false; mm = L[1]; res = H[0]; } primera = true; acc = ini; }
    res = res + acc * (mm - res);
    if (below) { if (res > L[i]) { primera = true; below = false; res = Math.max(H[i], mm); mm = L[i]; acc = ini; } }
    else if (res < H[i]) { primera = true; below = true; res = Math.min(L[i], mm); mm = H[i]; acc = ini; }
    if (!primera) {
      if (below) { if (H[i] > mm) { mm = H[i]; acc = Math.min(acc + inc, tope); } }
      else if (L[i] < mm) { mm = L[i]; acc = Math.min(acc + inc, tope); }
    }
    if (below) { res = Math.min(res, L[i - 1]); if (i > 1) res = Math.min(res, L[i - 2]); }
    else { res = Math.max(res, H[i - 1]); if (i > 1) res = Math.max(res, H[i - 2]); }
    sar[i] = res; alza[i] = below;
  }
  return { sar, alza };
}
/** SuperTrend (ATR de 10, factor 3). dir: 1 en alza (la línea va debajo del precio), −1 en baja. */
function superTrend(H, L, C, n = 10, f = 3) {
  const N = C.length, atr = rma(trueRange(H, L, C), n), st = new Array(N).fill(null), dir = new Array(N).fill(null);
  let pu = null, pl = null, pst = null;
  for (let i = 0; i < N; i++) {
    if (atr[i] == null) continue;
    const m = (H[i] + L[i]) / 2; let ub = m + f * atr[i], lb = m - f * atr[i], d;
    if (pu == null) d = -1;
    else {
      lb = lb > pl || C[i - 1] < pl ? lb : pl;
      ub = ub < pu || C[i - 1] > pu ? ub : pu;
      d = pst === pu ? (C[i] > ub ? 1 : -1) : (C[i] < lb ? -1 : 1);
    }
    st[i] = d > 0 ? lb : ub; dir[i] = d; pu = ub; pl = lb; pst = st[i];
  }
  return { st, dir };
}
/** Ichimoku (9, 26, 52). Las Senkou van 25 velas adelante y la Chikou 25 atrás (26 contando la actual, como TradingView). */
function ichimoku(H, L, C) {
  const N = C.length, D = 25, don = n => { const a = maxV(H, n), b = minV(L, n); return a.map((v, i) => v == null ? null : (v + b[i]) / 2); };
  const tenkan = don(9), kijun = don(26), b52 = don(52), ichA = new Array(N + D).fill(null), ichB = new Array(N + D).fill(null);
  for (let i = 0; i < N; i++) { if (tenkan[i] != null && kijun[i] != null) ichA[i + D] = (tenkan[i] + kijun[i]) / 2; if (b52[i] != null) ichB[i + D] = b52[i]; }
  return { tenkan, kijun, ichA, ichB, chik: C.map((_, i) => i + D < N ? C[i + D] : null) };
}
/** CCI de 20 con el precio típico (máximo + mínimo + cierre) / 3. */
function cciCalc(H, L, C, n = 20) {
  const tp = C.map((c, i) => (H[i] + L[i] + c) / 3), ma = smaN(tp, n);
  return tp.map((v, i) => { if (ma[i] == null) return null; let md = 0; for (let j = i - n + 1; j <= i; j++) md += Math.abs(tp[j] - ma[i]); md /= n; return md > 0 ? (v - ma[i]) / (0.015 * md) : null; });
}
const obvCalc = (C, V) => { let o = 0; return C.map((c, i) => (o += i ? Math.sign(c - C[i - 1]) * (V[i] || 0) : 0)); };
/** RSI de Wilder (n = 14). */
function rsi(x, n = 14) {
  const out = new Array(x.length).fill(null); let g = 0, p = 0;
  for (let i = 1; i < x.length; i++) {
    const d = x[i] - x[i - 1], up = Math.max(0, d), dn = Math.max(0, -d);
    if (i <= n) { g += up; p += dn; if (i === n) { g /= n; p /= n; out[i] = p === 0 ? 100 : 100 - 100 / (1 + g / p); } continue; }
    g = (g * (n - 1) + up) / n; p = (p * (n - 1) + dn) / n; out[i] = p === 0 ? 100 : 100 - 100 / (1 + g / p);
  }
  return out;
}
/**
 * Indicadores técnicos de una serie [[fecha, apertura, máximo, mínimo, cierre, volumen]]: medias de 20, 50 y 200 ruedas,
 * bandas de Bollinger (20, 2), RSI 14, MACD (12, 26, 9), variaciones, máximo y mínimo de 52 semanas, caída desde el máximo,
 * volatilidad anualizada, volumen relativo y el último cruce de las medias de 50 y 200. Más los de la lista ampliada: medias exponenciales,
 * ADX, SAR, SuperTrend, Ichimoku, estocástico, CCI, Williams %R y ATR (si hay máximo y mínimo) y OBV (si hay volumen).
 * `uni`: cómo se llaman las velas en los textos (ruedas, semanas o meses).
 */
function indicadores(serie, uni = 'ruedas') {
  const F = serie.map(x => x[0]), O = serie.map(x => x[1] || x[4]), C = serie.map(x => x[4]), H = serie.map(x => x[2] || x[4]), Lo = serie.map(x => x[3] || x[4]), V = serie.map(x => x[5] || 0);
  const n = C.length, s20 = sma(C, 20), s50 = sma(C, 50), s200 = sma(C, 200);
  const bu = [], bl = [];
  for (let i = 0; i < n; i++) {
    if (s20[i] == null) { bu.push(null); bl.push(null); continue; }
    let q = 0; for (let j = i - 19; j <= i; j++) q += (C[j] - s20[i]) ** 2;
    const sd = Math.sqrt(q / 20); bu.push(s20[i] + 2 * sd); bl.push(s20[i] - 2 * sd);
  }
  const e12 = ema(C, 12), e26 = ema(C, 26), macd = C.map((_, i) => e12[i] != null && e26[i] != null ? e12[i] - e26[i] : null), sig = ema(macd, 9);
  const R = { F, O, C, H, L: Lo, V, s20, s50, s200, bu, bl, rsi: rsi(C), macd, sig, hist: macd.map((m, i) => m != null && sig[i] != null ? m - sig[i] : null), n, uni };
  R.e20 = ema(C, 20); R.e50 = ema(C, 50); R.e200 = ema(C, 200);
  R.ohlc = serie.some(x => x[2] !== x[3]); R.conVol = V.some(v => v > 0);
  if (R.ohlc) {
    R.atr = rma(trueRange(H, Lo, C), 14);
    Object.assign(R, dmi(H, Lo, C, 14));
    const hh = maxV(H, 14), ll = minV(Lo, 14), rango = i => hh[i] != null && hh[i] > ll[i];
    R.stK = smaN(C.map((c, i) => rango(i) ? 100 * (c - ll[i]) / (hh[i] - ll[i]) : null), 3); R.stD = smaN(R.stK, 3);
    R.wr = C.map((c, i) => rango(i) ? 100 * (c - hh[i]) / (hh[i] - ll[i]) : null);
    R.cci = cciCalc(H, Lo, C, 20);
    const P = sarParab(H, Lo, C); R.sar = P.sar; R.sarAlza = P.alza;
    const T = superTrend(H, Lo, C, 10, 3); R.st = T.st; R.stDir = T.dir;
    Object.assign(R, ichimoku(H, Lo, C));
  }
  if (R.conVol) R.obv = obvCalc(C, V);
  if (!n) return R;
  const u = n - 1, f = F[u], cerca = d => { const i = idxHasta(F, restarDias(f, d)); return i >= 0 && i < u ? C[i] : null; };
  R.ultimo = { fecha: f, c: C[u] };
  R.var = { d: n > 1 ? C[u] / C[u - 1] - 1 : null, m: cerca(30) ? C[u] / cerca(30) - 1 : null, a: cerca(365) ? C[u] / cerca(365) - 1 : null };
  const i52 = Math.max(0, idxHasta(F, restarDias(f, 365)) + 1);
  let mx = -Infinity, mn = Infinity, fmx = '', fmn = '';
  for (let i = i52; i <= u; i++) { if (H[i] > mx) { mx = H[i]; fmx = F[i]; } if (Lo[i] < mn) { mn = Lo[i]; fmn = F[i]; } }
  R.max52 = { v: mx, f: fmx }; R.min52 = { v: mn, f: fmn }; R.caida = C[u] / mx - 1;
  const ret = []; for (let i = Math.max(1, i52); i <= u; i++) if (C[i - 1] > 0) ret.push(Math.log(C[i] / C[i - 1]));
  if (ret.length > 20) { const m = ret.reduce((a, b) => a + b, 0) / ret.length, sd = Math.sqrt(ret.reduce((a, b) => a + (b - m) ** 2, 0) / (ret.length - 1)); R.vol = sd * Math.sqrt(ret.length * 365 / Math.max(1, diasEntre(F[Math.max(0, i52 - 1)], f))); }
  if (V[u] && n > 21) { const pr = V.slice(u - 20, u).reduce((a, b) => a + b, 0) / 20; R.volRel = pr > 0 ? V[u] / pr : null; }
  for (let i = u; i > 0; i--) {
    if (s50[i] == null || s200[i] == null || s50[i - 1] == null || s200[i - 1] == null) break;
    const a = s50[i] - s200[i], b = s50[i - 1] - s200[i - 1];
    if (a >= 0 !== b >= 0) { R.cruce = { f: F[i], alcista: a >= 0 }; break; }
  }
  return R;
}
/** Velas de la acción en EE. UU. de un cedear: las de Yahoo o, si no hay, el cierre de data912 como vela plana. */
const velasSub = D => D && D.sub && D.sub.velas && D.sub.velas.length ? D.sub.velas : ((D && D.sub && D.sub.serie) || []).map(([f, c]) => [f, c, c, c, c, 0]);

/* ───────── Niveles (los usan el gráfico de Análisis y el motor de veredictos) ───────── */
/** VWAP anclado: promedio del precio típico ponderado por volumen desde la vela `a`. */
function vwapDesde(R, a) { const out = new Array(R.n).fill(null); let pv = 0, v = 0; for (let i = Math.max(0, a); i < R.n; i++) { pv += (R.H[i] + R.L[i] + R.C[i]) / 3 * R.V[i]; v += R.V[i]; out[i] = v > 0 ? pv / v : null; } return out; }
/** Perfil de volumen aproximado con velas: reparte el volumen de cada vela entre su mínimo y su máximo, en `nb` niveles. */
function perfilVol(R, i0, i1, nb) {
  nb = nb || 24;
  let lo = Infinity, hi = -Infinity; for (let i = i0; i <= i1; i++) { lo = Math.min(lo, R.L[i]); hi = Math.max(hi, R.H[i]); }
  if (!(hi > lo)) return null;
  const paso = (hi - lo) / nb, v = new Array(nb).fill(0), bin = p => Math.min(nb - 1, Math.max(0, Math.floor((p - lo) / paso)));
  for (let i = i0; i <= i1; i++) {
    const V = R.V[i], l = R.L[i], h = R.H[i]; if (!V) continue;
    if (!(h > l)) { v[bin(R.C[i])] += V; continue; }
    for (let b = bin(l); b <= bin(h); b++) { const a = Math.max(l, lo + b * paso), z = Math.min(h, lo + (b + 1) * paso); if (z > a) v[b] += V * (z - a) / (h - l); }
  }
  const tot = v.reduce((a, b) => a + b, 0); if (!tot) return null;
  let poc = 0; v.forEach((x, b) => { if (x > v[poc]) poc = b; });
  let a = poc, z = poc, acum = v[poc];
  while (acum < 0.7 * tot && (a > 0 || z < nb - 1)) { const dn = a > 0 ? v[a - 1] : -1, up = z < nb - 1 ? v[z + 1] : -1; if (up >= dn) acum += v[++z]; else acum += v[--a]; }
  return { lo, paso, v, poc, a, z, pocP: lo + (poc + 0.5) * paso, vaLo: lo + a * paso, vaHi: lo + (z + 1) * paso };
}
/** Retrocesos y extensiones de Fibonacci entre el máximo y el mínimo de las velas i0..i1. */
function fibo(R, i0, i1) {
  let im = i0, iM = i0; for (let i = i0; i <= i1; i++) { if (R.L[i] < R.L[im]) im = i; if (R.H[i] > R.H[iM]) iM = i; }
  const hi = R.H[iM], lo = R.L[im], d = hi - lo; if (!(d > 0)) return null;
  const sube = iM > im;
  return { hi, lo, im, iM, sube, ret: [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1].map(r => ({ r, p: sube ? hi - d * r : lo + d * r })),
    ext: [1.272, 1.618, 2.618].map(r => ({ r, p: sube ? lo + d * r : hi - d * r })).filter(x => x.p > 0) };
}
/** Lunes de la semana de una fecha. */
const semanaDe = f => restarDias(f, (new Date(f + 'T00:00:00Z').getUTCDay() + 6) % 7);
/** Velas semanales (de lunes a viernes) o mensuales armadas con las diarias; la fecha es la del último día del período. */
function agruparVelas(serie, tf) {
  const k = tf === 'S' ? semanaDe : f => f.slice(0, 7), out = []; let cur = null, kc = '';
  for (const x of serie) {
    const kk = k(x[0]);
    if (!cur || kk !== kc) { if (cur) out.push(cur); cur = [x[0], x[1], x[2], x[3], x[4], x[5] || 0]; kc = kk; }
    else { cur[0] = x[0]; cur[2] = Math.max(cur[2], x[2]); cur[3] = Math.min(cur[3], x[3]); cur[4] = x[4]; cur[5] += x[5] || 0; }
  }
  if (cur) out.push(cur);
  return out;
}

/* ───────── Historial de BYMA: precios sueltos y splits (data912 no corrige los splits de las acciones argentinas) ───────── */
const r6 = x => Number(Number(x).toPrecision(6));
/**
 * Velas [fecha, o, h, l, c, v] corregidas:
 * - sin los cierres sueltos: uno que se aleja más de 30% de los dos vecinos, cuando ellos coinciden dentro del 15%;
 * - con los splits: antes de cada uno, los precios se dividen por el factor y el volumen se multiplica (factor 10: cada acción
 *   pasó a ser 10; un contrasplit tiene factor menor que 1). Valen los informados por la fuente (splits: [{fecha, factor}],
 *   con el salto hasta 5 días de la fecha) y, sin informe, un salto de un día de 3 a 100 veces que se sostiene: una caída así
 *   no pasa en una acción, y uno de 2 a 1 se confunde con una caída de verdad. Los dividendos en acciones de menos del 10% no
 *   se tocan: un salto así es una rueda común y no se sabe si la fuente ya los corrigió.
 * Devuelve {serie, ajustes: [{fecha, factor, fuente: 'informado' | 'salto'}], sueltos: [fechas]}.
 */
function corregirSerie(serie, splits) {
  const S = (serie || []).filter(x => x && x[4] > 0), sueltos = [];
  const L = S.filter((x, i) => {
    if (i === 0 || i === S.length - 1) return true;
    const a = S[i - 1][4], c = x[4], b = S[i + 1][4];
    const suelto = Math.abs(b / a - 1) < 0.15 && ((c / a > 1.3 && c / b > 1.3) || (c / a < 1 / 1.3 && c / b < 1 / 1.3));
    if (suelto) sueltos.push(x[0]);
    return !suelto;
  });
  const ajustes = [], usado = {};
  (splits || []).forEach(s => {
    const f = Number(s && s.factor); if (!(f > 0) || Math.abs(f - 1) < 0.1 || !FECHA.test(String(s.fecha))) return;
    const tol = Math.min(0.2, Math.abs(f - 1) / (2 * f)); let mejor = -1, dm = tol;
    for (let i = 1; i < L.length; i++) {
      if (Math.abs(diasEntre(s.fecha, L[i][0])) > 5) continue;
      const d = Math.abs(L[i][4] / L[i - 1][4] * f - 1);
      if (d < dm) { dm = d; mejor = i; }
    }
    if (mejor > 0 && !usado[mejor]) { usado[mejor] = 1; ajustes.push({ i: mejor, factor: f, fuente: 'informado' }); }
  });
  // El nivel de cada lado se sostiene: los 5 cierres anteriores y los 5 siguientes no se alejan más de 30% de él.
  const sostenido = i => L.slice(Math.max(0, i - 5), i).every(x => Math.abs(x[4] / L[i - 1][4] - 1) < 0.3) && L.slice(i, i + 5).every(x => Math.abs(x[4] / L[i][4] - 1) < 0.3);
  for (let i = 1; i < L.length; i++) {
    if (usado[i]) continue;
    const r = L[i][4] / L[i - 1][4], k = r < 1 ? 1 / r : r, n = Math.round(k);
    if (n >= 3 && n <= 100 && Math.abs(k / n - 1) < 0.12 && sostenido(i)) ajustes.push({ i, factor: r < 1 ? n : 1 / n, fuente: 'salto' });
  }
  ajustes.sort((a, b) => a.i - b.i);
  const out = L.slice();
  for (let i = L.length - 1, j = ajustes.length - 1, k = 1; i >= 0; i--) {
    while (j >= 0 && ajustes[j].i > i) { k *= ajustes[j].factor; j--; }
    if (k !== 1) { const x = L[i]; out[i] = [x[0], r6(x[1] / k), r6(x[2] / k), r6(x[3] / k), r6(x[4] / k), Math.round((x[5] || 0) * k)]; }
  }
  return { serie: out, ajustes: ajustes.map(a => ({ fecha: L[a.i][0], factor: a.factor, fuente: a.fuente })), sueltos };
}
/** "10 a 1" (split) o "1 a 10" (contrasplit). */
const splitTxt = f => f >= 1 ? numAR(f, 2) + ' a 1' : '1 a ' + numAR(1 / f, 2);
/** Acciones argentinas cuyo ADR en Nueva York tiene otro nombre: el ADR → la acción en BYMA (GGAL, BMA, SUPV y otras se llaman igual). */
const ADR_AR = { YPF: 'YPFD', PAM: 'PAMP', TGS: 'TGSU2', TEO: 'TECO2', IRS: 'IRSA', CRESY: 'CRES' };
/** Distancia de edición (Levenshtein) entre dos textos. */
function distEdicion(a, b) {
  let p = []; for (let j = 0; j <= b.length; j++) p.push(j);
  for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; }
  return p[b.length];
}
/**
 * Tickers de BYMA (como los de los paneles de data912) sin las especies en dólares (D) ni cable (C). Es la única regla de especies:
 * la usan la app, el servidor y los procesos de los lunes (tools/sec-balances.js y tools/cedears-comafi.js).
 * - Cedears (con `programas`, los de la lista de Comafi y los estimados, como objeto o lista): un ticker que es un programa nunca es
 *   especie (BAC no es la C de BA; BBD no es la D de BB); el resto que termina en D o C es especie si su base cotiza o es un programa
 *   (AAPLD, SPYC; el panel a veces las trae con punto: B.D, BA.C). Admite el punto de la clase (AKO.B).
 * - Acciones argentinas (sin `programas`): las que terminan en D son especies (GGALD, TGSUD) salvo la que tiene la suya con DD
 *   (YPFD, en pesos; YPFDD, en dólares), y las de cable (C), si su base cotiza (REITC; CARC es una acción).
 */
function basesBYMA(lista, programas) {
  const T = {}, P = {}; (lista || []).forEach(t => { t = String(t || '').toUpperCase().trim(); if (t) T[t] = 1; });
  const conP = !!programas; (Array.isArray(programas) ? programas : Object.keys(programas || {})).forEach(t => { P[String(t).toUpperCase()] = 1; });
  return Object.keys(T).filter(t => {
    if (conP) { if (!/^[A-Z0-9.]+$/.test(t)) return false; if (P[t]) return true; const b = t.slice(0, /\.[CD]$/.test(t) ? -2 : -1); return !(/[CD]$/.test(t) && (T[b] || P[b])); }
    return /^[A-Z0-9]+$/.test(t) && (/D$/.test(t) ? !!T[t + 'D'] : !(/C$/.test(t) && T[t.slice(0, -1)]));
  }).sort();
}
/** Acciones argentinas de una lista de tickers de BYMA, sin las especies (basesBYMA sin programas). */
function accionesBase(lista) { return basesBYMA(lista); }
/** Acciones de BYMA (de accionesBase) que pueden ser la que se quiso cargar con id, hasta 3: la del ADR o las que están a una letra (a dos si id tiene más de 4). */
function accionesParecidas(id, acciones) {
  id = String(id || '').toUpperCase();
  if (ADR_AR[id]) return [ADR_AR[id]];
  if (!id || (acciones || []).indexOf(id) >= 0) return [];
  const tope = id.length <= 4 ? 1 : 2;
  return (acciones || []).map(t => ({ t, d: distEdicion(id, t) })).filter(x => x.d <= tope).sort((a, b) => a.d - b.d || (a.t < b.t ? -1 : 1)).slice(0, 3).map(x => x.t);
}

/* ───────── Balances de empresas (docs/fund) ───────── */
/** Crecimiento anual compuesto de los últimos n ejercicios (null si falta un extremo o no son positivos). */
const cagr = (L, n) => { if (!L || L.length < n + 1) return null; const a = L[L.length - 1 - n], b = L[L.length - 1]; return a > 0 && b > 0 ? Math.pow(b / a, 1 / n) - 1 : null; };
/** Múltiplos y ratios con los últimos doce meses, el último balance y el precio en US$. */
function multiplos(F, precio) {
  const T = F.ttm || {}, B = F.balance || {}, acc = F.acciones && F.acciones.cantidad, M = {}, A = F.anual || {};
  M.cap = precio > 0 && acc > 0 ? precio * acc : null;
  // Control: si la capitalización no cierra con las ventas (más de 300 veces o menos de 1/100), las acciones no son de la misma
  // clase que el precio (Berkshire informa por acción clase A): no se calculan los múltiplos que dependen de ella.
  if (M.cap && T.ventas > 0 && (M.cap / T.ventas > 300 || M.cap / T.ventas < 0.01)) { M.cap = null; M.capDudosa = true; }
  // P/E con capitalización / ganancia neta: la ganancia por acción informada no se corrige por splits (NVDA tiene tres bases).
  M.pe = M.cap && T.neto > 0 ? M.cap / T.neto : !M.capDudosa && !(acc > 0) && T.bpa > 0 && precio > 0 ? precio / T.bpa : null;
  M.peNeg = T.neto != null ? T.neto <= 0 : T.bpa != null && T.bpa <= 0;
  M.ps = M.cap && T.ventas > 0 ? M.cap / T.ventas : null;
  M.pb = M.cap && B.patrimonio > 0 ? M.cap / B.patrimonio : null;
  M.deudaNeta = B.deuda != null ? B.deuda - (B.caja || 0) - (B.invCP || 0) : null;
  M.conDA = T.da != null; M.ebitda = T.operativo != null ? T.operativo + (T.da || 0) : null;
  M.ev = M.cap != null && M.deudaNeta != null ? M.cap + M.deudaNeta : null;
  M.evEbitda = M.ev != null && M.ebitda > 0 ? M.ev / M.ebitda : null;
  M.fcf = T.fco != null ? T.fco - (T.capex || 0) : null; M.fcfY = M.fcf != null && M.cap ? M.fcf / M.cap : null;
  M.divY = M.cap && T.dividendos != null ? T.dividendos / M.cap : null;
  M.mb = T.ventas > 0 && T.bruta != null ? T.bruta / T.ventas : null; M.mo = T.ventas > 0 && T.operativo != null ? T.operativo / T.ventas : null; M.mn = T.ventas > 0 && T.neto != null ? T.neto / T.ventas : null;
  M.roe = B.patrimonio > 0 && T.neto != null ? T.neto / B.patrimonio : null;
  M.dnEbitda = M.deudaNeta != null && M.ebitda > 0 ? M.deudaNeta / M.ebitda : null;
  M.cVentas = cagr(A.ventas, 5); M.cNeto = cagr(A.neto, 5);
  return M;
}

/* ───────── Textos ───────── */
const pct1 = x => x == null || !isFinite(x) ? '—' : (x >= 0 ? '+' : '−') + Math.abs(x * 100).toFixed(1).replace('.', ',') + '%';
const numS = (x, d) => (x < 0 ? '−' : '') + Math.abs(x).toFixed(d).replace('.', ',');
const nc = x => x === '' || x == null ? '' : String(x).replace('.', ',');

/* ───────── Inversiones: efectivo y operaciones ───────── */
const EFECTIVO = { ARS: { id: 'ARS', nombre: 'Pesos', clase: 'efectivo', moneda: 'ARS', base: 1, fuente: 'fijo' }, USD: { id: 'USD', nombre: 'Dólares', clase: 'efectivo', moneda: 'USD', base: 1, fuente: 'fijo' } };
/**
 * Factor de un cambio de ratio o split (operación "split"): cantidad nueva / cantidad vieja, guardado en la columna cantidad.
 * 3: cada cedear pasa a ser tres (el ratio de SPY de 20 a 60); 0,1: contrasplit. 0 si no es un split válido.
 */
const factorOp = o => { const f = o && o.tipo === 'split' ? Number(o.cantidad) : 0; return f > 0 && isFinite(f) ? f : 0; };
/**
 * Cómo mueve una operación las tenencias de su cuenta: [[activo, cantidad], …]. El split multiplica lo que había (T, las tenencias
 * hasta la operación anterior): no mueve efectivo, no es aporte ni retiro y no cambia el costo total.
 */
function efectoOp(o, T) {
  const q = Number(o.cantidad) || 0, n = Number(o.neto) || 0, m = o.moneda === 'USD' ? 'USD' : 'ARS';
  switch (o.tipo) {
    case 'inicial': return [[o.activo, q]];
    case 'compra': return [[o.activo, q], [m, -n]];
    case 'venta': return [[o.activo, -q], [m, n]];
    case 'aporte': case 'dividendo': case 'renta': case 'amortizacion': return [[m, n]];
    case 'retiro': case 'gasto': return [[m, -n]];
    case 'split': { const f = factorOp(o), q0 = T && o.activo ? Number(T[o.activo]) || 0 : 0; return f && q0 ? [[o.activo, q0 * (f - 1)]] : []; }
  }
  return [];
}
/** Operaciones en el orden en que mueven las tenencias: por fecha; el mismo día, primero el split (el precio de ese día ya es el nuevo) y después por alta. */
function ordenOps(L) {
  return L.slice().sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : (b.tipo === 'split') - (a.tipo === 'split') || String(a.creado || '').localeCompare(String(b.creado || '')));
}

/* ───────── Bonos: cronogramas, flujos y métricas ───────── */
// Soberanos en dólares del canje 2020 (Bonares AL/AE y Globales GD, mismos flujos), cada 100 nominales originales.
// Pagan el 9 de enero y el 9 de julio (o el día hábil siguiente); interés 30/360 sobre el saldo, por semestre.
// Verificado el 08/12/2026 contra los flujos publicados (cupones y amortizaciones desde enero de 2027).
const cuotasIguales = (n, desde, pc) => Array.from({ length: n }, (_, i) => [addMeses(desde, 6 * i), pc != null ? pc : 100 / n]);
const BONOS_SOB = {
  '29': { nombre: 'Bonar / Global 2029 (1%)', venc: '2029-07-09', tasas: [['2020-09-04', 1]], amort: cuotasIguales(10, '2025-01-09', 10) },
  '30': { nombre: 'Bonar / Global 2030 step-up', venc: '2030-07-09', tasas: [['2024-07-09', 0.75], ['2027-07-09', 1.75]], amort: [['2024-07-09', 4]].concat(cuotasIguales(12, '2025-01-09', 8)) },
  '35': { nombre: 'Bonar / Global 2035 step-up', venc: '2035-07-09', tasas: [['2024-07-09', 4.125], ['2027-07-09', 4.75], ['2028-07-09', 5]], amort: cuotasIguales(10, '2031-01-09', 10) },
  '38': { nombre: 'Bonar / Global 2038 step-up', venc: '2038-01-09', tasas: [['2024-07-09', 5]], amort: cuotasIguales(22, '2027-07-09') },
  '41': { nombre: 'Bonar / Global 2041 step-up', venc: '2041-07-09', tasas: [['2024-07-09', 3.5], ['2029-07-09', 4.875]], amort: cuotasIguales(28, '2028-01-09') },
  '46': { nombre: 'Global 2046 step-up', venc: '2046-07-09', tasas: [['2024-07-09', 4.125], ['2027-07-09', 4.375], ['2028-07-09', 5]], amort: cuotasIguales(44, '2025-01-09') }
};
/** Familia de un ticker: AL30, AL30D, AL30C, GD30, GD30D… → '30' (si es un soberano conocido). */
const familiaSob = id => { const m = /^(AL|GD|AE)(29|30|35|38|41|46)[DC]?$/.exec(id); return m && !(m[1] === 'AL' && m[2] === '46') && !(m[1] === 'AE' && m[2] !== '38') ? m[2] : null; };
/** Días entre dos fechas en base 30/360 (convención de los bonos). */
function dias30(a, b) {
  let [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
  if (d1 === 31) d1 = 30; if (d2 === 31 && d1 >= 30) d2 = 30;
  return (y2 - y1) * 360 + (m2 - m1) * 30 + (d2 - d1);
}
/** Fechas de pago del bono, de la primera a la última, contando hacia atrás desde el vencimiento. */
function fechasPago(c) { const L = [], paso = 12 / (c.freq || 2); for (let f = c.venc; f > '2000-01-01' && L.length < 400; f = addMeses(f, -paso)) L.unshift(f); return L; }
const tasaEn = (c, f) => { let t = 0; for (const [d, r] of c.tasas || []) if (d <= f) t = Number(r) || 0; return t; };
/**
 * Flujos futuros (después de "desde") cada 100 nominales originales: [{f, renta, amort, resid}], donde resid es el saldo
 * antes del pago. La renta de cada período es saldo × tasa / frecuencia; si hay pago final (letras), va al vencimiento.
 */
function flujosBono(c, desde) {
  const F = fechasPago(c), am = {}, out = []; let resid = 100;
  for (const [f, pc] of c.amort || []) am[f] = (am[f] || 0) + Number(pc);
  for (let i = 0; i < F.length; i++) {
    const f = F[i], ini = i ? F[i - 1] : addMeses(f, -12 / (c.freq || 2)), renta = resid * tasaEn(c, ini) / 100 / (c.freq || 2);
    let a = am[f] || 0; if (f === c.venc) a = resid;
    if (f > desde) out.push({ f, ini, renta, amort: a, final: f === c.venc ? Number(c.final) || 0 : 0, resid });
    resid = Math.max(0, resid - a);
  }
  return out;
}
/**
 * Métricas de un bono con un precio cada 100 nominales, liquidando el día hábil siguiente: saldo, intereses corridos, valor técnico,
 * paridad, TIR anual efectiva, duration de Macaulay y modificada, y próximo pago.
 * El precio es como cotiza en BYMA: con los intereses corridos adentro (el día del pago, el precio cae por lo que se pagó). Sumárselos
 * de nuevo bajaba la TIR entre 0,3 y 0,9 puntos. Con limpio = true el precio no los trae (uno cargado a mano sin corridos) y se suman.
 * La paridad es el precio con corridos sobre el valor técnico (saldo más corridos).
 */
function metricasBono(c, precio, fechaPrecio, limpio) {
  const liq = sigHabil(fechaPrecio), fl = flujosBono(c, liq);
  if (!fl.length || !(precio > 0)) return null;
  const p = fl[0], ic = p.resid * tasaEn(c, p.ini) / 100 * Math.max(0, dias30(p.ini, liq)) / 360, vt = p.resid + ic, sucio = limpio ? precio + ic : precio;
  const cf = [[liq, -sucio]].concat(fl.map(x => [x.f, x.renta + x.amort + x.final]));
  const y = tir(cf);
  let pv = 0, tw = 0;
  if (y != null) for (const x of fl) { const t = diasEntre(liq, x.f) / 365, v = (x.renta + x.amort + x.final) / Math.pow(1 + y, t); pv += v; tw += t * v; }
  const dur = pv > 0 ? tw / pv : null;
  return { liq, resid: p.resid, ic, vt, sucio, limpio: sucio - ic, paridad: sucio / vt, tir: y, dur, durMod: dur != null ? dur / (1 + y) : null, prox: fl[0], flujos: fl };
}

/* ───────── Reglas que usan el historial ───────── */
const REGLAS_OHLC = ['adx_sobre', 'estoc_bajo', 'estoc_sobre', 'cci_bajo', 'cci_sobre', 'wr_bajo', 'wr_sobre', 'st_alza', 'st_baja', 'nube_sobre', 'nube_bajo', 'atr_sobre'];
const usaSerie = t => ['cierre_bajo', 'cierre_sobre', 'var_dia', 'caida_max', 'rsi_bajo', 'rsi_sobre', 'media_bajo', 'media_sobre', 'ema_bajo', 'ema_sobre'].concat(REGLAS_OHLC).includes(t);

/* ───────── Formato de números (es-AR sin Intl: Apps Script no tiene los formatos regionales) ───────── */
/** Número con punto de miles y coma decimal, hasta `dec` decimales y sin ceros de más (como toLocaleString('es-AR')). */
function numAR(v, dec) {
  let s = Math.abs(v).toFixed(dec);
  if (dec) s = s.replace(/\.?0+$/, '');
  const p = s.split('.'), e = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (v < 0 && /[1-9]/.test(s) ? '-' : '') + e + (p.length > 1 ? ',' + p[1] : '');
}
/** Precio con los decimales que hacen falta según su tamaño. */
const fmtP = v => v == null || !isFinite(v) ? '—' : numAR(v, Math.abs(v) < 10 ? 4 : Math.abs(v) < 1000 ? 2 : 0);

/* ───────── Dólar ───────── */
/** MEP de hoy: el de la cotización del momento; si no hay, el último guardado. */
const tcMepDe = d => (d.tc && d.tc.mep) || (d.cotizaciones && d.cotizaciones.length ? Number(d.cotizaciones[d.cotizaciones.length - 1].mep) : 0) || 1662.9;
/** MEP de un día: la última cotización guardada hasta esa fecha (máx. 7 días antes); si no hay, el de fin de ese mes; si no, el de hoy. */
function mepEnDe(d, fecha) {
  const f = String(fecha || '').slice(0, 10), cs = d.cotizaciones || [];
  for (let i = cs.length - 1; i >= 0; i--) {
    const c = cs[i]; if (!c.fecha || c.fecha > f) continue;
    if ((new Date(f) - new Date(c.fecha)) / 864e5 <= 7 && Number(c.mep) > 0) return Number(c.mep);
    break;
  }
  return Number((d.mepFinMes || {})[f.slice(0, 7)]) || tcMepDe(d);
}

/* ───────── Inversiones: activos, precios y tenencias ───────── */
const invDeD = d => d.inv || { cuentas: [], activos: [], ops: [], saldos: [], precios: {} };
const activoEn = (d, id) => EFECTIVO[id] || invDeD(d).activos.find(a => a.id === id) || null;
/** Último precio de un activo hasta una fecha: [fecha, precio, fuente], o null. El efectivo vale 1. */
function precioEnDe(d, id, fecha) {
  if (EFECTIVO[id]) return [fecha, 1, 'fijo'];
  const L = invDeD(d).precios[id] || [];
  for (let i = L.length - 1; i >= 0; i--) if (L[i][0] <= fecha) return L[i];
  return null;
}
/** Mes del último saldo cargado de una cuenta por saldos hasta ym (con exacto, solo el de ym). */
function ymSaldoDe(d, c, ym, exacto) {
  let u = '';
  for (const s of invDeD(d).saldos) if (s.cuenta === c.id && s.ym <= ym && s.ym > u) u = s.ym;
  return exacto && u !== ym ? '' : u;
}
/** Tenencias de una cuenta en una fecha: {T: {activo: cantidad}, ym (en las cuentas por saldos)}, o null si no hay datos. */
function tenenciasDe(d, c, fecha, exacto) {
  const T = {}, I = invDeD(d);
  if (c.modo === 'saldos') {
    const ym = ymSaldoDe(d, c, fecha.slice(0, 7), exacto); if (!ym) return null;
    for (const s of I.saldos) if (s.cuenta === c.id && s.ym === ym) T[s.activo] = (T[s.activo] || 0) + s.cantidad;
    return { T, ym };
  }
  const L = I.ops.filter(o => o.cuenta === c.id && o.fecha <= fecha); if (!L.length) return null;
  for (const o of ordenOps(L)) for (const [id, q] of efectoOp(o, T)) if (id) T[id] = (T[id] || 0) + q;
  return { T };
}

/* ───────── Cambio de ratio o split (etapa 9) ───────── */
/** Splits cargados de un activo, uno por fecha aunque esté en más de una cuenta: [{fecha, factor}], de la más vieja a la más nueva. */
function splitsDe(d, id) {
  const V = {};
  invDeD(d).ops.forEach(o => { const f = factorOp(o); if (f && o.activo === id && FECHA.test(String(o.fecha)) && !V[o.fecha]) V[o.fecha] = f; });
  return Object.keys(V).sort().map(f => ({ fecha: f, factor: V[f] }));
}
/** Producto de los factores de los splits de un activo con fecha posterior a "desde" y hasta "hasta" (inclusive). */
const factorEntreDe = (d, id, desde, hasta) => splitsDe(d, id).reduce((k, s) => s.fecha > desde && s.fecha <= hasta ? k * s.factor : k, 1);
const red10 = x => Number(Number(x).toPrecision(10));
/**
 * Posición del diario en la unidad de hoy: con un split posterior a la entrada (y anterior a la salida, si se cerró), entrada, stop y
 * objetivo se dividen por el factor y la cantidad se multiplica (el capital, el riesgo y la R no cambian). Lo guardado no se toca: queda
 * en la unidad del día de la entrada. Los niveles del motor de un cedear están en US$ de la acción en EE. UU. y no cambian con el ratio;
 * los de otro activo (una acción con split) se dividen también, cierre incluido, así el motor no los vuelve a escalar al comparar el
 * cierre guardado con su serie, que ya viene corregida.
 */
function posConSplits(d, e) {
  if (!e || !e.activo || !FECHA.test(String(e.fEntrada || ''))) return e;
  const hasta = FECHA.test(String(e.fSalida || '')) ? e.fSalida : '9999-12-31', k = factorEntreDe(d, e.activo, e.fEntrada, hasta);
  let N = null;
  if (e.nivelesMotor) { try { N = typeof e.nivelesMotor === 'string' ? JSON.parse(e.nivelesMotor) : e.nivelesMotor; } catch (x) { N = null; } }
  const a = activoEn(d, e.activo), kN = N && (!a || a.clase !== 'cedear') ? factorEntreDe(d, e.activo, FECHA.test(String(N.fecha || '')) ? N.fecha : e.fEntrada, hasta) : 1;
  if (k === 1 && kN === 1) return e;
  const x = {}; for (const c in e) x[c] = e[c];
  ['pEntrada', 'stop', 'objetivo'].forEach(c => { const v = Number(e[c]); if (e[c] !== '' && e[c] != null && v) x[c] = red10(v / k); });
  if (Number(e.cantidad)) x.cantidad = red10(Number(e.cantidad) * k);
  if (kN !== 1) {
    const M = {}; for (const c in N) M[c] = N[c];
    ['entrada', 'stop', 'tp1', 'tp2', 'cierre'].forEach(c => { if (Number(N[c]) > 0) M[c] = red10(Number(N[c]) / kN); });
    x.nivelesMotor = JSON.stringify(M);
  }
  x.splitK = k;
  return x;
}
/** Los datos con el diario en la unidad de hoy (posConSplits), para el motor. Sin splits cargados, los mismos datos. */
function diarioConSplits(d) {
  const I = invDeD(d);
  if (!I.ops.some(o => factorOp(o))) return d;
  const inv = {}; for (const c in I) inv[c] = I[c];
  inv.diario = (I.diario || []).map(e => posConSplits(d, e));
  const out = {}; for (const c in d) out[c] = d[c];
  out.inv = inv;
  return out;
}
/** Último cierre de [[fecha, cierre]] hasta f, si no tiene más de "dias" días; si no, null. */
function cierreHasta(L, f, dias) {
  for (let i = L.length - 1; i >= 0; i--) { if (L[i][0] > f) continue; return diasEntre(L[i][0], f) <= dias && Number(L[i][1]) > 0 ? Number(L[i][1]) : null; }
  return null;
}
/** CCL de un día: la última cotización guardada con CCL hasta esa fecha (máx. 7 días antes); si no hay, el MEP de ese día. */
function cclEnDe(d, f) {
  const cs = d.cotizaciones || [];
  for (let i = cs.length - 1; i >= 0; i--) { const c = cs[i]; if (!c.fecha || c.fecha > f) continue; if (Number(c.ccl) > 0) return diasEntre(c.fecha, f) <= 7 ? Number(c.ccl) : mepEnDe(d, f); }
  return mepEnDe(d, f);
}
/** Salto de un día que se toma como cambio de ratio: 20% contra la acción en EE. UU. por el CCL; sin esa referencia, 50%. */
const SALTO_RATIO = 1.2, SALTO_SIN_REF = 1.5;
/**
 * Precio en revisión (cambio de ratio sin cargar): entre dos precios seguidos de un cedear con operaciones, un salto que no explican
 * los splits cargados ni la acción en EE. UU. por el CCL (D: la serie del activo, con `sub`; sin ella, solo un salto de 50% o más).
 * Devuelve { fecha (del último salto), factor (≈ cantidad nueva / vieja, el que falta cargar: el precio × factor queda en la unidad de
 * la cantidad cargada), ref (si se comparó con la acción), falta (hubo un salto de 20% que pide la serie para confirmarlo) } o null.
 */
function revisionPrecioDe(d, id, fecha, D) {
  const a = activoEn(d, id), I = invDeD(d); if (!a || a.clase !== 'cedear') return null;
  const L = (I.precios[id] || []).filter(x => x[0] <= fecha); if (L.length < 2) return null;
  let desde = ''; I.ops.forEach(o => { if (o.activo === id && FECHA.test(String(o.fecha)) && (!desde || o.fecha < desde)) desde = o.fecha; });
  if (!desde) return null;
  const sub = D && D.sub && D.sub.serie && D.sub.serie.length ? D.sub.serie : null;
  let k = 1, ult = null, falta = false;
  for (let i = 1; i < L.length; i++) {
    const f0 = L[i - 1][0], f1 = L[i][0], p0 = Number(L[i - 1][1]), p1 = Number(L[i][1]);
    if (f1 <= desde || !(p0 > 0) || !(p1 > 0)) continue;
    const j = p1 / p0 * factorEntreDe(d, id, f0, f1);
    if (Math.abs(Math.log(j)) < Math.log(SALTO_RATIO)) continue;
    let s = null;
    if (sub) { const u0 = cierreHasta(sub, f0, 5), u1 = cierreHasta(sub, f1, 5); if (u0 && u1) s = j / (u1 * cclEnDe(d, f1) / (u0 * cclEnDe(d, f0))); }
    if (s == null) { falta = true; if (Math.abs(Math.log(j)) < Math.log(SALTO_SIN_REF)) continue; s = j; }
    if (Math.abs(Math.log(s)) < Math.log(SALTO_RATIO)) continue;
    k *= s; ult = f1;
  }
  return ult ? { fecha: ult, factor: red10(1 / k), ref: !!sub, falta } : falta ? { falta: true, factor: 1, fecha: '' } : null;
}
const mediana = L => { const s = L.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : NaN; };
/**
 * Escalones de la serie en pesos de un cedear contra la acción en EE. UU. por el CCL: el ratio implícito (acción × CCL / cedear) salta
 * de un día al otro al menos 20% y se sostiene (la mediana de las 5 ruedas de cada lado, cada una a menos de 10% de la suya). Es un
 * cambio de ratio: data912 no lo corrige. serie: [[fecha, o, h, l, c, v]]; sub: [[fecha, cierre]] (US$); ccl: {fecha: valor}.
 * [{fecha, factor (ratio nuevo / viejo: lo que hay que dividir los precios anteriores), provisorio (menos de 5 ruedas después)}]
 */
function escalonesCedear(serie, sub, ccl) {
  const U = (sub || []).slice().sort((a, b) => a[0] < b[0] ? -1 : 1), C = Object.keys(ccl || {}).sort().map(f => [f, ccl[f]]), Q = [];
  (serie || []).forEach(x => { const c = Number(x && x[4]); if (!(c > 0)) return; const u = cierreHasta(U, x[0], 4), k = cierreHasta(C, x[0], 7); if (u && k) Q.push([x[0], u * k / c]); });
  const out = [], lim = Math.log(SALTO_RATIO);
  for (let i = 1; i < Q.length; i++) {
    const j = Q[i][1] / Q[i - 1][1]; if (Math.abs(Math.log(j)) < lim) continue;
    const A = Q.slice(Math.max(0, i - 5), i).map(x => x[1]), B = Q.slice(i, i + 5).map(x => x[1]); if (A.length < 3) continue;
    const mA = mediana(A), mB = mediana(B), r = mB / mA;
    if (Math.abs(Math.log(r)) < lim || Math.abs(Math.log(j)) < 0.6 * Math.abs(Math.log(r))) continue;
    if (!A.every(x => Math.abs(x / mA - 1) < 0.1) || !B.every(x => Math.abs(x / mB - 1) < 0.1)) continue;
    out.push({ fecha: Q[i][0], factor: r6(r), provisorio: B.length < 5 });
    i += 4;
  }
  return out;
}
/**
 * Cambios de ratio de la lista de los lunes (docs/fund/cedears.json, `cambios`, de los últimos 60 días) que falta cargar: un cedear
 * (o su especie D o C) de una cuenta por operaciones que tenía tenencia antes del aviso, cuya última operación es anterior a la fecha
 * del aviso y sin un split cargado desde 60 días antes de esa fecha. [{cuenta, activo, fecha, antes, ahora, factor}]
 */
function ratiosPendientesDe(d, cambios, hoy) {
  const I = invDeD(d), out = [];
  (cambios || []).forEach(c => {
    if (!c || !c.id || !FECHA.test(String(c.fecha)) || !(Number(c.antes) > 0) || !(Number(c.ahora) > 0) || diasEntre(c.fecha, hoy) > 60 || c.fecha > hoy) return;
    const desde = restarDias(c.fecha, 60);
    I.cuentas.forEach(cu => {
      if (cu.modo === 'saldos') return;
      [c.id, c.id + 'D', c.id + 'C'].forEach(id => {
        const a = activoEn(d, id); if (!a || a.clase !== 'cedear') return;
        const ops = I.ops.filter(o => o.cuenta === cu.id && o.activo === id); if (!ops.length) return;
        if (ops.some(o => factorOp(o) && o.fecha >= desde) || ops.some(o => o.fecha >= c.fecha)) return;
        const t = tenenciasDe(d, cu, restarDias(c.fecha, 1), false);
        if (t && Number(t.T[id]) > 1e-9) out.push({ cuenta: cu.id, activo: id, fecha: c.fecha, antes: Number(c.antes), ahora: Number(c.ahora), factor: red10(Number(c.ahora) / Number(c.antes)) });
      });
    });
  });
  return out;
}

/* ───────── Bonos ───────── */
/** Condiciones de un bono: las de un soberano conocido o las cargadas a mano (Config.bonos). */
function condBonoDe(d, id) {
  const f = familiaSob(id);
  if (f) return Object.assign({ moneda: 'USD', freq: 2, final: 0, fuente: 'soberano' }, BONOS_SOB[f]);
  const c = ((d.cfg && d.cfg.bonos) || {})[id];
  if (!c || !c.venc) return null;
  return Object.assign({ moneda: 'USD', freq: 2, final: 0, fuente: 'manual' }, c);
}
/**
 * Precio del bono cada 100 nominales en la moneda de sus flujos (un ticker en pesos se pasa a dólares al MEP de ese día).
 * limpio: el precio no trae los intereses corridos. Solo puede pasar con un precio cargado a mano, si las condiciones del bono lo dicen
 * (precioLimpio); el de BYMA siempre los trae.
 */
function precioBonoDe(d, id, c, fecha) {
  const a = activoEn(d, id), p = precioEnDe(d, id, fecha); if (!p) return null;
  const enUSD = !!a && a.moneda === 'USD', v = c.moneda === 'USD' && !enUSD ? p[1] / mepEnDe(d, p[0]) : c.moneda === 'ARS' && enUSD ? p[1] * mepEnDe(d, p[0]) : p[1];
  return { precio: v, fecha: p[0], convertido: (c.moneda === 'USD') !== enUSD, fuente: p[2] || '', limpio: !!(c.precioLimpio && p[2] !== 'byma') };
}
/** Próximo pago de cada bono de la cartera dentro de n días desde f: [{id, f, monto, moneda, renta, amort, final, vn}]. */
function pagosProximosDe(d, f, n) {
  const out = [], lim = restarDias(f, -n), q = {};
  for (const c of invDeD(d).cuentas) {
    const t = tenenciasDe(d, c, f, false); if (!t) continue;
    for (const id in t.T) { const x = t.T[id], a = activoEn(d, id); if (Math.abs(x) >= 1e-9 && a && ['bono', 'on', 'letra'].indexOf(a.clase) >= 0) q[id] = (q[id] || 0) + x; }
  }
  for (const id in q) {
    const c = condBonoDe(d, id); if (!c) continue;
    const p = flujosBono(c, restarDias(f, 1))[0];
    if (p && p.f <= lim) { const k = q[id] / 100; out.push({ id, f: p.f, monto: (p.renta + p.amort + p.final) * k, renta: p.renta * k, amort: p.amort * k, final: p.final * k, moneda: c.moneda, vn: q[id] }); }
  }
  return out.sort((a, b) => a.f.localeCompare(b.f));
}

/* ───────── Umbrales de concentración y liquidez (los mismos en la app y el servidor; Config.inversiones.umbrales los pisa) ───────── */
const UMBRALES_DEF = { activo: 0.2, plataforma: 0.3, cripto: 0.25, deudaAR: 0.4, pesosSinRenta: 0.1 };
const umbralesDe = d => Object.assign({}, UMBRALES_DEF, (d.cfg && d.cfg.inversiones && d.cfg.inversiones.umbrales) || {});

/**
 * La cartera de inversiones de hoy, resumida para el motor de veredictos (la usan el servidor y la app):
 * total en US$, y por activo, clase y plataforma (cuenta), con el efectivo de las cuentas aparte. Con el último saldo de las
 * cuentas por saldos (como la app en el mes en curso) y el MEP que se pasa (el del momento).
 * o (opcional, lo usa la app para sus alertas y la política; el motor no lo pasa): { exacto: en las cuentas por saldos, solo el
 * saldo del mes de la fecha (un mes pasado); series: { id: serieActivo } para valuar un cedear "en revisión" (revisionPrecioDe)
 * en la unidad de la cantidad cargada }.
 */
function carteraLiteDe(d, fecha, mep, o) {
  const K = { fecha, mep, totalUSD: 0, activos: {}, clases: {}, plataformas: {}, efectivoUSD: 0, sinPrecio: [], monedas: { ARS: 0, USD: 0 }, efectivo: {} };
  for (const c of invDeD(d).cuentas) {
    const t = tenenciasDe(d, c, fecha, !!(o && o.exacto)); if (!t) continue;
    for (const id of Object.keys(t.T).sort()) {
      const q = t.T[id]; if (Math.abs(q) < 1e-9) continue;
      const a = activoEn(d, id) || { id, clase: 'otro', moneda: 'USD', base: 1 }, pr = precioEnDe(d, id, fecha);
      if (!pr) { if (K.sinPrecio.indexOf(id) < 0) K.sinPrecio.push(id); continue; }
      const rv = o && o.series && a.clase === 'cedear' ? revisionPrecioDe(d, id, fecha, o.series[id]) : null, kr = rv && rv.fecha ? rv.factor : 1;
      const val = q * pr[1] * kr / (Number(a.base) || 1), usd = a.moneda === 'USD' ? val : val / mep, cl = EFECTIVO[id] ? 'efectivo' : a.clase || 'otro', mon = a.moneda === 'USD' ? 'USD' : 'ARS';
      K.totalUSD += usd; K.clases[cl] = (K.clases[cl] || 0) + usd; K.plataformas[c.id] = (K.plataformas[c.id] || 0) + usd; K.monedas[mon] += usd;
      if (EFECTIVO[id]) { K.efectivoUSD += usd; const e = K.efectivo[c.id] || (K.efectivo[c.id] = { ARS: 0, USD: 0 }); e[mon] += usd; continue; }
      const x = K.activos[id] || (K.activos[id] = { id, clase: cl, q: 0, usd: 0, cuentas: {} });
      x.q += q; x.usd += usd; x.cuentas[c.id] = (x.cuentas[c.id] || 0) + usd;
    }
  }
  return K;
}

/* ───────── Política de inversión (Config.politica; etapa 5: mide el desvío, no cambia el motor ni reparte plata) ───────── */
/**
 * Los valores recomendados (públicos). Lo que elige la familia queda en Config.politica y pisa esto; sin Config.politica no hay
 * política y todo sigue con los umbrales de UMBRALES_DEF. Los pesos son del largo plazo: las cuentas de inversión menos lo
 * asignado a emergencia y a gastos previsibles. Los topes de plataforma y de stablecoins son del patrimonio financiero.
 * sobre: qué hacer con una clase arriba de su máximo: 'diluir' (no comprar más; si en seis meses sigue arriba, vender el exceso),
 * 'nada' (no comprar más y no vender) o 'vender' (vender el exceso hasta el objetivo). custodia: { cuenta: 'broker' | 'exchange' |
 * 'presta' }; sin dato, una cuenta por operaciones es un broker y una por saldos, un exchange.
 */
const POLITICA_DEF = {
  v: 1,
  emergencia: { pesosMeses: 2, pesosMin: 1, pesosMax: 3 },
  clases: [
    { id: 'indices', n: 'Índices amplios', obj: 0.55, min: 0.45, max: 0.65 },
    { id: 'acciones', n: 'Acciones elegidas', obj: 0.15, min: 0, max: 0.20 },
    { id: 'cripto', n: 'Cripto', obj: 0.10, min: 0.05, max: 0.15 },
    { id: 'argentina', n: 'Argentina', obj: 0.10, min: 0, max: 0.15 },
    { id: 'oro', n: 'Oro', obj: 0.05, min: 0.025, max: 0.075 },
    { id: 'dolares', n: 'Dólares', obj: 0.05, min: 0, max: 0.15 }
  ],
  mapa: { IBIT: 'cripto', ETHA: 'cripto', GLD: 'oro', SLV: 'oro' },
  topes: { accion: 0.10, plataforma: { broker: 0.70, exchange: 0.10, presta: 0.05 }, exchanges: 0.20, stable: 0.10 },
  custodia: {},
  sobre: 'diluir',
  // El aporte del mes (etapa 6). bajo: con menos de estos meses de fondo, toda la plata nueva va al fondo; hasta la meta, la parte
  // "mitad"; minimoUSD: no se compra por menos (se junta); brechaMax: con el CCL más arriba del MEP que esto, los cedears esperan.
  cascada: { bajo: 3, mitad: 0.5, minimoUSD: 300, brechaMax: 0.08 },
  // La venta del lote: si completa primero el fondo y los previsibles, qué parte del resto entra al cobrar y en cuántas cuotas mensuales lo demás.
  // cobro (opcional, se carga cuando se vende): la fecha en que se cobró; con ella el servidor avisa el día de cada cuota.
  lote: { emergenciaPrimero: true, ahora: 1 / 3, cuotas: 6, cobro: '' }
};
const POL_EPS = 0.0005;
const POL_SOBRE = ['diluir', 'nada', 'vender'], POL_CUSTODIA = ['broker', 'exchange', 'presta'];
const numOr = (v, def) => v === '' || v == null || !isFinite(Number(v)) ? def : Number(v);
/** La política con lo guardado sobre lo recomendado (siempre las seis clases, en su orden). P: Config.politica o un borrador. */
function politicaCon(P) {
  const D = POLITICA_DEF, g = P || {}, gc = Array.isArray(g.clases) ? g.clases : [], ge = g.emergencia || {}, gt = g.topes || {}, gp = gt.plataforma || {};
  const gk = g.cascada || {}, gl = g.lote || {}, nCuotas = Math.max(0, Math.min(36, Math.round(numOr(gl.cuotas, D.lote.cuotas))));
  const ids = D.clases.map(c => c.id), mapa = {}, cust = {};
  const gm = g.mapa || D.mapa; for (const k in gm) if (ids.indexOf(gm[k]) >= 0) mapa[String(k).toUpperCase()] = gm[k];
  for (const k in (g.custodia || {})) if (POL_CUSTODIA.indexOf(g.custodia[k]) >= 0) cust[k] = g.custodia[k];
  return { v: D.v, desde: g.desde || '',
    emergencia: { pesosMeses: numOr(ge.pesosMeses, D.emergencia.pesosMeses), pesosMin: numOr(ge.pesosMin, D.emergencia.pesosMin), pesosMax: numOr(ge.pesosMax, D.emergencia.pesosMax) },
    clases: D.clases.map(c => { const x = gc.filter(y => y && y.id === c.id)[0] || {}; return { id: c.id, n: c.n, obj: numOr(x.obj, c.obj), min: numOr(x.min, c.min), max: numOr(x.max, c.max) }; }),
    mapa, custodia: cust, sobre: POL_SOBRE.indexOf(g.sobre) >= 0 ? g.sobre : D.sobre,
    cascada: { bajo: numOr(gk.bajo, D.cascada.bajo), mitad: numOr(gk.mitad, D.cascada.mitad), minimoUSD: numOr(gk.minimoUSD, D.cascada.minimoUSD), brechaMax: numOr(gk.brechaMax, D.cascada.brechaMax) },
    lote: { emergenciaPrimero: gl.emergenciaPrimero == null ? D.lote.emergenciaPrimero : !!gl.emergenciaPrimero, ahora: nCuotas ? numOr(gl.ahora, D.lote.ahora) : 1, cuotas: nCuotas, cobro: FECHA.test(String(gl.cobro || '')) ? String(gl.cobro) : '' },
    topes: { accion: numOr(gt.accion, D.topes.accion), exchanges: numOr(gt.exchanges, D.topes.exchanges), stable: numOr(gt.stable, D.topes.stable),
      plataforma: { broker: numOr(gp.broker, D.topes.plataforma.broker), exchange: numOr(gp.exchange, D.topes.plataforma.exchange), presta: numOr(gp.presta, D.topes.plataforma.presta) } } };
}
/** La política de la familia, o null si todavía no se guardó ninguna. */
const politicaCfgDe = d => d && d.cfg && d.cfg.politica && typeof d.cfg.politica === 'object' ? politicaCon(d.cfg.politica) : null;
/** Por qué no se puede guardar una política ('' si está bien): objetivos que suman 100, banda que contiene al objetivo y topes de 0 a 100%. */
function politicaError(P) {
  const en01 = x => typeof x === 'number' && isFinite(x) && x >= 0 && x <= 1;
  let s = 0;
  for (const c of P.clases) {
    if (!en01(c.obj) || !en01(c.min) || !en01(c.max)) return c.n + ': los porcentajes van de 0 a 100';
    if (c.min > c.obj + 1e-9 || c.obj > c.max + 1e-9) return c.n + ': el objetivo tiene que estar entre el mínimo y el máximo';
    s += c.obj;
  }
  if (Math.abs(s - 1) > 0.0005) return 'Los objetivos tienen que sumar 100% (suman ' + numAR(s * 100, 1) + '%)';
  const T = P.topes, L = [T.accion, T.exchanges, T.stable, T.plataforma.broker, T.plataforma.exchange, T.plataforma.presta];
  if (L.some(x => !en01(x) || !(x > 0))) return 'Los topes van de 1 a 100%';
  const E = P.emergencia;
  if (!(E.pesosMeses >= 0) || !(E.pesosMin >= 0) || E.pesosMin > E.pesosMeses || E.pesosMeses > E.pesosMax) return 'Fondo de emergencia: los meses en pesos tienen que estar entre el mínimo y el máximo';
  const K = P.cascada, Lt = P.lote;
  if (K && (!(K.bajo >= 0) || !en01(K.mitad) || !(K.minimoUSD >= 0) || !(K.brechaMax >= 0))) return 'Aporte del mes: revisá los meses, la parte que va al fondo, el mínimo y la brecha';
  if (Lt && (!en01(Lt.ahora) || !(Lt.cuotas >= 0))) return 'Lote: la parte que entra al cobrar va de 0 a 100% y las cuotas no pueden ser negativas';
  return '';
}
/** Índices amplios del motor (motor.js se carga después de este archivo; se lee al llamar). */
const ampliosDe = () => typeof MOTOR !== 'undefined' && MOTOR && MOTOR.PARAM ? MOTOR.PARAM.indicesAmplios : [];
/**
 * Clase de la política de un activo: 'indices' | 'acciones' | 'cripto' | 'argentina' | 'oro' | 'dolares' | 'otros' (FCI y lo que no
 * tiene clase: fuera de la política). El mapa (por id o por la acción en EE. UU.) pisa la regla: IBIT es cripto y GLD, oro, para
 * medir el peso; qué se compra lo sigue diciendo el motor.
 */
function claseDe(a, P, amplios) {
  if (!a) return 'otros';
  const id = String(a.id || '').toUpperCase(), sub = String(a.subyacente || a.idFuente || a.id || '').toUpperCase(), M = (P && P.mapa) || {};
  if (M[id]) return M[id];
  if (M[sub]) return M[sub];
  if (EFECTIVO[id] || a.clase === 'efectivo' || a.clase === 'stable') return 'dolares';
  if (a.clase === 'cripto') return 'cripto';
  if (['accion', 'bono', 'on', 'letra'].indexOf(a.clase) >= 0) return 'argentina';
  if (a.clase === 'cedear') return (amplios || ampliosDe()).indexOf(sub) >= 0 ? 'indices' : 'acciones';
  return 'otros';
}
/** Metas guardadas; si todavía no hay, el fondo de emergencia (con todas las disponibilidades) y los gastos previsibles. */
function metasListaDe(d) {
  const L = ((d.cfg && d.cfg.metas && d.cfg.metas.lista) || []).slice();
  if (!L.some(m => m.tipo === 'emergencia')) L.unshift({ id: 'emergencia', tipo: 'emergencia', nombre: 'Fondo de emergencia' });
  if (!L.some(m => m.tipo === 'previsibles')) L.splice(1, 0, { id: 'previsibles', tipo: 'previsibles', nombre: 'Gastos previsibles', asig: {} });
  return L.map(m => { if (m.tipo !== 'emergencia' || m.asig) return m; const asig = {}; (d.pn || []).forEach(p => { if (p.tipo === 'liquidez') asig[p.id] = 100; }); return Object.assign({}, m, { asig }); });
}
/** Parte de cada renglón del balance asignada al fondo de emergencia o a los gastos previsibles: { renglón: de 0 a 1 }. */
function reservadoDe(d) {
  const R = {};
  metasListaDe(d).forEach(m => {
    if (m.tipo !== 'emergencia' && m.tipo !== 'previsibles') return;
    for (const id in (m.asig || {})) { const p = Number(m.asig[id]); if (p > 0) R[id] = Math.min(1, (R[id] || 0) + p / 100); }
  });
  return R;
}
/**
 * La cartera contra la política. K: carteraLiteDe. o: { amplios } (por defecto, los del motor). null sin Config.politica.
 * El total es el largo plazo: las cuentas de inversión menos lo asignado a emergencia y a previsibles. Lo asignado de un renglón
 * sale primero de sus dólares y stablecoins (el fondo no va en activos con riesgo de precio) y, si no alcanza, del resto en proporción.
 * Devuelve { P, carteraUSD, reservadoUSD, totalUSD, clases: [{ id, n, obj, min, max, valor, peso, estado, desvio, lugarObj, lugarMax,
 * activos: [{ id, usd }] }], activos: { id: { clase, usd } }, sinPrecio }.
 * estado: 'bajoMin' | 'bajoObj' | 'enBanda' | 'sobreMax' ('fuera' en "otros"; 'sinDatos' sin largo plazo). desvio: valor − objetivo ×
 * total, en US$ (negativo: falta; positivo: sobra). lugarObj y lugarMax: lo que entra hasta el objetivo y hasta el máximo.
 */
function politicaDe(d, K, o) {
  const P = politicaCfgDe(d); if (!P || !K) return null;
  const amplios = (o && o.amplios) || ampliosDe(), R = reservadoDe(d), pn = d.pn || [], items = [];
  for (const c of invDeD(d).cuentas) {
    const rows = String(c.pn || '').split(',').map(s => s.trim()).filter(Boolean).map(id => pn.filter(p => p.id === id)[0]).filter(Boolean);
    const rA = rows.filter(p => p.moneda !== 'USD')[0], rU = rows.filter(p => p.moneda === 'USD')[0];
    const fila = mon => rA && rU ? (mon === 'USD' ? rU.id : rA.id) : rows.length ? rows[0].id : '';
    const e = K.efectivo && K.efectivo[c.id];
    if (e) ['ARS', 'USD'].forEach(m => { if (Math.abs(e[m]) > 1e-9) items.push({ id: m, cl: 'dolares', usd: e[m], fila: fila(m), res: 0 }); });
    for (const id of Object.keys(K.activos).sort()) {
      const v = K.activos[id].cuentas[c.id]; if (!v) continue;
      const a = activoEn(d, id) || { id, clase: 'otro', moneda: 'USD' };
      items.push({ id, cl: claseDe(a, P, amplios), usd: v, fila: fila(a.moneda === 'USD' ? 'USD' : 'ARS'), res: 0 });
    }
  }
  const porFila = {};
  items.forEach(i => { if (i.fila && R[i.fila] > 0 && i.usd > 0) (porFila[i.fila] || (porFila[i.fila] = [])).push(i); });
  for (const f in porFila) {
    const L = porFila[f], tot = L.reduce((s, i) => s + i.usd, 0), liq = L.reduce((s, i) => s + (i.cl === 'dolares' ? i.usd : 0), 0);
    const res = R[f] * tot, deLiq = Math.min(res, liq), deResto = res - deLiq;
    L.forEach(i => { i.res = i.cl === 'dolares' ? (liq > 0 ? i.usd * deLiq / liq : 0) : (tot - liq > 0 ? i.usd * deResto / (tot - liq) : 0); });
  }
  const C = {}, A = {};
  let total = 0, reservado = 0;
  items.forEach(i => {
    const v = i.usd - i.res; total += v; reservado += i.res;
    const c = C[i.cl] || (C[i.cl] = { valor: 0, act: {} }); c.valor += v; c.act[i.id] = (c.act[i.id] || 0) + v;
    if (!EFECTIVO[i.id]) { const x = A[i.id] || (A[i.id] = { clase: i.cl, usd: 0 }); x.usd += v; }
  });
  const fila = (c, fuera) => {
    const x = C[c.id] || { valor: 0, act: {} }, peso = total > 0 ? x.valor / total : null;
    const estado = fuera ? 'fuera' : peso == null ? 'sinDatos' : peso > c.max + POL_EPS ? 'sobreMax' : peso < c.min - POL_EPS ? 'bajoMin' : peso < c.obj - POL_EPS ? 'bajoObj' : 'enBanda';
    return { id: c.id, n: c.n, obj: c.obj, min: c.min, max: c.max, valor: x.valor, peso, estado, desvio: total > 0 ? x.valor - c.obj * total : null,
      lugarObj: total > 0 ? Math.max(0, c.obj * total - x.valor) : null, lugarMax: total > 0 ? Math.max(0, c.max * total - x.valor) : null,
      activos: Object.keys(x.act).map(id => ({ id, usd: x.act[id] })).sort((p, q) => q.usd - p.usd || (p.id < q.id ? -1 : 1)) };
  };
  const clases = P.clases.map(c => fila(c, false));
  if (C.otros && Math.abs(C.otros.valor) > 1e-9) clases.push(fila({ id: 'otros', n: 'Fuera de la política', obj: 0, min: 0, max: 0 }, true));
  return { P, carteraUSD: K.totalUSD, reservadoUSD: reservado, totalUSD: total, clases, activos: A, sinPrecio: K.sinPrecio.slice() };
}
/**
 * Topes por plataforma según la custodia, sobre el patrimonio financiero en US$ (finUSD): cada cuenta contra el tope de su tipo
 * (broker con custodia en Caja de Valores, exchange, plataforma que presta los fondos), todos los exchanges juntos (con las que
 * prestan) y las stablecoins. { finUSD, cuentas: [{ id, nombre, tipo, usd, peso, tope, pasa, excesoUSD }], exchanges, stable }.
 */
function custodiasDe(d, K, P, finUSD) {
  const T = P.topes, fin = finUSD > 0 ? finUSD : 0, L = [];
  const med = (usd, tope) => { const peso = fin > 0 ? usd / fin : null, pasa = peso != null && peso > tope + POL_EPS; return { usd, peso, tope, pasa, excesoUSD: pasa ? usd - tope * fin : 0 }; };
  let ex = 0, n = 0;
  for (const c of invDeD(d).cuentas) {
    const usd = K.plataformas[c.id] || 0; if (!(usd > 1e-9)) continue;
    const tipo = P.custodia[c.id] || (c.modo === 'saldos' ? 'exchange' : 'broker');
    if (tipo !== 'broker') { ex += usd; n++; }
    L.push(Object.assign({ id: c.id, nombre: c.nombre || c.id, tipo }, med(usd, T.plataforma[tipo])));
  }
  return { finUSD: fin, cuentas: L, exchanges: Object.assign({ n }, med(ex, T.exchanges)), stable: med(K.clases.stable || 0, T.stable) };
}

/* ───────── El aporte del mes (etapa 6): la cascada, el rebalanceo, el plan del lote y el aviso ───────── */
const c2 = x => Math.round(x * 100) / 100;
const finDeMes = ym => ym + '-' + pad(diasDelMes(ym));
const COSTO_DEF = 0.007;
/** Costo por lado de operar una clase de activo (Config.motor.costoClase sobre los del motor). */
function costoClaseDe(d) {
  const base = typeof MOTOR !== 'undefined' && MOTOR && MOTOR.PARAM && MOTOR.PARAM.config ? MOTOR.PARAM.config.costoClase : {};
  return Object.assign({}, base, (d.cfg && d.cfg.motor && d.cfg.motor.costoClase) || {});
}
const ESTADOS_COMPRA = ['comprar', 'acumular'];
/**
 * Lo que se puede comprar hoy de una clase de la política, con los veredictos guardados (invDeD(d).veredictos): los activos de la
 * clase con COMPRAR o ACUMULAR a mediano o a largo plazo (el corto es solo información). Un veredicto de más de 7 días no cuenta.
 * Primero COMPRAR, después lo que ya está en la cartera. [{ id, estado, hz, cedear, enCartera }].
 */
function comprablesDe(d, K, P, clase, o) {
  const V = invDeD(d).veredictos || {}, amplios = (o && o.amplios) || ampliosDe(), hoy = o && o.hoy, L = [];
  for (const a of invDeD(d).activos) {
    if (!a || EFECTIVO[a.id] || claseDe(a, P, amplios) !== clase) continue;
    const v = V[a.id]; if (!v || (hoy && v.fecha && FECHA.test(String(v.fecha)) && diasEntre(String(v.fecha), hoy) > 7)) continue;
    let est = '', hz = '';
    ['largo', 'mediano'].forEach(h => {
      const e = v.horizontes && v.horizontes[h] ? v.horizontes[h].estado : (!v.horizontes && (v.horizonte || 'mediano') === h ? v.estado : '');
      if (ESTADOS_COMPRA.indexOf(e) >= 0 && (!est || (e === 'comprar' && est !== 'comprar'))) { est = e; hz = h; }
    });
    if (est) L.push({ id: a.id, estado: est, hz: hz, cedear: a.clase === 'cedear', enCartera: !!(K && K.activos && K.activos[a.id]) });
  }
  const usd = id => (K && K.activos && K.activos[id] ? K.activos[id].usd : 0);
  return L.sort((x, y) => (y.estado === 'comprar') - (x.estado === 'comprar') || usd(y.id) - usd(x.id) || (x.id < y.id ? -1 : 1));
}
/** El índice amplio donde va lo de "índices": el que el motor marca para comprar, el que ya está en la cartera o, si no, el primero de la lista del motor (de los cargados; sin ninguno cargado, el primero de la lista). */
function indiceSugeridoDe(d, K, P, o) {
  const amplios = (o && o.amplios) || ampliosDe(), L = comprablesDe(d, K, P, 'indices', o);
  if (L.length) return L.slice(0, 2);
  const A = invDeD(d).activos.filter(a => a && claseDe(a, P, amplios) === 'indices').map(a => ({ id: a.id, estado: '', hz: '', cedear: a.clase === 'cedear', enCartera: !!(K && K.activos && K.activos[a.id]) }));
  // Primero el que ya está en la cartera; después, en el orden de la lista del motor (el S&P 500 antes que el Nasdaq)
  const pos = id => { const a = activoEn(d, id), i = amplios.indexOf((a && a.subyacente) || id); return i < 0 ? 999 : i; };
  A.sort((x, y) => (y.enCartera - x.enCartera) || pos(x.id) - pos(y.id) || (x.id < y.id ? -1 : 1));
  return A.length ? A.slice(0, 1) : [{ id: amplios[0] || 'SPY', estado: '', hz: '', cedear: true, enCartera: false, falta: true }];
}
const NOM_CLASE_POL = P => { const o = {}; P.clases.forEach(c => { o[c.id] = c.n; }); return o; };
/** El nombre de una clase en medio de una frase: en minúscula, salvo Argentina. */
const minClase = n => String(n).toLowerCase().replace(/^argentina/, 'Argentina');
/**
 * El aporte del mes en cascada (Config.politica.cascada). Reparte "monto" (en pesos; lo mide la app con el balance) en renglones
 * { destino, grupo, monto, usd, motivo, de, espera, activos }: primero gastos previsibles, después fondo de emergencia (pesos hasta
 * su objetivo y después dólares) y el resto al largo plazo, a las clases debajo de su objetivo en proporción a lo que les falta.
 * Dentro de la clase: índices amplios, siempre; el resto, solo lo que tenga COMPRAR o ACUMULAR a mediano o largo plazo; si no hay,
 * esa parte espera en dólares (dentro de la cuenta de inversión) y, con los dólares del largo plazo en su máximo, va al índice. No se
 * compra por menos de minimoUSD (se junta) y con la brecha entre el CCL y el MEP arriba de brechaMax los cedears esperan.
 * ctx: { mep, ccl, esen (esenciales por mes), nE (meses de la meta), fondo (el fondo antes de la plata nueva), fondoPesos (su parte
 * en pesos; null si no se sabe), prevMes (lo apartado en el mes menos lo gastado de los fondos anuales; negativo si se gastó de
 * más), hoy, amplios }. grupo: 'previsibles' | 'emergencia' | 'largo'. destino: 'previsibles', 'emergencia-pesos',
 * 'emergencia-dolares', 'emergencia' (cuando el fondo baja) o la clase del largo plazo adonde va la plata; de: la clase a la que le
 * tocaba cuando no va ahí; espera: 'sinCompra' | 'minimo' | 'brecha'. La suma de los renglones es el monto, al centavo.
 * null sin Config.politica.
 */
function aporteDe(d, K, ctx, monto) {
  const P = politicaCfgDe(d); if (!P) return null;
  ctx = ctx || {};
  const C = P.cascada, mep = Number(ctx.mep) > 0 ? Number(ctx.mep) : (K && K.mep > 0 ? K.mep : tcMepDe(d)), cc = x => Math.round(x * 100);
  const M = cc(Number(monto) || 0), R = [], N = NOM_CLASE_POL(P), m1 = x => numS(x, 1).replace(/,0$/, ''), pcT = x => numS(x * 100, 1).replace(/,0$/, '') + '%';
  const esen = Number(ctx.esen) > 0 ? Number(ctx.esen) : 0, nE = Number(ctx.nE) > 0 ? Number(ctx.nE) : 6, fondo = Number(ctx.fondo) || 0;
  const meses = esen > 0 ? fondo / esen : null, falta = esen > 0 ? Math.max(0, cc(esen * nE - fondo)) : 0;
  const brecha = Number(ctx.ccl) > 0 && mep > 0 ? Number(ctx.ccl) / mep - 1 : null, brechaAlta = brecha != null && brecha > C.brechaMax + 1e-9;
  const fila = o => { if (o.c) R.push(Object.assign({ destino: '', grupo: '', monto: 0, usd: 0, motivo: '' }, o)); };
  // 1. Previsibles: lo apartado en el mes menos lo gastado de los fondos. Si se gastó de más, sale de acá.
  const prev = cc(Number(ctx.prevMes) || 0);
  fila({ destino: 'previsibles', grupo: 'previsibles', c: prev, motivo: prev > 0 ? 'Lo apartado este mes para los fondos anuales del presupuesto, menos lo gastado de ellos. Queda en pesos con tasa.'
    : 'De los fondos anuales se gastó más de lo apartado en el mes: sale de lo que ya estaba apartado.' });
  const resto = M - prev;
  // 2. Fondo de emergencia: con menos de "bajo" meses, todo; hasta la meta, la parte "mitad"; con la meta cumplida, nada.
  let em = 0, emTxt = '';
  if (resto <= 0) { em = resto; emTxt = 'No quedó plata nueva: la diferencia sale del fondo de emergencia.'; }
  else if (meses == null) { em = resto; emTxt = 'No se pudo medir el fondo de emergencia (faltan meses cerrados para saber los gastos esenciales): queda todo en el fondo.'; }
  else if (meses < C.bajo - 1e-9) { em = Math.min(resto, falta); emTxt = 'Antes de esta plata el fondo cubría ' + m1(meses) + ' meses, menos de ' + m1(C.bajo) + ': todo lo que queda va al fondo.'; }
  else if (falta > 0) { em = Math.min(Math.round(resto * C.mitad), falta); emTxt = 'Antes de esta plata el fondo cubría ' + m1(meses) + ' meses, entre ' + m1(C.bajo) + ' y la meta de ' + m1(nE) + ': ' + (C.mitad === 0.5 ? 'la mitad' : 'el ' + pcT(C.mitad)) + ' va al fondo' + (em === falta ? ' (lo que falta para la meta)' : '') + '.'; }
  if (em < 0) fila({ destino: 'emergencia', grupo: 'emergencia', c: em, motivo: emTxt });
  else if (em > 0) {
    const objP = Math.min(P.emergencia.pesosMeses, nE), fp = ctx.fondoPesos == null || ctx.fondoPesos === '' ? null : Number(ctx.fondoPesos);
    const ep = fp == null ? em : Math.max(0, Math.min(em, cc(objP * esen - fp)));
    fila({ destino: 'emergencia-pesos', grupo: 'emergencia', c: ep, motivo: emTxt + ' En pesos con tasa, hasta llegar a ' + m1(objP) + ' meses en pesos.' });
    fila({ destino: 'emergencia-dolares', grupo: 'emergencia', c: em - ep, motivo: emTxt + (ep > 0 ? ' Lo que pasa de ' : ' Los pesos del fondo ya cubren ') + m1(objP) + ' meses' + (ep > 0 ? ' en pesos' : '') + ' va a dólares.' });
  }
  // 3. Largo plazo: a las clases debajo de su objetivo (con el aporte adentro), en proporción a lo que les falta.
  const L = resto > 0 ? resto - em : 0;
  if (L > 0) {
    const o = { amplios: ctx.amplios, hoy: ctx.hoy }, Pol = politicaDe(d, K, o), Lusd = L / 100 / mep, T = (Pol && Pol.totalUSD > 0 ? Pol.totalUSD : 0) + Lusd;
    const val = id => { const c = Pol ? Pol.clases.filter(x => x.id === id)[0] : null; return c ? c.valor : 0; };
    const F = P.clases.map(c => ({ c, falta: Math.max(0, c.obj * T - val(c.id)) })).filter(x => x.falta > 1e-9), sf = F.reduce((t, x) => t + x.falta, 0);
    // Reparto en centavos; la diferencia del redondeo va a la clase a la que más le falta
    let dado = 0; F.forEach(x => { x.m = Math.round(L * x.falta / sf); dado += x.m; });
    if (F.length) F.slice().sort((x, y) => y.falta - x.falta)[0].m += L - dado;
    const usdDe = c => c / 100 / mep, aIndice = [];
    let propioDol = 0, indice = 0, idxSug = null;
    const esperas = [];
    F.forEach(x => {
      const id = x.c.id; if (!(x.m > 0)) return;
      if (id === 'dolares') { propioDol = x.m; return; }
      if (id === 'indices') { indice = x.m; return; }
      const cand = comprablesDe(d, K, P, id, o), sinCedear = cand.filter(a => !a.cedear), usa = brechaAlta && sinCedear.length ? sinCedear : cand;
      if (!cand.length) esperas.push({ de: id, c: x.m, espera: 'sinCompra', motivo: N[id] + ' no tiene nada con COMPRAR ni ACUMULAR a mediano o largo plazo: su parte espera en dólares.' });
      else if (brechaAlta && !sinCedear.length) esperas.push({ de: id, c: x.m, espera: 'brecha', act: cand });
      else if (usdDe(x.m) < C.minimoUSD - 1e-9) esperas.push({ de: id, c: x.m, espera: 'minimo', act: usa, motivo: 'A ' + minClase(N[id]) + ' le tocan menos de US$ ' + numAR(C.minimoUSD, 0) + ': se junta en dólares hasta llegar.' });
      else fila({ destino: id, grupo: 'largo', clase: id, c: x.m, activos: usa.slice(0, 3), motivo: N[id] + ' está debajo de su objetivo (' + pcT(x.c.obj) + ') y el motor marca ' + (usa[0].estado === 'comprar' ? 'COMPRAR' : 'ACUMULAR') + ' en ' + usa[0].id + ' a ' + usa[0].hz + ' plazo.' });
    });
    const txtBrecha = 'La brecha entre el CCL y el MEP está en ' + pcT(brecha || 0) + ' (el máximo es ' + pcT(C.brechaMax) + '): comprar cedears con pesos es pagar el dólar más caro. Espera en dólares.';
    // Lo que espera entra en "dólares" hasta su máximo; lo que no entra va al índice (con la brecha alta el índice tampoco se compra: espera igual)
    const dMax = P.clases.filter(c => c.id === 'dolares')[0];
    let lugar = brechaAlta ? Infinity : Math.max(0, Math.round(((dMax ? dMax.max : 0) * T - val('dolares')) * mep * 100) - propioDol);
    esperas.forEach(e => {
      if (e.espera === 'brecha') return;
      const queda = Math.min(e.c, lugar); lugar -= queda;
      if (e.c - queda > 0) aIndice.push({ de: e.de, c: e.c - queda });
      e.c = queda;
    });
    idxSug = indiceSugeridoDe(d, K, P, o);
    const totIdx = indice + aIndice.reduce((t, x) => t + x.c, 0), idxChico = totIdx > 0 && usdDe(totIdx) < C.minimoUSD - 1e-9;
    const filaIdx = (c, de) => {
      if (!(c > 0)) return;
      if (brechaAlta) fila({ destino: 'dolares', grupo: 'largo', clase: 'dolares', de: de || 'indices', espera: 'brecha', c: c, activos: idxSug, motivo: txtBrecha });
      else if (idxChico) fila({ destino: 'dolares', grupo: 'largo', clase: 'dolares', de: de || 'indices', espera: 'minimo', c: c, activos: idxSug, motivo: 'Al índice le tocan menos de US$ ' + numAR(C.minimoUSD, 0) + ': se junta en dólares hasta llegar.' });
      else fila({ destino: 'indices', grupo: 'largo', clase: 'indices', de: de || '', c: c, activos: idxSug, motivo: de ? 'Los dólares del largo plazo ya están en su máximo (' + pcT(dMax ? dMax.max : 0) + '): lo de ' + minClase(N[de]) + ' que iba a esperar va al índice.' : 'Índices amplios: siempre, mientras estén debajo de su objetivo (' + pcT(P.clases.filter(c2_ => c2_.id === 'indices')[0].obj) + ').' });
    };
    filaIdx(indice, '');
    // En el orden de las clases de la política: lo que se compra ya está; ahora las esperas y lo que pasó al índice
    esperas.forEach(e => {
      fila({ destino: 'dolares', grupo: 'largo', clase: 'dolares', de: e.de, espera: e.espera, c: e.c, activos: e.act ? e.act.slice(0, 3) : [], motivo: e.espera === 'brecha' ? txtBrecha : e.motivo });
      const ai = aIndice.filter(x => x.de === e.de)[0]; if (ai) filaIdx(ai.c, e.de);
    });
    fila({ destino: 'dolares', grupo: 'largo', clase: 'dolares', c: propioDol, motivo: 'Dólares está debajo de su objetivo (' + pcT(dMax ? dMax.obj : 0) + '): queda en dólares dentro de la cuenta de inversión.' });
  }
  const orden = { previsibles: 0, emergencia: 1, largo: 2 }, ordC = {}; P.clases.forEach((c, i) => { ordC[c.id] = i; });
  R.sort((x, y) => orden[x.grupo] - orden[y.grupo] || (x.grupo === 'largo' ? (x.destino === 'dolares') - (y.destino === 'dolares') || ordC[x.de || x.destino] - ordC[y.de || y.destino] : 0));
  const sum = f => R.reduce((t, r) => t + (f(r) ? r.c : 0), 0) / 100;
  const tot = { previsibles: sum(r => r.grupo === 'previsibles'), emergencia: sum(r => r.grupo === 'emergencia'), largo: sum(r => r.grupo === 'largo'), comprar: sum(r => r.grupo === 'largo' && !r.espera && r.destino !== 'dolares') };
  R.forEach(r => { r.monto = r.c / 100; r.usd = c2(r.c / 100 / mep); delete r.c; });
  return Object.assign({ monto: M / 100, mep, brecha, brechaAlta, fondoMeses: meses, metaMeses: nE, minimoUSD: C.minimoUSD, renglones: R }, tot);
}
/**
 * Rebalanceo (Config.politica.sobre). Para cada clase arriba de su máximo (menos dólares, que se resuelve con el aporte): cuánto
 * vender y adónde va, con el costo estimado de vender y de comprar (Config.motor.costoClase). 'vender': el exceso sobre el objetivo;
 * 'diluir': nada mientras lleve menos de seis cierres de mes arriba (los aportes la diluyen) y después un tercio del exceso por mes;
 * 'nada': no se vende. Lo vendido va a las clases debajo de su objetivo: al índice siempre y a las demás solo si tienen COMPRAR o
 * ACUMULAR. Debajo del mínimo no se vende otra clase para llegar: se completa con aportes.
 * { totalUSD, ventas: [{ clase, n, peso, max, excesoUSD, venderUSD, accion, meses, a: [{ clase, n, usd }], costoUSD }], bajos:
 * [{ clase, n, peso, min, faltaUSD, conCompra }], costoUSD }. null sin política o sin largo plazo.
 */
function rebalanceoDe(d, K, o) {
  const Pol = politicaDe(d, K, o); if (!Pol || !(Pol.totalUSD > 0)) return null;
  const P = Pol.P, CC = costoClaseDe(d), out = { totalUSD: Pol.totalUSD, ventas: [], bajos: [], costoUSD: 0 };
  const tasa = c => { let v = 0, t = 0; c.activos.forEach(x => { const a = activoEn(d, x.id), k = a && CC[a.clase] != null ? CC[a.clase] : COSTO_DEF; if (x.usd > 0) { v += x.usd; t += x.usd * k; } }); return v > 0 ? t / v : (c.id === 'cripto' ? (CC.cripto != null ? CC.cripto : COSTO_DEF) : (CC.cedear != null ? CC.cedear : COSTO_DEF)); };
  const conCompra = id => id === 'indices' || id === 'dolares' || comprablesDe(d, K, P, id, o).length > 0;
  // Cierres de mes seguidos (hacia atrás) con la clase arriba de su máximo, hasta 6
  const mesesArriba = id => {
    let n = 0, ym = String(K.fecha || '').slice(0, 7); if (!/^\d{4}-\d{2}$/.test(ym)) return 0;
    for (let i = 0; i < 6; i++) {
      ym = ymMas(ym, -1); const f = finDeMes(ym), Ki = carteraLiteDe(d, f, mepEnDe(d, f), { exacto: true }); if (!(Ki.totalUSD > 0)) break;
      const Pi = politicaDe(d, Ki, o), c = Pi ? Pi.clases.filter(x => x.id === id)[0] : null; if (!c || c.estado !== 'sobreMax') break;
      n++;
    }
    return n;
  };
  const destinos = Pol.clases.filter(c => c.estado !== 'fuera' && c.lugarObj > 1e-9 && conCompra(c.id));
  for (const c of Pol.clases) {
    if (c.estado === 'bajoMin') out.bajos.push({ clase: c.id, n: c.n, peso: c.peso, min: c.min, faltaUSD: c.lugarObj, conCompra: conCompra(c.id) });
    if (c.estado !== 'sobreMax' || c.id === 'dolares') continue;
    const meses = P.sobre === 'diluir' ? mesesArriba(c.id) : 0;
    const vender = P.sobre === 'vender' ? c.desvio : P.sobre === 'diluir' && meses >= 6 ? c.desvio / 3 : 0, v = { clase: c.id, n: c.n, peso: c.peso, max: c.max, excesoUSD: c.desvio, venderUSD: vender, accion: P.sobre, meses: meses, a: [], costoUSD: 0 };
    if (vender > 0) {
      const sf = destinos.reduce((t, x) => t + x.lugarObj, 0);
      if (sf > 0) destinos.forEach(x => v.a.push({ clase: x.id, n: x.n, usd: vender * x.lugarObj / sf }));
      else { const ix = Pol.clases.filter(x => x.id === 'indices')[0]; v.a.push({ clase: 'indices', n: ix ? ix.n : 'Índices amplios', usd: vender }); }
      v.costoUSD = vender * tasa(c) + v.a.reduce((t, x) => t + (x.clase === 'dolares' ? 0 : x.usd * tasa(Pol.clases.filter(y => y.id === x.clase)[0])), 0);
      out.costoUSD += v.costoUSD;
    }
    out.ventas.push(v);
  }
  return out;
}
/**
 * El plan de la venta del lote (Config.politica.lote), en US$. Con emergenciaPrimero, el neto completa primero los gastos
 * previsibles y el fondo de emergencia; del resto entra "ahora" al cobrar y lo demás en cuotas mensuales iguales (la última lleva el
 * redondeo). Mientras esperan, las cuotas quedan en dólares y no cuentan para el máximo de dólares del largo plazo.
 * ctx: { faltaPrevUSD, faltaEmergUSD, fecha (la del cobro) }. La suma de todo es el neto.
 */
function planLoteDe(P, netoUSD, ctx) {
  ctx = ctx || {};
  const Lt = (P && P.lote) || POLITICA_DEF.lote, cc = x => Math.round(x * 100), neto = Math.max(0, cc(Number(netoUSD) || 0));
  const prev = Lt.emergenciaPrimero ? Math.min(neto, Math.max(0, cc(Number(ctx.faltaPrevUSD) || 0))) : 0;
  const emer = Lt.emergenciaPrimero ? Math.min(neto - prev, Math.max(0, cc(Number(ctx.faltaEmergUSD) || 0))) : 0;
  const resto = neto - prev - emer, n = Math.max(0, Math.round(Number(Lt.cuotas) || 0)), ahora = n ? Math.round(resto * Math.max(0, Math.min(1, Number(Lt.ahora) || 0))) : resto;
  const cuota = n ? Math.round((resto - ahora) / n) : 0, fecha = FECHA.test(String(ctx.fecha || '')) ? ctx.fecha : '', cuotas = [];
  for (let i = 1; i <= n; i++) cuotas.push({ n: i, fecha: fecha ? fechaMasMeses(fecha, i) : '', usd: (i < n ? cuota : resto - ahora - cuota * (n - 1)) / 100 });
  return { netoUSD: neto / 100, emergenciaPrimero: !!Lt.emergenciaPrimero, previsiblesUSD: prev / 100, emergenciaUSD: emer / 100, largoUSD: resto / 100, ahoraUSD: ahora / 100, fecha: fecha, cuotas: cuotas, esperaUSD: (resto - ahora) / 100 };
}
/**
 * Aportes netos anotados en las cuentas de inversión después de "desde" y hasta "hasta" (operaciones de tipo aporte, menos los
 * retiros): { usd (los pesos, al MEP de su día), ars (los dólares, al MEP que se pasa), n }. La parte de una cuenta asignada al fondo
 * de emergencia o a los previsibles no cuenta: esa plata no salió de las reservas.
 */
function aportesAnotadosDe(d, desde, hasta, mep) {
  const R = reservadoDe(d), out = { usd: 0, ars: 0, n: 0 }, parte = {};
  invDeD(d).cuentas.forEach(c => { let r = 0; String(c.pn || '').split(',').forEach(id => { const x = R[id.trim()] || 0; if (x > r) r = x; }); parte[c.id] = 1 - r; });
  for (const o of invDeD(d).ops) {
    if ((o.tipo !== 'aporte' && o.tipo !== 'retiro') || !(o.fecha > desde) || !(o.fecha <= hasta) || parte[o.cuenta] == null) continue;
    const n = (Number(o.neto) || 0) * (o.tipo === 'retiro' ? -1 : 1) * parte[o.cuenta]; if (!n) continue;
    const m = mepEnDe(d, o.fecha);
    if (o.moneda === 'USD') { out.usd += n; out.ars += n * (mep > 0 ? mep : m); } else { out.ars += n; out.usd += m > 0 ? n / m : 0; }
    out.n++;
  }
  return out;
}
/** Lo anotado cubre el aporte si llega al 95% (los pesos pasan a dólares con el MEP de cada día). */
const APORTE_CUBRE = 0.95;
const aporteCubierto = (anotadoUSD, largoUSD) => !(largoUSD > 0.5) || anotadoUSD >= largoUSD * APORTE_CUBRE - 0.5;
/**
 * ¿Hay que avisar "ya se puede repartir el aporte"? La app deja en Config.motorCtx.aporte lo que midió con el último balance:
 * { balance: 'aaaa-mm', montoUSD, largoUSD }. Avisa si ese balance es de un mes terminado, lo que va al largo plazo llega al mínimo
 * de una compra y los aportes anotados desde ese cierre no lo cubren. { k, balance } (k: la marca para avisar una sola vez) o null.
 */
function avisoAporteDe(d, hoy) {
  const P = politicaCfgDe(d), a = d && d.cfg && d.cfg.motorCtx ? d.cfg.motorCtx.aporte : null;
  if (!P || !a || !/^\d{4}-\d{2}$/.test(String(a.balance || '')) || !(Number(a.largoUSD) >= P.cascada.minimoUSD)) return null;
  const desde = finDeMes(a.balance); if (!(hoy > desde) || diasEntre(desde, hoy) > 45) return null;
  if (aporteCubierto(aportesAnotadosDe(d, desde, hoy, tcMepDe(d)).usd, Number(a.largoUSD))) return null;
  return { k: 'aporte:' + a.balance, balance: a.balance };
}
/**
 * Aviso "X se salió de su banda" (motor 2.2.0): las clases de la política que cerraron el día arriba de su máximo o debajo de su
 * mínimo. E es el estado de los avisos y se modifica: la marca "banda:<clase>:<lado>" queda (con la fecha del día) mientras la clase
 * siga afuera, se conserva si volvió a la banda por menos de un punto (para que no avise un día sí y otro no) y se borra cuando vuelve
 * bien adentro. Devuelve null si no hay nada nuevo o falta un dato (sin política, sin largo plazo o con un activo sin precio: las
 * marcas no se tocan); si no, { clases: [{ id, n, lado }], titulo, cuerpo }, sin montos ni porcentajes.
 */
function avisoBandasDe(d, hoy, mep, E) {
  if (!politicaCfgDe(d) || !(mep > 0) || !E) return null;
  const Pol = politicaDe(d, carteraLiteDe(d, hoy, mep));
  if (!Pol || !(Pol.totalUSD > 0) || Pol.sinPrecio.length) return null;
  const CERCA = 0.01, nuevas = [], sigue = {};
  for (const c of Pol.clases) {
    if (c.estado === 'fuera' || c.peso == null) continue;
    const lado = c.estado === 'sobreMax' ? 'sobre' : c.estado === 'bajoMin' ? 'bajo' : '', kS = 'banda:' + c.id + ':sobre', kB = 'banda:' + c.id + ':bajo';
    if (lado) { const k = lado === 'sobre' ? kS : kB; if (!E[k]) nuevas.push({ id: c.id, n: c.n, lado }); E[k] = hoy; sigue[k] = 1; }
    if (E[kS] && c.peso > c.max - CERCA) sigue[kS] = 1;
    if (E[kB] && c.peso < c.min + CERCA) sigue[kB] = 1;
  }
  Object.keys(E).forEach(k => { if (k.indexOf('banda:') === 0 && !sigue[k]) delete E[k]; });
  if (!nuevas.length) return null;
  const plural = x => /s$/.test(x.n.split(' ')[0]), donde = x => x.lado === 'sobre' ? 'arriba de su máximo' : 'debajo de su mínimo';
  const lista = L => L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' y ' + L[L.length - 1];
  const uno = nuevas.length === 1 ? nuevas[0] : null;
  return { clases: nuevas, titulo: lista(nuevas.map(x => x.n)) + (uno && !plural(uno) ? ' se salió' : ' se salieron') + ' de su banda',
    cuerpo: (uno ? (plural(uno) ? 'Cerraron' : 'Cerró') + ' el día ' + donde(uno) : nuevas.map(x => x.n + ', ' + donde(x)).join('; ')) + '. En Inversiones está qué hacer.' };
}
/**
 * ¿Hoy entra una cuota del plan del lote? Hace falta la fecha de cobro (Config.politica.lote.cobro) y un plan en cuotas: la cuota i
 * vence i meses después del cobro (el 31 pasa al último día del mes). Avisa ese día, o hasta 3 días después si el servidor no corrió.
 * { k: 'lote:<fecha>', n, de, fecha } o null.
 */
function avisoLoteDe(d, hoy) {
  const P = politicaCfgDe(d), Lt = P && P.lote;
  if (!Lt || !(Lt.cuotas > 0) || !FECHA.test(String(Lt.cobro || '')) || !FECHA.test(String(hoy || ''))) return null;
  for (let i = 1; i <= Lt.cuotas; i++) { const f = fechaMasMeses(Lt.cobro, i); if (hoy >= f && diasEntre(f, hoy) <= 3) return { k: 'lote:' + f, n: i, de: Lt.cuotas, fecha: f }; }
  return null;
}

/* ───────── Alertas con reglas (Config.reglasInv) ───────── */
/**
 * Serie para indicadores. D: lo que devuelve serieActivo.
 * - cedear: la acción en EE. UU. en US$ (como en Análisis), `sub`;
 * - acción argentina: el precio en pesos pasado a US$ con el CCL de cada día (`D.usd`), `usd`: en pesos nominales la inflación
 *   la deja siempre sobre sus medias y la tendencia no se puede leer;
 * - el resto, la serie del activo.
 */
function serieIndicDe(d, id, D) {
  if (!D) return null;
  const a = activoEn(d, id);
  if (a && a.clase === 'cedear' && D.sub && D.sub.serie && D.sub.serie.length > 30) return { serie: velasSub(D), sub: true, usd: true };
  if (a && a.clase === 'accion' && D.usd && D.usd.length > 30) return { serie: D.usd, sub: false, usd: true };
  return { serie: D.serie || [], sub: false, usd: false };
}
function txtReglaDe(d, r) {
  const a = activoEn(d, r.activo), mon = (a && a.moneda) === 'USD' ? 'US$' : '$', v = nc(r.valor), cl = a && a.clase;
  const sub = cl === 'cedear' && usaSerie(r.tipo) ? ' (acción en EE. UU.)' : cl === 'accion' && /^cierre_/.test(r.tipo) ? ' (en US$ al CCL)' : '';
  const monS = (cl === 'cedear' || cl === 'accion') ? 'US$' : mon;
  return ({ precio_bajo: `precio de ${mon} ${fmtP(Number(r.valor))} o menos`, precio_sobre: `precio de ${mon} ${fmtP(Number(r.valor))} o más`,
    cierre_bajo: `cierre diario de ${monS} ${fmtP(Number(r.valor))} o menos`, cierre_sobre: `cierre diario de ${monS} ${fmtP(Number(r.valor))} o más`, var_dia: `se mueve ${v}% o más en el día`, caida_max: `cae ${v}% o más desde el máximo de 52 semanas`,
    rsi_bajo: `RSI de 14 ruedas en ${v} o menos`, rsi_sobre: `RSI de 14 ruedas en ${v} o más`, media_bajo: `cotiza debajo de su media de ${v} ruedas`, media_sobre: `cotiza sobre su media de ${v} ruedas`,
    ema_bajo: `cotiza debajo de su media exponencial de ${v} ruedas`, ema_sobre: `cotiza sobre su media exponencial de ${v} ruedas`, adx_sobre: `ADX de 14 ruedas en ${v} o más`,
    estoc_bajo: `estocástico %K en ${v} o menos`, estoc_sobre: `estocástico %K en ${v} o más`, cci_bajo: `CCI de 20 ruedas en ${v} o menos`, cci_sobre: `CCI de 20 ruedas en ${v} o más`,
    wr_bajo: `Williams %R en ${v} o menos`, wr_sobre: `Williams %R en ${v} o más`, st_alza: 'SuperTrend (10, 3) en alza', st_baja: 'SuperTrend (10, 3) en baja',
    nube_sobre: 'cotiza por encima de la nube de Ichimoku', nube_bajo: 'cotiza por debajo de la nube de Ichimoku', atr_sobre: `ATR de 14 ruedas de ${v}% del precio o más`,
    tir_sobre: `TIR de ${v}% o más`, tir_bajo: `TIR de ${v}% o menos` }[r.tipo] || r.tipo) + sub;
}
/**
 * Estado de una regla en la fecha hoyF: {r, cumple (true, false o null si faltan datos), desc (el dato actual), fecha, cargando}.
 * serieDe(id) da el historial de serieActivo (undefined si todavía no se pidió). Los indicadores quedan guardados en la serie (_R).
 */
function evalReglaDe(d, r, hoyF, serieDe) {
  const out = (cumple, desc, fecha, extra) => Object.assign({ r, cumple, desc, fecha: fecha || null }, extra);
  if (r.activa === false) return out(null, 'En pausa');
  const a = activoEn(d, r.activo), v = Number(r.valor), t = r.tipo, mon = (a && a.moneda) === 'USD' ? 'US$' : '$';
  if (t === 'precio_bajo' || t === 'precio_sobre') {
    const p = precioEnDe(d, r.activo, hoyF); if (!p) return out(null, 'Sin precio');
    // Un cambio de ratio sin cargar (precio en revisión) se compara en la unidad de antes: no dispara la alerta.
    const rv = revisionPrecioDe(d, r.activo, hoyF, serieDe ? serieDe(r.activo) : null), px = rv && rv.fecha ? p[1] * rv.factor : p[1];
    return out(t === 'precio_bajo' ? px <= v : px >= v, `${mon} ${fmtP(p[1])}` + (rv && rv.fecha ? ' (precio en revisión: el ratio cambió el ' + rv.fecha.slice(8, 10) + '/' + rv.fecha.slice(5, 7) + ')' : ''), p[0], rv && rv.fecha ? { revision: rv } : {});
  }
  if (t === 'tir_sobre' || t === 'tir_bajo') {
    const c = condBonoDe(d, r.activo), P = c && precioBonoDe(d, r.activo, c, hoyF), m = P && metricasBono(c, P.precio, P.fecha, P.limpio);
    if (!m || m.tir == null) return out(null, c ? 'Sin precio para calcular la TIR' : 'Faltan las condiciones del bono');
    return out(t === 'tir_sobre' ? m.tir * 100 >= v : m.tir * 100 <= v, 'TIR ' + pct1(m.tir).replace('+', ''), P.fecha);
  }
  const D = serieDe(r.activo), s = serieIndicDe(d, r.activo, D);
  if (!s) return out(null, 'Buscando el historial…', null, { cargando: true });
  if (s.serie.length < 2) return out(null, 'Sin historial');
  const R = D._R || (D._R = indicadores(s.serie)), u = R.n - 1, f = R.ultimo.fecha, c = R.C[u];
  if (t === 'cierre_bajo' || t === 'cierre_sobre') {
    // El valor está en la serie del motor: en US$ para cedears (la acción en EE. UU.) y acciones argentinas (al CCL). Sin esa serie, sin datos.
    if ((a && (a.clase === 'cedear' || a.clase === 'accion')) && !s.usd) return out(null, 'Sin la serie en US$');
    return out(t === 'cierre_bajo' ? c <= v : c >= v, `${s.usd ? 'US$' : mon} ${fmtP(c)}`, f);
  }
  if (t === 'var_dia') return R.var.d == null ? out(null, 'Sin datos') : out(Math.abs(R.var.d) * 100 >= v, 'día ' + pct1(R.var.d), f);
  if (t === 'caida_max') return out(-R.caida * 100 >= v, pct1(R.caida) + ' desde el máximo', f);
  if (t === 'rsi_bajo' || t === 'rsi_sobre') { const x = R.rsi[u]; return x == null ? out(null, 'Pocas ruedas para el RSI') : out(t === 'rsi_bajo' ? x <= v : x >= v, 'RSI ' + Math.round(x), f); }
  if (t === 'media_bajo' || t === 'media_sobre') {
    const m = (R['s' + v] || [])[u]; if (m == null) return out(null, 'Menos de ' + v + ' ruedas de historial');
    return out(t === 'media_bajo' ? R.C[u] < m : R.C[u] > m, `${s.usd ? 'US$' : mon} ${fmtP(R.C[u])}, ${pct1(R.C[u] / m - 1)} contra la media`, f);
  }
  if (t === 'ema_bajo' || t === 'ema_sobre') {
    const m = (R['e' + v] || [])[u]; if (m == null) return out(null, 'Menos de ' + v + ' ruedas de historial');
    return out(t === 'ema_bajo' ? c < m : c > m, `${s.usd ? 'US$' : mon} ${fmtP(c)}, ${pct1(c / m - 1)} contra la media exponencial`, f);
  }
  if (REGLAS_OHLC.includes(t) && !R.ohlc) return out(null, s.sub ? 'Falta el máximo y el mínimo de la acción en EE. UU.' : 'La fuente no tiene máximo y mínimo');
  const nivel = (x, nom, bajo) => x == null ? out(null, 'Pocas ruedas para el ' + nom) : out(bajo ? x <= v : x >= v, nom + ' ' + numS(x, 0), f);
  if (t === 'adx_sobre') return nivel(R.adx[u], 'ADX');
  if (t === 'estoc_bajo' || t === 'estoc_sobre') return nivel(R.stK[u], 'estocástico', t === 'estoc_bajo');
  if (t === 'cci_bajo' || t === 'cci_sobre') return nivel(R.cci[u], 'CCI', t === 'cci_bajo');
  if (t === 'wr_bajo' || t === 'wr_sobre') return nivel(R.wr[u], 'Williams %R', t === 'wr_bajo');
  if (t === 'st_alza' || t === 'st_baja') { const d = R.stDir[u]; return d == null ? out(null, 'Pocas ruedas para el SuperTrend') : out(t === 'st_alza' ? d > 0 : d < 0, 'SuperTrend en ' + (d > 0 ? 'alza' : 'baja'), f); }
  if (t === 'nube_sobre' || t === 'nube_bajo') {
    const a1 = R.ichA[u], b1 = R.ichB[u]; if (a1 == null || b1 == null) return out(null, 'Pocas ruedas para la nube');
    const top = Math.max(a1, b1), bot = Math.min(a1, b1);
    return out(t === 'nube_sobre' ? c > top : c < bot, c > top ? 'por encima de la nube' : c < bot ? 'por debajo de la nube' : 'dentro de la nube', f);
  }
  if (t === 'atr_sobre') { const x = R.atr[u]; return x == null ? out(null, 'Pocas ruedas para el ATR') : out(x / c * 100 >= v, 'ATR ' + numS(x / c * 100, 1) + '% del precio', f); }
  return out(null, 'Regla desconocida');
}

/* ───────── Recordatorios (Etapa 3) ───────── */
/**
 * Fijos sin confirmar: los que no tienen movimientos del mes que los cubran. Lo cubre el que vino de confirmarlo (origen
 * fijo:id) o los del mismo tipo, subcategoría y persona que entre todos suman al menos el 60% del monto del fijo, sin tope
 * arriba (un fijo sin monto acepta cualquiera). Así $1,08 de intereses no confirma un fijo de $30.000, dos expensas no
 * reclaman y los rendimientos que llegan día por día cuentan juntos. Decidido en la etapa 3 (13/12/2026).
 */
const FIJO_MIN = 0.6;
function fijosPendientesDe(fijos, lista) {
  return fijos.filter(f => {
    if (lista.some(m => m.origen === 'fijo:' + f.id)) return false;
    const L = lista.filter(m => m.tipo === f.tipo && m.subcategoria === f.subcategoria && m.quien === f.quien && !/^(proyectada|cuotas)$/.test(m.origen));
    if (!L.length) return true;
    const a = Math.abs(Number(f.monto) || 0);
    return a > 0 && Math.abs(L.reduce((s, m) => s + (Number(m.monto) || 0), 0)) < a * FIJO_MIN;
  });
}
const diasDelMes = ym => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();
const ymMas = (ym, n) => { const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n; return Math.floor(t / 12) + '-' + pad(t % 12 + 1); };
/** La misma fecha n meses después; si ese mes es más corto, su último día (31/01 + 1 mes = 28/02). */
const fechaMasMeses = (f, n) => { const ym = ymMas(f.slice(0, 7), n); return ym + '-' + pad(Math.min(Number(f.slice(8, 10)), diasDelMes(ym))); };
/**
 * Recordatorios del día f:
 * - fijos: los del mes que pasaron su día hace 2 o más sin confirmarse, y los que queden del mes anterior si sigue abierto: [{ym, id, desc}];
 * - vencen: resúmenes de tarjeta cargados que vencen entre hoy y dentro de 2 días: [{tarjeta, vencimiento, cierre}];
 * - faltan: tarjetas cuyo resumen siguiente no se cargó 5 días después del cierre esperado (el próximo cierre impreso en el último
 *   resumen o, si no lo trae, un mes después del último cierre): [{tarjeta, ultimo, esperado}].
 */
function recordatoriosDe(d, f) {
  const ym = f.slice(0, 7), dia = Number(f.slice(8, 10)), meses = d.meses || {}, movs = d.movs || [], fijos = [];
  for (const k of [ymMas(ym, -1), ym]) {
    if (meses[k] && meses[k].estado === 'cerrado') continue;
    const dm = diasDelMes(k), lista = movs.filter(m => String(m.fecha).slice(0, 7) === k);
    for (const x of fijosPendientesDe(d.fijos || [], lista)) if (k < ym || Math.min(Number(x.dia) || 1, dm) + 2 <= dia) fijos.push({ ym: k, id: x.id, desc: x.desc });
  }
  const tj = (d.cfg && d.cfg.tarjetas) || [], R = (d.resumenes || []).filter(r => tj.indexOf(r.tarjeta) >= 0 && FECHA.test(r.cierre || ''));
  const vencen = R.filter(r => FECHA.test(r.vencimiento || '') && r.vencimiento >= f && r.vencimiento <= restarDias(f, -2))
    .map(r => ({ tarjeta: r.tarjeta, vencimiento: r.vencimiento, cierre: r.cierre })).sort((a, b) => a.vencimiento.localeCompare(b.vencimiento));
  const faltan = [];
  for (const t of tj) {
    const U = R.filter(r => r.tarjeta === t).sort((x, y) => x.cierre < y.cierre ? -1 : x.cierre > y.cierre ? 1 : 0).pop(); if (!U) continue;
    const u = U.cierre, px = String(U.proxCierre || ''), esp = FECHA.test(px) && px > u ? px : fechaMasMeses(u, 1);
    if (restarDias(esp, -5) <= f) faltan.push({ tarjeta: t, ultimo: u, esperado: esp });
  }
  return { fijos, vencen, faltan };
}

/* ───────── Vencimientos (Etapa 3) ───────── */
/*
 * Los que carga la familia (Config.vencimientos): { id, n, frec: 'mensual' | 'anual' | 'unica', dia (mensual),
 * fecha ('MM-DD' si es anual, 'YYYY-MM-DD' si es única), antes (días de aviso; 3 si no se pone), fijo (id de un fijo: si su
 * movimiento ya está en el mes, cuenta como pagado), quien ('' = los dos), activo }.
 * Las tarjetas salen de los resúmenes: el vencimiento del último cargado y el próximo que trae impreso (estimado), y se
 * avisan solo al titular (el nombre que va al final de la tarjeta). Lo marcado como pagado está en Config.vencPagados.
 */
const VENC_ANTES = 3;
const vencAntes = v => { const n = Number(v && v.antes); return v && v.antes !== '' && v.antes !== null && v.antes !== undefined && isFinite(n) && n >= 0 ? Math.min(Math.round(n), 30) : VENC_ANTES; };
/** Fechas en que vence v entre desde y hasta (incluidas). El día 31 en un mes corto es el último día del mes. */
function vencFechasEntre(v, desde, hasta) {
  const out = [];
  if (!v || v.activo === false) return out;
  if (v.frec === 'unica') { if (FECHA.test(v.fecha || '') && v.fecha >= desde && v.fecha <= hasta) out.push(v.fecha); return out; }
  if (v.frec === 'anual') {
    const md = String(v.fecha || '').slice(-5);
    if (!/^\d{2}-\d{2}$/.test(md)) return out;
    for (let y = Number(desde.slice(0, 4)); y <= Number(hasta.slice(0, 4)); y++) {
      const ym = y + '-' + md.slice(0, 2), f = ym + '-' + pad(Math.min(Number(md.slice(3)), diasDelMes(ym)));
      if (f >= desde && f <= hasta) out.push(f);
    }
    return out;
  }
  const dia = Number(v.dia);
  if (!(dia >= 1 && dia <= 31)) return out;
  for (let ym = desde.slice(0, 7); ym <= hasta.slice(0, 7); ym = ymMas(ym, 1)) {
    const f = ym + '-' + pad(Math.min(dia, diasDelMes(ym)));
    if (f >= desde && f <= hasta) out.push(f);
  }
  return out;
}
/** Titular de una tarjeta: el nombre después del último "·", si es una de las personas. */
const titularTarjeta = (t, personas) => { const p = String(t || '').split('·'); const n = p.length > 1 ? p[p.length - 1].trim() : ''; return (personas || []).indexOf(n) >= 0 ? n : ''; };
/**
 * Vencimientos entre f − atras y f + adelante días, por fecha:
 * [{ k, tipo: 'venc' | 'tarjeta', id, n, fecha, estimada, quien, antes, pagado, porFijo }].
 */
function vencimientosDe(d, f, adelante, atras) {
  const desde = restarDias(f, atras || 0), hasta = restarDias(f, -(adelante === undefined || adelante === null ? 10 : adelante));
  const cfg = d.cfg || {}, pag = cfg.vencPagados || {}, movs = d.movs || [], fijos = d.fijos || [], out = [];
  (cfg.vencimientos || []).forEach(v => {
    if (!v || !v.id || !v.n) return;
    const fj = v.fijo ? fijos.filter(x => x.id === v.fijo)[0] : null;
    vencFechasEntre(v, desde, hasta).forEach(fecha => {
      const k = 'v:' + v.id + ':' + fecha, ym = fecha.slice(0, 7);
      const porFijo = !!fj && fijosPendientesDe([fj], movs.filter(m => String(m.fecha).slice(0, 7) === ym)).length === 0;
      out.push({ k, tipo: 'venc', id: v.id, n: v.n, fecha, estimada: false, quien: v.quien || '', antes: vencAntes(v), pagado: !!pag[k] || porFijo, porFijo });
    });
  });
  (cfg.tarjetas || []).forEach(t => {
    const R = (d.resumenes || []).filter(r => r.tarjeta === t && FECHA.test(r.cierre || '')).sort((a, b) => a.cierre < b.cierre ? -1 : a.cierre > b.cierre ? 1 : 0);
    const u = R[R.length - 1];
    if (!u) return;
    const real = FECHA.test(u.vencimiento || '') ? u.vencimiento : '';
    [[real, false], [String(u.proxVencimiento || ''), true]].forEach(x => {
      const fecha = x[0];
      if (!FECHA.test(fecha) || fecha < desde || fecha > hasta || (x[1] && real && fecha <= real)) return;
      const k = 't:' + t + ':' + fecha;
      out.push({ k, tipo: 'tarjeta', id: t, n: t, fecha, estimada: x[1], quien: titularTarjeta(t, cfg.personas), antes: VENC_ANTES, pagado: !!pag[k], porFijo: false });
    });
  });
  return out.sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.n < b.n ? -1 : a.n > b.n ? 1 : 0);
}
const esHabil = (f, feriados) => { const w = new Date(Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10))).getUTCDay(); return w !== 0 && w !== 6 && (feriados || []).indexOf(f) < 0; };
/** El mismo día si es hábil; si no, el hábil anterior. */
const habilAntes = (f, feriados) => { let x = f; for (let i = 0; i < 15 && !esHabil(x, feriados); i++) x = restarDias(x, 1); return x; };
/**
 * Avisos de vencimientos del día f en una franja, sin los pagados:
 * - 'tarde' (19 h): desde "antes" días antes del vencimiento, mientras falte el aviso del día;
 * - 'manana' (9 h): el día del vencimiento, o el hábil anterior si vence en fin de semana o feriado.
 * clave identifica el aviso para no repetirlo.
 */
function avisosVencDe(d, f, franja, feriados) {
  return vencimientosDe(d, f, 31, 0).filter(x => {
    if (x.pagado) return false;
    const dia = habilAntes(x.fecha, feriados);
    if (franja === 'manana') return f >= dia && f <= x.fecha;
    return x.antes > 0 && f >= restarDias(x.fecha, x.antes) && f < dia;
  }).map(x => Object.assign({ clave: x.k + ':' + franja, diaAviso: habilAntes(x.fecha, feriados) }, x));
}

/* ───────── Comercio de un movimiento ───────── */
const normTxt = t => String(t === null || t === undefined ? '' : t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
/**
 * Clave del comercio para las reglas aprendidas y los cargos que se repiten, sin el procesador de pago (MERPAGO*, DLO*,
 * PAYU*, GOOGLE *), sin números y sin la sucursal: k1 es la primera palabra ("EASY QUILMES" y "EASY CENTRO" son "easy");
 * k2, las dos primeras, para separar lo que empieza igual y va a otra categoría. En las transferencias la clave es el nombre entero.
 * vieja: la clave de antes de la app 1.39.0 (las dos primeras palabras tal cual), para que las reglas guardadas sigan valiendo.
 */
const PROCESADOR = /^(merpago|mercadopago|mercado pago|mp|dlo|dlocal|payu|google|paypal|ar)\s*\*\s*/;
const SIN_CLAVE = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'en', 'sa', 'srl', 'sas', 'com', 'www', 'arg', 'deb', 'aut', 'debito', 'automatico', 'contado', 'suc', 'sucursal', 'the', 'soy', 'tu', 'mi', 'san', 'santa']);
function claveComercio(desc) {
  let t = normTxt(desc).trim();
  const vieja = t.replace(/[^a-z ]/g, ' ').trim().split(/\s+/).filter(w => w.length > 2).slice(0, 2).join(' ');
  const transf = /^transferencia (enviada|recibida)\s/.test(t);
  t = t.replace(/^(transferencia (enviada|recibida)|reembolso( de)?|devolucion( de)?)\s+/, '');
  for (let i = 0; i < 4 && PROCESADOR.test(t); i++) t = t.replace(PROCESADOR, '');
  const w = t.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(x => x.length > 2 && !/\d/.test(x) && !SIN_CLAVE.has(x));
  if (!w.length) return { k1: '', k2: '', vieja };
  if (transf) return { k1: w.slice(0, 4).join(' '), k2: '', vieja };
  return { k1: w[0], k2: w.length > 1 ? w[0] + ' ' + w[1] : '', vieja };
}

/* ───────── Regla aprendida del comercio (la usan la importación, la carga desde los avisos y el servidor) ───────── */
/**
 * Regla de Config.reglas para el comercio desc: primero las dos palabras, después la primera y por último la clave vieja.
 * Solo vale si la categoría existe; la subcategoría, si no existe, pasa a la primera. { key, cat, sub } o null.
 */
function reglaComercio(desc, tipo, cfg) {
  const R = (cfg && cfg.reglas) || {}, k = claveComercio(desc), lista = (cfg && (tipo === 'ingreso' ? cfg.ingresos : cfg.gastos)) || [], keys = [k.k2, k.k1, k.vieja];
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i], v = key && R[key];
    if (!Array.isArray(v)) continue;
    const c = lista.filter(x => x && x.n === v[0])[0];
    if (c) { const subs = c.subs || []; return { key: key, cat: v[0], sub: subs.indexOf(v[1]) >= 0 ? v[1] : subs[0] || '' }; }
  }
  return null;
}
/** Importe de cada cuota: los centavos que no dan la división van a la última ($100.000 en 3: 33.333,33 + 33.333,33 + 33.333,34). */
function montosCuotas(total, n) {
  n = Math.max(1, Math.round(Number(n) || 1));
  const c = Math.round(total / n * 100) / 100, u = Math.round((total - c * (n - 1)) * 100) / 100;
  return Array.from({ length: n }, (_, i) => i === n - 1 ? u : c);
}

/* ───────── Avisos de consumo del mail (etapa 12) ───────── */
const ENTIDADES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', iexcl: '¡', iquest: '¿', ordm: 'º', deg: '°' };
/** Texto de un mail en HTML: sin estilos, comentarios ni etiquetas, con las entidades resueltas. marcar: las negritas (<b>) quedan entre asteriscos. */
function textoDeHtml(html, marcar) {
  return String(html || '').replace(/<(style|head|script|title)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/?(b|strong)\b[^>]*>/gi, marcar ? '*' : '').replace(/<br\s*\/?>|<\/(p|div|tr|td|table|li)\s*>/gi, ' ').replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => e[0] === '#' ? String.fromCharCode(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENTIDADES[e] !== undefined ? ENTIDADES[e] : m))
    .replace(/[\s\u00a0]+/g, ' ').trim();
}
// Payway: "consumo de *$ 12.345,67* en el establecimiento *COMERCIO *, el día *01/02/2026* a las *10:30hs* con la tarjeta de *TITULAR* finalizada en *1234*".
// La primera lee el texto con las negritas marcadas; la segunda, un texto plano sin marcas (el comercio puede traer asteriscos: MERPAGO*X).
const AVISO_RE = [
  /consumo de \*(U\$S|\$) ?([\d.]+,\d{2})(?: en (\d+) cuotas)? ?\* en el establecimiento \*(.+?) ?\*, el d[ií]a \*(\d{2})\/(\d{2})\/(\d{4}) ?\* a las \*(\d{2}):(\d{2}) ?hs ?\* con la tarjeta de \*(.+?) ?\* finalizada en \*(\d{4}) ?\*/i,
  /consumo de (U\$S|\$) ?([\d.]+,\d{2})(?: en (\d+) cuotas)? en el establecimiento (.+?) ?, el d[ií]a (\d{2})\/(\d{2})\/(\d{4}) a las (\d{2}):(\d{2}) ?hs con la tarjeta de (.+?) finalizada en (\d{4})\b/i];
/**
 * Lee un aviso de consumo (el cuerpo en HTML o en texto). Devuelve { moneda: 'ARS' | 'USD', importe (el total, también en cuotas),
 * cuotas (1 si no las hay), comercio, dia (YYYY-MM-DD, la hora local del aviso), hora (HH:MM), titular, fin (los cuatro números) }, o null.
 */
function leerAvisoConsumo(cuerpo) {
  const s = String(cuerpo || ''), textos = /<[a-z!\/]/i.test(s) ? [textoDeHtml(s, true), textoDeHtml(s, false)] : [s.replace(/[\s\u00a0]+/g, ' ')];
  for (let i = 0; i < textos.length; i++) for (let j = 0; j < AVISO_RE.length; j++) {
    const m = AVISO_RE[j].exec(textos[i]);
    if (!m) continue;
    const dia = m[7] + '-' + m[6] + '-' + m[5], d = new Date(dia + 'T12:00:00Z');
    const importe = Number(m[2].replace(/\./g, '').replace(',', '.'));
    if (isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== dia || !(importe > 0)) return null;
    return { moneda: m[1] === '$' ? 'ARS' : 'USD', importe: importe, cuotas: m[3] ? Math.max(1, Number(m[3])) : 1, comercio: m[4].replace(/\s+/g, ' ').trim(),
      dia: dia, hora: m[8] + ':' + m[9], titular: m[10].replace(/\s+/g, ' ').trim(), fin: m[11] };
  }
  return null;
}
/** La tarjeta de Config.tarjetas con esos cuatro números en el nombre ("Visa 1234 · Ana"). '' si ninguna o más de una. */
function tarjetaDeFin(fin, tarjetas) {
  const f = String(fin || '').replace(/\D/g, '');
  if (f.length !== 4) return '';
  const L = (tarjetas || []).filter(t => String(t).replace(/\D/g, ' ').split(/\s+/).indexOf(f) >= 0);
  return L.length === 1 ? L[0] : '';
}
/** ¿El movimiento es un provisorio de un aviso de consumo? Devuelve la tarjeta ('' si no lo es). */
const tarjetaDeAviso = m => { const o = String((m && m.origen) || ''); return o.indexOf('aviso:') === 0 ? o.slice(6) : ''; };
/**
 * Movimientos de un aviso, como los de un consumo del resumen: la compra (o la cuota 1, el día del aviso, con origen aviso:<tarjeta>)
 * y las cuotas proyectadas (el 1° de cada mes siguiente, origen "cuotas"). En dólares, en pesos al dólar provisorio o.tc,
 * con "(US$ x)" en la nota. o: { id, tarjeta, quien, metodo, categoria, subcategoria, revisar, tc }.
 */
function movsDeAviso(av, o) {
  const usd = av.moneda === 'USD', tc = Number(o.tc) || 0, n = av.cuotas > 1 ? av.cuotas : 1;
  const enUsd = montosCuotas(av.importe, n), M = usd ? montosCuotas(Math.round(av.importe * tc * 100) / 100, n) : enUsd;
  const base = { tipo: 'gasto', categoria: o.categoria || '', subcategoria: o.subcategoria || '', metodo: o.metodo || '', quien: o.quien || '', para: '', revisar: '', fechaReal: '' };
  return M.map((monto, i) => Object.assign({}, base, { nota: av.comercio + (usd ? ' (US$ ' + enUsd[i] + ')' : ''), monto: monto, cuota: n > 1 ? (i + 1) + '/' + n : '' }, i === 0
    ? { id: o.id, fecha: av.dia, fechaReal: av.dia, origen: 'aviso:' + o.tarjeta, revisar: o.revisar || '' }
    : { id: o.id + '-' + (i + 1), fecha: ymMas(av.dia.slice(0, 7), i) + '-01', origen: 'cuotas' }));
}
/**
 * ¿La compra del aviso ya está cargada? m1 es el primer movimiento de movsDeAviso. Busca un gasto de la misma persona y medio de pago,
 * con el mismo importe (en dólares, los mismos dólares de la nota, o los pesos con 5% de margen) y la misma cuota, hasta un día antes
 * o después. No cuenta otros avisos (dos compras iguales el mismo día son dos) ni las cuotas proyectadas. usados: ids ya tomados.
 * Devuelve el movimiento o null.
 */
function avisoYaCargado(movs, m1, usados) {
  const u1 = usdDeNota(m1.nota), k1 = String(m1.cuota || '').split('/')[0] || '1', dia = m1.fechaReal || m1.fecha;
  return (movs || []).filter(m => m && !m.borrado && m.tipo === 'gasto' && m.quien === m1.quien && m.metodo === m1.metodo && !(usados && usados[m.id])
    && !tarjetaDeAviso(m) && m.origen !== 'cuotas' && m.origen !== 'proyectada' && (String(m.cuota || '').split('/')[0] || '1') === k1
    && Math.min(Math.abs(diasEntre(String(m.fecha), dia)), m.fechaReal ? Math.abs(diasEntre(String(m.fechaReal), dia)) : 99) <= 1
    && (u1 != null ? (usdDeNota(m.nota) != null ? Math.abs(usdDeNota(m.nota) - u1) < 0.015 : Math.abs(m.monto - m1.monto) <= m1.monto * 0.05) : Math.abs(m.monto - m1.monto) < 1))[0] || null;
}
/**
 * ¿La compra del aviso ya está cargada a mano en 2 a 4 movimientos (la persona la desglosó en el momento)? Solo en pesos y sin cuotas:
 * gastos de la misma persona y medio de pago, sin cuota, hasta un día antes o después, que suman el importe (±$2). No cuenta los que
 * vinieron de un resumen, de otro aviso ni las proyectadas. Devuelve la lista o null.
 */
function avisoDesglosado(movs, m1, usados) {
  if (usdDeNota(m1.nota) != null || m1.cuota) return null;
  const dia = m1.fechaReal || m1.fecha, total = m1.monto;
  const c = (movs || []).filter(m => m && !m.borrado && m.tipo === 'gasto' && m.quien === m1.quien && m.metodo === m1.metodo && !(usados && usados[m.id])
    && !tarjetaDeAviso(m) && String(m.origen || '').indexOf('resumen:') !== 0 && m.origen !== 'cuotas' && m.origen !== 'proyectada' && !m.cuota
    && m.monto > 0 && m.monto < total && Math.min(Math.abs(diasEntre(String(m.fecha), dia)), m.fechaReal ? Math.abs(diasEntre(String(m.fechaReal), dia)) : 99) <= 1).slice(0, 16);
  let hallado = null;
  const buscar = (desde, suma, sel) => {
    if (hallado || sel.length > 4) return;
    if (sel.length >= 2 && Math.abs(suma - total) <= 2) { hallado = sel.slice(); return; }
    for (let j = desde; j < c.length && !hallado; j++) if (suma + c[j].monto <= total + 2) { sel.push(c[j]); buscar(j + 1, suma + c[j].monto, sel); sel.pop(); }
  };
  buscar(0, 0, []);
  return hallado;
}

/* ───────── Por cobrar (etapa 7): percepciones y reintegros ───────── */
/*
 * Un movimiento de tipo "cobrar" no es gasto ni ingreso: es plata de la familia que tiene otro. Positivo = nace el crédito
 * (la percepción RG 5617 del resumen, un reintegro que se espera); negativo = se cobró (la devolución "DEV.IMP. RG 5617",
 * el reintegro acreditado). Categoría "Por cobrar", subcategoría "Percepciones" o "Reintegros".
 * Se emparejan por importe: primero el igual (menos de $1), después el más parecido dentro del 10% (la devolución puede
 * venir en dólares). Un cobro con origen "cobro:<id>" va con ese crédito.
 */
const COBRAR = { tipo: 'cobrar', cat: 'Por cobrar', percep: 'Percepciones', reint: 'Reintegros' };
const RG_PERCEP = /(^|[^a-z0-9])rg\.?\s*(5617|4815)\b/;
/** ¿El renglón es la percepción a cuenta de Ganancias y Bienes Personales por consumos en moneda extranjera, o su devolución? */
const esPercepcion = desc => RG_PERCEP.test(normTxt(desc));
const esDevPercepcion = desc => { const t = normTxt(desc); return RG_PERCEP.test(t) && /(^|[^a-z])(dev|devol|devolucion|reint|reintegro)([^a-z]|$)/.test(t); };
const porFechaAsc = (a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0;
/**
 * Lo que está por cobrar el día f, con los movimientos hasta "hasta" (para el balance de un mes: su último día):
 * - pendientes: [{ id, fecha, monto, sub, nota, quien, origen, tarjeta, dias, resumenes, atrasada }], del más viejo al más nuevo.
 *   resumenes: cuántos resúmenes de esa tarjeta cerraron después del que trajo la percepción; con dos o más, atrasada;
 * - pares: [{ alta, cobro }] ya cobrados; sueltos: cobros sin su crédito; total: la suma de los pendientes.
 */
function porCobrarDe(d, f, hasta) {
  const lim = hasta || '9999-12-31';
  const L = (d.movs || []).filter(m => m.tipo === COBRAR.tipo && String(m.fecha) <= lim);
  const pos = L.filter(m => m.monto > 0).sort(porFechaAsc), neg = L.filter(m => m.monto < 0).sort(porFechaAsc);
  const usado = {}, pares = [], sueltos = [];
  neg.forEach(n => {
    const a = -n.monto, o = String(n.origen || ''), link = o.indexOf('cobro:') === 0 ? o.slice(6) : '';
    const libres = pos.filter(p => !usado[p.id] && p.fecha <= n.fecha && (link ? p.id === link : p.subcategoria === n.subcategoria));
    const iguales = libres.filter(p => Math.abs(p.monto - a) < 1);
    let p = iguales.filter(x => x.origen === n.origen)[0] || iguales[0] || (link ? libres[0] : null);
    if (!p) p = libres.filter(x => Math.abs(x.monto - a) <= x.monto * 0.1).sort((x, y) => Math.abs(x.monto - a) - Math.abs(y.monto - a))[0];
    if (p) { usado[p.id] = 1; pares.push({ alta: p, cobro: n }); } else sueltos.push(n);
  });
  const R = (d.resumenes || []).filter(r => FECHA.test(r.cierre || ''));
  const pendientes = pos.filter(p => !usado[p.id]).map(p => {
    const o = String(p.origen || ''), tarjeta = o.indexOf('resumen:') === 0 ? o.slice(8) : '';
    const cierres = R.filter(r => r.tarjeta === tarjeta && r.cierre >= p.fecha && r.cierre <= lim).map(r => r.cierre).sort();
    const resumenes = Math.max(0, cierres.filter((c, i) => cierres.indexOf(c) === i).length - 1);
    return { id: p.id, fecha: p.fecha, monto: p.monto, sub: p.subcategoria, nota: p.nota || '', quien: p.quien || '', origen: o, tarjeta, dias: Math.max(0, diasEntre(p.fecha, f)), resumenes, atrasada: p.subcategoria === COBRAR.percep && resumenes >= 2 };
  });
  return { pendientes, pares, sueltos, total: Math.round(pendientes.reduce((s, p) => s + p.monto, 0) * 100) / 100 };
}

/* ───────── Cargos que se repiten (etapa 7) ───────── */
/**
 * Inflación acumulada entre dos meses: los IPC mensuales (Config.ipc, en %) de los meses que siguen a "de" hasta "a".
 * Si falta alguno (el del mes todavía no se publicó), usa el último conocido y lo cuenta en "estimados". Sin ningún dato, null.
 */
function ipcEntre(ipc, de, a) {
  const I = ipc || {}, ks = Object.keys(I).filter(k => /^\d{4}-\d{2}$/.test(k) && isFinite(Number(I[k])) && I[k] !== '' && I[k] !== null).sort();
  if (!ks.length) return null;
  let k = 1, estimados = 0;
  for (let ym = ymMas(de, 1), i = 0; ym <= a && i < 240; ym = ymMas(ym, 1), i++) {
    let v;
    if (ks.indexOf(ym) >= 0) v = Number(I[ym]);
    else { const antes = ks.filter(x => x < ym); v = Number(I[antes.length ? antes[antes.length - 1] : ks[0]]); estimados++; }
    k *= 1 + v / 100;
  }
  return { v: k - 1, estimados, ultimo: ks[ks.length - 1] };
}
const CARGO_MESES = 6, CARGO_MARGEN = 0.03;
const usdDeNota = n => { const m = /\(US\$ ([\d.]+)\)/.exec(n || ''); return m ? Number(m[1]) : null; };
const notaLimpia = n => String(n || '').replace(/\([^)]*\)?/g, ' ').replace(/\s·\s.*$/, '').replace(/\b\d{6,}\b/g, ' ').replace(/\s+/g, ' ').trim();
/**
 * Cargos que se repiten, mirados desde el mes ym. Un cargo es un gasto sin cuotas del mismo comercio y persona (la clave de
 * claveComercio) o, si no tiene comercio, de la misma subcategoría y persona, que viene una o dos veces por mes con un importe
 * parecido. Es recurrente si está en 3 de los últimos 4 meses.
 * - lista: [{ k, nombre, quien, cat, sub, usd, ult, hoy, pesos, anual, var3, inf3, var6, inf6, falta }], de mayor a menor;
 *   "hoy" es el importe del último mes en que vino (en dólares si el cargo es en dólares) y "pesos", ese importe en pesos;
 * - avisos: [{ tipo: 'sube' | 'nuevo' | 'falta' | 'doble', k, nombre, quien, ... }];
 *   sube: el importe de ym es mayor que el anterior y la variación desde el mes más viejo (hasta 6 atrás) pasa a la inflación
 *   del mismo período por más de 3 puntos (un cargo en dólares se compara en dólares, sin inflación);
 *   falta: solo si el mes está cerrado o ya pasó el siguiente (los consumos con tarjeta llegan con el resumen del mes que sigue).
 */
function cargosDe(d, ym, hoyF) {
  const cfg = d.cfg || {}, fuera = {}, desde = ymMas(ym, -CARGO_MESES), viejo = ymMas(ym, -2), M = [];
  (cfg.gastos || []).forEach(c => { if (c.grupo === 'ahorro') fuera[c.n] = 1; });
  let hayAntes = false;
  (d.movs || []).forEach(m => {
    const k = String(m.fecha).slice(0, 7);
    if (m.tipo !== 'gasto') return;
    if (k < viejo) hayAntes = true;
    if (!(m.monto > 0) || m.cuota || k < desde || k > ym || fuera[m.categoria] || /^arqueo/.test(m.origen || '')) return;
    M.push({ m, k, c: claveComercio(m.nota).k1, b: m.categoria + '|' + m.subcategoria + '|' + (m.quien || '') });
  });
  M.sort((x, y) => x.k < y.k ? -1 : x.k > y.k ? 1 : x.m.monto - y.m.monto);
  // 1. Con comercio: un grupo por comercio y persona.
  const G = {}, U = [];
  M.filter(x => x.c).forEach(x => {
    const key = 'c:' + x.c + '|' + (x.m.quien || '');
    const g = G[key] || (G[key] = { k: key, comercio: x.c, b: x.b, meses: {} });
    if (!G[key].listo) { G[key].listo = true; U.push(g); }
    (g.meses[x.k] = g.meses[x.k] || []).push(x.m);
  });
  // 2. Sin comercio (lo que vino de la planilla): cadenas por subcategoría, persona e importe parecido (35%, primero el más
  //    cercano). Una subcategoría con más de cuatro por mes es un gasto habitual, no un cargo.
  const B = {}, S = [], sinNota = {};
  M.filter(x => !x.c).forEach(x => { const o = B[x.b] || (B[x.b] = {}); (o[x.k] = o[x.k] || []).push(x.m); if (!sinNota[x.b] || x.k < sinNota[x.b]) sinNota[x.b] = x.k; });
  Object.keys(B).forEach(b => {
    const ks = Object.keys(B[b]).sort(), mios = [];
    if (ks.some(k => B[b][k].length > 4)) return;
    ks.forEach(k => {
      const libres = B[b][k].slice(), pares = [];
      libres.forEach(m => mios.forEach(g => { const dif = Math.abs(m.monto / g.valor - 1); if (!g.meses[k] && g.fin >= ymMas(k, -2) && dif <= 0.35) pares.push({ m, g, dif }); }));
      pares.sort((x, y) => x.dif - y.dif).forEach(x => { if (x.g.meses[k] || libres.indexOf(x.m) < 0) return; x.g.meses[k] = [x.m]; libres.splice(libres.indexOf(x.m), 1); });
      libres.forEach(m => {
        const igual = mios.filter(g => g.meses[k] && g.meses[k].length === 1 && Math.abs(g.meses[k][0].monto - m.monto) <= Math.max(1, m.monto * 0.05))[0];
        if (igual) { igual.meses[k].push(m); return; }
        const g = { k: 's:' + b + '|' + S.length, comercio: '', b, meses: {} }; g.meses[k] = [m]; mios.push(g); S.push(g);
      });
      mios.forEach(g => { if (g.meses[k]) { g.valor = g.meses[k][0].monto; g.fin = k; } });
    });
  });
  // 3. La cadena sin comercio sigue en el comercio de su subcategoría que empieza después, con un importe parecido (35%).
  const total = (g, k) => g.meses[k].reduce((a, m) => a + m.monto, 0), uniones = [];
  S.forEach(s => U.forEach(g => { const ini = Object.keys(g.meses).sort()[0]; if (g.b !== s.b || ini <= s.fin) return; const dif = Math.abs(total(g, ini) / s.valor - 1); if (dif <= 0.35) uniones.push({ s, g, dif }); }));
  uniones.sort((x, y) => x.dif - y.dif).forEach(x => { if (x.s.unida || x.g.unido) return; x.s.unida = x.g.unido = true; Object.keys(x.s.meses).forEach(k => { x.g.meses[k] = x.s.meses[k]; }); });
  S.forEach(s => { if (!s.unida) U.push(s); });
  const ymHoy = hoyF ? hoyF.slice(0, 7) : '', completo = !!((d.meses || {})[ym] && d.meses[ym].estado === 'cerrado') || (!!ymHoy && ym < ymMas(ymHoy, -1));
  const lista = [], avisos = [];
  U.forEach(g => {
    const key = g.k, ks = Object.keys(g.meses).sort();
    const todos = ks.reduce((a, k) => a.concat(g.meses[k]), []), usd = todos.every(m => usdDeNota(m.nota) !== null);
    const valor = m => usd ? usdDeNota(m.nota) : m.monto;
    if (ks.some(k => g.meses[k].length > 2)) return;
    // Dos iguales en el mes, cuando lo normal es uno.
    const act = g.meses[ym] || [], otros = ks.filter(k => k !== ym);
    const doble = act.length === 2 && Math.abs(valor(act[0]) - valor(act[1])) <= Math.max(1, valor(act[0]) * 0.01) && otros.length >= 2 && otros.every(k => g.meses[k].length === 1);
    // Importe del mes: si vinieron dos parecidos (un débito de fin de mes que cayó dos veces en el mismo mes), el último;
    // P es el primero, para medir la suba desde el más viejo. Si son dos cosas distintas del mismo comercio, el promedio.
    const V = {}, P = {};
    ks.forEach(k => {
      const L = g.meses[k].slice().sort(porFechaAsc).map(valor), mx = Math.max.apply(null, L), mn = Math.min.apply(null, L), junto = mn > 0 && mx / mn <= 1.1;
      V[k] = junto ? L[L.length - 1] : L.reduce((a, x) => a + x, 0) / L.length; P[k] = junto ? L[0] : V[k];
    });
    const vals = ks.map(k => V[k]), mx = Math.max.apply(null, vals), mn = Math.min.apply(null, vals);
    if (!(mn > 0) || mx / mn > 2) return;
    const en = (a, b) => ks.filter(k => k >= ymMas(ym, a) && k <= ymMas(ym, b)).length;
    const recurrente = en(-3, 0) >= 3, falta = en(-4, -1) >= 3 && !V[ym];
    const u = todos.slice().sort(porFechaAsc).pop(), nombre = g.comercio ? notaLimpia(u.nota).slice(0, 40) || g.comercio : u.subcategoria, base0 = { k: key, nombre, quien: u.quien || '', cat: u.categoria, sub: u.subcategoria, usd };
    if (recurrente || (falta && completo)) {
      const ult = ks[ks.length - 1], uM = g.meses[ult].slice().sort(porFechaAsc), pesos = usd ? uM[uM.length - 1].monto : V[ult];
      const vr = n => { const b = ymMas(ult, -n); return P[b] ? V[ult] / P[b] - 1 : null; };
      const inf = n => { if (usd) return 0; const x = ipcEntre(cfg.ipc, ymMas(ult, -n), ult); return x ? x.v : null; };
      lista.push(Object.assign({ ult, hoy: V[ult], pesos, anual: pesos * 12, var3: vr(3), inf3: vr(3) === null ? null : inf(3), var6: vr(6), inf6: vr(6) === null ? null : inf(6), falta: falta && completo }, base0));
    }
    if (doble) avisos.push(Object.assign({ tipo: 'doble', monto: valor(act[0]) }, base0));
    if (falta && completo) avisos.push(Object.assign({ tipo: 'falta', monto: V[ks[ks.length - 1]], ult: ks[ks.length - 1] }, base0));
    if (V[ym] && recurrente) {
      const prev = otros.filter(k => k < ym).pop(), b = ks[0];
      const estable = ks.every((k, i) => i === 0 || V[k] >= V[ks[i - 1]] * 0.95);
      if (prev && b < ym && estable && V[ym] > V[prev] * 1.005) {
        const x = usd ? { v: 0, estimados: 0 } : ipcEntre(cfg.ipc, b, ym), v = V[ym] / P[b] - 1;
        if (x && v - x.v > CARGO_MARGEN) avisos.push(Object.assign({ tipo: 'sube', monto: V[ym], antes: P[b], desde: b, variacion: v, inflacion: x.v, estimados: x.estimados }, base0));
      }
    }
    // Nuevo: segundo mes seguido con casi el mismo importe y sin nada antes. Si antes había cargos sin comercio en esa
    // subcategoría (la planilla), no se puede saber y no se avisa.
    if (hayAntes && V[ym] && V[ymMas(ym, -1)] && ks.length === 2 && !(sinNota[g.b] && sinNota[g.b] < ymMas(ym, -1)) && Math.max(V[ym], V[ymMas(ym, -1)]) / Math.min(V[ym], V[ymMas(ym, -1)]) <= 1.1)
      avisos.push(Object.assign({ tipo: 'nuevo', monto: V[ym] }, base0));
  });
  const orden = { sube: 0, doble: 1, falta: 2, nuevo: 3 };
  lista.sort((a, b) => b.anual - a.anual);
  avisos.sort((a, b) => orden[a.tipo] - orden[b.tipo] || (b.monto || 0) - (a.monto || 0));
  const xi = ipcEntre(cfg.ipc, ym, ym);
  return { lista, avisos, ipcUltimo: xi ? xi.ultimo : '' };
}

/* ───────── La orden concreta y las cuotas ───────── */
/** Hacia abajo, a 2 decimales en pesos y a 3 en dólares (un límite nunca paga más que el número que lo originó). */
const redAbajo = (x, usd) => { const k = usd ? 1000 : 100; return Math.floor(x * k + 1e-7) / k; };
/**
 * Orden con precio límite para un cedear: la paridad es la acción en EE. UU. × CCL / ratio (la especie en dólares, acción / ratio),
 * y el límite no pasa del techo de la zona de entrada del motor (US$ de la acción) pasado a la misma moneda.
 * o: { sub (acción en EE. UU., US$), ccl, ratio, moneda ('USD' en la especie D), techoUSD (opcional), precio (del cedear, opcional) }.
 * Devuelve { paridad, techo, limite, acotado, brecha (precio contra la paridad) } o null.
 */
function paridadCedear(o) {
  const r = Number(o && o.ratio), s = Number(o && o.sub), usd = !!(o && o.moneda === 'USD'), fx = usd ? 1 : Number(o && o.ccl);
  if (!(r > 0) || !(s > 0) || !(fx > 0)) return null;
  const par = s * fx / r, tU = Number(o.techoUSD), techo = tU > 0 ? tU * fx / r : null, acotado = techo != null && techo < par, p = Number(o.precio);
  return { paridad: Math.round(par * 1000) / 1000, techo: techo == null ? null : redAbajo(techo, usd), limite: redAbajo(acotado ? techo : par, usd), acotado, brecha: p > 0 ? p / par - 1 : null };
}
/**
 * Con dólares en la cuenta: comprar la especie en dólares (a su punta vendedora) o vender los dólares por MEP (comprar el bono en
 * dólares y venderlo en pesos: dos comisiones de bonos) y comprar la especie en pesos. o: { askP, askD, mepVenta (pesos por dólar al
 * vender), costoMep (lo que cuestan las dos puntas del MEP, en tanto por uno) }. Devuelve { directo, viaPesos (US$ por cedear), conviene, ahorro } o null.
 */
function rutaEspecie(o) {
  const aP = Number(o && o.askP), aD = Number(o && o.askD), m = Number(o && o.mepVenta), c = Number(o && o.costoMep) || 0;
  if (!(aP > 0) || !(aD > 0) || !(m > 0)) return null;
  const via = aP / m * (1 + c);
  return { directo: aD, viaPesos: via, conviene: via < aD ? 'pesos' : 'dolares', ahorro: Math.abs(1 - Math.min(via, aD) / Math.max(via, aD)) };
}
/**
 * Cuotas sin interés contra contado: a qué descuento equivale pagar en n cuotas iguales (la primera hoy, una por mes) con una tasa
 * mensual i. Si el contado ofrece un descuento mayor, conviene el contado.
 */
function descuentoCuotas(n, i) {
  n = Math.round(Number(n)); i = Number(i);
  if (!(n > 1) || !(i > 0)) return 0;
  let vp = 0; for (let k = 0; k < n; k++) vp += 1 / Math.pow(1 + i, k);
  return 1 - vp / n;
}
/** Nombres de las categorías y medios de pago con un papel fijo (Config.roles los pisa). Los usan la app y el servidor. */
const ROLES_DEF = { tarjeta: 'Tarjeta de Crédito', transferencia: 'Transferencia Bancaria', billetera: 'Transferencia MP', efectivo: 'Efectivo', catImpuestos: 'Servicios e Impuestos', subImpuestos: 'Comisiones Bancarias', subSueldo: 'Sueldo Neto', catOtrosIngresos: 'Otros Ingresos' };

return {
  paridadCedear, rutaEspecie, descuentoCuotas, ROLES_DEF,
  normTxt, claveComercio, reglaComercio, montosCuotas, textoDeHtml, leerAvisoConsumo, tarjetaDeFin, tarjetaDeAviso, movsDeAviso, avisoYaCargado, avisoDesglosado, COBRAR, esPercepcion, esDevPercepcion, porCobrarDe, ipcEntre, cargosDe, CARGO_MARGEN, usdDeNota, ymMas,
  restarDias, diasEntre, addMeses, sigHabil, idxHasta, tir, numAR, fmtP, pct1, numS, nc,
  sma, ema, smaN, rma, ventana, maxV, minV, trueRange, dmi, sarParab, superTrend, ichimoku, cciCalc, obvCalc, rsi, indicadores, velasSub,
  vwapDesde, perfilVol, fibo, semanaDe, agruparVelas, corregirSerie, splitTxt, ADR_AR, distEdicion, basesBYMA, accionesBase, accionesParecidas,
  cagr, multiplos, umbralesDe, carteraLiteDe, invDeD,
  POLITICA_DEF, politicaCon, politicaCfgDe, politicaError, claseDe, metasListaDe, reservadoDe, politicaDe, custodiasDe,
  aporteDe, rebalanceoDe, planLoteDe, aportesAnotadosDe, aporteCubierto, avisoAporteDe, avisoBandasDe, avisoLoteDe, comprablesDe, indiceSugeridoDe, costoClaseDe, finDeMes,
  tcMepDe, mepEnDe, EFECTIVO, efectoOp, factorOp, ordenOps, activoEn, precioEnDe, ymSaldoDe, tenenciasDe,
  splitsDe, factorEntreDe, posConSplits, diarioConSplits, cclEnDe, revisionPrecioDe, escalonesCedear, ratiosPendientesDe, SALTO_RATIO,
  cuotasIguales, BONOS_SOB, familiaSob, condBonoDe, dias30, fechasPago, tasaEn, flujosBono, metricasBono, precioBonoDe, pagosProximosDe,
  UMBRALES_DEF, REGLAS_OHLC, usaSerie, serieIndicDe, txtReglaDe, evalReglaDe,
  fijosPendientesDe, diasDelMes, fechaMasMeses, recordatoriosDe,
  VENC_ANTES, vencFechasEntre, titularTarjeta, vencimientosDe, esHabil, habilAntes, avisosVencDe
};
})();
