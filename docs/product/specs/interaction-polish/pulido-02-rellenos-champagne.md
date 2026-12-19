# Encargo pulido-02: rellenos de selección y botones en champagne de acción (modo claro)

Repo: ~/Developer/OWNLEVEL (IS03/Ownlevel), apps/mobile. Sin build, sin instalación, sin firma, sin backend. Rama `feat/pulido-02-rellenos`, PR en borrador.
Spec: docs/product/specs/interaction-polish.md (ya en main, con D1 a D5 aprobadas el 19/12). Bocetos: sección «Bocetos» de la spec, «Elegir».
Primero en la tanda: es el arreglo más visible y solo cambia el modo claro.

## Problema
En claro `colors.primary` es `#705F36` (champagne de texto e íconos). IDENTIDAD.md, «Campos y acción (22/11)», lo sacó de los rellenos: el relleno de acción es `colors.action` `#C9B68A` con `colors.onAction` `#1A1710`. Hoy hay rellenos marrones con texto blanco que Nacho ve como «bloque marrón oscuro» al elegir o tocar. En oscuro `primary` y `action` valen igual, así que en oscuro no cambia nada.

## Qué hacer
Revisar cada uso de `colors.onPrimary` y cada `backgroundColor: colors.primary` en estos archivos. Regla:
- **Relleno de un botón, de una selección o de un estado activo** (día elegido, hoy, botón de carga, Guardar, acción principal, día de récord marcado): `backgroundColor: colors.action` y texto o ícono `colors.onAction`.
- **Marca de datos** (barras, rellenos de progreso, puntos de 6–8 pt, líneas, muestras de leyenda): queda `colors.primary`. Es la serie 1 de gráficos de marca en claro.
- Si dudás, dejalo y anotalo en el PR.

Archivos (sitios confirmados con línea; el resto, revisar):
- src/nutrition/day-calendar.tsx:132 (día elegido)
- src/training/training-week-calendar-rn.tsx:57 y :58 (hoy y su número). El punto de entrenado de :60 es marca de datos: queda.
- src/training/training-week-calendar.ios.tsx (equivalente nativo de hoy, si usa `onPrimary` como relleno)
- src/training/training-hub-dashboard.tsx:59 (círculo de día entrenado: es estado activo, va `action`)
- src/body/body-editor.tsx:28–31 y src/nutrition/metric-entry-sheet.tsx:20–21 (botón de carga sobre `GlassSurface`: el relleno `action` se pone como hermano debajo del contenido, sin envolver ni animar la opacidad del `GlassView`)
- src/nutrition/meal-detail-sheet.tsx:28–32 (acción principal)
- src/training/training-feelings.tsx:142–144 (Guardar)
- src/progress/range-calendar.tsx:63–65 (día de récord marcado)
- Revisar: src/training/new-session-sheet-rn.tsx, new-session-sheet.ios.tsx, summary-scale.tsx, routine-targets-sheet.tsx, finish-save-animation.tsx, routine-row.tsx, src/metrics/metric-icon-picker.tsx, src/nutrition/quick-pins-editor.tsx, src/nutrition/day-content.tsx, src/home/home-page-control.tsx:56 (punto activo: marca, queda).

Si `Button` de primitives ya usa `action` para el primario, no tocarlo; verificar.

## Criterios de aceptación
- En claro no queda ningún relleno `#705F36` en botones, selecciones ni estados activos; texto encima `#1A1710`.
- Oscuro idéntico a hoy (mismos valores).
- Contraste: `onAction` sobre `action` ≥ 4,5:1 (≈ 9:1). Un check o ícono sobre el relleno ≥ 3:1.
- Un test en src/design-system (tokens.test.tsx o uno nuevo) que falle si `colors.onPrimary` aparece junto a `backgroundColor: colors.primary` en un componente de selección… si no es práctico, un test por componente tocado que verifique el color del relleno en claro.
- npm run validate en verde.

## Cómo verificar en el iPhone (QA física diferida, va a la próxima build Diario)
En modo claro: Nutrición › elegir otro día en el calendario; Entrenar › semana (hoy y días entrenados); cargar peso y una métrica (botón de carga); abrir una comida (acción principal); Terminar entreno › Cómo te sentiste › Guardar; Progreso › calendario de récords. Todo champagne claro con texto oscuro, nada marrón. Repetir en oscuro: igual que antes.

## Cierre
Informe con HEAD, lista de sitios cambiados y sitios que quedaron como marca de datos (con el motivo). Sin capturas.
Modelo: Sonnet con esfuerzo medio alcanza; Opus si aparecen dudas de marca.
