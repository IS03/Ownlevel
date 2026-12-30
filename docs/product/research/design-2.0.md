# Diseño 2.0 — investigación de producto Duet

14/12/2026. Informe base 24e3c3e, revisión focalizada de Dirección en 2e34284c1188897bd1712046fade3241da4a321a. Estado: **dirección de producto aprobada por el PO el 14/12/2026. Ejecutada el 17/12/2026 fuera del orden R1 con autorización del PO:** tandas 1 ([#807](https://github.com/IS03/Ownlevel/pull/807)), 1b ([#809](https://github.com/IS03/Ownlevel/pull/809)), 1c ([#810](https://github.com/IS03/Ownlevel/pull/810)), 2 ([#813](https://github.com/IS03/Ownlevel/pull/813)) y 3 ([#816](https://github.com/IS03/Ownlevel/pull/816)), más la corrección de sesión vencida ([#812](https://github.com/IS03/Ownlevel/pull/812)). Residuales y decisiones abiertas en [#814](https://github.com/IS03/Ownlevel/issues/814). R1 no cambia.

**Continuación (19/12/2026):** #7 números animados, #9 esqueletos y el estado al tocar, elegir y mantener apretado siguen en [Pulido de interacción](../specs/interaction-polish.md), con D1–D5 aprobadas por el PO.

## Regla vigente: selectores compactos (PO, 18/12/2026)

> «los selectores no tienen que ser mucho texto ni mucho scroll: Liquid Glass, carrusel o un selector que se abre. Simple, cómodo, nativo, lindo, sutil.»

Un filtro o selector con muchas opciones usa una de estas tres formas:

1. **Menú nativo que se abre** (UIMenu o menú contextual, con `BrandHost`): un botón por faceta, con el valor elegido a la vista. Si se pueden elegir varias opciones, el menú queda abierto mientras se marcan.
2. **Carrusel horizontal de una línea.**
3. **Segmentado Liquid Glass**, para pocas opciones que se excluyen entre sí.

Nunca listas largas de chips ni hojas que obliguen a scrollear para elegir. Vale para toda UI nueva y para la que se toque; no obliga a migrar de una vez lo que ya existe. Primera aplicación: Explorar, en la biblioteca de ejercicios (`apps/mobile/src/catalog/catalog-facet-menu.ios.tsx`).

## Frente 03 del cierre de los 2.0 — 29/12/2026

La cola aprobada por el PO el 29/12 ([ROADMAP](../../../ROADMAP.md)) reactiva #5 (D7), #21 (D8) y #22 (D9), diferidas el 22/12 en [#814](https://github.com/IS03/Ownlevel/issues/814). Integrado el 29/12/2026 en [#1003](https://github.com/IS03/Ownlevel/pull/1003), solo iOS; sin build ni QA física.

| Entrega | Destinos | Fuera a propósito |
| --- | --- | --- |
| D2 | Hoja de objetivos de rutina: columnas por unidad, rango de reps a la vista, apilado con texto grande | `FieldRow`, que cambiaba la disposición |
| D5 (#14, #15) | `ChartScrub` sobre `FittedChart`, `PeriodChart`, `ComparisonChart` sin scroll horizontal y reps del historial de un ejercicio | El gráfico de Explorar, que navega al tocar; no se rediseñó Progreso |
| D7 (#5) | Barra sobre el teclado en sesión activa, acciones del detalle de comida, encabezado de Nutrición › Día | Regreso a la sesión, menú de Cuerpo, botones separados, controles con texto sin vidrio |
| D8 (#21) | Favorito, guardado confirmado, «+» de comida rápida, ejercicio agregado | Serie completada, menú de Cuerpo y botones +/-, que ya tienen respuesta propia |
| D9 (#22) | Filas de sesión de Historial y del historial de un ejercicio: vista propia de solo lectura | Biblioteca, rutinas y comidas; sin acciones en la vista previa |

Verificado por código y tests: disposición con texto grande, gestos simulados, fallback sin vidrio, Reducir movimiento en símbolos, toque de las filas sin cambios y que la pantalla precargada no escriba, ni rompa: la precarga real de expo-router se prueba con una variante pendiente en el diario (`session-preload.test.tsx`).

**Regla para una vista previa con `Link.Preview`:** iOS monta la pantalla destino detrás, sin mostrarla. Ahí `navigation.setOptions` directo lanza error y cualquier efecto de montaje corre: las dos cosas tienen que esperar a que la pantalla esté en foco. Falta en el iPhone: todo lo nativo (gesto contra el «volver» de iOS 26 y el scroll, vidrio, rebote, vista previa), VoiceOver y Dynamic Type.

## Fuente y dirección

Informe «OWNLEVEL Diseño 2.0», 10 páginas, 3 direcciones, 22 oportunidades (12 de sistema y 10 locales), 8 bocetos en claro y oscuro. Lienzo aportado: https://claude.ai/artifact/LdW8yCtD1aPNxKdvFEBdEM (no se verificó acceso externo). Cifras y colores de los bocetos ilustrativos, no capturas de runtime. No publicar PDF ni información personal.

A Editorial vivo aprobada: contenido sobre fondo, separadores finos, champagne discreto, SF Pro y vidrio en controles; movimiento como respuesta a acciones. B Tablero de instrumentos no recomendada por densidad de tarjetas. C Sesión inmersiva oscura forzada no recomendada: respetar tema del usuario, conservar acceso a controles. No reabrir #727, #728, #729, #721, #726, #714, #719 ni #724 por esta investigación. No duplicar Inicio 2.0 ni cambiar F0–F5. Las cifras y acciones de los bocetos no acreditan campos existentes; técnica, récords, imágenes, suplementos, plan del día y demás contenidos dependen de contratos/fases propias.

## Contraste focalizado de Dirección

- apps/mobile/package.json declara Expo ~57.0.24, RN 0.86.3, expo-router ~57.0.22, expo-glass-effect ~57.0.4, expo-symbols ~57.0.3, react-native-gesture-handler ~2.32.0, Reanimated 4.5.1 y react-native-svg 15.15.4. Gesture Handler y SVG ya son dependencias declaradas; no afirmar instalación local, API exacta ni integración de runtime. GlassContainer, efectos SF Symbols, Link.Preview/Menu, AppleZoom y minimizeBehavior exactos quedan pendientes de comprobación en la versión bloqueada al activar. No subir SDK ni añadir dependencias por defecto.
- design-system/glass.tsx usa GlassView, comprobaciones de disponibilidad y Reduce Transparency, fallback de marca; no usa GlassContainer. Conservar fallback y colorScheme efectivo, no poner GlassView bajo opacidad animada o padre atenuado. Si agrupación no soportada, botones separados. Límite de seis superficies del informe es presupuesto candidato, no rendimiento medido ni obligación de quitar controles.
- ProgressScroll ya integra Reanimated, título/controles de período, cabecera fija, safe area, scroll, refresh, restauración y navegación; ScrollHeaderScreen ya comparte controles y ScrollEdgeBlur, incluye soporte de lectores virtualizados. Crear patrón común aditivo y migrar una ruta piloto, no headerShown:false global ni eliminar wrappers sin paridad. Preservar back nativo/gestos, deep links, retorno, scroll, teclados, safe areas, título multilínea, sheet y navegación contextual (#721/#728/#730). Mantener encabezado nativo donde necesario; consistencia visual no exige idéntica implementación.
- primitives.tsx: Button ya soporta loading, bloqueo y accessibilityState busy/disabled; InlineUnavailable, SkeletonBlock y LoadingState existen. Evolucionar componentes con adopción gradual, no implementar una segunda máquina de guardado. notice-host.tsx: ConfirmationSlot y NoticeHost conservan el Undo aun al cambiar hojas/pestañas; no retirar aviso con Deshacer, recuperación o acción sin equivalente. Confirmación y háptico de éxito solo tras persistencia confirmada según contrato; error mantiene borrador, permite reintentar; no retrasar navegación ni guardado por animar check. CAS/idempotencia y reconciliación intactas.
- progress/fitted-chart.tsx y chart-reading.tsx ya proveen FittedChart, ChartReadout, ChartExplanation, selección, onTouchMove, hápticos y representación de huecos. #719/#724/#714 ya tienen comparaciones específicas. La propuesta #14/#15 es consolidación/adopción progresiva, no nuevo renderer ni dependencia requerida. Mantener selection/clear, escala/unidad, denominadores, fechas/anchos, eje temporal, interacción vertical y comparaciones con períodos diferentes; no forzar burbuja flotante si tapa contenido ni desaparecer selección al soltar si flujo actual necesita conservarla. Usar alternativa accesible al gesto, sin hápticos excesivos, sin trabajo/red durante drag. 365 puntos no equivalen a capacidad medida.
- design-system/atmosphere.ts marca colores M9.3 como PENDING BRAND REVIEW, fuera de packages/brand. No canonizarlos ni extenderlos por esta nota; evaluar sustitución por tokens existentes mediante comparativa acotada, no retirada global automática. Preservar contraste, paleta oficial y regla del 19/11, acento y degradados locales #727. Ruta IDENTIDAD.md en raíz no recuperada; no afirmar que toda identidad fue auditada. 
- app/(tabs)/_layout.tsx monta NativeTabs.BottomAccessory y controla su visibilidad por sesión. Minimizar barra no está acreditado en dispositivo junto al accesorio. Probar solo en rutas elegibles con retorno inmediato y fallback normal; mantener barra/acceso de descanso al estar entrenando hasta comprobar interacción. No convertir pruebas nativas en bloqueo de F0. Contraste tema forzado (M9 9b según informe) requiere reproducir y localizar registro vigente, no asumir cerrado ni duplicar issue.

## Inventario completo (numeración del informe)

| # | Mejora | Clase original | Restricción de Dirección |
|---|---|---|---|
|1|Encabezado editorial común|Sistema|Patrón compartido, piloto y adopción por rutas; no reescritura global.|
|2|Minimizar barra al bajar|Local|Inicio/Nutrición/Progreso, nunca pantalla de sesión; conservar acceso sesión/descanso, prueba nativa antes de activar.|
|3|Pestaña activa legible con tema forzado|Local|Reproducir 9b, contraste por tema/estado, fallback; evitar colores nuevos.|
|4|Accesorio sesión en dos tamaños|Local|Preservar reloj, acciones y guardado, un origen del tiempo, acceso rápido; verificar capacidades/placement.|
|5|Grupos de vidrio|Sistema|GlassContainer condicionado a exportación y runtime; fallback botones separados, 44 pt.|
|6|Jerarquía editorial de tres niveles|Sistema|Tokens existentes, rótulos accesibles y número principal cuando aporta; no forzar un único héroe en informes de múltiples indicadores.|
|7|Números animados|Sistema|Solo cambios significativos confirmados y superficies acotadas; cronómetros sin animar cada segundo por defecto, Reduce Motion, VoiceOver valor final.|
|8|Guardado dentro del botón|Sistema|Reutilizar loading y controlador, ancho estable, no éxito optimista; conservar Undo y avisos funcionales.|
|9|Esqueletos con forma|Sistema|Reutilizar SkeletonBlock; altura estable, un anuncio, brillo opcional solo si medido; sin bloquear secciones listas.|
|10|Error en bloque|Sistema|Reutilizar InlineUnavailable, reintento del recurso real; no inventar independencia de bloques con mismo DTO, ni prometer cola offline inexistente.|
|11|Hojas editoriales|Sistema|AppSheet existente, cierre accesible, tamaños según contenido, teclado y bloqueo de escritura; no imponer dos alturas rígidas ni cambiar UIKit de #713 sin evidencia.|
|12|Formularios en filas|Sistema|TextField/ListRow cuando compatible, etiqueta/valor apilables, preservar campos, unidades y notas; no inventar Momento/Nota en peso si contrato no los trae.|
|13|Ajustes +/- y teclado Listo|Local|Paso definido por unidad/ejercicio, entrada manual y límites; no registrar automáticamente ni asumir incremento fijo, coordinar Entrenamiento 2.0.|
|14|Lectura al deslizar|Sistema|Evolucionar FittedChart y ChartReadout; conservar tap/clear, selección, scroll y VoiceOver, sin consultas ni reconstrucción por punto.|
|15|Kit común gráficos|Sistema|Extraer primitivas compartidas sobre SVG donde equivalentes, sin uniformar semánticas; huecos, cero, períodos y escalas correctos.|
|16|Zoom lista a ficha|Local|Diferir experimento alfa hasta estabilidad/compatibilidad, transición normal como fallback; no romper retorno.|
|17|Serie completada|Local|Feedback solo tras confirmación; descanso y Live Activity no esperan animación; preservar #702/#729 y recuperación, sin cálculo de volumen ficticio.|
|18|Apariencia con vista previa|Local|Componentes reales, tema y hápticos existentes; densidad coherente con Inicio 2.0, Reducir movimiento del sistema prevalece.|
|19|Densidad cómoda/compacta|Sistema|Opt-in cómoda por defecto, espacio visual menor pero hit area >=44 pt sin solapamiento, Dynamic Type prevalece; piloto no cambio global.|
|20|Tokens claro/oscuro y contraste|Sistema|Cerrar valores ya aprobados, reutilizar velo/separador/fallback, tests de pares reales; atmósfera 9c no oficializar automáticamente ni añadir colores.|
|21|Símbolos animados|Local|Verificar expo-symbols bloqueado, fallback estático, no duplicar háptico o feedback, respetar Reduce Motion.|
|22|Vista previa al mantener pulsado|Local|Verificar Link.Preview/Menu en versión bloqueada, acciones accesibles equivalentes visibles, no autoejecutar ni añadir operaciones no existentes.|

## Nueve decisiones aprobadas por el Product Owner — 14/12/2026

| ID | Decisión aprobada |
|---|---|
|D1|A Editorial vivo; B y C fuera del alcance inicial. No forzar oscuro en sesión.|
|D2|Encabezado propio basado en ProgressScroll/ScrollHeaderScreen; unificar patrón, no exigir desactivar todos los nativos. Piloto y adopción por ruta con excepciones.|
|D3|Guardar dentro del botón con estados reales y éxito confirmado; aviso flotante permanece si hay Undo, acción recuperable o no hay botón. No demorar guardado/cierre.|
|D4|Kit propio incremental sobre SVG y primitivas existentes; no dependencia nueva ni reescritura masiva.|
|D5|Minimización opcional en Inicio/Nutrición/Progreso, condicionada a comprobación nativa; nunca durante pantalla de sesión y mantener barra normal con sesión activa hasta acreditar acceso/placement del accesorio.|
|D6|Diferir zoom alfa; no incluir en primera entrega. Reevaluar estabilidad y compatibilidad con encabezado/retorno.|
|D7|Densidad Cómoda (por defecto) y Compacta opcional; una preferencia coherente con Inicio 2.0, adopción piloto, no reducir áreas táctiles ni legibilidad.|
|D8|No oficializar colores adicionales de atmósfera 9c. Proponer sustitución por tokens existentes tras comparativa y aprobación visual, sin retirar automáticamente ni cambiar paleta global.|
|D9|Ícono alternativo fuera de alcance inicial; sin nuevo target, dependencia o cambio de firma por esta idea.|

El propietario aprueba D1–D9 y las correcciones de Dirección como evolución futura. Se ratifican la dirección editorial, la adopción gradual del encabezado, el feedback de guardado sin perder Deshacer, el kit SVG incremental, la densidad opcional y la paleta vigente. La minimización de barra sigue condicionada a validación nativa; el zoom alfa se difiere y el ícono alternativo queda fuera del alcance inicial. La aprobación no certifica compatibilidad de GlassContainer, efectos de símbolos o navegación nativa, ni autoriza cambios globales de tokens, dependencias, activación de experimentos, código o nuevos issues ejecutables. Las tres tandas y el inventario de 22 oportunidades siguen siendo una secuencia candidata, sin prioridad asignada y sin modificar F0–F5. Conciliar dependencias con Inicio 2.0 y Entrenamiento 2.0 al activar el frente.

## Decisión posterior del Product Owner — 17/12/2026

Sesión activa es la excepción a la regla de 401/403 de la adopción de Diseño 2.0. Ante una sesión vencida **no se cierra**: conserva la sesión, las series y los borradores locales y muestra «Comprobar sesión». Todas las demás pantallas siguen la regla: descartan lo cargado y se cierran. Registro en [#811](https://github.com/IS03/Ownlevel/issues/811); implementación previa en [#813](https://github.com/IS03/Ownlevel/pull/813).

## Ocho bocetos y secuencia candidata

P3 B1 navegación/sesión: barra y accesorio dos tamaños, conservar acceso y no prometer soporte. P4 B2 encabezado/jerarquía: composición editorial, período y acciones, nombre completo y retorno. P5 B3 hoja/formulario: estados Guardar/Guardando/Guardado reales, error y datos originales; no añadir campos de muestra. P6 B4 serie: check breve y descanso, valores confirmados y no reintroducir RIR. P7 B5 gráfico: lectura y huecos, reutilizar selección y métodos actuales, no declarar cambio trimestral si solo extremos parciales ni usar mediana de semana abierta. P8 B6 carga/error: estados locales solo si respaldados por recursos, no prometer reintento de escritura offline. P9 B7 Apariencia: muestra de componentes, tema, densidad y movimiento, ícono alternativo excluido. P10 B8 ficha: respetar #728, zoom diferido, imagen/records/técnica sujetos a F4/contratos; no modificar ficha reciente ahora.

Tanda 1 sistema base: #1/#8/#9/#10/#11/#12/#20, y jerarquía #6 vinculada al piloto. Primero inventario de componentes y tokens reales, componentes aditivos, una pantalla piloto por frontera y adopción posterior. Evitar un PR transversal de toda la app.
Tanda 2 datos: #15/#14/#7, reutilizar componentes actuales y medir, no reabrir reportes aprobados por estética.
Tanda 3 detalles: #2/#3/#4/#5/#13/#17/#18/#19/#21/#22 según dependencias, #16 diferido. Resolver densidad con Inicio 2.0, feedback con Entrenamiento 2.0 y ajustes ya existentes. No activar experimentos sin gates, no imponer secuencia a F1–F5.

Nota de numeración (17/12/2026): los PR ejecutados no siguen estas tandas. La «tanda 2» ejecutada (#811, PR #813) fue el resto de la adopción de la tanda 1; la tanda 2 de datos de esta secuencia (#15/#14/#7) no se hizo y figura en [#814](https://github.com/IS03/Ownlevel/issues/814).

Criterios al activar: tipos grandes y ancho real (no solo umbral fontScale 1.3), texto normal >=4.5:1, iconos/controles esenciales >=3:1 contra superficies pertinentes, pruebas de pares y estados, voz y orden de foco, 44 pt, claro/oscuro/tema forzado, Reduce Motion/Transparency, fallback no glass. Animación breve como máximo presupuestado, nunca retrasar guardado; no colorear resultados del usuario como éxito/fracaso. Cero distinto de ausencia, snapshots y fórmulas intactos. Fixtures sintéticos, pruebas focalizadas, typecheck/lint, regresiones de navegación/lecturas y rendimiento medido antes de afirmar mejora. Capturas y QA física diferidas según decisión del PO; experimentos nativos no certificados ni activados hasta validación autorizada. No se midió dispositivo, no se instalaron dependencias, no se ejecutaron pruebas ni código en esta investigación. Codex continúa #723 sin interrupción.
