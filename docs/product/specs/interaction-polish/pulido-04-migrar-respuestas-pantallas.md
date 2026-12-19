# Encargo pulido-04: migrar las respuestas al toque de las pantallas a PressFeedback (dos PR: 04a y 04b)

Repo: ~/Developer/OWNLEVEL (IS03/Ownlevel), apps/mobile. Sin build, sin instalación, sin backend. PR en borrador: `feat/pulido-04a-entrenar` y `feat/pulido-04b-resto`. Requiere pulido-01 en main.
Spec: docs/product/specs/interaction-polish.md. Un solo prompt puede hacer 04a, abrir su PR, y seguir con 04b en otra rama desde main (o apilada si 04a no se mergeó).

## Problema
Las pantallas tienen respuestas sueltas: `pressed && { opacity: 0.6 }`, `pressed ? 0.55 : 1`, cambio seco a `surfaceRaised`, `styles.pressed`, velo `colors.text` al 6 % (`rowFeedback`), y 66 archivos con `Pressable` sin respuesta visible. Resultado: cada lugar se siente distinto y algunos se oscurecen de golpe.

## Regla para cada `Pressable`
- Fila de lista o renglón → `PressFeedback variant="row"`.
- Tarjeta o bloque tocable → `variant="card"`.
- Botón, chip, círculo, botón flotante → `variant="control"` (o `Button`/`Chip` de design-system si ya encaja).
- Enlace de texto («Ver todo», «Detalle») → `variant="text"`.
- Si ya delega en un componente que responde (p. ej. envuelve un `Button`), no agregar nada.
- Gestos con lógica propia (gráficos con `onTouchMove`/long press, deslizar en filas con swipe, rueda, slider de resumen) → no tocar la interacción; si no tiene respuesta visual, anotarlo en el PR y seguir.
- Nunca envolver ni animar la opacidad de un `GlassView` (los controles de vidrio usan el velo como hermano).
- Sin colores nuevos ni opacidades sueltas.

## 04a: Entrenar e Historial
Con respuesta suelta: src/training/active-session-sheets.tsx, completed-session-view.tsx, exercise-filter-modal.tsx, exercise-library-screen.tsx (rowFeedback :41, :51), exercise-variant.tsx, history-components.tsx, history-screen.tsx, load-pattern-row.tsx, new-session-sheet-rn.tsx, routine-color-picker.tsx, routine-exercise-picker-body.tsx, routine-row.tsx (:75), routine-targets-sheet.tsx, routines-screen.tsx, training-feelings.tsx, training-hub-dashboard.tsx, training-week-calendar-rn.tsx; src/history/calendar-screen.tsx, history-presentation.tsx; src/insights/routine-order-view.tsx.
Sin respuesta (revisar uno por uno): src/training/active-session-exercise-card.tsx, active-session-screen.tsx, finish-controls-rn.tsx, finish-session-sheet.tsx, finish-week-intro.tsx, routine-context-menu.tsx, routine-editor-menu.tsx, routine-editor-screen.tsx, routine-form-sheet.tsx, session-next-options.tsx, session-note-sheet.tsx, session-rest-clock.tsx, session-scroll-header.tsx, session-verification.tsx, summary-scale.tsx, summary-slider.tsx, training-dashboard.tsx, training-screen.tsx.
Cuidado en Sesión activa: no cambiar el orden de foco, el guardado, el reloj ni el descanso; solo la respuesta visual. Nada que retrase la marca de serie.

## 04b: Inicio, Nutrición, Progreso, Ajustes, Catálogo y el resto
Con respuesta suelta: src/home/home-dashboard.tsx, home-habits.tsx, home-ui.tsx, home-week.tsx; src/nutrition/day-content.tsx, day-details.tsx, library-ui.tsx, unit-menu.tsx; src/progress/body-atlas.tsx, comparison-context-note.tsx, connection-detail-screen.tsx, connections-section.tsx, exercise-trends-screen.tsx, explore-sheets.tsx, explore-supplements.tsx, my-views.tsx, nutrition-chart.tsx, nutrition-report-details.tsx, nutrition-topic-history.tsx, overview-screen.tsx, progress-findings.tsx, progress-row.tsx, training-trends-screen.tsx, weekly-weights.tsx (chart-reading.tsx: no tocar la lectura al deslizar); src/catalog/catalog-explore-list.tsx (:24), catalog-filter-sheet.tsx (:32); src/body/body-screen.tsx; src/entry/view.tsx.
Sin respuesta (revisar): src/home/home-add-menu.tsx, home-nutrition.tsx, home-page-control.tsx, home-progress.tsx; src/nutrition/day-calendar.tsx, day-context-editor.tsx, day-menu.tsx, day-summary.tsx, day-week.tsx, food-add-picker.tsx, library-editor-menu.tsx, manual-meal-entry.tsx, meal-date-control.tsx, month-wheel.tsx, quick-editor.tsx, quick-library.tsx, quick-pins-editor.tsx, saved-editor.tsx; src/progress/comparison-chart.tsx, influence-build-screen.tsx, insight-row.tsx, panorama-screen.tsx, period-chart.tsx, period-controls.tsx, period-sheets.tsx, progress-scroll.tsx, range-calendar.tsx, stages-screen.tsx, training-story.tsx, views-edit-screen.tsx; src/settings/configuration-screen.tsx, settings-screen.tsx; src/insights/own-screen.tsx, tramo-screen.tsx; src/supplements/day-section.tsx, history-calendar.tsx, history-screen.tsx, icon-picker.tsx; src/body/progress-hub.tsx; src/metrics/definitions-editor.tsx; design-system: app-sheet.tsx, form-rows.tsx, keyboard-done.tsx, save-button.tsx, scroll-header.tsx, transient-notice.tsx (si pulido-01 no los cubrió).
El menú «+ Comida» de Inicio dibuja su etiqueta en RN debajo de un `Menu` nativo transparente: el velo no se puede disparar por `onPressIn`; anotarlo y dejarlo (el menú ya responde al abrir).

## Criterios de aceptación (cada PR)
- `grep -rnE "pressed[^,]*opacity|pressed \? 0\.[0-9]+ : 1|pressed[^]]*surfaceRaised|rowFeedback" src` no devuelve nada en los archivos del PR.
- Cada `Pressable` de la lista responde con `PressFeedback` o delega; los que no se tocaron, con motivo en el PR.
- Áreas táctiles, roles, `accessibilityState` y tests de navegación intactos.
- npm run validate en verde.

## Cómo verificar en el iPhone (QA diferida, próxima build Diario)
Recorrer Entrenar (04a) y el resto (04b) en claro y oscuro tocando filas, tarjetas, días y botones: siempre el mismo tinte cálido suave, nunca un bloque oscuro ni un parpadeo a medio transparente.

## Cierre
Informe por PR con HEAD, cantidad de archivos migrados y lista de excepciones con motivo. Sin capturas.
Modelo: Sonnet con esfuerzo medio, un subagente por carpeta; el agente principal revisa Sesión activa y vidrio.
