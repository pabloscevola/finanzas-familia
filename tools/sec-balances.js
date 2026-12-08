'use strict';
/*
 * Balances de la SEC para la pantalla Análisis (Etapa 2b, fase A3).
 *
 * La SEC rechaza los pedidos que salen de Google Apps Script y no permite pedir los balances desde el navegador, así que
 * GitHub Actions corre este script una vez por semana (.github/workflows/balances-sec.yml). Arma el universo con los
 * cedears que cotizan en BYMA (data912) que tienen ticker en la SEC, y deja un resumen por empresa en docs/fund/TICKER.json.
 * Son datos públicos. Solo vuelve a bajar los datos de una empresa cuando presentó un 10-K o 10-Q nuevo.
 *
 * La SEC pide identificarse con un mail de contacto: SEC_CONTACT es un secreto del repositorio ("Nombre mail").
 * Límite de la SEC: 10 pedidos por segundo; acá se espera entre pedidos.
 */
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'docs', 'fund');

const FUND_DUR = { ventas: ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'SalesRevenueNet', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueGoodsNet'],
  bruta: ['GrossProfit'], operativo: ['OperatingIncomeLoss'], neto: ['NetIncomeLoss', 'ProfitLoss'], bpa: ['EarningsPerShareDiluted', 'EarningsPerShareBasic'],
  fco: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'], capex: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets'],
  dividendos: ['PaymentsOfDividendsCommonStock', 'PaymentsOfDividends'], da: ['DepreciationDepletionAndAmortization', 'DepreciationAndAmortization', 'DepreciationAmortizationAndAccretionNet'] };
const FUND_INST = { activos: ['Assets'], patrimonio: ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  caja: ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'], invCP: ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent'],
  deudaTotalLP: ['LongTermDebt'], deudaNoCorr: ['LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations'], deudaCorr: ['LongTermDebtCurrent', 'DebtCurrent'], cortoPlazo: ['ShortTermBorrowings'], papeles: ['CommercialPaper'] };
/** Versión del resumen: si cambia, la próxima corrida rehace todas las empresas aunque no tengan informes nuevos. */
const VERSION_RESUMEN = 2;
const red = v => v == null || !isFinite(v) ? null : Number(Number(v).toPrecision(9));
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
  const SO = ((dei.EntityCommonStockSharesOutstanding && dei.EntityCommonStockSharesOutstanding.units && dei.EntityCommonStockSharesOutstanding.units.shares) || []).filter(h => h.end && Number(h.val) > 0);
  if (SO.length) {
    const ult = SO.reduce((m, h) => h.filed > m.filed || (h.filed === m.filed && h.end > m.end) ? h : m, SO[0]), mismas = SO.filter(h => h.accn === ult.accn && h.end === ult.end);
    r.acciones = { fecha: ult.end, cantidad: mismas.reduce((t, h) => t + Number(h.val), 0), clases: mismas.length };
  }
  if (!r.acciones) {
    // Empresas que informan las acciones por clase (Alphabet): la SEC no publica ese desglose; se usa el promedio diluido del último período.
    const W = hechosSec(G, ['WeightedAverageNumberOfDilutedSharesOutstanding'], 'shares', false).filter(h => h.d > 0 && h.v > 0).sort((a, b) => (a.e < b.e) - (a.e > b.e) || a.d - b.d)[0];
    if (W) r.acciones = { fecha: W.e, cantidad: W.v, clases: 1, promedio: true };
  }
  return r;
}

/**
 * Tickers de la SEC de los cedears de BYMA: sin las especies en dólares (D) y cable (C), con el punto como guion (AKO.B → AKO-B)
 * y, si no está, con guion antes de la última letra (BRKB → BRK-B). Más los que se agreguen a mano en tools/sec-extra.txt.
 */
function universo(simbolos, sec, extra) {
  const S = new Set(simbolos.map(s => String(s).toUpperCase().trim()).filter(Boolean)), out = new Set();
  for (const s of S) {
    if (/[CD]$/.test(s) && S.has(s.slice(0, -1))) continue;
    const c = [s.replace(/\./g, '-')]; if (/^[A-Z]{4,5}$/.test(s)) c.push(s.slice(0, -1) + '-' + s.slice(-1));
    const tk = c.find(x => sec[x]); if (tk) out.add(tk);
  }
  for (const e of extra || []) if (sec[e]) out.add(e);
  return [...out].sort();
}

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

async function main(o = {}) {
  const ua = o.ua || process.env.SEC_CONTACT, out = o.out || OUT, pedirJ = o.pedir || pedir, pausa = o.pausa != null ? o.pausa : 150, hoy = o.hoy || new Date().toISOString().slice(0, 10);
  if (!ua || !/@/.test(ua)) throw new Error('Falta SEC_CONTACT: nombre y mail de contacto para la SEC');
  fs.mkdirSync(out, { recursive: true });
  const fIdx = path.join(out, 'index.json'), idx = fs.existsSync(fIdx) ? JSON.parse(fs.readFileSync(fIdx, 'utf8')) : {};
  const ced = (await pedirJ('https://data912.com/live/arg_cedears', ua)) || [];
  const T = (await pedirJ('https://www.sec.gov/files/company_tickers.json', ua)) || {}, sec = {};
  Object.values(T).forEach(x => { const t = String(x.ticker).toUpperCase(); if (!sec[t]) sec[t] = { cik: Number(x.cik_str), nombre: x.title }; });
  const fExtra = o.extra || path.join(__dirname, 'sec-extra.txt');
  const extra = Array.isArray(fExtra) ? fExtra : fs.existsSync(fExtra) ? fs.readFileSync(fExtra, 'utf8').split(/\r?\n/).map(x => x.replace(/#.*/, '').trim().toUpperCase().replace(/\./g, '-')).filter(Boolean) : [];
  const U = universo(ced.map(x => x.symbol), sec, extra);
  if (U.length < 10 && !o.pocos) throw new Error('Universo demasiado chico (' + U.length + '): revisar data912 y la lista de la SEC');
  let nuevos = 0, err = 0, hechos = 0;
  for (const tk of U) {
    const cik = sec[tk].cik, c10 = String(cik).padStart(10, '0'), f = path.join(out, tk + '.json');
    try {
      const sub = await pedirJ('https://data.sec.gov/submissions/CIK' + c10 + '.json', ua); await espera(pausa);
      const R = (sub && sub.filings && sub.filings.recent) || {}, i = (R.form || []).findIndex(x => /^10-[KQ](\/A)?$/.test(x)), accn = i >= 0 ? R.accessionNumber[i] : '';
      hechos++;
      if (!accn) { idx[tk] = { cik, sin: 'no presenta 10-K ni 10-Q' }; if (fs.existsSync(f)) fs.unlinkSync(f); continue; }
      if (idx[tk] && idx[tk].accn === accn && idx[tk].v === VERSION_RESUMEN && (idx[tk].sin || fs.existsSync(f))) continue;
      const J = await pedirJ('https://data.sec.gov/api/xbrl/companyfacts/CIK' + c10 + '.json', ua); await espera(pausa);
      const r = J ? resumirSec(J, tk, cik) : null;
      if (r && r.anual.fin.length) { Object.assign(r, { accn, actualizado: hoy, fuente: 'SEC EDGAR' }); fs.writeFileSync(f, JSON.stringify(r) + '\n'); idx[tk] = { cik, accn, v: VERSION_RESUMEN }; nuevos++; }
      else { idx[tk] = { cik, accn, v: VERSION_RESUMEN, sin: r ? 'sin balances en dólares con normas de EE. UU.' : 'sin datos XBRL' }; if (fs.existsSync(f)) fs.unlinkSync(f); }
    } catch (e) {
      err++; console.error(tk + ': ' + e.message);
      if (!hechos && /: 403$/.test(e.message)) throw new Error('La SEC rechazó los pedidos (403): ' + e.message);
    }
  }
  const orden = {}; Object.keys(idx).sort().forEach(k => { orden[k] = idx[k]; });
  fs.writeFileSync(fIdx, JSON.stringify(orden, null, 1) + '\n');
  console.log(U.length + ' empresas; ' + nuevos + ' actualizadas; ' + err + ' con error.');
  if (err > U.length / 2) throw new Error('Demasiados errores');
  return { U, nuevos, err };
}

module.exports = { resumirSec, ttmSec, hechosSec, universo, main };
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
