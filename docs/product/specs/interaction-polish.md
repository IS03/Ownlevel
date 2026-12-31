# Pulido de interacción: respuesta común al toque, números que cuentan y precargas sin saltos

Duet, 19/12/2026. Base: main `fb44793` (después de #830). Estado: **D1 a D5 aprobadas por el PO el 19/12/2026** («yo apruebo todo»), todas en la alternativa recomendada (A). Frente transversal de pulido: no cambia R1 ni F0–F5 (ver ROADMAP). Encargos para el agente de código en [interaction-polish/](interaction-polish/): pulido-01 a pulido-07. Los bocetos están descritos en texto en la sección «Bocetos» (el lienzo original es privado y el agente no lo abre).
No duplica Diseño 2.0 (#807–#816): toma de #814 lo que quedaba sin hacer (#7 números animados, #9 esqueletos con forma) y suma lo que Diseño 2.0 no cubrió: el estado al tocar, elegir y mantener apretado. Web queda afuera (decisión del 14/12: Web sin cambios).

## Problema

Nacho (19/12): al tocar o mantener apretado, la app pone «un bloque adelante» de un oscuro feo (marrón, azul o celeste oscuro) sobre fondos claros; faltan precargas; los contadores no se animan.

Causa raíz, con evidencia en el código:

1. **Relleno marrón en claro.** `colors.primary` en claro es `#705F36`, el champagne de texto e íconos. IDENTIDAD.md (22/11) lo sacó de los rellenos: el botón principal pasó a `action` `#C9B68A` con `onAction` `#1A1710`. Pero 17 archivos siguen usando `primary` + `onPrimary` (blanco) como relleno de selección o de botón. Ejemplos: día elegido de `nutrition/day-calendar.tsx:132`, hoy en `training/training-week-calendar-rn.tsx:57`, botones de carga en `body/body-editor.tsx:28` y `nutrition/metric-entry-sheet.tsx:20` (encima de vidrio), acción principal de `nutrition/meal-detail-sheet.tsx:32`, Guardar de `training/training-feelings.tsx:142`, récord en `progress/range-calendar.tsx:63`. En oscuro `primary` y `action` valen lo mismo, por eso solo se ve en claro.
2. **Controles nativos en azul del sistema.** 25 de los 31 archivos con `@expo/ui` (menús, ruedas, segmentados nativos, menú contextual) no pasan `tint(...)`, así que iOS usa su azul en checks, acentos y botones. Al mantener apretado una rutina (`training/routine-context-menu.ios.tsx`) o una comida de Rápido (`nutrition/quick-row-menu.ios.tsx`), la fila de React Native va sin fondo ni forma propia dentro del `ContextMenu.Trigger`: iOS la oscurece al apoyar el dedo y la levanta como un rectángulo sobre una placa genérica.
3. **Seis maneras de responder al toque, ninguna con token.** Opacidad 0,55/0,6/0,7/0,85 (40 archivos), cambio seco a `surfaceRaised` (10 archivos, incluidos `ListRow`, `LinkRow` y `PressableSurface` de `design-system/list.tsx:60,105` y `primitives.tsx:489`), achicarse al 95 % (`pressedStyle`, 49 archivos), velo de texto al 6 % (catálogo y biblioteca) y un solo caso bien resuelto: el velo champagne con fundido de `nutrition/day-panel.tsx:24`. Todos menos ese cambian de golpe. 66 archivos con `Pressable` no muestran ninguna respuesta (algunos delegan en un hijo; hay que revisar uno por uno). El `SegmentedControl` de marca no responde al toque.

Hipótesis a confirmar con captura o video de Nacho: los «celeste/azul oscuro» son el punto 2 y los «marrón oscuro» el punto 1. Si aparece un caso que no encaja, se agrega al encargo 04.

## Valor

- La app se siente una sola: el mismo toque en todas partes, suave y cálido, sin bloques que aparecen.
- Se cumple la regla de marca que ya existe (sin colores nuevos).
- Codex recibe archivos, líneas y criterios exactos: menos tokens y menos idas y vueltas.

## Flujo ideal

- **Tocar** una fila, tarjeta o botón: un velo champagne entra en 120 ms y sale en 200 ms; filas y tarjetas se achican apenas (98,5 %), controles al 95 % como dice la marca. Con «Reducir movimiento», solo el fundido.
- **Elegir** (día, ficha, segmento): el elegido lleva relleno `action` con texto `onAction` (como el botón principal) o `brandSubtle` con borde de acento (fichas, como hoy). Un tic de selección si el PO lo aprueba (D4).
- **Aire del velo** ([#892](https://github.com/IS03/Ownlevel/issues/892), 24/12/2026): en filas y tarjetas sin fondo ni borde propios, el velo sale 12 pt a los lados y 8 pt arriba y abajo (token `pressOutset`), contando el padding que la superficie ya tiene, y el radio acompaña. No mueve el layout ni llega al borde de pantalla.
- **Mantener apretado**: la fila tiene su fondo de marca y radio 12, la vista previa conserva esa forma y el menú nativo usa el tinte de marca. El velo oscuro detrás del menú es del sistema y se queda.
- **Números**: cuando un valor cambia por una acción confirmada o un cambio de período, cuenta en ~450 ms con frenado suave y cifras tabulares. No al abrir la pantalla (salvo pantallas de logro). VoiceOver lee el valor final.
- **Esperar**: precargas con la forma y la altura de lo que viene; al cambiar de período queda lo anterior atenuado hasta que llega lo nuevo; lo nuevo entra con fundido de 200 ms.

## MVP (encargos pulido-01 a pulido-06)

| Encargo | Qué | Tamaño |
|---|---|---|
| pulido-01 | Capa de interacción: valores de tocar/elegir/foco derivados de tokens, `PressFeedback`, adopción en los componentes base | Medio |
| pulido-02 | Rellenos con `primary` en claro pasan a `action`/`onAction` | Chico, solo claro |
| pulido-03 | Nativo con tinte de marca (`BrandHost`) y fila con forma propia en el menú contextual | Medio |
| pulido-04a/b | Migrar respuestas sueltas de pantallas a `PressFeedback` (a: Entrenar e Historial; b: Inicio, Nutrición, Progreso, Ajustes, Catálogo) | Medio cada uno |
| pulido-05 | `AnimatedNumber` en design-system y 8 lugares | Medio |
| pulido-06 | Precargas: conservar lo anterior al cambiar período, sin saltos en Inicio y Entrenar, fundido al llegar, imágenes con fondo | Medio |
| pulido-07 | Bento, degradado de logros y parallax, solo puntuales (D5); arranca después de ver 01 a 06 en el iPhone | Chico |

Orden: 02 → 01 → 03 → 04a → 04b → 05 → 06 → 07. 02 es el arreglo más visible con menos riesgo. 01 tiene que estar antes de 04.

## Después

- pulido-07 (D5), en main desde el 24/12/2026 ([PR #938](https://github.com/IS03/Ownlevel/pull/938)), sin QA física: bento en Progreso › Mis vistas y en el resumen al terminar un entreno; degradado hero de marca en récord y entreno terminado (desde [#1015](https://github.com/IS03/Ownlevel/issues/1015), solo en el récord: las cifras del resumen van compactas y sin superficie); imagen de la ficha de catálogo que se estira al tirar (parallax). Pulso en precargas descartado por D3.
- Residuales de #814 que no son de este frente (FieldRow en editores, «Listo» en kg/reps, decisiones #2/#4/#5/#13/#17/#19/#21/#22) siguen ahí.
- #829 (Guardar y selectores de energía/fatiga) y #729 (historial rápido) pueden ir en la misma tanda de pulido.

## Datos necesarios

Ninguno nuevo. Sin migraciones, sin backend, sin dependencias: Reanimated 4.5.1, `@expo/ui` 57 y expo-haptics ya están. El catálogo y la caché de lecturas (`api/use-cached-read.ts`) se usan como están, con una opción nueva solo de presentación.

## Riesgos

- **Conservar lo anterior al cambiar de clave** no puede mostrar datos de otro usuario ni sobrevivir a un 401/403: se descarta ante una negación, al cerrar sesión y entre familias de lectura distintas; nunca en lecturas operativas o con CAS (el hook ya es solo de presentación).
- **API de `@expo/ui` 57 sin verificar desde acá** (no hay node_modules en este entorno): `tint` en el host, `ContextMenu.Preview` o forma de vista previa. Si no existe, el encargo 03 lo reporta y deja la fila con fondo y radio, que ya mejora.
- **Vidrio:** no poner el velo animado como padre de un `GlassView` ni animar su opacidad (Diseño 2.0). El velo va como hermano encima o debajo del contenido, nunca envolviendo vidrio.
- **Contraste:** `onAction` `#1A1710` sobre `#C9B68A` ≈ 9:1. El velo champagne sobre arena no cambia el texto. Revisar el check de selección con 3:1 (IDENTIDAD.md).
- **Rendimiento:** el velo usa valores compartidos de Reanimated (hilo de UI), no setState. Listas largas: medir en Release antes de afirmar mejora.
- La QA física está diferida por decisión del PO: nada de esto se da por aceptado hasta probarlo en el iPhone.

## Fuera de alcance

Web; cambiar la paleta; colores de atmósfera nuevos (D8 de Diseño 2.0); glass en tarjetas; neumorphism; animar cronómetros, descanso o la lectura del gráfico al deslizar; cambiar semántica de datos, guardado, CAS o idempotencia; subir SDK; F4.3.

## Evaluación de estilos pedidos

| Estilo | Veredicto | Dónde sí | Dónde no y por qué |
|---|---|---|---|
| Bento | Puntual | Progreso › Mis vistas (ya es grilla de mosaicos) y resumen post-entreno (piezas de distinto peso) | Inicio: el PO eligió «Hoy, en orden» (Inicio 2.0) y Diseño 2.0 descartó el tablero de tarjetas (D1). |
| Glassmorphism | Ya está, solo controles | Barra, botones flotantes, segmentados, temporizador | Tarjetas, filas, listas, hero: regla de marca y contraste. |
| Gradient mesh | Solo logros | Degradado hero de marca `#DCCBA3 → #A8935F` solo en un récord real (#1015) | Fondos de pantallas diarias: D8 no oficializa colores de atmósfera nuevos. |
| Parallax | Uno o dos lugares | Imagen de la ficha de catálogo que se estira al tirar | Listas y Inicio: mareo y costo; apagado con «Reducir movimiento». |
| Neumorphism | Afuera | — | Relieve por sombras sobre arena da bordes ~1,2:1, por debajo del 3:1 de controles; choca con Liquid Glass. Se confirma la opinión de Dirección. |

## Encaje con OWNLEVEL

Es la tanda de pulido que ROADMAP ya prevé («agrupar en próxima tanda de pulido sin interrumpir F4 ni alterar R1»). Cumple la identidad vigente: un acento, movimiento 200/300 ms y 95 %, «Reducir movimiento», hápticos por evento, sin juzgar datos, cero distinto de ausencia (el número animado no anima `null`).

## Bocetos

Descripción en texto del lienzo de Duet (19/12/2026, claro y oscuro, antes y después; cifras de EJEMPLO). Es la referencia visual de los encargos.

- **Tocar una fila** (pulido-01, 04). Antes: la fila de lista cambia de golpe a `surfaceRaised` (claro: arena más oscura `#DFD8C8`; oscuro: `#27272A`), o baja a opacidad 0,6. Después: velo champagne encima del contenido, `rgba(201,182,138,0,24)` en claro y `rgba(201,182,138,0,13)` en oscuro, que entra en 120 ms y sale en 200 ms, con la fila al 98,5 %. El texto no cambia de color. Con Reducir movimiento: solo el velo.
- **Elegir** (pulido-02, 03). Antes, en claro: día elegido del calendario y chip activo con relleno `#705F36` y texto blanco (el «bloque marrón»), y el check de los menús nativos en azul del sistema. Después: relleno `action` `#C9B68A` con texto `onAction` `#1A1710`, y check nativo en el acento de marca (`#705F36` claro, `#C9B68A` oscuro). En oscuro el relleno ya era champagne: no cambia.
- **Mantener apretado** (pulido-03). Antes: la fila de rutina o de Rápido se oscurece al apoyar el dedo y se levanta como rectángulo sin esquinas sobre una placa gris. Después: la fila conserva su fondo (arena o grafito) y radio 12 al levantarse, y el menú usa el tinte de marca. El velo oscuro detrás del menú es de iOS y se queda.
- **Números que cuentan** (pulido-05). Antes: kcal de Inicio pasa de 1.240 a 1.860 de golpe. Después: cuenta en unos 450 ms con frenado suave (ease-out cubic), cifras tabulares, sin mover el diseño; con Reducir movimiento, salto directo al valor final.
- **Cambiar de período** (pulido-06). Antes: al pasar de 7 a 30 días el gráfico desaparece y queda un bloque gris hasta que llega el dato. Después: el gráfico anterior queda atenuado al 50 % y sin tocar, y el nuevo entra con un fundido de 200 ms. Las siluetas siguen quietas, sin brillo.
- **Estilos pedidos** (pulido-07): cinco tarjetas con el veredicto de la tabla «Evaluación de estilos pedidos».

## Dónde entra en roadmap

Frente transversal de pulido en ROADMAP.md (19/12/2026), junto con los residuales #829 y #729: no cambia R1 ni F0–F5 y no frena F4. Se ejecuta en el hueco que deja F4 mientras espera la medición Release en el iPhone (gate de F4.3), y además de forma continua: todo PR de UI que toque una pantalla todavía sin migrar la migra (regla en AGENTS.md). La QA física se junta con la próxima build Diario.

## Decisiones del PO

Resueltas el 19/12/2026: el PO aprobó las cinco en la alternativa recomendada.

| ID | Pregunta | Alternativas | Decisión (19/12) |
|---|---|---|---|
| D1 | ¿Cómo responde algo al tocarlo? | A velo champagne suave + achicar apenas; B velo neutro (texto al 5–7 %) + achicar; C solo achicar | **A**, aprobada: cálido, coherente con el panel «Tu día» que ya lo hace |
| D2 | ¿Dónde viven esos valores? | A en el adaptador Mobile, derivados de tokens existentes (sin color nuevo); B token canónico nuevo en packages/brand e IDENTIDAD | **A**, aprobada; B si Web vuelve a evolucionar |
| D3 | Precargas | A quietas como hoy + fundido al llegar; B pulso suave 0,6↔1 | **A**, aprobada: la doc ya las quiere quietas y el fundido da la sensación de vida |
| D4 | Vibración al elegir (segmento, ficha, día) | A tic de selección, respetando el interruptor de Ajustes; B sin vibración | **A**, aprobada |
| D5 | Bento, degradado de logros y parallax de la ficha | A hacerlos después de 01–06; B dejarlos para más adelante | **A**, aprobada: pulido-07 una vez visto 01–06 en el iPhone |

## Sistema de movimiento (#1047, bloque D)

Todo movimiento sale de estas piezas de `@/design-system`. Una pantalla no define duraciones, curvas ni relojes propios.

| Qué se mueve | Pieza | Cuándo se activa |
| --- | --- | --- |
| Número suelto | `AnimatedNumber` | Cambia el valor confirmado, sube o baja. |
| Barra de progreso, horizontal o vertical | `ProgressFill` | Cambia la fracción. Monta ya en su tamaño real. |
| Anillo con su total | `useTweenedNumber` | Cambia el valor. Sale de lo que se ve, nunca de cero. |
| Línea y puntos de un gráfico | `DrawIn from="left"` | Al aparecer y cuando cambia el rango **de los datos**. |
| Barras de un gráfico | `DrawIn from="base"` y `ChartBar` | Crecen al aparecer o al cambiar de unidad; con el mismo rango y unidad van de alto a alto. |
| Marcas en columnas propias, cada una un botón | `useMarkEntrance` (`ChartBar` ya lo usa) | Al aparecer: barras desde el eje, puntos de izquierda a derecha. |
| Selección que se desliza | `SlidingSelection`, `SegmentedControl` | Cambia lo elegido. |
| Filas que cambian de lugar | `reorderTransition` con `key` estable | Cambia el orden. |
| Contenido que ocupa el mismo lugar | `ContentSwap` | Cambia su identidad (día, sección). |
| Carga | `LoadedFade`, `PreviousReading` | Silueta a contenido; lectura anterior atenuada y anunciada. |
| Confirmación | `SaveCapsule`, `SaveButton` | Solo después de la respuesta del servidor. |

Reglas:

- **Dos curvas** (`motionTiming`): `count` acompaña a un número; `move`, todo lo demás. `draw` es la entrada de un gráfico entero.
- **Se anima un cambio, no un render.** El mismo valor, una revalidación o el desplazamiento no mueven nada.
- **No se dibuja lo viejo.** Mientras `PreviousReading` sostiene la lectura anterior, nada se vuelve a dibujar; se dibuja la que llega.
- **Las filas se deslizan solo al reordenar.** Al desplegar una, las demás bajan de una vez y no la tapan.
- **Se interrumpe.** Un cambio nuevo sale de lo que hay en pantalla y no se encola.
- **No se anima la verdad.** Dato faltante no cuenta desde ni hacia cero en el texto. Los huecos de una línea siguen siendo huecos mientras se dibuja.
- **Unidades distintas no se comparan.** Entre kcal y gramos, un gráfico se va y el otro crece desde la base.
- **Un reloj por gráfico**, en el hilo de interfaz: cientos de marcas cuestan lo mismo que una.
- **Reducir movimiento**: cambio directo. **VoiceOver**: solo valores finales.
- **Nunca** se funde un vidrio, ni se animan cronómetros, descanso o la lectura del gráfico al deslizar.

### Leer un gráfico con el dedo

- **Tocar o deslizar** (`ChartScrub`): de costado se recorren los puntos reales; hacia arriba o abajo se desplaza la pantalla. Al soltar, queda elegido el último.
- **Se ve qué se lee.** `ChartMarker`: en líneas, una regla con un anillo en el punto; en barras, un contorno sin relleno, porque una columna llena sobre un cero parecería una barra. Sin dato en esa fecha no hay anillo.
- **Fecha, valor y unidad** en un lugar fijo, fuera del dedo, con el acceso al registro original donde existe.
- **Un toque háptico por punto**, como máximo cada 50 ms: un recorrido rápido no zumba.
- **Columnas** (`useColumnScrub`): si entran en el ancho se recorren deslizando; si no entran, el gesto de costado desplaza y se elige tocando.
- **Si elegir pide datos**, deslizar solo muestra lo que ya está en pantalla y se elige al soltar: un pedido, igual que un toque.
- **Las fechas del eje miden lo mismo que el dibujo**, sin contar el lugar de los valores máximo y mínimo.
