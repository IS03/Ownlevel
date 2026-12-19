# Encargo pulido-05: número animado común (AnimatedNumber) en los contadores que cambian

Repo: ~/Developer/OWNLEVEL (IS03/Ownlevel), apps/mobile. Sin build, sin instalación, sin backend, sin dependencias nuevas. Rama `feat/pulido-05-numero-animado`, PR en borrador. Independiente de 01 a 04 (puede ir en paralelo si hay otro agente, pero WIP = uno: hacerlo después de 01).
Spec: docs/product/specs/interaction-polish.md. Bocetos: sección «Bocetos» de la spec, «Números que cuentan».

## Problema
Los números grandes saltan de golpe cuando cambian (sumar una comida, cambiar de período, terminar un entrenamiento). Ya existen tres soluciones sueltas: `useTweenedNumber` (src/nutrition/use-tweened-number.ts, usado en el anillo de day-panel), `CountUp` con TextInput animado (training/post-workout-screen.tsx:23,41 y finish-controls-rn.tsx) y el rodillo de dígitos de home/home-nutrition-switch.tsx.

## Qué hacer
1. **Mover y generalizar** `useTweenedNumber` a `src/design-system/animated-number.tsx` (dejar src/nutrition/use-tweened-number.ts como re-export para no romper imports, o actualizar los imports existentes). Mantener sus reglas: null ≠ 0 (de null a número o de número a null no se anima, se muestra directo), Reduce Motion salta al final, ease-out cubic, `brandTokens.motion` para la duración (300 ms cambios chicos, 450 ms cuenta inicial de resumen).
2. **Componente** `AnimatedNumber`: props `value: number | null`, `format: (n: number) => string` (usar los formateadores existentes de cada pantalla, coma decimal y miles como hoy), `variant` de `AppText`, `countFromZero?: boolean` (solo resúmenes de fin), `accessibilityLabel?`. Reglas:
   - En el primer montaje muestra el valor final sin contar (salvo `countFromZero`).
   - `fontVariant: ['tabular-nums']` siempre; ancho estable (sin saltos de diseño mientras cuenta; si la pantalla usa `figuresFitInRow`, respetarlo con el valor final).
   - VoiceOver lee solo el valor final (`accessibilityLabel` con el final; el texto que cambia lleva `accessibilityElementsHidden`/`importantForAccessibility` según corresponda).
   - Redondeo intermedio con la misma cantidad de decimales que el formato final (nada de 111,4999).
   - Si llega un valor nuevo mientras cuenta, sigue desde el actual sin volver a empezar.
3. **Adoptar** en:
   - home/home-nutrition.tsx:155 (kcal) y :179 (proteína) a través de `NutritionSwitchText` (no tocar el rodillo de dígitos si ya anima; unificar solo si es el mismo número: decidir y explicar en el PR).
   - nutrition/day-panel.tsx:51: el texto usa el `shown` que ya calcula el anillo (que número y anillo vayan juntos).
   - home/home-week.tsx:77 `BigNumber`.
   - progress/nutrition-trends-screen.tsx:114; progress/training-story.tsx:116; progress/metrics-trends-screen.tsx:61; progress/body-trends-screen.tsx:92; progress/explore-screen.tsx:141 (al cambiar de período o de métrica).
   - training/post-workout-screen.tsx:167 y finish-session-sheet.tsx:99 con `countFromZero` (reemplazar `CountUp` local si es el mismo efecto; si `CountUp` en UI thread rinde mejor, convertirlo en la implementación interna de `AnimatedNumber` y explicar).
4. **No animar nunca**: relojes, descanso, cronómetro, lectura al deslizar en gráficos (`ChartReadout`), entradas de texto, ruedas, valores de Sesión activa mientras se cargan series.
5. Después (no en este PR): supplements/day-section.tsx:49 y home/home-habits.tsx:67; anotarlos en el PR como siguientes.

## Criterios de aceptación
- Un solo componente para números animados en design-system; `CountUp` y `useTweenedNumber` dejan de estar duplicados.
- Tests: null → número sin animar; número → null sin animar; Reduce Motion muestra el final al instante; primer montaje sin contar; `countFromZero` cuenta; accesibilidad con valor final; formato con coma.
- Ningún valor mostrado cambia (el número final es idéntico al de hoy en cada pantalla).
- npm run validate en verde.

## Cómo verificar en el iPhone (QA diferida, próxima build Diario)
Sumar una comida y volver a Inicio: kcal y proteína suben contando en menos de medio segundo. Cambiar 7 días → 30 días en Progreso: el número grande cuenta, sin moverse de lugar. Terminar un entrenamiento: el resumen cuenta desde cero una vez. Con «Reducir movimiento» activado: todo aparece directo. VoiceOver dice el número final.

## Cierre
Informe con HEAD, lugares adoptados, qué implementación quedó adentro (JS o UI thread) y por qué. Sin capturas.
Modelo: Sonnet con esfuerzo medio.
