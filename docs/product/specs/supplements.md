# OWNLEVEL — F1 · Suplementos

## Decisiones vigentes del Product Owner — 14/12/2026

**Alcance vigente 14/12/2026:** solo evolución iOS; Web existente sin cambios de interfaz o funcionalidades, con compatibilidad de contratos y regresiones aplicables. Apple Watch fuera. QA física diferida, no acreditada ni bloqueo general de avance; capacidades nativas no demostradas siguen condicionadas. La aprobación es de planificación/producto, no de código, migraciones, builds, instalación, producción, permisos, pilotos o contratación. Las decisiones anteriores no modificadas conservan vigencia. Esta nota prevalece sobre referencias históricas contradictorias a adopción/paridad Web o decisiones aún pendientes.

- **S1:** Suplementos aparece en Inicio al crear el primer suplemento; apartado accesible desde Nutrición para configurarlo.
- **S2:** Contexto confirmado de entrenamiento/descanso y selector manual cuando falte; ausencia de sesión no equivale a descanso.
- **S3:** Archivar por defecto; permitir eliminación definitiva segura, separada y confirmada. Preservar comidas independientes y datos ajenos, validar vínculos e historial. Si no se puede garantizar, detener eliminación definitiva y presentar limitación.

S1–S3 confirman explícitamente las tres elecciones que §1 daba por aceptadas de forma general. F1.2 adopción iOS, no nueva UI Web. F1.0 conserva decisiones técnicas de precisión, slots, grupos, contexto y atomicidad nutricional; no habilitar eliminación definitiva si no se puede proteger historial y vínculos. No ejecutar borrados reales.

Registro íntegro: [20 decisiones confirmadas](../decisions-2026-12-14.md). Los bloques de investigación anteriores son antecedentes; los gates técnicos siguen pendientes.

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

Lista editorial, búsqueda si escala y lo justifica el PM, activos ordenados por preferencia, accesos a archivados e historial. Crear, editar, duplicar configuración sin copiar tomas históricas, ordenar, archivar, restaurar. Menú nativo y alternativas accesibles; reusar patrones del editor de rutinas/comidas/métricas. No incorporar stock y recordatorios como controles que parezcan funcionales en F1; se desarrollarán posteriormente. Una definición archivada no aparece como una nueva toma programada posterior al archivo, pero no se pierde en la fecha histórica. Restaurar no rellena el intervalo archivado con pautas ficticias.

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
| Posterior (F1.4+) | Recordatorios configurables y stock/reposición; acceso antes/después de Entrenar; acciones nativas/Atajos y widgets (F2/F3); uso analítico en Intelligence (F5). |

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
