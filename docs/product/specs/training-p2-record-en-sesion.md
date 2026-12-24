# Récord durante la sesión: estudio previo (Entrenamiento 2.0 P2, idea 10)

Fecha: 24/12/2026. Base: `fa6a5b08`. Estado: **alternativa B integrada el 24/12/2026**; ver «Implementación». Sin build ni QA física. Origen: idea 10 de [training-2.0.md](../research/training-2.0.md).

# Implementación

El PO decidió 1b, 2 (sí) y 3 (B, dos entregas). El resto del documento es el estudio previo, tal como se decidió.

| Entrega | PR | Dónde |
|---|---|---|
| Modo Tiempo compara segundos | [#928](https://github.com/IS03/Ownlevel/pull/928) | Hallazgo de «Límites» |
| 1. Una sola regla | [#930](https://github.com/IS03/Ownlevel/pull/930) | `src/lib/mobile-api/training-record.ts`; lectura `mobile_read_training_records_v4` |
| 2. Trofeo en la serie | [#932](https://github.com/IS03/Ownlevel/pull/932) | `recordReference` en el detalle de la sesión; `apps/mobile/src/training/session-record.ts` |

Precisiones al implementar:

- **Implemento sin registrar:** sigue sin comparar. 1b habla solo de la variante.
- **Récord sin comparación con el período:** viaja solo en la lista de récords. Las apps instaladas rechazan una fila «sin comparación» marcada como récord.
- **Resumen en apps anteriores:** un récord de reps se ve como mejora. Solo quien lo pide (`repRecords=1`) lo recibe como récord.
- **Mejores marcas** en el detalle de un ejercicio de Progreso: usan la misma regla desde el 24/12/2026, por decisión del PO. Al integrar el récord habían quedado fuera.
- **Marcas ya leídas:** si un refresco no las trae, se conservan las que estaban.
- **Tiempo límite:** la referencia tiene 2 segundos; si no llega, la sesión abre sin trofeo.
- **Texto grande:** el trofeo va debajo de la fila.

# Idea

Al completar una serie que supera tu marca anterior, la fila lo muestra en el momento: un trofeo chico, sin cortar el entreno. Es provisional hasta terminar la sesión.

Informa y nada más: no cambia la rutina ni sugiere carga o reps (D-C).

## Problema

- Hoy el récord se conoce recién al terminar.
- **La app ya tiene dos reglas de récord y no coinciden.** Progreso cuenta más peso, o más reps con el mismo peso, y exige el mismo implemento y la misma variante. El resumen al terminar cuenta solo más peso y no mira implemento ni variante.
- **La regla de Progreso casi nunca puede dar un récord hoy.** Exige que la variante esté registrada. En producción casi ningún ejercicio la tiene (conteo de solo lectura, 24/12/2026).

Con la regla actual, esta función quedaría casi siempre muda. Es lo primero que hay que decidir.

## Valor

- Enterarse en el momento, con el dato a la vista.
- Que sesión, resumen y Progreso usen una misma regla.

## Flujo ideal

1. Completás una serie, como hoy.
2. Si supera tu marca, aparece un trofeo champagne junto al check, con un fundido corto.
3. Tocar el trofeo muestra una línea: «Antes: 80 kg × 8». Nada se abre solo.
4. Si corregís, desmarcás o pasás la serie a calentamiento, se recalcula y el trofeo puede irse, sin mensaje.
5. Al terminar, el resumen confirma: «¡Récord hoy!», como ahora.

Un solo trofeo por ejercicio, en la serie que manda. Con el ejercicio cerrado, no se agrega nada.

**Háptico.** Sigue el de completar serie, sin sumar otro. El de éxito queda para el resumen: durante la sesión el resultado todavía puede cambiar.

**VoiceOver.** «Serie 2, completada, récord por ahora. Antes, 80 kilos por 8.»

## Definiciones

La regla es la de Progreso (`recordSignal`, en `training-performance.ts`), aplicada a esta sesión contra todo lo anterior:

| Caso | Resultado |
|---|---|
| Más peso que nunca | Récord |
| Mismo peso exacto, más reps que nunca con ese peso | Récord de reps. Si también hay récord de peso, manda el peso |
| Igualar la marca | No es récord |
| Peso intermedio nunca usado | No es récord |
| Primera vez, o sin historial comparable | No se muestra nada |
| Calentamiento, serie sin completar, sin reps o sin peso | No cuenta |
| Peso corporal y Tiempo | Nunca, igual que en Progreso |
| Lingotes | Se comparan solo con lingotes |
| Otro implemento, variante o modo de carga | No es comparable |
| Sesiones en curso o descartadas | No forman parte del historial |

**Historial anterior:** sesiones terminadas con fecha igual o anterior a la de esta, sin contarla. Una sesión hecha más temprano el mismo día cuenta.

### Por qué sesión y Progreso pueden diferir, y cómo se evita

| Diferencia | Ejemplo | Cómo se resuelve |
|---|---|---|
| Regla copiada en dos lugares | Se corrige una y la otra no | Una función pura única en `src/lib/mobile-api`, que Expo ya puede importar |
| Progreso compara un período entero contra lo anterior a ese período | 82,5 el lunes y 85 el jueves: en la semana es un récord, en las sesiones son dos | Son preguntas distintas. La sesión dice «récord en esta sesión»; Progreso sigue con uno por ejercicio y período |
| Progreso exige, además, datos comparables en el período de referencia | Volvés tras dos meses y superás tu marca: hoy Progreso dice que no hay historial suficiente | El récord deja de depender del período de referencia. La comparación contra ese período no cambia |
| El resumen usa otra regla | Récord de reps en la sesión que el resumen no confirma | El resumen pasa a la regla común |

Queda un caso legítimo: un peso usado por primera vez dentro del período no tiene marca anterior al período. La sesión puede marcar récord de reps y Progreso no.

### Provisional y definitivo

- **Provisional:** se calcula con lo que está en pantalla, esté o no guardado en el servidor. Por eso funciona sin red.
- **Definitivo:** el resumen, que calcula el servidor con la sesión terminada. Si difieren, manda el resumen.
- El récord no se guarda en ningún lado. Se calcula cada vez, así que corregir o descartar una sesión no deja récords viejos.
- Hay que recalcular al completar, desmarcar, editar, borrar, cambiar el tipo de serie, cambiar la variante, resolver un conflicto y refrescar desde el servidor.

## MVP

1. **Una sola regla** para Progreso, el resumen e Inicio.
2. **Trofeo en la serie**, con la referencia que llega al abrir la sesión.

## Después

- Trofeo en la Live Activity.
- Peso corporal y Tiempo, si Progreso los suma a su regla.

## Datos necesarios

### Qué hay hoy

| Dato | Dónde | Sirve |
|---|---|---|
| Regla de récord | `recordSignal` y `sameExecution`, en `src/lib/progress/training-performance.ts` | Sí. Son internas de ese archivo: hay que extraerlas |
| Mejores reps por peso, modo, implemento y variante | `mobile_read_training_records_v3(p_from)`, bloque `history`. Tablas: `workout_sessions`, `workout_session_exercises`, `workout_sets`, `workout_session_exercise_configurations`, `day_logs` | Sí, y con la forma justa. Con el día siguiente al de la sesión como `p_from` trae todo lo anterior. Deja afuera lo que no tiene variante |
| Historial rápido | `quickHistory`, en `GET /training/sessions/[id]` | **No alcanza.** Son hasta 6 sesiones por ejercicio, sin implemento, modo ni variante |
| Implemento, modo y tipo de serie de hoy | `implementSnapshot`, `weightModeSnapshot` y `setKind`, en el detalle de la sesión | Sí |
| Variante de hoy | `GET /training/sessions/[id]/exercise-configurations`, con su propio guardado (`ExerciseConfigurationJournal`) | Sí, pero llega aparte |
| Récord al terminar | `exerciseHighlight`, en `training-session-highlights-server.ts` | Es la regla a reemplazar |
| Hápticos | `setComplete` y `personalRecord`, en `tokens.ts` | Sí |

### Qué cambiaría

- **Servidor:** el detalle de la sesión suma `recordReference`, solo si la app lo pide por parámetro. Las apps instaladas rechazan claves que no conocen. Trae, por ejercicio, las mejores reps por peso de **todos** sus implementos y variantes, para poder recalcular si cambia la variante.
- **Resumen:** el contrato actual rechaza un récord con el mismo peso. El récord de reps también tiene que pedirse por parámetro.
- **Base:** nada con la regla actual. Si se acepta «sin registrar» como comparable (decisión 1), hace falta una función de lectura nueva, `v4`, sin tocar tablas ni datos.
- **Mobile:** un modelo puro, el trofeo en la fila y la suscripción a la variante.
- **Web:** sin pantallas nuevas. Su Progreso usa la misma función, así que sus récords cambian junto con la regla.

### Sin red

| Situación | Qué pasa |
|---|---|
| La sesión ya estaba abierta y se corta la red | Funciona: la referencia está en memoria |
| Falló solo la referencia | No aparece ningún trofeo y la sesión sigue igual. El resumen lo dirá al terminar |
| La app se cerró y se abre sin red | Hoy la sesión no se puede abrir sin red, así que guardar la referencia en disco no aporta. Si eso cambia, se guarda con la sesión |
| Ejercicio agregado durante la sesión | Sin referencia hasta el próximo refresco con red |

«Sin historial» y «no se pudo leer» se ven igual, pero son estados distintos en el contrato.

## Riesgos

- **Falso récord por peso mal tipeado:** 800 en vez de 80. Se corrige y el trofeo se va. No se guarda nada.
- **Variante cambiada sin registrar.** La app no puede saberlo, ni acá ni en el resumen de hoy. Registrarla corta la comparación.
- **Dos variantes en el mismo ejercicio** (`mixed`): sin récord.
- **Presión.** No se muestra cuánto falta para el récord ni qué cargar para lograrlo.
- **Peso de la lectura.** `v3` lee todo el historial de la cuenta y no filtra por ejercicio. Medir antes de integrar. Va aparte y nunca frena la apertura de la sesión.

## Fuera de alcance

- Cambiar la rutina o sugerir carga, reps o intentos (D-C).
- Sonidos, confeti, rachas, medallas y avisos.
- 1RM estimado y récords de volumen.
- Editar o guardar récords.
- Apple Watch y pantallas nuevas en Web.

## Encaje con OWNLEVEL

| Lugar | Qué responde | Qué cambia |
|---|---|---|
| Sesión activa | ¿Esta serie es récord por ahora? | Trofeo en la fila |
| Resumen al terminar | ¿Hubo récord hoy? | Usa la regla común |
| Progreso e Inicio | ¿Hubo récord en el período? | Usa la regla común |
| Live Activity | Qué sigue | Nada en el MVP |

Champagne es el color reservado para récord en [IDENTIDAD.md](../../brand/ownlevel-marca/IDENTIDAD.md). El trofeo es un SF Symbol y el degradado de logro queda para el resumen. Con Reduce Motion, aparece sin escala. Sin tarjetas, hojas ni textos de ayuda.

## Alternativas

| | A. Solo Mobile, con el historial rápido | B. Referencia del servidor, cálculo en el teléfono | C. El servidor calcula al guardar cada serie |
|---|---|---|---|
| Qué es | Compara contra las 6 sesiones que ya llegan | La referencia llega al abrir y el teléfono compara | La respuesta del guardado dice si fue récord |
| Costo | Chico | Medio | Medio a alto |
| Migración | No | No con la regla actual. Sí, una función de lectura, si la decisión 1 es aceptar «sin registrar» | Igual que B, o más si se guarda el récord |
| Mobile | Modelo y trofeo | Modelo, contrato y trofeo | Contrato del guardado y trofeo |
| Servidor | Nada | Campo opcional en el detalle y regla común en el resumen | Cambia la escritura con control de versiones |
| Web | Nada | Progreso toma la regla común | Igual que B |
| Live Activity | Nada | Nada en el MVP. Un campo opcional después; por lo leído, sin Swift | Igual que B |
| Sin red | Sí | Sí | No |
| Riesgo | **Alto:** falso récord si la marca es más vieja que 6 sesiones o de otro implemento | Medio: contrato y despliegue antes que la app | Alto: toca el camino de guardado y llega tarde |

**Recomendación: B, en dos entregas.** Primero la regla única en Progreso, resumen e Inicio, que corrige algo que hoy ya se contradice. Después el trofeo. A incumple «nada de falso récord». C pierde el modo sin red y arriesga el guardado de series a cambio de un adorno.

## Decisiones que necesita el PO

1. **¿Qué hacemos cuando la variante está sin registrar?** Vale igual para sesión, resumen, Progreso e Inicio.
   - **a) Seguir como hoy en Progreso:** sin variante no hay récord. Es lo más estricto, pero la función casi no aparecería y el resumen perdería casi todos los récords que hoy muestra.
   - **b) Aceptar «sin registrar» contra «sin registrar»**, con el mismo implemento y modo de carga. Una variante registrada nunca se compara con una sin registrar. **Recomendada.** Cambia, solo para el récord, la regla vigente de no igualar dos desconocidos (#367 y #402). Puede dar un falso récord si cambiaste la variante y no la anotaste, algo que el resumen ya permite hoy.
2. **¿El resumen al terminar pasa a usar la misma regla?** Recomendado: sí, y antes del trofeo. Si no, la sesión puede mostrar un récord que el resumen no confirma.
3. **¿Va la alternativa B, en dos entregas?** Si la respuesta a la 1 es «a», conviene no hacer el trofeo hasta que haya variantes registradas.

Con 1b hará falta además autorizar la función `v4` en producción.

## Límites de este estudio

- Es lectura de código y un conteo agregado en producción. No se probó en el iPhone ni se midió la lectura.
- **Hallazgo aparte, sin cambiar:** el cronómetro guarda los segundos en el campo de peso (`stopSetStopwatch`), pero Progreso compara el modo Tiempo por reps (`simpleSignal`, `buildTrainingExerciseMarks`). No afecta este récord porque Tiempo queda afuera.

## Dónde entra en roadmap

Entrenamiento 2.0, P2, después de las decisiones de arriba. No adelanta F2.2b, F3 ni F4. La ficha de récords por ejercicio (idea 18) sigue en F4 y debería usar esta misma regla.
