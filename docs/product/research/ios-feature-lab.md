# Laboratorio de funcionalidades iOS — Duet

**Descartado entero por el PO el 24/12/2026.** Se conserva como historia; nada de este documento está pendiente de ejecución.

## Prioridad futura ratificada — R2/N2, 14/12/2026

Idea 7 (Lugares de entrenamiento) será parte del primer bloque de evolución del banco junto con Entrenamiento 2.0, después de F1–F5. Las otras ideas permanecen sin orden de ejecución asignado; sus prioridades internas son candidatas. N2 ratifica navegación/formulario precompletado primero para idea 1, escritura directa solo fiable y autenticada. No altera D1–D11, ni amplía #723/F2 automáticamente. [Registro de decisiones](../decisions-2026-12-14.md).

Fecha: 14/12/2026. Base del informe: `0db376f`. **Dirección de producto futura decidida por Dirección por delegación expresa del propietario («Decidí vos»). D1–D11 resueltas. Sin fase, prioridad de implementación ni autorización de código asignadas.** F0–F5 conservan orden y alcance iOS.

## Fuente y límites

Informe «OWNLEVEL · Laboratorio de funcionalidades iOS», 12 páginas, 30 oportunidades con siete puntos, cinco bocetos en claro y oscuro, clasificación y fuentes. Lienzo: https://claude.ai/artifact/Hfknxh2etuQ8cvSZjRLVVM (no se verificó acceso externo). Páginas 1–4 resumen, fuentes, clasificación y decisiones; pp. 5–9 cinco bocetos; pp. 10–12 fichas de ideas. Duet declara consulta de fuentes oficiales de Hevy, MacroFactor, Fitbod, MyFitnessPal, Open Food Facts, SetCue, Expo y Apple, fechas 13–14/12/2026 cuando no constaba publicación. No constituye comprobación independiente de versiones, licencias, competencia ni runtime. No publicar PDF ni datos personales. Cifras ilustrativas. No se ha comprobado aquí la existencia o ausencia de cada contrato ni de exportación previa: verificar al activar, no asumir la descripción del informe como inventario exhaustivo.

## Decisiones definitivas D1–D11 — delegación del propietario

| ID | Decisión de producto | Restricción |
|---|---|---|
| D1 | Incorporar las cinco seleccionadas al banco de evolución futura. Conservar las otras 25 como candidatas. | No asignar fase, crear issues ejecutables ni alterar F0–F5. |
| D2 | Toda escritura desde avisos exige desbloqueo/autorización del dispositivo. | Además, cuenta vigente, fecha y destino correctos, confirmación ante conflicto y valores validados; no escribir por recibir aviso. |
| D3 | Comparabilidad de máquinas y poleas por lugar y equipo concreto; pesos libres entre lugares si realmente equivalentes. | Unidad, modalidad, variante, barra/implemento y configuración compatibles; no equiparar dos máquinas por pertenecer al mismo gimnasio. Históricos sin lugar permanecen intactos, sin atribución automática. |
| D4 | Fotos de progreso solo en el teléfono, privadas, sin servidor ni carrete por defecto. | Aislamiento por cuenta, protección de archivos, excluir backups automáticos donde proceda, borrado y recuperación explícitos. Exportación voluntaria; informar pérdida ante desinstalación/cambio de teléfono sin copia. |
| D5 | Face ID opcional y apagado inicialmente; ofrecer al crear primera foto. | Alternativa con código del dispositivo si el sistema lo permite; no sustituye autenticación de cuenta ni cifrado. Revalidar al volver a la app y ocultar previsualizaciones. |
| D6 | Cinco etiquetas predefinidas (Enfermo, Viaje, Evento o festejo, Descanso obligado, Semana intensa) más propias, por rango. | Mostrar marcados por defecto, exclusión manual y reversible por vista, con/sin selección, cobertura y método visibles. No alterar datos, snapshots, umbrales o entrenamiento por etiqueta. |
| D7 | CSV por tema + JSON versionado; fotos separadas/opcionales, recordatorio mensual apagado. | Archivo explícito a destino elegido, nunca subida automática; protección y limpieza temporales, sin credenciales. Diferenciar exportación de respaldo restaurable: no prometer restauración hasta probar importación, integridad y conflictos. Revisar reglas de datos HealthKit antes de permitir iCloud u otros destinos. |
| D8 | Escáner de códigos de barras contra biblioteca personal primero. | Open Food Facts solo tras revisar licencia/atribución, cobertura argentina, límites y privacidad, con autorización y opt-in. Nada de macros inventados. |
| D9 | Dependencias nativas caso por caso. | Evaluar paquete bloqueado, permisos, firma Personal Team, necesidad real y coste; no aprobar SDK upgrade, target nuevo, build ni instalación por esta decisión. |
| D10 | Primer experimento candidato: acción de aviso sin abrir la app. | Solo tras autorización específica de validación nativa; foreground/editor precompletado es fallback y vía inicial viable a comprobar. No bloquear F0 ni exigir prueba física ahora. |
| D11 | Turnos laborales manuales primero. | No solicitar acceso completo a calendario ni leer eventos sin nueva decisión, necesidad demostrada y consentimiento. No cambiar horarios o tipo de día efectivos silenciosamente. |

Las decisiones son de producto tomadas por Dirección por delegación expresa, no confirmación técnica ni ejecución aprobada. Se conserva Web actual y Apple Watch fuera del alcance. Apple Salud iPhone sigue aprobado.

## Inventario de 30 oportunidades

Clases originales del informe: 8 mejoras con lo que ya existe (M), 8 ampliaciones de contrato (C), 7 permisos/módulos nativos (N), 7 experimentales (E). Clasificación orientativa; por ejemplo 21 es principalmente servidor/contrato, 22 podría requerir exportación paginada/endpoint y 8/23/24 podrían necesitar módulos. No convertir estimaciones del informe en garantías. Referencias numéricas son ideas del informe, no issues GitHub.

| # | Idea | Clase | Alcance, dependencia y gate de Dirección |
|---|---|---|---|
| 1 | Responder desde el aviso | M | Pesaje, comida repetida, cierre del día; acción autenticada y explícita, fecha original, snapshot válido, CAS/idempotencia, confirmar éxito real y Deshacer solo si existe reversión. D2/D10. Coordinar #723/F2, no duplicar scheduler. Sin garantía de ejecución silenciosa iOS; fallback editor precompletado. |
| 2 | Anotar ahora, completar después | C | Comida pendiente con texto y hora declarada, nutrientes desconocidos, lista para completar; no inventar ceros ni macros, preservar conteos/cobertura, diferenciar de plan futuro, validación atómica y compatibilidad de clientes. |
| 3 | Código de barras de tus alimentos | N | Vincular código a identidad de alimento explícitamente y elegir cantidad; cámara con permiso mínimo, entrada manual alternativa, D8. Barcode no acredita nutrientes. |
| 4 | Recibir desde otras apps | N | Texto compartido a borrador, dependiente de 6 y Nutrición 2.0; validar payload, origen y confirmación. Extensión/firmas/App ID sujetos a evaluación; sin escritura automática. |
| 5 | Dictar la serie | E | SpeechAnalyzer y español rioplatense por verificar; ruido, permiso micrófono y tratamiento local. Parsear carga/reps y unidad; confirmar antes de guardar; entrada manual alternativa. |
| 6 | Importar rutina desde texto | M | Parser determinista a borrador, revisión de ejercicios ambiguos, unidades, objetivos y orden. No crear/fusionar identidades automáticamente; coordinar F4 y Entrenamiento 2.0. |
| 7 | Lugares de entrenamiento | C | Selección manual sin geolocalización, inventario/unidades/paso mínimo/regulación por equipo, snapshot de sesión; D3, equivalencia estricta y kg/lb sin redondeo acumulado. Históricos desconocidos no reasignados. |
| 8 | Indicaciones por voz en el descanso | M | Opt-in, audio/auriculares, tiempo real del descanso y próxima serie; no alterar temporizador ni música sin consentimiento. Pantalla apagada/audio coexistente y módulo por comprobar. |
| 9 | Video corto de la serie | E | Local, vinculado a serie, comparación voluntaria; permisos, consentimiento de terceros, espacio, borrado, privacidad. No análisis automático de técnica ni servidor. |
| 10 | Contar repeticiones con cámara | E | Prototipo limitado de detección local de postura; precisión, batería, encuadre, terceros y accesibilidad; nunca confirmar series automáticamente. |
| 11 | Tempo con pulsos de vibración | E | Parámetro explícito de tempo, haptics opcionales y Reduce Motion/ajustes pertinentes; medir utilidad, no cambiar temporizador ni prometer señal perceptible. |
| 12 | Fotos de progreso privadas | N | Frente/perfil/espalda por fecha, guía y deslizador, peso/medidas exactos o ausencia; D4/D5. Protección local, thumbnails y metadatos mínimos, sin diagnóstico de imagen ni edición engañosa. Depende de 25 y exportación voluntaria. |
| 13 | Condiciones comparables de pesaje | C | Hora/condición opcional y filtro explícito; última elección sugerida, no asumir condición actual ni de importado. Preservar medianas y fuente histórica. |
| 14 | Peso desde foto de balanza | E | Lectura local de dígitos/decimal/unidad; confirmación obligatoria, sin almacenar foto por defecto. Medir si realmente ahorra pasos. |
| 15 | Etiquetas de día | C | D6, varias etiquetas/rango, privacidad de salud, comparación con y sin días marcados; exclusión nunca automática. F5 solo mediante gates, sin selección retrospectiva sesgada ni inferencia causal. |
| 16 | Turnos desde calendario | N | D11: manual primero, zona/fecha/rangos y overrides explícitos; permiso amplio no autorizado, no subir agenda ni inferir trabajo por nombre de evento. |
| 17 | Viajes y zona horaria | C | Propuesta de etiqueta viaje, zona por registro y regla de día civil; nunca mover fechas históricas sin revisión, no usar ubicación. Depende de 15. |
| 18 | Escalas propias en métricas | C | 3–5 niveles ordinales definidos/versionados, chips, histórico y ausencia; no tratar distancia entre niveles como cantidad ni usar promedios por defecto. |
| 19 | Aviso de valor raro al cargar | M | Advertencia puntual y no bloqueante con historial comparable, unidades y contexto; no autocorregir, no juzgar comida/cuerpo, no nuevos GET por pulsación. Si falta referencia, no afirmar rareza. |
| 20 | Revisión de datos incompletos | M | Revisión voluntaria de pendientes, sesiones abiertas, horas y posibles duplicados; solo faltantes acreditados, no fusionar ni declarar ingesta incompleta sin evidencia, acceso a originales. |
| 21 | Últimos cambios y deshacer | N | Principalmente contrato/historial de servidor, no necesariamente módulo nativo; snapshots, ownership, CAS, retención, restauración explícita y pruebas, no revertir cambios ajenos. |
| 22 | Exportar y respaldar en Archivos | M | D7; inventariar exportación actual y fuentes paginadas, consistencia asOf/revisión, esquema versionado, manifest, integridad, valores/unidades/IDs y ausencia. Separar exportación de restauración; no exportar tokens, secretos, otros usuarios ni crudos HealthKit sin autorización específica. |
| 23 | Informe en PDF para profesional | M | Preflight de Informes/#714, reutilizar datos/métodos existentes, selección y vista previa, denominadores/ausencia, privacidad; PDF nativo si justificado, no diagnóstico. |
| 24 | Tarjeta de sesión para compartir | M | Imagen voluntaria con vista previa/ocultación de cargas y otros datos, no feed, rankings ni envío automático. |
| 25 | Bloqueo con Face ID | N | D5; ámbito fotos/cuerpo o app a decidir, fallback seguro y privacidad, no reemplazar cuenta ni certificar protección sin prueba. |
| 26 | Costo de tu comida | C | Precio opcional, moneda, presentación, fecha y cantidad; estimación identificada, inflación y cobertura, no duplicar finanzas Margen ni generar gastos automáticamente. |
| 27 | Lista de compras a Recordatorios | N | Depende del plan/recetas de Nutrición 2.0, agrupar unidades compatibles; compartir texto primero, permiso de Recordatorios solo si justificado y autorizado, sin duplicar listas. |
| 28 | Hitos personales | C | Metas declaradas y fecha de logro confirmada, voluntarias, sin rachas/presión, sin duplicar récords F4. |
| 29 | Texto libre con modelo del teléfono | E | Solo sugerencias de emparejamiento contra alimentos existentes, salida estructurada y revisión; disponibilidad/idioma/dispositivo no acreditados. Sin inventar nutrientes, servicios externos o guardado automático. |
| 30 | Inteligencia visual y botón de cámara | E | Fuera de F2 aprobado actualmente; candidato diferido, no asumir SDK 58 ni bloqueo absoluto sin verificar, requiere decisión nueva de superficie y preflight nativo. |

## Bocetos y dirección futura

- P5 avisos: texto de pesaje y repetir comida, confirmación/Deshacer; ocultar detalles de peso/comida en bloqueo por defecto, no prometer teclado numérico nativo ni respuesta silenciosa. Cada acción conserva cuenta/fecha y privacidad, caducidad y deduplicación; usar flujo de confirmación actual ante conflicto.
- P6 lugares: elección de lugar al inicio y regulación/unidad visible. Permitir sin lugar y cambio voluntario; no bloquear entrenamiento ni reescribir historial; distinguir equipo de lugar. Reutilizar calculadora de discos/paso de Entrenamiento 2.0.
- P7 fotos: guía de pose y comparación por fecha. No guardar en carrete ni nube automáticamente; revisar exclusión de backup, cuenta, bloqueo y limpieza. No estimar grasa/medidas desde imagen.
- P8 etiquetas: selección por rango y comparación con/sin. Datos originales visibles, ausencia no cero; evitar exclusión selectiva en inferencia y ocultar etiquetas sensibles en avisos/widgets.
- P9 exportación: selección de dominios, listado de archivos y destino. Mostrar fecha de corte, integridad y advertencia de sensibilidad, no afirmar que archivo quedó guardado solo por abrir selector; fotos opt-in y respaldo cifrado a evaluar. Restore no aprobado por defecto.

Secuencia **dentro del banco**, no orden global: priorizar conceptualmente 19 (validación de valores), 7 (lugares), 15 (etiquetas) y 22 (portabilidad); 1 y 12+25 también seleccionadas pero requieren gates de iOS y privacidad. Preparar protección y exportación voluntaria antes de acumular fotos sensibles. Segunda tanda candidata 2, 3, 6, 13, 18, 20, 28; después 4, 16, 17, 21, 23, 24, 26, 27. Experimentos 5, 9, 10, 11, 14, 29, 30 y voz 8: documentados, no ejecución aprobada. No repetir ideas ya cubiertas; revisar solapamiento al activar. No añadir 30 issues ni asignar automáticamente F6+.

## Pendientes y siguiente investigación

No comprobados por Duet: guardado iOS desde aviso, voz bloqueada con música, cámara/escáner y SpeechAnalyzer en entorno bloqueado, cobertura/licencia OFF, disponibilidad de modelo local, informes existentes y exportación mencionada por F1, exclusión de backups. Dirección no ejecutó pruebas, no accedió a datos personales, no verificó compatibilidad en dispositivo ni documentación externa adicional en esta decisión. Ninguna prueba física es requisito para continuar F0. Preflight focalizado cuando se autorice cada incremento; conservar fallback y declarar bloqueo.

Siguiente investigación propuesta de Duet: Experiencia cotidiana, centrar en recorridos repetitivos concretos, detectar pasos innecesarios y priorizar simplificaciones sin duplicar estas 30 ideas ni los otros dossiers. Solo lectura; iPhone, sin Web/Apple Watch, sin nuevas dependencias o datos reales. Codex mantiene #723 → #715 → #725; F1–F5 intactos.
