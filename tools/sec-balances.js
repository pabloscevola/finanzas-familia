'use strict';
/*
 * Balances de la SEC para la pantalla Análisis (Etapa 2b, fase A3).
 *
 * La SEC rechaza los pedidos que salen de Google Apps Script y no permite pedir los balances desde el navegador, así que
 * GitHub Actions corre este script una vez por semana (.github/workflows/balances-sec.yml). Arma el universo con los
 * cedears que cotizan en BYMA (data912) que tienen ticker en la SEC, buscados con la acción en EE. UU. de docs/fund/cedears.json
 * (la deja el paso anterior del mismo proceso), y deja un resumen por empresa en docs/fund/TICKER.json.
 * Son datos públicos. Solo vuelve a bajar los datos de una empresa cuando presentó un 10-K o 10-Q nuevo; todas las semanas
 * revisa en Yahoo si hubo un split posterior a la fecha de las acciones. A Yahoo no se le manda el mail de contacto.
 *
 * La SEC pide identificarse con un mail de contacto: SEC_CONTACT es un secreto del repositorio ("Nombre mail").
 * Límite de la SEC: 10 pedidos por segundo; acá se espera entre pedidos.
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const OUT = path.join(__dirname, '..', 'docs', 'fund');
/** docs/nucleo.js: la regla de especies de BYMA (basesBYMA) es la misma que usan la app y el servidor. */
const NUCLEO = (() => { const c = {}; vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'docs', 'nucleo.js'), 'utf8') + '\nthis.NUCLEO = NUCLEO;', c); return c.NUCLEO; })();

const FUND_DUR = { ventas: ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'SalesRevenueNet', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueGoodsNet'],
  bruta: ['GrossProfit'], operativo: ['OperatingIncomeLoss'], neto: ['NetIncomeLoss', 'ProfitLoss'], bpa: ['EarningsPerShareDiluted', 'EarningsPerShareBasic'],
  fco: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'], capex: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets'],
  dividendos: ['PaymentsOfDividendsCommonStock', 'PaymentsOfDividends'], da: ['DepreciationDepletionAndAmortization', 'DepreciationAndAmortization', 'DepreciationAmortizationAndAccretionNet'] };
const FUND_INST = { activos: ['Assets'], patrimonio: ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  caja: ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'], invCP: ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent'],
  deudaTotalLP: ['LongTermDebt'], deudaNoCorr: ['LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations'], deudaCorr: ['LongTermDebtCurrent', 'DebtCurrent'], cortoPlazo: ['ShortTermBorrowings'], papeles: ['CommercialPaper'] };
/** Versión del resumen: si cambia, la próxima corrida rehace todas las empresas aunque no tengan informes nuevos. */
const VERSION_RESUMEN = 3; // 3: acciones con su fuente y corregidas por splits, y la fecha de presentación (filed)
const red = v => v == null || !isFinite(v) ? null : Number(Number(v).toPrecision(9));
/** Días máximos entre el dato de portada de las acciones y el cierre del último balance (más viejo: promedio diluido). */
const ACCIONES_DIAS = 120;
/** Días máximos de las acciones del balance (las empresas que las informan una vez por año, en el 10-K). */
const BALANCE_DIAS = 400;
/** Clases que la SEC informa en otra unidad que la del cedear: Berkshire, en acciones A equivalentes (1 A = 1.500 B). */
const CLASE_EQUIV = { 'BRK-B': { factor: 1500, hasta: 1e8, nota: 'acciones clase A equivalentes × 1.500 (clase B)' } };
/** Sociedades anteriores de un ticker, con la historia que la nueva no trae: ExxonMobil Holdings (2026) sigue a Exxon Mobil Corporation. */
const PREDECESORES = { XOM: [34088] };
const diasF = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

/** Hechos de 10-K y 10-Q de varios conceptos equivalentes: por período gana el primer concepto de la lista, y dentro de él lo último presentado. */
function hechosSec(G, conceptos, unidad, instante) {
  const out = {};
  conceptos.forEach((c, prio) => {
    const L = (G[c] && G[c].units && G[c].units[unidad]) || [];
    L.forEach(h => {
      if (!/^10-[KQ]/.test(h.form || '') || !h.end || !isFinite(Number(h.val)) || (!instante && !h.start)) return;
      const k = instante ? h.end : h.start + '|' + h.end, x = out[k];
      if (x && (x.prio < prio || (x.prio === prio && x.filed >= h.filed))) return;
      out[k] = { s: h.start || '', e: h.end, v: Number(h.val), filed: h.filed || '', prio, d: instante ? 0 : diasF(h.start, h.end) };
    });
  });
  return Object.values(out);
}
/** Últimos doce meses: el último ejercicio más lo que va del actual menos lo mismo del año anterior. */
function ttmSec(L) {
  const D = L.filter(h => h.d > 0 && h.d < 380); if (!D.length) return null;
  const E = D.reduce((m, h) => h.e > m ? h.e : m, ''), cur = D.filter(h => h.e === E).sort((a, b) => b.d - a.d)[0];
  if (cur.d >= 350) return { v: cur.v, fin: E };
  const prev = D.filter(h => Math.abs(diasF(h.e, E) - 365) <= 10 && Math.abs(h.d - cur.d) <= 10)[0];
  const fy = prev && D.filter(h => h.d >= 350 && h.e > prev.e && h.e < E).sort((a, b) => a.e < b.e ? 1 : -1)[0];
  if (fy) return { v: fy.v + cur.v - prev.v, fin: E };
  const ult = D.filter(h => h.d >= 350).sort((a, b) => a.e < b.e ? 1 : -1)[0];
  return ult ? { v: ult.v, fin: ult.e, soloAnual: true } : null;
}
/** Resumen de los balances (en dólares): 10 ejercicios, últimos doce meses y el último balance. */
function resumirSec(J, tk, cik) {
  const G = (J && J.facts && J.facts['us-gaap']) || {}, dei = (J && J.facts && J.facts.dei) || {};
  const r = { ticker: tk, cik, nombre: (J && J.entityName) || tk, moneda: 'USD', anual: { fin: [] }, ttm: {}, balance: null, acciones: null, nota: '' };
  const H = {};
  for (const k in FUND_DUR) H[k] = hechosSec(G, FUND_DUR[k], k === 'bpa' ? 'USD/shares' : 'USD', false);
  const base = H.ventas.some(h => h.d >= 350) ? H.ventas : H.neto;
  if (!base.some(h => h.d >= 350)) { r.nota = 'La SEC no tiene balances en dólares con normas de EE. UU. para ' + tk + '.'; return r; }
  const fines = [...new Set(base.filter(h => h.d >= 350).map(h => h.e))].sort().slice(-10);
  r.anual.fin = fines;
  const anualDe = (L, e) => { const x = L.filter(h => h.d >= 350 && Math.abs(diasF(h.e, e)) <= 7)[0]; return x ? x.v : null; };
  // Los doce meses de cada concepto tienen que terminar en la misma fecha: la más reciente entre ventas y ganancia
  // (los bancos informan las ventas solo una vez por año). Lo que termina en otra fecha no se usa, para no mezclar períodos.
  const cand = [ttmSec(H.ventas), ttmSec(H.neto)].filter(Boolean).sort((a, b) => (a.fin < b.fin) - (a.fin > b.fin) || (a.soloAnual ? 1 : 0) - (b.soloAnual ? 1 : 0)), ref = cand[0];
  if (ref) { r.ttm.fin = ref.fin; r.ttm.soloAnual = !!ref.soloAnual; }
  for (const k in FUND_DUR) { r.anual[k] = fines.map(e => red(anualDe(H[k], e))); const t = ttmSec(H[k]); r.ttm[k] = t && ref && t.fin === ref.fin ? red(t.v) : null; }
  const I = {};
  for (const k in FUND_INST) { I[k] = {}; hechosSec(G, FUND_INST[k], 'USD', true).forEach(h => { I[k][h.e] = h.v; }); }
  r.anual.patrimonio = fines.map(e => I.patrimonio[e] != null ? I.patrimonio[e] : null);
  const fb = Object.keys(I.activos).sort().pop();
  if (fb) {
    const v = k => I[k][fb] != null ? I[k][fb] : null;
    const lp = v('deudaTotalLP') != null ? v('deudaTotalLP') : v('deudaNoCorr') != null ? v('deudaNoCorr') + (v('deudaCorr') || 0) : null;
    const deuda = lp == null && v('cortoPlazo') == null && v('papeles') == null ? null : (lp || 0) + (v('cortoPlazo') || 0) + (v('papeles') || 0);
    r.balance = { fecha: fb, activos: v('activos'), patrimonio: v('patrimonio'), caja: v('caja'), invCP: v('invCP'), deuda };
  }
  // Acciones, de la fuente más confiable a la menos (accionesFuente):
  //  1. portada: el dato de la tapa del último informe, sumando las clases, si no tiene más de 120 días al cierre del último balance
  //     (las empresas que informan por clase, como Visa, Mastercard o Berkshire, dejan en la SEC solo un dato de 2010 a 2015);
  //  2. promedio diluido (o básico) del último período, si termina hasta 120 días antes del balance;
  //  3. balance: las acciones en circulación del último balance que las trae (Hershey las da una vez por año), hasta 400 días antes;
  //  4. si todo es más viejo, queda lo más reciente con `vieja: true` y la corrida lo cambia por el dato de Yahoo (main).
  // Los splits posteriores al dato se corrigen con los de Yahoo (aplicarSplits).
  const SO = ((dei.EntityCommonStockSharesOutstanding && dei.EntityCommonStockSharesOutstanding.units && dei.EntityCommonStockSharesOutstanding.units.shares) || []).filter(h => h.end && Number(h.val) > 0);
  let portada = null;
  if (SO.length) {
    const ult = SO.reduce((m, h) => h.filed > m.filed || (h.filed === m.filed && h.end > m.end) ? h : m, SO[0]), mismas = SO.filter(h => h.accn === ult.accn && h.end === ult.end);
    portada = { fecha: ult.end, cantidad: mismas.reduce((t, h) => t + Number(h.val), 0), clases: mismas.length };
  }
  const fRef = (r.balance && r.balance.fecha) || r.ttm.fin || '', hace = f => fRef ? diasF(f, fRef) : 0;
  const W = hechosSec(G, ['WeightedAverageNumberOfDilutedSharesOutstanding', 'WeightedAverageNumberOfSharesOutstandingBasic'], 'shares', false).filter(h => h.d > 0 && h.d < 380 && h.v > 0)
    .sort((a, b) => (a.e < b.e) - (a.e > b.e) || a.prio - b.prio || a.d - b.d)[0];
  const B = hechosSec(G, ['CommonStockSharesOutstanding'], 'shares', true).filter(h => h.v > 0).sort((a, b) => a.e < b.e ? 1 : -1)[0];
  // El promedio de un período ya viene corregido por un split anterior a la presentación: los splits se cuentan desde esa fecha (informado).
  const prom = W ? Object.assign({ fecha: W.e, cantidad: W.v, clases: 1, promedio: true }, W.filed > W.e ? { informado: W.filed } : {}) : null;
  const bal = B ? Object.assign({ fecha: B.e, cantidad: B.v, clases: 1 }, B.filed > B.e ? { informado: B.filed } : {}) : null;
  if (portada && hace(portada.fecha) <= ACCIONES_DIAS) { r.acciones = portada; r.accionesFuente = 'portada'; }
  else if (prom && hace(prom.fecha) <= ACCIONES_DIAS) { r.acciones = prom; r.accionesFuente = 'promedio diluido'; }
  else if (bal && hace(bal.fecha) <= BALANCE_DIAS) { r.acciones = bal; r.accionesFuente = 'balance'; }
  else {
    const C = [[portada, 'portada'], [prom, 'promedio diluido'], [bal, 'balance']].filter(x => x[0]).sort((a, b) => a[0].fecha < b[0].fecha ? 1 : -1)[0];
    if (C) { r.acciones = Object.assign(C[0], { vieja: true }); r.accionesFuente = C[1]; }
  }
  if (r.acciones && portada && r.accionesFuente !== 'portada') r.acciones.portadaVieja = portada.fecha;
  claseEquiv(r, tk);
  return r;
}
/** Berkshire informa las acciones en clase A equivalentes (cerca de 1,4 millones); el cedear y el precio son de la B (1 A = 1.500 B). */
function claseEquiv(r, tk) {
  const eq = CLASE_EQUIV[tk], A = r && r.acciones;
  if (eq && A && !A.equiv && A.cantidad < eq.hasta) { A.cantidad = Math.round(A.cantidad * eq.factor); A.equiv = eq.nota; }
}
/** Une los hechos de la sociedad anterior con los de la actual (Exxon pasó a una sociedad nueva en 2026): la historia no se pierde. */
function unirHechos(J, previo) {
  if (!previo || !previo.facts) return J;
  if (!J || !J.facts) return previo;
  const out = { entityName: J.entityName, cik: J.cik, facts: {} };
  for (const ns of new Set(Object.keys(previo.facts).concat(Object.keys(J.facts)))) {
    const a = previo.facts[ns] || {}, b = J.facts[ns] || {}; out.facts[ns] = {};
    for (const c of new Set(Object.keys(a).concat(Object.keys(b)))) {
      const ua = (a[c] && a[c].units) || {}, ub = (b[c] && b[c].units) || {}, U = {};
      for (const u of new Set(Object.keys(ua).concat(Object.keys(ub)))) U[u] = (ua[u] || []).concat(ub[u] || []);
      out.facts[ns][c] = { units: U };
    }
  }
  return out;
}
/**
 * Lleva la cantidad de acciones a la base de hoy con los splits posteriores a su fecha ([{fecha, factor}], de Yahoo). Devuelve
 * true si cambió. Guarda el factor aplicado (acciones.split) y la fecha del último split, para poder rehacerlo la semana siguiente.
 */
function aplicarSplits(r, splits) {
  if (!r || !r.acciones || !Array.isArray(splits)) return false;
  const A = r.acciones, ant = Number(A.split) || 1, base = A.cantidad / ant, desde = A.informado || A.fecha;
  let k = 1, ult = '';
  for (const s of splits) if (s.fecha > desde && s.factor > 0 && isFinite(s.factor)) { k *= s.factor; ult = s.fecha; }
  k = Number(k.toPrecision(9));
  if (Math.abs(k / ant - 1) < 1e-9) return false;
  A.cantidad = Math.round(base * k);
  if (k !== 1) { A.split = k; A.splitFecha = ult; } else { delete A.split; delete A.splitFecha; }
  return true;
}

/**
 * Tickers de la SEC de los cedears de BYMA. Las especies en dólares (D) y cable (C) salen con la regla de docs/nucleo.js
 * (basesBYMA), que mira la lista de cedears: BAC y BBD son programas, no especies de BA y BB. Por cada cedear se busca primero la
 * acción en EE. UU. de la lista (DISN → DIS, BRKB → BRK.B, GOLD → B), después el ticker de BYMA con el punto como guion
 * (AKO.B → AKO-B) y, si no está, con guion antes de la última letra (BRKB → BRK-B). Más los agregados en tools/sec-extra.txt.
 * cedears: el contenido de docs/fund/cedears.json ({lista, estimados}); sin él, vale el ticker de BYMA.
 */
function universo(simbolos, sec, extra, cedears) {
  const C = (cedears && cedears.lista) || {}, E = (cedears && cedears.estimados && cedears.estimados.lista) || {}, out = new Set();
  const prog = Object.keys(C).concat(Object.keys(E));
  for (const s of NUCLEO.basesBYMA(simbolos, prog)) {
    const o = (C[s] && C[s].o) || (E[s] && E[s].o) || '', c = [];
    if (o) c.push(o.toUpperCase().replace(/[./]/g, '-'));
    c.push(s.replace(/\./g, '-')); if (/^[A-Z]{4,5}$/.test(s)) c.push(s.slice(0, -1) + '-' + s.slice(-1));
    const tk = c.find(x => sec[x]); if (tk) out.add(tk);
  }
  for (const e of extra || []) if (sec[e]) out.add(e);
  return [...out].sort();
}
/** Informes 10-K y 10-Q (con sus correcciones) de la lista reciente de una empresa. */
const informes = sub => (((sub && sub.filings && sub.filings.recent) || {}).form || []).filter(x => /^10-[KQ](\/A)?$/.test(x)).length;

const espera = ms => new Promise(r => setTimeout(r, ms));
async function pedir(url, ua) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': ua, 'Accept-Encoding': 'gzip, deflate' } });
    if (r.status === 404) return null;
    if (r.ok) return r.json();
    if (r.status === 403 || i >= 2) throw new Error(url + ': ' + r.status);
    await espera(3000 * (i + 1));
  }
}
/** Splits de Yahoo desde una fecha: [{fecha, factor}] o null si no respondió. Sin el mail de la SEC: a Yahoo no se le manda. */
async function splitsYahoo(tk, desde) {
  try {
    const p1 = Math.floor(Date.parse(desde + 'T00:00:00Z') / 1000), p2 = Math.floor(Date.now() / 1000);
    const r = await fetch('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(tk) + '?period1=' + p1 + '&period2=' + p2 + '&interval=1mo&events=split',
      { headers: { 'User-Agent': 'Mozilla/5.0 (finanzas-familia)' } });
    if (!r.ok) return r.status === 404 ? [] : null;
    const R = (await r.json()).chart.result[0], ev = (R.events && R.events.splits) || {}, off = Number(R.meta.gmtoffset) || 0;
    return Object.keys(ev).map(k => ({ fecha: new Date((Number(ev[k].date) + off) * 1000).toISOString().slice(0, 10), factor: ev[k].numerator / ev[k].denominator }))
      .filter(x => x.factor > 0 && isFinite(x.factor)).sort((a, b) => a.fecha < b.fecha ? -1 : 1);
  } catch (e) { return null; }
}

/** Acciones en circulación según Yahoo (último balance trimestral): {fecha, cantidad} o null. Solo para las empresas con el dato de la SEC viejo. */
async function accionesYahoo(tk) {
  try {
    const p2 = Math.floor(Date.now() / 1000), p1 = p2 - 800 * 86400;
    const r = await fetch('https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/' + encodeURIComponent(tk) + '?type=quarterlyOrdinarySharesNumber&period1=' + p1 + '&period2=' + p2,
      { headers: { 'User-Agent': 'Mozilla/5.0 (finanzas-familia)' } });
    if (!r.ok) return null;
    const R = (await r.json()).timeseries.result || [], L = ((R[0] && R[0].quarterlyOrdinarySharesNumber) || []).filter(x => x && x.asOfDate && x.reportedValue && Number(x.reportedValue.raw) > 0);
    const u = L.sort((a, b) => a.asOfDate < b.asOfDate ? -1 : 1).pop();
    return u ? { fecha: u.asOfDate, cantidad: Number(u.reportedValue.raw) } : null;
  } catch (e) { return null; }
}

async function main(o = {}) {
  const ua = o.ua || process.env.SEC_CONTACT, out = o.out || OUT, pedirJ = o.pedir || pedir, pausa = o.pausa != null ? o.pausa : 150, hoy = o.hoy || new Date().toISOString().slice(0, 10);
  const splitsDe = o.splits || splitsYahoo, accionesDe = o.acciones || accionesYahoo, PRED = o.predecesores || PREDECESORES;
  if (!ua || !/@/.test(ua)) throw new Error('Falta SEC_CONTACT: nombre y mail de contacto para la SEC');
  fs.mkdirSync(out, { recursive: true });
  const fIdx = path.join(out, 'index.json'), idx = fs.existsSync(fIdx) ? JSON.parse(fs.readFileSync(fIdx, 'utf8')) : {};
  // La lista de cedears la deja el paso anterior (tools/cedears-comafi.js) en docs/fund; sin ella, valen los tickers de BYMA.
  let cedears = o.cedears || null;
  if (!cedears) { try { cedears = JSON.parse(fs.readFileSync(path.join(out, 'cedears.json'), 'utf8')); } catch (e) { console.error('Sin lista de cedears: ' + e.message); } }
  const ced = (await pedirJ('https://data912.com/live/arg_cedears', ua)) || [];
  const T = (await pedirJ('https://www.sec.gov/files/company_tickers.json', ua)) || {}, sec = {};
  // Un ticker puede tener más de un CIK (XOM): se guardan todos y se elige el que tiene más informes.
  Object.values(T).forEach(x => { const t = String(x.ticker).toUpperCase(), c = Number(x.cik_str); if (!sec[t]) sec[t] = { ciks: [], nombre: x.title }; if (sec[t].ciks.indexOf(c) < 0) sec[t].ciks.push(c); });
  const fExtra = o.extra || path.join(__dirname, 'sec-extra.txt');
  const extra = Array.isArray(fExtra) ? fExtra : fs.existsSync(fExtra) ? fs.readFileSync(fExtra, 'utf8').split(/\r?\n/).map(x => x.replace(/#.*/, '').trim().toUpperCase().replace(/\./g, '-')).filter(Boolean) : [];
  const U = universo(ced.map(x => x.symbol), sec, extra, cedears);
  if (U.length < 10 && !o.pocos) throw new Error('Universo demasiado chico (' + U.length + '): revisar data912 y la lista de la SEC');
  let nuevos = 0, err = 0, hechos = 0, splitsN = 0;
  for (const tk of U) {
    const f = path.join(out, tk + '.json');
    try {
      let cik = sec[tk].ciks[0], sub = null;
      for (const c of sec[tk].ciks) {
        const s = await pedirJ('https://data.sec.gov/submissions/CIK' + String(c).padStart(10, '0') + '.json', ua); await espera(pausa);
        if (!sub || informes(s) > informes(sub)) { sub = s; cik = c; }
      }
      const c10 = String(cik).padStart(10, '0');
      const R = (sub && sub.filings && sub.filings.recent) || {}, i = (R.form || []).findIndex(x => /^10-[KQ](\/A)?$/.test(x)), accn = i >= 0 ? R.accessionNumber[i] : '';
      const filed = i >= 0 && R.filingDate ? String(R.filingDate[i] || '') : '';
      hechos++;
      if (!accn) { idx[tk] = { cik, sin: 'no presenta 10-K ni 10-Q' }; if (fs.existsSync(f)) fs.unlinkSync(f); continue; }
      if (idx[tk] && idx[tk].accn === accn && idx[tk].cik === cik && idx[tk].v === VERSION_RESUMEN && (idx[tk].sin || fs.existsSync(f))) {
        // Sin informe nuevo: solo se revisa si hubo un split desde la fecha de las acciones (SNDK, el 20/11/2026).
        if (!idx[tk].sin) {
          const r = JSON.parse(fs.readFileSync(f, 'utf8')), S = r.acciones ? await splitsDe(tk, r.acciones.informado || r.acciones.fecha) : null;
          if (S && aplicarSplits(r, S)) { fs.writeFileSync(f, JSON.stringify(r) + '\n'); splitsN++; }
        }
        continue;
      }
      let J = await pedirJ('https://data.sec.gov/api/xbrl/companyfacts/CIK' + c10 + '.json', ua); await espera(pausa);
      for (const c of (PRED[tk] || []).filter(x => x !== cik)) { J = unirHechos(J, await pedirJ('https://data.sec.gov/api/xbrl/companyfacts/CIK' + String(c).padStart(10, '0') + '.json', ua)); await espera(pausa); }
      const r = J ? resumirSec(J, tk, cik) : null;
      if (r && r.anual.fin.length) {
        // Sin acciones o con todo lo de la SEC viejo (Visa: portada de 2010; Berkshire: promedio de 2015): el último balance trimestral de Yahoo.
        if (!r.acciones || r.acciones.vieja) {
          const Y = await accionesDe(tk);
          if (Y && (!r.acciones || Y.fecha > r.acciones.fecha)) { r.acciones = Object.assign({ fecha: Y.fecha, cantidad: Y.cantidad, clases: 1 }, r.acciones && r.acciones.fecha ? { portadaVieja: r.acciones.portadaVieja || r.acciones.fecha } : {}); r.accionesFuente = 'Yahoo'; claseEquiv(r, tk); }
        }
        if (r.acciones) { const S = await splitsDe(tk, r.acciones.informado || r.acciones.fecha); if (S) aplicarSplits(r, S); }
        Object.assign(r, { accn, filed, actualizado: hoy, fuente: 'SEC EDGAR' }); fs.writeFileSync(f, JSON.stringify(r) + '\n'); idx[tk] = { cik, accn, v: VERSION_RESUMEN }; nuevos++;
      }
      else { idx[tk] = { cik, accn, v: VERSION_RESUMEN, sin: r ? 'sin balances en dólares con normas de EE. UU.' : 'sin datos XBRL' }; if (fs.existsSync(f)) fs.unlinkSync(f); }
    } catch (e) {
      err++; console.error(tk + ': ' + e.message);
      if (!hechos && /: 403$/.test(e.message)) throw new Error('La SEC rechazó los pedidos (403): ' + e.message);
    }
  }
  const orden = {}; Object.keys(idx).sort().forEach(k => { orden[k] = idx[k]; });
  fs.writeFileSync(fIdx, JSON.stringify(orden, null, 1) + '\n');
  console.log(U.length + ' empresas; ' + nuevos + ' actualizadas; ' + splitsN + ' con un split nuevo; ' + err + ' con error.');
  if (err > U.length / 2) throw new Error('Demasiados errores');
  return { U, nuevos, err, splitsN };
}

module.exports = { resumirSec, ttmSec, hechosSec, universo, aplicarSplits, unirHechos, main };
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
