# F4.1 · Contrato del catálogo y del vínculo propio ↔ catálogo

Estado (18/12/2026): **EXPAND aplicado en producción** (#823, migración `exercise_catalog_links_expand`, con autorización del PO y controles previos y posteriores), **API desplegada** (#824), **modelo Mobile en main** (#825, sin UI) e **importación en PR 4** (borrador, autorizada por el PO el 18/12; sin UI ni build). Sin la copia local que genera ese script, el catálogo empaquetado queda vacío. Fuentes: [spec de la biblioteca](exercise-library.md) (§5, §9, §11, §12 y decisiones vigentes), [auditoría F4.0](../f4-0-audit-2026-12-17.md) §1 (baseline) y el spike [#821](https://github.com/IS03/Ownlevel/pull/821) (`apps/mobile/src/catalog-spike/catalog-identity.ts` en la rama `spike/f4-catalogo`; PR cerrado sin mergear el 19/12).

Marcas: **[V]** verificado en el código de `main` (`a15e3b93`), **[I]** inferido, **[D]** decisión menor tomada en este documento (el PO puede revertirla), **[PO]** decisión material abierta (§6).

## 0. Hechos del código que condicionan el diseño

1. **Nombre único por usuario [V].** `uniq_exercises_user_name_ci` sobre `(user_id, lower(name))` (`20260426_0005_phase2a_training.sql`). Dos ejercicios propios no pueden llamarse igual ignorando mayúsculas. Los «homónimos» de §12 son nombres distintos para lo mismo («Press de banca» y «Press banca plano»), no textos idénticos. Los fixtures del spike con dos «Press de banca» idénticos no son posibles en la base: se corrigen en F4.1.
2. **Crear con un nombre ocupado falla [V].** El `23505` se traduce a error de validación «Ya existe un recurso con ese nombre» (`src/lib/mobile-api/training-server.ts`). Crear desde el catálogo tiene que manejarlo y ofrecer vincular el existente.
3. **El parser de Mobile tolera campos extra [V].** `parseExercise` y `parseMobileTrainingExercisesResponse` (`apps/mobile/src/api/exercises.ts`) validan los campos que conocen e ignoran el resto. Un campo nuevo no rompe clientes viejos.
4. **Las ediciones de identidad usan CAS por `updated_at` [V]** (`mobile_update_training_exercise_identity(p_exercise_id, p_exercise, p_expected_updated_at)`). Si vincular tocara la fila de `exercises`, cambiaría su `updated_at` y haría fallar una edición concurrente. El vínculo no debe tocar esa fila.
5. **La baja de cuenta borra tabla por tabla [V]** (`20261016181514_account_deletion_expand.sql`). Una tabla nueva con datos de usuario tiene que sumarse ahí.
6. **No hay borrado de ejercicios propios [V]:** no hay política DELETE; se archivan (`is_active`). Solo la baja de cuenta los borra.
7. **El catálogo no vive en la base (D2).** Va empaquetado en la build iOS desde una copia local fuera de git. El servidor no conoce el contenido del catálogo, solo guarda una referencia opaca.

## 1. EXPAND: persistir el vínculo

### 1.1 Esquema propuesto (tabla aparte, [PO] decisión 1)

```sql
-- Propuesta, no aplicada.
create table public.exercise_catalog_links (
  exercise_id      uuid primary key references public.exercises(id) on delete cascade,
  user_id          uuid not null references auth.users(id) on delete cascade,
  catalog_ref      text null check (catalog_ref ~ '^ol:[a-z0-9][a-z0-9-]{0,79}$'),
  catalog_version  integer null check (catalog_version > 0),
  link_version     integer not null default 1 check (link_version > 0),
  linked_at        timestamptz null,
  updated_at       timestamptz not null default now(),
  check ((catalog_ref is null) = (catalog_version is null)),
  check ((catalog_ref is null) = (linked_at is null))
);
create index idx_exercise_catalog_links_user on public.exercise_catalog_links(user_id);
create index idx_exercise_catalog_links_user_ref on public.exercise_catalog_links(user_id, catalog_ref) where catalog_ref is not null;
```

- **Cardinalidad:** un ejercicio propio apunta a lo sumo a una referencia; varias propias pueden apuntar a la misma (variantes, §5). No se fusionan estadísticas.
- **Desvincular no borra la fila [D]:** deja `catalog_ref` y `catalog_version` en null y sube `link_version`. Así el número de versión es monótono y no hay ABA (vincular → desvincular → vincular no vuelve a «versión 1»).
- **Referencia propia, no del proveedor [D]:** `ol:<slug>` estable de OWNLEVEL (por ejemplo `ol:press-banca-barra`). El manifiesto de importación mapea cada `ol:` a su registro de origen. Así cambiar de fuente o deduplicar no cambia vínculos guardados, y ningún ID externo pasa a ser identidad (§10).
- **`catalog_version`:** versión del catálogo empaquetado al momento de vincular. Sirve para saber qué material se vio; nunca redefine métricas (§5).

### 1.2 Seguridad

- RLS activada, con una sola política de lectura `select_own` (`user_id = auth.uid()`).
- Disparador `before insert or update`: el `exercise_id` tiene que pertenecer a `new.user_id` (mismo patrón que `routine_exercises_enforce_owner()` y `workout_sets_enforce_owner()`). Sin esto, alguien podría vincular un ejercicio ajeno conociendo su UUID.
- Escritura solo por RPC (§2.2). Sin `service_role` en ningún camino de cliente.
- `authenticated` solo tiene `select` sobre la tabla (con la política `select_own`); no puede insertar, actualizar ni borrar directo. **Ajuste de implementación (PR 2):** las tres RPC son `security definer` con `search_path` vacío, identidad desde `auth.uid()`, control de propiedad explícito (un ajeno recibe el mismo «no encontrado») y el mutex por usuario 412, el mismo que la baja de cuenta. Con `security invoker` el cliente necesitaría permisos de escritura sobre la tabla y podría saltarse el CAS por PostgREST. La baja de cuenta borra con su propia función.

### 1.3 Qué pasa en cada caso

| Caso | Efecto |
|---|---|
| Archivar el ejercicio propio | El vínculo se conserva y se sigue leyendo. No se puede **crear ni cambiar** un vínculo sobre un archivado; **desvincular sí** [D]. Restaurar lo deja como estaba. |
| Desvincular | `catalog_ref = null`, `link_version + 1`. El ejercicio, sus rutinas, sesiones, series, historial y récords no se tocan. |
| Cambiar el vínculo | Update de `catalog_ref` y `catalog_version` con CAS sobre `link_version`. |
| Referencia retirada en un catálogo nuevo | El servidor no se entera: la fila queda igual. El cliente la muestra como «Referencia retirada» con el material de la última versión que la tenía (el catálogo conserva las retiradas como `status: retired`). |
| Referencia ausente en el catálogo del cliente (build vieja o catálogo no empaquetado) | Se muestra el ejercicio propio sin material de referencia. Nunca un vacío falso ni un error. |
| Baja de cuenta | Se suma `delete from public.exercise_catalog_links where user_id = u;` antes de borrar `exercises`. El FK `on delete cascade` es la red de seguridad. |

### 1.4 Compatibilidad y rollback

- **Aditivo:** tabla nueva; `exercises`, rutinas, sesiones y récords no cambian. Web no la lee ni la escribe y queda igual (decisión del 14/12).
- **Clientes viejos:** no piden los vínculos (§2.1) y no ven nada distinto.
- **Orden:** EXPAND (tabla, RPC, función de baja) → servidor que la usa detrás de `?catalogLinks=1` → Mobile que la pide → OBSERVE. No hay CONTRACT: nada viejo se retira.
- **Rollback:** antes de que Mobile la adopte, `drop` de las RPC y de la tabla, y restaurar la función de baja anterior. Después, el servidor responde `catalogLinks: { status: 'unavailable' }` si la tabla falta, y Mobile sigue funcionando sin vínculos (es una lectura auxiliar). Los vínculos guardados se pierden solo si se borra la tabla: el rollback recomendado es dejarla y apagar la lectura.

## 2. Contrato de Mobile API v1

### 2.1 Lectura

`GET /api/mobile/v1/training/exercises?catalogLinks=1`

Igual que hoy más una clave hermana de `catalog`, con su propio resultado (si falla, la biblioteca personal se muestra igual):

```json
{
  "catalog": { "status": "ok", "data": { "exercises": [], "routines": [] } },
  "catalogLinks": {
    "status": "ok",
    "data": { "links": [
      { "exerciseId": "uuid", "catalogRef": "ol:press-banca-barra", "catalogVersion": 3, "linkVersion": 2, "linkedAt": "2026-12-18T10:00:00.000Z" }
    ] }
  }
}
```

- Sin `?catalogLinks=1` la respuesta es idéntica a la actual [D] (no agrega costo a clientes viejos).
- `links` incluye solo ejercicios propios con vínculo vigente. **Vacío ≠ no disponible:** `{ status: 'ok', data: { links: [] } }` es «sin vínculos»; `{ status: 'unavailable' }` es «no se pudo leer», y el cliente no supone que no hay.
- El `linkVersion` de un ejercicio sin vínculo vigente (desvinculado) se lee en la escritura (§2.2), no hace falta listarlo.

### 2.2 Escritura

`PUT /api/mobile/v1/training/exercises/{id}/catalog-link`

```json
{ "catalogRef": "ol:press-banca-barra", "catalogVersion": 3, "expectedLinkVersion": 1 }
```

`DELETE /api/mobile/v1/training/exercises/{id}/catalog-link` con `{ "expectedLinkVersion": 2 }`.

- `expectedLinkVersion: null` significa «espero que nunca haya tenido vínculo» (no existe fila).
- **Repetir es seguro sin clave de idempotencia [D]:** si el estado del servidor ya es el pedido (misma referencia y versión, o ya desvinculado), responde 200 con el estado actual aunque `expectedLinkVersion` no coincida. Así una respuesta perdida y su reintento no generan conflicto falso.
- Respuesta 200, siempre el estado completo: `{ "link": { ...como en la lectura... }, "linkVersion": 2 }`, o `{ "link": null, "linkVersion": 3 }` al desvincular (`linkVersion: null` si nunca tuvo vínculo).

**Crear desde el catálogo y vincular, en una operación [D].** `POST /api/mobile/v1/training/exercises` acepta un campo opcional `catalogLink: { catalogRef, catalogVersion }`. El RPC de creación (versión nueva, la actual queda para clientes viejos) crea el ejercicio y la fila de vínculo en la misma transacción, con la misma `idempotencyKey` que ya usa la creación. Un reintento devuelve lo mismo sin duplicar (§5 de la spec: crear y asignar no se repite). Si el nombre está ocupado (§0.2), responde 409 con el código nuevo `EXERCISE_NAME_TAKEN` y `existingExerciseId`, para que el cliente ofrezca vincularlo. La respuesta 201 es la de hoy más `catalogLink`. La clave de idempotencia admite hasta 100 caracteres en este camino (la creación interna lleva un prefijo); sin `catalogLink` todo sigue igual, incluido el 400 por nombre ocupado.

### 2.3 Errores

**Ajuste de implementación (PR 3):** se usan las convenciones vigentes de Mobile API v1 (no hay 422 ni 403 en la API): validación = 400 `VALIDATION_ERROR` con mensaje, ajeno o inexistente = 404 `NOT_FOUND` y conflictos de estado = 409 con su código. Los datos extra de un 409 van en la raíz del cuerpo.

| Estado | `error` | Cuándo | Qué hace Mobile |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | JSON mal formado, campos de más o de menos (incluido `userId`), ID no UUID, referencia o versión inválida | Error de sistema, no reintenta. |
| 404 | `NOT_FOUND` | El ejercicio no existe **o no es del usuario** (mismo error: no filtra existencia ajena) | Relee la biblioteca. |
| 409 | `CATALOG_LINK_CHANGED` | `expectedLinkVersion` no coincide y el estado actual no es el pedido. Trae `current: {link, linkVersion}`. | Aplica `current` (verdad del servidor). Si ya es lo pedido, es éxito. Si no, **reintenta una sola vez** con la versión nueva (encargo de Dirección del 18/12, PR 5); un segundo 409 se muestra y deja elegir de nuevo. Nunca más de un reintento. |
| 409 | `EXERCISE_ARCHIVED` | Vincular o cambiar sobre un archivado | Ofrece restaurar primero. |
| 409 | `EXERCISE_NAME_TAKEN` | Crear desde el catálogo con nombre ocupado. Trae `existingExerciseId`. | Ofrece vincular el existente o cambiar el nombre. |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Misma clave de creación con otros datos | Error de sistema. |
| 401 | `UNAUTHORIZED` | Sin token, token inválido o vencido. La API no responde 403. | Regla vigente del cliente (`use-exercise-library.ts`): una denegación explícita (401/403) descarta los vínculos retenidos junto con el resto de la lectura protegida y cierra cualquier hoja con datos protegidos. Un fallo de red conserva lo confirmado. |
| 503 | `DATA_UNAVAILABLE` | Falla de la base o respuesta mal formada | Estado ambiguo: se relee antes de ofrecer reintentar. |

La identidad sale del token Bearer; nunca se acepta `userId` del cliente.

## 3. Pipeline de importación

1. **Script versionado sin datos** (`apps/mobile/scripts/catalog/`): toma el release fijado de RepDB, verifica cada archivo con su blob SHA contra el manifiesto y escribe en `apps/mobile/assets-local/catalog/` (ignorada por git). Se niega a escribir si la carpeta no está ignorada (como el spike).
2. **Archivos commiteados, todos propios o solo identificadores (D1):**
   - `catalog-manifest.json`: por cada `ol:` su registro de origen (ID, archivos, blob SHA), commit y versión del catálogo. Sin textos del proveedor.
   - `catalog-curation.ts`: nombre ES, alias es-AR, implemento, grupo muscular, músculos en la taxonomía propia, correcciones, `status` (`active`/`retired`) y patrón. Todo escrito por OWNLEVEL. El implemento usa el vocabulario de la biblioteca personal salvo «Polea con barra» (Dirección, 18/12): en el catálogo el agarre va en el nombre; la biblioteca personal no cambia.
3. **Qué se toma del proveedor**, solo en la copia local: imágenes y la lista de músculos como insumo. Nunca textos ES/DE/EN, técnica, consejos, etiquetas de «seguridad» ni MET (D3 c, D4). Sin técnica en F4.1.
4. **Deduplicación** (decisión del 17/12): una referencia `ol:` por ejercicio. El script falla si dos `ol:` comparten nombre ES o alias normalizado, si dos `ol:` apuntan al mismo registro de origen, o si una referencia retirada desaparece del archivo de curación (las retiradas se conservan para siempre).
5. **Recolor D5 (b):** en la copia local, el script genera por cada pose una variante oscura reemplazando el fondo celeste uniforme (relleno desde los bordes con tolerancia) por un tono oscuro neutro tomado de la paleta. Es recolor, permitido por el término 4; no se quita el fondo (eso sería derivado). La herramienta de imagen es [PO] decisión 3. Implementación (PR 4): además del relleno desde los bordes, se recolorean igual los huecos de fondo encerrados por la figura o el aparato de 32 píxeles o más (entre brazo y torso, dentro de un marco), que en oscuro quedaban como manchas celestes en 92 de 289 imágenes; las motas más chicas quedan como están. La variante clara son los bytes originales verificados, sin recodificar.
6. **Salida:** imágenes (claro y oscuro) y un módulo generado `index.js` con referencias, versión y `require` de cada imagen. Metro lo resuelve como en el spike; sin la copia, un stub vacío commiteado.
7. **Control de build:** el script de build iOS imprime la versión y el recuento del catálogo, y en Release **falla** si F4 está activado y el catálogo es el stub, para que nunca se distribuya una build sin catálogo por accidente [D].
8. **Tamaño estimado para 150 [I]:** imágenes claras ≈ 4,6 MB (medido en 10: 17.762 bytes de media, 1,74 imágenes por ejercicio). Con la variante oscura, ≈ 9,2 MB en total ([PO] decisión 2). Índice textual ≈ 30 KB. **Medido en la importación v1 (PR 4):** 150 ejercicios, 289 imágenes por variante; claras 5.243.778 bytes, oscuras 4.588.534 bytes, 9.832.312 bytes en total.
9. **Versión del catálogo:** entero que el script sube en cada importación con cambios; va en el módulo generado y en cada vínculo nuevo.

## 4. Tests que fijan la identidad

**SQL, contra el Supabase local exclusivo de OWNLEVEL** (`supabase/tests/f4_1_catalog_link.sql`, mismo formato que `m3_3b_active_session.sql`):
1. Antes y después de vincular, desvincular y cambiar: la fila de `exercises` (incluido `updated_at`), `routine_exercises`, `routine_exercise_sets`, `workout_session_exercises` (con sus snapshots), `workout_sets` y la salida de `mobile_read_training_records_v3` son idénticas.
2. Una edición de identidad con `p_expected_updated_at` tomado antes de vincular sigue funcionando después (el vínculo no movió el CAS).
3. RLS: un usuario no lee ni escribe vínculos de otro; vincular un ejercicio ajeno por UUID falla con «no encontrado».
4. CAS: versión vieja → conflicto; reintento con el estado ya aplicado → éxito idempotente; vincular → desvincular → vincular nunca reusa una versión.
5. Archivado: vincular falla, desvincular funciona, el vínculo sobrevive a archivar y restaurar.
6. Crear con vínculo: atómico (si falla el vínculo no queda ejercicio), idempotente con la misma clave, nombre ocupado → `EXERCISE_NAME_TAKEN`.
7. Baja de cuenta: no quedan filas en `exercise_catalog_links`.

**Rutas de la API** (`src/lib/mobile-api/*-route.test.ts`): opt-in `?catalogLinks=1`, respuesta idéntica sin él, `unavailable` aislado, códigos de §2.3 y que la identidad sale del token.

**Mobile** (Jest): parser tolerante y estricto con la clave nueva; el modelo del spike portado (`planCreateFromCatalog`, `linkPersonal`, `unlinkPersonal`, `linkedReference`) con fixtures corregidos por §0.1; 401/403 descarta vínculos; 409 muestra la verdad del servidor; la fila tras vincular muestra el nombre completo con implemento.

## 5. Corte en PRs

| # | PR | Contenido | Necesita |
|---|---|---|---|
| 1 | Este | Contrato (docs). | — |
| 2 | EXPAND | Migración de §1, función de baja actualizada, tests SQL locales. | Autorización del PO para **aplicarla** en producción (el PR se puede mergear sin aplicar). |
| 3 | API | Lectura opt-in, PUT/DELETE, POST con `catalogLink`, tests de rutas. Web sin cambios. | PR 2 aplicado antes del deploy. |
| 4 | Importación | Script, manifiesto, curación de ~150, deduplicación, recolor, control de build. Sin UI. | [PO] decisiones 2 y 3. Autorización de importar (gate de §11.5). |
| 5 | Modelo Mobile | Índice y búsqueda (secundarios debajo de principales), cliente de API, estado de vínculos, tests. Sin UI visible. | PR 3 desplegado para probar contra la API real. |
| — | F4.2 | Explorar, ficha y flujos de vínculo en la app. | — |
| — | Medición Release | §5.3 de la auditoría con la lista de Explorar de F4.2 y 150 entradas. | **iPhone 15 Pro Max**, build Release firmada, Instruments. Gate de F4.2 antes de abrir F4.3. |

PR 2 y PR 4 son independientes y pueden avanzar en paralelo; el resto va en orden. Un solo frente de código a la vez (AGENTS.md).

## 6. Decisiones

### Materiales: decididas por Dirección el 17/12/2026

| # | Decisión | Elegida |
|---|---|---|
| 1 | Dónde se guarda el vínculo | **(a)** tabla aparte `exercise_catalog_links` |
| 2 | Tamaño de las imágenes con D5 (b) | **(a)** dos variantes a 512 px (≈ 9,2 MB para 150) |
| 3 | Herramienta del recolor | **(a)** Python con Pillow en un entorno fuera del repo |

Las opciones que se evaluaron quedan abajo como antecedente.


1. **Dónde se guarda el vínculo.**
   (a) Tabla aparte `exercise_catalog_links` (§1.1); (b) columnas nuevas en `exercises`; (c) tabla con historial de cada cambio.
   **Recomiendo (a):** no toca la fila del ejercicio, así que no mueve su `updated_at` ni rompe el CAS de las ediciones (§0.4), y el rollback no toca `exercises`. (b) es más simple pero cada vínculo cuenta como edición del ejercicio. (c) agrega volumen sin un uso hoy.
2. **Tamaño de las imágenes con D5 (b).**
   (a) Empaquetar las dos variantes a 512 px (≈ 9,2 MB para 150); (b) bajar ambas a 384 px (≈ 5 MB, permitido por el término 4); (c) variante oscura solo para la ficha abierta, generada en el dispositivo.
   **Recomiendo (a):** a la mitad del ancho de pantalla en @3x la imagen ocupa ≈ 520 px, así que 512 es el tamaño justo; (b) se vería blanda. (c) no es posible con `Image` de RN sin una dependencia nueva.
3. **Herramienta para el recolor.**
   (a) Python con Pillow en un entorno virtual fuera del repo (`OWNLEVEL-local/`), versión fijada en el script; (b) `sharp` como devDependency de `apps/mobile`; (c) recolor manual una vez, fuera del pipeline.
   **Recomiendo (a):** no suma dependencias al árbol de la app ni binarios nativos al `package-lock`, y es reproducible. (b) agrega una dependencia nativa pesada solo para el script. (c) no es reproducible.

### Menores, decididas acá (revertibles)

- Referencias propias `ol:<slug>`, no IDs del proveedor (§1.1).
- Desvincular deja la fila con nulls y sube la versión (sin ABA).
- No se vincula ni cambia un vínculo sobre un archivado; desvincular sí.
- Lectura de vínculos opt-in con `?catalogLinks=1`, como clave hermana con su propio estado.
- Reintento idempotente por estado (sin tabla de claves) para PUT/DELETE; crear con vínculo usa la clave de idempotencia existente.
- Código nuevo `EXERCISE_NAME_TAKEN` con el ID del existente.
- El build Release falla si F4 está activo con el catálogo stub.
- Los fixtures de homónimos pasan a nombres distintos para lo mismo (§0.1).

## 7. Fuera de este contrato

Agregar a una rutina desde el catálogo (§5.3 de la spec; F4.2 con el contrato de plantilla actual), favoritos, técnica (D3 b), alternativas y sustitución segura (F4.5, D8), y cualquier cambio en Web.
