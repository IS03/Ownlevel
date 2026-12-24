# Entrenamiento 2.0 — investigación de producto Duet

**P3 descartado por el PO el 24/12/2026** (ideas 13 a 16: superseries y circuitos, molestia por ejercicio, semana de descarga). Se conserva como historia.

## Estado de implementación — 24/12/2026

El PO adelantó Entrenamiento 2.0 mientras F2, F3 y F4.3 esperan el iPhone. Este bloque manda sobre los estados anteriores del documento.

| Tramo | Estado |
|---|---|
| P1.1, D1: «Para hoy» unificado | **Retirado por decisión del PO, 24/12/2026** ([#883](https://github.com/IS03/Ownlevel/issues/883)). Había entrado en [#872](https://github.com/IS03/Ownlevel/pull/872). Objetivo repetía los valores ya precargados y Última vez está en Historial |
| P1.1, D2: completar con un toque | Integrado en main, [#873](https://github.com/IS03/Ownlevel/pull/873) |
| P1.2a, idea 3 (D5): rotación configurable | **Retirada por decisión del PO, 24/12/2026** ([#907](https://github.com/IS03/Ownlevel/issues/907)). Había entrado en [#876](https://github.com/IS03/Ownlevel/pull/876). El dato local se borra del dispositivo al abrir la app |
| Sugerencia automática de progresión ([#537](https://github.com/IS03/Ownlevel/issues/537)) | **Retirada de Mobile por decisión del PO, 24/12/2026** ([#907](https://github.com/IS03/Ownlevel/issues/907)). El servidor conserva el campo opcional para las apps ya instaladas |
| P1.2a, idea 4: días desde último estímulo | Integrado en main, [#879](https://github.com/IS03/Ownlevel/pull/879), con el campo opcional de `/home` autorizado por el PO el 23/12 ([preflight](../specs/training-days-since-preflight.md)) |
| P1.2b, idea 5: Preparar sesión | Integrado en main, [#880](https://github.com/IS03/Ownlevel/pull/880). Se abre desde cada rutina |
| P1.2b, idea 6: calculadora de discos y calentamiento | Integrado en main, [#881](https://github.com/IS03/Ownlevel/pull/881) |
| P2, ideas 7 + 12: rango de repeticiones y paso mínimo de carga | [Estudio previo](../specs/training-p2-rep-range-load-step.md) del 24/12/2026; el PO eligió la alternativa B. Etapa 1 (paso por ejercicio, en el dispositivo) en main, [#914](https://github.com/IS03/Ownlevel/pull/914), sin QA física. Etapa 2 (rango) espera su decisión tras usar la etapa 1 |
| P2, ideas 8 + 9 + 11: series por grupo, Tu semana y objetivo semanal | **Alternativa A integrada**, solo Mobile: la semana en Músculos ([PR #919](https://github.com/IS03/Ownlevel/pull/919)) y el objetivo opcional ([PR #921](https://github.com/IS03/Ownlevel/pull/921)). **B sin decidir.** Sin QA física ([estudio](../specs/training-p2-tu-semana.md)) |
| P2, idea 10: récord durante la sesión | **Alternativa B integrada**: una sola regla de récord ([PR #930](https://github.com/IS03/Ownlevel/pull/930)) y trofeo en la serie ([PR #932](https://github.com/IS03/Ownlevel/pull/932)). Sin QA física ([estudio](../specs/training-p2-record-en-sesion.md)) |
| Modo Tiempo en Progreso (hallazgo del estudio de la idea 10) | Integrado en main, [PR #928](https://github.com/IS03/Ownlevel/pull/928): compara segundos, no repeticiones. Sin QA física |
| Resto de P2 | Sin autorizar |
| P3, ideas 13 a 16 | **Descartado por el PO, 24/12/2026** |

P1 queda implementado. Sin migraciones, build ni QA física; el único cambio de servidor es el campo de #879. Qué mirar en el iPhone está en [#805](https://github.com/IS03/Ownlevel/issues/805).

Lo que conviene saber para los próximos tramos:

- **El objetivo puede faltar.** Al arrancar desde una rutina se copia en el objetivo y también en los valores reales, que nacen precargados. Un ejercicio agregado nace sin ninguno de los dos.
- **El check y la Live Activity comparten el fallback** (`completionValues`). Queda una diferencia: con peso y sin reps, el check abre el campo y la Live Activity marca la serie, que queda pendiente de validación.
- **La sesión arranca con lo cargado en la rutina y en cada ejercicio** (decisión del PO, 24/12/2026). Superar el plan no cambia nada: solo lo cambia «Próxima vez». Lo verifica `supabase/tests/training_start_prefill.sql`.
- **La recomendación de «Nueva sesión» no cambió**: sale de lo más repetido ese día de la semana.
- **La duración de Preparar sesión es una mediana** de las últimas cinco sesiones elegibles, con un mínimo de tres. Elegible: terminada, no descartada, de esa misma rutina y con duración conocida. Usa el historial ya leído por la app (la página más reciente, 20 sesiones), así que una rutina poco frecuente puede quedar sin estimación.
- **La calculadora de discos vive en el dispositivo**, por cuenta, con una sola barra para todos los ejercicios y pares suficientes de cada disco. Barras distintas por ejercicio serían otra decisión.
- **Solo aparece con barra libre y carga total en kg:** implemento Barra con «Total con barra» o «Peso total», o «Total con barra» sin implemento. Smith y polea con barra quedan afuera.
- **El calentamiento sugerido es texto:** barra sola × 10, mitad × 5 y tres cuartos × 3, redondeado hacia abajo a lo que se puede armar. Es una convención de producto, no una recomendación con respaldo científico.
- **El texto de reps ya admite un rango** (D3); el contrato sigue con un número único.

## Prioridad futura ratificada — R2, 14/12/2026

Entrenamiento 2.0 + Lugares de entrenamiento (laboratorio idea 7) será la primera evolución del banco **después de F1–F5**. Coordinar preflight de identidad de equipo, unidad, comparabilidad, objetivos y snapshots; mantener las siete decisiones aprobadas y todas sus restricciones. La secuencia interna y alcance de ejecución se decidirán al activar; no asigna F6 ni abre issues, código o migraciones ahora. Apple Watch y Web fuera de evolución. [Registro de decisiones](../decisions-2026-12-14.md).

Fecha: 14/12/2026. Base revisada: `b1e20b061fb7d87ef73ae8c45f8c99f7b0301b80`. Estado al 14/12/2026: **dirección de producto futura aprobada por el PO; sin prioridad de implementación, fase asignada ni autorización de código**. El vigente está arriba.

## 1. Fuente y alcance

Informe Duet «OWNLEVEL Entrenamiento 2.0», nueve páginas, cinco bocetos de ejemplo (no capturas de la app). Lienzo aportado: https://claude.ai/artifact/2MyU4BBtjfAghq3hCdKw85 (no se verificó acceso externo). Duet consultó documentación oficial y App Store de Hevy, Strong, Fitbod, Alpha Progression, RP Hypertrophy y Boostcamp, sin probar cuentas; sus comparaciones no son una auditoría independiente de Dirección ni una garantía de capacidades/versiones/precios. No se reproducen datos privados ni se publica el PDF. Objetivo: disminuir fricción y mejorar comprensión de objetivos, historial y progresión. No reabrir F4/F5, #367 inferencial ni #729.

## 2. Inventario de 19 oportunidades

Clasificación original de Duet: seis candidatas con datos existentes, seis posibles ampliaciones pequeñas, cuatro de mayor alcance y tres vinculadas a F4/F5. Son hipótesis de viabilidad, no estimaciones verificadas; especialmente sesión previa, rotación, datos musculares y récords requieren preflight.

| # | Oportunidad | Clase original | Dependencias y observaciones de Dirección |
|---|---|---|---|
| 1 | Para hoy por ejercicio | P1 | Unificar presentación de última vez, próxima vez y patrón #537; conservar identidad, referencias, silencios y decisiones. |
| 2 | Completar con un toque | P1 | Ya existe fallback de objetivo en controlador; mejorar visibilidad y confirmación, no crear segundo flujo de guardado. Ajustes explícitos, no convertir sugerencia en registro. |
| 3 | Siguiente rutina por rotación | P1 | Orden explícito, última sesión y tratamiento de rutinas omitidas/archivadas; no confundir con sugerencia semanal actual. |
| 4 | Días desde último estímulo | P1 | Reutilizar fuente #639 si vigente, distinguir dato desconocido de cero; no indicador fisiológico. |
| 5 | Preparar sesión | P1 | Vista opcional sin bloquear inicio, mediana de duración últimas cinco sesiones elegibles de rutina, objetivos confirmados; comprobar disponibilidad/lecturas. |
| 6 | Calculadora de discos y calentamiento | P1 | Barra, discos disponibles y unidades explícitas; configurables, no asumir barra de 20 kg, no añadir series automáticamente ni contar calentamientos como trabajo. |
| 7 | Rango de repeticiones y doble progresión | P2 | EXPAND compatible de rutina/objetivos y snapshots; acotar a series por reps y carga comparable; rango opcional, sin alterar rutinas históricas. |
| 8 | Series semanales por grupo | P2 | Grupo principal y series de trabajo completadas; referencia personal de cuatro semanas cerradas, comparar mismo tramo o identificar semana parcial; no objetivos óptimos ni colores de alarma. |
| 9 | Tu semana de entrenamiento | P2 | Sección del informe semanal existente; sesiones/series/duración/récords confirmados, no duplicar #714 ni avisos. |
| 10 | Récord durante sesión | P2 | Referencia compatible, resultado provisional hasta persistencia/finalización según contrato; no falso récord tras cambiar variante, unidad o peso. |
| 11 | Objetivo semanal de sesiones | P2 | Opcional, sin rachas ni penalización; definir semana y conteo de sesiones vs días, no imponer meta ni tope arbitrario. |
| 12 | Paso mínimo de carga | P2 | Editable por implemento/ejercicio y modalidad/unidad; no asumir +2,5 kg universal. Vinculado a 7 y 6. |
| 13 | Bloques y semanas de descarga | P3 | Nuevas entidades/planificación; fuera de alcance inmediato. |
| 14 | Marcar descarga | P3 | Etiqueta contextual; no excluir retroactivamente resultados ni cambiar comparaciones sin regla aprobada. |
| 15 | Molestia por ejercicio | P3 | Registro opcional, sin consejo médico; no sustituir/borrar dolor histórico de sesión. |
| 16 | Superseries y circuitos | P3 | Agrupación, orden, rest timer, Live Activity, reanudación y edición; requiere diseño independiente. |
| 17 | Sustitución rápida | F4 | Reutilizar F4 §8, sin duplicar catálogo ni adelantar etapa automáticamente. |
| 18 | Récords por ejercicio | F4 | Reutilizar ficha Rendimiento y fuentes canónicas. |
| 19 | Tendencia de energía/fatiga | F5 | Reutilizar #716, sin inferencias nuevas antes de gates de #690. |

No recomendados en este informe: porcentaje de recuperación muscular (no calibrado), generador IA de planes, Apple Watch como prioridad inmediata, RPE obligatorio. Son recomendaciones, no cierre irrevocable de ideas futuras. No reintroducir RIR/RPE como requisito. Las señales #537 y los rangos de reps NO miden RIR real ni garantizan esfuerzo, técnica o recuperación.

## 3. Revisión focalizada de Dirección

- #537 está cerrado; su cuerpo describe una idea histórica de patrones de series comparables. No reabrirlo; verificar implementación vigente y reutilizarla. ActiveExerciseCard recibe señales filtradas de #537, recordatorio de próxima sesión y acceso a historial; no asumir equivalencia semántica entre ellos.
- En `apps/mobile/src/training/active-session-controller.ts`, `completeShownSet` (acción de Live Activity/pantalla bloqueada) usa el valor actual no vacío y, si falta, el target correspondiente (líneas 506–509 en base revisada). La acción normal de la sesión tiene otro punto de entrada; verificar reutilización de la misma semántica sin alterar sus guardas. Por tanto, oportunidad 2 **no es una capacidad de escritura nueva**: es visibilidad y UX de un flujo existente. `active-session-model.ts` conserva targetReps, targetWeightKg, targetRir separados de actualReps/actualWeightKg. No precargar valores reales desde historial sin acción explícita, no sustituir ausencia por cero. Confirmar origen de objetivos del servidor al iniciar: inspección no completada; un fetch de training-contract.ts devolvió 404 (ruta no verificada). No afirmar que los objetivos siempre existen.
- #729 integrado: conservar históricos y contratos RIR, no recrear controles ni inferir esfuerzo ausente. #367 inferencial cerrado NOT_PLANNED: mover acceso a variante es UX, no reapertura de investigación. Variante, implemento, modalidad, unidad, identidad y contexto deben conservarse para comparabilidad.
- Toda escritura reutiliza controlador, validación, idempotencia, reconciliación de borradores, guardas de sesión, errores/reintento, descanso, cronómetro y Live Activity. Los valores sugeridos no se cuentan como realizados. No aceptar valor incompatible ni cambios silenciosos de rutina. No tapar acción de completar cuando hay datos explícitos; mostrar exactamente lo que se confirmará y distinguir de guardado confirmado.
- No asumir que #639 almacena un mapa completo/vigente de estímulos en todas las vistas. Verificar cobertura y fuente antes de derivar; no pedir N+1. Si solo se conoce última serie registrada, usar esa etiqueta, no inferir recuperación.
- Rangos: mantener objetivo único y compatibilidad Web/API anteriores; rango opt-in, ausencia legítima, migración no destructiva, no inventar rango. Elegibilidad de doble progresión: mismas unidades/modalidad/variante, series de trabajo planificadas completadas y compatibles, todas alcanzan el techo con carga elegible; si no, sin sugerencia automática. Incremento configurable, nunca prescribir incremento por defecto ni alterar carga/rutina sin elección. Tratar peso corporal/asistencia, ejercicios por tiempo, warmups, series añadidas/omitidas, distintos pesos por serie, unidades e historial incompleto. Describir «alcanzaste tu rango» en vez de garantía de que está listo para subir.
- Cinco bocetos: Para hoy/registro rápido (p5), preparación opcional (p6), volumen/último registro por grupo (p7), rangos/doble progresión (p8), Tu semana (p9). Identidad editorial, ambos temas, accesibilidad, sin nuevas tarjetas pesadas. No introducir porcentajes de recuperación ni colores de juicio.
- Simplificaciones del informe: unificar bloques, mantener retiro de RIR, mover Variante con acceso claro, revisar plegado de sensaciones sin reabrir #716/#722, estudiar cardio por ejercicio sin quitar datos de cinta históricos, rotación, molestias opcionales sin borrar datos. Las siete simplificaciones no quedan aprobadas automáticamente.

## 4. Siete decisiones aprobadas por el Product Owner — 14/12/2026

| ID | Decisión | Aprobación |
|---|---|---|
| D1 | Unificar Para hoy | Sí, distinguir objetivo, historial y sugerencia y conservar accesos. **Revertida por el PO el 24/12/2026** ([#883](https://github.com/IS03/Ownlevel/issues/883)). |
| D2 | Registro de un toque | Sí, mostrar valores exactos a confirmar, reutilizar fallback y guardado existentes. Sin aceptación automática de subida. |
| D3 | Rango de reps | Sí, opcional por ejercicio/objetivo de reps; preservar número actual, sin obligar a doble progresión. |
| D4 | Series por músculo | Sí, grupo principal explícito inicialmente; secundarios solo F4, no duplicar conteos. |
| D5 | Rotación | Sí, configurable; definir orden, omitidos y rutina manual; no sustituir automáticamente la recomendación actual. **Revertida por el PO el 24/12/2026** ([#907](https://github.com/IS03/Ownlevel/issues/907)). |
| D6 | Meta semanal | Sí, opcional, sin rachas ni juicio; unidad y límites pendientes. |
| D7 | Variante al menú | Sí, mantener variante usada visible y cambio accesible; no perder contexto/historial. |

El PO aprueba las siete decisiones D1–D7 y las correcciones de Dirección de §3 como evolución futura. Esta aprobación no autoriza implementar las 19 oportunidades, abrir issues ejecutables, iniciar migraciones o modificar el orden F0–F5. Conservar valores previstos separados de realizados, confirmación explícita, objetivos opcionales y compatibilidad histórica. Las restantes ideas, los detalles de contratos y la secuencia de entrega requieren validación al activar su frente.

## 5. Secuencia candidata, no aprobada

P1.1, P1.2a y P1.2b se autorizaron el 23/12/2026 (estado arriba); el resto sigue sin aprobar.

Primero P1.1 (1+2, presentación preparada para rangos sin ampliar contrato todavía), luego evaluar P1.2 (3–6, separables); P2 rangos/paso (7+12), volumen/semana/meta (8+9+11), récord provisional (10), P3 aparte. El número 7 se ejecutaría únicamente en P2, después del preflight de contrato; preparar espacio visual no autoriza cambiar persistencia. Decidir secuencia al terminar F0 y conciliar F1–F5; no desplazar fases aprobadas por este informe.

Preflight cuando se autorice: mapear fuente/contrato/lecturas, fixtures de valores reales vs objetivos, unidad y modalidad, registros históricos y reanudación, cambios concurrentes y guardado; medir interacciones y lecturas con escenario sintético. Pruebas focalizadas, typecheck, lint. QA física diferida por decisión del PO; no certificar runtime ni entrega. Sin código, migraciones, datos reales, producción, build, clones o nuevas dependencias en esta investigación.
