# Finanzas Familia — guía para Claude Code

App de finanzas personales de una familia (dos personas). La usan todos los días desde dos Android. Hablá siempre en español rioplatense.

## Arquitectura

```
docs/            App web instalable (PWA). HTML + CSS + JS sin dependencias ni build.
                 Se publica sola con GitHub Pages (rama main, carpeta /docs):
                 https://pabloscevola.github.io/finanzas-familia/
                 docs/nucleo.js: cálculos que comparten la app y el servidor (indicadores, reglas, bonos, tenencias,
                 recordatorios). Va sin "?." ni "??" para que ande en Apps Script; cambiarlo cambia los dos lados.
privado/         NO está en git (.gitignore). Servidor, datos y notas personales.
  backend/       Servidor en Google Apps Script (Code.gs y nucleo.js, copia de docs/nucleo.js) + configuración de clasp.
  NOTAS.md       IDs, URLs, contexto de la familia, decisiones y pendientes. Leelo al empezar.
  herramientas/  Vista previa con datos reales y prueba del servidor sin Google.
```

- **Base de datos:** una Google Sheet con estas pestañas: Movimientos, Meses, Fijos, Patrimonio, PatrimonioValores, Cotizaciones, Config, Resumenes, InvCuentas, Activos, Operaciones, Saldos, Precios, Seguimiento, Diario, Fichas, Dispositivos, Veredictos, VeredictosHist, MotorCorridas y Uso. La planilla nunca se usa como interfaz.
- **Servidor:** una app web de Apps Script que responde JSON por `doPost`. Recibe `{token, accion, args, persona}`, y la app manda el body como `text/plain` para evitar el preflight de CORS. Las acciones están en `ACCIONES` dentro de Code.gs.
- **Claude:** el servidor llama a la API de Anthropic con `UrlFetchApp`, usando la clave guardada en la propiedad `ANTHROPIC_API_KEY`. Lo hace en `iaInterpretar` (texto o voz → movimientos), `iaLeerResumen` (PDF o imagen de un resumen → renglones), `iaAnalizar` (análisis del mes), `iaDiagnosticoInv` (diagnóstico de la cartera) e `iaFichaActivo` (ficha de un activo, con búsqueda web). El modelo y el esfuerzo de cada tarea (carga, resúmenes, análisis y, para la Etapa 2, inversiones) se guardan en `Config.modelos`, se editan en Ajustes y tienen valores por defecto en `MODELOS_DEF`. `iaInterpretar` e `iaLeerResumen` piden la salida con esquema (`output_config.format`; si el modelo no la acepta, se pide sin ella) y cada llamada deja una fila en la pestaña Uso (tarea, modelo, tokens, segundos y, en los resúmenes, si cerró al primer intento; sin el contenido).
- **Dólar:** sale de dolarapi.com, con caché de 1 h y una copia diaria en la pestaña Cotizaciones.
- **App:** guarda los últimos datos en `localStorage` y escribe de forma optimista. Si el servidor falla, revierte el cambio y avisa.

## Reglas

1. **En el repositorio no van datos personales.** Nada de montos, nombres, IDs de planillas, URL del servidor, token ni claves. El repositorio es público porque GitHub Pages lo necesita.
2. **Nunca escribir ni mostrar** el token de la app ni la clave de Anthropic. Si hace falta, se le pide a la persona que la pegue.
3. Cada vez que cambies `docs/`, subí la versión de `VERSION` en app.js y el nombre del caché en sw.js, para que los celulares se actualicen. La excepción es `docs/fund/`: los datos que actualiza el proceso semanal, que el service worker pide primero a la red. Ese proceso hace commits en main, así que antes de trabajar corré `git pull --rebase`.
4. El servidor se publica con clasp: primero `sh privado/herramientas/clasp-push.sh` (copia docs/nucleo.js al servidor y hace `clasp push`) y después `clasp deploy -i <ID de implementación>`. Si cambiás nucleo.js, publicá el servidor antes que la app. Hay que usar **siempre el mismo ID de implementación** (está en privado/NOTAS.md) para que la URL no cambie.
5. Los cambios en el formato de las pestañas tienen que mantener compatibilidad con los datos que ya existen. Fechas y cuotas se guardan como texto (`escribir_` les pone formato `@`).
6. La app tiene una CSP estricta en `docs/index.html`: solo archivos propios, sin scripts ni hojas de estilo en línea (se permiten los atributos `style`), y conexiones solo con Apps Script. La tipografía Inter está en `docs/fonts/` y la librería de Firebase Messaging, en `docs/vendor/`; la CSP suma a propósito los dos dominios de registro de Firebase. Si hace falta otro dominio, hay que sumarlo a la CSP a propósito; no se cargan recursos de terceros.
7. Antes de publicar, probá: `node --check` en app.js, nucleo.js y Code.gs, la vista previa con datos reales, la prueba del servidor y la de la app, y, si tocaste `tools/sec-balances.js`, `probar-sec.js` (ver privado/herramientas). `clasp-push.sh` no acepta opciones: cualquier forma de correrlo sube el servidor.

## Postura: veredictos, sin aclaraciones

- La decisión de inversión es de la familia. Ni en las respuestas de Claude Code ni en la app (textos, prompts de Claude) van aclaraciones como "no es asesoramiento", "consultá a un profesional", "asesor matriculado" o "depende de tu perfil".
- Cada activo tiene un veredicto en cada plazo (corto, mediano y largo), para que la familia elija en cuál entrar o si no entra: COMPRAR / ACUMULAR, MANTENER, ESPERAR CONFIRMACIÓN o VENDER / REDUCIR (lo que no está en la cartera y da mal: EVITAR, "no entrar"). Cada plazo lleva puntaje por bloque, tesis (a favor y en contra), niveles (entrada, objetivo, invalidación, R/B), tamaño por riesgo y lo que lo cambiaría. La lista de seguimiento no tiene plazo; la posición del diario sí (el plazo del plan con que se entró). El corto plazo es solo información (en el backtest no dejó ganancia después de costos): fuera de la cartera el plazo principal sale de mediano y largo, la app lo dice al anotar un plan de corto y sus compras no avisan al celular.
- El veredicto lo da un motor de reglas determinístico, `docs/motor.js` (diseño en privado/analisis/MOTOR-propuesta-fable.md, decisiones y parámetros en privado/NOTAS.md, "Motor de veredictos"). Es la única fuente: la app, el servidor, Claude en la app y Claude Code usan el mismo código y la misma configuración (`Config.motor`, con versión). Lo calcula y guarda el servidor una vez por día, con cierres; los celulares muestran lo guardado.
- Claude explica y argumenta el veredicto, y suma noticias y riesgos. No lo reemplaza: si ve otra cosa, lo dice como discrepancia ("el motor dice X; yo veo Y por Z") y propone el cambio de regla.
- Si faltan datos, el veredicto es ESPERAR CONFIRMACIÓN, con la lista de lo que falta.
- Cambiar una regla, un corte o un peso sube la versión del motor y pasa por el backtest antes de publicarse.
- Para evaluar un activo o auditar el motor, usá la skill `evaluar-activo` (`.claude/skills/evaluar-activo/SKILL.md`).

## Diseño

Estilo panel tipo Stripe. Acento índigo (`--acc`), fondo gris azulado claro, tarjetas blancas con borde de 1px. El modo claro u oscuro es automático, con `light-dark()`. La tipografía es Inter con cifras tabulares. El verde y el rojo se usan solo para positivo y negativo. En la computadora la navegación es una barra lateral y en el celular va abajo. En la computadora (desde 980 px, con `esPC()`) cada pantalla tiene su versión: pocas cifras arriba (`.stat.kpi4`), lista o tabla con el detalle al costado (Linear y Stripe) y lo avanzado plegado (`details.plg`, Notion); el celular no cambia. Los tokens están al principio de `docs/styles.css`; reutilizalos y no inventes colores nuevos.

## Funciones actuales (Etapa 1)

- **Carga rápida:** a mano, por voz (Web Speech API, es-AR) o con texto libre que interpreta Claude. Las cuotas se generan solas.
- **Resúmenes:** se pueden subir varios archivos juntos y la tarjeta se detecta sola. Se controla que cierre cada resumen (saldo anterior + cargos − créditos = total, en pesos y en dólares por separado) con una aclaración de Claude cuando hace falta, se detectan repetidos (iguales o desglosados en 2 a 4 movimientos; también entre los archivos de la misma tanda y contra la pestaña Resumenes por cierre y total; el mismo cargo en otra tarjeta queda tildado con una nota, y lo igual con otro medio de pago o de otra persona, con la pregunta) y se aprenden reglas de comercio → categoría (también por subcategoría). La app aplica la regla después de Claude y la regla manda: la clave es el comercio sin el procesador de pago, números ni sucursal (`claveComercio`; primero dos palabras, después una y después la clave vieja). Una fecha posterior al cierre se corrige con el año anterior si cae en los 60 días previos, o queda marcada. Una percepción RG 5617 (clase "percepcion"; manda la descripción) no es gasto: se guarda con el tipo `cobrar` hasta su devolución, que se empareja por importe, y sigue dentro del control del resumen. La compra de dólares de un extracto propone revaluar los consumos en dólares de ese resumen, con confirmación.
- **Mes:** presupuesto por categoría con semáforo (desde 2027 por año en `Config.presupuestos`: topes por mes y fondos anuales con provisión de 1/12; las cuotas de compras anteriores al presupuesto quedan fuera del tope), fijos para confirmar (un fijo queda confirmado con su movimiento o si los de su subcategoría y persona suman al menos el 60% de su monto: `fijosPendientesDe` de nucleo.js), lista de cierre (las tarjetas las tilda solo la importación del resumen que cubre el mes; al cerrar, aviso si un medio de pago quedó debajo de la mitad de su promedio o falta un fijo), arqueo de efectivo (lo no anotado va a un solo movimiento "Efectivo sin detallar", `origen arqueo:YYYY-MM`, grupo Esenciales y fuera de los topes; el contado queda como saldo del renglón de efectivo del balance), ahorro provisorio con estimado mientras falte el resumen de alguna tarjeta (`ahorroEstimado`, también para la revisión de mitad de mes), cuotas ya comprometidas, ítems para revisar y análisis con Claude. "Ya lo pagué" en un vencimiento con fijo ofrece cargar el fijo. "Por cobrar" (plegada): percepciones pendientes, reintegros esperados que anota la persona (bajan el gasto del mes en que se pagó y quedan por cobrar), las percepciones que estaban como gasto para pasarlas mes por mes (un mes cerrado se reabre a mano) y los consumos en dólares con el dólar provisorio; los movimientos `cobrar` (`COBRAR` y `porCobrarDe` de nucleo.js) no entran en gastos ni ingresos. "Cargos que se repiten" (`cargosDe` de nucleo.js: 3 de los últimos 4 meses, por comercio o por subcategoría, persona e importe parecido): avisa si uno sube más que la inflación (`Config.ipc` más 3 puntos; con el IPC sin publicar usa el último y lo dice), si es nuevo, si no vino o si vino dos veces.
- **Año:** gráfico de ingresos contra gastos, ahorro acumulado y tabla por categoría. Las cifras de arriba y los promedios usan solo meses cerrados que no estén excluidos; los abiertos van aparte. Un mes sin cerrar se valúa con el MEP de su último día (`mepDe`). Plegadas: los cargos que se repiten (importe de hoy, variación a 3 y 6 meses contra la inflación y total por año) y "Para Ganancias" (movimientos del año de las subcategorías marcadas como deducibles, con total por concepto, más las percepciones sin devolver; copiar y CSV; la app no calcula el impuesto).
- **Patrimonio:** balance al cierre de cada mes (desde `Config.patrimonio.desde`):
  - activo: disponibilidades, inversiones, créditos y bienes, más lo que está por cobrar (calculado con los movimientos);
  - pasivo: saldo a pagar de cada tarjeta en $ y US$, sugerido con la pestaña Resumenes; cuotas a vencer calculadas con los movimientos; otras deudas;
  - patrimonio neto y financiero en pesos y US$ MEP;
  - control cruzado contra el ahorro del mes (diferencia de cambio, cuotas y cobros de fin de mes);
  - fondo de emergencia medido con la liquidez neta (meta en `Config.metas`).
- **Inversiones (Etapa 2, fases 1, 2, 4 y 5):**
  - cuentas por operaciones (pestaña Operaciones) o por saldos de fin de mes (pestaña Saldos);
  - las tenencias se calculan, y el efectivo son los activos ARS y USD;
  - precios diarios en la pestaña Precios: BYMA (data912), cripto (Coinbase) y FCI (ArgentinaDatos), los trae `actualizarPrecios`, que corre con la cotización de las 19 h;
  - resultado del mes en US$; rendimiento del mes, del año y desde el inicio, con TWR (Modified Dietz encadenado) y TIR, la descomposición de la ganancia y los pesos reales (IPC en `Config.ipc`, lo trae `actualizarIPC_`);
  - costo promedio ponderado (PPP) con resultado realizado y no realizado en las cuentas por operaciones;
  - metas (`Config.metas.lista`): emergencia, gastos previsibles, largo plazo y otras, respaldadas con porcentajes de renglones del balance (sin pasar del 100%), con aporte mensual necesario y el escenario de la venta del lote;
  - alertas de concentración y liquidez con umbrales editables (por defecto `UMBRALES_DEF` de nucleo.js, los mismos en los dos lados) y diagnóstico con Claude (`iaDiagnosticoInv`), que dice qué haría con la cartera;
  - las cuentas conectadas reemplazan su renglón del balance y suman "Resultado de inversiones" al control cruzado.
- **Análisis (Etapa 2b, fases A1 y A2):**
  - lista de seguimiento (pestaña Seguimiento, sin plazo: el motor evalúa los tres) más los activos de la cartera;
  - historial de 10 años con `serieActivo(id, anios)`: data912 (BYMA), Yahoo para la acción en EE. UU. (data912 de respaldo, solo cierre) y Coinbase, con CoinGecko de respaldo; la caché va en pedazos;
  - las acciones argentinas también vienen en US$ al CCL de cada día (`usd`, con el CCL de ArgentinaDatos) y los indicadores y las alertas usan esa serie (`serieIndicDe`); en cripto no entra la vela del día, que cierra a las 21 h;
  - data912 no corrige los splits de las acciones argentinas (YPFD, 10 a 1 en agosto de 2026): el servidor los corrige con `corregirSerie` de nucleo.js (las fechas salen de Yahoo `TICKER.BA`; sin Yahoo, un salto de un día de 3 a 100 veces que se sostiene), saca los cierres sueltos y el gráfico lo dice;
  - las acciones de BYMA están en `docs/fund/cedears.json` (`acciones`, del proceso de los lunes): al sumar una, la app la reconoce como acción argentina y, si es el ticker del ADR (YPF en lugar de YPFD) o uno que BYMA no tiene, sugiere el correcto (`ADR_AR` y `accionesParecidas` de nucleo.js); en Análisis, "Cambiar por YPFD". Las especies en dólares (D) y cable (C) se sacan con una sola regla, `basesBYMA` de nucleo.js, que usan la app, el servidor y los dos procesos de los lunes (con la lista de cedears, un programa como BAC o BBD no es especie);
  - velas o línea en diario, semanal y mensual (las semanales y mensuales se arman en la app);
  - medias simples o exponenciales, Bollinger, Ichimoku, SAR, SuperTrend, VWAP anclado, perfil de volumen, Fibonacci y pivotes sobre el precio; abajo, RSI, MACD, estocástico, CCI, Williams %R, ADX, ATR u OBV (fórmulas de TradingView);
  - indicadores y una lectura en frases; el veredicto lo da el motor (ver Postura);
  - en los cedears, la acción en EE. UU. en US$ y la brecha contra el MEP (Activos.ratio y Activos.subyacente);
  - lista oficial de cedears de Comafi (`tools/cedears-comafi.js`, en el mismo proceso de los lunes que los balances) en `docs/fund/cedears.json`, con un ratio estimado por precios para todo lo que cotiza en el panel de BYMA con precio en EE. UU. y no está en ella (`estimados`). Cada lunes compara el ratio oficial con el implícito (CCL de ArgentinaDatos × acción en EE. UU. de data912 o Yahoo / cedear en pesos): si difiere más de 10%, hubo operaciones y redondeado da otro número, el programa queda `dudoso` con `rOficial`, `imp` y `desde`, y `r` pasa a ser el implícito redondeado (el ratio a usar); la lista de la semana va en `dudosos` y todo cambio del ratio a usar, en `cambios`. Las acciones de EE. UU. renombradas que Comafi tiene con el ticker viejo van en `RENOMBRADOS` (GOLD → B). Si data912 o ArgentinaDatos no responden, no se pisa el archivo. La app completa ratio, nombre y acción en EE. UU. al sumar un cedear, avisa en Inversiones si el ratio cargado no coincide con el ratio a usar, dice "El ratio de X cambió el dd/mm: revisá la cantidad" en Inversiones y en Análisis si X está en la cartera o en el seguimiento y cambió en los últimos 60 días o es dudoso (`ratioCambio`), y en Análisis avisa si la brecha pasa del 15%.
- **Bonos (Etapa 2b, fase A2):**
  - cronogramas de los soberanos en dólares del canje 2020 (`BONOS_SOB`) y condiciones a mano para ON y letras (`Config.bonos`);
  - TIR, duration modificada, paridad, valor técnico y flujo de pagos (30/360; el precio de BYMA ya trae los intereses corridos y no se le suman; un precio cargado a mano sin corridos se marca en las condiciones del bono, `Config.bonos[id].precioLimpio`);
  - aviso en Inversiones de los pagos de la cartera en los próximos 15 días.
- **Balances (Etapa 2b, fase A3):**
  - la SEC rechaza los pedidos desde Apps Script, así que los baja un proceso de GitHub Actions (`.github/workflows/balances-sec.yml` con `tools/sec-balances.js`, los lunes);
  - toma los 10-K y 10-Q de las empresas con cedear en BYMA y deja un resumen por empresa en `docs/fund/TICKER.json` (últimos doce meses, último balance, diez ejercicios y la fecha de presentación del último informe, `filed`);
  - el universo sale del panel de cedears de data912 con la acción en EE. UU. de `cedears.json` (DISN → DIS); si un ticker tiene más de un CIK, el que tiene más 10-K y 10-Q, y la historia de una sociedad anterior se une con `PREDECESORES` (XOM, que pasó a una sociedad nueva en 2026);
  - las acciones (`accionesFuente`) son, en orden: el dato de portada si no tiene más de 120 días al cierre del último balance; el promedio diluido del último período; las del último balance que las informa (hasta 400 días); y, si todo lo de la SEC es más viejo (Visa, Berkshire), las del último balance según Yahoo (Berkshire, pasada a clase B). Si Yahoo no responde, queda el dato viejo con `acciones.vieja`. Los splits posteriores al dato se corrigen con los de Yahoo, también cada semana sin informe nuevo (`acciones.split` y `splitFecha`);
  - el mail de contacto que pide la SEC es el secreto del repositorio `SEC_CONTACT`;
  - la app lee esos archivos y calcula los múltiplos con el precio del día. El P/E (capitalización / ganancia neta) y el crecimiento usan la ganancia neta, porque la ganancia por acción informada no se corrige por splits.
- **Alertas y diario (Etapa 2b, fase A4):**
  - alertas con reglas que define la persona (`Config.reglasInv`): precio, variación, caída desde el máximo, RSI, medias y TIR; se evalúan en la app;
  - diario de posiciones (pestaña Diario): tesis, stop, objetivo y revisión;
  - métricas en US$ (aciertos, relación ganancia/pérdida, factor, R) y comparación con el S&P 500 (`SERIES_REF`); una posición anotada con el plan del motor mide el riesgo, el stop y el objetivo en dólares (el stop vigente del veredicto guardado), no en pesos.
- **Ficha de un activo (Etapa 2b, fase A5):**
  - `iaFichaActivo(id, datos)`: Claude resume lo que calcula la app (técnica, balances, bono, posición) y busca noticias en la web, con las fuentes citadas;
  - usa la búsqueda básica (`web_search_20250305`), porque la de filtrado dinámico devuelve el texto sin citas;
  - la última ficha de cada activo queda en la pestaña Fichas;
  - empieza con la postura, una línea por plazo (la del motor, que la app manda en los datos), y suma niveles y qué la cambiaría.
- **Notificaciones (fases N1 y N2):**
  - con Firebase Cloud Messaging: la app registra el celular (`savePush`, pestaña Dispositivos) y cada uno elige sus avisos en Ajustes;
  - el servidor manda con la API HTTP v1 (`enviarPush_`, permiso `firebase.messaging`) y el service worker muestra el aviso;
  - `avisosDiarios_` corre con la cotización de las 19 h: alertas de reglas (cuando empiezan a cumplirse, con el historial del día), pagos de bonos (hasta 5 días antes), revisión del diario, mes sin cerrar (días 5, 10 y 15), fijos sin confirmar, resúmenes de tarjeta que faltan cargar, una percepción sin devolver después de dos resúmenes de su tarjeta y vencimientos desde unos días antes; la revisión de mitad de mes la dispara `analisisQuincena`;
  - `avisosManana` corre a las 9 h (el disparador lo crea `cotizacionDiaria` si falta): los vencimientos del día, o del hábil anterior si caen en fin de semana o feriado (ArgentinaDatos);
  - vencimientos (`Config.vencimientos`, con `Config.vencPagados`): mensuales, anuales o únicos, con un fijo asociado opcional; las tarjetas salen del vencimiento del último resumen y del próximo impreso (`Resumenes.proxVencimiento`) y avisan solo al titular; el cálculo está en `vencimientosDe` y `avisosVencDe` de nucleo.js;
  - cada aviso sale una vez: lo avisado queda en la propiedad `AVISOS_ESTADO` (se olvida a los 120 días);
  - dicen lo justo, sin montos.
- **Escenarios (Etapa 3):** en Año, el mes de hoy (promedio de los últimos tres meses cerrados, sin aguinaldo, o el presupuesto del año) contra un escenario con horas extras, suba del dólar, traslado a precios y ajuste de sueldos editables: ingresos, gastos, ahorro en pesos y en US$, meses de fondo de emergencia y patrimonio financiero según lo que está en dólares o sigue al dólar. Los supuestos se guardan en el celular. Mide; no pronostica.
- **Revisión de mitad de mes:** desde el día 16, la primera app que abre pide `analisisQuincena` y el texto queda en `Config.analisisAuto`.
- **Ajustes:** quién usa el celular, presupuestos, fijos, medios de pago y tarjetas editables (si se renombra uno, se corrigen los movimientos que lo usan), categorías (con la marca "deducible de Ganancias" por subcategoría), reglas aprendidas, fin de mes (sueldos y débitos de ciertos comercios cobrados desde el día 25 cuentan para el mes siguiente, en `Config.mesSiguiente`), modelo de Claude por tarea y exportación a CSV.

## Próximas etapas

- **Motor de veredictos** (ver Postura): F0 hecha (app 1.36.0). F1 hecha (app 1.37.0, motor 1.0.0): `docs/motor.js` compartido (empresa, financiera, índice, cripto, acción argentina y stablecoins), evaluación diaria sobre la cartera y el seguimiento en su propia ejecución (`correrMotor`, que `cotizacionDiaria` programa un minuto después; la última corrida, con tiempos por paso, fallas o error, queda en `Config.motorCorrida`); las fechas de resultados las deja en `docs/fund/resultados.json` (el ticker con guion, BRK-B, como los balances) otro proceso de GitHub Actions (`.github/workflows/resultados.yml` con `tools/resultados-nasdaq.js`, de lunes a viernes), porque Nasdaq no responde a Google y `UrlFetchApp` espera sin límite (pestañas Veredictos y VeredictosHist, aviso "veredictos"), tarjeta primera en el detalle de Análisis, columna en la lista y en Inversiones, "Anotar en el diario con este plan" y "Avisarme" (reglas `cierre_bajo` y `cierre_sobre`), y `tools/motor-cli.js` para Claude Code. Motor 2.0.0 (app 1.38.0): los tres plazos a la vez, cada uno con su memoria, plan, stop y tamaño (las reglas de cada plazo no cambiaron); el principal es el de la posición del diario, en la cartera el de `Config.motor.horizonteDef` y fuera de ella el mejor para entrar; un aviso por activo y día con los plazos que cambiaron. Motor 2.1.0 (app 1.40.0), con backtest: los ETF dan COMPRAR / ACUMULAR solo si son índices amplios (`PARAM.indicesAmplios`) o tienen tendencia de fondo positiva (factor T1); si no, ESPERAR / MANTENER; los inversos, apalancados y de volatilidad (`PARAM.etfNoIndice`) dan EVITAR / REDUCIR; el riesgo abierto se mide en dólares contra el stop del plan; el fondo de emergencia es el último motivo que frena una compra (cartel en Inversiones y Análisis mientras no exista `Config.motorCtx`); el corto plazo es solo información; un cambio de versión del motor no avisa (salvo una venta). Etapa 4 (servidor @49, solo servidor): un día sin serie (Yahoo y su respaldo caídos, acción argentina sin CCL, cripto sin fuente) conserva el veredicto y la memoria del motor y no escribe historia; si Yahoo no responde, las velas completas de la caché más el cierre de data912 (sin caché, no hay plan); una serie de Coinbase cortada o vieja no se usa ni se guarda; las referencias llevan su fecha y una vieja cuenta como faltante; a las 19 h el CCL se pide de nuevo y una vela posterior al último CCL no entra; se guarda cada 10 activos, del más viejo al más nuevo, y `retomarMotor` (disparador de respaldo, 10 minutos) sigue con lo que falte; el motor corre aunque falle dolarapi; un aviso que no sale queda pendiente; las propiedades de avisos se parten en pedazos de menos de 9 KB. Registro: una fila por corrida en MotorCorridas (fallas con motivo, fuente de cada serie, referencias con fecha) y VeredictosHist con `horizontes` [estado, puntaje, base, motivo] y columnas nuevas al final (plan y tamaño de cada plazo, cartera, diario, riesgo abierto, cedear en pesos, CCL, brecha, balance, resultados, versión de `Config.motor`, fuente). Después: SEC versión 3 (fecha de presentación, trimestres, sector, 20-F), backtest por fecha y bonos, letras, ON y FCI.

- **Etapa 2 (enero):**
  - inversiones por cuenta y por operación: compra, venta, dividendo, renta y comisión;
  - lectura de comprobantes del broker en PDF;
  - valuación diaria;
  - rendimiento en US$, separando aportes de ganancias;
  - metas de ahorro: emergencia, gastos previsibles, largo plazo y venta de un lote;
  - alertas de liquidez y concentración.

  Las cuentas y el detalle están en privado/NOTAS.md; el diseño, en privado/ETAPA2-diseno.md.
- **Etapa 3:**
  - escenarios: sin horas extras o con un salto del dólar (hechos; ver Escenarios);
  - recordatorios y vencimientos (hechos: fijos sin confirmar, resúmenes de tarjeta y vencimientos; ver Notificaciones);
  - importes ocultos (hecho: el ojo de arriba, `OCULTO` en app.js) y entrada con huella o PIN (decidida, falta hacer: ver privado/NOTAS.md);
  - comparación interanual.
