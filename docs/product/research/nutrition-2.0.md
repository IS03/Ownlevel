# Nutrición 2.0 — investigación de producto Duet

14/12/2026. Base del informe b1e20b0; revisión de Dirección en 63e2f78 (cambio documental respecto de la base). Estado: **dirección de producto futura aprobada por el PO el 14/12/2026; sin prioridad, fase asignada ni implementación autorizada**.

## Estado al 25/12/2026

Estudio previo en [nutrition-2.0-plan.md](../specs/nutrition-2.0-plan.md): ordena las ideas en cuatro bloques y lista las decisiones que faltan. D1–D7 siguen vigentes. **El bloque 1 (idea 10), el buscador común del bloque 2 (idea 2) y el bloque 4 (copiar un momento o un día, idea 4, y el plan del día, idea 8) están integrados en main, con QA física pendiente. «Para vos» (1, 17), buscar en el historial (18) y el bloque 3 siguen sin autorizar; los días tipo (9) quedan para después.**

El estudio leyó el código y corrige estas notas del 14/12, que quedan abajo como antecedente:

- **3:** Plato ya registra directo, sin guardar plantilla.
- **10 y 11:** «Cuándo comés» existe en Progreso › Nutrición, con proteína. La hora declarada no alcanza: la que puso el reloj (`default_clock`) vale solo si cae en el mismo día que la comida.
- **13:** queda afuera. No hay plan de entrenamiento por fecha.
- **Simplificaciones C y D:** Rápido ya multiplica una guardada simple (×2 a ×20). Mobile oculta las sugerencias; Web las muestra.
- **Comprobaciones:** la comida registrada no conserva de qué guardada o alimento salió. Los escritores finales aceptan fechas futuras según las migraciones; no se probó de punta a punta.

## Fuente y límites

Informe «OWNLEVEL Nutrición 2.0» de 11 páginas, 22 oportunidades (15 mejoras, 4 módulos, 3 experimentos), cinco bocetos y seis simplificaciones. Lienzo https://claude.ai/artifact/LaeD3fqQYckzfkQSaMVMVw (acceso externo no verificado). Competencia: MacroFactor, Cronometer, MyFitnessPal, Yazio, Carbon, Lose It!, fuentes oficiales/App Store consultadas por Duet 13–14/12/2026; sin cuentas ni pruebas funcionales. No convertir sus afirmaciones en capacidades verificadas independientemente ni reproducir precios. Cifras ficticias. No publicar PDF ni información personal. F1 suplementos, F5 y #724/#714 permanecen separados.

## Inventario de oportunidades

| # | Propuesta | Clase | Correcciones y gates de Dirección |
|---|---|---|---|
| 1 | Habituales por franja | Mejora | Necesita evidencia de frecuencia por franja y vínculo de plantilla, no inferir identidad por título; opción de ocultar, no guardar/fijar por frecuencia. |
| 2 | Buscador unificado | Mejora | Entrada común, conservar métodos A mano/Rápido/Por cantidad y Plato como flujos distinguibles, según decisiones previas; no eliminar pestañas sin aprobación explícita; búsqueda por tipo, paginación, sin N+1. |
| 3 | Plato con registro directo | Mejora | Reutilizar confirmación existente; registro y guardar biblioteca son acciones distintas. |
| 4 | Copiar momento/día | Mejora | Confirmación de fecha/momento, snapshots y horas; no inventar hora declarada ni copiar totales históricos como comidas reales; idempotencia/undo. |
| 5 | Guardar varias comidas como una | Mejora | Selección explícita, conservar nutrientes parciales, versiones/snapshots; revisar contrato de ingredientes snapshot. |
| 6 | Recetas por porciones y peso cocido | Módulo | Extensión opcional de comida compuesta, no nuevo catálogo paralelo; cantidades positivas, rendimiento y peso cocido independientes, sin inventar rendimientos. Versionar y congelar valores históricos. |
| 7 | Unidades caseras | Mejora | Conversiones definidas por persona/alimento, no universales; distinguir gramos, ml y unidades; compatibilidad con cantidad base y precisión. |
| 8 | Plan del día con comidas previstas | Módulo | Dirección recomienda entidad separada de registros consumidos (D3), aunque UI unificada. Confirmación explícita, atómica e idempotente de «Lo comí», cantidad y hora efectiva revisables, no convertir fecha/hora prevista automáticamente. Sin totales, cobertura, F1, F5, exportación de consumos ni avisos duplicados. |
| 9 | Plantillas días tipo | Módulo | Depende de 8; voluntarias, copiar al plan sin registro, editar sin alterar plantilla salvo elección. |
| 10 | Proteína durante el día | Mejora | Usar DTO diario y cobertura; solo hora explícita en acumulado temporal confirmado, registro horario diferenciado, desconocida aparte; histórico resumen no comida horaria, parcial/zero separados. Sin metas por comida. |
| 11 | Reparto por momento en período | Mejora | Evaluar después de #724, reutilizar Cuándo comés si existe, no sumar a N1/N2 aprobados ni duplicar informe. |
| 12 | Objetivos opcionales C/G por tipo de día | Mejora | EXPAND compatible de plan/contexto/snapshot; apagados por defecto, unidad g, coherencia energética visible sin recalcular metas automáticamente. |
| 13 | Entreno previsto desde mañana | Mejora | Depende de fuente de entrenamiento planificado confirmada; escenario provisional separado de objetivo efectivo/snapshot, confirmar o reconciliar según regla aprobada, no alterar históricos ni balance/gasto real. |
| 14 | Días altos planificados | Experimento | Solo planificación prospectiva voluntaria, nunca compensar exceso/deficiencia de días pasados; sin implementación aprobada. |
| 15 | Etapas con fechas | Módulo según Duet | Ya existen períodos de plan/objetivo y goalStage; reclasificar como evolución/reutilización hasta preflight de editor, fechas, nombres y vigencia, no tabla duplicada. |
| 16 | Gasto observado | Experimento | Estimación por ingesta/peso con sesgo de subregistro, agua y error; 21 días no validación suficiente; exige protocolo sintético y gates de cobertura/incertidumbre, no cambiar objetivos, no diagnóstico ni regla médica. Coordinar F5. |
| 17 | Frecuentes con propuesta explícita | Mejora | Opt-in, Guardar/No sugerir, no convertir automático, sin fijación implícita; verificar fuente y persistencia de supresión. |
| 18 | Buscar historial | Mejora | Rango/paginación/caché, privacidad y reutilización de snapshots, sin descarga de todo historial en portada. |
| 19 | Día completo y cobertura | Mejora | Distinción día cerrado vs confirmación humana de exhaustividad, no reinterpretar isComplete ni informes históricos; nuevo dato opcional si aprobado. |
| 20 | Calculadora de cantidad | Mejora | Cálculo solicitado con objetivo/nutrientes/cantidad conocidos; no dividir por cero ni convertir faltantes en cero; no recomendación alimentaria. |
| 21 | Reparto de lo que falta | Mejora | Aritmética opcional según momentos elegidos, sin prescribir ni compensar; pendiente de diseño. |
| 22 | Pegar etiqueta o respuesta | Experimento | Parseo determinista, revisión explícita de unidad/base/porción, preservar estimado y origen; no guardar automáticamente ni tratar texto/IA como medición exacta. |

## Seis simplificaciones del informe

A) Acceso común con buscador, preservando flujos aprobados. B) evaluar reutilización del editor de Plato para un alimento sin retirar Por cantidad sin validación. C) Para vos opt-in, guardar explícito y suprimir, no borrar código sin inventario. D) contador de cantidad para registrar múltiples, mantener semántica e idempotencia. E) biblioteca común con tipos/filtros y fijadas explícitas 0–6, después de recetas si aporta valor, no mezclar identidades. F) etiqueta compacta de precisión y origen accesible en detalle; conservar ambos campos y no confundir etiqueta con origen.

Preservar hora y origen, momentos, #723 avisos, Live Activity de comida, objetivos y gasto, #479 y decisión de métodos independientes, precisión/ausencia/ceros, snapshots y #724. No reabrir diseño aprobado mediante esta investigación.

## Comprobaciones focalizadas

- nutrition-day-contract.ts: NutritionDayMeal expone nutrientes nullable, consumedAt, timeKnown, timeSource explicit/registration/unknown, entryKind meal/legacy_daily_summary, mealLabel, automaticMealLabel, sourceType, precision. Summary knownTotal/missingCount. No identificador de comida guardada en este DTO. nutrition-day.ts mapea raw_input para origen horario; no prueba persistencia del vínculo. QuickSource lleva ID/versión de selección, no prueba que se conserve en meal_entries. Verificar RPC/escritor y schema en preflight.
- nutrition-quick-contract.ts: QuickOption parser exige useCount y lastUsedDate nulos para saved y food; frecuencia presente en suggestion. Por ello habitual por hora de guardadas NO se deduce de los datos actuales del cliente. No emparejar títulos, no reactivar sugerencias ni cambiar contrato por esta nota.
- nutrition-meal-contract.ts y nutrition-quick-contract.ts validan forma de fecha, sin límite hoy en esos parsers. No se localizó la implementación final de ambos escritores (rutas candidatas devolvieron 404); permiso de escribir futuro no verificado. Reporte sí exige end<=today; eso no prueba restricción de escritura. Revisar API/RPC/DB con fixtures, sin registrar datos reales.
- reports-core.ts: isComplete = date < today; no declaración de que todos los alimentos fueron anotados. goalStage deriva del nombre del período nutrition_plan_period_id/nutrition_goal_period_id y fallback goal_type_snapshot (Déficit/Mantenimiento/Volumen). Report DTO ya incluye goalStage. D6 no requiere nueva entidad por defecto; inspeccionar gestión existente de períodos. No modificar #724 ni #532.
- nutrition-day-contract.ts training.source = workout/override/none/null; no previsto. Objetivo kcal/proteína y agua, no metas C/G. El plan provisional debe estar separado del estado efectivo; no cambiar el significado de effective o snapshot. Validar prioridad override/entreno real/plan y cierre del día antes de implementar.
- nutrition-saved-contract.ts: templateType manual/composite, ingredientes snapshot o food, cantidad base y fuente food; no rendimiento/peso cocido. Ampliación aditiva con versionado si se autoriza. No inferir conversión ni alterar registro anterior al editar receta.
- Competencia no verificada por Dirección; bocetos de modo oscuro son conceptuales. Sin QA, pruebas de rendimiento ni acceso a cuenta. No se verificó ubicación de Cuándo comés.

## Siete decisiones aprobadas por el Product Owner — 14/12/2026

| ID | Decisión aprobada |
|---|---|
| D1 | Sí al acceso común con búsqueda; mantener métodos independientes y sus accesos reconocibles; no eliminar Por cantidad/Rápido ni #479 sin validar diseño concreto. |
| D2 | Para vos opt-in/apagado por defecto, propuestas explícitas Guardar/No sugerir; nunca guardar, fijar o registrar automáticamente. |
| D3 | Plan aparte de consumos reales; presentación conjunta en Hoy con previstos diferenciados. Preferencia sobre estado compartido de Duet por aislamiento de agregados y compatibilidad de clientes antiguos. Diseño de datos y confirmación atómica pendientes. |
| D4 | Metas C/G opcionales apagadas por defecto; sin imponer proporciones ni cambiar kcal/proteína automáticamente. |
| D5 | Sí a escenario objetivo previsto claramente rotulado, no como entreno efectivo. Real/override tienen prioridad según contrato aprobado, no inferir sesión a partir de sugerencia de rutina ni cambiar históricamente metas sin decisión. |
| D6 | Reutilizar y mejorar etapas/períodos existentes con fechas, no crear nueva tabla antes de preflight. Preservar snapshots y datos desconocidos. |
| D7 | Registrar 14/16/22 como experimentos sin prioridad/implementación. Aprobación específica, protocolo, salida y pruebas antes de activar. |

El propietario aprobó las siete decisiones D1–D7 con las correcciones de Dirección como evolución futura. La aprobación conserva los métodos de registro existentes, las fijadas voluntarias, la separación entre previstos y consumidos, las metas opcionales, el escenario provisional de entreno y la reutilización de períodos históricos. Los tres experimentos permanecen exclusivamente documentados, sin ejecución aprobada. No se autorizan las 22 oportunidades en bloque, ampliaciones de contrato, migraciones, nuevos issues ejecutables ni cambios de prioridad F0–F5. Resolver los puntos de viabilidad pendientes al activar cada incremento; la secuencia de abajo sigue siendo candidata.

## Bocetos y secuencia candidata

P9 proteína por hora/momento (10) primero; p7 acceso Agregar (1/2/17, buscador antes de hábitos); p11 objetivos por tipo de día (12/13, fuente de entreno previsto y prioridad); p10 recetas por porción/peso cocido (6/7, 5 si conviene); p8 plan del día (8, 4 como posible facilitador, 9 después). Aritmética del ejemplo de receta/objetivos ilustrativa, no prescripción; validar reconciliación de macros/kcal y escalado de nutrientes antes de implementar. No asignar fase ni mover F0–F5. Contratos EXPAND/ADOPT/OBSERVE/CONTRACT compatibles, RLS, CAS/idempotencia, privacidad, exportación/borrado, undo cuando corresponda, límites de lectura y pruebas sintéticas. QA física diferida. No implementar, migrar ni crear issues ejecutables por leer este documento.
