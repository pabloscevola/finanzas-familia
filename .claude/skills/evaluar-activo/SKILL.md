---
name: evaluar-activo
description: Evaluar un activo (cedear, acción argentina, ETF, cripto, bono, letra, ON, FCI) con el método del motor de veredictos de la app, o auditar el motor (reglas, cortes, pesos, niveles, datos). Usar cuando se pide opinar sobre comprar, vender, mantener o esperar un activo, revisar un veredicto, cambiar una regla del motor o contrastar los datos de la app con otra fuente.
---

# Evaluar un activo o auditar el motor de veredictos

La decisión es de la familia y la salida siempre toma postura, **en los tres plazos** (corto, mediano y largo): COMPRAR / ACUMULAR, MANTENER, ESPERAR CONFIRMACIÓN o VENDER / REDUCIR (fuera de la cartera, EVITAR) en cada uno, para que la familia elija en qué plazo entrar o si no entra. Sin aclaraciones legales ni "depende de tu perfil".

## Fuente de verdad

- Reglas, cortes y pesos: `docs/motor.js` (`MOTOR.PARAM`) y lo que pisa `Config.motor` (riesgo por operación, calor, costos y el plazo principal de lo que está en cartera sin diario). Esta skill describe el método; los números viven en el código. No recalcules un veredicto con otros umbrales "a ojo".
- Indicadores: `indicadores()` y las demás funciones de `docs/nucleo.js` (fórmulas de TradingView).
- Diseño completo y razones: `privado/analisis/MOTOR-propuesta-fable.md`. Decisiones y parámetros de la familia: `privado/NOTAS.md`, sección "Motor de veredictos".
- **Estado:** el motor está hecho (F1; motor 2.0.0 desde el 12/12/2026, con los tres plazos; motor 2.1.0 desde el 13/12/2026, con la regla de índices y el corto plazo como información; motor 2.2.0 desde el 14/12/2026, con la política de inversión adentro): empresa, financiera, índice, cripto, acción argentina y stablecoins. Bonos, letras, ON y FCI todavía no tienen modelo: para esos, aplicá el método de abajo y decí que es una evaluación con el método, no la salida del motor.
- **Lo que guarda el servidor:** pestaña `Veredictos` (el último de cada activo, con la salida completa en JSON: la del plazo principal y los tres en `horizontes`) y `VeredictosHist` (uno por activo y día, con el estado y el puntaje de cada plazo en `horizontes`).
- **Plazo principal** (el de la lista, la columna y la historia): el de la posición abierta del diario; si no hay, en la cartera el de `Config.motor.horizonteDef` (mediano) y fuera de ella el mejor para entrar. La lista de seguimiento no tiene plazo. Es la referencia para auditar: lo que vio la familia ese día.

## Pasos

1. `git pull --rebase` (el proceso semanal actualiza `docs/fund/`).
2. Datos, con la misma fuente que la app:
   - cedear: velas de la acción en EE. UU. en US$ (Yahoo `v8/finance/chart`), balances en `docs/fund/TICKER.json` y ratio en `docs/fund/cedears.json`;
   - acción argentina: data912 en pesos dividido por el CCL de cada día (ArgentinaDatos `contadoconliqui`), o el ADR en US$; nunca en pesos nominales. El ticker es el de BYMA (YPFD, PAMP, TGSU2, TECO2), no el del ADR (YPF, PAM, TGS, TEO). data912 no corrige los splits (YPFD, 10 a 1 el 03/08/2026): la app, el servidor y `motor-cli.js` los corrigen con `NUCLEO.corregirSerie` (fechas de Yahoo `TICKER.BA` con `events=split`, o el salto de un día de 3 a 100 veces que se sostiene) y sacan los cierres sueltos (03/08/2023 en casi todo el panel). Si armás los datos a mano, hacé lo mismo;
   - cripto: Coinbase, sin la vela del día UTC (cierra a las 21 h de Argentina);
   - bonos: `BONOS_SOB` o `Config.bonos` con `metricasBono`; letras: ArgentinaDatos `/v1/finanzas/letras`.
   Con el motor: correr `node tools/motor-cli.js TICKER [--clase cedear|accion|cripto] [--plazo corto|mediano|largo] [--json]` (muestra los tres plazos y el detalle del principal o del de `--plazo`) en lugar de armar los datos a mano. Usa el mismo `docs/motor.js` y los mismos datos públicos (Yahoo, data912, ArgentinaDatos, Coinbase, CoinMetrics, alternative.me, Nasdaq y `docs/fund/`). No tiene la cartera: el tamaño y las compuertas de concentración, fondo y riesgo abierto los calcula el servidor; si la pregunta es sobre la cartera, partí del veredicto guardado.
   Para auditar una regla: `node privado/herramientas/casos-motor.js` (casos fijos; `--grabar` después de un cambio aprobado, que sube `MOTOR.VERSION`).
3. Contrastar los datos de entrada antes de opinar: último cierre contra una segunda fuente (Yahoo `.BA` para BYMA) dentro de ±2%; cripto contra CoinGecko ±0,5%; ventas, ganancia neta y deuda contra otra fuente ±5%. Si no pasa, decilo: el veredicto queda en duda hasta resolver el dato.
4. Calcular bloques, compuertas, niveles y tamaño (método de abajo) y verificar a mano los 3 factores que más pesan y los niveles contra las velas.
5. Escribir la salida con el formato fijo.

## Método

**Modelo por clase:** empresa (calidad, valuación, tendencia), financiera (bancos y aseguradoras, con otros factores), índice (régimen: COMPRAR / ACUMULAR solo si es un índice amplio de `PARAM.indicesAmplios` o si su tendencia de fondo, el factor T1, es positiva; si no, ESPERAR / MANTENER con el nivel que lo cambia; los inversos, apalancados y de volatilidad de `PARAM.etfNoIndice` dan EVITAR o REDUCIR siempre), acción argentina (calidad reducida, tendencia en US$, país), cripto (tendencia y ciclo), bono en dólares (colchón de cobro, país, valor relativo en la curva, legislación), letra (tasa contra inflación y contra el MEP), ON (TIR contra la tasa de EE. UU., país, paridad), FCI (percentil en su categoría), stablecoin (solo compuertas).

**Puntaje:** cada factor da −2 a +2 con cortes fijos; bloque = 50 × Σ(peso × puntos) / Σ(pesos con dato); total de −100 a +100 con los pesos del modelo y del plazo. Se calcula en los tres plazos, cada uno con su memoria: en corto pesa más la tendencia; en largo, la calidad y la valuación. Un factor sin dato se saca y baja la cobertura; con menos de 60% de cobertura no hay COMPRAR ni ACUMULAR. El corto plazo es solo información (en el backtest no dejó ganancia después de costos): se muestra, pero fuera de la cartera el plazo principal sale de mediano y largo, y un COMPRAR de corto no avisa.

**Factores de empresa:**
- Calidad: rentabilidad del capital invertido, margen operativo contra su mediana de 5 ejercicios, crecimiento de ventas a 3 años, deuda neta / EBITDA, flujo libre / ganancia neta.
- Valuación: rendimiento del flujo libre menos la tasa a 10 años de EE. UU., EV/EBITDA contra su sector (o cortes absolutos), precio por crecimiento. Siempre con capitalización y ganancia neta, nunca con la ganancia por acción informada (no se corrige por splits).
- Tendencia (en US$): régimen contra la media de 200 y su pendiente, fuerza relativa de 12 meses sin el último contra el SPY, cercanía al máximo de 52 semanas.
- Fuera del puntaje, para no contar lo mismo varias veces: RSI, estocástico, CCI, Williams %R, MACD, SAR, SuperTrend, Ichimoku, Bollinger y OBV. Se muestran como contexto. Un RSI alto en tendencia alcista no resta.

**Compuertas** (antes que el puntaje): datos (cobertura o precio viejo), fondo de emergencia, concentración por activo, clase y plataforma, quiebre de calidad, "cuchillo" (tendencia muy bajista), invalidación (cierres bajo el stop del plan), calor (riesgo abierto total) y, con `Config.politica`, política: si la clase del activo (`NUCLEO.claseDe`: índices amplios, acciones elegidas, cripto con IBIT y ETHA, Argentina, oro) está en su máximo o arriba, COMPRAR pasa a ESPERAR y ACUMULAR a MANTENER ("la clase está en su tope", con el número). Con política todo se mide sobre el largo plazo (las cuentas de inversión menos lo asignado a emergencia y a previsibles), una acción tiene su tope (`topes.accion`) y lo que no es una acción no tiene tope propio ni REDUCIR por concentración: lo limita el máximo de su clase, y qué hacer con lo que sobra lo dice la política. Sin política valen los umbrales de antes. Blandas, que pasan COMPRAR a ESPERAR con el disparo escrito: relación riesgo/beneficio menor a la mínima, resultados en 5 ruedas o menos, brecha del cedear sobre el CCL, liquidez insuficiente. Cuando frenan varias a la vez, el motivo que se muestra sigue este orden: concentración, política, clase, cuchillo, calor, calidad, riesgo/beneficio, tamaño, resultados, brecha, liquidez y, al final, el fondo de emergencia. El riesgo abierto de una posición con el plan del motor se mide en dólares (precio de hoy en US$ contra el stop del plan).

**Estabilidad:** puntaje suavizado (media exponencial de 10 ruedas), umbrales distintos para entrar y salir, 3 cierres de confirmación (10 en largo) y permanencia mínima; las compuertas de invalidación, concentración, datos y quiebre actúan en el momento.

**Niveles:**
- soportes y resistencias: racimos de pivotes confirmados (5 velas a cada lado; solo los que ya se confirmaron), medias de 50 y 200, extremos de 52 semanas, perfil de volumen, VWAP anclado y Fibonacci del último tramo semanal, unidos a menos de max(0,5 ATR; 0,75%) y pesados por fuente;
- entrada: retroceso a un soporte fuerte, ruptura confirmada (cierre sobre la resistencia + 0,25 ATR con volumen) o, en tendencia bajista, solo con giro;
- invalidación: mínimo 3 ATR desde la entrada (con stops más cortos los costos se comen el resultado), con tope por plazo (10%, 15% y 25%), por cierre; en largo, bajo el último mínimo semanal y con cierre semanal;
- objetivos: la primera resistencia fuerte a 2R o más y la siguiente;
- relación riesgo/beneficio neta de costos (costos por plataforma en `Config.motor`);
- tamaño: riesgo por operación / distancia al stop, con topes de concentración, clase, plataforma, liquidez, volumen y calor. Con política: lo que le falta a la clase para su máximo (tope `politica`), el tope por acción, y la plataforma por tipo de custodia sobre el patrimonio financiero (broker, cada exchange, todos los exchanges juntos, plataforma que presta).

## Formato de salida

```
**Resumen** en una línea ("Comprar a mediano y largo plazo; esperar a corto plazo.") · modelo · versión del motor (o "método, sin motor")
**Corto / Mediano / Largo plazo:** VEREDICTO · puntaje (suavizado y de hoy) · acción con zona, stop, objetivo y R/B de cada plazo en que se pueda entrar
**Tesis.** A favor: 3 factores con su número. En contra: 3 factores con su número.
**Compuertas activas.** Cuál y qué haría falta para que se levante.
**Niveles.** Del plazo principal (y de los otros donde se pueda entrar): zona de entrada, disparo, invalidación, objetivos 1 y 2, R/B neto, en US$ y en pesos para el cedear.
**Tamaño.** Monto y cantidad, y qué tope lo limitó.
**Qué lo cambia.** Los 3 cambios más cercanos (precio o dato) y a qué veredicto lleva cada uno.
**Datos.** Fuentes, fecha de cada una y resultado del contraste.
```

Si tu lectura difiere del motor: "El motor dice X; yo veo Y por Z", y la regla que cambiarías.

## Auditar o cambiar el motor

1. Proponer el cambio con su motivo y el dato que lo respalda.
2. Subir la versión del motor.
3. Correr el backtest antes y después: retorno posterior por veredicto contra la referencia, cola (probabilidad de perder más de 20% a 6 meses), tasa de acierto y R de los planes, cambios por activo y año.
4. Elegir mesetas y no picos; calibrar solo pesos de bloques y umbrales, nunca los cortes de los factores.
5. Publicar recién con el backtest a favor y anotar el cambio en `privado/NOTAS.md`.

Trampas conocidas de los datos: la ganancia por acción con splits (NVDA), las acciones argentinas en pesos nominales, la vela de cripto abierta a las 19 h, los balances sin fecha de presentación (para el backtest), el universo de cedears de hoy (sesgo de supervivencia) y data912 con precios raros en especies poco operadas.
