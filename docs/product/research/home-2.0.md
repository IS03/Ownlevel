# Inicio 2.0 — investigación de producto Duet

14/12/2026. Informe base ae9c9bf, revisión focalizada de Dirección en 24e3c3ec22024d50634ce82ec3d19c5f17fb99bc. Estado: **dirección de producto futura aprobada por el PO el 14/12/2026; sin prioridad, fase ni ejecución asignadas**. **Actualización 23/12/2026: tramos 1 ([#862](https://github.com/IS03/Ownlevel/pull/862)) y 2 ([#864](https://github.com/IS03/Ownlevel/pull/864), [#865](https://github.com/IS03/Ownlevel/pull/865), [#866](https://github.com/IS03/Ownlevel/pull/866), [#867](https://github.com/IS03/Ownlevel/pull/867)) integrados; tramo 3 ([#869](https://github.com/IS03/Ownlevel/pull/869), [#870](https://github.com/IS03/Ownlevel/pull/870)) integrado, con plan y descanso de «Ahora» apagados por falta de fuente.**

## Estado de ejecución — 23/12/2026

| Tramo | Alcance | Estado |
|---|---|---|
|1|Oportunidades 1, 2, 3 y 4, con P8 y P9|Integrado en main ([#862](https://github.com/IS03/Ownlevel/pull/862)). Sin build ni prueba en el iPhone; pasos en [#805](https://github.com/IS03/Ownlevel/issues/805).|
|2|Cero real en `/home`, preferencias por cuenta (P7), densidad (D6), modo privado (D5, P10), métricas propias (D9), balance opcional (D7) y lecturas solo de lo visible|Integrado en main ([#864](https://github.com/IS03/Ownlevel/pull/864), [#865](https://github.com/IS03/Ownlevel/pull/865), [#866](https://github.com/IS03/Ownlevel/pull/866), [#867](https://github.com/IS03/Ownlevel/pull/867)). Sin build ni prueba en el iPhone; pasos en [#805](https://github.com/IS03/Ownlevel/issues/805).|
|3|Tipo de día en `/home` (14, D2) y su uso en «Ahora»|Integrado en main ([#869](https://github.com/IS03/Ownlevel/pull/869), [#870](https://github.com/IS03/Ownlevel/pull/870)). Plan y descanso siguen apagados: no tienen fuente en `/home`. Sin build ni prueba en el iPhone.|
|4|Semana pasada (oportunidad 15, I3) y lecturas repetidas (oportunidad 6 y D8, I4), autorizado el 29/12/2026|Integrado en main ([#1002](https://github.com/IS03/Ownlevel/pull/1002), [#1001](https://github.com/IS03/Ownlevel/issues/1001)). Sin build ni prueba en el iPhone; pasos en [#805](https://github.com/IS03/Ownlevel/issues/805). Cierra el alcance aprobado de Inicio 2.0.|

Cómo quedó el tramo 1:

- **Ahora** (`apps/mobile/src/home/home-now.tsx`): sesión activa > completado hoy > planificación confirmada > descanso confirmado > acción genérica. Los dos niveles de plan salen de `dayType` (tramo 3), pero el servidor todavía no tiene una fuente que los declare: no se muestran. Con el día abierto dice «Hasta ahora».
- **Desactivar Ahora:** en el tramo 1 dependía de `HOME_NOW_ROW_ENABLED`; el tramo 2 lo reemplazó por el interruptor del usuario (D3). Apagada, vuelve el bloque anterior.
- **Agua: retirada de Nutrición por decisión del PO, 24/12/2026** ([#887](https://github.com/IS03/Ownlevel/issues/887), [#889](https://github.com/IS03/Ownlevel/issues/889)). Queda una sola vez en Inicio, como métrica del módulo Métricas.
- **Nutrición compacta (24/12/2026):** calorías con su barra y una sola fila de macros. El objetivo de proteína se ve en Nutrición.
- **Arrancar rutina (24/12/2026):** cuando no hay nada en curso, hecho ni planificado, «Ahora» es el botón champagne de antes de #862, sin título ([#886](https://github.com/IS03/Ownlevel/issues/886)). Las demás prioridades siguen como fila.
- **Grupos musculares:** series completas de trabajo por grupo, sin juicio de volumen ni recuperación.
- **Vacío:** `/home` manda `0` en calorías y proteína tanto para un cero real como para un total desconocido. Inicio lo resuelve con la cantidad de comidas y con la lectura del día que ya tenía. El tramo 2 amplió el contrato: `/home` manda cuántas comidas no tienen el dato. Contra un servidor anterior, y con la lectura del día fallida, todavía puede verse 0.
- **Tira semanal (D8):** resuelta en el tramo 4: la lectura se mantiene.

Cómo quedó el tramo 2:

- **Preferencias** (`home-preferences.ts`, `home-preferences-storage.ts`): solo en el dispositivo, clave versionada por cuenta, leídas detrás del splash antes de iniciar los recursos. Sin nada guardado, Inicio queda como estaba. Una lectura fallida no pisa lo guardado. No se sincronizan entre dispositivos.
- **Orden:** botones Subir y Bajar siempre visibles; no hay arrastre.
- **Entrenamiento oculto:** la sesión en curso, o la imposibilidad de comprobarla, aparece igual arriba de todo. «Ahora» es la forma de ese módulo, no uno aparte.
- **Métricas propias:** mismos IDs. Siguen a Nutrición hasta el primer cambio; una métrica nueva aparece al final.
- **Densidad:** Compacta solo reduce espacios. Con letra del sistema mayor a 1,3 se usa Cómoda.
- **Modo privado** (`home-view.tsx`): tapa textos, metas, proporciones dibujadas, etiquetas de VoiceOver y avisos de guardado. Con calorías tapa también macros y balance, porque permiten calcularlas. Se vuelve a tapar al perder foco, en `inactive` o segundo plano y al cambiar de cuenta. No es un bloqueo. Las métricas propias se reconocen por nombre y unidad: una con nombre poco claro puede quedar a la vista. La miniatura del selector de apps solo se puede comprobar en el iPhone.
- **Lecturas** (`home-data.ts`): «Esta semana» es dueña de `calories`, `habits` y `training`; «Progreso», de `progressBody` y `progressRecords`. `home` y `today` se piden siempre. Al ocultar se descarta lo leído y al mostrar se lee de cero cuando Inicio está en pantalla.
- **Conteo de solicitudes** (`home-gating.test.tsx`, lectores simulados; no mide tiempo, bytes ni red):

| Módulos ocultos | Frío | Tibio | Foco > 30 s, primer plano o pull | Tras comida | Tras peso | Tras sesión |
|---|---|---|---|---|---|---|
|Antes, cualquiera|7|4|7|4|4|5|
|Ninguno|7|4|7|4|4|5|
|Esta semana|4|2|4|2|3|3|
|Progreso|5|2|5|4|3|4|
|Los dos|2|0|2|2|2|2|

- **Corrección al contraste de abajo:** `recent` e `historyComplete` ya no alimentan la hoja «Última vez», que carga sus propios datos. Hoy `training` solo lo usa «Esta semana».

Cómo quedó el tramo 3:

- **Contrato** (`buildMobileHomeDayType`, `src/lib/mobile-api/home.ts`): `dayType.training` y `dayType.work`, cada uno con estado y fuente. Sale de la fila de `day_logs` que `/home` ya leía: ninguna consulta, columna ni join de más.
- **Trabajo:** `work` u `off` según el cronograma o la corrección del día; sin ninguno, `unknown`.
- **Entrenamiento:** el servidor manda `done` o `unknown`. `gym_override = true` significa «entrené y no pude registrarlo»: es un hecho, no un plan. Con plan o energía actuales el resolver no lo tiene en cuenta y queda `unknown`.
- **Sin planificación:** ninguna tabla asigna una rutina a una fecha ni a un día de la semana.
- **Sin descanso en `/home`:** la base impide `gym_override = false`, y la fuente `none` es ausencia, no descanso. La única declaración de descanso está en Suplementos (`supplement_day_contexts`), sin una relación que permita sumarla a la consulta actual.
- **Cliente:** «Ahora» lee `dayType` y mostraría los dos niveles si llegaran. Un servidor viejo, un estado nuevo o una fuente que no puede declararlo quedan como `unknown`.

Cómo quedó el tramo 4 ([#1001](https://github.com/IS03/Ownlevel/issues/1001)):

- **Semana pasada:** el título «Esta semana» abre un menú con las dos semanas. Cambian las tres páginas del mismo carrusel; no hay tarjetas ni filas nuevas. Al empezar otra semana, vuelve sola a la actual.
- **Lectura a demanda** (`home-previous-week.ts`): no se pide nada hasta elegirla. Nutrición y Hábitos se leen con su rango exacto. Entrenos sale del historial que Inicio ya tiene, si llega hasta antes de esa semana; si no llega, se lee aparte.
- **Datos:** cobertura sobre los 7 días de la semana cerrada. Sin dato, cero y error siguen siendo distintos. Si una sesión no tiene duración dice «Duración incompleta».
- **Contrato:** `GET /progress/habits?week=previous`, opcional y sin migración. Las respuestas anteriores no cambian. Contra un servidor viejo, solo la página Hábitos queda «No pudimos cargar».
- **Tira semanal (D8): la lectura del historial se mantiene.** `/home` no dice si alguna vez entrenaste, y de esas sesiones sale también la duración estimada de Preparar sesión. Quitarla perdería información.
- **Historial compartido** (`training-week.ts`): Inicio y Entrenar usan una sola lectura de la semana, como ya hacían con `/home`. La última sesión de cada rutina en Entrenar sale de todo lo que esa lectura recorrió, no solo de la semana.
- **Después de guardar algo:** si otra pantalla ya releyó un dato compartido después de ese cambio, Inicio lo usa en vez de pedirlo de nuevo. Solo vale una lectura confirmada o en curso que haya empezado después del cambio.
- **Al arrancar una sesión:** se actualiza lo que está en pantalla. El resto se lee al volver.
- **Precarga de Progreso:** no se repite si lo ya leído hoy sigue válido. Progreso igual lo muestra y lo actualiza al abrirse. La precarga de Nutrición no cambia, porque también alimenta los recordatorios de hoy.

Solicitudes por momento, con la misma prueba sobre `main` (`cf22f6a3`) y sobre este tramo (`home-shared-reads.test.tsx`, cliente simulado; no mide tiempo, bytes ni batería). Incluyen las precargas:

| Momento | Antes | Después |
|---|---|---|
|Abrir Inicio|12|12|
|Pasar a Entrenar 5 s después|2|1|
|Volver a Inicio pasados 30 s|12|8|
|Volver a Inicio pasados 30 s, con Entrenar recién leído|11|6|
|Volver a Inicio después de terminar una sesión|11|10|
|Pasar a Entrenar 5 s después de eso|3|1|
|Volver a Inicio después de guardar una comida en Nutrición|9|8|
|Arrancar una sesión desde Inicio|7|2|
|Elegir la semana pasada|No existía|2, o 3 si el historial leído no alcanza|

Alternativas para encender esos niveles. Ninguna está autorizada:

| Alternativa | Qué habilita | Costo |
|---|---|---|
|A. `/home` lee `supplement_day_contexts` de hoy|Descanso y «hoy entreno» declarados|Una consulta más por `/home`, por clave primaria. Sin migración. Solo sirve a quien marca el día en Suplementos.|
|B. Una función que devuelva la fila del día y ese contexto juntos|Lo mismo que A|Una migración EXPAND. Ninguna consulta más.|
|C. Plan semanal propio de Entrenar (rutina o descanso por día)|Los dos niveles, con el nombre de la rutina|Migración, API y pantalla para cargarlo. Corresponde a Entrenamiento 2.0.|

Recomendación: A si se quiere el descanso pronto; C para la planificación. Con A, el contrato necesita una fuente nueva para distinguir esa declaración.

## Fuente y alcance

Informe «OWNLEVEL Inicio 2.0», 11 páginas, 3 alternativas, 5 bocetos y 20 oportunidades. Lienzo aportado https://claude.ai/artifact/EbAfpAJYj8w59zLxuwFD3j (no se verificó acceso externo). Datos ficticios y render conceptual, no prueba iOS. No publicar PDF ni datos personales. A «Hoy, en orden» aprobada: jerarquía editorial, fila Ahora contextual, orden estable del usuario. B «Tablero de cifras»: rescatar configuración/densidad, no adoptar cuadrícula genérica. C «Línea del día»: dependiente de F1 y Nutrición 2.0; conservar como alternativa futura, no aprobada.

## Contraste de código y rendimiento

- apps/mobile/src/home/home-data.ts: siete recursos home, today, calories, habits, training, progressBody, progressRecords. No confundir recursos lógicos con siete GET efectivos: home/today compartidos y caché; training loadTrainingWeek hasta 4 páginas (si excede presupuesto devuelve unavailable, no totales parciales). Prefetch de nutritionWeek y Panorama cuando homeSettled/visible, no equivalente necesariamente a dos GET. El informe describe 2 recursos preparados antes del splash y 5 después; orden temporal del arranque no medido por Dirección. Foco 30 s, nueva fecha, foreground, pull-to-refresh y dominios de escritura; verificar cada vía y no romper coalescencia/cancelación ni invalidación. Medir baseline con fixtures, cold/warm, regreso de pestaña, sesión activa, errores, cambio cuenta/día.
- home-data.ts: hoy todos los recursos se declaran; refreshNow recorre HOME_READS, invalidate recarga home/today/calories. Ocultar UI no elimina consultas. Preferencias con hidratación por cuenta antes de iniciar recursos exclusivos, gating inicial/foreground/foco/pull/reload/prefetch sin violar reglas hooks; recursos compartidos siempre disponibles cuando otro consumidor activo los necesita. Mantener revision bookkeeping de recursos desactivados para reactivación, no presentar snapshot obsoleto como vigente. No cancelar una lectura promovida/compartida por otro consumidor (#689). homeSettled debe excluir recursos desactivados sin bloquear precargas. No reactivar por escribir en módulo oculto salvo consumidor necesario. No prometer ahorro exacto antes de medir.
- src/lib/mobile-api/home.ts y apps/mobile/src/api/home.ts confirman waterL/waterTargetL, mealCount, energyBalanceKcal, summary.trainingDays/muscleGroups/routines/sessions/sets/minutes, todaySessions y activeSession. No exponen día entreno/trabajo efectivo en este DTO; informe señala cálculo upstream, no verificado en Dirección. EXPAND aditivo con clientes antiguos y desconocido explícito, no inferir descanso de ausencia de sesión. D2 requiere comprobar prioridad y procedencia de contexto nutricional real/override/plan; no usar horarios de Avisos como prueba de planificación efectiva, ni crear nueva consulta. /home calories/proteinG actualmente usan ??0; no etiquetar como consumo confirmado si no hay base, conservar semántica de contrato y distinguir lectura indisponible, sin registro y cero real; si DTO no distingue, no inventar y separar ampliación.
- home-week.tsx: TrainingSummary ya usa summary.trainingDays como fallback y weekStrip de historial cuando disponible; primer uso depende de training.data.everTrained. home-data.ts recent/historyComplete también alimentan hoja inicial «Última vez». No quitar lectura paginada global por sustituir tira: comprobar todos los consumidores, estado de primer uso (no entrenó nunca vs semana sin sesiones), rango, sesión actual, navegación por fecha y últimas rutinas, exactitud y latencia. Posible carga a demanda de detalle en hoja solo si no degrada flujo; no N+1. Si no hay equivalencia, mantener lectura.
- Lecturas de semana actual cubren lunes a hoy, no semana anterior. La oportunidad 15 del informe necesita recurso/caché anterior confirmado (mismo rango/revisión) o lectura explícita justificada y aprobada, nunca afirmar costo cero ni reusar datos de otra semana. No duplicar #714 (trimestre) ni avisos #723. No mostrar hoy como finalizado a las 20, ni dividir por siete como si todos fueran días elegibles; separar días cerrados elegibles, cobertura y parcialidad.
- F1 spec ya aprueba Inicio B compacto al crear primer suplemento y no degradar arranque; no convertir editor genérico en bloqueo de F1 ni alterar orden F0–F5. F3 selección por instancia y privacidad independiente; no asumir que preferencias de Inicio llegan a widget. Las 3 integraciones futuras requieren contratos y autorización propios. No afirmar que futuras fases no añadirán lecturas hasta medir presupuesto.

## Veinte oportunidades (clasificación original y correcciones)

| # | Oportunidad | Clase original | Restricción |
|---|---|---|---|
|1|Agua bajo proteína (**retirada por el PO, 24/12/2026**)|Visual|Dato /home, unidades, ausencia/objetivo nulo y sobreobjetivo, no duplicar carga rápida ni alterar #727.|
|2|Fila Ahora|Visual|Una sola acción prioritaria, sesión activa > completado hoy > planificación confirmada > descanso confirmado > acción genérica; no ofrecer repetir rutina como pendiente tras entrenar. Sin rutina asignada, abrir selector; no inventar próxima rutina/horario. Peso opcional solo con preferencia/recencia acreditadas, no presión.|
|3|Grupos musculares de semana|Visual|Datos /home, unidad real, no volumen óptimo ni recuperación; coordinar Entrenamiento 2.0.|
|4|Regla de vacío|Visual|Sin registro, cero válido, parcial, error, caché con antigüedad diferenciados.|
|5|Promedios/cobertura|Visual|Denominador por indicador y días cerrados según método existente; no declarar toda ingesta registrada.|
|6|Tira desde /home|Interna|Gate de paridad y consumidores del historial arriba.|
|7|Menú de registro rápido|Visual|Reusar hojas existentes, sin segundo guardado ni cambiar navbar aprobada automáticamente; accesible y acciones claras.|
|8|Proteína fija|Visual|Valor y objetivo histórico/efectivo, aritmética sin juicio; no sustituir alternancia consumido/restante ni inventar objetivo.|
|9|Ajustes → Inicio|Preferencia|Mostrar/ocultar/reordenar por cuenta, persistencia local versionada; reset explícito, migración conservadora, sin módulos futuros activos ficticios.|
|10|Densidad|Preferencia|Cómoda/Compacta, Dynamic Type y accesibilidad prevalecen; tamaños táctiles, no truncar.|
|11|Privacidad|Preferencia|Opt-in, peso/medidas, calorías opcionales; ocultar también textos secundarios, gráficos, accesibilidad, capturas de app switcher si viable, reocultar al perder foco/background/cambio cuenta; no prometer seguridad criptográfica. Revisar fugas por valores derivados.|
|12|Métricas propias de Inicio|Preferencia|Selección/orden independientes, no crear métricas duplicadas ni modificar lista activa de Nutrición; respetar archivo y cuentas.|
|13|Hora del día|Preferencia|Solo fila Ahora contextual configurable; no mover módulos ni convertir el día en cerrado antes de medianoche. No aplicar cortes 11/20 como regla rígida sin validación.|
|14|Tipo de día en /home|Contrato|Campo aditivo con estado/procedencia verificable, sin GET adicional; comprobar gasto servidor y fuente; desconocido no descanso.|
|15|Tu semana pasada|Visual según informe|Reclasificar como dependiente de lectura confirmada; no calcular desde semana actual. Descartable, no nuevo GET inicial sin decisión.|
|16|Balance energético|Preferencia|Desactivado por defecto, estimación explícita y datos suficientes; no predicción de peso.|
|17|Suplementos|Contrato/F1|Inicio B ya aprobado, módulo optativo según F1, no hacer editor genérico requisito previo.|
|18|Comidas previstas|Contrato/Nutrición 2.0|Plan separado, solo confirmado suma.|
|19|Pasos/sueño Salud|Contrato/Apple Salud|Importación aparte, opt-in, manual prioritario, procedencia y ausencia.|
|20|Widget Tu día|Preferencia/F3|Selección propia por instancia, privacidad y actualización independiente, no duplicar F3.|

## Nueve decisiones aprobadas por el Product Owner — 14/12/2026

| ID | Decisión |
|---|---|
|D1|A editorial, adoptar personalización útil de B; C permanece en investigación.|
|D2|Exponer tipo de día efectivo y fuente en /home tras verificar upstream, EXPAND compatible y sin consulta adicional; desconocido explícito.|
|D3|Solo fila Ahora cambia automáticamente, desactivable; orden de módulos decidido por usuario. Resumen de noche no sustituye módulos ni afirma día cerrado.|
|D4|Widget Tu día selección independiente por instancia según F3; no replicar preferencias sensibles automáticamente.|
|D5|Modo privado voluntario apagado inicialmente: peso/medidas, calorías opcionales; reocultar al perder foco/background/cambio cuenta, no exponer en accesibilidad; gate de fugas.|
|D6|Cómoda por defecto y Compacta opcional, tamaño del sistema manda.|
|D7|Balance estimado opcional, apagado inicialmente; nunca sumar al gasto ni valorar como mejor/peor.|
|D8|Sustituir tira por /home únicamente con paridad comprobada y sin perder everTrained/Última vez/detalle, mantener lectura si necesaria.|
|D9|Selección y orden de métricas de Inicio independientes de Nutrición, mismos IDs y registro canónico, respetar activas/archivadas. Inicializar desde selección vigente para no perder accesos.|

El propietario aprueba D1–D9 y las correcciones de Dirección como evolución futura. Se ratifica A, el orden elegido por el usuario, la fila Ahora configurable, las preferencias independientes, la privacidad voluntaria y la densidad adaptable. La reducción de lecturas queda condicionada a consumidores, caché, invalidación y paridad comprobadas; no se autoriza eliminar lecturas compartidas ni afirmar ahorro antes de medir. El tipo de día exige comprobar su fuente y compatibilidad del contrato; el resumen de la semana pasada requiere datos del rango correcto. No se aprueba ejecutar las 20 oportunidades en bloque, ampliar contratos, crear issues ejecutables ni modificar prioridades F0–F5. El editor genérico no es requisito previo de F1; las integraciones mantienen sus propios gates. La secuencia siguiente sigue siendo candidata.

## Cinco bocetos y secuencia candidata

P7 Ajustes Inicio: lista ordenable con acciones accesibles subir/bajar, toggles, contexto, densidad y privacidad. P8 Ahora: sesión activa, completada, planificada, descanso, genérica, peso opcional; corregir prioridad del informe para no ofrecer plan pendiente tras finalizar; no duplicar tarjeta Entrenamiento ni perder acceso a reanudar cuando se oculta módulo. P9 mañana/noche: conservar layout; «Hasta ahora» en lugar de «Así cerró hoy» mientras fecha abierta, solo contextualizar Ahora, no cambiar todo Inicio. P10 primer uso y privado: ejemplos claramente etiquetados, acción única, no sustituir error por cero; ocultar cifras y derivados. P11 semana pasada y módulos futuros: exigir rango confirmado, no agregar automáticamente; integrar solo al activarse fases autorizadas. Claro/oscuro, SF Pro, champagne discreto, degradados #727 limitados, Liquid Glass controles; no tarjetas pesadas, no colores moralizantes. Bocetos no prueban rendimiento ni VoiceOver.

Paso 1: datos existentes y estados, agua/grupos musculares, Ahora solo con fuentes acreditadas, optimización tira condicional; no nuevos GET iniciales. Paso 2: preferencias locales por cuenta y gating de lecturas exclusivas, reset, densidad, privacidad, métricas propias; medir cold/warm, foco, escritura, reactivación y cachés compartidas. Paso 3: contrato tipo de día aditivo, verificar coste backend; después módulos por sus fases. Secuencia candidata, no fase nueva ni modificación de F0–F5. Ninguna idea autoriza código, migraciones, nuevas dependencias o build. Pruebas focalizadas de datos/estado/caché/privacidad y navegación, typecheck/lint al activar, QA física diferida. Codex continúa #714 T1 por separado.
