/* Finanzas Familia — app (Etapa 1)
   Datos: Google Sheet vía Apps Script (ver backend/Code.gs). Este archivo no contiene datos. */
'use strict';
{
// Cálculos compartidos con el servidor (docs/nucleo.js, cargado antes que este archivo).
const { restarDias, diasEntre, addMeses, idxHasta, tir, fmtP, pct1, numS, nc, sma, ema, smaN, rma, trueRange, dmi, sarParab, superTrend, ichimoku, cciCalc, obvCalc, rsi, indicadores, velasSub,
  tcMepDe, mepEnDe, EFECTIVO, precioEnDe, ymSaldoDe, tenenciasDe, familiaSob, condBonoDe, dias30, fechasPago, flujosBono, metricasBono, precioBonoDe, pagosProximosDe,
  usaSerie, serieIndicDe, txtReglaDe, evalReglaDe, fijosPendientesDe, VENC_ANTES, vencimientosDe,
  vwapDesde, perfilVol, fibo, semanaDe, agruparVelas, cagr, multiplos, splitTxt, ADR_AR, accionesParecidas,
  normTxt, claveComercio, reglaComercio, montosCuotas, tarjetaDeAviso, usdDeNota, COBRAR, esPercepcion, esDevPercepcion, porCobrarDe, cargosDe, CARGO_MARGEN,
  factorOp, ordenOps, splitsDe, posConSplits, revisionPrecioDe, ratiosPendientesDe, ipcEntre, umbralesDe, distEdicion,
  carteraLiteDe, politicaCon, politicaCfgDe, politicaError, claseDe, metasListaDe, politicaDe, custodiasDe,
  aporteDe, rebalanceoDe, planLoteDe, aportesAnotadosDe, aporteCubierto } = NUCLEO;
const VERSION = '1.49.1';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NF = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
/** Importes ocultos (el ojo de arriba, como en las apps de los bancos): los formateadores devuelven "••••". Se guarda en el celular. */
let OCULTO = false;
const TAPA = '••••';
const ars = n => OCULTO ? '$ ' + TAPA : (n < 0 ? '−$ ' : '$ ') + NF.format(Math.abs(Math.round(n || 0)));
const usd = n => OCULTO ? 'US$ ' + TAPA : 'US$ ' + NF.format(Math.round(n || 0));
const cortoV = n => { const a = Math.abs(n); const s = n < 0 ? '−' : ''; return a >= 1e6 ? s + (a / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace('.', ',') + ' M' : a >= 1e3 ? s + Math.round(a / 1e3) + ' mil' : s + Math.round(a); };
const corto = n => OCULTO ? TAPA : cortoV(n);
const pct = x => x == null || !isFinite(x) ? '—' : Math.round(x * 100) + '%';
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const pad = n => String(n).padStart(2, '0');
const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const ymAdd = NUCLEO.ymMas; // nucleo.js (eran dos funciones iguales)
const ymNom = ym => MESES[Number(ym.slice(5)) - 1] + ' ' + ym.slice(0, 4);
const ymCorto = ym => MESES[Number(ym.slice(5)) - 1].slice(0, 3);
const diasMes = ym => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0).getDate();
const fechaLarga = f => { const d = new Date(f + 'T12:00:00'); return d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }); };
/** Número escrito a mano: coma decimal, punto de miles, "15 lucas", "1,5 palos". Los montos se redondean a centavos. */
const leerNum = (v, redondear) => {
  let s = String(v ?? '').toLowerCase().replace(/\$|ars|\s/g, '');
  let mult = 1;
  if (/^[-−]/.test(s)) { mult = -1; s = s.slice(1); }
  if (/(mil|k|lucas?)$/.test(s)) { mult *= 1e3; s = s.replace(/(mil|k|lucas?)$/, ''); }
  else if (/(m|palos?|millones?)$/.test(s)) { mult *= 1e6; s = s.replace(/(m|palos?|millones?)$/, ''); }
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return !isFinite(n) ? 0 : redondear ? Math.round(n * mult * 100) / 100 : n * mult;
};
const parseMonto = v => leerNum(v, true);
/** Precio: sin redondear (una cripto de centavos o una entrada de 0,1234 no pierde decimales). En el formulario va con nc(). */
const parsePrecio = v => leerNum(v, false);
/** Monto para un campo editable: con centavos si los tiene, para que leerlo de vuelta dé exactamente el mismo número. */
const NF2 = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
const montoTxt = n => n ? NF2.format(n) : '';
const store = {
  get(k, d) { try { const v = localStorage.getItem('ff.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ff.' + k, JSON.stringify(v)); } catch (e) {} }
};
OCULTO = !!(store.get('ocultarSiempre', false) || store.get('ocultar', false));
/** Montos dentro de un texto (los de Claude) cuando los importes están ocultos; los porcentajes quedan. */
const tapar = t => !OCULTO ? t : String(t || '')
  .replace(/(US\$|u\$s|\$)\s?[−-]?\d[\d.,]*(\s?(mil millones|millones|mil M|mil|M)\b)?/gi, (m, c) => c + ' ' + TAPA)
  .replace(/[−-]?\b\d[\d.,]*\s?(mil millones|millones|mil M|mil|M)\b/g, TAPA);
const OJO_SVG = ['<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-2.6 3.5M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M3 3l18 18"/></svg>'];
function ojoPintar() {
  try { document.body.classList.toggle('oculto', OCULTO); } catch (e) { /* pruebas */ }
  const b = $('#ojo'); if (!b) return;
  b.innerHTML = OJO_SVG[OCULTO ? 1 : 0]; b.setAttribute('aria-pressed', String(OCULTO)); b.setAttribute('aria-label', OCULTO ? 'Mostrar importes' : 'Ocultar importes'); b.title = OCULTO ? 'Mostrar importes' : 'Ocultar importes';
}

/* ───────── Estado ───────── */
const S = {
  conf: store.get('conf', null),       // {url, token, persona}
  d: null,                             // datos del servidor
  ym: hoy().slice(0, 7),
  yr: hoy().slice(0, 4),
  view: 'mes',
  idx: {},                             // ym → movs
  f: null,                             // formulario de carga
  filtro: { q: '', tipo: '', cat: '', quien: '', metodo: '', alcance: 'mes' },
  imp: (i => i && i.estado === 'revisar' ? Object.assign(i, { guardando: false }) : null)(store.get('imp', null)), // importación en curso (la revisión se guarda en el celular)
  analisis: {},
  verMas: 300,
  cola: store.get('cola', []),         // cambios guardados en el celular que todavía no llegaron al servidor
  recientes: [],                       // cambios subidos hace poco (para no perderlos si llega una descarga vieja)
  cargadoEn: 0
};

/* ───────── Servidor ───────── */
/** Error de conexión (no llegó al servidor o no contestó a tiempo): se reintenta solo. */
const errRed = msg => Object.assign(new Error(msg), { red: true });
async function api(accion, ...args) {
  if (window.FF_MOCK) return window.FF_MOCK(accion, args);
  if (!S.conf?.url) throw new Error('Falta conectar la app');
  setSync('busy');
  const ctrl = new AbortController(), tm = setTimeout(() => ctrl.abort(), /^ia|^evaluarActivo$/.test(accion) ? 180000 : 60000); // el veredicto provisorio trae series y referencias: puede pasar del minuto
  try {
    let r, j;
    try {
      r = await fetch(S.conf.url, {
        method: 'POST', redirect: 'follow', signal: ctrl.signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ token: S.conf.token, accion, args, persona: S.conf.persona })
      });
      j = await r.json();
    } catch (e) { throw errRed(ctrl.signal.aborted ? 'el servidor tardó demasiado' : 'sin conexión'); }
    if (!j.ok) throw new Error(j.error === 'no_autorizado' ? 'Token incorrecto: revisalo en Ajustes' : j.error);
    setSync('ok');
    return j.data;
  } catch (e) {
    setSync('err', e.message);
    throw e;
  } finally { clearTimeout(tm); }
}
/** Estado de la sincronización: en el menú (celular) y en la barra de arriba (computadora). */
function setSync(st, msg, txt) {
  const t = txt || (st === 'busy' ? 'Sincronizando…' : st === 'err' ? 'Sin conexión: ' + (msg || '') : 'Sincronizado ' + new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }));
  for (const id of ['sync', 'sync-top']) { const el = $('#' + id); if (!el) continue; el.className = 'sync small ' + (id === 'sync-top' ? 'pc ' : '') + (st === 'busy' ? 'busy' : st === 'err' ? 'err' : ''); el.lastElementChild.textContent = t; el.title = t; }
}
async function cargar(silencioso) {
  const t0 = Date.now();
  if (S.cola.length) await procesarCola();
  try {
    const d = await api('getData');
    // Lo que se guardó en el celular y todavía no estaba en el servidor cuando armó esta respuesta, se vuelve a aplicar.
    for (const op of S.recientes.filter(r => r.t >= t0).map(r => r.op).concat(S.cola)) aplicarOp(d, op);
    const primera = !S.d;
    S.d = d; S.cargadoEn = Date.now(); reindex(); store.set('data', d);
    // Al refrescar solo, no se redibujan pantallas con campos que la persona puede estar escribiendo. Análisis e Inversiones sí, si no
    // hay un campo en foco ni un formulario abierto: al abrir la app desde el aviso del motor tiene que verse el veredicto de hoy.
    // La primera carga (sin datos guardados en el celular) dibuja siempre, aunque la app haya abierto en otra vista.
    const libre = !S.f && !S.fi && !document.activeElement?.matches?.('input, textarea, select');
    if (!silencioso || primera || ['mes', 'movs', 'anio'].includes(S.view) || (['analisis', 'inversiones'].includes(S.view) && libre)) render(); else pintarCola();
    if (!silencioso) toast('Datos actualizados');
    quincenaAuto();
  } catch (e) {
    if (!S.d) { $('#cargando').innerHTML = '<div><b>No se pudo conectar.</b><br><span class="mut">' + esc(e.message) + '</span></div><button class="btn" data-act="setup">Revisar conexión</button>'; }
    else toast('Sin conexión: se muestran los últimos datos guardados');
  }
}
/* ───────── Cola de cambios: nada de lo que se carga se pierde por falta de señal ───────── */
const guardarCola = () => store.set('cola', S.cola);
/** Aplica un cambio sobre los datos (en pantalla, o sobre una descarga nueva del servidor). Repetirlo no cambia nada. */
function aplicarOp(d, op) {
  const [a0, a1] = op.args;
  if (op.accion === 'patchMovs') {
    for (const p of a0) {
      const m = d.movs.find(x => x.id === p.id);
      if (m) Object.assign(m, p.cambios || p.alta);
      else if (p.alta) d.movs.push(Object.assign({ id: p.id }, p.alta));
    }
  } else if (op.accion === 'deleteMovs') { const ids = new Set(a0); d.movs = d.movs.filter(m => !ids.has(m.id)); }
  else if (op.accion === 'restaurarMovs') { for (const m of op.local || []) if (!d.movs.some(x => x.id === m.id)) d.movs.push(Object.assign({}, m)); }
  else if (op.accion === 'patchMes') {
    const M = d.meses[a0] = Object.assign({ estado: 'abierto', checklist: {}, nota: '' }, d.meses[a0]);
    M.checklist = Object.assign({}, M.checklist, a1.checklist);
    for (const k of ['estado', 'excluir', 'mep', 'nota', 'cerradoPor', 'cerradoEl']) if (a1[k] !== undefined) M[k] = a1[k];
  } else if (op.accion === 'savePatrimonioValores') {
    const V = d.pnv[a0] = Object.assign({}, d.pnv[a0]);
    for (const k in a1) { if (a1[k] === null) delete V[k]; else V[k] = a1[k]; }
  } else if (op.accion === 'savePatrimonio') {
    for (const p of a0) { const i = d.pn.findIndex(x => x.id === p.id); if (p.activo === false) { if (i >= 0) d.pn.splice(i, 1); } else if (i >= 0) Object.assign(d.pn[i], p); else d.pn.push(Object.assign({}, p)); }
  } else if (op.accion === 'saveResumenes') {
    d.resumenes = (d.resumenes || []).filter(r => !a0.some(n => n.tarjeta === r.tarjeta && n.cierre === r.cierre)).concat(a0.map(r => Object.assign({ id: r.tarjeta + '|' + r.cierre }, r)));
  } else if (op.accion === 'saveConfig') { d.cfg[a0] = JSON.parse(JSON.stringify(a1));
  } else if (['saveInvCuentas', 'saveActivos', 'saveOps', 'deleteOps', 'saveSaldos', 'savePrecios', 'saveSeguimiento', 'saveDiario'].includes(op.accion)) {
    const I = invDe(d);
    if (op.accion === 'saveInvCuentas') for (const c of a0) { const i = I.cuentas.findIndex(x => x.id === c.id); if (c.activa === false) { if (i >= 0) I.cuentas.splice(i, 1); } else if (i >= 0) Object.assign(I.cuentas[i], c); else I.cuentas.push(Object.assign({ activa: true, orden: 0 }, c)); }
    else if (op.accion === 'saveActivos') for (const a of a0) { const x = Object.assign({}, a, { id: idAct(a.id) }), i = I.activos.findIndex(y => y.id === x.id); if (i >= 0) I.activos[i] = x; else I.activos.push(x); }
    else if (op.accion === 'saveOps') for (const o of a0) { const i = I.ops.findIndex(x => x.id === o.id); if (i >= 0) I.ops[i] = Object.assign({}, I.ops[i], o); else I.ops.push(Object.assign({}, o)); }
    else if (op.accion === 'deleteOps') { const ids = new Set(a0); I.ops = I.ops.filter(o => !ids.has(o.id)); }
    else if (op.accion === 'saveSeguimiento') for (const x of a0) { const id = idAct(x.activo); I.seguimiento = (I.seguimiento || []).filter(y => y.activo !== id); if (!x.quitado) I.seguimiento.push(Object.assign({ desde: hoy(), horizonte: '', motivo: '', nota: '' }, x, { activo: id })); }
    else if (op.accion === 'saveDiario') for (const x of a0) { const L = I.diario || [], prev = L.find(y => y.id === x.id); I.diario = L.filter(y => y.id !== x.id); if (!x.borrado) I.diario.push(Object.assign({}, prev, x)); }
    else if (op.accion === 'saveSaldos') {
      const its = op.args[2] || [];
      I.saldos = I.saldos.filter(s => !(s.ym === a0 && s.cuenta === a1 && its.some(x => idAct(x.activo) === s.activo)));
      for (const x of its) if (x.cantidad !== null) I.saldos.push({ id: a0 + '|' + a1 + '|' + idAct(x.activo), ym: a0, cuenta: a1, activo: idAct(x.activo), cantidad: x.cantidad });
    } else for (const p of a0) { const id = idAct(p.activo), L = (I.precios[id] || []).filter(x => x[0] !== p.fecha); L.push([p.fecha, p.precio, p.fuente || 'manual']); L.sort((x, y) => x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0); I.precios[id] = L; }
  } else if (op.accion === 'aprenderReglas') {
    const r = d.cfg.reglas = Object.assign({}, d.cfg.reglas);
    Object.assign(r, a0.poner || {}); (a0.quitar || []).forEach(k => delete r[k]);
  }
}
/** Guarda el cambio en el celular, lo muestra y trata de subirlo. Devuelve true si ya llegó al servidor. */
async function encolar(accion, args, o = {}) {
  const op = { op: nuevoId(), accion, args, local: o.local, intentos: 0, t: Date.now() };
  aplicarOp(S.d, op); S.cola.push(op); guardarCola(); store.set('data', S.d); reindex(); render();
  await procesarCola();
  const subido = !S.cola.includes(op);
  if (!subido) toast(op.error ? 'No se pudo subir: ' + op.error : 'Guardado en el celular: se sube solo cuando haya conexión');
  else if (o.msg) toast(o.msg, o.accion);
  return subido;
}
let procesando = null, esperaCola = 0, timerCola = null;
/** Sube los cambios en orden. Sin conexión, reintenta solo cada vez más espaciado; un error del servidor se reintenta 4 veces. */
function procesarCola() {
  if (procesando) return procesando;
  procesando = (async () => {
    clearTimeout(timerCola);
    try {
      for (let op; (op = S.cola.find(x => !x.error));) {
        try {
          const res = await api(op.accion, ...op.args);
          S.cola = S.cola.filter(x => x !== op); guardarCola();
          S.recientes = S.recientes.filter(r => Date.now() - r.t < 300000).concat([{ op, t: Date.now() }]);
          esperaCola = 0;
          // Si otro celular ya lo había borrado, se saca de la pantalla en lugar de revivirlo.
          if (op.accion === 'patchMovs' && res?.borrados?.length) {
            const b = new Set(res.borrados); S.d.movs = S.d.movs.filter(m => !b.has(m.id)); store.set('data', S.d); reindex(); render();
            toast(res.borrados.length === 1 ? 'Ese movimiento ya lo había borrado otro celular' : res.borrados.length + ' movimientos ya los había borrado otro celular');
          }
        } catch (e) {
          if (!e.red && ++op.intentos >= 4) op.error = e.message;
          guardarCola();
          if (!op.error) { esperaCola = Math.min(60000, (esperaCola || 1500) * 2); timerCola = setTimeout(procesarCola, esperaCola); break; }
        }
      }
    } finally { procesando = null; pintarCola(); }
  })();
  return procesando;
}
/** Estado de la cola en el menú y en la pantalla Mes. */
function pintarCola() {
  const n = S.cola.length, nErr = S.cola.filter(o => o.error).length;
  const firma = n + '|' + nErr;
  if (n) setSync('err', '', nErr ? nErr + ' sin poder subir' : n + (n === 1 ? ' cambio sin subir' : ' cambios sin subir'));
  else if (pintarCola.firma && pintarCola.firma !== firma) setSync('ok');
  if (pintarCola.firma !== undefined && pintarCola.firma !== firma && S.view === 'mes' && S.d) vMes();
  pintarCola.firma = firma;
}
function colaCard() {
  const n = S.cola.length, err = S.cola.filter(o => o.error);
  if (err.length) return `<div class="alert"><div><b>${err.length === 1 ? 'Un cambio no se pudo subir' : err.length + ' cambios no se pudieron subir'}.</b> ${esc(err[0].error)}</div>
    <button class="btn sec" data-act="cola-reintentar">Reintentar</button>${S.confDescartar ? '<button class="btn dan" data-act="cola-descartar-si">Sí, descartar</button>' : '<button class="btn sec" data-act="cola-descartar">Descartar</button>'}</div>`;
  if (n) return `<div class="alert info"><div><b>${n === 1 ? 'Un cambio guardado' : n + ' cambios guardados'} en este celular.</b> Se suben solos cuando vuelva la conexión.</div><button class="btn sec" data-act="cola-reintentar">Subir ahora</button></div>`;
  return '';
}

function reindex() {
  S.idx = {};
  // Lo que está por cobrar (percepciones, reintegros) no es gasto ni ingreso: no entra en el mes, el presupuesto ni Movimientos.
  for (const m of S.d.movs) { if (m.tipo === COBRAR.tipo) continue; const k = String(m.fecha).slice(0, 7); (S.idx[k] = S.idx[k] || []).push(m); }
  for (const k in S.idx) S.idx[k].sort((a, b) => b.fecha.localeCompare(a.fecha) || String(b.creado || '').localeCompare(String(a.creado || '')));
}

/* ───────── Cálculos ───────── */
const cfg = () => S.d.cfg;
const movs = ym => S.idx[ym] || [];
const catG = n => cfg().gastos.find(c => c.n === n);
const grupo = n => catG(n)?.grupo || 'otro';
const subsDe = (tipo, cat) => ((tipo === 'ingreso' ? cfg().ingresos : cfg().gastos).find(c => c.n === cat) || { subs: [] }).subs;
const mes = ym => S.d.meses[ym] || { estado: 'abierto', checklist: {}, nota: '' };
const cerrado = ym => mes(ym).estado === 'cerrado';
function tcMep() { return tcMepDe(S.d); }
/** MEP de un mes: el guardado al cerrarlo; si sigue abierto, el de su último día (el de hoy, si es el mes en curso). */
const mepDe = ym => mes(ym).mep || mepDeMes(ym);
/** MEP de un día (ver mepEnDe en nucleo.js). */
function mepEn(fecha) { return mepEnDe(S.d, fecha); }
/** MEP con el que se cierra un mes: el del último día del mes (o el de hoy, si el mes no terminó). */
const mepDeMes = ym => ym >= hoy().slice(0, 7) ? tcMep() : mepEn(ym + '-' + pad(diasMes(ym)));

function tot(ym) {
  const t = { ing: 0, gas: 0, aho: 0, ess: 0, dis: 0, otr: 0 };
  for (const m of movs(ym)) {
    if (m.tipo === 'ingreso') { t.ing += m.monto; continue; }
    const g = grupo(m.categoria);
    if (g === 'ahorro') t.aho += m.monto;
    else { t.gas += m.monto; if (g === 'esencial') t.ess += m.monto; else if (g === 'discrecional') t.dis += m.monto; else t.otr += m.monto; }
  }
  t.bal = t.ing - t.gas; t.tasa = t.ing ? t.bal / t.ing : null;
  return t;
}
function porCat(ym) { const o = {}; for (const m of movs(ym)) if (m.tipo === 'gasto') o[m.categoria] = (o[m.categoria] || 0) + m.monto; return o; }
function comparables(antes, n = 3) {
  const out = []; let y = ymAdd(antes, -1);
  for (let i = 0; i < 24 && out.length < n; i++, y = ymAdd(y, -1)) if (cerrado(y) && !mes(y).excluir && movs(y).length) out.push(y);
  return out;
}
function promedio(fn, yms) { return yms.length ? yms.reduce((a, y) => a + fn(y), 0) / yms.length : null; }
function fijosPendientes(ym) { return fijosPendientesDe(S.d.fijos, movs(ym)); }
const red2 = x => Math.round(x * 100) / 100;
const sumaMonto = L => L.reduce((a, m) => a + m.monto, 0);

/* ───────── Arqueo de efectivo (etapa 3) ─────────
   A fin de mes se cuenta el efectivo: al inicio + cobrado en efectivo + extracciones − contado = gastado en efectivo. Lo que
   no está anotado va a un solo movimiento por mes, "Efectivo sin detallar", el último día. Su categoría es del grupo
   Esenciales (decidido el 13/12/2026): suma al gasto y a los esenciales (meta del fondo de emergencia) y no entra
   en ningún tope. El efectivo contado queda como saldo del renglón "Pesos en efectivo" del balance del mes. */
const EFVO_SD = { n: 'Efectivo sin detallar', sub: 'Efectivo sin detallar', grupo: 'esencial' };
const esSinDetallar = m => String(m.origen || '').startsWith('arqueo:') || m.categoria === EFVO_SD.n;
const pnEfectivo = () => S.d.pn.find(p => p.id === 'liq-efvo') || S.d.pn.find(p => p.tipo === 'liquidez' && p.moneda !== 'USD' && /efectivo/i.test(p.nombre));
/** Lo que el arqueo de ym ya sabe: efectivo al inicio (balance anterior; null el primer mes), contado (si ya se cargó), cobrado y anotado en efectivo. */
function arqueoDatos(ym) {
  const p = pnEfectivo(), ef = rol('efectivo'), L = movs(ym), prev = L.find(m => m.origen === 'arqueo:' + ym) || null;
  const ini = p ? (S.d.pnv[ymAdd(ym, -1)] || {})[p.id] : null, cnt = p ? (S.d.pnv[ym] || {})[p.id] : null;
  // Lo cargado la vez anterior queda en la nota del movimiento: sirve para volver a calcular sin escribir todo de nuevo.
  const deNota = k => { const x = prev && new RegExp(k + '[\\s\u00a0]*\\$[\\s\u00a0]*([\\d.,]+)').exec(prev.nota || ''); return x ? parseMonto(x[1]) : null; };
  return { p, prev, iniBal: ini == null ? null : ini, inicio: ini == null ? deNota('al inicio') : ini, contado: cnt == null ? deNota('contado') : cnt, extracciones: deNota('extracciones'),
    cobrado: red2(sumaMonto(L.filter(m => m.tipo === 'ingreso' && m.metodo === ef))),
    detallado: red2(sumaMonto(L.filter(m => m.tipo === 'gasto' && m.metodo === ef && !esSinDetallar(m)))) };
}
const arqueoHecho = ym => !!arqueoDatos(ym).prev || !!((mes(ym).checklist || {}).efvo && arqueoDatos(ym).contado != null);
/** Hace el arqueo de ym: carga o corrige el movimiento sin detallar (uno solo por mes), guarda el contado en el balance y tilda la lista. */
async function guardarArqueo(ym, v) {
  const D = arqueoDatos(ym), n = x => Number(x) || 0;
  const gastado = red2(n(v.inicio) + n(v.cobrado) + n(v.extracciones) - n(v.contado)), sd = red2(gastado - D.detallado);
  if (sd < -1) { toast('Lo anotado en efectivo (' + ars(D.detallado) + ') supera lo que salió (' + ars(gastado) + '): revisá el contado y las extracciones'); return null; }
  if (sd > 0) {
    if (!cfg().gastos.some(c => c.n === EFVO_SD.n)) await encolar('saveConfig', ['gastos', cfg().gastos.concat([{ n: EFVO_SD.n, grupo: EFVO_SD.grupo, presu: 0, subs: [EFVO_SD.sub] }])]);
    const $t = x => '$ ' + NF2.format(x); // la nota va a la planilla: sin tapar aunque los importes estén ocultos
    const nota = 'Arqueo: al inicio ' + $t(n(v.inicio)) + ' + cobrado ' + $t(n(v.cobrado)) + (n(v.extracciones) ? ' + extracciones ' + $t(n(v.extracciones)) : '') + ' − contado ' + $t(n(v.contado)) + ' = gastado ' + $t(gastado) + '; anotado ' + $t(D.detallado);
    await guardarMovs([{ id: D.prev ? D.prev.id : '', tipo: 'gasto', fecha: finMes(ym), categoria: EFVO_SD.n, subcategoria: EFVO_SD.sub, metodo: rol('efectivo'), quien: D.prev ? D.prev.quien : S.conf?.persona || cfg().personas[0],
      para: '', monto: sd, cuota: '', nota, origen: 'arqueo:' + ym, revisar: '' }], 'Arqueo cargado: ' + ars(sd) + ' sin detallar');
  } else if (D.prev) await borrarMovs([D.prev.id]);
  if (D.p && (!pnDesde() || ym >= pnDesde())) await encolar('savePatrimonioValores', [ym, { [D.p.id]: n(v.contado) }]);
  const M = Object.assign({}, mes(ym)); M.checklist = Object.assign({}, M.checklist, { efvo: true }); await guardarMes(ym, M);
  if (!(sd > 0)) toast('Arqueo hecho: todo el efectivo está anotado');
  return { gastado, sd };
}
function arqueoHtml(ym) {
  const D = arqueoDatos(ym), ant = ymNom(ymAdd(ym, -1)).split(' ')[0];
  const campo = (id, nom, v, hint) => `<label><span>${nom}</span><input type="text" inputmode="decimal" id="${id}" value="${v == null ? '' : esc(v ? montoTxt(v) : '0')}" placeholder="$">${hint ? `<span>${hint}</span>` : ''}</label>`;
  const hecho = D.prev ? `Cargado: ${ars(D.prev.monto)} sin detallar.` : D.contado != null && (mes(ym).checklist || {}).efvo ? 'Hecho: todo el efectivo estaba anotado.' : '';
  return `<details class="plg-in"${hecho ? '' : ' open'}><summary>Arqueo de efectivo${hecho ? ' · hecho' : ''}</summary>
    <p class="small mut" style="margin:6px 0 0">Contá el efectivo a fin de mes. Lo que salió y no está anotado va a un solo movimiento “${esc(EFVO_SD.n)}” el ${fechaNum(finMes(ym))}. ${hecho}</p>
    <div class="vc-2 aq">${campo('aq-ini', 'Al inicio del mes', D.inicio, D.iniBal == null ? 'Sin balance anterior: ponelo a mano' : 'Balance de ' + esc(ant))}${campo('aq-cob', 'Cobrado en efectivo', D.cobrado, 'Ingresos en efectivo')}
    ${campo('aq-ext', 'Extracciones', D.extracciones, 'De cajeros o cajas')}${campo('aq-cnt', 'Contado hoy', D.contado, 'Queda en el balance')}</div>
    <div class="row" style="margin-top:10px"><span class="small mut">Ya anotado en efectivo: ${ars(D.detallado)}</span><button class="btn sec" style="flex:none" data-act="arqueo" data-ym="${esc(ym)}">${D.prev ? 'Volver a calcular' : 'Calcular y cargar'}</button></div></details>`;
}

/* ───────── Ahorro provisorio y cierre incompleto (etapa 3) ───────── */
/** La tarjeta t ya trajo todo ym: lo tildó la importación del resumen que cubre el mes, o hay un resumen que cierra el último día o después. */
const tjCubre = (t, ym) => !!(mes(ym).checklist || {})['tj:' + t] || (S.d.resumenes || []).some(r => r.tarjeta === t && String(r.cierre || '') >= finMes(ym));
/**
 * Mientras falte el resumen de alguna tarjeta, el ahorro del mes es provisorio. El estimado le resta, por cada tarjeta que
 * falta, lo que suele gastarse con ella (promedio de los meses cerrados comparables) menos lo que ya está cargado de ella.
 * null si el mes está cerrado o no falta ninguna.
 */
function ahorroEstimado(ym) {
  if (cerrado(ym) || ym > hoy().slice(0, 7)) return null;
  const tj = cfg().tarjetas.filter(t => !tjCubre(t, ym)); if (!tj.length) return null;
  // Lo cargado de una tarjeta cuenta lo del resumen y los provisorios de los avisos de consumo (etapa 12): sin estos, se contarían dos veces.
  const comp = comparables(ym), t0 = tot(ym), deT = (y, t) => movs(y).filter(m => m.tipo === 'gasto' && (m.origen === 'resumen:' + t || m.origen === 'aviso:' + t) && grupo(m.categoria) !== 'ahorro'), deTj = (y, t) => sumaMonto(deT(y, t));
  const faltan = tj.map(t => { const prom = promedio(y => deTj(y, t), comp) || 0, cargado = deTj(ym, t), av = deT(ym, t).filter(m => tarjetaDeAviso(m)); return { t, prom, cargado, falta: Math.max(0, prom - cargado), avisos: av.length, enAvisos: sumaMonto(av) }; });
  const extra = faltan.reduce((a, x) => a + x.falta, 0), bal = t0.bal - extra;
  return { faltan, extra, bal, tasa: t0.ing ? bal / t0.ing : null, avisos: faltan.reduce((a, x) => a + x.avisos, 0), enAvisos: faltan.reduce((a, x) => a + x.enAvisos, 0) };
}
const estAvisos = e => e.avisos ? ` · ${e.avisos === 1 ? '1 compra por aviso espera' : e.avisos + ' compras por aviso esperan'} el resumen (${ars(e.enAvisos)}, ya contadas)` : '';
const estTxt = e => (e.extra >= 1 ? `Estimado con ${e.faltan.length === 1 ? 'el resumen que falta' : 'los ' + e.faltan.length + ' resúmenes que faltan'} (${e.faltan.map(x => x.t).join(', ')}): ${ars(e.bal)}${e.tasa != null ? ' · ' + pct(e.tasa) : ''}`
  : `${e.faltan.length === 1 ? 'Falta el resumen de ' : 'Faltan los resúmenes de '}${e.faltan.map(x => x.t).join(', ')}: ${e.faltan.some(x => x.prom > 0) ? 'lo ya cargado supera lo que suele gastarse' : 'sin meses cerrados con ' + (e.faltan.length === 1 ? 'esa tarjeta' : 'esas tarjetas') + ' para estimar lo que falta'}.`) + estAvisos(e);
/** Lo que hace pensar que un mes está incompleto: un medio de pago con menos de la mitad de sus movimientos de siempre, o fijos sin confirmar. */
function avisosCierre(ym) {
  const comp = comparables(ym), L = [], ef = rol('efectivo');
  const cuenta = (y, met) => movs(y).filter(m => m.metodo === met && !/^(proyectada|cuotas)$/.test(m.origen) && !esSinDetallar(m)).length;
  if (comp.length) for (const met of cfg().metodos) {
    if (met === ef && arqueoHecho(ym)) continue; // con el arqueo, lo que no se anotó ya está en el movimiento sin detallar
    const prom = promedio(y => cuenta(y, met), comp), n = cuenta(ym, met);
    if (prom >= 5 && n < prom / 2) L.push(met + ': ' + n + (n === 1 ? ' movimiento' : ' movimientos') + ' contra ' + Math.round(prom) + ' de promedio');
  }
  const fp = fijosPendientes(ym); if (fp.length) L.push((fp.length === 1 ? 'Falta un fijo: ' : 'Faltan ' + fp.length + ' fijos: ') + fp.map(f => f.desc).join(', '));
  return L;
}
function cerrarMes(ym) {
  const pend = fijosPendientes(ym).length;
  const M = Object.assign({}, mes(ym), { estado: 'cerrado', mep: mepDeMes(ym), cerradoPor: S.conf?.persona || '', cerradoEl: new Date().toISOString() });
  guardarMes(ym, M); toast(ymNom(ym) + ' cerrado' + (pend ? ' (quedaron ' + pend + ' fijos sin confirmar)' : ''));
}
/** Cuotas de este mes y de los tres siguientes, y qué parte de los sueldos (promedio de los meses cerrados con sueldo) es la de este mes. */
function cuotasComprometidas(ym) {
  const meses = [0, 1, 2, 3].map(i => { const y = ymAdd(ym, i); return { ym: y, t: red2(sumaMonto(movs(y).filter(m => m.tipo === 'gasto' && cuotaKN(m.cuota)))) }; });
  if (!meses.some(x => x.t)) return null;
  const sub = rol('subSueldo'), sue = y => sumaMonto(movs(y).filter(m => m.tipo === 'ingreso' && m.subcategoria === sub));
  const sueldo = promedio(sue, comparables(ym, 6).filter(y => sue(y) > 0).slice(0, 3));
  return { meses, sueldo, pct: sueldo ? meses[0].t / sueldo : null };
}
function comprometidoHtml(ym) {
  if (cerrado(ym)) return '';
  const c = cuotasComprometidas(ym); if (!c) return '';
  return `<p class="small mut" style="margin:8px 0 0">Ya comprometido en cuotas: ${c.meses.map(x => esc(ymCorto(x.ym)) + ' ' + corto(x.t)).join(' · ')}${c.pct != null ? ` (${pct(c.pct)} de los sueldos este mes)` : ''}.</p>`;
}

/* ───────── Render general ───────── */
const TITULOS = { mes: 'Mes', movs: 'Movimientos', importar: 'Resúmenes', anio: 'Año', patrimonio: 'Patrimonio', inversiones: 'Inversiones', analisis: 'Análisis', ajustes: 'Ajustes' };
function render() {
  if (!S.d) return;
  $('#cargando').classList.add('hide');
  $('#top').classList.remove('hide'); $('#nav').classList.remove('hide');
  $('#mes-lbl').textContent = ymNom(S.ym);
  ojoPintar();
  $('#ttl').textContent = TITULOS[S.view] || 'Finanzas'; document.title = (TITULOS[S.view] ? TITULOS[S.view] + ' · ' : '') + 'Finanzas Familia';
  $('#mpick').classList.toggle('hide', ['ajustes', 'analisis'].includes(S.view));
  $('#lnk-db').href = S.d.dbUrl || '#';
  $$('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + S.view));
  $$('.nav button[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === S.view));
  ({ mes: vMes, movs: vMovs, importar: vImportar, anio: vAnio, patrimonio: vPatrimonio, inversiones: vInversiones, analisis: vAnalisis, ajustes: vAjustes })[S.view]?.();
}
/** Aviso abajo. Con accion ({txt, fn}) muestra un botón (por ejemplo "Deshacer") y dura más. */
function toast(t, accion) {
  const el = $('#toast');
  el.innerHTML = esc(t) + (accion ? ` <button class="toast-btn" data-act="toast-accion">${esc(accion.txt)}</button>` : '');
  toast.fn = accion?.fn || null; el.classList.add('on'); clearTimeout(toast.t);
  toast.t = setTimeout(() => { el.classList.remove('on'); toast.fn = null; }, accion ? 6000 : 2600);
}

/* ───────── Vista: Mes ───────── */
function vMes() {
  const ym = S.ym, t = tot(ym), M = mes(ym), comp = comparables(ym), mep = mepDe(ym), est = ahorroEstimado(ym);
  const promGas = promedio(y => tot(y).gas, comp);
  const abiertosAntes = []; for (let y = ymAdd(ym, -1), i = 0; i < 12; i++, y = ymAdd(y, -1)) if (movs(y).length && !cerrado(y)) abiertosAntes.push(y);
  const esHoy = ym === hoy().slice(0, 7);
  const ritmo = esHoy ? Number(hoy().slice(8)) / diasMes(ym) : null;
  const base = Math.max(t.ing, t.gas) || 1;
  const neg = t.bal < 0;
  const aq = cfg().analisisAuto?.[ym]?.texto ? cfg().analisisAuto[ym] : null, aqNuevo = !!aq && store.get('vistoQ', '') !== ym;
  if (aqNuevo) store.set('vistoQ', ym);
  const apL = aporteMesLinea(ym);

  let h = '';
  if (abiertosAntes.length) h += `<div class="alert"><div><b>${abiertosAntes.length === 1 ? 'Falta cerrar ' : 'Faltan cerrar '}${abiertosAntes.reverse().map(ymNom).join(', ')}.</b> Hasta que se cierren no entran en los promedios.</div><button class="btn sec" data-act="ir-mes" data-ym="${abiertosAntes[0]}">Ir</button></div>`;
  h += colaCard();
  if (S.versionNueva) h += `<div class="alert info"><div><b>Hay una versión nueva de la app.</b></div><button class="btn sec" data-act="actualizar-app">Actualizar</button></div>`;
  if (S.imp?.estado === 'revisar') h += `<div class="alert"><div><b>Hay una revisión de resúmenes sin guardar.</b> Quedó guardada en este celular.</div><button class="btn sec" data-act="ir" data-v="importar">Seguir</button></div>`;
  if (M.nota) h += `<div class="alert info"><div>${esc(M.nota)}</div></div>`;

  if (esPC()) { $('#v-mes').innerHTML = h + mesPC(ym, t, comp, promGas, ritmo, mep, aq, aqNuevo, apL); return; }
  h += `<div class="grid2"><div>
  <div class="hero${neg ? ' neg' : ''}">
    <div class="row" style="justify-content:space-between"><span class="est ${cerrado(ym) ? 'ok' : 'open'}" style="flex:none">${cerrado(ym) ? 'Mes cerrado' : 'Mes abierto'}${S.cola.some(o => o.accion === 'patchMes' && o.args[0] === ym) ? ' · sin subir todavía' : ''}</span><span class="small mut num" style="flex:none">${usd(t.bal / mep)}</span></div>
    <div class="lbl0">${neg ? 'Déficit' : 'Ahorro'} ${est ? 'provisorio' : 'del mes'}</div>
    <div class="big num">${ars(t.bal)}</div>
    <div class="lbl"><span class="delta ${t.bal >= 0 ? 'up' : 'down'}">${pct(t.tasa)}</span><span>de los ingresos</span>${promGas ? `<span>· gastos</span><span class="delta ${t.gas <= promGas ? 'up' : 'down'}">${t.gas >= promGas ? '+' : '−'}${pct(Math.abs(t.gas / promGas - 1))}</span><span>vs. promedio</span>` : ''}</div>
    ${est ? `<div class="lbl"><span>${esc(estTxt(est))}</span></div>` : ''}
    ${apL ? `<div class="lbl"><span>${apL}</span></div>` : ''}
    <div class="flow">
      <div class="bar">
        <i style="width:${t.ess / base * 100}%;background:var(--c-ess)"></i>
        <i style="width:${t.dis / base * 100}%;background:var(--c-dis)"></i>
        <i style="width:${t.otr / base * 100}%;background:var(--c-otr)"></i>
        <i style="width:${Math.max(0, t.bal) / base * 100}%;background:var(--c-aho)"></i>
      </div>
      <div class="leg"><span style="--c:var(--c-ess)">Esenciales ${corto(t.ess)}</span><span style="--c:var(--c-dis)">Discrecionales ${corto(t.dis)}</span>${t.otr ? `<span style="--c:var(--c-otr)">Otros ${corto(t.otr)}</span>` : ''}<span style="--c:var(--c-aho)">Ahorro ${corto(Math.max(0, t.bal))}</span></div>
    </div>
    <div class="kpis">
      <div><span>Ingresos</span><b>${corto(t.ing)}</b></div>
      <div><span>Gastos</span><b>${corto(t.gas)}</b></div>
      <div><span>Prom. gastos${comp.length ? ' · ' + comp.length + ' m' : ''}</span><b>${promGas ? corto(promGas) : '—'}</b></div>
    </div>
  </div>
  ${vencMesCard(ym).replace('<div class="card">', '<div class="card" style="margin-top:16px">')}
  <div class="card" style="margin-top:16px"><h2>Presupuesto<small>${esHoy ? 'línea = ritmo del mes' : ''}</small></h2>${presupuesto(ym, comp, ritmo)}</div>
  </div><div>
  ${cierreCard(ym)}
  ${fijosCard(ym)}
  ${revisarCard(ym)}
  ${avisosMesCard(ym)}
  ${cargosCard(ym)}
  ${cobrarCard()}
  ${claudeMesCard(ym, aq, aqNuevo)}
  ${personasCard(ym)}
  </div></div>`;
  $('#v-mes').innerHTML = h;
}
/* Mes en la computadora: cuatro cifras arriba, el presupuesto como tabla y, al costado, lo que hay que hacer (cierre, fijos, revisar). */
function mesPC(ym, t, comp, promGas, ritmo, mep, aq, aqNuevo, apL) {
  const T = presuTabla(ym, comp, ritmo), neg = t.bal < 0, c = cerrado(ym), est = ahorroEstimado(ym);
  const dl = (x, bueno) => x == null || !isFinite(x) ? '' : `<span class="delta ${bueno ? 'up' : 'down'}">${x >= 0 ? '+' : '−'}${pct(Math.abs(x))}</span>`;
  const base = Math.max(t.ing, t.gas) || 1;
  return `<div class="stat kpi4">
    <div><span>${neg ? 'Déficit' : 'Ahorro'} ${est ? 'provisorio' : 'del mes'}</span><b class="num ${neg ? 'c-neg' : ''}">${ars(t.bal)}</b><span>${t.tasa != null ? pct(t.tasa) + ' de los ingresos · ' : ''}${usd(t.bal / mep)}</span>${est ? `<span>${esc(estTxt(est))}</span>` : ''}</div>
    <div><span>Ingresos</span><b class="num">${ars(t.ing)}</b><span><span class="est-p ${c ? 'ok' : 'open'}">${c ? 'Mes cerrado' : 'Mes abierto'}</span></span></div>
    <div><span>Gastos</span><b class="num">${ars(t.gas)}</b><span>${promGas ? dl(t.gas / promGas - 1, t.gas <= promGas) + ' vs. promedio (' + corto(promGas) + ')' : 'sin meses cerrados para comparar'}</span></div>
    <div><span>Presupuesto usado</span><b class="num">${T.totP ? pct(T.totG / T.totP) : '—'}</b><span>${ritmo ? 'día ' + Number(hoy().slice(8)) + ' de ' + diasMes(ym) + ' (' + pct(ritmo) + ' del mes)' : corto(T.totG) + ' de ' + corto(T.totP)}</span></div></div>
  ${apL ? `<p class="small mut ap-l">${apL}</p>` : ''}
  <div class="grid-pc"><div>
    <div class="card"><h2>Presupuesto<small>${ritmo ? 'la línea marca el ritmo del mes' : ''}</small></h2>
      <div class="flow" style="margin:0 0 6px"><div class="bar"><i style="width:${t.ess / base * 100}%;background:var(--c-ess)"></i><i style="width:${t.dis / base * 100}%;background:var(--c-dis)"></i><i style="width:${t.otr / base * 100}%;background:var(--c-otr)"></i><i style="width:${Math.max(0, t.bal) / base * 100}%;background:var(--c-aho)"></i></div>
      <div class="leg"><span style="--c:var(--c-ess)">Esenciales ${corto(t.ess)}</span><span style="--c:var(--c-dis)">Discrecionales ${corto(t.dis)}</span>${t.otr ? `<span style="--c:var(--c-otr)">Otros ${corto(t.otr)}</span>` : ''}<span style="--c:var(--c-aho)">Ahorro ${corto(Math.max(0, t.bal))}</span></div></div>
      ${T.html}</div>
  </div><div>
    ${cierreCard(ym)}${vencMesCard(ym)}${fijosCard(ym)}${revisarCard(ym)}${avisosMesCard(ym)}${cargosCard(ym)}${cobrarCard()}${claudeMesCard(ym, aq, aqNuevo)}${personasCard(ym)}
  </div></div>`;
}
/** Presupuesto del mes como tabla (computadora): gastado, tope, uso con el ritmo del mes, disponible y promedio. */
function presuTabla(ym, comp, ritmo) {
  const P = presuDe(ym), G = gastoPresu(ym, P);
  const grupos = [['esencial', 'Esenciales'], ['discrecional', 'Discrecionales'], ['otro', 'Otros'], ['ahorro', 'Ahorro e inversión']];
  const uso = (r, marca, cls) => `<div class="uso"><span class="track"><i class="${cls}" style="width:${Math.min(100, r * 100)}%"></i>${marca != null ? `<b style="left:${marca * 100}%"></b>` : ''}</span><span class="num">${pct(r)}</span></div>`;
  let filas = '', totP = 0, totG = 0;
  for (const [g, nom] of grupos) {
    const cats = cfg().gastos.filter(c => c.grupo === g && (P.tope(c.n) > 0 || G.cat[c.n])); if (!cats.length) continue;
    let sg = 0, sp = 0, f = '';
    for (const c of cats) {
      const v = G.cat[c.n] || 0, p = P.tope(c.n), r = p ? v / p : (v ? 2 : 0), prom = promedio(y => porCat(y)[c.n] || 0, comp);
      sg += v; sp += p;
      f += `<tr data-act="ver-cat" data-cat="${esc(c.n)}"><td>${esc(c.n)}</td><td class="r num">${v ? corto(v) : '<span class="mut">0</span>'}</td><td class="r num mut">${p ? corto(p) : 'sin tope'}</td>
        <td>${p ? uso(r, ritmo, r > 1 ? 'x' : r > .9 ? 'w' : '') : ''}</td><td class="r num ${p && v > p ? 'c-neg' : 'mut'}">${p ? corto(p - v) : ''}</td><td class="r num mut">${prom != null ? corto(prom) : ''}</td></tr>`;
    }
    if (g !== 'ahorro') { totP += sp; totG += sg; }
    filas += `<tr class="gr"><td>${nom}</td><td class="r num">${corto(sg)}</td><td class="r num">${sp ? corto(sp) : ''}</td><td></td><td></td><td></td></tr>` + f;
  }
  let fondos = '';
  if (P.fondos.length) {
    for (const x of fondosHasta(ym, P)) {
      totP += x.anual / 12; totG += x.mes;
      const r = x.anual ? x.anio / x.anual : (x.anio ? 2 : 0);
      fondos += `<tr><td>${esc(x.f.n)}</td><td class="r num">${corto(x.mes)}</td><td class="r num">${corto(x.anio)}</td><td class="r num mut">${corto(x.apartado)}</td><td class="r num mut">${corto(x.anual)}</td><td>${uso(r, Number(ym.slice(5)) / 12, x.anio > x.anual ? 'x' : x.anio > x.apartado ? 'w' : '')}</td></tr>`;
    }
    fondos = `<details class="plg-in"${P.fondos.length ? '' : ''}><summary>Fondos anuales ${P.anio}</summary><div class="scroll"><table class="tbl presu"><thead><tr><th>Fondo</th><th class="r">Este mes</th><th class="r">En el año</th><th class="r">Apartado</th><th class="r">Anual</th><th>Uso del año</th></tr></thead><tbody>${fondos}</tbody></table></div>
      <p class="small mut" style="margin:6px 0 0">Cada fondo aparta 1/12 por mes; lo gastado en él no cuenta contra el tope de su categoría.</p></details>`;
  }
  const html = `<div class="scroll"><table class="tbl presu"><thead><tr><th>Categoría</th><th class="r">Gastado</th><th class="r">Tope</th><th style="width:28%">Uso</th><th class="r">Disponible</th><th class="r">Promedio</th></tr></thead><tbody>${filas}
    <tr class="gr tot"><td>Total${P.fondos.length ? ' (con los fondos)' : ''}</td><td class="r num">${corto(totG)}</td><td class="r num">${corto(totP)}</td><td>${totP ? uso(totG / totP, ritmo, totG > totP ? 'x' : '') : ''}</td><td class="r num ${totG > totP ? 'c-neg' : ''}">${corto(totP - totG)}</td><td></td></tr></tbody></table></div>
    ${fondos}${G.previas ? `<p class="small mut" style="margin:8px 0 0">Además, ${ars(G.previas)} de cuotas de compras anteriores a ${esc(ymNom(P.desde))}: ya eran deuda, no cuentan contra el presupuesto.</p>` : ''}${G.sinDet ? `<p class="small mut" style="margin:8px 0 0">Además, ${ars(G.sinDet)} de efectivo sin detallar (arqueo): cuenta en el gasto y en los esenciales, no en un tope.</p>` : ''}${comprometidoHtml(ym)}`;
  return { html, totG, totP };
}
/* ───────── Presupuesto por año: topes mensuales y fondos anuales ───────── */
// Config.presupuestos = { '2027': { desde: '2027-01', topes: { categoría: monto por mes }, fondos: [{ id, n, categoria, subcategoria, clave, anual }] } }
// Un fondo anual aparta 1/12 por mes; lo gastado en su categoría (o subcategoría, o con esas palabras en la nota) no cuenta
// contra el tope del mes. Las cuotas de compras anteriores al presupuesto ya eran deuda: se muestran aparte, fuera del tope.
// Los años sin presupuesto propio usan el tope de cada categoría (Config.gastos[].presu).
function presuDe(ym) {
  const a = ym.slice(0, 4), P = (cfg().presupuestos || {})[a];
  if (P) return { anio: a, desde: P.desde || a + '-01', tope: n => Number(P.topes?.[n]) || 0, fondos: P.fondos || [], propio: true };
  return { anio: a, desde: '', tope: n => catG(n)?.presu || 0, fondos: [], propio: false };
}
const tieneClave = (clave, txt) => String(clave || '').split('|').map(w => normTxt(w).trim()).filter(Boolean).some(w => normTxt(txt).includes(w));
const fondoDe = (P, m) => P.fondos.find(f => f.categoria === m.categoria && (!f.subcategoria || f.subcategoria === m.subcategoria) && (!f.clave || tieneClave(f.clave, m.nota)));
const esPrevia = (P, m) => !!(P.desde && cuotaKN(m.cuota) && ymCompra(m) < P.desde);
/** Gasto de un mes para el presupuesto: por categoría (contra el tope), por fondo anual y las cuotas de compras anteriores. */
function gastoPresu(ym, P) {
  const r = { cat: {}, fondo: {}, previas: 0, sinDet: 0 };
  for (const m of movs(ym)) {
    if (m.tipo !== 'gasto') continue;
    if (esSinDetallar(m)) { r.sinDet += m.monto; continue; }
    if (esPrevia(P, m)) { r.previas += m.monto; continue; }
    const f = fondoDe(P, m);
    if (f) r.fondo[f.id] = (r.fondo[f.id] || 0) + m.monto; else r.cat[m.categoria] = (r.cat[m.categoria] || 0) + m.monto;
  }
  return r;
}
/** Fondos anuales hasta el mes ym: apartado (1/12 por mes), gastado en el año y en el mes. */
function fondosHasta(ym, P = presuDe(ym)) {
  const k = Number(ym.slice(5)), meses = Array.from({ length: k }, (_, i) => gastoPresu(P.anio + '-' + pad(i + 1), P));
  return P.fondos.map(f => { const anual = Number(f.anual) || 0; return { f, anual, apartado: anual * k / 12, anio: meses.reduce((a, g) => a + (g.fondo[f.id] || 0), 0), mes: meses[k - 1].fondo[f.id] || 0 }; });
}
function presupuesto(ym, comp, ritmo) {
  const P = presuDe(ym), G = gastoPresu(ym, P);
  const grupos = [['esencial', 'Esenciales'], ['discrecional', 'Discrecionales'], ['otro', 'Otros'], ['ahorro', 'Ahorro e inversión']];
  let h = '', totP = 0, totG = 0;
  for (const [g, nom] of grupos) {
    const cats = cfg().gastos.filter(c => c.grupo === g && (P.tope(c.n) > 0 || G.cat[c.n]));
    if (!cats.length) continue;
    h += `<div class="grp">${nom}</div>`;
    for (const c of cats) {
      const v = G.cat[c.n] || 0, p = P.tope(c.n), r = p ? v / p : (v ? 2 : 0);
      if (g !== 'ahorro') { totP += p; totG += v; }
      const prom = promedio(y => porCat(y)[c.n] || 0, comp);
      h += `<div class="brow" data-act="ver-cat" data-cat="${esc(c.n)}" title="${prom != null ? 'Promedio: ' + ars(prom) : ''}">
        <span class="n">${esc(c.n)}</span><span class="v num">${corto(v)} <span class="mut">/ ${p ? corto(p) : 'sin tope'}</span></span>
        <span class="track"><i class="${r > 1 ? 'x' : r > .9 ? 'w' : ''}" style="width:${Math.min(100, r * 100)}%"></i>${ritmo && p ? `<b style="left:${ritmo * 100}%"></b>` : ''}</span></div>`;
    }
  }
  if (P.fondos.length) {
    h += `<div class="grp">Fondos anuales ${P.anio} <span style="text-transform:none;letter-spacing:0;font-weight:400">· gastado en el año / apartado hasta este mes</span></div>`;
    for (const x of fondosHasta(ym, P)) {
      const r = x.anual ? x.anio / x.anual : (x.anio ? 2 : 0);
      totP += x.anual / 12; totG += x.mes;
      h += `<div class="brow" style="cursor:default" title="Este mes: ${ars(x.mes)} · Fondo del año: ${ars(x.anual)}"><span class="n">${esc(x.f.n)}</span><span class="v num">${corto(x.anio)} <span class="mut">/ ${corto(x.apartado)} de ${corto(x.anual)}</span></span>
        <span class="track"><i class="${x.anio > x.anual ? 'x' : x.anio > x.apartado ? 'w' : ''}" style="width:${Math.min(100, r * 100)}%"></i><b style="left:${Number(ym.slice(5)) / 12 * 100}%"></b></span></div>`;
    }
  }
  h += `<div class="sum"><span>Total gastos</span><span class="num">${ars(totG)} / ${ars(totP)}</span></div>`;
  if (P.fondos.length) h += `<p class="small mut" style="margin:0">El total incluye lo gastado este mes de los fondos y, en el presupuesto, lo que se aparta por mes (1/12 de cada fondo).</p>`;
  if (G.previas) h += `<p class="small mut">Además, ${ars(G.previas)} de cuotas de compras anteriores a ${esc(ymNom(P.desde))}: ya eran deuda, no cuentan contra el presupuesto.</p>`;
  h += `${G.sinDet ? `<p class="small mut" style="margin:8px 0 0">Además, ${ars(G.sinDet)} de efectivo sin detallar (arqueo): cuenta en el gasto y en los esenciales, no en un tope.</p>` : ''}${comprometidoHtml(ym)}`;
  return h;
}
/** Análisis con Claude del mes: la revisión de mitad de mes y el análisis a pedido. En la computadora, plegado salvo que haya algo nuevo. */
function claudeMesCard(ym, aq, aqNuevo) {
  const h = `<div class="card"><h2>Análisis con Claude</h2>
    ${aq ? `<div class="small mut" style="margin-bottom:6px">Revisión de mitad de mes · ${esc(fechaNum(fechaLocal(aq.fecha)))}${aqNuevo ? ' <span class="tag">nuevo</span>' : ''}</div><div class="claude">${esc(tapar(aq.texto))}</div><hr class="sep">` : ''}
    ${S.d.iaLista ? `<div class="claude" id="ia-txt">${esc(tapar(S.analisis[ym]) || 'Un resumen de cómo viene el mes, qué se desvía y qué conviene hacer.')}</div>
    <button class="btn sec full" style="margin-top:12px" data-act="analizar">${S.analisis[ym] ? 'Volver a analizar' : 'Analizar el mes'}</button>`
      : '<p class="mut small">Para activarlo, agreguen la clave de la API de Claude en el script (ver la guía).</p>'}
  </div>`;
  if (!esPC()) return h;
  return h.replace('<div class="card"><h2>Análisis con Claude</h2>', `<details class="card plg"${aqNuevo || S.analisis[ym] ? ' open' : ''}><summary><h2>Análisis con Claude${aq ? '<small>revisión del ' + esc(fechaNum(fechaLocal(aq.fecha))) + '</small>' : ''}</h2></summary>`).replace(/<\/div>\s*$/, '</details>');
}
function cierreCard(ym) {
  const M = mes(ym), ck = M.checklist || {};
  const pend = fijosPendientes(ym).length;
  const conPN = !pnDesde() || ym >= pnDesde(), bPN = conPN ? balance(ym) : null, pnOk = !!(bPN && bPN.hay && !bPN.faltan.length);
  const cInv = invDesde() && ym >= invDesde() ? INV().cuentas.filter(c => c.modo === 'saldos') : [], fInv = cInv.filter(c => !ymSaldo(c, ym, true)).map(c => c.nombre);
  // Las tarjetas las tilda solo la importación del resumen que cubre el mes (el que cierra el mes siguiente), no un toque.
  const aq = arqueoDatos(ym);
  const items = cfg().tarjetas.map(t => ['tj:' + t, 'Resumen ' + t, tjCubre(t, ym) ? 'Importado' : 'Se tilda solo al importar el resumen que cierra en ' + ymNom(ymAdd(ym, 1)).split(' ')[0], tjCubre(t, ym), true]).concat([
    ['mp', 'Mercado Pago revisado', 'Extracto importado o movimientos cargados'],
    ['efvo', 'Efectivo: arqueo', aq.prev ? 'Hecho: ' + ars(aq.prev.monto) + ' sin detallar' : 'Contá el efectivo a fin de mes (abajo)'],
    ['fijos', 'Fijos confirmados', pend ? pend + ' pendiente(s) abajo' : 'Todos confirmados', !pend],
  ].concat(cInv.length ? [['inv', 'Saldos de cripto', fInv.length ? 'Faltan en Inversiones: ' + fInv.join(', ') : 'Cargados en Inversiones', !fInv.length]] : []).concat(conPN ? [['pn', 'Balance del mes', pnOk ? 'Saldos completos' : bPN.hay ? 'Faltan ' + bPN.faltan.length + ' saldos en Patrimonio' : 'Cargar los saldos en Patrimonio', pnOk]] : []));
  // El aporte: se tilda solo cuando lo anotado en Inversiones desde el cierre cubre lo que va al largo plazo (o no hay nada para invertir)
  const Ap = conPN && bPN.hay ? aporteMes(ym, bPN, evalMetas(ym, bPN)) : null;
  if (Ap) items.push(['aporte', 'Aporte del mes repartido', Ap.R.largo > 0.5 ? 'Anotado en Inversiones: ' + usd(Ap.anotadoUSD) + ' de ' + usd(Ap.largoUSD) + (Ap.cubierto ? '' : ' (el reparto está en Inversiones)')
    : Math.abs(Ap.monto) >= 1 ? 'Todo va a previsibles y al fondo de emergencia: nada para anotar en Inversiones' : 'Con este balance no hay plata para repartir', Ap.cubierto]);
  const hechos = items.filter(i => i[3] || ck[i[0]]).length;
  const c = cerrado(ym);
  const faltan = items.filter(i => !(i[3] || ck[i[0]])).map(i => i[1]);
  const pc = esPC(), av = S.avisoCierre && S.avisoCierre.ym === ym && !c ? S.avisoCierre.av : null, abrir = !c && (ym < hoy().slice(0, 7) || !!av);
  return `${pc ? `<details class="card plg"${abrir ? ' open' : ''}><summary>` : '<div class="card">'}<h2>Cierre del mes<small>${hechos}/${items.length}</small></h2>
    ${pc ? `<div class="prog"><i style="width:${items.length ? hechos / items.length * 100 : 0}%"></i></div><div class="small mut" style="margin-top:8px">${c ? 'Cerrado' + (M.cerradoPor ? ' por ' + esc(M.cerradoPor) : '') : faltan.length ? 'Falta: ' + esc(faltan.slice(0, 3).join(', ')) + (faltan.length > 3 ? ' y ' + (faltan.length - 3) + ' más' : '') : 'Todo listo para cerrar'}</div></summary><div style="margin-top:10px">` : ''}
    ${items.map(([k, n, hint, auto, solo]) => `<div class="chk"><input type="checkbox" id="ck-${esc(k)}" data-on="check" data-k="${esc(k)}" ${auto || ck[k] ? 'checked' : ''} ${auto || solo || c ? 'disabled' : ''}><label for="ck-${esc(k)}">${esc(n)}<span class="hint">${esc(hint)}</span></label></div>`).join('')}
    ${c ? '' : arqueoHtml(ym)}
    <label class="f" for="nota-mes">Nota del mes</label><textarea id="nota-mes" data-on="nota-mes" placeholder="Ej.: falta el resumen de BBVA, gasto extra por arreglo del auto…">${esc(M.nota || '')}</textarea>
    <div class="row" style="margin-top:12px">${c
      ? `<div class="small mut">Cerrado${M.cerradoPor ? ' por ' + esc(M.cerradoPor) : ''}. Tipo de cambio del cierre: ${ars(M.mep || 0)}</div><button class="btn sec" data-act="reabrir">Reabrir</button>`
      : av ? `<div class="alert" style="margin:0;flex-basis:100%"><div><b>${esc(ymNom(ym).replace(/^./, x => x.toUpperCase()))} parece incompleto.</b> ${av.map(esc).join('. ')}. Si lo cerrás así, entra en los promedios: gasto, esenciales y la meta del fondo de emergencia.</div></div>
        <button class="btn" data-act="cerrar-mes-si">Cerrar igual</button><button class="btn sec" data-act="cerrar-mes-no">Volver</button>`
      : `<button class="btn full" data-act="cerrar-mes">Cerrar ${esc(ymNom(ym))}</button>`}</div>${pc ? '</div></details>' : '</div>'}`;
}
/* ───────── Vencimientos (Etapa 3) ───────── */
const DSEM = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
function cuandoVence(f) {
  const d = diasEntre(hoy(), f);
  return d === 0 ? 'hoy' : d === 1 ? 'mañana' : d === -1 ? 'ayer' : DSEM[new Date(f + 'T12:00:00').getDay()] + ' ' + ddmm(f);
}
/** En el mes en curso: lo que vence en los próximos 10 días y lo vencido en los últimos 5 sin pagar. */
function vencMesCard(ym) {
  if (ym !== hoy().slice(0, 7)) return '';
  const h = hoy(), L = vencimientosDe(S.d, h, 10, 5).filter(x => x.fecha >= h || !x.pagado);
  if (!L.length) return '';
  const pend = L.filter(x => !x.pagado).length;
  return `<div class="card"><h2>Próximos vencimientos<small>${pend ? pend + (pend === 1 ? ' sin pagar' : ' sin pagar') : 'todo pagado'}</small></h2>${L.map(x => `
    <div class="vn${x.pagado ? ' ok' : ''}"><div><b>${esc(x.tipo === 'tarjeta' ? 'Tarjeta ' + x.n : x.n)}</b><div class="small mut">${x.fecha < h && !x.pagado ? '<span class="tag w" style="margin-left:0">venció</span> ' : ''}${esc(cuandoVence(x.fecha))}${x.estimada ? ' · fecha estimada' : ''}${x.quien ? ' · ' + esc(x.quien) : ''}</div></div>
    ${x.porFijo ? '<span class="small mut">pagado: el fijo ya está cargado</span>' : S.vencPago === x.k ? '' : `<button class="btn sec" data-act="venc-pag" data-k="${esc(x.k)}">${x.pagado ? 'Pagado ✓' : 'Ya lo pagué'}</button>`}</div>
    ${S.vencPago === x.k && !x.pagado && fijoDeVenc(x) ? vencPagoHtml(x, fijoDeVenc(x)) : ''}`).join('')}</div>`;
}
/** Fijo asociado a un vencimiento de la lista (no a una tarjeta), o null. */
function fijoDeVenc(x) {
  if (x.tipo !== 'venc') return null;
  const v = (cfg().vencimientos || []).find(y => y.id === x.id);
  return v && v.fijo ? S.d.fijos.find(f => f.id === v.fijo) || null : null;
}
/** "Ya lo pagué" con un fijo asociado: en el mismo toque, cargar su movimiento con el monto del fijo (editable). */
function vencPagoHtml(x, f) {
  return `<div class="fj"><div class="small mut">Cargar “${esc(f.desc)}” con</div><input type="text" inputmode="decimal" id="vp-monto" value="${esc(montoTxt(f.monto))}" aria-label="Monto de ${esc(f.desc)}"><button class="btn" data-act="venc-pag-fijo" data-k="${esc(x.k)}">OK</button></div>
    <div class="row" style="justify-content:flex-end;margin:-4px 0 6px"><button class="lnk" style="flex:none" data-act="venc-pag-solo" data-k="${esc(x.k)}">Solo marcar pagado</button><button class="lnk" style="flex:none" data-act="venc-pag-no">Cancelar</button></div>`;
}
function marcarVencPagado(k) {
  const P = Object.assign({}, cfg().vencPagados || {}), lim = restarDias(hoy(), 120);
  if (P[k]) delete P[k]; else P[k] = hoy();
  Object.keys(P).forEach(x => { if (x.slice(-10) < lim) delete P[x]; });
  encolar('saveConfig', ['vencPagados', P], { msg: P[k] ? 'Marcado como pagado: no avisa más' : 'Vuelve a quedar sin pagar' });
}
/** Ajustes: la lista de vencimientos, con un borrador mientras se edita. */
function vencCard() {
  if (!S.edVenc) S.edVenc = JSON.parse(JSON.stringify(cfg().vencimientos || []));
  const E = S.edVenc, c = cfg(), y = hoy().slice(0, 4);
  const fila = (v, i) => `<div class="vc"><div class="vc-1"><input type="text" data-vc="${i}" data-k="n" value="${esc(v.n || '')}" placeholder="Nombre (ej.: Expensas del lote)" aria-label="Nombre"><button class="ibtn" data-act="vc-del" data-i="${i}" aria-label="Quitar">✕</button></div>
    <div class="vc-2">
      <label><span>Se repite</span><select data-on="vc-frec" data-vc="${i}" data-k="frec">${[['mensual', 'Todos los meses'], ['anual', 'Todos los años'], ['unica', 'Una sola vez']].map(([k, n]) => `<option value="${k}" ${(v.frec || 'mensual') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label><span>${(v.frec || 'mensual') === 'mensual' ? 'Día del mes' : 'Fecha'}</span>${(v.frec || 'mensual') === 'mensual'
        ? `<input type="number" min="1" max="31" inputmode="numeric" data-vc="${i}" data-k="dia" value="${esc(v.dia || '')}">`
        : `<input type="date" data-vc="${i}" data-k="fecha" value="${esc(v.frec === 'anual' ? (/^\d{2}-\d{2}$/.test(v.fecha || '') ? y + '-' + v.fecha : '') : v.fecha || '')}">`}</label>
      <label><span>Avisar días antes</span><input type="number" min="0" max="30" inputmode="numeric" data-vc="${i}" data-k="antes" value="${esc(v.antes === undefined || v.antes === '' ? VENC_ANTES : v.antes)}"></label>
      <label><span>Avisar a</span><select data-vc="${i}" data-k="quien"><option value="">Los dos</option>${c.personas.map(p => `<option ${v.quien === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
      <label><span>Fijo asociado</span><select data-vc="${i}" data-k="fijo"><option value="">Ninguno</option>${S.d.fijos.filter(f => f.tipo !== 'ingreso').map(f => `<option value="${esc(f.id)}" ${v.fijo === f.id ? 'selected' : ''}>${esc(f.desc)}</option>`).join('')}</select></label>
    </div></div>`;
  return `<div class="card"><h2>Vencimientos<small>${E.length}</small></h2>
    <p class="small mut" style="margin-top:0">Avisan unos días antes (a las 19 h) y el mismo día (a las 9 h); si vence un fin de semana o feriado, el día hábil anterior. Con un fijo asociado, cuando su movimiento ya está cargado en el mes cuenta como pagado. Las tarjetas avisan solas con las fechas de cada resumen, solo a su titular.</p>
    ${E.map(fila).join('') || '<div class="empty small">Todavía no hay vencimientos.</div>'}
    <div class="row" style="margin-top:12px"><button class="btn" data-act="vc-guardar">Guardar vencimientos</button><button class="btn sec" data-act="vc-add">Agregar vencimiento</button></div></div>`;
}
function leerVenc() {
  $$('[data-vc]').forEach(el => {
    const x = S.edVenc?.[Number(el.dataset.vc)]; if (!x) return;
    const k = el.dataset.k; let v = el.value;
    if (k === 'dia' || k === 'antes') v = v === '' ? '' : Number(v);
    if (k === 'fecha' && x.frec === 'anual') v = v ? v.slice(5) : '';
    x[k] = v;
  });
}
/** Lista para guardar, o el texto del problema. */
function vencValidos(E) {
  const L = [];
  for (const [i, v] of E.entries()) {
    const n = String(v.n || '').trim(), frec = ['mensual', 'anual', 'unica'].includes(v.frec) ? v.frec : 'mensual';
    if (!n) { if (!v.dia && !v.fecha) continue; return 'Falta el nombre de un vencimiento'; }
    const dia = Number(v.dia), fecha = String(v.fecha || '');
    if (frec === 'mensual' && !(dia >= 1 && dia <= 31)) return 'Falta el día del mes de “' + n + '”';
    if (frec === 'anual' && !/^\d{2}-\d{2}$/.test(fecha)) return 'Falta la fecha de “' + n + '”';
    if (frec === 'unica' && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return 'Falta la fecha de “' + n + '”';
    const antes = v.antes === '' || v.antes === undefined ? VENC_ANTES : Math.max(0, Math.min(30, Math.round(Number(v.antes) || 0)));
    L.push(Object.assign({ id: v.id || 'vc' + Date.now().toString(36) + i, n, frec }, frec === 'mensual' ? { dia } : { fecha }, { antes, quien: cfg().personas.includes(v.quien) ? v.quien : '', fijo: v.fijo || '', activo: v.activo !== false }));
  }
  return L;
}
function fijosCard(ym) {
  const p = fijosPendientes(ym);
  if (!p.length) return '';
  return `<div class="card"><h2>Fijos por confirmar<small>${p.length}</small></h2>${p.map(f => `
    <div class="fj"><div><b>${esc(f.desc)}</b><div class="small mut">${f.tipo === 'ingreso' ? 'Ingreso' : 'Gasto'} · día ${f.dia}</div></div>
    <input type="text" inputmode="decimal" id="fj-${esc(f.id)}" value="${esc(montoTxt(f.monto))}" aria-label="Monto de ${esc(f.desc)}">
    <button class="btn" data-act="conf-fijo" data-id="${esc(f.id)}">OK</button></div>`).join('')}</div>`;
}
function revisarCard(ym) {
  const r = movs(ym).filter(m => m.revisar);
  if (!r.length) return '';
  return `<div class="card"><h2>Para revisar<small>${r.length}</small></h2>${r.map(m => `
    <div class="chk"><label data-act="editar" data-id="${esc(m.id)}" style="cursor:pointer"><b>${esc(m.nota || m.subcategoria)}</b> · ${ars(m.monto)}<span class="hint">${esc(m.revisar)}</span></label>
    ${NO_VINO2.test(m.revisar) ? `<button class="btn sec" style="flex:none" data-act="mov-borrar" data-id="${esc(m.id)}">Borrar</button>` : ''}<button class="btn sec" style="flex:none" data-act="resuelto" data-id="${esc(m.id)}">Resuelto</button></div>`).join('')}</div>`;
}
/** Etapa 12: las compras que cargó el aviso de consumo del mail y todavía esperan el resumen (plegado). */
function avisosMesCard(ym) {
  const L = movs(ym).filter(m => m.tipo === 'gasto' && tarjetaDeAviso(m)).sort((a, b) => (b.fechaReal || b.fecha).localeCompare(a.fechaReal || a.fecha));
  if (!L.length) return '';
  const rev = L.filter(m => m.revisar).length;
  return `<details class="card plg"><summary><h2>Compras por aviso<small>${L.length} · ${ars(sumaMonto(L))}${rev ? ' · ' + rev + ' para revisar' : ''}</small></h2></summary>
    <p class="small mut" style="margin:0 0 6px">Las cargó el aviso de consumo del mail y ya cuentan en el mes. Las confirma el resumen de la tarjeta${rev ? `; ${rev === 1 ? 'una espera' : rev + ' esperan'} que revisen la categoría o si vino` : ''}.</p>
    ${L.map(m => `<div class="chk"><label data-act="editar" data-id="${esc(m.id)}" style="cursor:pointer"><b>${esc(m.nota || m.subcategoria)}</b> · ${ars(m.monto)}${m.cuota ? ' <span class="tag g">' + esc(m.cuota) + '</span>' : ''}${m.revisar ? ' <span class="tag w">revisar</span>' : ''}<span class="hint">${esc(ddmm(m.fechaReal || m.fecha))} · ${esc(tjCorta(tarjetaDeAviso(m)))} · ${esc(m.categoria)}${m.revisar ? ' · ' + esc(m.revisar) : ''}</span></label></div>`).join('')}</details>`;
}
function personasCard(ym) {
  const o = {};
  for (const m of movs(ym)) { const k = m.quien || '—'; o[k] = o[k] || { i: 0, g: 0 }; o[k][m.tipo === 'ingreso' ? 'i' : 'g'] += m.monto; }
  const ks = Object.keys(o); if (!ks.length) return '';
  return `<div class="card"><h2>Por persona</h2><table class="tbl"><tr><th></th><th class="r">Ingresos</th><th class="r">Gastos</th></tr>
    ${ks.map(k => `<tr><td>${esc(k)}</td><td class="r num">${ars(o[k].i)}</td><td class="r num">${ars(o[k].g)}</td></tr>`).join('')}</table></div>`;
}

/* ───────── Vista: Movimientos ───────── */
function vMovs() {
  const F = S.filtro;
  let lista = F.alcance === 'anio' ? S.d.movs.filter(m => m.tipo !== COBRAR.tipo && m.fecha.startsWith(S.ym.slice(0, 4))) : movs(S.ym).slice();
  const q = F.q.trim().toLowerCase();
  lista = lista.filter(m => (!F.tipo || m.tipo === F.tipo) && (!F.cat || m.categoria === F.cat) && (!F.quien || m.quien === F.quien) && (!F.metodo || m.metodo === F.metodo) &&
    (!q || [m.nota, m.categoria, m.subcategoria, m.para, m.metodo, String(Math.round(m.monto))].join(' ').toLowerCase().includes(q)));
  lista.sort((a, b) => b.fecha.localeCompare(a.fecha));
  const ing = lista.filter(m => m.tipo === 'ingreso').reduce((a, m) => a + m.monto, 0);
  const gas = lista.filter(m => m.tipo === 'gasto').reduce((a, m) => a + m.monto, 0);
  const cats = [...new Set(cfg().gastos.map(c => c.n).concat(cfg().ingresos.map(c => c.n)))];
  const opt = (v, arr, lbl) => `<option value="">${lbl}</option>` + arr.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
  let h = `<div class="card"><div class="filters">
    <input type="search" placeholder="Buscar: comercio, nota, monto…" value="${esc(F.q)}" data-on="f" data-k="q">
    <select data-on="f" data-k="cat">${opt(F.cat, cats, 'Todas las categorías')}</select>
    <select data-on="f" data-k="quien">${opt(F.quien, cfg().personas, 'Todos')}</select>
    <select data-on="f" data-k="metodo">${opt(F.metodo, cfg().metodos, 'Todos los métodos')}</select></div>
    <div class="row" style="margin-top:10px"><div class="chips">
      ${[['', 'Todo'], ['gasto', 'Gastos'], ['ingreso', 'Ingresos']].map(([v, l]) => `<button class="chip ${F.tipo === v ? 'on' : ''}" data-act="ftipo" data-v="${v}">${l}</button>`).join('')}
      <button class="chip em ${F.alcance === 'mes' ? 'on' : ''}" data-act="falc" data-v="mes">${esc(ymCorto(S.ym))}</button>
      <button class="chip em ${F.alcance === 'anio' ? 'on' : ''}" data-act="falc" data-v="anio">Año ${S.ym.slice(0, 4)}</button></div></div></div>`;
  if (esPC()) { $('#v-movs').innerHTML = movsPC(lista, ing, gas, h); return; }
  if (!lista.length) h += `<div class="empty">No hay movimientos con estos filtros.</div>`;
  let dia = '', n = 0, abierto = false;
  for (const m of lista) {
    if (n++ >= S.verMas) { if (abierto) { h += '</div>'; abierto = false; } h += `<button class="btn sec full" style="margin-top:12px" data-act="ver-mas">Ver más (${lista.length - S.verMas})</button>`; break; }
    if (m.fecha !== dia) {
      if (abierto) h += '</div>';
      dia = m.fecha;
      const sd = lista.filter(x => x.fecha === dia && x.tipo === 'gasto').reduce((a, x) => a + x.monto, 0);
      h += `<div class="day"><span>${esc(fechaLarga(dia))}</span><span class="num">${sd ? ars(-sd) : ''}</span></div><div class="lista">`;
      abierto = true;
    }
    const g = m.tipo === 'ingreso' ? 'in' : grupo(m.categoria);
    const ini = m.categoria.split(/\s+/).filter(w => w.length > 2).slice(0, 2).map(w => w[0]).join('');
    h += `<div class="mv" data-act="editar" data-id="${esc(m.id)}">
      <span class="ic" style="${g === 'in' ? 'background:var(--pos-soft);color:var(--pos);border-color:transparent' : g === 'discrecional' ? 'background:var(--acc-soft);color:var(--acc);border-color:transparent' : ''}">${esc(ini)}</span>
      <span class="t">${esc(m.nota || m.subcategoria)}${tagsMov(m)}</span>
      <span class="a num ${m.tipo === 'ingreso' ? 'in' : ''}">${m.tipo === 'ingreso' ? '+' : '−'}${ars(m.monto).replace(/^−?\$ /, '$ ')}</span>
      <span class="s">${esc(m.categoria)} · ${esc(m.metodo)} · ${esc(m.quien)}</span></div>`;
  }
  if (abierto) h += '</div>';
  h += `<div class="sum"><span>${lista.length} movimientos</span><span class="num">+${ars(ing)} · −${ars(gas).replace('$ ', '$ ')}</span></div>`;
  $('#v-movs').innerHTML = h;
}

/* Movimientos en la computadora: pocas cifras arriba, tabla con filtros y orden (Stripe) y el detalle al lado (Linear). */
const esPC = () => typeof matchMedia === 'function' && matchMedia('(min-width:980px)').matches;
const tagsMov = m => `${tarjetaDeAviso(m) ? '<span class="tag" title="Provisorio: lo cargó el aviso de consumo del mail; lo confirma el resumen">aviso</span>' : ''}${m.cuota ? `<span class="tag g">${esc(m.cuota)}</span>` : ''}${m.fechaReal && m.fechaReal !== m.fecha ? `<span class="tag" title="Fecha real">${m.tipo === 'ingreso' ? 'cobrado' : 'compra'} ${esc(ddmm(m.fechaReal))}</span>` : ''}${m.para ? `<span class="tag">${esc(m.para)}</span>` : ''}${m.revisar ? '<span class="tag w">revisar</span>' : ''}`;
const notaBase = m => normTxt(String(m.nota || m.subcategoria || '').replace(/\(US\$[^)]*\)|\((cobrado|debitado) el [^)]*\)/g, '')).trim();
const ORD_MOV = { fecha: (a, b) => a.fecha.localeCompare(b.fecha) || String(a.creado || '').localeCompare(String(b.creado || '')), monto: (a, b) => a.monto - b.monto || a.fecha.localeCompare(b.fecha),
  categoria: (a, b) => a.categoria.localeCompare(b.categoria) || a.fecha.localeCompare(b.fecha), detalle: (a, b) => notaBase(a).localeCompare(notaBase(b)) || a.fecha.localeCompare(b.fecha) };
function movsOrdenados(lista) { const O = S.movOrd || (S.movOrd = { k: 'fecha', d: -1 }); return lista.slice().sort((a, b) => O.d * (ORD_MOV[O.k] || ORD_MOV.fecha)(a, b)); }
function movsPC(lista, ing, gas, filtros) {
  const L = movsOrdenados(lista), O = S.movOrd, vis = L.slice(0, S.verMas);
  if (!vis.some(m => m.id === S.movSel)) S.movSel = vis[0]?.id || null;
  S.movVis = vis.map(m => m.id);
  const th = (k, n, cls = '') => `<th class="${cls}${k ? ' ord' : ''}"${k ? ` data-act="mov-ord" data-k="${k}"` : ''}>${n}${O.k === k ? `<span class="fl">${O.d < 0 ? '↓' : '↑'}</span>` : ''}</th>`;
  const col = m => m.tipo === 'ingreso' ? 'var(--pos)' : ({ esencial: 'var(--c-ess)', discrecional: 'var(--c-dis)' })[grupo(m.categoria)] || 'var(--c-otr)';
  const neto = ing - gas;
  let h = `<div class="stat kpi4"><div><b class="num">${corto(ing)}</b><span>Ingresos</span></div><div><b class="num">${corto(gas)}</b><span>Gastos</span></div>
    <div><b class="num ${neto < 0 ? 'c-neg' : ''}">${corto(neto)}</b><span>Neto</span></div><div><b class="num">${lista.length}</b><span>Movimientos${S.filtro.alcance === 'anio' ? ' en ' + S.ym.slice(0, 4) : ' en ' + esc(ymNom(S.ym).toLowerCase())}</span></div></div>`;
  h += filtros.replace('<div class="card">', '<div class="card barra">');
  h += `<div class="ld"><div class="ld-l">`;
  if (!vis.length) h += `<div class="card empty">No hay movimientos con estos filtros.</div>`;
  else h += `<div class="card tabla"><table class="tbl movt"><thead><tr>${th('fecha', 'Fecha')}${th('detalle', 'Detalle')}${th('categoria', 'Categoría')}<th>Medio</th><th>Quién</th>${th('monto', 'Monto', 'r')}</tr></thead><tbody>
    ${vis.map(m => `<tr class="${m.id === S.movSel ? 'sel' : ''}" data-act="mov-sel" data-id="${esc(m.id)}"><td class="num mut">${ddmm(m.fecha)}</td><td class="det"><span>${esc(m.nota || m.subcategoria)}</span>${tagsMov(m)}</td>
      <td class="cat"><i style="--c:${col(m)}"></i>${esc(m.categoria)}</td><td class="mut">${esc(m.metodo)}</td><td class="mut">${esc(m.quien)}</td>
      <td class="r num ${m.tipo === 'ingreso' ? 'c-pos' : ''}">${m.tipo === 'ingreso' ? '+' : '−'}${ars(m.monto).replace(/^−?\$ /, '$ ')}</td></tr>`).join('')}</tbody></table>
    ${L.length > vis.length ? `<button class="btn sec full" style="margin-top:12px" data-act="ver-mas">Ver más (${L.length - vis.length})</button>` : ''}</div>`;
  h += `</div><aside class="ld-r">${movDetalle(L.find(m => m.id === S.movSel))}</aside></div>`;
  return h;
}
/** Panel de detalle de un movimiento: los datos, de dónde vino y los otros del mismo comercio en el último año. */
function movDetalle(m) {
  if (!m) return `<div class="card empty">Elegí un movimiento para ver el detalle.</div>`;
  const k = notaBase(m), desde = restarDias(m.fecha, 365);
  const otros = m.nota && k.length > 2 ? S.d.movs.filter(x => x.id !== m.id && x.tipo === m.tipo && x.fecha >= desde && notaBase(x) === k).sort((a, b) => b.fecha.localeCompare(a.fecha)) : [];
  const prom = otros.length ? (otros.reduce((a, x) => a + x.monto, 0) + m.monto) / (otros.length + 1) : null;
  const orig = String(m.origen || '');
  const fila = (n, v) => v ? `<div class="kv"><span>${n}</span><span>${v}</span></div>` : '';
  return `<div class="card det-card">
    <div class="small mut">${m.tipo === 'ingreso' ? 'Ingreso' : 'Gasto'} · ${esc(fechaLarga(m.fecha))}</div>
    <h2 style="margin:6px 0 4px">${esc(m.nota || m.subcategoria)}</h2>
    <div class="big-num num ${m.tipo === 'ingreso' ? 'c-pos' : ''}">${m.tipo === 'ingreso' ? '+' : '−'}${ars(m.monto).replace(/^−?\$ /, '$ ')}</div>
    <div style="margin:4px 0 14px">${tagsMov(m)}</div>
    ${fila('Categoría', esc(m.categoria) + ' › ' + esc(m.subcategoria))}${fila('Medio de pago', esc(m.metodo))}${fila('Quién', esc(m.quien))}${fila('Para', esc(m.para || ''))}
    ${fila('Cuota', esc(m.cuota || ''))}${fila(m.tipo === 'ingreso' ? 'Cobrado el' : 'Fecha real', m.fechaReal ? fechaNum(m.fechaReal) : '')}
    ${fila('Origen', orig ? esc(orig.startsWith('resumen:') ? 'Resumen de ' + orig.slice(8) : orig.startsWith('aviso:') ? 'Aviso de consumo de ' + orig.slice(6) + ' (provisorio hasta el resumen)' : orig === 'cuotas' ? 'Cuota proyectada' : orig === 'planilla' ? 'Planilla 2026 (importada)' : orig === 'app' ? 'Carga en la app' : orig) : 'Carga a mano')}
    <div class="row" style="margin-top:16px"><button class="btn" data-act="editar" data-id="${esc(m.id)}">Editar</button></div>
    ${otros.length ? `<hr class="sep"><div class="small" style="font-weight:600;margin-bottom:6px">Mismo detalle en el último año</div>
      <div class="small mut" style="margin-bottom:8px">${otros.length + 1} movimientos · promedio ${ars(prom)}</div>
      ${otros.slice(0, 6).map(x => `<div class="kv lnk2" data-act="mov-sel" data-id="${esc(x.id)}"><span>${fechaNum(x.fecha)}</span><span class="num">${ars(x.monto)}</span></div>`).join('')}` : ''}
    <p class="small mut" style="margin:14px 0 0">↑ ↓ para moverte · Enter para editar</p></div>`;
}

/* ───────── Hoja de carga / edición ───────── */
function abrirForm(m, extra) {
  const yo = cfg().personas.includes(S.conf?.persona) ? S.conf.persona : cfg().personas[0];
  S.f = m ? Object.assign({}, m, { cuotas: 1, devol: m.monto < 0, monto: Math.abs(m.monto) }) : Object.assign({ tipo: 'gasto', monto: 0, categoria: '', subcategoria: '', metodo: cfg().metodos.includes(rol('efectivo')) ? rol('efectivo') : cfg().metodos[0], quien: yo, para: '', fecha: S.ym === hoy().slice(0, 7) ? hoy() : S.ym + '-01', cuotas: 1, nota: '', origen: 'app' }, extra || {});
  S.f.multi = null; S.f.dicta = '';
  formRender(); abrirSheet();
  if (!m && !S.f.desg) setTimeout(() => $('#f-monto')?.focus(), 250);
}
function abrirSheet() { $('#veil').classList.add('on'); $('#sheet').classList.add('on'); }
function cerrarSheet() { $('#veil').classList.remove('on'); $('#sheet').classList.remove('on'); S.f = null; S.fi = null; }
function usoCats(tipo) {
  const c = {}; const desde = ymAdd(hoy().slice(0, 7), -3);
  for (const m of S.d.movs) if (m.tipo === tipo && m.fecha >= desde) c[m.categoria] = (c[m.categoria] || 0) + 1;
  return c;
}
function formRender() {
  const f = S.f; if (!f) return;
  if (f.desg) { desgRender(f); return; }
  const nuevo = !f.id;
  const lista = (f.tipo === 'ingreso' ? cfg().ingresos : cfg().gastos).filter(c => f.tipo === 'ingreso' || c.grupo !== 'otro' || c.n === f.categoria);
  const uso = usoCats(f.tipo);
  const cats = lista.map(c => c.n).sort((a, b) => (uso[b] || 0) - (uso[a] || 0));
  const chips = (arr, sel, act) => arr.map(x => `<button class="chip ${x === sel ? 'on' : ''}" data-act="${act}" data-v="${esc(x)}">${esc(x)}</button>`).join('');
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let h = `<div class="hd"><h2>${nuevo ? (f.tipo === 'ingreso' ? 'Nuevo ingreso' : 'Nuevo gasto') : 'Editar movimiento'}</h2><button class="ibtn" data-act="cerrar" aria-label="Cerrar">✕</button></div>`;
  if (nuevo && S.d.iaLista) h += `<div class="ai"><b>Decilo como te salga</b><div class="small mut">"verdulería 15 lucas en efectivo", "zapatillas 180 mil en 3 cuotas con la Visa"</div>
    <div class="row"><textarea id="f-dicta" style="min-height:52px" placeholder="Escribí o dictá…">${esc(f.dicta)}</textarea>
    <button class="mic" data-act="mic" aria-label="Dictar" title="${SR ? 'Dictar' : 'Usá el micrófono del teclado'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button></div>
    <button class="btn full" style="margin-top:8px" data-act="interpretar">Completar con Claude</button><div id="f-ia" class="small mut" style="margin-top:6px"></div></div>`;
  if (f.multi) {
    const inc = f.multi.filter(m => !completo(m)).length;
    h += `<div class="card" style="margin-top:12px"><h3>Claude encontró ${f.multi.length} movimientos</h3>${f.multi.map((m, i) => `<div class="chk" data-act="multi-uno" data-i="${i}" style="cursor:pointer"><label>${esc(m.nota || m.subcategoria || 'Sin detalle')}<span class="hint">${esc(m.fecha || f.fecha)} · ${esc(m.categoria ? m.categoria + (m.subcategoria ? ' / ' + m.subcategoria : '') : 'falta la categoría')} · ${esc(m.metodo || f.metodo)} · ${esc(m.quien || f.quien)}${m.cuotas > 1 ? ' · ' + m.cuotas + ' cuotas' : ''}</span></label><b class="num">${ars(m.monto)}</b></div>`).join('')}
      <p class="small mut">Tocá uno para pasarlo al formulario y corregirlo.${inc ? ` ${inc === 1 ? 'Hay uno' : 'Hay ' + inc} sin categoría o subcategoría: completalo${inc === 1 ? '' : 's'} primero.` : ''}</p>
      <button class="btn full" data-act="guardar-multi" ${inc ? 'disabled' : ''}>Guardar los ${f.multi.length}</button></div>`;
  }
  h += `<div class="seg" style="margin-top:14px"><button class="${f.tipo === 'gasto' ? 'on' : ''}" data-act="f-tipo" data-v="gasto">Gasto</button><button class="${f.tipo === 'ingreso' ? 'on' : ''}" data-act="f-tipo" data-v="ingreso">Ingreso</button></div>
    <input id="f-monto" class="amount num" type="text" inputmode="decimal" placeholder="$ 0" value="${esc(montoTxt(f.monto))}" data-on="f-monto" aria-label="Monto">
    ${f.tipo === 'gasto' && (!nuevo || f.devol) ? `<div class="chips" style="margin-top:8px"><button class="chip ${f.devol ? 'on' : ''}" data-act="f-devol" aria-pressed="${!!f.devol}">Es una devolución o reintegro (resta del gasto)</button></div>` : ''}
    <label class="f">Categoría</label><div class="chips">${chips(cats, f.categoria, 'f-cat')}</div>
    ${f.categoria ? `<label class="f">Subcategoría</label><div class="chips">${chips(subsDe(f.tipo, f.categoria), f.subcategoria, 'f-sub')}</div>` : ''}
    <label class="f">${f.tipo === 'ingreso' ? 'Cobro' : 'Pago'}</label><div class="chips">${chips(cfg().metodos, f.metodo, 'f-met')}</div>
    <label class="f">Quién</label><div class="chips">${chips(cfg().personas, f.quien, 'f-quien')}</div>
    ${f.tipo === 'gasto' && cfg().etiquetas.length ? `<label class="f">Para (opcional)</label><div class="chips">${chips(cfg().etiquetas, f.para, 'f-para')}</div>` : ''}
    <div class="row"><div><label class="f" for="f-fecha">Fecha</label><input id="f-fecha" type="date" value="${esc(f.fecha)}" data-on="f-fecha">${f.fechaReal ? `<div class="small mut" style="margin-top:4px">${f.tipo === 'ingreso' ? 'Cobrado' : 'Compra'} el ${esc(ddmm(f.fechaReal))}; cuenta en el mes de esta fecha.</div>` : ''}</div>
    ${nuevo && f.tipo === 'gasto' && !f.devol && f.metodo === rol('tarjeta') ? `<div><label class="f" for="f-cuotas">Cuotas</label><select id="f-cuotas" data-on="f-cuotas">${[1, 2, 3, 4, 5, 6, 9, 12, 18, 24].map(n => `<option ${n == f.cuotas ? 'selected' : ''} value="${n}">${n === 1 ? 'Sin cuotas' : n + ' cuotas'}</option>`).join('')}</select></div>` : ''}
    ${!nuevo && f.cuota ? `<div><label class="f">Cuota</label><input type="text" value="${esc(f.cuota)}" data-on="f-cuota"></div>` : ''}</div>
    ${nuevo && !f.devol && f.cuotas > 1 && f.monto ? `<p class="small mut">Total ${ars(f.monto)} en ${f.cuotas} cuotas de ${ars(f.monto / f.cuotas)}. La 1ª va en la fecha de compra y las demás el 1° de cada mes siguiente.</p>${cuotasContado(f.cuotas)}` : ''}
    <label class="f" for="f-nota">Detalle (opcional)</label><input id="f-nota" type="text" placeholder="Comercio o detalle" value="${esc(f.nota)}" data-on="f-nota">
    ${f.revisar ? `<div class="alert" style="margin-top:12px"><div>${esc(f.revisar)}</div>${f.id ? '<button class="btn sec" data-act="f-resuelto">Ya lo revisé</button>' : ''}</div>` : ''}
    ${!nuevo && tarjetaDeAviso(f) && !f.cuota && !f.devol ? `<p class="small mut" style="margin:12px 0 0">Lo cargó el aviso de consumo del mail; lo confirma el resumen. Para repartirlo en dos categorías, poné en el monto la parte de esta y tocá Desglosar: después elegís la del resto y se guardan juntas.</p><button class="btn sec" style="margin-top:8px" data-act="f-desglosar">Desglosar</button>` : ''}
    <div class="row" style="margin-top:18px">
      <button class="btn" data-act="guardar">${nuevo ? 'Guardar' : 'Guardar cambios'}</button>
      ${nuevo ? '<button class="btn sec" data-act="guardar-otro">Guardar y cargar otro</button>' : '<button class="btn sec" data-act="eliminar">Eliminar</button>'}
    </div><div id="f-borrar"></div>`;
  $('#sheet-body').innerHTML = h;
}
/** El resto de una compra que se está repartiendo (f.desg): solo monto, categoría, para y detalle; la fecha, el medio y la persona son los de la compra. */
function desgRender(f) {
  const D = f.desg, uso = usoCats(f.tipo), cats = cfg().gastos.filter(c => c.grupo !== 'otro' || c.n === f.categoria).map(c => c.n).sort((a, b) => (uso[b] || 0) - (uso[a] || 0));
  const chips = (arr, sel, act) => arr.map(x => `<button class="chip ${x === sel ? 'on' : ''}" data-act="${act}" data-v="${esc(x)}">${esc(x)}</button>`).join('');
  $('#sheet-body').innerHTML = `<div class="hd"><h2>Repartir la compra</h2><button class="ibtn" data-act="cerrar" aria-label="Cerrar">✕</button></div>
    ${D.partes.map(p => `<div class="chk"><label>${esc(p.categoria)}<span class="hint">${esc(p.subcategoria || '')}</span></label><b class="num">${ars(p.monto)}</b></div>`).join('')}
    <p class="small mut" style="margin:8px 0 0">De una compra de ${ars(D.total)} quedan ${ars(D.resto)}: elegí su categoría. No se guarda nada hasta que toques Guardar.</p>
    <input id="f-monto" class="amount num" type="text" inputmode="decimal" placeholder="$ 0" value="${esc(montoTxt(f.monto))}" data-on="f-monto" aria-label="Monto">
    <label class="f">Categoría</label><div class="chips">${chips(cats, f.categoria, 'f-cat')}</div>
    ${f.categoria ? `<label class="f">Subcategoría</label><div class="chips">${chips(subsDe(f.tipo, f.categoria), f.subcategoria, 'f-sub')}</div>` : ''}
    ${cfg().etiquetas.length ? `<label class="f">Para (opcional)</label><div class="chips">${chips(cfg().etiquetas, f.para, 'f-para')}</div>` : ''}
    <label class="f" for="f-nota">Detalle (opcional)</label><input id="f-nota" type="text" placeholder="Comercio o detalle" value="${esc(f.nota)}" data-on="f-nota">
    <div class="row" style="margin-top:18px"><button class="btn" data-act="guardar">Guardar las ${D.partes.length + 1} partes</button>${D.partes.length < 3 ? '<button class="btn sec" data-act="f-desglosar">Repartir en una más</button>' : ''}</div>`;
}
/** Guarda juntas todas las partes de una compra repartida (un solo envío): o quedan todas, o la compra sigue como estaba. */
function guardarDesglose(f) {
  const D = f.desg, m = S.d.movs.find(x => x.id === D.id);
  if (!m || Math.abs(Math.abs(m.monto) - D.total) >= 0.01) { cerrarSheet(); toast('Esa compra cambió mientras la repartías: abrila de nuevo'); return; }
  if (Math.abs(f.monto - D.resto) >= 0.01) { toast('Las partes tienen que sumar ' + ars(D.total) + ': a esta le tocan ' + ars(D.resto) + (D.partes.length < 3 && f.monto < D.resto ? '. Para usar otra categoría más, tocá Repartir en una más' : '')); return; }
  // El origen es el de ahora (si mientras tanto la confirmó el resumen, las partes son del resumen). Repartirla ya es revisarla.
  const lista = D.partes.concat([f]).map((p, i) => Object.assign(armarMovs(p)[0], { origen: m.origen, revisar: /^comercio nuevo/.test(p.revisar || '') ? '' : p.revisar || '' }, i ? { fechaReal: m.fechaReal || '' } : {}));
  cerrarSheet();
  guardarMovs(lista, 'Repartida en ' + lista.length + ' movimientos');
}
function validar(f) {
  if (!(f.monto > 0)) return 'Falta el monto';
  if (!f.categoria) return 'Elegí una categoría';
  if (!f.subcategoria && subsDe(f.tipo, f.categoria).length > 1) return 'Elegí una subcategoría';
  if (!f.fecha) return 'Falta la fecha';
  return '';
}
function armarMovs(f) {
  const base = { tipo: f.tipo, categoria: f.categoria, subcategoria: f.subcategoria || subsDe(f.tipo, f.categoria)[0] || '', metodo: f.metodo, quien: f.quien, para: f.para || '', nota: (f.nota || '').trim(), origen: f.origen || 'app', revisar: f.revisar || '' };
  const n = f.devol ? 1 : Number(f.cuotas) || 1;
  if (f.id || n <= 1) return [Object.assign({}, base, { id: f.id, fecha: f.fecha, monto: (f.devol ? -1 : 1) * f.monto, cuota: f.cuota || '', creado: f.creado, creadoPor: f.creadoPor })];
  // Los centavos que no dan la división van a la última cuota (montosCuotas de nucleo.js, el mismo reparto que los avisos de consumo).
  return montosCuotas(f.monto, n).map((monto, i) => Object.assign({}, base, { fecha: i === 0 ? f.fecha : ymAdd(f.fecha.slice(0, 7), i) + '-01', monto, cuota: (i + 1) + '/' + n, origen: i === 0 ? base.origen : 'cuotas' }));
}
const nuevoId = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const CAMPOS_MOV = ['fecha', 'tipo', 'categoria', 'subcategoria', 'monto', 'metodo', 'quien', 'para', 'cuota', 'nota', 'origen', 'revisar', 'fechaReal'];
/**
 * Guarda en pantalla y en el celular, y lo sube. De un movimiento que ya existía se manda solo lo que cambió,
 * así no se pisa lo que el otro celular cambió en otros campos. Nunca se pierde: si no hay señal, queda en la cola.
 */
async function guardarMovs(lista, msg) {
  const parches = [];
  for (const m of lista) {
    if (!m.id) m.id = nuevoId();
    const ant = S.d.movs.find(x => x.id === m.id);
    if (!ant) { const alta = {}; for (const k of CAMPOS_MOV) alta[k] = m[k] ?? ''; parches.push({ id: m.id, alta }); continue; }
    const cambios = {};
    for (const k of CAMPOS_MOV) if (k in m && (m[k] ?? '') !== (ant[k] ?? '')) cambios[k] = m[k] ?? '';
    if (Object.keys(cambios).length) parches.push({ id: m.id, cambios });
  }
  if (!parches.length) { toast(msg || 'Guardado'); return true; }
  await encolar('patchMovs', [parches], { msg: msg || 'Guardado' });
  return true;
}
/** Borrado recuperable, con "Deshacer". */
async function borrarMovs(ids) {
  const set = new Set(ids), quitados = S.d.movs.filter(m => set.has(m.id)).map(m => Object.assign({}, m));
  await encolar('deleteMovs', [ids], { msg: quitados.length > 1 ? quitados.length + ' eliminados' : 'Eliminado', accion: { txt: 'Deshacer', fn: () => encolar('restaurarMovs', [ids], { local: quitados, msg: 'Restaurado' }) } });
}
function leerForm() {
  const f = S.f; if (!f) return;
  const g = id => $('#' + id);
  if (g('f-monto')) f.monto = parseMonto(g('f-monto').value);
  if (g('f-fecha')) f.fecha = g('f-fecha').value;
  if (g('f-nota')) f.nota = g('f-nota').value;
  if (g('f-dicta')) f.dicta = g('f-dicta').value;
  if (g('f-cuotas')) f.cuotas = Number(g('f-cuotas').value);
}
function ctxIA() {
  return { roles: roles(), hoy: hoy(), gastos: cfg().gastos.filter(c => c.grupo !== 'otro' && c.n !== EFVO_SD.n), ingresos: cfg().ingresos, metodos: cfg().metodos, personas: cfg().personas, etiquetas: cfg().etiquetas, reglas: cfg().reglas || {}, yo: S.conf?.persona || cfg().personas[0] };
}
/** Lo que devuelve Claude se acepta solo si existe en la configuración; si no, queda vacío para que la persona elija. */
function validarIA(m) {
  const tipo = m.tipo === 'ingreso' ? 'ingreso' : 'gasto';
  const lista = tipo === 'ingreso' ? cfg().ingresos : cfg().gastos.filter(c => c.grupo !== 'otro' && c.n !== EFVO_SD.n);
  const categoria = lista.some(c => c.n === m.categoria) ? m.categoria : '';
  const subs = categoria ? subsDe(tipo, categoria) : [];
  const subcategoria = subs.includes(m.subcategoria) ? m.subcategoria : subs.length === 1 ? subs[0] : '';
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(m.fecha || '') ? m.fecha : '';
  return Object.assign({}, m, { tipo, categoria, subcategoria, fecha,
    metodo: cfg().metodos.includes(m.metodo) ? m.metodo : '', quien: cfg().personas.includes(m.quien) ? m.quien : '',
    para: tipo === 'gasto' && cfg().etiquetas.includes(m.para) ? m.para : '' });
}
const completo = m => m.categoria && (m.subcategoria || subsDe(m.tipo, m.categoria).length <= 1);
/** Campos del formulario a partir de un movimiento interpretado por Claude (ya validado). */
const deIA = m => ({ tipo: m.tipo, monto: m.monto, categoria: m.categoria, subcategoria: m.subcategoria, metodo: m.metodo || S.f.metodo, quien: m.quien || S.f.quien, para: m.para, fecha: m.fecha || S.f.fecha, cuotas: Number(m.cuotas) || 1, nota: m.nota || '', devol: false });
/** Subcategoría que más usa esta persona en esa categoría (últimos 3 meses), para sugerirla. */
function subFrecuente(tipo, cat, quien) {
  const desde = ymAdd(hoy().slice(0, 7), -3), c = {};
  for (const m of S.d.movs) if (m.tipo === tipo && m.categoria === cat && m.fecha >= desde && (!quien || m.quien === quien)) c[m.subcategoria] = (c[m.subcategoria] || 0) + 1;
  return subsDe(tipo, cat).filter(s => c[s]).sort((a, b) => c[b] - c[a])[0] || '';
}
let rec = null;
function dictar(btn) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('Tocá el micrófono del teclado para dictar'); $('#f-dicta')?.focus(); return; }
  if (rec) { rec.stop(); return; }
  rec = new SR(); rec.lang = 'es-AR'; rec.interimResults = true; rec.continuous = false;
  const base = $('#f-dicta').value ? $('#f-dicta').value + ' ' : '';
  rec.onresult = e => { $('#f-dicta').value = base + [...e.results].map(r => r[0].transcript).join(' '); };
  rec.onerror = e => { toast(e.error === 'not-allowed' ? 'Permití el micrófono o usá el del teclado' : 'No se pudo dictar: ' + e.error); };
  rec.onend = () => { rec = null; btn.classList.remove('rec'); if ($('#f-dicta')?.value.trim()) interpretar(); };
  btn.classList.add('rec'); rec.start();
}
async function interpretar() {
  leerForm();
  const txt = (S.f.dicta || '').trim(); if (!txt) { toast('Escribí o dictá algo primero'); return; }
  const out = $('#f-ia'); out.innerHTML = '<span class="spin" style="width:16px;height:16px;border-width:3px;vertical-align:-3px"></span> Interpretando…';
  try {
    const r = await api('iaInterpretar', txt, ctxIA());
    const ms = (r.movs || []).filter(m => m.monto > 0).map(validarIA);
    if (!ms.length) { out.textContent = r.duda || 'No encontré un monto. Probá de nuevo.'; return; }
    if (ms.length === 1) {
      const m = ms[0];
      Object.assign(S.f, deIA(m));
      formRender();
      $('#f-ia').textContent = r.duda ? '⚠ ' + r.duda : m.categoria ? 'Listo: revisá y guardá.' : 'Elegí la categoría y guardá.';
    } else { S.f.multi = ms; formRender(); }
  } catch (e) { out.textContent = 'Error: ' + e.message; }
}

/* ───────── Vista: Resúmenes (importar, varios archivos) ───────── */
const AUTO = 'Detectar automáticamente';
const NO_IMPORTA = { pago: 'Pago de la tarjeta: no se importa', ajuste: 'Movimiento interno: no se importa' };
const importable = x => !NO_IMPORTA[x.clase];
/** Métodos y categorías con un papel especial. Se guardan en Config.roles y se actualizan al renombrar. */
const ROLES_DEF = NUCLEO.ROLES_DEF; // nucleo.js: los mismos nombres que usa el servidor
/** Si un método con papel especial ya no existe con ese nombre (se renombró antes de que existieran los roles), se busca el parecido. */
const PARECIDO = { tarjeta: /cr[eé]dito/i, transferencia: /banc/i, billetera: /mercado|\bmp\b/i, efectivo: /efectivo/i };
function roles() {
  const r = Object.assign({}, ROLES_DEF, cfg().roles), met = cfg().metodos || [];
  for (const k in PARECIDO) if (!met.includes(r[k])) r[k] = met.find(m => PARECIDO[k].test(m)) || r[k];
  return r;
}
const rol = k => roles()[k];
/** Al renombrar métodos o categorías, los roles que usaban el nombre viejo pasan al nuevo. */
async function renombrarRoles(ren) {
  const r = roles(); let ch = false;
  for (const x of ren) for (const k in r) if (r[k] === x.o) { r[k] = x.v; ch = true; }
  if (ch) { cfg().roles = r; store.set('data', S.d); await api('saveConfig', 'roles', r).catch(e => toast('No se pudieron guardar los roles: ' + e.message)); }
}
const mesSig = () => Object.assign({ desde: 25, comercios: [] }, cfg().mesSiguiente);
const palabras = t => normTxt(t).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
/** ¿La descripción menciona alguno de los comercios? (todas las palabras de la clave, como palabras enteras) */
const deComercio = (desc, comercios) => { const w = palabras(desc); return comercios.some(c => { const k = palabras(c); return k.length && k.every(p => w.includes(p)); }); };
/** Sueldos y débitos de fin de mes que cuentan para el mes siguiente. */
const correMesSiguiente = (tipo, sub, desc, cuota, fecha) => { const ms = mesSig(); return !cuota && Number(fecha.slice(8, 10)) >= ms.desde && ((tipo === 'ingreso' && sub === rol('subSueldo')) || (tipo === 'gasto' && deComercio(desc, ms.comercios))); };
const ddmm = f => f.slice(8, 10) + '/' + f.slice(5, 7);
const usd2 = n => OCULTO ? 'US$ ' + TAPA : (n < 0 ? '−' : '') + 'US$ ' + Math.abs(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Control del resumen, en cada moneda por separado: saldo anterior + cargos − créditos = total a pagar. */
function controlResumen(g) {
  const r = g.meta;
  if (r.saldoAnteriorARS === undefined && r.saldoAnteriorUSD === undefined) return null;
  if (!(r.totalARS || r.totalUSD || r.saldoAnteriorARS || r.saldoAnteriorUSD)) return null;
  const s = { ARS: Number(r.saldoAnteriorARS) || 0, USD: Number(r.saldoAnteriorUSD) || 0 };
  for (const x of g.items) s[x.moneda === 'USD' ? 'USD' : 'ARS'] += (x.sentido === 'credito' ? -1 : 1) * x.monto;
  const dARS = s.ARS - (Number(r.totalARS) || 0), dUSD = s.USD - (Number(r.totalUSD) || 0);
  const ok = Math.abs(dARS) < 2 && Math.abs(dUSD) < 0.05;
  const txt = [Math.abs(dARS) >= 2 ? (dARS < 0 ? 'faltan $ ' : 'sobran $ ') + corto(Math.abs(dARS)) : '', Math.abs(dUSD) >= 0.05 ? (dUSD < 0 ? 'faltan ' : 'sobran ') + usd2(Math.abs(dUSD)) : ''].filter(Boolean).join(' · ');
  return { ok, txt };
}
function fuentes() { return cfg().tarjetas.concat(['Mercado Pago (extracto)', 'Cuenta bancaria (extracto)']); }
function vImportar() {
  const I = S.imp;
  let h = '';
  if (!I || I.estado !== 'revisar') {
    const t = I?.tarjeta ?? AUTO;
    const arch = I?.archivos || [];
    h += `<div class="grid2"><div class="card"><h2>Cargar resúmenes</h2>
      <p class="mut" style="margin-top:-4px">Pueden elegir varios a la vez: PDF de las tarjetas, fotos o capturas, o el extracto de Mercado Pago. Claude los lee uno por uno y después revisan todo junto.</p>
      <label class="f">¿De qué son?</label><div class="chips">${[AUTO].concat(fuentes()).map(x => `<button class="chip ${x === t ? 'on' : ''}" data-act="imp-tj" data-v="${esc(x)}">${esc(x === AUTO ? '✦ ' + x : x)}</button>`).join('')}</div>
      <label class="drop" id="drop" style="display:block;margin-top:16px"><input type="file" id="imp-file" multiple accept="application/pdf,image/*,.csv,.txt" class="hide" data-on="imp-file">
        <b>${arch.length ? arch.length + (arch.length === 1 ? ' archivo' : ' archivos') : 'Elegir archivos'}</b><span class="mut small">${arch.length ? esc(arch.map(f => f.name).join(' · ')) + ' — tocá para cambiar' : 'PDF, foto, CSV o TXT · podés elegir varios'}</span></label>
      <label class="f" for="imp-txt">…o pegá el texto</label><textarea id="imp-txt" placeholder="Copiar y pegar desde el home banking también sirve">${esc(I?.texto || '')}</textarea>
      <div class="row"><div><label class="f" for="imp-usd">Dólar para consumos en USD</label><input id="imp-usd" type="text" inputmode="decimal" placeholder="MEP del cierre" value="${esc(montoTxt(I?.usd || 0))}"><div class="small mut">Vacío = MEP del día del cierre. Si ya compraron los dólares, pongan lo que pagaron.</div></div>
      <div><label class="f" for="imp-ym">Cuotas anteriores van al mes</label><input id="imp-ym" type="month" value="${esc(I?.ymCuotas || '')}"><div class="small mut">Vacío = mes del cierre de cada resumen</div></div></div>
      <button class="btn full" style="margin-top:16px" data-act="imp-leer" ${S.d.iaLista && I?.estado !== 'leyendo' ? '' : 'disabled'}>${I?.estado === 'leyendo' ? `<span class="spin" style="width:16px;height:16px;border-width:2px"></span> Leyendo ${I.prog.i} de ${I.prog.n}… <span id="imp-seg"></span>` : 'Leer con Claude'}</button>
      ${I?.estado === 'leyendo' ? `<p class="small mut">${esc(I.prog.nombre)} · cada resumen puede tardar hasta un minuto.</p>` : ''}
      ${I?.estado === 'error' ? `<p class="ko">${esc(I.error)}</p>` : ''}
      ${S.d.iaLista ? '' : '<p class="small mut">Falta la clave de la API de Claude en el script.</p>'}
      </div>
      <div class="card"><h2>Cómo conviene usarlo</h2><ol class="mut" style="padding-left:18px;margin:0;line-height:1.7">
      <li>Cuando llegan los resúmenes del mes, elíjanlos todos juntos. Con tarjeta ya no hace falta cargar compra por compra.</li>
      <li>La app reconoce de qué tarjeta es cada uno; si se equivoca, lo cambian en la revisión.</li>
      <li>Los renglones que ya estaban cargados (iguales o desglosados) quedan sin tildar.</li>
      <li>Cuando estén todos, cierren el mes en la pestaña Mes.</li></ol>
      <p class="small mut">Lo que corrijan (categoría o subcategoría) se aprende: la próxima vez el mismo comercio va solo a esa categoría, aunque Claude diga otra. Los que todavía no tienen regla aparecen como “comercio nuevo”.</p></div></div>`;
  } else {
    const todos = I.grupos.flatMap(g => g.items);
    const sel = todos.filter(x => x.ok && importable(x));
    const sum = sel.reduce((a, x) => a + (x.tipo === COBRAR.tipo ? 0 : (x.tipo === 'ingreso' || x.clase === 'reintegro' ? -1 : 1) * x.ars), 0);
    const nDup = todos.filter(x => REP_YA.test(x.flag || '')).length, nOtra = todos.filter(x => REP_PREG.test(x.flag || '')).length, nFecha = todos.filter(x => x.aviso).length, nConf = todos.filter(x => x.confirma && x.ok).length;
    h += `<div class="card"><h2>Revisión<small>${I.grupos.length} ${I.grupos.length === 1 ? 'resumen' : 'resúmenes'} · ${todos.length} renglones</small></h2>
      ${I.errores?.length ? `<div class="alert"><div><b>No se pudieron leer:</b> ${esc(I.errores.join(' · '))}. Prueben de nuevo con esos solos o con una foto.</div></div>` : ''}
      ${nDup ? `<div class="alert info"><div><b>${nDup} renglones ya estaban cargados</b> (iguales o desglosados en varios movimientos). Quedan sin tildar para no contarlos dos veces; revisalos igual.</div></div>` : ''}
      ${nOtra ? `<div class="alert"><div><b>${nOtra === 1 ? 'Un renglón coincide' : nOtra + ' renglones coinciden'} con otro movimiento</b> (mismo monto y fecha, de otra persona, otra tarjeta u otro medio de pago). ${nOtra === 1 ? 'Queda tildado' : 'Quedan tildados'}: destildalo solo si es el mismo gasto.</div></div>` : ''}
      ${nConf ? `<div class="alert info"><div><b>${nConf === 1 ? 'Un renglón confirma una compra' : nConf + ' renglones confirman compras'} que ya estaba${nConf === 1 ? '' : 'n'} por el aviso del mail.</b> Al guardar, ${nConf === 1 ? 'esa compra pasa' : 'esas compras pasan'} a ser del resumen, con su fecha y su importe; la categoría, la nota y el desglose se conservan. No quedan dos.</div></div>` : ''}
      ${nFecha ? `<div class="alert"><div><b>${nFecha === 1 ? 'Un renglón tiene' : nFecha + ' renglones tienen'} la fecha fuera del período del resumen.</b> Mirá la marca de cada uno: si se pudo, se corrigió el año.</div></div>` : ''}
      ${impComprasUsd(I).map(impCompraHtml).join('')}
      <div class="chk"><input type="checkbox" id="imp-fut" data-on="imp-fut" ${I.futuras ? 'checked' : ''}><label for="imp-fut">Crear las cuotas futuras de las compras en cuotas<span class="hint">Se proyectan el 1° de cada mes; si después vienen en el resumen se detectan como ya cargadas</span></label></div></div>`;
    if (esPC()) { $('#v-importar').innerHTML = impBandejaPC(I, todos, sel, sum, h); impPersistir(); return; }
    I.grupos.forEach((g, gi) => { h += impGrupoCard(g, gi); });
    h += `<div class="row" style="margin-top:16px"><button class="btn" data-act="imp-guardar" ${I.guardando ? 'disabled' : ''}>${I.guardando ? 'Guardando…' : `Guardar ${sel.length} movimientos · ${ars(sum)}`}</button><button class="btn sec" data-act="imp-cancelar" ${I.guardando ? 'disabled' : ''}>Descartar</button></div>`;
  }
  $('#v-importar').innerHTML = h;
  impPersistir();
}
/** Marcas de un renglón: repetido o pregunta, fecha corregida o para revisar, regla aplicada o comercio nuevo. */
function impTags(x) {
  const t = (cls, txt) => `<span class="tag ${cls}" style="margin-left:0;margin-right:4px;white-space:normal">${esc(txt)}</span>`;
  return (x.flag ? t(esMarcaRep(x.flag) ? 'w' : 'g', x.flag) : '') + (x.aviso ? t('w', x.aviso) : '') +
    (x.deClaude ? t('g', 'regla «' + x.regla + '» (Claude decía ' + x.deClaude + ')') : '') + (x.nuevo && !REP_YA.test(x.flag || '') && !x.confirma ? t('g', 'comercio nuevo') : '');
}
/** Un resumen en la revisión: tarjeta, control y renglones. ver: qué renglones mostrar (bandeja de la compu); filtro: sus botones. */
function impGrupoCard(g, gi, ver, filtro) {
  const consumos = g.items.filter(x => importable(x) && x.tipo === 'gasto').reduce((a, x) => a + (x.clase === 'reintegro' ? -1 : 1) * x.ars, 0);
  const hayUSD = g.items.some(x => x.moneda === 'USD' && importable(x));
  const ctl = controlResumen(g), acl = String((g.meta.control && g.meta.control.aclaracion) || '').trim();
  const totTxt = ctl ? (g.meta.totalARS < 0 ? '−' : '') + corto(Math.abs(g.meta.totalARS || 0)) + (g.meta.totalUSD ? ' · ' + usd2(g.meta.totalUSD) : '') : '';
  return `<div class="card imp-g"><h2 style="flex-wrap:wrap">${esc(g.nombre)}<small>${g.meta.cierre ? 'cierre ' + esc(g.meta.cierre) : ''}</small></h2>
    <div class="row" style="margin:-4px 0 10px"><select data-on="imp-gtj" data-g="${gi}" aria-label="Tarjeta">${fuentes().map(x => `<option ${x === g.tarjeta ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
      ${cfg().tarjetas.includes(g.tarjeta) ? '' : `<select data-on="imp-gq" data-g="${gi}" aria-label="¿De quién es?">${cfg().personas.map(p => `<option value="${esc(p)}" ${p === g.quien ? 'selected' : ''}>De ${esc(p)}</option>`).join('')}</select>`}</div>
    ${g.yaCargado ? `<div class="alert" style="margin:0 0 10px"><div><b>Este resumen ya se cargó${g.yaCargado.cargado ? ' el ' + esc(ddmm(g.yaCargado.cargado)) : ''}</b>${g.yaCargado.quien ? ' (' + esc(g.yaCargado.quien) + ')' : ''}${g.yaCargado.tarjeta && g.yaCargado.tarjeta !== g.tarjeta ? ' con ' + esc(g.yaCargado.tarjeta) : ''}: mismo cierre y mismo total. Lo que ya está queda sin tildar; si lo subiste de nuevo por error, descartalo.</div></div>` : ''}
    ${g.meta.tjDudosa ? `<div class="alert" style="margin:0 0 10px"><div><b>Revisá la tarjeta.</b> No se pudo saber con seguridad de cuál es${g.meta.titular ? ' (titular: ' + esc(g.meta.titular) + ')' : ''}: elegila arriba.</div></div>` : ''}
    ${hayUSD ? `<div class="row" style="margin:0 0 10px"><label class="small mut" for="usd-${gi}" style="flex:none">Dólar para lo que está en US$</label><input id="usd-${gi}" type="text" inputmode="decimal" data-on="imp-gusd" data-g="${gi}" value="${esc(montoTxt(g.usd))}" style="max-width:140px;flex:none"><span class="small mut">${esc(g.usdFuente || '')}</span></div>` : ''}
    <div class="stat"><div><b>${g.items.length}</b><span>renglones</span></div><div><b class="num">${corto(consumos)}</b><span>consumos e impuestos</span></div>
    ${ctl ? `<div><b class="num">${totTxt}</b><span>total a pagar</span></div><div><b class="${ctl.ok ? 'ok' : 'ko'}">${ctl.ok ? '✓ cierra' : esc(ctl.txt)}</b><span>${ctl.ok ? 'control del resumen' : 'no cierra: revisar'}</span></div>` : ''}</div>
    ${acl ? `<div class="alert ${ctl && !ctl.ok ? '' : 'info'}" style="margin:0 0 12px"><div>${esc(acl)}</div></div>` : ctl && !ctl.ok ? '<div class="alert" style="margin:0 0 12px"><div>Lo leído no coincide con el total a pagar. Compará con el PDF: puede faltar o sobrar un renglón.</div></div>' : ''}
    ${filtro ? filtro : ''}<div>${g.items.map((x, i) => !ver || ver(x) ? `<div class="it ${x.ok ? '' : 'off'}"><input type="checkbox" data-on="imp-ok" data-g="${gi}" data-i="${i}" ${x.ok ? 'checked' : ''} aria-label="Incluir">
      <div><b>${esc(x.descripcion)}</b><div class="small mut">${esc(ddmm(x.fechaReal || x.fecha))}${x.fechaReal && !x.cobrado ? ' · cuenta en ' + esc(ymNom(x.fecha.slice(0, 7))) : ''}${x.cuota ? ' · cuota ' + esc(x.cuota) : ''}${x.clase === 'impuesto' ? ' · impuesto' : ''}${x.clase === 'percepcion' ? ' · percepción' : ''}${x.cobrado ? ' · ' + (x.tipo === 'ingreso' ? 'cobrado' : 'debitado') + ' el ' + ddmm(x.cobrado) + ', cuenta para el mes siguiente' : ''}</div>${impTags(x)}</div>
      <div class="r num"><b>${x.tipo === 'ingreso' || x.cobroDe ? '+' : x.sentido === 'credito' ? '−' : ''}${ars(x.ars)}</b>${x.moneda === 'USD' ? `<div class="small mut">${usd(x.monto)}</div>` : ''}</div>
      ${NO_IMPORTA[x.clase] ? `<div class="sel mut small">${NO_IMPORTA[x.clase]}</div>` : x.tipo === COBRAR.tipo ? impCobrarHtml(x, gi, i) : `<div class="sel"><select data-on="imp-cat" data-g="${gi}" data-i="${i}" aria-label="Categoría">${(x.tipo === 'ingreso' ? cfg().ingresos : cfg().gastos.filter(c => c.grupo !== 'otro')).map(c => `<option ${c.n === x.categoria ? 'selected' : ''}>${esc(c.n)}</option>`).join('')}</select>
    <select data-on="imp-sub" data-g="${gi}" data-i="${i}" aria-label="Subcategoría">${subsDe(x.tipo, x.categoria).map(s => `<option ${s === x.subcategoria ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>`}</div>` : '').join('')}</div></div>`;
}
/* Resúmenes en la computadora, como bandeja (Linear): los archivos a la izquierda y los renglones del elegido a la derecha,
   con el botón de guardar siempre a la vista arriba. */
const impMirar = x => !!x.flag || !!x.aviso || (!!x.nuevo && x.ok) || (!x.ok && importable(x));
function impBandejaPC(I, todos, sel, sum, cab) {
  const n = I.grupos.length; if (!(S.impSel >= 0 && S.impSel < n)) S.impSel = 0;
  const gi = S.impSel, g = I.grupos[gi], F = S.impFil === 'mirar' ? 'mirar' : 'todos';
  const lista = I.grupos.map((g, i) => {
    const ctl = controlResumen(g), nOk = g.items.filter(x => x.ok && importable(x)).length, nM = g.items.filter(impMirar).length;
    const est = g.yaCargado ? ['w', 'ya cargado'] : g.meta.tjDudosa ? ['w', 'revisar la tarjeta'] : ctl ? (ctl.ok ? ['ok', 'cierra'] : ['x', 'no cierra']) : ['', 'sin control'];
    const cons = g.items.filter(x => importable(x) && x.tipo === 'gasto' && x.ok).reduce((a, x) => a + (x.clase === 'reintegro' ? -1 : 1) * x.ars, 0);
    return `<div class="bj-it${i === gi ? ' sel' : ''}" data-act="imp-sel" data-i="${i}" role="button" tabindex="0"><div class="bj-n"><b>${esc(g.nombre)}</b><span class="num">${corto(cons)}</span></div><div class="small" style="margin-top:2px">${esc(g.tarjeta)}${nM ? ` · <span style="color:var(--warn)">${nM} para mirar</span>` : ''}</div>
      <div class="bj-d small mut"><span>${g.meta.cierre ? 'cierre ' + esc(ddmm(g.meta.cierre)) + ' · ' : ''}${nOk} de ${g.items.length} tildados</span><span class="est-p ${est[0]}">${est[1]}</span></div></div>`;
  }).join('');
  const nM = g.items.filter(impMirar).length;
  const filtro = `<div class="chips bj-f"><button class="chip ${F === 'todos' ? 'on' : ''}" data-act="imp-fil" data-v="todos">Todos <span class="mut">${g.items.length}</span></button><button class="chip ${F === 'mirar' ? 'on' : ''}" data-act="imp-fil" data-v="mirar">Para mirar <span class="mut">${nM}</span></button></div>`;
  const ver = F === 'mirar' ? impMirar : null;
  const cuerpo = F === 'mirar' && !nM ? impGrupoCard(g, gi, () => false, filtro).replace(/<div><\/div><\/div>$/, '<div class="empty small">Nada para mirar en este resumen: no hay renglones ya cargados ni destildados.</div></div>') : impGrupoCard(g, gi, ver, filtro);
  const fut = /<div class="chk"><input type="checkbox" id="imp-fut"[\s\S]*?<\/label><\/div>/.exec(cab), alertas = cab.replace(/^[\s\S]*?<\/h2>/, '').replace(/<div class="chk">[\s\S]*$/, '');
  return `<div class="card bj-top"><div><b>Revisión</b><span class="mut">${n} ${n === 1 ? 'resumen' : 'resúmenes'} · ${todos.length} renglones · ${sel.length} para guardar</span></div>
    <div class="row"><button class="btn" data-act="imp-guardar" ${I.guardando ? 'disabled' : ''}>${I.guardando ? 'Guardando…' : `Guardar ${sel.length} movimientos · ${ars(sum)}`}</button><button class="btn sec" data-act="imp-cancelar" ${I.guardando ? 'disabled' : ''}>Descartar</button></div></div>
    ${alertas.trim() ? `<div class="bj-al">${alertas}</div>` : ''}
    <div class="bandeja"><aside class="bj-l"><div class="card tabla"><div class="bj-h">Archivos<span style="float:right;text-transform:none;letter-spacing:0;font-weight:400">↑ ↓ para pasar</span></div>${lista}${fut ? `<div class="bj-fut">${fut[0]}</div>` : ''}</div></aside><section class="bj-r">${cuerpo}</section></div>`;
}
/** La revisión en curso queda guardada en el celular: si Android cierra la app, se recupera al volver. */
function impPersistir() { const I = S.imp; store.set('imp', I && I.estado === 'revisar' ? Object.assign({}, I, { archivos: null }) : null); }
function tjPersona(t) { const p = cfg().personas.find(p => t.includes(p)); return p || S.conf?.persona || cfg().personas[0]; }
/** Extractos y Mercado Pago: el titular del documento, o lo que se eligió la última vez para ese emisor y titular, o quien usa el celular. */
const claveDoc = meta => normTxt((meta.emisor || '') + '|' + (meta.titular || '')).trim();
function quienDeDoc(meta, fuente) {
  const p = personaEnTexto(meta.titular || '');
  if (p) return p;
  const rec = store.get('quienDoc', {})[claveDoc(meta)];
  return cfg().personas.includes(rec) ? rec : tjPersona(fuente);
}
function leerArchivo(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    if (/pdf|image/.test(file.type)) { r.onload = () => res({ b64: String(r.result).split(',')[1], mime: file.type, name: file.name }); r.readAsDataURL(file); }
    else { r.onload = () => res({ texto: String(r.result), name: file.name }); r.readAsText(file); }
    r.onerror = () => rej(new Error('No se pudo leer el archivo'));
  });
}
/** Persona cuyo nombre aparece en el texto. Sirve también con apodos: "Soli" reconoce a "Solange" (mismas 3 primeras letras). */
function personaEnTexto(txt) {
  const w = palabras(txt);
  return cfg().personas.find(p => { const n = normTxt(p); return w.some(x => x === n || (n.length >= 3 && x.length >= 3 && x.slice(0, 3) === n.slice(0, 3))); }) || '';
}
/**
 * Tarjeta del resumen: primero por los últimos 4 números, después por la que se eligió la última vez para ese emisor y
 * titular, y si no, por banco, marca y titular. Si dos tarjetas empatan, se marca como dudosa para que la revisen.
 */
const MP_EXTRACTO = 'Mercado Pago (extracto)';
function adivinarTarjeta(meta, nombre) {
  meta.tjDudosa = false;
  if (meta.tipoDocumento === 'cuenta') return 'Cuenta bancaria (extracto)';
  if (meta.tipoDocumento === 'mercadopago') return MP_EXTRACTO;
  const fin = String(meta.tarjetaFinal || '').replace(/\D/g, '').slice(-4);
  if (fin.length === 4) { const t = cfg().tarjetas.find(t => t.replace(/\D/g, ' ').split(/\s+/).includes(fin)); if (t) return t; }
  const rec = store.get('tjDoc', {})[claveDoc(meta)];
  if (cfg().tarjetas.includes(rec)) return rec;
  const txt = normTxt([meta.emisor, meta.titular, nombre].join(' ')), per = normTxt(personaEnTexto([meta.titular, nombre].join(' ')));
  let best = '', score = 0, empate = false;
  for (const t of cfg().tarjetas) {
    const [tj, p] = t.split('·').map(x => normTxt(x).trim());
    let sc = 0;
    for (const w of tj.split(/\s+/).filter(w => w.length > 1 && !/^\d+$/.test(w))) if (txt.includes(w)) sc += 2;
    if (p && p === per) sc += 3;
    if (sc > score) { score = sc; best = t; empate = false; } else if (sc && sc === score) empate = true;
  }
  if (score >= 3) { meta.tjDudosa = empate; return best; }
  if (/mercado ?pago/.test(txt) && !/visa|master/.test(txt)) return MP_EXTRACTO;
  meta.tjDudosa = true;
  return best || fuentes()[0];
}
/**
 * Renglones de la cuenta de Mercado Pago (no de la tarjeta). Si el extracto de la cuenta se lee junto con el resumen de la
 * tarjeta de MP, o queda asignado a esa tarjeta, estos van igual con el método de la billetera y como extracto de MP.
 */
const MOV_CUENTA_MP = /^(rendimientos?|transferencia (recibida|enviada)|ingreso de dinero|dinero (recibido|retirado|ingresado|disponible)|retiro de dinero|recarga|pago de servicios? con dinero|liberacion de dinero)/;
const esMovCuentaMP = x => MOV_CUENTA_MP.test(normTxt(x.descripcion).trim()) || x.clase === 'ingreso';
/**
 * Clave del comercio para las reglas aprendidas, sin el procesador de pago (MERPAGO*, DLO*, PAYU*, GOOGLE *), sin números
 * y sin la sucursal: k1 es la primera palabra ("EASY QUILMES" y "EASY CENTRO" son "easy"); k2, las dos primeras, para
 * separar lo que empieza igual y va a otra categoría. En las transferencias la clave es el nombre entero.
 * vieja: la clave de antes de la app 1.39.0 (las dos primeras palabras tal cual), para que las reglas guardadas sigan valiendo.
 */
// claveComercio está en nucleo.js: la usan también los cargos que se repiten y el servidor.
/** Las reglas se aplican a consumos, devoluciones e ingresos; los impuestos tienen su categoría y lo demás no se importa. */
const CON_REGLA = { consumo: 1, reintegro: 1, ingreso: 1 };
/** Regla aprendida del comercio: primero las dos palabras, después la primera y por último la clave vieja. */
// La búsqueda está en nucleo.js (reglaComercio): la usa también el servidor con los avisos de consumo del mail.
const reglaDe = (desc, tipo) => reglaComercio(desc, tipo, cfg());
const masAnios = (f, n) => (Number(f.slice(0, 4)) + n) + f.slice(4);
const difDias = (a, b) => (new Date(a) - new Date(b)) / 864e5;
const dma = f => f.split('-').reverse().join('/');
/**
 * Fecha de un renglón contra el cierre del resumen. Si quedó después del cierre (un "31-Dic" leído con el año del cierre de
 * enero) o un año antes de lo esperable, se prueba con un año menos o más: si así cae en los 60 días anteriores al cierre,
 * se corrige y se avisa. Si no, queda como estaba, con el aviso para revisarla.
 */
function fechaDelPeriodo(f, cierre, primera) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || !cierre) return { fecha: f, aviso: '' };
  const enVentana = x => x <= cierre && difDias(cierre, x) <= 60;
  const fuera = f > cierre || (primera && difDias(cierre, f) > 300);
  if (!fuera) return { fecha: f, aviso: '' };
  const otra = [masAnios(f, -1), masAnios(f, 1)].find(enVentana);
  if (otra) return { fecha: otra, aviso: 'fecha corregida: el resumen decía ' + dma(f) + '; el año sale del cierre (' + dma(cierre) + ')' };
  return { fecha: f, aviso: 'fecha fuera del período: revisala (decía ' + dma(f) + ', el resumen cierra el ' + dma(cierre) + ')' };
}
function armarItems(g) {
  const I = S.imp, r = g.meta;
  const ymC = I.ymCuotas || (/^\d{4}-\d{2}/.test(r.cierre || '') ? r.cierre.slice(0, 7) : S.ym);
  g.ymUsado = ymC;
  const esTj = cfg().tarjetas.includes(g.tarjeta);
  if (esTj) g.quien = tjPersona(g.tarjeta); else if (!cfg().personas.includes(g.quien)) g.quien = quienDeDoc(r, g.tarjeta);
  const quien = g.quien;
  // Dólar: el que pusieron para todo el lote, o el MEP del día del cierre (se puede cambiar por resumen).
  if (!(g.usd > 0)) { const f = /^\d{4}-\d{2}-\d{2}$/.test(r.cierre || '') ? r.cierre : hoy(); g.usd = I.usd || mepEn(f); g.usdFuente = I.usd ? '' : 'MEP del ' + ddmm(f); }
  const metodo = esTj ? rol('tarjeta') : /mercado/i.test(g.tarjeta) ? rol('billetera') : rol('transferencia');
  const tjMP = esTj && /mercado ?pago|\bmp\b/.test(normTxt(g.tarjeta));
  const cierre = /^\d{4}-\d{2}-\d{2}$/.test(r.cierre || '') ? r.cierre : '';
  const pendPercep = percepPendientes(g.tarjeta);
  g.items = (r.items || []).filter(x => x && x.monto > 0).map(x => {
    let tipo = x.clase === 'ingreso' ? 'ingreso' : 'gasto', clase = x.clase || 'consumo';
    let ars = Math.round((x.moneda === 'USD' ? x.monto * g.usd : x.monto) * 100) / 100;
    // La percepción RG 5617 y su devolución no son gasto: quedan por cobrar. Manda la descripción, aunque Claude la deje como impuesto.
    let porCob = false, devDe = 0;
    if (clase === 'percepcion' || (esPercepcion(x.descripcion) && (clase === 'impuesto' || clase === 'consumo' || clase === 'reintegro'))) {
      porCob = true; tipo = COBRAR.tipo;
      clase = clase === 'reintegro' || x.sentido === 'credito' || (x.sentido !== 'cargo' && esDevPercepcion(x.descripcion)) ? 'reintegro' : 'percepcion';
      if (clase === 'reintegro') {
        // La devolución puede venir en dólares: vale lo que valía la percepción que cancela.
        const cerca = pendPercep.filter(q => !q.usada && Math.abs(q.monto - ars) <= (x.moneda === 'USD' ? q.monto * 0.1 : 1)).sort((a, b) => Math.abs(a.monto - ars) - Math.abs(b.monto - ars))[0];
        if (cerca) { cerca.usada = true; devDe = cerca.monto; if (x.moneda === 'USD') ars = cerca.monto; }
      }
    }
    const cuota = /^\d+\/\d+$/.test(String(x.cuota || '').replace(/\s/g, '')) ? String(x.cuota).replace(/\s/g, '') : '';
    const k = cuota ? Number(cuota.split('/')[0]) : 1;
    // El año mal leído se corrige con el cierre, o queda marcado para revisar.
    const fp = fechaDelPeriodo(x.fecha, cierre, k === 1);
    // Criterio: mes calendario por fecha de compra (lo devengado). Cada cuota cuenta en su mes: la cuota k de una compra
    // de octubre cuenta en octubre + (k − 1), con la fecha de compra en fechaReal. Sin fecha de compra, el mes del resumen.
    const valida = /^\d{4}-\d{2}-\d{2}$/.test(fp.fecha) && fp.fecha.slice(0, 7) <= ymC;
    let fecha = valida ? fp.fecha : ymC + '-01', real = '';
    if (k > 1) { if (valida) { real = fp.fecha; fecha = ymAdd(fp.fecha.slice(0, 7), k - 1) + '-01'; if (fecha.slice(0, 7) > ymC) fecha = ymC + '-01'; } else fecha = ymC + '-01'; }
    let cat = x.categoria, sub = x.subcategoria;
    // La regla aprendida manda sobre lo que eligió Claude.
    const regla = !porCob && CON_REGLA[clase] ? reglaDe(x.descripcion, tipo) : null;
    if (regla) { cat = regla.cat; sub = regla.sub; }
    if (clase === 'impuesto') { cat = rol('catImpuestos'); sub = rol('subImpuestos'); }
    const lista = tipo === 'ingreso' ? cfg().ingresos : cfg().gastos;
    if (porCob) { cat = COBRAR.cat; sub = COBRAR.percep; }
    else {
      if (!lista.some(c => c.n === cat)) { cat = tipo === 'ingreso' ? rol('catOtrosIngresos') : rol('catImpuestos'); sub = ''; }
      if (!subsDe(tipo, cat).includes(sub)) sub = subsDe(tipo, cat)[0] || '';
    }
    const deClaude = regla && (regla.cat !== x.categoria || regla.sub !== x.subcategoria) && lista.some(c => c.n === x.categoria) ? x.categoria + (x.subcategoria ? ' / ' + x.subcategoria : '') : '';
    const nuevo = !regla && clase === 'consumo' && !!claveComercio(x.descripcion).k1;
    // Sueldos y débitos de fin de mes (Ajustes → Fin de mes) cuentan para el mes siguiente: son la plata o el gasto de ese mes.
    let cobrado = '', quienIt = quien, quienFijo = false;
    if (correMesSiguiente(tipo, sub, x.descripcion, cuota, fecha)) { cobrado = fecha; fecha = ymAdd(fecha.slice(0, 7), 1) + '-01'; }
    if (tipo === 'ingreso' && sub === rol('subSueldo')) {
      // En una misma cuenta pueden entrar los sueldos de los dos: la persona sale del fijo con el monto más parecido.
      const f = S.d.fijos.filter(f => f.tipo === 'ingreso' && f.subcategoria === rol('subSueldo')).sort((a, b) => Math.abs(a.monto - ars) - Math.abs(b.monto - ars))[0];
      if (f && Math.abs(f.monto - ars) <= f.monto * 0.3) { quienIt = f.quien; quienFijo = true; }
    }
    const cuentaMP = tjMP && esMovCuentaMP(x);
    const sentido = x.sentido === 'credito' || x.sentido === 'cargo' ? x.sentido : clase === 'pago' || clase === 'reintegro' ? 'credito' : 'cargo';
    return { fecha, descripcion: x.descripcion || '', monto: x.monto, moneda: x.moneda || 'ARS', ars, cuota, clase, sentido, tipo, categoria: cat, subcategoria: sub, catIA: cat, subIA: sub, regla: regla ? regla.key : '', deClaude, nuevo, aviso: fp.aviso, quien: quienIt, quienFijo, metodo: cuentaMP ? rol('billetera') : metodo, cuentaMP, cobrado, fechaReal: real || cobrado, ok: !NO_IMPORTA[clase], devDe, usdCompra: Number(x.usd) > 0 && x.moneda !== 'USD' ? Number(x.usd) : 0 };
  });
}
/** Tipos de cambio con los que la planilla vieja pasaba a pesos los consumos en dólares. */
const TC_PLANILLA = [1662.9, 2138.5];
/** ¿El movimiento ya cargado tiene el mismo importe que el renglón? En dólares compara los dólares, no los pesos. */
function mismoImporte(m, it) {
  const sg = it.clase === 'reintegro' ? -1 : 1;
  if (it.moneda !== 'USD') return Math.abs(m.monto - sg * it.ars) < 1;
  if (Math.sign(m.monto) !== sg) return false;
  const u = usdDeNota(m.nota);
  if (u != null) return Math.abs(u - it.monto) < 0.015;
  const v = Math.abs(m.monto);
  return [it.ars / it.monto, mepEn(m.fecha), mes(m.fecha.slice(0, 7)).mep, S.d.tc?.tarjeta].concat(TC_PLANILLA).some(r => r > 0 && Math.abs(v - it.monto * r) <= Math.max(1, v * 0.002));
}
/** Marcas del detector: las de "ya cargado" destildan el renglón; las preguntas lo dejan tildado. */
const REP_YA = /^(ya cargado|ya está en esta tanda|el total del mes ya está cargado)/, REP_PREG = /^hay (uno igual|\d+ que suman)/;
const esMarcaRep = f => REP_YA.test(f || '') || REP_PREG.test(f || '');
/** Renglón del resumen que confirma un provisorio de un aviso de consumo (etapa 12): queda tildado y, al guardar, el provisorio pasa a ser del resumen. */
const REP_AVISO = /^confirma (el aviso|los \d+ movimientos del aviso)/;
const cuotaK = c => c ? Number(String(c).split('/')[0]) || 1 : 1;
function detectarRepetidos() {
  const grupos = S.imp.grupos, todos = grupos.flatMap(g => g.items), usados = new Set();
  const dias0 = (a, b) => Math.abs((new Date(a) - new Date(b)) / 864e5);
  // Se compara la fecha real de compra (y también la del mes en que cuenta, para lo cargado antes de que existiera fechaReal).
  const fr = o => o.fechaReal || o.fecha;
  const dias = (m, it) => Math.min(dias0(fr(m), fr(it)), dias0(m.fecha, it.fecha));
  // El origen con que se va a guardar cada renglón: dos tarjetas de la misma persona pueden cobrar lo mismo el mismo día.
  grupos.forEach(g => g.items.forEach(it => { it.origen = 'resumen:' + (it.cuentaMP ? MP_EXTRACTO : g.tarjeta); }));
  const deTarjeta = o => typeof o.origen === 'string' && o.origen.indexOf('resumen:') === 0 && cfg().tarjetas.includes(o.origen.slice(8));
  const otraTarjeta = (m, it) => deTarjeta(m) && deTarjeta(it) && m.origen !== it.origen;
  // Los renglones de los resúmenes anteriores de la misma tanda cuentan como cargados (el mismo archivo dos veces).
  const giDe = new Map(), tanda = [];
  grupos.forEach((g, gi) => g.items.forEach((x, i) => {
    giDe.set(x, gi);
    if (importable(x)) tanda.push({ id: 'tanda:' + gi + ':' + i, gi, archivo: g.nombre, tipo: x.tipo, metodo: x.metodo, quien: x.quien, fecha: x.fecha, fechaReal: x.fechaReal, cuota: x.cuota, origen: x.origen, subcategoria: x.subcategoria,
      monto: (x.clase === 'reintegro' ? -1 : 1) * x.ars, nota: x.descripcion + (x.moneda === 'USD' ? ' (US$ ' + x.monto + ')' : '') });
  }));
  const conTanda = it => S.d.movs.concat(tanda.filter(v => v.gi < giDe.get(it)));
  // Dos cuotas distintas de la misma compra (la 1/6 de octubre y la 2/6 de noviembre) no son el mismo cargo.
  const otraCuota = (m, it) => !!(m.cuota && it.cuota && m.cuota !== it.cuota);
  for (const it of todos) { if (esMarcaRep(it.flag) || REP_AVISO.test(it.flag || '') || /mes cerrado/.test(it.flag || '')) { it.flag = ''; it.ok = importable(it); } delete it.confirma; }
  // Busca de 2 a 4 movimientos que sumen el importe del renglón.
  const sumanLo = (it, cand) => {
    let hallado = null;
    const buscar = (desde, suma, sel) => {
      if (hallado || sel.length > 4) return;
      if (sel.length >= 2 && Math.abs(suma - it.ars) <= 2) { hallado = sel.slice(); return; }
      for (let j = desde; j < cand.length && !hallado; j++) if (suma + cand[j].monto <= it.ars + 2) { sel.push(cand[j]); buscar(j + 1, suma + cand[j].monto, sel); sel.pop(); }
    };
    buscar(0, 0, []);
    return hallado;
  };
  const detalle = L => L.map(m => (m.nota || m.subcategoria) + ' ' + cortoV(m.monto)).join(' + ');
  // 0) Avisos de consumo (etapa 12): un renglón del resumen de una tarjeta igual a un provisorio de un aviso de esa tarjeta (mismo importe
  //    o los mismos dólares, ±4 días, misma cuota) lo confirma; también si la persona lo desglosó en 2 a 4 que suman lo mismo. Queda tildado
  //    y, al guardar, el provisorio pasa a resumen:<tarjeta> con la fecha y el importe del resumen (no quedan dos).
  for (const g of grupos) {
    if (!cfg().tarjetas.includes(g.tarjeta)) continue;
    const ori = 'aviso:' + g.tarjeta;
    if (!S.d.movs.some(m => m.origen === ori)) continue;
    for (const it of g.items) {
      if (!importable(it) || it.cuentaMP || it.tipo !== 'gasto' || it.clase === 'reintegro') continue;
      const mismaCuota = m => (m.cuota || '') === (it.cuota || '') || (cuotaK(m.cuota) === 1 && cuotaK(it.cuota) === 1 && !(m.cuota && it.cuota));
      const igual = S.d.movs.find(m => m.origen === ori && !usados.has(m.id) && dias(m, it) <= 4 && mismaCuota(m) && mismoImporte(m, it));
      if (igual) { usados.add(igual.id); it.confirma = [igual.id]; it.flag = 'confirma el aviso del ' + ddmm(fr(igual)); it.ok = true; continue; }
      if (cuotaK(it.cuota) !== 1 || it.moneda === 'USD') continue;
      // Desglosado: el provisorio (con otro importe) y lo que la persona sumó a mano o desglosó, de la misma persona y medio.
      const cand = S.d.movs.filter(m => !usados.has(m.id) && m.tipo === 'gasto' && m.quien === it.quien && m.metodo === it.metodo && (m.origen === ori || !m.origen || m.origen === 'app')
        && m.monto > 0 && m.monto < it.ars && cuotaK(m.cuota) === 1 && dias(m, it) <= 4).slice(0, 16);
      const hallado = cand.some(m => m.origen === ori) ? sumanLo(it, cand) : null;
      if (hallado && hallado.some(m => m.origen === ori)) {
        hallado.forEach(m => usados.add(m.id)); it.confirma = hallado.map(m => m.id);
        it.flag = 'confirma los ' + hallado.length + ' movimientos del aviso del ' + ddmm(fr(hallado.find(m => m.origen === ori))) + ' (desglosado: ' + detalle(hallado) + ')'; it.ok = true;
      }
    }
  }
  // Una percepción que ya estaba cargada como gasto (antes de la app 1.42.0) también es la misma.
  const mismoTipo = (m, it) => m.tipo === it.tipo || (it.tipo === COBRAR.tipo && m.tipo === 'gasto' && esPercepcion(m.nota));
  // 1) Iguales a un movimiento ya cargado (mismo importe, ±4 días). Primero de la misma persona;
  //    si solo coincide con uno de otra persona (dos gimnasios iguales), queda tildado con un aviso.
  //    Si el otro vino del resumen de otra tarjeta (las comisiones de dos tarjetas del mismo banco), no es repetido: queda tildado con la nota.
  for (const it of todos) {
    if (!importable(it) || it.confirma) continue;
    const cands = conTanda(it).filter(m => !usados.has(m.id) && mismoTipo(m, it) && m.metodo === it.metodo && dias(m, it) <= 4 && !otraCuota(m, it) && mismoImporte(m, it));
    const dup = cands.find(m => m.quien === it.quien && !otraTarjeta(m, it));
    if (dup) { usados.add(dup.id); it.flag = dup.archivo ? 'ya está en esta tanda (' + dup.archivo + ')' : 'ya cargado el ' + ddmm(fr(dup)); it.ok = false; continue; }
    const otraTj = cands.find(m => m.quien === it.quien);
    if (otraTj) it.flag = 'hay uno igual en ' + otraTj.origen.slice(8) + ' el ' + ddmm(fr(otraTj)) + ': son dos cargos, uno por tarjeta';
    else if (cands.length) it.flag = 'hay uno igual de ' + (cands[0].quien || 'otra persona') + ' el ' + ddmm(fr(cands[0])) + ': ¿es el mismo?';
  }
  // 1') Un ingreso que es el cobro de un reintegro ya anotado con "Ya lo cobré" (Mes, Por cobrar).
  for (const it of todos) {
    if (it.flag || it.tipo !== 'ingreso' || !importable(it)) continue;
    const dup = S.d.movs.find(m => !usados.has(m.id) && m.tipo === COBRAR.tipo && m.subcategoria === COBRAR.reint && m.monto < 0 && Math.abs(-m.monto - it.ars) < 1 && dias0(m.fecha, it.fecha) <= 10);
    if (dup) { usados.add(dup.id); it.flag = 'ya cargado el ' + ddmm(dup.fecha) + ' (cobro de un reintegro)'; it.ok = false; }
  }
  // 1a) Cuotas ya cargadas (o proyectadas): misma cuota k/n, mismo importe y persona, en ese mes o uno al lado.
  //     Las cargadas antes de 1.11 usaban el mes del resumen y pueden estar corridas un mes.
  const difMes = (a, b) => Math.abs((Number(a.slice(0, 4)) * 12 + Number(a.slice(5, 7))) - (Number(b.slice(0, 4)) * 12 + Number(b.slice(5, 7))));
  for (const it of todos) {
    if (it.flag || !it.cuota || !importable(it)) continue;
    const dup = S.d.movs.find(m => !usados.has(m.id) && m.cuota === it.cuota && m.tipo === it.tipo && m.quien === it.quien && difMes(m.fecha, it.fecha) <= 1 && mismoImporte(m, it));
    if (dup) { usados.add(dup.id); it.flag = 'ya cargado (cuota ' + it.cuota + ' de ' + ymNom(dup.fecha.slice(0, 7)) + ')'; it.ok = false; }
  }
  // 1b) Ingresos ya cargados en el mismo mes con la misma subcategoría y un monto parecido (±15%)
  for (const it of todos) {
    if (it.flag || it.tipo !== 'ingreso' || !importable(it)) continue;
    const dup = S.d.movs.filter(m => !usados.has(m.id) && m.tipo === 'ingreso' && m.subcategoria === it.subcategoria && m.fecha.slice(0, 7) === it.fecha.slice(0, 7) && Math.abs(m.monto - it.ars) <= it.ars * 0.15)
      .sort((a, b) => Math.abs(a.monto - it.ars) - Math.abs(b.monto - it.ars))[0];
    if (dup) { usados.add(dup.id); it.flag = 'ya cargado el ' + ddmm(dup.fecha) + ' por ' + ars(dup.monto); it.ok = false; }
  }
  // 1c) El total del mes ya cargado: los ingresos nuevos de una subcategoría y persona en un mes que suman (±1%) uno que ya está
  //     (un renglón mensual de rendimientos y después los diarios del extracto).
  const porMes = {};
  for (const it of todos) {
    if (it.flag || it.tipo !== 'ingreso' || !importable(it)) continue;
    const k = it.quien + '\u0001' + it.subcategoria + '\u0001' + it.fecha.slice(0, 7);
    (porMes[k] = porMes[k] || []).push(it);
  }
  for (const k in porMes) {
    const L = porMes[k], x0 = L[0]; if (L.length < 2) continue;
    const suma = L.reduce((a, x) => a + x.ars, 0);
    const dup = S.d.movs.find(m => !usados.has(m.id) && m.tipo === 'ingreso' && m.quien === x0.quien && m.subcategoria === x0.subcategoria && m.fecha.slice(0, 7) === x0.fecha.slice(0, 7) && Math.abs(m.monto - suma) <= suma * 0.01);
    if (dup) { usados.add(dup.id); L.forEach(x => { x.flag = 'el total del mes ya está cargado (' + ddmm(dup.fecha) + ' por ' + ars(dup.monto) + '): estos ' + L.length + ' suman lo mismo'; x.ok = false; }); }
  }
  // 2) Ya cargados desglosados: 2 a 4 filas del mismo día y persona que suman exacto
  for (const it of todos) {
    if (it.flag || !importable(it) || it.tipo === COBRAR.tipo) continue;
    const cand = S.d.movs.filter(m => !usados.has(m.id) && m.tipo === it.tipo && m.metodo === it.metodo && m.quien === it.quien && m.monto < it.ars && dias(m, it) <= 1 && !otraTarjeta(m, it)).slice(0, 16);
    const hallado = sumanLo(it, cand);
    if (hallado) { hallado.forEach(m => usados.add(m.id)); it.flag = 'ya cargado desglosado en ' + hallado.length + ': ' + detalle(hallado); it.ok = false; }
  }
  // 3) Lo mismo con otro medio de pago o de otra persona (mismo importe, ±1 día; o 2 a 4 filas que suman lo mismo):
  //    queda tildado con la pregunta. No se descarta solo: un descarte equivocado es un gasto que no se ve.
  for (const it of todos) {
    if (it.flag || !importable(it) || it.tipo === COBRAR.tipo) continue;
    const k = cuotaK(it.cuota), mismaCuota = m => k === 1 ? cuotaK(m.cuota) === 1 : m.cuota === it.cuota;
    const igual = conTanda(it).find(m => !usados.has(m.id) && m.tipo === it.tipo && dias(m, it) <= 1 && mismaCuota(m) && mismoImporte(m, it));
    if (igual) { usados.add(igual.id); it.flag = 'hay uno igual con ' + (igual.metodo || 'otro medio') + ', de ' + (igual.quien || 'otra persona') + ', el ' + ddmm(fr(igual)) + ': ¿es el mismo?'; continue; }
    if (k !== 1 || it.clase === 'reintegro') continue;
    const cand = S.d.movs.filter(m => !usados.has(m.id) && m.tipo === it.tipo && m.monto > 0 && m.monto < it.ars && cuotaK(m.cuota) === 1 && dias(m, it) <= 1 && !otraTarjeta(m, it)).slice(0, 16);
    const hallado = sumanLo(it, cand);
    if (hallado) {
      hallado.forEach(m => usados.add(m.id));
      const uno = (L, c) => Array.from(new Set(L.map(m => m[c] || '?'))).join(' y ');
      it.flag = 'hay ' + hallado.length + ' que suman lo mismo, de ' + uno(hallado, 'quien') + ' con ' + uno(hallado, 'metodo') + ' (' + detalle(hallado) + '): ¿es el mismo?';
    }
  }
  impCobrosDeReintegros(todos);
  for (const it of todos) if (!it.flag && it.tipo !== COBRAR.tipo && cerrado(it.fecha.slice(0, 7))) it.flag = 'cae en un mes cerrado';
  // Huella del resumen (cierre y total) contra la pestaña Resumenes: el mismo resumen subido de nuevo.
  for (const g of grupos) {
    const m = g.meta, tA = Number(m.totalARS) || 0, tU = Number(m.totalUSD) || 0;
    const r = /^\d{4}-\d{2}-\d{2}$/.test(m.cierre || '') && (tA || tU) ? (S.d.resumenes || []).find(r => r.cierre === m.cierre && Math.abs((Number(r.totalARS) || 0) - tA) < 1 && Math.abs((Number(r.totalUSD) || 0) - tU) < 0.01) : null;
    g.yaCargado = r ? { tarjeta: r.tarjeta || '', cargado: /^\d{4}-\d{2}-\d{2}/.test(String(r.cargado || '')) ? String(r.cargado).slice(0, 10) : '', quien: r.quien || '' } : null;
  }
}
async function impLeer() {
  const I = S.imp || (S.imp = { estado: 'inicio', tarjeta: AUTO });
  I.texto = $('#imp-txt').value; I.usd = parseMonto($('#imp-usd').value) || 0; I.ymCuotas = $('#imp-ym').value || '';
  const fuentesLectura = (I.archivos || []).map(f => ({ file: f, nombre: f.name }));
  if (I.texto.trim()) fuentesLectura.push({ texto: I.texto, nombre: 'Texto pegado' });
  if (!fuentesLectura.length) { toast('Elegí archivos o pegá el texto'); return; }
  const grande = fuentesLectura.find(x => x.file && x.file.size > 15e6); if (grande) { toast(grande.nombre + ' es muy grande (máx. 15 MB)'); return; }
  I.estado = 'leyendo'; I.grupos = []; I.errores = []; I.futuras = true;
  const t0 = Date.now(); const tick = setInterval(() => { const el = $('#imp-seg'); if (el) el.textContent = Math.round((Date.now() - t0) / 1000) + ' s'; }, 1000);
  for (let k = 0; k < fuentesLectura.length; k++) {
    const f = fuentesLectura[k];
    I.prog = { i: k + 1, n: fuentesLectura.length, nombre: f.nombre }; vImportar();
    try {
      const arch = f.file ? await leerArchivo(f.file) : { texto: f.texto };
      const tjSel = I.tarjeta && I.tarjeta !== AUTO ? I.tarjeta : '';
      const meta = await api('iaLeerResumen', arch, Object.assign(ctxIA(), { tarjeta: tjSel }));
      const g = { nombre: f.nombre, meta, tarjeta: tjSel || adivinarTarjeta(meta, f.nombre) };
      armarItems(g); I.grupos.push(g);
    } catch (e) { I.errores.push(f.nombre + ' (' + e.message + ')'); }
  }
  clearInterval(tick);
  if (!I.grupos.length) { I.estado = 'error'; I.error = 'No se pudo leer ningún archivo. ' + I.errores.join(' · '); }
  else { detectarRepetidos(); I.estado = 'revisar'; }
  render();
}
/**
 * Etapa 12: el renglón del resumen x confirma el provisorio (o los movimientos en que se desglosó). Pasan a resumen:<tarjeta> con la fecha
 * del resumen; uno solo, también con su importe y su cuota. La categoría, la nota y lo que haya editado la persona se conservan.
 */
function confirmarAviso(x, g, lista, cuotasFut) {
  const L = x.confirma.map(id => S.d.movs.find(m => m.id === id)).filter(Boolean);
  if (!L.length) return;
  const base = m => ({ origen: 'resumen:' + g.tarjeta, fecha: x.fecha, fechaReal: x.fechaReal || '', revisar: NO_VINO.test(m.revisar || '') ? '' : m.revisar || '' });
  if (L.length === 1) {
    const m = Object.assign({}, L[0], base(L[0]), { monto: x.ars, cuota: x.cuota });
    lista.push(m);
    if (S.imp.futuras && x.cuota) cuotasFut.push({ m, x });
  } else L.forEach(m => lista.push(Object.assign({}, m, base(m))));
}
/** Marca de un provisorio que no vino en el resumen que cubre su fecha; NO_VINO2, después del segundo (la app propone borrarlo; nunca se borra solo). */
const NO_VINO = /^no vino en (el resumen|dos resúmenes)/, NO_VINO2 = /^no vino en dos resúmenes/;
/**
 * Provisorios de las tarjetas de la tanda con fecha hasta el cierre de su resumen que ningún renglón confirma: quedan para revisar con "no vino en el
 * resumen" (una autorización anulada o una compra del día del cierre que entra en el siguiente); con otro resumen más, "no vino en dos resúmenes".
 */
function avisosQueNoVinieron(grupos) {
  const tomados = new Set(grupos.flatMap(g => g.items.flatMap(x => x.confirma || []))), out = [];
  for (const g of grupos) {
    const c = g.meta && /^\d{4}-\d{2}-\d{2}$/.test(g.meta.cierre || '') ? g.meta.cierre : '';
    if (!c || !cfg().tarjetas.includes(g.tarjeta)) continue;
    for (const m of S.d.movs) {
      if (m.origen !== 'aviso:' + g.tarjeta || tomados.has(m.id) || cuotaK(m.cuota) !== 1 || (m.fechaReal || m.fecha) > c) continue;
      const ya = String(m.revisar || ''), ese = ddmm(c);
      if (ya.indexOf(ese) >= 0 || NO_VINO2.test(ya)) continue;
      out.push(Object.assign({}, m, { revisar: /^no vino en el resumen/.test(ya) ? 'no vino en dos resúmenes (el del ' + ya.replace(/^no vino en el resumen del /, '').slice(0, 5) + ' y el del ' + ese + '): si no fue una compra, borralo'
        : 'no vino en el resumen del ' + ese + ': puede ser una autorización anulada o una compra del día del cierre que entra en el siguiente' }));
    }
  }
  return out;
}
async function impGuardar() {
  const I = S.imp; if (!I || I.guardando) return;
  const lista = [], reglas = Object.assign({}, cfg().reglas || {}); let aprendidas = 0;
  const cuotasFut = [];
  for (const g of I.grupos) for (const x of g.items.filter(x => x.ok && importable(x))) {
    if (x.confirma && x.confirma.length) { confirmarAviso(x, g, lista, cuotasFut); continue; }
    const m = { tipo: x.tipo, fecha: x.fecha, categoria: x.categoria, subcategoria: x.subcategoria, metodo: x.metodo, quien: x.quien, para: '', monto: x.clase === 'reintegro' ? -x.ars : x.ars, cuota: x.cuota, nota: x.descripcion + (x.moneda === 'USD' ? ' (US$ ' + x.monto + ')' : '') + (x.devDe && x.moneda === 'USD' ? ' · devuelve la percepción de $' + montoTxt(x.devDe) : '') + (x.cobroDe ? ' · cobro de «' + x.cobroNota + '»' : '') + (x.cobrado ? ' (' + (x.tipo === 'ingreso' ? 'cobrado' : 'debitado') + ' el ' + ddmm(x.cobrado) + ')' : ''), origen: 'resumen:' + (x.cuentaMP ? MP_EXTRACTO : g.tarjeta), revisar: '', fechaReal: x.fechaReal || '' };
    // El id queda fijo en el renglón: si hay que reintentar, se actualiza la misma fila en vez de duplicarla.
    m.id = x.id || (x.id = nuevoId());
    lista.push(m);
    if (I.futuras && x.cuota) cuotasFut.push({ m, x });
    // Lo corregido (categoría o subcategoría) se aprende con la clave del comercio. Si la primera palabra ya tiene otra
    // regla ("uber" → Transporte y esto es "UBER EATS"), se aprende con las dos primeras.
    const cambio = x.categoria !== x.catIA || (x.subIA != null && x.subcategoria !== x.subIA);
    if (cambio && x.tipo !== COBRAR.tipo && CON_REGLA[x.clase || 'consumo']) {
      const k = claveComercio(x.descripcion), v = [x.categoria, x.subcategoria];
      let key = k.k2 && x.regla === k.k2 ? k.k2 : k.k1;
      if (key === k.k1 && k.k2 && reglas[k.k1] && JSON.stringify(reglas[k.k1]) !== JSON.stringify(v)) key = k.k2;
      if (key) { reglas[key] = v; aprendidas++; }
    }
  }
  // Cuotas futuras: después de todos los renglones, para no duplicar una cuota que ya viene en otro resumen del mismo lote.
  const yaEsta = (ym, cuota, monto) => S.d.movs.concat(lista).some(o => o.fecha.startsWith(ym) && Math.abs(o.monto - monto) < 1 && o.cuota === cuota);
  for (const { m, x } of cuotasFut) {
    const [k, n] = m.cuota.split('/').map(Number);
    x.idf = x.idf || {};
    for (let c = k + 1; c <= n; c++) {
      const ym = ymAdd(m.fecha.slice(0, 7), c - k);
      // Las proyectadas de un aviso confirmado ya existen (id del aviso + "-k"): quedan, con el importe de la cuota del resumen.
      const pa = x.confirma ? S.d.movs.find(o => o.id === x.confirma[0] + '-' + c) : null;
      if (pa) { if (Math.abs(pa.monto - m.monto) >= 0.01) lista.push(Object.assign({}, pa, { monto: m.monto })); continue; }
      if (!yaEsta(ym, c + '/' + n, m.monto)) lista.push(Object.assign({}, m, { id: x.idf[c] || (x.idf[c] = nuevoId()), fecha: ym + '-01', cuota: c + '/' + n, origen: 'cuotas' }));
    }
  }
  // La compra de dólares del extracto, si se tildó: los consumos en dólares de ese resumen pasan al dólar de la compra.
  for (const c of impComprasUsd(I)) if (I.grupos[c.gi].items[c.i].revaluar) Array.prototype.push.apply(lista, revaluados(c.rev, MARCA_USD + ' del ' + ddmm(c.fecha)));
  if (!lista.length) { toast('No hay nada seleccionado'); return; }
  Array.prototype.push.apply(lista, avisosQueNoVinieron(I.grupos));
  const grupos = I.grupos;
  I.guardando = true; render();
  const ok = await guardarMovs(lista, lista.length + ' movimientos guardados');
  I.guardando = false;
  // Si el servidor no lo guardó, la revisión queda como estaba para reintentar: sin reglas ni lista de cierre.
  if (!ok) { render(); impPersistir(); setTimeout(() => toast('No se guardó nada. La revisión sigue acá: probá de nuevo.'), 2700); return; }
  S.imp = null; impPersistir(); render();
  if (aprendidas) { const poner = {}; for (const k in reglas) if (JSON.stringify(reglas[k]) !== JSON.stringify((cfg().reglas || {})[k])) poner[k] = reglas[k]; await encolar('aprenderReglas', [{ poner }]); }
  // Totales de los resúmenes de tarjeta: sirven para sugerir el saldo a pagar de cada tarjeta en el balance.
  const res = grupos.filter(g => cfg().tarjetas.includes(g.tarjeta) && /^\d{4}-\d{2}-\d{2}$/.test(g.meta.cierre || '') && (g.meta.totalARS || g.meta.totalUSD))
    .map(g => ({ tarjeta: g.tarjeta, cierre: g.meta.cierre, vencimiento: /^\d{4}-\d{2}-\d{2}$/.test(g.meta.vencimiento || '') ? g.meta.vencimiento : '', totalARS: Number(g.meta.totalARS) || 0, totalUSD: Number(g.meta.totalUSD) || 0,
      proxCierre: /^\d{4}-\d{2}-\d{2}$/.test(g.meta.proximoCierre || '') ? g.meta.proximoCierre : '', proxVencimiento: /^\d{4}-\d{2}-\d{2}$/.test(g.meta.proximoVencimiento || '') ? g.meta.proximoVencimiento : '' }));
  if (res.length) await encolar('saveResumenes', [res]);
  // Lista de cierre: con mes calendario, una tarjeta completa el mes anterior al de su cierre (el resumen que cierra el
  // 26/12 trae lo que faltaba de noviembre). Si cierra el último día del mes, ya completa ese mismo mes.
  const porMes = {};
  for (const g of grupos) {
    const esTj = cfg().tarjetas.includes(g.tarjeta), k = esTj ? 'tj:' + g.tarjeta : /mercado/i.test(g.tarjeta) ? 'mp' : '';
    if (!k) continue;
    const c = g.meta.cierre || '', fin = /^\d{4}-\d{2}-\d{2}$/.test(c) && new Date(c + 'T12:00:00').getMonth() !== new Date(new Date(c + 'T12:00:00').getTime() + 864e5).getMonth();
    const ym = esTj && !fin ? ymAdd(g.ymUsado, -1) : g.ymUsado;
    (porMes[ym] = porMes[ym] || []).push(k);
    if (esTj && g.items.some(x => x.cuentaMP && x.ok)) (porMes[g.ymUsado] = porMes[g.ymUsado] || []).push('mp');
  }
  for (const ym in porMes) { const M = Object.assign({ checklist: {} }, mes(ym)); M.checklist = Object.assign({}, M.checklist); porMes[ym].forEach(k => M.checklist[k] = true); await guardarMes(ym, M); }
}

/* ───────── Vista: Año ───────── */
/* ───────── Escenarios (Etapa 3): sin horas extras y salto del dólar ───────── */
// Simulación sobre el promedio de los últimos tres meses cerrados (o el presupuesto del año). Mide; no pronostica.
const ESC_DEF = { he: 100, dolar: 0, traslado: 50, sueldos: 0, gastos: 'real' };
const ESC_PRE = [['Hoy', { he: 100, dolar: 0, sueldos: 0 }], ['Sin horas extras', { he: 0, dolar: 0, sueldos: 0 }], ['Dólar +30%', { he: 100, dolar: 30, sueldos: 0 }], ['Los dos', { he: 0, dolar: 30, sueldos: 0 }]];
const escP = () => S.esc || (S.esc = Object.assign({}, ESC_DEF, store.get('esc', {})));
/** Los consumos en dólares de las tarjetas llevan "(US$ …)" en la nota desde la importación del resumen. */
const enDolares = m => /\(US\$ [\d.,]+\)/.test(m.nota || '');
const GRUPOS_ESC = ['esencial', 'discrecional', 'otro'];
/**
 * Base de los escenarios: ingresos y gastos por mes (promedio de los últimos tres meses cerrados y no excluidos), el gasto
 * del presupuesto del año (este o el próximo) y, del último balance, el patrimonio financiero, la parte en dólares o que
 * sigue al dólar (renglones en US$, tarjetas en US$, lo que cotiza en dólares en las cuentas de inversión y los cedears) y el
 * fondo de emergencia con su parte en dólares.
 */
function escenarioBase(ym = hoy().slice(0, 7)) {
  const comp = comparables(ym, 3); if (!comp.length) return null;
  const n = comp.length, B = { comp, ing: { sue: 0, he: 0, otr: 0, sac: 0 }, gas: {} };
  GRUPOS_ESC.forEach(g => { B.gas[g] = { ars: 0, usd: 0 }; });
  for (const y of comp) for (const m of movs(y)) {
    if (m.tipo === 'ingreso') { B.ing[m.subcategoria === 'Horas Extras' ? 'he' : /aguinaldo/i.test(m.subcategoria || '') ? 'sac' : m.categoria === 'Ingresos Laborales' ? 'sue' : 'otr'] += m.monto / n; continue; }
    const g = grupo(m.categoria); if (g === 'ahorro') continue;
    B.gas[GRUPOS_ESC.includes(g) ? g : 'otro'][enDolares(m) ? 'usd' : 'ars'] += m.monto / n;
  }
  const a = ym.slice(0, 4), yP = [a, String(Number(a) + 1)].find(x => (cfg().presupuestos || {})[x]);
  if (yP) {
    const P = presuDe(yP + '-01'), g = { esencial: 0, discrecional: 0, otro: 0 }, gr = c => { const x = grupo(c); return GRUPOS_ESC.includes(x) ? x : 'otro'; };
    for (const c of cfg().gastos) if (c.grupo !== 'ahorro') g[gr(c.n)] += P.tope(c.n);
    for (const f of P.fondos) if (grupo(f.categoria) !== 'ahorro') g[gr(f.categoria)] += (Number(f.anual) || 0) / 12;
    B.presu = { anio: yP, g };
  }
  const b = balanceReciente(ym);
  B.mep = b ? b.mep : tcMep();
  if (b) {
    let u = 0, ced = 0; const vistas = new Set(), tjU = pnTarjetas(b.ym).reduce((s, o) => s + (b.V[o.idU] || 0), 0);
    for (const p of S.d.pn) { const v = b.V[p.id]; if (v == null || b.calc[p.id] || p.tipo === 'bien' || p.moneda !== 'USD') continue; u += p.tipo === 'deuda' ? -v : v; }
    for (const id in b.calc) {
      const c = b.calc[id].c; if (vistas.has(c.id)) continue; vistas.add(c.id);
      const v = valuar(c, finMes(b.ym), b.mep, true); if (!v) continue;
      u += v.USD; for (const x of v.items) if (x.a.clase === 'cedear' && x.a.moneda !== 'USD' && x.val != null) ced += x.val / b.mep;
    }
    Object.assign(B, { bym: b.ym, fin: b.fin, expUSD: u - tjU + ced, ced });
    const em = (evalMetas(ym, b) || []).find(m => m.tipo === 'emergencia');
    if (em) B.fondo = { actual: em.actual, usd: em.fuentes.filter(f => S.d.pn.find(p => p.id === f.id)?.moneda === 'USD').reduce((s, f) => s + f.valor, 0) - tjU * b.mep };
  }
  return B;
}
/** Hoy y el escenario: P = {he (% de horas extras que siguen), dolar (% de suba), traslado (% del salto que pasa a los precios en pesos), sueldos (% de ajuste), gastos ('real' o 'presu')}. */
function escenario(B, P) {
  const num = x => Number(x) || 0;
  const calc = (s, tr, aj, k) => {
    const g = {}; let gas = 0;
    for (const n of GRUPOS_ESC) {
      const r = B.gas[n], t = r.ars + r.usd, sh = t ? r.usd / t : 0, base = P.gastos === 'presu' && B.presu ? B.presu.g[n] : t;
      g[n] = base * ((1 - sh) * (1 + s * tr) + sh * (1 + s)); gas += g[n];
    }
    const sue = B.ing.sue * (1 + aj), he = B.ing.he * k * (1 + aj), ing = sue + he + B.ing.otr, aho = ing - gas, mep = B.mep * (1 + s);
    const r = { sue, he, otr: B.ing.otr, ing, g, gas, aho, tasa: ing ? aho / ing : null, ahoUSD: aho / mep, mep, cubreSue: gas > 0 ? sue / gas : null };
    if (B.fondo) { r.fondo = B.fondo.actual + B.fondo.usd * s; r.fondoMeses = g.esencial > 0 ? r.fondo / g.esencial : null; }
    if (B.fin != null) { r.fin = B.fin + B.expUSD * B.mep * s; r.finUSD = r.fin / mep; }
    return r;
  };
  return { hoy: calc(0, 0, 0, 1), esc: calc(Math.max(-0.9, num(P.dolar) / 100), Math.min(1, Math.max(0, num(P.traslado) / 100)), num(P.sueldos) / 100, Math.max(0, num(P.he) / 100)) };
}
function escenariosCard() {
  const B = escenarioBase();
  if (!B) return `<div class="card"><h2>Escenarios</h2><p class="small mut" style="margin-top:0">Hacen falta meses cerrados para armar la base.</p></div>`;
  const P = escP(), R = escenario(B, P), H = R.hoy, E = R.esc, s = Number(P.dolar) || 0;
  const sg = f => x => (x < 0 ? '−' : '') + f(Math.abs(x)).replace(/^[−-]/, ''), usdS = sg(usd), pctS = sg(pct);
  const meses = x => x.toFixed(1).replace('.', ','), pp = x => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(Math.round(x * 100)) + ' p.p.';
  /** Renglón Hoy / Escenario / Diferencia. malo: subir es negativo (gastos); fd: formato de la diferencia (puntos porcentuales). */
  const fila = (n, a, b, f = corto, malo = false, cls = '', fd = null) => {
    const ok = a != null && b != null, d = ok ? b - a : 0, cero = Math.abs(d) < (fd || f === meses ? 0.005 : 0.5);
    const c = !ok || cero ? 'mut' : (d > 0) !== malo ? 'c-pos' : 'c-neg', txt = !ok || cero ? '' : fd ? fd(d) : (d > 0 ? '+' : '−') + f(Math.abs(d));
    return `<tr${cls ? ` class="${cls}"` : ''}><td>${n}</td><td class="r num">${a == null ? '—' : f(a)}</td><td class="r num">${b == null ? '—' : f(b)}</td><td class="r num ${c}">${txt}</td></tr>`;
  };
  const inp = (k, lbl) => `<div><label class="f" for="esc-${k}">${lbl}</label><input id="esc-${k}" type="text" inputmode="decimal" value="${esc(String(P[k]))}" data-on="esc" data-k="${k}"></div>`;
  const usdG = GRUPOS_ESC.reduce((a, g) => a + B.gas[g].usd, 0), gasR = GRUPOS_ESC.reduce((a, g) => a + B.gas[g].ars + B.gas[g].usd, 0);
  const presu = P.gastos === 'presu' && B.presu;
  const pc = esPC(), chips = `<div class="chips" style="margin-top:4px">${ESC_PRE.map(([n, v], i) => `<button class="chip ${Object.keys(v).every(k => Number(P[k]) === v[k]) ? 'on' : ''}" data-act="esc-pre" data-i="${i}">${n}</button>`).join('')}</div>`;
  const selG = B.presu ? `<label class="f" for="esc-gastos">Gastos</label><select id="esc-gastos" data-on="esc" data-k="gastos">${optsDe([['real', 'Promedio real de esos meses'], ['presu', 'Presupuesto ' + B.presu.anio]], presu ? 'presu' : 'real')}</select>` : '';
  let h = `<div class="card${pc ? ' esc-card' : ''}"><h2>Escenarios<small>base: ${B.comp.slice().reverse().map(ymCorto).join(', ').toLowerCase()} (cerrados)</small></h2>`;
  const inpC = (k, lbl, t) => `<div title="${t}"><label class="f" for="esc-${k}">${lbl}</label><span class="esc-pct"><input id="esc-${k}" type="text" inputmode="decimal" value="${esc(String(P[k]))}" data-on="esc" data-k="${k}"><i>%</i></span></div>`;
  if (pc) h += `<div class="esc-sup"><div><span class="f">Escenario</span>${chips.replace(' style="margin-top:4px"', '')}</div><div class="esc-in">${inpC('he', 'Horas extras', 'Qué parte de las horas extras sigue')}${inpC('dolar', 'Suba del dólar', 'Cuánto sube el dólar MEP')}${inpC('traslado', 'Traslado', 'Qué parte de la suba del dólar pasa a los precios en pesos')}${inpC('sueldos', 'Sueldos', 'Ajuste de los sueldos')}${selG ? `<div class="esc-g">${selG.replace('Promedio real de esos meses', 'Promedio real')}</div>` : ''}</div></div>`;
  else h += `
    <div class="chips" style="margin-top:4px">${ESC_PRE.map(([n, v], i) => `<button class="chip ${Object.keys(v).every(k => Number(P[k]) === v[k]) ? 'on' : ''}" data-act="esc-pre" data-i="${i}">${n}</button>`).join('')}</div>
    <div class="row">${inp('he', 'Horas extras que siguen (%)')}${inp('dolar', 'Suba del dólar (%)')}</div>
    <div class="row">${inp('traslado', 'Traslado a precios en pesos (%)')}${inp('sueldos', 'Ajuste de sueldos (%)')}</div>
    ${selG}`;
  const tabla = `<div class="scroll" style="margin-top:12px"><table class="tbl"><thead><tr><th>Por mes</th><th class="r">Hoy</th><th class="r">Escenario</th><th class="r">Diferencia</th></tr></thead><tbody>
    ${fila('<b>Ingresos</b>', H.ing, E.ing)}${fila('Sueldos', H.sue, E.sue, corto, false, 'mut')}${fila('Horas extras', H.he, E.he, corto, false, 'mut')}${H.otr ? fila('Otros', H.otr, E.otr, corto, false, 'mut') : ''}
    ${fila('<b>Gastos</b>', H.gas, E.gas, corto, true)}${fila('Esenciales', H.g.esencial, E.g.esencial, corto, true, 'mut')}${fila('Discrecionales y otros', H.g.discrecional + H.g.otro, E.g.discrecional + E.g.otro, corto, true, 'mut')}
    ${fila('<b>Ahorro</b>', H.aho, E.aho)}${fila('Tasa de ahorro', H.tasa, E.tasa, pctS, false, '', pp)}${fila('Ahorro en US$ MEP', H.ahoUSD, E.ahoUSD, usdS)}
    ${H.fondoMeses != null ? fila('Fondo de emergencia (meses de esenciales)', H.fondoMeses, E.fondoMeses, meses) : ''}
    ${H.fin != null ? fila('Patrimonio financiero', H.fin, E.fin) + fila('Patrimonio financiero en US$', H.finUSD, E.finUSD, usdS) : ''}
    </tbody></table></div>`;
  if (!pc) h += tabla;
  const L = [];
  if (E.aho < 0) L.push(`<b>En este escenario se gasta ${ars(-E.aho)} por mes más de lo que entra.</b> Es el ${pct(-E.aho / Math.max(1, E.g.discrecional))} del gasto discrecional${E.fondo > 0 ? ', o el fondo de emergencia alcanzaría para ' + meses(E.fondo / -E.aho) + ' meses de esa diferencia' : ''}.`);
  if (E.cubreSue != null) L.push(`Los sueldos solos cubren el ${pct(E.cubreSue)} de los gastos${E.g.esencial ? ' y el ' + pct(E.sue / E.g.esencial) + ' de los esenciales' : ''}.`);
  if (s) L.push(`El dólar pasa de ${ars(B.mep)} a ${ars(E.mep)}. ${usdG >= 1 ? `Los consumos en dólares de las tarjetas (${corto(usdG)} por mes, ${pct(gasR ? usdG / gasR : 0)} del gasto) suben igual que el dólar; el resto del gasto` : 'En esos meses no hubo consumos en dólares: todo el gasto'} sube el ${esc(String(P.traslado))}% de lo que sube el dólar (el traslado a precios es un supuesto: cambialo arriba).`);
  if (B.fin != null && B.fin > 0) L.push(`En el balance de ${esc(ymNom(B.bym).toLowerCase())}, el ${pct(B.expUSD * B.mep / B.fin)} del patrimonio financiero está en dólares o sigue al dólar${B.ced > 0.5 ? ' (incluye ' + usd(B.ced) + ' en cedears)' : ''}: esa parte sube en pesos con el dólar y el resto baja medido en dólares.`);
  L.push(`No incluye el aguinaldo${B.ing.sac ? ` (en esos meses promedió ${corto(B.ing.sac)} por mes)` : ''}, que es un ingreso extra de junio y diciembre${presu ? '; gastos del presupuesto ' + B.presu.anio + ' (topes y 1/12 de los fondos)' : '; los gastos incluyen los extraordinarios de esos meses'}.`);
  const textos = `<div class="small" style="margin-top:10px">${L.map(x => `<p style="margin:0 0 6px">${x}</p>`).join('')}</div>`;
  if (pc) {
    const tile = (n, a, b, f, fd, malo, eps) => { const d = a != null && b != null ? b - a : null, cero = d == null || Math.abs(d) < (eps || (fd ? 0.0005 : 0.5));
      return `<div class="esc-t"><span>${n}</span><b class="num ${b != null && b < 0 ? 'c-neg' : ''}">${b == null ? '—' : f(b)}</b><span class="${cero ? 'mut' : (d > 0) !== !!malo ? 'c-pos' : 'c-neg'}">${cero ? 'igual que hoy' : (fd ? fd(d) : (d > 0 ? '+' : '−') + f(Math.abs(d))) + ' contra hoy'}</span></div>`; };
    h += `<div class="esc-pc"><div>${tabla.replace(' style="margin-top:12px"', '')}</div><div><div class="esc-ts">
      ${tile('Ahorro por mes', H.aho, E.aho, x => (x < 0 ? '−' : '') + corto(Math.abs(x)))}${tile('Tasa de ahorro', H.tasa, E.tasa, pctS, pp)}
      ${H.fondoMeses != null ? tile('Fondo de emergencia', H.fondoMeses, E.fondoMeses, x => meses(x) + ' meses', null, false, 0.05) : tile('Ahorro en US$', H.ahoUSD, E.ahoUSD, usdS)}${H.fin != null ? tile('Patrimonio financiero en US$', H.finUSD, E.finUSD, usdS) : tile('Gastos por mes', H.gas, E.gas, corto, null, true)}</div>
      ${textos}<p class="small mut" style="margin:6px 0 0">Es una simulación con los supuestos de arriba, que podés cambiar.</p></div></div></div>`;
    return h;
  }
  h += `${textos}
    <p class="small mut" style="margin:6px 0 0">Es una simulación con los supuestos de arriba, que podés cambiar.</p></div>`;
  return h;
}
function vAnio() {
  const yr = S.ym.slice(0, 4);
  const yms = Array.from({ length: 12 }, (_, i) => yr + '-' + pad(i + 1));
  const T = yms.map(tot);
  const ing = T.reduce((a, t) => a + t.ing, 0), gas = T.reduce((a, t) => a + t.gas, 0);
  // Las cifras de arriba, solo con meses cerrados (y no excluidos): un mes abierto tiene el sueldo y todavía no los resúmenes.
  const comp = yms.filter(y => cerrado(y) && !mes(y).excluir && movs(y).length), TC = comp.map(tot);
  const ingC = TC.reduce((a, t) => a + t.ing, 0), gasC = TC.reduce((a, t) => a + t.gas, 0);
  const usdAnio = comp.reduce((a, y, i) => a + TC[i].bal / mepDe(y), 0);
  const aparte = yms.filter(y => !comp.includes(y) && movs(y).length && y <= hoy().slice(0, 7)).map(y => {
    const t = tot(y), e = ahorroEstimado(y);
    return esc(ymNom(y)) + ' (' + (cerrado(y) ? 'excluido' : 'abierto') + '): ahorro ' + (e ? 'provisorio ' : '') + esc(corto(t.bal)) + (e && e.extra >= 1 ? ', estimado ' + esc(corto(e.bal)) : '');
  });
  let acu = 0; const acum = T.map(t => (acu += t.bal));
  const cats = cfg().gastos.map(c => c.n).filter(c => yms.some(y => porCat(y)[c]));
  let h = `<div class="card"><h2>${yr}<small>${comp.length} meses cerrados</small></h2>
    <div class="stat"><div><b class="num">${corto(ingC)}</b><span>Ingresos</span></div><div><b class="num">${corto(gasC)}</b><span>Gastos</span></div>
    <div><b class="num">${corto(ingC - gasC)}</b><span>Ahorro · ${pct(ingC ? (ingC - gasC) / ingC : null)}</span></div><div><b class="num">${usd(usdAnio)}</b><span>Ahorro en dólares MEP</span></div>
    ${comp.length ? `<div><b class="num">${corto(promedio(y => tot(y).gas, comp))}</b><span>Gasto promedio (meses cerrados)</span></div>` : ''}</div>
    <p class="small mut" style="margin:8px 0 0">Arriba, solo los meses cerrados.${aparte.length ? ' Aparte: ' + aparte.join(' · ') + '.' : ''}</p>
    <div class="fig" id="fig-anio" role="img" aria-label="Ingresos y gastos por mes"><svg></svg></div>
    <div class="flow" style="margin-top:6px"><div class="leg" style="color:var(--mut)"><span style="--c:var(--c-ing)">Ingresos</span><span style="--c:var(--c-gas)">Gastos</span><span style="--c:var(--c-acu)">Ahorro acumulado</span><span style="--c:var(--line)">Barras claras: mes abierto</span></div></div></div>
    <div class="card"><h2>Gastos por categoría</h2><div class="scroll"><table class="tbl ctab"><thead><tr><th>Categoría</th>${yms.map(y => `<th class="r">${ymCorto(y)}${cerrado(y) ? '' : '*'}</th>`).join('')}<th class="r">Total</th><th class="r">Prom.</th></tr></thead><tbody>
    ${cats.map(c => { const v = yms.map(y => porCat(y)[c] || 0); const pr = promedio(y => porCat(y)[c] || 0, comp);
      return `<tr><td>${esc(c)}</td>${v.map(x => `<td class="r num">${x ? corto(x) : ''}</td>`).join('')}<td class="r num"><b>${corto(v.reduce((a, b) => a + b, 0))}</b></td><td class="r num">${pr != null ? corto(pr) : ''}</td></tr>`; }).join('')}
    <tr><td><b>Total</b></td>${T.map(t => `<td class="r num"><b>${t.gas ? corto(t.gas) : ''}</b></td>`).join('')}<td class="r num"><b>${corto(gas)}</b></td><td></td></tr>
    <tr><td>Ahorro</td>${T.map(t => `<td class="r num">${t.ing || t.gas ? corto(t.bal) : ''}</td>`).join('')}<td class="r num"><b>${corto(ing - gas)}</b></td><td></td></tr>
    </tbody></table></div><p class="small mut">* mes abierto. Los promedios usan solo meses cerrados.</p></div>`;
  const PA = presuDe(yr + '-01');
  if (PA.propio) {
    const hasta = yr === hoy().slice(0, 4) ? hoy().slice(0, 7) : yr + '-12', k = hasta < yr + '-01' ? 0 : Number(hasta.slice(5));
    const G = yms.slice(0, k).map(y => gastoPresu(y, PA)), F = k ? fondosHasta(yr + '-' + pad(k), PA) : [];
    const filas = cfg().gastos.filter(c => c.grupo !== 'ahorro' && (PA.tope(c.n) || G.some(g => g.cat[c.n]))).map(c => [c.n, PA.tope(c.n) * 12, PA.tope(c.n) * k, G.reduce((a, g) => a + (g.cat[c.n] || 0), 0)])
      .concat(F.map(x => ['Fondo: ' + x.f.n, x.anual, x.apartado, x.anio]));
    const sum = i => filas.reduce((a, f) => a + f[i], 0), prev = G.reduce((a, g) => a + g.previas, 0), sdA = G.reduce((a, g) => a + g.sinDet, 0);
    h += `<div class="card"><h2>Presupuesto ${yr}<small>${k} de 12 meses</small></h2><div class="scroll"><table class="tbl"><thead><tr><th></th><th class="r">Del año</th><th class="r">Hasta ${k ? ymCorto(yms[k - 1]) : '—'}</th><th class="r">Gastado</th><th class="r">%</th></tr></thead><tbody>
      ${filas.map(f => `<tr><td>${esc(f[0])}</td><td class="r num">${corto(f[1])}</td><td class="r num">${corto(f[2])}</td><td class="r num ${f[3] > f[2] && f[2] ? 'c-neg' : ''}">${corto(f[3])}</td><td class="r num">${f[2] ? pct(f[3] / f[2]) : '—'}</td></tr>`).join('')}
      <tr><td><b>Total</b></td><td class="r num"><b>${corto(sum(1))}</b></td><td class="r num"><b>${corto(sum(2))}</b></td><td class="r num"><b>${corto(sum(3))}</b></td><td class="r num"><b>${sum(2) ? pct(sum(3) / sum(2)) : '—'}</b></td></tr></tbody></table></div>
      ${prev ? `<p class="small mut">Fuera del presupuesto: ${ars(prev)} de cuotas de compras anteriores a ${esc(ymNom(PA.desde))}.</p>` : ''}${sdA ? `<p class="small mut">Fuera de los topes: ${ars(sdA)} de efectivo sin detallar (arqueos).</p>` : ''}</div>`;
  }
  h += gastoRealCard(yr) + cargosAnioCard(yr) + gananciasCard(yr);
  h += escenariosCard();
  $('#v-anio').innerHTML = h;
  const s = $('#fig-anio svg');
  const draw = () => {
    const W = s.clientWidth, H = s.clientHeight; if (!W) return;
    const pl = W < 520 ? 34 : 54, pb = 26, pt = 10, cw = (W - pl - 6) / 12;
    const max = Math.max(1, ...T.map(t => Math.max(t.ing, t.gas)), ...acum) * 1.08;
    const min = Math.min(0, ...acum);
    const y = v => pt + (H - pt - pb) * (1 - (v - min) / (max - min));
    let g = '';
    for (let i = 0; i <= 4; i++) { const v = min + (max - min) * i / 4; g += `<line x1="${pl}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line2)"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--mut)">${esc(corto(v).replace(' mil', 'k').replace(' M', 'M'))}</text>`; }
    T.forEach((t, i) => {
      const x = pl + i * cw, bw = Math.max(3, cw * 0.32), op = cerrado(yms[i]) ? 1 : .35;
      if (t.ing) g += `<rect x="${x + cw * .14}" y="${y(t.ing)}" width="${bw}" height="${y(0) - y(t.ing)}" rx="2" fill="var(--c-ing)" opacity="${op}"><title>Ingresos ${esc(ars(t.ing))}</title></rect>`;
      if (t.gas) g += `<rect x="${x + cw * .14 + bw + 2}" y="${y(t.gas)}" width="${bw}" height="${y(0) - y(t.gas)}" rx="2" fill="var(--c-gas)" opacity="${op}"><title>Gastos ${esc(ars(t.gas))}</title></rect>`;
      g += `<text x="${x + cw / 2}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--mut)">${esc(W < 520 ? ymCorto(yms[i])[0].toUpperCase() : ymCorto(yms[i]))}</text>`;
    });
    const last = T.reduce((a, t, i) => (t.ing || t.gas ? i : a), -1);
    if (last >= 0) g += `<polyline fill="none" stroke="var(--c-acu)" stroke-width="2" points="${acum.slice(0, last + 1).map((v, i) => `${pl + i * cw + cw / 2},${y(v)}`).join(' ')}"/>`;
    s.innerHTML = g;
  };
  if (window.__roAnio) window.__roAnio.disconnect();
  window.__roAnio = new ResizeObserver(draw); window.__roAnio.observe(s);
}

/* ───────── Patrimonio: balance al cierre de cada mes ───────── */
// Activo: disponibilidades, inversiones, créditos y bienes. Pasivo: saldo a pagar de cada tarjeta ($ y US$), cuotas a vencer
// (se calculan con los movimientos) y otras deudas. Todo en pesos y en US$ al MEP del cierre del mes.
const PN_TIPOS = [['liquidez', 'Disponibilidades', 'Bancos, billeteras, efectivo, dólares, plazo fijo, FCI y caución'], ['inversion', 'Inversiones', 'Broker y cripto, a valor de mercado'],
  ['credito', 'Créditos a cobrar', 'Plata que les deben'], ['bien', 'Bienes', 'Valor de venta conservador; no entran en el patrimonio financiero'], ['deuda', 'Préstamos y otras deudas', '']];
const finMes = ym => ym + '-' + pad(diasMes(ym));
const pnDesde = () => cfg().patrimonio?.desde || '';
const cuotaKN = c => { const m = /^(\d+)\/(\d+)$/.exec(String(c || '').trim()); return m ? [Number(m[1]), Number(m[2])] : null; };
/** Mes de la compra: la fecha real o, en una cuota vieja sin fecha real, el mes de su cuota 1. */
const ymCompra = m => (m.fechaReal || '').slice(0, 7) || (cuotaKN(m.cuota) ? ymAdd(m.fecha.slice(0, 7), 1 - cuotaKN(m.cuota)[0]) : m.fecha.slice(0, 7));
/** Clave de una tarjeta en el balance: sus últimos 4 números (renombrarla en Ajustes no corta la historia). */
const tjClave = t => (String(t).match(/\d{4}/) || [normTxt(t).replace(/[^a-z0-9]/g, '').slice(0, 16) || 'tarjeta'])[0];
function pnTarjetas(ym) {
  const V = S.d.pnv[ym] || {}, out = cfg().tarjetas.map(t => ({ t, k: tjClave(t) }));
  for (const id in V) { const m = /^tj-(.+)-(ARS|USD)$/.exec(id); if (m && !out.some(o => o.k === m[1])) out.push({ t: 'Tarjeta ' + m[1] + ' (ya no está en Ajustes)', k: m[1] }); }
  return out.map(o => Object.assign(o, { idA: 'tj-' + o.k + '-ARS', idU: 'tj-' + o.k + '-USD' }));
}
/** Cuotas a vencer al cierre de ym: de compras hechas hasta ese mes, las que cuentan en meses siguientes. Es deuda, pero todavía no es gasto. */
function cuotasPend(ym) {
  const c = { t: 0, n: 0, hasta: '' };
  for (const m of S.d.movs) if (m.tipo === 'gasto' && cuotaKN(m.cuota) && m.fecha.slice(0, 7) > ym && ymCompra(m) <= ym) { c.t += m.monto; c.n++; if (m.fecha.slice(0, 7) > c.hasta) c.hasta = m.fecha.slice(0, 7); }
  return c;
}
/** Saldo a pagar sugerido de una tarjeta: el último resumen importado (si no venció al fin de mes) más lo comprado después de su cierre. */
function tjSugerido(t, ym) {
  const fin = finMes(ym), rs = (S.d.resumenes || []).filter(r => r.tarjeta === t && r.cierre <= fin).sort((a, b) => a.cierre < b.cierre ? -1 : 1), r = rs[rs.length - 1];
  if (!r) return null;
  const s = { ARS: 0, USD: 0, r, pagado: !!(r.vencimiento && r.vencimiento <= fin), n: 0 };
  if (!s.pagado) { s.ARS = Number(r.totalARS) || 0; s.USD = Number(r.totalUSD) || 0; }
  for (const m of S.d.movs) {
    // Una percepción también se le debe a la tarjeta hasta que la devuelve, aunque no sea gasto.
    if (m.origen !== 'resumen:' + t || (m.tipo !== 'gasto' && m.tipo !== COBRAR.tipo)) continue;
    const f = m.fechaReal || m.fecha, kn = cuotaKN(m.cuota);
    if (f <= r.cierre || f > fin || (kn && kn[0] > 1)) continue;
    const u = /\(US\$ ([\d.]+)\)/.exec(m.nota || '');
    if (u) s.USD += Number(u[1]) * Math.sign(m.monto); else s.ARS += m.monto;
    s.n++;
  }
  return s;
}
/**
 * El fondo de emergencia en meses de esenciales, separado en pesos y en dólares, contra la composición de la política
 * (Config.politica.emergencia: meses en pesos con su banda; el resto de la meta, en dólares). Las tarjetas a pagar, las cuotas del mes
 * que viene y lo apartado para previsibles se restan de los pesos (se pagan con pesos); si no alcanzan, de los dólares. em: la meta de emergencia de evalMetas. null sin política.
 */
function fondoPartes(em, b) {
  const P = politicaCfgDe(S.d); if (!P || !em || !(em.esen > 0) || !b || !b.hay) return null;
  let pesos = 0, dol = 0;
  for (const f of em.fuentes) { if (S.d.pn.find(x => x.id === f.id)?.moneda === 'USD') dol += f.valor; else pesos += f.valor; }
  pesos -= b.tj + (em.resta ? em.resta.cuotas + em.resta.previsibles - em.resta.dePrevisibles : 0); if (pesos < 0) { dol += pesos; pesos = 0; }
  const E = P.emergencia, obj = Math.min(E.pesosMeses, em.nE);
  return { pesos: pesos / em.esen, dolares: Math.max(0, dol) / em.esen, objPesos: obj, minPesos: Math.min(E.pesosMin, obj), maxPesos: Math.max(E.pesosMax, obj), objDolares: em.nE - obj, nE: em.nE };
}
function fondoPartesH(F) {
  if (!F) return '';
  const m = x => numS(x, 1).replace(/,0$/, ''), w = x => Math.max(0, Math.min(100, x / F.nE * 100));
  const fila = (n, v, obj, fuera, banda) => `<div class="brow fijo"><span class="n">${n}</span><span class="v num">${m(v)} meses <span class="mut">/ ${m(obj)}</span></span><span class="track"><i class="${fuera ? 'w' : ''}" style="width:${w(v)}%"></i>${banda || ''}<b style="left:${w(obj)}%"></b></span></div>`;
  const bajo = F.pesos < F.minPesos - 0.05, alto = F.pesos > F.maxPesos + 0.05;
  return `<h3 style="margin:14px 0 2px">En qué está</h3>${fila('En pesos', F.pesos, F.objPesos, bajo || alto, `<u style="left:${w(F.minPesos)}%;width:${w(F.maxPesos) - w(F.minPesos)}%"></u>`)}${fila('En dólares', F.dolares, F.objDolares, false)}
    <p class="small mut">Lo elegido: ${m(F.objPesos)} meses en pesos con tasa (entre ${m(F.minPesos)} y ${m(F.maxPesos)}) y ${m(F.objDolares)} en dólares. ${bajo ? `En pesos hay menos de ${m(F.minPesos)}: lo próximo que entre al fondo va en pesos con tasa.` : alto ? `En pesos hay más de ${m(F.maxPesos)}: lo que pase de ${m(F.objPesos)} meses va a dólares.` : 'Los pesos están dentro de lo elegido.'}</p>`;
}
/** Balance de un mes con los saldos cargados. "fin" es el patrimonio financiero (sin bienes); "usdNeto", la posición neta en dólares. */
function balance(ym) {
  const ip = invPN(ym), V = Object.assign({}, S.d.pnv[ym] || {}, ip.V), mep = mepDe(ym);
  const b = { ym, mep, V, calc: ip.info, act: 0, liq: 0, bienes: 0, tj: 0, deu: 0, usdNeto: 0, cargados: 0, faltan: [], porTipo: {}, cuotas: cuotasPend(ym), cobrar: porCobrarDe(S.d, finMes(ym), finMes(ym)).total };
  for (const p of S.d.pn) {
    const v = V[p.id]; if (v == null) { b.faltan.push(p.nombre); continue; }
    const a = p.moneda === 'USD' ? v * mep : v; b.cargados++;
    b.porTipo[p.tipo] = (b.porTipo[p.tipo] || 0) + a;
    if (p.tipo === 'deuda') b.deu += a; else if (p.tipo === 'bien') b.bienes += a; else { b.act += a; if (p.tipo === 'liquidez') b.liq += a; }
    if (p.moneda === 'USD' && p.tipo !== 'bien') b.usdNeto += p.tipo === 'deuda' ? -v : v;
  }
  for (const o of pnTarjetas(ym)) {
    if (V[o.idA] == null && V[o.idU] == null) { b.faltan.push(o.t); continue; }
    b.cargados++; b.tj += (V[o.idA] || 0) + (V[o.idU] || 0) * mep; b.usdNeto -= V[o.idU] || 0;
  }
  b.act += b.cobrar;
  b.pas = b.tj + b.cuotas.t + b.deu; b.fin = b.act - b.pas; b.neto = b.fin + b.bienes; b.liqNeta = b.liq - b.tj; b.hay = b.cargados > 0;
  return b;
}
/** Lo cobrado o debitado en ym que cuenta para un mes siguiente (sueldos y débitos de fin de mes), con el signo del ahorro. */
function corrimiento(ym) {
  let t = 0;
  for (const m of S.d.movs) {
    if (m.tipo === COBRAR.tipo || !m.fechaReal || m.fechaReal.slice(0, 7) !== ym || m.fecha.slice(0, 7) <= ym || cuotaKN(m.cuota)) continue;
    if (m.tipo === 'ingreso') t += m.monto; else if (grupo(m.categoria) !== 'ahorro') t -= m.monto;
  }
  return t;
}
/** Control cruzado: variación del patrimonio financiero contra el ahorro del mes, con las diferencias que se pueden explicar. */
function controlPN(ym) {
  const a = ymAdd(ym, -1), desde = pnDesde();
  if (desde && a < desde) return null;
  const A = balance(a), B = balance(ym);
  if (!A.hay || !B.hay) return null;
  const t = tot(ym), fx = A.usdNeto * (B.mep - A.mep), cuo = -(B.cuotas.t - A.cuotas.t), corr = corrimiento(ym) - corrimiento(a), inv = resultadoInvPN(ym);
  const esperado = t.bal + fx + cuo + corr + (inv || 0), real = B.fin - A.fin, dif = real - esperado, rel = t.ing ? Math.abs(dif) / t.ing : null;
  return { ym, a, A, B, ahorro: t.bal, fx, cuo, corr, inv, esperado, real, dif, rel, nivel: rel == null ? 'w' : rel <= 0.02 ? 'ok' : rel <= 0.05 ? 'w' : 'x' };
}
/** Fecha local "yyyy-mm-dd" de un instante ISO. */
const fechaLocal = iso => { const d = new Date(iso); return isNaN(d) ? String(iso || '').slice(0, 10) : d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const fechaNum = f => Number(f.slice(8, 10)) + '/' + f.slice(5, 7) + '/' + f.slice(0, 4);
const conSigno = n => (n >= 0 ? '+ ' : '− ') + ars(Math.abs(n)).replace('−', '');

/* ───────── Vista: Patrimonio ───────── */
function vPatrimonio() {
  const ym = S.ym, desde = pnDesde();
  if (desde && ym < desde) {
    $('#v-patrimonio').innerHTML = `<div class="card"><h2>Patrimonio</h2><p class="mut" style="margin-top:8px">El primer balance completo es al ${fechaNum(finMes(desde))}. Los meses anteriores no tienen saldos: el ahorro de esos meses está en Mes y Año.</p>
      <button class="btn" data-act="pn-ir" data-ym="${esc(desde)}">Ir al balance de ${esc(ymNom(desde))}</button></div>`;
    return;
  }
  const b = balance(ym), mep = b.mep, V = b.V, Vp = S.d.pnv[ymAdd(ym, -1)] || {}, ctl = controlPN(ym);
  const u = n => usd(n / mep), fin = finMes(ym);
  const comp = comparables(ym, 3), esen = promedio(y => tot(y).ess, comp) || 0;
  const nMeta = cfg().metas?.emergenciaMeses || 6, meta = esen * nMeta, emM = (evalMetas(ym, b) || []).find(m => m.tipo === 'emergencia'), liqN = emM ? emM.actual : b.liqNeta;
  let h = `<div class="hero"><span class="est${b.hay && !b.faltan.length ? ' ok' : ' open'}">Balance al ${fechaNum(fin)}</span><div class="lbl0">Patrimonio neto</div>
    <div class="big num">${b.hay ? u(b.neto) : '—'}</div><div class="lbl">${b.hay ? ars(b.neto) + ' · ' : ''}MEP ${ars(mep)}</div>
    <div class="kpis"><div><span>Patrimonio financiero</span><b>${b.hay ? u(b.fin) : '—'}</b></div><div><span>Liquidez neta</span><b>${b.hay ? u(liqN) : '—'}</b></div>
    <div><span>Control del mes</span><b class="${ctl ? (ctl.nivel === 'ok' ? 'c-pos' : ctl.nivel === 'x' ? 'c-neg' : '') : ''}">${ctl ? (ctl.nivel === 'ok' ? 'Cierra' : corto(ctl.dif)) : '—'}</b></div></div></div>`;
  const heroH = h; h = '';
  if (b.faltan.length && b.hay) h += `<div class="alert" style="margin-top:16px"><div><b>Faltan ${b.faltan.length} saldo${b.faltan.length > 1 ? 's' : ''}:</b> ${esc(b.faltan.join(', '))}. Si una cuenta está en cero, poné 0.</div></div>`;
  const faltaH = h; h = '';
  // Control cruzado
  h += `<div class="card" style="margin-top:16px"><h2>Control con el ahorro del mes</h2>`;
  if (ctl) {
    const fila = (n, v, d, cls) => `<tr class="${cls || ''}"><td>${n}${d ? `<div class="small mut">${d}</div>` : ''}</td><td class="r num">${v}</td></tr>`;
    h += `<table class="tbl" style="margin-top:8px">
      ${fila('Patrimonio financiero al ' + fechaNum(finMes(ctl.a)), ars(ctl.A.fin))}
      ${fila('Ahorro del mes', conSigno(ctl.ahorro), 'Ingresos menos gastos de ' + esc(ymNom(ym)))}
      ${fila('Diferencia de cambio', conSigno(ctl.fx), 'Posición neta de ' + usd(ctl.A.usdNeto) + ', MEP de ' + ars(ctl.A.mep) + ' a ' + ars(ctl.B.mep))}
      ${fila('Compras en cuotas', conSigno(ctl.cuo), 'Cuotas que se sumaron a la deuda y todavía no son gasto, menos las que pasaron a gasto este mes')}
      ${fila('Cobros y débitos de fin de mes', conSigno(ctl.corr), 'Sueldos y débitos desde el día 25 que cuentan para el mes siguiente')}
      ${ctl.inv != null ? fila('Resultado de inversiones', conSigno(ctl.inv), 'Cuentas de Inversiones: variación del valor menos aportes (precios, rentas, dividendos y comisiones)') : ''}
      ${fila('<b>Patrimonio esperado</b>', '<b>' + ars(ctl.A.fin + ctl.esperado) + '</b>')}
      ${fila('<b>Patrimonio real</b>', '<b>' + ars(ctl.B.fin) + '</b>')}
      ${fila('<b>Sin explicar</b>', `<b class="${ctl.nivel === 'ok' ? 'c-pos' : ctl.nivel === 'x' ? 'c-neg' : ''}">${conSigno(ctl.dif)}</b>`, ctl.rel == null ? '' : pct(ctl.rel) + ' de los ingresos · ' + usd(ctl.dif / mep))}
    </table>
    <p class="small mut">${ctl.nivel === 'ok' ? 'Cierra: la diferencia es menor al 2% de los ingresos.' : ctl.dif > 0 ? 'El patrimonio creció más que el ahorro: puede faltar cargar un ingreso, o subieron los precios de las inversiones.' : 'El patrimonio creció menos que el ahorro: puede faltar cargar un gasto, o bajaron los precios de las inversiones.'} Los cambios de precio de las inversiones cargadas a mano quedan acá; los de las cuentas de Inversiones tienen su renglón.${ctl.A.faltan.length || ctl.B.faltan.length ? ' <b>Ojo:</b> hay saldos sin cargar en uno de los dos balances.' : ''}</p>`;
    const hist = [];
    for (let y = ym, i = 0; i < 12; i++, y = ymAdd(y, -1)) { const c = y === ym ? ctl : controlPN(y); if (c) hist.push(c); }
    if (hist.length > 1) h += `<details style="margin-top:8px"><summary class="small" style="cursor:pointer">Meses anteriores</summary><table class="tbl" style="margin-top:6px"><tr><th>Mes</th><th class="r">Ahorro</th><th class="r">Variación</th><th class="r">Sin explicar</th></tr>
      ${hist.map(c => `<tr><td>${esc(ymNom(c.ym))}</td><td class="r num">${corto(c.ahorro)}</td><td class="r num">${corto(c.real)}</td><td class="r num ${c.nivel === 'ok' ? 'c-pos' : c.nivel === 'x' ? 'c-neg' : ''}">${corto(c.dif)}</td></tr>`).join('')}</table></details>`;
  } else h += `<p class="mut small" style="margin-top:8px">${desde && ymAdd(ym, -1) < desde ? 'Este es el primer balance. Desde ' + esc(ymNom(ymAdd(desde, 1))) + ', cada mes se compara la variación del patrimonio con el ahorro del mes, y se explican las diferencias (tipo de cambio, cuotas, cobros de fin de mes).' : 'Para el control hacen falta los saldos de ' + esc(ymNom(ymAdd(ym, -1))) + ' y de ' + esc(ymNom(ym)) + '.'}</p>`;
  h += `</div>`;
  const ctlH = h; h = '';
  if (esen) h += `<div class="card" style="margin-top:16px"><h2>Fondo de emergencia</h2><p class="mut" style="margin-top:0">Meta: ${nMeta} meses de gastos esenciales (${ars(esen)} por mes, promedio de los últimos meses cerrados).</p>
    <div class="brow" style="cursor:default"><span class="n">Asignado al fondo</span><span class="v num">${u(liqN)} <span class="mut">/ ${u(meta)}</span></span><span class="track"><i class="${liqN < esen * 3 ? 'w' : ''}" style="width:${Math.max(0, Math.min(100, liqN / (meta || 1) * 100))}%"></i><b style="left:${3 / nMeta * 100}%"></b></span></div>
    <p class="small mut">Lo asignado al fondo (en Inversiones → Metas; si no se eligió, todas las disponibilidades) menos lo que hay que pagar de tarjetas. ${!b.hay ? '' : liqN >= meta ? 'Meta cumplida: lo que exceda puede ir a metas de más largo plazo.' : liqN >= esen * 3 ? 'Cubre más de 3 meses; falta ' + u(meta - liqN) + ' para la meta.' : 'Por debajo de 3 meses: conviene priorizar completarlo.'}</p>${fondoPartesH(fondoPartes(emM, b))}</div>`;
  const fondoH = h; h = '';
  const ant = (id, mon) => Vp[id] != null ? ' · mes anterior ' + (mon === 'USD' ? usd(Vp[id]) : ars(Vp[id])) : '';
  const inp = (id, mon) => `<input type="text" inputmode="decimal" data-pn="${esc(id)}" data-tenia="${V[id] != null ? 1 : ''}" placeholder="${mon === 'USD' ? 'US$' : '$'}" aria-label="${mon === 'USD' ? 'En dólares' : 'En pesos'}" value="${V[id] != null ? esc(V[id] ? montoTxt(V[id]) : '0') : ''}">`;
  const subt = (n, v) => `<div class="sum"><span>${n}</span><span class="num">${ars(v)} <span class="mut">· ${u(v)}</span></span></div>`;
  const calc = (p, k) => `<div class="pn"><div><b>${esc(p.nombre)}</b><div class="d mut">Calculado en Inversiones (${esc(k.c.nombre)})${p.moneda === 'USD' ? ' · ' + ars(V[p.id] * mep) : ''}${k.sinPrecio.length ? ' · <span class="c-neg">sin precio: ' + esc(k.sinPrecio.join(', ')) + '</span>' : ''} · <button class="lnk" data-act="ir" data-v="inversiones">Ver</button></div></div><span class="num" style="text-align:right">${p.moneda === 'USD' ? usd2(V[p.id]) : ars(V[p.id])}</span></div>`;
  const filas = tipo => S.d.pn.filter(p => p.tipo === tipo).sort((a, c) => (a.orden || 0) - (c.orden || 0)).map(p => b.calc[p.id] ? calc(p, b.calc[p.id]) : `<div class="pn"><div><b>${esc(p.nombre)}</b><div class="d mut">${p.moneda === 'USD' ? 'US$' + (V[p.id] ? ' · ' + ars(V[p.id] * mep) : '') : '$'}${ant(p.id, p.moneda)}</div></div>${inp(p.id, p.moneda)}</div>`).join('');
  h += `<div class="grp" style="margin-top:8px">Activo</div>`;
  for (const [t, nom, d] of PN_TIPOS.filter(x => x[0] !== 'deuda')) {
    const f = filas(t); if (!f) continue;
    h += `<div class="pnh"><b>${nom}</b><span class="num mut">${b.porTipo[t] ? ars(b.porTipo[t]) : ''}</span></div>${d ? `<div class="small mut">${d}</div>` : ''}${f}`;
  }
  if (b.cobrar) h += `<div class="pn"><div><b>Por cobrar</b><div class="d mut">Percepciones y reintegros pendientes al ${fechaNum(fin)} · se calcula con los movimientos</div></div><span class="num" style="text-align:right">${ars(b.cobrar)}</span></div>`;
  h += subt('Total activo', b.act + b.bienes);
  const actH = h; h = '';
  h += `<div class="grp">Pasivo</div><div class="pnh"><b>Tarjetas: saldo a pagar</b><span class="num mut">${b.tj ? ars(b.tj) : ''}</span></div>
    <div class="small mut">Resumen sin pagar más lo comprado después del cierre, sin las cuotas que vienen después.</div>`;
  for (const o of pnTarjetas(ym)) {
    const sg = o.k && cfg().tarjetas.includes(o.t) ? tjSugerido(o.t, ym) : null;
    const sgTxt = sg ? `Sugerido: ${ars(sg.ARS)}${sg.USD ? ' · ' + usd2(sg.USD) : ''} (resumen del ${ddmm(sg.r.cierre)}${sg.pagado ? ', vencido: se toma como pagado' : sg.r.vencimiento ? ', vence el ' + ddmm(sg.r.vencimiento) : ''}${sg.n ? ' + ' + sg.n + ' consumo' + (sg.n > 1 ? 's' : '') + ' posterior' + (sg.n > 1 ? 'es' : '') : ''}) <button class="lnk" data-act="pn-sug" data-k="${esc(o.k)}" data-a="${sg.ARS}" data-u="${sg.USD}">Usar</button>` : '';
    h += `<div class="pn tj"><div><b>${esc(o.t)}</b>${sgTxt ? `<div class="d mut">${sgTxt}</div>` : Vp[o.idA] != null || Vp[o.idU] != null ? `<div class="d mut">Mes anterior ${ars(Vp[o.idA] || 0)}${Vp[o.idU] ? ' · ' + usd2(Vp[o.idU]) : ''}</div>` : ''}</div>${inp(o.idA, 'ARS')}${inp(o.idU, 'USD')}</div>`;
  }
  h += `<div class="pn"><div><b>Cuotas a vencer</b><div class="d mut">${b.cuotas.n ? b.cuotas.n + ' cuota' + (b.cuotas.n > 1 ? 's' : '') + ' hasta ' + esc(ymNom(b.cuotas.hasta)) + ' · se calcula con los movimientos' : 'No hay cuotas pendientes'}</div></div><span class="num" style="text-align:right">${ars(b.cuotas.t)}</span></div>`;
  const fd = filas('deuda'); if (fd) h += `<div class="pnh"><b>Préstamos y otras deudas</b><span class="num mut">${b.deu ? ars(b.deu) : ''}</span></div>${fd}`;
  h += subt('Total pasivo', b.pas);
  const pasH = h; h = '';
  h += `<div class="sum"><span>Patrimonio financiero</span><span class="num">${ars(b.fin)} <span class="mut">· ${u(b.fin)}</span></span></div>
    <div class="sum" style="font-size:16px"><span>Patrimonio neto</span><span class="num">${ars(b.neto)} <span class="mut">· ${u(b.neto)}</span></span></div>`;
  const cierreH = h; h = '';
  h += `<button class="btn full" style="margin-top:14px" data-act="pn-guardar">Guardar saldos</button>
    <p class="small mut">Saldos al ${fechaNum(fin)}, en la moneda de cada cuenta. Los dólares se pasan a pesos al MEP del cierre del mes.</p>
    <details style="margin-top:14px"><summary class="small" style="cursor:pointer">Agregar cuenta, inversión, bien o deuda</summary>
    <div class="row" style="margin-top:8px"><input type="text" id="pn-n" placeholder="Nombre (ej.: Plazo fijo BBVA)"><select id="pn-t">${PN_TIPOS.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select><select id="pn-m"><option value="ARS">$</option><option value="USD">US$</option></select></div>
    <button class="btn sec full" style="margin-top:8px" data-act="pn-nuevo">Agregar</button></details>`;
  const accH = h;
  if (esPC()) { $('#v-patrimonio').innerHTML = patrimonioPC(ym, b, ctl, liqN, esen, nMeta, { faltaH, ctlH, fondoH, actH, pasH, accH }); return; }
  h = `<div class="grid2"><div>${heroH}${faltaH}${ctlH}${fondoH}</div><div class="card"><h2>Balance al ${fechaNum(fin)}</h2>${actH}${pasH}${cierreH}${accH}</div></div>`;
  $('#v-patrimonio').innerHTML = h;
}

/* Patrimonio en la computadora: cuatro cifras arriba, el balance como estado contable (activo a la izquierda; pasivo
   y patrimonio a la derecha) y, abajo, el control con el ahorro y el fondo de emergencia, lado a lado. */
function patrimonioPC(ym, b, ctl, liqN, esen, nMeta, P) {
  const mep = b.mep, u = n => usd(n / mep), fin = finMes(ym), meses = esen > 0 ? liqN / esen : null;
  const ctlTxt = ctl ? (ctl.nivel === 'ok' ? 'Cierra' : corto(ctl.dif)) : '—';
  const h = `<div class="stat kpi4">
    <div><span>Patrimonio neto</span><b class="num">${b.hay ? u(b.neto) : '—'}</b><span>${b.hay ? '$ ' + corto(b.neto) + ' · ' : ''}MEP ${ars(mep)}</span></div>
    <div><span>Patrimonio financiero</span><b class="num">${b.hay ? u(b.fin) : '—'}</b><span>${b.hay ? '$ ' + corto(b.fin) + ' · sin bienes' : ''}</span></div>
    <div><span>Liquidez neta</span><b class="num">${b.hay ? u(liqN) : '—'}</b><span>${meses != null && b.hay ? numS(meses, 1) + ' meses de gastos esenciales (meta: ' + nMeta + ')' : ''}</span></div>
    <div><span>Control con el ahorro</span><b class="num ${ctl ? (ctl.nivel === 'ok' ? 'c-pos' : ctl.nivel === 'x' ? 'c-neg' : '') : ''}">${ctlTxt}</b><span>${ctl ? (ctl.nivel === 'ok' ? 'diferencia menor al 2% de los ingresos' : 'sin explicar' + (ctl.rel != null ? ' · ' + pct(ctl.rel) + ' de los ingresos' : '')) : 'hace falta el balance anterior'}</span></div></div>
  ${P.faltaH.replace('style="margin-top:16px"', 'style="margin:0 0 16px"')}
  <div class="bal2"><div class="card bal-a"><h2>Activo<small>balance al ${fechaNum(fin)}</small></h2>${P.actH.replace('<div class="grp" style="margin-top:8px">Activo</div>', '')}</div>
    <div><div class="card bal-p"><h2>Pasivo y patrimonio<small>dólares al MEP del cierre</small></h2>${P.pasH.replace('<div class="grp">Pasivo</div>', '')}
      <div class="grp">Patrimonio</div>
      <div class="sum"><span>Patrimonio financiero<div class="small mut" style="font-weight:400">Activo sin bienes, menos el pasivo</div></span><span class="num">${ars(b.fin)} <span class="mut">· ${u(b.fin)}</span></span></div>
      <div class="sum"><span>Bienes</span><span class="num">${ars(b.bienes)} <span class="mut">· ${u(b.bienes)}</span></span></div>
      <div class="sum neto"><span>Patrimonio neto</span><span class="num">${ars(b.neto)} <span class="mut">· ${u(b.neto)}</span></span></div>
      <div class="sum"><span>Pasivo + patrimonio neto</span><span class="num">${ars(b.pas + b.neto)} <span class="mut">· ${u(b.pas + b.neto)}</span></span></div>
      <div class="bal-acc">${P.accH}</div></div>
    ${P.fondoH}${plegarCard(P.ctlH, 'pn-ctl', !ctl || ctl.nivel !== 'ok')}</div></div>`;
  return h;
}
/* ───────── Inversiones (Etapa 2): cuentas, operaciones, saldos y valuación ───────── */
// Las tenencias se calculan, no se guardan. Cuentas "por operaciones": con el libro de Operaciones (el efectivo de la
// cuenta son los activos ARS y USD). Cuentas "por saldos": con los saldos de cada activo al cierre del mes.
// La app mide y ordena; los veredictos por activo son del motor (docs/motor.js, desde la 1.37).
const invDe = d => d.inv || (d.inv = { cuentas: [], activos: [], ops: [], saldos: [], precios: {}, seguimiento: [], diario: [], fichas: [] });
const INV = () => invDe(S.d);
const invDesde = () => cfg().inversiones?.desde || '';
const CLASES = [['cedear', 'Cedear'], ['accion', 'Acción argentina'], ['bono', 'Bono'], ['on', 'Obligación negociable'], ['letra', 'Letra'], ['fci', 'FCI'], ['pf', 'Plazo fijo'], ['caucion', 'Caución'], ['cripto', 'Cripto'], ['stable', 'Stablecoin'], ['otro', 'Otro']];
const FUENTES = [['byma', 'BYMA (data912)'], ['cripto', 'Cripto (Coinbase)'], ['fci', 'FCI (CAFCI)'], ['manual', 'A mano']];
const TIPOS_OP = [['inicial', 'Saldo inicial'], ['compra', 'Compra'], ['venta', 'Venta'], ['aporte', 'Aporte'], ['retiro', 'Retiro'], ['dividendo', 'Dividendo'], ['renta', 'Renta'], ['amortizacion', 'Amortización'], ['gasto', 'Comisión o gasto'], ['split', 'Cambio de ratio o split']];
const tipoOpNom = t => (TIPOS_OP.find(x => x[0] === t) || [t, t])[1];
const idAct = v => String(v || '').trim().toUpperCase();
const activoDe = id => EFECTIVO[id] || INV().activos.find(a => a.id === id) || null;
const NFQ = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 8 });
const cant = n => NFQ.format(n || 0);
/** Precio con su moneda, con los decimales de fmtP (el mismo criterio en toda la app: desde 1.000, sin decimales). */
const precioTxt = (p, mon) => (mon === 'USD' ? 'US$ ' : '$ ') + fmtP(p);
/** Cantidad: la coma es decimal; el punto es de miles solo si separa grupos de 3 cifras (1.500 = 1500; 0.125 y 1.5 son decimales). */
function parseCant(v) {
  let s = String(v ?? '').trim().replace(/\s/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return isFinite(n) ? n : NaN;
}
/** Sugerencias para un activo nuevo según su clase y su ticker (se pueden cambiar). */
function activoSugerido(id, clase) {
  const cripto = ['cripto', 'stable'].includes(clase);
  // Un ticker que termina en D suele ser la especie en dólares (AAPLD), salvo YPFD y los cedears que se llaman así (GILD, GOLD, OGZD).
  const enD = /^[A-Z0-9]{3,}D$/.test(id) && !(clase === 'accion' && esAccionBYMA(id)) && !(clase === 'cedear' && cedearPorNombre(id));
  const a = { id, nombre: id, clase, moneda: cripto || enD ? 'USD' : 'ARS', base: ['bono', 'on', 'letra'].includes(clase) ? 100 : clase === 'fci' ? 1000 : 1,
    fuente: ['cedear', 'accion', 'bono', 'on', 'letra'].includes(clase) ? 'byma' : cripto ? 'cripto' : clase === 'fci' ? 'fci' : 'manual', idFuente: clase === 'fci' ? '' : id, emisor: '', pais: '' };
  return clase === 'cedear' ? conListaCedears(a) : a;
}
/* Lista de cedears (docs/fund/cedears.json): la oficial de Comafi, el depositario, y un ratio estimado con los precios del día
   para los que no están en ella. La arma el proceso semanal de GitHub (tools/cedears-comafi.js). */
async function cargarCedears() {
  if (S.cedears || cargarCedears.en || typeof fetch !== 'function') return S.cedears;
  cargarCedears.en = true;
  try { const r = await fetch('fund/cedears.json', { cache: 'no-cache' }); const J = r.ok ? await r.json() : null; if (J && J.lista && typeof J.lista === 'object') S.cedears = J; } catch (e) { /* sin conexión: sin lista */ }
  cargarCedears.en = false;
  if (!S.cedears) S.cedears = { lista: {}, estimados: { lista: {} }, error: true };
  else if ((S.view === 'inversiones' || S.view === 'analisis') && !S.fi) render();
  return S.cedears;
}
/**
 * Ratio de un cedear según la lista: {r (el ratio a usar), oficial, o (ticker en EE. UU.), n (nombre), imp (el implícito, si es estimado
 * o dudoso), dudoso, rOficial, desde} o null. Dudoso: el ratio de Comafi no cierra con los precios y se usa el implícito. AAPLD y AAPLC son AAPL.
 */
function ratioLista(id) {
  const C = S.cedears; if (!C || !id) return null;
  const busca = t => { const a = C.lista?.[t]; if (a) return { r: a.r, oficial: true, o: a.o, n: a.n, t, dudoso: !!a.dudoso, rOficial: a.rOficial, imp: a.imp, desde: a.desde }; const e = C.estimados?.lista?.[t]; return e ? { r: e.r, oficial: false, o: e.o, imp: e.imp, t } : null; };
  return busca(id) || (/[DC]$/.test(id) ? busca(id.slice(0, -1)) : null);
}
/** Cambio reciente del ratio a usar de un cedear (lista de los lunes, últimos 60 días) o ratio dudoso: {fecha, antes, ahora, dudoso, oficial} o null. */
function ratioCambio(id) {
  const C = S.cedears, L = ratioLista(id); if (!C || C.error || !L || !L.oficial) return null;
  const c = (C.cambios || []).find(x => x.id === L.t && x.fecha >= restarDias(hoy(), 60));
  if (c) return { fecha: c.fecha, antes: c.antes, ahora: c.ahora, dudoso: L.dudoso, oficial: L.rOficial };
  return L.dudoso ? { fecha: L.desde || '', antes: L.rOficial, ahora: L.r, dudoso: true, oficial: L.rOficial } : null;
}
const ratioCambioTxt = (id, c) => `El ratio de ${esc(id)} cambió${c.fecha ? ' el ' + ddmm(c.fecha) : ''}: de ${ratioTxt(c.antes)} a ${ratioTxt(c.ahora)}${c.dudoso ? ` (por los precios; la lista oficial de Comafi todavía dice ${ratioTxt(c.oficial)})` : ''}. Revisá la cantidad que tienen en el broker.`;
/** Cedears de la lista con el ticker o la primera palabra del nombre a una o dos letras de id (NVDIA → NVDA; TESLA → TSLA). [] si id está en la lista. */
function cedearesParecidos(id) {
  const C = S.cedears; if (!C || C.error || !id || ratioLista(id)) return [];
  const dist = distEdicion; // nucleo.js
  const x = id.toLowerCase(), tope = x.length <= 4 ? 1 : 2, R = [];
  const ver = (t, n) => { const d = Math.min(dist(x, t.toLowerCase()), n ? dist(x, String(n).toLowerCase().split(/[\s,.]+/)[0]) : 99); if (d <= tope) R.push({ t, n: n || '', d }); };
  for (const t in C.lista || {}) ver(t, C.lista[t].n);
  for (const t in C.estimados?.lista || {}) if (!(C.lista || {})[t]) ver(t, '');
  R.sort((a, b) => a.d - b.d || a.t.localeCompare(b.t));
  return R.filter(x => x.d === R[0].d).slice(0, 3); // solo los más parecidos
}
const parecidosTxt = P => P.map(x => '<b>' + esc(x.t) + '</b>' + (x.n ? ' (' + esc(x.n) + ')' : '')).join(', ');
const ratioTxt = r => r >= 1 ? cant(r) + ':1' : '1:' + cant(Math.round(1 / r));
/** El ticker es un cedear de la lista tal cual (no su especie D o C): cotiza en pesos aunque termine en D. */
const cedearPorNombre = id => !!(S.cedears && ((S.cedears.lista || {})[id] || (S.cedears.estimados?.lista || {})[id]));
/** Un cedear nuevo toma de la lista oficial el ratio, la acción en EE. UU. y el nombre (los estimados no se cargan solos). */
function conListaCedears(a) {
  const L = ratioLista(a.id);
  if (L && L.oficial) { if (!(Number(a.ratio) > 0)) a.ratio = L.r; if (L.o && L.o !== L.t && !a.subyacente) a.subyacente = L.o; if (L.n && (!a.nombre || a.nombre === a.id)) a.nombre = L.n; }
  return a;
}
const CRIPTOS = ['BTC', 'ETH', 'USDT', 'USDC', 'DAI', 'SOL', 'BNB', 'ADA', 'XRP', 'DOT', 'NEXO', 'AVAX', 'LINK', 'DOGE', 'LTC', 'TRX', 'TON', 'POL', 'MATIC'];
/** Acción argentina de BYMA según la lista de los lunes (docs/fund/cedears.json, `acciones`). YPFD, también sin la lista: es la única en pesos que termina en D. */
const esAccionBYMA = id => id === 'YPFD' || !!S.cedears?.acciones?.includes(id);
const claseSugerida = id => /^(USDT|USDC|DAI)$/.test(id) ? 'stable' : CRIPTOS.includes(id) ? 'cripto' : ADR_AR[id] || esAccionBYMA(id) ? 'accion' : 'cedear';

/** Último precio de un activo hasta una fecha: [fecha, precio, fuente], o null (nucleo.js). */
function precioEn(id, fecha) { return precioEnDe(S.d, id, fecha); }
const opsCuenta = (id, hasta) => INV().ops.filter(o => o.cuenta === id && o.fecha <= hasta);
function ymSaldo(c, ym, exacto) { return ymSaldoDe(S.d, c, ym, exacto); }
function tenencias(c, fecha, exacto) { return tenenciasDe(S.d, c, fecha, exacto); }
/** Precio en revisión de un cedear (nucleo.js): un salto del precio que no explican los splits cargados ni la acción en EE. UU. */
function revisionPrecio(id, fecha) { return revisionPrecioDe(S.d, id, fecha, S.series?.[id]); }
/** Valor de una cuenta en una fecha: por activo, y sumado por moneda de cotización. null si no hay datos. */
function valuar(c, fecha, mep, exacto) {
  const t = tenencias(c, fecha, exacto); if (!t) return null;
  const v = { c, fecha, ym: t.ym, ARS: 0, USD: 0, items: [], sinPrecio: [], precioMasViejo: '' };
  for (const id of Object.keys(t.T).sort((a, b) => !!EFECTIVO[a] - !!EFECTIVO[b] || a.localeCompare(b))) {
    const q = t.T[id]; if (Math.abs(q) < 1e-9) continue;
    const a = activoDe(id) || { id, nombre: id, clase: 'otro', moneda: 'USD', base: 1, fuente: 'manual' };
    // Un cambio de ratio sin cargar (el cedear saltó y la acción en EE. UU. por el CCL no): se valúa en la unidad de la cantidad cargada.
    const pr = precioEn(id, fecha), rv0 = pr && a.clase === 'cedear' ? revisionPrecio(id, fecha) : null, rv = rv0 && rv0.fecha ? rv0 : null;
    const val = pr ? q * pr[1] * (rv ? rv.factor : 1) / (Number(a.base) || 1) : null;
    if (val == null) v.sinPrecio.push(id); else v[a.moneda === 'USD' ? 'USD' : 'ARS'] += val;
    if (pr && !EFECTIVO[id] && (!v.precioMasViejo || pr[0] < v.precioMasViejo)) v.precioMasViejo = pr[0];
    v.items.push({ id, a, q, pr, val, rev: rv, usd: val == null ? null : a.moneda === 'USD' ? val : val / mep });
  }
  v.totUSD = v.USD + v.ARS / mep; v.totARS = v.ARS + v.USD * mep;
  return v;
}
/** Renglones de Patrimonio de una cuenta al cierre de ym: lo que cotiza en pesos al renglón en $ y lo que cotiza en dólares al de US$; con un solo renglón, todo ahí. */
function partesPN(c, ym) {
  const rows = String(c.pn || '').split(',').map(s => s.trim()).filter(Boolean).map(id => S.d.pn.find(p => p.id === id)).filter(Boolean);
  if (!rows.length) return null;
  const mep = mepDe(ym), v = valuar(c, finMes(ym), mep, true); if (!v) return null;
  const rA = rows.find(p => p.moneda !== 'USD'), rU = rows.find(p => p.moneda === 'USD'), filas = {};
  if (rA && rU) { filas[rA.id] = v.ARS; filas[rU.id] = v.USD; } else if (rU) filas[rU.id] = v.totUSD; else filas[rA.id] = v.totARS;
  return { v, filas };
}
/** Valores de las cuentas de Inversiones conectadas al balance de ym. Reemplazan la carga a mano; sin datos, queda la carga a mano. */
function invPN(ym) {
  const r = { V: {}, info: {} }, d = invDesde();
  if (!d || ym < d || !S.d.inv) return r;
  for (const c of INV().cuentas) { const p = partesPN(c, ym); if (!p) continue; for (const id in p.filas) { r.V[id] = p.filas[id]; r.info[id] = { c, sinPrecio: p.v.sinPrecio }; } }
  return r;
}
const flujoOp = o => o.tipo === 'aporte' ? Number(o.neto) || 0 : o.tipo === 'retiro' ? -(Number(o.neto) || 0) : 0;
/** Aportes y retiros de una cuenta después de "desde" y hasta "hasta": [[fecha, monto con signo, moneda], …]. */
const flujos = (c, desde, hasta) => INV().ops.filter(o => o.cuenta === c.id && o.fecha > desde && o.fecha <= hasta && flujoOp(o)).map(o => [o.fecha, flujoOp(o), o.moneda === 'USD' ? 'USD' : 'ARS']);
/**
 * Resultado de las cuentas conectadas en ym, en pesos, para el control del balance: variación del valor menos aportes netos.
 * Los renglones en dólares se miden en dólares al MEP del cierre (lo que ya había al cierre anterior tiene su diferencia de
 * cambio en el renglón del tipo de cambio). Los aportes en pesos van por su valor (es lo que salió del banco) y los aportes en
 * dólares al MEP del cierre (salieron de otro renglón en dólares, que también se valúa así): con eso el control cierra exacto.
 */
function resultadoInvPN(ym) {
  const a = ymAdd(ym, -1), d = invDesde(); if (!d || a < d || !S.d.inv) return null;
  const mB = mepDe(ym); let r = 0, n = 0;
  for (const c of INV().cuentas) {
    const A = partesPN(c, a), B = partesPN(c, ym); if (!A || !B) continue;
    const L = flujos(c, finMes(a), finMes(ym)), unico = Object.keys(B.filas).length === 1;
    for (const id in B.filas) {
      const dU = S.d.pn.find(x => x.id === id)?.moneda === 'USD';
      const ap = L.filter(([, , mo]) => unico || (mo === 'USD') === dU).reduce((s, [, x, mo]) => s + (mo === 'USD' ? x * mB : x), 0);
      r += (B.filas[id] - (A.filas[id] || 0)) * (dU ? mB : 1) - ap;
    }
    n++;
  }
  return n ? r : null;
}
/** Hasta qué fecha cuentan los aportes de una valuación: en una cuenta por saldos, hasta el último saldo cargado (un aporte
 *  posterior todavía no está en el valor, y restarlo daría una pérdida que no existe); en las otras, hasta la fecha de la valuación. */
const hastaFlujos = (c, v) => c.modo === 'saldos' && v.ym && finMes(v.ym) < v.fecha ? finMes(v.ym) : v.fecha;
/** Resultado de una cuenta entre dos valuaciones, en US$: valor final − valor inicial − aportes netos (cada uno al MEP de su día). */
function resultadoCuenta(c, A, B) {
  if (!A || !B) return null;
  const ap = flujos(c, A.fecha, hastaFlujos(c, B)).reduce((s, [fe, x, mo]) => s + (mo === 'USD' ? x : x / mepEn(fe)), 0);
  return { ap, res: B.totUSD - A.totUSD - ap, base: A.totUSD };
}
/** Valuación de todas las cuentas para la pantalla: al día de hoy en el mes actual, o al cierre en un mes pasado. */
function carteraDe(ym) {
  const d = invDesde(), esHoy = ym >= hoy().slice(0, 7), fecha = esHoy ? hoy() : finMes(ym), mep = esHoy ? tcMep() : mepDe(ym);
  const a = ymAdd(ym, -1), hayA = !!d && a >= d, fA = finMes(a), mA = mepDe(a);
  const filas = INV().cuentas.slice().sort((x, y) => (x.orden || 0) - (y.orden || 0)).map(c => {
    const v = valuar(c, fecha, mep, !esHoy), A = hayA ? valuar(c, fA, mA, true) : null;
    return { c, v, A, r: resultadoCuenta(c, A, v) };
  });
  const conR = filas.filter(x => x.r);
  return { ym, esHoy, fecha, mep, filas, tot: filas.reduce((s, x) => s + (x.v ? x.v.totUSD : 0), 0), hayR: conR.length > 0,
    res: conR.reduce((s, x) => s + x.r.res, 0), ap: conR.reduce((s, x) => s + x.r.ap, 0), base: conR.reduce((s, x) => s + x.r.base, 0) };
}

/* ───────── Rendimiento (Etapa 2, F4) ───────── */
const montoUSD = (x, mo, fe) => mo === 'USD' ? x : x / mepEn(fe);
const gastosOp = o => ['comision', 'derechos', 'iva', 'otrosImp'].reduce((s, k) => s + (Number(o[k]) || 0), 0);
/**
 * Un mes de la cartera, con las cuentas que tienen valor al cierre anterior y al final del mes (o hoy, si no terminó).
 * Rendimiento de Modified Dietz: ganancia / (valor inicial + aportes ponderados por los días que estuvieron invertidos),
 * en US$ (aportes al MEP de su día) y en pesos (aportes en pesos por su valor).
 */
function rendMes(ym, memo) {
  if (memo && memo[ym]) return memo[ym];
  const K = carteraDe(ym), ini = finMes(ymAdd(ym, -1)), fin = K.fecha;
  const m = { ym, ini, fin, esHoy: K.esHoy, A: 0, B: 0, Aars: 0, Bars: 0, F: [], ing: 0, cost: 0, n: 0, faltan: [] };
  for (const x of K.filas) {
    if (!x.A || !x.v) { if (x.A) m.faltan.push(x.c.nombre); continue; }
    m.n++; m.A += x.A.totUSD; m.B += x.v.totUSD; m.Aars += x.A.totARS; m.Bars += x.v.totARS;
    for (const [fe, val, mo] of flujos(x.c, ini, hastaFlujos(x.c, x.v))) m.F.push({ fe, usd: montoUSD(val, mo, fe), ars: mo === 'USD' ? val * mepEn(fe) : val });
    for (const o of INV().ops) {
      if (o.cuenta !== x.c.id || o.fecha <= ini || o.fecha > fin) continue;
      const mo = o.moneda === 'USD' ? 'USD' : 'ARS';
      if (o.tipo === 'dividendo' || o.tipo === 'renta') m.ing += montoUSD(Number(o.neto) || 0, mo, o.fecha);
      else if (o.tipo === 'gasto') m.cost += montoUSD(Number(o.neto) || 0, mo, o.fecha);
      else if (o.tipo === 'compra' || o.tipo === 'venta') m.cost += montoUSD(gastosOp(o), mo, o.fecha);
    }
  }
  const T = Math.max(1, diasEntre(ini, fin)), suma = k => m.F.reduce((s, f) => s + f[k], 0);
  const pond = k => m.F.reduce((s, f) => s + f[k] * Math.max(0, T - diasEntre(ini, f.fe)) / T, 0);
  m.ap = suma('usd'); m.gan = m.B - m.A - m.ap; m.ganArs = m.Bars - m.Aars - suma('ars');
  const dU = m.A + pond('usd'), dA = m.Aars + pond('ars');
  m.r = m.n && dU > 0 ? m.gan / dU : null; m.rArs = m.n && dA > 0 ? m.ganArs / dA : null;
  m.precio = m.gan - m.ing + m.cost;
  if (memo) memo[ym] = m;
  return m;
}
/**
 * Rendimiento de la cartera de los meses d a h (inclusive): ganancia y su descomposición, TWR encadenado en US$ y en pesos,
 * TIR (no se anualiza en menos de un año), pesos reales con el IPC y la variación del MEP como referencia.
 * Si entre un mes y el siguiente cambia el conjunto de cuentas medidas (una cuenta nueva, saldos que faltan), la diferencia
 * entre el valor final de uno y el inicial del otro se toma como un aporte al comienzo del mes: no es ganancia.
 */
function rendPeriodo(d, h, memo) {
  const meses = [];
  for (let k = d; k <= h; k = ymAdd(k, 1)) { const m = rendMes(k, memo); if (m.n) meses.push(m); }
  if (!meses.length) return null;
  const p = meses[0], u = meses[meses.length - 1], sum = k => meses.reduce((s, m) => s + m[k], 0);
  const enc = k => meses.reduce((x, m) => x * (1 + (m[k] || 0)), 1) - 1;
  const cf = [[p.ini, -p.A]];
  let entradas = 0;
  meses.forEach((m, i) => {
    if (i) { const dif = m.A - meses[i - 1].B; if (Math.abs(dif) > 0.5) { entradas += dif; cf.push([m.ini, -dif]); } }
    for (const f of m.F) cf.push([f.fe, -f.usd]);
  });
  cf.push([u.fin, u.B]); cf.sort((a, b) => a[0].localeCompare(b[0]));
  const dias = diasEntre(p.ini, u.fin), x = tir(cf);
  const ipc = cfg().ipc || {}, conIPC = [];
  for (const m of meses) { if (ipc[m.ym] == null) break; conIPC.push(m); }
  const infl = conIPC.reduce((s, m) => s * (1 + ipc[m.ym] / 100), 1) - 1, nomIPC = conIPC.reduce((s, m) => s * (1 + (m.rArs || 0)), 1) - 1;
  const mepI = mepDe(ymAdd(p.ym, -1)), mepF = u.esHoy ? tcMep() : mepDe(u.ym);
  return { d: p.ym, h: u.ym, meses, A: p.A, B: u.B, ap: sum('ap'), entradas, gan: sum('gan'), ing: sum('ing'), cost: sum('cost'), precio: sum('precio'),
    twr: enc('r'), twrArs: enc('rArs'), dias, anual: dias >= 365, tir: x == null ? null : dias >= 365 ? x : Math.pow(1 + x, dias / 365) - 1,
    real: conIPC.length ? (1 + nomIPC) / (1 + infl) - 1 : null, infl: conIPC.length ? infl : null, ipcHasta: conIPC.length ? conIPC[conIPC.length - 1].ym : '',
    ipcCompleto: conIPC.length === meses.length, mep: mepF / mepI - 1, faltan: [...new Set(meses.flatMap(m => m.faltan))] };
}
/**
 * Costo promedio ponderado (PPP) por activo de una cuenta por operaciones, hasta una fecha: en la moneda del activo y en US$
 * (cada compra al MEP de su día). El saldo inicial entra a valor de mercado de ese día. Una venta saca costo a precio promedio
 * y deja el resultado realizado en US$. Es informativo: para impuestos puede corresponder otro método.
 */
function costosCuenta(c, fecha) {
  const R = {};
  if (c.modo === 'saldos') return R;
  const L = ordenOps(opsCuenta(c.id, fecha));
  for (const o of L) {
    const id = o.activo, q = Number(o.cantidad) || 0;
    // Cambio de ratio o split: multiplica la cantidad y deja el costo total (el PPP se divide); no hay resultado realizado.
    if (o.tipo === 'split') { const f = factorOp(o); if (id && f && R[id]) R[id].q *= f; continue; }
    if (!id || EFECTIVO[id] || !q || !['inicial', 'compra', 'venta'].includes(o.tipo)) continue;
    const a = activoDe(id) || { moneda: 'USD', base: 1 }, mA = a.moneda === 'USD' ? 'USD' : 'ARS', mo = o.moneda === 'USD' ? 'USD' : 'ARS', mep = mepEn(o.fecha);
    const r = R[id] || (R[id] = { q: 0, orig: 0, usd: 0, realUSD: 0, sinCosto: false });
    if (o.tipo === 'venta') {
      if (r.q > 0) { const v = Math.min(q, r.q), k = v / r.q, cU = r.usd * k; r.realUSD += montoUSD(Number(o.neto) || 0, mo, o.fecha) * v / q - cU; r.usd -= cU; r.orig -= r.orig * k; }
      r.q = Math.max(0, r.q - q);
      continue;
    }
    let orig;
    if (o.tipo === 'inicial') { const pr = Number(o.precio) || (precioEn(id, o.fecha) || [])[1]; if (!pr) { r.sinCosto = true; r.q += q; continue; } orig = q * pr / (Number(a.base) || 1); }
    else { const n = Number(o.neto) || 0; orig = mo === mA ? n : mA === 'USD' ? n / mep : n * mep; }
    r.q += q; r.orig += orig; r.usd += mA === 'USD' ? orig : orig / mep;
  }
  return R;
}

/* ───────── Vista: Inversiones ───────── */
function vInversiones() {
  const ym = S.ym, d = invDesde(), el = $('#v-inversiones');
  if (!S.cedears && S.d.inv?.activos?.some(x => x.clase === 'cedear')) cargarCedears();
  if (!S.d.inv || !d) { el.innerHTML = '<div class="card"><h2>Inversiones</h2><p class="mut" style="margin-top:8px">Falta actualizar el servidor para usar Inversiones.</p></div>'; return; }
  if (ym < d) {
    el.innerHTML = `<div class="card"><h2>Inversiones</h2><p class="mut" style="margin-top:8px">La medición arranca con las tenencias al ${fechaNum(finMes(d))}, a valor de mercado. Lo anterior no se reconstruye.</p>
      <button class="btn" data-act="pn-ir" data-ym="${esc(d)}">Ir a ${esc(ymNom(d))}</button></div>`;
    return;
  }
  const K = carteraDe(ym), { fecha, mep } = K, hay = K.filas.some(x => x.v);
  // Los cedears con un salto de precio o un cambio de ratio pendiente piden su serie: confirma el cambio y da la fecha exacta.
  const conSalto = K.esHoy ? [...new Set(K.filas.flatMap(x => x.v ? x.v.items.filter(i => i.a.clase === 'cedear' && revisionPrecio(i.id, fecha)?.falta).map(i => i.id) : []))] : [];
  pedirSeries(idsSeries().concat(conSalto, K.esHoy ? ratiosPendientesDe(S.d, S.cedears?.cambios || [], hoy()).map(x => x.activo) : []));
  const sinPrecio = [...new Set(K.filas.flatMap(x => x.v ? x.v.sinPrecio : []))];
  const viejos = K.esHoy ? [...new Set(K.filas.flatMap(x => x.v ? x.v.items.filter(i => i.pr && !EFECTIVO[i.id] && (new Date(fecha) - new Date(i.pr[0])) / 864e5 > 4).map(i => i.id) : []))] : [];
  const faltan = K.filas.filter(x => x.c.modo === 'saldos' && !ymSaldo(x.c, ym, true)).map(x => x.c.nombre);
  const masViejo = K.filas.reduce((m, x) => x.v && x.v.precioMasViejo && (!m || x.v.precioMasViejo < m) ? x.v.precioMasViejo : m, '');
  motorCtxSync();
  const VR = K.esHoy ? resumenVer([...new Set(K.filas.flatMap(x => x.v ? x.v.items.filter(i => !EFECTIVO[i.id]).map(i => i.id) : []))]) : '';
  if (esPC()) { el.innerHTML = inversionesPC(ym, K, { hay, sinPrecio, viejos, faltan, masViejo, d, VR }); return; }
  let h = `<div class="grid2"><div><div class="hero"><span class="est${hay && !sinPrecio.length ? ' ok' : ' open'}">${K.esHoy ? 'Hoy, ' + fechaNum(fecha) : 'Cierre al ' + fechaNum(fecha)}</span><div class="lbl0">Inversiones</div>
    <div class="big num">${hay ? usd(K.tot) : '—'}</div><div class="lbl">${hay ? ars(K.tot * mep) + ' · ' : ''}MEP ${ars(mep)}</div>
    <div class="kpis"><div><span>Aportes netos del mes</span><b>${K.hayR ? usd(K.ap) : '—'}</b></div>
    <div><span>Resultado del mes</span><b class="${K.hayR ? (K.res >= 0 ? 'c-pos' : 'c-neg') : ''}">${K.hayR ? usd(K.res) + (K.base > 0 ? ' · ' + pct1(K.res / K.base) : '') : '—'}</b></div>
    <div><span>Precios</span><b>${masViejo ? 'al ' + ddmm(masViejo) : '—'}</b></div></div></div>`;
  if (VR) h += VR.replace('class="card verres"', 'class="card verres" style="margin-top:16px"');
  const bR = balanceReciente(ym), M = evalMetas(ym, bR), R = hay ? alertasInv(ym, K, M, bR) : null;
  if (R) h += politicaCard(R.Pol, 'margin-top:16px') + (K.esHoy ? aporteCard(aporteMes(ym, bR, M), M, 'margin-top:16px') : '');
  h += cartelFondo('margin-top:16px');
  if (!hay) h += `<div class="alert info" style="margin-top:16px"><div><b>Para empezar:</b> cargá las tenencias al ${fechaNum(finMes(d))}. En las cuentas por operaciones, un "Saldo inicial" por cada activo y otro por el efectivo en pesos (ARS) y en dólares (USD). En las cuentas por saldos, la cantidad de cada activo al cierre del mes.</div></div>`;
  if (sinPrecio.length) h += `<div class="alert" style="margin-top:16px"><div><b>Sin precio:</b> ${esc(sinPrecio.join(', '))}. No suman en la valuación: cargá el precio en Precios o revisá la fuente del activo.</div></div>`;
  if (viejos.length) h += `<div class="alert" style="margin-top:16px"><div><b>Precios de hace más de 4 días:</b> ${esc(viejos.join(', '))}. Probá "Actualizar ahora" o revisá la fuente.</div></div>`;
  if (faltan.length && (!K.esHoy || Number(hoy().slice(8)) >= 25)) h += `<div class="alert" style="margin-top:16px"><div><b>Faltan los saldos de ${esc(ymNom(ym))}:</b> ${esc(faltan.join(', '))}. Si una cuenta está vacía, guardala en cero.</div></div>`;
  h += `<p class="small mut" style="margin:12px 2px 0">${K.hayR ? 'Resultado = valor al cierre − valor al cierre anterior − aportes netos, en US$ (cada aporte al MEP de su día). Incluye precios, rentas, dividendos, comisiones y el efecto del dólar en lo que está en pesos.' : 'El resultado del mes se calcula desde el segundo cierre: hace falta el valor al cierre anterior.'}</p>`;
  h += (R ? alertasCard(R) : '') + metasCard(ym, M, bR, K) + rendCard(ym) + (hay ? diagCard(ym) : '') + precioCard(K) + cuentasInvCard() + `</div><div>`;
  for (const x of K.filas) h += cuentaInvCard(x, K);
  el.innerHTML = h + '</div></div>';
}
const ymAbrev = ym => ymCorto(ym) + ' ' + ym.slice(2, 4);
const clSigno = x => x == null || !isFinite(x) ? '' : x >= 0 ? 'c-pos' : 'c-neg';
/** Tarjeta de rendimiento: mes, año y desde el inicio (TWR y TIR), de dónde viene la ganancia, pesos reales y el detalle por mes. */
/**
 * Cuánto del resultado del mes es el canje (CCL contra MEP): los cedears siguen al CCL y la app los valúa al MEP, así que una suba del
 * canje con la acción quieta aparece como ganancia. Con los cedears que había al empezar el mes: valor × (canje final / inicial − 1).
 * Aproximado (no mira lo comprado en el mes); no cambia ningún total. null sin cedears o sin el CCL guardado de los dos días.
 */
function canjeMes(ym) {
  const cclDe = f => { const cs = S.d.cotizaciones || []; for (let i = cs.length - 1; i >= 0; i--) { const c = cs[i]; if (!c.fecha || c.fecha > f) continue; return Number(c.ccl) > 0 && diasEntre(c.fecha, f) <= 7 ? Number(c.ccl) : null; } return null; };
  const K = carteraDe(ym), ini = finMes(ymAdd(ym, -1)), fin = K.fecha;
  let v = 0; for (const x of K.filas) if (x.A) for (const i of x.A.items) if (i.a.clase === 'cedear' && i.usd > 0) v += i.usd;
  const c0 = cclDe(ini), c1 = cclDe(fin), m0 = mepEn(ini), m1 = mepEn(fin);
  if (!(v > 0) || !c0 || !c1 || !(m0 > 0) || !(m1 > 0)) return null;
  const k0 = c0 / m0, k1 = c1 / m1;
  return { usd: v * (k1 / k0 - 1), k0: k0 - 1, k1: k1 - 1, base: v, ini, fin };
}
function rendCard(ym) {
  const d = invDesde(), ini = d ? ymAdd(d, 1) : ''; if (!d || ym < ini) return '';
  const memo = {}, anio = ym.slice(0, 4) + '-01';
  const P = [['Mes', rendPeriodo(ym, ym, memo)], ['En el año', rendPeriodo(anio > ini ? anio : ini, ym, memo)], ['Desde el inicio', rendPeriodo(ini, ym, memo)]].filter(x => x[1]);
  if (!P.length) return '';
  const [nY, Y] = P.find(x => x[0] === 'En el año') || P[P.length - 1], u = Y.meses[Y.meses.length - 1], todo = P[P.length - 1][1];
  let h = `<div class="card" style="margin-top:16px"><h2>Rendimiento<small>en US$</small></h2>
    <table class="tbl inv"><tr><th>Período</th><th class="r">Resultado</th><th class="r">TWR</th><th class="r">TIR</th></tr>
    ${P.map(([n, R]) => `<tr><td>${n}<div class="small mut">${R.d === R.h ? esc(ymAbrev(R.d)) : esc(ymAbrev(R.d) + ' a ' + ymAbrev(R.h))}</div></td>
      <td class="r num ${clSigno(R.gan)}">${usd(R.gan)}</td><td class="r num ${clSigno(R.twr)}">${pct1(R.twr)}</td>
      <td class="r num">${R.tir == null ? '—' : `<span class="${clSigno(R.tir)}">${pct1(R.tir)}</span>` + (R.anual ? '<div class="small mut">anual</div>' : '')}</td></tr>`).join('')}</table>
    <h3 style="margin:16px 0 4px">${nY === 'En el año' ? 'El año' : 'Desde el inicio'}: de dónde viene</h3>
    <table class="tbl inv"><tr><td>Valor al ${fechaNum(Y.meses[0].ini)}</td><td class="r num">${usd(Y.A)}</td></tr>
    <tr><td>Aportes netos<div class="small mut">Cada uno al MEP de su día.</div></td><td class="r num">${usd(Y.ap)}</td></tr>
    ${Math.abs(Y.entradas) > 0.5 ? `<tr><td>Cuentas que se sumaron o que no tienen datos<div class="small mut">No es ganancia: cambia lo que se mide.</div></td><td class="r num">${usd(Y.entradas)}</td></tr>` : ''}
    <tr><td>Rentas y dividendos</td><td class="r num">${usd(Y.ing)}</td></tr>
    <tr><td>Comisiones e impuestos</td><td class="r num">${usd(Y.cost >= 0.5 ? -Y.cost : 0)}</td></tr>
    <tr><td>Precio y tipo de cambio<div class="small mut">En las cuentas por saldos incluye los intereses.</div></td><td class="r num ${clSigno(Y.precio)}">${usd(Y.precio)}</td></tr>
    <tr><td><b>Valor ${u.esHoy ? 'hoy' : 'al ' + fechaNum(u.fin)}</b></td><td class="r num"><b>${usd(Y.B)}</b></td></tr></table>`;
  const L = ['En pesos: <b class="' + clSigno(Y.twrArs) + '">' + pct1(Y.twrArs) + '</b>'];
  if (Y.infl != null) L.push('inflación' + (Y.ipcCompleto ? '' : ' hasta ' + esc(ymNom(Y.ipcHasta).toLowerCase())) + ': ' + pct1(Y.infl), 'en pesos reales' + (Y.ipcCompleto ? '' : ' (hasta ese mes)') + ': <b class="' + clSigno(Y.real) + '">' + pct1(Y.real) + '</b>');
  else L.push('todavía no está el IPC del período (el INDEC lo publica a mediados del mes siguiente)');
  L.push('dólar MEP: ' + pct1(Y.mep));
  h += `<p class="small" style="margin:10px 0 0">${L.join(' · ')}</p>`;
  if (Y.faltan.length) h += `<div class="alert" style="margin-top:10px"><div>Sin datos al cierre de algún mes: ${esc(Y.faltan.join(', '))}. Ese mes la cuenta no entra en el rendimiento: cargá sus saldos.</div></div>`;
  const Cj = P[0][0] === 'Mes' ? canjeMes(ym) : null;
  if (Cj && Math.abs(Cj.usd) >= 0.5) h += `<p class="small" style="margin:6px 0 0"><b>Canje en el mes:</b> ${usdS(Cj.usd)} del resultado del mes es el CCL contra el MEP (de ${pct1(Cj.k0)} a ${pct1(Cj.k1)}), no la acción: los cedears siguen al CCL y acá se valúan al MEP. <span class="mut">Con los cedears del ${fechaNum(Cj.ini)} (${usd(Cj.base)}); ya está dentro del resultado.</span></p>`;
  if (todo.meses.length > 1) h += `<details style="margin-top:10px"><summary class="small" style="cursor:pointer">Por mes (${todo.meses.length})</summary><table class="tbl inv" style="margin-top:6px">
    <tr><th>Mes</th><th class="r">Aportes</th><th class="r">Resultado</th><th class="r">TWR</th></tr>
    ${todo.meses.slice().reverse().map(m => `<tr><td>${esc(ymAbrev(m.ym))}<div class="small mut">${usd(m.B)}</div></td><td class="r num">${usd(m.ap)}</td><td class="r num ${clSigno(m.gan)}">${usd(m.gan)}</td><td class="r num">${pct1(m.r)}</td></tr>`).join('')}</table></details>`;
  return h + `<p class="small mut" style="margin:10px 0 0"><b>TWR:</b> rendimiento de la cartera, sin el efecto de cuándo se aportó (Modified Dietz por mes, encadenado); sirve para comparar. <b>TIR:</b> rendimiento de la plata de la familia, con el efecto de cuándo y cuánto se aportó; en menos de un año no se anualiza.</p></div>`;
}
/* ───────── Metas, alertas y diagnóstico (Etapa 2, F5) ───────── */
const umbrales = () => umbralesDe(S.d); // nucleo.js: los mismos umbrales que usa el servidor
const NOM_CLASE = Object.fromEntries(CLASES.concat([['efectivo', 'Efectivo']]));
const POL_ESTADO = { bajoMin: 'debajo del mínimo', bajoObj: 'debajo del objetivo', enBanda: 'en banda', sobreMax: 'arriba del máximo', fuera: 'fuera de la política' };
const metasCfg = () => cfg().metas || {};
/** Renglones del balance que pueden respaldar una meta: disponibilidades e inversiones. */
const pnAsignables = () => S.d.pn.filter(p => p.tipo === 'liquidez' || p.tipo === 'inversion').sort((a, b) => (a.orden || 0) - (b.orden || 0));
/** Metas guardadas; si todavía no hay, el fondo de emergencia (con todas las disponibilidades) y los gastos previsibles (nucleo.js). */
const metasLista = () => metasListaDe(S.d);
/** Último balance con saldos hasta ym (mira hasta 3 meses atrás). */
/**
 * El último balance con saldos cargados a mano (hasta 4 meses atrás). Las cuentas de inversión conectadas se valúan solas todos los
 * meses: un mes que solo tiene eso todavía no es un balance (sin las disponibilidades, el fondo de emergencia daría cero). Si ningún
 * mes tiene saldos a mano, el más nuevo con algo.
 */
function balanceReciente(ym) {
  let primero = null;
  for (let y = ym, i = 0; i < 4; i++, y = ymAdd(y, -1)) {
    const b = balance(y); if (!b.hay) continue;
    if (conSaldos(y)) return b;
    primero = primero || b;
  }
  return primero;
}
/** ¿El balance de ym tiene saldos cargados a mano? (y no solo las cuentas de inversión, que se valúan solas) */
const conSaldos = ym => { const V = S.d.pnv[ym] || {}; return Object.keys(V).some(k => V[k] != null && V[k] !== ''); };
const mesesHasta = (ym, f) => (Number(f.slice(0, 4)) * 12 + Number(f.slice(5, 7))) - (Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)));
/** Aporte mensual para llegar a "falta" en n meses: sin rendimiento, o con una tasa real anual de escenario. */
function aporteMensual(actual, objetivo, n, tasa) {
  if (!(n > 0)) return null;
  if (!tasa) return Math.max(0, objetivo - actual) / n;
  const i = Math.pow(1 + tasa, 1 / 12) - 1, k = Math.pow(1 + i, n);
  return Math.max(0, (objetivo - actual * k) * i / (k - 1));
}
/** Cuánto vale cada meta con el balance b: lo asignado de cada renglón (en la moneda de la meta), avance y aporte mensual necesario. */
function evalMetas(ym, b) {
  b = b || balanceReciente(ym); if (!b) return null;
  const comp = comparables(ym, 3), esen = promedio(y => tot(y).ess, comp) || 0, nE = metasCfg().emergenciaMeses || 6;
  // Lo apartado y las cuotas, al cierre del balance que se mide (no al mes que se mira)
  const fondos = previsiblesDe(b.ym), cuotas = cuotasProx(b.ym);
  const enMon = (v, de, a) => de === a ? v : a === 'USD' ? v / b.mep : v * b.mep;
  const L = metasLista().map(m => {
    const mon = m.tipo === 'emergencia' || m.tipo === 'previsibles' ? 'ARS' : m.moneda === 'ARS' ? 'ARS' : 'USD';
    const fuentes = Object.entries(m.asig || {}).map(([id, pc]) => { const p = S.d.pn.find(x => x.id === id), v = b.V[id]; return p && Number(pc) > 0 ? { id, nombre: p.nombre, pc: Number(pc), valor: v == null ? 0 : enMon(v, p.moneda === 'USD' ? 'USD' : 'ARS', mon) * Number(pc) / 100 } : null; }).filter(Boolean);
    const asignado = fuentes.reduce((s, f) => s + f.valor, 0);
    let objetivo = Number(m.objetivo) || 0;
    if (m.tipo === 'emergencia') objetivo = esen * nE;
    if (m.tipo === 'previsibles') objetivo = fondos;
    return Object.assign({}, m, { mon, fuentes, asignado, actual: asignado, objetivo, esen, nE });
  });
  // El fondo de emergencia es lo que queda de lo asignado a emergencia y a previsibles después de las tarjetas a pagar, las cuotas
  // que caen el mes que viene y lo apartado para gastos previsibles (etapa 6): la plata de las vacaciones no es fondo ni plata para invertir.
  const pv = L.find(m => m.tipo === 'previsibles'), em = L.find(m => m.tipo === 'emergencia');
  if (em) { em.resta = { tj: b.tj, cuotas, previsibles: fondos, dePrevisibles: pv ? pv.asignado : 0 }; em.actual = em.asignado + em.resta.dePrevisibles - b.tj - cuotas - fondos; }
  return L.map(m => {
    const n = m.fecha ? mesesHasta(ym, m.fecha) : null, falta = Math.max(0, m.objetivo - m.actual);
    return Object.assign(m, { falta, avance: m.objetivo > 0 ? m.actual / m.objetivo : null, n,
      mensual: m.fecha && falta > 0 ? aporteMensual(m.actual, m.objetivo, n, 0) : null, mensualTasa: m.fecha && falta > 0 && Number(m.tasa) ? aporteMensual(m.actual, m.objetivo, n, Number(m.tasa) / 100) : null });
  });
}
/** Cuotas de tarjeta que caen el mes siguiente al cierre de ym, de compras hechas hasta ym: se pagan con la plata que hay hoy. */
function cuotasProx(ym) { const s = ymAdd(ym, 1); let t = 0; for (const m of S.d.movs) if (m.tipo === 'gasto' && cuotaKN(m.cuota) && m.fecha.slice(0, 7) === s && ymCompra(m) <= ym) t += m.monto; return t; }
/** Lo apartado y no gastado de los fondos anuales del presupuesto al cierre de ym. */
const previsiblesDe = ym => fondosHasta(ym).reduce((s, x) => s + Math.max(0, x.apartado - x.anio), 0);
/**
 * Lo que respalda el fondo de emergencia y los previsibles en el balance b, por moneda: lo asignado a esas dos metas menos las
 * tarjetas a pagar (el saldo del balance) y las cuotas que caen el mes siguiente. Todavía sin restar lo apartado para previsibles.
 */
function respaldoDe(b) {
  const r = { ars: 0, usd: 0, cuotas: cuotasProx(b.ym) };
  for (const m of metasLista()) if (m.tipo === 'emergencia' || m.tipo === 'previsibles') for (const [id, pc] of Object.entries(m.asig || {})) {
    const p = S.d.pn.find(x => x.id === id), v = b.V[id]; if (!p || v == null || !(Number(pc) > 0)) continue;
    r[p.moneda === 'USD' ? 'usd' : 'ars'] += v * Number(pc) / 100;
  }
  for (const o of pnTarjetas(b.ym)) { r.ars -= b.V[o.idA] || 0; r.usd -= b.V[o.idU] || 0; }
  r.ars -= r.cuotas;
  return r;
}
/**
 * El aporte del mes con el balance b (el último con saldos): cuánta plata hay para repartir y adónde va (aporteDe de nucleo.js).
 * El monto sale del balance, no del ahorro: lo que crecieron las disponibilidades netas de tarjetas desde el balance anterior, con
 * los dólares al mismo MEP y sumando lo que ya pasó a las cuentas de inversión, más lo que ya pasaba de la meta del fondo de
 * emergencia. Con el fondo completo es "disponibilidades − meta del fondo − previsibles − tarjetas"; con el primer balance (no hay
 * anterior) es solo eso. null sin política o sin balance.
 */
function aporteMes(ym, b, M) {
  const P = politicaCfgDe(S.d); if (!P || !b || !b.hay || !conSaldos(b.ym) || !M || !S.d.inv) return null;
  const E = M.find(m => m.tipo === 'emergencia'); if (!E) return null;
  // El balance anterior, solo si tiene saldos cargados: sin las disponibilidades de ese cierre no se puede medir la plata nueva
  const a = ymAdd(b.ym, -1), A = (!pnDesde() || a >= pnDesde()) && conSaldos(a) ? balance(a) : null;
  const RB = respaldoDe(b), G = RB.ars + RB.usd * b.mep, prevB = previsiblesDe(b.ym), N = G - prevB, meta = E.esen > 0 ? E.esen * E.nE : 0;
  let flujo = 0, dPrev = 0, T = 0, GA = null;
  if (A) { const RA = respaldoDe(A); GA = RA.ars + RA.usd * b.mep; T = aportesAnotadosDe(S.d, finMes(a), finMes(b.ym), b.mep).ars; flujo = G - GA + T; dPrev = prevB - previsiblesDe(a); }
  const F0 = N - (flujo - dPrev), sobra = meta > 0 ? Math.max(0, F0 - meta) : 0, monto = red2(flujo + sobra);
  const mepH = tcMep() || b.mep, K = carteraLiteDe(S.d, hoy(), mepH, { series: S.series || {} });
  const ctx = { mep: mepH, ccl: Number(S.d.tc?.ccl) || 0, esen: E.esen, nE: E.nE, fondo: F0, fondoPesos: RB.ars - prevB - (monto - dPrev), prevMes: red2(dPrev), hoy: hoy() };
  const R = aporteDe(S.d, K, ctx, monto); if (!R) return null;
  const desde = finMes(b.ym), an = aportesAnotadosDe(S.d, desde, hoy() > desde ? hoy() : desde, mepH), largoUSD = R.largo / mepH;
  return { b, A, primer: !A, provisorio: b.ym >= hoy().slice(0, 7), monto, flujo, sobra, T, G, GA, dPrev, prevB, fondoAntes: F0, fondo: N, meta, E, R, K, ctx, mep: mepH,
    largoUSD, anotadoUSD: an.usd, anotadoN: an.n, cubierto: aporteCubierto(an.usd, largoUSD) };
}
/** Control del aporte: en los tres últimos meses cerrados con balance, la plata nueva que dio el balance contra el ahorro del mes. null si no hay tres. */
function controlAporte(ymB) {
  const L = [];
  for (let y = ymB, i = 0; i < 8 && L.length < 3; i++, y = ymAdd(y, -1)) {
    if (!cerrado(y)) continue;
    const a = ymAdd(y, -1); if (pnDesde() && a < pnDesde()) break;
    const B = balance(y), A = balance(a); if (!B.hay || !A.hay) break;
    const RB = respaldoDe(B), RA = respaldoDe(A);
    L.push({ ym: y, flujo: RB.ars + RB.usd * B.mep - (RA.ars + RA.usd * B.mep) + aportesAnotadosDe(S.d, finMes(a), finMes(y), B.mep).ars, ahorro: tot(y).bal });
  }
  if (L.length < 3) return null;
  const flujo = L.reduce((t, x) => t + x.flujo, 0), ahorro = L.reduce((t, x) => t + x.ahorro, 0);
  return { meses: L.map(x => x.ym).reverse(), flujo, ahorro, lejos: Math.abs(flujo - ahorro) > 0.2 * Math.abs(ahorro) };
}
/** Cuenta donde conviene anotar un renglón del aporte: la cripto que no es cedear, donde ya está o en el primer exchange; lo demás, en el broker. */
function cuentaAporte(r, K) {
  const P = politicaCfgDe(S.d), C = INV().cuentas.filter(c => c.activa !== false).sort((x, y) => (x.orden || 0) - (y.orden || 0)); if (!C.length) return null;
  const act = !r.espera && r.activos && r.activos[0], a = act ? activoDe(act.id) : null;
  if (a && a.clase !== 'cedear' && r.destino === 'cripto') {
    const en = K.activos[a.id] ? Object.keys(K.activos[a.id].cuentas).sort((x, y) => K.activos[a.id].cuentas[y] - K.activos[a.id].cuentas[x])[0] : '';
    return C.find(c => c.id === en) || C.find(c => custodiaDe(P, c) === 'exchange') || C.find(c => custodiaDe(P, c) !== 'broker') || C[0];
  }
  return C.find(c => custodiaDe(P, c) === 'broker') || C[0];
}
const AP_NOM = { previsibles: 'Gastos previsibles', 'emergencia-pesos': 'Fondo de emergencia · en pesos con tasa', 'emergencia-dolares': 'Fondo de emergencia · en dólares', emergencia: 'Fondo de emergencia' };
const claseMin = n => n.toLowerCase().replace(/^argentina/, 'Argentina');
/** Nombre de un renglón del aporte: "Índices amplios → SPY", "Argentina → espera en dólares". */
function apNombre(r, P) {
  if (AP_NOM[r.destino]) return AP_NOM[r.destino];
  const n = id => (P.clases.find(c => c.id === id) || { n: id }).n, acts = (r.activos || []).map(a => a.id + (a.falta ? ' (sumalo en Análisis)' : '')).join(' o ');
  if (r.espera) return n(r.de) + ' → ' + (r.espera === 'minimo' ? 'se junta en dólares' : 'espera en dólares');
  if (r.destino === 'dolares') return n('dolares');
  return n(r.destino) + (r.de ? ' (lo de ' + claseMin(n(r.de)) + ')' : '') + (acts ? ' → ' + acts : '');
}
/**
 * Tarjeta "Aporte del mes" (Inversiones): el monto que sale del balance y su reparto, renglón por renglón, con el activo sugerido
 * y el motivo. "Anotar como aporte" abre la operación cargada (cuenta y monto) para confirmar. Al lado, el ahorro del último mes
 * cerrado como control, la meta de largo plazo y, si una clase se fue de su banda, el rebalanceo.
 */
function aporteCard(Ap, M, est) {
  if (!Ap) return '';
  const R = Ap.R, b = Ap.b, P = politicaCfgDe(S.d), mesB = ymNom(b.ym).toLowerCase(), m1 = x => numS(x, 1).replace(/,0$/, '');
  let h = `<div class="card pol ap"${est ? ` style="${est}"` : ''}><h2>Aporte del mes<small>balance de ${esc(mesB)}</small></h2>`;
  const fondoTxt = Ap.E.esen > 0 ? `El fondo de emergencia cubre ${m1(Ap.fondo / Ap.E.esen)} meses de ${Ap.E.nE}` : 'Todavía no se puede medir el fondo de emergencia (faltan meses cerrados)';
  if (Ap.primer) h += `<p class="small mut" style="margin-top:0">Es el primer balance: se reparte solo lo que pasa de la meta del fondo de emergencia (disponibilidades menos tarjetas, cuotas del mes que viene, previsibles y la meta). Desde el próximo balance, la plata nueva del mes.</p>`;
  else h += `<p class="small mut" style="margin-top:0">Plata nueva desde el balance de ${esc(ymNom(Ap.A.ym).toLowerCase())}: las disponibilidades menos tarjetas y cuotas del mes que viene pasaron de ${ars(Ap.GA)} a ${ars(Ap.G)}${Math.abs(Ap.T) >= 1 ? `, y ${ars(Math.abs(Ap.T))} ya ${Ap.T < 0 ? 'volvieron de' : 'pasaron a'} las cuentas de inversión` : ''}${Ap.sobra >= 1 ? `. Se suma lo que ya pasaba de la meta del fondo (${ars(Ap.sobra)})` : ''}.</p>`;
  if (Math.abs(Ap.monto) < 1) return h + `<p class="small" style="margin:0"><b>Con este balance no hay plata para repartir.</b> ${fondoTxt}${Ap.E.esen > 0 && Ap.fondo < Ap.meta ? `: lo que entre va primero ahí (faltan ${ars(Ap.meta - Ap.fondo)})` : ''}.</p>${aporteControlH(Ap, M)}${rebalanceoH(Ap)}</div>`;
  h += `<div class="ap-m"><b class="num">${ars(Ap.monto)}</b><span class="small mut">${Ap.monto < 0 ? 'salieron' : 'para repartir'} · ${usd(Math.abs(Ap.monto) / Ap.mep)} al MEP de hoy</span></div>`;
  for (const r of R.renglones) {
    const c = r.grupo === 'largo' && r.monto > 0 ? cuentaAporte(r, Ap.K) : null, nom = apNombre(r, P);
    h += `<div class="brow fijo"><span class="n">${esc(nom)}</span><span class="v num"><b>${ars(r.monto)}</b>${r.grupo === 'largo' ? ' · ' + usd(r.usd) : ''}</span></div>
      <p class="small mut" style="margin:-4px 0 ${c ? 4 : 10}px">${esc(r.motivo)}</p>${c ? `<button class="lnk ap-b" data-act="ap-anotar" data-c="${esc(c.id)}" data-m="${r.monto}" data-n="${esc('Aporte de ' + mesB.split(' ')[0] + ': ' + nom)}">Anotar como aporte en ${esc(c.nombre)}</button>` : ''}`;
  }
  h += `<p class="small" style="margin:8px 0 0">A previsibles <b>${ars(R.previsibles)}</b> · a emergencia <b>${ars(R.emergencia)}</b> · a invertir <b>${ars(R.largo)}</b>.${R.largo > 0.5 ? ` Anotado desde el balance: ${usd(Ap.anotadoUSD)} de ${usd(Ap.largoUSD)}${Ap.cubierto ? ' ✓' : ''}.` : ''}</p>`;
  if (R.largo > 0.5 && R.renglones.some(r => r.espera)) h += `<p class="small mut" style="margin:4px 0 0">Lo que espera o se junta se anota igual: pasa a la cuenta de inversión en dólares y queda ahí hasta que haya qué comprar.</p>`;
  if (Ap.provisorio) h += `<p class="small mut" style="margin:4px 0 0">El mes no terminó: el reparto se confirma con los saldos del cierre.</p>`;
  return h + aporteControlH(Ap, M) + rebalanceoH(Ap) + '</div>';
}
/** El control del aporte: el ahorro del último mes cerrado, la comparación a tres meses y lo que pide la meta de largo plazo. */
function aporteControlH(Ap, M) {
  const uc = comparables(ymAdd(Ap.b.ym, 1), 1)[0], C = controlAporte(Ap.b.ym), larga = (M || []).find(m => m.tipo === 'largo' && m.mensual != null);
  let h = '<p class="small mut" style="margin:10px 0 0"><b>Control:</b> ' + (uc ? `el ahorro de ${esc(ymNom(uc).toLowerCase())} (último mes cerrado) fue de ${ars(tot(uc).bal)}.` : 'todavía no hay un mes cerrado para comparar con el ahorro.');
  if (C) h += C.lejos ? ` <b>En los últimos tres meses cerrados el balance dio ${ars(C.flujo)} de plata nueva y el ahorro sumó ${ars(C.ahorro)}: se alejan más de 20%.</b> Revisá si faltan gastos o saldos por cargar.` : ` En los últimos tres meses cerrados el balance dio ${ars(C.flujo)} y el ahorro sumó ${ars(C.ahorro)}: coinciden dentro del 20%.`;
  else h += ' La comparación a tres meses aparece cuando haya tres meses cerrados con balance.';
  h += '</p>';
  if (larga) h += `<p class="small mut" style="margin:4px 0 0">Para “${esc(larga.nombre)}” hacen falta ${fmtMon(larga.mensualTasa != null ? larga.mensualTasa : larga.mensual, larga.mon)} por mes${larga.mensualTasa != null ? ' (con ' + String(larga.tasa).replace('.', ',') + '% real anual)' : ' (sin rendimiento)'}; con este balance van ${larga.mon === 'USD' ? usd(Ap.largoUSD) : ars(Ap.R.largo)} al largo plazo.</p>`;
  return h;
}
/** Rebalanceo (rebalanceoDe de nucleo.js): qué hacer con una clase arriba de su máximo y con las que están debajo del mínimo. */
function rebalanceoH(Ap) {
  const B = rebalanceoDe(S.d, Ap.K, { hoy: hoy() }); if (!B || (!B.ventas.length && !B.bajos.length)) return '';
  const L = [];
  for (const v of B.ventas) {
    const base = `${esc(v.n)} está en ${pcP(v.peso)} (máximo ${pcP(v.max)})`;
    if (v.venderUSD > 0.5) L.push(`${base}: vender ${usd(v.venderUSD)}${v.accion === 'diluir' ? ' (un tercio del exceso; lleva seis cierres de mes arriba)' : ''} y pasarlos a ${esc(yLista(v.a.map(x => claseMin(x.n) + ' (' + usd(x.usd) + ')')))}. Costo estimado de vender y comprar: ${usd(v.costoUSD)}.`);
    else L.push(`${base}: no se compra más${v.accion === 'diluir' ? `; los aportes la diluyen. Lleva ${v.meses} cierre${v.meses === 1 ? '' : 's'} de mes arriba: a los seis, vender el exceso (${usd(v.excesoUSD)}) en tres tramos` : ' y no se vende (lo elegido)'}.`);
  }
  for (const x of B.bajos) L.push(`A ${esc(claseMin(x.n))} le faltan ${usd(x.faltaUSD)} para su objetivo: se completa con aportes${x.conCompra ? '' : ' cuando el motor marque COMPRAR'}; no se vende otra clase para llegar.`);
  return `<h3 style="margin:14px 0 4px">Rebalanceo</h3>${L.map(t => `<p class="small" style="margin:0 0 6px">${t}</p>`).join('')}`;
}
/** Mes, resumen: el ahorro del mes al lado de lo que dio el balance y adónde va. '' sin política o sin el balance del mes. */
function aporteMesLinea(ym) {
  if (!politicaCfgDe(S.d) || !S.d.inv || (pnDesde() && ym < pnDesde())) return '';
  const b = balance(ym); if (!b.hay) return '';
  const Ap = aporteMes(ym, b, evalMetas(ym, b)); if (!Ap) return '';
  const t = tot(ym), R = Ap.R;
  return `${t.bal < 0 ? 'Déficit' : 'Ahorro'} del mes: ${ars(t.bal)}. ` + (Math.abs(Ap.monto) < 1 ? 'Con el balance no hay plata para repartir' + (Ap.primer ? ' (es el primero: se reparte lo que pasa de la meta del fondo).' : '.')
    : `Por el balance ${Ap.monto < 0 ? 'salieron' : 'hay'} ${ars(Math.abs(Ap.monto))}${Ap.monto < 0 ? '' : ' para repartir'}: a previsibles ${ars(R.previsibles)}, a emergencia ${ars(R.emergencia)}, a invertir ${ars(R.largo)}.`);
}
/**
 * Escenario de la venta del lote con el plan de la política (Config.politica.lote; sin política, lo recomendado): con el valor del
 * balance, primero completa los gastos previsibles y el fondo de emergencia, y el resto entra al largo plazo de una vez o en cuotas
 * (planLoteDe de nucleo.js). Las fechas de las cuotas son "si se cobrara hoy" hasta que se cargue la fecha de cobro en Ajustes
 * (Config.politica.lote.cobro): con ella son las de verdad y el servidor avisa el día de cada una.
 */
function loteEscenario(b, M, K) {
  const L = metasCfg().lote || {}, p = S.d.pn.find(x => x.id === (L.pn || '')) || S.d.pn.find(x => x.tipo === 'bien' && /lote/i.test(x.nombre));
  if (!p || !b || b.V[p.id] == null) return p ? { p, sinValor: true } : null;
  const usdL = p.moneda === 'USD' ? b.V[p.id] : b.V[p.id] / b.mep, meta = (M || []).find(m => m.id === L.meta) || null;
  const em = (M || []).find(m => m.tipo === 'emergencia'), conFondo = !!(em && em.esen > 0), pvObj = em && em.resta ? em.resta.previsibles : 0;
  // Si lo que hay no cubre ni lo apartado para previsibles, primero se completa eso; después, el fondo hasta su meta
  const faltaPrev = conFondo ? Math.max(0, Math.min(pvObj, -em.actual)) : 0, faltaEm = conFondo ? Math.max(0, em.objetivo - Math.max(0, em.actual)) : 0;
  const Pl = politicaCfgDe(S.d) || politicaCon(null), plan = planLoteDe(Pl, usdL, { faltaPrevUSD: faltaPrev / b.mep, faltaEmergUSD: faltaEm / b.mep, fecha: Pl.lote.cobro || hoy() });
  plan.cobrado = !!Pl.lote.cobro;
  const fondoCon = conFondo ? (em.actual + (plan.previsiblesUSD + plan.emergenciaUSD) * b.mep) / em.esen : null;
  return { p, usd: usdL, meta, plan, fondoCon, cartera: K ? K.tot : null, metaCon: meta && meta.objetivo > 0 ? (meta.actual + (meta.mon === 'USD' ? plan.largoUSD : plan.largoUSD * b.mep)) / meta.objetivo : null };
}
/** El plan del lote en una frase por paso. */
function lotePlanH(E) {
  const Pl = E.plan, m1 = x => numS(x, 1).replace(/,0$/, ''), completa = Pl.previsiblesUSD + Pl.emergenciaUSD >= 0.5;
  let t = `Con el valor del balance (${usd(E.usd)})`;
  if (!Pl.emergenciaPrimero) t += ', todo va al largo plazo.';
  else if (!completa) t += ', el fondo de emergencia y los previsibles ya están completos: todo va al largo plazo.';
  else t += `: primero ${Pl.previsiblesUSD >= 0.5 ? usd(Pl.previsiblesUSD) + ' completan los gastos previsibles y ' + usd(Pl.emergenciaUSD) + ' van al' : usd(Pl.emergenciaUSD) + ' completan el'} fondo de emergencia${E.fondoCon != null ? ' (queda en ' + m1(E.fondoCon) + ' meses)' : ''}; ${Pl.largoUSD >= 0.5 ? `quedan <b>${usd(Pl.largoUSD)}</b> para el largo plazo` : 'no queda nada para el largo plazo'}.`;
  if (Pl.largoUSD >= 0.5) t += Pl.cuotas.length ? ` ${Pl.ahoraUSD >= 0.5 ? 'Entran ' + usd(Pl.ahoraUSD) + ' al cobrar y el resto' : 'Entra'} en ${Pl.cuotas.length} cuotas mensuales de ${usd(Pl.cuotas[0].usd)}, cada una repartida según la política (${Pl.cobrado ? 'cobrado el ' + esc(fechaNum(Pl.fecha)) : 'si se cobrara hoy'}: del ${esc(fechaNum(Pl.cuotas[0].fecha))} al ${esc(fechaNum(Pl.cuotas[Pl.cuotas.length - 1].fecha))}${Pl.cobrado ? '; el celular avisa el día de cada una' : ''}). Mientras esperan, quedan en dólares en la cuenta donde se cobre y no cuentan para el máximo de dólares del largo plazo.`
    : ' Entran de una vez al cobrar, repartidos según la política.';
  return t;
}
const fmtMon = (v, mon) => mon === 'USD' ? usd(v) : ars(v);
function metasCard(ym, M, b, K) {
  if (!M) return `<div class="card" style="margin-top:16px"><h2>Metas</h2><p class="small mut" style="margin-top:0">Hacen falta los saldos del balance (Patrimonio) para medir las metas.</p></div>`;
  const usado = {};
  for (const m of M) for (const f of m.fuentes) usado[f.id] = (usado[f.id] || 0) + f.pc;
  const exceso = Object.keys(usado).filter(id => usado[id] > 100.0001).map(id => S.d.pn.find(p => p.id === id)?.nombre || id);
  let h = `<div class="card" style="margin-top:16px"><h2>Metas<small>según el balance de ${esc(ymNom(b.ym).toLowerCase())}</small></h2>`;
  if (exceso.length) h += `<div class="alert" style="margin-bottom:10px"><div>Asignado por más del 100%: ${esc(exceso.join(', '))}. Revisá las metas que usan ese renglón.</div></div>`;
  for (const m of M) {
    const sinObj = !(m.objetivo > 0), w = m.avance == null ? 0 : Math.max(0, Math.min(100, m.avance * 100));
    const det = m.tipo === 'emergencia' ? `${m.nE} meses de gastos esenciales (${ars(m.esen)} por mes)${m.esen > 0 ? ' · cubre ' + (m.actual / m.esen).toFixed(1).replace('.', ',') + ' meses' : ''}. Lo asignado menos las tarjetas a pagar, las cuotas del mes que viene y lo apartado para gastos previsibles.`
      : m.tipo === 'previsibles' ? 'Lo apartado y no gastado de los fondos anuales del presupuesto. Conviene que esté en algo líquido.'
      : (m.fecha ? 'Para ' + esc(ymNom(m.fecha).toLowerCase()) + (m.n > 0 ? ' (faltan ' + m.n + ' meses)' : ' (la fecha ya pasó)') : 'Sin fecha');
    h += `<div class="brow" data-act="meta-ed" data-id="${esc(m.id)}"><span class="n">${esc(m.nombre)}</span><span class="v num">${fmtMon(m.actual, m.mon)} <span class="mut">/ ${sinObj ? (m.tipo === 'previsibles' ? 'sin fondos' : 'sin objetivo') : fmtMon(m.objetivo, m.mon)}</span></span>
      <span class="track"><i class="${m.tipo === 'emergencia' && m.esen && m.actual < m.esen * 3 ? 'w' : ''}" style="width:${w}%"></i></span></div>
      <p class="small mut" style="margin:-4px 0 10px">${det}${m.avance != null ? ' · ' + pct(m.avance) : ''}${m.falta > 0 && !sinObj ? ' · falta ' + fmtMon(m.falta, m.mon) : ''}${m.mensual != null ? ' · aporte necesario ' + fmtMon(m.mensual, m.mon) + ' por mes sin rendimiento' + (m.mensualTasa != null ? ' (' + fmtMon(m.mensualTasa, m.mon) + ' con ' + String(m.tasa).replace('.', ',') + '% real anual, escenario)' : '') : ''}${m.fuentes.length ? '' : ' · <b>sin cuentas asignadas</b>'}</p>`;
  }
  h += `<button class="btn sec full" data-act="meta-ed" data-id="">Agregar meta</button>`;
  const E = loteEscenario(b, M, K);
  if (E) {
    const largas = M.filter(m => m.tipo === 'largo' || m.tipo === 'otra');
    h += `<h3 style="margin:16px 0 4px">Venta de ${esc(E.p.nombre)} (escenario)</h3>`;
    if (E.sinValor) h += `<p class="small mut" style="margin:0">Falta el valor del lote en el balance.</p>`;
    else h += `<p class="small" style="margin:0">${lotePlanH(E)}${E.plan.largoUSD >= 0.5 ? ` La cartera de inversiones pasaría de ${usd(E.cartera || 0)} a <b>${usd((E.cartera || 0) + E.plan.largoUSD)}</b>${E.meta && E.metaCon != null ? ` y la meta "${esc(E.meta.nombre)}" de ${pct(E.meta.avance)} a <b>${pct(E.metaCon)}</b>` : ''}.` : ''} El plan se cambia en Ajustes, "Política de inversión".</p>
      ${largas.length ? `<label class="f" for="lote-meta">Meta que respalda</label><select id="lote-meta" data-on="lote-meta"><option value="">Ninguna</option>${largas.map(m => `<option value="${esc(m.id)}" ${E.meta?.id === m.id ? 'selected' : ''}>${esc(m.nombre)}</option>`).join('')}</select>` : '<p class="small mut">Agregá una meta de largo plazo para ver cómo la cambia la venta.</p>'}`;
  }
  return h + `<p class="small mut" style="margin:10px 0 0">El aporte necesario no supone rendimiento (criterio conservador); el de la tasa elegida es solo un escenario. Tocá una meta para editarla.</p></div>`;
}
/** La cartera resumida de nucleo.js, a la fecha y con el MEP de la pantalla: la misma valuación que usa el motor. */
const carteraLite = K => carteraLiteDe(S.d, K.fecha, K.mep, { exacto: !K.esHoy, series: S.series || {} });
/** Porcentaje con un decimal si hace falta (2,5%): las bandas de la política. */
const pcP = x => x == null || !isFinite(x) ? '—' : String(Math.round(x * 1000) / 10).replace('.', ',') + '%';
const CUSTODIA_NOM = { broker: 'un broker con custodia en Caja de Valores', exchange: 'un exchange', presta: 'una plataforma que presta los fondos' };
/**
 * Alertas de la política (Config.politica), cada una con qué hacer: clases fuera de su banda y una acción sobre su tope (sobre el
 * largo plazo), y plataformas y stablecoins sobre su tope (sobre el patrimonio financiero del balance b, por tipo de custodia).
 */
function alertasPolitica(Pol, L, porSub, b) {
  const P = Pol.P, A = [], T = Pol.totalUSD, w = txt => A.push({ nivel: 'w', txt });
  if (T > 0) {
    const atras = Pol.clases.filter(c => c.estado === 'bajoMin' || c.estado === 'bajoObj').sort((x, y) => x.desvio - y.desvio)[0];
    for (const c of Pol.clases) {
      const base = `${esc(c.n)} pesa ${pcP(c.peso)} del largo plazo`;
      if (c.estado === 'sobreMax' && c.id === 'dolares') w(`${base}; el máximo es ${pcP(c.max)}: no sumar dólares. El aporte va a los índices amplios y lo que espera de más (${usd(c.desvio)}) entra en las clases debajo de su objetivo cuando el motor marque COMPRAR.`);
      else if (c.estado === 'sobreMax') w(`${base}; el máximo es ${pcP(c.max)}: ` + (P.sobre === 'vender' ? `vender ${usd(c.desvio)}${atras ? ' y pasarlos a ' + esc(atras.n.toLowerCase()) : ''}.`
        : 'no comprar más; el aporte va al resto.' + (P.sobre === 'diluir' ? ` Si en seis meses sigue arriba, vender el exceso (${usd(c.desvio)}).` : '')));
      else if (c.estado === 'bajoMin') w(`${base}; el mínimo es ${pcP(c.min)}: faltan ${usd(c.lugarObj)} para el objetivo. Se completa con el aporte${c.id === 'indices' || c.id === 'dolares' ? '' : ' y con lo que el motor marque COMPRAR'}; no se vende otra clase para llegar.`);
      else if (c.estado === 'fuera') A.push({ nivel: 'i', txt: `${esc(yLista(c.activos.map(x => x.id)))} (${usd(c.valor)}) no entra${c.activos.length > 1 ? 'n' : ''} en ninguna clase de la política.` });
    }
    // Una acción (cedear de empresa, ETF que no es índice amplio o acción argentina): el cedear en pesos y su especie en dólares son la misma
    for (const g of Object.values(porSub)) {
      const ids = g.ids.slice().sort(), lp = ids.reduce((t, id) => t + (Pol.activos[id] ? Pol.activos[id].usd : 0), 0), a = activoDe(ids[0]) || {}, cl = Pol.activos[ids[0]]?.clase;
      if ((a.clase === 'cedear' || a.clase === 'accion') && (cl === 'acciones' || cl === 'argentina') && lp / T > P.topes.accion + 0.0005)
        w(`${esc(yLista(ids))}${ids.length > 1 ? ' (la misma acción, en pesos y en dólares) son' : ' es'} el ${pcP(lp / T)} del largo plazo; el tope para una acción es ${pcP(P.topes.accion)}: no comprar más (${usd(lp - P.topes.accion * T)} arriba del tope).`);
    }
  }
  const fin = b && b.fin > 0 ? b.fin / b.mep : 0;
  if (!(fin > 0)) { if (L.totalUSD > 0) A.push({ nivel: 'i', txt: 'Los topes por plataforma se miden sobre el patrimonio financiero: hacen falta los saldos del balance (Patrimonio).' }); return A; }
  const Cu = custodiasDe(S.d, L, P, fin), de = ' del patrimonio financiero' + (b.ym !== String(L.fecha).slice(0, 7) ? ` (balance de ${esc(ymNom(b.ym).toLowerCase())})` : '');
  for (const c of Cu.cuentas) if (c.pasa) w(`${esc(c.nombre)} tiene el ${pcP(c.peso)}${de}; el tope para ${CUSTODIA_NOM[c.tipo]} es ${pcP(c.tope)}: no sumar ahí y pasar ${usd(c.excesoUSD)} a otra custodia.`);
  if (Cu.exchanges.pasa) w(`Los exchanges suman el ${pcP(Cu.exchanges.peso)}${de}; el tope entre todos es ${pcP(Cu.exchanges.tope)}: sobran ${usd(Cu.exchanges.excesoUSD)}. La cripto nueva va al broker, en cedears de ETF de bitcoin o de ether.`);
  if (Cu.stable.pasa) w(`Las stablecoins son el ${pcP(Cu.stable.peso)}${de}; el tope es ${pcP(Cu.stable.tope)}: pasar ${usd(Cu.stable.excesoUSD)} a dólares en el banco o en el broker.`);
  return A;
}
/**
 * Composición de la cartera de inversiones y alertas de concentración y liquidez. La valuación es la de nucleo.js (carteraLiteDe),
 * la misma del motor. Sin Config.politica: dato y umbral (Config.inversiones.umbrales). Con política: cada alerta dice qué hacer.
 */
function alertasInv(ym, K, M, b) {
  const U = umbrales(), A = [], L = carteraLite(K), T = L.totalUSD, porAct = {}, porClase = L.clases, porMon = L.monedas, porSub = {};
  for (const id of Object.keys(L.activos)) {
    const x = L.activos[id], a = activoDe(id) || {}; porAct[id] = x.usd;
    // La concentración se mide por la empresa de fondo: el cedear en pesos y su especie en dólares (X y XD) son la misma acción
    const k = a.clase === 'cedear' && a.subyacente ? 'sub:' + String(a.subyacente).toUpperCase() : id, g = porSub[k] || (porSub[k] = { v: 0, ids: [] });
    g.v += x.usd; g.ids.push(id);
  }
  const Pol = politicaDe(S.d, L);
  const pc = x => pct(x), sup = (n, x, u, que, son) => A.push({ nivel: 'w', txt: `${n} ${son ? 'son' : 'es'} el ${pc(x)} de la cartera de inversiones; el umbral configurado${que ? ' para ' + que : ''} es ${pc(u)}.` });
  if (Pol) A.push(...alertasPolitica(Pol, L, porSub, b));
  else if (T > 0) {
    for (const g of Object.values(porSub)) if (g.v / T > U.activo) sup(yLista(g.ids.sort()) + (g.ids.length > 1 ? ' (la misma acción, en pesos y en dólares)' : ''), g.v / T, U.activo, 'un activo', g.ids.length > 1);
    for (const c of INV().cuentas.slice().sort((x, y) => (x.orden || 0) - (y.orden || 0))) if ((L.plataformas[c.id] || 0) / T > U.plataforma) sup(c.nombre, L.plataformas[c.id] / T, U.plataforma, 'una plataforma');
    if ((porClase.cripto || 0) / T > U.cripto) sup('Cripto (sin stablecoins)', porClase.cripto / T, U.cripto);
    const dAR = ['bono', 'on', 'letra'].reduce((t, k) => t + (porClase[k] || 0), 0);
    if (dAR / T > U.deudaAR) sup('La deuda argentina (bonos, ON y letras)', dAR / T, U.deudaAR);
  }
  for (const x of pagosProximos(15)) A.push({ nivel: 'i', txt: `${x.id} paga el ${fechaNum(x.f)} (o el día hábil siguiente): ${x.moneda === 'USD' ? usd2(x.monto) : ars(x.monto)} por ${cant(x.vn)} nominales (renta ${x.moneda === 'USD' ? usd2(x.renta) : ars(x.renta)}${x.amort > 0.005 ? ', amortización ' + (x.moneda === 'USD' ? usd2(x.amort) : ars(x.amort)) : ''}).` });
  A.unshift(...avisosRatio());
  A.push(...avisosReglas(), ...avisosCedears());
  const em = (M || []).find(m => m.tipo === 'emergencia'), pv = (M || []).find(m => m.tipo === 'previsibles');
  if (em && em.esen > 0) { const mc = em.actual / em.esen; if (mc < 3) A.unshift({ nivel: 'x', txt: `El fondo de emergencia cubre ${mc.toFixed(1).replace('.', ',')} meses de gastos esenciales: menos de 3.` }); else if (mc < em.nE) A.unshift({ nivel: 'w', txt: `El fondo de emergencia cubre ${mc.toFixed(1).replace('.', ',')} meses; la meta es ${em.nE}.` }); }
  if (b && pv && b.liq < b.tj + pv.objetivo) A.unshift({ nivel: 'w', txt: `Las disponibilidades (${ars(b.liq)}) no cubren las tarjetas a pagar (${ars(b.tj)}) más lo apartado y no gastado de los fondos anuales (${ars(pv.objetivo)}).` });
  return { A, T, porClase, porMon, porAct, U, Pol };
}
/**
 * Tarjeta "Política": una fila por clase del largo plazo, con el peso de hoy (la barra), la banda (la franja), el objetivo (la marca)
 * y lo que falta o sobra en US$. Sin Config.politica no aparece. Con los importes ocultos quedan los porcentajes.
 */
function politicaCard(Pol, est) {
  if (!Pol) return '';
  const T = Pol.totalUSD, ctas = Pol.clases.filter(c => c.estado !== 'fuera');
  let h = `<div class="card pol"${est ? ` style="${est}"` : ''}><h2>Política<small>largo plazo: ${usd(T)}</small></h2>`;
  if (!(T > 0)) return h + `<p class="small mut" style="margin:0">Todavía no hay largo plazo para medir: ${Pol.carteraUSD > 0 ? 'todo lo invertido está asignado a emergencia o a gastos previsibles (Metas).' : 'faltan las tenencias.'}</p></div>`;
  const tope = Math.min(1, Math.ceil(Math.max(...ctas.map(c => Math.max(c.max, c.peso || 0))) * 10 - 1e-9) / 10) || 1, w = x => Math.max(0, Math.min(100, x / tope * 100));
  h += `<p class="small mut" style="margin-top:0">${Pol.reservadoUSD > 0.5 ? `Lo invertido (${usd(Pol.carteraUSD)}) menos lo asignado a emergencia y a gastos previsibles (${usd(Pol.reservadoUSD)}).` : 'Todo lo invertido: ninguna cuenta de inversión está asignada a emergencia ni a gastos previsibles.'}</p>`;
  for (const c of ctas) {
    const fuera = c.estado === 'sobreMax' || c.estado === 'bajoMin';
    const dif = c.estado === 'sobreMax' ? `<b>sobran ${usd(c.desvio)}</b>` : c.estado === 'bajoMin' ? `<b>faltan ${usd(-c.desvio)}</b>` : c.estado === 'bajoObj' ? `faltan ${usd(-c.desvio)}` : c.desvio > 0.5 ? `${usd(c.desvio)} sobre el objetivo` : 'en el objetivo';
    h += `<div class="brow fijo"><span class="n">${esc(c.n)}</span><span class="v num">${pcP(c.peso)} <span class="mut">/ ${pcP(c.obj)}</span> · ${dif}</span>
      <span class="track" title="Banda de ${pcP(c.min)} a ${pcP(c.max)}; objetivo ${pcP(c.obj)}"><i class="${fuera ? 'w' : ''}" style="width:${w(c.peso)}%"></i><u style="left:${w(c.min)}%;width:${w(c.max) - w(c.min)}%"></u><b style="left:${w(c.obj)}%"></b></span></div>
      <p class="small mut" style="margin:-4px 0 10px">Banda de ${pcP(c.min)} a ${pcP(c.max)}${c.activos.length ? ' · ' + c.activos.slice(0, 4).map(x => esc(EFECTIVO[x.id] ? EFECTIVO[x.id].nombre.toLowerCase() : x.id) + ' ' + usd(x.usd)).join(', ') + (c.activos.length > 4 ? ' y ' + (c.activos.length - 4) + ' más' : '') : ''}</p>`;
  }
  const otros = Pol.clases.find(c => c.estado === 'fuera');
  return h + `<p class="small mut" style="margin:6px 0 0">La barra es el peso de hoy; la franja, la banda; la marca, el objetivo.${otros ? ` Fuera de la política: ${esc(yLista(otros.activos.map(x => x.id)))} (${usd(otros.valor)}).` : ''} Las bandas se cambian en Ajustes, "Política de inversión".</p></div>`;
}
/** La política con la cartera de hoy (para Análisis): null sin Config.politica o sin el MEP. */
function politicaHoy() {
  if (!politicaCfgDe(S.d) || !S.d.inv) return null;
  const mep = tcMep(); if (!(mep > 0)) return null;
  return politicaDe(S.d, carteraLiteDe(S.d, hoy(), mep, { series: S.series || {} }));
}
/** Línea de la tarjeta del veredicto: la clase del activo en la política, su peso contra el objetivo y el lugar que queda. */
const claseLinea = a => claseLineaEn(a, politicaHoy());
function claseLineaEn(a, Pol) {
  if (!Pol || !a) return '';
  const cl = claseDe(a, Pol.P), c = Pol.clases.find(x => x.id === cl); if (!c || c.estado === 'fuera') return '';
  const t = c.peso == null ? `objetivo ${pcP(c.obj)}; todavía no hay largo plazo cargado`
    : c.estado === 'sobreMax' ? `${pcP(c.peso)} de ${pcP(c.obj)}: arriba del máximo (${pcP(c.max)}), no comprar más`
    : c.peso < c.obj ? `${pcP(c.peso)} de ${pcP(c.obj)} (lugar para ${usd(c.lugarObj)})`
    : `${pcP(c.peso)} de ${pcP(c.obj)}: sobre el objetivo; hasta el máximo (${pcP(c.max)}) entran ${usd(c.lugarMax)}`;
  return `<p class="small mut" style="margin:6px 0 0"><b>Clase:</b> ${esc(c.n.toLowerCase().replace(/^argentina/, 'Argentina'))}, ${t}.</p>`;
}
function alertasCard(R, sinLista) {
  const { A, T, porClase, porMon, U } = R;
  let h = `<div class="card" style="margin-top:16px"><h2>${sinLista ? 'Composición' : 'Composición y alertas'}</h2>`;
  if (!sinLista) h += A.length ? A.map(a => `<div class="alert${a.nivel === 'x' ? ' dan' : a.nivel === 'i' ? ' info' : ''}" style="margin-bottom:8px"><div>${a.txt}</div></div>`).join('') : `<p class="small c-pos" style="margin-top:0">Sin alertas con ${R.Pol ? 'la política' : 'los umbrales configurados'}.</p>`;
  if (T > 0) h += `<table class="tbl inv" style="margin-top:8px"><tr><th>Clase</th><th class="r">US$</th><th class="r">%</th></tr>
    ${Object.entries(porClase).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${esc(NOM_CLASE[k] || k)}</td><td class="r num">${usd(v)}</td><td class="r num">${pct(v / T)}</td></tr>`).join('')}</table>
    <p class="small mut" style="margin:6px 0 0">Por moneda de cotización: dólares ${pct(porMon.USD / T)} · pesos ${pct(porMon.ARS / T)}.</p>`;
  h += `<details style="margin-top:10px"><summary class="small" style="cursor:pointer">${R.Pol ? 'Umbrales de antes de la política' : 'Umbrales'}</summary><div class="row" style="margin-top:8px">
    ${[['activo', 'Un activo'], ['plataforma', 'Una plataforma'], ['cripto', 'Cripto'], ['deudaAR', 'Deuda argentina']].map(([k, n]) => `<div><label class="f" for="um-${k}">${n} (%)</label><input id="um-${k}" data-um="${k}" type="text" inputmode="decimal" value="${Math.round(U[k] * 100)}"></div>`).join('')}</div>
    <p class="small mut">${R.Pol ? 'Con la política guardada, las alertas y el motor usan sus máximos y sus topes (Ajustes, "Política de inversión"). Estos umbrales solo vuelven a valer si se saca la política.' : 'Valores estándar: 20, 30, 25 y 40. Son señales para mirar, no reglas.'}</p><button class="btn sec full" data-act="umbrales-guardar">Guardar umbrales</button></details>`;
  return h + '</div>';
}
/** Una tarjeta que empieza con <div class="card"…><h2>…</h2>, plegada (Notion: lo de consulta a un clic). Recuerda si quedó abierta. */
function plegarCard(h, k, abierta) {
  const ab = S.plg && k in S.plg ? S.plg[k] : abierta;
  return h.replace(/^\s*<div class="card"[^>]*>\s*<h2>([\s\S]*?)<\/h2>/, `<details class="card plg" data-plg="${k}"${ab ? ' open' : ''}><summary><h2>$1</h2></summary>`).replace(/<\/div>\s*$/, '</details>');
}
const sinTags = t => String(t).replace(/<button[\s\S]*?<\/button>/g, '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").trim();
/* Inversiones en la computadora: cuatro cifras arriba, las alertas en una línea que se despliega (Stripe, Notion),
   las cuentas a la izquierda y, a la derecha, la composición, las metas y lo de consulta plegado. */
function inversionesPC(ym, K, X) {
  const { fecha, mep } = K, { hay, sinPrecio, viejos, faltan, masViejo, d, VR } = X;
  const bR = balanceReciente(ym), M = evalMetas(ym, bR), R = hay ? alertasInv(ym, K, M, bR) : null;
  const ini = ymAdd(d, 1), anio = ym.slice(0, 4) + '-01', Y = ym >= ini ? rendPeriodo(anio > ini ? anio : ini, ym) : null;
  const E = (M || []).find(m => m.tipo === 'emergencia'), fm = (v, mon) => mon === 'USD' ? usd(v) : '$ ' + corto(v);
  const expl = 'Resultado = valor al cierre − valor al cierre anterior − aportes netos, en US$ (cada aporte al MEP de su día). Incluye precios, rentas, dividendos, comisiones y el efecto del dólar en lo que está en pesos.';
  let h = `<div class="stat kpi4">
    <div><span>${K.esHoy ? 'Cartera hoy' : 'Cartera al ' + fechaNum(fecha)}</span><b class="num">${hay ? usd(K.tot) : '—'}</b><span>${hay ? '$ ' + corto(K.tot * mep) + ' · ' : ''}precios ${masViejo ? 'al ' + ddmm(masViejo) : '—'}</span></div>
    <div title="${esc(expl)}"><span>Resultado del mes</span><b class="num ${K.hayR ? clSigno(K.res) : ''}">${K.hayR ? usd(K.res) : '—'}</b><span>${K.hayR ? (K.base > 0 ? pct1(K.res / K.base) + ' · ' : '') + 'aportes netos ' + usd(K.ap) : 'desde el segundo cierre'}</span></div>
    <div><span>Rendimiento ${Y && anio > ini ? 'en ' + ym.slice(0, 4) : 'desde el inicio'}</span><b class="num ${Y ? clSigno(Y.twr) : ''}">${Y ? pct1(Y.twr) : '—'}</b><span>${Y ? usd(Y.gan) + ' · TIR ' + pct1(Y.tir) + ' · en US$' : 'hace falta un mes completo'}</span></div>
    <div><span>Fondo de emergencia</span><b class="num">${E && E.esen > 0 ? numS(E.actual / E.esen, 1) + ' meses' : E && E.avance != null ? pct(E.avance) : '—'}</b><span>${E && E.objetivo > 0 ? pct(E.avance) + ' de la meta · ' + fm(E.actual, E.mon) + ' de ' + fm(E.objetivo, E.mon) : 'sin meta'}</span></div></div>`;
  h += cartelFondo();
  // Alertas y avisos de datos, en una línea que se despliega
  const A = (R ? R.A.slice() : []);
  if (!hay) A.unshift({ nivel: 'i', txt: `<b>Para empezar:</b> cargá las tenencias al ${fechaNum(finMes(d))}. En las cuentas por operaciones, un "Saldo inicial" por cada activo y otro por el efectivo en pesos (ARS) y en dólares (USD). En las cuentas por saldos, la cantidad de cada activo al cierre del mes.` });
  if (sinPrecio.length) A.push({ nivel: 'w', txt: `<b>Sin precio:</b> ${esc(sinPrecio.join(', '))}. No suman en la valuación: cargá el precio en Precios o revisá la fuente del activo.` });
  if (viejos.length) A.push({ nivel: 'w', txt: `<b>Precios de hace más de 4 días:</b> ${esc(viejos.join(', '))}. Probá "Actualizar ahora" o revisá la fuente.` });
  if (faltan.length && (!K.esHoy || Number(hoy().slice(8)) >= 25)) A.push({ nivel: 'w', txt: `<b>Faltan los saldos de ${esc(ymNom(ym))}:</b> ${esc(faltan.join(', '))}. Si una cuenta está vacía, guardala en cero.` });
  const nv = { x: A.filter(a => a.nivel === 'x').length, w: A.filter(a => !a.nivel || a.nivel === 'w').length, i: A.filter(a => a.nivel === 'i').length };
  const cuenta = [nv.x && nv.x + ' importante' + (nv.x > 1 ? 's' : ''), nv.w && nv.w + ' para mirar', nv.i && nv.i + ' aviso' + (nv.i > 1 ? 's' : '')].filter(Boolean).join(' · ');
  if (A.length) {
    const ab = S.plg && 'inv-al' in S.plg ? S.plg['inv-al'] : false;
    h += `<details class="card alin ${nv.x ? 'x' : nv.w ? 'w' : 'i'}" data-plg="inv-al"${ab ? ' open' : ''}><summary><i></i><b>${A.length} alerta${A.length > 1 ? 's' : ''}</b><span class="mut">${cuenta}</span><span class="alin-t">${esc(sinTags(A[0].txt))}</span><span class="alin-v">${ab ? 'Ocultar' : 'Ver'}</span></summary>
      <div class="alin-l">${A.map(a => `<div class="alert${a.nivel === 'x' ? ' dan' : a.nivel === 'i' ? ' info' : ''}"><div>${a.txt}</div></div>`).join('')}
      <p class="small mut" style="margin:4px 0 0">${R?.Pol ? 'Las bandas y los topes se cambian en Ajustes, "Política de inversión".' : 'Los umbrales se cambian en Composición.'}</p></div></details>`;
  } else if (hay) h += `<div class="card alin ok"><i></i><b>Sin alertas</b><span class="mut">con ${R?.Pol ? 'la política' : 'los umbrales configurados'}</span></div>`;
  h += VR || '';
  // La política y, a su costado, el aporte del mes: lo que hay que hacer con la plata nueva
  const apH = R && K.esHoy ? aporteCard(aporteMes(ym, bR, M), M) : '';
  if (apH) h += `<div class="pol-ap">${politicaCard(R.Pol)}${apH}</div>`;
  // Las cuentas sin datos, juntas en una tarjeta corta
  const vacias = K.filas.filter(x => !x.v), mesN = esc(ymNom(K.ym).split(' ')[0]);
  const vac = vacias.length ? `<div class="card"><h2>Sin datos en ${esc(ymNom(ym).toLowerCase())}<small>${vacias.length} cuenta${vacias.length > 1 ? 's' : ''}</small></h2>${vacias.map(({ c }) => `<div class="pn vac"><div><b>${esc(c.nombre)}</b><div class="d mut">${c.modo === 'saldos' ? 'Por saldos: todavía no hay saldos cargados' : 'Por operaciones: empezá con el saldo inicial al ' + fechaNum(finMes(d))}</div></div>
    <div class="row">${c.modo === 'saldos' ? `<button class="btn sec" data-act="inv-saldos" data-c="${esc(c.id)}">Saldos de ${mesN}</button><button class="btn sec" data-act="inv-op" data-c="${esc(c.id)}" data-t="aporte">Aporte o retiro</button>` : `<button class="btn sec" data-act="inv-op" data-c="${esc(c.id)}">Cargar operación</button>`}</div></div>`).join('')}</div>` : '';
  h += `<div class="grid-pc inv-pc"><div>${K.filas.filter(x => x.v).map(x => cuentaInvCard(x, K)).join('')}${vac}${rendCard(ym)}</div><div>
    ${R ? (apH ? '' : politicaCard(R.Pol)) + alertasCard(R, true) : ''}${metasCard(ym, M, bR, K)}${hay ? plegarCard(diagCard(ym), 'inv-diag', !!cfg().diagnosticoInv?.texto && cfg().diagnosticoInv.ym === ym) : ''}
    ${plegarCard(precioCard(K), 'inv-precios', !!(sinPrecio.length || viejos.length))}${plegarCard(cuentasInvCard(), 'inv-cuentas', false)}</div></div>`;
  return h;
}
/** Resumen de la cartera, las metas y las alertas para Claude (diagnóstico y párrafo del análisis del mes). */
function resumenInv(ym) {
  const K = carteraDe(ym); if (!K.filas.some(x => x.v)) return null;
  const b = balanceReciente(ym), M = evalMetas(ym, b), R = alertasInv(ym, K, M, b), T = K.tot, d = invDesde(), ini = ymAdd(d, 1);
  const rp = (x, y) => { const r = ym >= ini ? rendPeriodo(x, y) : null; return r && { resultadoUSD: Math.round(r.gan), aportesUSD: Math.round(r.ap), twr: pct1(r.twr), tir: pct1(r.tir), enPesos: pct1(r.twrArs), inflacion: r.infl == null ? null : pct1(r.infl), pesosReales: r.real == null ? null : pct1(r.real), dolarMEP: pct1(r.mep) }; };
  const anio = ym.slice(0, 4) + '-01', E = loteEscenario(b, M, K);
  return { fecha: K.fecha, totalUSD: Math.round(T), mep: K.mep,
    cuentas: K.filas.filter(x => x.v).map(x => ({ cuenta: x.c.nombre, usd: Math.round(x.v.totUSD), pct: pct(x.v.totUSD / T) })),
    clases: Object.entries(R.porClase).map(([k, v]) => ({ clase: NOM_CLASE[k] || k, pct: pct(v / T) })), monedas: { dolares: pct(R.porMon.USD / T), pesos: pct(R.porMon.ARS / T) },
    activosPrincipales: Object.entries(R.porAct).sort((a, c) => c[1] - a[1]).slice(0, 8).map(([id, v]) => ({ activo: id, clase: activoDe(id)?.clase, pct: pct(v / T) })),
    alertas: R.A.map(a => a.txt), umbrales: Object.fromEntries(Object.entries(R.U).map(([k, v]) => [k, pct(v)])),
    politica: R.Pol && R.Pol.totalUSD > 0 ? { largoPlazoUSD: Math.round(R.Pol.totalUSD), sinEmergenciaNiPrevisiblesUSD: Math.round(R.Pol.reservadoUSD),
      clases: R.Pol.clases.map(c => ({ clase: c.n, peso: pcP(c.peso), objetivo: pcP(c.obj), banda: pcP(c.min) + ' a ' + pcP(c.max), estado: POL_ESTADO[c.estado] || c.estado, desvioUSD: Math.round(c.desvio) })) } : null,
    rendimiento: { mes: rp(ym, ym), anio: rp(anio > ini ? anio : ini, ym) },
    metas: (M || []).map(m => ({ meta: m.nombre, tipo: m.tipo, moneda: m.mon, objetivo: Math.round(m.objetivo), actual: Math.round(m.actual), avance: m.avance == null ? null : pct(m.avance), fecha: m.fecha || null, aporteMensualNecesario: m.mensual == null ? null : Math.round(m.mensual) })),
    ventaLote: E && !E.sinValor ? { valorUSD: Math.round(E.usd), destino: E.plan.emergenciaPrimero ? 'primero completa el fondo de emergencia y los previsibles; el resto, al largo plazo (decidido)' : 'todo al largo plazo (decidido)',
      completaEmergenciaYPrevisiblesUSD: Math.round(E.plan.previsiblesUSD + E.plan.emergenciaUSD), alLargoPlazoUSD: Math.round(E.plan.largoUSD), entraAlCobrarUSD: Math.round(E.plan.ahoraUSD), cuotasMensuales: E.plan.cuotas.length,
      carteraConLoteUSD: Math.round(T + E.plan.largoUSD), metaQueRespalda: E.meta?.nombre || null } : null,
    faltanDatos: [...new Set(K.filas.flatMap(x => x.v ? x.v.sinPrecio : []))].concat(K.filas.filter(x => x.c.modo === 'saldos' && !ymSaldo(x.c, ym, true) && !K.esHoy).map(x => 'saldos de ' + x.c.nombre)) };
}
function diagCard(ym) {
  const D = cfg().diagnosticoInv;
  let h = `<div class="card" style="margin-top:16px"><h2>Diagnóstico con Claude${D?.texto ? `<small>${esc(ymNom(D.ym || ym).toLowerCase())} · ${esc(ddmm(fechaLocal(D.fecha)))}</small>` : ''}</h2>`;
  if (D?.texto) h += `<div class="claude">${esc(tapar(D.texto))}</div>`;
  else h += `<p class="small mut" style="margin-top:0">Claude analiza la composición, los riesgos, el resultado y las metas, y dice qué haría con la cartera.</p>`;
  return h + (S.d.iaLista ? `<button class="btn sec full" style="margin-top:10px" data-act="inv-diag" data-ym="${esc(ym)}">${D?.texto ? 'Pedir uno nuevo' : 'Pedir diagnóstico'}</button>` : '') + '</div>';
}
/* Formulario de una meta (en la hoja de abajo). */
function abrirMeta(id) {
  const m = metasLista().find(x => x.id === id);
  S.fi = m ? Object.assign({ k: 'meta' }, JSON.parse(JSON.stringify(m)), { asig: Object.assign({}, m.asig) }) : { k: 'meta', id: '', tipo: 'largo', nombre: '', objetivo: '', moneda: 'USD', fecha: '', tasa: '', asig: {} };
  S.fi.nE = metasCfg().emergenciaMeses || 6;
  fiRender(); abrirSheet();
}
function metaFormHtml(f) {
  const otras = {};
  for (const m of metasLista()) if (m.id !== f.id) for (const [id, pc] of Object.entries(m.asig || {})) otras[id] = (otras[id] || 0) + Number(pc || 0);
  const fija = f.tipo === 'emergencia' || f.tipo === 'previsibles';
  let h = `<div class="hd"><h2>${f.id ? 'Meta: ' + esc(f.nombre) : 'Nueva meta'}</h2><button class="ibtn" data-act="cerrar" aria-label="Cerrar">✕</button></div>`;
  if (!fija) h += `<label class="f" for="mt-n">Nombre</label><input id="mt-n" type="text" value="${esc(f.nombre)}" placeholder="Ej.: largo plazo, auto nuevo">
    <div class="row"><div><label class="f" for="mt-t">Tipo</label><select id="mt-t">${optsDe([['largo', 'Largo plazo'], ['otra', 'Otra']], f.tipo)}</select></div>
    <div><label class="f" for="mt-m">Moneda</label><select id="mt-m">${optsDe([['USD', 'US$'], ['ARS', 'Pesos']], f.moneda || 'USD')}</select></div></div>
    <div class="row"><div><label class="f" for="mt-o">Objetivo</label><input id="mt-o" type="text" inputmode="decimal" value="${esc(f.objetivo)}" placeholder="0"></div>
    <div><label class="f" for="mt-f">Para (mes)</label><input id="mt-f" type="month" value="${esc(f.fecha || '')}"></div></div>
    <label class="f" for="mt-r">Tasa real anual para el escenario, en % (opcional)</label><input id="mt-r" type="text" inputmode="decimal" value="${esc(f.tasa || '')}" placeholder="Ej.: 3">`;
  else if (f.tipo === 'emergencia') h += `<label class="f" for="mt-e">Meses de gastos esenciales</label><input id="mt-e" type="text" inputmode="numeric" value="${esc(f.nE)}">`;
  else h += `<p class="small mut" style="margin-top:0">El objetivo sale solo: lo apartado y no gastado de los fondos anuales del presupuesto.</p>`;
  h += `<h3 style="margin:16px 0 4px">Qué la respalda</h3><p class="small mut" style="margin-top:0">Porcentaje de cada renglón del balance asignado a esta meta. Entre todas las metas, un renglón no puede pasar del 100%.</p>
    ${pnAsignables().map(p => `<div class="pn"><div>${esc(p.nombre)}<div class="d mut">${p.tipo === 'liquidez' ? 'Disponibilidad' : 'Inversión'} · en otras metas ${Math.round(otras[p.id] || 0)}%</div></div>
      <input type="text" inputmode="decimal" data-mt="${esc(p.id)}" value="${f.asig[p.id] ? esc(f.asig[p.id]) : ''}" placeholder="0" aria-label="Porcentaje de ${esc(p.nombre)}" style="max-width:80px"></div>`).join('')}
    <div class="row" style="margin-top:18px"><button class="btn" data-act="meta-guardar">Guardar</button>${f.id && !fija ? '<button class="btn sec" data-act="meta-borrar">Borrar</button>' : ''}</div>`;
  return h;
}
function guardarMeta(borrar) {
  const f = S.fi; if (!f || f.k !== 'meta') return;
  const v = s => $(s)?.value;
  const M = metasCfg(), lista = metasLista().map(m => Object.assign({}, m));
  if (borrar) {
    if (!f.confBorrar) { f.confBorrar = true; const b2 = $('[data-act="meta-borrar"]'); if (b2) { b2.textContent = 'Sí, borrar'; b2.classList.add('dan'); } return; }
    const nueva = Object.assign({}, M, { lista: lista.filter(m => m.id !== f.id) });
    if (nueva.lote?.meta === f.id) nueva.lote = Object.assign({}, nueva.lote, { meta: '' });
    encolar('saveConfig', ['metas', nueva], { msg: 'Meta borrada' }); cerrarSheet(); return;
  }
  const asig = {};
  for (const el of $$('[data-mt]')) { const x = String(el.value).trim() === '' ? 0 : parseMonto(el.value); if (isNaN(x) || x < 0 || x > 100) { toast('Revisá el porcentaje de ' + (S.d.pn.find(p => p.id === el.dataset.mt)?.nombre || '')); return; } if (x) asig[el.dataset.mt] = x; }
  const otras = {};
  for (const m of lista) if (m.id !== f.id) for (const [id, pc] of Object.entries(m.asig || {})) otras[id] = (otras[id] || 0) + Number(pc || 0);
  const pasa = Object.keys(asig).find(id => asig[id] + (otras[id] || 0) > 100.0001);
  if (pasa) { toast((S.d.pn.find(p => p.id === pasa)?.nombre || pasa) + ' quedaría asignado por más del 100%'); return; }
  const m = { id: f.id || 'mt' + Date.now().toString(36), tipo: f.tipo, nombre: f.nombre, asig };
  let nE = M.emergenciaMeses || 6;
  if (f.tipo === 'emergencia') { nE = Number(v('#mt-e')); if (!(nE >= 1 && nE <= 24)) { toast('Los meses van de 1 a 24'); return; } }
  else if (f.tipo !== 'previsibles') {
    Object.assign(m, { nombre: String(v('#mt-n') || '').trim(), tipo: v('#mt-t') === 'otra' ? 'otra' : 'largo', moneda: v('#mt-m') === 'ARS' ? 'ARS' : 'USD', objetivo: parseMonto(v('#mt-o')), fecha: v('#mt-f') || '' });
    const t = String(v('#mt-r') || '').trim(); m.tasa = t ? parseMonto(t) : '';
    if (!m.nombre) { toast('Falta el nombre'); return; }
    if (!(m.objetivo > 0)) { toast('Falta el objetivo'); return; }
    if (m.fecha && !/^\d{4}-\d{2}$/.test(m.fecha)) { toast('Revisá el mes'); return; }
    if (m.tasa !== '' && !(m.tasa > -10 && m.tasa < 30)) { toast('Revisá la tasa'); return; }
  }
  const i = lista.findIndex(x => x.id === m.id);
  if (i >= 0) lista[i] = m; else lista.push(m);
  encolar('saveConfig', ['metas', Object.assign({}, M, { emergenciaMeses: nE, lista })], { msg: 'Meta guardada' });
  cerrarSheet();
}
function cuentaInvCard(x, K) {
  const { c, v, r } = x, saldos = c.modo === 'saldos', ops = INV().ops.filter(o => o.cuenta === c.id).sort((a, b) => b.fecha.localeCompare(a.fecha) || String(b.creado || '').localeCompare(String(a.creado || '')));
  let h = `<div class="card"><h2>${esc(c.nombre)}<small>${saldos ? 'por saldos' : 'por operaciones'}${v ? ' · ' + usd(v.totUSD) : ''}</small></h2>`;
  const C = !saldos && v ? costosCuenta(c, v.fecha) : {};
  const cc = i => { const r = C[i.id]; return r && r.q > 0 && !r.sinCosto && r.usd > 0 ? r : null; };
  const costoDe = i => cc(i).usd * i.q / cc(i).q;
  if (!v) h += `<p class="small mut" style="margin-top:6px">${saldos ? 'Todavía no hay saldos cargados.' : 'Todavía no hay operaciones. Empezá con el saldo inicial al ' + fechaNum(finMes(invDesde())) + '.'}</p>`;
  else {
    h += `${v.ym && v.ym !== K.ym ? `<p class="small mut" style="margin:4px 0 0">Saldos de ${esc(ymNom(v.ym))}.</p>` : ''}<table class="tbl inv" style="margin-top:8px"><tr><th>Activo</th><th class="r">Cantidad</th><th class="r">Precio</th><th class="r">US$</th></tr>
      ${v.items.map(i => `<tr><td><b>${esc(i.id)}</b>${!EFECTIVO[i.id] && verDe(i.id) ? ' ' + verChip(verDe(i.id)) : ''}<div class="small mut">${esc(i.a.nombre || '')}${cc(i) ? ' · PPP ' + precioTxt(cc(i).orig / cc(i).q * (Number(i.a.base) || 1), i.a.moneda) : ''}</div></td><td class="r num">${cant(i.q)}</td>
        <td class="r num">${EFECTIVO[i.id] ? '—' : i.pr ? precioTxt(i.pr[1], i.a.moneda) + `<div class="small mut">${ddmm(i.pr[0])}${Number(i.a.base) > 1 ? ' · c/' + i.a.base : ''}</div>` + (i.rev ? `<div class="small"><span class="tag w" style="margin-left:0" title="El precio saltó el ${ddmm(i.rev.fecha)} y la acción en EE. UU. no: se valúa a ${precioTxt(i.pr[1] * i.rev.factor, i.a.moneda)}, en la unidad de la cantidad cargada: precio en revisión">en revisión</span></div>` : '') : '<span class="c-neg">sin precio</span>'}</td>
        <td class="r num">${i.usd == null ? '—' : usd(i.usd)}${cc(i) && i.usd != null ? `<div class="small ${clSigno(i.usd - costoDe(i))}">${pct1(i.usd / costoDe(i) - 1)}</div>` : ''}</td></tr>`).join('')}
      <tr><td><b>Total</b></td><td></td><td></td><td class="r num"><b>${usd(v.totUSD)}</b></td></tr></table>`;
    const conC = v.items.filter(i => cc(i) && i.usd != null), cT = conC.reduce((s2, i) => s2 + costoDe(i), 0), vT = conC.reduce((s2, i) => s2 + i.usd, 0), real = Object.values(C).reduce((s2, x) => s2 + x.realUSD, 0);
    if (conC.length || Math.abs(real) > 0.5) h += `<p class="small mut" style="margin:6px 0 0">${conC.length ? `Costo (PPP) ${usd(cT)} · no realizado <span class="${clSigno(vT - cT)}">${usd(vT - cT)} (${pct1(vT / cT - 1)})</span>` : ''}${Math.abs(real) > 0.5 ? (conC.length ? ' · ' : '') + `realizado <span class="${clSigno(real)}">${usd(real)}</span>` : ''}. En US$, cada compra al MEP de su día; el saldo inicial, a valor de mercado.</p>`;
    if (r) h += `<p class="small mut" style="margin:6px 0 0">En el mes: aportes ${usd(r.ap)} · resultado <span class="${r.res >= 0 ? 'c-pos' : 'c-neg'}">${usd(r.res)}${r.base > 0 ? ' (' + pct1(r.res / r.base) + ')' : ''}</span></p>`;
  }
  h += `<div class="row" style="margin-top:12px">${saldos ? `<button class="btn sec" data-act="inv-saldos" data-c="${esc(c.id)}">Saldos de ${esc(ymNom(K.ym).split(' ')[0])}</button><button class="btn sec" data-act="inv-op" data-c="${esc(c.id)}" data-t="aporte">Aporte o retiro</button>`
    : `<button class="btn sec" data-act="inv-op" data-c="${esc(c.id)}">Cargar operación</button>`}</div>`;
  if (ops.length) h += `<details style="margin-top:10px"><summary class="small" style="cursor:pointer">${saldos ? 'Aportes y retiros' : 'Operaciones'} (${ops.length})</summary><table class="tbl inv" style="margin-top:6px">
    ${ops.slice(0, 60).map(o => `<tr><td>${esc(ddmm(o.fecha))}/${esc(o.fecha.slice(2, 4))}<div class="small mut">${esc(tipoOpNom(o.tipo))}</div></td><td>${o.activo ? '<b>' + esc(o.activo) + '</b>' : ''}${o.tipo === 'split' ? `<div class="small mut">cada 1 pasa a ser ${cant(o.cantidad)}</div>` : o.cantidad !== '' && o.cantidad != null ? `<div class="small mut">${cant(o.cantidad)}${o.precio ? ' × ' + precioTxt(Number(o.precio), activoDe(o.activo)?.moneda || o.moneda) : ''}</div>` : ''}</td>
      <td class="r num">${o.neto !== '' && o.neto != null ? (o.moneda === 'USD' ? usd2(Number(o.neto)) : ars(Number(o.neto))) : ''}</td><td class="r"><button class="lnk" data-act="inv-op-ed" data-id="${esc(o.id)}">Editar</button></td></tr>`).join('')}</table></details>`;
  return h + '</div>';
}
function precioCard(K) {
  const tiene = new Set(K.filas.flatMap(x => x.v ? x.v.items.map(i => i.id) : []));
  const lista = INV().activos.slice().sort((a, b) => tiene.has(b.id) - tiene.has(a.id) || a.id.localeCompare(b.id)), f = K.fecha;
  const fila = a => { const p = precioEn(a.id, f); return `<div class="pn"><div><button class="lnk" data-act="inv-activo" data-id="${esc(a.id)}">${esc(a.id)}</button> <span class="small mut">${esc((FUENTES.find(x => x[0] === a.fuente) || ['', a.fuente])[1])}</span>
    <div class="d mut">${p ? precioTxt(p[1], a.moneda) + ' · ' + ddmm(p[0]) + (Number(a.base) > 1 ? ' · cada ' + a.base : '') : 'Sin precio'}</div></div>
    <input type="text" inputmode="decimal" data-precio="${esc(a.id)}" placeholder="${a.moneda === 'USD' ? 'US$' : '$'}" aria-label="Precio de ${esc(a.id)} al ${fechaNum(f)}"></div>`; };
  const con = lista.filter(a => tiene.has(a.id)), sin = lista.filter(a => !tiene.has(a.id));
  return `<div class="card" style="margin-top:16px"><h2>Precios<small>al ${fechaNum(f)}</small></h2><p class="small mut" style="margin-top:0">Se actualizan solos todos los días a las 19 h (y los de cierre de mes que falten). Para un activo "a mano", o si una fuente falla, cargá el precio acá. Tocá un activo para editar su fuente.</p>
    ${con.map(fila).join('') || '<p class="small mut">Todavía no hay activos con tenencia.</p>'}
    ${sin.length ? `<details><summary class="small" style="cursor:pointer;margin-top:8px">Otros activos (${sin.length})</summary>${sin.map(fila).join('')}</details>` : ''}
    <div class="row" style="margin-top:12px"><button class="btn" data-act="inv-precios-guardar" data-f="${esc(f)}">Guardar precios</button><button class="btn sec" data-act="inv-precios-act">Actualizar ahora</button></div></div>`;
}
function cuentasInvCard() {
  const pnNom = ids => String(ids || '').split(',').filter(Boolean).map(id => S.d.pn.find(p => p.id === id)?.nombre || id).join(' y ');
  return `<div class="card" style="margin-top:16px"><h2>Cuentas</h2><p class="small mut" style="margin-top:0">Cada cuenta reemplaza en el balance la carga a mano de su renglón de Patrimonio, desde el mes en que tiene datos.</p>
    ${INV().cuentas.map(c => `<div class="pn"><div><b>${esc(c.nombre)}</b><div class="d mut">${c.modo === 'saldos' ? 'Por saldos de fin de mes' : 'Por operaciones'}${c.pn ? ' · balance: ' + esc(pnNom(c.pn)) : ' · sin renglón en el balance'}</div></div></div>`).join('')}
    <details style="margin-top:10px"><summary class="small" style="cursor:pointer">Agregar cuenta</summary>
    <div class="row" style="margin-top:8px"><input type="text" id="ic-n" placeholder="Nombre (ej.: IOL)"><select id="ic-modo" aria-label="Cómo se registra"><option value="operaciones">Por operaciones</option><option value="saldos">Por saldos</option></select><select id="ic-mon" aria-label="Moneda del renglón del balance"><option value="USD">US$</option><option value="ARS">$</option></select></div>
    <p class="small mut">Se agrega también su renglón en Patrimonio (Inversiones).</p><button class="btn sec full" data-act="inv-cuenta-nueva">Agregar</button></details></div>`;
}

/* ───────── Formularios de Inversiones (en la hoja de abajo) ───────── */
function abrirOp(cuenta, o, tipo) {
  const c = INV().cuentas.find(x => x.id === cuenta); if (!c) return;
  const primera = !opsCuenta(cuenta, '9999-12-31').length;
  S.fi = o ? Object.assign({ k: 'op' }, o, { cantidad: o.cantidad === '' ? '' : String(o.cantidad).replace('.', ','), precio: o.precio === '' ? '' : nc(o.precio), comision: montoTxt(o.comision), neto: o.neto === '' ? '' : montoTxt(o.neto) }, o.tipo === 'split' ? splitAntesDespues(o) : {})
    : { k: 'op', id: '', cuenta, tipo: tipo || (primera ? 'inicial' : 'compra'), fecha: tipo !== 'aporte' && primera ? finMes(invDesde()) : S.ym === hoy().slice(0, 7) ? hoy() : finMes(S.ym), activo: '', cantidad: '', precio: '', moneda: 'ARS', comision: '', neto: '', nota: '', origen: 'manual' };
  fiRender(); abrirSheet();
}
/** Antes y después de un split guardado: en un cedear, los ratios (el cargado es el nuevo); si no, 1 y el factor. */
function splitAntesDespues(o) {
  const a = activoDe(o.activo), f = factorOp(o), r = Number(a?.ratio);
  return a?.clase === 'cedear' && r > 0 && f ? { antes: nc(+(r / f).toPrecision(8)), despues: nc(r) } : { antes: '1', despues: nc(f || '') };
}
/** Abre la operación de cambio de ratio ya completa para un cambio pendiente (lista de los lunes o precio en revisión). */
function abrirSplit(cuenta, id) {
  const P = avisosRatioDatos().find(x => x.cuenta === cuenta && x.activo === id); if (!P) return;
  abrirOp(cuenta, null, 'split');
  Object.assign(S.fi, { activo: id, fecha: P.fechaReal || P.fecha, antes: nc(P.antes), despues: nc(P.ahora), avisoFecha: P.fecha, fechaExacta: !!P.fechaReal });
  fiRender();
}
function abrirSaldos(cuenta) {
  const c = INV().cuentas.find(x => x.id === cuenta); if (!c) return;
  const ym = S.ym, previo = ymSaldo(c, ymAdd(ym, -1)), de = y => INV().saldos.filter(s => s.cuenta === c.id && s.ym === y);
  const act = de(ym), ant = previo ? de(previo) : [], filas = [];
  for (const s of act.concat(ant)) if (!filas.some(f => f.activo === s.activo)) filas.push({ activo: s.activo, cantidad: act.find(x => x.activo === s.activo) ? String(act.find(x => x.activo === s.activo).cantidad).replace('.', ',') : '', antes: ant.find(x => x.activo === s.activo)?.cantidad, tenia: !!act.find(x => x.activo === s.activo) });
  while (filas.length < 3) filas.push({ activo: '', cantidad: '' });
  S.fi = { k: 'saldos', cuenta, ym, previo, filas };
  fiRender(); abrirSheet();
}
function abrirActivo(id) { const a = activoDe(id); if (!a || EFECTIVO[id]) return; S.fi = Object.assign({ k: 'activo' }, a); fiRender(); abrirSheet(); }
const optsDe = (lista, v) => lista.map(([k, n]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('');
/** Lo que dice la lista de cedears sobre el ratio, con un botón para usarlo si no es el cargado. */
function ratioHint(a) {
  const L = ratioLista(idAct(a.id));
  if (!L) {
    if (!S.cedears || S.cedears.error) return '';
    const P = S.fi?.k === 'activo' ? [] : cedearesParecidos(idAct(a.id));
    return P.length ? `<div class="small" style="margin-top:4px">${esc(a.id)} no está en la lista de cedears. ¿Es ${parecidosTxt(P)}? ${P.map(x => `<button class="lnk" data-act="fi-usar-id" data-id="${esc(x.t)}">Usar ${esc(x.t)}</button>`).join(' · ')}</div>`
      : '<div class="small mut" style="margin-top:4px">No está en la lista de cedears: cargá el ratio del prospecto o del broker.</div>';
  }
  const usar = !(Math.abs(Number(a.ratio) / L.r - 1) <= 1e-6) || (L.o && L.o !== L.t && idAct(a.subyacente) !== L.o) ? ` <button class="lnk" data-act="fi-ratio" data-r="${L.r}" data-o="${esc(L.o && L.o !== L.t ? L.o : '')}">Usar</button>` : ' ✓';
  if (L.dudoso) return `<div class="small" style="margin-top:4px">La lista oficial de Comafi dice ${ratioTxt(L.rOficial)}, pero con los precios del ${fechaNum(L.desde || hoy())} da ${cant(L.imp)}: se usa ${ratioTxt(L.r)}. Confirmalo con el broker.${L.o && L.o !== L.t ? ' · en EE. UU.: ' + esc(L.o) : ''}${usar}</div>`;
  return `<div class="small mut" style="margin-top:4px">${L.oficial ? 'Lista oficial de Comafi' : `Estimado con los precios del ${fechaNum(S.cedears.estimados.fecha)} (implícito ${cant(L.imp)}; no está en la lista oficial de Comafi, confirmalo con el broker)`}: ${ratioTxt(L.r)}${L.o && L.o !== L.t ? ' · en EE. UU.: ' + esc(L.o) : ''}${usar}</div>`;
}
/** Si el ticker no es el de BYMA: el ADR de una acción argentina (YPF → YPFD) o una acción que BYMA no tiene. Con botón para cambiarlo, salvo al editar el activo. */
function tickerBymaHint(a) {
  const adr = ADR_AR[a.id], L = S.cedears?.acciones, falta = !adr && a.clase === 'accion' && L?.length > 20 && !esAccionBYMA(a.id);
  if (!adr && !falta) return '';
  const P = adr ? [adr] : accionesParecidas(a.id, L);
  return `<div class="small" style="margin-top:4px">${adr ? `${esc(a.id)} es el ADR de Nueva York; en BYMA, la acción es <b>${esc(adr)}</b>.` : `BYMA no tiene la acción ${esc(a.id)}.${P.length ? ' ¿Es ' + P.map(t => '<b>' + esc(t) + '</b>').join(', ') + '?' : ''}`}${a.k !== 'activo' && P.length ? ' ' + P.map(t => `<button class="lnk" data-act="fi-usar-id" data-id="${esc(t)}">Usar ${esc(t)}</button>`).join(' · ') : ''}</div>`;
}
function campoActivoNuevo(a) {
  return `<div class="ai" style="margin-top:10px"><b>Activo nuevo: ${esc(a.id)}</b><div class="small mut">Revisá cómo cotiza. Los bonos y las ON cotizan cada 100 nominales; los FCI, cada 1000 cuotapartes.</div>${tickerBymaHint(a)}
    <label class="f" for="fi-an">Nombre</label><input id="fi-an" type="text" value="${esc(a.nombre)}">
    <div class="row"><div><label class="f" for="fi-ac">Clase</label><select id="fi-ac" data-on="fi-clase">${optsDe(CLASES, a.clase)}</select></div>
    <div><label class="f" for="fi-am">Cotiza en</label><select id="fi-am">${optsDe([['ARS', 'Pesos'], ['USD', 'Dólares']], a.moneda)}</select></div>
    <div><label class="f" for="fi-ab">Precio por</label><select id="fi-ab">${optsDe([['1', '1'], ['100', '100'], ['1000', '1000']], String(a.base))}</select></div></div>
    <div class="row"><div><label class="f" for="fi-af">Fuente del precio</label><select id="fi-af">${optsDe(FUENTES, a.fuente)}</select></div>
    <div><label class="f" for="fi-ai">Código en la fuente</label><input id="fi-ai" type="text" value="${esc(a.idFuente)}" placeholder="${a.clase === 'fci' ? 'mercadoDinero|Nombre del fondo' : a.id}"></div></div>
    ${a.clase === 'cedear' ? `<div class="row"><div><label class="f" for="fi-asub">Acción en EE. UU.</label><input id="fi-asub" type="text" value="${esc(a.subyacente || '')}" placeholder="${esc(a.id)}" autocapitalize="characters"></div>
    <div><label class="f" for="fi-arat">Ratio (cedears por acción)</label><input id="fi-arat" type="text" inputmode="decimal" value="${esc(a.ratio || '')}" placeholder="Ej.: 20"></div></div>${ratioHint(a)}` : ''}
    <div class="small mut" style="margin-top:4px">BYMA: el ticker (en dólares MEP, con "D": AL30D, SPYD). Cripto: el símbolo (BTC). FCI: "tipo|nombre" como figura en CAFCI; tipos: mercadoDinero, rentaFija, rentaMixta, rentaVariable, otros.</div></div>`;
}
function fiRender() {
  const f = S.fi; if (!f) return;
  if (!S.cedears && !cargarCedears.en) cargarCedears().then(() => {
    if (S.fi !== f) return; leerFi();
    // Con la lista, una acción argentina (GGAL) deja de sugerirse como cedear.
    if (f.nuevo?.clase === 'cedear') { if (claseSugerida(f.nuevo.id) === 'accion') Object.assign(f.nuevo, activoSugerido(f.nuevo.id, 'accion'), { nombre: f.nuevo.nombre }); else conListaCedears(f.nuevo); }
    fiRender();
  });
  const hd = t => `<div class="hd"><h2>${t}</h2><button class="ibtn" data-act="cerrar" aria-label="Cerrar">✕</button></div>`;
  let h = '';
  if (f.k === 'op') {
    const c = INV().cuentas.find(x => x.id === f.cuenta), saldos = c?.modo === 'saldos';
    const tipos = saldos ? TIPOS_OP.filter(t => ['aporte', 'retiro'].includes(t[0])) : TIPOS_OP;
    const conAct = ['inicial', 'compra', 'venta', 'dividendo', 'renta', 'amortizacion', 'split'].includes(f.tipo), conCant = ['inicial', 'compra', 'venta'].includes(f.tipo), cv = ['compra', 'venta'].includes(f.tipo);
    const id = idAct(f.activo), a = activoDe(id), nuevo = conAct && id && !a && f.tipo !== 'split';
    if (nuevo && (!f.nuevo || f.nuevo.id !== id)) f.nuevo = activoSugerido(id, claseSugerida(id));
    const mon = cv && a ? a.moneda : f.moneda;
    h = hd((f.id ? 'Editar operación' : 'Nueva operación') + ' · ' + esc(c?.nombre || ''));
    h += `<div class="chips" style="margin-top:6px">${tipos.map(([k, n]) => `<button class="chip ${k === f.tipo ? 'on' : ''}" data-act="fi-tipo" data-v="${k}">${n}</button>`).join('')}</div>
      <div class="row"><div><label class="f" for="fi-fecha">Fecha${f.tipo === 'inicial' ? ' (del saldo)' : ''}</label><input id="fi-fecha" type="date" value="${esc(f.fecha)}"></div>
      ${conAct ? `<div><label class="f" for="fi-activo">Activo</label><input id="fi-activo" type="text" list="fi-acts" value="${esc(f.activo)}" placeholder="Ticker: SPY, AL30D, BTC${f.tipo === 'inicial' ? ', ARS, USD' : ''}" data-on="fi-activo" autocapitalize="characters">
        <datalist id="fi-acts">${(f.tipo === 'inicial' ? ['ARS', 'USD'] : []).concat(INV().activos.map(x => x.id)).map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>` : ''}</div>`;
    if (f.tipo === 'inicial') h += `<div class="small mut" style="margin-top:4px">Una operación por activo con lo que había ese día. Para el efectivo de la cuenta, poné ARS o USD y el monto en Cantidad. Después del primer día, la plata que entra o sale va como Aporte o Retiro.</div>`;
    if (nuevo) h += campoActivoNuevo(f.nuevo);
    if (f.tipo === 'split') h += splitFormHtml(f, c, id, a);
    if (conCant) h += `<div class="row"><div><label class="f" for="fi-q">Cantidad</label><input id="fi-q" type="text" inputmode="decimal" value="${esc(f.cantidad)}" placeholder="0"></div>
      ${EFECTIVO[id] ? '' : `<div><label class="f" for="fi-p">Precio${(a || f.nuevo) && Number((a || f.nuevo).base) > 1 ? ' (cada ' + (a || f.nuevo).base + ')' : ''}${f.tipo === 'inicial' ? ' (opcional)' : ''}</label><input id="fi-p" type="text" inputmode="decimal" value="${esc(f.precio)}" placeholder="${mon === 'USD' ? 'US$' : '$'}"></div>`}</div>
      <div class="small mut" style="margin-top:4px">Decimales con coma (0,0125).</div>`;
    if (cv) h += `<div class="row"><div><label class="f" for="fi-com">Gastos (comisión, derechos e IVA)</label><input id="fi-com" type="text" inputmode="decimal" value="${esc(f.comision)}" placeholder="0"></div>
      <div><label class="f" for="fi-neto">Neto ${f.tipo === 'compra' ? 'pagado' : 'cobrado'} (opcional)</label><input id="fi-neto" type="text" inputmode="decimal" value="${esc(f.neto)}" placeholder="Se calcula"></div></div>
      <div class="small mut" style="margin-top:4px">Si lo dejás vacío: cantidad × precio ${f.tipo === 'compra' ? '+' : '−'} gastos, en ${mon === 'USD' ? 'dólares' : 'pesos'}.</div>`;
    else if (f.tipo !== 'inicial' && f.tipo !== 'split') h += `<div class="row"><div><label class="f" for="fi-neto">Monto${f.tipo === 'gasto' ? '' : ' neto'}</label><input id="fi-neto" type="text" inputmode="decimal" value="${esc(f.neto)}" placeholder="0"></div>
      <div><label class="f" for="fi-mon">Moneda</label><select id="fi-mon">${optsDe([['ARS', 'Pesos'], ['USD', 'Dólares']], f.moneda)}</select></div></div>
      ${['aporte', 'retiro'].includes(f.tipo) ? '<div class="small mut" style="margin-top:4px">Plata que entra a la cuenta o sale de ella (no es ganancia ni pérdida). Si salió de un banco, en Movimientos va como "Ahorro e Inversión".</div>' : ''}`;
    h += `<label class="f" for="fi-nota">Nota (opcional)</label><input id="fi-nota" type="text" value="${esc(f.nota)}" placeholder="N.º de boleto o detalle">
      <div class="row" style="margin-top:18px"><button class="btn" data-act="fi-guardar">${f.id ? 'Guardar cambios' : 'Guardar'}</button>${f.id ? '<button class="btn sec" data-act="fi-borrar">Borrar</button>' : ''}</div>`;
  } else if (f.k === 'saldos') {
    const c = INV().cuentas.find(x => x.id === f.cuenta);
    h = hd('Saldos de ' + esc(ymNom(f.ym)) + ' · ' + esc(c?.nombre || ''));
    h += `<p class="small mut" style="margin-top:0">Cantidad de cada activo al ${fechaNum(finMes(f.ym))}${f.previo ? '; abajo, lo de ' + esc(ymNom(f.previo)) : ''}. Para pesos o dólares en la cuenta, ARS o USD. Vaciá una cantidad para sacar el activo.</p>
      <datalist id="fi-acts">${['ARS', 'USD'].concat(INV().activos.map(x => x.id)).map(x => `<option value="${esc(x)}">`).join('')}</datalist>
      ${f.filas.map((r, i) => `<div class="fondo"><input type="text" data-fs="${i}" data-k="activo" list="fi-acts" value="${esc(r.activo)}" placeholder="Activo (BTC)" aria-label="Activo" autocapitalize="characters"><div><input type="text" inputmode="decimal" data-fs="${i}" data-k="cantidad" value="${esc(r.cantidad)}" placeholder="Cantidad" aria-label="Cantidad">${r.antes != null ? `<div class="small mut">antes ${cant(r.antes)}</div>` : ''}</div></div>`).join('')}
      <button class="btn sec full" style="margin-top:8px" data-act="fi-fila">Agregar renglón</button>
      <div class="row" style="margin-top:18px"><button class="btn" data-act="fi-guardar">Guardar saldos</button><button class="btn sec" data-act="fi-cero">La cuenta está en cero</button></div>
      <p class="small mut">Un activo nuevo se agrega como cripto con precio de Coinbase; si no lo es, cambialo en Precios.</p>`;
  } else if (f.k === 'meta') {
    h = metaFormHtml(f);
  } else if (f.k === 'seg') {
    h = segFormHtml(f);
  } else if (f.k === 'bono') {
    h = bonoFormHtml(f);
  } else if (f.k === 'regla') {
    h = reglaFormHtml(f);
  } else if (f.k === 'diario') {
    h = diarioFormHtml(f);
  } else if (f.k === 'activo') {
    h = hd('Activo ' + esc(f.id)) + campoActivoNuevo(f).replace(/<b>Activo nuevo: [^<]*<\/b>/, '<b>Cómo cotiza</b>') + `<div class="row" style="margin-top:18px"><button class="btn" data-act="fi-guardar">Guardar</button></div>`;
  }
  $('#sheet-body').innerHTML = h;
}
/**
 * Campos del cambio de ratio o split: antes y después (en un cedear, el ratio de antes y el nuevo; en una acción, cuántas eran y cuántas
 * son), con lo que pasa con la cantidad y el precio promedio a esa fecha.
 */
function splitFormHtml(f, c, id, a) {
  const ced = a?.clase === 'cedear', A = parseCant(f.antes), D = parseCant(f.despues), fac = A > 0 && D > 0 ? D / A : null;
  const t = c && id && /^\d{4}-\d{2}-\d{2}$/.test(f.fecha || '') ? tenencias(c, restarDias(f.fecha, 1), false) : null, q0 = t ? Number(t.T[id]) || 0 : 0;
  const C = c && id && q0 > 0 ? costosCuenta(c, restarDias(f.fecha, 1))[id] : null, ppp = C && C.q > 0 && !C.sinCosto ? C.orig / C.q * (Number(a?.base) || 1) : null;
  let h = `<div class="small mut" style="margin-top:4px">${ced ? 'Cuando Comafi cambia el ratio, cambia la cantidad de cedears que tienen: el valor y el costo total no cambian.' : 'Un split (o un contrasplit) cambia la cantidad de acciones: el valor y el costo total no cambian.'} Fecha: el primer día con el precio nuevo${f.avisoFecha && !f.fechaExacta ? ` (el ${fechaNum(f.avisoFecha)} lo detectó la lista de los lunes: si el cambio fue antes, poné ese día)` : ''}.</div>
    <div class="row"><div><label class="f" for="fi-ra">${ced ? 'Ratio de antes' : 'Antes'}</label><input id="fi-ra" type="text" inputmode="decimal" value="${esc(f.antes ?? '')}" placeholder="${ced ? 'Ej.: 20' : '1'}" data-on="fi-split"></div>
    <div><label class="f" for="fi-rd">${ced ? 'Ratio nuevo' : 'Después'}</label><input id="fi-rd" type="text" inputmode="decimal" value="${esc(f.despues ?? '')}" placeholder="${ced ? 'Ej.: 60' : '10'}" data-on="fi-split"></div></div>`;
  if (fac) h += `<div class="ai" style="margin-top:8px">Cada ${ced ? 'cedear' : 'acción'} pasa a ser ${cant(+fac.toPrecision(8))}.${q0 > 0 ? ` Tenían ${cant(q0)}: quedan ${cant(+(q0 * fac).toPrecision(10))}${ppp ? `; el precio promedio pasa de ${precioTxt(ppp, a.moneda)} a ${precioTxt(ppp / fac, a.moneda)}` : ''}.` : id && f.fecha ? ' A esa fecha no tenían en esta cuenta: no cambia nada.' : ''}${ced ? ' El ratio del cedear queda en ' + ratioTxt(D) + '.' : ''} Las alertas de precio de ${esc(id || 'este activo')} se ajustan solas y el diario lo tiene en cuenta.</div>`;
  return h;
}
function leerFi() {
  const f = S.fi; if (!f) return;
  const v = s => { const el = $(s); return el ? el.value : undefined; };
  const set = (k, s) => { const x = v(s); if (x !== undefined) f[k] = x; };
  set('fecha', '#fi-fecha'); set('activo', '#fi-activo'); set('antes', '#fi-ra'); set('despues', '#fi-rd'); set('cantidad', '#fi-q'); set('precio', '#fi-p'); set('comision', '#fi-com'); set('neto', '#fi-neto'); set('moneda', '#fi-mon'); set('nota', '#fi-nota');
  const n = f.k === 'activo' ? f : f.nuevo;
  if (n && $('#fi-an')) { n.nombre = v('#fi-an'); n.clase = v('#fi-ac'); n.moneda = v('#fi-am'); n.base = Number(v('#fi-ab')) || 1; n.fuente = v('#fi-af'); n.idFuente = v('#fi-ai').trim(); }
  if (n && $('#fi-arat')) { n.subyacente = idAct(v('#fi-asub')); const r = parseCant(v('#fi-arat')); n.ratio = r > 0 ? r : ''; }
  if (f.k === 'seg') { set('motivo', '#sg-m'); set('nota', '#sg-n'); }
  if (f.k === 'reint' || f.k === 'cobro') { set('nota', '#pc-n'); set('monto', '#pc-m'); set('fecha', '#pc-f'); set('categoria', '#pc-c'); set('subcategoria', '#pc-s'); set('quien', '#pc-q'); }
  if (f.k === 'regla') { set('activo', '#rg-a'); set('tipo', '#rg-t'); set('valor', '#rg-v'); set('nota', '#rg-n'); set('estado', '#rg-e'); }
  if (f.k === 'diario') for (const [k, sel] of [['activo', '#di-a'], ['fEntrada', '#di-fe'], ['moneda', '#di-m'], ['pEntrada', '#di-pe'], ['cantidad', '#di-q'], ['comisiones', '#di-c'], ['horizonte', '#di-h'], ['estrategia', '#di-es'], ['tesis', '#di-t'], ['stop', '#di-s'], ['objetivo', '#di-o'], ['revisar', '#di-r'],
    ['fSalida', '#di-fs'], ['pSalida', '#di-ps'], ['qSalida', '#di-qs'], ['comSalida', '#di-cs'], ['cumplida', '#di-cu'], ['notaSalida', '#di-ns']]) set(k, sel);
  if (f.k === 'saldos') $$('[data-fs]').forEach(el => { const r = f.filas[Number(el.dataset.fs)]; if (r) r[el.dataset.k] = el.value; });
}
const nuevoIdOp = () => 'op' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const activoLimpio = a => ({ id: idAct(a.id), nombre: String(a.nombre || a.id).trim(), clase: a.clase, moneda: a.moneda === 'USD' ? 'USD' : 'ARS', base: Number(a.base) || 1, fuente: a.fuente, idFuente: String(a.idFuente || '').trim(), emisor: a.emisor || '', pais: a.pais || '', subyacente: a.clase === 'cedear' ? idAct(a.subyacente) : '', ratio: a.clase === 'cedear' && Number(a.ratio) > 0 ? Number(a.ratio) : '' });
function guardarFi() {
  leerFi(); const f = S.fi; if (!f) return;
  if (f.k === 'seg') {
    const id = idAct(f.activo);
    if (!id) { toast('Falta el activo'); return; }
    if (EFECTIVO[id]) { toast('Pesos y dólares no tienen gráfico'); return; }
    if (!activoDe(id)) {
      const n = f.nuevo; if (!n) return;
      if (n.fuente === 'fci' && !/\|/.test(n.idFuente)) { toast('Para un FCI, el código es "tipo|nombre del fondo"'); return; }
      encolar('saveActivos', [[activoLimpio(n)]]);
    }
    encolar('saveSeguimiento', [[{ activo: id, motivo: String(f.motivo || '').trim(), nota: String(f.nota || '').trim(), desde: f.desde || hoy() }]], { msg: id + ' en seguimiento' });
    cerrarSheet(); return;
  }
  if (f.k === 'activo') {
    if (S.series) delete S.series[idAct(f.id)];
    if (S.fund) delete S.fund[idAct(f.id)];
    if (f.fuente === 'fci' && !/\|/.test(f.idFuente)) { toast('Para un FCI, el código es "tipo|nombre del fondo"'); return; }
    encolar('saveActivos', [[activoLimpio(f)]], { msg: 'Activo guardado' }); cerrarSheet(); return;
  }
  if (f.k === 'saldos') {
    const items = [], nuevos = [];
    for (const r of f.filas) {
      const id = idAct(r.activo); if (!id) continue;
      const q = String(r.cantidad).trim() === '' ? null : parseCant(r.cantidad);
      if (q !== null && isNaN(q)) { toast('Revisá la cantidad de ' + id); return; }
      if (q === null && !r.tenia) continue;
      items.push({ activo: id, cantidad: q });
      if (q !== null && !activoDe(id) && !nuevos.some(a => a.id === id)) nuevos.push(activoLimpio(activoSugerido(id, ['USDT', 'USDC', 'DAI'].includes(id) ? 'stable' : 'cripto')));
    }
    if (!items.some(i => i.cantidad !== null) && !items.length) { toast('No hay cantidades: si la cuenta está vacía, tocá "La cuenta está en cero"'); return; }
    if (nuevos.length) encolar('saveActivos', [nuevos]);
    encolar('saveSaldos', [f.ym, f.cuenta, items], { msg: 'Saldos de ' + ymNom(f.ym) + ' guardados' + (nuevos.length ? ' (activo nuevo: ' + nuevos.map(a => a.id).join(', ') + ')' : '') });
    cerrarSheet(); return;
  }
  // Operación
  if (f.tipo === 'split') { guardarSplit(f); return; }
  const c = INV().cuentas.find(x => x.id === f.cuenta);
  const conAct = ['inicial', 'compra', 'venta', 'dividendo', 'renta', 'amortizacion'].includes(f.tipo), conCant = ['inicial', 'compra', 'venta'].includes(f.tipo), cv = ['compra', 'venta'].includes(f.tipo);
  const id = conAct ? idAct(f.activo) : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.fecha || '')) { toast('Falta la fecha'); return; }
  if (conAct && !id) { toast('Falta el activo'); return; }
  if (f.tipo === 'inicial' && f.fecha > finMes(invDesde()) && !f.id && opsCuenta(f.cuenta, '9999-12-31').length) { toast('Después del primer día, lo que entra va como Aporte (o Compra)'); return; }
  const q = conCant ? parseCant(f.cantidad) : NaN, p = parsePrecio(f.precio), com = parseMonto(f.comision);
  if (conCant && !(q > 0)) { toast('Revisá la cantidad'); return; }
  const a = activoDe(id) || (conAct && f.nuevo ? f.nuevo : null);
  if (a && !activoDe(id) && a.fuente === 'fci' && !/\|/.test(a.idFuente)) { toast('Para un FCI, el código es "tipo|nombre del fondo"'); return; }
  const base = Number(a?.base) || 1, moneda = cv || (f.tipo === 'inicial') ? (EFECTIVO[id] ? id : a?.moneda || 'ARS') : (f.moneda === 'USD' ? 'USD' : 'ARS');
  let neto = String(f.neto || '').trim() ? parseMonto(f.neto) : '', bruto = '';
  if (cv) { if (!(p > 0) && neto === '') { toast('Falta el precio o el neto'); return; } bruto = p > 0 ? Math.round(q * p / base * 100) / 100 : ''; if (neto === '') neto = Math.round((bruto + (f.tipo === 'compra' ? com : -com)) * 100) / 100; }
  else if (f.tipo !== 'inicial' && !(neto > 0)) { toast('Falta el monto'); return; }
  if (a && conAct && !activoDe(id)) encolar('saveActivos', [[activoLimpio(a)]]);
  const op = { id: f.id || nuevoIdOp(), fecha: f.fecha, cuenta: f.cuenta, tipo: f.tipo, activo: id, cantidad: conCant ? q : '', precio: (cv || f.tipo === 'inicial') && p > 0 ? p : '', moneda,
    bruto, comision: cv && com ? com : '', neto: f.tipo === 'inicial' ? '' : neto, origen: f.origen || 'manual', nota: String(f.nota || '').trim() };
  encolar('saveOps', [[op]], { msg: (f.id ? 'Operación corregida' : tipoOpNom(f.tipo) + ' guardada') + ' en ' + (c?.nombre || '') });
  cerrarSheet();
}

/**
 * Guarda un cambio de ratio o split: el factor (después / antes) en la cantidad, sin neto. En un cedear, el ratio nuevo queda en el activo.
 * Las alertas de precio del activo anteriores al cambio se dividen por el factor una sola vez (aunque se cargue en otra cuenta): las de
 * cierre en US$ también, salvo en un cedear (siguen la acción en EE. UU., que no cambia con el ratio).
 */
function guardarSplit(f) {
  const c = INV().cuentas.find(x => x.id === f.cuenta), id = idAct(f.activo), a = activoDe(id), A = parseCant(f.antes), D = parseCant(f.despues);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.fecha || '')) { toast('Falta la fecha'); return; }
  if (!id || !a || EFECTIVO[id]) { toast(id && !a ? 'Primero cargá ' + id + ' (con una compra o el saldo inicial)' : 'Falta el activo'); return; }
  if (!(A > 0) || !(D > 0) || Math.abs(D / A - 1) < 1e-9) { toast('Revisá el antes y el después'); return; }
  const fac = +(D / A).toPrecision(10);
  const op = { id: f.id || nuevoIdOp(), fecha: f.fecha, cuenta: f.cuenta, tipo: 'split', activo: id, cantidad: fac, precio: '', moneda: a.moneda === 'USD' ? 'USD' : 'ARS', bruto: '', comision: '', neto: '', origen: f.origen || 'manual',
    nota: String(f.nota || '').trim() || (a.clase === 'cedear' ? 'Ratio de ' + ratioTxt(A) + ' a ' + ratioTxt(D) : 'De ' + cant(A) + ' a ' + cant(D)) };
  const ya = !!f.id || splitsDe(S.d, id).some(s => s.fecha === f.fecha);
  if (a.clase === 'cedear' && Math.abs(Number(a.ratio) / D - 1) > 1e-9) { encolar('saveActivos', [[activoLimpio(Object.assign({}, a, { ratio: D }))]]); if (S.series) delete S.series[id]; }
  encolar('saveOps', [[op]], { msg: 'Cambio de ' + (a.clase === 'cedear' ? 'ratio' : 'cantidad') + ' de ' + id + ' guardado en ' + (c?.nombre || '') });
  // Alertas de precio: solo la primera vez que se carga este cambio (en cualquier cuenta) y solo las creadas antes.
  if (!ya) {
    const tipos = ['precio_bajo', 'precio_sobre'].concat(a.clase === 'cedear' ? [] : ['cierre_bajo', 'cierre_sobre']);
    let n = 0;
    const L = (cfg().reglasInv || []).map(r => {
      if (!r || r.activo !== id || !tipos.includes(r.tipo) || !(Number(r.valor) > 0) || (r.creada && r.creada >= f.fecha) || (r.splits || []).includes(f.fecha)) return r;
      n++; return Object.assign({}, r, { valor: +(Number(r.valor) / fac).toPrecision(8), splits: (r.splits || []).concat(f.fecha) });
    });
    if (n) encolar('saveConfig', ['reglasInv', L], { msg: n === 1 ? 'Una alerta de precio de ' + id + ' quedó en la unidad nueva' : n + ' alertas de precio de ' + id + ' quedaron en la unidad nueva' });
  }
  cerrarSheet();
}

/* ───────── Vista: Análisis (Etapa 2b, A1): seguimiento, gráficos e indicadores técnicos ───────── */
// Diseño: privado/ETAPA2b-analisis.md. La app calcula y describe; no da señales de compra o venta.
const HORIZONTES = [['corto', 'Corto plazo'], ['mediano', 'Mediano plazo'], ['largo', 'Largo plazo']];
const RANGOS = [['3M', 92], ['6M', 183], ['1A', 366], ['3A', 1096], ['5A', 1827], ['10A', 3653]];
const RANGOS_TF = { D: ['3M', '6M', '1A', '3A', '5A'], S: ['1A', '3A', '5A', '10A'], M: ['3A', '5A', '10A'] }, RANGO_DEF = { D: '1A', S: '3A', M: '10A' };
const UNIDADES = { D: ['día', 'ruedas', 'Diario'], S: ['semana', 'semanas', 'Semanal'], M: ['mes', 'meses', 'Mensual'] };
/* ───────── Indicadores de la lista ampliada (Etapa 2b): mismas fórmulas y parámetros por defecto que TradingView ───────── */
const PIV_BASE = { D: 'la semana anterior', S: 'el mes anterior', M: 'el año anterior' };
/** Puntos pivote clásicos con el máximo, el mínimo y el cierre del período anterior (velas diarias: la semana; semanales: el mes; mensuales: el año). */
function pivotes(R, tf) {
  const k = tf === 'S' ? f => f.slice(0, 7) : tf === 'M' ? f => f.slice(0, 4) : semanaDe, u = R.n - 1;
  if (u < 1) return null;
  const ku = k(R.F[u]); let i = u; while (i >= 0 && k(R.F[i]) === ku) i--;
  if (i < 0) return null;
  const kp = k(R.F[i]), C = R.C[i]; let H = -Infinity, L = Infinity, j = i;
  for (; j >= 0 && k(R.F[j]) === kp; j--) { H = Math.max(H, R.H[j]); L = Math.min(L, R.L[j]); }
  const P = (H + L + C) / 3;
  return { base: PIV_BASE[tf] || PIV_BASE.D, desde: i + 1, H, L, C, P, R1: 2 * P - L, S1: 2 * P - H, R2: P + (H - L), S2: P - (H - L), R3: H + 2 * (P - L), S3: L - 2 * (H - P) };
}
/** Lectura de los indicadores, en frases. */
function lecturaTecnica(R) {
  if (!R.ultimo) return [];
  const uni = R.uni || 'ruedas', u1 = { ruedas: 'rueda', semanas: 'semana', meses: 'mes' }[uni] || 'rueda';
  const u = R.n - 1, c = R.C[u], L = [], sobre = (m, n) => R[m][u] != null ? `${c >= R[m][u] ? 'sobre' : 'bajo'} su media de ${n} ${uni} (${pct1(c / R[m][u] - 1)})` : null;
  const med = [sobre('s200', 200), sobre('s50', 50)].filter(Boolean);
  if (med.length) L.push('Cotiza ' + med.join(' y ') + '.');
  if (R.cruce) L.push(`La media de 50 cruzó ${R.cruce.alcista ? 'por encima' : 'por debajo'} de la de 200 el ${fechaNum(R.cruce.f)} (lo que el análisis técnico llama ${R.cruce.alcista ? '"cruce dorado"' : '"cruce de la muerte"'}).`);
  const r = R.rsi[u];
  if (r != null) L.push(`RSI de 14 ${uni}: ${Math.round(r)}${r >= 70 ? ', en la zona que el análisis técnico llama de sobrecompra (70 o más)' : r <= 30 ? ', en la zona que el análisis técnico llama de sobreventa (30 o menos)' : ', en zona neutral (entre 30 y 70)'}.`);
  if (R.macd[u] != null && R.sig[u] != null) L.push(`El MACD está ${R.macd[u] >= R.sig[u] ? 'por encima' : 'por debajo'} de su señal.`);
  if (R.bu[u] != null) { if (c > R.bu[u]) L.push('Cerró por encima de la banda superior de Bollinger.'); else if (c < R.bl[u]) L.push('Cerró por debajo de la banda inferior de Bollinger.'); }
  if (isFinite(R.caida)) L.push(R.caida > -0.005 ? `Está en su máximo de 52 semanas.` : `Está ${pct1(R.caida).replace('−', '')} debajo de su máximo de 52 semanas (${fechaNum(R.max52.f)}).`);
  if (R.vol != null) L.push(`Volatilidad anualizada del último año: ${pct(R.vol)}.`);
  if (R.volRel != null) L.push(`Volumen de la última ${u1}: ${R.volRel.toFixed(1).replace('.', ',')} veces su promedio de 20 ${uni}.`);
  const desde = arr => { let j = u; while (j > 0 && arr[j - 1] === arr[u]) j--; return j > 0 && arr[j - 1] != null ? ' desde el ' + fechaNum(R.F[j]) : ''; };
  const zona = (n, x, alto, bajo) => `${n}: ${numS(x, 0)}${x >= alto ? `, en la zona que el análisis técnico llama de sobrecompra (${numS(alto, 0)} o más)` : x <= bajo ? `, en la zona que el análisis técnico llama de sobreventa (${numS(bajo, 0)} o menos)` : ', en zona neutral'}.`;
  if (R.adx?.[u] != null) { const x = R.adx[u]; L.push(`ADX de 14 ${uni}: ${Math.round(x)}, ${x >= 25 ? 'en la zona que el análisis técnico llama tendencia fuerte (25 o más)' : x < 20 ? 'en la zona que el análisis técnico llama sin tendencia definida (menos de 20)' : 'entre 20 y 25 (tendencia débil)'}; el +DI está ${R.pdi[u] >= R.mdi[u] ? 'por encima' : 'por debajo'} del −DI.`); }
  if (R.stDir?.[u] != null) L.push(`SuperTrend (10, 3) ${R.stDir[u] > 0 ? 'en alza: la línea está debajo del precio' : 'en baja: la línea está encima del precio'}${desde(R.stDir)}.`);
  if (R.sar?.[u] != null) L.push(`El SAR parabólico está ${R.sarAlza[u] ? 'debajo' : 'encima'} del precio${desde(R.sarAlza)}.`);
  if (R.ichA?.[u] != null && R.ichB?.[u] != null) { const top = Math.max(R.ichA[u], R.ichB[u]), bot = Math.min(R.ichA[u], R.ichB[u]); L.push(`Ichimoku: cotiza ${c > top ? 'por encima de' : c < bot ? 'por debajo de' : 'dentro de'} la nube${R.tenkan[u] != null && R.kijun[u] != null ? `, con la Tenkan ${R.tenkan[u] >= R.kijun[u] ? 'sobre' : 'bajo'} la Kijun` : ''}.`); }
  if (R.stK?.[u] != null) L.push(zona('Estocástico %K (14, 3, 3)', R.stK[u], 80, 20));
  if (R.cci?.[u] != null) L.push(zona('CCI de 20 ' + uni, R.cci[u], 100, -100));
  if (R.wr?.[u] != null) L.push(zona('Williams %R de 14 ' + uni, R.wr[u], -20, -80));
  if (R.atr?.[u] != null) L.push(`ATR de 14 ${uni}: ${fmtP(R.atr[u])}, el ${pct(R.atr[u] / c)} del precio.`);
  if (R.obv && u >= 20) { const dO = R.obv[u] - R.obv[u - 20], dP = c - R.C[u - 20]; L.push(`En las últimas 20 ${uni}, el OBV ${dO >= 0 ? 'subió' : 'bajó'} y el precio ${dP >= 0 ? 'subió' : 'bajó'}${(dO >= 0) !== (dP >= 0) ? ' (lo que el análisis técnico llama divergencia)' : ''}.`); }
  return L;
}
/**
 * Brecha de un cedear: la del motor (dólar implícito contra el CCL del mismo día, en las últimas 10 ruedas; la especie en dólares,
 * contra la paridad directa), guardada con el veredicto. La app solo muestra de dónde sale: el último cierre del cedear y de la acción.
 * Antes la app la medía contra el MEP y daba el canje (5,9% en diciembre de 2026) en todos los cedears.
 */
function brechaCedear(serie, sub, ratio, a, o) {
  if (!sub || !sub.serie?.length || !(ratio > 0) || !serie.length) return null;
  const S2 = {}; for (const [f, c] of sub.serie) S2[f] = c;
  const usd = a?.moneda === 'USD', b = o && o.brecha != null && isFinite(o.brecha) ? Number(o.brecha) : null;
  for (let i = serie.length - 1; i >= 0; i--) { const f = serie[i][0]; if (S2[f]) return { f, impl: serie[i][4] * ratio / S2[f], usd, brecha: b, fBrecha: b == null ? '' : o.fecha, sub: S2[f], ced: serie[i][4] }; }
  return null;
}
/** Activos para analizar: los que están en la cartera (sin efectivo ni stablecoins) y los de la lista de seguimiento. */
function listaAnalisis() {
  const tiene = new Set();
  try { for (const x of carteraDe(hoy().slice(0, 7)).filas) if (x.v) for (const i of x.v.items) if (!EFECTIVO[i.id] && i.a.clase !== 'stable') tiene.add(i.id); } catch (e) { /* sin cartera */ }
  const seg = INV().seguimiento || [], ids = [...new Set([...tiene, ...seg.map(s => s.activo)])];
  return ids.map(id => ({ id, a: activoDe(id) || { id, nombre: id, clase: 'otro', moneda: 'USD', base: 1, fuente: 'manual' }, seg: seg.find(s => s.activo === id) || null, tiene: tiene.has(id) }))
    .sort((x, y) => y.tiene - x.tiene || x.id.localeCompare(y.id));
}
function vAnalisis() {
  const el = $('#v-analisis');
  if (!S.d.inv) { el.innerHTML = '<div class="card"><h2>Análisis</h2><p class="mut" style="margin-top:8px">Falta actualizar el servidor.</p></div>'; return; }
  const A = S.an || (S.an = { id: '', rango: '1A', panel: 'rsi', vista: 'sub', bb: false, tab: 'activos', tf: 'D', tipo: 'velas', media: 'sma' });
  // Los cedears de la lista traen su historial para mostrar la acción en EE. UU. en US$ (precio y variaciones).
  pedirSeries(idsSeries().concat(listaAnalisis().filter(x => x.a.clase === 'cedear').map(x => x.id))); motorCtxSync();
  if (A.id && !esPC()) { analisisDetalle(el, A); return; }
  const tabs = `<div class="chips" style="margin-bottom:12px">${[['activos', 'Activos'], ['alertas', 'Alertas'], ['diario', 'Diario']].map(([k, n]) => `<button class="chip ${(A.tab || 'activos') === k ? 'on' : ''}" data-act="an-op" data-k="tab" data-v="${k}">${n}</button>`).join('')}</div>`;
  if (A.tab === 'alertas') { el.innerHTML = tabs + alertasRegHtml(); return; }
  if (A.tab === 'diario') { el.innerHTML = tabs + diarioHtml(); return; }
  const L = listaAnalisis();
  if (esPC()) { analisisPC(el, A, tabs, L); return; }
  const hit = new Set(reglasInv().map(evalRegla).filter(x => x.cumple).map(x => x.r.activo)); // en la computadora no se usaba y se calculaba igual
  el.innerHTML = tabs + cartelFondo() + `<div class="grid2"><div><div class="card"><h2>Análisis<small>${L.length} activo${L.length === 1 ? '' : 's'}</small></h2>
    <p class="small mut" style="margin-top:0">Los activos de la cartera y los que sumes para mirar. Tocá uno para ver el gráfico y los indicadores.</p>
    ${L.map(x => { const v = varPrecio(x.id), p = v ? [v.f, v.c] : null; return `<div class="brow" data-act="an-ver" data-id="${esc(x.id)}"><span class="n"><b>${esc(x.id)}</b> ${verDe(x.id) ? verChip(verDe(x.id)) + ' ' : ''}<span class="small mut">${esc(x.a.nombre && x.a.nombre !== x.id ? x.a.nombre : NOM_CLASE[x.a.clase] || '')}</span></span>
      <span class="v num">${p ? precioTxt(p[1], v.mon) : '—'}${cedearAbajo(x, v)}</span></div>
      <p class="small mut" style="margin:-4px 0 10px">${esc(claseAn(x.a))}${x.tiene ? ' · en cartera' : ''}${x.seg?.motivo ? ' · ' + esc(x.seg.motivo) : ''}${p ? ' · precio del ' + ddmm(p[0]) : ''}${hit.has(x.id) ? ' · <b style="color:var(--acc)">alerta</b>' : ''}</p>`; }).join('') || '<p class="small mut">Todavía no hay activos en la cartera ni en seguimiento.</p>'}
    <button class="btn sec full" data-act="an-seg" data-id="">Sumar un activo para mirar</button></div></div>
    <div><div class="card"><h2>Qué muestra</h2><p class="small mut" style="margin-top:0">
    <b>Gráfico:</b> velas diarias, semanales o mensuales (hasta 10 años) con medias simples o exponenciales y volumen. Se pueden superponer bandas de Bollinger, Ichimoku, SAR parabólico, SuperTrend, VWAP anclado, perfil de volumen, Fibonacci y puntos pivote; abajo, RSI, MACD, estocástico, CCI, Williams %R, ADX, ATR u OBV.<br>
    <b>Cedears:</b> por defecto, la acción en EE. UU. en dólares (sin el ruido del tipo de cambio), y la brecha del cedear contra el CCL (la del motor).<br>
    <b>Fuentes:</b> data912 (BYMA), Yahoo Finance (EE. UU., con data912 de respaldo), Coinbase y CoinGecko. Las ON, letras y FCI no tienen historial gratuito.</p></div></div></div>`;
}
/* ───────── Análisis en la computadora: los activos en una tabla con filtros (Stripe) y el detalle del elegido al costado (Linear) ───────── */
/** Último precio y variación del día y de 30 días: con el historial si ya se trajo y, si no, con la pestaña Precios (19 h). */
function varPrecio(id) {
  // En un cedear lo que se analiza es la acción en EE. UU. (en US$); el precio del cedear va aparte (precioEn).
  const D = S.series?.[id], a = activoDe(id), sub = a?.clase === 'cedear' && subUsable(D);
  const P = sub ? D.sub.serie.map(x => [x[0], x[1]]) : D?.serie?.length ? D.serie.map(x => [x[0], x[4]]) : [];
  const ult = P.length ? P[P.length - 1][0] : '';
  if (!sub) for (const x of INV().precios?.[id] || []) if (x[0] > ult && Number(x[1]) > 0) P.push([x[0], Number(x[1])]);
  if (!P.length) return null;
  const u = P.length - 1, [f, c] = P[u], f30 = restarDias(f, 30), i30 = idxHasta(P.map(x => x[0]), f30);
  const d = u > 0 && diasEntre(P[u - 1][0], f) <= 5 ? c / P[u - 1][1] - 1 : null;
  const m = i30 >= 0 && i30 < u && diasEntre(P[i30][0], f30) <= 7 ? c / P[i30][1] - 1 : null;
  return { f, c, d, m, mon: sub || a?.moneda === 'USD' ? 'USD' : 'ARS', sub: sub ? D.sub.ticker || id : '' };
}
/** La serie en EE. UU. de un cedear sirve si es larga o si es la única (un cedear recién listado, sin historial en BYMA). */
const subUsable = D => { const n = D?.sub?.serie?.length || 0; return n > 30 || (n >= 2 && n >= (D.serie || []).length); };
/** Nombre de la clase en Análisis: un cedear es la acción de EE. UU. que representa. */
const claseAn = a => a.clase === 'cedear' ? 'Original en EE. UU. (US$) · cedear en BYMA' : NOM_CLASE[a.clase] || a.clase;
/** Debajo del precio de un cedear (que ya es el de la acción en US$): el del cedear en pesos. */
const cedearAbajo = (x, v) => { if (!v?.sub) return ''; const p = precioEn(x.id, hoy()); return p ? `<div class="small mut">cedear ${precioTxt(p[1], x.a.moneda)}</div>` : ''; };
/** Lo que está superpuesto en el gráfico, para el resumen del plegable. */
function supActivos(A, R, X, med) {
  const L = [med === 'ema' ? 'medias exponenciales' : med === 'no' ? 'sin medias' : 'medias simples'];
  for (const [k, n, ok] of [['bb', 'Bollinger', true], ['ichi', 'Ichimoku', R.ichA], ['sar', 'SAR', R.sar], ['st', 'SuperTrend', R.st], ['vwap', 'VWAP', X.vwap], ['perfil', 'perfil de volumen', X.perfil], ['fib', 'Fibonacci', X.fib], ['piv', 'pivotes', X.piv]]) if (A[k] && ok) L.push(n);
  L.push((PANELES.find(p => p[0] === A.panel) || PANELES[0])[1].replace(/ \(.*/, '') + ' abajo');
  return L.join(', ');
}
/** Detalle de un activo en la computadora: el gráfico a la vista y lo demás en pestañas (Notion: lo avanzado a un clic). */
function detalleTabsPC(A, P) {
  const T = [['graf', 'Gráfico'], ['ind', 'Indicadores'], P.bono && ['bono', 'Bono'], (P.brecha || P.fund) && ['ced', 'Cedear y empresa'], ['ficha', 'Ficha con Claude'], ['alert', 'Alertas y seguimiento']].filter(Boolean);
  const k = T.some(t => t[0] === A.dt) ? A.dt : 'graf';
  const cuerpo = { graf: `<div class="an-2c g">${P.graf}${P.lect}</div>`, ind: `<div class="an-2c">${P.ind}<div>${P.niv || ''}</div></div>`, bono: P.bono,
    ced: `<div class="an-2c">${P.brecha}<div>${P.fund}</div></div>`, ficha: P.ficha, alert: `<div class="an-2c">${P.alert}</div>` }[k];
  return `<div class="dtabs" role="tablist">${T.map(([v, n]) => `<button role="tab" aria-selected="${v === k}" class="${v === k ? 'on' : ''}" data-act="an-op" data-k="dt" data-v="${v}">${n}</button>`).join('')}</div><div class="dtab-c">${cuerpo}</div>`;
}
const FIL_AN = [['todos', 'Todos'], ['cartera', 'Cartera'], ['seg', 'Seguimiento'], ['actuar', 'Para actuar'], ['alertas', 'Con alertas']];
function analisisPC(el, A, tabs, L) {
  const ev = reglasInv().filter(r => r.activa !== false).map(evalRegla), nR = {}, nSi = {};
  for (const x of ev) { nR[x.r.activo] = (nR[x.r.activo] || 0) + 1; if (x.cumple) nSi[x.r.activo] = (nSi[x.r.activo] || 0) + 1; }
  const fil = A.fil || 'todos', ok = { todos: () => true, cartera: x => x.tiene, seg: x => !!x.seg, actuar: x => ['comprar', 'acumular', 'reducir', 'vender'].includes(verDe(x.id)?.estado), alertas: x => nR[x.id] };
  const vis = L.filter(ok[fil] || ok.todos);
  if (!vis.some(x => x.id === A.id)) A.id = vis[0]?.id || '';
  S.anVis = vis.map(x => x.id);
  const filas = vis.map(x => {
    const v = varPrecio(x.id), mon = v?.mon || (x.a.moneda === 'USD' ? 'USD' : 'ARS'), viejo = v && diasEntre(v.f, hoy()) > 4;
    const al = nR[x.id] ? `<span class="al-n${nSi[x.id] ? ' on' : ''}" title="${nR[x.id]} alerta${nR[x.id] > 1 ? 's' : ''} activa${nR[x.id] > 1 ? 's' : ''}${nSi[x.id] ? ', ' + nSi[x.id] + ' se cumple' + (nSi[x.id] > 1 ? 'n' : '') : ''}">${nR[x.id]}</span>` : '<span class="mut">—</span>';
    return `<tr class="${x.id === A.id ? 'sel' : ''}" data-act="an-ver" data-id="${esc(x.id)}"><td class="det"><b>${esc(x.id)}</b><div class="small mut">${esc(x.a.nombre && x.a.nombre !== x.id ? x.a.nombre : NOM_CLASE[x.a.clase] || '')}</div></td>
      <td>${verChip(verDe(x.id))}</td><td class="r num">${v ? precioTxt(v.c, mon) : '—'}${viejo ? `<div class="small mut">al ${ddmm(v.f)}</div>` : cedearAbajo(x, v)}</td>
      <td class="r num ${clSigno(v?.d)}">${v ? pct1(v.d) : '—'}</td><td class="r num ${clSigno(v?.m)}">${v ? pct1(v.m) : '—'}</td><td class="r">${al}</td></tr>`;
  }).join('');
  const cnt = k => L.filter(ok[k]).length;
  el.innerHTML = tabs.replace('<div class="chips"', '<div class="chips an-tabs"') + cartelFondo() + `<div class="an-pc"><div class="an-l"><div class="card tabla">
    <div class="an-hd"><div class="chips">${FIL_AN.map(([k, n]) => `<button class="chip ${fil === k ? 'on' : ''}" data-act="an-op" data-k="fil" data-v="${k}">${n} <span class="mut">${cnt(k)}</span></button>`).join('')}</div></div>
    ${vis.length ? `<table class="tbl movt ant"><thead><tr><th>Activo</th><th title="Veredicto del motor (19 h, con los cierres)">Veredicto</th><th class="r" title="Los cedears, la acción en EE. UU. en US$ (abajo, el cedear en pesos)">Precio</th><th class="r">Día</th><th class="r" title="Contra el precio de hace 30 días">30 días</th><th class="r" title="Alertas activas; en color, las que se cumplen">Alertas</th></tr></thead><tbody>${filas}</tbody></table>`
      : `<div class="empty">${L.length ? 'Ningún activo con este filtro.' : 'Todavía no hay activos en la cartera ni en seguimiento.'}</div>`}
    <div class="an-pie"><button class="btn sec" data-act="an-seg" data-id="">Sumar un activo para mirar</button><span class="small mut">↑ ↓ para recorrer</span></div>
    <details class="plg-in an-info" data-plg="an-info"${S.plg?.['an-info'] ? ' open' : ''}><summary>Qué muestra y de dónde salen los datos</summary><p class="small mut">
    Los activos de la cartera (sin efectivo ni stablecoins) y los que sumes para mirar. Precio y variaciones en la moneda en que cotiza, con el último historial o la pestaña Precios (19 h); los cedears, con la acción en EE. UU. en US$ y el cedear en pesos abajo.<br>
    <b>Gráfico:</b> velas diarias, semanales o mensuales (hasta 10 años) con medias, volumen y, a un clic, Bollinger, Ichimoku, SAR, SuperTrend, VWAP anclado, perfil de volumen, Fibonacci, pivotes y un panel de indicador abajo.<br>
    <b>Cedears:</b> por defecto, la acción en EE. UU. en dólares, y la brecha contra el CCL (la del motor).<br>
    <b>Fuentes:</b> data912 (BYMA), Yahoo Finance, Coinbase y CoinGecko. Las ON, letras y FCI no tienen historial gratuito.</p></details>
    </div></div><div class="an-det" id="an-det"></div></div>`;
  if (A.id) analisisDetalle($('#an-det'), A); else $('#an-det').innerHTML = '<div class="card empty">Elegí un activo para ver el gráfico y los indicadores.</div>';
}
/** Historial de un activo: 4 años para las alertas; 10 en Análisis (velas semanales y mensuales). */
/** Serie de la vista e indicadores ya calculados, por serie bajada (se van con ella): { 'sub|D': { serie, R } }. */
const memoInd = new WeakMap();
/** Cuándo se vuelve a pedir una serie en la sesión: a las 6 horas; después de un error, a los 2 minutos (antes el error quedaba fijo). */
const SERIE_VENCE = 6 * 3600e3, SERIE_REINTENTO = 120e3;
const serieVencida = D => !!(D && D.t && Date.now() - D.t > (D.error ? SERIE_REINTENTO : SERIE_VENCE));
async function cargarSerie(id, anios = 4) {
  S.series = S.series || {};
  const D = S.series[id];
  if ((D && !serieVencida(D) && (D.error || (D.anios || 4) >= anios)) || cargarSerie.en === id) return;
  cargarSerie.en = id;
  try { S.series[id] = Object.assign(await api('serieActivo', id, Math.max(anios, D && !D.error ? D.anios || 4 : 0)), { anios: Math.max(anios, D && !D.error ? D.anios || 4 : 0), t: Date.now() }); }
  catch (e) { if (!D || D.error) S.series[id] = { serie: [], nota: 'No se pudo traer el historial: ' + e.message, error: true, t: Date.now() }; else D.t = Date.now() - SERIE_VENCE + SERIE_REINTENTO; }
  cargarSerie.en = '';
  if (S.view === 'analisis' && S.an?.id === id) vAnalisis();
}
function analisisDetalle(el, A) {
  const a = activoDe(A.id) || { id: A.id, nombre: A.id, clase: 'otro', moneda: 'USD' }, seg = (INV().seguimiento || []).find(s => s.activo === A.id), D = S.series?.[A.id];
  let h = `<div class="row" style="margin-bottom:12px;align-items:center"><button class="btn sec cel" data-act="an-lista">← Lista</button><div style="flex:1"><b style="font-size:18px">${esc(A.id)}</b> <span class="mut">${esc(a.nombre && a.nombre !== a.id ? a.nombre + ' · ' : '')}${esc(claseAn(a))}</span></div></div>`;
  const RC = a.clase === 'cedear' && S.cedears ? ratioCambio(A.id) : null;
  if (RC) h += `<div class="alert" style="margin:0 0 12px"><div>${ratioCambioTxt(A.id, RC)}${Number(a.ratio) > 0 && Math.abs(Number(a.ratio) / RC.ahora - 1) > 1e-6 ? ` Está cargado ${ratioTxt(Number(a.ratio))}.` : ''} <button class="lnk" data-act="inv-activo" data-id="${esc(A.id)}">Revisar</button></div></div>`;
  else if (a.clase === 'cedear' && !S.cedears) cargarCedears();
  const VC = veredictoCard(A.id, a);
  if (!D) { cargarSerie(A.id); el.innerHTML = h + VC + '<div class="card"><p class="mut"><span class="spin"></span> Buscando el historial…</p></div>'; return; }
  if (serieVencida(D)) cargarSerie(A.id, D.anios || 4); // sigue mostrando la que hay mientras llega la nueva
  if (!D.error && (D.anios || 4) < 10) cargarSerie(A.id, 10);
  const tf = UNIDADES[A.tf] ? A.tf : (A.tf = 'D'), UN = UNIDADES[tf];
  const sv = A.vista !== 'sub' ? null : a.clase === 'cedear' ? (subUsable(D) ? velasSub(D) : null) : a.clase === 'accion' ? D.usd || null : null, usaSub = !!sv && (a.clase === 'cedear' || sv.length > 30);
  // La serie de la vista y sus indicadores se guardan por activo, vista y temporalidad: un chip que solo cambia el dibujo no los recalcula
  const kInd = (usaSub ? 'sub' : 'propia') + '|' + tf, MI = memoInd.get(D) || {};
  if (!MI[kInd]) { const b0 = usaSub ? sv : D.serie || [], s0 = tf === 'D' ? b0 : agruparVelas(b0, tf); MI[kInd] = { serie: s0, R: s0.length >= 2 ? indicadores(s0, UN[1]) : null }; memoInd.set(D, MI); }
  const serie = MI[kInd].serie, base = usaSub ? sv : D.serie || [];
  const mon = usaSub || a.moneda === 'USD' ? 'US$' : '$';
  const esBono = ['bono', 'on', 'letra'].includes(a.clase) || !!familiaSob(A.id);
  if (serie.length < 2) {
    if (a.clase === 'cedear' && !S.cedears) cargarCedears();
    // Un ticker equivocado: el cedear parecido de la lista, o la acción de BYMA que sugiere el servidor (YPF → YPFD).
    const P = a.clase === 'cedear' ? cedearesParecidos(A.id) : a.clase === 'accion' ? (D.parecidos || []).map(t => ({ t, n: '' })) : [], usado = INV().ops.some(o => o.activo === A.id) || INV().saldos.some(x => x.activo === A.id);
    const preg = a.clase === 'cedear' ? esc(A.id) + ' no está en la lista de cedears. ¿Es ' + parecidosTxt(P) + '?' : ADR_AR[A.id] ? '' : '¿Es ' + parecidosTxt(P) + '?';
    const mal = P.length ? `${preg ? `<p class="small" style="margin:10px 0 0">${preg}</p>` : ''}${seg && !usado ? `<div class="row" style="margin-top:10px">${P.map(x => `<button class="btn sec" data-act="an-cambiar" data-id="${esc(A.id)}" data-a="${esc(x.t)}">Cambiar por ${esc(x.t)}</button>`).join('')}</div>` : ''}` : '';
    el.innerHTML = h + VC + `<div class="grid2"><div><div class="card"><p class="mut" style="margin:0">${esc(D.nota || 'No hay historial para este activo.')}</p>${mal}</div>${esBono ? bonoCard(A.id, a) : ''}${a.clase === 'cedear' ? fundCard(A.id, a, D) : ''}</div><div>${fichaCard(A.id)}${alertasActivoHtml(A.id)}${segHtml(A.id, seg)}</div></div>`; return;
  }
  if (!RANGOS_TF[tf].includes(A.rango)) A.rango = RANGO_DEF[tf];
  const R = MI[kInd].R, B = a.clase === 'cedear' ? brechaCedear(D.serie || [], D.sub, Number(a.ratio), a, verDe(A.id)) : null, X = extrasGrafico(R, A, A.id);
  if (!panelOk(A.panel, R)) A.panel = 'rsi';
  const chip = (k, v, n, on) => `<button class="chip ${on ? 'on' : ''}" data-act="an-op" data-k="${k}" data-v="${v}">${n}</button>`, med = A.media || 'sma', velas = A.tipo !== 'linea' && R.ohlc;
  const ley = [velas ? `velas: <span class="c-pos">suba</span> o <span class="c-neg">baja</span> en ${tf === 'M' ? 'el mes' : 'la ' + UN[0]}` : '<span style="color:var(--acc)">━</span> precio'];
  if (med !== 'no') ley.push(`<span style="color:var(--c-dis)">━</span> media 20 · <span style="color:var(--ink2)">┅</span> media 50 · <span style="color:var(--mut)">━</span> media 200 (${med === 'ema' ? 'exponenciales' : 'simples'})`);
  if (A.bb) ley.push('bandas de Bollinger (20, 2)');
  if (A.ichi && R.ichA) ley.push('<span style="color:var(--c-ess)">━</span> Tenkan · <span style="color:var(--c-gas)">━</span> Kijun · <span style="color:var(--c-otr)">━</span> Chikou · nube verde si la Senkou A está arriba y roja si está abajo');
  if (A.sar && R.sar) ley.push('<span style="color:var(--ink2)">•</span> SAR parabólico (0,02; 0,2)');
  if (A.st && R.st) ley.push('SuperTrend (10, 3): <span class="c-pos">en alza</span> o <span class="c-neg">en baja</span>');
  if (A.vwap && X.vwap) ley.push(`<span style="color:var(--acc2)">━</span> VWAP desde el ${fechaNum(R.F[X.ancla])}`);
  if (A.perfil && X.perfil) ley.push('perfil de volumen (más oscuro: el nivel con más volumen y el 70% alrededor)');
  if (A.fib && X.fib) ley.push('<span style="color:var(--c-otr)">┄</span> Fibonacci');
  if (A.piv && X.piv) ley.push(`<span style="color:var(--c-ess)">┄</span> pivotes con ${X.piv.base}`);
  if (usaSub && a.clase === 'accion') ley.push('precio en pesos dividido por el CCL de cada día');
  const aj = a.clase === 'accion' ? (D.ajustes || []).filter(x => base.length && x.fecha > base[0][0]) : [];
  if (aj.length) ley.push('corregido por ' + aj.map(x => (x.factor < 1 ? 'el contrasplit de ' + splitTxt(x.factor) : Number.isInteger(x.factor) ? 'el split de ' + splitTxt(x.factor) : 'el dividendo en acciones del ' + cant(Math.round((x.factor - 1) * 100)) + '%') + ' del ' + fechaNum(x.fecha)).join(' y ') + ': la fuente da los precios de antes sin corregir');
  if (!R.ohlc) ley.push(usaSub && a.clase === 'cedear' ? 'solo cierre: Yahoo no respondió, así que no hay velas ni los indicadores que usan máximo y mínimo' : 'la fuente da solo el cierre');
  else if (!R.conVol) ley.push('sin volumen en la fuente');
  const P = {};
  P.graf = `<div class="card"><div class="row" style="justify-content:space-between;align-items:baseline"><div><div class="big num" style="font-size:26px">${mon} ${fmtP(R.ultimo.c)}</div>
    <div class="small mut">${fechaNum(R.ultimo.fecha)} · ${UN[0]} <span class="${clSigno(R.var.d)}">${pct1(R.var.d)}</span>${tf !== 'M' ? ` · mes <span class="${clSigno(R.var.m)}">${pct1(R.var.m)}</span>` : ''} · año <span class="${clSigno(R.var.a)}">${pct1(R.var.a)}</span></div></div></div>
    ${a.clase === 'cedear' && D.sub?.serie?.length ? `<div class="chips" style="margin-top:10px">${[['sub', 'Acción en EE. UU. (US$)'], ['local', 'Cedear en pesos']].map(([k, n]) => chip('vista', k, n, A.vista === k)).join('')}</div>` : ''}
    ${a.clase === 'accion' && D.usd?.length > 30 ? `<div class="chips" style="margin-top:10px">${[['sub', 'En US$ (al CCL)'], ['local', 'En pesos']].map(([k, n]) => chip('vista', k, n, A.vista === k)).join('')}</div>` : ''}
    <div class="chips" style="margin-top:8px">${Object.keys(UNIDADES).map(k => chip('tf', k, UNIDADES[k][2], tf === k)).join('')}${R.ohlc ? chip('tipo', 'velas', 'Velas', velas) + chip('tipo', 'linea', 'Línea', !velas) : ''}</div>
    <div class="chips" style="margin-top:8px">${RANGOS_TF[tf].map(k => chip('rango', k, k, A.rango === k)).join('')}</div>
    ${esPC() ? `<details class="plg-in an-sup" data-plg="an-sup"${S.plg?.['an-sup'] ? ' open' : ''}><summary>Superponer y panel de abajo<span class="mut" style="font-weight:400"> · ${esc(supActivos(A, R, X, med))}</span></summary>` : ''}
    <div class="chips" style="margin-top:8px">${chip('media', med === 'sma' ? 'no' : 'sma', 'Medias simples', med === 'sma')}${chip('media', med === 'ema' ? 'no' : 'ema', 'Exponenciales', med === 'ema')}${chip('bb', A.bb ? '' : '1', 'Bandas', A.bb)}
      ${R.ichA ? chip('ichi', A.ichi ? '' : '1', 'Ichimoku', A.ichi) + chip('sar', A.sar ? '' : '1', 'SAR', A.sar) + chip('st', A.st ? '' : '1', 'SuperTrend', A.st) : ''}
      ${X.vwap ? chip('vwap', A.vwap ? '' : '1', 'VWAP anclado', A.vwap) + chip('perfil', A.perfil ? '' : '1', 'Perfil de volumen', A.perfil) : ''}
      ${X.fib ? chip('fib', A.fib ? '' : '1', 'Fibonacci', A.fib) : ''}${X.piv ? chip('piv', A.piv ? '' : '1', 'Pivotes', A.piv) : ''}</div>
    ${A.vwap && X.vwap ? `<div class="chips" style="margin-top:8px"><span class="small mut" style="align-self:center">VWAP desde:</span>${chip('vwapA', 'min', 'el mínimo del período', X.vwapModo === 'min')}${chip('vwapA', 'max', 'el máximo', X.vwapModo === 'max')}${X.entrada ? chip('vwapA', 'entrada', 'tu entrada (' + fechaNum(X.entrada) + ')', X.vwapModo === 'entrada') : ''}</div>` : ''}
    <div class="row" style="margin-top:8px;align-items:center"><label class="small mut" for="an-panel" style="flex:0 0 auto">Panel de abajo</label><select id="an-panel" data-on="an-panel" style="flex:1">${optsDe(PANELES.filter(p => panelOk(p[0], R)).map(p => [p[0], p[1]]), A.panel)}</select></div>${esPC() ? '</details>' : ''}
    <div class="fig" id="fig-an" style="height:380px;margin-top:10px" role="img" aria-label="Gráfico de ${esc(A.id)}"><svg></svg></div>
    <div class="small mut" style="margin-top:6px">${ley.join(' · ')}</div></div>`;
  const L = lecturaTecnica(R);
  P.lect = `<div class="card" style="margin-top:16px"><h2>Lectura de los indicadores<small>${UN[2].toLowerCase()}</small></h2><ul class="small" style="margin:0;padding-left:18px;line-height:1.6">${L.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <p class="small mut" style="margin:10px 0 0">Describe lo que muestran los indicadores con los nombres que usa el análisis técnico. El veredicto es el del motor, arriba.</p></div>`;
  P.niv = nivelesHtml(R, X);
  const u = R.n - 1, c = R.C[u], fila = (n, v) => `<tr><td>${n}</td><td class="r num">${v}</td></tr>`, sec = t => `<tr><td colspan="2" class="small" style="padding-top:12px"><b>${t}</b></td></tr>`;
  const v3 = (...xs) => xs.map(fmtP).join(' / '), ent = x => x == null ? '—' : numS(x, 0), falta = '<span class="small mut">falta máximo y mínimo</span>', sh = (a, b) => `${a}<div class="small mut">${b}</div>`;
  const desde = arr => { let j = u; while (j > 0 && arr[j - 1] === arr[u]) j--; return j > 0 && arr[j - 1] != null ? ' desde el ' + fechaNum(R.F[j]) : ''; };
  const O = (f, ok) => R.ohlc ? (ok ? f() : '—') : falta;
  P.ficha = fichaCard(A.id);
  P.ind = `<div class="card" style="margin-top:16px"><h2>Indicadores<small>${esc(fechaNum(R.ultimo.fecha))} · ${UN[2].toLowerCase()}</small></h2><table class="tbl inv">
    ${sec('Tendencia')}
    ${fila('Medias simples 20 / 50 / 200', v3(R.s20[u], R.s50[u], R.s200[u]))}
    ${fila('Medias exponenciales 20 / 50 / 200', v3(R.e20[u], R.e50[u], R.e200[u]))}
    ${fila('ADX / +DI / −DI (14)', O(() => [R.adx[u], R.pdi[u], R.mdi[u]].map(ent).join(' / '), R.adx?.[u] != null))}
    ${fila('SuperTrend (10, 3)', O(() => sh(fmtP(R.st[u]), (R.stDir[u] > 0 ? 'en alza' : 'en baja') + desde(R.stDir)), R.st?.[u] != null))}
    ${fila('SAR parabólico', O(() => sh(fmtP(R.sar[u]), (R.sarAlza[u] ? 'debajo' : 'encima') + ' del precio' + desde(R.sarAlza)), R.sar?.[u] != null))}
    ${fila('Ichimoku: Tenkan / Kijun', O(() => v3(R.tenkan[u], R.kijun[u]), R.kijun?.[u] != null))}
    ${fila('Nube de Ichimoku', O(() => fmtP(Math.min(R.ichA[u], R.ichB[u])) + ' a ' + fmtP(Math.max(R.ichA[u], R.ichB[u])), R.ichA?.[u] != null && R.ichB?.[u] != null))}
    ${sec('Impulso')}
    ${fila('RSI (14)', R.rsi[u] == null ? '—' : Math.round(R.rsi[u]))}
    ${fila('MACD / señal', R.macd[u] == null ? '—' : fmtP(R.macd[u]) + ' / ' + fmtP(R.sig[u]))}
    ${fila('Estocástico %K / %D (14, 3, 3)', O(() => ent(R.stK[u]) + ' / ' + ent(R.stD[u]), R.stK?.[u] != null))}
    ${fila('CCI (20)', O(() => ent(R.cci[u]), R.cci?.[u] != null))}
    ${fila('Williams %R (14)', O(() => ent(R.wr[u]), R.wr?.[u] != null))}
    ${sec('Volatilidad')}
    ${fila('Bandas de Bollinger (20, 2)', R.bu[u] == null ? '—' : fmtP(R.bl[u]) + ' a ' + fmtP(R.bu[u]))}
    ${fila('ATR (14)', O(() => sh(fmtP(R.atr[u]), pct(R.atr[u] / c) + ' del precio'), R.atr?.[u] != null))}
    ${fila('Volatilidad anualizada', R.vol == null ? '—' : pct(R.vol))}
    ${R.conVol ? sec('Volumen') + (R.volRel != null ? fila('Volumen relativo (20 velas)', R.volRel.toFixed(1).replace('.', ',') + ' ×') : '')
      + (R.obv && u >= 20 ? fila('OBV, últimas 20 velas', R.obv[u] >= R.obv[u - 20] ? 'sube' : 'baja') : '')
      + (X.vwap?.[u] != null ? fila('VWAP anclado', sh(fmtP(X.vwap[u]), 'desde el ' + fechaNum(R.F[X.ancla]))) : '') : ''}
    ${sec('Últimas 52 semanas')}
    ${fila('Máximo', fmtP(R.max52.v) + `<div class="small mut">${fechaNum(R.max52.f)}</div>`)}
    ${fila('Mínimo', fmtP(R.min52.v) + `<div class="small mut">${fechaNum(R.min52.f)}</div>`)}
    ${fila('Caída desde el máximo', `<span class="${clSigno(R.caida)}">${pct1(R.caida)}</span>`)}</table></div>`;
  P.bono = esBono ? bonoCard(A.id, a) : '';
  P.brecha = a.clase !== 'cedear' ? '' : `<div class="card" style="margin-top:16px"><h2>Brecha del cedear</h2>${B ? `<table class="tbl inv">
    ${fila(B.usd ? 'Cedear en dólares' : 'Cedear en pesos', (B.usd ? 'US$ ' : '$ ') + fmtP(B.ced))}${fila('Acción en EE. UU.', 'US$ ' + fmtP(B.sub))}${fila('Ratio', cant(Number(a.ratio)) + ' cedears por acción')}
    ${B.usd ? fila('Paridad', 'US$ ' + fmtP(B.sub / Number(a.ratio))) : fila('Dólar implícito', ars(B.impl))}${fila(B.usd ? '<b>Brecha contra la paridad</b>' : '<b>Brecha contra el CCL</b>', B.brecha == null ? '<span class="small mut">la calcula el motor a las 19 h</span>' : `<b>${pct1(B.brecha)}</b>`)}</table>
    <p class="small mut" style="margin:8px 0 0">Cierres del ${fechaNum(B.f)}${B.brecha != null ? '; la brecha es la del motor, al ' + fechaNum(B.fBrecha) : ''}. ${B.usd ? 'Positiva: el cedear en dólares cuesta más que la acción; negativa, menos.' : 'Positiva: el cedear cuesta más que comprar la acción con dólares CCL; negativa, menos. El MEP no entra: la diferencia entre el CCL y el MEP (el canje) es la misma para todos los cedears.'}</p>${Math.abs(B.brecha || 0) > 0.15 ? `<p class="small" style="margin:8px 0 0">Una brecha de más del 15% suele ser un ratio mal cargado o un precio viejo${ratioLista(A.id) ? ': según la lista de cedears, el ratio es ' + ratioTxt(ratioLista(A.id).r) : ''}.</p>` : ''}`
    : `<p class="small mut" style="margin-top:0">${Number(a.ratio) > 0 ? 'Falta el historial de la acción en EE. UU.' + (D.nota ? ' (' + esc(D.nota) + ')' : '') : 'Cargá el ratio del cedear (cuántos cedears equivalen a una acción; lo publica BYMA) para ver la brecha.'}</p>`}
    <button class="btn sec full" style="margin-top:8px" data-act="inv-activo" data-id="${esc(A.id)}">Editar ratio y subyacente</button></div>`;
  P.fund = a.clase === 'cedear' ? fundCard(A.id, a, D) : '';
  P.alert = alertasActivoHtml(A.id) + segHtml(A.id, seg);
  h += VC + (esPC() ? detalleTabsPC(A, P) : `<div class="grid2"><div>${P.graf}${P.lect}${P.niv}</div><div>${P.ficha}${P.ind}${P.bono}${P.brecha}${P.fund}${P.alert}</div></div>`);
  el.innerHTML = h;
  dibujarAnalisis(R, A, X);
}
function segHtml(id, seg) {
  return `<div class="card" style="margin-top:16px"><h2>Seguimiento</h2>${seg ? `<p class="small" style="margin-top:0">Desde el ${esc(fechaNum(seg.desde))}${seg.motivo ? '<br>Motivo: ' + esc(seg.motivo) : ''}${seg.nota ? '<br>' + esc(seg.nota) : ''}</p>
    <div class="row"><button class="btn sec" data-act="an-seg" data-id="${esc(id)}">Editar</button><button class="btn sec" data-act="an-quitar" data-id="${esc(id)}">Quitar de la lista</button></div>`
    : `<p class="small mut" style="margin-top:0">${'Está en la lista porque es parte de la cartera.'}</p><button class="btn sec full" data-act="an-seg" data-id="${esc(id)}">Anotar un motivo</button>`}</div>`;
}
const PANELES = [['rsi', 'RSI (14)', ''], ['macd', 'MACD (12, 26, 9)', ''], ['estoc', 'Estocástico (14, 3, 3)', 'ohlc'], ['cci', 'CCI (20)', 'ohlc'], ['wr', 'Williams %R (14)', 'ohlc'],
  ['adx', 'ADX, +DI y −DI (14)', 'ohlc'], ['atr', 'ATR (14)', 'ohlc'], ['obv', 'OBV (volumen en balance)', 'vol']];
const panelOk = (k, R) => { const p = PANELES.find(x => x[0] === k); return !!p && (!p[2] || (p[2] === 'ohlc' ? R.ohlc : R.conVol)); };
const fmtEje = v => Math.abs(v) >= 1e9 ? (v / 1e9).toFixed(1).replace('.', ',') + ' mil M' : Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1).replace('.', ',') + ' M' : fmtP(v);
/** Lo que el gráfico necesita además de los indicadores: desde qué vela se ve, VWAP anclado, perfil de volumen, Fibonacci y pivotes. */
function extrasGrafico(R, A, id) {
  const dias = (RANGOS.find(r => r[0] === A.rango) || ['1A', 366])[1], u = R.n - 1, i0 = Math.max(0, idxHasta(R.F, restarDias(R.ultimo.fecha, dias)) + 1);
  const ent = diarioL().filter(d => d.activo === id && !d.fSalida && !d.borrado && d.fEntrada).sort((p, q) => p.fEntrada < q.fEntrada ? -1 : 1)[0];
  const X = { i0, entrada: ent ? ent.fEntrada : '' };
  if (R.conVol && R.ohlc) {
    let im = i0, iM = i0; for (let i = i0; i <= u; i++) { if (R.L[i] < R.L[im]) im = i; if (R.H[i] > R.H[iM]) iM = i; }
    X.vwapModo = A.vwapA === 'entrada' && !X.entrada ? 'min' : A.vwapA || (X.entrada ? 'entrada' : 'min');
    X.ancla = X.vwapModo === 'max' ? iM : X.vwapModo === 'entrada' ? Math.min(u, idxHasta(R.F, restarDias(X.entrada, 1)) + 1) : im;
    X.vwap = vwapDesde(R, X.ancla); X.perfil = perfilVol(R, i0, u);
  }
  X.fib = fibo(R, i0, u); X.piv = R.ohlc ? pivotes(R, A.tf || 'D') : null;
  return X;
}
/** Gráfico en SVG: velas o línea con lo que se elija superponer, volumen abajo del precio y un panel de indicador. */
function dibujarAnalisis(R, A, X) {
  const s = $('#fig-an svg'); if (!s) return;
  X = X || { i0: 0 };
  const i0 = X.i0, u = R.n - 1, fut = A.ichi && R.ichA ? 25 : 0, last = u + fut, nV = last - i0 + 1;
  const velas = A.tipo !== 'linea' && R.ohlc, med = (A.media || 'sma') === 'ema' ? ['e20', 'e50', 'e200'] : A.media === 'no' ? [] : ['s20', 's50', 's200'];
  const draw = () => {
    const W = s.clientWidth, Hh = s.clientHeight; if (!W || u - i0 < 1) return;
    s.__dib = W + 'x' + Hh;
    const pl = W < 520 ? 44 : 60, pr = 6, pt = 8, h1 = Math.round((Hh - 24) * 0.68), g2 = 14, h2 = Hh - 24 - h1 - g2, cw = (W - pl - pr) / nV, x = i => pl + (i - i0 + 0.5) * cw;
    const vis = (arr, hasta) => arr ? arr.slice(i0, (hasta ?? u) + 1).filter(v => v != null && isFinite(v)) : [];
    let vals = velas ? vis(R.H).concat(vis(R.L)) : vis(R.C);
    for (const k of med) vals = vals.concat(vis(R[k]));
    if (A.bb) vals = vals.concat(vis(R.bu), vis(R.bl));
    if (A.ichi && R.ichA) vals = vals.concat(vis(R.ichA, last), vis(R.ichB, last), vis(R.tenkan), vis(R.kijun));
    if (A.sar && R.sar) vals = vals.concat(vis(R.sar));
    if (A.st && R.st) vals = vals.concat(vis(R.st));
    if (A.vwap && X.vwap) vals = vals.concat(vis(X.vwap));
    let mn = Infinity, mx = -Infinity; for (const v of vals) { if (v < mn) mn = v; if (v > mx) mx = v; }
    const pad0 = (mx - mn) * 0.06 || mx * 0.05 || 1; mn -= pad0; mx += pad0;
    const y = v => pt + h1 * (1 - (v - mn) / (mx - mn)), dentro = v => v != null && v >= mn && v <= mx;
    const ruta = (arr, yy, hasta) => { let d = '', on = false; for (let i = i0; i <= (hasta ?? u); i++) { const v = arr[i]; if (v == null || !isFinite(v)) { on = false; continue; } d += (on ? 'L' : 'M') + x(i).toFixed(1) + ',' + yy(v).toFixed(1); on = true; } return d; };
    const linea = (arr, col, w, dash, hasta) => { const d = arr ? ruta(arr, y, hasta) : ''; return d ? `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}"${dash ? ' stroke-dasharray="4 3"' : ''}/>` : ''; };
    const txt = (xx, yy, t, anchor, col) => `<text x="${Number(xx).toFixed(1)}" y="${Number(yy).toFixed(1)}" text-anchor="${anchor || 'end'}" font-size="10" fill="${col || 'var(--mut)'}">${esc(t)}</text>`;
    const hline = (v, col, dash, x1, x2) => `<line x1="${(x1 ?? pl).toFixed(1)}" x2="${(x2 ?? W - pr).toFixed(1)}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="${col}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
    // Etiquetas de niveles: si dos quedan a menos de 11 px, se muestra solo la primera (las líneas se dibujan igual)
    const usadas = { start: [], end: [] }, etiqueta = (xx, yy, t, anchor, col) => { const L = usadas[anchor]; if (L.some(z => Math.abs(z - yy) < 11)) return ''; L.push(yy); return txt(xx, yy, t, anchor, col); };
    let g = '';
    for (let k = 0; k <= 4; k++) { const v = mn + (mx - mn) * k / 4; g += hline(v, 'var(--line2)') + txt(pl - 6, y(v) + 4, fmtP(v)); }
    if (R.conVol) {
      let vm = 0; for (let i = i0; i <= u; i++) vm = Math.max(vm, R.V[i]);
      const bw = Math.max(1, cw - 1);
      if (vm > 0) for (let i = i0; i <= u; i++) if (R.V[i]) { const hv = R.V[i] / vm * h1 * 0.22; g += `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${(pt + h1 - hv).toFixed(1)}" width="${bw.toFixed(1)}" height="${hv.toFixed(1)}" fill="var(--c-gas)" opacity=".35"/>`; }
    }
    if (A.perfil && X.perfil) {
      const P = X.perfil, vm = Math.max(...P.v), an = (W - pl - pr) * 0.25;
      P.v.forEach((v, b) => {
        if (!v) return;
        const ya = Math.max(pt, y(P.lo + (b + 1) * P.paso)), yb = Math.min(pt + h1, y(P.lo + b * P.paso)), w = v / vm * an;
        g += `<rect x="${(W - pr - w).toFixed(1)}" y="${ya.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(0.5, yb - ya - 1).toFixed(1)}" fill="var(--acc)" opacity="${b === P.poc ? 0.5 : b >= P.a && b <= P.z ? 0.28 : 0.12}"/>`;
      });
    }
    if (A.ichi && R.ichA) {
      for (let i = i0; i < last; i++) {
        const a1 = R.ichA[i], b1 = R.ichB[i], a2 = R.ichA[i + 1], b2 = R.ichB[i + 1]; if (a1 == null || b1 == null || a2 == null || b2 == null) continue;
        g += `<path d="M${x(i).toFixed(1)},${y(a1).toFixed(1)}L${x(i + 1).toFixed(1)},${y(a2).toFixed(1)}L${x(i + 1).toFixed(1)},${y(b2).toFixed(1)}L${x(i).toFixed(1)},${y(b1).toFixed(1)}Z" fill="${a1 >= b1 ? 'var(--pos)' : 'var(--neg)'}" opacity=".12"/>`;
      }
      g += linea(R.ichA, 'var(--pos)', 0.8, false, last) + linea(R.ichB, 'var(--neg)', 0.8, false, last);
    }
    if (A.bb) { let d = ''; for (let i = i0; i <= u; i++) if (R.bu[i] != null) d += (d ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(R.bu[i]).toFixed(1); for (let i = u; i >= i0; i--) if (R.bl[i] != null) d += 'L' + x(i).toFixed(1) + ',' + y(R.bl[i]).toFixed(1); if (d) g += `<path d="${d}Z" fill="var(--acc-soft)" stroke="none"/>`; }
    if (A.fib && X.fib) for (const f of X.fib.ret.concat(X.fib.ext)) if (dentro(f.p)) g += hline(f.p, 'var(--c-otr)', '2 3', x(Math.min(X.fib.im, X.fib.iM))) + etiqueta(W - pr - 2, y(f.p) - 2, String(+(f.r * 100).toFixed(1)).replace('.', ',') + '%', 'end', 'var(--c-otr)');
    if (A.piv && X.piv) for (const k of ['R3', 'R2', 'R1', 'P', 'S1', 'S2', 'S3']) if (dentro(X.piv[k])) g += hline(X.piv[k], 'var(--c-ess)', '5 3') + etiqueta(pl + 2, y(X.piv[k]) - 2, k, 'start', 'var(--c-ess)');
    g += med.map((k, j) => linea(R[k], ['var(--c-dis)', 'var(--ink2)', 'var(--mut)'][j], [1.2, 1.2, 1.5][j], j === 1)).join('');
    if (A.ichi && R.ichA) g += linea(R.tenkan, 'var(--c-ess)', 1.1) + linea(R.kijun, 'var(--c-gas)', 1.1) + linea(R.chik, 'var(--c-otr)', 1);
    if (velas) {
      const bw = Math.max(1, cw * 0.7);
      for (let i = i0; i <= u; i++) {
        const o = R.O[i], c = R.C[i], col = c >= o ? 'var(--pos)' : 'var(--neg)', xi = x(i).toFixed(1), yt = y(Math.max(o, c)), yb = y(Math.min(o, c));
        g += `<line x1="${xi}" x2="${xi}" y1="${y(R.H[i]).toFixed(1)}" y2="${y(R.L[i]).toFixed(1)}" stroke="${col}"/><rect x="${(x(i) - bw / 2).toFixed(1)}" y="${yt.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, yb - yt).toFixed(1)}" fill="${col}"/>`;
      }
    } else g += linea(R.C, 'var(--acc)', 1.8);
    if (A.sar && R.sar) for (let i = i0; i <= u; i++) if (R.sar[i] != null) g += `<circle cx="${x(i).toFixed(1)}" cy="${y(R.sar[i]).toFixed(1)}" r="${cw > 4 ? 1.8 : 1.1}" fill="var(--ink2)"/>`;
    if (A.st && R.st) {
      const d = { 1: '', '-1': '' }; let prev = null;
      for (let i = i0; i <= u; i++) { const v = R.st[i], dr = R.stDir[i]; if (v == null) { prev = null; continue; } d[dr] += (prev === dr ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1); prev = dr; }
      if (d[1]) g += `<path d="${d[1]}" fill="none" stroke="var(--pos)" stroke-width="1.6"/>`;
      if (d[-1]) g += `<path d="${d[-1]}" fill="none" stroke="var(--neg)" stroke-width="1.6"/>`;
    }
    if (A.vwap && X.vwap) g += linea(X.vwap, 'var(--acc2)', 1.6);
    // Panel de abajo
    const t2 = pt + h1 + g2, p = panelOk(A.panel, R) ? A.panel : 'rsi';
    const panel = (series, o) => {
      let lo = o.min, hi = o.max;
      if (lo == null || hi == null) {
        let a = Infinity, b = -Infinity; for (const [arr] of series) for (const v of vis(arr)) { if (v < a) a = v; if (v > b) b = v; }
        for (const v of o.incluir || []) { a = Math.min(a, v); b = Math.max(b, v); }
        if (!isFinite(a)) { a = 0; b = 1; }
        if (o.sim) { const m = Math.max(Math.abs(a), Math.abs(b)) || 1; a = -m; b = m; }
        if (b === a) { a -= 1; b += 1; }
        lo = lo ?? a; hi = hi ?? b;
      }
      const y2 = v => t2 + h2 * (1 - (v - lo) / (hi - lo));
      let q = '';
      for (const v of o.guias || []) q += `<line x1="${pl}" x2="${W - pr}" y1="${y2(v).toFixed(1)}" y2="${y2(v).toFixed(1)}" stroke="var(--line)" stroke-dasharray="3 3"/>` + txt(pl - 6, y2(v) + 4, fmtEje(v));
      if (o.hist) { const bw = Math.max(1, cw - 1); for (let i = i0; i <= u; i++) { const v = o.hist[i]; if (v != null) q += `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${Math.min(y2(0), y2(v)).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.abs(y2(v) - y2(0)).toFixed(1)}" fill="${v >= 0 ? 'var(--pos)' : 'var(--neg)'}" opacity=".45"/>`; } }
      for (const [arr, col, w] of series) { const d = ruta(arr, y2); if (d) q += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w || 1.3}"/>`; }
      return q + txt(pl + 4, t2 + 10, o.nombre, 'start');
    };
    g += p === 'macd' ? panel([[R.macd, 'var(--acc)'], [R.sig, 'var(--mut)']], { sim: true, guias: [0], hist: R.hist, nombre: 'MACD' })
      : p === 'estoc' ? panel([[R.stK, 'var(--acc)'], [R.stD, 'var(--mut)']], { min: 0, max: 100, guias: [20, 80], nombre: 'Estoc.' })
      : p === 'cci' ? panel([[R.cci, 'var(--acc)']], { sim: true, incluir: [-150, 150], guias: [-100, 100], nombre: 'CCI' })
      : p === 'wr' ? panel([[R.wr, 'var(--acc)']], { min: -100, max: 0, guias: [-80, -20], nombre: '%R' })
      : p === 'adx' ? panel([[R.adx, 'var(--acc)', 1.6], [R.pdi, 'var(--pos)'], [R.mdi, 'var(--neg)']], { min: 0, incluir: [0, 50], guias: [25], nombre: 'ADX' })
      : p === 'atr' ? panel([[R.atr, 'var(--acc)']], { nombre: 'ATR' })
      : p === 'obv' ? panel([[R.obv, 'var(--acc)']], { nombre: 'OBV' })
      : panel([[R.rsi, 'var(--acc)']], { min: 0, max: 100, guias: [30, 70], nombre: 'RSI' });
    const sp = diasEntre(R.F[i0], R.F[u]);
    for (let k = 0; k < 4; k++) { const i = i0 + Math.round((u - i0) * (k + 0.5) / 4), f = R.F[i]; g += txt(x(i), Hh - 6, sp > 366 ? f.slice(5, 7) + '/' + f.slice(2, 4) : ddmm(f), 'middle'); }
    s.innerHTML = g;
  };
  if (window.__roAn) window.__roAn.disconnect();
  // El ResizeObserver avisa también al empezar a observar: sin este control el gráfico se dibujaba dos veces en cada toque.
  window.__roAn = new ResizeObserver(() => { if (s.__dib !== s.clientWidth + 'x' + s.clientHeight) draw(); }); window.__roAn.observe(s); draw();
}
/** Niveles del período que se mira: Fibonacci, puntos pivote y perfil de volumen. */
function nivelesHtml(R, X) {
  const F = X.fib, P = X.piv, V = X.perfil, fila = (n, v) => `<tr><td>${n}</td><td class="r num">${v}</td></tr>`, pc = r => String(+(r * 100).toFixed(1)).replace('.', ',') + '%';
  if (!F && !P && !V) return '';
  return `<div class="card" style="margin-top:16px"><h2>Niveles<small>del período que mirás</small></h2>
    ${F ? `<p class="small" style="margin-top:0"><b>Fibonacci</b> · ${F.sube ? 'de la suba' : 'de la baja'} entre ${fmtP(F.lo)} (${fechaNum(R.F[F.im])}) y ${fmtP(F.hi)} (${fechaNum(R.F[F.iM])})</p>
      <table class="tbl inv">${F.ret.map(x => fila('Retroceso ' + pc(x.r), fmtP(x.p))).join('')}${F.ext.map(x => fila('Extensión ' + pc(x.r), fmtP(x.p))).join('')}</table>` : ''}
    ${P ? `<p class="small" style="margin:12px 0 4px"><b>Puntos pivote</b> · clásicos, con ${P.base}: máximo ${fmtP(P.H)}, mínimo ${fmtP(P.L)} y cierre ${fmtP(P.C)}</p>
      <table class="tbl inv">${['R3', 'R2', 'R1', 'P', 'S1', 'S2', 'S3'].map(k => fila(k === 'P' ? 'Pivote (P)' : k, fmtP(P[k]))).join('')}</table>` : ''}
    ${V ? `<p class="small" style="margin:12px 0 0"><b>Perfil de volumen</b> · el nivel con más volumen está en ${fmtP(V.pocP)} y el 70% del volumen se operó entre ${fmtP(V.vaLo)} y ${fmtP(V.vaHi)}. Es una aproximación: reparte el volumen de cada vela entre su máximo y su mínimo.</p>` : ''}
    <p class="small mut" style="margin:10px 0 0">Son cálculos sobre el precio que el análisis técnico usa como referencia de soportes y resistencias. No son predicciones.</p></div>`;
}
/* ───────── Ficha con Claude (Etapa 2b, A5): postura, datos, noticias con fuentes, riesgos y niveles ───────── */
const r5 = x => x == null || !isFinite(x) ? null : Number(Number(x).toPrecision(5));
const pctN = x => x == null || !isFinite(x) ? null : Math.round(x * 1000) / 10;
/** Lo que la app ya calculó de un activo, para que Claude lo resuma (técnico diario, fundamentales, bono y posición). */
function datosFicha(id) {
  const a = activoDe(id) || { id, nombre: id, clase: 'otro', moneda: 'USD' }, D = S.series?.[id], f = hoy();
  const out = { activo: { id, nombre: a.nombre || id, clase: NOM_CLASE[a.clase] || a.clase, moneda: a.moneda } };
  if (a.clase === 'cedear') Object.assign(out.activo, { accionEnEEUU: a.subyacente || a.idFuente || id, ratioCedear: Number(a.ratio) || null });
  const p = precioEn(id, f); if (p) out.precio = { fecha: p[0], valor: r5(p[1]), moneda: a.moneda === 'USD' ? 'US$' : '$' };
  const s = serieIndic(id);
  if (s && s.serie.length > 30) {
    const R = indicadores(s.serie), u = R.n - 1, c = R.C[u], v = k => r5(R[k]?.[u]);
    out.tecnico = { de: s.sub ? 'acción en EE. UU., en US$' : s.usd ? 'precio en pesos pasado a US$ al CCL de cada día' : 'precio local', fecha: R.ultimo.fecha, cierre: r5(c),
      variacionPct: { dia: pctN(R.var.d), mes: pctN(R.var.m), anio: pctN(R.var.a) }, mediasSimples: { m20: v('s20'), m50: v('s50'), m200: v('s200') }, mediasExponenciales: { m20: v('e20'), m50: v('e50'), m200: v('e200') },
      rsi14: v('rsi'), macd: v('macd'), senalMacd: v('sig'), adx14: v('adx'), masDI: v('pdi'), menosDI: v('mdi'), superTrend: R.stDir?.[u] == null ? null : R.stDir[u] > 0 ? 'en alza' : 'en baja',
      sar: R.sarAlza?.[u] == null ? null : R.sarAlza[u] ? 'debajo del precio' : 'encima del precio', estocasticoK: v('stK'), cci20: v('cci'), williamsR: v('wr'),
      atrPctDelPrecio: R.atr?.[u] != null ? pctN(R.atr[u] / c) : null, volatilidadAnualPct: pctN(R.vol), maximo52: r5(R.max52.v), minimo52: r5(R.min52.v), caidaDesdeMaximoPct: pctN(R.caida),
      cruceMedias50y200: R.cruce ? { fecha: R.cruce.f, tipo: R.cruce.alcista ? 'la de 50 pasó sobre la de 200' : 'la de 50 pasó bajo la de 200' } : null, lectura: lecturaTecnica(R) };
    if (R.ichA?.[u] != null && R.ichB?.[u] != null) out.tecnico.nubeIchimoku = c > Math.max(R.ichA[u], R.ichB[u]) ? 'por encima' : c < Math.min(R.ichA[u], R.ichB[u]) ? 'por debajo' : 'dentro';
  }
  if (a.clase === 'cedear') {
    const B = D ? brechaCedear(D.serie || [], D.sub, Number(a.ratio), a, verDe(id)) : null;
    if (B && B.brecha != null) out.brechaCedearPct = Object.assign({ fecha: B.fBrecha, valor: pctN(B.brecha), contra: B.usd ? 'paridad directa' : 'CCL (la del motor)' }, B.usd ? {} : { dolarImplicito: r5(B.impl) });
    const F = S.fund?.[id];
    if (F?.anual?.fin?.length) {
      const pu = precioSub(id, a, D), M = multiplos(F, pu?.p), T = F.ttm || {};
      out.fundamentales = { empresa: F.nombre, fuente: 'SEC (10-K y 10-Q), en US$', ultimosDoceMesesHasta: T.fin, ventas: T.ventas, gananciaNeta: T.neto, gananciaPorAccion: T.bpa, flujoOperativo: T.fco, inversionCapex: T.capex,
        margenBrutoPct: pctN(M.mb), margenOperativoPct: pctN(M.mo), margenNetoPct: pctN(M.mn), roePct: pctN(M.roe), crecimientoVentas5AniosPct: pctN(M.cVentas), crecimientoGananciaNeta5AniosPct: pctN(M.cNeto),
        deudaNeta: M.deudaNeta, deudaNetaSobreEbitda: r5(M.dnEbitda), precioSobreGanancia: r5(M.pe), valorEmpresaSobreEbitda: r5(M.evEbitda), precioSobreVentas: r5(M.ps), precioSobreLibros: r5(M.pb),
        rendimientoFlujoLibrePct: pctN(M.fcfY), rendimientoDividendoPct: pctN(M.divY), capitalizacion: M.cap, ejercicios: F.anual.fin.map((fe, i) => ({ fin: fe, ventas: F.anual.ventas?.[i], neto: F.anual.neto?.[i], bpa: F.anual.bpa?.[i] })).slice(-5) };
    }
  }
  const cb = condBono(id);
  if (cb) {
    const P = precioBono(id, cb), m = P && metricasBono(cb, P.precio, P.fecha, P.limpio);
    if (m) out.bono = { moneda: cb.moneda, vencimiento: cb.venc, tirPct: pctN(m.tir), durationModificada: r5(m.durMod), paridadPct: pctN(m.paridad), valorTecnico: r5(m.vt), proximoPago: { fecha: m.prox.f, renta: r5(m.prox.renta), amortizacion: r5(m.prox.amort) } };
  }
  try {
    const K = carteraDe(f.slice(0, 7)); let usd = 0, q = 0;
    for (const x of K.filas) if (x.v) for (const i of x.v.items) if (i.id === id) { usd += i.usd || 0; q += i.q || 0; }
    if (q) out.posicion = { cantidad: q, valorUSD: Math.round(usd), pesoEnLaCarteraPct: K.tot > 0 ? pctN(usd / K.tot) : null };
  } catch (e) { /* sin cartera */ }
  const seg = (INV().seguimiento || []).find(x => x.activo === id); if (seg) out.seguimiento = { motivo: seg.motivo, nota: seg.nota };
  const vr = verParaClaude(id); if (vr) out.veredicto = vr;
  const di = diarioL().filter(x => x.activo === id && !x.fSalida).map(x => ({ fechaEntrada: x.fEntrada, horizonte: x.horizonte, estrategia: x.estrategia, tesis: x.tesis }));
  if (di.length) out.diarioAbierto = di;
  return out;
}
const fichaDe = id => (INV().fichas || []).find(x => x.activo === id);
/** Texto de la ficha: "## " son títulos, "- " viñetas y [n] enlaza la fuente n. Todo se escapa antes. */
function fichaHtml(F) {
  const url = {}; for (const x of F.fuentes || []) url[x.n] = x.url;
  const enl = t => esc(t).replace(/\[(\d+)\]/g, (m, n) => url[n] ? `<sup><a href="${esc(url[n])}" target="_blank" rel="noopener noreferrer">${n}</a></sup>` : m);
  let h = '', lista = false;
  for (const l of String(F.texto || '').replace(/\*\*/g, '').split('\n')) {
    const t = l.trim(); if (!t) continue;
    const esLi = /^[-•] /.test(t);
    if (lista && !esLi) { h += '</ul>'; lista = false; }
    if (/^#{1,3} /.test(t)) h += `<h3>${enl(t.replace(/^#{1,3} /, ''))}</h3>`;
    else if (esLi) { if (!lista) { h += '<ul>'; lista = true; } h += `<li>${enl(t.slice(2))}</li>`; }
    else h += `<p>${enl(t)}</p>`;
  }
  if (lista) h += '</ul>';
  const dom = u => (/^https?:\/\/(?:www\.)?([^/?#:]+)/i.exec(u) || [])[1] || '';
  if (F.fuentes?.length) h += `<details class="small" style="margin-top:10px"><summary>Fuentes (${F.fuentes.length})</summary><ol style="margin:6px 0 0;padding-left:20px">${F.fuentes.map(x => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.titulo)}</a> <span class="mut">${esc(dom(x.url))}</span></li>`).join('')}</ol></details>`;
  return `<div class="ficha">${h}</div>`;
}
function fichaCard(id) {
  const F = fichaDe(id), dias = F?.fecha ? diasEntre(fechaLocal(F.fecha), hoy()) : null;
  let h = `<div class="card"><h2>Ficha con Claude${F ? `<small>${esc(fechaNum(fechaLocal(F.fecha)))}${F.quien ? ' · ' + esc(F.quien) : ''}</small>` : ''}</h2>`;
  if (F) h += (dias > 30 ? `<p class="small" style="margin-top:0">Es de hace ${dias} días: los datos y las noticias pueden haber cambiado.</p>` : '') + fichaHtml(F);
  else h += `<p class="small mut" style="margin-top:0">Claude arma la ficha de ${esc(id)}: postura, precio, números, noticias recientes (con fuentes), riesgos, niveles y qué la cambiaría.</p>`;
  if (S.d.iaLista) h += `<button class="btn sec full" style="margin-top:10px" data-act="an-ficha" data-id="${esc(id)}">${F ? 'Armar una nueva' : 'Armar la ficha'}</button>`;
  return h + '</div>';
}
/* Formulario de seguimiento (en la hoja de abajo). */
function abrirSeg(id) {
  const s = (INV().seguimiento || []).find(x => x.activo === id);
  S.fi = { k: 'seg', activo: id || '', motivo: s?.motivo || '', nota: s?.nota || '', desde: s?.desde || '', existe: !!id };
  fiRender(); abrirSheet();
}
function segFormHtml(f) {
  const id = idAct(f.activo), a = activoDe(id), nuevo = id && !a && !EFECTIVO[id];
  if (nuevo && (!f.nuevo || f.nuevo.id !== id)) f.nuevo = activoSugerido(id, claseSugerida(id));
  return `<div class="hd"><h2>${f.existe ? 'Seguimiento de ' + esc(f.activo) : 'Sumar un activo para mirar'}</h2><button class="ibtn" data-act="cerrar" aria-label="Cerrar">✕</button></div>
    ${f.existe ? '' : `<label class="f" for="fi-activo">Activo</label><input id="fi-activo" type="text" list="fi-acts" value="${esc(f.activo)}" placeholder="Ticker: AAPL, GGAL, AL30D, BTC" data-on="fi-activo" autocapitalize="characters">
      <datalist id="fi-acts">${INV().activos.map(x => `<option value="${esc(x.id)}">`).join('')}</datalist>`}
    ${nuevo ? campoActivoNuevo(f.nuevo) : ''}
    <p class="small mut" style="margin:10px 0 0">El motor lo evalúa a corto, mediano y largo plazo: en el veredicto elegís en cuál entrar, si en alguno.</p>
    <label class="f" for="sg-m">Motivo (opcional)</label><input id="sg-m" type="text" value="${esc(f.motivo)}" placeholder="Por qué lo mirás">
    <label class="f" for="sg-n">Nota (opcional)</label><input id="sg-n" type="text" value="${esc(f.nota)}">
    <div class="row" style="margin-top:18px"><button class="btn" data-act="fi-guardar">Guardar</button></div>`;
}

/* ───────── Bonos (Etapa 2b, A2): cronogramas, TIR, duration, paridad y próximos pagos ───────── */
function condBono(id) { return condBonoDe(S.d, id); }
function precioBono(id, c, fecha) { return precioBonoDe(S.d, id, c, fecha || hoy()); }
/** Pagos de los bonos en cartera en los próximos n días (nucleo.js; el servidor avisa con el mismo cálculo). */
function pagosProximos(n = 15) { return pagosProximosDe(S.d, hoy(), n); }
function bonoCard(id, a) {
  const c = condBono(id), fila = (n, v) => `<tr><td>${n}</td><td class="r num">${v}</td></tr>`;
  if (!c) return `<div class="card" style="margin-top:16px"><h2>Condiciones del bono</h2><p class="small mut" style="margin-top:0">Para calcular TIR, duration y paridad hacen falta las condiciones de emisión (vencimiento, tasa y amortización), que figuran en el prospecto. Los soberanos en dólares (AL y GD) ya están cargados.</p>
    <button class="btn sec full" data-act="bono-ed" data-id="${esc(id)}">Cargar condiciones</button></div>`;
  const P = precioBono(id, c), m = P ? metricasBono(c, P.precio, P.fecha, P.limpio) : null, mon = c.moneda === 'USD' ? 'US$' : '$';
  let h = `<div class="card" style="margin-top:16px"><h2>Bono<small>${esc(c.nombre || id)}</small></h2>`;
  if (!m) h += `<p class="small mut" style="margin-top:0">${P ? 'El bono ya no tiene pagos futuros.' : 'Falta el precio para calcular.'}</p>`;
  else h += `<table class="tbl inv">
    ${fila('Precio (cada 100 VN)', mon + ' ' + fmtP(P.precio) + `<div class="small mut">${fechaNum(P.fecha)}${P.convertido ? ' · pasado al MEP' : ''}</div>`)}
    ${fila('TIR anual', m.tir == null ? '—' : `<b>${pct1(m.tir)}</b>`)}
    ${fila('Duration modificada', m.durMod == null ? '—' : m.durMod.toFixed(2).replace('.', ',') + ' años')}
    ${fila('Paridad', pct(m.paridad))}
    ${fila('Valor técnico', fmtP(m.vt) + `<div class="small mut">saldo ${fmtP(m.resid)} + corridos ${fmtP(m.ic)}</div>`)}
    ${fila('Próximo pago', fechaNum(m.prox.f) + `<div class="small mut">renta ${fmtP(m.prox.renta)} + amortización ${fmtP(m.prox.amort + m.prox.final)}</div>`)}
    ${fila('Vencimiento', fechaNum(c.venc))}</table>
    <p class="small mut" style="margin:8px 0 0">Liquidación ${fechaNum(m.liq)}. ${P.limpio ? `El precio está cargado sin los intereses corridos: se le suman ${fmtP(m.ic)} (con ellos, ${fmtP(m.sucio)}).` : `El precio incluye los intereses corridos (${fmtP(m.ic)}), como cotiza en BYMA; sin ellos, ${fmtP(m.limpio)}.`} La paridad es el precio con corridos sobre el valor técnico. La duration modificada es cuánto cambia el precio, en %, por cada punto que se mueve la TIR.</p>
    <details style="margin-top:8px"><summary class="small" style="cursor:pointer">Flujo de pagos (${m.flujos.length})</summary><table class="tbl inv" style="margin-top:6px"><tr><th>Fecha</th><th class="r">Renta</th><th class="r">Amort.</th><th class="r">Total</th></tr>
    ${m.flujos.map(x => `<tr><td>${esc(fechaNum(x.f))}</td><td class="r num">${fmtP(x.renta)}</td><td class="r num">${fmtP(x.amort + x.final)}</td><td class="r num">${fmtP(x.renta + x.amort + x.final)}</td></tr>`).join('')}</table>
    <p class="small mut">Cada 100 nominales originales, en ${c.moneda === 'USD' ? 'dólares' : 'pesos'}. Se paga el día hábil siguiente si la fecha cae en feriado o fin de semana.</p></details>`;
  return h + `<p class="small mut" style="margin:8px 0 0">${c.fuente === 'soberano' ? 'Condiciones del canje 2020 cargadas en la app.' : 'Condiciones cargadas a mano.'}</p>${c.fuente === 'manual' ? `<button class="btn sec full" style="margin-top:8px" data-act="bono-ed" data-id="${esc(id)}">Editar condiciones</button>` : ''}</div>`;
}
/* Formulario de condiciones de un bono (ON, letra u otro). */
function abrirBono(id) {
  const c = cfg().bonos?.[id] || {}, am = c.amort || [];
  S.fi = { k: 'bono', id, nombre: c.nombre || id, venc: c.venc || '', freq: String(c.freq || 2), tasa: c.tasas?.[0]?.[1] ?? '', moneda: c.moneda || (activoDe(id)?.moneda === 'ARS' ? 'ARS' : 'USD'),
    tipoAm: am.length > 1 ? 'cuotas' : 'final', nAm: am.length > 1 ? am.length : '', desdeAm: am.length > 1 ? am[0][0] : '', final: c.final || '', precioLimpio: !!c.precioLimpio };
  fiRender(); abrirSheet();
}
function bonoFormHtml(f) {
  return `<div class="hd"><h2>Condiciones de ${esc(f.id)}</h2><button class="ibtn" data-act="cerrar" aria-label="Cerrar">✕</button></div>
    <p class="small mut" style="margin-top:0">Del prospecto o del aviso de emisión. Cada 100 nominales. No sirve para bonos ajustados por CER o por tasa variable.</p>
    <label class="f" for="bo-n">Nombre</label><input id="bo-n" type="text" value="${esc(f.nombre)}">
    <div class="row"><div><label class="f" for="bo-v">Vencimiento</label><input id="bo-v" type="date" value="${esc(f.venc)}"></div>
    <div><label class="f" for="bo-m">Paga en</label><select id="bo-m">${optsDe([['USD', 'Dólares'], ['ARS', 'Pesos']], f.moneda)}</select></div></div>
    <div class="row"><div><label class="f" for="bo-t">Tasa anual (%)</label><input id="bo-t" type="text" inputmode="decimal" value="${esc(f.tasa)}" placeholder="Ej.: 7,5 (0 si no paga renta)"></div>
    <div><label class="f" for="bo-fr">Paga renta</label><select id="bo-fr">${optsDe([['1', 'Anual'], ['2', 'Semestral'], ['4', 'Trimestral'], ['12', 'Mensual']], f.freq)}</select></div></div>
    <label class="f" for="bo-am">Amortización</label><select id="bo-am">${optsDe([['final', 'Todo al vencimiento'], ['cuotas', 'En cuotas iguales']], f.tipoAm)}</select>
    <div class="row"><div><label class="f" for="bo-na">Cantidad de cuotas</label><input id="bo-na" type="text" inputmode="numeric" value="${esc(f.nAm)}" placeholder="Solo en cuotas"></div>
    <div><label class="f" for="bo-da">Primera cuota</label><input id="bo-da" type="date" value="${esc(f.desdeAm)}"></div></div>
    <label class="f" for="bo-fi">Pago extra al vencimiento cada 100 VN (opcional)</label><input id="bo-fi" type="text" inputmode="decimal" value="${esc(f.final)}" placeholder="Letras capitalizables: lo que pagan de más sobre 100">
    <div class="small mut" style="margin-top:4px">Las cuotas van con la misma frecuencia que la renta. Si una fecha no coincide con las de pago, revisá el vencimiento.</div>
    <div class="chk" style="margin-top:14px"><input type="checkbox" id="bo-pc" ${f.precioLimpio ? '' : 'checked'}><label for="bo-pc">El precio incluye los intereses corridos<span class="hint">Solo cuenta para un precio cargado a mano: el de BYMA siempre los trae. Destildalo si cargás el precio sin corridos.</span></label></div>
    <div class="row" style="margin-top:18px"><button class="btn" data-act="bono-guardar">Guardar</button>${cfg().bonos?.[f.id] ? '<button class="btn sec" data-act="bono-borrar">Borrar</button>' : ''}</div>`;
}
function guardarBono(borrar) {
  const f = S.fi; if (!f || f.k !== 'bono') return;
  const B = Object.assign({}, cfg().bonos);
  if (borrar) { delete B[f.id]; encolar('saveConfig', ['bonos', B], { msg: 'Condiciones borradas' }); cerrarSheet(); return; }
  const v = s => $(s)?.value ?? '';
  const venc = v('#bo-v'), freq = Number(v('#bo-fr')) || 2, tasa = String(v('#bo-t')).trim() === '' ? 0 : parseMonto(v('#bo-t')), fin = String(v('#bo-fi')).trim() === '' ? 0 : parseMonto(v('#bo-fi'));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(venc)) { toast('Falta el vencimiento'); return; }
  if (!(tasa >= 0 && tasa < 100)) { toast('Revisá la tasa'); return; }
  if (!(fin >= 0)) { toast('Revisá el pago extra'); return; }
  const c = { nombre: String(v('#bo-n')).trim() || f.id, venc, freq, moneda: v('#bo-m') === 'ARS' ? 'ARS' : 'USD', tasas: [['1900-01-01', tasa]], amort: [], final: fin };
  if (v('#bo-am') === 'cuotas') {
    const n = Math.round(Number(v('#bo-na'))), d = v('#bo-da');
    if (!(n >= 2 && n <= 200) || !/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast('Faltan las cuotas o la fecha de la primera'); return; }
    c.amort = Array.from({ length: n }, (_, i) => [addMeses(d, 12 / freq * i), 100 / n]);
    if (c.amort[n - 1][0] !== venc) { toast('La última cuota (' + fechaNum(c.amort[n - 1][0]) + ') no coincide con el vencimiento'); return; }
    if (!fechasPago(c).includes(d)) { toast('La primera cuota no cae en una fecha de pago'); return; }
  }
  if ($('#bo-pc') ? !$('#bo-pc').checked : f.precioLimpio) c.precioLimpio = true;
  B[f.id] = c;
  encolar('saveConfig', ['bonos', B], { msg: 'Condiciones guardadas' }); cerrarSheet();
}

/* ───────── Alertas con reglas y diario de operaciones (Etapa 2b, A4) ───────── */
// Las reglas las define la persona (Config.reglasInv) y la app solo dice si se cumplen: no inventa umbrales de compra o venta.
// Se evalúan en la app con el último precio (pestaña Precios, 19 h) y con el historial de serieActivo (caché de 6 h).
const TIPOS_REGLA = [
  ['precio_bajo', 'Precio igual o menor a', 'precio'], ['precio_sobre', 'Precio igual o mayor a', 'precio'],
  ['var_dia', 'Variación del día (suba o baja) de al menos', 'pct'], ['caida_max', 'Caída desde el máximo de 52 semanas de al menos', 'pct'],
  ['rsi_bajo', 'RSI de 14 ruedas igual o menor a', 'rsi'], ['rsi_sobre', 'RSI de 14 ruedas igual o mayor a', 'rsi'],
  ['media_bajo', 'Cotiza debajo de su media de', 'media'], ['media_sobre', 'Cotiza sobre su media de', 'media'],
  ['ema_bajo', 'Cotiza debajo de su media exponencial de', 'media'], ['ema_sobre', 'Cotiza sobre su media exponencial de', 'media'],
  ['adx_sobre', 'ADX de 14 ruedas igual o mayor a', 'adx'], ['estoc_bajo', 'Estocástico %K igual o menor a', 'estoc'], ['estoc_sobre', 'Estocástico %K igual o mayor a', 'estoc'],
  ['cci_bajo', 'CCI de 20 ruedas igual o menor a', 'cci'], ['cci_sobre', 'CCI de 20 ruedas igual o mayor a', 'cci'],
  ['wr_bajo', 'Williams %R igual o menor a', 'wr'], ['wr_sobre', 'Williams %R igual o mayor a', 'wr'],
  ['st_alza', 'SuperTrend (10, 3) en alza', 'nada'], ['st_baja', 'SuperTrend (10, 3) en baja', 'nada'],
  ['nube_sobre', 'Cotiza por encima de la nube de Ichimoku', 'nada'], ['nube_bajo', 'Cotiza por debajo de la nube de Ichimoku', 'nada'],
  ['atr_sobre', 'ATR de 14 ruedas, en % del precio, igual o mayor a', 'pct'],
  ['tir_sobre', 'TIR del bono igual o mayor a', 'tir'], ['tir_bajo', 'TIR del bono igual o menor a', 'tir'],
  ['cierre_bajo', 'Cierre diario igual o menor a (en US$, como el motor)', 'cierre'], ['cierre_sobre', 'Cierre diario igual o mayor a (en US$, como el motor)', 'cierre']
];
const usdS = x => x == null || !isFinite(x) ? '—' : (x < 0 ? '−' : '') + (Math.abs(x) < 1000 ? usd2(Math.abs(x)) : usd(Math.abs(x)));
const reglasInv = () => (cfg().reglasInv || []).filter(r => r && r.id && r.activo);
const diarioL = () => INV().diario || [];
function serieIndic(id) { return serieIndicDe(S.d, id, S.series?.[id]); }
function txtRegla(r) { return txtReglaDe(S.d, r); }
/** Estado de una regla hoy (nucleo.js: el mismo cálculo con el que el servidor avisa a las 19 h). */
function evalRegla(r) { return evalReglaDe(S.d, r, hoy(), id => S.series?.[id]); }
/* Historial que necesitan las alertas y el diario: se pide una vez por sesión, de a uno, y después se redibuja. */
const idsSeries = () => [...new Set(reglasInv().filter(r => r.activa !== false && usaSerie(r.tipo)).map(r => r.activo).concat(diarioL().length ? ['SPY'] : []))];
async function pedirSeries(ids) {
  const H = pedirSeries.hechos || (pedirSeries.hechos = new Set());
  ids = ids.filter(id => !S.series?.[id] && !H.has(id));
  if (!ids.length || pedirSeries.en) return;
  pedirSeries.en = true;
  for (const id of ids) { H.add(id); await cargarSerie(id); }
  pedirSeries.en = false;
  const ae = document.activeElement;
  if (['inversiones', 'analisis'].includes(S.view) && !(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || ''))) render();
}
/** S&P 500 en US$ como [[fecha, cierre]]: SPY en EE. UU. (si SPY es un cedear de la cartera, su subyacente). */
function serieSPY() {
  const D = S.series?.SPY; if (!D) return null;
  // Solo en US$: el cedear en pesos tiene los cambios de ratio (el 29/05/2026, un tercio) y la inflación.
  const L = D.sub?.serie?.length ? D.sub.serie : D.clase !== 'cedear' && D.moneda !== 'ARS' ? (D.serie || []).map(x => [x[0], x[4]]) : [];
  return L.length ? { F: L.map(x => x[0]), C: L.map(x => x[1]) } : null;
}
const refEn = (ref, f) => { const i = idxHasta(ref.F, f); return i >= 0 ? ref.C[i] : null; };
const PLAZO_HZ = { corto: 90, mediano: 365, largo: 1095 };
/** Días promedio de una posición en el backtest del motor (acciones de EE. UU.; el largo, el de la cartera simulada). */
const DIAS_BT = { corto: 90, mediano: 100, largo: 270 };
/** Lo que dice hoy el motor de una posición del diario, en su plazo, si es salir: "el motor dice VENDER hace 3 días". */
function motorSalida(e) {
  const o0 = verDe(e.activo); if (!o0) return '';
  const o = o0.horizontes && e.horizonte && o0.horizontes[e.horizonte] ? verHz(o0, e.horizonte) : o0;
  if (!['vender', 'reducir'].includes(o.estado)) return '';
  const n = diasEntre(o.desde || o.fecha, hoy());
  return 'el motor dice ' + o.etiqueta + (n > 0 ? ' hace ' + n + ' día' + (n === 1 ? '' : 's') : ' desde hoy');
}
const NOM_CUMPLIDA = { si: 'se cumplió', parcial: 'se cumplió en parte', no: 'no se cumplió' };
/**
 * Resultado de una posición del diario. En la moneda de la posición y en US$ (lo en pesos, al MEP de cada fecha).
 * Abierta: contra el último precio. R: resultado sobre el riesgo anotado (entrada − stop). Referencia: SPY en US$ en las mismas fechas.
 */
/**
 * Una posición anotada con el plan del motor, en la serie del motor (US$): el precio, el stop y el objetivo 1. Con el veredicto guardado
 * de esa posición, su cierre y su stop vigente (que sube después del objetivo 1); si no, el precio de la app pasado a US$ (el cedear
 * por su ratio y el CCL) contra el stop del plan.
 */
function posMotorUSD(e, a, N) {
  const o = INV().veredictos?.[e.activo], ult = diarioL().filter(z => z.activo === e.activo && !z.fSalida).sort((x, y) => String(y.fEntrada).localeCompare(String(x.fEntrada)))[0];
  if (o && !verViejo(o) && o.precio > 0 && o.gestion?.stop > 0 && o.gestion.de === 'motor' && ult?.id === e.id) return { p: o.precio, stop: o.gestion.stop, obj: o.gestion.tp1 || N.tp1 || null, f: o.fecha, vigente: true };
  const p = a ? precioEn(e.activo, hoy()) : null, pu = p ? MOTOR.precioUSDDe(a, p[1], { ccl: Number(S.d.tc?.ccl) || 0, mep: mepEn(p[0]) }) : null;
  return pu > 0 ? { p: pu, stop: N.stop, obj: N.tp1 || null, f: p[0], vigente: false } : null;
}
function evalDiario(e0, ref) {
  // Con un split posterior a la entrada, la posición en la unidad de hoy (nucleo.js); lo guardado no cambia.
  const e = posConSplits(S.d, e0), a = activoDe(e.activo), base = Number(a?.base) || 1, q = Number(e.cantidad) || 0, pE = Number(e.pEntrada) || 0, com = Number(e.comisiones) || 0;
  const r = { e, a, abierta: !e.fSalida, q, base, pS: null, fS: null };
  // Lo pagado contra la paridad sugerida al anotar (los dos en la unidad de la entrada, sin los splits)
  if (Number(e0.paridad) > 0 && Number(e0.pEntrada) > 0) r.sobrePar = Number(e0.pEntrada) / Number(e0.paridad) - 1;
  if (r.abierta) {
    const p = precioEn(e.activo, hoy()), rv = p && a?.clase === 'cedear' ? revisionPrecio(e.activo, hoy()) : null, px = p ? p[1] * (rv && rv.fecha ? rv.factor : 1) : null;
    if (p) { const am = a?.moneda === 'USD' ? 'USD' : 'ARS'; r.fS = p[0]; r.pS = am === e.moneda ? px : am === 'USD' ? px * mepEn(p[0]) : px / mepEn(p[0]); if (rv && rv.fecha) r.rev = rv; }
  } else { r.pS = Number(e.pSalida) || null; r.fS = e.fSalida; }
  const aUSD = (x, f) => e.moneda === 'USD' ? x : x / mepEn(f);
  r.capital = q * pE / base; r.capUSD = aUSD(r.capital, e.fEntrada);
  if (r.pS == null) return r;
  r.res = q * (r.pS - pE) / base - com; r.ret = r.capital > 0 ? r.res / r.capital : null;
  r.comUSD = aUSD(com, r.fS);
  r.resUSD = q * (aUSD(r.pS, r.fS) - aUSD(pE, e.fEntrada)) / base - r.comUSD; r.retUSD = r.capUSD > 0 ? r.resUSD / r.capUSD : null;
  const st = Number(e.stop) || 0, ob = Number(e.objetivo) || 0;
  // Con los niveles del motor (en US$), el riesgo, el stop y el objetivo se miden en dólares: en una posición en pesos, una suba del
  // dólar con la acción quieta no es ganancia ni la aleja del stop. Con stop propio, todo sigue en la moneda en que se anotó.
  const N = MOTOR.nivelesDe(e), enUSD = !!(N && N.stop > 0);
  if (st > 0 && st < pE) {
    r.riesgo = q * (pE - st) / base;
    if (enUSD && r.capUSD > 0) { r.riesgoUSD = r.capUSD * (pE - st) / pE; r.R = r.resUSD / r.riesgoUSD; } else r.R = r.res / r.riesgo;
  }
  if (r.abierta) {
    const U = enUSD ? posMotorUSD(e, a, N) : null;
    if (U) { r.usd = U; r.tocaStop = U.p <= U.stop; r.tocaObj = U.obj > 0 && U.p >= U.obj; }
    else { r.tocaStop = st > 0 && r.pS <= st; r.tocaObj = ob > 0 && r.pS >= ob; }
    r.revisar = !!e.revisar && hoy() >= e.revisar;
  } else r.pasoStop = st > 0 && st < pE && (enUSD ? aUSD(r.pS, r.fS) < aUSD(st, e.fEntrada) * 0.99 : r.pS < st * 0.99);
  r.dias = diasEntre(e.fEntrada, r.fS);
  if (ref) { const x0 = refEn(ref, e.fEntrada), x1 = refEn(ref, r.fS); if (x0 && x1 && r.retUSD != null) { r.spy = x1 / x0 - 1; r.resSPY = r.capUSD * r.spy; r.exceso = r.retUSD - r.spy; } }
  return r;
}
/** Métricas de las posiciones cerradas (en US$): aciertos, promedios, relación ganancia/pérdida, factor, esperanza, R y contra el S&P 500. */
function resumenDiario(E) {
  const C = E.filter(r => !r.abierta && r.resUSD != null), g = C.filter(r => r.resUSD > 0), p = C.filter(r => r.resUSD < 0);
  const sum = (L, k) => L.reduce((s, r) => s + (r[k] || 0), 0), prom = (L, k) => L.length ? sum(L, k) / L.length : null;
  const conR = C.filter(r => r.R != null), conRef = C.filter(r => r.resSPY != null), sG = sum(g, 'resUSD'), sP = sum(p, 'resUSD');
  return { n: C.length, gan: g.length, per: p.length, aciertos: C.length ? g.length / C.length : null,
    promG: prom(g, 'resUSD'), promP: prom(p, 'resUSD'), promGp: prom(g, 'retUSD'), promPp: prom(p, 'retUSD'),
    payoff: g.length && p.length ? (sG / g.length) / (-sP / p.length) : null, factor: sP < 0 ? sG / -sP : null,
    total: sum(C, 'resUSD'), esperanza: prom(C, 'resUSD'), com: sum(C, 'comUSD'), dias: prom(C, 'dias'),
    rProm: prom(conR, 'R'), nR: conR.length, vsSPY: conRef.length ? sum(conRef, 'resUSD') - sum(conRef, 'resSPY') : null, nRef: conRef.length,
    pasaron: p.filter(r => r.pasoStop).length, tesis: ['si', 'parcial', 'no'].map(k => C.filter(r => r.e.cumplida === k).length),
    // Lo pagado sobre la paridad sugerida: todas las que la tienen, abiertas y cerradas (meta: no más de 0,5%)
    sobrePar: prom(E.filter(r => r.sobrePar != null), 'sobrePar'), nPar: E.filter(r => r.sobrePar != null).length };
}
const ppTxt = x => x == null || !isFinite(x) ? '—' : (x >= 0 ? '+' : '−') + Math.abs(x * 100).toFixed(1).replace('.', ',') + ' pp';
function reglaFila(x) {
  const [n, st] = x.r.activa === false ? ['En pausa', 'color:var(--mut)'] : x.cumple ? ['Se cumple', 'color:var(--acc);font-weight:600'] : x.cumple === false ? ['No se cumple', 'color:var(--mut)'] : ['Sin datos', 'color:var(--mut)'];
  return `<div class="brow" data-act="rg-ed" data-id="${esc(x.r.id)}"><span class="n"><b>${esc(x.r.activo)}</b> <span class="small">${esc(txtRegla(x.r))}</span></span><span class="v small" style="${st}">${n}</span></div>
    <p class="small mut" style="margin:-4px 0 10px">${x.cargando ? '<span class="spin"></span> ' : ''}${esc(x.desc || '')}${x.fecha ? ' · ' + fechaNum(x.fecha) : ''}${x.r.nota ? ' · ' + esc(x.r.nota) : ''}</p>`;
}
function alertasRegHtml() {
  const L = reglasInv().map(evalRegla).sort((a, b) => (b.cumple === true) - (a.cumple === true) || a.r.activo.localeCompare(b.r.activo)), si = L.filter(x => x.cumple).length;
  return `<div class="grid2"><div><div class="card"><h2>Alertas con tus reglas<small>${L.length ? si + ' se cumple' + (si === 1 ? '' : 'n') : ''}</small></h2>
    ${L.map(reglaFila).join('') || '<p class="small mut" style="margin-top:0">Todavía no hay alertas. Por ejemplo: "BTC a US$ 80.000 o menos", "RSI de GGAL en 30 o menos" o "AL30D con TIR de 12% o más".</p>'}
    <button class="btn full" data-act="rg-ed" data-id="" data-a="">Agregar una alerta</button></div></div>
    <div><div class="card"><h2>Cómo funcionan</h2><p class="small mut" style="margin-top:0">Las reglas las definís vos; la app solo dice si se cumplen.<br>
    <b>Precio:</b> el último de la pestaña Precios, que se actualiza a las 19 h (en la moneda en que cotiza el activo).<br>
    <b>Variación, caída, RSI y medias:</b> con el historial diario; en los cedears, el de la acción en EE. UU. en dólares.<br>
    <b>TIR:</b> la de la ficha del bono.<br>
    Las que se cumplen también aparecen en Inversiones. Por ahora se ven solo en la app: los avisos al celular quedan para cuando definamos las notificaciones.</p></div></div></div>`;
}
function alertasActivoHtml(id) {
  const L = reglasInv().filter(r => r.activo === id).map(evalRegla), D = diarioL().filter(e => e.activo === id), ab = D.filter(e => !e.fSalida).length;
  return `<div class="card" style="margin-top:16px"><h2>Alertas y diario</h2>${L.map(reglaFila).join('') || '<p class="small mut" style="margin-top:0">Sin alertas para este activo.</p>'}
    ${D.length ? `<p class="small" style="margin-top:0">En el diario: ${ab} abierta${ab === 1 ? '' : 's'} y ${D.length - ab} cerrada${D.length - ab === 1 ? '' : 's'}.</p>` : ''}
    <div class="row"><button class="btn sec" data-act="rg-ed" data-id="" data-a="${esc(id)}">Agregar alerta</button><button class="btn sec" data-act="di-nuevo" data-a="${esc(id)}">Anotar en el diario</button></div></div>`;
}
/**
 * Cedears con el ratio vacío o distinto del ratio a usar de la lista (el oficial o, si es dudoso, el implícito por precios), y los de la
 * cartera o el seguimiento cuyo ratio cambió hace poco. Un cambio de ratio (por ejemplo, por un split) también cambia la cantidad que se tiene.
 */
/**
 * Cambios de ratio que falta cargar (etapa 9): los de la lista de los lunes (`cambios` de docs/fund/cedears.json, con el cálculo del
 * servidor) y los que se ven en el precio sin esperar al lunes (precio en revisión). Por cuenta y activo, con la fecha del aviso y,
 * si se conoce, la del cambio (el escalón que corrigió el servidor en la serie del cedear, o el día del salto del precio).
 */
function avisosRatioDatos() {
  const h = hoy(), out = ratiosPendientesDe(S.d, S.cedears && !S.cedears.error ? S.cedears.cambios : [], h);
  for (const x of out) {
    const D = S.series?.[x.activo], aj = (D?.ajustes || []).filter(z => z.fecha <= x.fecha && z.fecha >= restarDias(x.fecha, 60)).pop(), rv = revisionPrecio(x.activo, h);
    x.fechaReal = rv?.fecha || aj?.fecha || '';
  }
  for (const c of INV().cuentas) {
    if (c.modo === 'saldos') continue;
    const t = tenencias(c, h, false); if (!t) continue;
    for (const id in t.T) {
      const a = activoDe(id); if (!a || a.clase !== 'cedear' || !(t.T[id] > 1e-9) || out.some(x => x.cuenta === c.id && x.activo === id)) continue;
      const rv = revisionPrecio(id, h); if (!rv?.fecha) continue;
      const r0 = Number(a.ratio) || 1, L = ratioLista(id), est = r0 * rv.factor, ahora = L && Math.abs(L.r / est - 1) < 0.1 ? L.r : est >= 2 ? Math.round(est) : +est.toPrecision(3);
      out.push({ cuenta: c.id, activo: id, fecha: rv.fecha, fechaReal: rv.fecha, antes: r0, ahora, factor: ahora / r0, precio: true, sinRatio: !(Number(a.ratio) > 0) });
    }
  }
  return out;
}
function avisosRatio() {
  const P = avisosRatioDatos(), varias = new Set(P.map(x => x.activo + '|' + x.cuenta)).size > new Set(P.map(x => x.activo)).size;
  return P.map(x => {
    const c = INV().cuentas.find(z => z.id === x.cuenta), en = varias || INV().cuentas.filter(z => z.modo !== 'saldos').length > 1 ? ' en ' + esc(c?.nombre || '') : '';
    const btn = ` <button class="lnk" data-act="inv-split" data-c="${esc(x.cuenta)}" data-id="${esc(x.activo)}">Cargar el cambio</button>`;
    const de = x.sinRatio ? `cada cedear pasaría a ser ${cant(+x.factor.toPrecision(3))}` : `de ${ratioTxt(x.antes)} a ${ratioTxt(x.ahora)}`;
    return { nivel: 'w', txt: x.precio ? `El precio de ${esc(x.activo)} saltó el ${ddmm(x.fecha)} y la acción en EE. UU. no: parece un cambio de ratio (${de}). Mientras tanto se valúa en la unidad de antes (precio en revisión); si cambió, cargá el cambio${en}.${btn}`
      : `Cambió el ratio de ${esc(x.activo)}${x.fechaReal ? ' el ' + ddmm(x.fechaReal) : ` (lo detectó la lista del ${ddmm(x.fecha)})`}, ${de}: cargá el cambio${en}, así la cantidad, el rendimiento y las alertas quedan bien.${btn}` };
  });
}
function avisosCedears() {
  const A = []; if (!S.cedears || S.cedears.error) return A;
  const vigilados = new Set(listaAnalisis().map(x => x.id)), pend = new Set(avisosRatioDatos().map(x => x.activo));
  for (const a of INV().activos.filter(x => x.clase === 'cedear')) {
    const L = ratioLista(a.id), r = Number(a.ratio), btn = ` <button class="lnk" data-act="inv-activo" data-id="${esc(a.id)}">Revisar</button>`;
    if (!L || !L.oficial) continue;
    // Con la tarjeta "cargá el cambio" o con el cambio ya cargado, no hace falta "revisá la cantidad".
    const c0 = vigilados.has(a.id) ? ratioCambio(a.id) : null, c = c0 && !pend.has(a.id) && !splitsDe(S.d, a.id).some(z => c0.fecha && z.fecha >= restarDias(c0.fecha, 60)) ? c0 : null;
    if (c0 && !c && (pend.has(a.id) || Math.abs(r / L.r - 1) <= 1e-6)) continue;
    const fuente = L.dudoso ? `con los precios del ${fechaNum(L.desde || hoy())} (la lista oficial de Comafi dice ${ratioTxt(L.rOficial)})` : 'en la lista oficial de Comafi';
    if (c) A.push({ nivel: 'w', txt: ratioCambioTxt(a.id, c) + (r > 0 && Math.abs(r / L.r - 1) > 1e-6 ? ` Está cargado ${ratioTxt(r)}.` : '') + btn });
    else if (!(r > 0)) A.push({ nivel: 'i', txt: `Falta el ratio de ${esc(a.id)}: ${L.dudoso ? fuente : 'según la lista oficial de Comafi'} es ${ratioTxt(L.r)}.${btn}` });
    else if (Math.abs(r / L.r - 1) > 1e-6) A.push({ nivel: 'w', txt: `El ratio de ${esc(a.id)} ${fuente} es ${ratioTxt(L.r)} y está cargado ${ratioTxt(r)}. Si cambió, también cambia la cantidad de cedears que tienen: revisala en el broker.${btn}` });
  }
  return A;
}
/** Avisos para la tarjeta de alertas de Inversiones: reglas que se cumplen y posiciones del diario que tocaron su plan. */
function avisosReglas() {
  const A = [];
  for (const x of reglasInv().map(evalRegla)) if (x.cumple) A.push({ nivel: 'i', txt: `Tu alerta de ${esc(x.r.activo)} se cumple: ${esc(txtRegla(x.r))}. Ahora: ${esc(x.desc)}${x.fecha ? ' (' + fechaNum(x.fecha) + ')' : ''}.` });
  for (const e of diarioL().filter(e => !e.fSalida)) {
    const r = evalDiario(e), m = e.moneda === 'USD' ? 'US$' : '$', U = r.usd;
    if (r.tocaStop) A.push({ nivel: 'i', txt: U ? `Diario: ${esc(e.activo)} ${U.vigente ? 'cerró' : 'está'} en US$ ${fmtP(U.p)}, en el stop ${U.vigente ? 'vigente' : 'del plan'} del motor o debajo (US$ ${fmtP(U.stop)}).` : `Diario: ${esc(e.activo)} está en ${m} ${fmtP(r.pS)}, en el stop que anotaste o debajo (${m} ${fmtP(Number(e.stop))}).` });
    if (r.tocaObj) A.push({ nivel: 'i', txt: U ? `Diario: ${esc(e.activo)} llegó al objetivo 1 del plan del motor (US$ ${fmtP(U.obj)}; ahora US$ ${fmtP(U.p)}).` : `Diario: ${esc(e.activo)} llegó al objetivo que anotaste (${m} ${fmtP(Number(e.objetivo))}; ahora ${m} ${fmtP(r.pS)}).` });
    if (r.revisar) A.push({ nivel: 'i', txt: `Diario: llegó la fecha que anotaste para revisar ${esc(e.activo)} (${fechaNum(e.revisar)}).` });
  }
  return A;
}
function diarioHtml() {
  const ref = serieSPY(), E = diarioL().map(e => evalDiario(e, ref)), R = resumenDiario(E);
  const Ab = E.filter(r => r.abierta).sort((a, b) => a.e.fEntrada.localeCompare(b.e.fEntrada)), Ce = E.filter(r => !r.abierta).sort((a, b) => b.e.fSalida.localeCompare(a.e.fSalida));
  const mon = r => r.e.moneda === 'USD' ? 'US$' : '$', hz = k => (HORIZONTES.find(h => h[0] === k) || ['', ''])[1].toLowerCase();
  let h = `<div class="grid2"><div><div class="card"><h2>Posiciones abiertas<small>${Ab.length}</small></h2>`;
  h += Ab.map(r => {
    const e = r.e, fl = [r.tocaStop && 'en el stop o debajo', r.tocaObj && 'llegó al objetivo', r.revisar && 'toca revisarla', motorSalida(e)].filter(Boolean), U = r.usd;
    const nD = diasEntre(e.fEntrada, hoy()), dias = nD >= 0 ? ` · ${nD} día${nD === 1 ? '' : 's'} en la posición${DIAS_BT[e.horizonte] ? ' (en el backtest, unos ' + DIAS_BT[e.horizonte] + ' a ' + hz(e.horizonte) + ')' : ''}` : '';
    const par = r.sobrePar != null ? ` · pagado ${pct1u(Math.abs(r.sobrePar))} ${r.sobrePar >= 0 ? 'sobre' : 'debajo de'} la paridad sugerida (${mon(r)} ${fmtP(Number(e.paridad))})` : '';
    // Con el plan del motor, el stop y el objetivo son los de la serie del motor, en US$ (el stop vigente si ya subió)
    const niv = U ? ` · US$ ${fmtP(U.p)} en la serie del motor · stop US$ ${fmtP(U.stop)} (${pct1(U.stop / U.p - 1)})${U.obj ? ` · objetivo US$ ${fmtP(U.obj)} (${pct1(U.obj / U.p - 1)})` : ''}`
      : (Number(e.stop) ? ' · stop ' + fmtP(Number(e.stop)) + (r.pS ? ' (' + pct1(e.stop / r.pS - 1) + ')' : '') : '') + (Number(e.objetivo) ? ' · objetivo ' + fmtP(Number(e.objetivo)) + (r.pS ? ' (' + pct1(e.objetivo / r.pS - 1) + ')' : '') : '');
    return `<div class="brow" data-act="di-ed" data-id="${esc(e.id)}"><span class="n"><b>${esc(e.activo)}</b> <span class="small mut">${cant(r.q)} a ${mon(r)} ${fmtP(Number(e.pEntrada))} · ${ddmm(e.fEntrada)}${e.fEntrada.slice(0, 4) !== hoy().slice(0, 4) ? '/' + e.fEntrada.slice(2, 4) : ''}</span></span><span class="v num ${clSigno(r.resUSD)}">${usdS(r.resUSD)}</span></div>
      <p class="small mut" style="margin:-4px 0 6px">${r.pS != null ? `ahora ${mon(r)} ${fmtP(r.pS)} (${pct1(r.ret)})` : 'sin precio'}${niv}${e.horizonte ? ' · ' + esc(hz(e.horizonte)) : ''}${e.estrategia ? ' · ' + esc(e.estrategia) : ''}${e.revisar ? ' · revisar el ' + fechaNum(e.revisar) : ''}${dias}${par}</p>
      ${fl.length ? `<p class="small" style="margin:0 0 6px;color:var(--acc);font-weight:600">${fl.join(' · ')}</p>` : ''}
      <button class="btn sec" style="margin:0 0 14px" data-act="di-cerrar" data-id="${esc(e.id)}">Cerrar posición</button>`;
  }).join('') || '<p class="small mut" style="margin-top:0">No hay posiciones abiertas en el diario.</p>';
  h += `<button class="btn full" data-act="di-nuevo" data-a="">Anotar una posición</button>
    <p class="small mut" style="margin:10px 0 0">Anotá por qué entrás, hasta dónde aguantás (stop), a dónde apuntás (objetivo) y cuándo revisarla. El diario mide tus decisiones: no cambia la cartera ni reemplaza a Operaciones.</p></div>`;
  h += `<div class="card" style="margin-top:16px"><h2>Cerradas<small>${Ce.length}</small></h2>` + (Ce.map(r => {
    const e = r.e;
    return `<div class="brow" data-act="di-ed" data-id="${esc(e.id)}"><span class="n"><b>${esc(e.activo)}</b> <span class="small mut">${fechaNum(e.fEntrada)} → ${fechaNum(e.fSalida)} · ${r.dias} día${r.dias === 1 ? '' : 's'}</span></span><span class="v num ${clSigno(r.resUSD)}">${usdS(r.resUSD)}</span></div>
      <p class="small mut" style="margin:-4px 0 10px">${pct1(r.retUSD)} en US$${r.R != null ? ' · ' + numS(r.R, 1) + ' R' : ''}${r.exceso != null ? ' · contra el S&amp;P 500 ' + ppTxt(r.exceso) : ''}${e.cumplida ? ' · la tesis ' + NOM_CUMPLIDA[e.cumplida] : ''}${r.pasoStop ? ' · salió debajo del stop' : ''}${e.estrategia ? ' · ' + esc(e.estrategia) : ''}</p>`;
  }).join('') || '<p class="small mut" style="margin-top:0">Todavía no cerraste posiciones del diario.</p>') + '</div></div><div>';
  const fila = (n, v) => `<tr><td>${n}</td><td class="r num">${v}</td></tr>`;
  h += `<div class="card"><h2>Cómo te fue<small>${R.n} cerrada${R.n === 1 ? '' : 's'}</small></h2>`;
  if (!R.n) h += '<p class="small mut" style="margin-top:0">Cuando cierres posiciones vas a ver aciertos, ganancia y pérdida promedio, relación entre ellas, resultado en unidades de riesgo y la comparación con el S&amp;P 500.</p>';
  else {
    h += `<table class="tbl inv">${fila('<b>Resultado total</b>', `<b class="${clSigno(R.total)}">${usdS(R.total)}</b>`)}
      ${fila('Aciertos', `${pct(R.aciertos)}<div class="small mut">${R.gan} de ${R.n}</div>`)}
      ${fila('Ganancia promedio', R.promG == null ? '—' : `${usdS(R.promG)}<div class="small mut">${pct1(R.promGp)}</div>`)}
      ${fila('Pérdida promedio', R.promP == null ? '—' : `${usdS(R.promP)}<div class="small mut">${pct1(R.promPp)}</div>`)}
      ${fila('Relación ganancia / pérdida', R.payoff == null ? '—' : nc(R.payoff.toFixed(2)))}
      ${fila('Factor de beneficio', R.factor == null ? (R.per ? '—' : 'sin pérdidas') : nc(R.factor.toFixed(2)))}
      ${fila('Esperanza por posición', usdS(R.esperanza))}
      ${fila('R promedio', R.rProm == null ? '<span class="small mut">anotá el stop</span>' : numS(R.rProm, 2) + ` R<div class="small mut">${R.nR} con stop</div>`)}
      ${fila('Contra el S&amp;P 500', R.vsSPY == null ? (ref ? '—' : '<span class="small mut">sin la serie del SPY</span>') : `<span class="${clSigno(R.vsSPY)}">${usdS(R.vsSPY)}</span><div class="small mut">${R.nRef} posicion${R.nRef === 1 ? '' : 'es'}</div>`)}
      ${fila('Comisiones', usdS(R.com))}
      ${fila('Días promedio', R.dias == null ? '—' : Math.round(R.dias))}
      ${R.per ? fila('Pérdidas que pasaron el stop', `${R.pasaron} de ${R.per}`) : ''}
      ${R.nPar ? fila('Pagado sobre la paridad sugerida', `${pct1(R.sobrePar)}<div class="small mut">${R.nPar} con paridad · meta: 0,5% o menos</div>`) : ''}
      ${R.tesis.some(Boolean) ? fila('Tesis', `${R.tesis[0]} sí · ${R.tesis[1]} en parte · ${R.tesis[2]} no`) : ''}</table>`;
    const grupos = (k, nom) => { const G = {}; for (const r of E) if (!r.abierta && r.resUSD != null) (G[r.e[k] || ''] = G[r.e[k] || ''] || []).push(r); const ks = Object.keys(G); if (ks.length < 2 && !ks[0]) return '';
      return `<table class="tbl inv" style="margin-top:12px"><tr><th>${nom}</th><th class="r">N</th><th class="r">Aciertos</th><th class="r">US$</th><th class="r">vs S&amp;P</th></tr>${ks.sort().map(g => { const x = resumenDiario(G[g]); return `<tr><td>${esc(k === 'horizonte' ? hz(g) || 'sin definir' : g || 'sin definir')}</td><td class="r num">${x.n}</td><td class="r num">${pct(x.aciertos)}</td><td class="r num ${clSigno(x.total)}">${usdS(x.total)}</td><td class="r num">${x.vsSPY == null ? '—' : usdS(x.vsSPY)}</td></tr>`; }).join('')}</table>`; };
    h += grupos('horizonte', 'Horizonte') + grupos('estrategia', 'Estrategia');
  }
  h += `<details style="margin-top:10px"><summary class="small" style="cursor:pointer">Qué significa cada número</summary><p class="small mut">
    Todo va en dólares: lo que está en pesos se pasa al MEP de cada fecha (las comisiones, al de la salida).<br>
    <b>Aciertos:</b> posiciones cerradas con ganancia sobre el total.<br>
    <b>Relación ganancia / pérdida:</b> ganancia promedio sobre pérdida promedio. Con 40% de aciertos, hace falta más de 1,5 para que el total dé positivo.<br>
    <b>Factor de beneficio:</b> todo lo ganado sobre todo lo perdido; más de 1 es ganancia neta.<br>
    <b>Esperanza:</b> resultado promedio por posición.<br>
    <b>R:</b> el resultado medido en unidades del riesgo que anotaste (entrada menos stop). −1 R es perder exactamente lo previsto; si es menor, la salida pasó el stop.<br>
    Con el plan del motor, el riesgo, el stop y el objetivo se miden en dólares (la acción en EE. UU. o el precio al CCL): una suba del dólar con la acción quieta no cuenta como ganancia ni aleja el stop.<br>
    <b>Contra el S&amp;P 500:</b> tu resultado menos el que habría dado la misma plata en SPY (en EE. UU., en dólares) en las mismas fechas.</p></details></div></div></div>`;
  return h;
}
/* Formularios de alertas y del diario (en la hoja de abajo). */
function abrirRegla(id, activo) {
  const r = reglasInv().find(x => x.id === id);
  S.fi = { k: 'regla', id: r?.id || '', activo: r?.activo || activo || '', tipo: r?.tipo || 'precio_bajo', valor: r ? nc(r.valor) : '', nota: r?.nota || '', estado: r && r.activa === false ? 'no' : 'si', creada: r?.creada || '', fijo: !!(r || activo) };
  fiRender(); abrirSheet();
}
function reglaFormHtml(f) {
  const a = activoDe(idAct(f.activo)), mon = a?.moneda === 'USD' ? 'US$' : '$', t = TIPOS_REGLA.find(x => x[0] === f.tipo) || TIPOS_REGLA[0];
  const ayuda = { precio: `En ${mon}, como cotiza en la pestaña Precios${a && Number(a.base) > 1 ? ' (cada ' + a.base + ' nominales)' : ''}.`, pct: 'En %. Por ejemplo, 15.', rsi: 'Entre 0 y 100. El análisis técnico suele mirar 30 y 70.', adx: 'Entre 0 y 100. El análisis técnico llama tendencia fuerte a 25 o más.', estoc: 'Entre 0 y 100. El análisis técnico suele mirar 20 y 80.', cci: 'Por ejemplo, 100 o −100.', wr: 'Entre −100 y 0. El análisis técnico suele mirar −20 y −80.', nada: 'No lleva valor: avisa mientras se cumpla.', media: '20, 50 o 200 ruedas.', tir: 'En % anual. Hacen falta las condiciones del bono (los soberanos AL y GD ya están).', cierre: 'En US$, sobre la serie del motor: la acción en EE. UU. en los cedears, el precio al CCL en las acciones argentinas y el precio en dólares en cripto. Mira el cierre del día, no el precio de la rueda.' }[t[2]];
  return `<div class="hd"><h2>${f.id ? 'Alerta de ' + esc(f.activo) : 'Nueva alerta'}</h2><button class="ibtn" data-act="cerrar" aria-label="Cerrar">✕</button></div>
    ${f.fijo ? '' : `<label class="f" for="rg-a">Activo</label><input id="rg-a" type="text" list="rg-acts" value="${esc(f.activo)}" placeholder="Ticker: BTC, GGAL, AL30D" autocapitalize="characters">
      <datalist id="rg-acts">${INV().activos.filter(x => x.clase !== 'stable').map(x => `<option value="${esc(x.id)}">`).join('')}</datalist>`}
    <label class="f" for="rg-t">Condición</label><select id="rg-t" data-on="rg-tipo">${optsDe(TIPOS_REGLA.map(x => [x[0], x[1]]), f.tipo)}</select>
    ${t[2] === 'nada' ? '' : `<label class="f" for="rg-v">Valor${t[2] === 'pct' || t[2] === 'tir' ? ' (%)' : t[2] === 'media' ? ' (ruedas)' : ''}</label><input id="rg-v" type="text" inputmode="decimal" value="${esc(f.valor)}">`}
    <div class="small mut" style="margin-top:4px">${esc(ayuda)}</div>
    <label class="f" for="rg-n">Nota (opcional)</label><input id="rg-n" type="text" value="${esc(f.nota)}" placeholder="Para qué la pusiste">
    <label class="f" for="rg-e">Estado</label><select id="rg-e">${optsDe([['si', 'Activa'], ['no', 'En pausa']], f.estado)}</select>
    <div class="row" style="margin-top:18px"><button class="btn" data-act="rg-guardar">Guardar</button>${f.id ? '<button class="btn sec" data-act="rg-borrar">Borrar</button>' : ''}</div>`;
}
function guardarRegla(borrar) {
  leerFi(); const f = S.fi; if (!f || f.k !== 'regla') return;
  const L = (cfg().reglasInv || []).filter(r => r.id !== f.id);
  if (borrar) { encolar('saveConfig', ['reglasInv', L], { msg: 'Alerta borrada' }); cerrarSheet(); return; }
  const id = idAct(f.activo), t = TIPOS_REGLA.find(x => x[0] === f.tipo), v = parsePrecio(f.valor);
  if (!id) { toast('Falta el activo'); return; }
  if (!activoDe(id)) { toast('Primero sumá ' + id + ' en Análisis, así tiene precio'); return; }
  if (!t) { toast('Elegí la condición'); return; }
  if (t[2] !== 'nada' && (String(f.valor).trim() === '' || !isFinite(v))) { toast('Falta el valor'); return; }
  const ok = { precio: v > 0, pct: v > 0 && v < 100, rsi: v > 0 && v < 100, adx: v > 0 && v < 100, estoc: v > 0 && v < 100, cci: v >= -1000 && v <= 1000, wr: v >= -100 && v <= 0, nada: true, media: [20, 50, 200].includes(v), tir: v > -100 && v < 1000, cierre: v > 0 }[t[2]];
  if (!ok) { toast(t[2] === 'media' ? 'La media tiene que ser de 20, 50 o 200 ruedas' : 'Revisá el valor'); return; }
  if (t[2] === 'tir' && !condBono(id)) { toast(id + ' no tiene condiciones de bono: cargalas en Análisis'); return; }
  const x = { id: f.id || 'rg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), activo: id, tipo: t[0], valor: t[2] === 'nada' ? '' : v, activa: f.estado !== 'no', nota: String(f.nota || '').trim().slice(0, 120), creada: f.creada || hoy() };
  // Una alerta del motor sigue siendo del motor, y de su plazo, mientras no se le cambie la condición: así "Avisarme" la reemplaza cuando el nivel se mueve.
  const r0 = (cfg().reglasInv || []).find(r => r.id === f.id);
  if (r0 && r0.motor && r0.tipo === t[0]) { x.motor = true; if (r0.hz) x.hz = r0.hz; }
  L.push(x);
  encolar('saveConfig', ['reglasInv', L], { msg: 'Alerta guardada' }); cerrarSheet();
}
/** Referencia de volatilidad para el diario: el ATR diario en % del precio (no depende de la moneda). */
function atrRef(id) {
  const s = id && serieIndic(id); if (!s || s.serie.length < 20) return '';
  const D = S.series[id], R = D._R || (D._R = indicadores(s.serie)), u = R.n - 1, x = R.atr?.[u];
  return x == null ? '' : `<p class="small mut" style="margin:8px 0 0">Referencia de volatilidad: el ATR de 14 ruedas es el ${pct(x / R.C[u])} del precio (2 ATR: ${pct(2 * x / R.C[u])}).</p>`;
}
const nuevoIdDi = () => 'di' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
/** Precio actual de un activo expresado en la moneda elegida (para sugerir entrada o salida). */
function precioEnMoneda(id, mon) {
  const a = activoDe(id), p = precioEn(id, hoy()); if (!p || !a) return null;
  const am = a.moneda === 'USD' ? 'USD' : 'ARS';
  return am === mon ? p[1] : am === 'USD' ? p[1] * mepEn(p[0]) : p[1] / mepEn(p[0]);
}
const red4 = x => Math.round(x * 1e4) / 1e4;
function abrirDiario(id, activo, cerrar) {
  const e0 = diarioL().find(x => x.id === id), e = e0 ? posConSplits(S.d, e0) : null;
  if (e) {
    // Con un split posterior a la entrada se edita en la unidad de hoy (splitK) y se guarda en la de la entrada.
    S.fi = Object.assign({ k: 'diario', modo: cerrar ? 'cerrar' : 'ed', splitK: e.splitK || 1 }, ...['id', 'activo', 'horizonte', 'estrategia', 'tesis', 'fEntrada', 'moneda', 'revisar', 'fSalida', 'cumplida', 'notaSalida'].map(k => ({ [k]: e[k] || '' })),
      ...['pEntrada', 'cantidad', 'comisiones', 'objetivo', 'stop', 'pSalida'].map(k => ({ [k]: nc(e[k]) })));
    if (cerrar) { const p = precioEnMoneda(e.activo, e.moneda); Object.assign(S.fi, { fSalida: hoy(), pSalida: p ? nc(red4(p)) : '', qSalida: nc(e.cantidad), comSalida: '', cumplida: '', notaSalida: '' }); }
  } else {
    const a = activoDe(idAct(activo || '')), mon = a?.moneda === 'USD' ? 'USD' : 'ARS', p = a ? precioEnMoneda(a.id, mon) : null;
    S.fi = { k: 'diario', modo: 'nuevo', id: '', activo: a?.id || '', horizonte: '', estrategia: '', tesis: '', fEntrada: hoy(), pEntrada: p ? nc(red4(p)) : '', cantidad: '', moneda: mon, comisiones: '', objetivo: '', stop: '', revisar: '', fijo: !!a };
  }
  fiRender(); abrirSheet();
}
function diarioFormHtml(f) {
  const hd = t => `<div class="hd"><h2>${t}</h2><button class="ibtn" data-act="cerrar" aria-label="Cerrar">✕</button></div>`;
  const a = activoDe(idAct(f.activo)), base = Number(a?.base) || 1, m = f.moneda === 'USD' ? 'US$' : '$', cada = base > 1 ? ' (cada ' + base + ')' : '';
  if (f.modo === 'cerrar') return hd('Cerrar ' + esc(f.activo)) + `<p class="small mut" style="margin-top:0">Entrada: ${cant(parseCant(f.cantidad))} a ${m} ${fmtP(parsePrecio(f.pEntrada))} el ${fechaNum(f.fEntrada)}.</p>
    <div class="row"><div><label class="f" for="di-fs">Fecha de salida</label><input id="di-fs" type="date" value="${esc(f.fSalida)}"></div>
    <div><label class="f" for="di-ps">Precio de salida en ${m}${cada}</label><input id="di-ps" type="text" inputmode="decimal" value="${esc(f.pSalida)}"></div></div>
    <div class="row"><div><label class="f" for="di-qs">Cantidad que vendés</label><input id="di-qs" type="text" inputmode="decimal" value="${esc(f.qSalida)}"></div>
    <div><label class="f" for="di-cs">Gastos de la venta en ${m}</label><input id="di-cs" type="text" inputmode="decimal" value="${esc(f.comSalida)}" placeholder="0"></div></div>
    <div class="small mut" style="margin-top:4px">Si vendés una parte, el resto queda abierto con la misma tesis.</div>
    <label class="f" for="di-cu">¿Se cumplió la tesis?</label><select id="di-cu"><option value="">Sin evaluar</option>${optsDe([['si', 'Sí'], ['parcial', 'En parte'], ['no', 'No']], f.cumplida)}</select>
    <label class="f" for="di-ns">Por qué salís y qué aprendiste (opcional)</label><textarea id="di-ns" style="min-height:64px">${esc(f.notaSalida)}</textarea>
    <div class="row" style="margin-top:18px"><button class="btn" data-act="di-guardar">Cerrar posición</button></div>`;
  const ests = [...new Set(diarioL().map(e => e.estrategia).filter(Boolean))];
  let h = hd(f.modo === 'nuevo' ? 'Anotar una posición' : 'Diario · ' + esc(f.activo));
  if (!f.fijo && f.modo === 'nuevo') h += `<label class="f" for="di-a">Activo</label><input id="di-a" type="text" list="di-acts" value="${esc(f.activo)}" placeholder="Ticker: GGAL, AAPL, BTC" autocapitalize="characters">
    <datalist id="di-acts">${INV().activos.filter(x => x.clase !== 'stable').map(x => `<option value="${esc(x.id)}">`).join('')}</datalist>`;
  h += `<div class="row"><div><label class="f" for="di-fe">Fecha de entrada</label><input id="di-fe" type="date" value="${esc(f.fEntrada)}"></div>
    <div><label class="f" for="di-m">Moneda</label><select id="di-m">${optsDe([['ARS', 'Pesos'], ['USD', 'Dólares']], f.moneda)}</select></div></div>
    <div class="row"><div><label class="f" for="di-pe">Precio de entrada${cada}</label><input id="di-pe" type="text" inputmode="decimal" value="${esc(f.pEntrada)}"></div>
    <div><label class="f" for="di-q">Cantidad</label><input id="di-q" type="text" inputmode="decimal" value="${esc(f.cantidad)}"></div></div>
    <label class="f" for="di-c">Gastos de la compra (opcional)</label><input id="di-c" type="text" inputmode="decimal" value="${esc(f.comisiones)}" placeholder="Comisión, derechos e IVA">
    <div class="row"><div><label class="f" for="di-h">Horizonte</label><select id="di-h" data-on="di-hz"><option value="">Sin definir</option>${optsDe(HORIZONTES, f.horizonte)}</select></div>
    <div><label class="f" for="di-es">Estrategia (opcional)</label><input id="di-es" type="text" list="di-ests" value="${esc(f.estrategia)}" placeholder="Ej.: tendencia, rebote, dividendos"><datalist id="di-ests">${ests.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div></div>
    <label class="f" for="di-t">Tesis: por qué entrás</label><textarea id="di-t" style="min-height:64px" placeholder="Qué esperás que pase y por qué">${esc(f.tesis)}</textarea>
    ${atrRef(idAct(f.activo))}
    <div class="row"><div><label class="f" for="di-s">Stop${cada} (opcional)</label><input id="di-s" type="text" inputmode="decimal" value="${esc(f.stop)}" placeholder="Hasta dónde aguantás"></div>
    <div><label class="f" for="di-o">Objetivo${cada} (opcional)</label><input id="di-o" type="text" inputmode="decimal" value="${esc(f.objetivo)}" placeholder="A dónde apuntás"></div></div>
    <label class="f" for="di-r">Revisar el (opcional)</label><input id="di-r" type="date" value="${esc(f.revisar)}">
    <div class="small mut" style="margin-top:4px">Precios en la moneda elegida, como cotiza el activo. Si dejás la revisión vacía y elegís horizonte, se pone sola: 3 meses (corto), 1 año (mediano) o 3 años (largo).</div>`;
  if (f.modo === 'ed' && f.fSalida) h += `<div class="row"><div><label class="f" for="di-fs">Fecha de salida</label><input id="di-fs" type="date" value="${esc(f.fSalida)}"></div>
    <div><label class="f" for="di-ps">Precio de salida${cada}</label><input id="di-ps" type="text" inputmode="decimal" value="${esc(f.pSalida)}"></div></div>
    <div class="small mut" style="margin-top:4px">Para reabrirla, borrá la fecha de salida. Los gastos de arriba suman la compra y la venta.</div>
    <label class="f" for="di-cu">¿Se cumplió la tesis?</label><select id="di-cu"><option value="">Sin evaluar</option>${optsDe([['si', 'Sí'], ['parcial', 'En parte'], ['no', 'No']], f.cumplida)}</select>
    <label class="f" for="di-ns">Por qué salió y qué aprendiste</label><textarea id="di-ns" style="min-height:64px">${esc(f.notaSalida)}</textarea>`;
  // El corto plazo es solo información: antes de guardar un plan de corto, se dice.
  const cortoInfo = f.modo === 'nuevo' && !!f.motor && f.horizonte === 'corto';
  if (cortoInfo) h += `<div class="alert" style="margin:14px 0 0"><div><b>El corto plazo es solo información:</b> en el backtest no dejó ganancia después de costos. El motor no lo elige como plazo principal ni avisa sus compras. Si la anotás igual, sigue la posición con este plan.</div></div>`;
  return h + `<div class="row" style="margin-top:18px"><button class="btn${cortoInfo ? ' sec' : ''}" data-act="di-guardar">${cortoInfo ? 'Anotar igual a corto plazo' : 'Guardar'}</button>${f.modo === 'ed' ? '<button class="btn sec" data-act="di-borrar">Borrar</button>' : ''}</div>`;
}
function guardarDiario(borrar) {
  leerFi(); const f = S.fi; if (!f || f.k !== 'diario') return;
  planAlPlazo(f);
  if (borrar) { encolar('saveDiario', [[{ id: f.id, borrado: true }]], { msg: 'Posición borrada del diario' }); cerrarSheet(); return; }
  const num = x => String(x ?? '').trim() === '' ? '' : parseMonto(x), numP = x => String(x ?? '').trim() === '' ? '' : parsePrecio(x), fOk = x => /^\d{4}-\d{2}-\d{2}$/.test(x || ''), red2 = x => Math.round(x * 100) / 100;
  const kS = Number(f.splitK) > 0 ? Number(f.splitK) : 1, aEntrada = (x, div) => x === '' || kS === 1 ? x : +(div ? x / kS : x * kS).toPrecision(10);
  if (f.modo === 'cerrar') {
    const e = diarioL().find(x => x.id === f.id); if (!e) { cerrarSheet(); return; }
    const ps = numP(f.pSalida), qs0 = parseCant(f.qSalida), qs = qs0 > 0 ? aEntrada(qs0, true) : qs0, cs = num(f.comSalida) || 0, q = Number(e.cantidad) || 0;
    if (!fOk(f.fSalida) || f.fSalida < e.fEntrada) { toast('Revisá la fecha de salida'); return; }
    if (!(ps > 0)) { toast('Falta el precio de salida'); return; }
    if (!(qs > 0 && qs <= q * (1 + 1e-9))) { toast('La cantidad va de 0 a ' + cant(+(q * kS).toPrecision(10))); return; }
    if (!(cs >= 0)) { toast('Revisá los gastos'); return; }
    const prop = Math.min(1, qs / q), comE = Number(e.comisiones) || 0;
    const L = [Object.assign({}, e, { cantidad: prop < 1 ? qs : q, comisiones: red2(comE * prop + cs), fSalida: f.fSalida, pSalida: ps, cumplida: f.cumplida || '', notaSalida: String(f.notaSalida || '').trim() })];
    if (prop < 1 - 1e-9) L.push(Object.assign({}, e, { id: nuevoIdDi(), cantidad: red4(q - qs) || q - qs, comisiones: comE ? red2(comE * (1 - prop)) : '', fSalida: '', pSalida: '', cumplida: '', notaSalida: '' }));
    encolar('saveDiario', [L], { msg: prop < 1 - 1e-9 ? 'Venta parcial anotada: el resto sigue abierto' : 'Posición cerrada' }); cerrarSheet(); return;
  }
  const id = idAct(f.activo), pE = numP(f.pEntrada), q = parseCant(f.cantidad), com = num(f.comisiones), st = numP(f.stop), ob = numP(f.objetivo);
  if (!id) { toast('Falta el activo'); return; }
  if (!activoDe(id)) { toast('Primero sumá ' + id + ' en Análisis, así tiene precio'); return; }
  if (!fOk(f.fEntrada) || f.fEntrada > hoy()) { toast('Revisá la fecha de entrada'); return; }
  if (!(pE > 0)) { toast('Falta el precio de entrada'); return; }
  if (!(q > 0)) { toast('Revisá la cantidad'); return; }
  if (com !== '' && !(com >= 0)) { toast('Revisá los gastos'); return; }
  if ((st !== '' && !(st > 0)) || (ob !== '' && !(ob > 0))) { toast('Revisá el stop y el objetivo'); return; }
  if (f.revisar && (!fOk(f.revisar) || f.revisar < f.fEntrada)) { toast('Revisá la fecha de revisión'); return; }
  let fS = f.modo === 'ed' ? f.fSalida || '' : '', pS = fS ? num(f.pSalida) : '';
  if (fS && (!fOk(fS) || fS < f.fEntrada || !(pS > 0))) { toast('Revisá la fecha y el precio de salida'); return; }
  const x = { id: f.id || nuevoIdDi(), activo: id, horizonte: f.horizonte || '', estrategia: String(f.estrategia || '').trim().slice(0, 60), tesis: String(f.tesis || '').trim(), fEntrada: f.fEntrada, pEntrada: aEntrada(pE), cantidad: aEntrada(q, true),
    moneda: f.moneda === 'USD' ? 'USD' : 'ARS', comisiones: com === '' ? '' : com, objetivo: aEntrada(ob), stop: aEntrada(st), revisar: f.revisar || (f.horizonte ? restarDias(f.fEntrada, -PLAZO_HZ[f.horizonte]) : ''),
    fSalida: fS, pSalida: fS ? pS : '', cumplida: fS ? f.cumplida || '' : '', notaSalida: fS ? String(f.notaSalida || '').trim() : '' };
  if (f.motor && f.modo === 'nuevo') { Object.assign(x, f.motor); if (String(f.stop ?? '').trim() !== String(f.motorStop ?? '')) x.nivelesMotor = ''; }
  else if (f.modo === 'ed') { const e0 = diarioL().find(z => z.id === f.id); if (e0 && e0.nivelesMotor && Math.abs(Number(e0.stop) - Number(x.stop)) > 1e-6 * Math.max(1, Math.abs(Number(e0.stop)))) x.nivelesMotor = ''; }
  encolar('saveDiario', [[x]], { msg: f.id ? 'Diario actualizado' : 'Posición anotada en el diario' }); cerrarSheet();
}

/* ───────── Motor de veredictos (F1): lo calcula el servidor a las 19 h con docs/motor.js; la app lo muestra ─────────
   El veredicto es el del motor, en los tres plazos (desde el motor 2.0.0). La tarjeta dice qué hacer en cada uno, con qué plan y
   tamaño, por qué, y qué lo cambiaría; la persona elige en qué plazo entrar, si en alguno. */
const VER_CL = { comprar: 'c', acumular: 'c', mantener: 'm', esperar: 'e', sin: 'e', reducir: 'v', vender: 'v', evitar: 'v' };
const MODELO_NOM = { empresa: 'empresa', financiera: 'financiera', indice: 'índice', accionAR: 'acción argentina', cripto: 'cripto', stable: 'stablecoin', sinModelo: 'sin modelo' };
const CON_MOTOR = ['cedear', 'accion', 'cripto', 'stable'];
const mayus = t => t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
/** Último veredicto guardado por el servidor (o el provisorio pedido desde esta pantalla). */
const verDe = id => INV().veredictos?.[id] || (S.verProv?.[id]?.estado ? S.verProv[id] : null);
/** Ruedas (lunes a viernes) entre dos fechas, sin contar la primera. */
const ruedasEntre = (a, b) => { let n = 0; for (let f = a; f < b && n < 400; ) { f = restarDias(f, -1); const w = new Date(f + 'T12:00:00Z').getUTCDay(); if (w && w < 6) n++; } return n; };
/**
 * Un veredicto es viejo si le falta más de una rueda (la cripto, más de dos días: su vela cierra a las 21 h): el motor corre todos
 * los días con el cierre, así que eso es una corrida que falló o una fuente caída. Antes se marcaba recién a los 7 días.
 */
const verViejo = o => !!(o && o.fecha && !o.provisorio && (o.modelo === 'cripto' || o.modelo === 'stable' ? diasEntre(o.fecha, hoy()) > 2 : ruedasEntre(o.fecha, hoy()) > 1));
const yLista = L => L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' y ' + L[L.length - 1];
/** Plazos del chip: los que comparten el veredicto principal ("Comprar · mediano y largo"); nada si son los tres. */
const verPlazos = o => tresPlazos(o) && o.resumen && !o.resumen.todos && o.resumen.hz?.length ? yLista(o.resumen.hz) : '';
const verChip = (o, largo) => o ? `<span class="ver ${VER_CL[o.estado] || 'e'}${verViejo(o) ? ' viejo' : ''}" title="${esc((o.resumen?.txt && !largo ? o.resumen.txt.replace(/\.$/, '') : o.etiqueta) + (o.desde ? ' (desde el ' + fechaNum(o.desde) + ')' : '') + (verViejo(o) ? '. Es del ' + fechaNum(o.fecha) + ': no se pudo evaluar después' : ''))}">${esc(largo ? o.etiqueta : MOTOR.CORTO[o.estado] || o.etiqueta)}${!largo && verPlazos(o) ? ' · ' + esc(verPlazos(o)) : ''}</span>` : '<span class="mut">—</span>';
/** El veredicto en un plazo: lo propio del plazo sobre lo común (niveles, factores, faltantes). Sin los tres plazos (guardado antes del motor 2), el mismo. */
function verHz(o, h) {
  const x = o?.horizontes?.[h]; if (!x) return o;
  const r = Object.assign({}, o, x, { horizonte: h, resumen: null }); r.bloques = {};
  for (const k in o.bloques || {}) r.bloques[k] = Object.assign({}, o.bloques[k], x.bloques?.[k] || {});
  return r;
}
/** Plazo que se ve en la tarjeta: el que eligió la persona en esta sesión o el principal del motor. */
const verPlazo = (id, o) => S.verHz?.[id] && o?.horizontes?.[S.verHz[id]] ? S.verHz[id] : o?.horizonte;
/** Los tres plazos se muestran salvo donde son iguales por diseño: el ETF de índice (un veredicto para los tres: se acumula sin stop si es amplio o su tendencia de fondo es positiva), las stablecoins y lo que no tiene modelo. */
const tresPlazos = o => !!o?.horizontes && o.estado !== 'sin' && !['indice', 'stable', 'sinModelo', 'efectivo'].includes(o.modelo);
/** El veredicto de los tres plazos para la ficha con Claude: lo que dice el motor, sin la memoria ni los factores. */
function verParaClaude(id) {
  const o = verDe(id); if (!o?.estado || o.estado === 'sin') return null;
  const de = x => { const pl = x.plan || {}; return { veredicto: x.etiqueta, puntaje: x.puntaje, accion: x.accion, zonaEntrada: pl.zona && !pl.sinPlan ? pl.zona : null, stop: pl.sinPlan ? null : pl.stop || null, objetivo: pl.sinPlan ? null : pl.tp1 || null, riesgoBeneficio: pl.rb ?? null, aFavor: x.tesis?.aFavor || [], enContra: x.tesis?.enContra || [] }; };
  const out = { motor: o.v, fecha: o.fecha, modelo: o.modelo, moneda: 'US$ (' + (o.serie || 'serie del motor') + ')', faltan: o.faltan || [] };
  if (!tresPlazos(o)) return Object.assign(out, de(o));
  out.resumen = o.resumen?.txt; out.plazos = {}; if (o.porPosicion) out.plazoDeLaPosicion = o.horizonte;
  for (const h of MOTOR.HORIZONTES) out.plazos[h] = de(verHz(o, h));
  out.plazos.corto.nota = 'solo información: en el backtest no dejó ganancia después de costos; no es el plazo principal ni avisa compras';
  return out;
}
const ptsTxt = x => x == null ? '—' : (x > 0 ? '+' : '') + numS(x, 0);
/** Pide al servidor un veredicto provisorio (sin guardar) de un activo que todavía no tiene uno. */
function pedirVeredicto(id) {
  S.verProv = S.verProv || {}; S.verPend = S.verPend || {};
  if (S.verPend[id] || S.verProv[id]) return;
  S.verPend[id] = true;
  api('evaluarActivo', id).then(o => { S.verProv[id] = o; }, e => { S.verProv[id] = { error: e.message }; })
    .finally(() => { delete S.verPend[id]; if (S.view === 'analisis' && S.an?.id === id) vAnalisis(); });
}
/**
 * Un nivel de la serie del motor (US$) en la moneda en que cotiza el activo: el factor sale de lo que el motor ya pasó a pesos
 * (plan.enPesos: el cedear con su dólar implícito, la especie en dólares con su paridad, la acción argentina al CCL). Sin eso, null.
 */
function nivelLocal(o, a) {
  const pl = o.plan || {}, ep = pl.enPesos, k = ep?.zona && pl.zona?.[0] > 0 && ep.zona[0] > 0 ? ep.zona[0] / pl.zona[0] : null;
  return v => v == null || !isFinite(v) ? null : a?.clase === 'cedear' || a?.clase === 'accion' ? (k ? v * k : null) : v;
}
/* ───────── La orden concreta (etapa 11): comprar N cedears con límite a la paridad de ahora ───────── */
function pedirParidad(id) {
  S.par = S.par || {}; const P = S.par[id];
  if (P?.pend || (P && Date.now() - P.t < 120000)) return;
  S.par[id] = Object.assign({}, P, { pend: true });
  api('paridadCedear', id).then(d => { S.par[id] = { t: Date.now(), d }; }, e => { S.par[id] = { t: Date.now(), error: e.message }; })
    .finally(() => { if (S.view === 'analisis' && S.an?.id === id) vAnalisis(); });
}
/** Dólares de las cuentas de inversión hoy (el efectivo en US$), para decir qué especie conviene. */
function usdEnCuentas() {
  let s = 0;
  try { for (const x of carteraDe(hoy().slice(0, 7)).filas) if (x.v) for (const i of x.v.items) if (EFECTIVO[i.id] && i.a.moneda === 'USD' && i.val > 0) s += i.val; } catch (e) { /* sin cartera */ }
  return s;
}
/** Los números de la orden: paridad, límite y cantidad. null mientras no estén los precios. */
function ordenDe(id, a, o) {
  const P = S.par?.[id]?.d; if (!P) return null;
  const usdEsp = a.moneda === 'USD', ced = usdEsp ? P.cedD : P.ced, pl = o.plan || {};
  const X = NUCLEO.paridadCedear({ sub: P.sub?.c, ccl: P.ccl, ratio: Number(a.ratio) || P.ratio, moneda: a.moneda, techoUSD: pl.zona && !pl.sinPlan ? pl.zona[1] : null, precio: ced?.ask || ced?.c });
  return X && Object.assign(X, { P, ced, usdEsp, n: o.tamano?.cantidad >= 1 ? Math.floor(o.tamano.cantidad) : 0 });
}
function ordenCedear(id, a, o) {
  if (a.clase !== 'cedear' || !['comprar', 'acumular'].includes(o.estado)) return '';
  pedirParidad(id);
  const Q = S.par?.[id];
  if (!Q?.d) return Q?.error ? `<p class="small mut" style="margin:8px 0 0"><b>Orden:</b> no se pudo traer el precio del momento (${esc(Q.error)}).</p>` : '<p class="small mut" style="margin:8px 0 0"><span class="spin"></span> Buscando la paridad de ahora…</p>';
  const X = ordenDe(id, a, o);
  if (!X) return `<p class="small mut" style="margin:8px 0 0"><b>Orden:</b> falta ${!Q.d.sub?.c ? 'el precio de ' + esc(Q.d.subTk) + ' en EE. UU.' : !Q.d.ccl ? 'el CCL del día' : 'el ratio'} para calcular la paridad.</p>`;
  const m = X.usdEsp ? 'US$' : '$', P = X.P, sym = X.usdEsp ? P.symD : P.symP;
  let h = `<p class="small" style="margin:8px 0 0"><b>Orden:</b> comprar ${X.n ? cant(X.n) + ' ' : ''}${esc(sym)} con límite ${m} ${fmtP(X.limite)} (${X.acotado ? 'el techo de la zona de entrada; la paridad es ' + m + ' ' + fmtP(X.paridad) : P.abierto ? 'paridad de ahora' : 'paridad del cierre; se recalcula mañana'}).`;
  if (X.brecha != null) h += ` ${P.abierto ? 'Ahora' : 'Al cierre'} el cedear ${X.usdEsp ? 'en dólares ' : ''}está a ${m} ${fmtP(X.ced.ask || X.ced.c)}, ${Math.abs(X.brecha) < 0.0005 ? 'en la paridad' : pct1u(Math.abs(X.brecha)) + (X.brecha > 0 ? ' sobre' : ' debajo de') + ' la paridad'}.`;
  h += `<span class="mut"> ${esc(P.subTk)} US$ ${fmtP(P.sub.c)}${X.usdEsp ? '' : ' · CCL ' + ars(P.ccl)} · ratio ${ratioTxt(Number(a.ratio) || P.ratio)} · ${P.hora}.</span></p>`;
  // Qué especie: con dólares en la cuenta, la especie en dólares o vender los dólares por MEP y comprar en pesos (dos comisiones de bonos)
  const cb = Number(cfg().motor?.costoClase?.bono ?? MOTOR.PARAM.config.costoClase.bono) || 0;
  const E = usdEnCuentas() > 0 ? NUCLEO.rutaEspecie({ askP: P.ced?.ask, askD: P.cedD?.ask, mepVenta: P.mepVenta, costoMep: 2 * cb }) : null;
  if (E && E.ahorro >= 0.001) h += `<p class="small" style="margin:6px 0 0"><b>Con tus dólares:</b> ${E.conviene === 'pesos'
    ? `vender los dólares por MEP (${ars(P.mepVenta)}) y comprar ${esc(P.symP)} en pesos sale US$ ${fmtP(E.viaPesos)} por cedear, contra US$ ${fmtP(E.directo)} de ${esc(P.symD)}: ${pct1u(E.ahorro)} menos, ya con la comisión de las dos puntas del MEP.`
    : `comprar ${esc(P.symD)} directo (US$ ${fmtP(E.directo)}) sale ${pct1u(E.ahorro)} menos que vender los dólares por MEP y comprar ${esc(P.symP)} en pesos (US$ ${fmtP(E.viaPesos)} con la comisión).`}</p>`;
  return h;
}
/** Sin Config.motorCtx (no se pudo medir el fondo de emergencia) el motor frena toda compra: se dice arriba, con el camino. */
const cartelFondo = est => cfg().motorCtx || !INV().activos.some(a => CON_MOTOR.includes(a.clase) && a.clase !== 'stable') ? ''
  : `<div class="alert info"${est ? ` style="${est}"` : ''}><div>El motor no puede dar COMPRAR hasta que cargues los saldos y la meta de emergencia.</div><button class="btn sec" data-act="ir" data-v="patrimonio">Ir a Patrimonio</button></div>`;
/** Resumen de la cartera para Inversiones: "2 para reducir · 1 para acumular". */
function resumenVer(ids) {
  const n = {}; let con = 0;
  for (const id of ids) { const o = verDe(id); if (!o) continue; con++; if (o.estado !== 'mantener' && o.estado !== 'sin') n[o.estado] = (n[o.estado] || 0) + 1; }
  if (!con) return '';
  const txt = [['vender', 'para vender'], ['reducir', 'para reducir'], ['acumular', 'para acumular'], ['esperar', 'para mantener sin sumar']].filter(([k]) => n[k]).map(([k, t]) => n[k] + ' ' + t);
  return `<div class="card verres"><b>Veredictos de la cartera</b><span>${txt.length ? txt.join(' · ') : 'todos para mantener'}</span><button class="lnk" data-act="ver-actuar">Ver en Análisis</button></div>`;
}
function veredictoCard(id, a) {
  const o0 = verDe(id), prov = S.verProv?.[id];
  if (!o0) {
    if (!CON_MOTOR.includes(a.clase)) return `<div class="card ver-card"><h2>Veredicto</h2><p class="small mut" style="margin:0">El modelo de bonos, ON, letras y FCI llega después: por ahora, sin veredicto.</p></div>`;
    if (prov?.error) return `<div class="card ver-card"><h2>Veredicto</h2><p class="small mut" style="margin:0 0 10px">No se pudo calcular: ${esc(prov.error)}</p><button class="btn sec" data-act="ver-calc" data-id="${esc(id)}">Probar de nuevo</button></div>`;
    pedirVeredicto(id);
    return `<div class="card ver-card"><h2>Veredicto</h2><p class="small mut" style="margin:0"><span class="spin"></span> Calculando el veredicto con los últimos cierres…</p></div>`;
  }
  const tres = tresPlazos(o0), hz = verPlazo(id, o0), o = tres ? verHz(o0, hz) : o0;
  const pl = o.plan || {}, loc = nivelLocal(o, a), enPesos = (a.clase === 'cedear' && a.moneda !== 'USD') || a.clase === 'accion', loc2 = a.clase === 'cedear' || a.clase === 'accion';
  const dos = v => `US$ ${fmtP(v)}${loc2 && loc(v) != null ? `<div class="small mut">${enPesos ? '$' : 'US$'} ${fmtP(loc(v))} ${a.clase === 'cedear' ? 'el cedear' : ''}</div>` : ''}`;
  const fila = (n, v) => `<tr><td>${n}</td><td class="r num">${v}</td></tr>`;
  let h = '<div class="card ver-card">';
  // Los tres plazos: el resumen y uno por plazo para elegir cuál se ve abajo
  if (tres) h += `<p class="ver-res">${esc(o0.resumen?.txt || '')}</p><div class="ver-hz" role="tablist" aria-label="Plazo">${MOTOR.HORIZONTES.map(k => { const x = Object.assign({ fecha: o0.fecha, provisorio: o0.provisorio }, o0.horizontes[k]);
    return `<button role="tab" aria-selected="${k === hz}" class="${k === hz ? 'on' : ''}" data-act="ver-hz" data-id="${esc(id)}" data-hz="${k}"${o0.porPosicion && k === o0.horizonte ? ' title="El plazo de tu posición en el diario"' : ''}><span class="small mut">${mayus(k)}<span class="hz-p"> plazo</span></span>${verChip(x)}<span class="num small mut">${ptsTxt(x.puntaje)}${o0.porPosicion && k === o0.horizonte ? ' · posición' : ''}</span></button>`; }).join('')}</div>
    <p class="small mut" style="margin:-8px 0 14px">El corto plazo es solo información: en el backtest no dejó ganancia después de costos.</p>`;
  h += `<div class="ver-hd">${verChip(o, true)}<div class="ver-q small mut">${o.fecha && !o.provisorio ? (verViejo(o) ? '<b>al ' + fechaNum(o.fecha) + ' (no se pudo evaluar después)</b> · ' : 'al ' + fechaNum(o.fecha) + ' · ') : ''}${tres ? 'a ' + esc(hz) + ' plazo' : esc(o.horizonte) + ' plazo'}${o.desde ? ' · desde el ' + fechaNum(o.desde) : ''} · ${esc(MODELO_NOM[o.modelo] || o.modelo)}${o.provisorio ? ' · <b>provisorio</b>' : ''}</div>
    ${o.puntaje != null ? `<div class="ver-p num" title="Puntaje suavizado (10 ruedas), de −100 a +100">${ptsTxt(o.puntaje)}<small> / 100</small></div>` : ''}</div>
    <p class="ver-acc">${esc(o.accion || '')}</p>`;
  if (pl.zona && !pl.sinPlan) h += `<table class="tbl inv ver-plan">${fila(pl.modo === 'ruptura' ? 'Entrada (ruptura)' : 'Zona de entrada', `US$ ${fmtP(pl.zona[0])} – ${fmtP(pl.zona[1])}${loc2 && loc(pl.zona[0]) != null ? `<div class="small mut">${enPesos ? '$' : 'US$'} ${fmtP(loc(pl.zona[0]))} – ${fmtP(loc(pl.zona[1]))}</div>` : ''}`)}
    ${fila('Stop (dos cierres debajo)', dos(pl.stop) + (pl.pctStop != null ? `<div class="small mut">${pct1(-pl.pctStop)} desde la entrada</div>` : ''))}${fila('Objetivo 1', dos(pl.tp1))}${pl.tp2 ? fila('Objetivo 2', dos(pl.tp2)) : ''}
    ${fila('Riesgo / beneficio', pl.rb == null ? '—' : numS(pl.rb, 1) + ' a 1')}${pl.ruptura ? fila('O ruptura', 'cierre sobre ' + dos(pl.ruptura.disparo) + '<div class="small mut">con volumen de 1,5 veces</div>') : ''}</table>`;
  else if (pl.modo === 'giro' && pl.disparo) h += `<p class="small" style="margin:8px 0 0"><b>Disparo:</b> ${esc(pl.disparoTxt)}.</p>`;
  if (o.gestion) h += `<p class="small" style="margin:8px 0 0"><b>Stop vigente de tu posición:</b> US$ ${fmtP(o.gestion.stop)}${o.gestion.stopPesos ? ' ($ ' + fmtP(o.gestion.stopPesos) + ')' : ''}${o.gestion.tocoTp1 ? ', subió después de tocar el objetivo 1' : ''}${o.gestion.de === 'propio' ? ' (el de tu diario, pasado a la serie del motor)' : ''}.</p>`;
  const T = o.tamano;
  if (T && !T.sin && T.posUSD > 0 && ['comprar', 'acumular'].includes(o.estado)) h += `<p class="small" style="margin:8px 0 0"><b>Tamaño:</b> hasta ${usd(T.posUSD)} (${pct(T.pctCartera)} ${T.sobre === 'largo' ? 'del largo plazo' : 'de la cartera'}${T.cantidad > 0 ? ', ' + cant(T.cantidad) + (a.clase === 'cedear' ? ' cedears' : a.clase === 'accion' ? ' acciones' : '') : ''}). Lo limita: ${esc(T.limitanteTxt)}.${T.notas.length ? ' ' + esc(mayus(T.notas.join('. '))) + '.' : ''}</p>`;
  h += claseLinea(a) + ordenCedear(id, a, o);
  const tz = o.tesis || {};
  if ((tz.aFavor || []).length || (tz.enContra || []).length) h += `<div class="ver-tz"><div><b class="small">A favor</b><ul>${(tz.aFavor || []).map(x => `<li>${esc(mayus(x))}</li>`).join('') || '<li class="mut">—</li>'}</ul></div>
    <div><b class="small">En contra</b><ul>${(tz.enContra || []).map(x => `<li>${esc(mayus(x))}</li>`).join('') || '<li class="mut">—</li>'}</ul></div></div>`;
  if ((o.riesgos || []).length) h += `<div class="ver-ri"><b class="small">Qué lo cambiaría</b><ul>${o.riesgos.map(r => `<li>${esc(r.si)}</li>`).join('')}</ul></div>`;
  if ((o.faltan || []).length) h += `<p class="small mut" style="margin:8px 0 0"><b>Falta:</b> ${esc(o.faltan.join('; '))}.</p>`;
  const puedeDiario = o.motivo !== 'producto' && (o.modelo === 'indice' || (pl.zona && !pl.sinPlan && pl.stop > 0)), compra = ['comprar', 'acumular'].includes(o.estado);
  if (puedeDiario || o.regla) h += `<div class="row" style="margin-top:12px">${puedeDiario ? `<button class="btn${compra ? '' : ' sec'}" data-act="ver-diario" data-id="${esc(id)}" data-hz="${esc(hz || '')}">Anotar en el diario con este plan${tres ? ' (' + esc(hz) + ' plazo)' : ''}</button>` : ''}
    ${o.regla ? `<button class="btn sec" data-act="ver-avisar" data-id="${esc(id)}" data-hz="${esc(hz || '')}" title="${esc(mayus(txtRegla({ activo: id, tipo: o.regla.tipo, valor: o.regla.valor })))}">Avisarme</button>` : ''}</div>`;
  // Lo avanzado, plegado: puntaje por bloque y factor, compuertas, niveles y memoria
  const B = o.bloques || {}, bl = Object.keys(B).map(k => { const b = B[k]; return `<tr><td colspan="3" class="small" style="padding-top:10px"><b>${esc(b.nombre)}</b> <span class="mut">peso ${b.peso}${b.cob < 1 ? ' · ' + pct(b.cob) + ' con datos' : ''}</span></td><td class="r num"><b>${ptsTxt(b.p)}</b></td></tr>`
    + b.factores.map(f => `<tr><td>${esc(f.nombre)}</td><td class="small mut">${esc(f.frase ? mayus(f.frase) : f.falta || 'sin dato')}</td><td class="r small mut">${f.peso}</td><td class="r num">${f.puntos == null ? '—' : ptsTxt(f.puntos)}</td></tr>`).join(''); }).join('');
  const G = (o.compuertas || []).map(g => `<li class="${g.pasa ? '' : 'no'}"><span>${g.pasa ? '✓' : '✗'}</span> ${esc(mayus(g.txt))}${g.dura ? '' : ' <span class="mut">(blanda)</span>'}</li>`).join('');
  const N = o.niveles, lvl = L => L.map(x => `<tr><td class="small">${esc(x.de.join(', '))}${x.fuerte ? ' <b>(fuerte)</b>' : ''}</td><td class="r num">${fmtP(x.p)}</td></tr>`).join('');
  const nv = N ? `<table class="tbl inv"><tr><th>Resistencias</th><th class="r">US$</th></tr>${lvl(N.resistencias) || '<tr><td class="small mut" colspan="2">ninguna cerca</td></tr>'}
    <tr><th>Soportes</th><th></th></tr>${lvl(N.soportes) || '<tr><td class="small mut" colspan="2">ninguno cerca</td></tr>'}</table>
    <p class="small mut" style="margin:6px 0 0">Sobre ${esc(N.de)}. ATR ${fmtP(N.atr)} (${pct1(N.atrPct)} del precio) · media de 50 ${fmtP(N.media50)} · media de 200 ${fmtP(N.media200)}.</p>` : '';
  const m = o.memoria;
  h += `<details class="plg-in ver-mas" data-plg="ver-mas"${S.plg?.['ver-mas'] ? ' open' : ''}><summary>Cómo se calculó</summary>
    ${bl ? `<table class="tbl inv ver-bl"><tr><th>Factor</th><th>Dato</th><th class="r">Peso</th><th class="r">Puntos</th></tr>${bl}</table>
    <p class="small mut" style="margin:6px 0 0">Cada factor suma de −2 a +2; cada bloque va de −100 a +100 y el puntaje combina los bloques con los pesos del plazo. Hoy: ${ptsTxt(o.puntajeHoy)}; suavizado (10 ruedas): ${ptsTxt(o.puntaje)}. Datos disponibles: ${pct(o.cobertura)}.</p>` : ''}
    ${tres ? `<p class="small mut" style="margin:6px 0 0">Qué cambia con el plazo: el peso de cada bloque (en corto pesa más la tendencia), el stop (hasta ${pct(MOTOR.PARAM.plan.stopMax.corto)} debajo de la entrada en corto, ${pct(MOTOR.PARAM.plan.stopMax.mediano)} en mediano y ${pct(MOTOR.PARAM.plan.stopMax.largo)} en largo, que usa el último mínimo semanal y se rompe con un cierre semanal) y la confirmación de un cambio (${MOTOR.PARAM.confirmar} cierres; ${MOTOR.PARAM.confirmarLargo} en largo).</p>` : ''}
    ${G ? `<p class="small" style="margin:12px 0 4px"><b>Compuertas</b></p><ul class="ver-g small">${G}</ul>` : ''}
    ${nv ? `<p class="small" style="margin:12px 0 4px"><b>Niveles</b></p>${nv}` : ''}
    <p class="small mut" style="margin:10px 0 0">${m ? `Estado por puntaje: ${esc(MOTOR.ETIQUETA[m.base] || '—')}${m.pend ? `, con ${esc(MOTOR.ETIQUETA[m.pend])} en confirmación (${m.nPend} de ${m.confirmar} cierres)` : ''}. ` : ''}Lo calcula el servidor a las 19 h con los cierres del día${o.fecha ? ' (último cierre: ' + fechaNum(o.fecha) + ')' : ''}. Motor ${esc(o.v || '')}.</p></details></div>`;
  return h;
}
/** El plan del motor en un plazo, como va al diario: stop y objetivo en la moneda del activo, cantidad del tamaño, tesis y los niveles del motor (US$) para seguir la posición. */
function planMotorDe(id, hz) {
  const o0 = verDe(id), a = activoDe(id); if (!o0 || !a) return null;
  const o = verHz(o0, hz || verPlazo(id, o0));
  const pl = o.plan || {}, loc = nivelLocal(o, a), idx = o.modelo === 'indice', r4 = x => x == null ? '' : nc(red4(x)), tz = o.tesis || {};
  return { horizonte: o.horizonte, stop: idx ? '' : r4(loc(pl.stop)), objetivo: idx ? '' : r4(loc(pl.tp1)), cantidad: o.tamano?.cantidad > 0 ? nc(o.tamano.cantidad) : '',
    tesis: `Motor ${o.v}, ${fechaNum(o.fecha)}: ${o.etiqueta}${o.horizontes ? ' a ' + o.horizonte + ' plazo' : ''} (${ptsTxt(o.puntaje)}).` + (tz.aFavor?.length ? ' A favor: ' + tz.aFavor.join('; ') + '.' : '') + (tz.enContra?.length ? ' En contra: ' + tz.enContra.join('; ') + '.' : ''),
    motor: { veredicto: o.etiqueta, puntaje: o.puntaje, motorV: o.v, plan: 'motor', nivelesMotor: idx ? '' : JSON.stringify({ entrada: pl.entrada, stop: pl.stop, tp1: pl.tp1, tp2: pl.tp2 || null, calidad: o.calidadHoy ?? null, moneda: 'US$', fecha: o.fecha, cierre: o.precio }) } };
}
/** Porcentaje sin el signo "+" (para un valor que ya dice "sobre", "menos" o "descuento"). */
const pct1u = x => pct1(x).replace(/^\+/, '');
/** Tasa mensual para comparar cuotas con contado: la que se escribió en el formulario o el último IPC de Config.ipc. */
function tasaCuotas() {
  if (S.tasaCuotas > 0) return { v: S.tasaCuotas, de: 'a mano' };
  const I = cfg().ipc || {}, ks = Object.keys(I).filter(k => /^\d{4}-\d{2}$/.test(k) && Number(I[k]) > 0).sort(), u = ks[ks.length - 1];
  return u ? { v: Number(I[u]) / 100, de: 'IPC de ' + ymNom(u).toLowerCase() } : { v: 0.02, de: 'supuesta' };
}
/** "En 12 cuotas sin interés equivale a un descuento de 9,2%: el contado conviene solo si el descuento es mayor." (nucleo.js) */
function cuotasContado(n) {
  const t = tasaCuotas(), d = NUCLEO.descuentoCuotas(n, t.v);
  return d > 0 ? `<p class="small" style="margin:6px 0 0"><b>Cuotas o contado:</b> en ${n} cuotas sin interés equivale a un descuento de ${pct1u(d)}; el contado conviene solo si el descuento es mayor.
    <span class="mut">Con una tasa de <input id="f-tasa" type="text" inputmode="decimal" value="${esc(numS(t.v * 100, 1).replace(/^\+/, ''))}" data-on="f-tasa" style="width:4.5em;display:inline-block;padding:2px 6px" aria-label="Tasa mensual"> % por mes (${esc(t.de)}).</span></p>` : '';
}
/** Abre el diario con el plan del motor en un plazo: horizonte, stop, objetivo y cantidad en la moneda del activo, y los niveles del motor para seguir la posición. */
function anotarConPlan(id, hz) {
  const P = planMotorDe(id, hz); if (!P) return;
  // La paridad sugerida queda en el diario, para medir después cuánto se pagó sobre ella
  const a = activoDe(id), o0 = verDe(id), X = a && o0 ? ordenDe(id, a, verHz(o0, P.horizonte)) : null;
  if (X) P.motor.paridad = X.limite;
  abrirDiario('', id);
  const f = S.fi;
  Object.assign(f, { horizonte: P.horizonte, estrategia: 'motor', stop: P.stop, objetivo: P.objetivo, cantidad: P.cantidad || f.cantidad, tesis: P.tesis, motor: P.motor });
  f.motorStop = f.stop; f.motorDe = { horizonte: f.horizonte, stop: f.stop, objetivo: f.objetivo, cantidad: f.cantidad, tesis: f.tesis };
  fiRender();
}
/**
 * Si en el formulario se cambió el plazo de un plan del motor, pasa al plan de ese plazo: sus niveles y, de lo que la persona no tocó,
 * el stop, el objetivo, la cantidad y la tesis. Antes se guardaba el plazo nuevo con los niveles del plazo con que se abrió.
 */
function planAlPlazo(f) {
  const D = f?.motorDe; if (!f || f.k !== 'diario' || f.modo !== 'nuevo' || !f.motor || !D || !f.horizonte || f.horizonte === D.horizonte) return false;
  const id = idAct(f.activo); if (!verDe(id)?.horizontes?.[f.horizonte]) return false;
  const P = planMotorDe(id, f.horizonte); if (!P) return false;
  const igual = k => String(f[k] ?? '').trim() === String(D[k] ?? '').trim(), stopIgual = igual('stop');
  for (const k of ['stop', 'objetivo', 'tesis']) if (igual(k)) f[k] = P[k];
  if (igual('cantidad') && P.cantidad) f.cantidad = P.cantidad;
  f.motor = Object.assign({}, P.motor, f.motor.paridad ? { paridad: f.motor.paridad } : {}); if (stopIgual) f.motorStop = P.stop; // con el stop cambiado a mano, se guarda sin los niveles del motor
  f.motorDe = { horizonte: P.horizonte, stop: P.stop, objetivo: P.objetivo, cantidad: P.cantidad || D.cantidad, tesis: P.tesis };
  return true;
}
/** Agrega la alerta del motor en un plazo (cierre diario sobre o debajo de un nivel de la serie del motor). */
function avisarConMotor(id, hz) {
  const o0 = verDe(id); if (!o0) return;
  const o = verHz(o0, hz || verPlazo(id, o0)), r = o?.regla, h = o0.horizontes ? o.horizonte : ''; if (!r) return;
  const v = Number(Number(r.valor).toPrecision(6)), L0 = cfg().reglasInv || [];
  if (L0.some(x => x.activo === id && x.tipo === r.tipo && Math.abs(Number(x.valor) - v) <= 1e-9 * Math.max(1, v))) { toast('Esa alerta ya está'); return; }
  // La del motor de antes en el mismo plazo (o de antes de los tres plazos), con otro nivel, se reemplaza; la de otro plazo queda.
  const L = L0.filter(x => !(x.motor && x.activo === id && x.tipo === r.tipo && (!x.hz || x.hz === h))), cambia = L.length < L0.length;
  const x = { id: 'rg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), activo: id, tipo: r.tipo, valor: v, activa: true, motor: true, nota: (r.nota + ' (' + MOTOR.CORTO[o.estado] + (h ? ' a ' + h + ' plazo' : '') + ', ' + ddmm(o.fecha) + ')').slice(0, 120), creada: hoy() };
  if (h) x.hz = h;
  L.push(x);
  encolar('saveConfig', ['reglasInv', L], { msg: (cambia ? 'Alerta del motor actualizada: ' : 'Alerta guardada: ') + txtRegla(x) });
}
/**
 * Contexto para el motor (Config.motorCtx): el fondo de emergencia en meses y su meta, y la liquidez que queda arriba de la meta, en US$.
 * Lo mide la app (con el balance y las metas) y el servidor lo usa para el tamaño. Se escribe si cambió o una vez por día, sin avisar.
 * La liquidez invertible es disponibilidades − tarjetas a pagar y cuotas del mes que viene − lo apartado para previsibles − la meta
 * del fondo (etapa 6: antes no restaba los previsibles ni las cuotas). Con política, suma "aporte": el balance medido y lo que va al
 * largo plazo, para que el servidor avise una vez que ya se puede repartir.
 */
function motorCtxSync() {
  try {
    if (!S.d?.inv || !S.d.cfg) return;
    const ym = hoy().slice(0, 7), E = (evalMetas(ym, balanceReciente(ym)) || []).find(m => m.tipo === 'emergencia'); if (!E || !(E.esen > 0)) return;
    const mep = mepEn(hoy()); if (!(mep > 0)) return;
    const n = { fondoMeses: Math.round(E.actual / E.esen * 10) / 10, fondoMeta: E.nE, liquidezInvertibleUSD: Math.round(Math.max(0, E.actual - E.objetivo) / mep), actualizado: hoy() };
    // El aporte se mide de nuevo como mucho una vez por minuto (esta función corre en cada dibujo de Inversiones y de Análisis).
    // Con política (motor 2.2.0): el patrimonio financiero del último balance, que el servidor no calcula y el motor usa para los topes
    // por plataforma, y el total del largo plazo que mide la app (el servidor lo calcula igual, con los precios de cada día).
    if (!S.apCtx || S.apCtx.dia !== hoy() || Date.now() - S.apCtx.t > 60000) {
      const b = balanceReciente(ym), Ap = aporteMes(ym, b, evalMetas(ym, b)), Pol = politicaHoy();
      S.apCtx = { dia: hoy(), t: Date.now(), v: Ap ? { balance: Ap.b.ym, montoUSD: Math.round(Ap.monto / Ap.mep), largoUSD: Math.round(Ap.largoUSD) } : null,
        pol: Pol ? Object.assign({ largoPlazoUSD: Math.round(Pol.totalUSD) }, b && b.fin > 0 && b.mep > 0 ? { finUSD: Math.round(b.fin / b.mep), finBalance: b.ym } : {}) : null };
    }
    if (S.apCtx.v) n.aporte = S.apCtx.v;
    if (S.apCtx.pol) Object.assign(n, S.apCtx.pol);
    const v = cfg().motorCtx, apIgual = (x, y) => (!x && !y) || (!!x && !!y && x.balance === y.balance && Math.abs((Number(x.largoUSD) || 0) - y.largoUSD) <= Math.max(20, 0.02 * y.largoUSD));
    const cerca = (x, y) => (x == null && y == null) || (x != null && y != null && Math.abs(Number(x) - y) <= Math.max(50, 0.02 * Math.abs(y)));
    const igual = !!v && v.fondoMeses === n.fondoMeses && v.fondoMeta === n.fondoMeta && Math.abs((Number(v.liquidezInvertibleUSD) || 0) - n.liquidezInvertibleUSD) <= Math.max(50, 0.02 * n.liquidezInvertibleUSD) && apIgual(v.aporte, n.aporte)
      && cerca(v.finUSD, n.finUSD) && cerca(v.largoPlazoUSD, n.largoPlazoUSD) && (v.finBalance || '') === (n.finBalance || '');
    if (igual && v.actualizado && diasEntre(String(v.actualizado).slice(0, 10), hoy()) < 1) return;
    const k = JSON.stringify(n); if (S.motorCtxEnv === k) return;
    S.motorCtxEnv = k; S.d.cfg.motorCtx = n;
    api('saveConfig', 'motorCtx', n).catch(() => { S.motorCtxEnv = ''; });
  } catch (e) { /* sin metas o sin balance: el motor lo marca como faltante */ }
}

/* ───────── Balances de empresas de EE. UU. (Etapa 2b, A3): SEC EDGAR y múltiplos con el precio del día ───────── */
// La SEC rechaza los pedidos desde Apps Script y no deja pedirlos desde el navegador: un proceso semanal de GitHub
// (tools/sec-balances.js) deja un resumen por empresa en docs/fund/TICKER.json, que la app lee como archivo propio.
/** Tickers en la SEC para buscar los balances: la acción en EE. UU. (BRK.B → BRK-B) y, si no está, con guion antes de la última letra. */
const tickersSec = MOTOR.tickersSec;
async function cargarFund(id) {
  S.fund = S.fund || {};
  if (S.fund[id] || cargarFund.en === id) return;
  cargarFund.en = id;
  const T = tickersSec(activoDe(id), id);
  try {
    let F = null;
    for (const tk of T) {
      const r = await fetch('fund/' + encodeURIComponent(tk) + '.json', { cache: 'no-cache' });
      if (r.ok) { F = await r.json(); break; }
      if (r.status !== 404) throw new Error('respuesta ' + r.status);
    }
    S.fund[id] = F || { nota: `No hay balances de ${T[0]}. Puede ser un fondo (como SPY), una empresa que presenta con normas internacionales, o que la acción en EE. UU. tenga otro ticker: revisalo en la ficha del activo.` };
  } catch (e) { S.fund[id] = { nota: 'No se pudieron traer los balances: ' + (e.message || 'sin conexión'), error: true }; }
  cargarFund.en = '';
  if (S.view === 'analisis' && S.an?.id === id) vAnalisis();
}
/** Precio de la acción en EE. UU. en US$: el último cierre del subyacente; si no hay, el del cedear × ratio al MEP. */
function precioSub(id, a, D) {
  const L = D?.sub?.serie; if (L?.length) return { p: L[L.length - 1][1], f: L[L.length - 1][0], de: 'sub' };
  const pr = precioEn(id, hoy()); if (pr && Number(a?.ratio) > 0) return { p: pr[1] * Number(a.ratio) / mepEn(pr[0]), f: pr[0], de: 'cedear' };
  return null;
}
const usdM = x => x == null || !isFinite(x) ? '—' : (x < 0 ? '−' : '') + 'US$ ' + (Math.abs(x) >= 1e9 ? nc((Math.abs(x) / 1e9).toFixed(1)) + ' mil M' : NF.format(Math.round(Math.abs(x) / 1e6)) + ' M');
const veces = x => x == null || !isFinite(x) ? '—' : nc(x.toFixed(1)) + ' ×';
function fundCard(id, a, D) {
  const F = S.fund?.[id];
  let h = `<div class="card" style="margin-top:16px"><h2>Balances de la empresa${F?.nombre ? `<small>${esc(F.nombre)}</small>` : ''}</h2>`;
  if (!F) { cargarFund(id); return h + '<p class="small mut" style="margin-top:0"><span class="spin"></span> Buscando los balances en la SEC…</p></div>'; }
  if (!F.anual?.fin?.length) return h + `<p class="small mut" style="margin-top:0">${esc(F.nota || 'Sin balances.')}</p>${F.error ? `<button class="btn sec full" data-act="fund-reintentar" data-id="${esc(id)}">Reintentar</button>` : ''}</div>`;
  const P = precioSub(id, a, D), M = multiplos(F, P?.p), T = F.ttm || {}, fila = (n, v) => `<tr><td>${n}</td><td class="r num">${v}</td></tr>`;
  h += `<table class="tbl inv">
    ${fila('Precio de la acción', P ? 'US$ ' + fmtP(P.p) + `<div class="small mut">${fechaNum(P.f)} · ${P.de === 'sub' ? 'en EE. UU.' : 'implícito por el cedear al MEP'}</div>` : '—')}
    ${fila('Capitalización', usdM(M.cap))}
    ${fila('Precio / ganancias', M.pe != null ? veces(M.pe) : M.peNeg ? 'ganancias negativas' : '—')}
    ${fila('Precio / ventas', veces(M.ps))}
    ${fila('Precio / valor libro', veces(M.pb))}
    ${fila(M.conDA ? 'Valor empresa / EBITDA' : 'Valor empresa / resultado operativo', veces(M.evEbitda))}
    ${fila('Rendimiento del flujo libre', M.fcfY == null ? '—' : pct1(M.fcfY).replace('+', ''))}
    ${fila('Rendimiento por dividendos', M.divY == null ? '—' : pct1(M.divY).replace('+', ''))}
    ${fila('Margen bruto / operativo / neto', [M.mb, M.mo, M.mn].map(x => x == null ? '—' : pct(x)).join(' / '))}
    ${fila('Rentabilidad sobre el patrimonio', M.roe == null ? '—' : pct(M.roe))}
    ${fila('Deuda neta / EBITDA', M.deudaNeta != null && M.deudaNeta < 0 ? 'caja neta ' + usdM(-M.deudaNeta) : veces(M.dnEbitda))}
    ${fila('Crecimiento anual de las ventas (5 años)', M.cVentas == null ? '—' : pct1(M.cVentas))}
    ${fila('Crecimiento anual de la ganancia neta (5 años)', M.cNeto == null ? '—' : pct1(M.cNeto))}</table>
    <p class="small mut" style="margin:8px 0 0">${T.fin ? (T.soloAnual ? 'Resultados del último ejercicio, al ' : 'Últimos doce meses al ') + fechaNum(T.fin) + '. ' : ''}${F.balance ? 'Balance al ' + fechaNum(F.balance.fecha) + '. ' : ''}${F.acciones ? cant(F.acciones.cantidad) + ' acciones al ' + fechaNum(F.acciones.fecha) + '.' : 'Sin la cantidad de acciones: faltan la capitalización y los múltiplos que dependen de ella.'}</p>
    ${M.capDudosa ? `<p class="small" style="margin:6px 0 0">La cantidad de acciones informada no corresponde a la clase que cotiza (por ejemplo, Berkshire informa por acción clase A): no se calculan la capitalización ni los múltiplos que dependen de ella.</p>` : ''}
    ${F.acciones && (F.acciones.promedio || ['balance', 'Yahoo'].includes(F.accionesFuente)) ? `<p class="small mut" style="margin:6px 0 0">Acciones: ${F.accionesFuente === 'Yahoo' ? 'las del último balance según Yahoo Finance' : F.accionesFuente === 'balance' ? 'las del último balance que las informa' : 'promedio diluido del último período'} (${F.acciones.portadaVieja ? 'en la SEC, el dato de portada es del ' + fechaNum(F.acciones.portadaVieja) : 'la empresa las informa por clase'}${F.acciones.equiv ? '; ' + esc(F.acciones.equiv) : ''}).</p>` : ''}
    ${F.acciones?.vieja ? `<p class="small" style="margin:6px 0 0">La cantidad de acciones es vieja (${fechaNum(F.acciones.fecha)}): la capitalización y los múltiplos que dependen de ella pueden no ser exactos.</p>` : ''}
    ${F.acciones?.split ? `<p class="small mut" style="margin:6px 0 0">Corregidas por el split del ${fechaNum(F.acciones.splitFecha)} (× ${cant(F.acciones.split)}).</p>` : ''}
    ${F.acciones?.clases > 1 ? `<p class="small" style="margin:6px 0 0">La empresa tiene ${F.acciones.clases} clases de acciones: si valen distinto (como Berkshire), la capitalización y los múltiplos que dependen de ella no son exactos.</p>` : ''}`;
  const n = F.anual.fin.length, idx = [...Array(Math.min(6, n)).keys()].map(i => n - 1 - i), A = F.anual;
  const big = Math.max(...A.ventas.filter(x => x != null).map(Math.abs), 0) >= 1e10, u = x => x == null || !isFinite(x) ? '—' : (x < 0 ? '−' : '') + (big ? nc((Math.abs(x) / 1e9).toFixed(1)) : NF.format(Math.round(Math.abs(x) / 1e6)));
  h += `<div style="overflow-x:auto;margin-top:12px"><table class="tbl inv compacta"><tr><th>Cierre</th><th class="r">Ventas</th><th class="r">Margen<br>operat.</th><th class="r">Ganan-<br>cia</th><th class="r">Por<br>acción</th><th class="r">Flujo<br>libre</th></tr>
    ${idx.map(i => { const fcf = A.fco[i] != null ? A.fco[i] - (A.capex[i] || 0) : null; return `<tr><td>${A.fin[i].slice(5, 7)}/${A.fin[i].slice(2, 4)}</td><td class="r num">${u(A.ventas[i])}</td><td class="r num">${A.ventas[i] > 0 && A.operativo[i] != null ? pct(A.operativo[i] / A.ventas[i]) : '—'}</td><td class="r num ${clSigno(A.neto[i])}">${u(A.neto[i])}</td><td class="r num">${A.bpa[i] == null ? '—' : nc(A.bpa[i].toFixed(2))}</td><td class="r num">${u(fcf)}</td></tr>`; }).join('')}</table></div>
    <p class="small mut" style="margin:4px 0 0">Ventas, ganancia y flujo libre en ${big ? 'miles de millones' : 'millones'} de US$; por acción, en US$ (diluida, como se informó: los ejercicios anteriores a un split no se corrigen).</p>
    <details style="margin-top:10px"><summary class="small" style="cursor:pointer">Qué significa cada número</summary><p class="small mut">
    <b>Precio / ganancias:</b> cuántos años de la ganancia de los últimos doce meses paga el precio (capitalización dividida por la ganancia neta: la ganancia por acción informada no se corrige por los splits).<br>
    <b>Valor empresa:</b> capitalización más deuda financiera menos caja e inversiones de corto plazo. <b>EBITDA:</b> resultado operativo más amortizaciones.<br>
    <b>Flujo libre:</b> flujo de las operaciones menos inversiones en bienes de uso. Su rendimiento es el flujo libre sobre la capitalización.<br>
    <b>Deuda financiera:</b> la que informa la empresa como deuda y papeles de corto plazo; puede no incluir arrendamientos.<br>
    Los múltiplos dependen del sector: conviene compararlos con empresas parecidas y con la historia de la misma empresa.</p></details>
    <p class="small mut" style="margin:8px 0 0">Fuente: informes 10-K y 10-Q presentados ante la SEC (EE. UU.)${F.actualizado ? `, revisados el ${fechaNum(F.actualizado)}; se actualizan los lunes` : ''}. La app calcula y describe; no dice si está caro o barato.</p>`;
  return h + '</div>';
}

/* ───────── Vista: Ajustes ───────── */
const TAREAS_IA = [['carga', 'Carga rápida (voz o texto)'], ['resumenes', 'Lectura de resúmenes'], ['analisis', 'Análisis del mes'], ['inversiones', 'Diagnóstico de inversiones']];
const MODELOS_IA = [['claude-haiku-5-5', 'Haiku 5.5'], ['claude-sonnet-5-5', 'Sonnet 5.5'], ['claude-opus-5-5', 'Opus 5.5']];
const ESFUERZOS_IA = [['low', 'Bajo'], ['medium', 'Medio'], ['high', 'Alto']];
function finDeMesCard() {
  const ms = mesSig();
  return `<div class="card"><h2>Fin de mes</h2><p class="small mut" style="margin-top:0">Los sueldos y los débitos de estos comercios que se cobran a fin de mes cuentan para el mes siguiente: al importar un resumen o un extracto pasan solos al día 1.</p>
    <label class="f" for="fm-desde">Desde el día</label><input id="fm-desde" type="number" min="15" max="31" value="${esc(ms.desde)}" style="max-width:120px">
    <label class="f" for="fm-com">Comercios (separados por coma)</label><input id="fm-com" type="text" value="${esc(ms.comercios.join(', '))}">
    <button class="btn full" style="margin-top:12px" data-act="fm-guardar">Guardar</button></div>`;
}
function iaCard() {
  const md = cfg().modelos || {};
  const sel = (lista, v, attr, t) => `<select ${attr}="${t}" aria-label="${attr === 'data-ia-m' ? 'Modelo' : 'Esfuerzo'}">${lista.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  return `<div class="card"><h2>Claude</h2><p class="small mut" style="margin-top:0">Qué modelo usa cada tarea. Opus es el más preciso; tarda y cuesta un poco más. Haiku es el más rápido y barato. Más esfuerzo: piensa más antes de contestar.</p>
    ${TAREAS_IA.map(([t, n]) => `<label class="f">${n}</label><div class="row">${sel(MODELOS_IA, md[t]?.modelo, 'data-ia-m', t)}${sel(ESFUERZOS_IA, md[t]?.esfuerzo, 'data-ia-e', t)}</div>`).join('')}
    <button class="btn full" style="margin-top:12px" data-act="ia-guardar">Guardar</button></div>`;
}
/** Editor del presupuesto del año que se está mirando. */
function edPres() {
  const a = S.ym.slice(0, 4);
  if (!S.edPres || S.edPres.anio !== a) {
    const P = (cfg().presupuestos || {})[a];
    S.edPres = P ? { anio: a, propio: true, desde: P.desde || a + '-01', topes: Object.assign({}, P.topes), fondos: (P.fondos || []).map(f => Object.assign({}, f)) }
      : { anio: a, propio: false, topes: Object.fromEntries(cfg().gastos.map(c => [c.n, c.presu || 0])), fondos: [] };
  }
  return S.edPres;
}
function leerPres() {
  const E = S.edPres; if (!E) return;
  $$('[data-presu]').forEach(i => { E.topes[i.dataset.presu] = parseMonto(i.value); });
  $$('[data-fd]').forEach(el => { const f = E.fondos[Number(el.dataset.fd)]; if (f) f[el.dataset.k] = el.dataset.k === 'anual' ? parseMonto(el.value) : el.value; });
}
function presuCard() {
  const E = edPres(), cats = cfg().gastos.filter(g => g.grupo !== 'otro');
  const totT = cats.filter(c => c.grupo !== 'ahorro').reduce((a, c) => a + (Number(E.topes[c.n]) || 0), 0), totF = E.fondos.reduce((a, f) => a + (Number(f.anual) || 0), 0);
  const comp = comparables(S.ym, 6), ingP = promedio(y => tot(y).ing, comp);
  let h = `<div class="card"><h2>Presupuesto ${E.anio}<small>${E.propio ? 'desde ' + esc(ymNom(E.desde)) : 'topes de siempre'}</small></h2>
    <div class="grp" style="margin-top:8px">Topes por mes</div>${E.propio ? '<p class="small mut" style="margin:0">Gastos fijos y variables. Lo que va a un fondo anual no cuenta acá.</p>' : ''}
    ${cats.map(g => `<div class="pn"><b>${esc(g.n)}</b><input type="text" inputmode="decimal" data-presu="${esc(g.n)}" value="${esc(montoTxt(E.topes[g.n]))}" placeholder="0"></div>`).join('')}`;
  if (E.propio) {
    h += `<div class="grp">Fondos anuales</div><p class="small mut" style="margin:0">Se aparta 1/12 por mes. Lo gastado en la categoría (o subcategoría) del fondo se mide contra el fondo del año, no contra el tope del mes. "Palabras" es opcional: separa, por ejemplo, la patente del seguro en la misma subcategoría.</p>`;
    E.fondos.forEach((f, i) => {
      const c = catG(f.categoria);
      h += `<div class="fondo"><input type="text" data-fd="${i}" data-k="n" value="${esc(f.n)}" placeholder="Nombre" aria-label="Nombre del fondo">
        <input type="text" inputmode="decimal" data-fd="${i}" data-k="anual" value="${esc(montoTxt(f.anual))}" placeholder="Por año" aria-label="Monto por año">
        <select data-fd="${i}" data-k="categoria" data-on="fd-cat" aria-label="Categoría">${cfg().gastos.map(g => `<option ${g.n === f.categoria ? 'selected' : ''}>${esc(g.n)}</option>`).join('')}</select>
        <select data-fd="${i}" data-k="subcategoria" aria-label="Subcategoría"><option value="">Toda la categoría</option>${(c?.subs || []).map(t => `<option ${t === f.subcategoria ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
        <input type="text" data-fd="${i}" data-k="clave" value="${esc(f.clave || '')}" placeholder="Palabras (opcional)" aria-label="Palabras en la nota">
        <button class="btn sec" data-act="fd-del" data-i="${i}" aria-label="Quitar fondo">Quitar</button>
        <div class="small mut">${f.anual ? ars(f.anual / 12) + ' por mes' : ''}</div></div>`;
    });
    h += `<button class="btn sec full" style="margin-top:10px" data-act="fd-add">Agregar fondo</button>`;
  }
  const totM = totT + totF / 12;
  h += `<div class="sum"><span>Total por mes</span><span class="num">${ars(totM)}</span></div>
    <p class="small mut" style="margin:0">${E.propio ? 'Topes ' + ars(totT) + ' + fondos ' + ars(totF / 12) + ' por mes (' + ars(totF) + ' al año). ' : ''}${ingP ? 'Ingreso promedio de los últimos meses cerrados: ' + ars(ingP) + ' → ahorro planificado ' + ars(ingP - totM) + ' (' + pct((ingP - totM) / ingP) + ').' : ''}</p>
    <button class="btn full" style="margin-top:12px" data-act="presu-guardar">Guardar presupuesto</button>
    ${E.propio ? '' : `<button class="btn sec full" style="margin-top:8px" data-act="presu-crear">Crear presupuesto ${esc(E.anio)} con fondos anuales</button>`}</div>`;
  return h;
}
function vAjustes() {
  const c = cfg(), tc = S.d.tc;
  const A = [];
  A.push(['celular', `<div class="card"><h2>Este celular</h2><label class="f">¿Quién usa este celular?</label><div class="chips">${c.personas.map(p => `<button class="chip ${S.conf?.persona === p ? 'on' : ''}" data-act="soy" data-v="${esc(p)}">${esc(p)}</button>`).join('')}</div>
    <p class="small mut">Se usa como “quién” por defecto al cargar.</p>
    <div class="chk"><input type="checkbox" id="aj-ocul" data-on="ocultar-siempre" ${store.get('ocultarSiempre', false) ? 'checked' : ''}><label for="aj-ocul">Abrir siempre con los importes ocultos<span class="hint">Se ven tocando el ojo de arriba; la próxima vez que abras la app, vuelven a estar ocultos.</span></label></div><button class="btn sec" data-act="setup">Cambiar conexión</button>
    ${S.d.dbUrl ? ` <a class="btn sec" href="${esc(S.d.dbUrl)}" target="_blank" rel="noopener" style="text-decoration:none">Abrir la base de datos</a>` : ''}</div>`]);
  A.push(['avisos', pushCard()]);
  A.push(['dolar', `<div class="card"><h2>Dólar</h2>${tc ? `<table class="tbl">${[['MEP', tc.mep], ['Oficial', tc.oficial], ['Tarjeta', tc.tarjeta], ['Blue', tc.blue], ['CCL', tc.ccl]].map(([n, v]) => `<tr><td>${n}</td><td class="r num">${ars(v)}</td></tr>`).join('')}</table><p class="small mut">Fuente: ${esc(tc.fuente)} · se actualiza solo. Cada mes guarda el MEP de su último día.</p>` : '<p class="mut">Sin cotización disponible ahora.</p>'}</div>
`]);
  A.push(['presu', presuCard()]);
  A.push(['fijos', `<div class="card"><h2>Ingresos y gastos fijos</h2><p class="small mut" style="margin-top:0">Aparecen cada mes para confirmar con un toque. Los que se pagan con tarjeta conviene dejarlos al resumen.</p>
    ${S.d.fijos.map((f, i) => `<div class="pn" style="grid-template-columns:minmax(0,1fr) 120px 44px"><div><input type="text" data-fijo="${i}" data-k="desc" value="${esc(f.desc)}"><div class="d mut">${esc(f.tipo)} · ${esc(f.categoria)} · día <input type="number" min="1" max="31" data-fijo="${i}" data-k="dia" value="${f.dia}" style="width:64px;min-height:32px;padding:2px 6px;display:inline-block"></div></div>
      <input type="text" inputmode="decimal" data-fijo="${i}" data-k="monto" value="${esc(montoTxt(f.monto))}"><button class="ibtn" data-act="fijo-del" data-i="${i}" aria-label="Quitar">✕</button></div>`).join('')}
    <div class="row" style="margin-top:12px"><button class="btn" data-act="fijos-guardar">Guardar fijos</button><button class="btn sec" data-act="fijo-nuevo">Agregar desde un formulario</button></div></div>
`]);
  A.push(['venc', vencCard()]);
  if (S.d.inv) A.push(['politica', esPC() ? politicaAjCard() : plegarCard(politicaAjCard(), 'aj-pol', !!S.polEd)]);
  A.push(['medios', mediosCard()]); A.push(['avmail', avisosMailCard()]); A.push(['finmes', finDeMesCard()]); A.push(['claude', iaCard()]);
  A.push(['etiquetas', `<div class="card"><h2>Etiquetas “para”</h2>
    <label class="f" for="aj-et">Separadas por coma</label><input type="text" id="aj-et" value="${esc(c.etiquetas.join(', '))}">
    <button class="btn full" style="margin-top:12px" data-act="etiquetas-guardar">Guardar etiquetas</button></div>
`]);
  A.push(['cats', catsCard()]);
  A.push(['reglas', `<div class="card"><h2>Reglas aprendidas<small>${Object.keys(c.reglas || {}).length}</small></h2><div class="chips">${Object.entries(c.reglas || {}).map(([k, v]) => `<button class="chip" data-act="regla-del" data-k="${esc(k)}" title="Tocar para borrar">${esc(k)} → ${esc(v[1] || v[0])} ✕</button>`).join('')}</div></div>
`]);
  A.push(['respaldo', respaldoCard()]);
  const H = Object.fromEntries(A);
  if (esPC()) { $('#v-ajustes').innerHTML = ajustesPC(H); return; }
  const col = ks => ks.map(k => H[k]).join(' ');
  const h = `<div class="grid2"><div>${col(['celular', 'avisos', 'dolar', 'presu'])}</div><div>${col(['fijos', 'venc', 'politica', 'medios', 'avmail', 'finmes', 'claude', 'etiquetas', 'cats', 'reglas', 'respaldo'].filter(k => H[k]))}</div></div>`;
  $('#v-ajustes').innerHTML = h;
}
/* ───────── Ajustes: avisos de consumo por mail (etapa 12, Config.avisosMail) ───────── */
const fechaHora = iso => { const d = new Date(iso); return isNaN(d) ? '' : fechaNum(d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
/** El último error de la lectura, en palabras y con los pasos. */
function avisosMailError(e) {
  if (!e) return '';
  if (e.tipo === 'permiso') return `<div class="alert"><div><b>Falta autorizar la lectura del mail.</b> En la computadora, con la cuenta de la familia: abrí el proyecto del servidor en script.google.com, elegí arriba la función <b>autorizarGmail</b> y tocá <b>Ejecutar</b>. Google pide el permiso para ver los mails (solo lectura). Como la app es de ustedes y no pasó por la verificación de Google, avisa que no está verificada: <b>Configuración avanzada</b> → <b>Ir a … (no seguro)</b> → <b>Permitir</b>. Después tocá “Leer ahora”.</div></div>`;
  if (e.tipo === 'api') return `<div class="alert"><div><b>La API de Gmail no está activada en el proyecto del servidor.</b> En script.google.com, en el proyecto: <b>Servicios</b> (+) → <b>Gmail API</b> → <b>Agregar</b>. Después tocá “Leer ahora”.</div></div>`;
  return `<div class="alert info"><div><b>${e.parcial ? 'Gmail no respondió a todo en la última pasada.' : 'Gmail no respondió' + (e.http ? ' (error ' + e.http + ')' : '') + '.'}</b> Se vuelve a pedir en la próxima pasada, desde la última lectura completa: no se pierde ningún aviso.</div></div>`;
}
function avisosMailCard() {
  const A = cfg().avisosMail || {}, on = !!A.on, ym = hoy().slice(0, 7), n = (A.cargados || {})[ym] || 0;
  const tj = cfg().tarjetas.filter(t => /(^|\D)\d{4}(\D|$)/.test(t)), sinTj = Object.keys(A.sinTarjeta || {});
  const fila = (k, v) => `<tr><td>${k}</td><td class="r">${v}</td></tr>`;
  return `<div class="card"><h2>Avisos de consumo por mail</h2>
    <p class="small mut" style="margin-top:0">Cada hora el servidor lee en el Gmail de la familia los avisos de consumo del banco (solo ese remitente, con permiso de solo lectura) y carga cada compra como provisoria: cuenta en el mes desde ese momento y la confirma el resumen. No mueve, no etiqueta ni marca ningún mail.</p>
    <div class="chk"><input type="checkbox" id="aj-avm" data-on="avmail-on" ${on ? 'checked' : ''}><label for="aj-avm">Leer los avisos de consumo<span class="hint">${on ? 'Prendido.' : 'Apagado. Prendelo después de autorizar la lectura del mail en el servidor.'}</span></label></div>
    <table class="tbl">${fila('Última lectura', A.ultima ? esc(fechaHora(A.ultima)) : '—')}${A.ultimaOk && A.ultimaOk !== A.ultima ? fila('Última lectura completa', esc(fechaHora(A.ultimaOk))) : ''}
      ${fila('Compras cargadas en ' + esc(ymNom(ym).toLowerCase()), String(n))}
      ${fila('Tarjetas que reconoce', tj.length ? tj.map(esc).join('<br>') : '<span class="mut">ninguna</span>')}</table>
    <p class="small mut">La tarjeta del aviso se reconoce por sus cuatro últimos números, que tienen que estar en su nombre (Medios de pago y tarjetas).${sinTj.length ? ' <b>Llegaron avisos de tarjetas que no están: terminadas en ' + sinTj.map(esc).join(', ') + '.</b>' : ''}${A.ignorados ? ' ' + (A.ignorados === 1 ? 'Un mail' : A.ignorados + ' mails') + ' del mismo remitente no ' + (A.ignorados === 1 ? 'era un aviso' : 'eran avisos') + ' de consumo.' : ''}</p>
    ${avisosMailError(A.error)}
    ${on ? '<button class="btn sec" data-act="avmail-leer">Leer ahora</button>' : ''}</div>`;
}
/* ───────── Ajustes: política de inversión (Config.politica) ───────── */
const pcIn = x => x == null || !isFinite(x) ? '' : String(Math.round(x * 1000) / 10).replace('.', ',');
const POL_SOBRE_NOM = [['diluir', 'No comprar más; si en seis meses sigue arriba, vender el exceso'], ['nada', 'No comprar más y no vender'], ['vender', 'Vender el exceso hasta el objetivo']];
const POL_CUSTODIA_NOM = [['broker', 'Broker'], ['exchange', 'Exchange'], ['presta', 'Presta los fondos']];
const POL_TOPES = [['accion', 'Una acción'], ['broker', 'Broker'], ['exchange', 'Cada exchange'], ['exchanges', 'Todos los exchanges'], ['presta', 'Plataforma que presta'], ['stable', 'Stablecoins']];
const custodiaDe = (P, c) => P.custodia[c.id] || (c.modo === 'saldos' ? 'exchange' : 'broker');
/** Formas de entrar al mercado con la plata del lote: [clave, nombre, parte al cobrar, cuotas]. */
const LOTE_ENTRADAS = [['una', 'De una vez', 1, 0], ['t6', 'Un tercio y seis cuotas', 1 / 3, 6], ['c6', 'Seis cuotas', 0, 6], ['c12', 'Doce cuotas', 0, 12]];
const loteEntrada = L => (LOTE_ENTRADAS.find(x => x[3] === L.cuotas && (!x[3] || Math.abs(x[2] - L.ahora) < 0.005)) || ['otro'])[0];
/** La política que se edita: el borrador (después de "Volver a lo recomendado"), la guardada o la recomendada. */
const politicaEd = () => S.polEd || politicaCfgDe(S.d) || politicaCon(null);
function politicaAjCard() {
  const guardada = politicaCfgDe(S.d), P = politicaEd(), nE = metasCfg().emergenciaMeses || 6, T = P.topes, tv = { accion: T.accion, broker: T.plataforma.broker, exchange: T.plataforma.exchange, exchanges: T.exchanges, presta: T.plataforma.presta, stable: T.stable };
  const porClase = {}; for (const k in P.mapa) (porClase[P.mapa[k]] || (porClase[P.mapa[k]] = [])).push(k);
  const mapaTxt = Object.keys(porClase).map(cl => yLista(porClase[cl].sort()) + ' como ' + (P.clases.find(c => c.id === cl)?.n || cl).toLowerCase()).join('; ');
  const cuentas = INV().cuentas.slice().sort((x, y) => (x.orden || 0) - (y.orden || 0));
  return `<div class="card"><h2>Política de inversión<small>${S.polEd ? 'lo recomendado, sin guardar' : guardada ? 'guardada' : 'todavía sin guardar'}</small></h2>
    <p class="small mut" style="margin-top:0">Cuánto del largo plazo va a cada clase. El largo plazo son las cuentas de inversión menos lo asignado a emergencia y a gastos previsibles (Inversiones, Metas). ${guardada ? '' : 'Estos son los valores recomendados: al guardar, Inversiones muestra cada clase contra su banda y las alertas dicen qué hacer. '}El motor sigue diciendo qué comprar y cuándo.</p>
    <table class="tbl inv pol-aj"><tr><th>Clase</th><th class="r">Objetivo %</th><th class="r">Mínimo %</th><th class="r">Máximo %</th></tr>
    ${P.clases.map(c => `<tr><td>${esc(c.n)}</td>${[['obj', 'objetivo'], ['min', 'mínimo'], ['max', 'máximo']].map(([k, n]) => `<td class="r"><input type="text" inputmode="decimal" id="pol-${c.id}-${k}" value="${esc(pcIn(c[k]))}" aria-label="${esc(c.n + ', ' + n)}"></td>`).join('')}</tr>`).join('')}</table>
    <p class="small mut">Los objetivos tienen que sumar 100.${mapaTxt ? ' Para medir el peso cuentan ' + esc(mapaTxt) + '.' : ''}</p>
    <label class="f" for="pol-sobre">Si una clase pasa su máximo</label><select id="pol-sobre">${POL_SOBRE_NOM.map(([k, n]) => `<option value="${k}" ${P.sobre === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <h3 style="margin:16px 0 4px">Topes</h3><p class="small mut" style="margin:0">El de una acción es sobre el largo plazo; los demás, sobre el patrimonio financiero.</p><div class="pol-g">${POL_TOPES.map(([k, n]) => `<div><label class="f" for="pol-t-${k}">${n} (%)</label><input type="text" inputmode="decimal" id="pol-t-${k}" value="${esc(pcIn(tv[k]))}"></div>`).join('')}</div>
    ${cuentas.length ? `<h3 style="margin:16px 0 4px">Custodia de cada cuenta</h3><p class="small mut" style="margin:0">En un broker con custodia en Caja de Valores los títulos están a tu nombre; en un exchange el saldo es una deuda del exchange, y más si presta los fondos.</p><div class="pol-g">${cuentas.map((c, i) => `<div><label class="f" for="pol-cu-${i}">${esc(c.nombre)}</label><select id="pol-cu-${i}" data-polc="${esc(c.id)}">${POL_CUSTODIA_NOM.map(([k, n]) => `<option value="${k}" ${custodiaDe(P, c) === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`).join('')}</div>` : ''}
    <h3 style="margin:16px 0 4px">Fondo de emergencia</h3><div class="row">${[['pesosMeses', 'Meses en pesos con tasa'], ['pesosMin', 'Mínimo'], ['pesosMax', 'Máximo']].map(([k, n]) => `<div><label class="f" for="pol-e-${k}">${n}</label><input type="text" inputmode="decimal" id="pol-e-${k}" value="${esc(String(P.emergencia[k]).replace('.', ','))}"></div>`).join('')}</div>
    <p class="small mut">La meta es de ${nE} meses de gastos esenciales (se cambia en Inversiones, Metas): lo que no va en pesos va en dólares.</p>
    <h3 style="margin:16px 0 4px">Aporte del mes</h3><p class="small mut" style="margin:0">La plata nueva va primero a gastos previsibles y al fondo de emergencia, y el resto al largo plazo.</p>
    <div class="pol-g">${[['bajo', 'Todo al fondo con menos de (meses)', P.cascada.bajo], ['mitad', 'Hasta la meta, al fondo (%)', P.cascada.mitad * 100], ['minimoUSD', 'Mínimo de una compra (US$)', P.cascada.minimoUSD], ['brechaMax', 'Los cedears esperan con la brecha sobre (%)', P.cascada.brechaMax * 100]]
      .map(([k, n, v]) => `<div><label class="f" for="pol-k-${k}">${n}</label><input type="text" inputmode="decimal" id="pol-k-${k}" value="${esc(String(Math.round(v * 10) / 10).replace('.', ','))}"></div>`).join('')}</div>
    <h3 style="margin:16px 0 4px">Venta del lote</h3><div class="pol-g"><div><label class="f" for="pol-l-prim">Completa primero el fondo y los previsibles</label><select id="pol-l-prim">${optsDe([['si', 'Sí'], ['no', 'No, todo al largo plazo']], P.lote.emergenciaPrimero ? 'si' : 'no')}</select></div>
      <div><label class="f" for="pol-l-ent">Cómo entra el resto</label><select id="pol-l-ent">${optsDe(LOTE_ENTRADAS.map(x => [x[0], x[1]]).concat(loteEntrada(P.lote) === 'otro' ? [['otro', Math.round(P.lote.ahora * 100) + '% al cobrar y ' + P.lote.cuotas + ' cuotas']] : []), loteEntrada(P.lote))}</select></div>
      <div><label class="f" for="pol-l-cobro">Fecha de cobro (cuando se venda)</label><input type="date" id="pol-l-cobro" value="${esc(P.lote.cobro || '')}"></div></div>
    <p class="small mut">Con la fecha de cobro y un plan en cuotas, el celular avisa el día de cada cuota.</p>
    <div class="row" style="margin-top:12px"><button class="btn" data-act="pol-guardar">Guardar política</button><button class="btn sec" data-act="pol-def">Volver a lo recomendado</button></div></div>`;
}
/** Lo que hay en el formulario de Ajustes, sin corregir (lo valida politicaError). */
function politicaLeer() {
  const P = JSON.parse(JSON.stringify(politicaEd())), n = id => { const el = $('#' + id), t = el ? String(el.value).trim() : ''; return t === '' ? NaN : parseMonto(t); };
  P.clases.forEach(c => ['obj', 'min', 'max'].forEach(k => { c[k] = n(`pol-${c.id}-${k}`) / 100; }));
  const t = k => n('pol-t-' + k) / 100;
  P.topes = { accion: t('accion'), exchanges: t('exchanges'), stable: t('stable'), plataforma: { broker: t('broker'), exchange: t('exchange'), presta: t('presta') } };
  ['pesosMeses', 'pesosMin', 'pesosMax'].forEach(k => { P.emergencia[k] = n('pol-e-' + k); });
  P.sobre = $('#pol-sobre')?.value || P.sobre;
  if ($('#pol-k-bajo')) P.cascada = { bajo: n('pol-k-bajo'), mitad: n('pol-k-mitad') / 100, minimoUSD: n('pol-k-minimoUSD'), brechaMax: n('pol-k-brechaMax') / 100 };
  const ent = LOTE_ENTRADAS.find(x => x[0] === $('#pol-l-ent')?.value);
  if ($('#pol-l-prim')) P.lote = Object.assign({}, P.lote, { emergenciaPrimero: $('#pol-l-prim').value !== 'no', cobro: $('#pol-l-cobro')?.value || '' }, ent ? { ahora: ent[2], cuotas: ent[3] } : {});
  P.custodia = {}; for (const el of $$('[data-polc]')) P.custodia[el.dataset.polc] = el.value;
  return P;
}
/** Guarda la política si está bien armada (objetivos que suman 100, bandas y topes); si no, dice por qué y no guarda. */
function politicaGuardar(P) {
  const e = politicaError(P); if (e) { toast(e); return false; }
  const prev = cfg().politica;
  S.polEd = null;
  encolar('saveConfig', ['politica', Object.assign({}, P, { desde: (prev && prev.desde) || hoy().slice(0, 7) })], { msg: 'Política guardada' });
  return true;
}
/* Ajustes en la computadora: un índice al costado y una sección a la vez (como los ajustes de Stripe o Linear). */
const AJ_INDICE = [['General', [['celular', 'Este celular'], ['avisos', 'Notificaciones'], ['dolar', 'Dólar']]],
  ['Plata del mes', [['presu', 'Presupuesto'], ['fijos', 'Ingresos y gastos fijos'], ['venc', 'Vencimientos'], ['finmes', 'Fin de mes']]],
  ['Inversiones', [['politica', 'Política de inversión']]],
  ['Cómo se carga', [['medios', 'Medios de pago y tarjetas'], ['avmail', 'Avisos de consumo por mail'], ['cats', 'Categorías'], ['etiquetas', 'Etiquetas “para”'], ['reglas', 'Reglas aprendidas']]],
  ['Claude y datos', [['claude', 'Modelos de Claude'], ['respaldo', 'Respaldo y exportación']]]];
function ajustesPC(H) {
  const ks = AJ_INDICE.flatMap(g => g[1].map(x => x[0])).filter(k => H[k]);
  const k = ks.includes(S.ajSec) ? S.ajSec : ks[0];
  const nav = AJ_INDICE.map(([g, L]) => `<div class="aj-g">${g}</div>${L.filter(x => H[x[0]]).map(([id, n]) => `<button class="${id === k ? 'on' : ''}" data-act="aj-sec" data-v="${id}"${id === k ? ' aria-current="page"' : ''}>${n}</button>`).join('')}`).join('');
  return `<div class="aj-pc"><nav class="aj-nav card" aria-label="Secciones de Ajustes">${nav}</nav><div class="aj-c">${H[k]}</div></div>`;
}

/* ───────── Notificaciones (Firebase Cloud Messaging) ───────── */
const FB_VER = '13.4.0';
const AVISOS_PUSH = [['alertas', 'Alertas de tus reglas', 'Cuando una regla empieza a cumplirse. Se revisan a las 19 h, con los precios del cierre.'], ['bonos', 'Pagos de bonos de la cartera', 'Hasta 5 días antes de cada pago de renta o amortización.'],
  ['diario', 'Revisión de una posición del diario', 'El día que pusiste para revisarla, a las 19 h.'], ['cierre', 'Mes sin cerrar', 'Los días 5, 10 y 15, si el mes anterior sigue abierto.'], ['quincena', 'Revisión de mitad de mes', 'Cuando el otro celular la genera.'],
  ['fijos', 'Fijos sin confirmar', 'Dos días después de su fecha, si todavía no están en el mes.'], ['tarjetas', 'Resúmenes de tus tarjetas', 'Tres días antes del vencimiento y el mismo día; también cuando el resumen siguiente ya debería haber llegado y no se cargó, y si pasan dos resúmenes sin la devolución de una percepción.'],
  ['vencimientos', 'Vencimientos', 'Los que cargan en Ajustes (expensas, patente, seguros): unos días antes y el mismo día, salvo que ya estén pagados.'],
  ['veredictos', 'Cambios de veredicto', 'Cuando el motor cambia el veredicto de un activo de la cartera o de la lista en alguno de los tres plazos (a las 19 h, con los cierres; con una posición en el diario, solo en su plazo). Las salidas de una zona de entrada no avisan.'],
  ['ratios', 'Cambios de ratio de un cedear de la cartera', 'Cuando la lista de los lunes dice que cambió el ratio de un cedear que tienen y falta cargar el cambio en Inversiones.'],
  ['politica', 'Política de inversión', 'Cuando el balance del mes deja plata para invertir y todavía no se anotó el aporte en Inversiones, cuando una clase cierra el día fuera de su banda y el día de cada cuota de la venta del lote. Una vez cada uno, sin montos.']];
/** Avisos que existían cuando el celular activó las notificaciones (los de la versión 1.23.0, si no lo guardó). */
const AVISOS_N1 = ['alertas', 'bonos', 'diario', 'cierre', 'quincena'];
/** Los tipos de aviso nuevos quedan elegidos en los celulares que ya tenían notificaciones (se pueden apagar en Ajustes). null si no hay nuevos. */
const avisosConNuevos = P => { const n = AVISOS_PUSH.map(x => x[0]).filter(k => !(P.conocidos || AVISOS_N1).includes(k)); return n.length ? (P.avisos || []).concat(n) : null; };
const pushSoportado = () => 'serviceWorker' in navigator && typeof window.PushManager !== 'undefined' && typeof window.Notification !== 'undefined';
const pushSel = () => S.pushSel || store.get('push', null)?.avisos || AVISOS_PUSH.map(x => x[0]);
function pushCard() {
  const P = store.get('push', null), perm = pushSoportado() ? Notification.permission : 'no';
  let h = `<div class="card"><h2>Notificaciones${P ? '<small>activas en este celular</small>' : ''}</h2>`;
  if (perm === 'no') return h + '<p class="small mut" style="margin-top:0">Este navegador no permite notificaciones. En Android funcionan con la app instalada desde Chrome.</p></div>';
  if (perm === 'denied') h += '<p class="small" style="margin-top:0">Las notificaciones de esta app están bloqueadas. Habilitalas en los ajustes de Android (Apps → Finanzas o Chrome → Notificaciones) y volvé a esta pantalla.</p>';
  const sel = pushSel();
  h += '<p class="small mut" style="margin-top:0">Cada celular elige sus avisos. Dicen lo justo: el detalle queda en la app.</p>' +
    AVISOS_PUSH.map(([k, n, d]) => `<div class="chk"><input type="checkbox" id="pu-${k}" data-on="push-av" data-k="${k}" ${sel.includes(k) ? 'checked' : ''}><label for="pu-${k}">${esc(n)}<span class="hint">${esc(d)}</span></label></div>`).join('');
  h += P ? '<div class="row" style="margin-top:12px"><button class="btn" data-act="push-guardar">Guardar avisos</button><button class="btn sec" data-act="push-probar">Mandar una de prueba</button><button class="btn sec" data-act="push-quitar">Desactivar</button></div>'
    : `<button class="btn full" style="margin-top:12px" data-act="push-activar" ${perm === 'denied' ? 'disabled' : ''}>Activar en este celular</button>`;
  return h + '</div>';
}
/** La librería de Firebase (copia propia en docs/vendor) se carga solo al activar o renovar las notificaciones. */
async function fcm() {
  if (fcm.x) return fcm.x;
  const C = await api('pushConfig');
  const A = await import(`./vendor/firebase-${FB_VER}/firebase-app.js`), M = await import(`./vendor/firebase-${FB_VER}/firebase-messaging.js`);
  if (!(await M.isSupported())) throw new Error('este navegador no permite notificaciones');
  const app = A.getApps()[0] || A.initializeApp(C.config);
  return (fcm.x = { M, msg: M.getMessaging(app), vapid: C.vapid });
}
async function tokenPush() { const F = await fcm(), reg = await navigator.serviceWorker.ready; return F.M.getToken(F.msg, { vapidKey: F.vapid, serviceWorkerRegistration: reg }); }
const nombreDisp = () => { const u = navigator.userAgent || ''; return (/Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iPhone' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : 'Otro') + (window.matchMedia?.('(display-mode: standalone)').matches ? ' · app instalada' : ' · navegador'); };
async function guardarPush(tk, avisos) {
  const P = store.get('push', null), r = await api('savePush', { token: tk, anterior: P?.token || '', avisos, dispositivo: nombreDisp() });
  store.set('push', { token: tk, avisos: r.avisos, conocidos: AVISOS_PUSH.map(x => x[0]), fecha: hoy() }); S.pushSel = null;
}
async function activarPush(avisos) {
  if (!S.conf?.url) throw new Error('falta conectar la app');
  if (await Notification.requestPermission() !== 'granted') throw new Error('no se dio permiso para las notificaciones');
  await guardarPush(await tokenPush(), avisos);
}
/** Una vez por semana: Firebase puede cambiar el token y el servidor tiene que saberlo. Si quitaron el permiso, se da de baja. */
async function refrescarPush() {
  const P = store.get('push', null); if (!P || !pushSoportado() || !S.conf?.url || window.FF_MOCK) return;
  if (Notification.permission !== 'granted') { store.set('push', null); api('quitarPush', P.token).catch(() => {}); return; }
  const av = avisosConNuevos(P);
  if (av) { try { await guardarPush(P.token, av); } catch (e) { /* se intenta la próxima vez */ } return; }
  if (diasEntre(P.fecha || '2000-01-01', hoy()) < 7) return;
  try { await guardarPush(await tokenPush(), P.avisos); } catch (e) { /* se intenta la próxima vez */ }
}
/* Vista que pide una notificación (#analisis, #mes…), al abrir la app o con la app ya abierta. */
const VISTAS = ['mes', 'movs', 'importar', 'anio', 'patrimonio', 'inversiones', 'analisis', 'ajustes'];
const irHash = h => { const v = String(h || '').replace(/^[^#]*#?/, ''); if (!VISTAS.includes(v)) return false; S.view = v; return true; };

function respaldoCard() {
  const rs = cfg().respaldos || [], u = rs[rs.length - 1];
  return `<div class="card"><h2>Respaldo y exportación</h2>
    <p class="small mut" style="margin-top:0">${u ? `Copia automática de la base todos los domingos, en la carpeta “Finanzas Familia — respaldos” de Drive. Última: ${esc(u.fecha)} · <a href="https://docs.google.com/spreadsheets/d/${esc(u.id)}" target="_blank" rel="noopener">abrir</a>` : 'El respaldo semanal automático todavía no está activado (se activa desde el editor del script).'}</p>
    <button class="btn sec full" data-act="json">Descargar respaldo completo (JSON)</button>
    <button class="btn sec full" style="margin-top:8px" data-act="csv">Descargar los movimientos (CSV)</button>
    <p class="small mut">Versión de la app ${VERSION}</p></div>`;
}

/* ───────── Por cobrar, cargos que se repiten y lista para Ganancias (etapa 7) ─────────
   Un movimiento "por cobrar" (tipo COBRAR.tipo) no es gasto ni ingreso: no entra en el mes, el presupuesto ni Movimientos.
   Positivo: nace el crédito (una percepción RG 5617 del resumen, un reintegro que se espera). Negativo: se cobró.
   El cálculo está en nucleo.js (porCobrarDe y cargosDe), el mismo que usa el servidor para avisar. */
const esCobrar = m => m.tipo === COBRAR.tipo;
const MARCA_USD = ' · dólar de la compra';
const haceTxt = d => d < 1 ? 'hoy' : d === 1 ? 'ayer' : d < 60 ? 'hace ' + d + ' días' : 'hace ' + Math.round(d / 30) + ' meses';
const pctS = x => x == null || !isFinite(x) ? '—' : (x < 0 ? '−' : '') + (Math.abs(x) * 100).toFixed(1).replace('.', ',') + '%';
/** Pesos con centavos (los importes de un resumen se comparan al centavo). */
const arsC = n => { const a = Math.abs(n || 0); return OCULTO ? '$ ' + TAPA : (n < 0 ? '−$ ' : '$ ') + a.toLocaleString('es-AR', { minimumFractionDigits: Number.isInteger(a) ? 0 : 2, maximumFractionDigits: 2 }); };
const sinUsd = n => String(n || '').replace(/\s*\(US\$ [\d.]+\)/, '');
const tjCorta = t => String(t || '').split('·')[0].trim();
const pcEstado = () => S.pc || (S.pc = { tc: {}, ver: '' });

/** Percepciones RG 5617 y sus devoluciones que quedaron cargadas como gasto (antes de la app 1.42.0), por mes. */
function percepComoGasto() {
  const o = {};
  for (const m of S.d.movs) if (m.tipo === 'gasto' && esPercepcion(m.nota)) { const k = m.fecha.slice(0, 7); (o[k] = o[k] || []).push(m); }
  return Object.keys(o).sort().map(ym => ({ ym, movs: o[ym], neto: red2(sumaMonto(o[ym])) }));
}
/** Percepciones que esperan su devolución: las que están por cobrar y las viejas que siguen cargadas como gasto. */
function percepPendientes(tarjeta) {
  const L = porCobrarDe(S.d, hoy()).pendientes.filter(p => p.sub === COBRAR.percep).map(p => ({ id: p.id, fecha: p.fecha, monto: p.monto, tarjeta: p.tarjeta }));
  const V = S.d.movs.filter(m => m.tipo === 'gasto' && esPercepcion(m.nota)), neg = V.filter(m => m.monto < 0).map(m => -m.monto);
  V.filter(m => m.monto > 0).forEach(m => {
    const i = neg.findIndex(n => Math.abs(n - m.monto) < 1), o = String(m.origen || '');
    if (i >= 0) neg.splice(i, 1); else L.push({ id: m.id, fecha: m.fecha, monto: m.monto, tarjeta: o.indexOf('resumen:') === 0 ? o.slice(8) : '' });
  });
  return L.filter(p => !tarjeta || !p.tarjeta || p.tarjeta === tarjeta);
}
/** Qué cambia en un mes si sus percepciones pasan a "por cobrar": el gasto del mes y el de comisiones, antes y después. */
function efectoPasar(x) {
  const t = tot(x.ym), sub = rol('subImpuestos'), com = sumaMonto(movs(x.ym).filter(m => m.tipo === 'gasto' && m.subcategoria === sub));
  return { gasA: red2(t.gas), gasD: red2(t.gas - x.neto), comA: red2(com), comD: red2(com - sumaMonto(x.movs.filter(m => m.subcategoria === sub))) };
}
async function pasarPercepciones(ym) {
  const x = percepComoGasto().find(p => p.ym === ym); if (!x) return false;
  if (cerrado(ym)) { toast('Primero reabrí ' + ymNom(ym) + ': un mes cerrado no se cambia solo'); return false; }
  return guardarMovs(x.movs.map(m => Object.assign({}, m, { tipo: COBRAR.tipo, categoria: COBRAR.cat, subcategoria: COBRAR.percep })), x.movs.length === 1 ? 'Pasada a por cobrar' : x.movs.length + ' pasadas a por cobrar');
}

/** Consumos en dólares de tarjeta que siguen al dólar provisorio (el MEP del cierre), por tarjeta y resumen. */
function usdProvisorios() {
  const R = S.d.resumenes || [], G = {};
  for (const m of S.d.movs) {
    const o = String(m.origen || ''), u = usdDeNota(m.nota);
    // También los provisorios de los avisos de consumo en dólares (etapa 12): van al dólar provisorio hasta que los confirma el resumen.
    if (m.tipo !== 'gasto' || (o.indexOf('resumen:') !== 0 && !tarjetaDeAviso(m)) || u == null || !(u > 0) || !m.monto || /dólar de la compra/.test(m.nota) || esPercepcion(m.nota)) continue;
    const t = tarjetaDeAviso(m) || o.slice(8); if (!cfg().tarjetas.includes(t)) continue;
    const f = cuotaKN(m.cuota) ? m.fecha : m.fechaReal || m.fecha, r = R.filter(x => x.tarjeta === t && x.cierre >= f).sort((a, b) => a.cierre < b.cierre ? -1 : 1)[0];
    const k = t + '|' + (r ? r.cierre : ''), g = G[k] = G[k] || { k, tarjeta: t, cierre: r ? r.cierre : '', totalUSD: r ? Number(r.totalUSD) || 0 : 0, movs: [], usd: 0, ars: 0 };
    g.movs.push(m); g.usd = red2(g.usd + u * Math.sign(m.monto)); g.ars = red2(g.ars + m.monto);
  }
  return Object.keys(G).map(k => G[k]).sort((a, b) => a.cierre < b.cierre ? -1 : a.cierre > b.cierre ? 1 : 0);
}
/** Esos consumos con otro dólar: cada uno antes y después, el total y cuánto cambia el gasto de cada mes. */
function revaluo(g, tc) {
  if (!g || !(tc > 0)) return null;
  const filas = g.movs.map(m => { const u = usdDeNota(m.nota); return { m, usd: u, antes: m.monto, despues: red2(u * tc) * (m.monto < 0 ? -1 : 1) }; });
  const meses = {}; filas.forEach(f => { const k = f.m.fecha.slice(0, 7); meses[k] = red2((meses[k] || 0) + f.despues - f.antes); });
  const antes = red2(sumaMonto(g.movs)), despues = red2(filas.reduce((a, f) => a + f.despues, 0));
  return { tc, filas, antes, despues, dif: red2(despues - antes), meses };
}
const revaluados = (R, marca) => R.filas.map(f => Object.assign({}, f.m, { monto: f.despues, nota: f.m.nota + marca }));
function revaluoHtml(R) {
  const efecto = Object.keys(R.meses).sort().map(k => 'el gasto de ' + ymNom(k) + (R.meses[k] >= 0 ? ' sube ' : ' baja ') + arsC(Math.abs(R.meses[k])) + (cerrado(k) ? ' (mes cerrado: cambia su ahorro)' : '')).join('; ');
  return `<div class="scroll"><table class="tbl compacta"><thead><tr><th>Consumo</th><th class="r">Antes</th><th class="r">Después</th></tr></thead><tbody>
    ${R.filas.map(f => `<tr><td>${esc(sinUsd(f.m.nota))}<div class="small mut">${esc(ddmm(f.m.fechaReal || f.m.fecha))} · ${usd2(f.usd)}</div></td><td class="r num">${arsC(f.antes)}</td><td class="r num">${arsC(f.despues)}</td></tr>`).join('')}
    <tr><td><b>Total</b></td><td class="r num"><b>${arsC(R.antes)}</b></td><td class="r num"><b>${arsC(R.despues)}</b></td></tr></tbody></table></div>
    <p class="small mut">Con el dólar a ${arsC(R.tc)}, ${esc(efecto)}.</p>`;
}
async function aplicarRevaluo(k) {
  const pc = pcEstado(), g = usdProvisorios().find(x => x.k === k), R = revaluo(g, parseMonto(pc.tc[k])); if (!R) return false;
  pc.ver = '';
  return guardarMovs(revaluados(R, MARCA_USD + ': ' + montoTxt(R.tc)), R.filas.length === 1 ? 'Revaluado con el dólar de la compra' : R.filas.length + ' revaluados con el dólar de la compra');
}
/** Compras de dólares que trae la tanda (un extracto de cuenta), cada una con los consumos en dólares que puede revaluar. */
function impComprasUsd(I) {
  const out = [], tomados = {}, U = usdProvisorios();
  if (!U.length) return out;
  I.grupos.forEach((g, gi) => g.items.forEach((x, i) => {
    if (!(x.usdCompra > 0) || !(x.monto > 0) || x.moneda === 'USD') return;
    const tc = red2(x.monto / x.usdCompra), fecha = x.cobrado || x.fechaReal || x.fecha, ref = mepEn(fecha);
    if (ref > 0 && (tc < ref * 0.5 || tc > ref * 2)) return;
    const tol = Math.max(0.5, x.usdCompra * 0.01), libres = U.filter(p => !tomados[p.k] && (!p.cierre || p.cierre <= fecha));
    const p = libres.find(p => Math.abs(p.totalUSD - x.usdCompra) <= tol || Math.abs(p.usd - x.usdCompra) <= tol) || libres[libres.length - 1];
    if (!p) return;
    tomados[p.k] = 1; out.push({ gi, i, fecha, usd: x.usdCompra, tc, g: p, rev: revaluo(p, tc) });
  }));
  return out;
}
function impCompraHtml(c) {
  const x = S.imp.grupos[c.gi].items[c.i], n = c.g.movs.length;
  return `<div class="alert info"><div><b>Compra de dólares del ${esc(ddmm(c.fecha))}: ${usd2(c.usd)} a ${arsC(c.tc)}.</b> ${n === 1 ? 'Hay un consumo' : 'Hay ' + n + ' consumos'} en dólares de ${esc(tjCorta(c.g.tarjeta))}${c.g.cierre ? ' (resumen del ' + esc(ddmm(c.g.cierre)) + ')' : ''} valuado${n === 1 ? '' : 's'} con el dólar provisorio del cierre.
    ${revaluoHtml(c.rev)}<label class="small" style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-on="imp-usd" data-g="${c.gi}" data-i="${c.i}" ${x.revaluar ? 'checked' : ''}> Revaluarlo${n === 1 ? '' : 's'} con ese dólar al guardar</label></div></div>`;
}
/** Un renglón que no es gasto ni ingreso en la revisión de un resumen. */
function impCobrarHtml(x, gi, i) {
  if (x.cobroDe) return `<div class="sel mut small" style="display:block">Es el cobro de «${esc(x.cobroNota)}», que estaba por cobrar: no es un ingreso nuevo. <button class="lnk" data-act="imp-nocobro" data-g="${gi}" data-i="${i}">No es ese cobro</button></div>`;
  return `<div class="sel mut small" style="display:block">${x.clase === 'reintegro' ? 'Devolución de una percepción' + (x.devDe ? ' de ' + arsC(x.devDe) : '') + ': no cambia el gasto' : 'Percepción a cuenta de Ganancias: queda por cobrar, no es gasto'}</div>`;
}
/** Un ingreso del extracto igual a un reintegro que estaba por cobrar es ese cobro, no un ingreso nuevo (se puede deshacer en la revisión). */
function impCobrosDeReintegros(todos) {
  const pend = porCobrarDe(S.d, hoy()).pendientes.filter(p => p.sub === COBRAR.reint), tomados = {};
  todos.forEach(it => { if (it.cobroDe) tomados[it.cobroDe] = 1; });
  for (const it of todos) {
    if (it.tipo !== 'ingreso' || it.flag || it.noCobro || it.cobroDe || !importable(it) || it.moneda === 'USD') continue;
    const p = pend.find(p => !tomados[p.id] && p.fecha <= it.fecha && Math.abs(p.monto - it.ars) < 1);
    if (!p) continue;
    tomados[p.id] = 1;
    Object.assign(it, { cobroDe: p.id, cobroNota: p.nota, antes: { tipo: it.tipo, clase: it.clase, categoria: it.categoria, subcategoria: it.subcategoria }, tipo: COBRAR.tipo, clase: 'reintegro', categoria: COBRAR.cat, subcategoria: COBRAR.reint, nuevo: false });
  }
}

/* Reintegros que se esperan cobrar (obra social, una compra devuelta). Criterio devengado: al anotarlo, el gasto de ese mes
   baja (un gasto negativo en la categoría del gasto original) y nace el crédito; al cobrarlo, el crédito se cancela. */
function pcRender() {
  const f = S.fi; if (!f) return;
  const hd = t => `<div class="hd"><h2>${t}</h2><button class="ibtn" data-act="cerrar" aria-label="Cerrar">✕</button></div>`;
  let h = '';
  if (f.k === 'reint') {
    const cats = cfg().gastos.filter(c => c.grupo !== 'otro' && c.grupo !== 'ahorro');
    h = hd('Reintegro que espero cobrar') + `<p class="small mut" style="margin-top:0">Para lo que pagaron y les van a devolver (la obra social, una compra devuelta). Se descuenta del gasto de ese mes y queda por cobrar hasta que entre la plata.</p>
      <label class="f" for="pc-n">De qué es</label><input id="pc-n" type="text" value="${esc(f.nota)}" placeholder="Obra social: consulta">
      <div class="row"><div><label class="f" for="pc-m">Importe a cobrar</label><input id="pc-m" type="text" inputmode="decimal" value="${esc(f.monto)}" placeholder="0"></div>
        <div><label class="f" for="pc-f">Fecha del gasto</label><input id="pc-f" type="date" value="${esc(f.fecha)}"></div></div>
      <div class="row"><div><label class="f" for="pc-c">Categoría del gasto</label><select id="pc-c" data-on="pc-cat">${cats.map(c => `<option ${c.n === f.categoria ? 'selected' : ''}>${esc(c.n)}</option>`).join('')}</select></div>
        <div><label class="f" for="pc-s">Subcategoría</label><select id="pc-s">${subsDe('gasto', f.categoria).map(s => `<option ${s === f.subcategoria ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div></div>
      <label class="f" for="pc-q">De quién</label><select id="pc-q">${cfg().personas.map(p => `<option ${p === f.quien ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
      <div class="row" style="margin-top:18px"><button class="btn" data-act="pc-guardar">Guardar</button></div>`;
  } else if (f.k === 'cobro') {
    const p = S.d.movs.find(m => m.id === f.id) || { nota: '', monto: 0, fecha: hoy() };
    h = hd('Cobro de un reintegro') + `<p class="mut" style="margin-top:0"><b>${esc(p.nota)}</b> · esperaban ${arsC(p.monto)} desde el ${esc(ddmm(p.fecha))}.</p>
      <div class="row"><div><label class="f" for="pc-m">Cuánto cobraron</label><input id="pc-m" type="text" inputmode="decimal" value="${esc(f.monto)}"></div>
        <div><label class="f" for="pc-f">Cuándo</label><input id="pc-f" type="date" value="${esc(f.fecha)}"></div></div>
      <p class="small mut">Si cobraron otro importe, la diferencia ajusta el gasto del mes del cobro.</p>
      <div class="row" style="margin-top:18px"><button class="btn" data-act="pc-cobro-ok">Guardar el cobro</button><button class="btn sec" data-act="pc-cobro-no">No se va a cobrar</button></div>
      <div class="row" style="margin-top:8px"><button class="btn sec" data-act="pc-borrar">Borrar: lo anoté por error</button></div>`;
  }
  $('#sheet-body').innerHTML = h;
}
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;
async function guardarReintegro() {
  leerFi(); const f = S.fi; if (!f) return false;
  const monto = parseMonto(f.monto), nota = String(f.nota || '').trim();
  if (!nota) { toast('Poné de qué es (por ejemplo, “Obra social: consulta”)'); return false; }
  if (!(monto > 0)) { toast('Poné el importe que esperan cobrar'); return false; }
  if (!FECHA_ISO.test(f.fecha || '')) { toast('Falta la fecha'); return false; }
  const id = nuevoId(), base = { fecha: f.fecha, metodo: rol('transferencia'), quien: f.quien || '', para: '', cuota: '', revisar: '', fechaReal: '' };
  cerrarSheet();
  return guardarMovs([
    Object.assign({ id, tipo: COBRAR.tipo, categoria: COBRAR.cat, subcategoria: COBRAR.reint, monto, nota, origen: 'app' }, base),
    Object.assign({ tipo: 'gasto', categoria: f.categoria, subcategoria: f.subcategoria, monto: -monto, nota: 'Reintegro a cobrar: ' + nota, origen: 'reintegro:' + id }, base)], 'Anotado: se descuenta del gasto de ' + ymNom(f.fecha.slice(0, 7)));
}
/** modo 'si': se cobró (lo cobrado puede diferir); 'no': no se va a cobrar y vuelve a ser gasto. */
async function cobrarReintegro(modo) {
  leerFi(); const f = S.fi, p = f && S.d.movs.find(m => m.id === f.id); if (!p) { cerrarSheet(); return false; }
  const cobrado = modo === 'no' ? 0 : parseMonto(f.monto);
  if (modo !== 'no' && !(cobrado > 0)) { toast('Poné cuánto cobraron'); return false; }
  if (!FECHA_ISO.test(f.fecha || '')) { toast('Falta la fecha'); return false; }
  const g = S.d.movs.find(m => m.origen === 'reintegro:' + p.id), dif = red2(p.monto - cobrado);
  const base = { fecha: f.fecha, metodo: p.metodo || rol('transferencia'), quien: p.quien || '', para: '', cuota: '', revisar: '', fechaReal: '' };
  const lista = [Object.assign({ tipo: COBRAR.tipo, categoria: COBRAR.cat, subcategoria: COBRAR.reint, monto: -p.monto, nota: (modo === 'no' ? 'No se cobró: ' : 'Cobrado: ') + p.nota, origen: 'cobro:' + p.id }, base)];
  if (Math.abs(dif) >= 1) lista.push(Object.assign({ tipo: 'gasto', categoria: g ? g.categoria : rol('catImpuestos'), subcategoria: g ? g.subcategoria : rol('subImpuestos'), monto: dif,
    nota: (modo === 'no' ? 'Reintegro que no se cobró: ' : dif > 0 ? 'Reintegro cobrado de menos: ' : 'Reintegro cobrado de más: ') + p.nota, origen: 'reintegro:' + p.id }, base));
  cerrarSheet();
  return guardarMovs(lista, modo === 'no' ? 'Anotado: vuelve a ser gasto' : 'Cobro anotado');
}
async function borrarReintegro() {
  const f = S.fi, id = f && f.id; cerrarSheet(); if (!id) return;
  return borrarMovs(S.d.movs.filter(m => m.id === id || m.origen === 'reintegro:' + id || m.origen === 'cobro:' + id).map(m => m.id));
}

/** Mes: lo que está por cobrar hoy, las percepciones viejas para pasar y los dólares para revaluar. Plegada salvo que haya algo atrasado. */
function cobrarCard() {
  const h = hoy(), P = porCobrarDe(S.d, h), V = percepComoGasto(), U = usdProvisorios(), pc = pcEstado(), nAtr = P.pendientes.filter(p => p.atrasada).length;
  const fila = p => {
    const per = p.sub === COBRAR.percep;
    return `<div class="vn"><div><b>${esc(p.nota || p.sub)}</b><div class="small mut">${p.atrasada ? `<span class="tag w" style="margin-left:0">pasaron ${p.resumenes} resúmenes sin la devolución</span> ` : ''}${per ? 'Percepción' : 'Reintegro'} del ${esc(ddmm(p.fecha))} · ${haceTxt(p.dias)}${per && p.tarjeta ? ' · ' + esc(tjCorta(p.tarjeta)) : ''}${p.quien ? ' · ' + esc(p.quien) : ''}</div></div>
      <div class="pc-m"><b class="num">${arsC(p.monto)}</b>${per ? '' : `<button class="btn sec" data-act="pc-cobro" data-id="${esc(p.id)}">Ya lo cobré</button>`}</div></div>`;
  };
  let b = P.pendientes.length ? P.pendientes.map(fila).join('') : '<div class="empty small">Nada pendiente de cobro.</div>';
  if (P.pendientes.some(p => p.sub === COBRAR.percep)) b += `<p class="small mut">Las percepciones RG 5617 no son gasto: el banco las devuelve en un resumen siguiente o se recuperan en Ganancias. La devolución se empareja sola al importar el resumen.</p>`;
  if (P.sueltos.length) b += `<div class="alert info" style="margin:10px 0 0"><div><b>${P.sueltos.length === 1 ? 'Una devolución' : P.sueltos.length + ' devoluciones'} sin su percepción:</b> ${P.sueltos.map(m => esc(ddmm(m.fecha)) + ' ' + arsC(-m.monto)).join(' · ')}. Si la percepción quedó cargada como gasto, pasala acá abajo.</div></div>`;
  b += `<div class="row" style="margin-top:12px"><button class="btn sec" data-act="pc-nuevo">Anotar un reintegro que espero cobrar</button></div>`;
  if (V.length) b += `<div class="grp">Percepciones cargadas como gasto</div><p class="small mut" style="margin:2px 0 0">Antes se cargaban en ${esc(rol('subImpuestos'))}. Al pasarlas a por cobrar salen del gasto de su mes.</p>` + V.map(x => {
    const e = efectoPasar(x), c = cerrado(x.ym);
    return `<div class="vn"><div><b>${esc(ymNom(x.ym))}</b><div class="small mut">${x.movs.length === 1 ? 'un renglón' : x.movs.length + ' renglones'}, neto ${arsC(x.neto)} · el gasto del mes pasa de ${ars(e.gasA)} a ${ars(e.gasD)}; ${esc(rol('subImpuestos'))}, de ${ars(e.comA)} a ${ars(e.comD)}${c ? ' · <b>mes cerrado</b>: reabrilo para pasarlas' : ''}</div></div>
      ${c ? `<button class="btn sec" data-act="ir-mes" data-ym="${x.ym}">Ir</button>` : `<button class="btn sec" data-act="pc-pasar" data-ym="${x.ym}">Pasar</button>`}</div>`;
  }).join('');
  if (U.length) b += `<div class="grp">Consumos en dólares con el dólar provisorio</div><p class="small mut" style="margin:2px 0 0">Se valuaron con el MEP del cierre del resumen. Cuando compren los dólares para pagarlo, pongan el dólar de esa compra.</p>` + U.map(g => {
    const R = pc.ver === g.k ? revaluo(g, parseMonto(pc.tc[g.k])) : null;
    return `<div class="vn"><div><b>${esc(tjCorta(g.tarjeta))}${g.cierre ? ' · resumen del ' + esc(ddmm(g.cierre)) : ''}</b><div class="small mut">${g.movs.length === 1 ? 'un consumo' : g.movs.length + ' consumos'} · ${usd2(g.usd)} a ${arsC(g.usd ? g.ars / g.usd : 0)}</div></div>
      <div class="pc-m"><input type="text" inputmode="decimal" data-pcusd="${esc(g.k)}" value="${esc(pc.tc[g.k] || '')}" placeholder="Dólar" aria-label="Dólar de la compra"><button class="btn sec" data-act="pc-usd-ver" data-k="${esc(g.k)}">Ver</button></div></div>
      ${R ? revaluoHtml(R) + `<div class="row" style="margin:0 0 8px"><button class="btn" data-act="pc-usd-ok" data-k="${esc(g.k)}">Revaluar con ese dólar</button><button class="btn sec" data-act="pc-usd-no">Cancelar</button></div>` : ''}`;
  }).join('');
  const sm = (P.pendientes.length ? corto(P.total) : 'nada pendiente') + (nAtr ? ' · ' + nAtr + (nAtr === 1 ? ' atrasada' : ' atrasadas') : '') + (V.length + U.length ? ' · ' + (V.length + U.length) + ' para revisar' : '');
  return plegarCard(`<div class="card"><h2>Por cobrar<small>${sm}</small></h2>${b}</div>`, 'pc', nAtr > 0 || !!pc.ver);
}

/** Mes: los cargos que se repiten y tienen algo para mirar (suben más que la inflación, son nuevos, no vinieron o vinieron dos veces). */
/** Subcategoría y persona de un cargo, sin repetir el nombre cuando el cargo no tiene comercio. */
const cargoDe = c => { const t = [c.sub !== c.nombre ? c.sub : '', c.quien].filter(Boolean).map(esc).join(' · '); return t ? t + ' · ' : ''; };
function cargosCard(ym) {
  const C = cargosDe(S.d, ym, hoy()); if (!C.avisos.length) return '';
  const m = (a, v) => a.usd ? usd2(v) : ars(v);
  const txt = a => a.tipo === 'sube' ? `subió ${pctS(a.variacion)} desde ${esc(ymNom(a.desde))} (de ${m(a, a.antes)} a ${m(a, a.monto)}); ${a.usd ? 'se compara en dólares' : 'la inflación fue ' + pctS(a.inflacion) + (a.estimados ? ', con el último IPC conocido (' + esc(ymNom(C.ipcUltimo)) + ') para lo que falta publicar' : '')}`
    : a.tipo === 'doble' ? `vino dos veces este mes, ${m(a, a.monto)} cada una` : a.tipo === 'falta' ? `no vino este mes; el último fue en ${esc(ymNom(a.ult))} (${m(a, a.monto)})` : `cargo nuevo: ${m(a, a.monto)} por mes, desde ${esc(ymNom(ymAdd(ym, -1)))}`;
  const et = { sube: 'sube más que la inflación', doble: 'dos iguales', falta: 'no vino', nuevo: 'nuevo' };
  return `<div class="card"><h2>Cargos que se repiten<small>${C.avisos.length} para mirar</small></h2>${C.avisos.map(a => `<div class="vn"><div><b>${esc(a.nombre)}</b><span class="tag ${a.tipo === 'nuevo' ? 'g' : 'w'}">${et[a.tipo]}</span><div class="small mut">${cargoDe(a)}${txt(a)}</div></div></div>`).join('')}
    <p class="small mut" style="margin-bottom:0">La lista completa, con lo que cuesta cada uno por año, está en Año.</p></div>`;
}
/** Año: todos los cargos que se repiten, con el importe de hoy, la variación contra la inflación y el total por año. */
/**
 * Gasto real: cada mes del año en pesos del último mes (con Config.ipc; un mes sin IPC publicado usa el último y se marca) y en US$ MEP
 * del mes. La comparación interanual (contra el mismo mes del año anterior, en pesos del último mes) aparece cuando hay datos de los
 * dos meses: la primera, en julio de 2027.
 */
function gastoRealDatos(yr) {
  const hy = hoy().slice(0, 7), L = Array.from({ length: 12 }, (_, i) => yr + '-' + pad(i + 1)).filter(y => y <= hy && tot(y).gas > 0 && !mes(y).excluir);
  if (!L.length) return null;
  const ref = L[L.length - 1], ipc = cfg().ipc || {}, aRef = y => { const x = ipcEntre(ipc, y, ref); return x ? { k: 1 + x.v, est: x.estimados } : null; };
  const filas = L.map(y => {
    const g = tot(y).gas, a = aRef(y), y0 = ymAdd(y, -12), g0 = tot(y0).gas, a0 = g0 > 0 && !mes(y0).excluir ? aRef(y0) : null;
    return { ym: y, gas: g, real: a ? g * a.k : null, est: a ? a.est : 0, usd: g / mepDe(y), abierto: !cerrado(y), inter: a && a0 ? (g * a.k) / (g0 * a0.k) - 1 : null };
  });
  return { ref, filas, sinIpc: !Object.keys(ipc).length, hayInter: filas.some(f => f.inter != null) };
}
function gastoRealCard(yr) {
  const D = gastoRealDatos(yr); if (!D) return '';
  const r = D.filas.filter(f => !f.abierto && f.real != null), prom = r.length ? r.reduce((a, f) => a + f.real, 0) / r.length : null;
  return plegarCard(`<div class="card"><h2>Gasto real<small>en pesos de ${esc(ymNom(D.ref).toLowerCase())} y en US$</small></h2>
    ${D.sinIpc ? '<p class="small mut" style="margin-top:0">Falta el IPC en Ajustes: sin él no se puede pasar a pesos de hoy.</p>' : ''}
    <div class="scroll"><table class="tbl"><thead><tr><th>Mes</th><th class="r">Gasto</th><th class="r">En pesos de ${esc(ymCorto(D.ref))}</th><th class="r">En US$ MEP</th>${D.hayInter ? '<th class="r">Contra un año antes</th>' : ''}</tr></thead><tbody>
    ${D.filas.map(f => `<tr><td>${esc(ymNom(f.ym))}${f.abierto ? '*' : ''}</td><td class="r num">${corto(f.gas)}</td><td class="r num">${f.real == null ? '—' : corto(f.real) + (f.est ? '<span class="mut">†</span>' : '')}</td><td class="r num">${usd(f.usd)}</td>${D.hayInter ? `<td class="r num">${f.inter == null ? '—' : `<span class="${f.inter > 0 ? 'c-neg' : 'c-pos'}">${pct1(f.inter)}</span>`}</td>` : ''}</tr>`).join('')}
    </tbody></table></div>
    <p class="small mut">${prom != null ? `Promedio de los meses cerrados en pesos de ${esc(ymNom(D.ref).toLowerCase())}: ${corto(prom)}. ` : ''}* mes abierto.${D.filas.some(f => f.est) ? ' † con el IPC de algún mes estimado (el último publicado).' : ''} El dólar de cada mes es el MEP de su cierre.${D.hayInter ? '' : ' La comparación con el mismo mes del año anterior aparece cuando haya doce meses de datos.'}</p></div>`, 'gasto-real', false);
}
function cargosAnioCard(yr) {
  const hy = hoy().slice(0, 7), ym = yr === hy.slice(0, 4) ? hy : yr + '-12', C = cargosDe(S.d, ym, hoy());
  if (!C.lista.length) return '';
  const vs = (c, v, i) => v == null ? '<span class="mut">—</span>' : `<span class="${i != null && v - i > CARGO_MARGEN ? 'c-neg' : ''}">${v > 0 ? '+' : ''}${pctS(v)}</span>${c.usd ? '' : `<div class="small mut">inflación ${pctS(i)}</div>`}`;
  const total = C.lista.reduce((a, c) => a + c.anual, 0);
  const de = c => (cargoDe(c) + (c.ult < ymAdd(ym, -1) ? 'último: ' + esc(ymCorto(c.ult)) : '')).replace(/ · $/, '');
  const v1 = (c, n, v, i) => v == null ? '' : `${n} <span class="${i != null && v - i > CARGO_MARGEN ? 'c-neg' : ''}">${v > 0 ? '+' : ''}${pctS(v)}</span>${c.usd ? '' : ' contra ' + pctS(i)}`;
  const nota = `<p class="small mut">Entra un cargo que vino en 3 de los últimos 4 meses: del mismo comercio o, si no tiene comercio, de la misma subcategoría y persona con un importe parecido. Por año es el importe de hoy por 12. En rojo, lo que subió más de 3 puntos sobre la inflación${C.ipcUltimo ? ' (IPC hasta ' + esc(ymNom(C.ipcUltimo)) + '; lo que falta publicar se estima con ese)' : ''}.</p>`;
  if (!esPC()) return plegarCard(`<div class="card"><h2>Cargos que se repiten<small>${C.lista.length} · ${corto(total)} por año</small></h2>
    ${C.lista.map(c => { const vv = [v1(c, '3 meses', c.var3, c.inf3), v1(c, '6 meses', c.var6, c.inf6)].filter(Boolean).join(' · ');
      return `<div class="vn"><div><b>${esc(c.nombre)}</b>${c.falta ? '<span class="tag w">no vino</span>' : ''}${de(c) ? `<div class="small mut">${de(c)}</div>` : ''}${vv ? `<div class="small mut">${vv}${c.usd ? ' en dólares' : ' de inflación'}</div>` : ''}</div>
        <div class="r num" style="flex:none"><b>${c.usd ? usd2(c.hoy) : ars(c.hoy)}</b><div class="small mut">${corto(c.anual)} por año</div></div></div>`; }).join('')}
    <div class="pnh"><b>Total por año</b><b class="num">${ars(total)}</b></div>${nota}</div>`, 'cargos', false);
  return plegarCard(`<div class="card"><h2>Cargos que se repiten<small>${C.lista.length} · ${corto(total)} por año</small></h2>
    <div class="scroll"><table class="tbl"><thead><tr><th>Cargo</th><th class="r">Hoy</th><th class="r">3 meses</th><th class="r">6 meses</th><th class="r">Por año</th></tr></thead><tbody>
    ${C.lista.map(c => `<tr><td>${esc(c.nombre)}${c.falta ? '<span class="tag w">no vino</span>' : ''}${de(c) ? `<div class="small mut">${de(c)}</div>` : ''}</td>
      <td class="r num">${c.usd ? usd2(c.hoy) + `<div class="small mut">${ars(c.pesos)}</div>` : ars(c.hoy)}</td><td class="r num">${vs(c, c.var3, c.inf3)}</td><td class="r num">${vs(c, c.var6, c.inf6)}</td><td class="r num">${ars(c.anual)}</td></tr>`).join('')}
    <tr><td><b>Total</b></td><td></td><td></td><td></td><td class="r num"><b>${ars(total)}</b></td></tr></tbody></table></div>
    ${nota}</div>`, 'cargos', false);
}

/* Lista para Ganancias (SiRADIG, formulario 572): los movimientos del año de las subcategorías marcadas como deducibles en
   Ajustes → Categorías, y las percepciones RG 5617 que el banco no devolvió. La app arma la lista; no calcula el impuesto. */
function deducibles() { const o = {}; cfg().gastos.forEach(c => (c.ded || []).forEach(s => { if (c.subs.includes(s)) o[c.n + '|' + s] = 1; })); return o; }
function gananciasDatos(yr) {
  const D = deducibles(), G = {};
  for (const m of S.d.movs) { const k = m.categoria + '|' + m.subcategoria; if (m.tipo === 'gasto' && String(m.fecha).startsWith(yr) && D[k]) (G[k] = G[k] || []).push(m); }
  const conceptos = Object.keys(G).sort().map(k => { const L = G[k].slice().sort((a, b) => a.fecha.localeCompare(b.fecha)); return { cat: L[0].categoria, sub: L[0].subcategoria, movs: L, total: red2(sumaMonto(L)) }; });
  const fin = yr + '-12-31', lim = fin < hoy() ? fin : hoy();
  const percep = porCobrarDe(S.d, lim, lim).pendientes.filter(p => p.sub === COBRAR.percep && p.fecha.startsWith(yr));
  return { yr, conceptos, percep, totalPercep: red2(percep.reduce((a, p) => a + p.monto, 0)), hayMarcas: Object.keys(D).length > 0 };
}
const PERCEP_TIT = 'Percepciones RG 5617 sin devolver';
function gananciasTexto(yr) {
  const G = gananciasDatos(yr), p = n => '$ ' + NF2.format(n), L = ['Para Ganancias ' + yr + ' (SiRADIG, formulario 572)'];
  G.conceptos.forEach(c => { L.push('', c.cat + ' / ' + c.sub + ': ' + p(c.total)); c.movs.forEach(m => L.push('  ' + fechaNum(m.fecha) + '  ' + p(m.monto) + '  ' + (m.nota || '—') + (m.quien ? ' (' + m.quien + ')' : ''))); });
  if (G.percep.length) { L.push('', PERCEP_TIT + ': ' + p(G.totalPercep)); G.percep.forEach(x => L.push('  ' + fechaNum(x.fecha) + '  ' + p(x.monto) + '  ' + x.nota + (x.tarjeta ? ' (' + tjCorta(x.tarjeta) + ')' : ''))); }
  return L.join('\n');
}
function gananciasCsv(yr) {
  const G = gananciasDatos(yr), q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"', n = v => String(v).replace('.', ',');
  const F = [['concepto', 'fecha', 'importe', 'comercio', 'quien'].join(';')];
  G.conceptos.forEach(c => c.movs.forEach(m => F.push([q(c.cat + ' / ' + c.sub), q(m.fecha), n(m.monto), q(m.nota), q(m.quien)].join(';'))));
  G.percep.forEach(x => F.push([q(PERCEP_TIT), q(x.fecha), n(x.monto), q(x.nota), q(x.quien)].join(';')));
  return F.join('\n');
}
function gananciasCard(yr) {
  const G = gananciasDatos(yr), n = G.conceptos.reduce((a, c) => a + c.movs.length, 0) + G.percep.length;
  const tabla = (tit, total, filas) => `<div class="pnh"><b>${tit}</b><span class="num mut" style="flex:none">${arsC(total)}</span></div><div class="scroll"><table class="tbl compacta"><tbody>${filas.map(f => `<tr><td class="num">${esc(fechaNum(f[0]))}</td><td>${esc(f[1] || '—')}${f[2] ? ` <span class="mut">· ${esc(f[2])}</span>` : ''}</td><td class="r num">${arsC(f[3])}</td></tr>`).join('')}</tbody></table></div>`;
  let b = G.hayMarcas ? '' : `<p class="small mut" style="margin-top:0">Todavía no hay subcategorías marcadas como deducibles. Se marcan en Ajustes → Categorías (la prepaga, el personal de casa, las donaciones, los intereses de un crédito hipotecario).</p>`;
  G.conceptos.forEach(c => { b += tabla(esc(c.cat) + ' · ' + esc(c.sub), c.total, c.movs.map(m => [m.fecha, m.nota, m.quien, m.monto])); });
  if (G.hayMarcas && !G.conceptos.length) b += `<p class="small mut" style="margin-top:0">No hay movimientos de ${yr} en las subcategorías marcadas.</p>`;
  if (G.percep.length) b += tabla(PERCEP_TIT, G.totalPercep, G.percep.map(x => [x.fecha, x.nota, x.tarjeta ? tjCorta(x.tarjeta) : x.quien, x.monto]));
  if (n) b += `<div class="row" style="margin-top:12px"><button class="btn sec" data-act="gan-copiar" data-y="${yr}">Copiar</button><button class="btn sec" data-act="gan-csv" data-y="${yr}">Descargar CSV</button></div>`;
  b += `<p class="small mut">Es la lista para cargar el formulario 572 en SiRADIG (el de ${yr} se presenta hasta el 31/03/${Number(yr) + 1}). La app la arma; no calcula el impuesto.</p>`;
  return plegarCard(`<div class="card"><h2>Para Ganancias<small>${n ? n + (n === 1 ? ' renglón' : ' renglones') : G.hayMarcas ? 'sin movimientos' : 'sin subcategorías marcadas'}</small></h2>${b}</div>`, 'gan', false);
}

/* ───────── Categorías de gasto (editables) ───────── */
const GRUPOS = [['esencial', 'Esencial'], ['discrecional', 'Discrecional'], ['ahorro', 'Ahorro e inversión'], ['otro', 'Otro (no se elige al cargar)']];
function edCats() {
  if (!S.edCats) S.edCats = cfg().gastos.map(c => ({ o: c.n, n: c.n, grupo: c.grupo, subs: c.subs.slice(), ded: (c.ded || []).slice() }));
  return S.edCats;
}
function catsCard() {
  const E = edCats(), usados = {};
  for (const m of S.d.movs) if (m.tipo === 'gasto') usados[m.categoria] = (usados[m.categoria] || 0) + 1;
  return `<div class="card"><h2>Categorías de gasto<small>${E.length}</small></h2>
    <p class="small mut" style="margin-top:-6px">Tocá una para cambiar el nombre, el grupo o las subcategorías. Si la renombrás, los movimientos y los fijos que la usan se actualizan solos.</p>
    ${E.map((x, i) => `<details class="cat-ed" ${x.abierta ? 'open' : ''}><summary><b>${esc(x.n || 'Sin nombre')}</b><span class="small mut">${esc((GRUPOS.find(g => g[0] === x.grupo) || ['', x.grupo])[1].split(' (')[0])} · ${x.subs.length} sub.${usados[x.o] ? ' · ' + usados[x.o] + ' mov.' : ''}</span></summary>
      <div class="row" style="margin-top:8px"><input type="text" data-ec="${i}" data-k="n" value="${esc(x.n)}" aria-label="Nombre de la categoría">
        <select data-ec="${i}" data-k="grupo" aria-label="Grupo">${GRUPOS.map(([v, l]) => `<option value="${v}" ${v === x.grupo ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <label class="f" for="ec-s-${i}">Subcategorías (una por renglón)</label><textarea id="ec-s-${i}" data-ec="${i}" data-k="subs" rows="${Math.max(3, x.subs.length + 1)}">${esc(x.subs.join('\n'))}</textarea>
      <div class="grp" style="margin-top:12px">Deducibles de Ganancias</div><div class="small mut">Lo que marques sale en Año, “Para Ganancias”, para cargar el SiRADIG.</div>
      ${x.subs.map(s => String(s).trim()).filter(Boolean).map((s, j) => `<div class="chk"><input type="checkbox" id="ec-d-${i}-${j}" data-ecd="${i}" value="${esc(s)}" ${(x.ded || []).includes(s) ? 'checked' : ''}><label for="ec-d-${i}-${j}">${esc(s)}</label></div>`).join('')}
      <button class="btn sec" style="margin-top:8px" data-act="ec-del" data-i="${i}">Quitar categoría</button></details>`).join('')}
    <div class="row" style="margin-top:12px"><button class="btn" data-act="cats-guardar">Guardar categorías</button><button class="btn sec" data-act="ec-add">Agregar categoría</button></div></div>`;
}
function leerCats() {
  $$('[data-ec]').forEach(el => { const x = S.edCats?.[Number(el.dataset.ec)]; if (!x) return; const k = el.dataset.k; x[k] = k === 'subs' ? el.value.split('\n') : el.value; });
  (S.edCats || []).forEach((x, i) => { const cs = $$('[data-ecd="' + i + '"]'); if (cs.length) x.ded = cs.filter(c => c.checked).map(c => c.value); });
  $$('details.cat-ed').forEach((d, i) => { if (S.edCats?.[i]) S.edCats[i].abierta = d.open; });
}
/** Lista de categorías a partir del editor. Conserva el presupuesto y cualquier otro dato de cada categoría. */
function gastosDeEditor(E, previo) {
  return E.filter(x => String(x.n).trim()).map(x => {
    const n = String(x.n).trim(), ant = previo.find(c => c.n === x.o) || previo.find(c => c.n === n) || { presu: 0 };
    const subs = [...new Set(x.subs.map(t => String(t).trim()).filter(Boolean))], ded = (x.ded || ant.ded || []).filter(t => subs.includes(t));
    const c = Object.assign({}, ant, { n, grupo: GRUPOS.some(g => g[0] === x.grupo) ? x.grupo : 'discrecional', subs, ded });
    if (!ded.length) delete c.ded;
    return c;
  });
}

/* ───────── Medios de pago (editables) ───────── */
function edLst() {
  if (!S.ed) S.ed = { metodos: cfg().metodos.map(v => ({ o: v, v })), tarjetas: cfg().tarjetas.map(v => ({ o: v, v })) };
  return S.ed;
}
function mediosCard() {
  const E = edLst();
  const usados = {}; for (const m of S.d.movs) usados[m.metodo] = (usados[m.metodo] || 0) + 1;
  const fila = (k, x, i) => `<div class="fj" style="grid-template-columns:minmax(0,1fr) auto 40px"><input type="text" data-ed="${k}" data-i="${i}" value="${esc(x.v)}" aria-label="Nombre">
    <span class="small mut num">${k === 'metodos' && usados[x.o] ? usados[x.o] + ' mov.' : ''}</span><button class="ibtn" data-act="ed-del" data-k="${k}" data-i="${i}" aria-label="Quitar">✕</button></div>`;
  const todos = [...new Set(Object.keys(usados))].sort();
  return `<div class="card"><h2>Medios de pago</h2>
    <p class="small mut" style="margin-top:-6px">Si cambiás un nombre, los movimientos que ya lo usan se actualizan solos al guardar.</p>
    <div class="grp">Métodos</div>${E.metodos.map((x, i) => fila('metodos', x, i)).join('')}
    <div class="row" style="margin-top:8px"><input type="text" id="ed-new-metodos" placeholder="Nuevo método (ej.: Cuenta DNI)"><button class="btn sec" style="flex:none" data-act="ed-add" data-k="metodos">Agregar</button></div>
    <div class="grp" style="margin-top:20px">Tarjetas de crédito</div>${E.tarjetas.map((x, i) => fila('tarjetas', x, i)).join('')}
    <div class="row" style="margin-top:8px"><input type="text" id="ed-new-tarjetas" placeholder="Nueva tarjeta (ej.: Naranja X Visa · ${esc(cfg().personas[0] || 'Ana')})"><button class="btn sec" style="flex:none" data-act="ed-add" data-k="tarjetas">Agregar</button></div>
    <p class="small mut">Poné el nombre de la persona al final (${cfg().personas.map(p => '“· ' + esc(p) + '”').join(' o ')}): así los resúmenes quedan a su nombre.</p>
    <button class="btn full" style="margin-top:8px" data-act="medios-guardar">Guardar medios de pago</button>
    <details style="margin-top:14px"><summary class="small" style="cursor:pointer">Corregir el método en movimientos ya cargados</summary>
      <div class="row" style="margin-top:10px"><select id="rp-de">${todos.map(m => `<option>${esc(m)}</option>`).join('')}</select><span style="flex:none" class="mut">→</span><select id="rp-a">${cfg().metodos.map(m => `<option>${esc(m)}</option>`).join('')}</select></div>
      <div class="row" style="margin-top:8px"><select id="rp-mes"><option value="">En todos los meses</option><option value="${S.ym}">Solo en ${esc(ymNom(S.ym))}</option></select><button class="btn sec" style="flex:none" data-act="rp-ok">Cambiar</button></div>
    </details></div>`;
}
function leerEd() { $$('[data-ed]').forEach(i => { const x = S.ed?.[i.dataset.ed]?.[Number(i.dataset.i)]; if (x) x.v = i.value.trim(); }); }

/* ───────── Conexión inicial ───────── */
function vSetup() {
  const c = S.conf || {};
  $('#cargando').classList.add('hide');
  $('#top').classList.add('hide'); $('#nav').classList.add('hide');
  $$('.view').forEach(v => v.classList.toggle('on', v.id === 'v-setup'));
  $('#v-setup').innerHTML = `<div class="setup"><div class="hero"><h1>Finanzas Familia</h1><p>Conectá este dispositivo con la base de datos de la familia. Se hace una sola vez.</p></div>
  <div class="card"><label class="f" for="su-url">Dirección del servidor (URL de Apps Script)</label><input id="su-url" type="text" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(c.url || '')}">
  <label class="f" for="su-tok">Token</label><input id="su-tok" type="password" autocomplete="off" value="${esc(c.token || '')}">
  <label class="f" for="su-n">Tu nombre (como figura en la base)</label><input id="su-n" type="text" autocomplete="given-name" value="${esc(c.persona || '')}">
  <button class="btn full" style="margin-top:18px" data-act="su-ok">Conectar</button><p id="su-msg" class="small"></p></div></div>`;
}

/* ───────── Acciones ───────── */
/** Guarda solo lo que cambió del mes: la lista de cierre se fusiona tilde por tilde con lo del otro celular. */
async function guardarMes(ym, M) {
  const ant = mes(ym), c = {}, ck = {}, a = ant.checklist || {}, n = M.checklist || {};
  for (const k of new Set(Object.keys(a).concat(Object.keys(n)))) if (!!n[k] !== !!a[k]) ck[k] = !!n[k];
  if (Object.keys(ck).length) c.checklist = ck;
  for (const k of ['estado', 'excluir', 'mep', 'nota', 'cerradoPor', 'cerradoEl']) if (M[k] !== undefined && M[k] !== ant[k]) c[k] = M[k];
  if (Object.keys(c).length) await encolar('patchMes', [ym, c]);
}
/** Lo que recibe Claude para analizar un mes. Con "dia", la revisión de mitad de mes (con lo que suele faltar cargar). */
function resumenIA(ym, dia) {
  const t = tot(ym), comp = comparables(ym), pc = porCat(ym);
  const r = { mes: ymNom(ym), estado: mes(ym).estado, hoy: hoy(), notaDelMes: mes(ym).nota, ingresos: Math.round(t.ing), gastos: Math.round(t.gas), ahorro: Math.round(t.bal), tasaAhorro: pct(t.tasa),
    mesesDeReferencia: comp.map(ymNom), gastoPromedioReferencia: Math.round(promedio(y => tot(y).gas, comp) || 0),
    categorias: cfg().gastos.filter(c => pc[c.n] || presuDe(ym).tope(c.n)).map(c => ({ categoria: c.n, grupo: c.grupo, gasto: Math.round(pc[c.n] || 0), presupuesto: presuDe(ym).tope(c.n), promedio: Math.round(promedio(y => porCat(y)[c.n] || 0, comp) || 0) })),
    fondosAnuales: fondosHasta(ym).map(x => ({ fondo: x.f.n, delAnio: Math.round(x.anual), apartadoHastaEsteMes: Math.round(x.apartado), gastadoEnElAnio: Math.round(x.anio) })),
    fijosSinConfirmar: fijosPendientes(ym).map(f => f.desc), dolarMEP: tcMep() };
  const est = ahorroEstimado(ym);
  if (est) Object.assign(r, { ahorroEstimado: Math.round(est.bal), tasaAhorroEstimada: pct(est.tasa),
    tarjetasSinResumen: est.faltan.map(x => ({ tarjeta: x.t, promedioMesCompleto: Math.round(x.prom), yaCargado: Math.round(x.cargado), falta: Math.round(x.falta) })),
    aclaracionEstimado: 'Faltan resúmenes de tarjeta: el ahorro de arriba es provisorio. El estimado le resta lo que suele gastarse con cada tarjeta que falta (promedio de los meses cerrados) menos lo ya cargado de ella.' });
  if (!dia && invDesde() && ym >= invDesde() && S.d.inv) { try { const ri = resumenInv(ym); if (ri) r.inversiones = ri; } catch (e) { /* sin inversiones */ } }
  if (dia) {
    const tj = rol('tarjeta'), conTj = y => movs(y).filter(m => m.tipo === 'gasto' && m.metodo === tj).reduce((a, m) => a + m.monto, 0);
    Object.assign(r, { dia, diasDelMes: diasMes(ym), gastoProyectadoLineal: Math.round(t.gas / dia * diasMes(ym)),
      gastoConTarjetaCargado: Math.round(conTj(ym)), gastoConTarjetaPromedioMesCompleto: Math.round(promedio(conTj, comp) || 0),
      aclaracion: 'Los consumos con tarjeta del mes entran sobre todo al importar el resumen (después del cierre); la proyección lineal no los incluye y exagera los gastos que se pagan a principio de mes.' });
  }
  return r;
}
/** Revisión automática de mitad de mes: desde el día 16, el primer celular que abre la app la pide (una vez por mes) y queda para los dos. */
async function quincenaAuto(f = hoy()) {
  const ym = f.slice(0, 7), dia = Number(f.slice(8, 10));
  if (!S.d?.iaLista || dia < 16 || cfg().analisisAuto?.[ym]?.texto || quincenaAuto.pedido === ym || cerrado(ym)) return;
  quincenaAuto.pedido = ym;
  const reintentar = ms => setTimeout(() => { if (quincenaAuto.pedido === ym) quincenaAuto.pedido = ''; }, ms);
  try {
    const r = await api('analisisQuincena', ym, resumenIA(ym, dia));
    if (r?.texto) { S.d.cfg.analisisAuto = Object.assign({}, S.d.cfg.analisisAuto, { [ym]: r }); store.set('data', S.d); if (S.view === 'mes' && S.ym === ym) vMes(); }
    else reintentar(300000);
  } catch (e) { reintentar(600000); }
}
const ACT = {
  'vc-add': () => { leerVenc(); S.edVenc.push({ id: 'vc' + Date.now().toString(36), n: '', frec: 'mensual', dia: '', antes: VENC_ANTES, quien: '', fijo: '' }); vAjustes(); },
  'vc-del': b => { leerVenc(); S.edVenc.splice(Number(b.dataset.i), 1); vAjustes(); toast('Quitado: tocá “Guardar vencimientos” para confirmar'); },
  'vc-guardar': () => {
    leerVenc();
    const L = vencValidos(S.edVenc);
    if (typeof L === 'string') { toast(L); return; }
    S.edVenc = null;
    encolar('saveConfig', ['vencimientos', L], { msg: L.length === 1 ? 'Vencimiento guardado' : 'Vencimientos guardados' });
  },
  'venc-pag': b => {
    const k = b.dataset.k, x = vencimientosDe(S.d, hoy(), 10, 5).find(v => v.k === k);
    if (x && !x.pagado && fijoDeVenc(x)) { S.vencPago = k; render(); return; } // ofrece cargar el fijo
    S.vencPago = null; marcarVencPagado(k);
  },
  'venc-pag-fijo': b => {
    const k = b.dataset.k, x = vencimientosDe(S.d, hoy(), 10, 5).find(v => v.k === k), f = x && fijoDeVenc(x);
    S.vencPago = null; if (!f) { render(); return; }
    const inp = $('#vp-monto'), v = inp ? parseMonto(inp.value) : Number(f.monto) || 0;
    if (!(v > 0)) { S.vencPago = k; render(); toast('Revisá el monto'); return; }
    const ym = x.fecha.slice(0, 7);
    guardarMovs([{ tipo: f.tipo, fecha: ym + '-' + pad(Math.min(Number(f.dia) || 1, diasMes(ym))), categoria: f.categoria, subcategoria: f.subcategoria, metodo: f.metodo, quien: f.quien, para: '', monto: v, cuota: '', nota: f.desc, origen: 'fijo:' + f.id, revisar: '' }], f.desc + ' cargado: queda pagado');
  },
  'venc-pag-solo': b => { S.vencPago = null; marcarVencPagado(b.dataset.k); },
  'venc-pag-no': () => { S.vencPago = null; render(); },
  'ojo': () => { OCULTO = !OCULTO; store.set('ocultar', OCULTO); render(); },
  'esc-pre': b => { Object.assign(escP(), ESC_PRE[Number(b.dataset.i)][1]); store.set('esc', S.esc); vAnio(); },
  'fi-usar-id': b => { leerFi(); if (!S.fi) return; S.fi.activo = b.dataset.id; S.fi.nuevo = null; fiRender(); },
  'fi-ratio': b => { leerFi(); const n = S.fi?.k === 'activo' ? S.fi : S.fi?.nuevo; if (!n) return; n.ratio = Number(b.dataset.r); if (b.dataset.o) n.subyacente = b.dataset.o; fiRender(); },
  'ir': b => { if (b.dataset.v === 'ajustes') { S.ed = null; S.edCats = null; S.edPres = null; } S.view = b.dataset.v; $('#menu').classList.add('hide'); S.verMas = 300; render(); scrollTo(0, 0); },
  'ir-mes': b => { S.ym = b.dataset.ym; S.view = 'mes'; render(); scrollTo(0, 0); },
  'mes-ant': () => { S.ym = ymAdd(S.ym, -1); render(); },
  'mes-sig': () => { S.ym = ymAdd(S.ym, 1); render(); },
  'menu': () => $('#menu').classList.toggle('hide'),
  'recargar': () => { $('#menu').classList.add('hide'); cargar(); },
  'nuevo': () => abrirForm(null),
  'editar': b => { const m = S.d.movs.find(x => x.id === b.dataset.id); if (m) abrirForm(m); },
  'cerrar': () => { if (rec) rec.stop(); cerrarSheet(); },
  'f-tipo': b => { leerForm(); S.f.tipo = b.dataset.v; S.f.categoria = ''; S.f.subcategoria = ''; S.f.metodo = b.dataset.v === 'ingreso' ? rol('transferencia') : S.f.metodo; formRender(); },
  'f-cat': b => { leerForm(); S.f.categoria = b.dataset.v; const subs = subsDe(S.f.tipo, b.dataset.v); S.f.subcategoria = subs.length === 1 ? subs[0] : subFrecuente(S.f.tipo, b.dataset.v, S.f.quien); formRender(); },
  'f-sub': b => { leerForm(); S.f.subcategoria = b.dataset.v; formRender(); },
  'f-met': b => { leerForm(); S.f.metodo = b.dataset.v; if (b.dataset.v !== rol('tarjeta')) S.f.cuotas = 1; formRender(); },
  'f-quien': b => { leerForm(); S.f.quien = b.dataset.v; formRender(); },
  'f-para': b => { leerForm(); S.f.para = S.f.para === b.dataset.v ? '' : b.dataset.v; formRender(); },
  'mic': b => dictar(b),
  'interpretar': () => interpretar(),
  'guardar': () => guardarForm(false),
  'guardar-otro': () => guardarForm(true),
  'guardar-multi': () => {
    leerForm(); const f = S.f; if (f.multi.some(m => !completo(m))) { toast('Completá los que no tienen categoría'); return; }
    const l = f.multi.flatMap(m => armarMovs(Object.assign({ origen: 'app' }, m, { fecha: m.fecha || f.fecha, metodo: m.metodo || f.metodo, quien: m.quien || f.quien })));
    cerrarSheet(); guardarMovs(l, l.length + ' movimientos guardados');
  },
  'multi-uno': b => { leerForm(); const i = Number(b.dataset.i), m = S.f.multi[i]; S.f.multi.splice(i, 1); if (!S.f.multi.length) S.f.multi = null; Object.assign(S.f, deIA(m)); formRender(); },
  'f-devol': () => { leerForm(); S.f.devol = !S.f.devol; if (S.f.devol) S.f.cuotas = 1; formRender(); },
  'eliminar': () => { $('#f-borrar').innerHTML = `<div class="alert" style="margin-top:12px"><div>¿Eliminar este movimiento? No se puede deshacer.</div><button class="btn dan" data-act="eliminar-si">Eliminar</button></div>`; },
  'eliminar-si': () => { const id = S.f.id; cerrarSheet(); borrarMovs([id]); },
  'conf-fijo': b => {
    const f = S.d.fijos.find(x => x.id === b.dataset.id); const v = parseMonto($('#fj-' + f.id).value);
    const d = Math.min(f.dia, diasMes(S.ym));
    guardarMovs([{ tipo: f.tipo, fecha: S.ym + '-' + pad(d), categoria: f.categoria, subcategoria: f.subcategoria, metodo: f.metodo, quien: f.quien, para: '', monto: v, cuota: '', nota: f.desc, origen: 'fijo:' + f.id, revisar: '' }], f.desc + ' confirmado');
  },
  'f-resuelto': () => {
    leerForm(); const m = S.d.movs.find(x => x.id === S.f.id);
    S.f.revisar = ''; formRender();
    if (m) guardarMovs([Object.assign({}, m, { revisar: '' })], 'Marcado como revisado');
  },
  'mov-borrar': b => borrarMovs([b.dataset.id]),
  // Reparte un provisorio en 2 a 4 categorías (las que el resumen sabe confirmar juntas). Acá no se guarda nada: lo hace guardarDesglose con todas las partes.
  // No aprende la regla del comercio: una compra repartida no dice de qué categoría es el comercio.
  'f-desglosar': () => {
    leerForm(); const f = S.f, D = f.desg, m = S.d.movs.find(x => x.id === (D ? D.id : f.id)); if (!m) return;
    const err = validar(f); if (err) { toast(err); return; }
    const total = D ? D.total : Math.abs(m.monto), queda = D ? D.resto : total, resto = red2(queda - f.monto);
    if (resto < 0.01) { toast('Poné en el monto la parte de esta categoría (menos que ' + ars(queda) + '): el resto va a otra'); return; }
    const parte = Object.assign({}, f); delete parte.desg;
    abrirForm(null, { tipo: f.tipo, metodo: f.metodo, quien: f.quien, fecha: f.fecha, nota: f.nota, origen: m.origen, monto: resto, categoria: '', subcategoria: '', desg: { id: m.id, total, resto, partes: (D ? D.partes : []).concat([parte]) } });
  },
  'avmail-leer': async b => {
    b.disabled = true; toast('Leyendo los avisos del mail…');
    try { const r = await api('avisosMail', { leer: true }); S.d.cfg.avisosMail = r; const n = r.ultimaPasada ? r.ultimaPasada.nuevos : 0; await cargar(true); toast(r.error ? 'No se pudo leer: mirá el aviso en Ajustes' : n ? (n === 1 ? 'Se cargó una compra' : 'Se cargaron ' + n + ' compras') : 'No hay avisos nuevos'); }
    catch (e) { toast(e.message); }
    render();
  },
  'resuelto': b => { const m = S.d.movs.find(x => x.id === b.dataset.id); if (m) guardarMovs([Object.assign({}, m, { revisar: '' })], 'Marcado como resuelto'); },
  'ver-cat': b => { S.filtro = Object.assign({}, S.filtro, { cat: b.dataset.cat, tipo: '', q: '', alcance: 'mes' }); S.view = 'movs'; render(); scrollTo(0, 0); },
  'cerrar-mes': () => {
    const ym = S.ym, av = avisosCierre(ym);
    if (av.length) { S.avisoCierre = { ym, av }; render(); return; } // avisa; no impide cerrar
    cerrarMes(ym);
  },
  'cerrar-mes-si': () => { const ym = S.avisoCierre?.ym || S.ym; S.avisoCierre = null; cerrarMes(ym); },
  'cerrar-mes-no': () => { S.avisoCierre = null; render(); },
  'arqueo': b => {
    const ym = b.dataset.ym || S.ym, v = id => { const el = $('#' + id); return el ? el.value : ''; };
    if (String(v('aq-ini')).trim() === '' || String(v('aq-cnt')).trim() === '') { toast('Falta el efectivo al inicio o el contado hoy (si no hay, poné 0)'); return; }
    guardarArqueo(ym, { inicio: parseMonto(v('aq-ini')), cobrado: parseMonto(v('aq-cob')), extracciones: parseMonto(v('aq-ext')), contado: parseMonto(v('aq-cnt')) });
  },
  'reabrir': () => guardarMes(S.ym, Object.assign({}, mes(S.ym), { estado: 'abierto' })),
  'analizar': async b => {
    const ym = S.ym;
    b.disabled = true; $('#ia-txt').textContent = 'Pensando…';
    try { S.analisis[ym] = await api('iaAnalizar', resumenIA(ym)); } catch (e) { S.analisis[ym] = 'No se pudo analizar: ' + e.message; }
    render();
  },
  'ftipo': b => { S.filtro.tipo = b.dataset.v; vMovs(); },
  'falc': b => { S.filtro.alcance = b.dataset.v; vMovs(); },
  'ver-mas': () => { S.verMas += 300; vMovs(); },
  'mov-sel': b => { S.movSel = b.dataset.id; vMovs(); },
  'mov-ord': b => { const O = S.movOrd || (S.movOrd = { k: 'fecha', d: -1 }); if (O.k === b.dataset.k) O.d = -O.d; else { O.k = b.dataset.k; O.d = b.dataset.k === 'categoria' || b.dataset.k === 'detalle' ? 1 : -1; } vMovs(); },
  'imp-tj': b => { S.imp = Object.assign(S.imp || { estado: 'inicio' }, { tarjeta: b.dataset.v, texto: $('#imp-txt')?.value || '' }); vImportar(); },
  'imp-leer': () => impLeer(),
  'imp-guardar': () => impGuardar(),
  'imp-cancelar': () => { S.imp = null; vImportar(); },
  'imp-sel': b => { S.impSel = Number(b.dataset.i); vImportar(); },
  'aj-sec': b => {
    // Presupuesto, categorías, medios y vencimientos guardan el borrador al cambiar de sección; en las demás, lo escrito sin guardar se avisa antes.
    leerPres(); leerCats(); leerEd(); leerVenc();
    const sucio = !['presu', 'cats', 'medios', 'venc', 'avmail'].includes(S.ajSec) && $$('.aj-c input, .aj-c textarea, .aj-c select').some(el => el.type === 'checkbox' || el.type === 'radio' ? el.checked !== el.defaultChecked : el.tagName === 'SELECT' ? [...el.options].some(o => o.selected !== o.defaultSelected) : el.value !== el.defaultValue);
    if (sucio && S.ajAviso !== b.dataset.v) { S.ajAviso = b.dataset.v; toast('Hay cambios sin guardar en esta sección. Guardalos, o tocá de nuevo para salir sin guardar.'); return; }
    S.ajAviso = ''; S.ajSec = b.dataset.v; vAjustes(); scrollTo(0, 0);
  },
  'imp-fil': b => { S.impFil = b.dataset.v; vImportar(); },
  'inv-op': b => abrirOp(b.dataset.c, null, b.dataset.t),
  'inv-split': b => abrirSplit(b.dataset.c, b.dataset.id),
  'inv-op-ed': b => { const o = INV().ops.find(x => x.id === b.dataset.id); if (o) abrirOp(o.cuenta, o); },
  'inv-saldos': b => abrirSaldos(b.dataset.c),
  'inv-activo': b => abrirActivo(b.dataset.id),
  'an-ver': b => { S.an = Object.assign(S.an || { rango: '1A', panel: 'rsi', vista: 'sub', bb: false }, { id: b.dataset.id }); vAnalisis(); if (!esPC() || scrollY > 200) scrollTo(0, 0); },
  'an-lista': () => { S.an.id = ''; vAnalisis(); },
  'an-op': b => { const k = b.dataset.k; S.an[k] = ['bb', 'ichi', 'sar', 'st', 'vwap', 'perfil', 'fib', 'piv'].includes(k) ? !!b.dataset.v : b.dataset.v; if (k === 'tf' && !RANGOS_TF[S.an.tf]?.includes(S.an.rango)) S.an.rango = RANGO_DEF[S.an.tf]; vAnalisis(); },
  'an-seg': b => abrirSeg(b.dataset.id),
  'ver-diario': b => anotarConPlan(b.dataset.id, b.dataset.hz),
  'ver-avisar': b => avisarConMotor(b.dataset.id, b.dataset.hz),
  'ver-hz': b => { S.verHz = Object.assign(S.verHz || {}, { [b.dataset.id]: b.dataset.hz }); vAnalisis(); },
  'ver-calc': b => { if (S.verProv) delete S.verProv[b.dataset.id]; vAnalisis(); },
  'ver-actuar': () => { S.an = Object.assign(S.an || { id: '', rango: '1A', panel: 'rsi', vista: 'sub', bb: false, tf: 'D', tipo: 'velas', media: 'sma' }, { tab: 'activos', fil: 'actuar' }); if (!esPC()) S.an.id = ''; S.view = 'analisis'; render(); scrollTo(0, 0); },
  'bono-ed': b => abrirBono(b.dataset.id),
  'rg-ed': b => abrirRegla(b.dataset.id, b.dataset.a),
  'fund-reintentar': b => { if (S.fund) delete S.fund[b.dataset.id]; vAnalisis(); },
  'rg-guardar': () => guardarRegla(false),
  'rg-borrar': b => { if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Sí, borrar'; b.classList.add('dan'); return; } guardarRegla(true); },
  'di-nuevo': b => abrirDiario('', b.dataset.a),
  'di-ed': b => abrirDiario(b.dataset.id),
  'di-cerrar': b => abrirDiario(b.dataset.id, '', true),
  'di-guardar': () => guardarDiario(false),
  'di-borrar': b => { if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Sí, borrar'; b.classList.add('dan'); return; } guardarDiario(true); },
  'bono-guardar': () => guardarBono(false),
  'bono-borrar': b => { if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Sí, borrar'; b.classList.add('dan'); return; } guardarBono(true); },
  // Ticker mal escrito en la lista de seguimiento (sin operaciones): pasa el seguimiento al cedear de la lista oficial.
  'an-cambiar': b => {
    const de = b.dataset.id, a = b.dataset.a, seg = (INV().seguimiento || []).find(s => s.activo === de); if (!seg || !a) return;
    if (!activoDe(a)) encolar('saveActivos', [[activoLimpio(activoSugerido(a, activoDe(de)?.clase === 'accion' ? 'accion' : 'cedear'))]]);
    encolar('saveSeguimiento', [[{ activo: de, quitado: true }, { activo: a, motivo: seg.motivo || '', nota: seg.nota || '', desde: seg.desde || hoy() }]], { msg: a + ' en seguimiento' });
    S.an = Object.assign(S.an || {}, { id: a }); render();
  },
  'an-quitar': b => {
    if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Sí, quitar'; b.classList.add('dan'); return; }
    encolar('saveSeguimiento', [[{ activo: b.dataset.id, quitado: true }]], { msg: b.dataset.id + ' salió de la lista' });
  },
  'fi-tipo': b => { leerFi(); S.fi.tipo = b.dataset.v; fiRender(); },
  'fi-fila': () => { leerFi(); S.fi.filas.push({ activo: '', cantidad: '' }); fiRender(); },
  'fi-guardar': () => guardarFi(),
  'pc-nuevo': () => {
    const c = cfg().gastos.find(c => /salud/i.test(c.n) && c.grupo !== 'otro') || cfg().gastos.find(c => c.grupo !== 'otro' && c.grupo !== 'ahorro');
    S.fi = { k: 'reint', nota: '', monto: '', fecha: hoy(), categoria: c ? c.n : '', subcategoria: c ? c.subs[0] || '' : '', quien: S.conf?.persona || cfg().personas[0] }; pcRender(); abrirSheet();
  },
  'pc-guardar': () => guardarReintegro(),
  'pc-cobro': b => { const p = S.d.movs.find(m => m.id === b.dataset.id); if (!p) return; S.fi = { k: 'cobro', id: p.id, monto: montoTxt(p.monto), fecha: hoy() }; pcRender(); abrirSheet(); },
  'pc-cobro-ok': () => cobrarReintegro('si'),
  'pc-cobro-no': () => cobrarReintegro('no'),
  'pc-borrar': () => borrarReintegro(),
  'pc-pasar': b => pasarPercepciones(b.dataset.ym),
  'pc-usd-ver': b => {
    const k = b.dataset.k, pc = pcEstado(), el = $$('[data-pcusd]').find(e => e.dataset.pcusd === k), g = usdProvisorios().find(x => x.k === k);
    pc.tc[k] = el ? el.value : ''; const tc = parseMonto(pc.tc[k]), ref = g && g.usd ? g.ars / g.usd : 0;
    if (!(tc > 0)) { toast('Poné el dólar de la compra'); return; }
    if (ref && (tc < ref * 0.5 || tc > ref * 2)) { toast('Ese dólar es muy distinto del provisorio (' + montoTxt(red2(ref)) + '): revisalo'); return; }
    pc.ver = k; render();
  },
  'pc-usd-no': () => { pcEstado().ver = ''; render(); },
  'pc-usd-ok': b => aplicarRevaluo(b.dataset.k),
  'imp-nocobro': b => { const x = S.imp.grupos[b.dataset.g].items[b.dataset.i]; Object.assign(x, x.antes || {}, { cobroDe: '', cobroNota: '', noCobro: true }); detectarRepetidos(); vImportar(); },
  'gan-copiar': async b => { try { await navigator.clipboard.writeText(gananciasTexto(b.dataset.y)); toast('Copiado'); } catch (e) { toast('No se pudo copiar: bajá el CSV'); } },
  'gan-csv': b => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + gananciasCsv(b.dataset.y)], { type: 'text/csv' })); a.download = 'ganancias-' + b.dataset.y + '.csv'; a.click(); },
  'fi-cero': () => { const f = S.fi; if (!f) return; encolar('saveSaldos', [f.ym, f.cuenta, f.filas.filter(r => r.tenia).map(r => ({ activo: idAct(r.activo), cantidad: null })).concat([{ activo: 'USD', cantidad: 0 }])], { msg: 'Cuenta en cero en ' + ymNom(f.ym) }); cerrarSheet(); },
  'fi-borrar': () => { const f = S.fi; if (!f?.id) return; if (!f.confBorrar) { f.confBorrar = true; leerFi(); fiRender(); const b = $('[data-act="fi-borrar"]'); if (b) { b.textContent = 'Sí, borrar'; b.classList.add('dan'); } return; } encolar('deleteOps', [[f.id]], { msg: 'Operación borrada' }); cerrarSheet(); },
  'inv-precios-guardar': b => {
    const L = []; $$('[data-precio]').forEach(i => { const v = parsePrecio(i.value); if (v > 0) L.push({ fecha: b.dataset.f, activo: i.dataset.precio, precio: v, moneda: activoDe(i.dataset.precio)?.moneda || '', fuente: 'manual' }); });
    if (!L.length) { toast('No hay precios cargados'); return; }
    encolar('savePrecios', [L], { msg: L.length === 1 ? 'Precio guardado' : L.length + ' precios guardados' });
  },
  'meta-ed': b => abrirMeta(b.dataset.id),
  // "Anotar como aporte": la operación ya cargada (cuenta, monto y de qué es) para confirmar
  'ap-anotar': b => { abrirOp(b.dataset.c, null, 'aporte'); if (S.fi && S.fi.k === 'op') { Object.assign(S.fi, { neto: montoTxt(Number(b.dataset.m)), moneda: 'ARS', fecha: hoy(), nota: b.dataset.n || '' }); fiRender(); } },
  'meta-guardar': () => guardarMeta(false),
  'meta-borrar': () => guardarMeta(true),
  'pol-guardar': () => { politicaGuardar(politicaLeer()); },
  'pol-def': () => { const P = politicaEd(); S.polEd = politicaCon({ custodia: P.custodia, desde: P.desde }); render(); toast('Valores recomendados: revisalos y guardá'); },
  'umbrales-guardar': () => {
    const u = {};
    for (const el of $$('[data-um]')) { const x = parseMonto(el.value); if (!(x > 0 && x <= 100)) { toast('Los umbrales van de 1 a 100%'); return; } u[el.dataset.um] = x / 100; }
    encolar('saveConfig', ['inversiones', Object.assign({}, cfg().inversiones, { umbrales: Object.assign({}, cfg().inversiones?.umbrales, u) })], { msg: 'Umbrales guardados' });
  },
  'an-ficha': async b => {
    const id = b.dataset.id, a = activoDe(id);
    b.disabled = true; b.textContent = 'Claude está buscando noticias y armando la ficha (puede tardar un par de minutos)…';
    try {
      if (a?.clase === 'cedear') await cargarFund(id);
      const r = await api('iaFichaActivo', id, datosFicha(id)), L = INV().fichas || (INV().fichas = []), i = L.findIndex(x => x.activo === r.activo);
      if (i >= 0) L[i] = r; else L.push(r);
      store.set('data', S.d); render();
    } catch (e) { toast('No se pudo: ' + e.message); b.disabled = false; b.textContent = 'Armar la ficha'; }
  },
  'push-activar': async b => {
    b.disabled = true; b.textContent = 'Activando…';
    try { await activarPush(pushSel()); toast('Notificaciones activadas en este celular'); } catch (e) { toast('No se pudo: ' + e.message); }
    vAjustes();
  },
  'push-guardar': async b => {
    const P = store.get('push', null); if (!P) return; b.disabled = true;
    try { await guardarPush(P.token, pushSel()); toast('Avisos guardados'); } catch (e) { toast('No se pudo: ' + e.message); }
    vAjustes();
  },
  'push-probar': async b => {
    const P = store.get('push', null); if (!P) return; b.disabled = true;
    try { const r = await api('probarPush', P.token); toast(r.enviados ? 'Enviada: tiene que llegar en unos segundos' : 'No salió: ' + (r.fallas[0] || 'el celular ya no está suscripto; activalas de nuevo')); if (r.sinSuscripcion) store.set('push', null); }
    catch (e) { toast('No se pudo: ' + e.message); }
    vAjustes();
  },
  'push-quitar': async b => {
    const P = store.get('push', null); if (!P) return; b.disabled = true;
    try { await api('quitarPush', P.token); try { const F = await fcm(); await F.M.deleteToken(F.msg); } catch (e) { /* el servidor ya no le manda */ } store.set('push', null); toast('Notificaciones desactivadas en este celular'); }
    catch (e) { toast('No se pudo: ' + e.message); }
    vAjustes();
  },
  'inv-diag': async b => {
    const ym = b.dataset.ym, r0 = resumenInv(ym); if (!r0) { toast('Todavía no hay datos de inversiones'); return; }
    b.disabled = true; b.textContent = 'Claude está mirando la cartera…';
    try { const r = await api('iaDiagnosticoInv', ym, r0); S.d.cfg.diagnosticoInv = r; store.set('data', S.d); render(); }
    catch (e) { toast('No se pudo: ' + e.message); b.disabled = false; b.textContent = 'Pedir diagnóstico'; }
  },
  'inv-precios-act': async b => {
    b.disabled = true; b.textContent = 'Buscando precios…';
    try {
      const r = await api('actualizarPrecios');
      await cargar(true); render();
      toast(r?.fallas?.length ? 'Sin precio automático: ' + r.fallas.join(', ') : 'Precios actualizados' + (r?.historicos ? ' (y ' + r.historicos + ' de cierre de mes)' : ''));
    } catch (e) { toast('No se pudieron actualizar: ' + e.message); b.disabled = false; b.textContent = 'Actualizar ahora'; }
  },
  'inv-cuenta-nueva': () => {
    const n = $('#ic-n')?.value.trim(); if (!n) { toast('Falta el nombre'); return; }
    let slug = normTxt(n).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'cuenta', k = slug, i = 2;
    while (S.d.pn.some(p => p.id === 'inv-' + k) || INV().cuentas.some(c => c.id === 'ic-' + k)) k = slug + '-' + i++;
    encolar('savePatrimonio', [[{ id: 'inv-' + k, nombre: n, tipo: 'inversion', moneda: $('#ic-mon').value, orden: 100 + S.d.pn.length }]]);
    encolar('saveInvCuentas', [[{ id: 'ic-' + k, nombre: n, modo: $('#ic-modo').value, pn: 'inv-' + k, activa: true, orden: INV().cuentas.length }]], { msg: 'Cuenta agregada' });
  },
  'pn-guardar': async () => {
    // Vacío borra el saldo que había; 0 es un saldo en cero.
    const vals = {}; $$('[data-pn]').forEach(i => { const t = i.value.trim(); if (t !== '') vals[i.dataset.pn] = parseMonto(t); else if (i.dataset.tenia) vals[i.dataset.pn] = null; });
    if (!Object.keys(vals).length) { toast('No hay saldos para guardar'); return; }
    await encolar('savePatrimonioValores', [S.ym, vals], { msg: 'Saldos guardados' });
  },
  'pn-sug': b => {
    const a = $(`[data-pn="tj-${b.dataset.k}-ARS"]`), u = $(`[data-pn="tj-${b.dataset.k}-USD"]`), va = Number(b.dataset.a) || 0, vu = Number(b.dataset.u) || 0;
    if (a) a.value = va ? montoTxt(va) : '0'; if (u) u.value = vu ? montoTxt(vu) : '0';
  },
  'pn-ir': b => { S.ym = b.dataset.ym; render(); },
  'pn-nuevo': async () => {
    const n = $('#pn-n').value.trim(); if (!n) { toast('Poné un nombre'); return; }
    const p = { id: 'pn' + Date.now().toString(36), nombre: n, tipo: $('#pn-t').value, moneda: $('#pn-m').value, orden: 100 + S.d.pn.length, activo: true };
    await encolar('savePatrimonio', [[p]], { msg: 'Agregado' });
  },
  'soy': b => { S.conf.persona = b.dataset.v; store.set('conf', S.conf); render(); toast('Listo, ' + b.dataset.v); },
  'setup': () => vSetup(),
  'su-ok': async () => {
    const url = $('#su-url').value.trim(), token = $('#su-tok').value.trim(), persona = $('#su-n').value.trim();
    if (!/^https:\/\/script\.google\.com\//.test(url) || !token || !persona) { $('#su-msg').textContent = 'Completá la URL (empieza con https://script.google.com/), el token y tu nombre.'; return; }
    S.conf = { url, token, persona }; $('#su-msg').textContent = 'Conectando…';
    try {
      const d = await api('getData'); S.d = d; reindex();
      const p = d.cfg.personas.find(x => x.toLowerCase() === persona.toLowerCase());
      S.conf.persona = p || d.cfg.personas[0];
      store.set('conf', S.conf); store.set('data', d);
      S.view = p ? 'mes' : 'ajustes'; render(); toast(p ? '¡Conectado, ' + p + '!' : 'Conectado. Elegí quién sos en “Este celular”');
    }
    catch (e) { $('#su-msg').textContent = 'No se pudo conectar: ' + e.message; }
  },
  'fm-guardar': () => {
    const ms = { desde: Math.min(31, Math.max(15, Number($('#fm-desde').value) || 25)), comercios: $('#fm-com').value.split(',').map(x => x.trim().toLowerCase()).filter(Boolean) };
    cfg().mesSiguiente = ms; store.set('data', S.d);
    api('saveConfig', 'mesSiguiente', ms).then(() => toast('Guardado'), e => toast(e.message));
  },
  'ia-guardar': () => {
    const md = Object.assign({}, cfg().modelos);
    TAREAS_IA.forEach(([t]) => { md[t] = { modelo: $(`[data-ia-m="${t}"]`).value, esfuerzo: $(`[data-ia-e="${t}"]`).value }; });
    cfg().modelos = md; store.set('data', S.d);
    api('saveConfig', 'modelos', md).then(() => toast('Guardado'), e => toast(e.message));
  },
  'presu-guardar': () => {
    leerPres(); const E = S.edPres;
    if (!E.propio) { $$('[data-presu]').forEach(i => { const g = catG(i.dataset.presu); if (g) g.presu = parseMonto(i.value); }); api('saveConfig', 'gastos', cfg().gastos).then(() => toast('Presupuesto guardado'), e => toast(e.message)); render(); return; }
    if (E.fondos.some(f => !String(f.n).trim() || !f.categoria)) { toast('Cada fondo necesita nombre y categoría'); return; }
    const todos = Object.assign({}, cfg().presupuestos);
    todos[E.anio] = { desde: E.desde, topes: Object.fromEntries(Object.entries(E.topes).filter(([, v]) => v > 0)), fondos: E.fondos.map(f => ({ id: f.id, n: String(f.n).trim(), categoria: f.categoria, subcategoria: f.subcategoria || '', clave: String(f.clave || '').trim(), anual: Number(f.anual) || 0 })) };
    cfg().presupuestos = todos; store.set('data', S.d); S.edPres = null;
    api('saveConfig', 'presupuestos', todos).then(() => toast('Presupuesto ' + E.anio + ' guardado'), e => toast(e.message)); render();
  },
  'presu-crear': () => { leerPres(); Object.assign(S.edPres, { propio: true, desde: S.edPres.anio + '-01' }); vAjustes(); },
  'fd-add': () => { leerPres(); S.edPres.fondos.push({ id: 'fd' + Date.now().toString(36), n: '', categoria: cfg().gastos[0].n, subcategoria: '', clave: '', anual: 0 }); vAjustes(); },
  'fd-del': b => { leerPres(); S.edPres.fondos.splice(Number(b.dataset.i), 1); vAjustes(); toast('Quitado: tocá “Guardar presupuesto” para confirmar'); },
  'fijo-del': b => { S.d.fijos.splice(Number(b.dataset.i), 1); vAjustes(); toast('Quitado: tocá “Guardar fijos” para confirmar'); },
  'fijos-guardar': () => {
    $$('[data-fijo]').forEach(i => { const f = S.d.fijos[Number(i.dataset.fijo)]; if (!f) return; const k = i.dataset.k; f[k] = k === 'monto' ? parseMonto(i.value) : k === 'dia' ? Number(i.value) || 1 : i.value; });
    api('saveFijos', S.d.fijos).then(() => toast('Fijos guardados'), e => toast(e.message));
  },
  'fijo-nuevo': () => { abrirForm(null, { origen: 'nuevo-fijo' }); toast('Completá el movimiento: se guarda como fijo'); },
  'etiquetas-guardar': async () => {
    const c = cfg();
    c.etiquetas = [...new Set($('#aj-et').value.split(',').map(s => s.trim()).filter(Boolean))];
    store.set('data', S.d);
    try { await api('saveConfig', 'etiquetas', c.etiquetas); toast('Etiquetas guardadas'); } catch (e) { toast(e.message); }
    render();
  },
  'ec-add': () => { leerCats(); S.edCats.push({ o: '', n: 'Nueva categoría', grupo: 'discrecional', subs: [], abierta: true }); vAjustes(); },
  'ec-del': b => {
    leerCats(); const x = S.edCats[Number(b.dataset.i)];
    const n = x.o ? S.d.movs.filter(m => m.tipo === 'gasto' && m.categoria === x.o).length : 0;
    if (n) { toast('La usan ' + n + ' movimientos: renombrala en lugar de quitarla'); return; }
    S.edCats.splice(Number(b.dataset.i), 1); vAjustes();
  },
  'cats-guardar': async () => {
    leerCats(); const E = S.edCats;
    const nombres = E.map(x => String(x.n).trim()).filter(Boolean);
    if (new Set(nombres.map(v => v.toLowerCase())).size !== nombres.length) { toast('Hay categorías con el mismo nombre'); return; }
    if (E.some(x => String(x.n).trim() && !x.subs.some(t => String(t).trim()))) { toast('Cada categoría necesita al menos una subcategoría'); return; }
    const ren = E.filter(x => x.o && String(x.n).trim() && x.o !== String(x.n).trim()).map(x => ({ o: x.o, v: String(x.n).trim() }));
    const nuevas = gastosDeEditor(E, cfg().gastos);
    cfg().gastos = nuevas; S.edCats = null; store.set('data', S.d);
    try {
      await api('saveConfig', 'gastos', nuevas);
      if (ren.length) await renombrarRoles(ren);
      if (ren.length) {
        const r = Object.assign({}, cfg().reglas); let chR = false;
        for (const k in r) { const x = ren.find(z => z.o === r[k][0]); if (x) { r[k] = [x.v, r[k][1]]; chR = true; } }
        if (chR) { cfg().reglas = r; api('saveConfig', 'reglas', r).catch(() => {}); }
        let chF = false; S.d.fijos.forEach(f => { const x = ren.find(z => z.o === f.categoria); if (x && f.tipo === 'gasto') { f.categoria = x.v; chF = true; } });
        if (chF) api('saveFijos', S.d.fijos).catch(() => {});
        const pr = JSON.parse(JSON.stringify(cfg().presupuestos || {})); let chP = false;
        for (const a in pr) {
          for (const x of ren) { if (x.o in (pr[a].topes || {})) { pr[a].topes[x.v] = pr[a].topes[x.o]; delete pr[a].topes[x.o]; chP = true; } }
          (pr[a].fondos || []).forEach(f => { const x = ren.find(z => z.o === f.categoria); if (x) { f.categoria = x.v; chP = true; } });
        }
        if (chP) { cfg().presupuestos = pr; S.edPres = null; api('saveConfig', 'presupuestos', pr).catch(() => {}); }
        const cambios = S.d.movs.filter(m => m.tipo === 'gasto' && ren.some(z => z.o === m.categoria)).map(m => Object.assign({}, m, { categoria: ren.find(z => z.o === m.categoria).v }));
        if (cambios.length) { await guardarMovs(cambios, 'Categorías guardadas: ' + cambios.length + ' movimientos actualizados'); return; }
      }
      toast('Categorías guardadas');
    } catch (e) { toast('No se pudo guardar: ' + e.message); }
    render();
  },
  'ed-del': b => { leerEd(); S.ed[b.dataset.k].splice(Number(b.dataset.i), 1); vAjustes(); },
  'ed-add': b => { leerEd(); const k = b.dataset.k, v = $('#ed-new-' + k).value.trim(); if (!v) { toast('Escribí un nombre'); return; } if (S.ed[k].some(x => x.v.toLowerCase() === v.toLowerCase())) { toast('Ya existe'); return; } S.ed[k].push({ o: '', v }); vAjustes(); },
  'medios-guardar': async () => {
    leerEd(); const E = S.ed;
    for (const k of ['metodos', 'tarjetas']) { const vs = E[k].map(x => x.v).filter(Boolean); if (new Set(vs.map(v => v.toLowerCase())).size !== vs.length) { toast('Hay nombres repetidos'); return; } if (!vs.length) { toast('Tiene que quedar al menos uno'); return; } }
    const renM = E.metodos.filter(x => x.o && x.v && x.o !== x.v), renT = E.tarjetas.filter(x => x.o && x.v && x.o !== x.v);
    cfg().metodos = E.metodos.map(x => x.v).filter(Boolean); cfg().tarjetas = E.tarjetas.map(x => x.v).filter(Boolean);
    try {
      await api('saveConfig', 'metodos', cfg().metodos); await api('saveConfig', 'tarjetas', cfg().tarjetas);
      if (renM.length) await renombrarRoles(renM);
      const cambios = [];
      for (const m of S.d.movs) {
        const rm = renM.find(x => x.o === m.metodo), rt = renT.find(x => m.origen === 'resumen:' + x.o);
        if (rm || rt) cambios.push(Object.assign({}, m, rm ? { metodo: rm.v } : {}, rt ? { origen: 'resumen:' + rt.v } : {}));
      }
      if (renM.length && S.d.fijos.some(f => renM.some(x => x.o === f.metodo))) { S.d.fijos.forEach(f => { const x = renM.find(z => z.o === f.metodo); if (x) f.metodo = x.v; }); api('saveFijos', S.d.fijos).catch(() => {}); }
      // La lista de cierre usa el nombre de la tarjeta: el tilde pasa al nombre nuevo.
      if (renT.length) for (const ym in S.d.meses) { const ck = S.d.meses[ym].checklist || {}, c = {}; for (const x of renT) if (ck['tj:' + x.o] != null) { c['tj:' + x.v] = ck['tj:' + x.o]; c['tj:' + x.o] = false; } if (Object.keys(c).length) encolar('patchMes', [ym, { checklist: c }]); }
      S.ed = null;
      if (cambios.length) await guardarMovs(cambios, 'Guardado: ' + cambios.length + ' movimientos actualizados'); else { toast('Medios de pago guardados'); render(); }
    } catch (e) { toast('No se pudo guardar: ' + e.message); }
  },
  'rp-ok': () => {
    const de = $('#rp-de').value, a = $('#rp-a').value, ym = $('#rp-mes').value;
    if (!de || de === a) { toast('Elegí dos métodos distintos'); return; }
    const l = S.d.movs.filter(m => m.metodo === de && (!ym || m.fecha.startsWith(ym))).map(m => Object.assign({}, m, { metodo: a }));
    if (!l.length) { toast('No hay movimientos con ese método'); return; }
    guardarMovs(l, l.length + ' movimientos cambiados a ' + a);
  },
  'regla-del': b => { encolar('aprenderReglas', [{ quitar: [b.dataset.k] }]); },
  'toast-accion': () => { const f = toast.fn; toast.fn = null; $('#toast').classList.remove('on'); f?.(); },
  'cola-reintentar': () => { S.cola.forEach(o => { o.error = ''; o.intentos = 0; }); guardarCola(); S.confDescartar = false; procesarCola().then(() => { if (!S.cola.length) toast('Todo subido'); }); },
  'cola-descartar': () => { S.confDescartar = true; vMes(); },
  'cola-descartar-si': () => { S.cola = S.cola.filter(o => !o.error); guardarCola(); S.confDescartar = false; toast('Descartados'); cargar(true); },
  'actualizar-app': () => location.reload(),
  'json': () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'Finanzas Familia', version: VERSION, fecha: new Date().toISOString(), datos: S.d }, null, 1)], { type: 'application/json' }));
    a.download = 'finanzas-respaldo-' + hoy() + '.json'; a.click();
  },
  'csv': () => {
    const cols = ['fecha', 'tipo', 'categoria', 'subcategoria', 'monto', 'metodo', 'quien', 'para', 'cuota', 'nota', 'origen'];
    const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const csv = [cols.join(';')].concat(S.d.movs.slice().sort((a, b) => a.fecha.localeCompare(b.fecha)).map(m => cols.map(c => c === 'monto' ? String(m.monto).replace('.', ',') : q(m[c])).join(';'))).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = 'movimientos-' + hoy() + '.csv'; a.click();
  }
};
/**
 * Etapa 12: si la persona corrige la categoría de un provisorio de un aviso, se aprende la regla del comercio (como en la importación) y,
 * si era un comercio nuevo, deja de estar para revisar.
 */
function aprenderDeAviso(f) {
  const ant = f.id ? S.d.movs.find(m => m.id === f.id) : null;
  if (!ant || !tarjetaDeAviso(ant) || (ant.categoria === f.categoria && ant.subcategoria === f.subcategoria)) return;
  if (/^comercio nuevo/.test(f.revisar || '')) f.revisar = '';
  const k = claveComercio(ant.nota), R = cfg().reglas || {}, v = [f.categoria, f.subcategoria || subsDe(f.tipo, f.categoria)[0] || ''];
  let key = k.k1; if (key && k.k2 && R[k.k1] && JSON.stringify(R[k.k1]) !== JSON.stringify(v)) key = k.k2;
  if (key && JSON.stringify(R[key]) !== JSON.stringify(v)) encolar('aprenderReglas', [{ poner: { [key]: v } }]);
}
function guardarForm(otro) {
  leerForm(); const f = S.f; const err = validar(f); if (err) { toast(err); return; }
  if (f.desg) { guardarDesglose(f); return; }
  if (f.origen === 'nuevo-fijo') {
    const nf = { id: 'f' + Date.now().toString(36), tipo: f.tipo, desc: f.nota || f.subcategoria || f.categoria, categoria: f.categoria, subcategoria: f.subcategoria || subsDe(f.tipo, f.categoria)[0] || '', metodo: f.metodo, quien: f.quien, monto: f.monto, dia: Number(f.fecha.slice(8)) || 1 };
    S.d.fijos.push(nf); cerrarSheet(); api('saveFijos', S.d.fijos).then(() => toast('Fijo agregado'), e => toast(e.message)); render(); return;
  }
  aprenderDeAviso(f);
  const lista = armarMovs(f);
  const keep = otro ? { tipo: f.tipo, metodo: f.metodo, quien: f.quien, fecha: f.fecha } : null;
  if (otro) abrirForm(null, keep); else cerrarSheet();
  guardarMovs(lista, lista.length > 1 ? 'Guardado en ' + lista.length + ' cuotas' : 'Guardado');
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) { if (!e.target.closest('#menu')) $('#menu')?.classList.add('hide'); return; }
  if (b.tagName === 'A') return;
  e.preventDefault();
  ACT[b.dataset.act]?.(b, e);
});
const ON = {
  'avmail-on': async el => {
    const on = el.checked;
    try { S.d.cfg.avisosMail = await api('avisosMail', { on }); toast(on ? 'Lectura de los avisos prendida: el servidor lee cada hora' : 'Lectura de los avisos apagada'); }
    catch (e) { el.checked = !on; toast(e.message); }
    vAjustes();
  },
  'vc-frec': () => { leerVenc(); vAjustes(); },
  'ocultar-siempre': el => { store.set('ocultarSiempre', el.checked); if (el.checked) { OCULTO = true; store.set('ocultar', true); } render(); },
  esc: el => { const P = escP(), k = el.dataset.k; if (k === 'gastos') P.gastos = el.value; else { const v = parseCant(String(el.value).replace('%', '').trim() || '0'); if (isFinite(v)) P[k] = v; } store.set('esc', P); vAnio(); },
  'f': el => { S.filtro[el.dataset.k] = el.value; clearTimeout(ON.t); ON.t = setTimeout(() => { const pos = el.selectionStart; vMovs(); const n = $(`[data-on="f"][data-k="${el.dataset.k}"]`); if (n && el.dataset.k === 'q') { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } }, el.tagName === 'INPUT' ? 250 : 0); },
  'f-monto': () => { const prev = S.f.cuotas; leerForm(); if (prev > 1) formRender(); },
  'f-cuotas': () => { leerForm(); formRender(); },
  'f-tasa': el => { const v = parseMonto(el.value); S.tasaCuotas = v > 0 && v < 50 ? v / 100 : 0; leerForm(); formRender(); },
  'fd-cat': () => { leerPres(); const i = S.edPres; i.fondos.forEach(f => { if (f.subcategoria && !(catG(f.categoria)?.subs || []).includes(f.subcategoria)) f.subcategoria = ''; }); vAjustes(); },
  'lote-meta': el => encolar('saveConfig', ['metas', Object.assign({}, metasCfg(), { lista: metasCfg().lista || metasLista(), lote: Object.assign({}, metasCfg().lote, { meta: el.value }) })], { msg: 'Guardado' }),
  'fi-activo': () => { leerFi(); fiRender(); setTimeout(() => $('#fi-q')?.focus(), 50); },
  'fi-split': () => { leerFi(); fiRender(); },
  'rg-tipo': () => { leerFi(); fiRender(); },
  'di-hz': () => { leerFi(); const f = S.fi; if (f?.motor && f.modo === 'nuevo') { planAlPlazo(f); fiRender(); } },
  'an-panel': el => { S.an.panel = el.value; vAnalisis(); },
  'push-av': () => { S.pushSel = $$('[data-on="push-av"]').filter(x => x.checked).map(x => x.dataset.k); },
  'fi-clase': () => { leerFi(); const n = S.fi.k === 'activo' ? S.fi : S.fi.nuevo; if (n) Object.assign(n, activoSugerido(n.id, n.clase), { nombre: n.nombre }); fiRender(); },
  'check': el => { const M = Object.assign({}, mes(S.ym)); M.checklist = Object.assign({}, M.checklist, { [el.dataset.k]: el.checked }); guardarMes(S.ym, M); },
  'nota-mes': el => { const M = Object.assign({}, mes(S.ym)); if ((M.nota || '') === el.value) return; M.nota = el.value; guardarMes(S.ym, M); },
  'imp-file': el => { const fs = [...(el.files || [])]; if (!fs.length) return; S.imp = Object.assign(S.imp || { estado: 'inicio', tarjeta: AUTO }, { archivos: fs, texto: $('#imp-txt')?.value || '', estado: 'inicio' }); vImportar(); },
  'imp-ok': el => { S.imp.grupos[el.dataset.g].items[el.dataset.i].ok = el.checked; vImportar(); },
  'imp-gtj': el => {
    const g = S.imp.grupos[el.dataset.g], antes = g.items; g.tarjeta = el.value; g.meta.tjDudosa = false;
    // Se recuerda para la próxima vez que llegue un resumen del mismo emisor y titular.
    if (cfg().tarjetas.includes(el.value)) { const r = store.get('tjDoc', {}); r[claveDoc(g.meta)] = el.value; store.set('tjDoc', r); }
    armarItems(g);
    // Conservar lo que ya corrigieron en cada renglón.
    g.items.forEach((x, i) => { const a = antes[i]; if (a && a.descripcion === x.descripcion && a.tipo === x.tipo) Object.assign(x, { categoria: a.categoria, subcategoria: a.subcategoria, ok: a.ok, id: a.id, idf: a.idf }); });
    detectarRepetidos(); vImportar();
  },
  'imp-gq': el => {
    const g = S.imp.grupos[el.dataset.g]; g.quien = el.value;
    const q = store.get('quienDoc', {}); q[claveDoc(g.meta)] = el.value; store.set('quienDoc', q);
    g.items.forEach(x => { if (!x.quienFijo) x.quien = el.value; });
    detectarRepetidos(); vImportar();
  },
  'imp-gusd': el => {
    const g = S.imp.grupos[el.dataset.g], v = parseMonto(el.value); if (!(v > 0)) { vImportar(); return; }
    g.usd = v; g.usdFuente = '';
    g.items.forEach(x => { if (x.moneda === 'USD') x.ars = Math.round(x.monto * v * 100) / 100; });
    detectarRepetidos(); vImportar();
  },
  'imp-fut': el => { S.imp.futuras = el.checked; impPersistir(); },
  'imp-usd': el => { S.imp.grupos[el.dataset.g].items[el.dataset.i].revaluar = el.checked; impPersistir(); },
  'pc-cat': () => { leerFi(); S.fi.subcategoria = subsDe('gasto', S.fi.categoria)[0] || ''; pcRender(); },
  'imp-cat': el => { const x = S.imp.grupos[el.dataset.g].items[el.dataset.i]; x.categoria = el.value; x.subcategoria = subsDe(x.tipo, x.categoria)[0] || ''; vImportar(); },
  'imp-sub': el => { S.imp.grupos[el.dataset.g].items[el.dataset.i].subcategoria = el.value; impPersistir(); }
};
document.addEventListener('change', e => { const el = e.target.closest('[data-on]'); if (el && ['check', 'ocultar-siempre', 'vc-frec', 'nota-mes', 'fi-activo', 'fi-clase', 'fi-split', 'lote-meta', 'esc', 'rg-tipo', 'an-panel', 'push-av', 'imp-file', 'imp-ok', 'imp-fut', 'imp-cat', 'imp-sub', 'imp-gtj', 'imp-gq', 'imp-gusd', 'imp-usd', 'pc-cat', 'f-cuotas', 'f-tasa', 'f'].includes(el.dataset.on) && !(el.dataset.on === 'f' && el.tagName === 'INPUT')) ON[el.dataset.on](el); });
document.addEventListener('input', e => { const el = e.target.closest('[data-on]'); if (el && (el.dataset.on === 'f' && el.tagName === 'INPUT' || el.dataset.on === 'f-monto')) ON[el.dataset.on](el); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && (S.f || S.fi)) { cerrarSheet(); return; }
  // Movimientos en la computadora: flechas para recorrer la tabla y Enter para editar (como una bandeja).
  if (S.view === 'importar' && S.imp && S.imp.estado === 'revisar' && !S.f && !S.fi && esPC() && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || '') && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const n = S.imp.grupos.length, i = S.impSel || 0, j = e.key === 'ArrowDown' || e.key === 'j' ? i + 1 : e.key === 'ArrowUp' || e.key === 'k' ? i - 1 : -1;
    if (j >= 0 && j < n && j !== i) { e.preventDefault(); S.impSel = j; vImportar(); }
    return;
  }
  if (S.view === 'analisis' && S.an && (S.an.tab || 'activos') === 'activos' && !S.f && !S.fi && esPC() && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || '') && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const L = S.anVis || [], i = L.indexOf(S.an.id), j = e.key === 'ArrowDown' || e.key === 'j' ? i + 1 : e.key === 'ArrowUp' || e.key === 'k' ? i - 1 : -1;
    if (j >= 0 && j < L.length && j !== i) { e.preventDefault(); S.an.id = L[j]; vAnalisis(); $('.ant tr.sel')?.scrollIntoView({ block: 'nearest' }); }
    return;
  }
  if (S.view !== 'movs' || S.f || S.fi || !esPC() || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || '') || e.ctrlKey || e.metaKey || e.altKey) return;
  const L = S.movVis || [], i = L.indexOf(S.movSel);
  if ((e.key === 'ArrowDown' || e.key === 'j') && i < L.length - 1) { e.preventDefault(); S.movSel = L[i + 1]; vMovs(); $('.movt tr.sel')?.scrollIntoView({ block: 'nearest' }); }
  else if ((e.key === 'ArrowUp' || e.key === 'k') && i > 0) { e.preventDefault(); S.movSel = L[i - 1]; vMovs(); $('.movt tr.sel')?.scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter' && S.movSel) { const m = S.d.movs.find(x => x.id === S.movSel); if (m) { e.preventDefault(); abrirForm(m); } }
});
// Plegables con data-plg: quedan abiertos o cerrados entre redibujos.
document.addEventListener('toggle', e => { const d = e.target; if (d && d.dataset && d.dataset.plg) { (S.plg || (S.plg = {}))[d.dataset.plg] = d.open; const v = d.querySelector(':scope>summary .alin-v'); if (v) v.textContent = d.open ? 'Ocultar' : 'Ver'; } }, true);
// Al cruzar el ancho de la computadora, la vista cambia de diseño.
if (typeof matchMedia === 'function') matchMedia('(min-width:980px)').addEventListener?.('change', () => { if (S.d) render(); });
document.addEventListener('dragover', e => { if (e.target.closest('#drop')) { e.preventDefault(); $('#drop').classList.add('over'); } });
document.addEventListener('drop', e => { if (e.target.closest('#drop')) { e.preventDefault(); const fs = e.dataTransfer.files; if (fs.length) ON['imp-file']({ files: fs }); } });

/* ───────── Arranque ───────── */
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const habia = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // Tocar una notificación con la app abierta: el service worker pide ir a la vista del aviso.
  navigator.serviceWorker.addEventListener('message', e => { if (e.data?.ir && irHash(e.data.ir) && S.d) { render(); scrollTo(0, 0); } });
  // La app abre desde el caché: cuando se instala una versión nueva, se avisa para recargar.
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!habia || S.versionNueva) return; S.versionNueva = true; if (S.view === 'mes') render(); toast('Hay una versión nueva de la app', { txt: 'Actualizar', fn: () => location.reload() }); });
}
// Al volver a la app (o al recuperar la señal): subir lo pendiente y traer lo que cargó el otro celular.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !S.conf || !S.d) return;
  navigator.serviceWorker?.getRegistration?.().then(r => r?.update()).catch(() => {});
  if (Date.now() - S.cargadoEn > 60000) cargar(true); else if (S.cola.length) procesarCola();
});
window.addEventListener?.('online', () => { if (S.d) cargar(true); });
// Con la app abierta: cada 20 s pregunta al servidor si hubo cambios (consulta liviana) y, si los hubo, baja todo.
// Así lo que carga o cierra el otro celular aparece solo, sin tener que salir y volver a entrar.
async function revisarCambios() {
  if (document.visibilityState !== 'visible' || !S.conf?.url || !S.d || procesando || S.cargando || S.imp?.estado === 'leyendo') return;
  if (document.activeElement?.matches?.('input, textarea, select')) return; // no refrescar mientras escriben
  if (S.cola.length) { procesarCola(); return; }
  try { const n = await api('cambio'); if (n && n !== S.d.cambio) { S.cargando = true; try { await cargar(true); } finally { S.cargando = false; } } } catch (e) {}
}
if (!window.FF_PRUEBAS) setInterval(revisarCambios, 20000);
/**
 * Un PDF o una imagen compartidos con la app desde el banco o el mail (share_target del manifiesto): el service worker los dejó en un
 * caché propio, en el celular. Se cargan en la importación, como si se hubieran elegido a mano, y se borran de ahí.
 */
async function recibirCompartidos(cs) {
  cs = cs || (typeof caches !== 'undefined' ? caches : null); if (!cs) return 0;
  const c = await cs.open('ff-compartidos'), fs = [];
  for (const k of await c.keys()) {
    const r = await c.match(k);
    if (r) { const b = await r.blob(), nom = decodeURIComponent(r.headers.get('X-Nombre') || 'compartido'); fs.push(new File([b], nom, { type: b.type || r.headers.get('Content-Type') || '' })); }
    await c.delete(k);
  }
  if (!fs.length) return 0;
  S.view = 'importar'; if (S.d) render();
  ON['imp-file']({ files: fs });
  return fs.length;
}
const compartido = /[?&]compartido=1/.test(location.search);
const cache = store.get('data', null);
if (window.FF_MOCK) { S.conf = S.conf || { url: 'mock', token: 'mock', persona: 'Demo' }; }
if (irHash(location.hash) || compartido) try { history.replaceState(null, '', location.pathname + location.search.replace(/[?&]compartido=1/, '')); } catch (e) { /* file:// no deja cambiar la dirección */ }
if (!S.conf) vSetup();
else { if (cache) { S.d = cache; reindex(); render(); } const pc = cargar(true); if (compartido) (S.d ? Promise.resolve() : pc).then(() => recibirCompartidos()).catch(() => toast('No se pudo abrir el archivo compartido')); if (!window.FF_PRUEBAS) { setTimeout(refrescarPush, 8000); setTimeout(cargarCedears, 9000); } }
// Solo para las pruebas automáticas (privado/herramientas/probar-app.js); en el celular no existe FF_PRUEBAS.
if (window.FF_PRUEBAS) Object.assign(window.FF_PRUEBAS, { tagsMov, revisarCard, avisosMesCard, avisosMailCard, avisosQueNoVinieron, confirmarAviso, aprenderDeAviso, estTxt, usdProvisoriosA: () => usdProvisorios(), S, tcMep, aporteMes, aporteCard, aporteMesLinea, controlAporte, respaldoDe, cuotasProx, previsiblesDe, loteEscenario, lotePlanH, cuentaAporte, politicaLeer, motorCtxSync, carteraLite, alertasPolitica, politicaCard, politicaHoy, claseLinea, claseLineaEn, fondoPartes, fondoPartesH, politicaAjCard, politicaGuardar, politicaEd, ratioCambio, COBRAR, porCobrarDe, cargosDe, percepComoGasto, efectoPasar, pasarPercepciones, usdProvisorios, revaluo, aplicarRevaluo, pcEstado, impComprasUsd, guardarReintegro, cobrarReintegro, cobrarCard, cargosCard, cargosAnioCard, gananciasDatos, gananciasTexto, gananciasCsv, gananciasCard, deducibles, catsCard, leerCats, pcRender, controlResumen, arqueoDatos, guardarArqueo, tot, ahorroEstimado, avisosCierre, cuotasComprometidas, parsePrecio, fijosPendientes, tjCubre, diarioFormHtml, planMotorDe, planAlPlazo, verParaClaude, cartelFondo, revisarCambios, adivinarTarjeta, quienDeDoc, encolar, renombrarRoles, cargar, procesarCola, guardarMovs, borrarMovs, guardarMes, rol, toast, parseMonto, montoTxt, armarItems, detectarRepetidos, claveComercio, reglaDe, impGuardar, gastosDeEditor, validarIA, armarMovs, mepEn, mepDeMes, reindex, abrirForm, leerForm, validar, balance, controlPN, tjSugerido, cuotasPend, corrimiento, vPatrimonio, cierreCard, ACT, presuDe, gastoPresu, fondosHasta, presupuesto, presuCard, vAnio, vAjustes, vMes, vInversiones, carteraDe, valuar, tenencias, rendMes, rendPeriodo, tir, costosCuenta, rendCard, indicadores, sma, ema, rsi, datosFicha, fichaHtml, fichaCard, smaN, rma, trueRange, dmi, sarParab, superTrend, ichimoku, cciCalc, obvCalc, vwapDesde, perfilVol, fibo, pivotes, semanaDe, agruparVelas, extrasGrafico, velasSub, nivelesHtml, PANELES, panelOk, atrRef, condBono, flujosBono, metricasBono, dias30, familiaSob, pagosProximos, precioBono, bonoCard, abrirBono, guardarBono, addMeses, multiplos, precioSub, fundCard, cargarFund, cagr, tickersSec, evalRegla, txtRegla, reglasInv, evalDiario, resumenDiario, avisosReglas, alertasRegHtml, diarioHtml, abrirRegla, guardarRegla, abrirDiario, guardarDiario, serieSPY, pedirSeries, idsSeries, lecturaTecnica, brechaCedear, listaAnalisis, vAnalisis, abrirSeg, cargarSerie, evalMetas, metasLista, alertasInv, resumenInv, loteEscenario, abrirMeta, guardarMeta, aporteMensual, balanceReciente, invPN, resultadoInvPN, resultadoCuenta, parseCant, guardarFi, abrirOp, abrirSaldos, abrirActivo, fiRender, aplicarOp, resumenIA, quincenaAuto, precioEn, pushCard, irHash, refrescarPush, guardarPush, avisosConNuevos, escenarioBase, escenario, escenariosCard, escP, mesPC, movsPC, movDetalle, analisisPC, varPrecio, inversionesPC, plegarCard, patrimonioPC, impBandejaPC, impGrupoCard, vImportar, ajustesPC, vAjustes, tapar, ocultar: v => { OCULTO = !!v; }, encolar, vencMesCard, vencCard, vencValidos, leerVenc, presuTabla, cierreCard, claudeMesCard, ratioLista, ratioHint, cedearesParecidos, tickerBymaHint, claseSugerida, analisisDetalle, claseAn, subUsable, avisosCedears, activoSugerido, alertasInv, verDe, verChip, veredictoCard, anotarConPlan, avisarConMotor, motorCtxSync, resumenVer, nivelLocal, canjeMes, ordenCedear, ordenDe, motorSalida, usdEnCuentas, recibirCompartidos, cuotasContado, tasaCuotas, gastoRealDatos, gastoRealCard, serieVencida, ruedasEntre, TIPOS_REGLA, AVISOS_PUSH });
}
