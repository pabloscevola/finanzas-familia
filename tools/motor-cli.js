'use strict';
/*
 * Motor de veredictos (docs/motor.js) desde la línea de comandos, con datos públicos. Lo usa Claude Code para evaluar un
 * activo con el mismo código que la app y el servidor (skill evaluar-activo).
 *
 * Uso:  node tools/motor-cli.js TICKER [--clase cedear|accion|cripto] [--plazo corto|mediano|largo] [--json] [--salida archivo.json]
 *   --entrada archivo.json guarda lo que recibe MOTOR.evaluar (series, referencias, balances), para volver a evaluar con una cartera.
 *   Evalúa los tres plazos (corto, mediano y largo) y muestra el detalle del principal (el mejor para entrar) o del de --plazo.
 *   cedear (por defecto): TICKER es la acción en EE. UU. (AAPL, BRK-B, SPY); los balances salen de docs/fund/TICKER.json.
 *   accion: TICKER es la acción argentina (GGAL, YPFD); se analiza en US$ al CCL de cada día, con el riesgo país.
 *   cripto: TICKER es el símbolo (BTC, ETH, SOL), en US$, sin la vela del día (cierra a las 21 h de Argentina).
 *
 * Sin cartera: no hay tamaño ni compuertas de concentración, de política (la clase en su tope), fondo de emergencia o riesgo abierto (eso lo calcula el servidor
 * con los datos de la familia). Sin historia: arranca recorriendo las últimas 30 ruedas, como el servidor la primera vez.
 * Fuentes: Yahoo Finance (velas, ^TNX), data912 (BYMA), ArgentinaDatos (CCL y riesgo país), Coinbase, CoinMetrics (MVRV),
 * alternative.me (miedo y codicia) y Nasdaq (fecha de resultados).
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const raiz = path.join(__dirname, '..');
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(raiz, 'docs', 'nucleo.js'), 'utf8') + '\n' + fs.readFileSync(path.join(raiz, 'docs', 'motor.js'), 'utf8') + '\nthis.NUCLEO = NUCLEO; this.MOTOR = MOTOR;', ctx);
const { NUCLEO, MOTOR } = ctx;

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const TK = String(process.argv[2] || '').toUpperCase(), CLASE = arg('clase', 'cedear'), HZ = arg('plazo', arg('horizonte', ''));
if (!TK || TK.startsWith('--')) { console.log('Uso: node tools/motor-cli.js TICKER [--clase cedear|accion|cripto] [--plazo corto|mediano|largo] [--json]'); process.exit(1); }
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; finanzas-familia-motor)', Accept: 'application/json' };
const hoy = new Date().toISOString().slice(0, 10), desde = new Date(Date.now() - 4 * 365.25 * 864e5).toISOString().slice(0, 10);
const red = x => { const n = Number(x); return n ? Number(n.toPrecision(6)) : 0; };
/** En qué difiere de lo que ve la familia (el veredicto guardado lo calcula el servidor a las 19 h); va al final de la salida y en --json. */
const DIFIERE = ['En qué difiere del veredicto del servidor (el que ve la familia):',
  'sin cartera, Config.motor ni Config.politica: no hay tamaño ni compuertas de concentración, de política (la clase en su tope), fondo de emergencia o riesgo abierto;',
  'sin memoria: arranca recorriendo las últimas 30 ruedas, y el servidor sigue con el estado guardado (un cambio pide confirmación);',
  'la fecha es la de hoy en UTC (después de las 21 h de Argentina ya es mañana);',
  'el cedear no usa su serie de BYMA ni el ratio: no hay brecha ni niveles en pesos, ni orden con límite;',
  'la fecha de resultados sale de Nasdaq en vivo, no de docs/fund/resultados.json.'];

async function json(url, headers) { const r = await fetch(url, { headers: headers || UA }); if (!r.ok) throw new Error(url.split('/')[2] + ': ' + r.status); return r.json(); }
async function yahoo(sym, rango) {
  const J = await json('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + '?range=' + (rango || '5y') + '&interval=1d');
  const R = J.chart.result[0], q = R.indicators.quote[0], off = Number(R.meta.gmtoffset) || 0, out = {};
  R.timestamp.forEach((ts, i) => { const c = red(q.close[i]); if (!(c > 0)) return; const f = new Date((ts + off) * 1000).toISOString().slice(0, 10); if (f >= desde) out[f] = [f, red(q.open[i]) || c, red(q.high[i]) || c, red(q.low[i]) || c, c, Math.round(Number(q.volume[i]) || 0)]; });
  const L = Object.keys(out).sort().map(f => out[f]); L.tipo = R.meta.instrumentType || ''; return L;
}
async function coinbase(sym) {
  const out = {}, fin = Date.now(), paso = 299 * 864e5;
  for (let t = Date.parse(desde + 'T00:00:00Z'); t < fin; t += paso) {
    const L = await json('https://api.exchange.coinbase.com/products/' + sym + '-USD/candles?granularity=86400&start=' + new Date(t).toISOString() + '&end=' + new Date(Math.min(fin, t + paso)).toISOString());
    for (const k of L) { const d = new Date(k[0] * 1000).toISOString().slice(0, 10); out[d] = [d, red(k[3]), red(k[2]), red(k[1]), red(k[4]), Math.round(k[5] * k[4])]; }
  }
  const abierta = new Date().toISOString().slice(0, 10);
  return Object.keys(out).sort().filter(d => d < abierta).map(d => out[d]);
}
/** Sin la vela de hoy si el mercado todavía no cerró (EE. UU. a las 16 h de Nueva York, 21 h UTC; BYMA a las 17 h, 20 h UTC). */
const sinAbierta = (L, horaCierreUTC) => { const ahora = new Date(), f = ahora.toISOString().slice(0, 10); if (L.length && L[L.length - 1][0] === f && ahora.getUTCHours() < horaCierreUTC) { const t = L.tipo; L = L.slice(0, -1); L.tipo = t; } return L; };
const intento = async (nombre, fn) => { try { return await fn(); } catch (e) { console.error('  (sin ' + nombre + ': ' + e.message + ')'); return null; } };

(async () => {
  const ref = {};
  ref.spy = await intento('SPY', async () => sinAbierta(await yahoo('SPY'), 21));
  ref.y10 = await intento('tasa a 10 años', async () => { const L = await yahoo('^TNX', '1mo'); const u = L[L.length - 1]; return { v: Math.round(u[4] * 100) / 1e4, f: u[0] }; });
  let serie = null, activo, fund = null, resultados = null;
  if (CLASE === 'cripto') {
    activo = { id: TK, clase: 'cripto', moneda: 'USD', base: 1 };
    serie = { serie: await coinbase(TK) };
    ref.btc = TK === 'BTC' ? serie.serie : await intento('BTC', () => coinbase('BTC'));
    ref.mvrv = await intento('MVRV', async () => { const J = await json('https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=CapMVRVCur&frequency=1d&page_size=3&paging_from=end'); const u = J.data[J.data.length - 1]; return { v: Number(u.CapMVRVCur), f: u.time.slice(0, 10) }; });
    ref.fng = await intento('miedo y codicia', async () => { const J = await json('https://api.alternative.me/fng/?limit=1'); return { v: Number(J.data[0].value), f: new Date(Number(J.data[0].timestamp) * 1000).toISOString().slice(0, 10) }; });
  } else if (CLASE === 'accion') {
    activo = { id: TK, clase: 'accion', moneda: 'ARS', base: 1 };
    const H = await json('https://data912.com/historical/stocks/' + encodeURIComponent(TK));
    if (!Array.isArray(H)) { // un ticker que BYMA no tiene: YPF es el ADR de Nueva York (en BYMA, YPFD)
      const L = await intento('lista de BYMA', async () => (await json('https://data912.com/live/arg_stocks')).map(x => x.symbol)), P = NUCLEO.accionesParecidas(TK, NUCLEO.accionesBase(L || []));
      console.log(NUCLEO.ADR_AR[TK] ? TK + ' es el ADR de Nueva York; en BYMA, la acción es ' + NUCLEO.ADR_AR[TK] + '.' : 'BYMA no tiene la acción ' + TK + '.' + (P.length ? ' ¿Es ' + P.join(', ') + '?' : ''));
      process.exit(1);
    }
    // data912 no corrige los splits (YPFD, 10 a 1 en agosto de 2026): las fechas salen de Yahoo, como en el servidor.
    const sp = await intento('splits de Yahoo', async () => { const J = await json('https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(TK + '.BA') + '?range=10y&interval=3mo&events=split'); const ev = (J.chart.result[0].events || {}).splits || {}; return Object.keys(ev).map(k => ({ fecha: new Date(ev[k].date * 1000).toISOString().slice(0, 10), factor: ev[k].numerator / ev[k].denominator })); });
    const K = NUCLEO.corregirSerie(H.filter(x => x.date >= desde && x.c > 0).map(x => [x.date.slice(0, 10), red(x.o || x.c), red(x.h || x.c), red(x.l || x.c), red(x.c), Math.round(x.v || 0)]), sp);
    if (K.ajustes.length) console.error('  (corregido por ' + K.ajustes.map(a => 'el split de ' + NUCLEO.splitTxt(a.factor) + ' del ' + a.fecha).join(' y ') + ')');
    const pes = sinAbierta(K.serie, 20);
    const cc = {}; (await json('https://api.argentinadatos.com/v1/cotizaciones/dolares/contadoconliqui')).forEach(x => { if (x.venta > 0) cc[x.fecha.slice(0, 10)] = x.venta; });
    const F = Object.keys(cc).sort(); let j = -1; const usd = [];
    for (const x of pes) { while (j + 1 < F.length && F[j + 1] <= x[0]) j++; if (j < 0 || NUCLEO.diasEntre(F[j], x[0]) > 7) continue; const c = cc[F[j]]; usd.push([x[0], red(x[1] / c), red(x[2] / c), red(x[3] / c), red(x[4] / c), x[5]]); }
    serie = { serie: pes, usd };
    ref.ccl = F.slice(-400).map(f => [f, cc[f]]);
    ref.riesgoPais = await intento('riesgo país', async () => (await json('https://api.argentinadatos.com/v1/finanzas/indices/riesgo-pais')).filter(x => x.valor > 0).map(x => [x.fecha.slice(0, 10), x.valor]).slice(-400));
  } else {
    activo = { id: TK, clase: 'cedear', moneda: 'ARS', base: 1, subyacente: TK };
    const V = sinAbierta(await yahoo(TK.replace(/\./g, '-'), '5y'), 21);
    serie = { serie: [], sub: { ticker: TK, tipo: V.tipo, velas: V, serie: V.map(x => [x[0], x[4]]) } };
    for (const t of MOTOR.tickersSec(activo, TK)) { const p = path.join(raiz, 'docs', 'fund', t + '.json'); if (fs.existsSync(p)) { fund = JSON.parse(fs.readFileSync(p, 'utf8')); break; } }
    resultados = await intento('fecha de resultados', async () => {
      for (let i = 0, f = hoy, n = 0; n < 8 && i < 14; i++, f = NUCLEO.restarDias(f, -1)) {
        const w = new Date(f + 'T12:00:00Z').getUTCDay(); if (w === 0 || w === 6) continue; n++;
        const J = await json('https://api.nasdaq.com/api/calendar/earnings?date=' + f, { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' });
        if (((J.data && J.data.rows) || []).some(r => String(r.symbol).toUpperCase().replace(/[./]/g, '-') === TK.replace(/[./]/g, '-'))) return { fecha: f };
      }
      return {};
    }) || { estado: 'falla' };
  }
  const entrada = { hoy, activo, horizonte: null, serie, ref, fund, resultados, cartera: null, posicion: null, precioLocal: null, mep: 0, previo: null, config: null };
  if (arg('entrada')) fs.writeFileSync(arg('entrada'), JSON.stringify(entrada));
  const o0 = MOTOR.evaluar(entrada);
  if (arg('salida')) fs.writeFileSync(arg('salida'), JSON.stringify(o0, null, 1));
  if (process.argv.includes('--json')) { console.log(JSON.stringify(Object.assign({ difiereDelServidor: DIFIERE.slice(1) }, o0), null, 1)); return; }
  const p = x => x == null ? '—' : (x > 0 ? '+' : '') + Math.round(x);
  const h = MOTOR.HORIZONTES.indexOf(HZ) >= 0 ? HZ : o0.horizonte, x = o0.horizontes[h], o = Object.assign({}, o0, x);
  o.bloques = {}; for (const k in o0.bloques || {}) o.bloques[k] = Object.assign({}, o0.bloques[k], (x.bloques || {})[k] || {});
  console.log(`\n${TK} · ${o0.resumen.txt} · cobertura ${Math.round((o0.cobertura || 0) * 100)}% · ${o0.modelo} · motor ${o0.v}`);
  console.log('Último cierre: ' + o0.fecha + (o0.serie ? ' (' + o0.serie + ')' : ''));
  for (const k of MOTOR.HORIZONTES) { const y = o0.horizontes[k], q = y.plan || {}; console.log(`\n${(k + ' plazo').padEnd(14)} ${y.etiqueta.padEnd(21)} puntaje ${p(y.puntaje)} (hoy ${p(y.puntajeHoy)})${q.zona && !q.sinPlan ? ` · zona ${q.zona[0]}–${q.zona[1]} · stop ${q.stop} · objetivo ${q.tp1 || '—'} · R/B ${q.rb == null ? '—' : q.rb}` : ''}\n${' '.repeat(15)}${y.accion}`); }
  console.log(`\n── Detalle a ${h} plazo${h === o0.horizonte ? ' (el principal)' : ''} ──`);
  for (const k in o.bloques || {}) { const b = o.bloques[k]; console.log(`\n${b.nombre} (peso ${b.peso}): ${p(b.p)}`); for (const f of b.factores) console.log(`  ${f.puntos == null ? ' —' : (f.puntos > 0 ? '+' : f.puntos < 0 ? '' : ' ') + f.puntos}  ${f.nombre}: ${f.frase || f.falta || 'sin dato'}`); }
  const pl = o.plan || {};
  if (pl.zona) console.log(`\nPlan (${pl.modo}): zona ${pl.zona[0]}–${pl.zona[1]} · stop ${pl.stop} (dos cierres) · objetivo 1 ${pl.tp1 || '—'} · objetivo 2 ${pl.tp2 || '—'} · R/B ${pl.rb == null ? '—' : pl.rb}${pl.sinPlan ? ' · sin plan: ' + pl.sinPlan : ''}`);
  else if (pl.modo === 'giro') console.log('\nPlan (giro): ' + pl.disparoTxt);
  console.log('\nCompuertas:'); for (const g of o.compuertas || []) console.log(`  ${g.pasa ? '✓' : '✗'} ${g.k}${g.dura ? '' : ' (blanda)'}: ${g.txt}`);
  if (o.tesis) { console.log('\nA favor: ' + (o.tesis.aFavor.join('; ') || '—')); console.log('En contra: ' + (o.tesis.enContra.join('; ') || '—')); }
  if ((o.riesgos || []).length) { console.log('\nQué lo cambiaría:'); o.riesgos.forEach(r => console.log('  - ' + r.si)); }
  if ((o.faltan || []).length) console.log('\nFalta: ' + o.faltan.join('; '));
  console.log('\n' + DIFIERE.map(x => '· ' + x).join('\n'));
})().catch(e => { console.error(e.message || e); process.exit(1); });
