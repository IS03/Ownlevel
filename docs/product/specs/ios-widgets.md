# OWNLEVEL — F3 · Widgets iOS

## Decisiones vigentes del Product Owner — 14/12/2026

**Alcance vigente 14/12/2026:** solo evolución iOS; Web existente sin cambios de interfaz o funcionalidades, con compatibilidad de contratos y regresiones aplicables. Apple Watch fuera. QA física diferida, no acreditada ni bloqueo general de avance; capacidades nativas no demostradas siguen condicionadas. La aprobación es de planificación/producto, no de código, migraciones, builds, instalación, producción, permisos, pilotos o contratación. Las decisiones anteriores no modificadas conservan vigencia. Esta nota prevalece sobre referencias históricas contradictorias a adopción/paridad Web o decisiones aún pendientes.

- **N1:** Mantener Expo 57 y evaluar Swift propio mediante preflight reproducible. No autoriza SDK upgrade, nuevas dependencias, firma o instalación.
- **N3:** Widgets con personalización dinámica por instancia; diferir lo que no sea viable, no reemplazar silenciosamente por opciones fijas.

F3.0 conserva requisito de configuración por instancia (incluidos IDs dinámicos), privacidad, aislamiento y snapshots; lectura/navegación primero, escrituras fiables sujetas a N2 y gates. No crear nuevos targets ni reemplazar la elección del usuario sin autorización.

Registro íntegro: [20 decisiones confirmadas](../decisions-2026-12-14.md). Los bloques de investigación anteriores son antecedentes; los gates técnicos siguen pendientes.

**Revisión 1 · 2026-12-03 · Diseño de producto aprobado.** Pendiente de autorización de implementación, preflight F3.0 y validación de firma/ejecución. [Roadmap](../../../ROADMAP.md) · [AGENTS.md](../../../AGENTS.md) · [F1 Suplementos](supplements.md) · [F2 Integraciones iOS](ios-integrations.md) · [Diario](../../mobile/ios-daily-release.md).

## 1. Objetivo y decisiones aprobadas

Consultar información personal y realizar acciones útiles desde la pantalla de inicio y bloqueo, con diseño nativo, rápido y reconocible. No replicar toda la app, ni sustituir la Live Activity, ni desarrollar un segundo motor de escritura o de estadísticas. WidgetKit controla presentación y actualización.

| Tema | Decisión del Product Owner |
| --- | --- |
| Catálogo F3 | Calorías, proteína, entrenamiento, suplementos, cuerpo, métricas, acciones rápidas, nutrición completa, Tu día y agua. |
| Formatos | Pequeño, mediano, grande y pantalla bloqueada, según utilidad de cada widget. |
| Interacción | Híbrida: lectura, navegación y registro directo solo cuando sea seguro. |
| Personalización | Por instancia, contenido y orden donde corresponda. |
| Estilo | Fijo por OWNLEVEL; no elegir anillo/barra/numérico como tema libre. |
| Entrenamiento | Actividad semanal, próxima rutina y resumen combinado. |
| Tu día | Selección y orden de contenidos personalizables. |
| Privacidad | Datos sensibles ocultos por defecto en bloqueo, opción explícita de mostrarlos. |
| Primera entrega | Calorías, proteína, nutrición completa, entrenamiento, suplementos, métricas y Tu día. |
| Ampliación F3 | Cuerpo/evolución, agua independiente y acciones rápidas. Agua sí puede estar disponible antes en Métricas y Tu día. |
| Métricas | Individual y conjunto de varias métricas. |
| Nutrición | Destacar siempre lo consumido, no selector consumido/restante. |
| Galería | Sí, en Ajustes → Integraciones → Widgets. |
| Antigüedad | Mostrar cuando el dato esté desactualizado o sea necesario para interpretarlo; no recargar cada vista con timestamp permanente. |

Las decisiones fueron seleccionadas explícitamente en tres rondas de diseño y se autorizó consolidarlas. Matriz exacta de tamaños, límites de filas y módulos, distribución visual, defaults y secuencia interna son propuestas delegadas al PM; no reducir catálogo ni privacidad sin aprobación.

## 2. Catálogo y tamaños

Matriz inicial de utilidad (no exigir todas las combinaciones ni prometer soporte antes de F3.0).

| Widget | Pequeño | Mediano | Grande | Bloqueo |
| --- | --- | --- | --- | --- |
| Calorías | Sí | Sí | — | Sí |
| Proteína | Sí | Sí | — | Sí |
| Entrenamiento | Sí | Sí | Sí | Sí |
| Suplementos | Sí | Sí | Sí | Sí |
| Evolución corporal | Sí | Sí | Sí | Sí |
| Métricas | Sí | Sí | Sí | Sí |
| Acciones rápidas | Sí | Sí | — | Sí |
| Nutrición completa | Sí | Sí | Sí | — |
| Tu día | — | Sí | Sí | — |
| Agua | Sí | Sí | — | Sí |

Bloqueo: familias accesorias circular, rectangular e inline según legibilidad y capacidad real. Formato accesorio no es equivalente a un pequeño de inicio. Priorizar una cifra/indicador/acción y adaptación monocromática. No intentar meter listas de cuatro tomas, gráficos completos o seis métricas en un accesorio. El PM documenta familias efectivamente soportadas y razones de cualquier ajuste. StandBy, iPad extra large, Centro de control, watchOS, Android y Web widgets no son entregables aprobados de F3. No descartar compatibilidad futura. No duplicar diez extensiones ni diez fuentes de datos: compartir componentes y catálogo donde sea viable.

## 3. Contenido y comportamiento por dominio

Todos los bocetos y cifras son ejemplos ficticios, no datos reales ni recomendaciones.

### 3.1 Calorías y proteína

Pequeño: nombre, cantidad consumida principal (kcal o g), objetivo válido y anillo de avance, restante como información secundaria cuando corresponda. Mediano: mismo dato con mayor legibilidad y acceso contextual a registrar comida/abrir Nutrición; añadir datos útiles solo si hay espacio (no repetir grandes cifras). Bloqueo: anillo o cifra compacta, texto/unidad legibles y destino seguro.

```text
Calorías                   (icono)
          (anillo)
           1.650
         / 2.200 kcal
       550 kcal restantes
```

No seleccionar estilo ni sustituir consumo por restante como dato principal. Para objetivos inexistentes, nulos o no válidos, mostrar cifra registrada sin fracción/porcentaje; si no hay evidencia de consumo, mostrar ausencia según contrato, no inventar cero. Si supera objetivo, limitar geometría del anillo a su capacidad y mostrar consumo real/diferencia neutral (no recortar valor ni moralizar). Objetivo, consumo, unidad y fecha proceden de Nutrición canónica, incluso cambio de etapa o meta; no hardcodear metas. Calorías y proteína pueden reutilizar el mismo componente/descriptor sin perder su descubrimiento individual.

### 3.2 Nutrición completa

Pequeño: resumen compacto calorías/proteína, sin saturación. Mediano: anillo de calorías + proteína, carbohidratos y grasas en barras o renglones con cantidades y objetivos si existen. Grande: resumen con más espacio para datos diarios, acceso a registro y destinos, no duplicar lista completa de alimentos ni convertirlo en Progreso. Distinguir macros observados/estimados según contrato; no inventar objetivo para cada macro. Mostrar información confirmada de fecha local y mismo snapshot coherente para todas las cifras; no mezclar metas de un día y consumo de otro. Acción registrar comida abre flujo F2 o ruta autenticada canónica. Tocar resumen abre Nutrición de esa fecha cuando el dato sigue siendo válido, sin registrar por tocar el fondo.

### 3.3 Entrenamiento

Tres modalidades por instancia:
- Actividad semanal: sesiones confirmadas de semana canónica, objetivo solo si configurado, segmentos por día, soportar más de una sesión por fecha sin reducir contador a número de días activos.
- Próxima rutina: nombre y datos mínimos de una rutina elegible si planificación/selección explícita la determina; si no existe, «Elegir rutina». No inferir siguiente sesión por nombre o última ejecutada. Con sesión activa confirmada, mostrar «Continuar rutina».
- Resumen combinado: actividad semanal, última sesión (fecha y métricas disponibles) y próxima rutina o acción contextual. Mediano/grande distribuyen la información con aire; pequeño y bloqueo priorizan una modalidad legible.

```text
Entrenamiento           Esta semana
4 / 5 sesiones          Última sesión
L M X J V S D           PUSH
▰ ▰ ▱ ▰ ▰ ▱ ▱           22 series · 85 min
Próxima: PULL                   Entrenar
```

Semanas conforme al contrato existente, no asumir lunes/días u objetivos por ejemplo. No mostrar futuros como sesiones hechas. Diferenciar semana sin datos y cero sesiones confirmado. No exponer nombre de rutina en bloqueo protegido. No crear una sesión directamente a partir de una vista cacheada: revalidar sesión activa y elegibilidad al abrir. Usar selector/flujo Al empezar y F2; si la sesión terminó entre render y toque, resolver contexto sin iniciar otra silenciosamente. No duplicar cronómetro, descanso, series en tiempo real ni Live Activity (#702).

### 3.4 Suplementos (dependencia F1)

Pequeño: resumen de ocurrencias programadas, tomadas/resueltas con semántica F1 y lista breve si cabe. Mediano: lista por pauta/momento y acción individual. Grande: más filas, agrupadas y legibles, no lista ilimitada; mostrar «Ver N más» si no entran. Bloqueo: contador compacto o acceso protegido, no nombres/dosis por defecto. Configuración por instancia: todos, pendientes, grupo/momento o suplemento específico; usar identificador estable y vigencia, no texto. Una lista filtrada muestra su alcance y denominador correspondiente; no confundir con total global.

```text
Suplementos                 2/4
✓ Creatina                  5 g
✓ Multivitamínico           1 cápsula
○ Omega-3                   1 cápsula
○ Magnesio                  1 cápsula
2 pendientes                Ver más
```

Los estados parcial, Hoy no, restante omitido, no programado, pendiente de confirmación e incierto se diferencian (símbolo/texto). No presentar omisión como consumido; no computar adicionales como tomas previstas; sin elegibles no hay 0/0. Días condicionales indefinidos no son incumplimiento. Respetar pauta vigente, fechas y contexto explícito. Registro directo solo de toma habitual inequívoca, elegible y no confirmada, con ID de ocurrencia, dosis y revisión, sin vínculo nutricional no resuelto. Si dosis parcial, cambio de cantidad, toma adicional, conflicto, duda de fecha/contexto o elección nutricional, abrir hoja F1 precompletada. No automatizar grupos desde widget en esta primera propuesta. No convertir toques repetidos sobre el mismo slot en consumos múltiples. Corrección/deshacer desde registro canónico; no toggle que elimine toma confirmada al tocar por error. Si F1 no está disponible, no publicar widget funcional falso.

### 3.5 Métricas individuales y múltiples

Usar definiciones canónicas de métricas activas, unidad, icono, tipo y objetivo si existe. Incluir pasos, sueño, agua y métricas propias elegibles; no inventar una fuente de datos Apple Salud ni importar pasos automáticamente. Una métrica individual destaca valor diario; objetivo válido → indicador adecuado definido por OWNLEVEL (barra/representación fija según tipo); sin objetivo → número/unidad/fecha. Valores no numéricos o tipos especiales solo si el dominio y superficie pueden representarlos de forma segura; no reducir un texto o escala a porcentaje arbitrario.

Widget «Mis métricas»: mediano o grande con selección y orden independientes; propuesta de hasta cuatro en mediano y seis en grande si legibilidad lo permite, pequeño una métrica, bloqueo una cifra breve. El PM ajusta límite y no promete scroll interno. Los iconos y nombres largos se adaptan, sin perder unidad. Si una métrica se archiva o elimina, indicar no disponible y permitir reconfigurar; no sustituirla automáticamente por otra con nombre igual.

Registro/edición usa contrato F2: agua añade cantidad explícita positiva; pasos y sueño establecen total/duración, no suman; métricas propias respetan tipo, agregación y cero explícito; reemplazos/conflictos se confirman. El widget puede mostrar agua desde primera entrega sin desarrollar aún widget dedicado. Si no hay operación directa fiable, abrir editor correspondiente con parámetros. No implementar nueva semántica de metas ni duplicar estadísticas. Respetar #712 y la distinción ausencia/cero; no asumir issue resuelto.

### 3.6 Tu día

Mediano y grande personalizables, combinando dominios. Candidatos: calorías, proteína, agua, pasos, sueño, suplementos, entrenamiento y métricas propias; peso/medidas cuando contrato esté listo (widget independiente de cuerpo permanece ampliación posterior). Cada celda identifica período/unidad si no es estrictamente diario (entrenamiento semanal, último peso con fecha). No hacer parecer una medición histórica de peso como realizada hoy.

Propuesta: cuatro contenidos en mediano, seis en grande; ordenar por preferencia y elegir de catálogo elegible. No duplicar módulos en una misma instancia, permitir dos instancias con selecciones distintas. Default de ejemplo: calorías, proteína, agua, pasos, suplementos y entrenamiento, ajustado a tamaño/disponibilidad; no mostrar placeholders de módulos no implementados como reales. Si el usuario no eligió ninguno, ofrecer estado informativo y reconfiguración. Diseño editorial con jerarquía, números legibles, iconos simples y pocos divisores; no seis mini tarjetas oscuras. Acceso a sección correspondiente si el tamaño/sistema admite múltiples destinos, fallback a pantalla relevante o Inicio sin escritura. Tu día no sustituye Mis métricas: este último se limita al dominio métricas.

### 3.7 Ampliaciones F3 (no primera entrega)

**Evolución corporal:** elegir peso o medida corporal compatible, período 7/30/90 días como propuesta, último dato fechado, variación y gráfico conforme a Progreso. Pequeño cifra/gráfico simple; mediano/grande contexto adicional y cobertura; bloqueo protegido cifra compacta. Comparar valores compatibles y válidos, preservar ausencias; si faltan puntos, sin tendencia ni variación inventada. No interpolar días ausentes como observados, ni asumir intervalos iguales cuando no lo son. Etiquetar base de variación y unidad, sin verde/rojo moralizante. Abrir Cuerpo o registro de peso canónico.

**Agua independiente:** consumo diario, meta si existe, indicador y botón «+ N ml» configurable por instancia. No asumir que 250 ml es preferencia de usuario; usar configuración explícita y unidad compatible. Registro aditivo mediante F2 con idempotencia, si no, editor precompletado. No reemplazar total por cantidad añadida. Bloqueo protegido sin escritura si auth no verificable.

**Acciones rápidas:** elegir accesos elegibles del catálogo F2, ordenables y contextuales; hasta cuatro en pequeño como propuesta de legibilidad, mediano puede ofrecer más si se demuestra utilidad. Bloqueo una acción clara. No crear acciones no aprobadas en F2, ni publicar suplementos antes de F1. Parámetros, confirmación, auth, sesión y origen reutilizan contrato F2; no exponer datos de entidad privada en nombres de botones. Fallback seguro al abrir app.

## 4. Configuración por instancia y galería

Utilizar edición/configuración nativa de WidgetKit/App Intents o API compatible demostrada. La misma familia puede tener instancias con parámetros distintos; no guardar un «widget seleccionado» global que sobrescriba a todos. Parámetros tipados, versión, identificadores estables y disponibilidad por cuenta/variante. No persistir información privada innecesaria en configuración del sistema. Si cambia cuenta, un ID anterior no puede resolver un dato ajeno; tratarlo como no disponible y pedir reconfigurar en contexto autenticado. Si no se puede garantizar resolución privada de entidades, usar selección dentro de la app o fallback seguro con decisión explícita del PO si afecta personalización aprobada. Validar que no dependa de un único snapshot con una selección global.

Estilos fijos: no selector de anillo/barra/número ni tema arbitrario; consumo nutricional siempre principal. Configurable es qué dato, modalidad, período (donde aporta), selección y orden, grupo o cantidad de agua explícita; privacidad como preferencia explícita segura. No exponer opciones irrelevantes según familia. El sistema puede limitar edición/orden dinámico: demostrar experiencia real; no fingir controles del sistema dentro de app.

**Ajustes → Integraciones → Widgets** (continuación F2):
```text
Integraciones ‹
Widgets
Tu información, directamente en el iPhone.
[Vista previa Nutrición]  [Vista previa Entrenamiento]
[Ver otros diseños]
Cómo agregar un widget                     ›
Personalización                            ›
Privacidad                                 ›
Actualización de información               ›
```
Galería informativa por familia/tamaño, previews de claro/oscuro/tintado cuando útil, ejemplos ficticios identificados, guía de instalación/edición nativa y explicación de límites de actualización y privacidad. Mostrar disponibilidad real (F1/F2 y build), no simular instalación ni estado de widgets colocados si iOS no lo expone. No inventar URL privada de Ajustes ni intentar instalar/configurar instancias sin consentimiento. Previews no leen/escriben datos reales por defecto. Mantener identidad y accesibilidad de Ajustes; no nueva tab principal. No construir un editor drag-and-drop que duplique la galería del sistema.

## 5. Interacción híbrida, confirmaciones y recuperación

Reutilizar el catálogo/contrato de [F2](ios-integrations.md), no duplicar lógica Swift/JS/API. Navegación segura primero; escritura solo con prueba de ejecución fuera de app, sesión, auth, idempotencia, respuesta confirmada. Una interacción visual optimista de WidgetKit/Expo no acredita persistencia en Supabase. El listener de una app activa no es evidencia de escritura con app terminada.

| Acción | Comportamiento |
| --- | --- |
| Nutrición/calorías/proteína | Abrir registro de comida o Nutrición con contexto, no consumir por tocar tarjeta. |
| Entrenamiento | Abrir selector, rutina específica o sesión vigente según F2; revalidar. |
| Suplementos | Registro directo de slot habitual elegible solo si F1/F2 seguros; demás casos hoja. |
| Métricas | Abrir editor o acción inequívoca compatible con tipo y confirmación. |
| Tu día | Navegar al dominio de la celda o destino seguro; sin escritura implícita. |
| Agua independiente | Incremento explícito configurado y confirmado, o editor. |
| Cuerpo | Abrir evolución o registro de peso. |
| Acciones rápidas | Acciones elegibles F2, con sus garantías. |

Estados: disponible, guardando/confirmando si representable, confirmado, error/no confirmado, incierto/revisar. No marcar check ni sumar valor real sin recibo. Si no hay forma de reflejar estados fiables en el widget, no ofrecer escritura directa. Si una escritura se confirma pero snapshot no se refresca inmediatamente, reconciliar por recibo; no repetirla al tocar el dato obsoleto. Suplemento: doble toque/reentrega no crea segundo consumo del mismo slot. Agua: dos invocaciones deliberadas pueden ser dos incrementos, reentrega de un intento incierto no; no deduplicar indiscriminadamente por cantidad o tiempo. El PM demuestra identidad de intento durable y validación de revisión/fecha, protege contra replays y concurrencia con Mobile/Web. Sin esas garantías, fallback. No prometer feedback inmediato, spinner continuo o animación de app dentro de widget.

Un widget puede renderizar contenido de una fecha anterior: no registrar en fecha del snapshot ni cambiar silenciosamente a hoy. Si fecha/contexto o configuración de slot quedaron obsoletos, abrir formulario y resolver intención; nunca crear hecho retrospectivo accidental. Las acciones de registro rápido se ejecutan sobre fecha válida explícita/canónica y no por tick de timeline. Cancelar o abrir pantalla no cuenta como registro. Reemplazos y conflictos necesitan confirmación; si iOS no puede solicitarla, abrir app autenticada. No autorizar acciones nuevas por una configuración vieja o parámetros manipulados. Origen «Widget iOS» solo si verificable, reutilizar metadata F2 y actividad original sin segundo historial.

## 6. Datos, snapshots, actualización y ausencia

Supabase/contratos canónicos son fuente de verdad. Proyección mínima de lectura para widgets, no una segunda base de dominio. Baseline en memoria o almacenamiento compartido solo si seguro y compatible con firma real; no copiar toda la base local, credenciales, historiales de salud ni datos de otros usuarios. Modelo conceptual de snapshot versionado: variante/namespace de cuenta no identificable externamente, fecha efectiva/zona, período, instante de obtención, estado/versión, datos mínimos confirmados y contexto de disponibilidad. No fijar schema antes de preflight. Configuración de instancia se resuelve sobre snapshot/lectura segura, no duplicar un payload por cada instancia sin justificación. Escritura y publicación atómicas/coherentes, evitar lecturas parciales y respuestas tardías de cuenta anterior.

| Estado | Presentación |
| --- | --- |
| Confirmado y vigente | Datos y período legibles; no timestamp redundante. |
| Desactualizado pero interpretable | Último dato confirmado, fecha/antigüedad contextual («Actualizado hace…» / fecha); no presentarlo como tiempo real. |
| Día anterior tras medianoche | Neutralizar «Hoy» y acciones asociadas; fecha anterior explícita o estado «Abrí OWNLEVEL para actualizar». |
| Sin registro | Ausencia explícita; cero únicamente si contrato confirma cero. |
| Sin objetivo | Valor confirmado sin ratio ni porcentaje inventado. |
| Offline / error | Último dato confirmado solo si seguro y etiquetado, o no disponible. No mostrar error como cero. |
| Sin sesión / cuenta cambiada | Contenido personal invalidado; estado genérico y ruta autenticada. |
| Bloqueado / protegido | Vista genérica redactada según §7, sin datos sensibles. |
| Configuración obsoleta | Reconfigurar o abrir app; no resolver entidad homónima de otra cuenta. |

Eventos de actualización: confirmación de mutaciones relevantes de Nutrición, Entrenar, F1, Cuerpo y Métricas; cambios de meta, pauta, contexto, configuración y cuenta; foreground/sincronización confirmada y transición de fecha. Solicitar reload de familias afectadas mediante mecanismo soportado, consolidando ráfagas. iOS controla timelines y presupuesto; no garantizar refresh inmediato, intervalo fijo ni polling. Programar transición de día/semana con timeline y estado seguro si no se obtienen nuevos datos; si iOS demora la entrega, mostrar fecha efectiva inequívoca. No generar datos de mañana a partir de hoy. Fecha local canónica y cambio de zona; no agrupar por UTC ni asumir que sueño pertenece a fecha de escritura si contrato define otra.

Cuando app cerrada, cambios desde Web u otro dispositivo podrían no aparecer hasta siguiente actualización válida; documentar latencia y limitación, no prometer sincronización en vivo. Antigüedad contextual depende de dominio: diario requiere fecha vigente, histórico exige fecha de medición y cobertura, sesión activa exige frescura suficiente para no inducir acción incorrecta. PM define umbrales razonables, no uno arbitrario para todo. No descargar catálogos/historiales masivos en cada provider. Medir tamaño de snapshot, memoria/CPU/red, número de recargas y arranque; no bloquear Inicio/Nutrición/Progreso esperando generación de widgets. Reusar lectura canónica y evitar consultas por instancia o fila.

## 7. Privacidad y seguridad

Default en pantalla bloqueada: ocultar datos sensibles (valores, metas, nombres de rutinas/suplementos/métricas, estados privados, gráficos y texto derivado), permitir opción explícita de mostrar bajo controles del sistema y preferencias reales. No confundir redacción visual con cifrado ni considerar desbloqueo equivalente a sesión válida. Widget visible en Inicio también puede ser visto por terceros; minimizar datos y respetar protección de iOS y opciones aprobadas. Definir alcance de preferencia por instancia o cuenta durante preflight; por instancia si el sistema lo soporta de forma segura, sin bajar default. No forzar exposición de datos por un parámetro manipulable. Explicar que habilitar datos visibles en bloqueo puede permitir verlos a terceros. Si no se garantiza redacción efectiva, publicar formato genérico protegido o no publicar familia sensible.

No incluir datos personales en placeholders, galería del sistema, snapshots públicos, logs, URLs, identificadores legibles o cachés de entidades sin protección. Probar estados de bloqueo, Always-On si aplicable, tintado, previews, selección de parámetros y logout. Borrar/inutilizar snapshot/índice/configuración privada y solicitar reload al cerrar sesión o cambiar cuenta; no afirmar que iOS elimina inmediatamente una captura cacheada si no puede demostrarse. Si el sistema retiene datos de cuenta anterior de forma insegura, impedir exposición con alternativa neutra antes de liberar esa familia. No compartir cuenta/entitlements entre Diario y Dev.

Escrituras requieren misma política auth F2, autorización válida, propiedad y sesión de OWNLEVEL. No registrar desde bloqueo solo porque el contenido es visible. No copiar tokens a App Group, archivo de snapshot, UserDefaults compartidas, parámetros de intent, logs o deep links. No service_role, acceso directo a tablas de producto ni bypass de RLS/Mobile API v1. Si extensión no puede acceder a sesión de modo seguro, usar navegación autenticada y no duplicar gestor de auth. Validar deep links y origen como entrada no confiable (allowlist, IDs, fecha, variante, params). No reusar intent de otra cuenta. Borrado de cuenta y exportación respetan contratos; snapshots y metadata derivada se invalidan. No usar datos reales en pruebas sin autorización.

## 8. Identidad, accesibilidad y renderizado

Referencia [identidad](../../brand/ownlevel-marca/IDENTIDAD.md), tokens canónicos y componentes de la app. Bocetos de conversación son conceptuales: no copiar hex ni medidas exactas. Modo claro cálido y ligero, sin arena/champagne intensos como bloques dominantes ni fondos oscuros en claro, sin blanco plano contrario a la marca. Preferir jerarquía editorial, números legibles/tabulares, iconos simples y separación selectiva. Champagne para progreso/acción, contraste de texto conforme a tokens, SF Pro y SF Symbols cuando compatibles. No moralizar con color. Estilos fijos: anillos para calorías/proteína con meta, barras/valores para métricas, segmentos semanales para entrenamiento, listas de tomas para suplementos, gráficos para evolución. Adaptar modo tintado/monocromático, claro/oscuro y renderizado de iOS sin depender exclusivamente del champagne para comunicar estado.

Liquid Glass en controles nativos de Ajustes y galería cuando corresponde, no intentar simular vidrio en todo el widget ni imponerlo al fondo manejado por WidgetKit. Respetar márgenes, forma del contenedor, legibilidad sobre fondos variables y API real. Sin franjas sólidas, cards anidadas ni viñetas decorativas. Animaciones discretas y hápticos solo donde plataforma permite y el estado confirmado lo justifica; no prometer animación continua de anillo ni reloj en widget. Reduce Motion, VoiceOver, Dynamic Type/tamaños accesibles dentro de límites del sistema, textos truncados con alternativa, unidades e indicadores no solo por color. Probar español argentino y nombres largos, datos extremos, cero/ausencia, meta superada, familias compactas y textos en bloqueo. Usar fechas/decimales locales; no suprimir unidades por ganar espacio. Las superficies nativas pueden limitar controles, destinos e interacción; fallback claro.

## 9. F3.0 — Preflight técnico obligatorio

Baseline de lectura previa en main `11d2da369b53552dce5cce03e1950dcf841b6f8c`: Expo ~57.0.24, RN 0.86.3, expo-widgets ~57.0.28. Configuración de extensión Live Activity por variante, App Group `group.${bundleIdentifier}`, push deshabilitado, `widgets: []` y mod que elimina aps-environment no firmable por Personal Team. Esto es evidencia de configuración, no prueba de nueva familia WidgetKit instalada. Revalidar main, configuración, firma y estado local al activar F3.0; no suponer que F2 está integrado ni que SDK cambia. Referencias a comprobar: [Expo Widgets](https://docs.expo.dev/versions/latest/sdk/widgets/), [Apple WidgetKit](https://developer.apple.com/documentation/widgetkit), [App Intents](https://developer.apple.com/documentation/appintents), [Diario](../../mobile/ios-daily-release.md). Las menciones de soporte SDK 57 en conversación son antecedentes de diseño, no comprobación física; consultar versión exacta y documentación vigente al ejecutar.

1. Inspeccionar plugin, generación de extensión, JS runtime de widget vs app, targets y bundle IDs de Dev/Diario. Determinar posibilidad de reutilizar extensión sin romper Live Activity, sin editar únicamente archivos generados ni crear otra extensión por tipo.
2. Matriz por familia/ubicación: tamaños, configuración por instancia (incluyendo orden/entidades), modos de renderizado, privacidad/redacción, destinations, timelines y botones. Diferenciar API documentada, simulador, build firmada e iPhone real.
3. Spike mínimo autorizado con datos ficticios: widget de calorías solo lectura, dos instancias independientes, transición de día, invalidación y clear/logout en entorno aislado. Probar instalación sobre Diario sin desinstalar, únicamente con autorización de build/firma. Verificar Personal Team, App Groups y perfiles reproducibles en variantes; no cambiar certificados, bundle ID ni entitlements sin aprobación.
4. Probar actualización/snapshot con app activa, suspendida, cerrada, sin conexión y cuenta cambiada; verificar protección real y posible retención de caches del sistema. No usar producción ni datos reales.
5. Si F2 ofrece operación nativa fiable, spike separado de escritura inocua con fixture (agua o acción elegible), auth, recibos, reentrega, doble toque, pérdida de respuesta y refresh; no confundir modificación del estado visual ni listener de JS activo con persistencia. No inventar token compartido. Si no es viable, abrir editor; mantener alcance de lectura y declarar registro directo bloqueado hasta solución autorizada.
6. Documentar matriz, decisiones de arquitectura (snapshot vs lectura mínima, API, privacidad, coste, recursos, firma), evidencias y fallback. No subir SDK global, contratar Apple Developer ni añadir servicios pagos/push/polling por inercia. Escalar cambios materiales. No romper Live Activity, auth, variantes, Web/Android ni app instalada.

F3 puede reutilizar infraestructura de F2.0 y F1 sin asumir sus resultados. PM elige soluciones acotadas y reproducibles, compatibilidad EXPAND → ADOPT → OBSERVE → CONTRACT si se requiere backend/metadata. No ampliar permisos ni activar producción sin autorización correspondiente.

## 10. Secuencia de implementación

Primera entrega seleccionada son siete tipos, no necesariamente siete PR ni siete targets ni una única entrega monolítica. Secuencia orientativa:

| Incremento | Entregable |
| --- | --- |
| F3.0 | Preflight, spike de lectura, firma, privacidad, snapshots y matriz de soporte. |
| F3.1 | Calorías, proteína, nutrición completa; estilos fijos y estado/objetivos. |
| F3.2 | Entrenamiento, tres modalidades, acciones seguras y no duplicar Live Activity. |
| F3.3 | Métricas individuales y múltiples, incluidos agua/pasos/sueño elegibles. |
| F3.4 | Suplementos, dependencia F1; interacción directa solo con capacidad F2/F1 verificada. |
| F3.5 | Tu día configurable y galería en Integraciones; validación integral de primera entrega. |
| F3.6 | Evolución corporal, agua independiente y acciones rápidas; ampliación del catálogo. |

Galería y componentes transversales pueden desarrollarse antes si conviene. El PM puede agrupar incrementos, ordenar por dependencias y entregar slices verificables sin reducir alcance; no bloquear lectura por falta de escritura background si fallback seguro. Un solo frente de implementación, modelo principal apropiado para arquitectura/seguridad y subagentes más eficientes para inspección/componentes/tests independientes, revisar sus resultados y evitar duplicaciones. No crear issue ni iniciar F3 por leer este MD; crear issues enlazados cuando PO autorice. No anticipar F4/F5 ni introducir motor de hábitos/automatizaciones paralelo.

## 11. Criterios de aceptación y pruebas

- [ ] F3.0 documenta firma Personal Team Dev/Diario, matriz por familia/acción y limitaciones comprobadas; diferencia build/export/simulador/iPhone. No romper Live Activity.
- [ ] Siete widgets de primera entrega con tamaños útiles y estilo fijo, tres restantes identificados como ampliación; no mostrar feature falsa si dependencia ausente.
- [ ] Dos instancias de misma familia conservan distinta configuración; orden y selección por instancia; IDs estables, entidad archivada/cuenta cambiada no exponen datos ni sustituyen entidad arbitrariamente.
- [ ] Nutrición destaca consumido, objetivo válido/restante secundario, meta ausente/superada, día/etapa coherentes, no 0 inventado. Widget completo reutiliza mismos datos.
- [ ] Entrenamiento tres modalidades, semana/sesiones y días correctos, múltiples sesiones día, objetivo ausente, próxima rutina explícita, sesión activa/finalizada/desconocida; no duplicación de inicio ni Live Activity.
- [ ] Suplementos respeta F1: parcial, omitido, pendiente, adicional, vigencia/contexto, filtro y denominador, doble toque, vínculo nutricional, dato obsoleto; no sumar macros ni duplicar consumo.
- [ ] Métricas individual/múltiple, tipos/unidades/metas, agua disponible si dominio lo permite, cero explícito y desconocido; sumar vs establecer/reemplazar respeta F2 y confirmación.
- [ ] Tu día personalizable con período/unidad por módulo, límites legibles y navegación; no presentar peso viejo como dato de hoy.
- [ ] Interacciones directas confirmadas en entorno de prueba, sin sesión/token vencido/locked/timeout/red/response lost/replay/concurrencia, recibo y recuperación; fallback autenticado si no viable; apertura no cuenta como escritura.
- [ ] Snapshots coherentes, invalidación/logout/cambio de cuenta/variante, medianoche/zona, cambio de meta, app cerrada, datos obsoletos etiquetados y sin refresh ficticio. Sin datos previos expuestos en previews, bloqueo protegido o sistema cuando la garantía no existe.
- [ ] Galería en Ajustes, ejemplos etiquetados, instrucciones reales, privacidad y actualización explicadas, no instalación automática.
- [ ] Claro/oscuro/tintado/monocromático, lectura compacta, textos largos, Dynamic Type/VoiceOver/Reduce Motion, unidades y símbolos, sin fondos pesados/juicios ni UI falsa.
- [ ] Medir memoria/CPU, red/payloads, reload coalescing, startup y no polling; pruebas de dominio, lectura/snapshots, rutas/auth, config, integración nativa y regresión Web/Mobile aplicable.
- [ ] Ampliación F3.6: cuerpo con fechas/cobertura/unidades compatibles y sin tendencia inventada; agua independiente aditiva/configurada y acciones rápidas F2 elegibles, con mismas garantías.

Fixtures mínimos: dos instancias con selecciones distintas, datos de ayer, meta inexistente/superada, cero explícito, dos sesiones en día, próxima rutina no determinable, toma parcial/omitida y slot de ayer, toque duplicado, incremento deliberado repetido vs reentrega, cuenta A → B, bloqueo con privacidad default, dato histórico de peso ausente, nombre largo, sin conexión y respuesta de escritura perdida.

Evidencia en issues/spec: SHA, PR, pruebas realizadas y matriz de soporte, fases realmente completadas y limitaciones. Separar implementación, merge, deploy, build, firma, instalación y QA física; no declarar widgets funcionando en iPhone sin evidencia. QA física pendiente no es gate genérico de cierre de código acreditado, pero necesaria para afirmar soporte real de superficie/firma cuando no pueda comprobarse de otra manera.

## 12. Registro y pendientes técnicos

03/12/2026 — PO eligió catálogo completo, formatos small/medium/large/lock, híbrido, configuración por instancia; después estilo fixed, entrenamiento all, dashboard custom, privacidad protected y primera entrega calories/protein/nutrition/training/supplements/metrics/dashboard; finalmente métricas both, valores consumed, galería yes, actualización context y autorización de documentación.

Propuestas delegadas: matriz específica de tamaños, límites de cuatro/seis módulos, defaults, estilo exacto por familia, alcance técnico de preferencia de privacidad, formato de snapshots, umbrales de frescura y secuencia de incrementos. Resolver con evidencia F3.0 y componentes reales; escalar cambios materiales, especialmente pérdida de personalización, exposición de datos, escritura insegura o coste. No autoriza ejecución ni certifica soporte de SDK/firma. F4 Biblioteca de ejercicios 2.0 es siguiente conversación de producto; mantener F0 y trabajo actual coordinados.

## 13. Investigación anticipada Duet — 13/12/2026 (insumos F3.0)

**Estado: investigación documental, no widgets nuevos ni soporte físico acreditado.** El informe leyó documentación/configuración y archivos del paquete, no toda la implementación OWNLEVEL. Xcode 27.2 ya se validó para el baseline nativo (#732), no para estos widgets.

- Candidato: reutilizar `.live` y App Group aislado por variante, agregando widgets al target existente si el plugin y la firma lo permiten. No crear otro App ID por defecto. Verificar que Live Activity, entitlements, perfiles y renovación no regresen.
- Según el informe, runtime de expo-widgets 57 usa snapshots/timelines provistos por app, sin red/async en layout; sus interacciones locales pueden cambiar props, no acreditan persistencia en servidor. No mostrar una toma/métrica como guardada solo por cambio visual. Primer incremento candidato: lectura y navegación autenticada; escrituras fiables quedan sujetas a F2/F1 y pruebas reales, con fallback seguro.
- Configuración por instancia: el generador revisado usa enums estáticos y tipos simples. El selector dinámico de métricas/suplementos del producto sigue siendo requisito, no reemplazarlo silenciosamente por slots fijos. Investigar EntityQuery/WidgetConfigurationIntent Swift y catálogo mínimo por cuenta en App Group, con limpieza y IDs estables; elevar limitación si no viable. No agregar código nativo solo generado que se pierda al regenerar.
- Snapshots mínimos no sensibles, protegidos por defecto, con fecha efectiva, antigüedad y ausencia/error explícitos. App Group/UserDefaults no es depósito de credenciales; prohibido guardar tokens. Confirmar si la capa SwiftUI/Expo soporta redacción nativa y qué superficies pueden exponer datos; si no se garantiza privacidad, no incluir datos personales en bloqueo. Invalidar al cerrar sesión, cambiar cuenta/variante; nunca usar snapshot viejo como dato confirmado.
- WidgetKit controla refresh; actualizar snapshot/timeline desde app y solicitar reload de forma coordinada, no polling ni promesas de tiempo real. Si hace falta resumen mínimo, reutilizar primero contratos/lecturas existentes y justificar cualquier endpoint nuevo. Suplementos requiere F1 y su mutación idempotente.
- F3.0: probar un widget de lectura y dos instancias con configuración independiente, redacción en bloqueo, refresh/antigüedad, logout, aislamiento, firma de extensión y supervivencia a renovación; medir y preservar Live Activity. Coordinar un solo spike con F2.0. No compilar/instalar sin encargo y autorización adecuados.

Referencias: [Expo Widgets SDK 57](https://docs.expo.dev/versions/v57.0.0/sdk/widgets/), [Apple WidgetKit](https://developer.apple.com/documentation/widgetkit), [F2](ios-integrations.md#13-investigación-anticipada-duet--13122026-insumos-f20), paquete exacto expo-widgets (WidgetsStorage.swift, AppIntent.swift y generador de fuentes). Revalidar implementación y capacidades.
