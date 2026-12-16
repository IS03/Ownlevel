# Mobile API v1 — Suplementos (F1.1a #774, F1.1b #776; cliente iOS F1.2a #782, F1.2b #784)

Estado: F1.1a (#775) y F1.1b (#778) integradas en `main`; backend activado en remoto por #780/#781. F1.3a (historial y Explorar, #788) integrada en `main` y su RPC activada en remoto por #789 el 16/12/2026, sin prueba autenticada remota; su cliente iOS es F1.3b (#791, ver «Cliente iOS») ([spec §14.23](../product/specs/supplements.md#1423-activación-remota-del-historial-f13a--16122026-789)). El contrato de F1.1 no cambió desde F1.1b: el cliente iOS lo consume tal cual (F1.2a, administración del catálogo, integrada vía #783; F1.2b, registro cotidiano, ver «Cliente iOS»). Las garantías de abajo se verificaron solo en Supabase local descartable. Spec: [supplements.md §14](../product/specs/supplements.md#14-preflight-técnico-f10--15122026).

## Reglas comunes

- `Authorization: Bearer <token de Supabase>`. La identidad sale del token (`auth.uid()`); el cuerpo nunca lleva `userId`. Las rutas rechazan campos desconocidos.
- Toda escritura lleva `idempotencyKey` (`[A-Za-z0-9._:-]{1,128}`). Se usa el ledger `mobile_idempotency_keys` con `expires_at = infinity`, igual que Nutrición. Mismo cuerpo + misma clave devuelve el recibo original sin reevaluar, con `replayed: true`. Misma clave + otro cuerpo devuelve 409 `IDEMPOTENCY_KEY_REUSED`.
- Los recibos de conflicto (404/409) también quedan guardados: reenviar la misma clave devuelve el mismo conflicto. Ante un conflicto hay que refrescar y, si corresponde, generar una intención nueva con otra clave. Nunca se reintenta a ciegas.
- Errores: 400 `{error:"VALIDATION_ERROR", message, reason}`; `reason` es el motivo técnico de la RPC (por ejemplo `FUTURE_DATE`, `EFFECTIVE_FROM_IN_PAST`, `INVALID_AMOUNT`, `NOT_SCHEDULED`, `CONFIRMATION_MISMATCH`). Además: 401 `UNAUTHORIZED`, 404 `NOT_FOUND`, 409 `{error, message, …}` y 503 `DATA_UNAVAILABLE` (resultado incierto: reenviar la misma clave).
- Fecha civil: `America/Argentina/Cordoba`. Las cantidades son números > 0, ≤ 1.000.000, con hasta 4 decimales, y se guardan como `numeric(14,4)`. Las horas usan el formato `HH:MM`.
- Unidades: `g mg mcg ml capsule tablet scoop drop serving iu custom`; `custom` exige `customUnitLabel` (1–24). Íconos (lista cerrada, mapeo a SF Symbols en F1.2): `pill capsule tablet powder drop bottle leaf bolt heart sun moon sparkles generic`.

### Conflictos 409 de Suplementos

| Código | Cuándo |
| --- | --- |
| `SUPPLEMENT_CHANGED` | CAS del catálogo (`expectedUpdatedAt` ≠ `updatedAt`); orden con `expectedOrderRevision` desactualizada o lista incompleta (incluye `orderRevision` vigente); cambiar la pauta de un archivado. |
| `SUPPLEMENT_DAY_CHANGED` | La `revision` de una ocurrencia (o la `scheduleRevision` de un adicional) ya no coincide, o el estado de la toma no admite la acción. Incluye `date`. |
| `SUPPLEMENT_EVENT_CHANGED` | Corrección o Deshacer sobre un evento ya modificado o anulado. |
| `SUPPLEMENT_CONTEXT_CHANGED` | CAS del contexto manual. Incluye el contexto vigente. |
| `SUPPLEMENT_SCHEDULE_DAY_OBSERVED` | La pauta empieza hoy y hoy ya tiene eventos del suplemento, también anulados por Deshacer (conservan su trazabilidad). Incluye `suggestedEffectiveFrom` (mañana). |
| `SUPPLEMENT_DELETED` | Es terminal: el recibo pertenece a un suplemento eliminado, o un Deshacer apunta a una operación de la que falta una parte. Hay que refrescar y no reenviar con otra clave. |
| `SUPPLEMENT_NUTRITION_CHANGED` | F1.1b: la comida a vincular no es propia, activa ni del día; o la comida propia fue editada en Nutrición antes de corregir o deshacer. Nada cambia. Incluye `date`. |
| `DAY_HAS_HISTORICAL_SUMMARY` | F1.1b: el día tiene un resumen histórico importado y no admite comidas detalladas (mismo código y criterio que Nutrición). |

## Lecturas

### `GET /api/mobile/v1/supplements`

Devuelve el catálogo: `{today, orderRevision, supplements:[{id, name, iconKey, sortOrder, archivedAt, createdAt, updatedAt, versions:[…]}]}`.
- `versions` trae la versión vigente y las futuras. Si no hay ninguna (archivado), trae la última configuración para poder restaurarla.
- Cada versión: `{id, effectiveFrom, effectiveTo, frequency, weekdays, unit, customUnitLabel, equivalence, slots:[{slotKey, moment, localTime, dose, position}]}`.
- `weekdays` es una máscara de bits: bit 0 = lunes … bit 6 = domingo.

### `GET /api/mobile/v1/supplements/days/{date}`

Es una sola lectura por día, sin consultas por fila. Combina los hechos de la RPC con la derivación pura compartida `src/lib/supplements/derive.ts`.
- `context`: `{value: training|rest|null, source: session|manual|nutrition|null, manual, revision}`. La prioridad es sesión real > manual > `gym_override = true`; sin evidencia queda desconocido (`null`), que no equivale a descanso.
- `supplements[]`: incluye también los archivados (historial). Cada uno trae `scheduleRevision`, `version` (la vigente ese día o `null`), `occurrences[]` y `additional[]` (fuera de pauta).
  - Cada ocurrencia: `{slotKey, dose, eligible, conditional, state, consumed, remaining, revision, events, countsAsAdditional}`.
  - `state` vale `unregistered` (desconocido, no cero), `registered`, `partial`, `partial_remainder_skipped` o `skipped` («Hoy no»).
  - `consumedByUnit` nunca suma unidades distintas.
- `summary`: `{scheduled, resolved, registered, partialOpen, skipped, unregistered, pendingContext}`. Si no hay ocurrencias elegibles, todo es `null`: nunca 0/0.

### `GET /api/mobile/v1/supplements/{id}/history?from&to` (F1.3a)

Historial y métricas de **un** suplemento propio en un rango civil inclusivo (`from ≤ to`, hasta **366 días**, ambos obligatorios, sin otro parámetro). Una sola RPC (`mobile_read_supplement_history`) más la derivación pura de `src/lib/supplements/history.ts`; sin lectura por día. Definiciones y ejemplos: spec §14.22.
- Respuesta: `{today, from, to, through, includesToday, supplement:{id,name,iconKey,archivedAt}, versions:[…], days:[…], metrics:{…}}`.
  - `through = min(to, hoy)`; rango futuro ⇒ `through: null`, `days: []`. Los días futuros nunca se devuelven.
  - `versions`: las pautas vigentes en el rango (misma forma que el catálogo, con sus tomas); cada día usa **la versión de su fecha**.
  - `days[]`: `{date, versionId, status, context, occurrences:{eligible, registered, partialOpen, partialRemainderSkipped, skipped, unregistered, pendingContext}, consumedOnSchedule, consumedOffSchedule, events, amounts:[{unit, customUnitLabel, quantity, state}]}`. `status`: `none` (sin tomas elegibles ni hechos), `conditional` (contexto pendiente), `unknown`, `complete`, `partial`, `skipped`, `out_of_schedule`. `amounts[].state`: `recorded`, `partial` o `zero` (cero conocido por omisión explícita); sin celda = ausencia.
  - `metrics`: `daysRead`, `daysWithFacts`, `scheduledDays`, `consumptionDays`, `scheduledConsumptionDays`, `offScheduleDays`, `constancy`/`resolution`/`observation` (`{numerator, denominator, ratio}`; `ratio: null` sin denominador), `occurrences`, `pendingContext`, `dayCoverage`, `units[]` (`{unit, customUnitLabel, quantity, days, partialDays, zeroDays}`, una entrada por unidad compatible; **nunca** un total combinado).
- Errores: `400 VALIDATION_ERROR` (rango, fecha o parámetro inválido), `401`, `404 NOT_FOUND` (ajeno, inexistente o eliminado, indistinguibles), `503 DATA_UNAVAILABLE` (incluye permiso revocado por el apagado o una respuesta que no cumpla su contrato).
- Archivado y restaurado conservan su historial; eliminado deja de ser accesible. Para corregir o deshacer un día, la ficha abre ese día con el flujo de `PATCH /supplements/events/{id}` y Undo de F1.2b (no hay mutaciones históricas nuevas).

### Explorar: `supplement.<uuid>.<medida>` (F1.3a)

Extensión **cerrada y aditiva** de `GET /api/mobile/v1/progress/explore` (mismo período, comparación A/B y bucket). `medida`: `quantity`, `days`, `takes`, `constancy`, `coverage`.
- Solo `breakdown=weekday`, `days=training|rest|work|off` y `series=1` (nunca juntos weekday+series, como en el motor). Las vistas guardadas y «Qué influye» no las admiten todavía.
- `measure.aggregation`: `sum` (cantidad, días, tomas) o `ratio` (constancia, cobertura; en %, recomputada con numeradores y denominadores). `measure.unit`: etiqueta de la unidad si hay una sola (cantidad), `null` con varias, «días», «tomas» o «%».
- `current.coverage` cuenta **días** (`days` programados con algún hecho, `eligible` programados). `current.value` es `null` sin dato y sin unidad única en cantidad.
- `current.supplement` (solo en estas medidas): `{supplementId, through, includesToday, metrics, versions, units[…con series por unidad], comparison}`; `comparison` solo en el resultado actual con referencia (`unitsCompatible`, `commonUnits`, `onlyCurrent`, `onlyReference`, `scheduleChanged`, `currentPartial`, `referencePartial`, `samples`). La referencia lleva `comparison: null`.
- Suplemento ajeno, inexistente o eliminado: `404 NOT_FOUND`.
- Una lectura de historial por rango (dos con comparación); sin lecturas por día.

## Escrituras

| Método y ruta | Cuerpo (además de `idempotencyKey`) | Éxito |
| --- | --- | --- |
| `POST /supplements` | `name, iconKey, effectiveFrom (≥ hoy), schedule` | 201 `{status:"created", supplement}` |
| `PATCH /supplements/{id}` | `expectedUpdatedAt, name, iconKey` | 200 `{status:"saved", supplement}` |
| `POST /supplements/order` | `order: [id…]` (todos los suplementos, exactamente), `expectedOrderRevision` | 200 `{status:"saved", orderRevision, order}` |
| `POST /supplements/{id}/schedule` | `expectedUpdatedAt, effectiveFrom (≥ hoy), schedule` | 200 |
| `POST /supplements/{id}/archive` · `/restore` | `expectedUpdatedAt` | 200 |
| `DELETE /supplements/{id}` | `expectedUpdatedAt, confirmation` (nombre actual) | 200 `{status:"deleted", supplementId}` |
| `POST /supplements/days/{date}/events` | `items: [1..20]` | 201 `{status:"registered", operationId, date, events}` |
| `PATCH /supplements/events/{id}` | `expectedUpdatedAt, quantity, declaredTime` | 200 `{status:"saved", event}` |
| `POST /supplements/operations/{operationId}/undo` | `events: [{id, updatedAt}]` (todos los de la operación) | 200 `{status:"undone", …}` |
| `PUT /supplements/days/{date}/context` | `context: training|rest|null, expectedUpdatedAt|null` | 200 `{status:"saved", date, context}` |

`schedule = {frequency, weekdays, unit, customUnitLabel, equivalence: null|{quantity, unit}, slots:[{slotKey|null, moment, localTime|null, dose}]}`. Requiere entre 1 y 12 tomas, salvo `occasional`, que admite 0 (sus tomas son solo sugerencias). Un `slotKey` de cualquier versión del suplemento previa al cambio, incluidas la que empieza hoy sin eventos y las futuras que este cambio reemplaza, continúa esa toma; `null` crea una toma nueva.

`schedule.nutrition` (F1.1b) es `null` (solo suplemento), `{foodId, foodVersion, quantityPerUnit}` o `{keep: true}`. Al crear, ausente = `null`. En `POST /supplements/{id}/schedule` de un suplemento cuya última versión tiene alimento, omitirlo responde 400 `NUTRITION_DECISION_REQUIRED`: hay que decidir conservar, reemplazar o quitar. Ver [Integración nutricional](#integración-nutricional-f11b).

Ítem de registro: `{supplementId, kind: consume|skip_slot|skip_remainder, slotKey|null, quantity|null, unit|null, customUnitLabel|null, declaredTime|null, revision}`.
- `revision` es la de la ocurrencia leída. Para un adicional (`slotKey: null`) es la `scheduleRevision`.
- Con slot, la unidad tiene que ser la de la versión del día.
- `skip_*` lleva `quantity`, `unit` y `declaredTime` en `null`.
- `skip_slot` se rechaza si ya hay consumo: en ese caso corresponde `skip_remainder`, que exige 0 < consumido < dosis.
- Sin hora declarada, `timeSource` queda `registered_at` para hoy y `unknown` para días anteriores.
- `nutrition` (F1.1b, opcional; ausente = `{mode: "none"}`, con el mismo hash que F1.1a): `{mode: "none"}`, `{mode: "create"}` o `{mode: "link", mealId}`.

## Integración nutricional (F1.1b)

**Configuración versionada.** `schedule.nutrition = {foodId, foodVersion, quantityPerUnit}`:
- `foodId` es un alimento propio y activo de la biblioteca de Nutrición.
- `foodVersion` es la versión que el cliente vio: la misma de las opciones rápidas, `sha256` del alimento.
- `quantityPerUnit` es la cantidad del alimento, en su `servingUnit`, que equivale a 1 unidad del suplemento. Por ejemplo, 1 scoop = 30 g. El valor es explícito: no hay conversión automática de unidades ni coincidencia por nombre.
- El servidor congela un snapshot del alimento en la versión de la pauta. Si el alimento se edita después, la pauta y la historia no cambian.
- Errores 400:
  - `FOOD_UNAVAILABLE`: alimento ajeno, inexistente o inactivo.
  - `FOOD_CHANGED`: la versión vista quedó vieja.
  - `FOOD_WITHOUT_CALORIES`: el alimento tiene 0 kcal.
- La versión expone `nutrition: {food, quantityPerUnit}` o `null`.
- **Cambio de pauta (revisión Duet):** omitir `nutrition` nunca quita el vínculo por accidente (400 `NUTRITION_DECISION_REQUIRED`). `{keep: true}` conserva el snapshot y el factor de la versión vigente en `effectiveFrom` (la que el cambio reemplaza; nunca una futura distinta) sin releer el alimento: no hay `FOOD_CHANGED` aunque el alimento haya cambiado o se haya desactivado. Solo es válido con la misma unidad y la misma etiqueta personalizada normalizada: el factor significa «alimento por 1 unidad», así que con otra unidad responde 400 `NUTRITION_UNIT_CHANGED` y no escribe nada (ni recibo); hay que quitar el vínculo (`null`) o configurar un factor nuevo. Dosis, frecuencia y momento pueden cambiar. Sin vínculo previo responde `NUTRITION_NOT_CONFIGURED`. `null` lo quita y un objeto completo lo reemplaza con validación de versión. Sin vínculo previo, omitirlo sigue significando solo suplemento.
- **`FOOD_CHANGED` es conservador:** la versión es el hash de la fila completa del alimento, así que cualquier cambio, incluso un backfill de columnas que no afectan los valores, invalida la versión vista. El cliente relee las opciones y reintenta con la versión nueva; no hay escritura parcial.

**Tres modos por registro**, siempre en una sola transacción y un solo recibo:

| Modo | Efecto |
| --- | --- |
| `none` (o ausente) | Solo el evento de Suplementos. |
| `create` | Evento más una comida propia (`meal_entry`) con el snapshot escalado: cantidad × `quantityPerUnit`, con el mismo redondeo que Nutrición. Se guarda como `source_type: "manual"` con `source_note: "supplement"`, porque los lectores Mobile instalados rechazan un `source_type` nuevo. Usa `idempotency_key = "supp:<operationId>:<n>"` (índice único existente) y `meal_label` derivado del momento: mañana → desayuno, mediodía → almuerzo, tarde → merienda, cena → cena, el resto → extra. Hora: sigue la procedencia del evento. Declarada → esa hora (`user_declared`); registrado «ahora» → el instante del registro (`registration_now`); sin hora → 12:00 de ese día como hora técnica, con procedencia `null` (desconocida, el lector de Nutrición la muestra como hora no conocida). Nunca se usa el reloj de una edición. Los totales los recalcula el trigger existente de Nutrición. |
| `link` | Evento más un vínculo a una comida propia, activa y del mismo día, elegida por ID. La comida nunca se modifica ni se suma de nuevo. |

Reglas:
- Solo para `consume`. Un grupo de 2 o más ítems solo admite `none` (`NUTRITION_GROUP_NOT_ALLOWED`).
- `create` exige configuración en la versión vigente ese día (`NUTRITION_NOT_CONFIGURED`) y la unidad de esa versión.
- Una cantidad que redondea a 0 kcal se rechaza (`NUTRITION_WITHOUT_CALORIES`): sin calorías no hay comida.

**Lectura.** Cada evento trae `nutrition: null | {mode, mealId, mealAvailable, mealChangedElsewhere, values}`:
- `values` (solo `created`) son los valores escritos en la comida propia.
- `mealAvailable` es `true` solo si la comida es propia del usuario, está activa y está en el mismo día del evento. Borrada o movida a otro día: `false`, «comida no disponible». El vínculo histórico (`mealId`) se conserva; nada se duplica, mueve ni recrea. Si vuelve al día, vuelve a estar disponible.
- `mealChangedElsewhere: true` significa que la comida propia fue editada, movida o restaurada fuera de Suplementos.

**Corrección.** `PATCH /events/{id}`:
- `linked`: solo cambia el evento.
- `created` con la comida intacta (mismo `updatedAt` que el efecto y en el día del evento): reescala la comida con el snapshot congelado del efecto, no con el alimento actual, y deja su hora igual a la del evento corregido. Quitar la hora declarada quita también `user_declared`: 12:00 técnica y procedencia `null`. Volver a declararla la restablece.
- `created` editada, movida o restaurada fuera de Suplementos (Web directo o Nutrición Mobile): 409 `SUPPLEMENT_NUTRITION_CHANGED` y nada cambia.
- `created` borrada en Nutrición: corrige el evento y no recrea la comida.

**Deshacer.**
- La comida propia intacta se borra lógicamente, igual que en Nutrición, y vuelve en `removedMealIds`.
- Si la comida propia fue editada, movida a otro día o restaurada: 409 y no se deshace nada.
- Si la comida ya estaba borrada, no se recrea.
- Una comida vinculada nunca se toca.

**Eliminación definitiva (E2=A).** Borra en cascada los efectos con los eventos; las comidas creadas y vinculadas quedan como comidas comunes, con totales idénticos. El replay de un registro con comida devuelve `SUPPLEMENT_DELETED` y no crea otra comida.

## Garantías verificadas (Supabase local, datos sintéticos)

Pruebas: `src/lib/mobile-api/supplements.local.test.ts` (16 casos, F1.1a) y `src/lib/mobile-api/supplements-nutrition.local.test.ts` (14 casos, F1.1b con la revisión Duet). Correr con `--no-file-parallelism`: el caso del apagado cambia permisos globales. Corren sobre Auth, PostgREST y rutas HTTP reales, con la migración F1.1b aplicada.

- **Revisión por ocurrencia, recalculada bajo el lock 412:** de dos parciales concurrentes, uno se confirma y el otro recibe `SUPPLEMENT_DAY_CHANGED`. Un grupo con un ítem desactualizado no escribe nada. El replay devuelve el recibo original aunque el día haya cambiado.
- **`gym_override` desde Web:** Web lo escribe sin el lock 412, y solo como UPDATE de un día que ya existe. El registro comparte la fila del día (`FOR SHARE`); si el día apareció durante la escritura, la vuelve a bloquear y recalcula el contexto. Una actualización concurrente de un día existente se serializa y se detecta como conflicto.
  - **Límite (probado):** un día que otra transacción crea durante el registro no bloquea al registro. El registro se confirma con el contexto que veía, el evento conserva ese snapshot y, al leer, la elegibilidad y la revisión se recalculan. No se pierde ni se corrompe ningún hecho. Es la misma garantía que con Entrenar y no hay serialización universal.
- **Pautas versionadas e inmutables:**
  - Nunca se usa una fecha pasada (C3).
  - No puede empezar hoy si hoy tiene eventos, también anulados (C2). Registrar, deshacer y luego cambiar, archivar o restaurar responde con dominio y conserva lo anulado.
  - Las claves de toma válidas se toman antes de reemplazar versiones.
  - Las versiones futuras se reemplazan y nunca hay solapamiento (trigger de defensa).
  - Los slots retirados conservan su historia.
- **Orden:** precondición `expectedOrderRevision`. De dos reordenamientos desde la misma lista, uno se aplica y el otro recibe conflicto. Todo recibo indexa los suplementos que menciona, así que el replay de un orden que incluía un suplemento eliminado devuelve `SUPPLEMENT_DELETED`.
- **Deshacer por operación:** anula lógicamente todo o nada. Nunca deshace a medias una operación de la que se eliminó un suplemento (`operation_size`). Tampoco deja un «restante omitido» sin consumo.
- **Eliminación definitiva (E2=A, C5):**
  - Borra en cascada la definición, las versiones, las tomas y los eventos.
  - Redacta a `SUPPLEMENT_DELETED` todos los recibos que la tocaron (creación, grupos multi-suplemento, correcciones, Deshacer), sin nombre ni cantidades, y no borra filas del ledger.
  - Las comidas y los totales de `day_logs` quedan idénticos.
- **Borrado de cuenta:** elimina Suplementos antes que `meal_entries`. Un registro concurrente falla limpio, sin datos parciales.
- **F1.1b, todo en una transacción:**
  - El evento, el efecto, la comida propia y el recibo se escriben bajo el lock 412.
  - Con comida propia, la fila del día se toma `FOR UPDATE` desde el inicio, sin pasar de `SHARE` a `UPDATE`.
  - **Orden de filas (R1):** comida → día, el mismo que el trigger `meal_entries_enforce_day_composition` que usan Web directo y Nutrición. Corregir y Deshacer bloquean primero la comida propia y después su día; vincular comparte la comida antes del día. Web escribe `meal_entries` bajo RLS sin el lock 412, así que el orden anterior (día → comida) podía formar un ciclo con un UPDATE directo de Web.
  - **Probado con sesiones Web reales bajo RLS** que sostienen el bloqueo de la comida (editar, borrar lógicamente, mover) mientras se corrige, deshace o vincula: la RPC espera, ve la edición y responde 409 `SUPPLEMENT_NUTRITION_CHANGED` sin pisarla; el vínculo se confirma sin modificar la comida; totales = suma de comidas.
  - **Bloqueo más largo que `lock_timeout` o deadlock (`55P03`/`40P01`):** la transacción entera se revierte, sin recibo; la API responde 503 `DATA_UNAVAILABLE` (incierto, nunca éxito ni conflicto terminal) y el reenvío de la misma clave se evalúa una vez y luego hace replay. Probado con `55P03`. No se certifica la ausencia universal de deadlocks.
  - Probados:
    - Respuesta perdida: el replay no crea otra comida, y el índice único rechaza la misma clave.
    - Corrección y Deshacer con la comida intacta, editada o borrada.
    - Vínculo con comida ajena, de otro día o inexistente.
    - Grupo, 0 kcal, unidad y día con resumen histórico, sin escribir nada.
    - Eliminación con comidas conservadas y totales idénticos.
    - Seis registros con comida en paralelo a seis comidas de Nutrición, sin deadlock y con totales iguales a la suma de comidas.
    - Borrado de cuenta y lectura de la API Mobile de Nutrición con su contrato estricto.
- **Concurrencia sin deadlocks en la prueba:** las comidas y los registros en paralelo se serializan sin deadlock. Esto no certifica la ausencia general de deadlocks ni la serialización con Entrenar, que usa su propio lock y no se serializa.

## Apagado (rollback) de F1

La unidad de desactivación es F1 completa (decisión de Dirección, revisión Duet D3); no hay bandera ni apagado parcial de la integración nutricional. `supabase/rollbacks/supplements_nutrition_disable.sql` es autocontenido y atómico:
- Revoca `EXECUTE` de las RPC de F1 (dos lecturas y cinco escrituras de F1.1, más `mobile_read_supplement_history` de F1.3a solo si ya existe: el mismo script sirve antes y después de esa migración) y `SELECT` directo de las tablas propias para `authenticated`; `anon` y `public` ya no tienen permisos.
- Sin `DROP`, sin revertir funciones, sin tocar comidas, días, totales ni el ledger. Las comidas creadas siguen siendo comidas comunes de Nutrición.
- La API de Suplementos responde 503 `DATA_UNAVAILABLE`. Reactivar es volver a otorgar los mismos permisos en una transacción (procedimiento en el archivo); las intenciones inciertas se recuperan reenviando la misma clave.
- Después de F1.1b reemplaza a `supplements_expand_disable.sql`, que no cubre `supplement_nutrition_effects`.

## Cliente iOS (F1.2a, F1.2b y F1.3b)

El cliente (`apps/mobile/src/api/supplements.ts` y `supplements-day.ts`) solo consume este contrato; no agrega rutas, campos ni semántica. Notas de adopción, sin cambios al contrato:

- **Lecturas.** `GET /supplements` (catálogo) y `GET /supplements/days/{date}` (día derivado). Los parsers son estrictos: una respuesta que no coincide (fecha distinta de la pedida, contadores a medias, evento sin `nutrition`, hora declarada sin `timeSource: 'declared'`) es *no disponible*, nunca un día vacío. Los contadores del resumen vienen todos en `null` si no hay tomas programadas; el cliente no los convierte en 0.
- **Escrituras de F1.2b.** `POST /supplements/days/{date}/events` (1 a 20 ítems; `nutrition` solo si el modo no es `none`), `PATCH /supplements/events/{id}`, `POST /supplements/operations/{operationId}/undo` (con **todos** los eventos de la operación y su `updatedAt`) y `PUT /supplements/days/{date}/context`. Toda escritura lleva `idempotencyKey`; la fecha de `correct` y `undo`, el destino de `correct` (suplemento, toma, unidad) y las comidas creadas por el `undo` son datos locales del intento (acotan la relectura y validan el recibo) y nunca se envían.
- **Recibos.** Se validan contra lo enviado: misma fecha y operación, mismo multiconjunto de ítems (suplemento, tipo, toma), misma cantidad y mismo modo nutricional (no se afirma una comida que no se pidió); `undo` devuelve exactamente los eventos pedidos como **eventos mínimos** `{id, updatedAt, voidedAt}` (anulados, sin duplicados), la fecha y la operación, y `removedMealIds` únicos que el intento declara haber creado; `context` devuelve el valor manual pedido. Un recibo que no responde a la operación deja el resultado como incierto.
- **Un solo intento durable por cuenta** (`ownlevel.supplements.catalog.v1.<userId>`) para catálogo y día; el resultado incierto (503, red, sesión) se reenvía con la misma clave. 409 `SUPPLEMENT_DAY_CHANGED`, `SUPPLEMENT_EVENT_CHANGED`, `SUPPLEMENT_CONTEXT_CHANGED`, `SUPPLEMENT_NUTRITION_CHANGED` y `DAY_HAS_HISTORICAL_SUMMARY` limpian el intento, vuelven a leer el día y muestran un mensaje explícito; no se reintenta.
- **Caché de Nutrición.** Un registro, corrección o Deshacer cuyo recibo muestre comida creada, vinculada o quitada invalida las lecturas de Nutrición e Inicio del cliente de la app (el cliente de Suplementos tiene su propia sesión ligada a la cuenta).

Adopción del historial y de Explorar (F1.3b, #791), también sin cambios al contrato:

- **Historial.** `apps/mobile/src/api/supplements-history.ts` lee `GET /supplements/{id}/history` con el parser compartido (`history-contract.ts`) y rechaza además una respuesta de otro suplemento o de otro rango. Una lectura por período en pantalla (1, 3 o 12 meses civiles completos); nunca una por fecha. El detalle de tomas de una fecha es `GET /supplements/days/{date}`, pedido recién al abrirla.
- **Explorar.** Las cinco medidas `supplement.<id>.<medida>` por la ruta existente. El cliente no recalcula métricas ni promedia porcentajes.
- **Caché.** Historial, catálogo del selector y medidas de suplemento usan la familia `supplements` de la caché de lecturas confirmadas, en memoria y por cuenta. La invalidan las escrituras de Suplementos al dejar de estar en vuelo (confirmadas, rechazadas o inciertas) y las de Entrenar, Nutrición y métricas diarias (contexto y filtros de días).

**Límites del contrato, asumidos por el cliente.** El historial devuelve resúmenes por fecha, no eventos: no hay una lista global de tomas con hora, ni la pantalla la compone pidiendo día por día; una lista así requeriría un EXPAND. Mis vistas no acepta todavía medidas de suplemento (Explorar no ofrece fijarlas) y «Qué influye» las rechaza.

## Fuera de F1.1

- El historial por período (`GET /supplements/{id}/history`) y la medida de Explorar se entregan en F1.3a (arriba); su UI iOS, en F1.3b (#791).
- La UI, la caché y la adopción por Inicio y Nutrición corresponden a F1.2a/F1.2b (ver arriba y la spec §14.18–14.20).
