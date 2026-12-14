# Apple Salud — investigación de producto Duet

14/12/2026. Informe basado en main 63e2f78; revisión focalizada de Dirección en ae9c9bfcc623b8597f88dcbe988e70662e2b641d. Estado: **dirección de producto futura aprobada por el PO el 14/12/2026; sin prioridad, fase asignada ni implementación autorizada**.

## 1. Fuente y alcance

Informe «OWNLEVEL × Apple Salud», ocho páginas, cinco bocetos (Ajustes, permisos, fuentes, peso y Progreso). Lienzo aportado: https://claude.ai/artifact/L2NENtSUZ6q8uHCj5Z84q4 (acceso externo no verificado). No se leyó Salud del propietario ni se probaron dispositivos. Los números son ficticios. Duet consultó documentación oficial y bibliotecas npm; versiones y compatibilidad de bibliotecas son las reportadas, no instaladas ni validadas. No publicar PDF/capturas privadas.

Objetivo: reducir carga manual, aumentar cobertura y conservar procedencia sin duplicar los registros propios. iOS primero; no asumir Apple Watch ni fuente particular. Android/Health Connect y Web quedan fuera del primer alcance. No convertir importación en diagnóstico, puntuación de recuperación o cálculo automático de gasto.

## 2. Revisión técnica de Dirección

- Apple documenta [capacidades iOS por membresía](https://developer.apple.com/help/account/reference/supported-capabilities-ios). El informe considera HealthKit disponible en cuenta gratuita; la tabla obtenida en texto por Dirección no conserva las marcas de disponibilidad. No acreditar todavía firma Personal Team ni funcionamiento. Probar HealthKit básico y background delivery por separado. [Configuración](https://developer.apple.com/documentation/healthkit/setting-up-healthkit) y [entitlement adicional](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.developer.healthkit.background-delivery). Fallar segundo plano no debe bloquear lectura en primer plano. No ejecutar H0 ni una build hasta autorización del PO; QA física sigue diferida.
- Repo: apps/mobile/package.json confirma Expo ~57.0.24 y RN 0.86.3. app.config.js ya modifica entitlements de widgets por restricciones de firma; no extrapolar a HealthKit. Preferencia por módulo Swift propio, pequeño, integrado según mecanismo nativo comprobado (coordinar F2/F3); alternativa reportada @kingstinct/react-native-healthkit 16.2.0 + Nitro, no probada con esta combinación. Expo Go no es entorno de prueba. Verificar integración/lock/targets y regeneración Daily en cambio separado, sin SDK upgrade por defecto. No certificar que Daily hereda entitlements. No alterar identificadores, Keychain o App Group. 
- body-contract.ts: BodyWeightEntry contiene date y weightKg, lectura paginada única por fecha y escritura CAS sobre valor manual. No introducir múltiples muestras ni sustituir valores en ese contrato sin diseño compatible. nutrition-day-contract.ts tiene steps/sleep como métricas, sin procedencia de Salud; no fabricar una métrica manual importada. Verificar hora inicio/fin de entrenamiento: ruta candidata de contrato no localizada, pendiente.
- [Autorización](https://developer.apple.com/documentation/healthkit/authorizing-access-to-health-data) y [privacidad](https://developer.apple.com/documentation/healthkit/protecting-user-privacy): denegar lectura puede ser indistinguible de no tener muestras. No mostrar «permiso concedido» a partir de retorno exitoso de requestAuthorization, ni diagnosticar revocación por ausencia. Escritura tiene estado independiente. Disponibilidad, permiso solicitado, categoría elegida, última lectura exitosa, último dato recibido, error y ausencia son distintos. Si se confirma soporte de autorización por rango de fechas en runtime, mostrar solo alcance conocido. Incluir textos de uso y hoja nativa, sin solicitar acceso durante arranque sin consentimiento.
- [Estadísticas](https://developer.apple.com/documentation/healthkit/hkstatistics) y [consultas](https://developer.apple.com/documentation/healthkit/queries): usar consulta agregada apropiada para cantidades acumulativas; no sumar totales por fuente. HealthKit combina fuentes, pero no certificar igualdad exacta con la app Salud, prioridad interna ni contribución exacta por dispositivo sin prueba de solapamiento. 
- [Consultas ancladas/observadores](https://developer.apple.com/documentation/healthkit/reading-data-from-healthkit): registrar cambios/borrados, recomputar días afectados y reconciliar tras reinstalación o pérdida de ancla; el observer notifica cambios y requiere consulta posterior. No prometer frecuencia exacta, lectura con teléfono bloqueado ni ejecución garantizada. Lectura al abrir/volver a primer plano, refresh voluntario, caché y un solo sync concurrente; nunca bloquear pantalla inicial.
- [App Review 5.1.3](https://developer.apple.com/app-store/review/guidelines/): no datos sanitarios falsos/inexactos, no información personal de salud en iCloud. H1 local sin telemetría, logs sensibles, backups iCloud, App Group compartido por defecto ni upload. Caché protegida por dispositivo y cuenta OWNLEVEL, separada Dev/Diario; limpiar/inactivar datos al cerrar sesión o cambiar cuenta, no reutilizar anclas entre cuentas o instalación; pedir alcance y consentimiento explícito antes de leer, y nuevamente antes de subir agregados. No asumir que manifest/política de privacidad actuales bastan. H2 requiere revisión de finalidad, retención, RLS, cifrado/transporte, exportación/borrado, backups, límites y revocación; nada a terceros para publicidad/minería. No migrar ni subir datos en investigación.

## 3. Fuentes, valores efectivos y conflictos

Manual tiene prioridad por defecto por fecha/categoría, incluido cero explícito cuando válido. Lo importado permanece separado y desactivable; completar días faltantes solo tras opt-in por categoría. No usar falta de dato, acceso parcial, error o borrado como cero. Elección explícita de fuente/valor importado crea preferencia reversible, NO modifica registro manual. Diferenciar «sin datos disponibles», parcial, dato importado, manual y conflicto; indicar cobertura y última fecha efectiva. No unir manual e importado por suma. Desconectar detiene nuevas lecturas y resolución efectiva; conservación/borrado de observaciones importadas separado de borrado de datos escritos en Salud. No purgar datos manuales. Si no se puede borrar una escritura previa, explicar cómo gestionarla en Salud, no afirmar éxito.

| Categoría | Tratamiento propuesto |
|---|---|
| Pasos | Agregado diario de HealthKit, zonas/fecha civil coherentes con proyecto; hoy parcial. Verificar solapamiento iPhone/reloj, fuente excluida y corrección/borrado. Manual o Salud, no suma. |
| Sueño | Una fuente válida por noche, preferencia explícita; sugerencia por cantidad de noches con intervalos realmente dormidos (no solo en cama); unir solapamientos dentro de fuente, no sumar dos dispositivos. Fecha de despertar según sleep_night_ending_on_date/1, comprobar horario/viajes, fallback voluntario y visible. |
| Peso | Conservar cada pesaje/importación y procedencia aparte localmente; un peso efectivo por fecha para informe si opt-in. Manual por defecto, elección reversible de otro valor. Múltiples importados: regla determinista pendiente; preservar historial y cobertura, huecos y mínimo vigente de medianas. No modificar peso de perfil/gasto por importar sin autorización específica. |
| Entrenamientos externos | Mostrar actividad externa con tipo, duración y energía solo si consta; no cuentan como sesión, series, progresión ni rutina OWNLEVEL. Comparar solapamiento antes de exportar, no borrar registros de otras apps. |
| FC/reposo/VFC | Contexto descriptivo, método/unidad, muestras/horas y origen, VFC SDNN no equiparar RMSSD ni dispositivos, sin score o umbral médico. |
| Energía activa/basal | Estimaciones de Apple por separado, sin sumar al gasto automático/manual ni reemplazar objetivo o balance. |
| Exportar | Solo Diario, permiso granular y opt-in. Solo entrenos efectivamente registrados con inicio/fin comprobados y comidas con valores fiables; nunca previstos, estimados por IA o macros nulos como cero. IDs/versiones estables por registro y componente, probar edición y borrado idempotentes, reintento y errores parciales; excluir ambas variantes propias del reingreso. Verificar permisos de borrado y origen; no borrar muestras de otras apps. |

Modelo H2 candidato, no esquema aprobado: observaciones importadas con identidad por cuenta/categoría/fecha/fuente/método/revisión, unidad, cobertura, instante de importación y valor efectivo derivado. Pesar necesidad de subir cada pesaje vs agregado diario; minimizar. Anchors y crudos en teléfono. Recomputación y tombstones/reconciliación idempotentes, no interpretar consulta vacía como borrado masivo por posible revocación; gestionar múltiples dispositivos y conflicto de revisiones. EXPAND compatible vía Mobile API v1, no tablas directas. No cambiar consultas de #724, #714, #715/#725 ni F5 por este documento.

## 4. Etapas candidatas (sin calendario aprobado)

| Hito | Alcance | Gate |
|---|---|---|
| H0 | Preflight nativo con datos sintéticos, Dev existente, HealthKit básico y background separado | Firma efectiva, permisos, protección de datos, ciclo de refirma, disponibilidad; requiere autorización específica de build y prueba física. |
| H1 | Leer pasos, sueño y peso localmente en foreground, Ajustes y fuente visible | Sin upload, sin modificar tablas ni peso efectivo global, ausencia distinguida de cero, probar permisos/vacíos/duplicados/borrado/cambio de cuenta. |
| H2 | Persistencia opcional de agregados, fuentes y conflictos, resolución al leer | Consentimiento, contrato compatible, seguridad, reversibilidad, exportación y borrado probados, paridad y límites de costo/lectura. |
| H3 | Actividad externa y contexto FC/VFC/energía | Cada categoría autorizada, método y cobertura visibles; ningún diagnóstico, score o ajuste automático. |
| H4 | Segundo plano opcional | Solo si H0 confirma firma y runtime, observador y reconciliación probados; foreground sigue siendo principal. |
| H5 | Exportar entrenamiento/nutrición | Registro real, valores fiables, IDs/versiones y pruebas de duplicación, actualización, revocación y borrado. |
| H6 | Fuentes para F5 R1/R6 | Gates existentes; no inferencia nueva por disponer de HealthKit. |

El informe coloca los entrenamientos externos en viabilidad, sin hito explícito de importación; Dirección los ubica como candidato de H3, no H1, para mantener alcance pequeño. Datos pasivos pueden mejorar cobertura pero no garantizan reducir sesgo: uso del dispositivo puede ser selectivo, cambios de fuente y medición generan cortes. Registrar fuente y versión, cobertura y temporalidad, no combinar dispositivos sin compatibilidad ni bajar umbrales. No reabrir #367.

## 5. Nueve decisiones aprobadas por el Product Owner — 14/12/2026

| ID | Decisión aprobada |
|---|---|
| D1 | Módulo Swift propio, condicionado al preflight; alternativa Kingstinct solo si demuestra compatibilidad/menor mantenimiento. |
| D2 | Resolver al leer, manual prioritario por defecto, completar ausencias por opt-in, conflicto y elección reversible, sin sobrescritura. |
| D3 | H1 solo iPhone local; H2 upload opcional de mínimos agregados con consentimiento separado. |
| D4 | Fuente de sueño elegida; sugerencia según cobertura de noches con sueño real, no «en cama»; fallback opcional. |
| D5 | Peso importado opcional en medianas, un valor efectivo por fecha y origen visible, reglas de múltiples muestras/elección pendientes. No modificar perfil/gasto. |
| D6 | No exportar estimaciones IA inicialmente, solo valores fiables confirmados; marcar estimado no garantiza cumplir regla de exactitud. |
| D7 | Ventana inicial 90 días, configurable por categoría/alcance, no suponer acceso histórico, límites de retención y backfill pendientes. |
| D8 | Solo Diario exporta; excluir fuentes de Dev/Diario en importación. Dev sintético y lectura de prueba autorizada, nunca escribe Salud real. |
| D9 | Evolución futura sin prioridad asignada; conservar F0–F5 y coordinar dependencias, no abrir issues ejecutables ni exigir prueba física ahora. |

El propietario aprueba D1–D9 y las correcciones de Dirección como evolución futura. Se ratifican la lectura al abrir primero, la prioridad manual por defecto, el aislamiento de observaciones importadas, el consentimiento granular y el almacenamiento local inicial. El envío de agregados al servidor requiere consentimiento específico y revisión de seguridad; la exportación solo desde Diario y el segundo plano quedan condicionados a sus gates. No se autoriza todavía H0–H6, acceso a datos de Salud, build, migración, permisos efectivos, despliegue ni nuevos issues ejecutables. La compatibilidad de firma, integración nativa y ejecución en dispositivo no se considera acreditada por esta aprobación. F0–F5 mantienen su orden; la secuencia H0–H6 es candidata.

## 6. Bocetos

P4 Ajustes con categorías lectura/escritura separadas y completar días sin carga; no afirmar «Conectado» como autorización de todas las lecturas, mostrar último dato por categoría y estado verificable. P5 explicación previa a hoja nativa, selección voluntaria y Ahora no; H1 solo pasos/sueño/peso. P6 gestión de fuentes y cobertura, fuente de sueño seleccionable, fallback visible; no afirmar equivalencia con orden de Salud. P7 Cuerpo: conflicto manual/importado, «Usar el de Salud» cambia solo resolución reversible; borrar importado no toca manual. P8 Progreso: huecos, cobertura y origen, hoy excluido de promedios de días cerrados, peso sin doble conteo y FC solo contexto. Adaptar a identidad editorial aprobada, claro/oscuro, Dynamic Type, accesibilidad y Reduce Motion; no aplicar tarjetas beige anidadas. Cifras ilustrativas.

No ejecutar código, build, instalación, migración, producción ni lectura de datos personales por leer esta nota. Orden de implementación se mantiene en #724 N2 tras N1 integrado. 
