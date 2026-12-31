# OWNLEVEL — Progress V2

Documento técnico canónico de arquitectura, producto y semántica analítica.

**Estado inspeccionado:** implementado y mergeado en `origin/main` hasta Progress V2 Integración/QA final (PR #116), commit `aaff9ad2691a59aab51f4be417ece72099d9e830`, al 13 de septiembre de 2026.

## Propósito y alcance

OWNLEVEL no sólo registra lo que la persona hizo: Progress V2 muestra cómo está cambiando y qué variables registradas parecen acompañar ese cambio. El flujo de preguntas es progresivo:

1. ¿Estoy mejorando?
2. ¿Dónde estoy mejorando?
3. ¿Qué parece relacionado con esa mejora?

Este documento describe la implementación vigente de Foundation, Comparaciones, Entrenamiento, Nutrición, Cuerpo, Actividad y hábitos, Historial diario, Relaciones y la Home de Progreso. Es la referencia inicial al modificar esos módulos, pero no reemplaza el código ni los tests.

Orden de autoridad ante una contradicción:

1. código y tests actuales;
2. migraciones y esquema vigente;
3. este documento y el resto de `docs/architecture`;
4. documentación histórica y especificaciones de producto.

Las etiquetas siguientes distinguen el estado de las afirmaciones:

- **IMPLEMENTADO:** existe en el código de la revisión indicada.
- **CONTRATO VIGENTE:** invariante que una modificación debe preservar.
- **LIMITACIÓN CONOCIDA:** el sistema actual no modela todavía esa semántica.
- **FUTURO:** dirección posible, no comportamiento disponible.

No se debe implementar una idea marcada como FUTURO sin una decisión de producto y arquitectura nueva.

## Índice

1. [Arquitectura general](#arquitectura-general)
2. [Fuentes canónicas](#fuentes-canónicas)
3. [Foundation y catálogo universal](#foundation-y-catálogo-universal)
4. [Motor de períodos](#motor-de-períodos)
5. [Missing, zero y coverage](#missing-zero-y-coverage)
6. [Comparaciones V2](#comparaciones-v2)
7. [Entrenamiento](#entrenamiento)
8. [Nutrición](#nutrición)
9. [Cuerpo](#cuerpo)
10. [Actividad y hábitos](#actividad-y-hábitos)
11. [Historial diario](#historial-diario)
12. [Relaciones V2](#relaciones-v2)
13. [Home de Progreso](#home-de-progreso)
14. [Reglas de insights](#reglas-de-insights)
15. [Acceso a datos y performance](#acceso-a-datos-y-performance)
16. [Extensibilidad](#extensibilidad)
17. [Antipatrones](#antipatrones)
18. [Code map](#code-map)
19. [Decisiones arquitectónicas clave](#decisiones-arquitectónicas-clave)

# Arquitectura general

## Separación de responsabilidades

**CONTRATO VIGENTE:** registro, normalización, análisis, comparación, relación y presentación son capas distintas.

```mermaid
flowchart TD
  A["Fuentes canónicas"] --> B["Adapters tipados"]
  B --> C["Catálogo de métricas"]
  C --> D["Períodos y agregación"]
  D --> E["Coverage y comparabilidad"]
  E --> F["Analytics de dominio"]
  E --> G["Comparaciones A vs. B"]
  F --> H["Relaciones entre variables"]
  G --> I["Presentación y drill-down"]
  H --> I
  F --> I
```

- Las tablas operacionales conservan los hechos y snapshots necesarios.
- Los adapters convierten fuentes distintas en `ProgressMetricSample` sin borrar su semántica.
- El catálogo declara identidad, unidad, grain, agregación, missing y elegibilidad.
- Foundation resuelve período, buckets, coverage, agregación y comparabilidad básica.
- Cada dominio conserva reglas que no pueden generalizarse con seguridad.
- Comparaciones analiza una misma métrica entre referencias.
- Relaciones alinea dos variables compatibles y estima una asociación observacional.
- Las páginas componen view models; no deben convertirse en motores estadísticos alternativos.

**CONTRATO VIGENTE:** no materializar tablas `progress_*`, snapshots de reportes o resultados de relaciones para duplicar datos derivables. La implementación actual calcula analytics desde fuentes reales.

# Fuentes canónicas

| Dominio | Fuente | Responsabilidad real |
| --- | --- | --- |
| Nutrición | `day_logs` | Ancla lógica del día, agregados persistidos, objetivos/gasto efectivos y snapshots históricos. Un row por sí solo no demuestra que hubo nutrición registrada. |
| Nutrición | `meal_entries` | Entradas activas de comida y resúmenes históricos. Determinan si calorías y cada macro son conocidos; `deleted_at` excluye soft deletes. |
| Nutrición | `nutrition_plan_periods`, `nutrition_goal_periods` | Configuración versionada que originó snapshots diarios; el reporte las usa para contexto/nombre, no para reescribir el pasado. |
| Métricas personales | `user_metrics` | Definición canónica: UUID, `system_key`, nombre, unidad, tipo, objetivo, orden y estado active/archived. |
| Métricas personales | `daily_metric_values` | Un valor numérico por `user_id + metric_date + metric_id`. La existencia del row representa registro, incluso si el valor es cero. |
| Cuerpo — peso | `day_logs.weight_kg` | Observación histórica de peso en `log_date`. |
| Cuerpo — medidas | `body_measurements` | Mediciones en `measured_on`, lados independientes, provenance y estado de calidad. |
| Cuerpo — estado de perfil | `profiles.current_weight_kg` | Proyección actual y fallback de estado cuando no existe historial; no es una serie histórica. |
| Entrenamiento | `workout_sessions` | Sesión y lifecycle; Progress usa sesiones `completed`. Conserva nombre de rutina/sesión y sensaciones. |
| Entrenamiento | `workout_session_exercises` | Ejercicio realizado y snapshots históricos de nombre, grupo, detalle anatómico, implemento, `weight_mode` y objetivos. |
| Entrenamiento | `workout_sets` | Repeticiones, carga y estado real de cada serie. Analytics usa sets completados. |
| Entrenamiento | `exercises`, `routines` | Definiciones actuales. Los snapshots de sesión preservan historia cuando una definición cambia, se archiva o desaparece. |

`day_logs` es un ancla transversal, no una tabla universal de hechos. Por ejemplo, la fecha semántica de una medida es `body_measurements.measured_on`; la de un valor personal es `daily_metric_values.metric_date`; y la de una sesión se obtiene mediante su `day_log_id`.

Algunas métricas del sistema (`steps`, `water`, `mate`) se proyectan desde `daily_metric_values` hacia columnas legacy de `day_logs` mediante trigger. **CONTRATO VIGENTE:** `user_metrics` + `daily_metric_values` siguen siendo la fuente canónica para el producto dinámico de métricas personales.

# Foundation y catálogo universal

## Contratos principales

Foundation vive en `src/lib/progress/analytics/`. Sus tipos centrales son:

- `ProgressMetricDefinition`: contrato semántico de una métrica.
- `ProgressMetricSample`: `{ date, value, entityId?, context? }`; `null` expresa ausencia.
- `ProgressPeriodRange` y `ProgressResolvedPeriod`: límites y período previo equivalente.
- `ProgressMetricAnalysis`: valor agregado, series y coverage.
- `ProgressComparisonEligibility`: resultado explícito de comparabilidad.

Una definición declara:

| Campo | Semántica |
| --- | --- |
| `key` | Identidad estable usada por analytics y URL. |
| `domain`, `category` | Dominio y familia funcional. |
| `label`, `unit`, `format` | Presentación, sin participar de la identidad. |
| `source` | Adapter, tablas canónicas y campo. |
| `temporalOrigin` | Grain de origen: `day`, `measurement`, `session` o `set`. |
| `aggregation` | `average`, `sum`, `latest`, `change`, `max` o `best`. |
| `missingData` | `exclude` o `zero_when_no_event`. |
| `coverageMode` | `eligible_days`, `samples_only` o `event_stream`. |
| `minimumSamples` | Mínimo para que el valor/comparación sea defendible. |
| `comparisonScope` | `same_metric` o `same_exercise_and_weight_mode`. |
| `comparison`, `goal`, `relation` | Reglas opcionales para delta, objetivo y relaciones. |
| `metadata` | Identidad contextual o metadata dinámica no universal. |

## Catálogo estático y dinámico

`buildProgressMetricCatalog()` combina:

- métricas estáticas de Nutrición;
- definiciones dinámicas adaptadas desde `user_metrics`;
- métricas de Cuerpo;
- carga y performance de Entrenamiento.

La carga server-side ejecuta `ensure_user_metrics`, lee las definiciones de una vez y construye el catálogo. No consulta una tabla por métrica.

### Identidad de una métrica dinámica

**CONTRATO VIGENTE:** identidad de métrica != nombre visible.

Una definición personal con UUID `6f…` produce una key equivalente a `activity.daily.6f…`. Cambiar “Concentración” por otro label conserva su identidad. Ninguna regla analítica debe hacer `if name includes ...` para decidir agregación, objetivo o lag.

Los built-ins actuales se identifican además por `system_key`: `steps`, `water`, `mate`, `sleep`. Ese identificador canónico puede habilitar semántica explícita; el label no.

### Limitaciones actuales del catálogo dinámico

- **LIMITACIÓN CONOCIDA:** `user_metrics` no almacena agregación. El adapter actual usa `average` para todas las métricas personales.
- **LIMITACIÓN CONOCIDA:** `target_value` no declara mínimo, máximo, rango ni exactitud. Se expone como `current_reference`; no existe cumplimiento calculable.
- **LIMITACIÓN CONOCIDA:** no hay metadata temporal estructurada por custom metric. Relaciones usa same-day conservador para custom metrics compatibles.
- **LIMITACIÓN CONOCIDA:** el esquema no guarda snapshots históricos de nombre/objetivo de una métrica personal. El historial muestra la definición actual.

# Motor de períodos

## Presets implementados

`PROGRESS_PERIOD_PRESETS` contiene:

| Key | Etiqueta | Resolución |
| --- | --- | --- |
| `1w` | 1 semana | 7 días inclusivos |
| `2w` | 2 semanas | 14 días inclusivos |
| `3w` | 3 semanas | 21 días inclusivos |
| `4w` | 4 semanas | 28 días inclusivos |
| `30d` | 30 días | 30 días inclusivos |
| `8w` | 8 semanas | 56 días inclusivos |
| `3m` | 3 meses | resta de meses calendario + extremo inclusivo |
| `6m` | 6 meses | idem |
| `1y` | 1 año | 12 meses calendario |
| `custom` | Personalizado | `from` y `to`, máximo 366 días |

Los rangos son inclusivos. `progressRangeDays({start,end})` suma uno. El período anterior termina el día previo al inicio actual y tiene exactamente la misma cantidad de días.

Para presets mensuales, la resta se ajusta al último día válido del mes de destino. Un custom range:

- exige fechas ISO reales;
- rechaza `from > to` y rangos completamente futuros;
- recorta `to` a hoy;
- admite hasta 366 días;
- cae de forma segura a 1 semana con mensaje de error si es inválido.

El “hoy” que recibe el motor es la fecha lógica de `America/Argentina/Cordoba`, producida por `todayInCordoba()`. Los helpers realizan aritmética ISO en UTC para evitar desplazar el día lógico.

## Bucketing y alineación

- hasta 21 días: bucket diario;
- de 22 a 183 días: semanal;
- más de 183 días: mensual.

Los buckets cubren el rango sin huecos. Las semanas son bloques consecutivos de siete días desde el inicio solicitado; no semanas ISO. Los meses terminan en el fin de mes calendario o en `range.end`.

Las series comparativas se alinean por posición de bucket (`actual[0]` con `anterior[0]`), conservando las fechas reales de ambos lados. No se alinean por igualdad de fecha.

## Compatibilidad de rutas

Nutrición y Actividad conservan aliases históricos `7`, `14`, `30` para `1w`, `2w`, `30d`. La Home usa `progressHomePeriodQuery()`:

- conserva un preset si el destino lo entiende;
- si no, pasa el rango exacto como `period=custom&from=...&to=...`.

**CONTRATO VIGENTE:** un dominio no debe reimplementar la matemática de períodos. Puede adaptar nombres legacy, pero debe delegar la resolución a Foundation.

Defaults de entrada actuales: Home y Body usan `4w`; Training y Relationships usan `8w`; Nutrition y Activity usan su alias de 7 días. Cuando se navega desde Home, el período heredado reemplaza esos defaults.

# Missing, zero y coverage

## Regla central

**CONTRATO VIGENTE: `missing != 0`.**

- `value: null` o ausencia de row significa desconocido/no registrado.
- `value: 0` finito es una observación real.
- Los promedios excluyen missing; no lo imputan como cero.
- Un baseline ausente no se convierte en cero.
- Un baseline realmente igual a cero conserva delta absoluto pero no produce delta porcentual infinito.

La única excepción declarativa es `missingData: zero_when_no_event` para métricas de eventos donde la ausencia del evento dentro de un bucket significa cero actividad (por ejemplo, sesiones o sets). Esa regla no convierte un período de referencia enteramente vacío en un baseline comparable.

## Modos de coverage

| Modo | Uso | Denominador |
| --- | --- | --- |
| `eligible_days` | Nutrición y métricas diarias | días elegibles del rango, excluyendo el día en curso cuando se pasa `inProgressDate` |
| `samples_only` | Cuerpo y performance contextual | sólo observaciones reales; no promete cobertura diaria |
| `event_stream` | carga de entrenamiento | eventos/buckets; no representa hábito diario y su ratio puede ser `null` |

`Coverage` conserva `registeredCount`, `eligibleCount`, `coverageRatio` y `sampleSize`. El día actual puede mostrarse en superficies factuales, pero los reportes de Nutrición/Actividad lo excluyen de promedios y coverage cuando todavía está en curso.

### Lifecycle de métricas personales

- Archivar pone `is_active=false` y `archived_at`; no borra valores.
- Una definición con historial no puede cambiar unidad o tipo.
- Una custom metric sin historial puede eliminarse; las métricas del sistema no.
- Historial diario muestra una métrica archivada si ese día tenía un row y permite corregir ese row, pero no crearle uno nuevo.

**LIMITACIÓN CONOCIDA:** el cálculo actual de Activity usa todos los días del rango (menos hoy en curso) como elegibles. No recorta el denominador por `created_at` ni `archived_at`; el esquema tampoco tiene `active_from`. No documentar un lifecycle-aware denominator como si ya existiera.

### Grain por dominio

- Nutrición: grain diario, pero sólo un día con `meal_entries` activas y nutrientes conocidos aporta esos nutrientes.
- Actividad: grain diario; row ausente y row con cero son estados distintos.
- Cuerpo: muestras irregulares; no hay “28 días de cintura” por seleccionar cuatro semanas.
- Entrenamiento: sesiones, ejercicios y sets completados; la ausencia puede significar cero carga sólo donde el catálogo lo declara.

# Comparaciones V2

## Qué compara

Una comparación responde “¿qué cambió en esta misma métrica entre A y B?”. No estima relaciones entre variables distintas.

Referencias implementadas:

- `previous_period`: período inmediatamente anterior equivalente;
- `other_period`: otro preset o custom range reproducible;
- `goal`: target histórico o referencia actual cuando la métrica lo permite.

El estado se serializa con query params canónicos: `compare`, `refPeriod`, `refFrom`, `refTo`, `metrics`, `chartMetric` y `view`. Las vistas son `insights`, `summary` y `evolution`. La selección se deduplica y limita a 24 métricas.

## Resultado y comparabilidad

Cada resultado conserva:

- análisis primario y referencia;
- `valueA`, `valueB`;
- delta absoluto;
- delta porcentual o `null`;
- eligibility y razón;
- coverage de ambos lados;
- series alineadas;
- elegibilidad de insight, omisión y relevancia.

Estados de eligibility: `comparable`, `not_comparable`, `insufficient_data`.

**CONTRATOS VIGENTES:**

- A y B deben ser la misma métrica.
- Performance exige mismo `exercise_id` y `weight_mode` normalizado.
- Ausencia de A o B, pocas muestras o contexto incompatible produce insuficiencia, no cero.
- Baseline cero: `deltaAbsolute` válido y `deltaPercent=null`.
- La clasificación `increased`, `decreased` o `stable` es descriptiva, no bueno/malo.
- Balance energético también distingue transición déficit/superávit sin atribuir juicio.

## Coverage e insights

Comparisons usa 50% como coverage mínimo default para promover un cambio a insight. Una comparación detallada puede seguir visible aunque coverage bajo suprima el insight. Los insights se ordenan de forma determinística por relevancia y se limitan a tres.

Los thresholds de estabilidad pertenecen a la definición de métrica: pueden ser porcentuales, absolutos o ambos. No repartir thresholds visuales en componentes.

## Objetivos

Un objetivo puede tener regla `minimum`, `maximum` o `reference`, y fuente `historical_snapshot` o `current_reference`.

- Nutrición alinea snapshots históricos por fecha.
- Una referencia actual puede repetirse para presentar contexto, pero no se presenta como historia pasada.
- `reference` nunca calcula días cumplidos.
- Las comparaciones contra objetivo no muestran delta porcentual.
- Sin observaciones/target alineados se devuelve un estado explícito no disponible.

# Entrenamiento

## Rendimiento vs. carga

**CONTRATO VIGENTE:** rendimiento y carga son familias diferentes.

- **Rendimiento:** evidencia comparable dentro del mismo ejercicio y modo de carga.
- **Carga de entrenamiento:** sesiones, sets, duración, volumen y sets por sesión.

`volumen = reps × actual_weight_kg` sumado sobre sets completados. Sirve para describir trabajo/carga; no es una medida global de fuerza, no se compara como kg de performance entre ejercicios y no demuestra crecimiento muscular.

## Comparator canónico

`buildTrainingPerformanceComparison()` conserva como identidad:

```text
exercise_id + normalized weight_mode + scope opcional
```

Modos soportados y semántica:

| `weight_mode` normalizado | Comparación |
| --- | --- |
| `Peso total` | carga + repeticiones |
| `Por mancuerna` | carga + repeticiones, sin convertir a peso total |
| `Por brazo` | carga + repeticiones, sin mezclar con otros modos |
| `Total con barra` | carga + repeticiones |
| `Peso corporal` | repeticiones; carga ausente/cero |
| `Lingotes (no kg)` | unidades/lingotes + repeticiones; no kg |
| `Tiempo (segundos)` | segundos: del peso si es mayor que cero (cronómetro); si no, de las reps (forma anterior). `timeSetSeconds` |

Un modo desconocido, sets incompletos, mezcla de modos dentro de un período o cambio entre A y B produce `insufficient_data`. No hay conversión implícita.

Estados por ejercicio: `improved`, `stable`, `declined`, `insufficient_data`. Las señales concretas incluyen mayor carga a iguales reps, más reps a igual carga, récord real, descenso comparable, estabilidad y variantes específicas de peso corporal/tiempo.

El comparator prioriza evidencia directa compartida:

1. diferencia de reps en la mayor carga común;
2. diferencia de carga en las mayores reps comunes;
3. mismo mejor par como estabilidad;
4. si las señales se cruzan, evidencia ambigua en vez de fabricar un resultado.

Los PRs se calculan contra historia previa del mismo ejercicio y modo, no sólo contra el período B. No existe e1RM canónico y no se debe inferir.

## General

El resumen cuenta ejercicios `improved/stable/declined` sólo dentro del denominador comparable y puede expresar “X de Y ejercicios mejoraron”. No existe un score global 0–100 ni un porcentaje ficticio de “fuerza”.

La carga A/B usa Foundation/Comparisons. Las sensaciones de sesión (energía, rendimiento percibido, dolor) requieren al menos dos observaciones reales y reportan coverage.

## Rutinas

- La identidad es `routine_id`, no el nombre.
- La lista se deriva de sesiones históricas con datos; active/archived es estado separado.
- Los snapshots preservan nombre/contexto cuando una rutina ya no está activa.
- Performance reutiliza el comparator, opcionalmente scoped por rutina.
- Las comparaciones entre rutinas se limitan a carga y composición (`sessions`, `sets`, `minutes`, `volume`), no a un score de progreso.
- La distribución muscular asigna cada set completado una vez al músculo primario snapshot.
- Pocas sesiones o referencia vacía generan una nota de confianza/insuficiencia.

## Músculos y subzonas

Los grupos amplios provienen de `MUSCLE_GROUP_OPTIONS`; Progress excluye `cardio` de la exploración muscular. No se crea anatomía nueva.

Las subzonas sólo existen cuando `muscle_group_label_snapshot` contiene un detalle histórico real distinto del grupo amplio. Se normaliza la key para navegación, pero se conserva el label. Un set pertenece como máximo a una subzona bajo su grupo primario; no se duplica por músculos secundarios.

El detalle de grupo/subzona combina performance comparable por ejercicios y carga scoped. Sets por grupo describen distribución/carga, no crecimiento.

## Ejercicios

- La exploración incluye IDs de ejercicios históricamente completados, aunque ya no estén en el catálogo actual.
- Lista y detalle consumen la misma señal canónica.
- El detalle puede scoped por rutina sin cambiar la identidad del ejercicio.
- Las marcas respetan el modo: carga, reps de peso corporal, tiempo, lingotes y volumen de sesión como carga secundaria.
- Historial y contexto conservan implemento, modo, notas y decisiones reales.
- No se inventa e1RM ni se agrega kg entre ejercicios.

### Exploración Mobile del ejercicio — #402 (09/11/2026)

Desde Entrenamiento de Progreso, tocar un punto **inspecciona sin navegar**: fecha con año, medida/unidad, período elegido o de comparación, referencia de lectura y serie de origen del 1RM estimado. La referencia conserva el criterio del gráfico existente (primera sesión con dato, o la última sesión de referencia con mejor serie registrada); no crea otra clasificación de rendimiento. Volumen/repeticiones/tiempo totales siguen describiendo actividad. Hueco, cero, modo incompatible, respuesta antigua sin `charts` y fallo de lectura conservan estados distintos.

«Ver sesión y series originales» abre el detalle histórico existente, deja visible y desplegado el ejercicio de origen incluso en una sesión larga y ofrece «Volver al gráfico del ejercicio». El destino es fijo y el ID se valida. El stack de Progreso retiene período/A-B, medida e inspección durante la ida/vuelta; al cambiar cuenta, ejercicio o ventana se retira la selección anterior. No es persistencia tras cerrar el proceso. Revalidar conserva la lectura confirmada; editar/eliminar usa las invalidaciones existentes y no permite abrir un punto que dejó de estar en la nueva lectura.

Se reutilizan `ProgressExerciseCharts`, `fetchProgressTrainingExercise`, `useProgressResource`, `ProgressRangeProvider`, el gráfico nativo existente, `HistorySessionRoute` y `CompletedSessionView`. Sin cambios de API, payload, cálculos estadísticos o caché. Abrir el ejercicio conserva su GET; inspeccionar/cambiar medida añade **0 peticiones**. Volver reutiliza la lectura válida; una invalidación dispara la política de relectura habitual. Abrir la sesión conserva sus lecturas existentes a pedido. Targets de al menos 44 pt, scroll horizontal para historial denso, fechas completas para VoiceOver y controles que envuelven/apilan con texto accesible. QA física pendiente en la [checklist única](progress/367-qa-fisica.md#gráficos-de-entrenamiento-402--inspección-y-fuente).

# Nutrición

## Semántica energética

**CONTRATO VIGENTE:** estos conceptos no son intercambiables.

| Concepto | Significado |
| --- | --- |
| Consumo | calorías ingeridas conocidas |
| Objetivo | referencia nutricional efectiva del día |
| Gasto estimado | energía gastada estimada efectiva del día |
| Balance energético | `consumo - gasto estimado` |
| Diferencia vs. objetivo | `consumo - objetivo` |

Por ejemplo, consumir 2100 kcal, tener objetivo 2000 y gasto 2350 produce balance `-250 kcal` y diferencia vs. objetivo `+100 kcal`. La UI y los adapters conservan ambos campos separados.

## Construcción del día

`getNutritionReport()` lee `day_logs` del rango y, en paralelo, meals, sesiones completadas y nombres de planes/etapas. `buildNutritionReportDays()` produce un día por fecha del rango.

Un día tiene nutrición sólo si existe al menos un `meal_entry` activo de kind `meal` o `legacy_daily_summary` con algún nutriente finito. Un agregado cero de `day_logs` sin entrada no se trata como día comido en cero. Cada nutriente puede ser `null` independientemente: conocer calorías no inventa proteína, carbohidratos o grasas.

Los soft deletes se excluyen. La procedencia importada se conserva.

## Targets, snapshots y gasto

`day_logs` conserva snapshots como:

- `nutrition_target_kcal_snapshot`;
- `protein_target_g_snapshot`;
- `water_target_l_snapshot`;
- `estimated_expenditure_kcal_snapshot`;
- IDs y tipo/nombre de etapa.

Los overrides diarios efectivos forman parte del read model. Los reportes usan los snapshots históricos; no aplican el target actual a todo el pasado. Si un día no tiene referencia histórica fiable, el target queda ausente.

`energy_balance_kcal` persistido se usa cuando existe; de lo contrario sólo puede derivarse si consumo y gasto son ambos conocidos. Nunca se deriva desde el objetivo.

## Agregación y cobertura

La completitud del día se aplica antes de resumir. Para calorías, macros y energía se usan días completos con nutrición real; los submodelos legacy de hidratación/actividad sólo usan días completos que tengan su propio valor explícito, aunque no haya comida:

- promedio de calorías y macros sobre observaciones conocidas;
- promedio de gasto sobre días con gasto;
- balance acumulado como suma de balances calculables;
- balance promedio sobre esos mismos días;
- días de déficit/neutro/superávit descriptivos;
- hits de proteína únicamente con consumo y target histórico comparables.

Hoy puede aparecer en el detalle, pero si el rango termina hoy se marca `isComplete=false` y se excluye de promedios, coverage, balance acumulado y días destacados.

Las comparaciones usan los adapters Foundation y el período anterior equivalente. `nutrition.energy_balance` agrega con `sum`, no permite delta porcentual y tiene semántica de signo propia. El resto usa la agregación declarada en catálogo.

Los días destacados son determinísticos y factuales: cercanía al objetivo, mayor balance absoluto y mayor proteína, sin duplicar el mismo día ni incluir hoy en curso.

## Exploración Mobile de Nutrición — #402 (09/11/2026)

El gráfico existente de calorías ahora **inspecciona sin navegar**. Muestra fecha/rango completos, valor, cobertura y estado: cero registrado, sin comidas, comidas sin calorías conocidas, suma parcial y hoy en curso. El conteo de entradas puede incluir comidas o resúmenes históricos; no se presenta como número de comidas consumidas. La acción explícita de un día abre Nutrición y sus comidas mediante la ruta existente; «Volver al gráfico de Nutrición» recupera el stack de Progreso. Período/A-B, población elegida, barra y lista del bloque permanecen en memoria durante el recorrido. Cuenta o período distintos retiran la selección; editar/borrar actualiza el dato seleccionado desde la lectura confirmada, sin conservar cifras anteriores. Una revalidación pendiente identifica la lectura confirmada como «Actualizando»; un fallo conserva el aviso y el reintento. Un día calendario vacío sigue siendo consultable, sin convertirlo en cero. No es persistencia tras cerrar el proceso.

A/B conserva las medias y denominadores propios y permite alternar la serie del gráfico. Cada población tiene sus fechas reales y su granularidad; no se emparejan posiciones ni se rellenan referencias más cortas. En períodos largos se usa `evolution` con el valor, rango y denominador ya calculados. «Ver días del bloque» reutiliza las filas de «Día por día» y muestra **todos** los días del intervalo cargado, incluidos faltantes, sin otra consulta ni recorte. No se convierte ese promedio en una comida o en un día específico. La pantalla no recalcula agregados.

**Diferencia canónica preservada:** el resumen excluye hoy, mientras la evolución por bloques puede incluirlo. La inspección del bloque en curso lo advierte; conserva su denominador de origen y no lo reemplaza por el del resumen. Los bloques existentes son tramos de hasta 7/31 días desde el inicio del rango; se muestran sus límites efectivos, no se inventan semanas/meses completos. Los objetivos diarios son los de cada fecha cuando el contrato los acredita. Se retira la línea global de objetivo del gráfico: era una media, no el objetivo de todos los días. El objetivo histórico promedio del resumen conserva su propio denominador.

**Relectura A/B corregida:** tirar para actualizar antes revalidaba A, pero remontar B reutilizaba su caché válida sin actualizarla. Una regresión conservada demostró 3 peticiones acumuladas donde correspondían 4. Ahora se revalida B explícitamente en ese gesto, sin desmontar la lectura ni sus desplegables. Seleccionar barras, cambiar población y desplegar días no disparan HTTP. Invalidaciones de escrituras y guardas de cuenta siguen usando los mecanismos existentes.

**Medición controlada antes/después** con el mismo fixture, hooks/caché reales y respuestas correctas: con A/B, apertura = 2 reportes + 1 lectura de horarios en ambos candidatos; inspección y regreso con caché válida = 0 adicionales. El refresco manual pasa de 1 reporte adicional (solo A) a 2 (A y B), manteniendo intacta la lectura de horarios. El runner no monta el destino del push simulado; abrir un día inicia su lectura operativa y precarga permitida existentes. No se midió red productiva ni latencia en iPhone. Sin cambios de API, payload, lectores, migraciones o reglas de #367.

Accesibilidad: fechas/valores/denominadores en etiquetas, selección anunciada, targets de al menos 44 pt, scroll horizontal, cifras/filas apiladas con texto grande y tokens existentes. Sin nueva biblioteca gráfica. QA nativa pendiente en la [checklist única](progress/367-qa-fisica.md#nutrición-402--inspección-y-comidas-originales). #402 sigue abierto; esta entrega no completa las exploraciones de Métricas/Insights ni habilita #441.

# Cuerpo

## Grain de muestras reales

Cuerpo no usa promedios diarios ni coverage diario. Peso y medidas son observaciones irregulares:

- peso: `day_logs.log_date`;
- medidas: `body_measurements.measured_on`.

**CONTRATOS VIGENTES:** no forward-fill, no interpolación como dato real, no ceros artificiales y no división por días del período.

## Estado, cambio y tendencia

- **Estado actual:** última observación válida conocida de cada métrica en todo el historial.
- **Cambio del período:** último menos primero, sólo con dos o más observaciones del período.
- **Tendencia:** unavailable con una muestra, limited con dos, supported con tres o más.

Con tres o más puntos, la dirección requiere que al menos dos tercios de los pasos apoyen el signo neto; de lo contrario es `variable`. Los estados de tendencia son `increased`, `decreased`, `stable`, `variable` o `unavailable`. No califican bueno/malo.

## Bilateralidad, calidad y provenance

Brazo, muslo y pantorrilla izquierda/derecha son series distintas. Los campos legacy sin lado también siguen siendo métricas independientes. No se promedian lados.

`quality_status=suspect` excluye una observación de estado, cambio, tendencia, Comparisons y Relationships por default. El row se conserva y Historial diario puede mostrarlo para auditoría junto con `quality_note`.

Provenance normalizado: `manual`, `imported` o `profile`. `import_run_id`/`legacy_import_source` identifican importados y sus notas se conservan.

## Registrar medidas en Mobile — decisión del PO 25/12/2026

Integrado en main por [#979](https://github.com/IS03/Ownlevel/issues/979) / [#980](https://github.com/IS03/Ownlevel/pull/980); la comprobación en iPhone sigue pendiente en [#805](https://github.com/IS03/Ownlevel/issues/805). El formulario muestra Tronco, Brazos, Muslos y Pantorrillas como acordeón de un grupo por vez. Cerrado, cada grupo ocupa una fila con título, cantidad completada y chevron; el ✓ aparece al completar todos sus campos. «Siguiente» del teclado abre el grupo siguiente y enfoca su primer campo. La hoja reserva espacio inferior para el accesorio numérico y desplaza el campo activo sobre el teclado. La fecha se elige con el selector nativo compacto de iOS, limitado a hoy.

Cada campo muestra su valor anterior como ayuda gris, sin precargarlo. Un valor ausente permanece vacío. El ✓ guarda directamente un único registro, sin pantalla «Revisar medición»; queda desactivado si no hay ninguna medida y los valores inválidos se marcan en el campo. El aviso de una escritura confirmada ofrece Deshacer durante diez segundos: la reversión usa el recibo y CAS, con una intención durable y clave de idempotencia nueva. Un conflicto conserva los valores visibles para revisión explícita. El contrato solo permite revertir fecha, medidas, condición y notas: si se verificó una medición antes sospechosa, la marca de verificación se conserva y el aviso lo aclara. Sin cambio de datos guardados ni del contrato.

## Fallback de peso

Si no existe ninguna observación histórica de peso pero `profiles.current_weight_kg` tiene valor, Body puede mostrar una observación sintética de estado `profile-current-weight`, sin fecha histórica y con provenance `profile`. Ese fallback:

- no crea un punto de serie;
- no crea cambio;
- no crea tendencia;
- no se usa como baseline histórico.

**LIMITACIÓN CONOCIDA:** Progress Body usa unidades canónicas kg/cm; no hay conversión analítica implementada a lb/in.

## Exploración Mobile de Cuerpo — #402 (09/11/2026)

El gráfico existente usa ahora la inspección opcional de `PeriodChart`, como Métricas: un toque selecciona sin navegar y muestra fecha completa con año, valor/unidad y procedencia que entrega `BodyObservationDto`. Una observación también tiene un punto inspeccionable; dos muestran diferencia con evidencia limitada; con más registros se conserva el resultado canónico de tendencia. No hay interpolación ni otra regla analítica. El texto grande apila cifras; los puntos conservan targets de al menos 44 pt y el detalle no trunca valores o procedencia.

«Ver registro original» abre la ruta existente `progress/body?date=…`, con el controlador y la lectura puntual de Cuerpo ya disponibles. No busca el dato en la primera página ni recorre el historial para encontrarlo. Peso y medidas importadas conservan la fecha histórica y la edición/CAS existentes; si la medición se mueve durante un conflicto se conserva la recuperación por identidad ya implementada. Volver hace pop en el mismo stack: conserva medida, período/A-B, selección y origen de Insights; un enlace sin stack usa un destino fijo validado. No es persistencia tras cerrar el proceso. La selección se deriva de la lectura actual: editar actualiza el valor, eliminar/mover retira la acción, otra cuenta/ventana/medida retira la selección. Una revalidación fallida conserva lectura confirmada y aviso.

**Validez y compatibilidad:** 0 kg permanece como registro corregible, nunca como peso corporal válido. Ante una respuesta antigua que lo incluya en los agregados, se muestra como hueco inspeccionable y se omite su cambio/tendencia contaminados, sin recalcularlos en Mobile. Los otros valores no positivos se identifican también como no válidos. Sin observaciones válidas no se ocultan los originales paginados ni se presenta el estado como lectura fallida. A/B conserva `referenceChange` y `referenceCount`; el contrato no entrega observaciones de referencia y la pantalla lo dice: no dibuja puntos ficticios. Una diferencia calculada de cero se escribe «= 0 kg/cm», separada de una diferencia no calculable.

**Costo medido con fixture y controlador reales, sin red productiva:** mismo fixture, respuestas nuevas por lectura y mismo ciclo de foco, ejecutado con el componente de `main a6cd123` y con el candidato. En ambos: apertura de la fuente = 2 lecturas de Progreso + 2 overview operacionales; tocar punto = 0 adicionales; perder/recuperar foco = 1 overview + 1 lectura de Progreso. Son revalidaciones existentes que esta entrega conserva. Antes el toque despachaba navegación; ahora no. La medición de fuente no monta el destino después del push simulado: abrir el original añade las lecturas habituales del detalle de fecha, únicamente a pedido. No se midió latencia de red ni de iPhone. Sin cambios de endpoint, lector, payload, caché o cálculo de #367.

Comprobación nativa pendiente en la [checklist única](progress/367-qa-fisica.md#cuerpo-402--inspección-y-registro-original). Esta entrega no cubre Nutrición/Métricas/Insights profundos, no integra #441 y no cierra #402.

# Actividad y hábitos

## Producto dinámico

**IMPLEMENTADO:** `/progress/metrics` se construye desde `user_metrics` + `daily_metric_values`. Las métricas custom aparecen sin código por nombre.

La definición contiene:

- UUID estable;
- `system_key` opcional;
- `name`, `unit`;
- `value_type`: `integer`, `decimal` o `duration` (minutos);
- `target_value` opcional;
- `sort_order`, `is_active`, `archived_at`.

La tabla de valores exige uno por fecha/métrica/usuario, valores no negativos y enteros para `integer`/`duration`. Guardar input vacío elimina el row; guardar `0` hace upsert de cero.

## Analytics implementado

- agregación: promedio de valores presentes;
- mediana, mínimo, máximo y cambio primero/último como contexto de reporte;
- período actual vs. anterior equivalente mediante Comparisons;
- coverage = rows reales / días elegibles;
- hoy en curso excluido del promedio y coverage;
- objetivo actual mostrado sólo como referencia;
- gráfico de una métrica por eje, con huecos reales;
- selector local sobre definitions + values cargados en grupo;
- resumen general, cambios determinísticos, consistencia, objetivos descriptivos y detalle de métrica.

La consistencia describe registro, no cumplimiento. “26 de 28 días” significa rows existentes. Un cero cuenta dentro de los 26.

Activas se priorizan; archivadas conservan historial y siguen disponibles en análisis/detalle cuando se seleccionan. Home sólo promueve métricas activas.

## Exploración Mobile de Métricas — #402 (10/11/2026)

`MetricTrendChart` conserva la inspección de `PeriodChart`: un toque selecciona fecha/rango con año, valor, unidad y muestra; no navega ni lee. «Abrir registro diario original» lleva al `DailyMetricsScreen` existente en la fecha exacta. La métrica se identifica por UUID, se destaca visualmente y para VoiceOver sin abrir otro editor ni reactivar una definición archivada. Historial e Insights conservan sus accesos.

La selección vive en la pantalla de origen, acotada a cuenta/cliente, métrica/definición, período y A/B. El detalle se apila en el mismo stack de Progreso; volver conserva ese contexto y el origen Insights. Las invalidaciones existentes vuelven a leer tras guardar/borrar: la inspección deriva del DTO nuevo, muestra «Sin dato» si se eliminó el valor y deja de ofrecer la fuente si desaparece el intervalo. Una relectura fallida conserva la lectura confirmada con aviso. Un cambio de unidad/tipo/nombre/estado o cuenta retira la selección anterior.

Los agregados conservan promedio y número de días con dato; el contrato no entrega fechas contribuyentes ni valores diarios dentro de cada barra. «Recorrer días del intervalo» abre su primera fecha real en el calendario diario existente, con sus límites explícitos; no atribuye el promedio a esa fecha. Se recorren días a pedido, incluidos los que no tienen valor, sin consultas en bloque automáticas. Un intervalo parcial de un solo día sigue identificado como agregado. A/B mantiene los resúmenes y razones canónicas de no comparabilidad; no se fabrican barras de referencia. Nombre, unidad y objetivo son de la definición actual, sin reconstruir versiones históricas. Cero, duración, vacío y hoy en curso mantienen sus semánticas.

**Costo:** mismo fixture local y caché real, antes (`f11047f`) y después: 1 lectura agrupada al abrir el gráfico, 0 adicionales al seleccionar/cambiar/quitar puntos; 1 lectura agrupada de día al abrir un original frío, 0 escrituras. Se reutilizan las lecturas confirmadas/invalidaciones existentes; no cambia lector, contrato, paginación, endpoint ni payload. No es una medición de latencia en red real. Verificación dirigida, tipos y lint; navegación/VoiceOver/escala de texto nativos pendientes en la [checklist única](progress/367-qa-fisica.md#métricas-402--inspección-y-original-diario). Sin simulador/build/instalación por la build iOS paralela. #402 permanece abierto; no incorpora #441 ni cambia #367.

## Límites semánticos

Las cuatro limitaciones del catálogo dinámico descritas antes son especialmente importantes aquí: promedio único, objetivo sin dirección, denominador no recortado por lifecycle y ausencia de metadata temporal custom. No deben ocultarse mediante heurísticas por label/unidad.

# Historial diario

## Rol

**IMPLEMENTADO:** `/history` es reconstrucción factual y auditoría de una fecha, no analytics. No presenta tendencias, comparaciones ni relaciones.

El orden principal del detalle es:

1. fecha;
2. resumen del día;
3. métricas;
4. entrenamiento;
5. nutrición;
6. comidas;
7. cuerpo/contexto cuando existen;
8. navegación anterior/siguiente.

El resumen sólo incluye hechos existentes. Un día completamente vacío dice “No hay registros para este día”; no fabrica cero calorías, pasos o entrenamientos.

## Composición de datos

`getDailyHistoryDetail()` carga en paralelo:

- `getNutritionDay(date, { createIfMissing: false })`;
- sesiones completadas y luego sus ejercicios/sets agrupados;
- medida corporal de `measured_on=date`;
- eventos nutricionales de la fecha;
- definiciones y valores personales del día.

Métricas archivadas aparecen si tenían valor. Las activas sin valor se ofrecen sólo en el editor. Un row con cero aparece como dato real.

La sesión resume nombre snapshot, hora, duración, ejercicios, sets, volumen y sensaciones; el drill-down abre la sesión real. Comidas normales abren el flujo existente; `legacy_daily_summary` es histórico de sólo lectura. El bloque nutricional mantiene separadas calorías, objetivo, gasto, balance y diferencia vs. objetivo.

El editor de métricas usa labels integrados en el borde, unidades visibles y el mismo parser/tipo canónico. Puede corregir un valor archivado preexistente, no crear historia nueva para una archivada.

La navegación usa fecha ISO y un vocabulario cerrado de origen (`history` o `calendar + month`). No acepta return URLs arbitrarias, preserva el origen y bloquea días futuros. Hoy se marca “en curso” y muestra lo registrado hasta ese momento.

## Recorrido Mobile por fecha — sesiones originales #402 (10/11/2026)

El día global usa los UUID ya presentes en su vista previa para abrir `train/history/[id]`, con `historyDate` y el `historyMonth` validado. Reutiliza `ListRow`, `CompletedSessionScreen`, la corrección existente y `ReturnToHistoryDay`; no solicita detalles al renderizar filas. El retorno conserva la fecha de origen incluso después de corregir, o si la sesión ya fue descartada/no está disponible. Recuperar el foco relee esa fecha mediante `useHistoryResource`: verdad nueva tras cambios, o lectura confirmada con aviso si falló la actualización; cambios de fecha/cuenta ignoran respuestas anteriores.

El recuento independiente se distingue del máximo de tres sesiones de la vista previa. Cuando hay más, se indican visibles/total y se usa «Abrir Training del día» para el resto, sin otro paginador. Un total desconocido no se convierte en cero; una contradicción entre total y filas pide actualizar/consultar el detalle. Las sesiones en curso siguen separadas y las descartadas no se incorporan a la lista canónica de terminadas.

Se corrigió una inconsistencia reproducida: Training ya montado conservaba su día local al recibir otra fecha de ruta. Una fecha nueva ahora selecciona ese día/mes y la vista Sesiones; un parámetro sin cambios conserva la navegación local. Los pesajes exactos en 0 kg se identifican como no válidos, sin sustituirlos por otro registro ni ocultar el acceso a Cuerpo para corregirlos.

**Costo:** mismo fixture local, parser/controlador reales con transporte simulado, antes/después (`97970c4`/candidato): 1 lectura Mobile API de día, 1 de mes y 0 lecturas de detalle de sesión al presentar la vista previa. El toque de calendario no precarga sesiones; el detalle se lee sólo al abrir su ruta existente. Sin cambios de backend, contrato, payload, SQL, caché o paginación. No se midió latencia de red real. Pruebas dirigidas de Mobile y contrato, tipos y lint; QA nativa/retorno real pendientes en la [checklist única](progress/367-qa-fisica.md#recorrido-histórico-402--día-sesiones-y-retorno). No termina #402 ni modifica #367/#441.

# Relaciones V2

## Diferencia frente a Comparaciones

| Motor | Pregunta | Variables |
| --- | --- | --- |
| Comparaciones | ¿Qué cambió entre A y B? | la misma métrica, dos referencias |
| Relaciones | ¿Dos variables parecen acompañarse? | exposición A y outcome B compatibles |

Una flecha `A → B` expresa dirección analítica/temporal, no causalidad.

## Arquitectura del motor

`src/lib/progress/relationships/` separa:

1. tipos y thresholds;
2. catálogo de variables y compatibilidad explícita;
3. alineación temporal;
4. asociación y quality;
5. outcome de performance canónico;
6. ranking de highlights;
7. loader/read model y UI.

No persiste resultados. Mismos datos + período + variables producen el mismo resultado.

## Catálogo y compatibilidad

El catálogo parte de métricas Foundation, excluye targets/variables sin semántica segura y agrega `training.performance.comparable` como outcome especializado.

Roles actuales:

- Body: outcome;
- Training: outcome;
- Nutrition: exposure;
- Activity: exposure y outcome.

`relationshipPairFor()` construye pares aprobados por identidad y dominio. No ejecuta la matriz completa numérica. Ejemplos implementados:

- Activity ↔ Activity: same-day, simétrico;
- Nutrition → Activity: same-day;
- carbohidratos → performance/carga de sesión próxima;
- built-ins `sleep`/`water` → sesión próxima, usando `system_key`;
- proteína o balance → performance semanal con ventana previa;
- calorías/built-ins compatibles → sesiones semanales;
- Nutrition → Body mediante exposición previa y cambio entre mediciones reales.

Custom metrics compatibles entran en análisis genérico same-day. “Sueño”, “Agua” o “Dolor” escritos como label custom no obtienen semántica especial.

Algunas métricas se excluyen expresamente: objetivo/gasto como variables de relación, sets por sesión, volumen y escalares de performance que podrían confundirse con performance contextual. Balance energético sí es elegible y mantiene `consumo - gasto`.

## Temporalidad

Perfiles tipados implementados:

- acute `same_day`;
- acute `previous_day` (soportado por el alineador; no es seleccionado actualmente por el catálogo de pares);
- acute `same_day_or_next_session`, máximo un día;
- chronic `trailing_window` de 7, 14 o 28 días, con unidad semanal o medición.

Reglas de alineación:

- same-day usa medianas si hay múltiples muestras de una variable en la fecha;
- previous-day no cruza el inicio del período;
- next-session asocia una exposición diaria a lo sumo a una sesión; una fecha usada no se duplica arbitrariamente;
- Body calcula exposición previa a la fecha real y outcome como cambio contra la medición previa; no hace forward-fill;
- las ventanas de training producen observaciones semanales, no días pseudorreplicados;
- no se leen ventanas anteriores al rango seleccionado para fabricar el primer punto;
- se requiere cobertura de al menos 50% de días dentro de una ventana crónica;
- `inProgressDate` se excluye.

## Performance como outcome

Cada sesión completada puede producir un outcome: porcentaje de comparaciones de ejercicio que mejoraron contra los 28 días previos. La fuente sigue siendo el comparator canónico y conserva `exercise_id + weight_mode`.

Sesiones sin ejercicios comparables se excluyen. No se suman kg entre ejercicios, no se convierte volumen en performance y no se crea un score de fuerza.

## Método de asociación

Para pares numéricos:

- Spearman por rangos con ranks promedio en empates;
- sólo pares reales, sin imputación;
- mediana como tendencia central;
- split temporal en dos mitades para estabilidad cuando hay al menos 8 muestras;
- grupos lower/higher sólo si existe un corte por valores distintos y al menos 4 observaciones por grupo;
- efecto de grupos escalado por IQR (o rango si IQR=0).

El coeficiente técnico aparece sólo en metodología; la UI prioriza conclusión, muestra, coverage y comparación de medianas.

## Thresholds y quality

`RELATIONSHIP_THRESHOLDS` centraliza:

- coverage mínimo: 0,5;
- valores distintos mínimos por variable: 3;
- grupo mínimo: 4;
- muestra mínima: 12 días, 8 sesiones, 6 semanas o 4 mediciones;
- clear: `|rho| >= 0.6`, 20 muestras, coverage 0,7, estabilidad 0,35 y efecto/grupos suficientes;
- moderate: `|rho| >= 0.4`, 12 muestras, coverage 0,55, estabilidad 0,2 y efecto/grupos suficientes;
- weak: `|rho| >= 0.2` una vez superados los requisitos básicos.

Estados exactos:

- `Señal clara`;
- `Tendencia moderada`;
- `Tendencia débil`;
- `Sin relación clara`;
- `Datos insuficientes`.

`Datos insuficientes` significa que no pudo evaluarse con honestidad (poca muestra/intersección/variación). `Sin relación clara` significa que sí pudo analizarse y la señal fue baja. Dirección positiva/negativa es independiente de quality y de cualquier juicio bueno/malo.

## Highlights

`getHighlightedRelationships()`:

1. recibe sólo pares compatibles;
2. ordena por relevancia semántica;
3. descarta variables con menos de dos muestras;
4. deduplica pares simétricos;
5. limita a 4 candidatos custom↔custom y 12 candidatos totales;
6. ejecuta el análisis;
7. conserva sólo `clear` o `moderate`;
8. ordena por quality, coverage, magnitud y relevancia;
9. limita diversidad a dos por par de dominios;
10. devuelve como máximo tres.

No rellena el resultado con señales débiles. La Home consume el helper server-side; no replica matching, estadística ni ranking.

## Lenguaje y metodología

La conclusión y el insight se generan con templates determinísticos. Se permiten “se asocia”, “tendió a acompañar”, “coincidió” y “en tus registros”. Se prohíbe convertir una asociación observacional en “causó”, “provocó” o “hizo que”.

El resultado presenta período, variables, ventana, unidad observacional, muestra, coverage, missing handling, Spearman, mediana y notas específicas (Body real, performance contextual, semanas). No declara significancia estadística ni p-values.

# Home de Progreso

## Primera adopción Mobile de Progreso VNext — #402 (09/11/2026)

La portada Mobile pasa a una composición editorial de Entrenamiento, Cuerpo y Nutrición, sin selector global obligatorio. Esta primera entrega usa **los últimos 30 días hasta hoy Córdoba**, con fechas explícitas. La composición configurable anterior sigue completa en «Explorar período y A/B» (`progress/period`): Mis vistas, áreas, récords/cambios, conexiones, observaciones, Etapas y sus detalles no se sustituyen. Métricas personales y Recorrido por fecha conservan sus destinos existentes. El resto de este capítulo documenta el modelo canónico y la Home Web, que esta entrega no modifica.

| Elemento Mobile | Fuente reutilizada y significado | Límite de la primera entrega |
|---|---|---|
| Entrenamiento | `ProgressOverview.training`: sesiones/días y series completadas; `sparks.training` representa **actividad**. `inPeriod` compara primera contra última sesión compatible del ejercicio dentro de la ventana. | Actividad no mide rendimiento. El conteo comparable no es un récord histórico, suma de kg ni score de fuerza; el detalle conserva referencias/métodos. |
| Cuerpo | Observaciones canónicas de `bodyReport`: último pesaje **de la ventana**, fecha y cantidad; diferencia primera/última solo con dos registros. `sparks.weight` es el último pesaje real de cada intervalo. | Un registro no produce tendencia; no se arrastra un peso exterior a la ventana ni se rellenan huecos. No es una nueva tendencia semanal. |
| Nutrición | `aggregateNutritionReport`: promedios registrados por días cerrados con dato completo del nutriente entre las comidas registradas; denominadores propios de kcal/proteína y objetivo histórico acreditado. `sparks.nutrition` usa los mismos días, promediados por intervalo. | Hoy no entra al promedio; días con registro, días usados y población con objetivo son distintos. Ingesta no registrada no es cero ni ayuno. No se añade gasto estimado: el overview no lo transporta. |

**Brecha y compatibilidad mínima:** el overview ya contiene los valores/gráficos, pero no las fechas exactas del primer/último pesaje ni los denominadores independientes de Nutrición. `panorama=1` añade únicamente esos metadatos desde las mismas lecturas ya resueltas; no crea otro lector, endpoint, join, consulta histórica ni cálculo analítico. Sin el opt-in la respuesta anterior permanece idéntica para clientes instalados. Mobile acepta respuestas sin el campo e identifica fecha/cobertura no disponibles; ante un servidor que rechaza el flag con 400 hace una sola lectura de compatibilidad, sin tratar 401 o errores de red como versión antigua.

**Recorridos a pedido:** «Últimos tres meses», «Semanas, A/B y coincidencias descriptivas» y «Ver contexto y comparación de sesiones» abren las rutas existentes de Entrenar. `InsightsOrigin.fromProgress='1'`, validado y propagado por los helpers actuales, habilita «Volver a Progreso» con destino fijo. El retorno desde Nutrición/Cuerpo/métricas y evidencia conserva período, A/B, semana, grupo, página, sensación y revisión existentes; Entrenar sin ese origen conserva su recorrido. Selecciones y revisiones siguen a cargo de sus pantallas, no de una copia en Progreso.

**Costo comprobado con fixture controlada (no producción):** misma cuenta, rango y caché vacía; abrir la composición anterior dispara 4 GET (overview, vistas, conexiones e insight); la nueva abre 1 GET de overview. Mostrar/tocar los enlaces sin montar su destino no añade lecturas Insights. El overview medido pasa de **3.334 a 3.513 bytes JSON UTF-8 (+179)**; su fixture conserva **2 RPC y 2 comprobaciones de lectura por owner**, sin fuentes adicionales. El servidor anterior requiere 2 GET solo en el fallback 400. Vistas/conexiones/observaciones se leen al abrir el período configurable; Insights empieza al abrir su destino. No se midió latencia de producción ni una mejora porcentual.

**Caché e interacción:** `useCachedRead`/invalidaciones confirmadas existentes, clave propia por cliente/cuenta y ventana; última lectura conservada durante revalidación/error. Portada sin lecturas mientras está oculta; desde #1050 queda montada tras la primera visita, porque desmontarla al perder foco oscurecía la pantalla en cada entrada. `PeriodChart` y tokens existentes: toque inspecciona rango/valor/agregación; solo el botón abre el detalle. Header proporcional a Dynamic Type y sin reducción por scroll con Reducir movimiento. Observación visual acotada con app Dev existente, fixture en memoria, claro/oscuro y tamaño accesible; no acredita navegación nativa completa, VoiceOver ni QA física. Harness y Metro propios retirados al entregar.

**Continuidad #402:** jerarquizar hallazgos canónicos en portada sin recalcular/rankear métodos, afinar la densidad conjunta en iPhone y decidir ventanas distintas por dominio solo si sus fuentes lo permiten. Última sesión y mayor profundidad gráfica quedan para siguientes incrementos. Esta entrega no termina #402/#367, no habilita asociaciones ni ejecuta #441. La comprobación física vive en la [checklist única](progress/367-qa-fisica.md#progreso-vnext--primera-entrega-402).


### Hallazgos editoriales de portada — siguiente entrega #402

Inventario fijado sin consultar resultados personales: **hasta tres observaciones**, en este orden: (1) un récord ya clasificado por `training.general.performance`, (2) un resultado comparable de primera/última sesión de `trainingInPeriodDto`, (3) un cambio de promedio registrado de Nutrición con elegibilidad y clasificación canónicas, primero calorías y después proteína. Dentro de los ejercicios se elige por UUID ascendente, sin priorizar signo o magnitud. Se conservan resultados iguales cuando el comparador los clasifica como comparables; evidencia ambigua/insuficiente no se transforma en hallazgo. No hay cupos que deban llenarse.

Cada observación incluye método **Progreso** (no se convierte en un método de Insights), ventana, referencia, cobertura disponible y destino a registros. Un récord es la marca de la regla común (`trainingRecord`, #929): el mayor peso, o las mayores reps con un peso ya usado. Su cobertura cuenta series actuales evaluadas, sin inventar un denominador histórico. La comparación primera/última conserva sus fechas y sesiones utilizables. Nutrición conserva denominadores distintos de días cerrados con dato del nutriente; registro completo entre comidas registradas no confirma ingesta completa. Se deduplican solo resultados semánticamente idénticos, incluyendo método/referencia/cobertura: un récord y un cambio del mismo ejercicio permanecen distintos.

Las coincidencias descriptivas no están resueltas en el overview; continúan en el acceso existente a semanas/A-B/coincidencias, bajo demanda. No se leen grupos de Insights ni se inventa una coincidencia para cubrir una posición editorial. También permanece disponible toda la composición de «Explorar período y A/B».

La proyección opcional `findings=1` usa los contextos ya resueltos del mismo overview, reutilizando el cálculo `inPeriod` una sola vez. Se transportan como máximo tres resúmenes, no listas de sesiones/IDs. El flag ausente mantiene idéntica la respuesta previa, incluso para el cliente de #448. Mobile acepta campo ausente como **no disponible**, distinto de lista vacía; ante 400 prueba una vez el panorama previo (y su fallback ya existente si el servidor es aún anterior), nunca ante 401/red. La apertura actual sigue siendo un GET y ninguna lectura de Insights. Mediciones y validación se registran sobre el candidato en el PR.

Medición del mismo fixture/rango/caché vacía antes y después: **1 → 1 GET**; desplegar/cerrar un hallazgo no agrega peticiones. JSON UTF-8 del overview:

| Fixture | Antes | Después | Fuentes |
|---|---:|---:|---|
| Récord y cambio del mismo ejercicio (2 hallazgos) | 2.165 B | 3.159 B | 1 lectura de Training → 1 |
| Tres posiciones ocupadas, incluyendo Nutrición | 3.926 B | 5.347 B | 2 RPC y 2 comprobaciones por owner → iguales |

El desglose exacto del candidato se conserva en el PR; estas son mediciones controladas de transporte, no latencia ni consultas en producción. Servidor #448: 2 GET por el fallback del nuevo flag, conservando fechas/cobertura; servidor anterior a #448: hasta 3 GET por la cadena finita de compatibilidad. No hay reintentos de autenticación o red por estos flags. Al abrir registros se ejecutan las lecturas habituales del detalle, a pedido.

La referencia/cobertura se despliega de a una, con `InsightRow`, texto adaptable y VoiceOver; solo la acción explícita abre registros. La selección local se conserva al volver y se retira al cambiar de cuenta; lecturas e invalidaciones siguen en la caché existente. Al abrir registros desde portada se aplica la ventana compartida antes del primer lector, con comparación apagada para el ejercicio y referencia explícita para el cambio alimentario; así no hereda un A/B ajeno. Los detalles mantienen su relectura habitual de Progreso: no se introduce una revisión fijada de Insights ni se promete reproducir una observación después de editar sus registros.

### P0-B — Panorama primero y síntesis editorial compacta (10/11/2026)

La portada prioriza Entrenamiento, Cuerpo y Nutrición antes del inventario de hallazgos. Cada cabecera es una acción explícita al detalle existente; conserva la ventana común de 30 días y sus fechas. Entrenamiento usa el conteo canónico `inPeriod` (mejoraron/comparables, primera frente a última sesión); sin comparación utiliza sesiones registradas e identifica disponibilidad/insuficiencia. El minigráfico sigue mostrando **actividad en series**, no rendimiento. Cuerpo muestra el último peso válido de la ventana, fecha y muestras, sin atribuir tendencia a un registro. Nutrición conserva kcal y proteína por día utilizado, con denominadores independientes; los objetivos históricos y explicaciones completas permanecen en su detalle.

`PeriodChart.compact` reduce sólo el área de trazado del preview de 140 pt al token táctil de 44 pt; mantiene proporciones, huecos, cero y targets de al menos 44 pt, con scroll horizontal. Los consumidores profundos conservan su geometría por defecto. La lectura seleccionada reserva altura intrínseca para fecha/rango y unidad; texto accesible apila las cifras, sin reducir su fuente ni exigir las tres áreas completas en una pantalla.

Los hallazgos conservan inventario, método, referencia, cobertura y fuentes; un inventario vacío ocupa una nota breve y no se confunde con error/servidor anterior. Los accesos secundarios pasan a filas editoriales: Métricas, períodos/A-B/Mis vistas/Etapas, calendario global existente y un grupo desplegable de contexto/relaciones. Este grupo y el hallazgo abierto se retienen al volver dentro de la misma cuenta; otra cuenta los retira. «Recorrido por fecha» corrige el destino legacy de Training a `/history/calendar`, sin cronología o lector nuevos. No se inventa una última sesión ni se cambia #367/#441.

**Verificación:** 93 pruebas en 8 suites dirigidas, tipos/lint, guarda compartida y export iOS con la configuración real. El primer export tomó un contexto de rutas de otro worktree; con `TMPDIR` exclusivo y caché Metro propia se completó, sin cambios de configuración o dependencias. Misma fixture/rango/caché vacía antes (`e494b2b`) y después: **1 → 1 GET**, **0 → 0** adicionales por punto/hallazgo/despliegue; JSON del fixture **5.015 → 5.015 B**. No se midió latencia de producción; no cambian contratos, cálculos ni backend.

**Evidencia nativa:** [manifiesto y límites](qa/402-p0b/evidence.json), [antes](qa/402-p0b/before-3-light.png) / [después](qa/402-p0b/after-3-light.png), [cero hallazgos](qa/402-p0b/after-0-light.png), [oscuro](qa/402-p0b/after-3-dark.png), [viewport 320 pt](qa/402-p0b/after-first-320.png), [texto accesible con scroll](qa/402-p0b/after-large-body.png). App Dev ya instalada en iPhone 18 Pro/iOS 27.0, componentes reales, shell NativeTabs y API en memoria sin cuenta. 320 pt es un viewport restringido del fixture en ese simulador; no otro dispositivo instalado. Capturas PNG recomprimidas sin cambiar píxeles; las referencias C siguen siendo conceptuales. No acredita VoiceOver end-to-end, navegación nativa profunda ni QA física.

**Continuidad:** armonización de entrenamiento/comparadores, Cuerpo, Nutrición, Métricas, Relaciones y shell; continuidad del punto de portada al detalle; acceso a historia extensa y ergonomía A/B/Mis vistas/Etapas. #402 permanece abierto y la comprobación física se conserva en la checklist única #432.


### P1-B1 — Historial y recorrido editorial por fecha (10/11/2026)

Desde `da29cfc`, las tres pantallas globales de Historial mantienen `ScrollScreen`, el lector agrupado y su controlador por cuenta/fecha; **no utilizan el período de Progreso**. El índice muestra fechas completas y dominios confirmados en filas abiertas. El calendario destaca mes/año y hoy; conserva cualquier día pasado válido, vacío, con cobertura incompleta o futuro no seleccionable. Cuatro marcas de posición fija corresponden a Entrenamiento/Nutrición/Cuerpo/Métricas; contorno significa desconocido y no cero. Con Dynamic Type > 1,3 se usa una lista de todas las fechas del mes con los mismos datos, sin otra lectura. A 320 pt la grilla puede desplazarse horizontalmente para conservar sus 44 pt por fecha.

El día histórico reemplaza las cuatro tarjetas por secciones separadas con fecha legible, estado y controles anterior/siguiente/hoy. Acciones compactas Sesiones/Comidas/Registros/Valores conservan las rutas y parámetros `historyDate`/`historyMonth`; sesiones visibles siguen abriendo su UUID y series originales. Total y vista previa de hasta tres no se mezclan. Objetivo, diferencia, gasto estimado, balance y ajustes explícitos de Nutrición siguen disponibles en «Objetivo y balance de esta fecha», un despliegue **local**; no se borran hechos ni se sustituyen con registros vecinos. Medidas importadas/sospechosas, métricas archivadas, cero explícito, 0 kg inválido y fuentes fallidas mantienen sus mensajes.

**Verificación:** 97 pruebas en 6 suites dirigidas, incluyendo lectura/continuidad real del controlador, consumidores de Training y guarda compartida; tipos y lint aprobados. Tras corregir el estrechamiento de un fixture nullable y el mock de dimensiones, se repitió sólo la suite afectada (27/27). No se ejecutaron una suite Mobile completa ni un export iOS; el fixture compiló su bundle Dev con los componentes reales. No hay cambios de backend, contrato, lectores o motores analíticos.

**Consumo medido con el mismo fixture y parser antes/después:** índice **1 → 1 GET / 5.224 → 5.224 B**; día **1 → 1 / 1.015 → 1.015 B**; calendario con mes explícito **1 → 1 / 5.224 → 5.224 B**. Sin mes, el mecanismo existente resuelve primero hoy y después el mes: **2 → 2 / 6.132 → 6.132 B**. Tocar una fecha, abrir una sesión visible o desplegar detalles no agrega peticiones en la pantalla de origen; el destino realiza sus lecturas habituales al abrirlo. Relectura al volver conserva la política existente. Son medidas de transporte de fixture, sin latencia/SQL productivos.

**Evidencia y límites:** [capturas/manifiesto](qa/402-p1b1/evidence.json) con antes/después de índice, calendario y día en claro/oscuro; vacío a 320 pt, parcial y texto accesible. App Dev existente, simulador iPhone 18 Pro/iOS 27.0, Stack real y API/Auth local sin cuenta productiva. Los 320 pt son un viewport restringido del mismo simulador; los tests cubren 320/430 pt. El detalle inferior se desplazó mediante instrumentación temporal ya retirada. No acredita navegación nativa completa a los destinos, barra inferior de la app completa, VoiceOver, Reduce Motion ni QA física. Sin instalaciones o build de Diario. #402 sigue abierto para la armonización del resto de dominios, Relaciones, A/B y Mis vistas.

### P1-B2 — Entrenamiento profundo, actividad legible (10/11/2026)

Desde `012c0f9`, `training-trends-screen.tsx` conserva `ProgressScroll`, período/A-B, lector agrupado, caché y navegación de #454. El resumen **Actividad** separa cifra principal, etiqueta y sesiones; series y duración tienen su espacio y se apilan según el ancho medido del contenedor o Dynamic Type. Ningún valor se recorta ni achica. La duración conserva su significado inicio→fin con descansos. Las referencias A/B se formatean con `useComparisonText` y sus estados canónicos; un valor anterior presente no convierte insuficiencia en una diferencia calculable.

`TrainingChart` mantiene los buckets recibidos y la escala desde cero, con marcas de cero explícito, intervalo en curso y sin rellenar intervalos omitidos. Su ancho crece con el número de buckets y el tamaño de letra: se recorre horizontalmente, con targets de al menos 44 pt y etiquetas del intervalo que envuelve cada barra. Tocar inspecciona fecha completa/rango, valor/unidad y sesiones **sin navegar ni leer**. La acción explícita abre Historial sólo si el bucket es diario y tiene sesiones; una semana/mes parcial de un solo día sigue siendo un agregado, sin inventar un original diario. El contrato actual entrega conteos numéricos, no nulos: un payload incompatible conserva el error del parser, no se transforma en cero.

Medida y selección quedan sobre las ramas de carga, limitadas al cliente y período/A-B. Revalidar actualiza desde la lectura confirmada; un intervalo retirado pierde su fuente y cambiar de cuenta/período retira la inspección. Los selectores usan la alternativa de chips existente con texto accesible. Los resultados por ejercicio separan nombre, estado, señal con unidades y fechas primera→última; clasificación, orden y récords no se recalculan. `ExerciseTrendsScreen`, gráficos de medidas/referencia y retorno a sesión/series permanecen intactos.

**Verificación:** suite Entrenamiento/Ejercicio 37/37 (incluye un caso de unidad del delta A/B: «+1 día», «−1 sesión»); `npm run validate` completo de Mobile: tipos, lint, 219/219 suites y 1.926 pruebas (guardas de carpetas compartidas, entorno público y Auth incluidas) y `config:check`. Export iOS Hermes (9,7 MB) correcto desde la rama, con caché temporal de Metro aislada y sin cambiar configuración. Mismo fixture y parser, pantalla de la base frente a la final: **1 → 1 GET**, **0 → 0** adicionales por inspección/medida/desglose/ejercicio, **3.186 → 3.186 B**; URL/DTO inalterados. El detalle original mantiene sus lecturas habituales a pedido. Sin medición de latencia o SQL productivos.

**Evidencia:** [matriz/capturas](qa/402-p1b2/evidence.json), componentes reales en app Dev ya instalada con NativeTabs y API en memoria, sin cuenta ni escrituras productivas. Entrenamiento/Ejercicio, claro/oscuro, muchos buckets, vacío, viewport 320 pt y accessibility-large con cifras extensas. 320 pt es un contenedor restringido del mismo simulador; los tests cubren ventanas 320/430 pt y ancho medido. El arnés y desplazamiento programático son temporales, retirados. Las capturas no aprueban VoiceOver, Reduce Motion ni el gesto de ida/vuelta nativo completo; el encabezado compartido sigue abreviando título/rango en anchos/tamaños extremos y no se rediseña aquí. QA física en #432. Continúan Cuerpo, Nutrición, Métricas, Relaciones, A/B y Mis vistas; #402 no se cierra.

### P1-B3 — Cuerpo, Nutrición y Métricas: cifras enteras y lectura accesible (10/11/2026)

Desde `fed0146` (#461 integrado). Auditoría previa de las tres pantallas y sus gráficos (`period-chart`, `nutrition-chart`, `metric-trend-chart`, `ProgressScroll`): la inspección local, el acceso a originales por fecha/UUID, el A/B, los estados vacío/parcial/no válido y la cobertura ya estaban resueltos por #455–#457 y no se tocan. Las brechas comprobadas con capturas nativas estaban en los resúmenes:

- **Cuerpo:** último registro y cambio en dos columnas que sólo se apilaban con Dynamic Type; a 320 pt «111,8 kg» y «↘ 12,2 kg» se partían entre valor y unidad. Ahora se apilan según el ancho medido del resumen o el tamaño de letra. Cada cifra es una parada de VoiceOver con el cambio en palabras («bajó 1,6 kg»). La referencia A/B pasa a un bloque propio con etiqueta, valor y cantidad de registros; sin cambio de cálculo.
- **Nutrición:** calorías y proteína siguen lado a lado mientras entran enteras; objetivo histórico promedio y A/B salen de las medias columnas a líneas de ancho completo, con unidad en cada valor de referencia y en la diferencia. Cada cifra conserva su lectura accesible completa (consumo, objetivo, referencia con diferencia con signo) y «—» se lee «sin dato». La cobertura sube a `footnote`. La diferencia sigue siendo entre promedios redondeados, como antes; días sin registro no cuentan como cero.
- **Métricas:** las tres estadísticas pasan a filas cuando no entran enteras en tres columnas (cifras largas, 320 pt o texto grande). Las cápsulas conservan su forma de vidrio con un área táctil de 44 pt; «Archivadas» se anuncia como botón con estado desplegado, no como otra métrica. Un promedio ausente se lee «sin dato».
- **Gráficos:** sin cambios de geometría; la lectura en reposo de Cuerpo y Nutrición pasa a una nota discreta, igual que Entrenamiento.

La regla de apilado (`figure-layout.ts`) estima el ancho de cada cifra desde la escala tipográfica de marca y, ante la duda, apila: nunca reduce la letra. Sin cambios de contrato, endpoint, lectores, cachés, estadísticas ni Insights.

**Verificación:** Progreso, Cuerpo e Insights 42/42 suites (397 pruebas), con casos nuevos de apilado por ancho/Dynamic Type, etiquetas accesibles, «sin dato», cápsulas de 44 pt y «Archivadas»; `npm run validate` completo de Mobile: tipos, lint, 220/220 suites y 1.933 pruebas (guardas de carpetas compartidas, entorno público y Auth incluidas) y `config:check`. Export iOS Hermes (9,7 MB) desde la rama con caché temporal de Metro aislada. Los cuatro avisos `act(...)` de Métricas ya existen en la base.

**Consumo** (mismo fixture y parser, pantallas reales en Jest, antes → después): Cuerpo 4 → 4 lecturas (2 `progress/body` de 1.012 B y 2 de la ficha de Cuerpo de 681 B: la sincronización existente ficha→período del arnés), igual con A/B; Nutrición 2 → 2 (reporte 6.068 B + horarios 588 B) y 3 → 3 con A/B (segundo reporte 6.070 B); Métricas 1 → 1 (1.340 B), igual con A/B. **0 → 0** lecturas por selección de puntos, despliegues y cambios locales. No es una medición en dispositivo.

**Evidencia:** [capturas/manifiesto](qa/402-p1b3/evidence.json): app Dev en un simulador separado (iPhone 18 Pro Max, iOS 27.0) con Metro propio y API en memoria, sin cuenta ni producción; el simulador y Metro 8081 de la build quedaron intactos. Casos claro/oscuro, A/B, 320 pt (contenedor restringido), texto accesible grande y pocos registros. El botón «Tools» del cliente de desarrollo y el sello EJEMPLO son del arnés. No acreditan VoiceOver, Reduce Motion ni QA física; #402 sigue abierto para Relaciones, A/B y Mis vistas.

### P1-B4 — Relaciones y evidencia descriptiva legibles (10/11/2026)

Desde `ab4d1d5` (#465 integrado). Auditoría de `connections-section`, `connection-detail-screen`, `connections-model`, `influence-answer-screen`, `influence-model` y sus entradas desde la portada y Explorar período. Se conservan sin cambios los contratos, lectores, cachés, umbrales, clasificaciones y grupos, el B propio de «Lo que se movió junto» (período anterior equivalente, independiente del comparador general) y el A/B de «Qué influye». La sección del período ya distinguía historias disponibles, insuficientes y con error de lectura, así que no se tocó.

- **Descubrimiento:** desde la portada, «Contexto y relaciones» no llevaba a «Lo que se movió junto» ni a «Qué influye»: solo se llegaba por «Períodos y A/B», sin pista en el subtítulo. Ahora el grupo incluye esas dos entradas, que solo navegan (la portada no suma lecturas), y los subtítulos dicen dónde está cada cosa.
- **Detalle de una relación:** las dos cifras iban siempre en columnas. Con texto grande «1.142 g» se partía, la etiqueta del ejercicio principal se cortaba a 2 líneas y los nombres de la lista a 1. Ahora las cifras se apilan por ancho medido o Dynamic Type (`figure-layout.ts` de P1-B3) y las etiquetas y nombres se ven completos, con los valores debajo. Cada cifra es una parada de VoiceOver con la referencia y el cambio en palabras, y la diferencia de cada ejercicio muestra su unidad.
- **Qué influye:** la diferencia y la calidad de la evidencia estaban en una línea gris pequeña y el aviso de «relación, no causa» aparecía al final. Ahora un bloque debajo de las barras reúne la diferencia entre grupos, la evidencia con sus días y el aviso, en una sola lectura accesible. Fijar en Mis vistas no cambia.

**Verificación:** relaciones, Qué influye, portada, pantallas de Progreso e Insights: 18/18 suites (224 pruebas), con casos nuevos; `npm run validate` completo de Mobile: tipos, lint, 220/220 suites y 1.935 pruebas, `config:check`. Export iOS Hermes (9,7 MB) con caché temporal de Metro aislada.

**Consumo** (Jest, lectores y parsers reales, mismo fixture, antes → después): portada 1 → 1 lectura (3.584 B), abrir «Contexto y relaciones» 0 → 0; sección de relaciones 1 → 1 (5.474 B); el detalle (otra pantalla) reutiliza esa lectura, 0 → 0; respuesta de Qué influye 1 → 1 (859 B). No es una medición en dispositivo.

**Evidencia:** [capturas/manifiesto](qa/402-p1b4/evidence.json), con simulador separado, Metro propio y API en memoria; la build, su simulador y Metro 8081 quedaron intactos. No acreditan VoiceOver, Reduce Motion ni QA física. #402 sigue abierto para A/B y Mis vistas.

### P1-B5 — A/B, Mis vistas y Explorar legibles (10/11/2026)

Desde `dcafb07` (#469 integrado). Se auditaron `period-controls`, `period-sheets`, `range-calendar`, `my-views`, `views-edit-screen`, `explore-screen`, `explore-sheets` y `overview-screen`. Se conservan sin cambios los períodos A/B independientes y sus poblaciones, los métodos, las fechas, las versiones/CAS de Mis vistas, la idempotencia y el aislamiento por cuenta, los objetivos sin retroactividad y la diferencia entre ausencia y cero. Las hojas de Explorar ya cumplían (filas de 52 pt, textos sin cortar) y no se tocaron. `period-selector.tsx` no tiene consumidores.

- **Mis vistas:** la cifra de cada vista usaba `adjustsFontSizeToFit` (se achicaba para entrar) y los nombres, resúmenes y motivos se cortaban a 1–2 líneas. Ahora nada se corta ni se achica. La grilla pasa a una vista por fila cuando las cifras no entran enteras en dos columnas o con texto grande (`figure-layout.ts`, con columnas configurables). «Editar» tiene 44 pt.
- **Editar Mis vistas:** nombres y detalles completos; la papelera tiene un área táctil de 44 pt. Orden, renombre, borrado y conflictos no cambian.
- **Período y A/B:** la línea de fechas bajo la tira ya no se corta. En Comparar, A y B dicen cuánto dura cada uno (p. ej., 17 frente a 31 días) y se apilan con texto grande. Los atajos y las flechas de mes llegan a 44 pt. Las filas del calendario crecen con Dynamic Type: antes los números se superponían.
- **Explorar:** con texto grande, cada campo apila etiqueta y valor, y el nombre de la medida no se corta. En los desgloses, nombre y cifra van en su propia línea sobre una barra de ancho completo (antes: etiqueta de 108 pt cortada y valor de 82 pt partido). Cobertura y referencia pasan a `footnote`.
- **Entrada directa:** «Lo que se movió junto» en la portada abre Explorar período con `focus=connections`, que muestra esa sección primero. Mismo período, mismas lecturas y ningún componente compartido nuevo; sin el parámetro, el orden no cambia.

**Verificación:** Progreso e Insights 37/37 suites (361 pruebas), con casos nuevos (Comparar con A/B de distinta duración, grilla y edición de Mis vistas, desgloses y campos de Explorar, entrada directa); `npm run validate` completo de Mobile: tipos, lint, 221/221 suites y 1.940 pruebas, `config:check`. Export iOS Hermes (9,7 MB) con caché temporal de Metro aislada.

**Consumo** (Jest, lectores y parsers reales, mismo fixture, antes → después): Explorar período 4 → 4 lecturas, igual con `focus=connections` y con A/B de 31 frente a 17 días; abrir Comparar 0 → 0; edición de vistas 1 → 1; Explorar 1 → 1, y abrir la hoja de medidas 3 → 3 (métricas, Cuerpo y ejercicios: ya ocurría). No es una medición en dispositivo.

**Evidencia:** [capturas/manifiesto](qa/402-p1b5/evidence.json), con simulador separado, Metro propio y API en memoria; la build, su simulador y Metro 8081 quedaron intactos. No acreditan VoiceOver, Reduce Motion ni QA física. #402 sigue abierto: falta la conciliación transversal de Progreso VNext y sus criterios de aceptación.

### P1-C1 — Conciliación: continuidad, A/B explícito y «Notamos algo» (10/11/2026)

Desde `116b2c7` (#474 integrado). Último PR correctivo de la conciliación P1-C de #402; no cambia contratos, endpoints, motores, umbrales ni Insights #367.

- **Continuidad de minigráficos:** el punto inspeccionado en los minigráficos de Entrenamiento, Cuerpo y Nutrición de la portada se guarda en el estado de la pantalla, con su cuenta y su ventana, así que sigue elegido al volver. Viaja al detalle como parámetros de ruta (`portada-point.tsx`), sin estado global ni lecturas nuevas. El detalle lo **preselecciona solo si es el mismo dato**:
  - **Entrenamiento:** mismo intervalo y las mismas series, porque el minigráfico y el detalle suman series por intervalo.
  - **Cuerpo:** el último pesaje válido del intervalo, con el mismo valor, porque el minigráfico muestra el último pesaje.
  - **Nutrición:** nunca, porque el minigráfico promedia los días completos y el detalle es diario.

  Cuando no hay equivalente, el detalle dice de dónde viene el lector y no selecciona otro dato. Un cambio de cuenta, período o comparación, la desaparición del dato o la elección del propio lector retiran el contexto. La inspección y el acceso a originales no cambian.
- **A/B explícito:**
  - **Explorar:** muestra por separado la cobertura de este período y la del período de comparación (días con dato de días elegibles), también por grupo cuando hay comparación, con «sin dato» distinto de un cero real. Si se comparan sumas de ventanas de distinta duración, advierte que la diferencia de totales no es por día.
  - **Chip de comparación compartido:** si A y B duran distinto (p. ej., 17 y 31 días), lo dice y aclara que los totales no son equivalentes, también para VoiceOver.
  - Ningún cálculo se normaliza.
- **«Notamos algo»:** antes, abrirlo cambiaba el período compartido a 3 meses, y Explorar período volvía a leer 3 veces al regresar. Ahora la respuesta lee su ventana de 3 meses en un período propio (`window=3m`, con su propio `ProgressRangeProvider`) y muestra lo que lee; al volver, el período queda exactamente como estaba. No cambian la definición, el método, la procedencia ni el aviso de la respuesta, ni el motor que decide cuándo aparece el insight.
- **Truncados:** en Etapas, nombres y fechas del encabezado de la tabla envuelven en lugar de cortarse. El título del encabezado de `ProgressScroll` sigue en una línea: vive en una barra de alto fijo con animación de encogido, y cambiarlo sería un rediseño estructural, fuera de este PR.

**Comparabilidad por variante: brecha documentada, sin cambios aquí.** Desde `20261105223915`, la variante (configuración) se registra por sesión y ejercicio, y el comparador estricto de Insights #367 la usa (`performance-insights-server.ts`). El comparador de Progreso (`training-performance.ts`) agrupa por `exercise_id` y solo separa el modo de carga: no carga esa variante ni usa `implement_snapshot`.

- **Caso reproducible:** mismo ejercicio en «Peso total», primero 50 kg × 8 con mancuernas y después 50 kg × 10 con barra. Resultado: `improved`, «Nuevo récord de reps: 10 con 50 kg».
- **Impacto:** el titular «X de Y mejoraron», el estado por ejercicio, los récords y los hallazgos de rendimiento pueden comparar ejecuciones distintas del mismo ejercicio.
- **Propuesta independiente:** que el comparador de Progreso trate como no comparables las sesiones con variante registrada distinta (o con implemento distinto), reutilizando la identidad de configuración de #367 y con un motivo propio. Esto toca el contrato y el motor del servidor; no se resuelve con presentación.

**Verificación:** Progreso, Insights, Historial y Cuerpo 46/46 suites (456 pruebas), con regresiones nuevas: continuidad en las tres áreas (coincide, no coincide, intervalo distinto, retorno, cambio de período y de cuenta), A/B de 17 frente a 31 días con cobertura parcial, nulos y cero real, chip de duraciones, respuesta con su ventana y período compartido intacto, y Etapas. `npm run validate` completo de Mobile: tipos, lint, 221/221 suites y 1.949 pruebas, `config:check`. Servidor (`src/lib/progress` y contratos de Progreso): 55 archivos aprobados y 2 omitidos (campañas costosas). Export iOS Hermes 9,7 MB con caché de Metro aislada.

**Consumo** (Jest, lectores y parsers reales, mismo fixture, antes → después):
- **Sin cambios:** portada 1 → 1, y elegir un punto 0 → 0. Detalles abiertos desde la portada: Entrenamiento 1, Cuerpo 4 y Nutrición 2, con el punto o sin él, porque la coincidencia es local. Explorar con A/B 1 → 1.
- **«Notamos algo»:** al abrirlo, Explorar período pasa de 3 relecturas a 0 y el período compartido queda en `month` (antes pasaba a `3m`); la respuesta lee 1 → 1.
- No es una medición en dispositivo.

**Evidencia:** [capturas/manifiesto](qa/402-p1c1/evidence.json), con simulador separado, Metro propio y API en memoria. No acreditan VoiceOver, Reduce Motion ni QA física.

### P1-C2 — Comparabilidad real por variante (10/11/2026)

Desde `c40c8f6` (#476 integrado). Cierra la brecha que documentó P1-C1: el comparador de rendimiento de Progreso (`training-performance.ts`) agrupaba por `exercise_id` y solo separaba el modo de carga, así que 50 kg × 8 con mancuernas → 50 kg × 10 con barra daba «Mejoró» y «Nuevo récord de reps».

**Regla.** Dos períodos (o dos sesiones) del mismo ejercicio se comparan solo si coinciden, conocidos en ambos lados:

1. el modo de carga (como antes);
2. el implemento (`implement_snapshot`, sin distinguir mayúsculas ni espacios);
3. la variante, con la misma identidad que el comparador estricto de #367 (`configurationIdentity`): «no aplica» = «no aplica», misma etiqueta registrada (sin distinguir mayúsculas) = misma variante.

Lo desconocido nunca equivale a nada, tampoco a otro desconocido. Sin coincidencia, el ejercicio queda en «Sin comparación» con un motivo propio; no se borra ni se oculta: sus sesiones, series y estadísticas descriptivas siguen iguales.

| Motivo nuevo | Cuándo |
| --- | --- |
| `missing_implement` | falta el implemento en alguna sesión de los dos períodos |
| `different_implement` | implementos distintos, o dos implementos dentro de un período |
| `unknown_configuration` | falta la variante en alguna sesión (incluye historial anterior a la captura) |
| `different_configuration` | dos variantes registradas distintas, o una variante frente a «no aplica» |
| `mixed_configuration` | dos o más variantes conocidas distintas dentro de un período o una sesión |

Los motivos anteriores mandan primero (modo de carga distinto o desconocido, modo no admitido); después se evalúan implemento y variante, y por último las series incompletas.

**Récords.** Un récord (`new_best_weight`, `new_rep_record`) solo se mide contra sesiones anteriores con el mismo modo, implemento y variante. Desde #929 hay una sola regla para Progreso, Inicio y el resumen al terminar (`src/lib/mobile-api/training-record.ts`): solo para el récord, una variante sin registrar se compara con otra sin registrar, nunca con una registrada, y el récord no depende del período de referencia. La comparación del ejercicio contra ese período no cambia. Las «Mejores marcas» del detalle de ejercicio (Web y Mobile) se calculan sobre las sesiones hechas igual que la última, con esa misma identidad (`recordExecution`): una última sin variante registrada toma las demás sin registrar, y una última sin implemento no muestra marcas.

**Consumidores.** Todos leen el mismo comparador, así que la regla llega a: el titular «X de Y mejoraron» (el denominador solo cuenta comparables), el estado por ejercicio, los récords personales, los hallazgos de la portada, el resumen y la lista de Entrenamiento, el recorrido primera → última sesión (`inPeriod`), el detalle de ejercicio, rutinas y músculos de Web, la relación rendimiento de Relaciones (que ahora conserva las variantes al recortar el historial) y la historia de 1RM estimado de «Lo que se movió junto» (excluye los motivos nuevos). Los motivos son texto libre en el contrato, así que los parsers estrictos no cambian; Web y Mobile tienen texto propio para cada uno.

**Lecturas.**
- `loadCompletedTrainingData` suma una lectura paginada y acotada al dueño de `workout_session_exercise_configurations` (3 columnas), en paralelo con ejercicios y series; las columnas estrechas de Inicio suman `implement_snapshot`.
- «Lo que se movió junto» embebe la variante en su lectura de ejercicios (relación 1 a 1): ninguna consulta nueva.
- Récords de Inicio: nueva función `mobile_read_training_records_v2` (EXPAND `20261110120000`, **no aplicada**), igual que la v1 más implemento y variante, con el historial agregado también por implemento y variante y filtrado a los que los tienen conocidos. La v1 queda intacta. Mientras la v2 no exista, el lector cae a la lectura paginada estrecha (correcta, más costosa); nunca a la v1, que daría todo como desconocido. **Orden:** aplicar la v2 antes de desplegar este código.

**Historial anterior a la captura.** La variante se captura desde `20261105223915` y nunca se rellenó hacia atrás; antes de eso no hay variante. Con el fixture del tamaño de la cuenta principal (100 sesiones en 80 días, período de 30 días frente a los 30 anteriores):

| Antigüedad de la captura | Comparables antes → después | Récords antes → después | Motivo |
| --- | --- | --- | --- |
| 0, 5 o 30 días | 5 → 0 | 5 → 0 | `unknown_configuration` |
| 60 días o más | 5 → 5 | 5 → 5 | — |

Es el impacto principal: hasta que el período de comparación también tenga variantes registradas, casi todo queda en «Sin comparación» con «Falta la variante en alguna sesión», en lugar de comparar ejecuciones que pueden ser distintas. Se recupera solo, a medida que se registran variantes; no hace falta migrar datos.

**Consumo** (Supabase simulado con columnas reales, mismo fixture, antes → después):

| Escenario | Requests | Filas | Bytes |
| --- | --- | --- | --- |
| Cuenta principal, captura de 5 días | 4 → 5 | 2.639 → 2.709 | 667.002 → 674.003 (+1,0 %) |
| Cuenta principal, todo con variante | 4 → 5 | 2.639 → 3.314 | 667.002 → 734.503 (+10,1 %) |
| 3 años (700 sesiones), captura de 5 días | 28 → 29 | 26.432 → 26.480 | 6.418.129 → 6.422.930 (+0,1 %) |
| 3 años, todo con variante | 28 → 34 | 26.432 → 31.922 | 6.418.129 → 6.967.135 (+8,6 %) |

La lectura nueva corre en paralelo, así que no alarga la cadena de consultas; los bytes del fixture subestiman las filas reales de ejercicios y series (tienen más columnas), así que el porcentaje real es menor. No es una medición en producción.

## Función y jerarquía

**IMPLEMENTADO:** `/progress` sintetiza y navega; no duplica reportes ni muestra grandes gráficos.

Orden contractual (`PROGRESS_HOME_SECTION_ORDER`):

1. Tu evolución;
2. Qué cambió;
3. Relaciones;
4. Tus hábitos;
5. Explorar tu progreso;
6. Revisar datos.

“Tu evolución” prioriza performance comparable y hasta dos cambios corporales materiales válidos. “Qué cambió” selecciona hasta tres candidatos ya calculados con prioridad Training > Body > Activity > Nutrition, evita repetir la señal protagonista y limita dos por dominio. “Relaciones” consume hasta tres highlights. “Tus hábitos” resume Nutrición y hasta tres métricas personales activas con datos.

No se crean filas vacías para completar una grilla. Un usuario con poca data conserva navegación y empty states compactos. Highlights vacíos mantienen el CTA sin inventar asociación.

## Carga e aislamiento

`getProgressHomeData()` resuelve un período compartido y lanza en `Promise.all` loaders aislados de Training, Nutrition, Activity, Body y Relationships. Cada fallo se registra y se convierte en `null`, de modo que los otros dominios pueden renderizarse.

La Home consume:

- `getTrainingGeneralAnalysis()`;
- `getNutritionReportWithProgressComparison()`;
- `getDailyMetricsReport()`;
- `buildBodyProgressReport()` sobre fuentes agrupadas;
- `getHighlightedRelationshipsForUser()`.

No recalcula comparators, promedios o Spearman.

## Navegación y herencia de período

Destinos canónicos:

| Dominio | Ruta |
| --- | --- |
| Entrenamiento | `/train/progress?view=general` |
| Nutrición | `/today/reports` |
| Cuerpo | `/train/body` |
| Actividad y hábitos | `/progress/metrics` |
| Relaciones | `/progress/relationships` |
| Calendario | `/calendar` |
| Historial diario | `/history` |

Los destinos analíticos heredan preset o rango custom exacto. `progressHomeHref()` normaliza aliases al volver. Calendario e Historial son herramientas factuales y no reciben artificialmente una comparación A/B.

## Inventario de rutas y drill-downs

| Superficie | Estado reproducible |
| --- | --- |
| `/progress` | `period`; `from/to` para custom |
| `/train/progress` | `view=general|routines|muscles|exercises`, período, `routine`, `muscle`, `zone`, filtros y estado de comparación |
| `/train/history/[exerciseId]` | ejercicio por ID y contexto de retorno a Progress, incluido custom range |
| `/today/reports` | período y query de Comparisons |
| `/train/body` | período y selección de métricas/comparación |
| `/progress/metrics` | período, `metric` y query de Comparisons |
| `/progress/relationships` | período, `a`, `b`, `analyze=1` |
| `/calendar` | `month`; cada fecha enlaza a Historial con origen cerrado |
| `/history` | lista o `date`; conserva origen History/Calendar |
| `/train/session/[id]` | sesión real y `return` validado hacia Historial cuando corresponde |

Los drill-downs deben reconstruirse desde una URL directa; no pueden depender de estado efímero de la Home.

# Reglas de insights

Una frase analítica sólo debe emitirse si la capa que la origina confirma:

- métrica y contexto correctos;
- muestra mínima;
- coverage suficiente para ese tipo de insight;
- baseline/target realmente disponible;
- comparabilidad de unidad, modo y scope;
- magnitud/threshold material;
- período en curso tratado según el dominio;
- ausencia de señales mixtas que invaliden la simplificación.

**CONTRATO VIGENTE:** “Datos insuficientes” es un resultado válido y preferible a una conclusión fabricada.

Los insights son descriptivos:

- no infieren causalidad;
- no prescriben una conducta;
- no equiparan aumento con mejora;
- no usan verde/rojo como bueno/malo universal;
- no esconden muestra o coverage cuando afectan interpretación.

Training puede decir que ejercicios comparables mejoraron, no que el volumen probó mayor fuerza. Body puede describir cambio, no afirmar que bajar peso sea positivo. Nutrition separa objetivo y balance. Activity separa consistencia y cumplimiento. Relationships separa dirección y calidad.

# Acceso a datos y performance

## Patrones vigentes

- Adquirir autenticación una vez mediante `AuthenticatedRequestContext` y reutilizarla en loaders compuestos.
- Leer definiciones y valores en grupo, no una query por métrica/día.
- Cargar sesiones, ejercicios y sets por colecciones de IDs, no un request por ejercicio.
- Calcular buckets, agregados, comparisons y selector de gráfico en memoria una vez disponibles los facts.
- Usar `Promise.all` para dominios o facts independientes.
- Mantener analytics en server modules cuando necesitan datos; enviar al client sólo view models y controles interactivos.
- Cambiar métrica/vista en componentes de evolución no debe refetchear facts ya cargados.

Casos concretos:

- Nutrición: una lectura de `day_logs`; luego meals/sessions/planes en paralelo.
- Activity: una lectura de definitions + una lectura agrupada de values para A/B.
- Relationships: carga una vez cada dominio del período, adapta en memoria y analiza un par; highlights prefiltra antes del cómputo.
- Home: loaders de dominios en paralelo y fallos aislados.
- Historial diario: una fecha; no prefetch de meses para presentar el detalle.

**CONTRATO VIGENTE:** evitar N+1 por día, métrica, comida, ejercicio, set o relación candidata. No crear cache persistente de analytics derivados sin una decisión nueva.

**LIMITACIÓN CONOCIDA:** el loader de configuración `getUserMetrics()` comprueba hoy `has_history` con un count por definición. Los reportes analíticos no usan ese camino y sí cargan definitions/values agrupados. Esta excepción de gestión no debe copiarse a nuevos analytics.

# Extensibilidad

## Cómo agregar una nueva métrica estática

1. Confirmar una fuente canónica y su fecha semántica.
2. Añadir `ProgressMetricDefinition` en `src/lib/progress/analytics/catalog.ts` con key estable, source, grain, agregación, missing, coverage, mínimos y comparación.
3. Añadir/adaptar samples en `src/lib/progress/analytics/adapters.ts`; conservar `null`, cero y contexto.
4. Incluir la fuente en el loader del dominio, preferentemente agrupada.
5. Añadir tests de catálogo, adapter, agregación, coverage, baseline vacío/cero y período en curso.
6. Consumir el resultado en el analytics de dominio; no recalcular en UI/Home.

## Cómo agregar una métrica personal

Si la semántica actual es suficiente, crear un row de `user_metrics`; `adaptDailyMetricDefinition()` la incorpora por UUID y `dailyMetricSamples()` lee sus values. No agregar branches por nombre.

Si necesita suma/latest, dirección de objetivo, rango, valores negativos o lag especial, **no alcanza** con la definición actual: primero se requiere extender explícitamente esquema, tipos, adapter y tests. Hasta entonces debe conservarse el comportamiento conservador.

## Cómo agregar un nuevo período

1. Añadir el preset en `PROGRESS_PERIOD_PRESETS` y resolverlo en `periods.ts`.
2. Definir aritmética inclusiva y período anterior equivalente.
3. Actualizar selectores y mappings legacy/Home sólo donde el destino use otro vocabulario.
4. Testear fin de mes/bisiesto, custom, future clamp, buckets, URL y herencia.

No introducir cálculo de fechas dentro de un componente.

## Cómo integrar un dominio nuevo

1. Identificar tablas canónicas y grain real.
2. Crear adapter(s) hacia `ProgressMetricSample`.
3. Declarar métricas en el catálogo con coverage y comparability correctos.
4. Resolver analytics específicos fuera de React.
5. Conectar Comparisons sólo para la misma métrica/contexto.
6. Conectar Relationships sólo mediante pares/ventanas explícitos.
7. Exponer un resultado reusable para Home, sin `home-*-engine` paralelo.
8. Añadir drill-down hacia datos reales y tests contractuales.

## Cómo participar en Comparisons

- `supportsTemporalComparison=true`;
- `comparisonScope` correcto;
- aggregation/missing/coverage/minimumSamples definidos;
- goal sólo si hay regla y fuente reales;
- `samplesByMetric` indexado por la misma key;
- estado de URL mediante helpers de `src/lib/progress/comparisons/navigation.ts`.

Una métrica contextual debe aportar `entityId`/`context` y comparabilidad específica; no degradarla a `same_metric` si eso mezcla entidades.

## Cómo participar en Relationships

1. Evaluar si la variable puede ser exposure, outcome o ambas.
2. Incorporarla al catálogo universal si corresponde.
3. Añadir un par explícito en `relationshipPairFor()`; no habilitar “todo contra todo”.
4. Elegir un `RelationshipTemporalProfile` justificable.
5. Si necesita outcome especial, construirlo desde el comparator canónico.
6. Testear temporal leakage, double counting, pseudorreplicación, missing/zero, sample unit y lenguaje causal.
7. Ajustar thresholds únicamente en `thresholds.ts` y por decisión metodológica, no para hacer aparecer una señal.

## Cómo agregar una visualización

La visualización recibe un analysis/view model existente. Puede elegir formato y escala, pero no debe:

- volver a agregar raw data;
- decidir eligibility;
- inventar ceros o interpolaciones;
- redefinir balance, performance o quality;
- hacer refetch por cambiar selección si el dataset ya está disponible.

# Antipatrones

No hacer:

- tablas paralelas de progreso para hechos ya canónicos;
- un segundo motor de períodos, coverage, comparisons o relationships;
- convertir missing en cero o baseline ausente en baseline cero;
- emitir `Infinity` cuando el baseline real es cero;
- usar una métrica con grain corporal como promedio diario;
- copiar `samples_only` de Body a hábitos diarios;
- forward-fill o interpolar medidas corporales como observaciones;
- promediar lados corporales automáticamente;
- incluir medidas sospechosas en analytics normales;
- usar `profiles.current_weight_kg` como serie histórica;
- comparar ejercicios o `weight_mode` incompatibles;
- sumar kg de ejercicios distintos como fuerza o convertir volumen en performance;
- inventar e1RM;
- inventar subzonas musculares o duplicar sets entre ellas;
- aplicar el target nutricional actual al pasado sin snapshot;
- confundir `consumo - objetivo` con balance energético;
- hardcodear métricas personales por label/unidad;
- tratar objetivo dinámico numérico como “mínimo cumplido” sin dirección;
- afirmar causalidad desde Relationships;
- analizar una matriz N² y elegir correlaciones extremas;
- inflar la muestra con ventanas superpuestas o duplicar una exposición sobre sesiones;
- generar insights con muestra/coverage/comparabilidad insuficientes;
- ejecutar una query por día, métrica, ejercicio, set o candidato.

# Code map

| Responsabilidad | Archivo(s) | Qué contiene |
| --- | --- | --- |
| Tipos Foundation | `src/lib/progress/analytics/types.ts` | métricas, samples, grain, coverage, períodos y eligibility |
| Catálogo universal | `src/lib/progress/analytics/catalog.ts` | Nutrición, Body, Training y adapter dinámico de `user_metrics` |
| Períodos | `src/lib/progress/analytics/periods.ts` | presets, custom, anterior equivalente, buckets inclusivos |
| Agregación/coverage | `src/lib/progress/analytics/engine.ts` | análisis de métrica, series y comparabilidad base |
| Adapters | `src/lib/progress/analytics/adapters.ts` | fuentes canónicas → `ProgressMetricSample` |
| Catálogo server | `src/lib/progress/analytics/server.ts` | lectura agrupada de `user_metrics` |
| Tests Foundation | `src/lib/progress/analytics/foundation.test.ts` | contratos de períodos, missing, coverage, adapters y contexto |
| Comparisons | `src/lib/progress/comparisons/types.ts`, `src/lib/progress/comparisons/engine.ts`, `src/lib/progress/comparisons/navigation.ts` | referencias A/B/goal, deltas, insights, series y URL |
| UI Comparisons | `src/components/progress/comparison-configurator.tsx`, `src/components/progress/comparison-workspace.tsx`, `src/components/progress/comparison-summary.tsx`, `src/components/progress/comparison-insights.tsx`, `src/components/progress/comparison-evolution.tsx` | configuración y presentación reusable |
| Tests Comparisons | `src/lib/progress/comparisons/comparisons.test.ts`, `src/lib/progress/comparisons/components.test.ts` | baseline cero/ausente, goals, coverage y UI |
| Source Training | `src/lib/phase2/training-analysis.ts`, `src/lib/phase2/training-robust.ts` | read model histórico y loaders agrupados |
| Navegación Training | `src/lib/phase2/training-analysis-navigation.ts` | serialización de vistas, filtros, comparación y exercise drill-down |
| Comparator Training | `src/lib/progress/training-performance.ts` | performance contextual, load y sensaciones |
| Rutinas | `src/lib/progress/training-routines.ts` | identidad histórica, performance, carga y composición |
| Músculos | `src/lib/progress/training-muscles.ts` | grupos reales, subzonas y scopes |
| Ejercicios | `src/lib/progress/training-exercises.ts`, `src/lib/phase2/exercise-insights.ts` | exploración, marcas, evolución e historial |
| UI Training | `src/app/(app)/train/progress/page.tsx`, `src/components/progress/training-*.tsx` | General/Rutinas/Músculos/Ejercicios y drill-downs |
| Detalle de ejercicio/sesión | `src/app/(app)/train/history/[exerciseId]/page.tsx`, `src/app/(app)/train/session/[id]/page.tsx` | reporte por ejercicio y sesión factual |
| Tests Training | `src/lib/progress/training-*.test.ts` | comparator, rutinas, músculos y ejercicios |
| Facts Nutrición | `src/lib/nutrition/reports-core.ts`, `reports.ts` | read model diario, carga agrupada, resúmenes y A/B |
| Analytics/UI Nutrición | `src/lib/nutrition/report-v2.ts`, `src/components/nutrition/nutrition-report-*.tsx` | días destacados, energía, macros, evolución y detalle |
| Ruta Nutrición | `src/app/(app)/today/reports/page.tsx` | composición del reporte |
| Tests Nutrición | `src/lib/nutrition/reports.test.ts`, `src/lib/nutrition/report-v2.test.ts`, `src/lib/nutrition/report-ui.test.ts` | facts, targets, balance, día en curso y UI |
| Analytics Body | `src/lib/progress/body.ts` | estado, cambio, tendencia, bilateralidad, quality y provenance |
| Fuente Body | `src/lib/body-measurements.ts`, `src/lib/body-measurement-types.ts`, `src/lib/phase1/day-log.ts` | CRUD de medidas y peso histórico |
| Ruta Body | `src/app/(app)/train/body/page.tsx` | resumen, medida, historial y edición |
| Tests Body | `src/lib/progress/body.test.ts` | muestras irregulares, sospechosos, lados y fallback |
| Definiciones personales | `src/lib/daily-metrics/core.ts`, `src/lib/daily-metrics/server.ts` | tipos, lifecycle, CRUD y values diarios |
| Analytics Activity | `src/lib/daily-metrics/reports-core.ts`, `src/lib/daily-metrics/reports.ts` | resumen, coverage, A/B y carga agrupada |
| UI Activity | `src/app/(app)/progress/metrics/page.tsx`, `src/components/daily-metrics/daily-metric-report.tsx` | overview, detalle, selector, consistencia y objetivos |
| Tests Activity | `src/lib/daily-metrics/reports-core.test.ts`, `src/lib/daily-metrics/reports-ui.test.ts`, `src/lib/daily-metrics/server.test.ts` | custom, zero/missing, coverage y archive |
| Historial diario | `src/lib/history/daily-history.ts`, `src/lib/history/daily-history-core.ts`, `src/lib/history/daily-history-navigation.ts` | composición factual, sesiones y navegación segura |
| UI Historial/Calendario | `src/app/(app)/history/page.tsx`, `src/app/(app)/calendar/page.tsx` | lista/detalle diario y calendario global |
| Tests Historial | `src/lib/history/daily-history-*.test.ts`, `src/lib/history/pr75-history.test.ts` | orden, día vacío, origen, zero y editor |
| Tipos/thresholds Relaciones | `src/lib/progress/relationships/types.ts`, `src/lib/progress/relationships/thresholds.ts` | contratos temporales, quality y mínimos |
| Catálogo Relaciones | `src/lib/progress/relationships/catalog.ts` | variables, roles y pares compatibles explícitos |
| Temporalidad Relaciones | `src/lib/progress/relationships/temporal.ts` | same-day, previous-day, next-session y ventanas |
| Estadística/engine | `src/lib/progress/relationships/association.ts`, `src/lib/progress/relationships/engine.ts` | Spearman, grupos, quality y highlights |
| Performance en relaciones | `src/lib/progress/relationships/training.ts` | outcome por sesión desde comparator canónico |
| Loader/UI Relaciones | `src/lib/progress/relationships/server.ts`, `src/app/(app)/progress/relationships/page.tsx`, `src/components/progress/relationship-*.tsx` | workspace, explorador, resultado y metodología |
| Tests Relaciones | `src/lib/progress/relationships/*.test.ts` | asociación, temporalidad, training, catálogo, highlights y UI |
| Home model | `src/lib/progress/home.ts` | ranking, deduplicación, enlaces y period inheritance |
| Home loader | `src/lib/progress/home-server.ts` | cargas paralelas aisladas y composición |
| Home UI | `src/app/(app)/progress/page.tsx` | jerarquía final y navegación |
| Tests Home/integración | `src/lib/progress/home.test.ts`, `src/lib/progress/integration-navigation.test.ts` | composición, custom range, rutas y mobile contracts |

# Decisiones arquitectónicas clave

1. **Fuentes canónicas antes que snapshots de progreso.** Los reportes se derivan de hechos existentes para evitar una segunda verdad y drift.
2. **Catálogo tipado universal.** La semántica viaja con la métrica; UI y nombre visible no deciden el cálculo.
3. **Motor temporal compartido.** Rangos inclusivos, anterior equivalente y buckets deben coincidir entre dominios.
4. **Missing no es zero.** Evita promedios, deltas, coverage y relaciones falsos; cero sólo existe si el dato o la semántica de evento lo sostienen.
5. **Grain específico por dominio.** Días, muestras corporales, sesiones y sets no comparten denominador automáticamente.
6. **Comparaciones separadas de Relaciones.** La primera compara una métrica entre referencias; la segunda alinea dos variables compatibles.
7. **Performance separada de training load.** Fuerza/rendimiento requiere ejercicio y `weight_mode`; volumen/sesiones describen trabajo.
8. **Historia preservada mediante IDs y snapshots.** Renombrar/archivar una definición no debe romper la lectura de sesiones o valores existentes.
9. **Métricas personales dinámicas por UUID.** Nuevos nombres compatibles aparecen sin branches; la falta de metadata se trata de forma conservadora.
10. **Body usa observaciones reales.** No forward-fill, promedio diario ni mezcla bilateral.
11. **Targets nutricionales históricos.** La referencia efectiva se snapshottea por día; balance siempre usa gasto, no objetivo.
12. **Relaciones observacionales y acotadas.** Pares explícitos, ventanas declaradas, thresholds centralizados, muestra honesta y copy no causal.
13. **Home sintetiza; dominios profundizan.** Consume resultados públicos y preserva período, sin crear analytics paralelos.
14. **Historial audita; no interpreta.** Una fecha muestra hechos editables/navegables sin comparaciones ni insights.

## Futuro no implementado

No falta ningún dominio de Progress V2 previsto en la secuencia Foundation → Comparisons → dominios → Historial → Relationships → Home → integración. Las extensiones siguientes están deliberadamente fuera de la implementación actual:

- metadata de agregación, dirección/rango de objetivo y temporalidad por `user_metrics`;
- denominadores de Activity recortados por lifecycle histórico;
- snapshots históricos de definiciones personales;
- conversiones Body kg/lb y cm/in;
- nuevas familias de relaciones o inferencia estadística formal (p-values/causalidad);
- persistencia/cache de resultados analíticos derivados.

Son oportunidades futuras, no contratos que el código cumpla hoy.
