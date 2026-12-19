# Encargo pulido-01: capa de interacción (tocar, elegir, foco) y componentes base

Repo: ~/Developer/OWNLEVEL (IS03/Ownlevel), apps/mobile. Sin build, sin instalación, sin backend, sin dependencias nuevas. Rama `feat/pulido-01-interaccion`, PR en borrador. Después de pulido-02.
Spec: docs/product/specs/interaction-polish.md. Bocetos: sección «Bocetos» de la spec, «Tocar una fila».
Decisiones del PO que aplica: D1 (velo champagne + achicar apenas) y D2 (valores en el adaptador Mobile, sin color nuevo). Aprobadas por el PO el 19/12/2026.

## Problema
Hay seis respuestas distintas al toque y ninguna tiene token: opacidad 0,55–0,85 (40 archivos), cambio seco a `surfaceRaised` (`design-system/list.tsx:60,105`, `primitives.tsx:489`, `sheet.tsx:60` y 6 pantallas), `pressedStyle` (95 %), velo de `colors.text` al 6 % (catálogo/biblioteca). Todas cambian de golpe. El único bien resuelto es el velo champagne con fundido de `src/nutrition/day-panel.tsx:21–25,61`: es el modelo.

## Qué hacer
1. **src/design-system/interaction.ts** (nuevo): valores derivados de la marca, sin hex nuevos.
   - `pressedVeil`: champagne (`palette.*.accent` de oscuro, `201,182,138`) con alfa 0,24 en claro y 0,13 en oscuro.
   - `pressInMs: 120`, `pressOutMs: motion.duration.fast` (200), curva `motion.easing`.
   - `pressScale`: 0,985 para filas y tarjetas; `motion.pressScale` (0,95) para controles (botón, chip, círculo).
   - `selectedFill` = `colors.action`/`onAction` para rellenos sólidos; `selectedSoft` = `colors.brandSubtle` + borde `colors.primary` para fichas (como hoy).
   - `focusRing`: 2 pt `colors.primary` (para teclado externo y VoiceOver no aplica; dejarlo listo, sin usar si no hay foco).
   Exportar desde src/design-system/index.ts. Documentar en IDENTIDAD.md una línea en «Movimiento y vibración»: «Al tocar: velo champagne suave (entra 120 ms, sale 200 ms) y achicar a 98,5 % en filas y tarjetas, 95 % en controles; con Reducir movimiento, solo el velo». (Editar IDENTIDAD.md, no copiarla.)
2. **src/design-system/press-feedback.tsx** (nuevo): `PressFeedback`, un `Pressable` con un velo `Animated.View` absoluto (`pointerEvents="none"`, oculto a accesibilidad) cuya opacidad va con `useSharedValue` + `withTiming` en `onPressIn/onPressOut`, y escala con `useAnimatedStyle`. Props: `variant: 'row' | 'card' | 'control' | 'text'` (`text` = solo opacidad del contenido a 0,6 con fundido, para enlaces de texto como «Ver todo»), `radius`, `disabled`, más las de `Pressable`. Reglas:
   - Reduce Motion (`useReduceMotion`): sin escala, solo velo.
   - El velo nunca envuelve un `GlassView` ni anima la opacidad de un padre de vidrio (Diseño 2.0). En controles de vidrio, el velo va como hermano encima del vidrio, recortado al radio.
   - Disabled: sin velo.
   - `accessibilityState` y roles intactos; no cambia `hitSlop` ni áreas de 44 pt.
3. **Adoptar en los componentes base** (solo design-system, las pantallas van en pulido-04):
   - `ListRow` y `LinkRow` (list.tsx:60, :105): `variant="row"`, sin el cambio seco a `surfaceRaised`.
   - `PressableSurface` (primitives.tsx:485): `variant="card"`.
   - Acción de `SectionHeading` (primitives.tsx:426): `variant="text"`.
   - `Button` y `Chip`: mantienen 95 %, se agrega el velo con fundido en lugar del salto.
   - `SegmentedControl` (selection.tsx): hoy no responde; las opciones no elegidas reciben velo `row` recortado al radio de la píldora.
   - Botón cerrar de `sheet.tsx:60` y Reintentar de `block-error.tsx:26`: `control` y `text`.
   - `day-panel.tsx`: pasar a `PressFeedback` (mismo resultado visual).
4. **Hápticos (D4)**: D4 A aprobada el 19/12: `SegmentedControl` y `ChipGroup` disparan `triggerMetricHaptic()` (selección) solo cuando cambia el valor, respetando `hapticsPreference`.

## Criterios de aceptación
- Ningún componente de design-system usa `opacity: pressed ? …` ni cambia a `surfaceRaised` al tocar.
- Velo y escala con transición (entra 120 ms, sale 200 ms). Con Reduce Motion, sin escala.
- Sin colores hex nuevos en src/; los valores salen de `brand.ts`.
- Tests (Jest): `PressFeedback` aplica/retira el velo en pressIn/pressOut, sin escala con Reduce Motion, sin velo con disabled; ListRow/LinkRow/Chip/SegmentedControl siguen pasando sus tests de accesibilidad; snapshot de `interaction.ts` contra la marca.
- npm run validate en verde.

## Cómo verificar en el iPhone (QA diferida, próxima build Diario)
Claro y oscuro: Ajustes (filas con valor y chevron), Progreso › una fila «Ver todo», Ajustes › App › segmentado de tema, una ficha de Nutrición › unidades. Mantener apretado: aparece un tinte cálido suave, nunca un bloque más oscuro; al soltar se va despacio. Con Reducir movimiento: sin achicarse.

## Cierre
Informe con HEAD, API de `PressFeedback` y lista de componentes adoptados. Sin capturas.
Modelo: Opus con esfuerzo alto (componente base que después usan ~100 archivos).
