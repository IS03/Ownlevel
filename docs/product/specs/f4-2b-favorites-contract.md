# F4.2b · Contrato de favoritos (encargo de Dirección, 22/12/2026)

Estado y ejecución: [ROADMAP](../../../ROADMAP.md) y [spec de la biblioteca](exercise-library.md). Este archivo es el encargo tal como se recibió; el Paso 3 es el contrato de F4.2b. El encargo pedía no aplicar la migración en producción; el PO la autorizó aparte y se aplicó el 22/12/2026 (versión registrada `20261223002818`).

---

# Encargo: arreglo de Explorar período + regla de selectores compactos + F4.2b Favoritos (EXPAND, API y Mobile)

Repo: ~/Developer/OWNLEVEL (IS03/Ownlevel). Sin build, instalación, firma ni simulador. Solo Supabase local. Nada en producción: la migración de favoritos NO está autorizada para prod y se pide aparte.
Decisiones del PO (18/12/2026, sus palabras: «hagamos lo que vos recomendás»): F4.3 ficha única sin selector (General·Técnica llega en F4.4); la ficha propia vinculada muestra adentro el material del catálogo; técnica propia en voseo como piloto de 20 ejercicios revisados por el PO (más adelante, no acá); favoritos ahora como F4.2b con el contrato A.
Método vigente: cada paso en su PR, revisión del modo oscuro por subagente y validate en verde antes de cada merge, merge squash y seguir. Excepción: el Paso 3 (ver su cierre).

## Paso 0. Base
git fetch y partí de main (c474d829 o posterior). Leé ROADMAP.md, docs/product/specs/exercise-library.md (§4.3 Favoritos), AGENTS.md, docs/product/specs/interaction-polish.md. Usá PressFeedback, BrandHost, AnimatedNumber, LoadedFade y keepPrevious existentes.

## Paso 1. Explorar período sin historias ajenas (fix chico)
Hoy, si el resumen del período anterior falló, sus historias pueden verse un instante, atenuadas, bajo el nombre del período nuevo. Regla: el dato anterior solo se muestra si TODO lo que se muestra junto vino de la misma lectura con éxito; si el resumen anterior no tuvo éxito, las historias anteriores no se conservan (silueta). Test que lo cubra. Rama fix/explore-period-stale-stories. Merge squash.

## Paso 2. Regla de selectores compactos del PO (18/12) escrita y aplicada
Sus palabras: «los selectores no tienen que ser mucho texto ni mucho scroll: Liquid Glass, carrusel o un selector que se abre. Simple, cómodo, nativo, lindo, sutil.»
- Agregala a docs/product/research/design-2.0.md como regla vigente (hoy no está): filtros y selectores con muchas opciones van en un menú nativo que se abre (UIMenu / context menu con BrandHost), un carrusel horizontal de una línea o un segmentado Liquid Glass; nunca listas largas de chips ni hojas que obliguen a scrollear para elegir. Puntero corto en AGENTS.md.
- Aplicala a Explorar (catálogo, F4.2): si la hoja de filtros de grupo e implemento es una lista larga, pasala a menús nativos compactos (uno por faceta, con el valor elegido visible en el botón) o a un carrusel de una línea. Contador y semántica AND entre facetas / OR dentro de faceta no cambian. Tests al día.
- Commiteá también este encargo completo como docs/product/specs/f4-2b-favorites-contract.md (contrato del Paso 3) y registrá las decisiones del 18/12 en exercise-library.md («decisiones vigentes del 18/12»).
Rama feat/selectores-compactos. Merge squash.

## Paso 3. F4.2b Favoritos (rama feat/f4-2b-favoritos)
### EXPAND (contrato A)
- Tabla public.exercise_favorites: user_id, target_kind ('personal' | 'catalog'), exercise_id (FK a public.exercises; NO training_exercises), catalog_ref (text), created_at. CHECK de exclusividad (personal → exercise_id sin catalog_ref; catalog → catalog_ref sin exercise_id). Únicos parciales por (user_id, exercise_id) y (user_id, catalog_ref). Disparador que exige que exercise_id sea del mismo usuario.
- Seguridad igual que exercise_catalog_links: RLS solo select_own; escrituras solo por RPC security definer con search_path vacío (marcar y desmarcar, idempotentes por estado, sin CAS).
- Baja de cuenta: borra favoritos antes que ejercicios, con el mismo patrón de parche exacto de #823. Rollback documentado y probado.
- Tests SQL contra Supabase local (subagente): RLS entre usuarios, exclusividad, idempotencia, baja de cuenta, y que marcar no cambia exercises.updated_at ni IDs.
### API
- Lectura opt-in ?favorites=1 como clave hermana con status propio (vacío ≠ no disponible). Sin el parámetro, respuesta idéntica a hoy.
- PUT/DELETE {kind, id} idempotentes; 400/404 como el resto; 401/403 con el patrón actual.
### Mobile
- Marcar y desmarcar en Mis ejercicios (fila y ficha) y en Explorar (fila y ficha de catálogo), con un control sutil del sistema (estrella), sin texto extra, con PressFeedback y háptico suave al elegir.
- Filtro «Favoritos» en ambas pestañas siguiendo la regla del Paso 2 (no una fila más de chips).
- Vincular o desvincular no copia ni borra favoritos (espacios personal y catálogo separados). Archivar conserva el favorito. Referencia retirada: «Ya no está en el catálogo».
- Optimista solo con reversión clara si falla; 401/403 descarta.
- Todo detrás de F4_CATALOG_ENABLED, también los favoritos personales, hasta que la migración esté en producción. Con false, nada cambia.
- Jest: marcar/desmarcar, filtros, namespaces separados al vincular/desvincular, fallo con reversión, interruptor apagado.
### Cierre del Paso 3
validate verde, revisión oscuro, control de que no entra nada de RepDB (subagente, como en #826/#828). Anotá en el PR el comando de aplicación y el sha256 de la migración.
Merge: solo si verificás que ningún workflow aplica migraciones a producción al mergear y que la API desplegada no consulta la tabla sin ?favorites=1. Si alguna de las dos no se cumple, dejalo en borrador y explicá por qué.

## Paso 4. Docs
PR chico: ROADMAP (F4.2b integrada o en borrador según el Paso 3, a la espera de autorización para aplicar la migración en prod; F4.3 sigue esperando el gate del iPhone). Sumá a #805 la checklist física de favoritos y de los filtros compactos. Merge squash.

## Informe final
PR y merge (o estado) de cada paso, HEAD, sha256 de la migración, decisiones menores, resultado de cada revisión y la tabla de los cinco estados. Checkout final en main limpio.
