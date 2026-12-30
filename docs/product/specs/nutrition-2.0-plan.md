# Nutrición 2.0: plan en cuatro bloques

Fecha: 24/12/2026. Base: `c07c1b71`. Estado: **bloque 1, buscador común del bloque 2 y bloque 4 completo (copiar y plan del día) integrados el 24/12 y el 25/12/2026, falta su QA física; «Para vos» y el bloque 3, sin autorizar**. Este plan no habilita código, migraciones, cambios de servidor ni builds. Origen: las 22 ideas y las decisiones D1–D7 de [nutrition-2.0.md](../research/nutrition-2.0.md), que siguen vigentes. Los números entre paréntesis son los de esas ideas.

Lo que se afirma sobre el estado actual se leyó en el código y en las migraciones del repo. No se consultaron datos de producción ni se probó en el dispositivo. Los ejemplos son ficticios.

## Resumen

| Bloque | Qué resuelve | Servidor | Migración | Tamaño |
|---|---|---|---|---|
| 1. Proteína a lo largo del día (10) | Ver cuándo entró la proteína, no solo cuánta | Ajuste chico | No | Chico |
| 2. Agregar más rápido (1, 2, 17; 3 ya existe) | Un solo lugar para buscar y registrar | MVP: no | MVP: no. «Para vos»: sí | Medio; «Para vos», medio |
| 3. Recetas por porción y unidades caseras (6, 7, 5) | Registrar «una porción» o «150 g cocidos» sin calcular | Sí | Sí | Grande, en tres entregas |
| 4. Plan del día y copiar (8, 4; 9 después) | Repetir y prever sin volver a cargar | Sí | Copiar: función SQL. Plan: tabla y funciones | Grande, en dos entregas |

El orden es el pedido por el PO. El bloque 1 y el MVP del 2 no necesitan migración, así que pueden salir sin esperar a los otros.

**Reglas para todos los bloques**

- Lógica determinista, sin IA.
- Ausente no es cero. Un total con datos faltantes dice «parcial».
- Nada se guarda, fija ni registra sin que la persona lo pida (D2).
- Se conservan los métodos A mano, Rápido, Por cantidad y Plato (D1).
- Pantallas cortas: un dato principal, filas, menús nativos y Liquid Glass solo en controles. El detalle se abre; no se apila.
- Sin colores de bien o mal, sin rachas y sin recomendar qué comer.

---

## Bloque 1. Proteína a lo largo del día (10)

**Estado al 26/12/2026: integrado en main, sin migración; QA física pendiente en [#805](https://github.com/IS03/Ownlevel/issues/805).** La decisión del PO del 25/12 cambió B1-1: «Proteína del día» se abre al tocar Proteína en el resumen superior, incluso si el dato falta. La fila suelta se retiró de la lista de comidas ([#971](https://github.com/IS03/Ownlevel/issues/971), [#972](https://github.com/IS03/Ownlevel/pull/972)). B1-2 y B1-3 conservan su decisión anterior. El resto de esta sección registra el estudio previo.

| Paso | Issue | PR | Qué quedó |
|---|---|---|---|
| Hora de una comida | [#940](https://github.com/IS03/Ownlevel/issues/940) | [#941](https://github.com/IS03/Ownlevel/pull/941) | Una sola regla en `src/lib/nutrition/meal-time.ts`: la usan el día, «Cuándo comés», Explorar por franja, el historial Web e Insights |
| Cargas de hoy | [#947](https://github.com/IS03/Ownlevel/issues/947) | [#948](https://github.com/IS03/Ownlevel/pull/948) | Una comida sin hora elegida (`default_clock`) vale con la hora de carga si cae en su mismo día, venga de Mobile, Web o ChatGPT. Solo queda «Sin hora» la cargada en otro día (decisión del 18/11/2026) |
| Proteína que falta | [#942](https://github.com/IS03/Ownlevel/issues/942) | [#943](https://github.com/IS03/Ownlevel/pull/943) | Explorar y Mis vistas la dejan afuera y dicen «parcial»; «Cuándo comés» avisa en cuántas comidas falta |
| Hoja «Proteína del día» | [#944](https://github.com/IS03/Ownlevel/issues/944) | [#945](https://github.com/IS03/Ownlevel/pull/945) | Fila en el día, hoja con curva y filas por momento |

- El subtotal en los encabezados está hecho y apagado (`PROTEIN_SUBTOTALS_ENABLED`). Se decide en la QA.
- La hoja usa los mismos grupos que la lista del día: el momento declarado y, si falta, el automático que ya se muestra.
- Los conteos de comidas sin dato viajan solo si la app los pide (`missing=1`), porque las apps instaladas rechazan claves nuevas.

**Problema.** El día muestra el total de proteína contra el objetivo. No muestra cómo se repartió: hay que abrir comida por comida y sumar.

**Valor.** Ver de un vistazo en qué momentos entró la proteína y cuánto queda.

**Flujo ideal.** En el día, los encabezados de cada momento suman su proteína: «Almuerzo · P 42 g». Una fila «Proteína del día» abre una hoja con el total, una curva escalonada por hora y cuatro o cinco filas por momento.

**MVP**
- La hoja, armada con las comidas que ya llegan. Sin lecturas nuevas.
- Curva: cada comida sube un escalón a su hora. La línea fina marca el objetivo **del día**, si existe. No hay objetivo por comida.
- Las comidas sin hora no entran en la curva. Van aparte: «Sin hora: 30 g».
- Una comida sin proteína cargada no vale cero: «Falta el dato en 1 comida», y el total dice «parcial».
- Un resumen histórico del día no es una comida: sin curva, con aviso.
- Subtotal en los encabezados, si la QA confirma que no ensucia la lista.

**Después.** Reparto por momento en un período (11): ver decisión B1-3.

**Datos**

| Existe | Falta |
|---|---|
| Por comida: proteína (puede faltar), hora, momento y tipo de entrada (`nutrition-day-contract.ts`) | Distinguir una hora real de una puesta por el reloj del servidor |
| Objetivo de proteína congelado en el día | — |
| «Cuándo comés» (calorías y proteína por franja, desde 10 comidas con hora) y Explorar › Proteína por momento | Avisar ahí cuántas comidas no tienen proteína |

**El problema a corregir primero.** Al cargar en un día pasado sin elegir hora, la base guarda la hora de carga con la marca `default_clock`. El día mira solo el texto de origen (`raw_input`) y muestra esa hora como conocida. «Cuándo comés» hace lo mismo. Insights ya lo resuelve bien con `mealTimeEvidence`. Conviene usar una sola regla: `default_clock` es «sin hora». No toca datos guardados ni la forma del contrato. Las cargas de hoy no cambian: su hora vale como hora de la comida (decisión del PO del 18/11/2026).

**Riesgos**
- Comidas viejas que hoy muestran hora pasarían a «Sin hora». Es más fiel, pero se nota. No se midió cuántas son.
- Hay tres definiciones de franja: la fija de «Cuándo comés» (la tarde llega a las 20), la automática (hasta las 19) y la personal, usada solo para sugerir. La hoja agrupa por el momento declarado y no suma una cuarta.
- Explorar suma como cero la proteína que falta; «Cuándo comés» la omite sin avisar.

**Fuera de alcance.** Objetivo por comida, «ventana anabólica», avisos y consejos.

**Impacto.** Mobile: hoja nueva y fila. Servidor: regla de hora compartida. Web: sin cambios de pantalla. **Migración: no. Tamaño: chico.**

**Decisiones**

| ID | Pregunta | Alternativas | Recomendación |
|---|---|---|---|
| B1-1 | ¿Dónde se ve? | a) Hoja con curva desde una fila del día. b) Solo subtotales en los encabezados. c) Curva fija en la pantalla del día. | **Decisión revisada 25/12:** hoja desde el bloque Proteína del resumen superior, con chevron sutil y rol/etiqueta de botón «Proteína del día». Carbos y Grasas no cambian. Sin fila entre comidas. |
| B1-2 | ¿Qué hacemos con la hora puesta por el reloj? | a) «Sin hora» en todos lados, con la regla de Insights. b) Solo en la hoja nueva. c) Mostrarla como aproximada. | **a.** Una sola verdad. Con b, la lista y la hoja se contradicen. Con c, se muestra la hora de carga como si dijera algo de la comida. |
| B1-3 | ¿Sumamos la idea 11 ahora? | a) No: ya está en «Cuándo comés» y Explorar; solo corregir los faltantes. b) Reparto por momento en Progreso › Proteína. c) Franjas personales en «Cuándo comés». | **a.** Otra pantalla duplicaría lo que hay y tocaría N1/N2. |

---

## Bloque 2. Agregar más rápido (1, 2, 17, 3)

**Estado al 26/12/2026: buscador común integrado en main ([#949](https://github.com/IS03/Ownlevel/issues/949), [#950](https://github.com/IS03/Ownlevel/pull/950)), solo Mobile, sin migración ni lecturas nuevas. QA física pendiente en [#805](https://github.com/IS03/Ownlevel/issues/805).** El PO cambió B2-1 el 25/12: «Agregar comida» en Nutrición y «+ Comida» en Inicio abren el mismo menú, con Buscar arriba de los cuatro métodos ([#969](https://github.com/IS03/Ownlevel/issues/969), [#970](https://github.com/IS03/Ownlevel/pull/970)). B2-2 a sigue vigente; el resto registra el estudio previo.

- La confirmación se abre dentro de la misma hoja, y volver conserva el texto buscado.
- Tocar «Agregar comida» o «+ Comida» abre el mismo menú: Buscar, seguido de los cuatro métodos anteriores en el mismo orden. Buscar abre la hoja ya integrada; no hay pulsación larga ni accesos duplicados a métodos dentro de la hoja.
- **«Para vos» (B2-3, B2-4): pendiente de autorización.** No hay código ni migración preparada.
- Idea 3, crear un alimento desde el Plato sin perder el borrador: no entró en ese bloque. Se integró el 29/12/2026 como N6 (abajo).

**Frente 04 (integrado el 29/12/2026, [#1004](https://github.com/IS03/Ownlevel/issues/1004); QA física pendiente en [#805](https://github.com/IS03/Ownlevel/issues/805))**

- **Crear un alimento dentro de Plato (3, N6)**, [#1005](https://github.com/IS03/Ownlevel/pull/1005). Mismo editor de alimentos; el plato en curso no se toca y el alimento queda sumado. Con 0 kcal se suma; con calorías desconocidas se guarda y se avisa que no puede sumarse.
- **Buscar en el historial (18, N4)**, [#1006](https://github.com/IS03/Ownlevel/pull/1006). Desde el menú del día; título y descripción, sin distinguir tildes, de a 20 días con resultados; detalle, «Copiar a…» y «Ver ese día». Sin migración.
- **Guardar varios registros como receta (5, N7)**, [#1007](https://github.com/IS03/Ownlevel/pull/1007). Comida guardada compuesta, sin porciones ni rendimiento; cada registro es un ingrediente y los originales no cambian. Un macro desconocido queda desconocido; un 0 kcal explícito es válido, y quedan afuera las calorías desconocidas y una receta de 0 kcal en total. Migración `nutrition_recipe_from_meals_expand`, aplicada.

**Problema.** Para cargar hay que elegir primero el método y después buscar adentro. Lo mismo puede estar en Rápido o en Por cantidad, y cada uno tiene su propia búsqueda.

**Valor.** Escribir «yog», tocar y registrar, sin pensar en qué lista está.

**Flujo ideal.** «+» abre una hoja con el buscador arriba. Vacío, muestra las fijadas y accesos a los cuatro métodos. Al escribir, una sola lista mezcla comidas guardadas y alimentos, con una etiqueta de tipo. Tocar un resultado abre la confirmación que ya existe para ese tipo.

**MVP**
- Buscador común en Mobile sobre los dos catálogos que ya se leen. Sin mayúsculas ni tildes: «limon» encuentra «Limón».
- Orden fijo y explicable: fijadas, empieza con el texto, contiene el texto, y alfabético.
- Hasta 20 resultados por tipo y «Ver más».
- Si una lista falla, se muestra la otra y se avisa. No se dice «sin resultados».
- Sin resultados: «Cargar a mano» con el texto ya escrito.
- Los cuatro métodos siguen en el menú, con sus accesos actuales (D1, #479).

**Sobre la idea 3.** Ya existe: Plato registra sin guardar plantilla. Lo que falta es crear un alimento desde adentro del Plato sin perder el borrador. Entra si sobra lugar.

**Después**
- «Para vos» (1, 17), apagado de fábrica: hasta tres propuestas con «Guardar» y «No sugerir».
- Buscar en el historial (18), con paginación en el servidor.

**Datos**

| Existe | Falta |
|---|---|
| Lista de guardadas, lista de alimentos, hasta 6 fijadas, idempotencia y control de versión por opción | Unirlas en una búsqueda |
| Sugerencias calculadas en el servidor: 60 días, hasta 200 comidas, agrupadas por texto y macros idénticos. Mobile las oculta; Web las muestra en «Sugeridas» | Frecuencia mínima, hora habitual y «No sugerir» |
| `context_type`, que dice con qué método se registró | De qué guardada o alimento salió. El contador de uso es nulo por contrato |

**Habituales por franja (1).** Con lo que hay, no se puede saber que una comida registrada es «esa» guardada: solo coinciden textos y números. Un vínculo confiable pide una columna de origen en `meal_entries` y que la escriban Mobile, Web, ChatGPT y Suplementos. Sirve desde ese día en adelante; el pasado no se reconstruye por parecido.

**Riesgos**
- El servidor lee el catálogo completo y filtra en memoria. No se midió con catálogos grandes. Filtrar en el teléfono lo ya leído evita pedidos por letra.
- Un catálogo viejo en pantalla: el control de versión actual ya frena el registro y pide revisar.
- Doble toque: se usa la misma idempotencia de hoy.

**Fuera de alcance.** Catálogos públicos, código de barras, quitar métodos, guardar o fijar por frecuencia.

**Impacto.** Mobile: hoja de Agregar. Servidor y Web: nada en el MVP. **Migración: no en el MVP.** «Para vos» necesita una tabla para «No sugerir» y, si usa hábitos por franja, la columna de origen. **Tamaño: medio, y otro medio para «Para vos».**

**Decisiones**

| ID | Pregunta | Alternativas | Recomendación |
|---|---|---|---|
| B2-1 | ¿Cómo convive el buscador con los métodos? | a) «+» abre el buscador, con los métodos como accesos. b) El menú actual suma «Buscar» como primera opción. c) Buscador fijo en la pantalla de Nutrición. | **b, decisión revisada 25/12.** Menú compartido por Inicio y Nutrición; Buscar arriba y los cuatro métodos anteriores debajo. Sin pulsación larga. |
| B2-2 | ¿Qué hace un toque en un resultado? | a) Abre la confirmación actual. b) Registra directo con Deshacer. c) Directo solo para fijadas. | **a** ahora y **c** después de usarlo. Un alimento siempre necesita cantidad. |
| B2-3 | ¿Con qué se arma «Para vos»? | a) Con la coincidencia exacta de hoy, tres veces como mínimo. b) Con vínculo de origen y hábitos por franja. c) No hacerlo. | **a**, en una entrega aparte. Pide solo la tabla de «No sugerir». b recién si a resulta útil. |
| B2-4 | ¿Dónde se guarda «No sugerir»? | a) En la cuenta, con tabla nueva. b) En el teléfono. | **a.** En el teléfono, la propuesta rechazada volvería en Web o al reinstalar. |

---

## Bloque 3. Recetas por porción, peso cocido y unidades caseras (6, 7, 5)

**Problema.** Una comida guardada compuesta vale entera. Para comer un cuarto de una olla hay que calcular la fracción. Y cada alimento tiene una sola unidad: si está en gramos, no se puede cargar «2 cucharadas».

**Valor.** Cocinar una vez y registrar «1 porción» o «150 g» sin cuentas.

**Flujo ideal.** En una comida compuesta, la fila opcional «Rinde» acepta porciones, peso cocido o los dos. Al registrar, un control segmentado ofrece Porciones o Gramos, y los nutrientes se ven antes de confirmar. En un alimento, «Medidas» permite agregar «1 cucharada = 15 g».

**MVP, en tres entregas**
1. **Porciones:** número de porciones en la guardada compuesta. Registrar 1, ½ o 2.
2. **Peso cocido:** gramos finales del total. Porción = gramos servidos ÷ peso cocido.
3. **Medidas caseras:** hasta cinco por alimento, definidas por la persona en la unidad base de ese alimento.

**Definiciones**
- El rendimiento es opcional. Vacío significa «entera», como hoy. Nunca se deduce de sumar ingredientes: al cocinar se pierde o se gana agua.
- Porciones y peso cocido son independientes. Tener uno no completa el otro.
- Si a un ingrediente le falta un nutriente, el total y la porción quedan sin ese dato.
- Se multiplica primero y se redondea una sola vez, al final. Cuatro cuartos pueden diferir en 1 kcal del total.
- Una comida registrada queda congelada. Editar la receta no cambia el pasado.
- g y ml no se convierten entre sí. kg↔g y l↔ml son exactas y se pueden ofrecer.

**Después.** Guardar varias comidas ya registradas como una (5), una guardada como ingrediente de otra, y porciones que sobran.

**Datos**

| Existe | Falta |
|---|---|
| Guardadas simples y compuestas, con hasta 50 ingredientes congelados | Porciones y peso cocido |
| Plato acepta una guardada con cantidad decimal: 0,25 de la guardada entera ya se puede | Interpretar esa cantidad como porción o gramos de la receta |
| Alimento con cantidad base y una unidad. Las diez unidades del menú son solo etiquetas | Medidas propias por alimento y conversiones exactas de kg y l |
| Suplementos ya tiene equivalencias versionadas, útiles como modelo | — |

**Riesgos**
- **Apps instaladas.** Rechazan un tipo de comida desconocido y podrían perder toda la lista. La receta sigue siendo `composite` con datos opcionales, nunca un tipo nuevo.
- **Versiones.** La versión de una guardada es la huella de la fila completa. Agregar columnas cambia todas las huellas: un borrador abierto en ese momento pediría revisar una vez. Se evita dejando el rendimiento en una tabla aparte, que debe sumarse a la huella solo cuando exista.
- **Web edita sin control de versión.** Tiene que conservar el rendimiento aunque no lo muestre. Con tabla aparte, no lo pisa.
- Confundir peso crudo y cocido: la etiqueta siempre dice «cocido».

**Fuera de alcance.** Rendimientos o densidades sugeridos, conversiones universales de «taza», pasos de cocina, fotos e importar recetas.

**Impacto.** Mobile: editor de guardadas, editor de alimentos y registro. Servidor: contratos y funciones ampliados sin romper los actuales. Web: conserva; mostrar queda para después. **Migración: sí, aditiva. Tamaño: grande, en tres entregas.**

**Decisiones**

| ID | Pregunta | Alternativas | Recomendación |
|---|---|---|---|
| B3-1 | ¿Qué es una receta? | a) Una guardada compuesta con rendimiento opcional. b) Un tipo nuevo «Receta». c) Un alimento creado desde la receta. | **a.** Es lo que pidió Dirección el 14/12 y no rompe apps instaladas. |
| B3-2 | ¿Dónde vive el rendimiento? | a) Tabla aparte. b) Columnas en `saved_meals`. | **a.** No cambia las versiones existentes y Web no lo pisa. b es más simple, con un aviso de conflicto por única vez. |
| B3-3 | ¿Qué unidades caseras? | a) Medidas propias por alimento. b) Equivalencias globales de la persona. c) Solo kg↔g y l↔ml. | **a**, más las exactas de c. Una taza de avena no pesa lo mismo que una de arroz. |
| B3-4 | ¿La idea 5 entra acá? | a) Después de porciones. b) En la primera entrega. c) No. | **a.** Conviene, pero depende de cómo se congelan los ingredientes. |

---

## Bloque 4. Plan del día y copiar (8, 4; 9 después)

**Estado al 25/12/2026: bloque completo en main, sin build ni QA física** ([#805](https://github.com/IS03/Ownlevel/issues/805)). El PO eligió B4-1 a el 24/12, y B4-2 a, B4-3 a y B4-4 a el 25/12. Los días tipo (9) siguen para después.

**Entrega 1, copiar**

- **Servidor** ([#952](https://github.com/IS03/Ownlevel/issues/952), [PR #953](https://github.com/IS03/Ownlevel/pull/953), `4ee5ee1d`): `mobile_copy_meals` y `mobile_undo_meal_copy`, todo o nada, idempotentes y con recibo. Migración `nutrition_meal_copy_expand` aplicada en producción (historial de 94 a 95, sin cambiar datos). Reversión: `supabase/rollbacks/nutrition_meal_copy_expand.sql`.
- **Mobile** ([#954](https://github.com/IS03/Ownlevel/issues/954), [PR #955](https://github.com/IS03/Ownlevel/pull/955), `f6fb514a`): «Copiar a…» en cada momento y en el menú del día, con un solo Deshacer.
- **Se definió al construir:** hasta 50 comidas por copia. Una comida sin calorías no se copia y se avisa, porque la base exige calorías mayores a cero. En un día pasado la hora se elige por momento. Copiar al mismo día se aclara, sin bloquear. Una comida nacida de un suplemento se copia como comida, sin registrar otra toma.

**Entrega 2, plan del día**

- **Servidor** ([#959](https://github.com/IS03/Ownlevel/issues/959), [PR #960](https://github.com/IS03/Ownlevel/pull/960), `e396989a`): tabla `planned_meals` con RLS, separada de `meal_entries`, y operaciones para prever, editar, quitar, «Lo comí» y Deshacer, idempotentes y con recibo. Migración `nutrition_day_plan_expand` aplicada en producción (historial de 95 a 96, sin cambiar datos). Reversión: `supabase/rollbacks/nutrition_day_plan_expand.sql`.
- **Mobile** ([#961](https://github.com/IS03/Ownlevel/issues/961), [PR #962](https://github.com/IS03/Ownlevel/pull/962), `b9c42bba`): lo previsto en cada momento, «Lo comí», «Prever» en el buscador de Agregar y «Copiar a…» a días futuros. Ninguna entrada registra comidas reales en un día futuro (B4-4); el servidor no lo impide.
- **Se definió al construir:** «Lo comí» se ofrece hasta 7 días atrás. Lo copiado a un día futuro queda sin hora prevista. Quitar pide confirmación y no tiene Deshacer. Si se borra a mano la comida que creó «Lo comí», el previsto no vuelve; con Deshacer, sí. En un día futuro solo se prevé una comida guardada, un habitual o un alimento.
- **Exportación:** el repo no tiene una exportación de datos personales, así que no hay dónde sumar los previstos. El borrado de cuenta los incluye.

**Problema.** Quien repite comidas carga lo mismo todos los días, de a una. Y no hay forma de anotar lo que piensa comer sin que cuente como comido.

**Valor.** Repetir un almuerzo o un día en pocos toques, y ver cómo cerraría el día antes de comer.

**Flujo ideal**
- **Copiar:** en un momento o en un día, «Copiar a…», elegir fecha, revisar la lista y confirmar.
- **Plan:** lo previsto aparece debajo de lo comido, atenuado y con la etiqueta «Previsto». Al tocar «Lo comí» se revisan cantidad y hora, y pasa a ser una comida real. Los totales del día cuentan solo lo comido; una línea dice «Con lo previsto: 2.100 kcal».

**MVP, en dos entregas**
1. **Copiar momento o día** (4) a hoy o a un día pasado, como comidas reales y con un solo Deshacer.
2. **Plan del día** (8): agregar previstos para hoy y los próximos 7 días, editarlos, quitarlos y «Lo comí».

**Definiciones**
- Lo previsto **no es** una comida: no entra en totales, cobertura, Progreso, Insights, exportaciones, avisos ni lo que lee ChatGPT (D3).
- «Lo comí» crea la comida y marca el previsto en la misma operación. Repetir el toque no la duplica. Deshacer revierte los dos.
- La hora prevista no pasa a ser la hora real. Hoy se propone la hora actual; en días pasados la elige la persona o queda «Sin hora».
- Al copiar se conservan nutrientes y momento, no la hora original. Un resumen histórico del día no se copia.
- Lo previsto que no se comió queda como previsto o se borra. Sin avisos, «incumplido» ni porcentaje.
- Se congelan los valores al planear. Si la comida guardada cambió, se avisa y la persona elige.

**Después.** Días tipo (9): guardar un plan con nombre y aplicarlo. Copiar un día al plan.

**Datos**

| Existe | Falta |
|---|---|
| «Repetir» una comida en Mobile, copiar una a hoy en Web y copiar varias en una sola operación | — |
| Suplementos y comidas registran en grupo, con un solo Deshacer | Lo mismo para «Lo comí» |
| `nutrition_events.planned`, que es contexto importado | Una entidad de plan. No conviene reusar esa |

**Por qué un plan aparte (D3).** Casi todas las lecturas de comidas filtran solo por «no borrada»: totales, Inicio, informes, calendario, Insights, sugerencias, recordatorios y ChatGPT. Un estado «prevista» dentro de `meal_entries` exigiría cambiarlas todas, y una app vieja lo sumaría como comido. El repo ya tuvo una columna de estado ahí y la quitó.

**Riesgos**
- El aviso de posible duplicado (60 segundos) trabaría una copia de a una. Hace falta una operación conjunta.
- Un día con resumen histórico no admite comidas detalladas: se avisa antes de confirmar.
- Hoy la semana deja elegir días futuros y el servidor los acepta como comidas **reales**. No se probó de punta a punta. Conviene cerrarlo antes de ofrecer el plan.
- El previsto son datos personales nuevos: necesita aislamiento por usuario, borrado de cuenta y exportación.

**Fuera de alcance.** Menús sugeridos, lista de compras, entreno previsto (13), días altos (14), avisos nuevos y planes de más de una semana.

**Impacto.** Mobile: día, hoja de copia y hoja de previsto. Servidor: lecturas y operaciones nuevas. Web: sin cambios y sin previstos a la vista. **Migración: sí; copiar pide una función SQL y el plan, una tabla con sus funciones. Tamaño: grande, en dos entregas.**

**Decisiones**

| ID | Pregunta | Alternativas | Recomendación |
|---|---|---|---|
| B4-1 | ¿Qué va primero? | a) Copiar, después plan. b) Plan, después copiar al plan. c) Solo copiar. | **a.** Copiar resuelve lo diario con menos riesgo y prueba la operación conjunta que el plan reutiliza. |
| B4-2 | ¿Dónde se guarda el plan? | a) Tabla propia en la cuenta. b) Solo en el teléfono. c) Estado dentro de las comidas. | **a.** b no necesita migración, pero se pierde al reinstalar y «Lo comí» no queda en una sola operación. c contradice D3. |
| B4-3 | ¿Qué pasa con lo previsto y no comido? | a) Queda en ese día, atenuado. b) Se borra solo al cerrar el día. c) Se ofrece pasarlo a mañana. | **a.** No juzga ni borra sin preguntar. |
| B4-4 | ¿Se bloquea registrar comidas reales en días futuros? | a) Sí, en Mobile. b) Sí, en Mobile y servidor. c) Se deja como está. | **a**, al activar el bloque. El servidor queda para cuando se confirme que nadie depende de eso. |

---

## Qué queda afuera

| Ideas | Motivo |
|---|---|
| 13, entreno previsto | No hay plan de entrenamiento por fecha |
| 12, carbohidratos y grasas por tipo de día | Más adelante. No encaja en estos bloques: toca objetivos y el valor congelado de cada día |
| 14, 16 y 22 | Experimentos (D7) |
| 15, 19, 20 y 21 | No están en los cuatro bloques. Siguen en el banco sin cambios |
| 18, buscar en el historial | Posible continuación del bloque 2 |

## Orden de entregas propuesto

| # | Entrega | Migración |
|---|---|---|
| 1 | Hora única y Proteína del día | No |
| 2 | Buscador común | No |
| 3 | Porciones en guardadas | Sí |
| 4 | Peso cocido | Sí, junto con la 3 |
| 5 | Medidas caseras | Sí |
| 6 | Copiar momento o día (integrada) | Sí, aplicada |
| 7 | Plan del día y «Lo comí» (integrada) | Sí, aplicada |
| — | Crear alimento en Plato, buscar en el historial y guardar varias como receta (integradas, Frente 04) | Solo la receta, aplicada |
| Aparte | «Para vos»; días tipo | Sí; sí |

Cada una lleva su propio encargo, issue y PR. Las que migran siguen EXPAND → ADOPT → OBSERVE → CONTRACT y necesitan autorización para producción.

## Sin verificar

- Cuántas comidas tienen hora puesta por el reloj, proteína faltante o ningún momento.
- Que el esquema de producción coincida con las migraciones del repo en estas tablas.
- Rendimiento de la búsqueda con catálogos grandes.
- Cantidad real de toques y lectura de las hojas nuevas en el iPhone.
