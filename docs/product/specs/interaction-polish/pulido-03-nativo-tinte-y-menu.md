# Encargo pulido-03: controles nativos con tinte de marca y fila con forma propia al mantener apretado

Repo: ~/Developer/OWNLEVEL (IS03/Ownlevel), apps/mobile. Sin build, sin instalación, sin dependencias nuevas, sin subir SDK. Rama `feat/pulido-03-nativo`, PR en borrador. Después de pulido-01.
Spec: docs/product/specs/interaction-polish.md. Bocetos: sección «Bocetos» de la spec, secciones «Elegir» (check nativo) y «Mantener apretado».

## Problema
1. 25 de los 31 archivos con `@expo/ui` no pasan `tint(...)`: iOS usa su azul en checks de menús, acentos y botones (Nacho: «azul oscuro, celeste oscuro»). Con tinte hoy: body-date-field.ios, start-date-picker.ios, physical-controls.ios, meal-timing.ios, routine-exercise-picker-body.ios y las Live Activities.
2. Al mantener apretado una rutina (`src/training/routine-context-menu.ios.tsx`) o una comida de Rápido (`src/nutrition/quick-row-menu.ios.tsx`), la fila de React Native va dentro de `ContextMenu.Trigger` sin fondo ni forma (`cloneElement(children, { pointerEvents: 'none' })` en un `View` transparente). iOS la oscurece al apoyar el dedo y la levanta como rectángulo sobre su placa genérica.

## Qué hacer
1. **Paso 0, verificar la API instalada** (`node_modules/@expo/ui`, versión bloqueada ~57.0.26): ¿el modificador `tint` se puede poner una vez en la raíz (`Host` acepta `modifiers` o hay que ponerlo en el primer hijo)? ¿Existe `ContextMenu.Preview` o una forma de vista previa (`contentShape` con tipo contextMenuPreview o `shapes.roundedRectangle`)? Anotá en el PR lo que existe. No subir versión ni agregar dependencias. Si algo no existe, seguí con lo que sí y reportalo.
2. **src/design-system/brand-host.ios.tsx** (nuevo, con `.tsx` de respaldo que devuelve `Host` igual para Android/web si hace falta): `BrandHost`, envoltorio de `Host` que fija `colorScheme` desde `useOwnlevelTheme()` y aplica `tint(colors.primary)` (claro `#705F36`, oscuro `#C9B68A`) del modo que el Paso 0 confirme. Mantener todas las props de `Host` (matchContents, ignoreSafeArea, style, onLayoutContent, testID).
3. **Adoptar `BrandHost`** en todos los archivos con `<Host`: home-add-menu.ios, nutrition/add-menu.ios, day-menu.ios, unit-menu.ios, quick-row-menu.ios, library-editor-menu.ios, month-wheel.ios, metric-duration.ios, meal-timing.ios, training/exercise-segmented.ios, exercise-choice-menu.ios, routine-context-menu.ios, routine-remove-confirm.ios, start-confirm.ios, new-session-sheet.ios, routine-editor-sheet.ios, routine-form-sheet.ios, routine-exercise-picker-body.ios, routine-rest-picker.ios, session-rest-duration.ios, training-week-calendar.ios, stages/kind-picker.ios, stages/start-date-picker.ios, settings/native-segmented.ios, settings/physical-controls.ios, body/body-date-field.ios. No tocar las Live Activities (training/live-activity.tsx, nutrition/meal-live-activity.tsx): ya tienen su tinte.
   - Botones destructivos siguen con `role="destructive"` (rojo del sistema = acción de borrar, permitido).
   - Donde un `buttonStyle('glassProminent')` o `borderedProminent` no tenga tinte, va el de marca: en claro el relleno prominente queda `#705F36` con texto blanco, que es un relleno marrón: para esos usar `tint(colors.action)` y `foregroundStyle(colors.onAction)`, coherente con pulido-02.
4. **Fila con forma propia en el menú contextual** (routine-context-menu.ios y quick-row-menu.ios):
   - El `View` que envuelve al hijo dentro de `RNHostView` lleva `backgroundColor` igual a la superficie donde está la fila (`colors.surface` para la fila de rutina, `colors.background` o `field` para Rápido: mirá el contenedor real), `borderRadius: radius.inner` (12) y `overflow: 'hidden'`.
   - En el `Group` del trigger, `contentShape` redondeado de 12 (y, si el Paso 0 lo confirma, la forma de vista previa también redondeada de 12). Si existe `ContextMenu.Preview`, probar si conviene una vista previa propia con el mismo contenido; si complica el alto o el ancho, no usarla.
   - No cambiar acciones del menú, ni el toque simple (`onTapGesture(onOpen)`), ni el ancho medido.
5. **Revisar a ojo** las ramas Android equivalentes (`.android.tsx`) solo para que no se rompan; Android no es objetivo (decisión del 14/12).

## Criterios de aceptación
- Ningún `<Host` de @expo/ui fuera de las Live Activities queda sin `BrandHost`.
- No queda azul del sistema en checks, acentos ni botones nativos (salvo los destructivos en rojo).
- Las filas de rutina y de Rápido tienen fondo de marca y radio 12 dentro del trigger.
- Tests: `BrandHost` pasa `colorScheme` y tinte según el tema (mock de @expo/ui como en los tests actuales); tests existentes de menús y context menu siguen en verde.
- npm run validate en verde.

## Cómo verificar en el iPhone (QA diferida, próxima build Diario)
Claro y oscuro: Nutrición › «+ Comida» y unidad de un alimento (checks en champagne, no azul); Entrenar › rueda de descanso y semana; Ajustes › tema y datos físicos; Etapas › tipo. Mantener apretado una rutina y una comida de Rápido: al apoyar el dedo la fila no se pone gris oscuro rectangular; se levanta con esquinas redondeadas y su color arena o grafito. El velo oscuro detrás del menú es de iOS y queda.

## Cierre
Informe con HEAD, resultado del Paso 0 (qué API existe) y lista de archivos adoptados. Sin capturas.
Modelo: Opus con esfuerzo alto (API nativa sin verificar).
