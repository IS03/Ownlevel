# OWNLEVEL — F1 · Suplementos

## Decisiones vigentes del Product Owner — 14/12/2026

**Alcance vigente 14/12/2026:** solo evolución iOS; Web existente sin cambios de interfaz o funcionalidades, con compatibilidad de contratos y regresiones aplicables. Apple Watch fuera. QA física diferida, no acreditada ni bloqueo general de avance; capacidades nativas no demostradas siguen condicionadas. La aprobación es de planificación/producto, no de código, migraciones, builds, instalación, producción, permisos, pilotos o contratación. Las decisiones anteriores no modificadas conservan vigencia. Esta nota prevalece sobre referencias históricas contradictorias a adopción/paridad Web o decisiones aún pendientes.

- **S1:** Suplementos aparece en Inicio al crear el primer suplemento; apartado accesible desde Nutrición para configurarlo.
- **S2:** Contexto confirmado de entrenamiento/descanso y selector manual cuando falte; ausencia de sesión no equivale a descanso.
- **S3:** Archivar por defecto; permitir eliminación definitiva segura, separada y confirmada. Preservar comidas independientes y datos ajenos, validar vínculos e historial. Si no se puede garantizar, detener eliminación definitiva y presentar limitación.

S1–S3 confirman explícitamente las tres elecciones que §1 daba por aceptadas de forma general. F1.2 adopción iOS, no nueva UI Web. F1.0 conserva decisiones técnicas de precisión, slots, grupos, contexto y atomicidad nutricional; no habilitar eliminación definitiva si no se puede proteger historial y vínculos. No ejecutar borrados reales.

Registro íntegro: [20 decisiones confirmadas](../decisions-2026-12-14.md). Los bloques de investigación anteriores son antecedentes; los gates técnicos siguen pendientes.

## Actualización Mobile del PO — 25/12/2026

Esta decisión reemplaza el diseño de formulario largo y la postergación general de recordatorios de §2.4, §10 y los cortes históricos de §14. Solo cambia Mobile; contratos, datos guardados y CAS siguen vigentes. Implementación integrada en main el 26/12, con QA física pendiente en [#805](https://github.com/IS03/Ownlevel/issues/805): [píldora del día #974](https://github.com/IS03/Ownlevel/pull/974), [formulario #976](https://github.com/IS03/Ownlevel/pull/976) y [avisos locales #978](https://github.com/IS03/Ownlevel/pull/978).

- Nutrición conserva la tarjeta Suplementos y suma en el encabezado una píldora Liquid Glass a la izquierda del calendario: tomas registradas/programadas para la fecha elegida; sin activos, solo ícono. Ambas abren la misma hoja del día y reutilizan su lectura.
- Crear y editar presentan filas cortas: nombre con ícono seleccionable en hoja pequeña; Empieza (Hoy, Mañana u Otra fecha con selector nativo iOS); frecuencia y unidad en menús nativos; por toma, momento en menú, cantidad con stepper y escritura directa, hora opcional con selector nativo. Días específicos usa selector compacto; equivalencia y alimento vinculado quedan bajo Más opciones. Guardar permanece visible sobre la barra flotante; el vacío de Mis suplementos ofrece la acción de crear sin datos de ejemplo. Se conservan la fecha absoluta, el día observado y el aviso al cambiar de base de §14.19, además del mismo controlador, validaciones y CAS. Nombre/ícono y pauta continúan como operaciones separadas porque el contrato existente las separa.
- Avisarme es local por suplemento, apagado por defecto. El interruptor general Suplementos aparece en Avisos. Solo se programan tomas con hora de la pauta vigente dentro del horizonte del motor; entrenamiento/descanso requiere día confirmado. Registrar u omitir cancela la toma; editar, archivar, cambiar pauta o cerrar sesión replanifica o cancela. El permiso se pide al primer encendido. El texto lleva nombre y momento, sin dosis, y el toque abre el registro del día. Se respeta la pausa general de Avisos y el control de Focus del sistema; la app no tiene todavía un ajuste propio de horas silenciosas. Stock y reposición siguen fuera de alcance.

**Revisión 1 · 2026-12-03 · Especificación de producto aprobada en conversación.**
Estado: diseñada y documentada, pendiente de autorización de implementación y preflight técnico. No es un contrato SQL definitivo. [Roadmap](../../../ROADMAP.md) · [AGENTS.md](../../../AGENTS.md) · [Notion — idea original](https://app.notion.com/p/3fca0fc666a4815b8a9adae107ff9028).

## 1. Propósito y alcance

Registrar los suplementos personales con la mínima fricción, administrar pautas y conservar un historial fiable, consultable desde Nutrición y Progreso. No es una herramienta de prescripción, tratamiento ni recomendaciones de dosis. Todas las cantidades y nombres de los ejemplos de este documento son ficticios e ilustrativos.

Mobile/iOS es el único frente de evolución; Web conserva sus capacidades y contratos existentes sin nueva adopción. No agregar una pestaña principal. No convertir el módulo en una segunda biblioteca de alimentos ni en un contador de hábitos genérico.

### Decisiones de producto

| Tema | Decisión |
| --- | --- |
| Ubicación | Inicio + apartado completo dentro de Nutrición; acceso rápido para registrar, menú separado para configurar. |
| Inicio | B: resumen compacto y hoja nativa de registro rápido. |
| Frecuencias | Diaria, días específicos, entrenamiento, descanso y ocasional. No intervalos personalizados en F1. |
| Registro | Instantáneo por toma, Deshacer, múltiples tomas, dosis parciales/diferentes, Hoy no, grupos y retrospectivo. |
| Unidades | Estándar y personalizadas, decimales, equivalencias opcionales configuradas por el usuario. |
| Pauta | Fecha efectiva configurable, historial conservado. |
| Nutrición | Vinculación opcional a un alimento; no sumar macros automáticamente ni duplicar comidas existentes. |
| Entrenar | Accesos en Al empezar / resumen final en etapa posterior. Contexto de entrenamiento sí disponible en F1. |
| Descanso | Explícito o planificado; ausencia de rutina registrada no equivale a descanso. |
| Progreso | Historial individual y dominio en Explorar, filtros/periodos y comparación A/B. |
| Apariencia | Coherente con OWNLEVEL y sus hábitos/patrones existentes; sin exceso de tarjetas, viñetas, bordes o fondos oscuros en modo claro. Liquid Glass en controles, animaciones suaves. |
| Activación | Apartado accesible en Nutrición sin configuraciones; resumen de Inicio al crear el primer suplemento. |
| Contexto | Información confirmada de Entrenar + selector manual cuando haga falta. |
| Administración | Archivo por defecto, restauración y eliminación definitiva separada y confirmada. |

Las primeras decisiones fueron seleccionadas explícitamente por el Product Owner en los pasos de diseño. Las tres últimas (activación, selector manual, eliminación), inicialmente aceptadas de forma general el 03/12, quedaron ratificadas individualmente el 14/12/2026 (S1–S3). El PM debe verificar alcance y consecuencias de eliminación definitiva. No ejecutar ninguna eliminación de datos reales como parte de pruebas.

## 2. Navegación y flujos

### 2.1 Inicio — formato B

Un único bloque compacto opcional en Inicio, respetando el editor/orden de módulos existente. No desplegar una fila por suplemento en Home. Mostrar resumen de tomas programadas del día, un pequeño anillo champagne, pendientes y acceso a «Registrar suplemento(s)». La acción abre una hoja de registro rápido; el chevron puede abrir la sección completa en Nutrición, si la navegación existente lo permite sin duplicar destinos.

Boceto conceptual (no medidas fijas):

```text
Suplementos                             ›
[anillo 2/4]   2 de 4 tomas registradas
               2 pendientes
Registrar suplementos                  +
```

El contador es por tomas, no por cantidad de suplementos. Diferenciar tomas resueltas de consumidas: no marcar «tomada» una omisión explícita ni una parcial. Si hay parciales u omitidas, mostrar el desglose relevante y no usar total menos tomadas como único cálculo de pendientes. No introducir un 0/0 ni un porcentaje ficticio en ausencia de pauta; por ejemplo «Sin tomas programadas · Registrar». Si se archiva la última definición activa, el resumen desaparece cuando no haya registros/contexto relevante del día, preservando el historial en Nutrición. El PM puede precisar el criterio de visibilidad con el modelo de Inicio.

### 2.2 Nutrición — apartado del día

> Vigente desde el 24/12/2026 (#893): es una tarjeta con la superficie de «Tu día». Dice «2 de 4 tomados · falta X», marca cada toma pendiente con un toque y abre la hoja del día y la administración. Sin suplementos, la misma tarjeta lleva a agregarlos.

Insertar un apartado reconocible dentro de la pantalla de Nutrición, junto al contenido diario existente, sin duplicar el hero de macros ni inventar una nueva barra principal. Mantener la fecha elegida por Nutrición y los flujos de regreso. Mostrar resumen, tomas del día, control de registro rápido y acceso «Ver suplementos» o equivalente. Menú de administración separado mediante ellipsis/LinkRow según patrones de la app. El primer acceso sin definiciones ofrece una acción clara para crear el primer suplemento, sin datos de ejemplo que parezcan reales.

La pantalla completa muestra tomas agrupadas por momentos y contexto, historial individual, tomas ocasionales/adicionales, selector de fecha y acceso de administración. No mostrar el menú de edición completo en el día cotidiano. Reusar selector de fecha, hojas y navegación nativa existentes. Un cambio de fecha nunca debe trasladar un borrador/operación pendiente al día nuevo.

### 2.3 Hoja rápida — flujo principal de registro

```text
                 ───
  (Cerrar)      Hoy       (Calendario)
Suplementos
2 / 5 tomas registradas            (anillo)

Mañana                        [Registrar grupo si aplica]
  Multivitamínico    1 cápsula       ✓ / menú
Flexible
  Creatina           5 g              ✓ / menú
Almuerzo
  Omega-3            1 cápsula        ○ / menú
Noche                        [Registrar pendientes]
  Omega-3            1 cápsula        ○ / menú
  Magnesio           1 cápsula        ○ / menú

+ Registrar otra toma
```

Fila editorial ligera: icono simple sin pastilla oscura, nombre y dosis, estado/acción. Separación por espacio o línea fina selectiva, no una tarjeta oscura por toma ni listas con viñetas decorativas. La acción accesible de registro es clara y no depende solo de color. Menú contextual/acción accesible para editar dosis/hora, completar restante, Hoy no, deshacer o corregir; no hacer que un toque casual sobre una toma confirmada borre el historial. Haptics y animación de confirmación según los patrones existentes, después de estado confirmado (o mostrar pendiente inequívoco mientras se confirma). No exigir Guardar global para cada toma. La acción de grupo permite ahorrar toques; ver §5.

### 2.4 Administración — Mis suplementos

Lista editorial, búsqueda si escala y lo justifica el PM, activos ordenados por preferencia, accesos a archivados e historial. Crear, editar, duplicar configuración sin copiar tomas históricas, ordenar, archivar, restaurar. Menú nativo y alternativas accesibles; reusar patrones del editor de rutinas/comidas/métricas. Stock sigue pendiente; recordatorios locales de tomas con hora están integrados según la actualización del 25/12. Una definición archivada no aparece como una nueva toma programada posterior al archivo, pero no se pierde en la fecha histórica. Restaurar no rellena el intervalo archivado con pautas ficticias.

Eliminación permanente: separada del archivo, confirmación explícita que explique los datos afectados y consecuencias en historial/Progreso. El PM debe comprobar si se puede ofrecer una eliminación segura preservando operaciones nutricionales independientes y obligaciones de borrado de cuenta; si no, proponer un alcance seguro antes de implementar. No borrar comidas originales en cascada por eliminar suplementos. Permitir corregir/eliminar tomas individuales con las protecciones de §6.

## 3. Configuración, pautas y unidades

### 3.1 Definición personal

Nombre libre, icono consistente con SF Symbols/diseño de marca, orden, unidad, frecuencia, fecha inicial, una o varias tomas programadas. No hacer obligatorio un horario exacto. Momentos candidatos acordados: mañana, mediodía/almuerzo, tarde, cena, noche, antes/después de entrenar, flexible; permitir una hora opcional si la UI lo justifica. Cada toma tiene identidad estable, dosis habitual y momento independiente. No crear dos suplementos iguales solo para tener dos tomas diarias.

Ejemplo: Omega-3, unidad cápsula, frecuencia diaria, toma de 1 al almuerzo y 1 a la cena, total previsto 2 cápsulas por día. El total solo se calcula si las unidades son compatibles. Una pauta ocasional puede tener una dosis sugerida sin generar obligaciones diarias. El botón «Agregar otra toma» edita la configuración, no registra un consumo; «Registrar otra toma» en la hoja diaria registra consumo adicional.

### 3.2 Unidades

g, mg, µg, ml, cápsula, comprimido, scoop, gotas, porciones, UI y unidad personalizada. Decimales con formato local y validación de números finitos/positivos para cantidades consumidas; Hoy no expresa cero conocido sin inventar una toma de cero. Sin máximos ni dosis sugeridos por la app basados en supuestos de salud. Accesos de cantidad derivados de la pauta personal, no de una prescripción. Entrada directa siempre disponible; stepper/chips opcionales, no imponer un slider de rango arbitrario como única forma de editar.

Equivalencia opcional definida por el usuario (ej. 1 scoop = 30 g) con su unidad destino, sin conversión automática entre unidades incompatibles (masa, volumen, UI, cápsulas). Guardar equivalencia/versión relevante para conservar el significado histórico. No sumar cantidades de distintas unidades sin equivalencia confirmada aplicable. Si se cambia unidad sin equivalencia, separar series de Progreso o informar incompatibilidad; no inventar conversiones. Precisión decimal, límites de persistencia y normalización se definen en preflight, evitando errores acumulados.

### 3.3 Pauta con vigencia

Por defecto un cambio aplica desde mañana; el usuario puede elegir fecha efectiva (incluido hoy). Mantener las tomas y snapshots registrados. Cambiar dosis, frecuencia, momentos, número de tomas, unidad, equivalencia o estado de archivo no reescribe la historia. Resolver vigencias no solapadas por definición y fecha de cuenta; dar vista previa o advertencia si un cambio afecta días con registros. Si se permite fecha retrospectiva, no reinterpretar registros confirmados, ni alterar silenciosamente el denominador histórico: el PM propone reglas de corrección/versionado para casos ambiguos y las documenta antes de habilitar escritura.

Ejemplo: 5 g diarios hasta el 30/11, 3 g desde el 01/12. Noviembre sigue mostrando la pauta anterior y cantidades registradas; diciembre usa la nueva. La fecha de creación y la fecha de comienzo de una pauta son diferentes. Ningún consumo retroactivo debe crear automáticamente obligaciones antes del comienzo de la pauta. Si el usuario quiere registrar una toma adicional previa a la pauta, evaluar una acción explícita fuera de pauta sin rellenar días faltantes.

## 4. Frecuencias y contexto

| Frecuencia | Elegibilidad para pauta diaria |
| --- | --- |
| daily | Cada día dentro de su vigencia activa. |
| weekdays | Días elegidos de la semana local. |
| training | Contexto de entrenamiento confirmado/indicado o planificación explícita elegible. |
| rest | Descanso explícito o planificado sin contradicción con entrenamiento real. |
| occasional | Sin pauta pendiente; accesible para registro manual. |

Usar calendario y zona horaria canónicos de la cuenta, no medianoche UTC. Revisar el contrato existente de Entrenar, planificación y cierre del día: no asumir que ofrece un indicador que aún no existe. Un día indefinido no se etiqueta como descanso ni como incumplimiento. Las tomas condicionales son disponibles pero no pendientes obligatorias mientras no haya contexto. Mostrar su condición de forma neutral. Si hay entrenamiento iniciado/confirmado, activar la pauta pertinente. Si el entrenamiento se descarta o corrige, reevaluar con evidencia sin borrar consumos existentes.

Selector contextual pequeño solo cuando hace falta: «Sin definir / Entreno / Descanso», con información automática fiable y fuente identificable cuando corresponda. Una rutina real iniciada/confirmada prevalece sobre descanso manual o planificado para elegibilidad. Conservar las tomas ya registradas y la distinción entre fuera de pauta y programadas. No contar simultáneamente la misma fecha como descanso y entrenamiento por una inconsistencia de fuente; definir prioridad, persistencia histórica, múltiples sesiones y correcciones en preflight. No alterar Entrenar por usar este selector en Suplementos. No insertar accesos en pantallas de entrenamiento hasta ampliación posterior.

## 5. Registro, estados y acciones

### 5.1 Semántica

Separar una ocurrencia programada (identidad de pauta/toma + fecha), los eventos de consumo (hora/cantidad) y una decisión explícita de omisión de toda la toma o del restante. No confundir número de eventos con número de tomas previstas.

| Estado visible | Significado |
| --- | --- |
| Sin registrar | No hay evidencia de consumo ni decisión de no tomar. Desconocido, no cero. |
| Registrado | Cantidad consumida registrada alcanza o supera la prevista; mostrar cantidad real, aunque sea superior. |
| Parcial | Consumo positivo inferior a la pauta; restante abierto o explícitamente no completado. |
| Hoy no | Decisión explícita de no consumir esa toma. Cero conocido si no hay consumo previo. |
| Parcial, restante omitido | Mantener cantidad positiva; resolver restante sin reemplazarla por cero ni marcar dosis completa. |
| No programado / adicional | Fuera de pauta u ocasional; se puede registrar pero no incrementa el denominador de tomas previstas. |

Estados operativos (guardando, confirmado, fallo, incierto, datos obsoletos/no disponibles) son ortogonales al estado de consumo. Nunca simular éxito cuando falta recibo de escritura. No convertir un error de lectura en lista vacía.

Registrar con un toque la dosis habitual de una toma pendiente. Registrar dosis distinta abre editor con cantidad, fecha/hora declaradas, unidad y referencia a pauta cuando corresponda. Si es parcial, permitir sumar una toma/evento al restante o corregir el evento existente, explícitamente. No recomendar completar una dosis por razones médicas; es una representación de la pauta definida por el usuario. Cantidad superior se conserva como realidad, no ajusta automáticamente la pauta ni las otras tomas. Una toma extra no duplica por defecto la ocurrencia programada, ni cuenta dos veces para constancia. Distinguir editar de agregar.

«Hoy no» no elimina consumos previos. Si ya se registró parcialmente, ofrecer omitir restante, conservando la cantidad real. La reversión de una omisión restaura estado desconocido/restante, no inventa consumo. No promover rachas rotas, colores de premio/castigo ni mensajes culpabilizantes.

### 5.2 Registro grupal

Agrupar por momento de consumo, no por mera coincidencia de nombres. Acción explícita «Registrar N pendientes» con cantidad real de tomas elegibles. Registra solo pendientes sin consumo ni omisión; excluir completas, parciales, Hoy no, fuera de pauta, contextos indefinidos y operaciones inciertas. Una parcial requiere elección explícita de completar restante. Para vinculadas a alimento, un grupo no suma macros automáticamente; informar modo de registro de solo suplemento o solicitar decisión individual si la configuración/flujo no permite una operación segura. No inferir comida existente.

Ejemplo: mañana contiene creatina ya registrada, multivitamínico y Omega-3 pendientes, vitamina D marcada Hoy no. Registrar 2 pendientes crea exactamente dos consumos. Deshacer revierte únicamente los eventos originados por ese grupo; no revierte la creatina ni la omisión previa, ni modificaciones posteriores ajenas. Reintentos con misma identidad de operación. Preferir una operación de lote consistente; si se usa un flujo recuperable con resultados individuales, exponer exactamente qué se confirmó, falló o quedó incierto, sin éxito global falso. No repetir una escritura de grupo por fallo de interfaz.

### 5.3 Retroactivo, edición y Deshacer

Seleccionar fecha anterior desde Nutrición/hoja; mostrar la pauta vigente ese día y consumos confirmados, incluso de suplementos archivados ahora. Registrar hora declarada cuando el usuario la conoce; no atribuir hora de carga actual como hora histórica real sin indicarlo. Guardar fecha de consumo, hora declarada o desconocida según contrato, y timestamp de creación/edición por separado. Permitir registro fuera de pauta explícito. No crear consumos futuros como hechos; una fecha futura sirve para pauta, no registro de consumo.

Deshacer/corrección debe dirigirse al evento o acción exacta y respetar concurrencia, propiedad e historial; usar el patrón canónico de aviso y recuperación. Si la acción ya fue modificada en otro cliente, mostrar conflicto y refrescar. No eliminar otra toma con nombre/fecha similares. Mantener registros no relacionados y la trazabilidad de operaciones confirmadas. La app puede ocultar avisos temporales, pero no descartar una escritura incierta por cerrar una hoja.

## 6. Vinculación opcional con Nutrición

Una definición puede enlazar un alimento de la biblioteca personal/canónica que el usuario elige y una equivalencia válida entre dosis y unidad nutricional. Ejemplo ficticio: 30 g de whey aportan 120 kcal, 24 g proteína, 3 g carbohidratos y 2 g grasas. Leer valores del alimento/snapshot real, no codificar estos números. Si no hay equivalencia o acceso confirmado, permitir solo suplemento; no estimar macros.

Al registrar una toma con vínculo, dar elección explícita:
1. **Registrar también como alimento:** crear el aporte nutricional con cantidad realmente consumida mediante el dominio Nutrición y su snapshot.
2. **Ya lo registré en una comida:** elegir registro/ingrediente existente cuando se pueda identificar inequívocamente; asociar sin sumar nuevamente calorías. Si el contrato actual no permite el vínculo fino, plantear una alternativa explícita segura, no adivinar por nombre.
3. **Solo suplemento:** registrar consumo sin cambiar Nutrición.

Los suplementos sin vínculo tienen registro instantáneo. Los vinculados requieren resolver la acción nutricional; la decisión «solo suplemento» no duplica macros. No sumar por defecto ni automatizar desde una comida existente sin consentimiento. Si se guarda una preferencia, debe ser explícita y no contradice esta regla; decisión de UX a justificar por PM.

| Acción | Efecto en registro nutricional |
| --- | --- |
| Solo suplemento | Ninguno. |
| Crear aporte junto con la toma | Se suma exactamente una vez. |
| Vincular comida existente | Sin aporte adicional. |
| Deshacer toma que creó aporte | Revertir solo el aporte creado por esa operación, si sigue siendo seguro. |
| Deshacer toma vinculada a existente | Desvincular; conservar comida/ingrediente original. |
| Corregir dosis con aporte creado | Previsualizar y reconciliar solo el aporte propio; conflicto si edición ajena. |
| Editar/eliminar comida vinculada independientemente | No recrear macros ni cambiar el consumo del suplemento por inferencia. Resolver vínculo faltante/modificado de forma explícita. |

El PM debe demostrar atomicidad o recuperación durable de escritura conjunta. Identidad de operación compartida, referencia inequívoca y ownership de efectos; no dos llamadas independientes sin reconciliación ni borrado por coincidencia de fecha/nombre. Conservar snapshots históricos cuando se edita el alimento o el vínculo. Revisar composición de comidas, platos, porciones y APIs existentes antes de diseñar endpoint. Respetar RLS, validación de cuenta, errores y conflictos; no dar permiso para cambiar semántica de nutrición o migrar registros previos. Evitar doble contabilización incluso al reabrir la app o repetir una operación con respuesta perdida.

## 7. Historial individual y Progreso

Ficha: nombre, pauta vigente, calendario de registro con navegación por mes/período, cantidades históricas, lista cronológica de eventos, estado de cada toma, editar/deshacer y acceso a configuración. Reusar inspección de punto, filtros y retorno contextual de Progreso. Estados visibles por símbolo/texto, no solo color. Mostrar contexto y pauta vigente de la fecha, no sustituirla por configuración actual.

Explorar incluye suplemento individual identificado por ID (no por nombre), selección de período A/B, vista día/bloque según el contrato existente, detalle de evidencia y cobertura. No crear una nueva portada gigante ni rehacer Progreso para este módulo. Métricas posibles acordadas: cantidad registrada, días con consumo, tomas registradas, constancia registrada, cobertura. El PM debe definir contratos explícitos de denominador, agregación, elegibilidad y unidades antes de programar; usar definiciones de abajo como dirección y registrar cualquier mejora.

- Cantidad: suma de eventos confirmados con unidad compatible; día con omisión total explícita = cero conocido. Ausencia = hueco. Parcial registrada es cantidad observada, no necesariamente total de consumo del día.
- Días con consumo: fechas distintas con al menos un consumo positivo confirmado. Separar consumos fuera de pauta.
- Tomas programadas: ocurrencias elegibles de pauta dentro del período, excluyendo ocasionales, indefinidos condicionales y fechas antes de inicio/después de archivo. No dividir por todas las fechas si la pauta no es diaria.
- Días programados: fechas distintas con una o más ocurrencias elegibles. Separar métrica por días y por tomas, sin intercambiar denominadores.
- Constancia registrada: proporción de días programados con consumo registrado, etiquetada como evidencia parcial del comportamiento (no como cumplimiento real). Si se ofrece completitud de dosis, definirla como otra métrica. No penalizar desconocidos ni etiquetarlos como no tomados.
- Cobertura: indicar cuántas ocurrencias/fechas elegibles tienen información explícita; diferenciar consumo parcial abierto, parcial resuelto, completo, omisión y desconocido. Para múltiples tomas, no tratar una sola registrada como cobertura total del día. Propuesta: cobertura de resolución = ocurrencias con dosis completa o decisión explícita de no consumir/restante sobre total elegible, mostrando parciales abiertos por separado; si se muestra cobertura de observación (incluye parciales), etiquetarla por separado. Definición final y tests corresponden al PM; sin denominador elegible, no mostrar porcentaje.
- Ejemplo un suplemento de una toma diaria, 30 días programados: 26 con consumo (uno parcial resuelto si corresponde), 2 omitidos explícitamente, 2 desconocidos; 86,7% días con consumo registrado, 28/30 días con información explícita (93,3%), no 4 días de incumplimiento. No extrapolar ni usar este ejemplo como dato del usuario.
- A/B: comparar muestras, cobertura y unidades compatibles; período parcial y cambios de pauta visibles. Una curva de pauta solo donde es válida, no interpolar faltantes. Totales por bloque son sumas de cantidades registradas, no estimación del consumo real; conservar distinción 0/ausente y cobertura por bloque.

Preparar identidad estable, calendario, cobertura y unidades para Intelligence (#690), sin implementar causalidad, correlaciones, pronósticos ni recomendaciones automáticas en F1. No duplicar el motor estadístico existente.

## 8. Diseño de marca, accesibilidad y movimiento

Referencia obligatoria: [identidad](../../brand/ownlevel-marca/IDENTIDAD.md), tokens canónicos y componentes existentes. Los bocetos de la conversación eran conceptuales, no valores hex, márgenes o layouts exactos aprobados. Tomar la estructura y jerarquía, no copiar los colores de ejemplo. La identidad actual usa superficies arena en claro; la preferencia explícita del PO es evitar fondos oscuros/pesados en modo claro. Priorizar composición editorial sobre fondo de la app, superficies ligeras existentes, controles con luz sutil y pocos recuadros. No sustituir por blanco plano ni remapear todos los tokens para una feature; si los tokens disponibles no alcanzan, proponer ajuste acotado y pedir aprobación para cambios globales.

- SF Pro, números tabulares, SF Symbols, texto breve argentino, un acento champagne con contraste suficiente. Nada de colores moralizantes ni iconos con fondos oscuros innecesarios.
- Liquid Glass solo en controles: encabezado/scroll cuando corresponda, botón flotante, navegación, controles de hoja y acciones; no tarjetas de datos ni listas cubiertas de vidrio. Reusar la infraestructura nativa existente y fallback según plataforma.
- Menos tarjetas y viñetas; filas con aire, divisores finos selectivos, sin borde/franja inferior opaca cortando el scroll. Evitar dobles barras/headers al presentar una hoja.
- Animación de anillo/progreso y confirmación de toma breve y suave; haptics existentes cuando corresponde. Deshacer, transiciones de hojas, estados parciales e indicadores de carga coherentes. Reduce Motion: alternativa discreta, sin rebotes ni animaciones que oculten el estado real.
- Dynamic Type, VoiceOver, orden de foco y targets accesibles; etiqueta de suplemento/dosis/estado y acción de menú sin depender de color ni gesto largo. Respetar safe area, teclado, scroll y navbar; última fila y botones accesibles.
- Validar claro/oscuro, texto grande, nombres/unidades largos, 0/1/varias tomas, muchas definiciones, grupos vacíos, errores y modo sin conexión. Web conserva identidad/funcionalidad adaptada a su sistema, no forzar Liquid Glass iOS en Web.

## 9. Preflight técnico y límites de arquitectura

El Project Manager técnico debe comprobar main, worktree, issues y documentación canónica, arquitectura de Mobile API, mutaciones fiables, lectores de Inicio/Nutrición/Progreso, fecha de cuenta, RLS, eliminación de cuenta y semántica de entrenamiento. La idea histórica sugería supplements y supplement_logs; es una hipótesis, no schema aprobado. No usar métricas numéricas actuales como sustituto si no representan pautas/tomas/omisión/vigencia.

Modelo conceptual, sujeto a diseño técnico: definición estable por usuario; versiones de pauta con vigencia; slots de toma identificados; eventos de consumo y omisión con snapshots; contexto de día con procedencia; vínculo opcional de alimento/registro y ownership de efecto nutricional; intentos/recibos/versión para mutaciones fiables. Definir índices y lecturas por período, borrado y límites de concurrencia. No materializar días futuros ilimitados ni generar obligaciones históricas por defecto.

- Supabase es fuente canónica, ownership/RLS, autenticación derivada del bearer token; Mobile consume API v1 y no consulta tablas producto directamente ni usa service_role.
- EXPAND → ADOPT → OBSERVE → CONTRACT. Los clientes antiguos siguen operativos. Versionar contratos y migraciones; no borrar datos ni aplicar migraciones remotas sin autorización correspondiente.
- CAS para cambios de configuración y conflictos; idempotencia durable para registro/undo/grupo/vínculo nutricional, claves ligadas a cuenta y operación. Releer recibo/estado antes de repetir resultado ambiguo; no usar reintento ciego. Proteger simultaneidad Web/Mobile, cambio de cuenta y late responses.
- Confirmed cache/estado pendiente y cancelación acordes a infraestructura existente; no hacer una consulta por fila ni añadir polling. Home no queda bloqueado por lectura secundaria; módulo opcional no debe degradar arranque o Progreso (#689).
- No mezclar datos de cuentas, no exponer suplementos privados en logs/telemetría. Borrado de cuenta y exportación existente deben considerar nuevo dominio. No acceder a datos reales en tests sin autorización específica.
- Integración con Nutrición no altera cálculo de macros ni snapshots previos; preferir un contrato aditivo reutilizable.
- El PM documenta modelo/contratos finales, decisiones, riesgo, costo y pruebas. Puede mejorar detalles e incrementos; escalar cambios de significado, privacidad, alcance, marca explícita, servicios pagos o infraestructura productiva.

## 10. Incrementos propuestos y trabajo delegado

Un frente de implementación coordinado cuando el PO lo autorice. El orden es orientativo y puede ajustarse por dependencias demostradas.

| Incremento | Entregable |
| --- | --- |
| F1.0 | Preflight técnico, diseño de contratos y flujo de Nutrición, prototipo/bocetos ajustados a componentes reales y plan de pruebas. Resolver dudas materiales antes de escribir producto. |
| F1.1 | Base funcional y seguridad: modelo de definición/pautas/eventos/contexto, operaciones, lecturas, pruebas SQL/API, EXPAND compatible. |
| F1.2 | ADOPT iOS: Inicio B, apartado Nutrición, hoja rápida, administración, estados, retroactivo, grupos, cambios de pauta, archivo/restauración y vínculo nutricional. El vínculo puede dividirse por frontera transaccional real sin quitarlo del alcance F1. |
| F1.3 | Historial y Explorar: datos individuales, calendario, cantidades y cobertura, período/A-B, integración con contrato existente, pruebas y rendimiento. |
| Posterior (F1.4+) | Stock/reposición, acceso antes/después de Entrenar, acciones nativas/Atajos y widgets (F2/F3), y uso analítico en Intelligence (F5). Los recordatorios locales básicos de tomas con hora se adelantaron por decisión del PO del 25/12; ver actualización Mobile arriba. |

No incluir intervalos personalizados, automatizaciones de consumo, avisos inteligentes, recomendaciones de dosis, inventario, rediseño integral de Progreso ni nuevas tabs principales en F1. Preservar compatibilidad de Web existente; no programar su adopción de Suplementos.

El PM usa modelo principal de capacidad suficiente y puede delegar investigación de contrato/RLS, UI con archivos disjuntos, tests y QA a modelos más pequeños/eficientes cuando estén disponibles. Consolidar y revisar, no repetir lectura masiva ni abrir un PR por microtarea. No tocar worktrees ajenos. Leer [ROADMAP.md](../../../ROADMAP.md) y AGENTS.md para límites de autonomía. No hay issue de implementación creado ni código autorizado por este documento; crear issue(s) con referencias al spec cuando el PO active F1.

## 11. Criterios de aceptación y evidencia

- [ ] Crear/editar/ordenar/duplicar/archivar/restaurar definición sin alterar consumos previos; pauta efectiva por fecha, sin solapamientos ambiguos.
- [ ] Todas las cinco frecuencias: días seleccionados, entrenamiento confirmado, descanso explícito, desconocido y ocasional; cambio de contexto conserva consumo. Sin obligaciones antes de alta ni fuera de vigencia.
- [ ] Una o varias tomas con momentos diferentes y cantidades decimales/unidades personalizadas; conversión solo confirmada, cambio de unidad no altera cantidades históricas.
- [ ] Inicio B aparece cuando corresponde y no degrada arranque; acceso rápido, Nutrición con fecha coherente, administración separada, módulo sin nueva navbar.
- [ ] Registro instantáneo de dosis habitual, edición, toma adicional, parcial abierta/resuelta, Hoy no, deshacer, registro retroactivo; dato confirmado/pendiente/fallo/ausencia diferenciados.
- [ ] Grupo de pendientes conserva tomas confirmadas, parciales, omisiones y operaciones ajenas; Deshacer revierte solo su efecto. Fallos/reintentos/cambio de cuenta y conflicto sin duplicar.
- [ ] Tres modos nutricionales, snapshots, vínculo con comida existente, corrección y undo seguros; pérdida de respuesta y edición concurrente no duplican macros ni borran comida ajena.
- [ ] Historial individual y Explorar A/B con denominadores válidos, 0 vs hueco, observación vs resolución, unidades y contexto correctos; sin inferencia causal.
- [ ] Ownership y RLS de todas las entidades/operaciones, tokens, no leaks, compatibilidad cliente viejo, eliminación de cuenta; no datos reales en fixtures.
- [ ] UI conforme a §8 y patrones existentes, sin fondos oscuros pesados en claro ni franjas sólidas, animación/hápticos accesibles, teclado/scroll/VoiceOver/Dynamic Type.
- [ ] Medir lecturas/payloads, caché, carga del módulo, impacto en Inicio/Nutrición/Progreso; pruebas de muchas definiciones y períodos largos, datos faltantes/error/offline.
- [ ] Pruebas de dominio, SQL/RLS, API, componentes/interacciones y regresiones relevantes; validate Mobile y validaciones Web aplicables. Documentar preflight, migración, PR, commits, resultados reales y límites.

Casos mínimos para fixtures: dos tomas del mismo suplemento por día, parcial y restante omitido, dosis superior, reintento ambiguo, grupo con pendiente/confirmado/parcial/omitido, pauta anterior vs nueva fecha, día desconocido → descanso → entrenamiento, ocasión fuera de pauta, archivo/restauración, cambio de cuenta durante escritura, comida creada vs preexistente, cambio de equivalencia y períodos sin datos.

Evidencia de cierre: issue/body y spec con decisiones y SHA/PR, tests ejecutados, cobertura y riesgos. Distinguir integración, deploy Web/API, build iOS, firma, instalación, simulador y QA física. QA física pendiente no bloquea automáticamente cierre de implementación acreditada; nunca afirmar que se hizo si no se hizo. No cerrar épicas por entregar solo una parte.

## 12. Registro de decisiones y pendientes técnicos

- 2026-12-02/03 — PO eligió Inicio B + Nutrición, frecuencias y operaciones, vínculo nutricional opcional, registro instantáneo, integración Entrenar posterior, unidades custom, pauta con fecha efectiva, Progreso ambos y descanso explícito; insistió en diseño ligero/nativo y animaciones coherentes.
- 2026-12-03 — PO aprobó consolidar el diseño en documento y actualizar roadmap. Las tres últimas opciones recomendadas se tomaron como aprobación general, con salvedad registrada en §1.
- Pendientes del PM: contrato efectivo de contexto/fecha, precisión/versiones, definición exacta de cobertura por múltiples tomas, recuperación de mutación conjunta, semántica segura de corrección y eliminación definitiva, paridad y estrategia de rollout, layout sobre componentes actuales. No son autorización para reducir requisitos ni para iniciar F2.
- 2026-12-15 — Preflight técnico F1.0 registrado en [§14](#14-preflight-técnico-f10--15122026). Resuelve los pendientes anteriores salvo el layout fino (F1.2, sobre componentes reales) y eleva dos decisiones (§14.11). No autoriza F1.1.
- 2026-12-15 — F1.1a (#774) integrada vía #775 (`002d6e8`): ver [§14.14](#1414-implementación-f11a--15122026). Validada solo en Supabase local descartable; sin migración remota ni despliegue.
- 2026-12-15 — F1.1b (#776) implementada en PR borrador: ver [§14.15](#1415-implementación-f11b--15122026).
- 2026-12-15 — Revisión Duet de F1.1b (D1, D2, D3, R1, configuración) resuelta en el mismo PR: ver [§14.16](#1416-revisión-duet-de-f11b--15122026).

## 13. Investigación anticipada Duet — 13/12/2026 (insumos F1.0)

**Estado: propuesta técnica de solo lectura, no contrato aprobado ni migración autorizada.** Duet consultó documentación y configuración de rutas conocidas, sin acceso completo al árbol, migraciones, Mobile API o código de Nutrición; no compiló ni probó. Validar contra main real al activar F1.0, sin repetir la investigación documental.

- Reutilizar el ancla `day_logs`, snapshots de `meal_entries` y el patrón de RPC idempotente de la integración ChatGPT/Nutrición. Los agregados nutricionales deben contar solo las entradas canónicas de comida; nunca sumar el suplemento dos veces. Confirmar las rutas de escritura, triggers, ownership y eliminación real antes de elegir RPC.
- Modelo candidato: definiciones personales `supplements`, pautas con intervalos de vigencia `supplement_schedules`, slots identificables `supplement_schedule_slots`, eventos `supplement_events` con fecha civil, cantidad, contexto/procedencia, operación idempotente y snapshots, y `supplement_nutrition_links` con vínculo a comida y dueño del efecto. Nombres, cardinalidades, precisión, índices y estrategia CAS no son definitivos. Garantizar RLS, referencias del mismo usuario, exportación y eliminación de cuenta. No crear ocurrencias futuras ni usar métricas diarias como sustituto de eventos.
- Derivar estado por pauta vigente, slots y eventos; conservar pautas anteriores/snapshots. Entrenamiento confirmado puede provenir de sesiones; falta de entrenamiento no demuestra descanso. Resolver contexto manual, día desconocido y cambios retroactivos sin reescribir historia. Definir cómo varias tomas parciales/omisiones satisfacen un slot y su denominador; no asumir que un evento equivale a una toma completa.
- Contratos candidatos de Mobile API v1: catálogo y versión CAS, día por fecha, pauta efectiva, registrar evento, grupo con IDs de operación de grupo/ítem, corrección/undo e historial por período. No fijar rutas REST ni resultados de lote hasta contrastar las convenciones reales y las garantías de recuperación. Separar replay de una nueva intención deliberada; sin escrituras automáticas ni reintento ciego.
- En modo crear alimento, evento + entrada nutricional + vínculo deben confirmarse atómicamente, con replay del mismo resultado y protección concurrente. En modo vincular existente, no volver a sumar ni borrar comida ajena; en modo sin nutrición, ningún efecto. Una corrección/undo revierte solo el efecto propio y conserva edición ajena, con conflicto explícito si no puede reconciliarse. No inferir coincidencias por nombre. La propuesta de soft delete, campos de procedencia y versiones requiere validar el dominio actual; no imponerla por el informe.
- F1.0 debe cerrar §12 (contexto/fecha, slots/cobertura, precisión, vigencia sin solapamiento, grupo parcial/atómico, recuperación y corrección/eliminación), luego EXPAND y ADOPT según §10. No habilitar la opción de aporte nutricional antes de contar con atomicidad y undo seguros.
- Pruebas adicionales focalizadas: transacciones revertidas/datos sintéticos en Supabase local, ownership cruzado, replay concurrente, CAS, grupo con ítem inválido, cambio de cuenta, fecha/huso, pauta histórica, parcial + omisión restante, vínculo preexistente vs propio, agregados iguales a entradas canónicas. Reutilizar §11 y patrones existentes; no crear stack paralelo.

Fuentes a contrastar: [arquitectura](../../ownlevel-architecture.md), [integración nutricional](../../integrations/chatgpt-nutrition.md), [seguridad](../../architecture/auth-security.md), migraciones y contratos reales. No se altera el producto aprobado.

## 14. Preflight técnico F1.0 — 15/12/2026

**Estado: F1.0 aprobado por Dirección como diseño documental el 15/12/2026. E1=A y E2=A confirmadas por el PO; C1–C5 aceptados como contratos candidatos (§14.11). Los gates de implementación de §14.13 siguen sin ejecutar. No es migración aplicada, código ni autorización de F1.1.** Base `main` `fd485a6`. Contrastado contra migraciones, Mobile API v1 y cliente Mobile reales (lectura, sin ejecutar nada, sin datos personales). Valida o corrige §13 de Duet; no repite decisiones de producto (§1–§8, S1–S3).

### 14.1 Hechos del sistema actual que condicionan el diseño

| Hecho verificado | Consecuencia |
| --- | --- |
| No hay zona horaria por cuenta: fecha civil fija `America/Argentina/Cordoba` (`src/lib/phase2/cordoba-date.ts`, `apps/mobile/src/nutrition/day-format.ts`). | Suplementos usa la misma fecha civil. Zona horaria por cuenta queda fuera de F1 (limitación global, no propia). |
| `meal_entries` es la comida completa: sin tabla de ingredientes ni `food_id`; snapshot en `final_*`; `calories > 0` exigido por las RPC; borrado lógico `deleted_at`; totales por trigger `recalculate_day_log`. `source_type` con CHECK cerrado. | El aporte nutricional es una `meal_entry` con snapshot copiado del alimento. Vínculo a comida existente = a la `meal_entry` entera. Alimento con 0 kcal no habilita «Registrar también como alimento». |
| Escrituras Mobile: RPC `SECURITY DEFINER`, `search_path=''`, `auth.uid()`, ledger `mobile_idempotency_keys` (`user_id, operation, idempotency_key`, `request_hash`, respuesta guardada, replay), CAS por `updated_at` → 409 `<DOMINIO>_CHANGED`. Nutrición serializa con `pg_advisory_xact_lock(hashtextextended(uid, 412))`. | Reutilizar el ledger y el patrón tal cual; todas las RPCs de Suplementos toman el lock 412 (§14.7). Sin tabla de recibos paralela; solo un índice propio de recursos por operación (§14.8). |
| Recuperación: reenviar misma intención y clave (sin GET de recibo). Cliente: `NutritionIntentRepository` + controlador pending/uncertain/conflict/confirmed; `TransientNotice` con Deshacer; `ConfirmedReadCache` por `ReadFamily`/`WriteDomain`. | Mismos patrones; agregar familia/dominio `supplements`. Sin librería nueva. |
| Entrenamiento: `workout_sessions.status` `in_progress | completed | discarded`, varias por día. `day_logs.gym_override` (Nutrición) altera objetivos calóricos. No existe «descanso planificado» ni plan semanal. | Contexto automático = sesión real. Descanso solo explícito (manual). Ver E1. |
| Inicio no tiene editor/orden de módulos: secciones fijas en `home-dashboard.tsx`. | El resumen B se inserta como sección fija condicional después de Nutrición (S1). Sin crear un editor de módulos. |
| Borrado de cuenta: lista explícita ordenada en `ownlevel_private.delete_account`; lo demás cascada desde `auth.users`. No existe exportación de datos. | Tablas nuevas con cascada desde `auth.users` y alta explícita en la lista antes de `meal_entries`. Sin trabajo de exportación. |
| Explorar: medidas como unión cerrada (`parseExploreMeasure`), cobertura `{days, eligible}`, `null` ≠ 0. | F1.3 agrega `supplement.<uuid>.<medida>` como nuevo miembro y rama; sin registro de plugins. |

### 14.2 Modelo de datos candidato (EXPAND, aditivo)

Todas las tablas: `user_id uuid not null references auth.users on delete cascade`, RLS solo `select` propio (`(select auth.uid())`), sin `insert/update/delete` directos (escritura únicamente por RPC), `unique (id, user_id)` y FKs compuestas `(x_id, user_id)` como en `saved_meal_items` para impedir referencias entre cuentas. Sin columnas nuevas en tablas existentes.

| Tabla | Columnas clave | Reglas |
| --- | --- | --- |
| `supplements` | `id`, `name text` (1–80, trim), `icon_key text` (lista cerrada de SF Symbols), `sort_order int`, `archived_at timestamptz null`, `created_at`, `updated_at` (CAS del catálogo). | Identidad estable; nombre editable sin afectar historia (los eventos no copian el nombre: se resuelve por ID). Unicidad de nombre no exigida. |
| `supplement_schedule_versions` | `id`, `supplement_id`, `effective_from date`, `effective_to date null` (exclusivo), `frequency` (`daily|weekdays|training|rest|occasional`), `weekdays smallint` (máscara 7 bits, solo `weekdays`), `unit` (`g|mg|mcg|ml|capsule|tablet|scoop|drop|serving|iu|custom`), `custom_unit_label text null`, `equivalence_quantity numeric(14,4) null`, `equivalence_unit null`, `food_id uuid null` + `food_snapshot jsonb null`, `created_at`. | **Inmutable** una vez vigente. Cambiar pauta = cerrar la versión actual (`effective_to`) e insertar otra, bajo lock de usuario y verificación de no solapamiento en la RPC (sin `btree_gist`: no se agrega extensión). Versiones futuras aún no vigentes se reemplazan, no se editan. `effective_from ≥ hoy` siempre, y nunca hoy si hoy ya tiene eventos (§14.5). |
| `supplement_slots` | `id`, `schedule_version_id`, `slot_key uuid` (identidad estable de la toma entre versiones), `moment` (`morning|midday|afternoon|dinner|night|pre_workout|post_workout|flexible`), `local_time time null`, `dose numeric(14,4) > 0`, `position smallint`. | `unique (schedule_version_id, slot_key)`. Una nueva versión conserva el `slot_key` de las tomas que continúan; una toma nueva obtiene otro. Ocasional: 0 slots o slot con dosis sugerida sin obligación. |
| `supplement_events` | `id`, `supplement_id`, `log_date date`, `kind` (`consume|skip_slot|skip_remainder`), `slot_key uuid null` (null = adicional/fuera de pauta, solo `consume`), `schedule_version_id null` (snapshot de la versión vigente al registrar), `quantity numeric(14,4) null`, `unit` + `custom_unit_label` (snapshot), `declared_time time null`, `time_source` (`declared|unknown|registered_at`), `context_snapshot` (`training|rest|unknown` + fuente), `operation_id uuid`, `voided_at timestamptz null`, `voided_by_operation uuid null`, `created_at`, `updated_at`. | `consume` ⇒ `quantity > 0` finita; `skip_*` ⇒ `quantity null` y `slot_key not null`. Índice único parcial: un `skip_*` activo por `(user_id, slot_key, log_date)`. `log_date ≤ hoy Córdoba` en la RPC (no consumos futuros). Índices `(user_id, log_date)`, `(user_id, supplement_id, log_date)`. |
| `supplement_day_contexts` | `user_id`, `log_date`, `context` (`training|rest`), `updated_at`; PK `(user_id, log_date)`. | Solo selección manual. Ausencia de fila = sin definir. |
| `supplement_operation_resources` | `user_id`, `operation`, `idempotency_key`, `supplement_id`; PK compuesta; FK al ledger con cascada. | Índice de qué suplementos tocó cada operación; permite redactar recibos al eliminar (§14.8). RLS sin políticas. |
| `supplement_nutrition_effects` | `id`, `event_id` (FK cascade), `mode` (`created|linked`), `meal_entry_id uuid null` (FK `on delete set null`), `meal_updated_at_snapshot timestamptz`, `created_at`. | `unique (event_id)`. `created`: la `meal_entry` la creó esta operación y es «propia». `linked`: comida preexistente, nunca modificada. Trigger: `meal_entries.user_id = user_id`. |

**Precisión:** `numeric(14,4)` para dosis, cantidades y equivalencias (cubre µg con decimales y g/ml grandes sin flotantes); validación `> 0`, finita, ≤ 1.000.000 y ≤ 4 decimales en contrato. Sumas en SQL sobre `numeric`; el cliente formatea con coma local. Sin conversión entre unidades salvo equivalencia de la versión vigente del evento.

**No se materializan ocurrencias.** Las ocurrencias programadas se derivan al leer: `(versión vigente en la fecha) × (slots) × (elegibilidad por frecuencia/contexto)`.

### 14.3 Contexto de entrenamiento y descanso (C1)

Se distinguen tres conceptos que nunca se mezclan:
- **Contexto efectivo:** se calcula al leer, y dentro de cada escritura, con la evidencia vigente. Es lo único que decide elegibilidad y denominadores.
- **Desconocido:** el contexto efectivo cuando no hay ninguna fuente. No es descanso ni incumplimiento.
- **Snapshot:** `context_snapshot` guardado en cada evento al registrarlo (valor + fuente). Es evidencia histórica que se muestra; nunca recalcula elegibilidad.

Resolución del contexto efectivo por fecha civil, de mayor a menor prioridad:

| Prioridad | Evidencia | Contexto efectivo · fuente |
| --- | --- | --- |
| 1 | `workout_sessions` con `status in ('in_progress','completed')` en el `day_log` de la fecha (cualquier cantidad) | `training` · sesión |
| 2 | `supplement_day_contexts.context = 'training'` | `training` · manual |
| 2 | `supplement_day_contexts.context = 'rest'` | `rest` · manual (solo si no hay prioridad 1) |
| 3 | `day_logs.gym_override = true` | `training` · Nutrición (solo lectura) |
| — | nada de lo anterior (incluye `gym_override = false/null` y sesiones `discarded`) | desconocido |

Elegibilidad: `frequency = training` ⇒ elegible si el contexto efectivo es `training`; `frequency = rest` ⇒ elegible si es `rest`; desconocido ⇒ las tomas condicionales quedan disponibles para registrar, no pendientes ni en el denominador. `gym_override = false` no se interpreta como descanso (es un ajuste calórico de Nutrición, no una declaración del usuario sobre Suplementos).

Ejemplos:
- **Sesión descartada:** el día tenía una sesión completada y se registró creatina (slot de `training`, snapshot `training · sesión`). Luego la sesión se descarta. Contexto efectivo: manual si existe, si no `gym_override = true`, si no desconocido. Si queda desconocido o `rest`, la ocurrencia deja de ser elegible: el consumo se conserva y se muestra con su snapshot como «registrado fuera de pauta por cambio de contexto»; suma en cantidad y días con consumo, no en denominador ni constancia. No se borra ni se modifica ningún evento.
- **Descanso manual y sesión real:** gana la sesión (`training · sesión`). La fila manual queda inerte, se conserva y la UI indica «Entrenaste ese día; tu marca de descanso no aplica». Si la sesión luego se descarta, el descanso manual vuelve a regir.
- **Descanso manual y `gym_override = true`:** gana el manual (`rest`), porque es la declaración explícita en Suplementos. No se escribe en Nutrición para «corregir» ninguna de las dos.
- **Sin evidencia:** desconocido; la hoja ofrece el selector «Sin definir / Entreno / Descanso». Elegirlo solo escribe `supplement_day_contexts`.

El selector manual nunca escribe en Entrenar ni en `day_logs`. Varias sesiones el mismo día equivalen a un único contexto `training`.

### 14.4 Estados de ocurrencia, múltiples tomas y cobertura

Para cada ocurrencia `(slot_key, fecha)` elegible, con `C` = suma de `consume` no anulados de ese slot y fecha (unidad compatible) y `D` = dosis del slot vigente:

| Condición | Estado |
| --- | --- |
| `skip_slot` activo y `C = 0` | Hoy no (cero conocido). |
| `C ≥ D` | Registrado (muestra `C`, aunque supere `D`). |
| `0 < C < D` y `skip_remainder` activo | Parcial, restante omitido. |
| `0 < C < D` | Parcial abierto. |
| `C = 0`, sin skip | Sin registrar (desconocido). |

`skip_slot` con consumo previo se rechaza (409 `SUPPLEMENT_DAY_CHANGED`): el cliente ofrece `skip_remainder`. Unidad incompatible con la del slot (cambio sin equivalencia) ⇒ el consumo se muestra pero la ocurrencia queda «sin evaluar» y no se suma. Un evento de slot cuya ocurrencia dejó de ser elegible por cambio de contexto (§14.3) se trata como adicional para métricas, conservando su snapshot. Eventos con `slot_key null` son adicionales: suman a cantidad y «días con consumo», nunca al denominador ni a constancia.

Métricas (F1.3), denominador = ocurrencias elegibles en el período:
- **Cobertura de resolución** = (Registrado + Hoy no + Parcial con restante omitido) / elegibles. Parciales abiertos se muestran aparte.
- **Cobertura de observación** = ocurrencias con cualquier evento / elegibles, etiquetada distinta.
- **Constancia registrada** = días programados con ≥ 1 consumo positivo / días programados.
- Sin elegibles ⇒ `null`, nunca 0 % ni 0/0. Días: cuenta de fechas distintas; tomas: cuenta de ocurrencias; no se intercambian.

### 14.5 Fechas efectivas, alta, cambios de pauta e historial (C2, C3)

**Alta (C3).** La primera versión de un suplemento tiene `effective_from ≥ hoy` (por defecto hoy). Las obligaciones empiezan solo ahí. Los consumos anteriores se registran explícitamente como **fuera de pauta** (`slot_key null`, `schedule_version_id null`) en cualquier fecha ≤ hoy: suman en cantidad y días con consumo, nunca crean versiones, ocurrencias, denominadores ni «deuda». No hay relleno de días ni alta con fecha pasada en F1.

**Cambio de pauta (C2).** Toda nueva versión cumple `effective_from ≥ hoy`, y además:
- **Con eventos activos hoy** (cualquier evento no anulado del suplemento con `log_date = hoy`: consumo de slot, parcial, `skip_slot`, `skip_remainder` o adicional): `effective_from = hoy` se rechaza (409 `SUPPLEMENT_SCHEDULE_DAY_OBSERVED`) y el cliente propone mañana. Hoy conserva íntegra la versión que ya se observó.
- **Sin eventos activos hoy:** se permite `effective_from = hoy`; hoy no tiene nada observado que reinterpretar.
- **Versiones futuras** (`effective_from > hoy`): no pueden tener eventos (no existen consumos futuros); un nuevo cambio las reemplaza dentro de la misma transacción.
- La verificación de «eventos hoy» y la inserción de la versión ocurren bajo el mismo lock (§14.7), así que un registro concurrente no puede colarse entre ambas.

Consecuencias, sin reglas especiales adicionales:
- Las versiones son inmutables y nunca se cambian para fechas pasadas ni para un día con eventos, así que para cualquier día observado la versión, los slots, las dosis objetivo y las unidades son exactamente las que se usaron al registrar.
- **Parciales y skips** de hoy siguen evaluándose contra la versión de hoy; la nueva rige desde mañana.
- **Correcciones** de un evento (cantidad, hora) se evalúan contra la versión vigente en su `log_date`; una corrección no puede mover un evento a otra fecha ni a otro slot (eso es anular + registrar).
- **Slots retirados:** un `slot_key` ausente de la nueva versión deja de generar ocurrencias desde su `effective_from`; sus ocurrencias pasadas siguen existiendo en la versión anterior.
- **Unidades:** el evento guarda su unidad; la comparación con la dosis usa la unidad del slot de la versión de esa fecha.
- Lo único que puede cambiar el denominador de un día pasado es el contexto efectivo (§14.3), comportamiento aprobado por S2 y visible en la UI.

**Archivo y restauración.** Archivar cierra la versión vigente: `effective_to = hoy + 1` si hoy tiene eventos activos, `hoy` si no. Restaurar crea una versión nueva con `effective_from = max(hoy, effective_to anterior)` aplicando las mismas reglas; no rellena el intervalo archivado.

**Registro retroactivo.** Cualquier fecha ≤ hoy, usando la versión vigente en esa fecha (también de suplementos archivados) o como fuera de pauta si no hay versión. `time_source = registered_at` cuando el usuario no declara hora en un registro de hoy; `unknown` para fechas pasadas sin hora.

### 14.6 Integración nutricional atómica

Una sola RPC de registro maneja los tres modos dentro de la misma transacción y el mismo registro de ledger:
- **Solo suplemento:** solo `supplement_events`.
- **Registrar también como alimento:** bajo el lock 412 de §14.7, inserta la `meal_entry` (con `idempotency_key = 'supp:<operation_id>:<item>'`, cubierta por el índice único existente) con snapshot del alimento escalado por la cantidad consumida (vía equivalencia), `consumed_at` de la hora declarada, `meal_label` derivado del momento, y el `supplement_nutrition_effects (created)`. Los totales los recalcula el trigger existente; no se toca el cálculo. `source_type`: si los lectores Web/Mobile toleran un valor nuevo se agrega `supplement` al CHECK (EXPAND); si alguno es estricto, `manual` + `source_note`. F1.1 lo verifica antes de elegir. Errores de Nutrición (p. ej. `DAY_HAS_HISTORICAL_SUMMARY`) abortan todo y se devuelven como 409.
- **Ya lo registré en una comida:** el cliente elige la `meal_entry` del día por ID; se guarda efecto `linked`; ningún cambio de macros. Sin coincidencia por nombre.

Deshacer/corregir: el efecto `created` se revierte (soft delete de la `meal_entry`) o se reescala solo si `meal_entries.updated_at = meal_updated_at_snapshot`; si otro cliente la editó ⇒ 409 `SUPPLEMENT_NUTRITION_CHANGED`, sin tocar la comida. El efecto `linked` solo se desvincula. Si la comida desapareció (`meal_entry_id null` o `deleted_at`), el vínculo se muestra como «comida no disponible» sin recrear macros. El grupo (§5.2) nunca crea aportes: los ítems vinculados en un grupo se registran como «solo suplemento» y se indica en la hoja, o se excluyen si el usuario lo configuró así; decisión de UI en F1.2.

### 14.7 CAS, idempotencia, concurrencia y Deshacer (C4)

**Locks (orden verificado contra el código).** Hoy los escritores de producto toman `412` (mutex de ledger/Nutrición) y luego `413` (configuración/plan); la eliminación de cuenta respeta ese orden. Entrenar usa su propio lock `771923` (`lock_training_user_mutations`) y no toma `412`. Todas las RPCs de Suplementos toman **solo `412`** al inicio y después bloquean filas (`FOR UPDATE`): suplemento → versión → eventos del slot/fecha → `meal_entries` afectadas. No toman `413` ni `771923`: el orden propuesto evita introducir un ciclo por esos locks; no demuestra ausencia general de deadlocks por filas, FKs o triggers. Validar en las pruebas locales de F1.1 antes de acreditar la implementación. Consecuencia: todas las escrituras de Suplementos y de comidas de un mismo usuario quedan serializadas; las de Entrenar no.

**Orden dentro de cada RPC (igual que `mobile_mutate_manual_meal`):** lock `412` → insertar/bloquear fila de ledger → si el hash difiere, `IDEMPOTENCY_KEY_REUSED` → si está `completed`, devolver el recibo guardado **sin reevaluar nada** → validar precondiciones → escribir → completar el ledger. Todo en una transacción.

**Precondición verificable: revisión por ocurrencia.** `expectedState` no alcanza. `GET /supplements/days/[date]` devuelve para cada ocurrencia un `revision` opaco = hash del servidor sobre: `schedule_version_id`, `slot_key`, dosis y unidad del slot, los `(id, updated_at, voided_at)` de todos sus eventos de esa fecha y, solo para slots condicionales, `contextRevision`. `contextRevision` = hash de contexto efectivo + fuente, `updated_at` de la fila manual, `gym_override` y `(id, status, updated_at)` de las sesiones del día. Además se devuelve `scheduleRevision` por suplemento (versión vigente + `supplements.updated_at`).
- Cada ítem de registro, skip o corrección envía el `revision` que vio. La RPC recalcula el hash bajo `412` y, si no coincide, aborta todo con 409 `SUPPLEMENT_DAY_CHANGED` + fecha. Es por ocurrencia, no por lectura completa: un cambio en otro suplemento no invalida el grupo.
- **Dos parciales concurrentes:** ambos leen el mismo `revision`; el primero escribe y cambia el conjunto de eventos; el segundo, serializado por `412`, recalcula otro hash y recibe conflicto. Ninguno se pierde ni se suma a ciegas.
- **Pauta cambiada** entre lectura y escritura: cambia `schedule_version_id`/dosis ⇒ conflicto.
- **Contexto de Nutrición** (`gym_override`): sus escrituras toman `412`, así que quedan serializadas y se detectan.
- **Contexto de Entrenar:** una sesión iniciada en paralelo no está serializada (otro lock). Garantía demostrable: la escritura valida contra el contexto visible en su transacción; si una sesión se confirma después, el contexto efectivo se recalcula al leer (§14.3) y el evento conserva su snapshot. No se corrompe ni se pierde ningún dato; a lo sumo una ocurrencia cambia de elegibilidad después, igual que si la sesión se hubiera iniciado un minuto más tarde. No se toma `771923` para no acoplar Suplementos al lock de Entrenar.
- **Grupo stale:** si cualquier ítem tiene `revision` distinto, nada se escribe (todo o nada); el cliente refresca y recalcula «Registrar N».

**CAS de entidades:** catálogo por `supplements.updated_at` (`SUPPLEMENT_CHANGED`); eventos por `updated_at` (`SUPPLEMENT_EVENT_CHANGED`); contexto manual por `updated_at` (`SUPPLEMENT_CONTEXT_CHANGED`); comida propia por `meal_updated_at_snapshot` (`SUPPLEMENT_NUTRITION_CHANGED`).

**Idempotencia:** `idempotencyKey` en el cuerpo; ledger `mobile_idempotency_keys` con `expires_at = 'infinity'` (como Nutrición; nunca los 30 días de Entrenar), `request_hash` y replay `replayed: true`. Operaciones: `supplements.definition.{create,edit,reorder,archive,restore,delete}.v1`, `supplements.schedule.change.v1`, `supplements.events.register.v1` (1..N ítems), `supplements.event.correct.v1`, `supplements.operation.undo.v1`, `supplements.context.set.v1`. Cada operación registra en `supplement_operation_resources` los suplementos que tocó (para §14.8).

**Deshacer y corrección:** Deshacer actúa por `operation_id` y anula (`voided_at`) solo los eventos de esa operación cuyo `updated_at` sigue siendo el del recibo; si alguno cambió (otra corrección, otro cliente) ⇒ conflicto y no se anula nada. Revertir un «Hoy no» = anular el skip. Si la operación creó una comida, se aplica §14.6 con la `meal_entry` bloqueada `FOR UPDATE` bajo `412`. No se borran filas.

**Cliente:** repositorio de intención persistida + controlador pending/uncertain/conflict/confirmed (patrón de `meal-controller.ts`), sin reintento automático. Una intención incierta se recupera reenviando la misma clave; el replay devuelve el resultado original aunque el día haya cambiado. Cambiar fecha o cuenta no traslada intenciones pendientes.

### 14.8 RLS, ownership, archivo, restauración y eliminación definitiva (C5)

- Identidad solo de `auth.uid()`; RPCs `SECURITY DEFINER`, `search_path=''`, `grant execute` a `authenticated`, nunca `service_role` en cliente. FKs compuestas con `user_id` + trigger de dueño para `meal_entries`.
- Archivo/restauración según §14.5; archivados visibles en historial y en fechas pasadas.

**Eliminación definitiva (S3, E2=A).** RPC `supplements.definition.delete.v1` con confirmación explícita (`confirmation` = nombre actual) y CAS por `supplements.updated_at`. En una transacción, bajo `412`:
1. Borra en cascada versiones, slots, eventos y `supplement_nutrition_effects` del suplemento. **No toca `meal_entries`** (ni propias ni vinculadas); quedan como comidas independientes y sus totales no cambian.
2. **No borra filas del ledger.** Busca en `supplement_operation_resources` todas las operaciones (individuales, de grupo o multi-suplemento, incluida la de creación) que tocaron ese suplemento y **redacta** su recibo: `response_status = 409`, `response_body = {"error":"SUPPLEMENT_DELETED"}`; conserva `state = completed`, `request_hash`, `operation` y la clave. Luego borra las filas de `supplement_operation_resources` de ese suplemento.
3. Guarda en el ledger el recibo de la propia eliminación: `{status:"deleted", supplementId}`, sin nombre ni cantidades.

Garantías resultantes:
- **Replay de una operación anterior** (creación, registro, grupo, undo) con su clave original: el ledger sigue `completed`, así que devuelve `SUPPLEMENT_DELETED` sin reevaluar. No resucita el suplemento ni crea otra comida. En un grupo que también tocó otros suplementos, todo el recibo queda redactado: el grupo ya se aplicó, el cliente solo refresca; nada se repite.
- **Respuesta perdida de un registro que creó comida:** replay ⇒ `SUPPLEMENT_DELETED`; la comida ya creada se conserva una sola vez. Además, la `meal_entry` creada por Suplementos lleva `meal_entries.idempotency_key = 'supp:<operation_id>:<item>'`, cubierto por el índice único existente `(user_id, idempotency_key)`, como segunda barrera contra duplicados.
- **Nueva intención con clave nueva** sobre el suplemento borrado ⇒ 404 `NOT_FOUND`; nada se crea.
- **Reintento de la eliminación:** misma clave ⇒ replay `{status:"deleted"}`; clave nueva y suplemento inexistente ⇒ 404, que el cliente trata como ya eliminado (mismo criterio que la eliminación de cuenta).
- **Privacidad:** no quedan nombre, cantidades ni unidades en `response_body`. Riesgo residual: `request_hash` es SHA-256 del cuerpo normalizado, solo accesible en la base (sin políticas RLS), y no es reversible salvo por diccionario con acceso privilegiado; se acepta igual que en Nutrición.
- **Por qué no es un cambio material:** no altera el esquema ni la semántica del ledger compartido (`mobile_idempotency_keys`); solo reescribe recibos propios de operaciones `supplements.*` desde una RPC del mismo dominio y agrega una tabla índice propia. Si F1.1 demuestra que algún lector general del ledger depende del `response_body` original, se detiene la eliminación definitiva y se eleva.

`supplement_operation_resources(user_id, operation, idempotency_key, supplement_id)`, PK compuesta, FK al ledger `(user_id, operation, idempotency_key)` con cascada, RLS sin políticas (como el ledger). `supplement_day_contexts` no depende de un suplemento y se conserva. Pruebas solo con datos sintéticos locales.

- Borrado de cuenta: agregar las tablas a la lista explícita de `ownlevel_private.delete_account`, antes de `meal_entries`. Telemetría/logs: sin nombres ni cantidades.

### 14.9 Contratos Mobile API v1 (candidatos)

Bajo `src/app/api/mobile/v1/supplements/`, con `handleMobileAuthenticatedRequest`/`handleMobileMutationRequest`, envoltorio de errores existente y códigos 409 nuevos (`SUPPLEMENT_CHANGED`, `SUPPLEMENT_DAY_CHANGED`, `SUPPLEMENT_EVENT_CHANGED`, `SUPPLEMENT_CONTEXT_CHANGED`, `SUPPLEMENT_NUTRITION_CHANGED`, `SUPPLEMENT_SCHEDULE_DAY_OBSERVED`, `SUPPLEMENT_DELETED`) agregados en `auth.ts`, `contracts.ts` y en el cliente (`client.ts`, `results.ts`).

| Método y ruta | Uso |
| --- | --- |
| `GET /supplements` | Catálogo (activos y archivados), versiones vigentes y futuras, slots, `updatedAt`. |
| `POST /supplements`, `PATCH /supplements/[id]`, `POST /supplements/order` | Crear, editar metadatos, ordenar. |
| `POST /supplements/[id]/schedule` | Nueva versión de pauta con `effectiveFrom`. |
| `POST /supplements/[id]/archive`, `/restore`, `DELETE /supplements/[id]` | Archivo, restauración, eliminación definitiva confirmada. |
| `GET /supplements/days/[date]` | Contexto efectivo con fuente y `contextRevision`, `scheduleRevision` por suplemento, ocurrencias con estado y `revision` (§14.7), eventos, adicionales, resumen `{scheduled, resolved, consumed, partialOpen, skipped}` o `scheduled: null` sin pauta. Una sola lectura por día. |
| `POST /supplements/days/[date]/events` | Registro 1..N (individual, grupo, adicional, skip); cada ítem lleva `revision` de su ocurrencia (o `scheduleRevision` si es adicional) y modo nutricional. |
| `PATCH /supplements/events/[id]`, `POST /supplements/operations/[operationId]/undo` | Corrección y Deshacer. |
| `PUT /supplements/days/[date]/context` | Contexto manual (`training|rest|null`). |
| `GET /supplements/[id]/history?from&to` | F1.3: eventos y ocurrencias derivadas por período (máx. 366 días). |

Rendimiento: Inicio lee `GET /supplements/days/[hoy]` como familia secundaria, sin bloquear el resto; nada se consulta por fila. La derivación de estados es una función pura compartida (`src/lib/supplements/`) usada por el servidor y probada de forma aislada.

### 14.10 Reutilización y archivos afectados

- **Backend (F1.1):** migración nueva `supabase/migrations/<ts>_supplements_expand.sql` (tablas, RLS, RPCs, alta en `delete_account`, CHECK de `source_type` si corresponde); `src/lib/supplements/` (contrato, parser, derivación de estados/cobertura); `src/lib/mobile-api/supplements-*.ts` (servidor y contrato); rutas en `src/app/api/mobile/v1/supplements/**`; códigos en `src/lib/mobile-api/auth.ts` y `contracts.ts`; documento `docs/mobile/supplements-api.md`.
- **iOS (F1.2):** `apps/mobile/src/supplements/**` (repositorio de intención, controlador, hoja rápida, administración, editor de pauta), `apps/mobile/src/api/{client,results,confirmed-read-cache}.ts` (familia/dominio/códigos), `apps/mobile/src/home/home-dashboard.tsx` (sección condicional), pantalla de Nutrición (apartado y acceso), rutas Expo Router nuevas. Reutilizar `TransientNotice`, `LinkRow`, `AppText`, hojas y selector de fecha existentes; sin dependencias nuevas.
- **F1.3:** `progress-explore-contract.ts`, `progress-explore.ts`, `apps/mobile/src/progress/explore-model.ts` y ficha individual.
- **Web:** sin cambios de UI. Solo verificar que el valor de `source_type` y las comidas creadas por Suplementos no rompan lectores Web (regresión).

### 14.11 Decisiones confirmadas por el Product Owner — 15/12/2026

- **E1 = A (aprobada):** contexto manual independiente de Suplementos (`supplement_day_contexts`). Consultar sesiones reales y `gym_override = true` como evidencia, sin escribir en Entrenar ni cambiar los objetivos calóricos de Nutrición. Se descarta B.
- **E2 = A (aprobada):** la eliminación definitiva conserva las comidas creadas y vinculadas como registros nutricionales independientes; nunca borra ni modifica `meal_entries` ni altera sus totales. Se descarta B. Se mantiene archivo por defecto y confirmación separada para eliminación irreversible.

**Estado de Dirección: producto y diseño documental F1.0 aprobados.** Los cinco requisitos históricos siguientes fueron resueltos en el HEAD revisado `87bf913`; conservarlos como trazabilidad. Integración de #770 condicionada a los checks del HEAD final. No autoriza F1.1, código, migraciones, builds ni producción.

#### Requisitos de revisión técnica previos a integrar (Dirección)

- **C1 — Elegibilidad:** corregir §14.3: el contexto resuelto training incluye sesión real, selección manual training o gym_override positivo cuando no haya fuente superior; rest manual únicamente si no prevalece una sesión real. Distinguir desconocido, contexto efectivo y snapshot. Ejemplificar sesión descartada y contradicciones sin escribir en Nutrición.
- **C2 — Pauta del día con eventos:** definir cómo preservar las ocurrencias, dosis objetivo, unidades, versiones y denominadores ya utilizados si se cambia una pauta con vigencia hoy. Preferir mañana o impedir la vigencia hoy cuando existan eventos activos, salvo una regla explícita que preserve íntegramente la historia. Precisar casos con parciales, skips, correcciones, slots retirados y versiones futuras. No reinterpretar silenciosamente consumos ni denominadores confirmados.
- **C3 — Alta retrospectiva:** resolver contradicción entre effective_from pasado y «sin generar obligaciones anteriores» en §14.5/14.2. Separar fecha de inicio de obligaciones de posibilidad de registrar un consumo anterior fuera de pauta, o exigir fecha actual/futura para alta y permitir retroactivo explícito. No rellenar días ni generar deuda histórica por registrar una toma previa.
- **C4 — Concurrencia:** expectedState por sí solo no basta (dos parciales pueden mantener el mismo estado). Definir precondición verificable para versión de pauta, slot/dosis, cantidad acumulada, skips y contexto efectivo/revisión; controlar cambios de contexto provenientes de Entrenar y Nutrición y órdenes de locks para suplemento y nutrición. CAS/lock y validación final en una transacción; replay de la misma clave no reevalúa el efecto. Casos: parciales concurrentes, pauta/contexto cambiados, grupo stale, undo/corrección con edición ajena. Aclarar si la revisión/token es por ocurrencia o lectura y qué garantías son demostrables con el código vigente.
- **C5 — Eliminación/replay:** no borrar la protección idempotente de operaciones que podrían volver a producir efectos o resucitar datos. Revisar ledger real, incluyendo operaciones de grupo/multirecurso y recibos de creación. Proponer mecanismo de recibo mínimo/tombstone/redacción que bloquee replay peligroso, no exponga nombre/cantidad eliminados y conserve comidas independientes. Definir semántica de reintento de eliminación, de registro anterior y de respuesta perdida; garantizar que ninguna comida conservada se duplica. Si el ledger actual no permite hacerlo sin cambio material, elevar alternativa acotada antes de implementación; no certificar viabilidad sin evidencia.

Añadir casos de prueba candidatos explícitos para C1–C5 y reconciliar las secciones afectadas. Mantener las alternativas históricas fuera de la dirección vigente. No es necesario ejecutar tests por el mero cambio documental; no afirmar pruebas de implementación realizadas.

#### Resolución de C1–C5 (15/12/2026, revisión documental aceptada por Dirección)

- **C1 → §14.3:** tabla de prioridad del contexto efectivo, diferenciado de desconocido y del snapshot. Incluye `gym_override = true` como evidencia de entreno de prioridad 3, descanso manual solo sin sesión real y ejemplos de sesión descartada y de contradicciones. Nunca escribe en Nutrición ni en Entrenar.
- **C2 → §14.5:** no se permite una versión con vigencia hoy si hoy ya tiene cualquier evento activo del suplemento (409 `SUPPLEMENT_SCHEDULE_DAY_OBSERVED`; el cliente propone mañana). Versiones inmutables + `effective_from ≥ hoy` ⇒ ningún día observado cambia de versión, dosis, unidad ni slots. Se cubren parciales, skips, correcciones, slots retirados y versiones futuras.
- **C3 → §14.5:** alta solo con `effective_from ≥ hoy`; los consumos previos se registran como fuera de pauta explícitos, sin versiones, obligaciones ni relleno.
- **C4 → §14.7:** `revision` por ocurrencia (hash de versión, slot, dosis, unidad, eventos y, si es condicional, contexto), recalculado bajo el lock 412 en la misma transacción; replay antes de validar. Orden de locks verificado contra las migraciones: Suplementos solo `412` y luego filas. Nutrición queda serializada; Entrenar no (lock `771923` propio). Se declara la garantía que se puede demostrar.
- **C5 → §14.8:** sin borrar filas del ledger; redacción a `SUPPLEMENT_DELETED` de todos los recibos de operaciones que tocaron el suplemento, localizados con `supplement_operation_resources` (cubre grupos y operaciones multi-suplemento). La `meal_entry` creada lleva `idempotency_key` propia como segunda barrera contra duplicados. Se define la semántica de reintento y de respuesta perdida.
- **Sin elevación:** ninguna solución cambia el esquema ni la semántica de tablas compartidas, ni introduce dependencias o servicios. Hay un punto condicionado a F1.1: si algún lector general del ledger dependiera del `response_body` original, se detiene la eliminación definitiva y se eleva (§14.8).

Decisiones técnicas candidatas tomadas sin elevar: fecha civil Córdoba; contexto por prioridad (§14.3); vínculo a comida completa; grupo todo o nada; `effective_from ≥ hoy` para alta y cambios, sin vigencia hoy si hay eventos (§14.5); `numeric(14,4)`; Inicio como sección fija condicional; Deshacer por anulación lógica; revisión por ocurrencia y lock 412 (§14.7); redacción de recibos al eliminar (§14.8).

#### Cierre de Dirección y condiciones de implementación

Se acepta la resolución documental C1–C5, sin nuevas decisiones de producto. El orden de locks y el ledger fueron contrastados por Claude en lectura; Dirección revisó el contrato del PR, no ejecutó SQL ni reprodujo concurrencia. Al autorizar F1.1, verificar el código real de cada RPC/lector antes de certificar garantías. Mantener una lectura coherente de contexto/revisión/snapshot en cada escritura; Entrenar no se serializa y la elegibilidad puede cambiar posteriormente sin borrar hechos. La redacción de recibos debe ser atómica con la eliminación, conservar barreras de replay, usar un error compatible con el envoltorio API y tratar `SUPPLEMENT_DELETED` como terminal (refrescar, nunca reenviar con clave nueva). Proteger grupos multi-recurso: no permitir Deshacer parcialmente una operación cuyo recibo fue redactado; definir conflicto explícito. Comprobar índice/semántica de idempotencia de comidas y ausencia de duplicados aun con respuesta perdida. Si no se cumplen estas garantías, detener la eliminación definitiva y elevar; archivo/restauración no equivalen a borrado. No ejecutar eliminación real ni ampliar el ledger compartido por esta aprobación. Los riesgos de Córdoba y crecimiento/hash del ledger quedan documentados, no resueltos.

### 14.12 Incrementos, dependencias y riesgos

| Incremento | Contenido | Depende de |
| --- | --- | --- |
| F1.1a | Migración EXPAND (tablas, RLS, RPCs de catálogo/pauta/eventos/contexto/undo/eliminación), lecturas, derivación pura, pruebas SQL/API. Sin modo «crear alimento». | Cierre técnico F1.0 tras C1–C5 y autorización específica de F1.1 (E1/E2 ya aprobadas). Supabase local OWNLEVEL. |
| F1.1b | Efectos nutricionales `created|linked` en la RPC de registro + pruebas de atomicidad/replay/concurrencia con el lock 412; verificación de `source_type` en lectores Web/Mobile. | F1.1a. Puede ir en el mismo PR si el diff es revisable; separar solo por frontera transaccional real. |
| F1.2 | ADOPT iOS: Inicio B, apartado Nutrición, hoja rápida, grupo, retroactivo, administración, pauta, archivo/restauración/eliminación, modos nutricionales. | F1.1 desplegado (Web/API) antes de usar en dispositivo. |
| F1.3 | Ficha individual, calendario, Explorar `supplement.<uuid>`, cobertura y A/B. | F1.2. |

Riesgos: (1) crecimiento del ledger con `expires_at = infinity` (ya ocurre en Nutrición; sin job de limpieza); (2) zona horaria fija Córdoba para usuarios fuera de Argentina; (3) `source_type` nuevo puede romper un lector estricto (mitigado por verificación previa); (4) contexto derivado al leer puede cambiar denominadores pasados si se descarta una sesión (comportamiento esperado, documentado en UI); las escrituras de Entrenar no se serializan con las de Suplementos (§14.7), sin pérdida de datos; (5) despliegue: la API debe estar en Vercel antes de ADOPT; clientes viejos no se ven afectados (todo aditivo).

### 14.13 Plan de pruebas

- **SQL/RLS (Supabase local, datos sintéticos):** lectura cruzada entre cuentas bloqueada; FKs compuestas rechazan IDs ajenos; escritura directa a tablas denegada; no solapamiento de versiones bajo concurrencia; índice único de skip; `log_date` futura rechazada; eliminación definitiva no toca `meal_entries`; `delete_account` limpia todo.
- **Dominio (puro):** los casos mínimos de §11 (dos tomas por día, parcial + restante omitido, dosis superior, adicional, pauta vieja vs nueva, desconocido → descanso → entreno, sesión descartada, archivo/restauración, cambio de unidad sin equivalencia, período sin datos ⇒ `null`).
- **API:** replay idéntico, clave reutilizada con otro cuerpo, grupo con un ítem ya resuelto (nada escrito), undo con evento modificado (conflicto), modo «crear alimento» con respuesta perdida (una sola comida), comida editada por otro cliente antes del undo, día con resumen histórico, 0 kcal rechazado.
- **Regresión:** totales de `day_logs` iguales a la suma de `meal_entries` canónicas; lectores Web de comidas con el nuevo `source_type`; `npm run validate` en Mobile y validaciones Web aplicables.
- **Mobile:** controlador (pending/uncertain/conflict), cambio de fecha/cuenta con intención pendiente, lectura de Inicio sin bloqueo. QA física diferida, no acreditada.

Casos candidatos explícitos para C1–C5 (a implementar en F1.1/F1.2; ninguno ejecutado todavía):

| Req. | Caso | Resultado esperado |
| --- | --- | --- |
| C1 | Sesión `completed` + descanso manual | Efectivo `training · sesión`; la fila manual se conserva; slot `rest` no elegible. |
| C1 | Sesión descartada después de un consumo de slot `training`, sin otra fuente | Efectivo desconocido; consumo conservado con snapshot, contado como adicional; denominador sin esa ocurrencia. |
| C1 | `gym_override = true` sin sesión ni manual / con descanso manual | `training · Nutrición` / `rest · manual`; `day_logs` sin escrituras. |
| C1 | `gym_override = false`, sin otras fuentes | Desconocido (no descanso). |
| C2 | Cambio con vigencia hoy y un parcial, skip o adicional hoy | 409 `SUPPLEMENT_SCHEDULE_DAY_OBSERVED`; con vigencia mañana se acepta y hoy conserva versión, dosis y unidad. |
| C2 | Cambio con vigencia hoy sin eventos hoy | Aceptado; hoy usa la nueva versión. |
| C2 | Slot retirado; corrección de un evento de ayer tras el cambio | Ocurrencias pasadas intactas; la corrección se evalúa contra la versión de ayer. |
| C2 | Dos cambios futuros seguidos | La segunda reemplaza a la primera; nunca hay solapamiento. |
| C3 | Alta con `effective_from` pasado | Rechazada. Consumo previo como fuera de pauta: suma cantidad y días con consumo, sin ocurrencias ni denominador. |
| C4 | Dos parciales concurrentes con el mismo `revision` | Uno confirmado; el otro 409 `SUPPLEMENT_DAY_CHANGED`; total sin duplicar. |
| C4 | Grupo con un ítem cuyo `revision` cambió (pauta, evento o contexto de Nutrición) | Nada escrito; 409 con fecha. |
| C4 | Replay de un registro tras cambiar el día | Devuelve el recibo original sin reevaluar ni escribir. |
| C4 | Undo con evento corregido por otro cliente / comida propia editada | Conflicto; nada anulado; comida intacta. |
| C4 | Registro de Suplementos en paralelo a una comida o a la eliminación de cuenta | Serialización esperada por `412`, sin deadlock en las pruebas concurrentes (orden `412` → filas); verificar también FKs/triggers y eliminación de cuenta. |
| C5 | Replay de creación, de registro con comida creada y de grupo multi-suplemento tras eliminar | `SUPPLEMENT_DELETED`; sin resurrección ni comida nueva; el recibo no contiene nombre ni cantidades. |
| C5 | Reintento de eliminación con la misma clave / con clave nueva | `{status:"deleted"}` / 404 tratado como eliminado. |
| C5 | Eliminación con comidas creadas y vinculadas | `meal_entries` y totales de `day_logs` idénticos antes y después. |
| C5 | Inserción directa repetida de la `meal_entry` con la misma `idempotency_key` | Rechazada por el índice único existente. |

### 14.14 Implementación F1.1a — 15/12/2026

**Estado:** implementado en PR borrador de #774 sobre `main` `6938089`. No está integrado, ni aplicado en remoto, ni desplegado. Sin iOS, build, instalación ni QA física. El contrato está en [supplements-api.md](../../mobile/supplements-api.md).

**Entregado:**
- **Migración** `supabase/migrations/20261215120000_supplements_expand.sql` (EXPAND aditivo, sin columnas en tablas existentes ni extensiones): seis tablas, RLS de solo lectura propia, FKs compuestas con `user_id`, siete RPC `SECURITY DEFINER` con `search_path=''`, helpers privados sin `EXECUTE` para clientes y alta en `delete_account` antes de `meal_entries`.
- **Rollback conservador:** `supabase/rollbacks/supplements_expand_disable.sql` revoca el acceso y conserva los datos.
- **Mobile API v1:** 11 rutas bajo `src/app/api/mobile/v1/supplements/**`, con `supplements-contract.ts` y `supplements-server.ts`; el servidor transmite el recibo de la RPC.
- **Derivación pura** compartida en `src/lib/supplements/derive.ts`.
- **Códigos 409** agregados en `auth.ts` y `contracts.ts`.

**Evidencia (Supabase local descartable `ownlevel-receipt-*`, CLI 3.0.0, PostgreSQL 17.11):**
- Se aplicaron las 102 migraciones de `main` sobre una base nueva y después esta. Solo datos sintéticos, sin URLs remotas.
- `src/lib/mobile-api/supplements.local.test.ts`: 12/12 casos en `1dbf9bc` (16/16 tras la revisión) sobre Auth, PostgREST y rutas HTTP reales.
- Cobertura de esos 12 casos:
  - ACL/RLS, separación de cuentas y FK cruzada rechazada.
  - C3, C2 (incluidos versiones futuras, solapamiento, slot retirado y corrección de ayer) y C1 (incluidos sesión, descarte, manual, `gym_override` y ninguna escritura en `day_logs`/Entrenar).
  - C4: parciales concurrentes, grupo desactualizado, replay tras cambios y `gym_override` concurrente.
  - Hoy no, restante omitido, corrección y Deshacer; archivo y restauración.
  - C5/E2: replays de creación y de grupo multi-suplemento, Deshacer parcial bloqueado, comidas y totales idénticos, recibos sin nombre ni cantidades.
  - Escrituras paralelas con comidas sin deadlock, borrado de cuenta y API HTTP.
- `src/lib/mobile-api/supplements.test.ts` y `src/lib/supplements/derive.test.ts` corren en CI: 32 tests.

**Ajustes respecto del preflight, resueltos sin elevar porque ninguno cambia producto ni tablas compartidas:**
1. **`gym_override` no se escribe bajo 412.** Web lo actualiza directo (`src/lib/nutrition/product.ts`). Para mantener el contexto coherente, cada registro toma `FOR SHARE` sobre la fila de `day_logs` del día. Probado: una escritura concurrente se serializa y se detecta como `SUPPLEMENT_DAY_CHANGED`. Además, el CHECK existente solo admite `gym_override` en `null` o `true`: el caso «false» de §14.3 no existe y se trata como desconocido.
2. **`scheduleRevision`** = versión vigente + estado de archivo. No incluye `updated_at`, para que renombrar o reordenar no invalide un registro.
3. **Archivo sin días vividos:** si la última configuración no tiene días vividos antes del corte, se conserva como versión inactiva de rango vacío (`effective_to = effective_from`), que nunca rige ni se solapa. La restauración la reusa con los mismos `slot_key` y la retira.
4. **`operation_size` por evento:** Deshacer exige que existan todos los eventos de la operación. Así nunca deshace a medias un grupo del que se eliminó un suplemento: responde `SUPPLEMENT_DELETED`. Tampoco deja un `skip_remainder` sin consumo positivo.
5. **Alcance de Deshacer en F1.1a:** operaciones de registro (consumo, Hoy no, restante, grupo). Una corrección se revierte corrigiendo otra vez.
6. **Fuera de F1.1a:** se omiten `food_id`/`food_snapshot` y la tabla `supplement_nutrition_effects`. Llegan en F1.1b como EXPAND propio.
7. **Detalles de contrato:**
   - El contexto manual solo acepta fechas ≤ hoy.
   - El orden valida la lista completa (sin CAS por ítem y sin tocar `updated_at`).
   - Las respuestas de replay agregan `replayed: true`.
   - Un registro concurrente con la eliminación de cuenta falla limpio (503, sin datos parciales).

**Condición de §14.8 verificada:** ningún lector general del ledger depende del `response_body`. Todas las RPC existentes leen su propia `operation` exacta y ningún código TS consulta `mobile_idempotency_keys`. La eliminación definitiva queda habilitada en la API.

**No certificado:** ausencia general de deadlocks; serialización con Entrenar (no ocurre, por diseño); comportamiento en remoto o con volumen real; QA física.

**Correcciones de la revisión de Dirección (HEAD `1dbf9bc`, mismo PR):**
1. **Claves de toma:** se validan contra las tomas del suplemento previas al cambio, antes de reemplazar versiones. Siguen siendo válidas la toma de una pauta que empezó hoy sin eventos y la de una versión futura que el cambio reemplaza. Una clave ajena sigue rechazada (`INVALID_SLOT_KEY`).
2. **Día observado:** cualquier evento del suplemento ese día, también anulado. El anulado conserva versión y slot como trazabilidad, así que la pauta de ese día no se reemplaza y el corte pasa a mañana (`SUPPLEMENT_SCHEDULE_DAY_OBSERVED` en cambios; archivo y restauración cortan desde mañana). Esto ajusta C2 de §14.5, donde decía «eventos activos». La secuencia registrar → deshacer → cambiar, archivar o restaurar ya no llega a `SUPPLEMENT_SCHEDULE_INVARIANT`.
3. **Orden:**
   - Tiene precondición `expectedOrderRevision`: hash de `(id, sort_order)` de todos los suplementos, devuelto por el catálogo y por el orden.
   - De dos reordenamientos desde la misma lista, uno recibe `SUPPLEMENT_CHANGED`.
   - Todo recibo, de éxito o de conflicto, indexa los suplementos existentes que menciona o intentó tocar, incluido el orden. Por eso el replay de un orden tras eliminar uno de sus suplementos devuelve `SUPPLEMENT_DELETED`.
   - La protección idempotente no se elimina.
4. **`gym_override` y la creación del día:** `FOR SHARE` solo bloquea un `day_log` existente. Si el día aparece durante el registro, la RPC lo bloquea y recalcula el contexto antes de validar. Web solo activa `gym_override` actualizando un día existente, nunca al crearlo.
   - Límite: un día creado por otra transacción dentro de la ventana del registro no se serializa. El registro se confirma con el contexto que veía, conserva ese snapshot y la elegibilidad y la revisión se recalculan al leer; no se pierde ningún hecho. No se promete serialización universal y no hubo que tocar Web ni el contrato.
5. **Fallos de la suite raíz:** `brand-tokens.test.ts` y `pr73.test.ts` fallan igual en `main` `6938089` limpio (cambio de rama seguro en el checkout único, sin stash, copias ni worktrees). No tienen relación con este PR y no se corrigen acá.

Evidencia: el mismo stack descartable, reanudado sobre sus volúmenes y con la migración reaplicada, pasa `supplements.local.test.ts` 16/16 (4 casos nuevos, uno por punto) y los 32 tests de CI.

**Casos de §14.13 para fases siguientes:**
- **F1.1b:** ejecutados en §14.15.
- **F1.2:** controlador Mobile y cambio de fecha/cuenta con intención pendiente.

### 14.15 Implementación F1.1b — 15/12/2026

**Estado:** implementado en PR borrador de #776 sobre `main` `002d6e8` (F1.1a integrada vía #775). No está integrado, ni aplicado en remoto, ni desplegado. Sin iOS, build, instalación ni QA física. El contrato está en [supplements-api.md](../../mobile/supplements-api.md#integración-nutricional-f11b).

**Entregado:**
- **Migración nueva** `supabase/migrations/20261215180000_supplements_nutrition_expand.sql`. Es aditiva; la migración F1.1a integrada no se modifica.
  - Configuración nutricional por versión de pauta: `nutrition_food_id`, `nutrition_food_snapshot` y `nutrition_quantity_per_unit`, todos o ninguno.
  - Tabla `supplement_nutrition_effects` (`created|linked`, `unique(event_id)`, FK compuesta al evento con cascada, comida con `on delete set null`, trigger de dueño, RLS de solo lectura propia).
  - Helpers privados de escalado, hora y etiqueta.
  - Reemplazo con firma idéntica de las RPC de registro, corrección y Deshacer y de los helpers de pauta y lectura.
- **Apagado:** `supabase/rollbacks/supplements_nutrition_disable.sql`, apagado combinado de F1 (ver §14.16, D3).
- **TS:** tipos de efecto y configuración en la derivación, mensajes de validación nuevos y prueba de transmisión de `DAY_HAS_HISTORICAL_SUMMARY`. Las rutas no cambian: el servidor transmite el recibo de la RPC.

**Decisiones técnicas tomadas sin elevar (ninguna cambia tablas compartidas ni contratos existentes):**
1. **`source_type`:** `nutrition-day-contract.ts`, compartido por el cliente Mobile instalado, rechaza valores desconocidos. Por eso la comida propia es `manual` con `source_note = 'supplement'`, sin tocar el CHECK. Consecuencia aceptada: Nutrición la ve y la edita como una comida manual más, y Suplementos lo detecta por CAS (`meal_updated_at`).
2. **Factor explícito:** `quantityPerUnit` es la cantidad del alimento, en su `servingUnit`, por 1 unidad del suplemento. Se valida contra la versión del alimento que vio el cliente (`mobile_quick_source_version`) y se congela como snapshot. No se usa la `equivalence` de F1.1a para no inferir conversiones entre unidades de texto libre.
3. **Redondeo:** es el mismo de Nutrición para alimento por cantidad. Una toma que redondea a 0 kcal no crea comida (400), porque Nutrición exige `calories > 0`. Un alimento con 0 kcal no se puede vincular en la pauta.
4. **Hora de la comida:**
   - Declarada: `user_declared`.
   - Hoy sin hora: ahora, `registration_now`.
   - Día anterior sin hora: 12:00 de ese día. Reemplazado en §14.16 (D1): procedencia `null`.
   - Etiqueta derivada del momento; adicional = `extra`.
5. **Grupos:** un registro de 2 o más ítems solo admite «solo suplemento» (400 `NUTRITION_GROUP_NOT_ALLOWED`), como pide §14.6. La UI de F1.2 decide cómo informarlo.
6. **Comida faltante:**
   - Deshacer o corregir con la comida propia borrada en Nutrición anula o corrige el evento sin recrearla.
   - Con la comida editada: 409 `SUPPLEMENT_NUTRITION_CHANGED` y no cambia nada.
   - La comida vinculada nunca se toca.
7. **Locks:** todo ocurre bajo 412. Con comida propia, el `day_log` se toma `FOR UPDATE` desde el inicio, sin pasar de `SHARE` a `UPDATE`. El orden de filas es día → suplemento → evento → efecto → comida, igual que Nutrición. La corrección y Deshacer también bloquean primero el día de la comida propia.

**Evidencia:** el mismo stack sintético descartable (`ownlevel-receipt-95b6f608`, sin reconstruir) reaplicando F1.1a y después F1.1b.
- `supplements.local.test.ts`: 16/16, regresión de F1.1a sin cambios.
- `supplements-nutrition.local.test.ts`: 8/8:
  - Configuración: snapshot congelado, `FOOD_CHANGED`, 0 kcal, alimento ajeno y ACL.
  - Crear: escalado, metadatos, respuesta perdida, índice único, totales y lectura por la API Mobile de Nutrición con su contrato estricto.
  - Validaciones sin escritura: grupo, Hoy no, sin configurar, unidad, 0 kcal, `mealId` inválido y resumen histórico.
  - Vincular: comida ajena, de otro día o inexistente rechazada; comida intacta tras corrección y Deshacer; comida borrada se muestra como no disponible.
  - Corrección y Deshacer de la comida propia: reescalado con el snapshot, CAS contra edición en Nutrición, borrado lógico y sin recrear la faltante.
  - Eliminación (E2): comidas y totales idénticos, replay `SUPPLEMENT_DELETED` sin comida nueva.
  - Concurrencia: seis registros con comida en paralelo a seis comidas de Nutrición, sin deadlock y con totales iguales a la suma de comidas.
  - Borrado de cuenta.
- CI: `supplements.test.ts` y `derive.test.ts` pasan 34/34, y `tsc` y eslint quedan limpios.
- La suite raíz completa no se repitió: sus dos fallos preexistentes están en #777.

**No certificado:** ausencia general de deadlocks; comportamiento en remoto o con volumen real; QA física; UI de F1.2.

### 14.16 Revisión Duet de F1.1b — 15/12/2026

**Origen:** auditoría Duet de Dirección sobre HEAD `6ba899f` ([comentario en #778](https://github.com/IS03/Ownlevel/pull/778#issuecomment-7742002706), [artefacto](https://claude.ai/artifact/Jx4XaKNSEA5r2yZB7Uuyjj)). Dirección no ejecutó SQL ni validó runtime. Resuelta en el mismo PR borrador, en la misma migración F1.1b no integrada; la migración F1.1a integrada no cambia.

| Punto | Decisión | Evidencia (stack sintético) |
| --- | --- | --- |
| **D1** hora de la comida propia | La comida sigue la procedencia del evento: declarada → `user_declared`; registrada ahora → instante del registro (`created_at`), `registration_now`; sin hora → 12:00 del mismo día como hora técnica (`consumed_at` es NOT NULL) y `consumed_at_source = null` (permitido por el CHECK; el lector de Nutrición la trata como desconocida). Nunca el reloj de la edición. Comidas vinculadas o editadas fuera no se tocan. | Caso D1: declarar → quitar → redeclarar, hoy y día anterior; cantidades, calorías, hora en Córdoba, totales, CAS siguiente y lectura Mobile de Nutrición. |
| **D2** `mealAvailable` | Comida propia, activa y en el mismo día del evento (join con `day_logs` y dueño). El vínculo histórico se conserva sin duplicar, mover ni recrear. Una comida propia movida o restaurada queda protegida: corregir y Deshacer responden 409. | Caso D2: mover por Web directo bajo RLS y por la RPC Mobile de Nutrición, volver al día, borrar y restaurar, en `created` y `linked`; totales de ambos días. |
| **D3** desactivación | Sin bandera ni apagado parcial: `supplements_nutrition_disable.sql` es el apagado combinado de F1 (siete RPC, tablas propias; sin `DROP`; no toca comidas, ledger ni totales), con reactivación documentada. `supplements_expand_disable.sql` queda como antecedente de F1.1a. | Caso D3: con clientes `authenticated` reales todas las RPC y tablas dan `42501`, ninguna función de Suplementos ejecutable por `anon`/`authenticated`, la ruta Mobile da 503, Nutrición crea y edita (incluida la comida creada), datos y totales intactos; reactivación verificada. |
| **R1** Web directo concurrente | Orden de filas comida → día en corregir, Deshacer y vincular, igual al trigger de composición del día que usan Web y Nutrición: elimina el ciclo identificado sin tocar Web ni infraestructura. `55P03`/`40P01` siguen siendo resultado incierto: rollback completo, sin recibo, 503 y reintento con la misma clave. | Caso R1: sesiones Web bajo RLS sosteniendo el bloqueo de la comida mientras se corrige, deshace y vincula: espera, 409 sin pisar la edición, vínculo sin modificar la comida; `lock_timeout` → `55P03` sin recibo, reintento único y replay; totales coherentes. No certifica ausencia universal de deadlocks. |
| **Configuración** | En un cambio de pauta de un suplemento con alimento, omitir `nutrition` → 400 `NUTRITION_DECISION_REQUIRED`. `{keep: true}` conserva snapshot y factor; `null` quita; objeto reemplaza. Al crear o sin vínculo previo, ausente = solo suplemento (compatible con F1.1a). `FOOD_CHANGED` es conservador (hash de la fila completa: un backfill también invalida la versión vista) y el CAS de la comida también (cualquier `updated_at` distinto es conflicto). | Caso de configuración: omisión rechazada, conservar con el alimento cambiado y desactivado, quitar, omitir sin vínculo, `keep` sin vínculo rechazado. |
| **Equivalencia al cambiar unidad** (revisión focalizada, [comentario](https://github.com/IS03/Ownlevel/pull/778#issuecomment-7744076252)) | `{keep: true}` copiaba el factor sin mirar la unidad: 1 scoop = 30 g pasaba a 30 g de suplemento = 900 g de alimento. Ahora `keep` solo vale con `unit` y `customUnitLabel` idénticos a los de la versión vigente en `effectiveFrom` (la que el cambio reemplaza; la fuente es inequívoca y no se toma una futura); si no, 400 `NUTRITION_UNIT_CHANGED` sin escrituras ni recibo, y hay que quitar o configurar un factor nuevo. Dosis, frecuencia y momento no lo afectan. La omisión también exige decisión si una versión futura que el cambio reemplaza tenía alimento. Sin cambio de contrato material. | Caso nuevo: scoop→g rechazado sin escrituras ni recibo; custom→custom distinto y custom→scoop rechazados; misma etiqueta con espacios normalizada y misma unidad con otra dosis (alimento modificado) válidos; factor nuevo con calorías y macros correctos en una toma de 30 g. |

**Validación:** `supplements.local.test.ts` 16/16 y `supplements-nutrition.local.test.ts` 14/14 (8 previos, uno con la expectativa D1 actualizada, y 6 nuevos), en serie (`--no-file-parallelism`); `supplements.test.ts` + `derive.test.ts` 34/34; `tsc` y eslint limpios. Sin migración remota, despliegue, build, instalación ni QA física. F1.2 no iniciada; #777 sigue separado.


### 14.17 Activación remota del backend F1.1a/F1.1b — 15/12/2026 (#780, Paso B)

Autorización de Dirección: [#780 (comentario)](https://github.com/IS03/Ownlevel/issues/780#issuecomment-7744974363). Solo backend: sin F1.2, build, instalación, QA física ni cambios de producto. No se usó `db push`, no se reparó el historial y no se modificó ningún registro real.

**Estado previo (solo lectura, proyecto `vtxacamtayeqnogxyapd`, PostgreSQL 17.6):**
- main `7b922367`; producción Vercel `gymapp` READY en el mismo SHA (`dpl_58cwcVAShddgy6inPsrGLCe7cNhJ`).
- Sin tablas, funciones ni RPC de Suplementos. `delete_account` con md5 de `prosrc` `752d4ceb0ee5e16d7054d6c664c762bc` (preimagen de F1.1a).
- Historial: **87** migraciones, última `20261127091954`. Corrección: el informe del Paso A decía 88; fue un error de conteo mío, no deriva (87 en `list_migrations`, en `schema_migrations` y en la lista local; 87 versiones únicas).
- Dependencias verificadas compatibles: ledger `mobile_idempotency_keys`, `meal_entries` (columnas, CHECK, índice único, triggers, ACL), `foods`, `day_logs`, `workout_sessions`, `get_or_create_day_log`, `mobile_quick_source_version`, esquema `ownlevel_private`, `pgcrypto`.
- Conteos agregados previos (sin filas de usuario): `meal_entries` 1182, `day_logs` 178, `mobile_idempotency_keys` 1486, `auth.users` 2.
- Respaldo/PITR: **no verificado** por esta vía ni acreditado; no se presenta como existente.

**Aplicación (`apply_migration`, en orden, cada una verificada antes de seguir):**

| Migración local | Versión remota real | Nombre |
|---|---|---|
| `20261215120000_supplements_expand.sql` (F1.1a) | `20261215181257` | `supplements_expand` |
| `20261215180000_supplements_nutrition_expand.sql` (F1.1b) | `20261215181557` | `supplements_nutrition_expand` |

La versión remota la estampa `apply_migration` con la hora de aplicación; difiere del prefijo local igual que las demás migraciones aplicadas por esta vía (práctica previa, no deriva). Ambas respondieron `success`, sin error ni reintento. Historial posterior: 89 migraciones, última `20261215181557`.

**Verificación posterior (solo metadatos, sin escrituras):**
- Siete tablas con RLS activo: `supplements`, `supplement_schedule_versions`, `supplement_slots`, `supplement_events`, `supplement_day_contexts`, `supplement_nutrition_effects` (SELECT propio para `authenticated`, política `*_select_own`) y `supplement_operation_resources` (RLS sin política y sin grants a clientes: acceso solo por RPC). Ningún `INSERT/UPDATE/DELETE` para `anon` ni `authenticated`.
- Siete RPC `SECURITY DEFINER` con `EXECUTE` solo para `authenticated` (y `service_role`/`postgres`); `anon` y `public` sin acceso.
- 34 funciones privadas (`ownlevel_private.supp_*`, `supplement_*`): 0 ejecutables por `anon` o `authenticated`.
- Triggers `supplement_versions_no_overlap` y `supplement_nutrition_effects_owner`; columnas `nutrition_*` en versiones.
- Exactitud de la transcripción: `md5(prosrc)` remoto idéntico al cuerpo extraído de los archivos locales en las 34 funciones de F1.1a (todas) y las 16 de F1.1b (las que esta migración crea o reemplaza). `delete_account` ahora `8b63e33460e6feb580dac100b3fa8790` (incluye la limpieza explícita de `supplements` y `supplement_day_contexts`; coincide con el cuerpo local).
- Datos intactos: las tablas de Suplementos tienen 0 filas; `meal_entries` 1182, `day_logs` 178, `mobile_idempotency_keys` 1486, `auth.users` 2 (iguales al estado previo).
- Advisors de seguridad: sin hallazgos nuevos distintos del patrón vigente: `authenticated_security_definer_function_executable` (WARN) para las siete RPC nuevas, igual que las RPC Mobile existentes y deliberado (identidad por `auth.uid()`); `rls_enabled_no_policy` (INFO) para `supplement_operation_resources`, intencional. `auth_leaked_password_protection` es preexistente y ajeno.
- Vercel: producción READY en `7b922367`; no se desplegó nada manualmente. Humo anónimo sin escrituras: `GET /api/mobile/v1/supplements` y `GET /api/mobile/v1/supplements/days/2026-12-15` en `www.ownlevel.fit` responden 401 `UNAUTHORIZED` (la ruta está desplegada).

**No verificado / límites:** un 401 anónimo no prueba RLS ni RPC con sesión; no hubo prueba autenticada ni escrituras de ejemplo en producción (no se crearon datos). Respaldo/PITR no acreditado. Sin QA física, build ni instalación. F1.2 no iniciada. Apagado disponible y no destructivo: `supabase/rollbacks/supplements_nutrition_disable.sql` (F1 completa); `delete_account` no debe volver a la preimagen mientras existan tablas o datos de F1.

### 14.18 Implementación F1.2a — Administración de Suplementos en iOS — 15/12/2026 (#782)

Alcance autorizado por [#782](https://github.com/IS03/Ownlevel/issues/782): solo la administración del catálogo en iOS sobre el backend ya activado (§14.17). **No incluye** (es F1.2b): resumen diario interactivo, hoja rápida, Inicio, grupos, contexto del día ni escrituras de tomas. Sin cambios de backend, Web, Expo, dependencias, diseño global, build, instalación ni QA física.

**Cliente y contrato (`apps/mobile/src/api/supplements.ts`).** Cliente tipado sobre `client.read`/`client.request` (identidad por bearer, sin Supabase directo). Parsers estrictos con fixtures sintéticos: una respuesta que no coincide es *no disponible*, nunca catálogo vacío; el recibo debe responder a la operación y al suplemento enviados; un intento persistido se vuelve a validar al leerlo. `nutrition` ausente (servidor anterior a F1.1b) se lee como «sin alimento». Se agregan a `results.ts`/`client.ts` los siete códigos 409 de Suplementos (`SUPPLEMENT_CHANGED`, `_DAY_CHANGED`, `_EVENT_CHANGED`, `_CONTEXT_CHANGED`, `_NUTRITION_CHANGED`, `_SCHEDULE_DAY_OBSERVED`, `_DELETED`); sin reintento ciego.

**Persistencia y escrituras (`apps/mobile/src/supplements/`).** `SupplementController` reutiliza `NutritionIntentRepository` con clave por cuenta (`ownlevel.supplements.catalog.v1.<userId>`, alcanzada por la limpieza de cuenta). Un solo intento durable: se guarda **antes** de enviar; si el resultado es incierto (503/red/sesión) queda guardado y solo «Comprobar» reenvía **la misma clave**; no se inicia otra escritura mientras haya una en vuelo o sin resolver. 409/400/404 son respuestas definitivas: se limpia el intento, se recarga la verdad y el próximo intento usa clave nueva. `SUPPLEMENT_DELETED` es terminal. Una lectura vieja nunca reemplaza a una más nueva; el cambio de cuenta descarta el controlador y su intento queda en su espacio.

**Pantallas (stack de Nutrición, sin nueva pestaña).** Acceso desde el menú del día («Suplementos») y desde una fila `LinkRow` bajo las comidas; el regreso conserva la fecha del día. Rutas `nutrition/supplements/{index,new,[id]/index,[id]/edit,[id]/schedule}`:
- *Mis suplementos*: activos ordenados y archivados aparte; estado vacío real con «Crear suplemento»; carga/error/sesión distintos del vacío, con reintento; reordenar con controles Subir/Bajar y un guardado contra `orderRevision` (la lista enviada incluye todos los ids).
- *Crear* (nombre, ícono de la lista cerrada, inicio hoy/mañana, pauta en un solo POST). *Detalle* (pauta vigente y programada, nombre/ícono, cambiar pauta, archivar/restaurar). *Eliminar definitivamente* separado, con doble confirmación explícita (se conservan las comidas) y envío del nombre como `confirmation`.
- *Cambiar pauta*: inicio mañana por defecto, hoy solo si el servidor lo acepta (si hoy tiene tomas, `SUPPLEMENT_SCHEDULE_DAY_OBSERVED` fuerza «Mañana»); frecuencia (incluye días elegidos por máscara), unidad estándar/propia, varias tomas con momento/hora/dosis, equivalencia opcional, `slotKey` conservado para continuar historial.
- Alimento vinculado con decisión explícita: sin alimento (`null`), conservar (`{keep:true}`, solo con la misma unidad y etiqueta) o elegir un alimento propio activo con calorías (selector sobre `GET /nutrition/foods`; `foodVersion` = `PersonalFood.version`, el mismo hash de las opciones rápidas) y factor explícito. Nunca se omite `nutrition` al cambiar la pauta, así que no hay `NUTRITION_DECISION_REQUIRED` por descuido. No se inventó endpoint ni campo: el contrato de selección de alimentos ya existía.
- Íconos: las trece claves de la API pasan a `AppIconName` (SF Symbols en iOS, Lucide en Android); se agregan siete nombres (`capsule`, `tablet`, `powder`, `drop`, `bottle`, `bolt`, `generic`) y se actualiza el conteo de `icons.test.tsx` (80 → 87).
- Marca: acento único, sin rojo/verde sobre datos personales, filas `LinkRow` para navegar, botones solo para acciones, cifras con `numeric`, tipografía por `AppText`, Dynamic Type sin deshabilitar, voseo sin culpa.

**No incluido / fuera de F1.2a.** Duplicar configuración sin historial (se pospone: sin escritura nueva ni campos inventados que lo justifiquen; crear ya cubre el caso), stock, recordatorios, Inicio y registro de tomas (F1.2b), Progreso (F1.3). Sin arrastrar para reordenar (controles Subir/Bajar accesibles).

**Evidencia (local, sin producción ni remoto).** `npm run typecheck` y `npm run lint` (con `--max-warnings 0`) sin errores; `npm run config:check` OK. Jest focalizado: `src/design-system/icons`, `src/supplements/*` (modelo, controlador, pantallas), `src/api/supplements` y `src/api/client` — 6 archivos, 112 pruebas aprobadas; `src/nutrition` completo: 639 de 640 (la restante, `quick-library-perf.test.tsx`, es una medición de tiempos que falló bajo carga paralela y aprobó sola; no toca esta área). Cubren validación de cantidad/fecha/unidad/frecuencia/tomas/alimento, CAS y errores, rutas y cuerpos por operación, escritura incierta con reenvío de la misma clave, doble toque, conflictos, aislamiento por cuenta y estados de lectura. No se repitió la suite raíz ni Supabase (contrato de backend sin cambios).

**Límites.** Sin prueba autenticada contra producción, sin simulador, build, instalación ni QA física: la interfaz no se vio en pantalla. La experiencia diaria completa corresponde a F1.2b.

### 14.19 Correcciones de revisión de F1.2a — 15/12/2026 (#782, PR #783)

Dirección revisó estáticamente el HEAD `68395f83` del PR borrador y registró cinco puntos ([comentario](https://github.com/IS03/Ownlevel/pull/783#issuecomment-7746064453)). Este pase resuelve exclusivamente esos puntos, reutilizando los mecanismos existentes (`NutritionIntentRepository`, `useFocusEffect`, el patrón de dueño de `createPassiveTokenPort`); no cambia backend, API, Web, dependencias ni el diseño global. El PR sigue en borrador.

1. **Recuperación durable (bloqueante).** El controlador separa el error previo al envío del error de cierre. Solo un fallo al persistir (antes del `POST`) produce «no lo enviamos». Si el servidor ya respondió (confirmado, conflicto, validación, no encontrado) y `clear()` falla, el intento y su clave se conservan en estado `uncertain`; «Comprobar» reenvía con la misma clave y obtiene la misma respuesta (idempotente). `recover()` sin intento en memoria vuelve a leer el almacenamiento antes de desbloquear; un diario ilegible queda `blocked` con aviso y acción visible. No se puede escribir hasta haber leído el diario (`write` arranca `blocked`). Tras persistir se verifica `disposed` antes de enviar: un cierre de cuenta durante la persistencia no envía nada y deja el intento en su propio diario. La escritura no se libera hasta releer la verdad (`pending` incluye la relectura); si esa relectura falla, la confirmación se conserva y el catálogo queda marcado como desactualizado.
2. **Identidad de sesión (bloqueante).** Nuevo `api/owner-auth.ts` (`bindAuthToOwner`): el puerto de autenticación del cliente de Suplementos acepta solo tokens cuyo `sub` sea el dueño del controlador y solo mientras la sesión vigente sea ese dueño (se evalúa en cada envío, también después de cada `await`); la revalidación tras un 401 rechaza tokens/sesiones ajenos y no revalida (ni invalida) la sesión de otra cuenta. `SupplementsProvider` crea un cliente propio por cuenta y, al cambiar de cuenta o desmontar, descarta el controlador y aborta el trabajo en vuelo; el intento de A queda en su diario y no se borra. Alcance limitado a Suplementos (no se tocó el proveedor global).
3. **CAS y datos obsoletos (bloqueante).** `CatalogGate` muestra el catálogo guardado con error/denegado (también vacío) marcado «No pudimos actualizar…» con `Actualizar`, y las escrituras quedan deshabilitadas (`canSave`) hasta reconciliar; revalida al volver a enfocar la pantalla (y al volver a primer plano). La precondición se congela al abrir cada formulario: edición y cambio de pauta guardan contra la revisión del *snapshot* visto; si el catálogo cambió, aparece aviso, el guardado se bloquea y «Revisar datos actuales» descarta el borrador y reabre con la revisión actual (nunca se cambia el CAS en silencio). El reordenamiento congela `orderRevision` y la lista; altas/bajas posteriores bloquean el guardado hasta «Revisar lista actual». Tras un conflicto el estado permanece `pending` hasta terminar la relectura, así que no se reenvía la carga vieja.
4. **Pautas y fecha efectiva.** El borrador parte de la versión vigente *en la fecha efectiva* (`baseVersionFor`, coincide con lo que resuelve `keep` en el servidor), incluyendo pautas futuras programadas. Cambiar a una fecha con otra versión base pregunta antes de reiniciar el borrador si tiene ediciones; la fecha es absoluta (Hoy / Mañana / Otra fecha DD/MM/AAAA), no se desplaza a medianoche ni se mueve sola cuando el día está observado: se bloquea «hoy» con el aviso y se elige mañana o posterior. Si el cambio reemplaza una pauta futura con alimento se avisa. «Conservar» muestra alimento y factor por unidad; un cambio de unidad bloquea «Conservar» y exige decisión. No hay sugerencia automática de macros: el texto pasa a «Alimento vinculado… Al registrar una toma elegís si aporta a tu día».
5. **Focalizados.** `useWhenConfirmed` filtra por origen (`useOrigin`), operación y suplemento: la confirmación de otra pantalla, intento o suplemento no navega (tras reinicio el origen es `null`). `isDate` ya no lanza ante fechas imposibles (`2026-99-99`). `nutrition` ausente en una versión se rechaza (el backend F1.1b está activo; no se interpreta como «sin alimento»).

**Evidencia (local, sin producción ni remoto), estado vigente tras los ajustes finales.** `npm run typecheck`, `npm run lint` (`--max-warnings 0`) y `npm run config:check` sin errores. Jest: `src/supplements`, `src/api` y `src/design-system/icons` (44 suites, 398 tests, verdes) y `src/nutrition` completo (54 suites, 630 tests, verdes; medido antes de los ajustes finales, que no tocan Nutrición); `quick-library-perf.test.tsx` aislado pasa (10/10) y no se tocó su umbral. Regresiones nuevas: `getItem`/`setItem`/`removeItem` fallando antes y después del commit, reinicio, doble acción, `dispose` durante la persistencia, repetición con la misma clave; A→B durante el token y durante el 401 con el cliente real (ninguna petición lleva la carga de A con el token de B); catálogo en caché (incluso vacío) con error; conflicto + refresco + intento; reordenar con altas y bajas; pauta futura distinta, fecha arbitraria, cambio de unidad; confirmación por origen; fechas inválidas y `nutrition` ausente.

**Límites.** No se ejecutó la suite completa del repositorio. Sin prueba contra producción, simulador, build, instalación ni QA física: la interfaz no se vio en pantalla. F1.2b (experiencia diaria) no se inicia.

**Ajustes finales (revisión sobre `19f6c18d`).**
- *Barrera de escritura en el controlador.* `submit` exige además `load === 'ready'` y catálogo confirmado; si no, no persiste ni envía y deja un aviso. Un callback retenido (p. ej. un Alert de eliminación abierto) no puede enviar tras un refresh fallido o una sesión denegada. Un refresh en vuelo sobre un catálogo confirmado no habilita nada nuevo (sigue siendo el último dato confirmado). `recover()` del MISMO intento sigue permitido con la lectura caída y un recibo confirmado no se convierte en fallo.
- *`owner-auth`.* Además del chequeo previo, se verifica de nuevo el dueño vigente después del `await` de `getAccessToken` y de `revalidateAfterUnauthorized` (y antes de `peek`): un resultado tardío con token de A tras pasar a B se retira (`unavailable`), sin envío ni reintento. Solo cubre el puerto del cliente de Suplementos; no se afirma nada sobre efectos internos de la autenticación global, que no se probaron ni se tocaron.
- *Fecha sin versión vigente.* Nuevo `draftBaseFor`: distingue la base efectiva (versión vigente ese día, a la que se refiere `keep`) de una plantilla. Si no hay versión vigente en la fecha (primera pauta futura y fecha anterior), la pauta actual solo aporta dosis y horarios, el vínculo con alimento no se arrastra (`Conservar` no se ofrece, el servidor lo rechazaría) y un aviso pide elegir el alimento de nuevo o quitarlo.
- *Regresiones nuevas.* Controlador: `submit` con error/denegado/catálogo nulo, callback retenido, refresh en vuelo, recuperación del mismo intento con la lectura caída. `owner-auth`: resultados tardíos de A (token, revalidación `valid`/`renewed`, `peek`) y vía cliente real sin petición. Modelo y pantalla: fecha anterior a la primera pauta futura.

### 14.20 Implementación F1.2b — Registro cotidiano de Suplementos en iOS — 15/12/2026 ([#784](https://github.com/IS03/Ownlevel/issues/784))

Alcance autorizado por #784 sobre `main` `388d08de` (F1.2a integrada vía #783): el registro del día en iOS, en Inicio y en Nutrición, sobre el backend ya activado (§14.17). **Sin cambios de backend, contrato, Web, Expo ni dependencias.** No incluye F1.3 (historial individual, calendario, Explorar), stock, recordatorios, widgets ni accesos desde Entrenar.

**Cliente y contrato (`apps/mobile/src/api/supplements-day.ts`).** Lectura del día (`GET /supplements/days/{date}`) y cuatro escrituras (registrar 1–20 ítems, corregir, Deshacer una operación completa, contexto manual) estrictamente según `docs/mobile/supplements-api.md`. Parsers defensivos: la fecha devuelta debe ser la pedida, los contadores vienen todos o ninguno (sin tomas programadas son `null`, nunca 0/0), un evento exige `nutrition` presente y hora declarada solo con `timeSource: 'declared'`; una respuesta inválida es *no disponible*, nunca un día vacío. Los recibos se validan contra lo enviado (misma fecha, mismo multiconjunto de ítems, cantidad y modo nutricional pedidos; `undo` con exactamente los eventos enviados y anulados; contexto manual coincidente). Los intentos del día (`register`, `correct`, `undo`, `context`) se parsean al leerlos del almacenamiento con el mismo rigor; la fecha de `correct`/`undo` es local y no se envía.

**Un solo controlador, un solo diario.** `SupplementController` (F1.2a) se extiende sin segunda cola: el intento durable por cuenta (`ownlevel.supplements.catalog.v1.<userId>`) admite ahora catálogo o día; los intentos viejos del catálogo siguen leyéndose. Estado nuevo `days[fecha]` (`loading|ready|error|denied`, día confirmado, `outdated`), acotado a ocho fechas y sin descartar nunca la del intento pendiente ni una que una pantalla muestra.
- *Una lectura por día.* `loadDay` une las lecturas en vuelo de la misma fecha; `refreshDay` (foco y primer plano) reutiliza una lectura confirmada de menos de 30 s y reintenta de inmediato una fallida o desactualizada; la relectura posterior a una escritura no se une a una anterior y la más nueva gana (generación por fecha). Inicio mira hoy y Nutrición el día elegido; ninguno lee por suplemento ni hace *polling*. El proveedor solo lee el diario al arrancar: el catálogo lo leen las pantallas de administración y el día, quien lo muestra.
- *Barrera de escritura.* Un intento del día solo se persiste y envía con el día `ready` y vigente (no `outdated`, no futuro para registrar); una escritura de catálogo confirmada marca los días como desactualizados hasta releerlos. Recuperar (`Comprobar`) reenvía el mismo intento con la misma clave y relee **esa** fecha aunque se haya navegado o cambiado de día; sigue permitido con la lectura caída. El resultado incierto, el cierre local fallido, el diario ilegible, la cancelación al cambiar de cuenta (`dispose`) y los conflictos conservan las garantías de F1.2a. Mensajes explícitos para `SUPPLEMENT_DAY_CHANGED`, `SUPPLEMENT_EVENT_CHANGED`, `SUPPLEMENT_CONTEXT_CHANGED`, `SUPPLEMENT_NUTRITION_CHANGED` y `DAY_HAS_HISTORICAL_SUMMARY`; ninguno reintenta.
- *Estado compartido.* `SupplementsProvider` pasa del stack de Nutrición al layout de pestañas: Inicio y Nutrición reciben la misma instancia (misma cola, misma lectura). Un intento pendiente o incierto se muestra y se recupera desde cualquiera de las dos superficies aunque la hoja esté cerrada o el día haya cambiado.
- *Nutrición e Inicio tras el efecto.* El recibo indica si hubo comida (creada, vinculada, corregida o retirada): el proveedor invalida las lecturas de Nutrición/Inicio del cliente de la app (el cliente de Suplementos tiene su propia sesión ligada a la cuenta) y las pantallas montadas releen una vez (`useSupplementNutritionSync`). No hay segundo libro de comidas.

**Inicio (opción B).** Bloque compacto «Suplementos» después de la banda de Nutrición, dentro del orden existente (no hay configuración de módulos): anillo pequeño con acento champagne (fracción de tomas registradas completas; sin arco si no hay nada programado), «N de M tomas registradas» y el desglose parcial/omitida/pendiente aparte, «Registrar» y el resumen abren la hoja. Aparece al crearse el primer suplemento (sin marcador de posición); se oculta si el último se archivó y el día no tiene hechos ni contexto; un fallo de lectura se dice y ofrece reintento, nunca un bloque vacío. Una lectura secundaria nunca bloquea Inicio ni Nutrición.

**Nutrición.** Sección «Suplementos» del día elegido (resumen + «Registrar tomas») sobre el `LinkRow` de administración, que se conserva. Sin suplementos solo queda ese enlace.

**Hoja de registro del día** (una sola `AppSheet`, cada paso es una vista con «Volver»; Liquid Glass solo en controles, sin tarjeta por toma): tomas agrupadas por momento con estado en texto y símbolo (Sin registrar / Registrado / Parcial / Parcial · resto omitido / Hoy no), acción de un toque con la dosis habitual solo si el suplemento no tiene alimento vinculado (uno vinculado abre siempre la elección explícita), otra cantidad, completar lo que falta, «Hoy no» (toma entera) u «Omitir el resto» (solo el remanente; nunca sobre una toma con consumo), otra toma fuera de la pauta (revisión del suplemento y unidad de su versión), hora opcional (declarada / hora de registro / no registrada), día retroactivo (no crea obligaciones), grupo «Registrar N pendientes» solo con tomas elegibles sin registrar de un mismo momento (sin parciales, omitidas, condicionales ni archivados; modo `none`, con aviso de que no suma comidas ni macros), contexto del día (Sin definir / Entreno / Descanso, solo si hay pautas condicionales y ninguna sesión real o marca de Nutrición lo decide; desconocido no es descanso), corrección individual y Deshacer de la operación original completa. Si la toma o el evento cambió mientras la hoja estaba abierta, se avisa y no se guarda desde la lectura vieja; un día futuro se mira pero no se escribe.

**Elección nutricional (solo suplemento / crear aporte / vincular).** Para un suplemento con alimento vinculado la elección es obligatoria en cada registro: «Solo suplemento» (no cambia comidas), «Registrar también como comida» (vista previa estimada con la fórmula del servidor sobre la instantánea congelada («Suma aprox.»; el valor final lo confirma el servidor) de la versión; deshabilitada si no suma calorías) o «Ya lo registré en una comida» (lista de las comidas propias del mismo día de la lectura de Nutrición ya existente, por id y nunca por nombre; un resumen histórico no es comida vinculable y ese día solo admite suplemento). Ningún valor se estima.

**Marca.** Acento único, sin rojo/verde sobre datos personales, filas de lista para navegar, botones solo para acciones, `numeric` en cifras, tipografía por `AppText`/`SheetHeader`, Dynamic Type sin deshabilitar, voseo sin culpa; sin colores literales (el chevron usa `textMuted`). Háptico de confirmación reutiliza el evento canónico `setComplete`; no se agregó un evento nuevo a la marca.

**Evidencia (local, sin producción ni remoto).** `npm run typecheck`, `npm run lint` (`--max-warnings 0`) y `npm run config:check` sin errores. Suite Jest completa de Mobile: 325 suites, 3529 pruebas aprobadas (incluye `quick-library-perf`, que aislada también pasa 10/10). Pruebas nuevas: cliente/parsers/recibos/intentos persistidos (`api/supplements-day.test.ts`), controlador del día (`controller-day.test.ts`: lectura única y unida, error ≠ vacío, barrera por día obsoleto/caído/futuro, recuperación con la misma clave y fecha, reinicio, aislamiento por cuenta, cola única con el catálogo, conflictos, relectura que no se pisa, cancelación al persistir), modelo (`day-model.test.ts`), proveedor (`provider.test.tsx`: instancia compartida, invalidación del cliente de la app solo con efecto nutricional, token de la cuenta), hooks (`use-day.test.tsx`) y superficies (`day-section.test.tsx`: bloque de Inicio, sección de Nutrición, hoja, elección nutricional y vinculación, grupos, estados, corrección, Deshacer, contexto, barreras y accesibilidad). Regresiones tocadas: `home-screen`, `day-screen` de Nutrición, `session-return-dock` (importa el layout de pestañas, que ahora aloja el proveedor) y el inventario de `account-local-data` (agrega el prefijo del diario de Suplementos que F1.2a había dejado fuera de la lista; la limpieza por cuenta ya lo cubría por sufijo).

**Límites.** Sin simulador, build, instalación ni QA física: la interfaz no se vio en pantalla ni se midió con Dynamic Type grande o VoiceOver; sin prueba autenticada contra producción. Abrir la hoja de un suplemento vinculado desde Inicio lee el día de Nutrición una vez (la misma lectura compartida que usa Nutrición) para ofrecer las comidas a vincular y detectar un resumen histórico; si esa lectura no está disponible, la lista de comidas para vincular muestra el error con reintento, «Solo suplemento» sigue disponible y crear comida queda sujeta a la validación del servidor (`DAY_HAS_HISTORICAL_SUMMARY` se informa sin escribir nada). Sin Duet: no aportaba evidencia nueva al alcance acotado de #784. F1.3 no se inicia.

### 14.21 Correcciones de revisión de F1.2b — 15/12/2026 ([#784](https://github.com/IS03/Ownlevel/issues/784), PR [#786](https://github.com/IS03/Ownlevel/pull/786), mismo PR en borrador)

Resuelve exclusivamente los cinco puntos del [comentario de Dirección](https://github.com/IS03/Ownlevel/pull/786#issuecomment-7748166529) sobre `d6200b5a`. Misma arquitectura (un controlador, una cola, un intento durable, una lectura por día); **sin cambios de backend, contrato, Web, Expo ni dependencias**. Los hechos del backend se verificaron leyendo las migraciones (`20261215120000_supplements_expand.sql`, `20261215180000_supplements_nutrition_expand.sql`) y `src/lib/supplements/derive.ts`; no se ejecutó el backend.

**1. Sincronización catálogo → día.**
- Toda escritura de catálogo confirmada invalida las **generaciones** de lecturas de día en curso y descarta las lecturas compartidas en vuelo (`invalidateDays`): una lectura iniciada antes del cambio que termina después ya no limpia «desactualizado» ni gana, y una lectura posterior no se une a una anterior. Tras recargar el catálogo se releen, deduplicadas, solo las fechas vistas o que estaban en lectura (no todo el historial, sin GET por fila ni polling); las demás quedan desactualizadas hasta que se miren. Lo mismo vale para la recuperación (misma clave) que termina confirmando. Si la relectura falla, la confirmación se conserva (no es un fallo), el día queda no vigente y se recupera en el siguiente foco.
- Un `refresh`/`refreshDay` pedido mientras hay una escritura en curso se **difiere** (no se pierde) y se ejecuta al liberarse la cola, solo si esa fecha sigue observada (`watchDay`).
- Día terminal (suplemento eliminado/archivado en otro dispositivo): el catálogo retenido pasa a «cargando» y se relee; mientras no se confirme **no habilita escrituras de catálogo**. Si falla la relectura queda con error y bloqueado. Sin catálogo leído no se lee ninguno.
- Cambios de contexto desde Entrenar/Nutrición (sesión real o marca de gimnasio): el proveedor lee el contador de escrituras asentadas de Entrenamiento/Nutrición del cliente de la app (`settledWritesFor`); un día leído antes del último cambio se relee en el siguiente foco aunque esté dentro de la ventana de reutilización; las invalidaciones propias (comida creada por Suplementos) se absorben (`absorbExternal`) para no releer de más. La instantánea y el CAS no cambian.

**2. Tomas adicionales y retroactivas.**
- Las tomas «Otras tomas» ya no son solo texto: se abren, se **corrigen** y se **deshacen** (operación exacta, con las mismas barreras y los efectos nutricionales).
- Registro antes de la primera pauta (C3): sin versión vigente la toma extra lleva `slotKey: null`, `scheduleRevision` del suplemento y unidad explícita (elegida, con nombre propio de 1 a 24 caracteres si es «Otra»); el catálogo, si ya está leído, solo **sugiere** la unidad (nunca dosis, equivalencia ni alimento de una pauta futura) y no se lee a pedido de la hoja. Sin versión no se ofrece vincular alimento. No se crea ninguna toma pendiente.
- Lo archivado se decide por el día, no por hoy: la elegibilidad es la del servidor para esa fecha (`eligible`), de modo que un suplemento archivado hoy con pauta vigente ayer sigue pendiente, se registra y entra al grupo; para otra toma se ofrece si estaba activo, tenía versión ese día o el día ya pasó.
- La hoja congela su fecha al abrirse y la muestra sin ambigüedad («Hoy · 15/12/2026»); si la pantalla cambia de día (medianoche) conserva el día original, avisa y nunca envía borradores al día nuevo.

**3. Grupo y resumen.** El botón dice exactamente lo que envía («Registrar N pendientes» o «Registrar N de M pendientes» con la nota de que las demás quedan para un segundo registro; tope del servidor: 20 por operación, sin división silenciosa). El resumen distingue parcial por completar, parcial con el resto omitido (con consumo, no «omitida»), omitida entera y sin registrar; «Sin pendientes» solo cuando no hay sin registrar ni parciales abiertos, y el titular cuenta tomas **completas** si hay parciales. El selector de contexto sigue visible con la marca de Nutrición (prioridad servidor: sesión > manual > Nutrición): se muestra la fuente efectiva, se puede fijar manual y volver a «Como en Nutrición»/«Sin definir» quitando solo la elección manual; sin evidencia no se rotula descanso.

**4. Recibos y Nutrición.**
- *Hallazgo en la verificación:* el recibo real de **Deshacer** devuelve eventos mínimos `{id, updatedAt, voidedAt}` (no eventos completos) más `date`, `operationId` y `removedMealIds`; el parser anterior exigía eventos completos y habría tomado todo Deshacer real como incierto. Corregido (y documentado en `docs/mobile/supplements-api.md`).
- `parseDayReceipt` valida la correspondencia completa: registrar (ids únicos, fecha del evento = fecha del intento, operación, cantidad, unidad/etiqueta, hora declarada, modo nutricional, vínculo a la misma comida, comida creada presente), corregir (fecha, id, suplemento, toma, unidad, cantidad, hora) y Deshacer (mismo conjunto de ids sin duplicados, fecha, operación, comidas retiradas ⊆ las creadas por esa operación). Un recibo que no corresponde deja el resultado como **incierto** y reenvía con la misma clave.
- Crear/vincular una comida exigen un día de Nutrición **confirmado** (lectura lista); con lectura fallida, cargando o solo con datos retenidos se deshabilitan, se invalida la elección previa, se explica y se ofrece reintentar. «Solo suplemento» siempre está disponible; el servidor sigue siendo la autoridad.
- Corregir cuando la comida creada ya no figura en ese día **no promete** que solo se corrige el registro (el servidor responde 409 si la comida se movió a otro día): se explica y lo resuelve el servidor. La vista previa se rotula «Suma aprox.» (estimación; el servidor usa el producto numérico exacto).

**5. Presentación y estado.** Un conflicto o error de una escritura del día persiste en Inicio y Nutrición tras cerrar la hoja, con la fecha («15/12/2026 · …»), «Actualizar» (relee ese día) y «Cerrar»; nunca presenta una confirmación como fallo. Un bloque con lectura retenida **vacía** que no pudo refrescarse muestra «No pudimos cargar tus suplementos» con reintento (no se oculta como ausencia). Inicio: se verificó que **no existen preferencias reales de orden/módulos** (el bloque seguirá fijo entre Nutrición y la semana); no se construyó configuración; queda documentado.

**Ajustes finales de visibilidad ([comentario](https://github.com/IS03/Ownlevel/pull/786#issuecomment-7752189833), solo presentación).**
1. *Selector de contexto por frecuencia efectiva.* `showContextSelector` ya no depende del resultado de elegibilidad (`conditional`): `derive.ts` devuelve `conditional: null` cuando la pauta training/rest coincide con el contexto, y con una marca de Nutrición (`gym_override`) y solo suplementos de entrenamiento el selector desaparecía. Ahora se muestra si la versión vigente es `training`/`rest` (o hay elección manual o una toma condicional); sigue oculto con sesión real. Permite elegir descanso manual y volver a quitarlo.
2. *Visibilidad de Nutrición separada de Inicio.* Nuevo `nutritionBlock`: Inicio mantiene S1 (oculto tras archivar el último suplemento, sin marcador vacío); Nutrición conserva la entrada al registro retroactivo cuando el día tiene tomas de una pauta que estuvo vigente o una opción válida para una toma extra (incluida la que no tenía pauta previa).
3. *Avisos fechados.* Inicio y Nutrición ya no se ocultan mientras haya un aviso con fecha (conflicto/terminal), aunque la relectura deje el día vacío; permanece hasta «Entendido» y después se ocultan. Un aviso sin fecha (catálogo) no mantiene vivo un bloque vacío.

Sin cambios de arquitectura, persistencia ni backend. Jest focalizado de estos ajustes: 28 suites, 619 pruebas aprobadas; typecheck y lint sin errores.

**Evidencia (local).** `npm run typecheck`, `npm run lint` (`--max-warnings 0`) y `npm run config:check` sin errores. Jest focalizado (30 suites, 629 pruebas aprobadas): `src/supplements`, `src/api/supplements-day`, `src/home`, `src/nutrition/day-screen`, `src/platform/account-local-data`, `src/training/session-return-dock`. Pruebas nuevas para: lectura tardía tras marcar el cambio (también con el catálogo aún en lectura), foco durante escritura pendiente, primer suplemento visible/último archivado, fallo y recuperación de la relectura, recuperación con la misma clave, revisión externa, catálogo terminal bloqueado, extra → corregir/deshacer, registro sin versión con unidad explícita, archivado con pauta histórica, fecha congelada, más de 20 pendientes, `gym_override` + descanso manual, recibos ajenos/duplicados/otra comida, puerta de Nutrición, aviso persistente y copy de corrección. **No se repitió la suite Jest completa de Mobile** (325 suites ya acreditadas en `d6200b5a`): el cambio se limita a `src/supplements`, `src/api/supplements-day` y sus consumidores directos, cubiertos arriba; tampoco se ejecutaron las suites raíz ni Supabase (sin cambios de backend).

**Límites.** Sin simulador, build, instalación ni QA física: la interfaz no se vio en pantalla (Dynamic Type grande, VoiceOver, Liquid Glass sin verificar); backend verificado por lectura de SQL, no ejecutado; sin prueba autenticada contra producción; la absorción de invalidaciones propias (`absorbExternal`) se prueba a nivel de controlador y el cableado del proveedor con un cliente simulado sin contador real. Sin F1.3.

### 14.22 Implementación F1.3a — Historial y métricas de Suplementos (datos, contrato y Explorar) — 16/12/2026 ([#787](https://github.com/IS03/Ownlevel/issues/787))

Alcance: **solo datos, contrato y lectura de backend**. La ficha, el calendario y la UI de Explorar en iOS son F1.3b (no iniciada); no hay correlaciones, recomendaciones, widgets ni F2, ni mutaciones históricas nuevas (la corrección y el Deshacer del día siguen siendo el flujo de F1.2b). Base: main `a3c86eea` (F1.2a/F1.2b integradas).

**Decisión de diseño (preflight en el mismo incremento).** Una lectura RPC de **hechos crudos** más la derivación **pura** que ya existía (`deriveSupplementDay`), en lotes:
- Nueva RPC `mobile_read_supplement_history(p_supplement, p_from, p_to)` (EXPAND aditivo `20261216120000`): `SECURITY DEFINER`, `STABLE`, `search_path` vacío, `statement_timeout` 8 s, `EXECUTE` solo para `authenticated`, identidad por `auth.uid()`. Devuelve **una sola vez**, para un suplemento propio y un rango civil inclusivo de **≤ 366 días**: las versiones de pauta que se solapan con el rango (con sus tomas; **excluidas** las de rango vacío `effective_to = effective_from`, que solo guardan la configuración de un archivado y no rigieron ningún día), los eventos **vigentes** (`voided_at is null`) y el contexto efectivo (sesión > manual > Nutrición) de cada fecha con evidencia. Ajeno, inexistente o eliminado → `PT404` (la API responde 404 `NOT_FOUND`, igual en los tres casos). Rango nulo, invertido, fuera de 2000–2100 → `INVALID_RANGE`; más de 366 días → `RANGE_TOO_LONG` (400).
- Sin SQL duplicado de la elegibilidad: el servidor deriva cada día con `deriveSupplementDay` usando **la versión de esa fecha** (no la configuración actual) y el contexto efectivo E1 de esa fecha. Sin N+1: una RPC por rango (Explorar: dos con comparación); ninguna lectura por día ni catálogo completo por punto.
- **Los días que no llegaron no existen**: `through = min(to, hoy)`; un rango futuro devuelve `days: []`, `through: null` y todas las razones `null`. Nunca hay obligaciones ni consumo futuros ni retroactivos antes de la primera pauta. Hoy se incluye y se marca (`includesToday`): lo no registrado de hoy es *desconocido*, no omitido.
- Sin cambios a las escrituras de F1.1, sin `service_role`, sin permisos nuevos sobre tablas. Apagado: `supabase/rollbacks/supplements_nutrition_disable.sql` revoca también la RPC de historial **solo si existe** (la revocación y el grant de reactivación documentado son condicionales), así que el mismo archivo sirve antes y después de aplicar `20261216120000`; sigue siendo la unidad de apagado de F1 completa.

**Definiciones (contrato de métricas).** Todas se recomputan desde numeradores y denominadores; nunca se promedian porcentajes ni se interpola.
| Métrica | Definición | Sin dato |
|---|---|---|
| Cantidad registrada (por unidad) | Suma **exacta** (enteros escalados, sin flotantes) de consumos confirmados por unidad compatible: misma unidad y, si es propia, la misma etiqueta. **No** se suma ni convierte g/mg/personalizada, ni por nombre ni por equivalencia. Estado del día: `recorded`, `partial` (hay tomas elegibles sin resolver: es lo observado, no el total) o `zero`. | Sin celda = ausencia (`null`). |
| Cero conocido | Solo si todas las tomas elegibles del día se **omitieron de forma explícita** y no hubo consumo; se emite como `zero` de la unidad de la pauta de esa fecha. | Un día sin hechos nunca es 0. |
| Días con consumo | Fechas distintas con consumo positivo confirmado, **incluidas** las tomas adicionales (con desglose `scheduledConsumptionDays` / `offScheduleDays`). | `null` en Explorar si no hubo ningún día con hechos. |
| Constancia registrada | Días **programados** con consumo positivo de una ocurrencia elegible ÷ días programados. Los adicionales y las tomas no elegibles quedan fuera del numerador. Es evidencia registrada, **no** cumplimiento real. | `ratio: null` sin días programados. |
| Cobertura de resolución | (completas + omitidas enteras + parciales con el resto omitido) ÷ ocurrencias elegibles. Una parcial abierta **no** cuenta como resuelta. | `ratio: null` sin elegibles (nunca 0/0). |
| Cobertura de observación | Ocurrencias con algún hecho explícito (incluye parciales abiertas) ÷ elegibles. | `ratio: null` sin elegibles. |
| Tomas registradas | Ocurrencias completas (consumo ≥ dosis). Parciales abiertas, parciales resueltas, omisiones enteras y desconocidas se informan **por separado** en `occurrences`. | — |
| Cobertura en días (`dayCoverage`) | `scheduled` días programados; `withFact` con algún hecho; `fullyResolved` con todas las tomas resueltas. No es intercambiable con la cobertura por ocurrencias. | — |
Las tomas de contexto pendiente (`pendingContext`) quedan **fuera de todos los denominadores**.

Qué puede valer 0 % sin hechos: con ocurrencias elegibles y **ningún** hecho, las coberturas de resolución y de observación valen **0 %** (0/N). Es evidencia sobre cuánto se registró, **no** incumplimiento ni «no lo tomó». Lo que nunca se deriva de la falta de hechos es una cantidad 0, una omisión o una constancia de cumplimiento (en Explorar la constancia es `null` sin hechos). Sin elegibles, todas las coberturas son `null`.

*Ejemplo canónico (30 días, una toma diaria):* 26 días con consumo (25 completos + 1 parcial con el resto omitido), 2 omisiones explícitas y 2 días desconocidos ⇒ días con consumo y constancia 26/30 = **86,7 %**; resolución 28/30 = **93,3 %**; observación 28/30; 2 desconocidos. No son «4 días de incumplimiento». La cantidad es 25,5 cápsulas en 28 días con dato (2 ceros conocidos); los 2 desconocidos no tienen celda.

**Explorar (extensión cerrada y aditiva).** Medida `supplement.<uuid>.<medida>` con `medida ∈ quantity | days | takes | constancy | coverage`; la identidad es el ID, nunca el nombre. Etiqueta: «`<nombre>` · `<medida>`». Reutiliza el motor, el período y el A/B vigentes:
- Filtros: solo desglose por día de la semana y filtro de días (entrenamiento/descanso/trabajo/no trabajo) del motor; series con el bucket del período. Sin otros desgloses.
- Agregación: `quantity`, `days` y `takes` **suman**; `constancy` y `coverage` usan la agregación nueva `ratio` (suma de numeradores y denominadores por período, grupo o bucket; valor en %). Nunca `average` de porcentajes.
- `quantity`: si hay una única unidad en los períodos comparados, `measure.unit` es su etiqueta y el valor/series son su suma exacta; si conviven varias, `measure.unit = null`, `value = null` y cada unidad se entrega aparte (`supplement.units[]` con su cantidad, días, parciales, ceros y serie): **no existe total combinado**.
- `coverage` del resultado **siempre cuenta días** (`days` = programados con algún hecho, `eligible` = programados). Las tomas viven en `supplement.metrics.occurrences`; no se usan como si fueran días.
- Clave opcional `supplement` en `ExploreResult` (solo con medidas de suplemento; ausente en el resto, que no cambian de forma): numeradores/denominadores, versiones de pauta, unidades y, en el resultado actual con comparación, `comparison` (unidades compatibles/comunes/exclusivas, cambio de pauta, períodos parciales y muestras = días con hechos). El parser exige o prohíbe la clave según la medida y revalida denominadores y unidades.
- Sin dato: `constancy` es `null` sin días programados o sin ningún hecho registrado; `coverage` es `null` **solo sin ocurrencias elegibles** (sin denominador) y vale **0 %** con elegibles y ningún hecho (0/N: falta de registro, no incumplimiento). Huecos preservados en series y grupos.
- **Fuera de F1.3a (explícito):** las vistas guardadas rechazan medidas de suplemento y *Qué influye* no las admite (F1 no incluye correlaciones); llegan con F1.3b si el producto lo decide. Un cliente anterior que reciba un resultado de suplemento lo rechazaría por su parser estricto, pero ninguna superficie actual lo pide.

**Contrato API** (ver `docs/mobile/supplements-api.md`): `GET /api/mobile/v1/supplements/{id}/history?from=YYYY-MM-DD&to=YYYY-MM-DD`, ambos obligatorios, sin otro parámetro; 200 con `SupplementHistory`; 400 `VALIDATION_ERROR`; 401; 404 `NOT_FOUND`; 503 `DATA_UNAVAILABLE` (incluye una respuesta que no cumpla su contrato o permiso revocado por el apagado). Cada `days[]` lleva la fecha, la versión usada, el estado (`none`, `conditional`, `unknown`, `complete`, `partial`, `skipped`, `out_of_schedule`), contexto, conteos por ocurrencia y cantidades; la ficha podrá abrir el día en el flujo de F1.2b para corregir o deshacer.

**Alcance frente a la ficha cronológica de §7.** El historial entrega conteos, estados y cantidades **por fecha**; no incluye la lista de eventos (hora, toma, comida vinculada). F1.3b debe obtener ese detalle con la lectura del día a demanda (al abrir una fecha) o elevar la necesidad de una lista por rango sin N+1; esa lista no existe en F1.3a.

**Evidencia (local, datos sintéticos).**
- Vitest: `src/lib/supplements` (derive 14 + history 20), `progress-explore-supplements.test.ts` (14: medida cerrada, ratio, A/B, unidades conviviendo, períodos vacíos/futuros, parser estricto, compatibilidad de medidas existentes), `supplements.test.ts` (historial HTTP: query estricta, una RPC, 404/400/503) y todas las suites `progress*` (292 en total en esa corrida), con `tsc --noEmit` (raíz y Mobile) y ESLint sin errores en lo tocado.
- Postgres local descartable (stack sintético `ownlevel-receipt-95b6f608` reutilizado, volumen conservado, migración solo local), con `--no-file-parallelism`: `supplements-history.local.test.ts` (7: ACL, límites 366/367, aislamiento entre dos usuarios y 404 uniforme, carga de 366 días contra un oráculo SQL de eventos activos, futuros no expuestos, archivo/restauración, Explorar extremo a extremo con A/B), más regresión de F1.1a (16) y F1.1b (14, con el apagado y la reactivación de la RPC de historial). Total 37 casos aprobados.
- Rendimiento medido: el rango de 366 días con 268 eventos se resolvió en ≈ 26 ms por la ruta completa (loopback, una sola RPC, derivación en lote); es una medición local, no una garantía de producción.

**Correcciones de la revisión de Dirección (16/12/2026, mismo PR).**
- *Rango vacío.* Una pauta futura archivada antes de regir queda como `effective_to = effective_from`; pasada esa fecha, la RPC la devolvía, el parser la rechazaba y `GET …/history` y Explorar respondían 503 (reproducido en local antes de corregir). La RPC excluye esas versiones; el caso cubre crear → archivar sin hechos → leer cruzando el corte → restaurar, sin obligaciones ni cambio de pauta ficticios.
- *Fechas inválidas.* `isDate` del contrato comprueba `NaN` antes de `toISOString`: una fecha imposible se rechaza en lugar de lanzar `RangeError`.
- *Apagado en ambas etapas.* Una prueba ejecuta el script y la reactivación documentada tal cual, con la RPC instalada y sin ella (simulada con `DROP` dentro de una transacción revertida).
- Regresiones ejecutadas: 95 pruebas en 6 archivos (23 contra el stack sintético: historial 8 y F1.1b con apagado 15), `tsc --noEmit` de raíz y ESLint en lo tocado. F1.1a, `progress*` restante y Mobile no se reejecutaron: no se tocaron.

**Límites.** #788 integrado en `main` `dfa5c27`. Migración aplicada en remoto el 16/12/2026 (ver §14.23); sin adopción iOS, build, instalación ni QA física. La Mobile solo cambió una etiqueta exhaustiva del tipo `ExploreAggregation` (`ratio`) para compilar. La cobertura es *registro*, no cumplimiento clínico: ningún texto de la ficha podrá afirmar efectos sobre salud.

### 14.23 Activación remota del historial F1.3a — 16/12/2026 ([#789](https://github.com/IS03/Ownlevel/issues/789))

Ejecutada con [autorización expresa del propietario](https://github.com/IS03/Ownlevel/issues/789#issuecomment-7766506053), después del preflight de solo lectura (paso A). Proyecto `gym` (`vtxacamtayeqnogxyapd`, Postgres 17.6).

**Operación.** Un único `apply_migration` con nombre `supplements_history_expand` y el contenido de `supabase/migrations/20261216120000_supplements_history_expand.sql` en `dfa5c276e63e87e5c46d0d9815726938ac7c9c61` (sha256 `24f988b711f1e5674f4d47c344abbbf1dd651260585497e60332c4a939a59780`). Sin reintentos, `db push` ni reparación de historial. Versión remota asignada: `20261216095745` (el nombre de archivo del repo conserva `20261216120000`).

| Control | Antes | Después |
|---|---|---|
| Migraciones remotas | 89 | 90 |
| RPC `mobile_*supplement*` en `public` | 7 | 8 |
| `mobile_read_supplement_history(uuid,date,date)` | ausente | owner `postgres`, `SECURITY DEFINER`, `STABLE`, `search_path=""`, `statement_timeout=8s` |
| md5 de `prosrc` | — | `e9398928d59feb058cfd54d5f2869cba` (igual al archivo) |
| ACL | — | `{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}`: sin `PUBLIC` ni `anon`; `service_role` por default ACL, igual que las 7 RPC de F1.1 |
| Huella de las 7 RPC de F1.1 (cuerpo, ACL, config) | `9a92aece9364ac1200a24f8aeed6c597` | idéntica |
| Advisors de seguridad | 7 INFO, 31 WARN | 7 INFO, 32 WARN; único nuevo: `SECURITY DEFINER` ejecutable por `authenticated` para esta RPC (esperado) |

**API.** Producción Vercel READY en `dfa5c27` (`www.ownlevel.fit`), sin despliegue manual. `GET /api/mobile/v1/supplements/{id}/history` anónimo con ID sintético → **401**.

**No acreditado.** El 401 prueba la ruta y la exigencia de autenticación, no una lectura autenticada: no hubo prueba autenticada remota, usuarios de prueba ni lectura de datos reales. Respaldo/PITR no acreditado (organización en plan Free). Sin F1.3b, build, instalación, simulador ni QA física. Apagado no ejecutado.

### 14.24 Implementación F1.3b — Historial y Progreso en iOS — 16/12/2026 ([#791](https://github.com/IS03/Ownlevel/issues/791))

Base `4935457b`. Solo cliente Mobile sobre lo entregado en §14.22 y activado en §14.23. Sin migraciones, rutas, RPC, grants, mutaciones nuevas ni cambios de interfaz Web. Adopción y límites del contrato en [supplements-api.md](../../mobile/supplements-api.md#cliente-ios-f12a-f12b-y-f13b).

**Ficha** (`nutrition/supplements/[id]`). Abrir un suplemento muestra su historial: identidad, estado de la pauta a hoy (vigente con su próxima versión si la hay, próxima, sin pauta vigente o última de un archivado, siempre con fechas efectivas), período (mes, 3 o 12 meses con navegación mensual), resumen, calendario y fechas con registros. La administración anterior (nombre, pauta, archivar, eliminar) pasa a «Configuración» (`[id]/manage`). Funciona igual con suplementos archivados; uno eliminado (404 o ausente del catálogo confirmado) no muestra lecturas viejas.

**Calendario.** Cada estado tiene símbolo, nombre en la leyenda y etiqueta accesible: completo, tomas completas y omitidas, tomas completas y otras sin registrar, alguna toma parcial, alguna toma parcial con el resto omitido, omitido, omitido en parte sin consumo, sin registrar, no programado, sin pauta ese día, falta saber si entrenaste, consumo adicional (también como marca sobre un día programado), sin lectura de ese día y todavía no llegó. Solo se habla de parcial cuando hay una toma parcial. «Hoy» es la fecha más nueva que confirmó el servidor. Con texto grande (`fontScale` > 1,3) el mes es una lista. Elegir una fecha muestra sus hechos y la pauta **de esa fecha**, sin pedir nada; desde ahí se abre el día.

**Corrección y Deshacer.** El día se abre en la misma hoja de F1.2b (`DayRegisterSheet`), acotada a ese suplemento, con el mismo controlador e intento durable. Deshacer sigue calculándose sobre el día entero: una operación que tocó varios suplementos se revierte completa. Ninguna relectura de historial reenvía una escritura.

**Explorar.** Grupo «Suplementos» en el selector de medidas existente, con las cinco medidas por suplemento. Mismo período, comparación A/B, filtro de días, desglose por día de la semana y gráfico, con inspección de puntos. Cada lado de una comparación muestra su numerador y denominador; con unidades distintas no hay total ni diferencia, y en el tiempo hay un gráfico por unidad. Cobertura de resolución, cobertura de observación y cobertura por días se nombran por separado, con sus numeradores y denominadores; la de días se muestra como conteo porque la API no manda un porcentaje. En el tiempo, una comparación usa los dos carriles de Comparar (referencia en gris); una unidad que existe en un solo período conserva su evidencia en ese carril. Sin dato es «—», nunca 0; sin denominador no hay porcentaje; un valor menor al total nunca se redondea a 100 %.

**Arquitectura.** Familia `supplements` en la caché de lecturas confirmadas existente (sin segunda caché ni sincronización nueva). Sin polling ni precarga al arrancar. Sin dependencias nuevas. Se agregó `src/lib/supplements` a `SHARED_SOURCE_FOLDERS`: desde #788 el contrato de Explorar importa esa carpeta en runtime y Metro no la veía; lo detectó la prueba de guardia en la suite completa.

**Pérdida de autorización.** Es denegación `auth_required`, `unauthorized` o una respuesta HTTP 401/403, incluido el 401 cuya revalidación no pudo terminar (el cliente lo devuelve como `unavailable`/`auth`); no poder obtener un token, sin respuesta HTTP, no lo es. Suplementos tiene dos memorias: el controlador (catálogo, días y escrituras) y la caché de lecturas del cliente general (historial y medidas de Explorar). Una denegación en cualquiera de las dos descarta ambas, dentro de la misma cuenta, e invalida las lecturas en vuelo. Un intento ya guardado se conserva y se recupera con la misma clave; uno que todavía se estaba guardando no se envía. Cada memoria vuelve con su propia lectura autorizada. Red, timeout y 5xx conservan la última lectura confirmada, marcada.

**Validación.** `npm run typecheck`, `npm run lint`, `npm run config:check` y suite completa de Mobile: 329 suites, 3.804 pruebas, todo en verde. Datos sintéticos. No se reejecutó SQL ni la suite de la raíz: no se tocaron.

**Límites.**
- Sin lista global de tomas con hora: el contrato devuelve resúmenes por fecha.
- La ficha navega por meses civiles; los rangos libres están en Explorar.
- Medidas de suplemento fuera de Mis vistas y de «Qué influye». Sin correlaciones ni recomendaciones.
- Historial en memoria: sin conexión y sin lectura previa en la sesión, la ficha muestra «no disponible».
- Los formularios de administración están dentro del gate del catálogo: si llega un 401 o 403 con uno abierto, se desmonta y se pierde lo que no se había guardado.

#### Revisión de Dirección sobre `330b90b0` y correcciones (#792) — 16/12/2026

| Hallazgo | Resolución | Evidencia |
|---|---|---|
| «Pauta actual» podía ser futura o vencida | `scheduleStanding` propio de la ficha; `currentVersion` administrativo sin cambios | `history-model.test.ts` «where the schedule stands»; `history-screen.test.tsx` «pauta» |
| Datos retenidos tras 401/403 | Revocación de la familia en la caché, del catálogo y días en el controlador, y gate en ficha, hoja del día y Explorar | `controller-day.test.ts` «losing authorization»; casos 401/403 en ficha, Explorar y hoja |
| Comparación A/B solo dibujaba unidades del período actual | Dos carriles por unidad, sobre la unión de unidades | `explore-supplements.test.tsx` «comparación A/B en el tiempo» |
| Ventanas de 3/12 meses fuera del contrato cerca de 2000 | `clampAnchor` al cambiar de duración; límites por ventana resultante | `history-model.test.ts` «window limits and civil dates»; `history-screen.test.tsx` «navegación y hoy» |
| Completas + omitidas se leía como parcial | Estados `mixed` e `incomplete`; `unread` separado de `future` | `history-model.test.ts` «mixed days» |
| Una sola cobertura por tomas | Resolución y observación por separado | `history-model.test.ts` «period summary»; `explore-supplements.test.tsx` cobertura |
| Metro | Sin cambios sobre lo aceptado; guardia en verde sobre el grafo de runtime | `shared-source-folders.test.ts` |

Sin bundle, build ni simulador: la compilación efectiva de iOS sigue sin acreditar.

#### Cierre focalizado sobre `00b296c0` (#792) — 16/12/2026

Pruebas en `apps/mobile/src/supplements/authorization.test.tsx`, con cliente, provider, controlador, caché y journal reales (dobles solo de `fetch`, puerto de auth y storage). Antes de corregir, sobre `00b296c0`: 30 de 41 en rojo. Después: 41 de 41.

| Hallazgo | Resolución | Casos |
|---|---|---|
| P1: 401 con revalidación fallida no contaba como denegación | Un solo predicado, `isDeniedResult`, para recurso, caché y controlador | Revalidación que lanza y que devuelve `unavailable`; sin token y 5xx siguen sin ser denegación |
| P2: las dos memorias se revocaban por separado | Enlace bidireccional en `SupplementsProvider`, atado al cliente y al controlador de la cuenta; lo recibido de la otra memoria no se reemite | Historial, medida, catálogo y día como origen; cambio de cuenta; una denegación no genera requests |
| P2: respuestas anteriores en vuelo | Se cancelan las lecturas; una relectura no comparte el GET previo | Catálogo, día e historial en vuelo; reintento con GET idéntico pendiente |
| P2: escrituras | Bloqueadas desde lecturas anteriores; una denegación de escritura conserva el intento | Intento durante la persistencia; 401 (tres variantes) y 403 con reenvío de la misma clave; intento ya incierto; escritura sin token |

#### Checklist de cierre de implementación de F1

| Criterio | Estado |
|---|---|
| Backend F1.1a/F1.1b integrado y activado en remoto | Hecho (§14.14–14.17) |
| Administración iOS (F1.2a) y registro cotidiano (F1.2b) | Integrados (§14.18–14.21) |
| Historial, métricas y contrato de Explorar (F1.3a) | Integrados y RPC activada (§14.22–14.23) |
| Ficha, calendario, historial y Explorar en iOS (F1.3b) | Integrados vía #792 (`98c479e7`, 16/12/2026) |
| Lectura autenticada de historial y Explorar contra producción | **Pendiente**: solo se verificó el 401 anónimo (§14.23) |
| Respaldo/PITR | **No acreditado** (§14.23) |
| Build de iOS con F1 completa e instalación | **Pendiente**: requiere autorización del propietario |
| QA física en iPhone | **Pendiente**, no ejecutada |

QA física sugerida cuando se autorice: abrir ficha de un suplemento activo y de uno archivado; cambiar de mes y de período; registrar, corregir y deshacer desde una fecha pasada y ver ficha, Inicio y Nutrición actualizados; cortar la red a mitad de un registro y usar «Comprobar»; eliminar desde Configuración y confirmar la vuelta a la lista; Explorar con A/B, dos unidades y día de la semana; VoiceOver en calendario y gráfico; texto grande; modo claro y oscuro; Reducir movimiento; nombre largo y unidad personalizada.

Consolidación del cierre, estado por capa y pendientes: [cierre de implementación F1](../f1-implementation-close-2026-12-16.md).
