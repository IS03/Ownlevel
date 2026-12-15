# Mobile API v1 — Suplementos (F1.1a, #774)

Estado: implementado en el PR de F1.1a y validado solo en Supabase local descartable. Sin migración remota, sin despliegue y sin cliente iOS (F1.2). Spec: [supplements.md §14](../product/specs/supplements.md#14-preflight-técnico-f10--15122026).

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
| `SUPPLEMENT_NUTRITION_CHANGED` | Reservado para F1.1b (efectos nutricionales). F1.1a no lo emite. |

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

Ítem de registro: `{supplementId, kind: consume|skip_slot|skip_remainder, slotKey|null, quantity|null, unit|null, customUnitLabel|null, declaredTime|null, revision}`.
- `revision` es la de la ocurrencia leída. Para un adicional (`slotKey: null`) es la `scheduleRevision`.
- Con slot, la unidad tiene que ser la de la versión del día.
- `skip_*` lleva `quantity`, `unit` y `declaredTime` en `null`.
- `skip_slot` se rechaza si ya hay consumo: en ese caso corresponde `skip_remainder`, que exige 0 < consumido < dosis.
- Sin hora declarada, `timeSource` queda `registered_at` para hoy y `unknown` para días anteriores.

## Garantías verificadas (Supabase local, datos sintéticos)

Prueba: `src/lib/mobile-api/supplements.local.test.ts`, 16 casos sobre Auth, PostgREST y rutas HTTP reales.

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
- **Concurrencia sin deadlocks en la prueba:** las comidas y los registros en paralelo se serializan sin deadlock. Esto no certifica la ausencia general de deadlocks ni la serialización con Entrenar, que usa su propio lock y no se serializa.

## Fuera de F1.1a

- Efectos nutricionales («crear alimento», «vincular comida») y `SUPPLEMENT_NUTRITION_CHANGED` quedan para F1.1b.
- Los códigos de error en el cliente Mobile, la caché, la UI y la adopción quedan para F1.2.
- El historial por período (`GET /supplements/{id}/history`) queda para F1.3.
