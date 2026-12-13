# OWNLEVEL — Coordinación operativa y roadmap vivo

> **Corte inicial: 2026-11-09, Córdoba (Argentina).** Este documento es una guía operativa versionada, NO una prueba de que una tarea quedó ejecutada. Revalidar GitHub y el dispositivo antes de tomar decisiones. No modificar producción por el mero hecho de leer este plan.
>
> **Tablero ejecutivo canónico:** [Notion — OWNLEVEL Product Roadmap · Web + Mobile](https://app.notion.com/p/3dba0fc666a481a0bf7fc3320ecdb634). **Ejecución técnica:** [GitHub Issues](https://github.com/IS03/Ownlevel/issues) y [PRs](https://github.com/IS03/Ownlevel/pulls). **Prompts de arranque:** [PROMPTS-DE-CHATS.md](PROMPTS-DE-CHATS.md).
>
> Este archivo complementa [AGENTS.md](../../AGENTS.md), no modifica su arquitectura, convenciones, ni reglas de seguridad.

**Política permanente de entorno local (12/12/2026):** aplicar [AGENTS.md](../../AGENTS.md) y [la guía de desarrollo local](../development/local-development-policy.md). Una sola copia física; no crear worktrees sin autorización, ni ejecutar builds/cambios de rama concurrentes que se interfieran. Los checkouts paralelos descritos abajo son históricos, no autorizaciones vigentes. Cierre y limpieza obligatorios según la guía.

## 1. Regla de coordinación: una sola fuente por tipo de verdad

- **GitHub `main`**: implementación integrada; **PR**: cambios propuestos; **issue**: alcance y criterios pendientes; **worktree local**: posible trabajo no publicado que NO es visible desde conectores remotos.
- **Notion Roadmap principal**: visión ejecutiva, prioridades, dependencias, decisiones y bloqueos. No convertir un snapshot antiguo en estado actual sin comprobar las fuentes.
- **Este documento**: procedimiento compartido entre chats/agentes y contexto compacto para reinicios. Actualizar cuando cambien la estrategia, los límites o la secuencia, no después de cada mensaje.
- **El chat**: intercambio temporal; no único depósito de estados ni acuerdos.
- **No automatizar cierres**: "programado" ≠ "PR creado" ≠ "mergeado" ≠ "Web READY" ≠ "binario iOS instalado" ≠ "probado físicamente".

## Retomada vigente — 09/12/2026

Para retomar, leer primero [AGENTS.md](../../AGENTS.md) y [ROADMAP.md, F0](../../ROADMAP.md#f0--estabilización-y-diario), no ejecutar desde los checkpoints históricos de noviembre que siguen abajo. La cola única se mantiene en ROADMAP.md; no copiar aquí una segunda cola.

- GitHub verificado: main `11d2da369b53552dce5cce03e1950dcf841b6f8c`, 22 issues abiertos (20 ejecutables y 2 de seguimiento), único PR documental [#703](https://github.com/IS03/Ownlevel/pull/703), draft. Revalidar los estados y trabajo local antes de actuar.
- Siguiente frente propuesto: #721 (bloqueo de salida), luego #730 (destello residual al finalizar), según nueva evidencia y autorización de Dirección/PO. No repetir #704; #729 retira RIR de la interfaz conservando historial y cronómetro; #728 pule catálogo actual sin anticipar Biblioteca 2.0; #727 limita el degradado al indicador nutricional aprobado.
- Las especificaciones F1–F5 quedan preservadas en docs/product/specs; no empezar fases nuevas por leer este documento. #718 y #690 son seguimientos, no frentes de código.
- Diario: última Release y vencimiento de firma comunicados el 03/12; las capturas del 09/12 no verifican SHA ni firma. Comprobar firma/entitlements y estado instalado antes de una nueva build, conservar datos e identidad; usar [guía Diario](../mobile/ios-daily-release.md). Verificar Vercel y Supabase solo cuando corresponda; no asumir que el corte previo sigue vigente.
- QA de retomada: reproducir bloqueos y animaciones en iPhone, verificar cero vs ausencia, cronómetro y recuperación al retirar RIR, Live Activity, permisos/entrega de Avisos y los flujos visuales afectados. Separar prueba automatizada, merge, despliegue, build, instalación y QA física. No cargar registros ficticios en cuenta real ni copiar capturas privadas.
- Trabajar un frente por vez, con preflight corto, pruebas focalizadas y builds consolidadas. Delegar lectura/revisión a subagentes acotados si conviene; evitar auditorías repetitivas. No cerrar cuestiones pendientes por el mero merge ni iniciar código al actualizar documentos.

**Retomada operativa 13/12/2026:** política local #731 integrada en `bc2034c`; roadmap #703 conciliado para integración. El propietario autorizó integrar ambos y continuar la recuperación del entorno. No se ejecutó trabajo local ni QA física. Preflight de Mac acotado: Xcode 27.2 frente al guard 27.0, entorno no versionado, Supabase local exclusivo y auditoría selectiva de residuos. No repetir auditorías ni reconstrucciones innecesarias. Después de recuperar el entorno, seguir F0 (#721 primero). No confundir autorización de continuidad con prueba de instalación ni modificación de producción; mantener gates de seguridad.

## 2. Estado verificado al 09/11/2026

- `main`: `0b4a256ccec0d3b05484f9b63854ac86d9778dbb`.
- **Issues abiertos**: [#334](https://github.com/IS03/Ownlevel/issues/334), [#367](https://github.com/IS03/Ownlevel/issues/367), [#402](https://github.com/IS03/Ownlevel/issues/402), [#432](https://github.com/IS03/Ownlevel/issues/432). Los issues secundarios históricos pueden estar cerrados; consultar su estado antes de reabrir.
- **Único PR abierto**: [#441](https://github.com/IS03/Ownlevel/pull/441), DRAFT experimental asociado a #367. Sin campaña reservada ejecutada; no habilitado para fusionar o publicar inferencias.
- **#402**: [#448](https://github.com/IS03/Ownlevel/pull/448) integró la primera portada de Progreso (Entrenamiento/Cuerpo/Nutrición, cobertura y accesos). **Encargo vigente a Codex:** “#402 / HALLAZGOS CLAROS EN LA PORTADA: integrar la primera portada y completar su lectura rápida con unos pocos hallazgos defendibles, reutilizando resultados existentes”. No hay PR nuevo publicado para ese encargo. **DESCONOCIDO**: cambios locales de Codex aún sin push. Después: navegación y gráficos profundos hasta registros fuente.
- **Checkpoint posterior de #402 — entrega recuperada:** [PR #453](https://github.com/IS03/Ownlevel/pull/453), DRAFT, rama `codex/402-progress-findings`, candidato de producto `3965e3f` sobre `70d355b`. Hasta tres hallazgos canónicos con referencia/cobertura; 213 suites / 1.802 pruebas, tipos/lint/configuración/guarda y export iOS aprobados. Próximo paso único: revisar este incremento e integrarlo solo con autorización; gráficos profundos después. Sin QA física acreditada ni cambios en #441. Este checkpoint actualiza el estado local/publicado que figuraba desconocido en el corte inicial.
- **Checkpoint posterior — gráficos de Entrenamiento #402:** #453 integrado en `2576287`; el frente de código pasa a `codex/402-training-chart-inspection`, desde ese main. Incremento acotado: inspección de punto → sesión/series originales → retorno contextual. Build/instalación sigue en el chat iOS/QA; este worktree no las ejecuta. El corte histórico de arriba se conserva.
- **Checkpoint posterior — Cuerpo profundo #402:** #454 integrado en `a6cd123`; siguiente incremento en `codex/402-body-chart-inspection`: `PeriodChart` inspeccionable → dato/fecha → original puntual de Cuerpo → retorno al mismo stack. No se modifica el checkout de la build paralela. #402 continúa; el resto de dominios profundos queda para otra entrega.
- **Checkpoint posterior — Nutrición profunda #402:** #455 integrado en `fb9d1eb`; frente actual `codex/402-nutrition-chart-inspection`: barra → dato/cobertura → día o días del bloque ya cargados → comidas originales → retorno contextual. Sin cambios en backend/#367 ni en el checkout de la build paralela. Las demás exploraciones y QA nativa siguen pendientes.
- **Checkpoint posterior — Métricas profundas #402:** #456 integrado en `f11047f`; frente actual `codex/402-metrics-chart-originals`: inspección existente → acción explícita → Métricas diarias de la fecha exacta → regreso al stack retenido. Agregados conservan muestra/límites y permiten recorrer fechas sin atribuir el promedio a un día. Sin lectores nuevos ni cambios en el checkout de la build iOS paralela; QA nativa pendiente.
- **Checkpoint posterior — recorrido histórico #402:** #457 integrado en `97970c4`; frente `codex/402-history-session-originals`: vista previa de hasta tres sesiones → UUID/detalle original → retorno al día/mes. Total independiente y acceso a Training para el resto; corrección acotada para adoptar una fecha nueva en Training ya montado y advertir 0 kg inválido en el resumen. Sin backend nuevo ni cambios en la build paralela; QA nativa pendiente.
- **Checkpoint P0-B — panorama primero #402:** base `e494b2b` (#458 integrado), rama `codex/402-panorama-first`: tres previews editoriales compactos antes de hallazgos, mismos lectores/métodos, secundarios agrupados y calendario global existente. Evidencia antes/después con app Dev/fixture; sin Diario, instalaciones o producción. Para revisión en un único PR DRAFT; armonización transversal y QA física continúan pendientes.
- **Checkpoint P1-B1 — Historial editorial #402:** desde `da29cfc` (#459 integrado), rama `codex/402-history-editorial`: índice, mes y día con jerarquía editorial, acciones compactas y fechas exactas; lectores/contratos/retorno de #458 preservados. 97 pruebas dirigidas, tipos/lint, capturas nativas locales y consumo sin aumento. QA física en #432; resto de armonización pendiente. Un PR DRAFT, sin merge/build/instalación ni cambios en otros worktrees.
- **Checkpoint P1-B2 — Entrenamiento editorial #402:** desde `012c0f9` (#460 integrado), rama `codex/402-training-editorial`: resumen adaptable, actividad por buckets con inspección local y referencias de ejercicio legibles, sin cambiar #454/métodos/lectores. 37 pruebas dirigidas y `validate` Mobile completo (219 suites/1.926 pruebas), export iOS, consumo 1 GET/3.186 B sin aumento; capturas locales y límites en documentación existente. Un PR DRAFT, sin merge/Diario/producción; QA #432 y resto de armonización pendientes.
- **Checkpoint P1-B3 — Cuerpo, Nutrición y Métricas #402:** desde `fed0146` (#461 integrado), rama `claude/402-p1b3-body-nutrition-metrics`: resúmenes que se apilan por ancho medido o Dynamic Type sin achicar cifras, A/B y objetivos con unidad en líneas propias, lectura accesible por cifra, cápsulas de 44 pt. Gráficos, originales, contratos y lecturas de #455–#457 intactos; consumo sin cambio. Un PR DRAFT, sin merge/Diario/producción; QA #432 pendiente; siguen Relaciones, A/B y Mis vistas.
- **Checkpoint P1-B4 — Relaciones y Qué influye #402:** desde `ab4d1d5` (#465 integrado), rama `claude/402-p1b4-relations`: entradas desde la portada sin lecturas nuevas, detalle de relación con cifras enteras y nombres completos, bloque de evidencia con aviso de asociación. Contratos, umbrales, B propio de relaciones y A/B de Qué influye intactos; consumo sin cambio. Un PR DRAFT, sin merge/Diario/producción; QA #432 pendiente; sigue P1-B5 (A/B y Mis vistas).
- **Checkpoint P1-B5 — A/B, Mis vistas y Explorar #402:** desde `dcafb07` (#469 integrado), rama `claude/402-p1b5-explore`: Mis vistas sin cifras achicadas ni nombres cortados, Comparar con la duración de A y B, calendario que crece con Dynamic Type, desgloses de Explorar legibles y entrada directa a «Lo que se movió junto». A/B, métodos, versiones/CAS de Mis vistas y lecturas intactos; consumo sin cambio. Un PR DRAFT, sin merge/Diario/producción; QA #432 pendiente; sigue la conciliación transversal de #402.
- **Checkpoint P1-C1 — Conciliación final #402:** desde `116b2c7` (#474 integrado), rama `claude/402-p1c1-continuity`: continuidad portada→detalle con el mismo dato o contexto honesto, cobertura y duración de A/B explícitas, «Notamos algo» sin cambiar el período compartido, Etapas sin cortes. Brecha de comparabilidad por variante documentada para una propuesta independiente. Un PR DRAFT, sin merge/Diario/producción.
- **Checkpoint P1-C2 — Comparabilidad por variante #402:** desde `c40c8f6` (#476 integrado), rama `claude/402-p1c2-variant-comparability`: el comparador de rendimiento de Progreso exige modo, implemento y variante (`configurationIdentity` de #367) conocidos e iguales; récords y marcas solo contra la misma ejecución; cinco motivos nuevos. EXPAND `mobile_read_training_records_v2` sin aplicar (aplicar antes del deploy). Historial anterior a la captura queda en «Sin comparación». Un PR DRAFT, sin merge/Diario/producción.
- **Claude (trabajo publicado)**: [#450](https://github.com/IS03/Ownlevel/pull/450) sensaciones y [#447](https://github.com/IS03/Ownlevel/pull/447) Liquid Glass Nutrición ya fusionados, no pendientes de merge. No hay prueba de que Claude no conserve trabajo local: inspeccionarlo antes de asignar otra tarea.
- **#367**: comparadores, contexto de comidas/métricas, sensaciones, semanas y coincidencias descriptivas ya incorporados. La campaña secuencial de 9.000 historiales **no acreditó** el umbral de falsas alertas propuesto; no publicar causalidad, descubrimiento inferencial o “consistente” bajo #441 sin nuevo gate.
- **#334**: bucle `ROUTINE_LIST_CHANGED` mitigado tras [#335](https://github.com/IS03/Ownlevel/pull/335); Supabase `gym` `ACTIVE_HEALTHY`, migraciones aplicadas y sin indicios recientes de la tormenta de rollbacks. Pendiente: métricas actuales de memoria/Disk I/O/consumo. Advisors advierten RLS `progress_views` de costo mejorable, una FK sin índice y varios índices sin uso; no aplicar cambios sin caso medido. 23 RPCs `SECURITY DEFINER` autenticadas requieren revisión de ownership si se aborda seguridad; el patrón por sí solo no demuestra vulnerabilidad.
- **Vercel**: último despliegue Web correspondiente a `main` `0b4a256` estaba `READY`; NO equivale a build de iOS. No se pudo obtener consumo medido de Fluid Active CPU ni costos recientes.
- **#432**: índice de QA iPhone; la verificación física es **opcional para merges/cierres de implementación**, salvo decisión expresa. No afirmar que una build fue instalada o probada sin evidencia.

## 3. Orden de prioridades y dependencias

| Secuencia | Iniciativa | Propietario operativo | Estado/condición de cierre |
| --- | --- | --- | --- |
| **AHORA A, paralelo** | Build de **OWNLEVEL Diario** y captura de observaciones (#432) | Usuario + chat iOS/QA | Commit exacto, identidad, firma, instalación, login y observaciones; sin desinstalar ni sobrescribir otra variante. |
| **AHORA B, único frente de código** | **#402 — Hallazgos claros en portada** | Codex **o** Claude, no ambos sobre la misma tarea | Reusar lectura canónica; 1–3 hallazgos, explicación, cobertura y acceso; pruebas. |
| **PARALELO DE LECTURA** | **#334 — Seguimiento infraestructura** | Chat investigación | Obtener datos reales de memoria/I/O/CPU o declarar bloqueo de métricas; no cambios productivos por defecto. |
| **SIGUIENTE DESARROLLO** | **#402 — Gráficos y recorrido profundo** | Único agente de código | Punto → valor/fecha → fuente → retorno preservado; no duplicar lo ya resuelto. |
| **DESPUÉS** | Correcciones QA confirmadas P0/P1 y lote de P2 | Único agente de código | Reproducción, prueba de regresión, merge. **P0 interrumpe**. |
| **POSTERIOR** | **#367 — calidad/cobertura y propuesta de Insights** | Investigación + propietario elegido | Separar descripción de inferencia; estado temporal de macros/comidas/sueño/pasos explícito. |
| **BLOQUEADO / INVESTIGACIÓN** | **#441 — contraste predictivo experimental** | Revisión metodológica | No fusionar ni activar sin protocolo/costo y validación autorizados. |
| **LATER PRODUCTO** | Suplementos, galería, notificaciones, módulos, release público | Roadmap V2 Notion | No arrancar por inercia; decidir alcance aparte. |

**WIP limit**: solo **un agente de escritura sobre código/producto**, un frente activo de implementación. Investigación y QA son paralelos **sin tocar los mismos archivos ni producción**. Si surge un problema P0 (seguridad o pérdida de datos), suspender la prioridad en curso hasta resolver o contener.

## 4. Cuatro chats y un ejecutor

**Títulos exactos para las conversaciones del proyecto ChatGPT OWNLEVEL** (establecer manualmente si el título automático no coincide):

| Chat | Título exacto | Qué enviar |
| --- | --- | --- |
| 01, este chat | **OWNLEVEL \| 01 — Dirección y Roadmap** | Decisiones, prioridades, checkpoints de otros chats y revisión de PRs. |
| 02, nuevo | **OWNLEVEL \| 02 — Build iOS y QA** | **Todas** las capturas y observaciones de la app real: errores funcionales, visuales, cosas incómodas o que no gustan. Es la bandeja inicial única de QA. |
| 03, nuevo | **OWNLEVEL \| 03 — Producto y UX/UI** | Ideas nuevas, referencias de otras apps y rediseños importantes; no repetir el reporte de bug del chat 02. |
| 04, nuevo | **OWNLEVEL \| 04 — Investigación Técnica e Insights** | Supabase, Vercel, arquitectura, seguridad y validez analítica; lectura por defecto. |

El usuario no tiene que decidir si una captura es "bug" o "diseño": **la envía primero al chat 02**, donde se identifica; si requiere diseño de producto, se traslada mediante una ficha resumida al chat 03. Para Codex/Claude no se abre un nuevo chat por cada issue: continuar la sesión de código que tiene el trabajo activo, preservando estado local.



1. **Dirección y Roadmap** (chat actual): priorizar, conciliar Notion/GitHub, revisar PRs, tomar decisiones, actualizar documentos. Evitar logs masivos o depuraciones línea a línea.
2. **Build iOS y QA / bandeja de hallazgos** (chat nuevo): preparar/instalar Diario, realizar recorridos en iPhone, recibir capturas, clasificar errores vs gustos, deduplicar y proponer issues. **Por defecto no programa ni toca código**.
3. **Producto y UX/UI** (chat nuevo): investigar soluciones, comparar alternativas, especificar mejoras con escenarios/criterios visuales y semánticos, sin adjudicárselas al agente de código hasta que Dirección las priorice. No ejecutar cambios por defecto.
4. **Investigación técnica e Insights** (chat nuevo): Supabase/Vercel de solo lectura, datos/metodología de #367/#441, auditoría de seguridad y rendimiento con pruebas; riesgos y recomendaciones verificables. No desplegar ni aplicar migraciones por defecto.

**Ejecución**: Codex *o* Claude Code, escogido por disponibilidad y continuidad de worktree. Antes de actuar: `git status -sb`, ramas/worktrees, diff local sin guardar, `main` actual, issues/PRs abiertos y guía [AGENTS.md](../../AGENTS.md). No auto-stash, no `git reset --hard`, no force push, no eliminar builds ni reinstalar apps. Ningún chat indica iniciar #402 de nuevo sin inspeccionar el trabajo local.

## 5. Procedimiento específico: OWNLEVEL Diario en iPhone

Guía canónica existente: [docs/mobile/ios-daily-release.md](../mobile/ios-daily-release.md). **Seguirla por encima de recetas generales.** Expo definitivo vive en `apps/mobile/`; `ios/` de raíz es Capacitor legacy y NO es el objetivo.

- Variante **Development**: `fit.ownlevel.app.dev`, scheme `ownlevel-dev`, requiere Metro.
- Variante **Diario Release**: `fit.ownlevel.app.daily`, callback `ownlevel-daily://auth/callback`, binario con `main.jsbundle` embebido, funciona sin Metro.
- Última preparación documentada: compilación **sin firma** exitosa, pero instalación real bloqueada por **Xcode “No Accounts” / perfil de Personal Team faltante** y teléfono no conectado. El callback de Diario constaba agregado en Supabase. No afirmar que la cuenta de Xcode o la conexión ya están corregidas.
- Antes de cambiar ramas: revisar cambios locales; antes de instalar: confirmar bundle ID, perfil válido, UDID, conservación de datos locales y variante existente. **No desinstalar Diario.**
- Comandos oficiales, **solo después de validar los prerrequisitos en la Mac**: `cd apps/mobile`; `npm run ios:daily -- prepare`; `xcrun devicectl list devices`; `npm run ios:daily -- build --device TU_UDID`; `npm run ios:daily -- verify --device TU_UDID`; `npm run ios:daily -- install --device TU_UDID`. La guía puede cambiar: leerla en `main` antes de ejecutar.
- Registrar el SHA del código del binario probado (el commit Web READY no es prueba de lo instalado), fecha, dispositivo, entorno, qué pasó y evidencia visual. Para QA: sesiones, finalización, Nutrición/Glass, Cuerpo, Progreso/Insights, regresiones #432. Reducir duplicaciones.

## 6. Bandeja única de QA y prioridades

**Mientras se prueban pantallas** usar el chat iOS/QA como bandeja temporal. Registrar por hallazgo:

`QA-ID | fecha | build SHA / variante | pantalla y camino | tipo (bug, UX, idea, pregunta) | severidad P0/P1/P2/P3 | pasos para reproducir | actual | esperado | evidencia | frecuencia | issue/PR relacionado | estado`.

- P0: pérdida/corrupción de datos, fuga de datos o imposibilidad crítica de guardar; escalar inmediatamente.
- P1: falla funcional importante o recurrente.
- P2: defecto visual/interacción molesto; agrupar por pantalla y causa.
- P3: preferencia estética/idea; no confundir con bug.
- **Confirmado/reproducible → GitHub issue** (no duplicar existente). **Idea no decidida → Notion Ideas Inbox**. **Checklist agrupada física → #432**, no agregar allí cada bug individual.
- Estados: `observado` → `reproducido / descartado / necesita evidencia` → `priorizado` → `en desarrollo` → `PR` → `mergeado` → `instalado` → `QA verificada / pendiente`.
- En un mismo reporte no confundir resultado de test sintético, QA simulator, QA iPhone y despliegue Web.

## 7. Cadencia operativa sugerida

- **Inicio de cada sesión de desarrollo** (5–10 min): Dirección confirma issue, WIP y rama; el agente revisa estado local y retoma, no reinicia.
- **QA**: bloques cortos de 20–30 minutos por módulo después de instalar una build; registrar sin pedir código en cada captura.
- **Triage**: al final de una sesión o tras un conjunto útil de observaciones, deduplicar y priorizar; P0 inmediato; P1 antes de más features si lo exige el uso; P2 en lotes.
- **Cierre de cada PR**: actualizar issue correspondiente y una línea del roadmap **solo si cambió prioridad o etapa**. Para trabajo activo, registrar `branch/PR/main SHA` y próximo paso.
- **Revisión semanal** (~30 min, solo recomendada): GitHub, estado de build iOS, bugs confirmados, bloqueos y decisión de siguiente tarea. No generar obligaciones automáticas ni fechas artificiales.
- **Al cambiar de chat/agente**: proporcionar los enlaces de Notion + este documento + AGENTS + issue actual, con un resumen de máximo 10 líneas, y exigir lectura del estado vigente. No reenviar todo el historial de chats.

## 8. Criterio de salida por tarea

Para decir **implementado**, exigir PR/commit y pruebas aplicables. Para decir **en main**, confirmar merge SHA. Para decir **producción Web**, confirmar deployment exacto. Para decir **iOS construido**, tener artefacto verificable con SHA y variante; para decir **iOS instalado**, evidencia real de instalación; para decir **validado físicamente**, pasos y resultado en dispositivo. La QA física **no bloquea por defecto** un PR ya aprobado, pero su ausencia se conserva como pendiente y nunca se presenta como éxito.

## 9. Mantenimiento y autoridad

- El **roadmap ejecutivo se mantiene en Notion**, y este archivo comparte el protocolo estable con agentes que trabajan desde GitHub.
- **No duplicar el issue** completo en Notion o en este documento. Mantener links, etapa, dependencia y síntesis.
- Si cambia la prioridad, actualizar **Notion**; si cambia el alcance/estado técnico, actualizar **issue/PR**; si cambia el protocolo de colaboración, actualizar **este Markdown / AGENTS** con revisión.
- Este snapshot queda fechado. El SHA `0b4a256` es la base del 09/11, **no una orden permanente para revertir commits posteriores**.
