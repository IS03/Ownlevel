# Encargo pulido-06: precargas sin pantallazos (mantener el dato anterior, siluetas del mismo alto, fundido)

Repo: ~/Developer/OWNLEVEL (IS03/Ownlevel), apps/mobile. Sin build, sin instalación, sin backend, sin dependencias nuevas. Rama `feat/pulido-06-precargas`, PR en borrador. Después de 05.
Spec: docs/product/specs/interaction-polish.md (incluye los riesgos de seguridad de mantener el dato anterior). Bocetos: sección «Bocetos» de la spec, «Cambiar de período».

## Problema
1. Al cambiar de período, mes o métrica, `src/api/use-cached-read.ts` crea una clave nueva y vuelve a `loading` sin datos: el contenido desaparece y aparece un bloque gris o un spinner.
2. Varias pantallas cambian de alto al cargar (contenido que salta): bloques que entran tarde, siluetas más cortas que el contenido real.
3. Las siluetas (`Skeleton`, `SkeletonBlock`) son quietas, lo que está bien (decisión de marca), pero el cambio silueta → contenido es seco y hay `SkeletonBlock` sueltos sin accesibilidad.

## Qué hacer
1. **Mantener el dato anterior** (flujo «Esperar» de la spec; D3 aprobada: siluetas quietas con fundido): opción `keepPrevious?: boolean` en `useCachedRead` (falso por defecto). Con verdadero, mientras carga la clave nueva devuelve el último dato con éxito de la misma familia, con `status: 'refreshing'` (o un flag `isPrevious: true`) para que la pantalla lo muestre atenuado (opacidad 0,5, sin tocar, `accessibilityState={{ busy: true }}`).
   - Seguridad, obligatorio: descartar el dato anterior ante 401/403, al cerrar sesión o cambiar de usuario, y si la familia de la clave cambia (otra entidad u otro usuario). Nunca usarlo en lecturas operativas (Sesión activa, borradores, todo lo que tenga CAS o versiones) ni para habilitar escrituras. Error de la clave nueva → mostrar el error de siempre, no el dato viejo como si fuera actual. missing ≠ zero se mantiene.
   - Adoptar solo en cambios de período/mes/métrica: progress (overview-screen.tsx:149, panorama-screen.tsx:200,211,227, my-views.tsx:126, body/nutrition/training/metrics/meal-times/exercise-trends), insights-screen.tsx:543, history/calendar-screen.tsx:94 (deslizar de mes), supplements/day-section.tsx:257, nutrition (cambio de día con las flechas, si usa clave por día).
2. **Saltos de diseño**:
   - Inicio: home-dashboard.tsx:190 (bloque de 50 pt que aparece), home-supplements.tsx:17-22 (entra tarde: reservar su lugar o fundirlo sin empujar), home-habits.tsx:33 (alto calculado distinto al real).
   - Nutrición: supplements-section.tsx:28-31.
   - Entrenar: training-screen.tsx:142 `TrainingHubSkeleton` con los mismos bloques y altos que el hub real; training-hub-dashboard.tsx:142, :292 (colapso de 92 pt), :309.
   - Nueva sesión iOS (training/new-session-sheet.ios.tsx): hoy en blanco mientras carga; silueta de dos filas.
   - Catálogo: catalog-explore-list.tsx:28 (línea extra que aparece), catalog-detail-screen.tsx (imágenes sin espacio reservado: caja con proporción fija, fondo `surface`, fundido de 200 ms al cargar).
   - Ajustes: settings-screen.tsx (contador sin `fromEmpty`: usar `AnimatedNumber` de pulido-05 o mostrar directo), config-editor.tsx:51; account-avatar.tsx:16 (reservar el círculo).
   - active-session-bridge-screen.tsx:10: marco nulo; mostrar fondo de la pantalla, sin spinner nuevo (no cambiar la lógica de sesión).
3. **Fundido** `LoadedFade` en design-system: cuando una zona pasa de silueta a contenido, fundido cruzado de 150–200 ms (`brandTokens.motion`); con Reduce Motion, cambio directo. Usarlo donde hoy hay intercambio seco silueta → contenido en las pantallas de arriba.
4. **Siluetas sueltas**: envolver cada `SkeletonBlock` suelto en `Skeleton` (que ya lleva `accessibilityLabel` «Cargando» y `busy`), sin cambiar su aspecto. Siguen quietas: nada de brillo que recorre.

## Criterios de aceptación
- Cambiar de período en Progreso no deja la pantalla vacía: se ve el dato anterior atenuado hasta que llega el nuevo.
- Tests de `useCachedRead`: con `keepPrevious` devuelve el anterior marcado; lo descarta ante 401/403, logout, cambio de usuario y cambio de familia; sin `keepPrevious` el comportamiento es idéntico al de hoy; error de la clave nueva no muestra el anterior como actual.
- Inicio y Entrenar no saltan de alto al terminar de cargar (verificable por test de layout donde haya o por revisión de altos en el PR).
- Ningún cambio en escrituras, CAS, Sesión activa ni semántica de vacío/no disponible.
- npm run validate en verde.

## Cómo verificar en el iPhone (QA diferida, próxima build Diario)
Con red lenta (Ajustes del iPhone › Desarrollador › Network Link Conditioner, si está; si no, red del gimnasio): Progreso 7 → 30 días queda el gráfico viejo atenuado y cambia solo; Calendario deslizando meses no parpadea; Inicio y Entrenar al abrir no empujan bloques hacia abajo; ficha del catálogo con la imagen apareciendo suave en su caja. Cerrar sesión y entrar con otra cuenta: nunca se ve un dato de la cuenta anterior.

## Cierre
Informe con HEAD, lugares con `keepPrevious`, saltos corregidos y los que quedaron con motivo. Sin capturas.
Modelo: Opus con esfuerzo alto (toca la lectura cacheada y su seguridad).
