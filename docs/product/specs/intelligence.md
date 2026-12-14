# OWNLEVEL — F5 · Intelligence

## Decisiones vigentes del Product Owner — 14/12/2026

**Alcance vigente 14/12/2026:** solo evolución iOS; Web existente sin cambios de interfaz o funcionalidades, con compatibilidad de contratos y regresiones aplicables. Apple Watch fuera. QA física diferida, no acreditada ni bloqueo general de avance; capacidades nativas no demostradas siguen condicionadas. La aprobación es de planificación/producto, no de código, migraciones, builds, instalación, producción, permisos, pilotos o contratación. Las decisiones anteriores no modificadas conservan vigencia. Esta nota prevalece sobre referencias históricas contradictorias a adopción/paridad Web o decisiones aún pendientes.

- **I1:** Unificar sobre el núcleo de asociaciones existente si supera calibración; reutilizar lectores, no tercer motor. Preservar motor/contratos de Web existente y evitar regresiones; no retirar rutas Web por esta decisión.
- **I2:** 90 días iniciales; 180 y 365 opcionales si cobertura, método, presupuesto y validación lo permiten. Rango efectivo visible, abstención cuando corresponda.
- **I3:** Comparar políticas de falsos destacados del 1 % y 5 % mediante calibración reservada antes de elegir. Ninguna tasa queda aprobada como threshold definitivo; controlar familia y miradas repetidas.
- **I4:** Definir magnitud útil específica por variable/familia y validarla; no convertir ejemplos del informe en umbrales aprobados.
- **I5:** Delegar ceros, día de semana, faltantes y seguimiento al protocolo técnico con pruebas, reglas predefinidas, elegibilidad y cobertura; no inventar ceros ni seleccionar ventanas a posteriori.
- **I6:** Mostrar número de preguntas exploradas de forma privada si resulta útil; sin telemetría externa ni inferir evidencia por cantidad de consultas.
- **I7:** Estudio técnico primero; piloto prospectivo voluntario y autorizado por separado solo si supera requisitos. No predicciones publicadas sin temporalidad, potencia, calibración, utilidad y comparación con basal.

Correspondencia con §13: I1–I4 resuelven dirección de los puntos 1–4; I5 delega 5–6 al protocolo; I6 resuelve 7; I7 resuelve 8. Punto 9 (#367 preregistradas fuera de F5 salvo autorización independiente) permanece vigente. R0 integrado #710: no repetir auditoría. R5 pasa a OBSERVE de iOS/contratos compartidos y regresión Web existente; no paridad de interfaz ni retiro de Relaciones en Web. No sustituir #715/#725 por F5 ni bajar gates. Mantener reserva/calibración y decisiones científicas exactas pendientes.

Registro íntegro: [20 decisiones confirmadas](../decisions-2026-12-14.md). Los bloques de investigación anteriores son antecedentes; los gates técnicos siguen pendientes.

**Revisión 1 · 03/12/2026 · Diseño de producto aprobado.** No autoriza implementación, experimentos con registros personales, piloto, publicación de pronósticos ni cambios de infraestructura. Continuación de la [épica #690](https://github.com/IS03/Ownlevel/issues/690), [plan maestro Notion](https://app.notion.com/p/425a0fc666a481d4a941cd979b69d645) y [R0 integrado](../../progress/ownlevel-intelligence-r0.md) ([PR #710](https://github.com/IS03/Ownlevel/pull/710)). [Roadmap](../../../ROADMAP.md) · [AGENTS](../../../AGENTS.md).

## 1. Decisiones aprobadas y objetivo

| Tema | Decisión |
| --- | --- |
| Navegación | Progreso conserva portada y salidas de Evolución; Tendencias sustituye Qué influye / Relaciones al alcanzar paridad, sin nueva tab principal. |
| Descubrimiento | Hallazgos automáticos, preguntas prearmadas y constructor manual. |
| Período | 90 días iniciales; recalcular al cambiar fechas. |
| Preguntas guardadas | Definición con período dinámico o fijo, no conclusión congelada. |
| Calidad | Selección conservadora con cobertura y estabilidad verificadas; descripciones no destacables disponibles en Explorar. |
| Cambios | Detectar diferencias entre períodos recientes y anteriores. |
| Pronósticos | Investigar frecuencia de entrenamiento primero; publicar solo si supera gate científico. |
| Piloto | Si temporalidad histórica insuficiente, permitir diseñar piloto prospectivo opt-in con consentimiento explícito y autorización posterior. |
| Avisos | Primero internos, externos opcionales después; solo novedades relevantes, categorías y límites configurables. |
| Plataformas | iOS como único frente de adopción; preservar accesos y comportamiento de Web existente. |

Nombre interno OWNLEVEL Intelligence; visible «Tendencias». Cuatro experiencias: Evolución (hechos y cambios), Tendencias (patrones históricos y exploración), Pronósticos (estimación futura validada), Avisos (novedades relevantes). No equiparar sus resultados. Útil con poco historial, sin IA obligatoria ni conclusiones forzadas. No convertir correlación en causalidad, diagnóstico, prescripción ni certeza futura.

La aprobación resuelve dirección UX pendiente de R0 y decisiones de producto. No supone aprobación de política estadística concreta, modelo, retención, thresholds, contratación ni infraestructura. R0 no se repite de cero; conciliar cambios desde su corte y cerrar decisiones técnicas antes de R1.

## 2. Evidencia existente y coordinación

Main verificado en diseño `11d2da369b53552dce5cce03e1950dcf841b6f8c`. R0 (auditoría sobre `3c7ada9441feb1ef8ea6198ce4554891a0876236`, 03/12) integrado por #710. El [documento R0](../../progress/ownlevel-intelligence-r0.md) conserva inventario de rutas, fuentes, métodos, propuesta de contrato, presupuesto y protocolo. Es evidencia de lectura, no validación empírica. Revalidar al ejecutar; distinguir código integrado, despliegue, build, QA física y evaluación científica.

- Evolución y comparaciones ya existen por dominio en Mobile/Web, con alcances distintos. Mobile usa Panorama, vistas trends, explorar, compare, period y performance-insights. Web tiene Progreso, relaciones y destinos de dominio. Preservar filtros, períodos/A-B, navegación y registros.
- Web `src/lib/progress/relationships`: catálogo, Spearman, grupos, alineación temporal y highlights. Mobile Qué influye: `src/lib/mobile-api/progress-influence{,-model,-contract}.ts`, preguntas manuales, cinco sugerencias y comparaciones de grupos. Denominadores, métodos y compatibilidad no equivalentes. No crear tercer motor; evolucionar funciones puras/lectores compartidos según R0.
- Insights/performance-insights: comparadores completo/parcial, evidencia y revisiones. Reutilizar para rendimiento, no usar sus días entrenados como calendario universal de frecuencia.
- [#689](https://github.com/IS03/Ownlevel/issues/689) conserva prioridad operativa (portada lenta). Cero nuevas consultas al arranque/portada actual como objetivo R0; F5 no condiciona correcciones urgentes.
- [#714](https://github.com/IS03/Ownlevel/issues/714) es informe descriptivo de tres meses y jerarquía; conservar métodos/contratos, no inventar agregados mensuales. Evolución no requiere predicción.
- [#715](https://github.com/IS03/Ownlevel/issues/715) diagnostica relaciones actuales y explica abstención/sin señal; reproduce solo con autorización, no ajustar umbrales a un usuario. Distinguir comparaciones parciales del nuevo calendario.
- [#725](https://github.com/IS03/Ownlevel/issues/725) amplía catálogo prearmado y respuestas descriptivas de Qué influye. Coordinar I1/I2 con R1–R4, reutilizar lo implementado; si requiere motor nuevo, derivar a #690. No ejecutar dos soluciones. Otros issues de Progreso/Cuerpo/Avisos conservan alcance (#712 cero explícito, #723 ajustes de avisos, etc.). No cerrarlos por aprobar F5.
- #367 cerró inferencia adicional not_planned, #441 descartado sin merge. [Resultado negativo](../../progress/367-441-resultado-negativo.md), [reserva](../../progress/367-preguntas-reserva-resultados.md) y [elegibilidad](../../progress/367-elegibilidad-fuentes.md) son restricciones vigentes: reserva de 44.000 historiales, fallo S2 por registro selectivo y baja potencia/utilidad para objetivo anterior. No reabrir ni usar LLM para saltarlos. Nuevo objetivo necesita evaluación independiente.

F5 comprende evolución iOS y compatibilidad del dominio compartido, no un chatbot general, asistente nutricional, red neuronal, API externa, sistema de recomendaciones causales, ni nueva fuente de verdad. IA/LLM futuro solo con decisión separada, privacidad, costo y resultados estructurados verificables; no calcula ni inventa números. MVP TypeScript/SQL y estadística clásica. F1 Suplementos y F4 catálogo podrán aportar datos compatibles en R6, nunca dependencia obligatoria de R1–R5.

## 3. UX y navegación

Progreso mantiene Evolución, comparaciones, Explorar período, Cuerpo y destinos por dominio. Tendencias ocupa el lugar reconocible de Qué influye en iOS al demostrar paridad funcional con los flujos iOS existentes; Relaciones en Web se conserva sin cambios. Durante adopción controlada, permitir entrada de prueba y mantener rutas/contratos históricos, deep links, rangos, acceso a Comparaciones y retorno a origen. No agregar dos destinos permanentes equivalentes. Pronósticos únicamente aparece si un objetivo validado se publica; no crear tab predictiva vacía ni estimación ficticia.

Propuesta de organización interna (PM puede ajustar sin perder funciones):

```text
Tendencias                         [Fechas]
Últimos 90 días
[ Resumen | Explorar | Guardadas ]
Lo que muestran tus registros
[Hasta tres hallazgos diversos y válidos]
Ver todas las relaciones
```

Resumen: hasta tres hallazgos automáticos como propuesta de densidad, títulos concretos, magnitud en unidad real, grupos/denominadores y rango. No rellenar cupo con resultados triviales. Si ninguno supera política, mostrar estado «Todavía no hay patrones claros» o «Faltan registros comparables» según evidencia y preguntas listas. Incluir cambios de comportamiento relevantes y avisos solo cuando sus contratos estén listos; priorización y número de bloques según legibilidad. No repetir mismo hallazgo en tres tarjetas. Explorar: biblioteca agrupada por Entrenamiento, Nutrición, Descanso, Cuerpo y Mis métricas; acceso a todas las evaluadas, incluso similares/no concluyentes y causa de insuficiencia; Armar tu pregunta visible. Guardadas: definiciones persistidas y edición/eliminación de preferencia; si las tres vistas exceden superficie, usar destino equivalente sin ocultarlas.

Web aprovecha espacio para filtros y evidencia lado a lado; Mobile jerarquía editorial, navegación progresiva a detalle. SF Pro, champagne discreto, superficies ligeras en claro y tokens en oscuro; no colores moralizantes, tarjetas oscuras ni líneas sólidas decorativas, Liquid Glass en controles nativos compatibles. VoiceOver, Dynamic Type, Reduce Motion, foco/teclado Web, valores/unidades legibles, no solo color. Bocetos previos son ejemplos ficticios no diseño pixel-perfect.

## 4. Evolución y cambios entre períodos

Conservar gráficos y filtros existentes, comparación A/B, períodos y acceso a origen. Expresar cambio absoluto y relativo solo con referencia válida, fecha, unidad, cobertura, método canónico; distinguir cambio entre extremos de tendencia del conjunto. No equiparar más/menos con mejor/peor, ni «estable» con ausencia de datos. No convertir cambio de carga de un ejercicio o resultado parcial en fuerza global.

Detección de cambios aprobada: comparar períodos recientes y anteriores compatibles, cerrados y no solapados, con mismo alcance, agregación y cobertura suficiente. Ejemplo ficticio: 4 semanas previas, sesiones [2,3,2,3] → 2,5/semana; 4 recientes [4,3,4,5] → 4/semana; +1,5 sesiones registradas por semana. Mostrar semanas/denominador, límites de rango y gráfico; no afirmar cambio de hábito persistente por un extremo. Si hay variabilidad alta, inversión de patrón, cambio de etapa/rutina, cobertura selectiva o semanas incompletas, contextualizar o abstenerse. No buscar retrospectivamente entre muchas ventanas hasta hallar una diferencia grande. Definir ventanas, magnitud útil, elegibilidad y sensibilidad antes de seleccionar; cuatro semanas contra cuatro es ejemplo, no regla universal. Cuerpo/peso usa métodos y mediciones reales; no rellenar días. Nutrición siempre ingesta registrada, no ingesta real completa. Distinguir un hecho descriptivo de un hallazgo destacado o aviso validado.

A/B de Evolución continúa independiente del descubrimiento. La comparación de relaciones entre períodos, si se ofrece, debe mostrar método/cobertura y no inferir cambio significativo de correlaciones sin evidencia. Coordinar #714; no rediseñar todas las pantallas ni duplicar cálculos para F5.

## 5. Calendario, variables y elegibilidad

Proyección de lectura por cuenta/rango a partir de fechas lógicas canónicas; no nueva base de registros ni copia permanente de todo el historial. Conservar ID, tipo, unidad, granularidad, agregación, procedencia, fecha/revisión y referencia recuperable. Lectura paginada íntegra, intersección por par (no eliminación global de días por otras métricas ausentes). Estados observado (incluido cero), ausente, parcial, no aplicable, período abierto, error. Lectura incompleta no autoriza cero. No extrapolar seguimiento antes de inicio fiable o en huecos/abandonos ambiguos; determinar política de seguimiento conservadora antes de R1. Un primer registro no demuestra continuidad indefinida. Si no hay intervalo verificable, abstenerse; cero de frecuencia significa «cero sesiones registradas» en OWNLEVEL, no ausencia de actividad real.

| Variable | Semántica inicial |
| --- | --- |
| Frecuencia | Sesiones completadas vigentes por día, día entrenado 0/1; múltiples sesiones cuentan; cero solo con lectura íntegra y seguimiento elegible. |
| Métricas personales | UUID, tipo/unidad compatible y vigencia; cero explícito válido según contrato #712, ausencia desconocida; archivadas conservan historia sin reactivación automática. |
| Sueño, trabajo, pasos, agua | Valor/fecha según contrato, no deducir significado laboral o aditividad por nombre/unidad; no duplicar exposiciones diarias por sesiones. |
| Nutrición | Entradas registradas, excluir borradas, conservar macros ausentes y días parciales; ausencia no es ayuno/cero; completitud de informe no prueba ingesta real. |
| Rendimiento y series | Comparador canónico completo/parcial separado, semántica series de trabajo/calentamientos vigente, referencia y modo histórico; sin comparación no hay cero. R6. |
| Cuerpo | Mediciones reales, unidad/lado y cobertura, no imputar peso diario. R6. |
| Sensaciones | Escalas ordinales, pre/post y recepción; no usar sensación posterior como antecedente. R6. |
| Contexto y suplementos | Rutina/etapa efectiva, pauta vigente y observación de toma según F1; no inferir descanso/omisión ni aplicar configuración actual al pasado. R6 cuando elegibles. |

Día por fecha lógica, semana lunes–domingo cerrada no solapada según R0; revalidar zona y cambio de corte. Hoy/semana abierta puede mostrarse como hecho parcial, no observación cerrada automática. Para semana, conteo de sesiones en siete días elegibles; media/mediana de valores registrados y n/7; subtotal observado no equivale a total semanal. Suma solo si semántica aditiva explícita y cobertura completa. Ejemplo: 6/7 días a 8 h de trabajo, media 8 h, subtotal 48 h, total desconocido. Separar unidad/tipo/versiones incompatibles o abstenerse. No mezclar cm/kg, carga por mancuerna/total/placas. Mes/etapa descriptivo o extensión validada; no comparar intervalos arbitrarios de distinta duración. Fechas seleccionadas y ventana de descubrimiento coinciden (ver §6).

## 6. Descubrimiento, preguntas y períodos

Registro dinámico de variables por identidad, tipo (continua/ordinal/binaria/conteo), unidad, fuente, agregación, regla de cero, rango válido y compatibilidad. Métrica nueva compatible entra sin código específico por nombre. Excluir tautologías, identidades, variables derivadas equivalentes, subtotal contra propio total, combinaciones semánticamente imposibles. Canonizar pares simétricos y permitir invertir lectura si tiene sentido, sin duplicar candidatos ni cambiar evidencia inadvertidamente. Desfase solo en familias predefinidas y con temporalidad explícita; no explorar decenas de lags para maximizar efecto.

MVP: métrica diaria ↔ frecuencia/día entrenado, métrica ↔ métrica, nutrición registrada ↔ entrenamiento, métricas ↔ sesiones semanales, contexto compatible. Biblioteca de preguntas prearmadas por ámbito: jornadas de trabajo y frecuencia, sueño y sesiones, días entrenados/sin sesiones y calorías/proteína, pasos/sueño, fin de semana/resto, personalizadas válidas. La pregunta no garantiza respuesta; estado de disponibilidad explícito. Rendimiento, duración/series, peso y sensaciones según familias/contratos actuales o R6; no duplicar comparaciones ni presentar análisis aún no soportado. Tocar una pregunta abre resultado preconfigurado; opción editar manualmente.

Constructor: elegir Variable A y B compatibles (filtro recíproco), invertir cuando procede, día/semana, rango y desfase permitido; corte automático según método o manual etiquetado. Previews de definición y número de observaciones cuando se dispone, no inferir resultado al seleccionar. No pedir términos estadísticos al usuario para casos prearmados. Validar combinaciones/IDs en servidor. Sin datos: mostrar razón concreta, no consulta falsa ni escritura.

Período inicial últimos 90 días. Cambiar fechas **recalcula** hallazgos, explorador y evidencia correspondiente, no conserva silenciosamente descubrimientos de ventana anterior. Opciones 180/365 días o personalizado/todo el historial si presupuesto y elegibilidad permiten; si excede límites, indicar rango soportado y permitir elegir. No truncar ocultamente. Fecha de corte visible, rangos de comparación por separado, preservar selección al navegar y restaurar solo resultado de misma revisión; cancelar consultas obsoletas, evitar saltos. No bloquear portada con reanálisis de todo historial. Si una lectura falla, estado explícito; caché anterior fechada/rango original, nunca como resultado del nuevo filtro.

## 7. Calidad y presentación de evidencia

Métodos R0: continua/ordinal ↔ continua, Spearman con empates y grupos, media/mediana adecuada; continua ↔ binaria, tasas y diferencia en puntos porcentuales; continua ↔ conteo, sesiones medias/diferencia absoluta; binaria ↔ continua, grupos conocidos. Elegir corte por exposición sin mirar resultado (mediana sin separar empates o grupos naturales), manual etiquetado; si variable constante o división insuficiente, sin estimación válida de dirección. Delta relativo solo con denominador interpretable. No convertir rho en probabilidad, mejora o causalidad.

Política conservadora **aprobada como dirección**, no números definitivos. Candidatos R0/Notion: ≥30 pares diarios y ≥10 por grupo, o ≥12 semanas cerradas y ≥4 por grupo; cobertura ≥70 % por fuente/intersección, promedios semanales ≥5/7 días válidos; suma completa 7/7. Revalidar elegibilidad y preacordar magnitud útil por familia, estabilidad entre tramos no solapados, sensibilidad a extremos/empates, cambios de rutina/etapa, día de semana, autocorrelación, multiplicidad de pares y ausencia selectiva. Ranking por cobertura/calidad/magnitud útil/estabilidad/actualidad/diversidad; no promueve una diferencia grande aislada. Registrar cantidad evaluada y abstenciones, no confundir ranking con control de falsos descubrimientos. Validar buscador completo con nulos/efectos conocidos, límite de falsos destacados a nivel de portada y utilidad previamente acordados; reserva separada e intacta. No relajar por presión de mostrar hallazgos. Si falla, entregar exploración y comparaciones factuales sin ranking automático.

Detalle con grupos/registros/evidencia (selector propuesto): resumen claro, gráfico apropiado, denominador, unidad, magnitud, período, cobertura por variable/intersección, método/corte/desfase, exclusiones, dispersión y cautelas; paginar días/semanas y enlazar registros. Ejemplo ficticio manual: 18/24 días con menos de 8 h de trabajo registraron sesión (75 %), 7/20 con 8 h o más (35 %); diferencia 40 puntos porcentuales, 44/90 días comparables (48,9 %). No destaca automáticamente bajo cobertura candidata. No atribuir efecto al trabajo. Umbral 8 h ilustrativo, no impuesto. Otro ejemplo: 2.180 vs 2.430 kcal registradas en días con/sin sesión, diferencia 250 kcal/día; requiere denominadores y elegibilidad antes de mostrar. Mostrar alcance fijo y fecha en cada resultado; si fuente cambia, informar y recalcular en lugar de mezclar revisiones.

Estados diferenciados:
- Patrón observado: diferencia histórica que supera política conservadora validada, sin inferencia causal.
- Descripción disponible: datos/grupos calculables pero no elegibles para destacar, mostrar en Explorar.
- Sin patrón claro: suficiente evaluación, variación/dirección/estabilidad no concluyente; no significa ausencia definitiva de relación.
- Datos insuficientes: faltan comparables, cobertura, variación o referencia; explicar criterio real y qué hay registrado.
- No disponible: fuente/lectura error, autenticar/reintentar según caso; no simular estado estadístico.
- Parcial/obsoleto: etiquetar y limitar interpretación.

No utilizar «respaldado», «probado», certeza porcentual ni semáforo de hábitos. #715 conserva su diagnóstico y comparadores; no asignar causas específicas de sus umbrales a cada resultado sin evidencia. Las preguntas con poca muestra pueden mostrar hechos aritméticos si contrato lo permite, no conclusión estable. Registrar pruebas con cobertura selectiva, autocorrelación y cambios de signo; no fabricar hallazgos.

## 8. Preguntas guardadas

Guardar definición editable por usuario, título opcional, IDs de variables, grano, corte/desfase y rango dinámico (últimos N días/semanas) o fijo (fechas exactas). No persistir conclusión congelada, copia de historial ni valores personales innecesarios. Recalcular al consultar con revisión y método vigentes; mostrar rango efectivo. Si definición pasa a incompatible por unidad/tipo/archivo, informar y ofrecer editar, no reemplazar variable por homónimo. Las guardadas no se activan como alertas, no crean registros ni ejecutan tareas periódicas por sí mismas. Eliminar preferencia no borra datos. Persistencia por cuenta y paridad Web/Mobile, seguridad/retención y versionado de definición; aplicar cambios aditivos y autorización si precisa esquema. No forzar guardar para explorar. En primer acceso estado vacío con acceso a explorar. PM define momento de entrega dentro de R4/R5 y contrato mínimo sin duplicar caché derivada.

## 9. Pronósticos: investigación condicionada

R7a y R7b según R0, sin producción inicial. Primer objetivo candidato: distribución del número de sesiones completadas registradas en próximo lunes–domingo, emisión al cierre lógico del domingo. No predecir fuerza, peso, grasa, hipertrofia, ingesta ni estado mental simultáneamente. «Registradas en OWNLEVEL», no toda actividad real. Seleccionar label antes de evaluar: finalización recibida durante horizonte si reloj de recepción inmutable y anulaciones verificables; alternativa fecha lógica con conciliación fija y versiones prospectivas. R0 no prueba disponibilidad de datos en cortes históricos. Campos started_at/ended_at/log_date, consumed_at y ediciones retroactivas no prueban qué se conocía al emitir. Excluir por defecto inputs retrospectivos no reconstruibles, sensaciones posteriores, semanas futuras, rutina/etapa sin versión efectiva. El PO aún debe aprobar label, corte y maduración exactos antes de experimento.

Protocolo R0: predefinir objetivo, elegibilidad, disponibilidad, potencia, métricas, criterio de utilidad, tamaño de muestra y parada. Primero basal empírico de semanas previas y basal reciente regularizado 4/8 semanas; comparar modelo simple regularizado de conteo, solo añadir señales si aportan información temporal elegible. Walk-forward con orígenes semanales no solapados y labels madurados; train/calibración anteriores a evaluación, reserva cronológica sin reajuste, hashes de protocolo y versiones. No fuga temporal en features, selección, escalado, imputación, filtros ni calibración. Registrar predicción previa al resultado y anulaciones/ediciones según label. Evaluar MAE y CRPS discreto sobre mismos orígenes, intervalos por bloques, calibración/cobertura/anchura e información de abstención. Propuestas R0 (no thresholds aprobados): mejora MAE ≥0,25 sesiones/semana con límite inferior positivo, ganancia CRPS, cobertura nominal p.ej. 80 % sin ensanchar intervalo frente a basal, emisión ≥70 % de orígenes elegibles. Acordar potencia/tolerancias antes de abrir reserva. Otro objetivo (probabilidad mañana) requeriría estudio independiente con Brier/log loss, no reutilizar conclusiones. No trasladar calibración agregada a persona sin soporte.

Si no se reconstruye pasado, permitir propuesta de piloto prospectivo **opt-in**: consentimiento separado, finalidad, datos mínimos elegibles al corte, horizonte, versiones y resultado posterior, período/retención/borrado/revocación y costo aprobados antes de activar. No activar por haber aprobado F5; no mostrar predicciones experimentales, ni recopilar historial completo, ni usar terceros. No continuar capturas al revocar; definir tratamiento de datos derivados y eliminación. No registrar capturas periódicas sin autorización técnica/consentimiento ni suponer push/cron disponible. Evaluación reproducible con fixtures y después datos elegibles expresamente autorizados; no recopilar información innecesaria ni publicar datos de cuenta en GitHub/Notion.

R7b solo tras evidencia de utilidad sobre basal, calibración, cobertura, potencia y elegibilidad; conservar negativos. UI ejemplo ficticio: «2–4 sesiones registradas · 7–13 dic», fecha de cálculo, vigencia, intervalo nominal validado, hábito basal, señales efectivamente disponibles y cautelas; línea futura discontinua y claramente separada de observaciones. No mostrar intervalo inventado ni porcentaje de confianza sin validación. Si insuficiencia, cambio de régimen, datos obsoletos o degradación, abstenerse y explicar; no publicar pantalla predictiva vacía durante R4. No recomendaciones de alterar alimentación/descanso/entrenamiento por asociación. Reentrenar solo con control de versión y nueva evaluación. La experiencia descriptiva se entrega aunque R7 fracase. Gate científico distinto de QA física y no se elimina por cierre técnico.

## 10. Avisos relevantes

Incremento separado después de hallazgos estables y útiles según #690; no depende de publicar un predictor fallido: avisos descriptivos deben estar respaldados por su propia política, avisos predictivos requieren R7 validado. No iniciar antes de aprobar alcance/infraestructura. Primero dentro de Tendencias, título concreto, diferencia y período, acceso a evidencia, descartar y preferencias. No feed infinito ni aviso por cada registro; únicamente novedad material, estable, actual, con categoría y criterio verificable. No reciclar cambios de una misma ventana como novedad. Identidad de evento, revisión/método, caducidad, deduplicación, límites de frecuencia, pausa, control por categoría y baja; valores/límites a definir con PO antes de implementación. Evitar alertar por falta de registro como si fuese comportamiento real. Guardar pregunta no habilita aviso. No resumen semanal automático en alcance aprobado.

Notificación externa después, optativa con permiso de sistema y consentimiento de app, contenido genérico protegido por defecto en bloqueo, categorías, pausa y caducidad. Reusar Avisos #639/#723 donde compatible; recordatorio local no equivale a push inteligente. Verificar Personal Team, capacidades reales, entrega, seguridad, costos, fuentes frescas y ejecución; no introducir cron/push/servicio pago sin decisión separada. No prometer actualización remota ni entrega exacta. Si no viable, conservar experiencia interna. Sin texto moralizante, alarmismo, diagnóstico ni recomendaciones causales.

## 11. Arquitectura, presupuesto y secuencia R0–R7

Reutilizar lectores canónicos y motor `src/lib/progress/relationships` + insights-engine para rendimiento; compartir funciones puras y contratos Web/Mobile, no duplicar fórmulas. API v1 autenticada / Web SSR con mismo servicio de lectura; RLS/ownership, validar IDs/rango y parámetros; sin service_role, acceso directo de cliente ni inicialización/escrituras por abrir. Proyección bajo demanda por revisión, lectura paginada por familia, no N+1 por relación/gesto, presupuesto por candidatos, evitar todo historial en portada. Contrato conceptual summary/explore/evidence, versiones/revisión, período efectivo, cobertura, grupos, unidades, exclusiones/cautelas y cursor paginado de evidencia ligado a cuenta/revisión. R0 decide ruta exacta; EXPAND → ADOPT → OBSERVE → CONTRACT, clientes instalados intactos, no retirar anteriores sin paridad.

Cache key por cuenta/revisión/rango/fecha lógica/zona/grano/lag/vista/método, coalescer, acotar bytes/entradas y cancelar al salir/cambiar cuenta; invalidar por mutaciones/comidas/sesiones/peso/medidas/métrica/unidad/archivo/etapa/rutina y cierre del día; auditar cobertura de token de revisión, before/after coherente. Si falta fuente, bypass o expandir antes de cachear, nunca datos mezclados. Error no reemplaza éxito ni se presenta vigente. Observabilidad agregada sin valores, notas, alimentos, tokens ni IDs privados. No materializar históricos, cron, embeddings, servicios externos ni polling por inercia. Costos reales medidos, no asumir cero.

Presupuesto R0 candidato: 0 requests adicionales arranque/portada; 1 GET summary ≤30 KB por entrada explícita, 1 por exploración confirmada, 1 por página evidencia ≤25 filas/25 KB; ventana estándar 90 días ≤10 viajes DB frío (incluida revisión), 1 caliente; p95 servidor ≤800 ms frío, ≤200 ms caliente en staging fixture publicada. Medir P50/P95, CPU/memoria, filas/páginas/bytes, caché, errores, escala (>1.000 filas), red y regresión #689. Si excede, reducir costo, diferir trabajo con estado visible o limitar alcance declarado; no ocultar truncado. No afirmar objetivos medidos.

| Incremento | Entrega / gate |
| --- | --- |
| R0 | Auditoría integrada #710; conciliar versión actual y completar política/decisiones técnicas pendientes, no repetir de cero. |
| R1 | Foundation calendario y variables dinámicas; ceros, ausencia, fechas, versiones, fixtures. |
| R2 | Relaciones descriptivas, ranking conservador y cambios de períodos; validar ranking o conservar exploración. |
| R3 | EXPAND de contrato/lectores/caché/evidencia, seguridad y presupuesto; clientes previos compatibles. |
| R4 | ADOPT Mobile: Tendencias, resumen, preguntas, manual y detalle; guardadas según contrato validado. |
| R5 | OBSERVE iOS y contratos compartidos, costos, accesibilidad y regresión de Web existente; CONTRACT explícito solo si no rompe clientes existentes. |
| R6 | Extender familias de cuerpo/sensaciones/rendimiento/suplementos cuando elegibles, no imponer dependencias futuras. |
| R7a | Investigación de frecuencia semanal, protocolo y temporalidad; piloto opt-in solo autorizado; gate científico. |
| R7b | Producto pronóstico únicamente para objetivo validado; incertidumbre, abstención y vigencia. |
| Avisos | Incremento propio, internos relevantes, externos opcionales posteriormente con decisión técnica. |

No crear otra numeración de motores ni épica duplicada. PM puede agrupar/dividir, secuenciar por dependencias y justificar dónde incorporar guardadas/cambios; preservar #690, R0–R7 y los gates. Un frente de implementación, reconciliar F0 y Codex antes de autorizar, subagentes de menor esfuerzo para auditoría/pruebas acotadas, modelo principal para diseño estadístico/seguridad y revisión independiente. No ejecutar investigación/piloto por leer spec. No abrir/cerrar issues automáticamente ni prometer fechas.

## 12. Aceptación, decisiones pendientes y trazabilidad

- [ ] Navegación Tendencias sin tab principal, preserva Evolución/A-B/Explorar y rutas anteriores; Adopción iOS, conservar rutas Web existentes y compatibilidad de consulta/revisión/semántica.
- [ ] 90 días default, fechas recalculan; rango efectivo, retorno, respuestas obsoletas y límites explícitos; sin recalcular global al arrancar.
- [ ] Preguntas listas, constructor libre compatible/inversión y métricas por UUID; guardadas dinámicas/fijas editables, no alertas implícitas ni conclusiones congeladas.
- [ ] Ceros verificados de frecuencia, cero explícito métrica, ausencia/partial/error/open/no aplicable separados; semanas completas, múltiples sesiones, zona, unidad/archivo, nutrición registrada y no imputación.
- [ ] Métodos reproducibles, grupos/cobertura/exclusiones y evidencia con revisión/paginación, gráfico/unidades claros; ejemplo 18/24 vs 7/20 = 40 pp; 6/7 × 8 h = subtotal 48, total desconocido.
- [ ] Ranking conservador validado como procedimiento completo (nulos, autocorrelación, tendencia común, día semanal, múltiples pares, extremos, cambios de signo, registro selectivo, efectos conocidos); fallos conservados y fallback manual; no inferencia causal ni thresholds relajados.
- [ ] Cambios entre períodos comparables, cerrados y con cobertura, magnitud y límites, no convertir extremos en tendencia ni usar color valorativo.
- [ ] Estados de insuficiencia/sin patrón/error descriptivos, razón verificada y acceso a todas; #714/#715/#725 coordinados sin duplicación ni pérdida de funciones.
- [ ] R7a define label, maduración, temporalidad, baseline, potencia, protocolo preacordado, walk-forward/reserva, calibración y utilidad; piloto solo consentimiento/retención/borrado autorizados; no publicar si falla.
- [ ] R7b si gate supera: fecha, horizonte, incertidumbre validada, basal, abstención y cambio de régimen; ningún pronóstico retrospectivo inventado ni causal/prescriptivo.
- [ ] Avisos optativos relevantes con dedup/caducidad/pausa/categorías/límites, enlace a evidencia y privacidad; externo solo tras gate de entrega/costos.
- [ ] Seguridad, aislamiento, cache invalidación por revisión, >1.000 filas/paginación, pruebas de clientes anteriores, fixture frío/caliente y regresión arranque; objetivos de presupuesto y desviaciones medidos.
- [ ] Accesibilidad/identidad, modo claro/oscuro, foco Web, gráficos y estados legibles sin juicio; evidencia SHA/PR y pruebas; separar merge/deploy/build/QA física. Gate científico no se sustituye por QA.

Fixtures de R0: días sin sesiones en tramo elegible vs hueco ambiguo, varias sesiones mismo día, cero vs null, 6/7 días, día abierto/cambio zona, constantes/empates, macros parciales, cambios de unidad, cobertura intersección, pares simétricos, fuente caída, lecturas concurrentes/revisión, edición/borrado/logout, preguntas guardadas incompatibles. Predicción: backfill, edición y descarte alrededor del corte, label tardío, calibración fuera de muestra, abstención y fallo de basal. No usar datos privados sin autorización.

**Registro 03/12/2026:** PO aprobó navegación destination, descubrimiento both, período 90, pronósticos research, avisos staged, plataformas both; preguntas guardadas both, fechas recalculate, calidad conservative, cambios yes, piloto optin, frecuencia de avisos relevant. Autorizó consolidación documental.

**Pendientes delegados:** organización exacta Resumen/Explorar/Guardadas, hasta tres hallazgos, ventanas de cambios y límites de rango, esquema/contrato y persistencia, política de seguimiento para ceros, magnitud útil por familia, falsos destacados y potencia/calibración, label/corte/retención prospectiva y frecuencia/categorías de avisos. Resolver antes de ejecutar cada incremento con evidencia y PO si decisión material. R0 sigue fuente técnica, Notion fuente de antecedentes y #690 seguimiento único; este spec consolida decisiones UX y no borra restricciones previas. No se ejecutaron modelos, pruebas ni consultas autenticadas a registros; no se afirma capacidad predictiva ni rendimiento demostrado. F1–F5 quedan definidos; seleccionar activación con autorización tras reconciliar F0.

## 13. Investigación anticipada Duet — 13/12/2026 (insumos R1–R7)

**Estado:** investigación de solo lectura, propuestas estadísticas y cálculos sintéticos, no política definitiva ni autorización de ejecución. R0 (#710) permanece como fuente técnica; no repetirlo. Duet leyó archivos raw sin SHA exacto, no inspeccionó completamente read-model/exposures/source-adapter, no consultó cuentas ni midió Vercel. Dirección contrastó el núcleo, thresholds y modelo Mobile con main `4e10813`. No asumir validez inferencial o rendimiento general a partir de esa lectura.

### Núcleos existentes y reutilización candidata

| Motor | Evidencia de lectura / propuesta |
| --- | --- |
| `src/lib/progress/relationships` | Spearman, grupos por corte de exposición, estabilidad; umbrales fijos sin control conjunto de multiplicidad según informe. Reutilizar alineación temporal y presentación; no elevar classify() a gate de descubrimiento. |
| `src/lib/mobile-api/progress-influence-model.ts` | Heurística Welch (clara t ≥2,5 y 30 pares; moderada ≥1,5; mínimo 14 pares y 5/grupo), lectura de pares/ceros/desfases. No interpretar como inferencia calibrada. |
| `src/lib/progress/insights-engine/associations.ts` | Residuo local 28 días, bloques 14, 499 permutaciones y semilla fija, máximo sobre candidatos de resultado compartido, estabilidad/sensibilidad y ausencia selectiva; strictAdjustedP 0,01, strictPairs 40. Candidato a generalizar en R2; no trasladar los mismos bloques/umbrales a todos los pares automáticamente. |
| Protocolo #367/#441 | Preguntas preregistradas y reserva; el resultado negativo y problemas de ausencia selectiva siguen vigentes. No reactivar ni reclamar asociación contrastada sin estudio independiente autorizado. |

**F0 #715/#725:** investigar efecto de ventanas solapadas de `weightChangeByDate` (medianas de 7 días anteriores/siguientes), autocorrelación y etiquetas Welch, sin ampliar F0 para migrar motores. Conservar hechos y flujos existentes; enlazar F5 cuando el arreglo requiera nuevo contrato. El informe señala diferencia de umbrales de Web y política candidata R0, no acredita cuántos destacados actuales fallarían. No duplicar #690.

### Marco y política candidata

- R1: registrar identidad/tipo/unidad/grano/agregación/regla de cero/fuente/versión y momento elegible (previo, total del día, posterior); conservar fechas civiles, múltiples sesiones, cero explícito #712 y huecos. Una fecha declarada no prueba conocimiento al inicio de una sesión. Respetar auditoría temporal #367: sueño/pasos/métricas custom no demostrablemente previos; totales del día solo coincidencia, excluir tautologías (p. ej. pasos causados por propia sesión como antecedente), desfases 0/+1 solo en familias predefinidas; no imputación.
- Distinguir hecho descriptivo, patrón histórico observado que supera gate validado, asociación contrastada prospectiva (solo protocolo independiente) y causalidad (fuera de F5). UI no eleva nivel, no recomendar intervenciones por correlación. Mostrar unidades, magnitud, denominadores, cobertura, exclusiones y estabilidad; no convertir rho/p en probabilidad o certeza.
- R2 candidato: un solo núcleo de ranking basado en associations/stats/calibration, conservar lectores canónicos y grupos, no tercer motor ni retiro de Web/Mobile antes de paridad. Definir familia de hipótesis antes de mirar datos; contabilizar todos los candidatos y exclusiones, no seleccionar a posteriori ventanas/pares/lags ni truncar en silencio. El máximo actual usa resultado compartido: generalizar a múltiples resultados exige diseño de nulidad/remuestreo compatible, calibración de todo el procedimiento y de miradas repetidas, no asumir FWER válido automáticamente. Considerar día de semana, tendencia común, rutina/etapa, estratos o desplazamientos circulares según evidencia #367; no ajustar mediadores como confusores. Registro selectivo no se corrige por cobertura ni por selectiveAbsenceGap; abstenerse cuando proceda.
- Mantener umbrales de R0 como candidatos (30 pares/10 por grupo, 12 semanas/4 por grupo, 70 % por fuente/intersección, 5/7 medias semanales, 7/7 sumas); no son garantía de potencia. Aproximación Fisher/Bonferroni del informe: para rho 0,5, potencia 80 %, alfa 5 %, ~29 pares independientes sin corrección/~58 con 40 candidatos/~70 con 200. Con 90 días, aproximación AR(1) da ~25–75 pares efectivos según autocorrelación; no extrapolar a series arbitrarias ni presentar valores como tamaño muestral validado. Variables raras/constantes, empates, falta de variación o seguimiento insuficiente: razón explícita, no hallazgo forzado. Mantener 90 días y recálculo aprobados; 180/365 solo según presupuesto/decisión, no ampliar rango a escondidas.
- Destacados: hasta tres diversos, sin rellenar cupo. Control por familia y estabilidad/sensibilidad, sesgo del ganador explícito. Propuesta de Duet para calibración reservada: cota superior de tasa de cuentas nulas con ≥1 falso destacado ≤5 %, comparar política estricta 1 % vs 5 % antes de congelarla; no aprobar tasa ni thresholds por este documento. Nulos autocorrelacionados, efecto día semanal, totales contemporáneos, ventanas solapadas, múltiples métricas correlacionadas, cambios de rutina, registro selectivo y efectos conocidos; reserva única sin reajuste. Si falla, exploración y hechos sin ranking.
- Cambios: semanas cerradas y ventanas comparables predefinidas (candidato 4 vs 4), magnitud útil por familia y consistencia (candidato 3 de 4 recientes del mismo lado de mediana anterior). 4 vs 4 tiene resolución limitada de permutación (2/70 para contraste bilateral extremo sin empates bajo intercambiabilidad); no usar como significancia automática. La propuesta de Duet de grano semanal descriptivo es cautela a validar, no veto universal ni cambio de alcance aprobado. Theil–Sen en mediciones reales (candidato ≥8 semanas y signo por mitades) sujeto a pruebas; CUSUM/detección bayesiana fuera de R2.
- Manual/prearmadas/guardadas: misma política/versiones y denominadores; no promover resultados manuales a portada ni etiquetar como contrastados tras explorar muchas preguntas. Guardadas recalculan según spec; informar cambio de política. Registro de cantidad de consultas manuales requiere decisión, no telemetría personal automática.
- R7: sesiones completadas registradas próxima semana según label R0. No adoptar el supuesto 0–7 sesiones del informe: múltiples sesiones diarias están permitidas, distinguir conteo de sesiones de días entrenados. Primero basales empíricos 4/8 semanas y largo plazo; modelo simple de conteo regularizado (Poisson/binomial negativa candidatos), no LLM/redes ni inferir causalidad. Estudio de escritorio con potencia y simulación antes de piloto; el cálculo propio de ~40–50 semanas evaluables para mejora MAE 0,25 con desviación supuesta 0,8 es ilustrativo, no garantía ni requisito universal. Verificar potencia bajo dependencia, abstención y utilidad; respetar protocolo R0, CRPS, walk-forward, reserva, calibración, label/maduración y elegibilidad temporal. Solo piloto opt-in autorizado; si falla, conservar hechos descriptivos. No acceso a datos reales ni R7b sin gate.
- Costos: TypeScript bajo demanda, caché por cuenta/revisión/rango/grano/desfase/política, orden/semilla deterministas, sin cron/colas/materializaciones/servicios pagos como default. Microbenchmark externo sintético Node 22 (no código del repo): 6 ms 90×40×499; 17 ms 90×200×499; 51 ms 365×200×499; 230 ms 365×435×999. No son p95 de API ni costos Vercel; medir DB y presupuesto R0 (incluido arranque #689) antes de ampliar rango/candidatos. Presupuesto declarado, no truncado oculto.

### Secuencia propuesta y gates

| Incremento | Insumo adicional a §11 |
| --- | --- |
| R1 | Registro temporal y calendario con estados completos; fixtures R0, ceros, pares tautológicos y fuentes no elegibles. |
| R2 | Generalización del núcleo candidato, cambios descriptivos y calibración reservada del ranking; fallback si falla. |
| R3 | EXPAND summary/explore/evidence con revisión, política, familia, estado, cobertura, denominadores, temporalidad, exclusiones/cursor; reutilizar caché existente tras verificarla; staging/aislamiento/clientes previos. |
| R4 | ADOPT Mobile, estados dignos sin hallazgos, evidencia/constructor/guardadas según contrato, sin texto causal. |
| R5 | OBSERVE iOS, regresión de Web existente, latencia/abstención/falsos destacados en calibración, equivalencia determinista. No telemetría privada ni CONTRACT anticipado. |
| R6 | Sensaciones con receivedAt elegible, peso sin ventanas solapadas como muestras independientes, comparador de rendimiento canónico, suplementos F1 solo tomas confirmadas (no pauta, ausencia no es omisión), calibrar familias nuevas. |
| R7a/b | Escritorio/protocolo congelado/potencia; piloto autorizado si viable; producto solo con gate científico superado. |

### Decisiones históricas de investigación (I1–I7 confirmadas; protocolo técnico pendiente)

1. Motor único: A generalizar associations (preferencia preliminar), B endurecer relationships, C políticas distintas (incompatible con paridad aprobada).
2. Ventana: A 90 días con abstención (vigente), B mínimo 180 elegibles para destacados, C hasta 365 con rango visible; B/C requieren evidencia, presupuesto y aprobación.
3. Política de destacados: 5 % familiar vs 1 % estricta, nivel exploratorio separado; calibrar antes de elegir.
4. Magnitud útil por familia: ejemplos ±10 pp frecuencia, ±150 kcal registradas, ±30 min sueño, ±0,5 sesiones/semana; no thresholds aprobados.
5. Seguimiento para ceros: tramos sin registro (7/14 días candidatos), validar semántica y cobertura.
6. Día de semana: estratificar siempre o gate predefinido; contrastar potencia y calibración.
7. Constructor: si mostrar cantidad de preguntas probadas; preservar privacidad y no inferencia.
8. R7a: estudio de escritorio antes de piloto, evaluación individual; evidencia agrupada opt-in secundaria solo con protocolo/consentimiento.
9. #367 preregistradas: conservar fuera de F5 salvo incremento propio autorizado después de R5; no reabrir resultados negativos.

Referencias del informe: [R0](../../progress/ownlevel-intelligence-r0.md), [asociaciones](../../../src/lib/progress/insights-engine/associations.ts), [calibración](../../../src/lib/progress/insights-engine/calibration.ts), [relaciones](../../../src/lib/progress/relationships/thresholds.ts), [influencia](../../../src/lib/mobile-api/progress-influence-model.ts), [#690](https://github.com/IS03/Ownlevel/issues/690), [#367 resultado negativo](../../progress/367-441-resultado-negativo.md), [elegibilidad](../../progress/367-elegibilidad-fuentes.md). Bibliografía metodológica citada por Duet: Westfall & Young (1993), Benjamini & Hochberg (1995), Bretherton et al. (1999), Künsch (1989), Sen (1968), Gneiting & Raftery (2007), Hyndman & Athanasopoulos, Hernán & Robins (2020), Gelman & Loken (2013). No se revalidó toda la bibliografía ni se replicaron cálculos; usar al activar R1/R2/R7a, no repetir estudio general.
