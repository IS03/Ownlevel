# OWNLEVEL — F2 · Integraciones nativas de iOS

## Decisiones vigentes del Product Owner — 14/12/2026

**Alcance vigente 14/12/2026:** solo evolución iOS; Web existente sin cambios de interfaz o funcionalidades, con compatibilidad de contratos y regresiones aplicables. Apple Watch fuera. QA física diferida, no acreditada ni bloqueo general de avance; capacidades nativas no demostradas siguen condicionadas. La aprobación es de planificación/producto, no de código, migraciones, builds, instalación, producción, permisos, pilotos o contratación. Las decisiones anteriores no modificadas conservan vigencia. Esta nota prevalece sobre referencias históricas contradictorias a adopción/paridad Web o decisiones aún pendientes.

- **N1:** Mantener Expo 57 y evaluar Swift propio mediante preflight reproducible. No autoriza SDK upgrade, nuevas dependencias, firma o instalación.
- **N2:** Navegación y formularios precompletados primero para Siri, Atajos y avisos; escritura directa solo cuando se demuestren fiabilidad, autorización, validación, recuperación e idempotencia.

F2.0 sigue siendo preflight: comprobar Swift/SDK 57, rutas, firma y lifecycle cuando se autorice; App Intents y escritura background no certificados. N2 también orienta la futura respuesta a avisos del laboratorio, no amplía #723 ni adelanta su ejecución.

Registro íntegro: [20 decisiones confirmadas](../decisions-2026-12-14.md). Los bloques de investigación anteriores son antecedentes; los gates técnicos siguen pendientes.

**Revisión 1 · 2026-12-03 · Especificación de producto aprobada.** Pendiente de autorización de ejecución y prueba de viabilidad F2.0. No demuestra que App Intents funcione en la build actual. [Roadmap](../../../ROADMAP.md) · [AGENTS.md](../../../AGENTS.md) · [F1 Suplementos](supplements.md) · [Diario](../../mobile/ios-daily-release.md).

## 1. Objetivo y decisiones

Reducir los pasos entre la intención del usuario y una acción de OWNLEVEL. Poder buscar, hablar, mantener pulsado el icono o construir atajos sin pasar innecesariamente por Inicio. Reutilizar el dominio real de entrenamiento, nutrición y métricas; no crear una segunda app ni un motor propio de automatización.

| Tema | Decisión del Product Owner |
| --- | --- |
| Superficies | Spotlight, Atajos (Shortcuts), Siri y menú contextual del icono (Quick Actions). |
| Acciones | Iniciar rutina, continuar sesión, registrar comida, suplementos, métricas personalizadas, agua, peso, pasos, sueño y consultar nutrición. |
| Ejecución | Híbrida: navegación segura y acciones parametrizadas compatibles sin abrir la app cuando resulte viable. |
| Rutinas | Selector sin rutina indicada; permitir indicar una rutina específica. |
| Menú del icono | Personalizable, ordenable y contextual con la sesión activa. |
| Comidas | Formulario y registro directo de comidas guardadas cuando parámetros/decisiones estén completos. |
| Confirmaciones | Registro directo cuando inequívoco; confirmar reemplazos y conflictos, no confirmar por duplicado sin motivo. |
| Privacidad | Autenticación para consultas personales y escrituras desde dispositivo bloqueado; sesión y cuenta válidas siempre. |
| Ajustes | Apartado Integraciones para descubrimiento, configuración y actividad. |
| Fecha | Hoy por defecto y fechas anteriores configurables. |
| Plantillas | Catálogo y ejemplos de automatizaciones, sin instalación automática. |
| Origen | Identificar origen de registros y ofrecer actividad de integraciones. |
| Parámetros incompletos | Pedir datos cuando el sistema lo permita; abrir formulario precompletado si hace falta. |

Fuera del alcance específico F2: controles del Centro de control, integración propia para botón de acción, widgets (F3), Apple Salud, consultas de Progreso no seleccionadas, automatizaciones propias del servidor y otras acciones no aprobadas. Un atajo compatible podría asignarse al botón físico mediante la función del sistema sin construir una integración dedicada; no prometer soporte específico. El catálogo de suplementos depende de F1. No exponer acciones falsas/disabled sin explicación si el dominio aún no está disponible. iOS es el objetivo; no introducir dependencias nativas iOS en Web/Android. Web mantiene sus contratos y refleja registros canónicos.

## 2. Superficies y descubrimiento

### Spotlight

Usar App Shortcuts/App Intents y mecanismos de descubrimiento soportados por iOS que confirme el preflight. Consultar [Apple App Intents](https://developer.apple.com/documentation/appintents) y [App Shortcuts](https://developer.apple.com/documentation/appintents/app-shortcuts). Priorizar iniciar/continuar, comida, suplementos, agua y consultar nutrición como ejemplos de alta utilidad; catálogo completo en Atajos. No garantizar orden, cantidad de resultados, indexación inmediata ni que todos aparezcan buscando OWNLEVEL. No indexar nombres privados de rutinas/comidas/suplementos ni datos de salud en Spotlight público por defecto. Las acciones genéricas no revelan actividad ni contenido sensible de una cuenta. iOS controla presentación e idioma; verificar pronunciación y descubrimiento reales en Diario.

Boceto conceptual:
```text
Buscar OWNLEVEL
  OWNLEVEL Diario
  Acciones
    Iniciar rutina
    Registrar comida
    Registrar suplementos
    Registrar agua
    Consultar nutrición
```
No construir un buscador falso dentro de la app ni incluir resultados privados sin necesidad. Diferenciar nombre del producto de nombre de variante instalada.

### Atajos y Siri

Un catálogo de acciones común con títulos, descripciones, parámetros tipados, iconos SF Symbols y frases de ejemplo cortas en español argentino, localizadas según APIs disponibles. Una misma semántica no se implementa por separado para Siri, Atajos y Spotlight. Los parámetros personales (rutina, comida guardada, suplemento, métrica) se resuelven contra identificadores estables y propiedad vigente; no confiar en texto ni en IDs sin revalidación. Las búsquedas/entidades de App Intents deben respetar autenticación y no filtrar catálogos privados en sugerencias persistentes. Si la privacidad no se puede garantizar en resolución de parámetros o donaciones, elegir formulario autenticado.

Atajos permite combinar acciones mediante resultados estructurados cuando la capacidad del SDK/runtime real lo soporte. Siri puede pedir datos, desambiguar o abrir OWNLEVEL. No prometer reconocimiento de todas las frases o conversaciones arbitrarias. No usar un LLM para interpretar escrituras ni requerir Apple Intelligence o servicios pagos.

### Menú del icono

Acciones rápidas de Home Screen según [UIKit UIApplicationShortcutItem](https://developer.apple.com/documentation/uikit/uiapplicationshortcutitem). Usar hasta cuatro favoritas como objetivo de diseño, sujeto al límite real y espacio que iOS conceda; el sistema puede incluir otros elementos. Configuración de selección/orden desde Ajustes, sin duplicados. Propuesta inicial de cuatro: Entrenar, Registrar comida, Suplementos (si F1 está disponible), Registrar métricas. Otras seleccionables: agua, peso, pasos, sueño, consultar nutrición. El PM puede adaptar los defaults a disponibilidad real sin cambiar la personalización aprobada.

Si Entrenar es una favorita, sustituir «Iniciar rutina» por «Continuar rutina» cuando existe sesión activa confirmada y la política de privacidad permite ese título. No añadir una quinta acción ni reemplazar otras favoritas. Nunca mostrar nombre, ejercicios o volumen de la sesión en el menú. Si el estado es incierto, usar «Entrenar» genérico y resolver en el destino autenticado. Revisar riesgo de revelar incluso la existencia de sesión desde el icono; si no se puede evitar en dispositivo bloqueado o sesión cerrada, usar título neutro fuera del contexto seguro. Estado cacheado puede estar obsoleto: revalidar al tocar y no iniciar sesión nueva por un rótulo antiguo.

Preservar elección por cuenta/variante de forma segura según preferencias existentes; sin mezcla de usuarios, limpiar/neutralizar acciones privadas al salir y evitar exponer configuración de otro usuario al iniciar sesión. Actualizar al cambiar configuración, confirmar inicio/final de sesión, foreground y auth, sin polling. Abrir destinos usando una ruta autorizada, no escribir desde Quick Actions por defecto. Sin favoritos, mostrar estado explicativo y acción de configurar; conservar acciones nativas que iOS decide.

## 3. Catálogo y contrato de comportamiento

IDs de abajo son conceptuales, no nombres de endpoint o clases Swift aprobados. Cada acción tiene descriptor de disponibilidad, parámetros, modalidad, política auth, resultado y destino seguro; PM define contrato final a partir del código. No prometer capacidad en background antes de validación. Si no es seguro, usar el mismo editor canónico precompletado.

| Acción | Acceso sin parámetros | Parámetros posibles | Con datos completos |
| --- | --- | --- | --- |
| train · Iniciar rutina | Selector de rutinas | Rutina personal por ID | Abrir rutina seleccionada y flujo de inicio canónico. No saltar pasos necesarios ni iniciar silenciosamente sin intención inequívoca. |
| resume · Continuar entrenamiento | Resolver sesión activa | Sesión confirmada, no ID arbitrario | Abrir sesión vigente; si no existe, informar y ofrecer selector, nunca crear otra automáticamente. |
| food · Registrar comida | Formulario de Nutrición | Comida guardada, cantidad/porciones, momento/comida destino y fecha | Registrar consumo de comida guardada si el contrato resuelve todo, incluido snapshot; si no, formulario precompletado. |
| supplements · Registrar suplemento | Hoja rápida F1 | Suplemento, toma identificada, dosis/unidad, fecha y elección nutricional si aplica | Registrar toma según F1; no sumar macros ni completar restantes por inferencia. |
| nutrition · Consultar nutrición | Resumen de hoy | Fecha y selección de datos: resumen, kcal, proteína, carbohidratos, grasas | Devuelve consumido, objetivo si existe y cobertura/estado, texto y resultado estructurado autorizado. |
| metrics · Registrar métrica | Selector de métricas | Métrica personalizada, valor tipado/unidad y fecha | Usar tipo y semántica de escritura canónicos; si reemplaza dato distinto, confirmar. |
| water · Registrar agua | Editor | Cantidad en ml (positiva), fecha | Añadir cantidad solo si el dominio soporta incremento atómico o equivalente seguro. |
| weight · Registrar peso | Editor peso | kg, fecha | Usar flujo canónico de registro; confirmar reemplazo si procede. |
| steps · Registrar pasos | Editor pasos | Total diario entero no negativo, fecha | Establecer total, no incrementar; confirmar reemplazo de dato distinto. |
| sleep · Registrar sueño | Editor sueño | Duración horas/minutos, fecha | Establecer duración registrada conforme a contrato; confirmar reemplazo. |

### 3.1 Entrenamiento

Sin rutina indicada, abrir selector existente. Rutina especificada se resuelve por ID en la cuenta actual; ambigüedad por nombre se desambigua, si fue archivada/borrada o ya no es elegible informar y abrir selección. No crear rutinas. Mantener flujo «Al empezar» y sensaciones, estado de sesión, CAS y reglas de inicio existentes. La opción aprobada es selección específica, no bypass automático de pantallas necesarias. Si una sesión real está activa, prevalece: ofrecer continuar esa sesión o abrirla mediante acción resume; no iniciar otra por defecto ni finalizar/descartar una activa para atender un atajo. Si estado activo no se pudo leer, no asumir ausencia. No registrar series, descanso ni finalizar entrenamientos en F2.

### 3.2 Nutrición y suplementos

Comida directa se limita a comidas guardadas elegibles, no inferir ingredientes, macros, porciones o destino desde una frase libre. Resolver versión vigente/snapshot usando el dominio canónico. Mostrar fecha y cantidad en confirmación cuando falte información. Si el usuario repite deliberadamente una comida, son consumos separados; si el sistema repite el mismo intento con respuesta incierta, no duplicar. No registrar un plato a medias por recuperar un borrador. El formulario preserva datos explícitos y pide restantes; no pisar borradores abiertos ni marcar un registro como guardado al navegar.

Suplementos: dependencia de [F1](supplements.md); resolver pauta efectiva/slot y contexto, registrar dosis habitual solo si se eligió explícitamente y no es ambiguo. Distinguir toma nueva, completar restante y editar; no volver a registrar una toma ya confirmada por defecto. Si se solicita una dosis ocasional/adicional, respetar reglas de F1. Cuando haya vínculo nutricional, conservar tres modos (solo suplemento, aporte nuevo, comida existente), solicitar elección si falta, y usar operación atómica/recuperable aprobada. No crear atajos que automáticamente prescriban consumo o añadan macros por nombre. Si F1 no está integrado, no publicar esta acción como disponible.

Consulta nutricional: una familia, no diez acciones por macro. Fecha local, valores consumidos, metas válidas, restantes si significado confirmado, unidades, cobertura/antigüedad/estado. Sin meta no inventar porcentaje. No convertir ausencia o fallo de lectura en cero; si supera meta, mostrar diferencia neutral conforme a la app, no juicio. Datos de ejemplo de conversación son ficticios.

### 3.3 Métricas: sumar, establecer y corregir

Agua suma una cantidad explícita; no hacer lectura + escritura no protegida si hay otra actualización concurrente. Pasos y sueño establecen el total de la fecha, no suman. Peso reutiliza el contrato existente (no decidir si hay un valor por día o varios sin leerlo). Métricas personalizadas respetan tipo, unidades, semántica de agregación y estado de activación; no inventar una operación universal. Valores de cero explícitos (#712) deben respetarse cuando el dominio lo admita; ausencia y cero son distintos. No anticipar resolución de #712 ni aceptar cero donde no representa un consumo válido.

Ejemplos: registrar 250 ml cuando total confirmado es 1500 ml → resultado 1750 ml, si la operación se confirma. Registrar total de 8000 pasos cuando hay 6000 → confirmar reemplazo, no 14000. Si el valor solicitado ya coincide con el confirmado, no crear efecto adicional innecesario; devolver estado real según contrato. Si hay conflicto, mostrar valor actual y revalidar confirmación contra versión vigente; no sobreescribir silenciosamente. Una solicitud ambigua (p. ej. «sumá pasos» donde solo existe total) pide intención o abre editor.

### 3.4 Fechas y parámetros

Hoy por defecto en zona/calendario canónico de cuenta; no UTC como día local. Determinar fecha efectiva una vez al iniciar una operación, conservarla durante confirmaciones/reintentos; si cruza medianoche, mostrar fecha explícita y no cambiarla silenciosamente. Permitir fecha anterior en consumos/métricas y consultas conforme a dominio, incluida fecha declarada de toma. No registrar hechos futuros por automatización; no crear una sesión activa retroactiva mediante un atajo. Mantener fechas de creación/consumo separadas cuando contrato lo requiera. Para fechas inválidas o límites históricos, informar y abrir editor si procede.

Validar tipos, rango/precisión del dominio, unidad, identidad, cuenta, permiso, vigencia y consistencia. No usar una cantidad o rutina anterior por inferencia. Si falta un parámetro obligatorio, solicitarlo con el mecanismo nativo compatible; si hay múltiples entidades, pedir selección. Si requiere pasos complejos, confirmación, sesión o decisión nutricional, abrir el flujo autenticado con datos explícitos precompletados. Cancelar no escribe. Si iOS no permite una interacción requerida en segundo plano, el fallback es abrir app, no reducir las garantías.

## 4. Ejecución híbrida y resultados

A: navegación directa (sin mutación implícita).
B: acciones parametrizadas de escritura con intención explícita, parámetros completos, autorización y confirmación contextual cuando corresponda.
C: consultas autenticadas con respuesta por voz/visual y resultados reutilizables.

La separación es por efecto, no por superficie. Las acciones B/C se habilitan progresivamente solo cuando el preflight demuestra runtime, firma y acceso al contrato canónico. La implementación de navegación A no equivale a completar B/C. No simular background con navegación oculta o afirmar que se guardó al entregar un deep link.

Flujo conceptual de una invocación:
1. Identificar acción y versión soportada, validar input y origen que se pueda determinar.
2. Verificar sesión, cuenta, estado de desbloqueo/autenticación y política de acción antes de resolver datos privados.
3. Resolver parámetros y contexto contra fuentes canónicas. Pedir datos faltantes/desambiguar/abrir formulario.
4. Si lectura, devolver evidencia actual confirmada o indicar no disponible/obsoleta según contrato. Si escritura, preflight de duplicación/reemplazo/conflicto y confirmación requerida.
5. Ejecutar una operación canónica con identidad de intento estable, recibir confirmación y conservar recibo para reconciliación.
6. Mostrar resultado útil y devolver valor estructurado compatible; si abrió editor, informar pendiente de completar, no éxito de escritura.

### Resultados

Texto breve y neutral (ej. «250 ml registrados. Total de hoy: 1750 ml» si el total es confirmado). En consulta, «Proteína de hoy: 108 g de 140 g» solo si existe meta; los números son ejemplos. Evitar exponer datos sensibles en voz/pantalla bloqueada o notificaciones no autorizadas. El sistema controla formato; snippet visual es opcional si viable y accesible, no requisito de dibujo exacto.

Contrato conceptual: outcome (confirmado, consultado, abierto/pending, cancelado, requiere confirmación, requiere autenticación, conflicto, no disponible, incierto/error); fecha efectiva; cantidad/unidad/total/meta si aplicable y confirmado; tipo de acción; referencia mínima a registro/recibo si es útil y segura. No devolver datos privados innecesarios, tokens, URLs con secretos ni todo el catálogo. Usar tipos de App Intents realmente disponibles para encadenar resultados en Atajos; no comprometer un JSON específico si el sistema requiere otros tipos. No reportar éxito con caché optimista. Un error nunca debe convertirse en un resultado numérico cero.

## 5. Automatizaciones, plantillas y consentimiento

OWNLEVEL ofrece acciones; Atajos es el motor de automatización. No instalar atajos, disparadores o automatizaciones sin consentimiento ni desarrollar un scheduler propio. Ejemplos explicados desde Ajustes, plantillas importables solo si la plataforma lo permite, con vista de acciones/parámetros y configuración a cargo del usuario:
- Mi mañana: registrar agua con cantidad elegida y suplemento/toma explícitamente elegido, consultar nutrición.
- Hora de entrenar: abrir selector o rutina específica (no iniciar por llegada a ubicación).
- Antes de dormir: abrir registro de suplementos y métricas; no asumir consumo/sueño.
- Resumen del día: consultar nutrición/macros.

Triggers de ejemplo: despertar → abrir editor de sueño; gimnasio → abrir selector; hora determinada → abrir suplementos pendientes (no crear una acción de consulta no seleccionada); cargador nocturno → consultar resumen si está autenticado/permitido; ejecución manual → registrar agua o comida habitual con parámetros válidos. No se deduce que el usuario comió, tomó suplemento, durmió o entrenó solo por un horario, ubicación o evento del sistema.

Una acción de escritura parametrizada puede utilizarse dentro de un atajo que el usuario ejecuta/autoriza explícitamente. El PM debe verificar cómo iOS expresa intención y autenticación en automatizaciones desatendidas. Por defecto, si no hay intención/confirmación válida para una escritura de consumo o reemplazo, abrir editor o solicitar confirmación; nunca confiar en un campo enviado por el atajo que declare que el usuario autorizó. No prometer que todos los triggers se ejecuten en dispositivo bloqueado. No encadenar una acción dependiente si la anterior está incierta o cancelada. Reintentar una ejecución incierta conservando identidad de intento, pero permitir dos invocaciones deliberadas independientes (dos vasos de agua distintos).

## 6. Ajustes → Integraciones

Pantalla editorial dentro de Ajustes, sin nueva pestaña. Componentes y navegación actuales; [identidad](../../brand/ownlevel-marca/IDENTIDAD.md). Propuesta:
```text
Ajustes ‹
Integraciones
Acciones nativas
  Acciones rápidas       4 seleccionadas ›
  Atajos disponibles     Catálogo        ›
  Siri y Spotlight       Frases y guía    ›
Privacidad y actividad
  Seguridad                             ›
  Actividad de integraciones             ›
```

- Acciones rápidas: lista de opciones elegibles con selección, orden y contador hasta cuatro, preview conceptual del menú y explicación si iOS limita su presentación. No hacer drag como único mecanismo; accesibilidad para reordenar.
- Atajos disponibles: catálogo por dominio, qué hace, parámetros, si abre app o puede actuar directamente, ejemplos, cómo agregar/ejecutar. Usar enlace/API soportada a Atajos si verificada; de lo contrario instrucciones, no enlaces privados inventados.
- Siri y Spotlight: frases de ejemplo localizadas y guía para configurar permisos en iOS. No duplicar toggles del sistema ni fingir que se modificó un permiso desde OWNLEVEL.
- Seguridad: explicar requisito de desbloqueo/auth, acceso a cuenta, qué datos se muestran y fallback, no permitir desactivar las garantías aprobadas. Controles propios solo si reales.
- Actividad: vistas filtradas de operaciones recientes y su fuente (§7), no un historial paralelo.
- Widgets se incorporará aquí al desarrollar F3; Centro de control y botón de acción no se ofrecen como implementados.

Visual: clara, ligera, jerarquía editorial sin tarjetas oscuras, viñetas innecesarias o franjas inferiores sólidas; iconos simples, SF Pro/tabulares, champagne solo como acento, Liquid Glass en controles y no en toda la lista, hápticos/animación suave si corresponde. Respetar patrones de hábitos, hojas, navbar, insets y retorno contextual. Usar tokens canónicos; no copiar colores hex de bocetos. Modo oscuro con identidad propia, Dynamic Type, VoiceOver y Reduce Motion. Los menús/diálogos del sistema usan UI nativa y no se fuerzan a imitar nuestra marca.

## 7. Origen y actividad de integraciones

Identificar origen de operaciones canónicas (app, integración iOS, y superficie específica Siri/Atajos/Spotlight/Quick Action solo si técnicamente observable de manera fiable). No inventar «Siri» si App Intents no distingue invocadores: usar «Integración iOS» y documentar límites. El origen no otorga permisos ni sustituye autenticación. Una apertura de formulario puede registrar la procedencia de la navegación y conservarla si el usuario completa ese registro; si abandona, no crear un consumo. Distinguir origen de entrada de la forma de completar, cuando sea útil.

Actividad de integraciones: mostrar operaciones recientes confirmadas con fecha, acción, resultado y vínculo a registro fuente, y estados inciertos recuperables si el contrato lo permite. Reusar registros/recibos originales; no duplicar comidas, métricas, sesiones o suplementos para construir el historial. Si se requiere metadata/auditoría adicional, mantenerla mínima, referenciada y con RLS; evitar guardar frases de voz, parámetros privados innecesarios o contenido completo de salud. Las consultas privadas no requieren persistir el dato consultado; el PM puede registrar estado mínimo sin payload si existe una razón concreta y una política de retención. No convertirlo en log técnico masivo ni duplicar Actividad global.

Edición/Deshacer desde el registro canónico con ownership/CAS y vínculo correcto. No permitir borrar/duplicar un registro desde una fila de actividad por coincidencia de texto. Al eliminar datos o cuenta, limpiar referencias/metadata según contrato; al salir de sesión, limpiar caches de actividad y entidades, invalidar operaciones de cuenta anterior, no exponer nombres ni datos a otra cuenta.

## 8. Privacidad, seguridad y fiabilidad

Referencia: [AGENTS.md](../../../AGENTS.md), [auth y seguridad](../../architecture/auth-security.md) y contratos vigentes. Mobile no consulta directamente tablas de producto; identidad de bearer token, Mobile API v1, RLS y ownership, sin service_role ni secretos embebidos. Un proceso Swift/extensión no obtiene privilegios especiales. No duplicar autenticación o dominio para que funcione una acción sin abrir app. No copiar tokens a App Group, preferences compartidas, URL, logs, snapshots, Siri donations o parámetros del atajo. Si acceso seguro a sesión en contexto nativo no es posible bajo firma/arquitectura actual, abrir la app autenticada y documentar bloqueo. Cualquier propuesta de Keychain/access groups necesita revisión de amenaza y firma antes de habilitarse.

- Requerir desbloqueo/autenticación del dispositivo para lecturas personales y escrituras cuando bloqueado, además de sesión válida. Verificar políticas reales de App Intent, comportamiento de Siri/Shortcuts y transición locked/unlocked; si no se puede garantizar en una superficie, exigir app abierta y autenticada. No asumir que desbloqueo equivale a sesión de OWNLEVEL. No exponer detalles privados en prompts previos a autenticación, listas de parámetros, previews, resultados de voz o caches del sistema.
- Inicio en frío/caliente, app suspendida o cerrada, token vencido, refresh, logout/relogin, cambio de cuenta, pérdida de red y tiempo de ejecución limitado. Si el resultado es incierto, conservar operación/recibo de manera segura, reconciliar antes de repetir. No afirmar «registrado» por recibir un intent o abrir un formulario. No almacenar cola de datos sensibles en un lugar compartido sin garantías. Si no hay capacidad de escritura offline confirmada, comunicar que no se guardó o quedó incierto según evidencia, no inventar una cola fiable.
- Identidad estable por intento y cuenta, idempotencia para efectos aditivos/creaciones, CAS/versiones para reemplazos y estado de sesión. Si iOS no ofrece un identificador estable entre reintentos, diseñar un mecanismo durable que distinga reentrega de una ejecución nueva; si no se puede, no habilitar escritura background. No usar deduplicación solo por tipo/cantidad/segundo que suprima consumos deliberados distintos. Releer recibo antes de retry ambiguo.
- Validar todos los deep links como inputs no confiables: allowlist de acciones, tipos/longitudes/fechas/identificadores, variante y auth gate. No abrir URL arbitraria ni convertir query string en escritura implícita. Separar routing de intent y callback OAuth existente. Preservar PKCE/callbacks y no añadir wildcard. Revalidar cuenta/estado cuando una intención se reanuda tras login; si cambió cuenta, pedir selección/confirmación, no transportar ID privado de otra cuenta.
- Reusar reglas de recuperación, snapshots y confirmed cache existentes; no crear segunda lógica de macros/sesiones/métricas en Swift ni introducir polling/red constante. Registrar diagnósticos sin payload privado. Ninguna acción puede saltar permisos, ownership o confirmaciones de la app.
- Sin cambios productivos, servicios pagos, upgrade de Expo, permisos sensibles nuevos ni migraciones remotas por el mero hecho de leer el spec. Proponer EXPAND → ADOPT → OBSERVE → CONTRACT si se necesita metadata/origen o endpoint aditivo, conservar Web y clientes antiguos.

## 9. F2.0 — Viabilidad técnica obligatoria

### Baseline verificado en GitHub (03/12/2026)

main `11d2da369b53552dce5cce03e1950dcf841b6f8c`. apps/mobile/package.json: Expo ~57.0.24, RN 0.86.3, expo-router ~57.0.22, expo-linking ~57.0.10, expo-widgets ~57.0.28. No dependencia expo-app-intents declarada en el package inspeccionado. Esto no prueba inexistencia de toda implementación nativa local. apps/mobile/app.config.js configura expo-widgets con extensión y App Group por bundle ID, widgets vacíos, push deshabilitado y plugin que retira aps-environment porque Personal Team no firma ese entitlement. [Guía Diario](../../mobile/ios-daily-release.md) explica variantes, workspace y firma reproducible. No confundir con Capacitor raíz.

La conversación mencionó expo-app-intents como candidato alfa documentado para SDK 58; **no es una elección aprobada ni se revalidó su versión/disponibilidad al escribir este documento**. Consultar documentación vigente de [Expo](https://docs.expo.dev/) y Apple al iniciar F2.0. Evaluar compatibilidad con SDK 57, configuración reproducible, módulos Expo/Swift acotados y alternativas mantenidas; no actualizar SDK global solo para experimentar ni instalar dependencias sin revisión. No editar únicamente archivos generados/ignorados que se pierdan en una build.

### Prueba de viabilidad requerida

1. Leer contrato actual de App Intents/App Shortcuts, App Entity/queries, resolución y autenticación, resultados tipados, Quick Actions y runtime nativo/JS. Identificar mínimos iOS/SDK, API real y limitaciones de ejecución foreground/background/locked, incluyendo app terminada y restricciones de tiempo.
2. Verificar firma Personal Team para Dev y Diario, entitlements, App Groups/Keychain y targets necesarios, sin agregar push/iCloud/Associated Domains innecesarios. Probar una ruta reproducible de build, sin desinstalar Diario ni revocar certificado ni cambiar bundle ID. Usar guía de iOS y herramientas bloqueadas vigentes. Un export JS o build sin firma no acredita instalación ni descubrimiento.
3. Prototipo mínimo aislado, autorizado: acción inocua de abrir una pantalla existente (p. ej. registrar comida) por App Intent/App Shortcut y Quick Action; verificar resolución en Atajos, Spotlight y Siri según disponibilidad real. No ejecutar escritura de datos reales de prueba sin autorización; usar fixtures/entorno aislado.
4. Demostrar acción parametrizada de prueba con parámetros/resultados/auth y vida del proceso, sin modificar producción. Después evaluar acceso seguro a Mobile API canónica, persistencia de intento y recuperación en entorno de pruebas. Comparar bridge/runtime/módulo Swift mínimo con alternativa de apertura autenticada. No ampliar API ni Keychain sin necesidad demostrada.
5. Documentar matriz por superficie/acción/modalidad: soportado verificado, soportado solo en foreground, fallback, bloqueado, no probado. Especificar qué se comprobó en simulador vs dispositivo firmado, con versiones y evidencia. Verificar qué origen puede distinguirse de forma fiable y qué controles maneja el sistema. Validar que SwiftUI/WidgetKit/Live Activity actual y auth de variantes siguen operativos.
6. Decidir arquitectura, dependencias, estrategia de rollout, testabilidad y coste. Si firma gratuita o runtime impiden background seguro, entregar navegación/acciones seguras por fases y dejar limitación explícita; no prometer pago o migración de plataforma como solución automática. Elevar cambio material de alcance al PO. Preparar catálogo reutilizable por F3 sin implementar widgets.

## 10. Incrementos orientativos

| Fase | Entrega |
| --- | --- |
| F2.0 | Preflight, spike autorizado, matriz de viabilidad/firma, decisiones de arquitectura y criterios. |
| F2.1 | Catálogo tipado, routing/allowlist/auth, navegación fría/caliente a selectores y formularios existentes. Primer slice de iniciar/continuar y comida; expandir acciones restantes según contrato. |
| F2.2 | App Shortcuts/Spotlight, menú rápido personalizable/contextual, disponibilidad y selección segura; publicar solo acciones reales. |
| F2.3 | Escrituras parametrizadas seguras por dominio (agua, métricas, peso, pasos, sueño, comida guardada, suplemento tras F1), confirmación contextual, idempotencia y origen. |
| F2.4 | Consultar Nutrición, Siri, resultados estructurados, ejemplos/plantillas y parámetros incompletos; compatibilidad de automatizaciones. |
| F2.5 | Ajustes Integraciones completo, actividad, privacidad y validación integral Dev/Diario, regresión Web/Android/API. |

El PM puede reorganizar incrementos y entregar cortes verticales (incluyendo Ajustes antes si sirve) según dependencias comprobadas; no reducir alcance silenciosamente. Un solo frente coordinado, subagentes de lectura/implementación acotada, tests y revisión con modelo eficiente cuando proceda; PM de mayor capacidad para contratos, auth/seguridad, concurrencia y síntesis. No duplicar lógica, auditorías ni abrir PR por microtarea. No iniciar F3 o F1 no autorizados. Crear issue(s) ejecutables enlazando spec cuando el PO active F2; no hay issue nuevo por consolidar este MD.

## 11. Criterios de aceptación y pruebas

- [ ] Matriz de soporte actual por superficie, iOS, SDK, runtime y firma; prototipo verificable, no confundir documentación de Apple/Expo con prueba real.
- [ ] Spotlight/Atajos/Siri publican acciones acordadas solo cuando elegibles; sistema controla aparición. Menú del icono personalizable, ordenable y contextual hasta límite soportado, sin revelar datos privados ni dejar favoritos de otra cuenta.
- [ ] Catálogo de diez acciones, parámetros tipados, fecha hoy/retroactiva y validación local de dominio; fallback seguro con datos precompletados y cancelación sin mutación.
- [ ] Rutina específica vs selector, archivada/no disponible, sesión activa o desconocida, fría/caliente, no doble inicio y flujo canónico preservado.
- [ ] Comida guardada con cantidad/snapshot/fecha/destino; respuesta perdida y repetición explícita diferenciadas; formulario incompleto no crea comida. Suplementos cumple F1 y no duplica tomas/macros.
- [ ] Agua suma de forma segura; pasos/sueño establecen total; peso/métricas respetan contrato; cero explícito admitido donde corresponda, reemplazo confirmado y CAS/concurrencia sin pérdida.
- [ ] Consulta nutricional, fecha/objetivos/unidades/cobertura, missing != zero, respuestas estructuradas sin datos falsos, privacidad y cancelación; sin meta no hay porcentaje ficticio.
- [ ] Escrituras con recibo/idempotencia, respuesta incierta, doble entrega, dos invocaciones deliberadas, timeout, offline, cambios de cuenta y conflicto; no éxito anticipado ni retry ciego.
- [ ] Locked/unlocked, sin sesión, token expirado, logout, re-login diferente, entidades y caches, input/deep link malformado, IDs ajenos; auth real, no secretos en URL/compartidos/logs y no acceso directo a tablas.
- [ ] Ejemplos de atajos componibles solo si viables; no instalar automatizaciones ni asumir consumo por horario/ubicación. Resultados no confirmados no disparan acciones dependientes como si fueran éxito.
- [ ] Ajustes, orden de favoritos, accesibilidad, claro/oscuro, Liquid Glass en controles, no franjas/paneles oscuros pesados; guía real de iOS, actividad con fuente veraz y acceso al registro canónico, sin historial duplicado.
- [ ] Validaciones Mobile y backend/Web aplicables, config:check, pruebas Swift/nativas focalizadas, build y firma Dev/Diario según guía, no degradación de arranque/red/Live Activity/auth. Sin nuevos servicios pagos.
- [ ] Documentar evidencia de pruebas por capa, dispositivos, SHA/PR, compatibilidad, limitaciones y decisiones. QA física no supuesta ni gate genérico de cierre de código, pero necesaria para afirmar funcionamiento real de Siri/Spotlight/firma cuando no pueda acreditarse de otra forma.

Fixtures recomendadas: rutina activa en otro cliente, usuario deslogueado, comida guardada modificada, toma ya completada, incremento de agua con respuesta perdida, total de pasos concurrente, métrica personalizada de cero, fecha que cruza medianoche, macros sin objetivo, atajo con ID de otra cuenta, origen no distinguible, favoritos tras logout, dispositivo bloqueado. Probar reinstalación sobre app existente solo con autorización de build/instalación y sin desinstalar; preservar datos y perfiles.

## 12. Registro de decisiones y pendientes

03/12/2026 — PO seleccionó superficies spotlight, shortcuts, siri, quick; acciones train, resume, food, supplements, nutrition, metrics, water, weight, steps, sleep; ejecución hybrid, Ajustes yes. Después eligió rutinas specific, menú custom, comidas saved, confirmaciones context y privacidad auth. Finalmente eligió fechas flexible, plantillas yes, historial source y parámetros incompletos interactive, autorizando consolidar especificación y actualizar roadmap.

Detalles técnicos no impuestos por el PO: IDs conceptuales, propuesta de cuatro favoritas/defaults, secuencia F2.0–F2.5, forma exacta de metadata/recibo y fallback, políticas de automatizaciones desatendidas y navegación bajo estado incierto. Son propuestas prudentes que desarrollan las decisiones aprobadas; el PM debe verificarlas contra SDK, seguridad y dominio, justificar modificaciones y elevar cualquier cambio material. No asumir que App Intents, Siri, Spotlight, ejecución background, identificación exacta de superficie o plantillas importables son viables en Personal Team hasta probarlas. Este documento es memoria de producto, no autorización de implementación ni certificado de compatibilidad.

## 13. Investigación anticipada Duet — 13/12/2026 (insumos F2.0)

**Estado: investigación documental, no compatibilidad acreditada.** Baseline actual Xcode 27.2 integrado por #732; no reabrir el antiguo bloqueo de 27.0. Duet no inspeccionó todo el código ni compiló o probó dispositivo.

- Según la lectura de paquetes y documentación del informe, `expo-app-intents` se ofrece para Expo 58 (alfa en la consulta) y depende de `@expo/ui` 58; no instalarlo en SDK 57 ni mezclar ramas nativas. Revalidar versiones/peer deps al activar F2.0. Candidato preferente de Dirección: SDK 57 + Swift mínimo en target principal mediante inline modules compile-only de autolinking, si el spike reproducible lo confirma. Alternativa SDK 58 solo con decisión material expresa, no upgrade por inercia.
- Probar primero AppIntent/AppShortcutsProvider de navegación y Quick Actions con UIApplicationShortcutItems/deep links; parámetros tipados y rutas canónicas de Expo Router. El informe señala restricciones de frases y número de App Shortcuts, e indexación dinámica mediante AppEntity/IndexedEntity; comprobar límites vigentes, variantes, descubrimiento real y permisos. No prometer Siri sin pantalla, Spotlight o escritura background por leer docs.
- Escritura inicial segura: abrir app autenticada con datos precompletados o intención confirmada, reutilizar Mobile API y sus recibos. Swift con red propia para ejecución sin JS es una alternativa a investigar, no aprobación para compartir tokens, acceso directo a BD o implementar un segundo dominio. Validar proceso/Keychain, auth, bloqueo, respuesta perdida, idempotencia, cambio de cuenta y CAS; fallback a app si no hay garantía. F1 debe existir para registrar suplementos.
- Personal Team: perfiles de siete días, App IDs/dispositivos y capacidades limitados; push deshabilitado en configuración actual. Confirmar cupos y necesidad de Siri entitlement con Apple y firma real, no asumir que están demostrados. Preservar variantes, entitlements, App Group, sesiones y Live Activity. No crear extensiones/targets innecesarios ni alterar firma.
- F2.0: spike mínimo de navegación en Dev con toolchain fijado, generación reproducible y evidencia de extracción/metadatos, build/firma y aparición en Atajos/Spotlight con autorización de instalación/QA. Separar factibilidad de escritura background y consultas de las de navegación; no bloquear fallback seguro. Coordinar con F3.0 sin duplicar pruebas.

Referencias de investigación: [Expo App Intents](https://docs.expo.dev/versions/latest/sdk/app-intents/), [autolinking changelog](https://github.com/expo/expo/blob/main/packages/expo-modules-autolinking/CHANGELOG.md), [Apple App Intents](https://developer.apple.com/documentation/appintents), [capacidades iOS](https://developer.apple.com/help/account/reference/supported-capabilities-ios/). Verificar contra versión exacta y código instalado.

## 14. Preflight F2.0 — 16/12/2026

Estado técnico actual, arquitectura recomendada, catálogo candidato, diseño de routing, matriz de viabilidad, spike preparado e incrementos: [F2.0 — preflight documental y técnico](../f2-0-preflight-2026-12-16.md). Es inspección y diseño; el spike nativo de §9 no se ejecutó, así que F2.0 no está acreditado. El baseline de §9 y §13 es histórico: las versiones vigentes están en ese documento.

## 15. F2.1 — catálogo y routing seguro

Implementada en TypeScript (#796), sin Swift ni build. Ids y parámetros definitivos, URLs admitidas, sesión y cuenta, límites, pendientes nativos y checklist físico: [F2.1 — catálogo de integraciones y routing autenticado](ios-integrations-routing.md). Ese documento reemplaza al catálogo *candidato* de §14 donde difieran.
