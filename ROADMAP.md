# OWNLEVEL — Roadmap de evolución del producto

> Inicio de la nueva etapa: 2026-12-02. **Roadmap vivo, elaborado entre el Product Owner y Dirección de producto.** El orden siguiente es la propuesta de partida; las especificaciones de cada funcionalidad se desarrollarán y aprobarán una por una. Este documento no es una autorización de implementación ni una declaración de que los issues actuales están resueltos.
>
> Contexto técnico inicial: main `81aa63e37b10e3039a185341c556d59ed0c36832`, 13 issues abiertos y ningún PR abierto al consultar GitHub. El Product Owner informa que Codex trabaja localmente en los issues actuales y que hará una nueva build, firma y tests. El estado local de Codex no se ha inspeccionado. Revalidar al comenzar cualquier tarea.

## 1. Visión y personalidad

OWNLEVEL es una herramienta personal para entrenar, registrar alimentación y hábitos, comprender la evolución y actuar con menos fricción. Mobile es la experiencia prioritaria de uso cotidiano; Web conserva capacidades y semántica equivalentes. Queremos que se sienta como una aplicación nativa, propia y madura, no como una web trasladada a un teléfono ni como un conjunto de pantallas sin conexión.

- Construir funcionalidades útiles y coherentes; avanzar sin caer en ciclos indefinidos de cambios estéticos.
- En modo claro, preferir superficies neutras cálidas, claras, de poco contraste entre fondos; reservar champagne para acciones, selecciones, indicadores y datos que merezcan atención. No oscurecer grandes recuadros por defecto. Modo oscuro sigue siendo un tema propio.
- Identidad, tipografía, movimiento, accesibilidad, Liquid Glass y tono argentino conciso según [IDENTIDAD.md](docs/brand/ownlevel-marca/IDENTIDAD.md) y tokens canónicos. No introducir una paleta paralela. Si se necesita cambiar un token global, justificarlo y decidirlo explícitamente.
- La aplicación no juzga a la persona por su comida, cuerpo o rendimiento. Distinguir cero, ausencia, datos parciales, incertidumbre y error. No inventar recomendaciones, tendencias ni datos.
- Menos fricción: registrar desde donde esté el usuario, aprovechar el contexto sin automatizar escrituras no consentidas y conservar acciones reversibles/confirmadas cuando corresponda.
- Progreso aún requiere una dirección de producto mejor resuelta. Evitar otro rediseño integral puramente cosmético; definir cómo conviven evolución, relaciones y pronósticos en Intelligence antes de decidir una nueva jerarquía.

## 2. Fuentes de verdad y memoria del proyecto

| Fuente | Responsabilidad |
| --- | --- |
| [AGENTS.md](AGENTS.md) y [CLAUDE.md](CLAUDE.md) | Instrucciones de ingeniería, arquitectura, marca y seguridad obligatorias. |
| Este ROADMAP.md | Visión de evolución, secuencia propuesta, límites, decisiones de producto y forma de colaboración. |
| [Manual operativo](docs/coordination/ROADMAP-OPERATIVO.md) | Coordinación, traspasos, QA, trabajo local y builds. Los cortes fechados son históricos. |
| [Notion Roadmap](https://app.notion.com/p/3dba0fc666a481a0bf7fc3320ecdb634) | Tablero ejecutivo e ideas; conciliar prioridades con este documento cuando cambien, no copiar estados antiguos. |
| [docs/product/specs/](docs/product/specs/) | Especificaciones aprobadas y revisiones de decisiones de nuevas funcionalidades. F1 Suplementos, F2 Integraciones nativas, F3 Widgets, F4 Biblioteca y F5 Intelligence. |
| [GitHub Issues](https://github.com/IS03/Ownlevel/issues) | Alcance ejecutable, criterios, dependencias, referencias al spec y evidencia de resolución. |
| Código, tests, migraciones, PRs y commits | Estado técnico comprobable; GitHub main no demuestra despliegue, binario instalado ni QA física. |

No depender de memoria de un chat ni de recordar un prompt largo. Los agentes deben poder retomar el producto desde el repositorio, los documentos relevantes y los issues. No mantener dos copias divergentes de una especificación; preferir MD canónico cuando sea extensa, issue con resumen ejecutable y enlace. Un issue autosuficiente basta para un cambio acotado. Registrar las decisiones y sus motivos en el cuerpo del issue o en el MD, no únicamente en comentarios. Si hay conflicto entre fuentes, señalarlo y resolverlo antes de ejecutar; las invariantes de AGENTS.md y el estado real del código no se sustituyen por un roadmap.

## 3. Plan post-issues

### F0 — Estabilización y Diario

**Corte histórico 03/12/2026 · Dirección + traspaso Chat 02.** Main `11d2da369b53552dce5cce03e1950dcf841b6f8c` verificado; misma Release instalada según reporte del PO/Chat 02 (no inspección directa del iPhone). Firma informada hasta 10/12/2026 10:27 Argentina; recordatorio 09/12 23:00 ya existente según traspaso. GitHub: 18 issues abiertos, 16 ejecutables (incluye investigación/medición), 2 de seguimiento (#718 y #690), cero PR de código abiertos; #703 documental en draft. Leídos los cuerpos y comentarios de los 18; no se comprobó worktree local de Codex. Este corte sustituye estados anteriores, no reabre tickets cerrados.

**Infraestructura (lectura histórica del 03/12; no revalidada el 09/12):** Vercel gymapp: alias de producción comprobado en deployment READY `3c7ada9441feb1ef8ea6198ce4554891a0876236` ([registro](https://vercel.com/ignacio-senestraris-projects/gymapp/5JizrGsnpCyLqb3sxfveeSbexSmi)); los tres commits posteriores tienen deployments production CANCELED. Comparación de commits muestra solo `apps/mobile/` y `docs/progress/ownlevel-intelligence-r0.md`, sin cambios Web/API/SQL en ese intervalo. No asumir fallo de producción ni relanzar deploy por diferencia de SHA; no se probaron endpoints/logs. Supabase gym ACTIVE_HEALTHY, última migración registrada `20261127091954_training_records_work_sets_expand`, también en main. Existen diferencias históricas de timestamps entre archivos y ledger remoto (p.ej. training_set_kind y chatgpt_meal_load_time_backfill); no reaplicar ni inferir drift por fecha/nombre sin auditoría específica. No se consultaron filas privadas ni se cambió infraestructura.

**Cola ejecutiva vigente propuesta por Dirección (09/12/2026):** 20 issues ejecutables, un único frente activo. El orden siguiente rige salvo nueva evidencia/decisión explícita; no es autorización simultánea ni una cantidad fija de PR. Enlaces a cada issue conservan aceptación y comentarios originales.

**Corte actualizado 09/12/2026:** main `11d2da369b53552dce5cce03e1950dcf841b6f8c`; 22 issues abiertos (20 ejecutables, 2 seguimiento: #718/#690), único PR abierto documental #703 en draft, sin PRs de código abiertos. Los reportes físicos recientes no confirman SHA instalado; la última instalación informada el 03/12 y la firma de ese reporte son antecedentes, no prueba de vigencia actual. No se inspeccionó trabajo local ni se repitió QA. Se incorporan #727–#730 sin reabrir #695 ni repetir #704. Los cuerpos/comentarios de issues conservan criterios detallados; revalidar antes de ejecutar.

**Retomada operativa 13/12/2026:** política local #731 integrada en `bc2034c`; roadmap #703 conciliado para integración. El propietario autorizó integrar ambos y continuar la recuperación del entorno. No se ejecutó trabajo local ni QA física. Preflight de Mac acotado: Xcode 27.2 frente al guard 27.0, entorno no versionado, Supabase local exclusivo y auditoría selectiva de residuos. No repetir auditorías ni reconstrucciones innecesarias. Después de recuperar el entorno, seguir F0 (#721 primero). No confundir autorización de continuidad con prueba de instalación ni modificación de producción; mantener gates de seguridad.

| Orden | Issue | Alcance / gate |
| --- | --- | --- |
| 1 | [#721](https://github.com/IS03/Ownlevel/issues/721) | Bloqueo en Todo lo registrado ese día; cierre visible fijo, safe area, navegación tras dismiss y retorno. Solo corrección funcional, antes de #722. |
| 2 | [#730](https://github.com/IS03/Ownlevel/issues/730) | Residual de #695/#704: al tocar Listo desaparece sesión completa, pero ReceiptExitCover deja título aislado visible durante transición. Mantener resumen/guardado y único reemplazo; comprobar normal/recuperado y QA física, sin retirar protección a ciegas. |
| 3 | [#712](https://github.com/IS03/Ownlevel/issues/712) | Cero explícito vs ausencia de extremo a extremo, persistencia y agregados; no incluir #713 ni peso inválido. Justificar EXPAND si necesario; sin migración remota automática. |
| 4 | [#689](https://github.com/IS03/Ownlevel/issues/689) | PR #698 ya integrado: coordina cuatro lecturas y geometría, 49 pruebas reportadas. Medir únicamente residuales: tap→útil/completo, límite 1,5 s, Mis vistas y precarga. Código solo con causa demostrada; si falta medición física, declarar pendiente y no repetir. |
| 5 | [#713](https://github.com/IS03/Ownlevel/issues/713) | Tras #712: hoja de métricas inmediata con lectura válida o shell estable; separar suma rápida/escritura, CAS y respuesta tardía. |
| 6 | [#726](https://github.com/IS03/Ownlevel/issues/726) | Expansión Actividad en el tiempo: localizar salto y corregir layout local, no tocar gráficos/cálculos globales. |
| 7 | [#717](https://github.com/IS03/Ownlevel/issues/717) | B1: Ordenar, calendario Desde/Hasta y Mirar sin archivadas ni recortes. Calendario aprobado; consultar si inviable. |
| 8 | [#719](https://github.com/IS03/Ownlevel/issues/719) | B2 después B1: extremos de peso, intervalo, Ver junto a, sincronización y estabilidad de gráficos. |
| 9 | [#720](https://github.com/IS03/Ownlevel/issues/720) | B3 después B2: Pesajes, Semanas y agrupación por fecha de Tu cuaderno; renombre/integración no aprobados. Cerrar padre #718 con evidencia de los tres hijos. |
| 10 | [#702](https://github.com/IS03/Ownlevel/issues/702) | A+B/logo ya integrado (#711). Residuales: recorte y progreso duplicado en isla, jerarquía lock, mini animación solo por serie confirmada. Dos checkpoints; validar capacidades y fallback. |
| 11 | [#722](https://github.com/IS03/Ownlevel/issues/722) | Tras #721: T1 huecos, cifras y detalle; T2 otras sesiones/contexto, verificar destino y propuesta antes. No rediseñar Ordenar ni cambiar motor. |
| 12 | [#729](https://github.com/IS03/Ownlevel/issues/729) | Retirada de RIR en Mobile aprobada: columna y objetivos, historial habitual; conservar cronómetro, datos históricos y contratos, nuevos valores ausentes/null según contrato. Preflight de dependencias en sesión activa, cambios protegidos y compatibilidad; sin migración destructiva ni sustituir por otra escala. |
| 13 | [#728](https://github.com/IS03/Ownlevel/issues/728) | Biblioteca, ficha y editor actuales: superficies neutras, champagne de acento, nombre único completo, campo Músculo integrado; UX localizada, no F4 ni paleta global. Diseño específico por validar. |
| 14 | [#716](https://github.com/IS03/Ownlevel/issues/716) | C híbrida aprobada: síntesis energía/fatiga y transiciones ordinales, denominadores por escala. Compartir global/período; matriz opcional. |
| 15 | [#724](https://github.com/IS03/Ownlevel/issues/724) | N1 portada/detalle/historial agrupado, N2 A/B real tras revisar contrato y propuesta. Diseño pendiente de validación, no asumir referencia disponible. |
| 16 | [#727](https://github.com/IS03/Ownlevel/issues/727) | Degradado champagne sutil aprobado solo en indicador nutricional (barras de Inicio y anillos Hoy); mantener geometría/semántica y contraste, no adoptar otros bocetos. Coordinar con #724 cuando convenga, sin duplicar. |
| 17 | [#714](https://github.com/IS03/Ownlevel/issues/714) | Después de #716/#720/#724: informe trimestral visual con agregados reales; mapa de datos/propuesta primero, comparación mensual/anterior solo con soporte y aprobación. |
| 18 | [#723](https://github.com/IS03/Ownlevel/issues/723) | Diseño de Avisos pendiente: agrupación y configuración progresiva sin cambiar controles, preferencias ni scheduler. |
| 19 | [#715](https://github.com/IS03/Ownlevel/issues/715) | D1 diagnóstico lectura del resultado autenticado solo autorizado o declarar bloqueo; D2 claridad/corrección focalizada según evidencia. Sin bajar umbrales ni nuevo motor. |
| 20 | [#725](https://github.com/IS03/Ownlevel/issues/725) | I1 preguntas prearmadas con contrato actual, I2 hallazgos descriptivos compartiendo lecturas; diseño breve y gate de datos. Si requiere nuevo motor, transferir ese alcance a #690/R1–R4 con trazabilidad, no duplicar. |

**Decisión de producto 09/12:** quitar RIR del uso habitual Mobile (#729); no borrar valores históricos ni tocar Web/DB por defecto. Rechazadas superficies beige dominantes del catálogo/ficha/editor (#728); neutralizar localmente sin cambiar identidad global. #727 se limita al degradado del indicador; otros bocetos no aprobados. #730 es una regresión residual observada, no un nuevo rediseño de finalización. El orden actualizado es propuesta de Dirección: priorizar bloqueo #721 y salida #730, mantener gates de datos, rendimiento y dependencias. No iniciar varios frentes.

**Seguimientos:** #718 solo padre de B1→B2→B3; #690 épica F5, R0 integrado #710, R1–R7 posteriores, no ejecutar como ticket único ni bloquear F0. Dependencias obligatorias #721→#722, #712→#713, #717→#719→#720; #714 reutiliza #716/#720/#724. Dirección visual A–E de Cuerpo, C sensaciones y A+B Live Activity aprobadas. Decisiones aún pendientes: Tu cuaderno renombre/integración, T2 otras sesiones/destinos, N1/N2 Nutrición, informe trimestral (presentación/contrato mensual), Avisos y detalles de #715/#725 donde faltan datos; no preguntar de nuevo decisiones aprobadas. Acordar solo decisiones materiales antes de su frente.

**Checkpoint histórico — 14/12/2026 (anterior al corte de las 16:10):** main `06d8363` verificado; 10/20 implementaciones F0 integradas: #721/#733, #730/#734, #712/#735, #689/#737 (más #698), #713/#739, #726/#740, #717/#741, #719/#742, #720/#743 y #702/#744. #722 T1 integrado (#745), T2 aprobado por el propietario en el issue y siguiente frente único, aún sin PR al consultar. Después #729 y #728; conservar orden restante. Build, instalación y QA física diferidas explícitamente por el PO, no bloqueantes para continuar. Duet incorporado como apoyo permanente selectivo de investigación/revisión: evaluar su uso al asignar cada incremento y antes de nuevas fases, reutilizar F1–F5 ya documentadas. No lanzar trabajo duplicado ni hacer obligatoria una revisión externa para cada PR. No certificar evidencia física no obtenida. El siguiente párrafo es un antecedente histórico, no instrucción vigente.

**Checkpoint histórico — 14/12/2026, 16:10 Córdoba:** main `0db376f548703282834a81cab2a662023dac7cf4` verificado. F0: 17/20 implementaciones integradas (85%); #721/#733, #730/#734, #712/#735, #689/#698 y #737, #713/#739, #726/#740, #717/#741, #719/#742, #720/#743, #702/#744, #722/#745 y #747, #729/#748, #728/#749, #716/#750, #724/#753 y #755, #727/#756, #714/#758 y #759. #723 tiene PR #761 abierto en borrador al consultar (HEAD `b5a9e8219300e27bbafa14825e1b040756539b0d`), pendiente de revisión e integración; no contabilizarlo aún. Restan #723 → #715 → #725 (I1/I2); todos tienen dirección de diseño aprobada. #718/#690 siguen como seguimiento. Build/instalación/QA física diferidas; los 17 integrados no equivalen a issues cerrados ni a verificación física. No se inspeccionó checkout local. Mantener un único frente de código y Duet en investigación de solo lectura independiente. F1–F5 conservan su orden, con preflight y autorización específica al activar cada fase. El párrafo siguiente es histórico.

**Checkpoint operativo vigente — 15/12/2026 (Córdoba):** main `388d08de` verificado (F0 cerrado al corte `d8aa974`). **F0: 20/20 implementaciones integradas (100 %), frente de código terminado.** #723/#761, #715/#765 y #725/#766–767 completan la cola. Los 25 PR de producto/antecedentes fueron verificados como merged; matriz completa, evidencia y límites en [cierre de implementación F0](docs/product/f0-implementation-close-2026-12-14.md). No equivale a QA física ni cierre masivo de issues. #718/#690 mantienen seguimiento; #715 diagnóstico autenticado pendiente; #689/#726 mediciones físicas pendientes. No solicitar build, instalación ni QA física salvo pedido expreso del propietario; no afirmar resultados no acreditados. F1.0 (preflight de Suplementos) integrado vía #770; #769 implementado vía #771 con QA física diferida; saneamiento #772 integrado vía #773. **F1.1a (#774) integrada vía #775** (EXPAND, RLS, RPC y Mobile API v1 de Suplementos; [spec §14.14](docs/product/specs/supplements.md#1414-implementación-f11a--15122026)). **F1.1b (#776) integrada vía #778** (`ff7ac4b8`): integración nutricional atómica (solo suplemento / crear comida / vincular comida), corrección, Deshacer y conservación de comidas al eliminar, en migración aditiva. **Auditoría Duet de Dirección resuelta antes del merge** (D1 hora, D2 disponibilidad de la comida, D3 apagado combinado de F1, R1 orden de bloqueos, protección de la configuración y equivalencia al cambiar de unidad; [spec §14.16](docs/product/specs/supplements.md#1416-revisión-duet-de-f11b--15122026)). Validada en Supabase local descartable (16 casos de F1.1a y 14 de F1.1b); al integrarse, sin migración remota, despliegue, iOS, build ni QA física (la activación remota se registra más abajo). **#777 integrado vía #779:** ambos fallos eran expectativas obsoletas (`brand-tokens.test.ts`: tarjetas arena de #592; `pr73.test.ts`: guardado en lote por RPC), sin cambios de producto; suite raíz 2827 aprobados, 0 fallidos. **Backend F1.1a/F1.1b activado en remoto (#780, 15/12/2026):** aplicadas con `apply_migration` en orden (versiones remotas `20261215181257` y `20261215181557`), historial 87 → 89, tablas/RLS/ACL/RPC y md5 de funciones verificados, datos intactos, producción Vercel READY en `7b922367` y humo anónimo 401; corrección del informe previo (87, no 88 migraciones). Sin prueba autenticada, respaldo/PITR no acreditado, sin iOS, build ni QA física ([spec §14.17](docs/product/specs/supplements.md#1417-activación-remota-del-backend-f11af11b--15122026)). La documentación de la activación se integró vía #781 (main `6fb5e258`). **F1.2a (#782, administración de Suplementos en iOS) integrada vía #783** (`388d08de`; cliente tipado y persistencia con intento durable por cuenta, catálogo completo y selector de alimento propio, accesible desde Nutrición; [spec §14.18–14.19](docs/product/specs/supplements.md#1418-implementación-f12a--administración-de-suplementos-en-ios--15122026)). **F1.2b (#784, registro cotidiano) implementada en PR borrador:** el mismo controlador y el mismo intento durable ahora cubren el día (registro de tomas, parciales, omisiones, otra toma, retroactivo, grupo, contexto, corrección y Deshacer, con elección nutricional explícita), compartido entre Inicio (bloque compacto) y Nutrición (sección del día y hoja rápida) con una sola lectura por día y una sola cola de escritura ([spec §14.20](docs/product/specs/supplements.md#1420-implementación-f12b--registro-cotidiano-de-suplementos-en-ios--15122026)); validada con typecheck, lint, config:check y la suite Jest completa de Mobile (325 suites), sin build, instalación, simulador ni QA física. **Correcciones de la revisión de Dirección (PR #786, mismo PR en borrador; [spec §14.21](docs/product/specs/supplements.md#1421-correcciones-de-revisión-de-f12b--15122026-784-pr-786-mismo-pr-en-borrador)):** sincronización catálogo→día (generaciones invalidadas, relectura deduplicada de las fechas vistas, refresco diferido, catálogo obsoleto sin escrituras), tomas extra corregibles/deshacibles y registro retroactivo sin versión, grupo y resumen exactos, recibos estrictos (hallazgo: el recibo real de Deshacer trae eventos mínimos), puerta de Nutrición confirmada y avisos persistentes; validada con typecheck, lint, config:check y Jest focalizado (30 suites, 629 pruebas), sin repetir la suite completa, sin backend, build, simulador, instalación ni QA física. F1.3 (historial individual, calendario y Explorar) pendiente y sin iniciar. F1–F5 y R2 intactos. El párrafo siguiente es histórico.

**Siguiente frente recomendado en el corte histórico: #721, único PR focalizado.** Codex GPT-6.2 esfuerzo alto (o equivalente disponible); agente principal puede usar subagentes más pequeños/menor esfuerzo para investigar un flujo o revisar tests, sin duplicar trabajo ni editar mismos archivos. Primero leer AGENTS.md, cuerpo de #721, estado local/remote y ContextFold/AppSheet/useAppSheetDismiss, reproducir y demostrar causa; corregir cierre/scroll/safe area y retorno, tests focalizados, sin GET, DB, rediseño de #722 ni cambio global de sheets injustificado. Reportar evidencia, SHA, pruebas, limitaciones; no merge/deploy/build sin gate. No iniciar los siguientes tickets hasta revisión de Dirección. Si existe trabajo local no publicado, preservar y conciliar antes de escribir.

Salida de implementación de F0: ver [cierre documentado](docs/product/f0-implementation-close-2026-12-14.md). Conservar mediciones residuales y QA física diferidas; usar [guía Diario](docs/mobile/ios-daily-release.md) únicamente cuando el propietario autorice build/instalación/QA, no desinstalar. Cierre de issues con evidencia en cuerpo aunque QA física siga separada; si #726/#689 u otro resultado exige render/medición física, no certificarla antes de prueba. No dar por cerrados #718 ni #690 automáticamente. Revisar cola actualizada y aprobar transición a F1; no convertir pulido menor o un bloqueo de medición en espera infinita, pero no saltar seguridad/integridad. Todos los F1–F5 se conservan, sin ejecución paralela.

### F1 — Suplementos

**Estado: especificación de producto aprobada y documentada (03/12/2026). Pendiente de preflight técnico, issues ejecutables y autorización de implementación.** Fuente canónica: [docs/product/specs/supplements.md](docs/product/specs/supplements.md). [Notion — idea original](https://app.notion.com/p/3fca0fc666a4815b8a9adae107ff9028) conserva el antecedente, no sustituye las decisiones del spec.

- Inicio B: resumen compacto y hoja rápida; apartado completo en Nutrición y administración separada; sin nueva pestaña. Activación de Inicio al crear primer suplemento.
- Frecuencias diaria, días elegidos, entrenamiento, descanso explícito/planificado y ocasional. Múltiples tomas, parciales, Hoy no, grupos y retroactivo; registro instantáneo y Deshacer.
- Unidades estándar/custom y equivalencias opcionales; cambios de pauta con fecha efectiva y preservación de historia. Contexto confirmado + selector manual cuando haga falta.
- Vínculo nutricional opcional con tres modos y sin duplicar macros; recuperación/idempotencia y ownership de efectos.
- Historial individual y Explorar con A/B, cobertura y significado de datos. UI nativa, editorial, ligera en claro; Glass solo en controles, movimiento/hápticos accesibles.
- F1.0 preflight y contrato; F1.1 base funcional; F1.2 experiencia y adopción iOS; F1.3 Progreso. El PM puede reorganizar incrementos sin perder alcance ni invariantes. Recordatorios, stock, accesos directos en Entrenar, widgets/Atajos e Intelligence quedan para etapas posteriores.

No iniciar F1 por leer este documento. Resolver dependencias y decisiones materiales del spec, preservar trabajo local, recibir autorización del PO y crear issue(s) con enlace a la especificación.

### F2 — Integraciones nativas iOS: Spotlight, Siri, Atajos y menú del icono

**Estado: especificación de producto aprobada y documentada (03/12/2026). Pendiente de autorización y preflight de viabilidad F2.0.** Fuente canónica: [docs/product/specs/ios-integrations.md](docs/product/specs/ios-integrations.md).

- Superficies aprobadas: Spotlight, Atajos, Siri y Quick Actions del icono. Centro de control y una integración dedicada del botón de acción quedan fuera de F2; asignar un atajo mediante iOS es una posibilidad del sistema, no una garantía.
- Catálogo: iniciar rutina (selector o específica), continuar sesión, registrar comida guardada, suplementos (depende de F1), métricas personalizadas, agua, peso, pasos, sueño y consultar Nutrición. Ejecución híbrida: navegación segura, escrituras parametrizadas y consultas cuando sean viables.
- Menú personalizable, ordenable y contextual con sesión activa; Ajustes → Integraciones con catálogo, ejemplos/plantillas de Atajos, configuración, privacidad y actividad con origen verificable.
- Hoy por defecto, fechas retrospectivas donde el dominio lo permita; pedir parámetros faltantes o abrir editor precompletado. Confirmación contextual ante reemplazos/conflictos, autenticación para datos personales y escrituras con dispositivo bloqueado. Nunca deducir consumos por disparadores ni duplicar efectos.
- F2.0 viabilidad y firma; F2.1 catálogo/routing seguro; F2.2 descubrimiento y menú; F2.3 escrituras; F2.4 consultas/Siri/automatizaciones; F2.5 Ajustes, origen y validación integral. Orden orientativo: PM puede reorganizar sin perder alcance.
- Verificar Expo SDK y runtime nativo, Personal Team, entitlements, autenticación, idempotencia y recuperación. Sin garantía de ejecución background, aparición exacta en Spotlight, identificación de invocador o plantillas importables hasta comprobarlo. Si no es seguro, fallback a app autenticada; no duplicar dominio ni cambiar SDK, firma o servicios pagos por inercia.

No iniciar F2 por leer el spec. Reutilizar F1 y contratos canónicos; crear issue(s) al autorizar ejecución. F3 reutilizará acciones elegibles sin incorporarse a F2.

### F3 — Widgets iOS

**Estado: especificación de producto aprobada y documentada (03/12/2026). Pendiente de autorización y preflight F3.0.** Fuente canónica: [docs/product/specs/ios-widgets.md](docs/product/specs/ios-widgets.md).

- Catálogo de diez widgets; primera entrega: calorías, proteína, nutrición completa, entrenamiento, suplementos, métricas individuales/múltiples y Tu día. Ampliación: evolución corporal, agua independiente y acciones rápidas. Agua puede estar disponible antes dentro de Métricas/Tu día.
- Formatos pequeño, mediano, grande y bloqueo según utilidad y soporte; configuración por instancia, estilos fijos de OWNLEVEL, nutrición destaca consumido, entrenamiento semanal/próxima rutina/combinado, Tu día con selección y orden. Galería en Ajustes → Integraciones → Widgets.
- Interacción híbrida: lectura y navegación segura, registro directo únicamente con operaciones fiables de F2 y F1 para suplementos. No confundir cambio visual con persistencia ni replicar Live Activity.
- Privacidad protegida por defecto en bloqueo, habilitación visible explícita; snapshots mínimos por cuenta/variante, invalidación al salir/cambiar cuenta, fecha efectiva, antigüedad contextual y diferencia cero/ausencia/error. WidgetKit administra refresh: no prometer tiempo real ni introducir polling.
- F3.0 preflight, firma y privacidad; F3.1 nutrición; F3.2 entrenamiento; F3.3 métricas; F3.4 suplementos; F3.5 Tu día/galería; F3.6 ampliaciones. Secuencia delegable al PM. Comprobar SDK, Personal Team, App Groups, configuración independiente y ejecución real; no afirmar soporte instalado por documentación o Live Activity existente.

No iniciar F3 por leer el spec; reutilizar F1/F2 sin duplicar dominio, crear issue(s) al autorizar y preservar un solo frente de código.

### F4 — Biblioteca de ejercicios 2.0

**Estado: especificación de producto aprobada y documentada (03/12/2026). Pendiente de autorización y preflight F4.0.** Fuente canónica: [docs/product/specs/exercise-library.md](docs/product/specs/exercise-library.md). [M9 biblioteca](docs/mobile/m9-exercise-library-qa.md) documenta la base personal existente.

- Mis ejercicios + Explorar, catálogo curado de aproximadamente 150 ejercicios, ficha General/Rendimiento/Técnica, favoritos en ambas bibliotecas, búsqueda local y filtros, anatomía interactiva, músculos principales/secundarios, alternativas, historial/récords y notas.
- Crear desde catálogo o vincular existentes mediante confirmación manual y desvinculación reversible; conservar IDs personales, rutinas, series, cargas, modos históricos y estadísticas. No fusionar por nombre ni sobrescribir datos personales.
- Consulta contextual y sustituciones en sesión activa, opción sesión sola o también rutina, preservar series realizadas, no copiar cargas entre implementos. Verificar contrato y recuperación antes de habilitar sustituciones.
- Índice textual local, media híbrida bajo demanda con caché, offline con texto y recursos cacheados. Reutilizar virtualización, caché, SVG, historial y contratos existentes; sin API externa por búsqueda, ni motor de estadísticas nuevo.
- F4.0 obligatorio: auditar RepDB primero y alternativas, verificar licencia/atribución/procedencia, galería y archivos, muestra de 10, prototipo aislado, compatibilidad de identidad/sesión y medición Release. No importar 150 ni aprobar proveedor sin evidencia. Objetivos propuestos: búsqueda ≤100 ms, caché ≤300 ms, desplazamiento fluido 60 FPS o mejor y miniaturas ≤30 KB cuando viable; no son resultados medidos.
- F4.1 catálogo/índice; F4.2 biblioteca/vínculos; F4.3 ficha/media/anatomía; F4.4 rendimiento; F4.5 sustituciones; F4.6 optimización iOS y compatibilidad Web existente. Secuencia ajustable por PM. Si falla licencia o viabilidad, alternativa/fallback seguro, elevar cambios materiales.

No iniciar F4 por leer el spec; prioridad explícita de fluidez y viabilidad, preservar un solo frente de código. Crear issues de ejecución solo al autorizar.

### Investigación anticipada F1–F4 — 13/12/2026

Se recibieron dos informes de Duet de solo lectura. Los hallazgos, propuestas de implementación, restricciones, decisiones pendientes y gates de validación están incorporados a §13 de los specs canónicos: [F1 Suplementos](docs/product/specs/supplements.md#13-investigación-anticipada-duet--13122026-insumos-f10), [F2 Integraciones](docs/product/specs/ios-integrations.md#13-investigación-anticipada-duet--13122026-insumos-f20), [F3 Widgets](docs/product/specs/ios-widgets.md#13-investigación-anticipada-duet--13122026-insumos-f30) y [F4 Biblioteca](docs/product/specs/exercise-library.md#13-investigación-anticipada-duet--13122026-insumos-f40). No son contratos aprobados ni demostración de runtime; no duplicar la investigación al activar los preflights. Xcode 27.2 ya resuelto (#732). F4: repo público confirmado, proveedor/recursos/distribución/anatomía sujetos a decisión y licencia; conservar media híbrida aprobada hasta cambio explícito. F5 investigación recibida; ver [insumos R1–R7](docs/product/specs/intelligence.md#13-investigación-anticipada-duet--13122026-insumos-r1r7); no repetir R0. Mantener F0 y un único frente de código; crear issues ejecutables al autorizar cada fase, no por registrar hallazgos.

### F5 — OWNLEVEL Intelligence

**Estado: especificación de producto aprobada y documentada (03/12/2026); pendiente de autorización de ejecución.** Fuente canónica de producto: [docs/product/specs/intelligence.md](docs/product/specs/intelligence.md). Seguimiento único: [#690](https://github.com/IS03/Ownlevel/issues/690), [plan maestro](https://app.notion.com/p/425a0fc666a481d4a941cd979b69d645) y [auditoría R0 integrada](docs/progress/ownlevel-intelligence-r0.md) mediante #710. No repetir R0 de cero, conciliar revisión y decisiones técnicas pendientes.

- Evolución conserva gráficos, filtros y comparaciones. Tendencias sustituye Qué influye/Relaciones al alcanzar paridad, sin nueva tab principal. Hallazgos automáticos conservadores, preguntas prearmadas y constructor, guardadas dinámicas/fijas; 90 días iniciales y recálculo al cambiar fechas. Detectar cambios entre períodos comparables.
- Reutilizar calendario y motores según R0, métricas dinámicas, denominadores, cobertura, ausencia/cero y evidencia. No duplicar #714/#715/#725 ni reabrir inferencia descartada #367/#441. Si ranking falla, conservar exploración descriptiva.
- R1–R6: Foundation, relaciones, EXPAND, Mobile, OBSERVE iOS/compatibilidad Web existente, dominios nuevos. R7a: investigación de frecuencia semanal, gate de temporalidad/potencia/utilidad/calibración, piloto prospectivo opt-in solo con autorización, consentimiento y retención aprobados. R7b únicamente si supera gate. No bloquear descripción por fracaso predictivo.
- Avisos relevantes internos primero, categorías/límites/deduplicación; notificaciones externas opcionales después de validación y decisión técnica, sin cron/push/costo no autorizado.
- Mantener presupuesto candidato R0 (0 requests nuevos en arranque, p95 servidor 800 ms frío/200 ms caliente, resumen ≤30 KB), validar costos/latencia y preservar #689. Adopción iOS, preservar accesos Web existentes y compatibilidad de contratos; no campaña de paridad Web. No prometer pronósticos ni hallazgos sin evidencia.

Investigación Duet 13/12/2026 registrada en [spec §13](docs/product/specs/intelligence.md#13-investigación-anticipada-duet--13122026-insumos-r1r7): candidato de núcleo único, temporalidad, potencia, calibración, límites y nueve decisiones pendientes. No cambia ventanas ni gates aprobados. F5 no autoriza código, uso de datos privados ni piloto. Mantener #690 como seguimiento único, R0–R7 como secuencia técnica y un solo frente de implementación.

### Decisiones de alcance del propietario — 14/12/2026: Web sin cambios y Apple Watch fuera

La evolución visual y funcional de OWNLEVEL se limita a la aplicación iOS. La Web existente se conserva tal como está: no se autoriza Web 2.0, rediseño, nuevas pantallas, funciones ni una campaña de paridad Web. Retirar Web 2.0 de la cola de investigación de Duet. Esta decisión prevalece sobre propuestas anteriores de adopción o paridad Web en F1, F4, F5 y otras líneas futuras; no cancela el contenido iOS de esas fases ni cambia su orden. Los contratos y servicios compartidos deben preservar la compatibilidad y el comportamiento de la Web existente, sin ampliar su interfaz ni introducir regresiones. Las correcciones Web que resulten imprescindibles requerirán autorización específica del propietario; no se ejecutan automáticamente. No se cambia código, despliegues ni infraestructura por esta decisión.

**Apple Watch fuera del alcance:** decisión expresa del propietario. No investigar ni desarrollar una aplicación watchOS, complicaciones, acciones desde la muñeca, companion app, targets o integraciones específicas de Apple Watch. No asignar tokens de Duet a esta línea. Esto no cancela Apple Salud/HealthKit en iPhone (investigación ya aprobada), F2 Atajos/Siri/Spotlight, F3 widgets iOS ni Live Activities existentes. La procedencia de muestras de Salud puede incluir dispositivos autorizados sin implicar desarrollar para el reloj. No modificar código, entitlements o dependencias por esta decisión.

### 20 decisiones del propietario — 14/12/2026 (vigentes)

**Alcance vigente 14/12/2026:** solo evolución iOS; Web existente sin cambios de interfaz o funcionalidades, con compatibilidad de contratos y regresiones aplicables. Apple Watch fuera. QA física diferida, no acreditada ni bloqueo general de avance; capacidades nativas no demostradas siguen condicionadas. La aprobación es de planificación/producto, no de código, migraciones, builds, instalación, producción, permisos, pilotos o contratación. Las decisiones anteriores no modificadas conservan vigencia. Esta nota prevalece sobre referencias históricas contradictorias a adopción/paridad Web o decisiones aún pendientes.

- **R1:** F1 → F2 → F3 → F4 → F5; después de completar F0 y autorizar cada fase.
- **R2:** Primera evolución del banco después de F1–F5: Entrenamiento 2.0 + Lugares de entrenamiento. Preparar alcance y dependencias antes de abrir issues; no equivale a ejecutar las 19 ideas ni el laboratorio completo.
- **R3:** Continuar investigaciones pendientes exclusivamente iOS con Duet, en paralelo al único frente de código.

F0 cuenta con 20/20 implementaciones integradas al corte `d8aa974`; #761, #765, #766 y #767 integrados. Cierre documentado y QA física diferida. F1.0 (preflight técnico de Suplementos) integrado mediante #770 (6ded23a, spec §14, E1/E2 aprobadas, C1–C5 resueltos). Corrección residual #769 implementada e integrada vía #771 (4bf7f06); su QA física en iPhone queda diferida. Saneamiento previo a F1.1a: #772 (expectativa obsoleta de apertura de métrica en `home-dashboard.test.tsx`, solo test). #772 integrado vía #773. F1.1a (#774) integrada vía #775 y F1.1b (#776) vía #778 (`ff7ac4b8`), con la auditoría resuelta; backend activado en remoto por #780/#781 (detalle en el checkpoint y en spec §14.15–14.17). F1.2a (#782) integrada vía #783 (`388d08de`; spec §14.18–14.19). F1.2b (#784, registro cotidiano en Inicio y Nutrición) en PR borrador (spec §14.20–14.21, con las correcciones de la revisión de Dirección); F1.3 sin iniciar. Las 17 decisiones restantes (S1–S3, N1–N3, B1–B4, I1–I7) están en el [registro íntegro](docs/product/decisions-2026-12-14.md) y las especificaciones de cada fase. F1–F5 se mantienen, con preflight y autorización al activar. No se asigna una nueva fase ejecutable al banco.

### Banco de investigación de producto — primera evolución elegida, sin ejecución autorizada

- [Entrenamiento 2.0 — Duet, 14/12/2026](docs/product/research/training-2.0.md): 19 oportunidades, cinco bocetos, siete decisiones de producto aprobadas el 14/12/2026 con correcciones de Dirección (registro de un toque parcialmente existente en Live Activity). Primera evolución del banco junto con Lugares de entrenamiento (R2), después de F1–F5; sin ejecución asignada ni issues ejecutables.

- [Nutrición 2.0 — Duet, 14/12/2026](docs/product/research/nutrition-2.0.md): 22 oportunidades, cinco bocetos, seis simplificaciones y siete decisiones de producto aprobadas el 14/12/2026 con correcciones de Dirección. Evolución futura sin prioridad ni ejecución asignadas; experimentos solo documentados; F0–F5 intactos.

- [Apple Salud — Duet, 14/12/2026](docs/product/research/apple-health.md): cinco bocetos, H0–H6 candidatos y nueve decisiones de producto aprobadas el 14/12/2026 con correcciones de Dirección. Evolución futura sin prioridad ni ejecución asignadas; Personal Team y segundo plano pendientes de prueba física expresamente autorizada. F0–F5 intactos.

- [Inicio 2.0 — Duet, 14/12/2026](docs/product/research/home-2.0.md): 20 oportunidades, tres alternativas, cinco bocetos y nueve decisiones de producto aprobadas el 14/12/2026 con correcciones de Dirección; contraste de siete recursos y optimizaciones condicionadas a paridad. Evolución futura sin prioridad ni ejecución asignadas; F0–F5 intactos.

- [Diseño 2.0 — Duet, 14/12/2026](docs/product/research/design-2.0.md): 22 oportunidades (12 de sistema y 10 locales), ocho bocetos, nueve decisiones de producto aprobadas el 14/12/2026 con correcciones de Dirección y tres tandas candidatas. Reutilizar componentes y tokens existentes; experimentos nativos condicionados, zoom diferido. Evolución futura sin prioridad ni ejecución asignadas; F0–F5 intactos.

- [Laboratorio de funcionalidades iOS — Duet, 14/12/2026](docs/product/research/ios-feature-lab.md): 30 oportunidades, cinco bocetos y once decisiones resueltas por Dirección por delegación expresa del propietario. Cinco líneas seleccionadas: avisos interactivos, lugares, fotos privadas, etiquetas y exportación. Las 30 quedan en investigación futura; idea 7 se vincula al primer bloque Entrenamiento 2.0 por R2, sin ejecución asignada; F0–F5 intactos.

### Cola de investigación Duet — exclusivamente iOS (14/12/2026)

La investigación de F0 y la anticipada de F1–F5 ya están documentadas; no repetirlas. Banco integrado: Entrenamiento 2.0 (19), Nutrición 2.0 (22), Inicio 2.0 (20), Diseño 2.0 (22): 83 oportunidades y, junto con Apple Salud, 41 decisiones de producto aprobadas; laboratorio iOS añade 30 oportunidades y 11 decisiones por delegación. Total documental: 113 oportunidades (no necesariamente independientes) y 52 decisiones estratégicas. Son insumos, no 113 tareas autorizadas. Continuar investigación en paralelo al único frente Codex, sin desplazar F0–F5.

| Orden de investigación propuesto | Tema | Alcance |
|---|---|---|
| 1 | Descubrimiento de nuevas capacidades iOS — completada | 30 oportunidades y 11 decisiones documentadas en el laboratorio; sin ejecución autorizada. |
| 2 | Experiencia cotidiana | Reducir toques, esperas y entradas repetitivas; mapear recorridos reales y evitar repetir Inicio/Entrenamiento/Nutrición/Diseño 2.0. |
| 3 | Automatización inteligente | Reglas y acciones voluntarias, sin registros inventados ni duplicar F2/F5. |
| 4 | Offline y recuperación | Diagnosticar capacidades actuales, cambios pendientes, conflictos, reconexión e idempotencia; no prometer cola universal ni iniciar rework de arquitectura. |
| 5 | Seguridad, portabilidad y recuperación | Exportación, respaldo, restauración, privacidad, sin acceder a datos privados ni modificar infraestructura. |
| 6 | Onboarding y adaptación | Opcional, no bloquear uso cotidiano ni imponer objetivos. |
| 7 | Preparación para eventual publicación | Solo investigación futura, no publicar ni contratar servicios. |

Web 2.0 y Apple Watch descartados de esta cola. Investigación de solo lectura, ejemplos sintéticos, fuentes identificadas, bocetos claro/oscuro, límites y decisiones pendientes; Dirección registra resultados y el propietario decide antes de cualquier implementación. No crear issues ejecutables por ideas, no abrir frentes de código, no cambiar el orden principal ni forzar investigación si no aporta valor.

### Otras líneas conservadas, sin orden aprobado

Módulos personalizables, onboarding, importación Apple Salud/Health Connect, exportación de datos, mejoras de identidad iOS (Web sin cambios según decisión del 14/12), seguridad y preparación de publicación (Apple login, página pública/soporte, privacidad y gates de release). Revisar prioridades y dependencias de Notion y documentos vigentes; no declararlas canceladas ni arrancarlas automáticamente. No iniciar publicación pública, servicios pagos o cambios de infraestructura por leer este plan.

## 4. Método de trabajo: diseñar una función, aprobarla, construirla

**Roles**
- **Product Owner (usuario):** visión, prioridades, preferencias y aprobación del alcance de producto. Prueba Diario y decide cuándo pasar a implementación.
- **Dirección de producto (conversación con ChatGPT):** explorar ideas, hacer preguntas relevantes, comparar alternativas, diseñar bocetos, documentar decisiones y casos, conciliar Notion/GitHub; no programar por defecto.
- **Project Manager técnico (Claude Code o Codex, según tarea y continuidad):** dueño del plan de ejecución; verificar código real, detectar contradicciones, cuestionar la especificación, decidir arquitectura, dividir en incrementos y adaptar detalles de implementación. No es un ejecutor ciego. Tiene autoridad para elegir soluciones y resolver ambigüedades de bajo impacto dentro del alcance y conservar memoria del porqué.
- **Subagentes:** modelos eficientes para inspecciones acotadas, componentes independientes, tests, QA y documentación. Modelo de mayor capacidad para síntesis, arquitectura, seguridad, concurrencia, contratos, decisiones difíciles y review. El PM asigna y revisa; no pedir a cada subagente releer todo el proyecto ni gastar contexto en auditorías repetidas.

- **Duet:** investigación anticipada y revisión independiente selectiva, en solo lectura, coordinada por Dirección en paralelo al único frente de implementación. Aplicar [reglas de agentes](AGENTS.md#duet--investigación-y-revisión-independiente-14122026): aprovechar los insumos F1–F5 existentes; reservar nuevas consultas para decisiones/gates concretos, no repetir auditorías ni exigir Duet para cada PR. Registrar resultados y límites en issue/spec/PR; no asumir acceso o disponibilidad.

**Límites de autonomía**
El PM puede modificar detalles técnicos/UX no fijados, proponer alternativas mejores, replantear secuencia y recomendar cambios al roadmap. Debe conservar invariantes, registrar las decisiones y justificar desviaciones. Si cambia el alcance aprobado, significado de los datos, modelo de seguridad/privacidad, una decisión visual explícita del Product Owner, dependencias pagas o infraestructura productiva, plantear el cambio y obtener autorización antes de implementarlo. No aceptar instrucciones contradictorias en un issue sin contrastar AGENTS.md y el código. No bloquear por decisiones menores que pueda resolver con evidencia.

**Ciclo de vida**
1. IDEA → definir problema, utilidad, alcance, ejemplos, preguntas pendientes. Explorar opciones y bocetos sin tocar código de producto.
2. ESPECIFICACIÓN → cerrar decisiones con el Product Owner, guardar un MD versionado (`docs/product/specs/<nombre>.md` si extenso) o un issue autosuficiente. Incorporar enlaces al roadmap y referencias existentes.
3. APROBADO → crear/actualizar issue de implementación con spec, dependencias, criterios, límites, estado y autorización inequívoca. El roadmap no inicia trabajo automáticamente.
4. PREFLIGHT DEL PM → leer AGENTS.md, este roadmap, spec e issue elegido; verificar main, rama, worktree, cambios locales, PRs y código relevante. Si se detecta una solución mejor, explicarla y aplicar la autonomía delegada. Si falta una decisión de producto material, elevarla.
5. IMPLEMENTAR → un frente de escritura coordinado; subagentes con archivos/áreas disjuntas o de lectura, tests y revisión. EXPAND → ADOPT → OBSERVE → CONTRACT si cambia backend; preservar builds instaladas. No auto-stash, no ampliar alcance silenciosamente, no deploy/merge sin autorización correspondiente. No exigir un PR por cada microtarea.
6. VERIFICAR → tests y métricas relevantes, accesibilidad, estados límite y regresiones. Separar prueba automatizada, simulador, build, firma, instalación y QA física. Declarar lo no verificado.
7. CERRAR → evidencia y decisiones en el issue/spec, actualizar solo estado y enlaces del roadmap cuando cambie la fase. No reescribir todos los documentos en cada PR.

### Plantilla de una especificación de producto

- Estado/fecha/revisión; objetivos y no objetivos; problema real.
- Decisiones aprobadas, alternativas descartadas y por qué; preguntas abiertas.
- UX, flujos, ejemplos ficticios, estados vacíos/error/pendiente, accesibilidad, claro/oscuro.
- Contrato de datos, identidad, fechas, ownership, consistencia, compatibilidad Web/Mobile, historial, casos ambiguos.
- Dependencias, arquitectura propuesta o preguntas técnicas; riesgos, costo, rendimiento, firma/entitlements cuando corresponda.
- Incrementos, criterios verificables de aceptación, pruebas, evidencia y límites.
- Referencias al código/docs/issues; decisiones técnicas del PM con fecha y motivación.
- No duplicar AGENTS.md, identidad ni documentación de arquitectura: enlazar la fuente canónica.

### Encargo breve para implementar una especificación aprobada

> Actuá como Project Manager técnico de OWNLEVEL. Leé AGENTS.md, ROADMAP.md y la especificación/issue indicado. Verificá main, estado local y dependencias antes de trabajar. Cuestioná la propuesta si el código o una solución mejor lo justifican; resolvé detalles dentro del alcance y escalá únicamente decisiones materiales. Elegí un modelo principal adecuado, delegá tareas acotadas a subagentes más eficientes si están disponibles y revisá sus resultados. Un frente de implementación, cambios mínimos coherentes, pruebas y evidencia. No reinicies trabajo local ni implementes fases futuras por inercia. Entregá cambios, decisiones, límites y siguiente paso.

## 5. Registro de decisiones (vivo)

| Fecha | Decisión | Estado |
| --- | --- | --- |
| 2026-12-02 | Finalizar tanda de issues con Codex, preparar Diario y probar; avanzar hacia funcionalidades después. | Dirección aprobada por Product Owner; resultado pendiente de evidencia. |
| 2026-12-02 | Priorizar Suplementos como primera función a diseñar; nativas, widgets, biblioteca e Intelligence como secuencia inicial flexible. | Propuesta de orden; alcance detallado pendiente de aprobación individual. |
| 2026-12-02 | Evitar ciclos estéticos indefinidos; superficies claras ligeras en modo claro, Progreso merece definición propia. | Dirección de producto. |
| 2026-12-02 | Documentar specs e issues antes de implementación; PM técnico con autonomía razonada y subagentes eficientes. | Método de trabajo acordado. |
| 2026-12-03 | F1 Suplementos: especificación consolidada después de decisiones de producto; ver spec para alcance y salvedades. | Diseño aprobado; sin autorización de implementación. |
| 2026-12-03 | F2 Integraciones nativas: superficies, catálogo, ejecución híbrida, fechas, privacidad, personalización, plantillas y origen aprobados; ver spec. | Diseño aprobado; F2.0 pendiente y sin autorización de implementación. |
| 2026-12-03 | F3 Widgets: diez familias, primera entrega de siete, estilos fijos, personalización, privacidad, interacción híbrida, galería y frescura contextual aprobados; ver spec. | Diseño aprobado; F3.0 pendiente y sin autorización de implementación. |
| 2026-12-03 | F4 Biblioteca 2.0: catálogo curado de ~150, fuente sujeta a auditoría, ficha, anatomía, vínculos, favoritos, sustitución y offline aprobados; fluidez y viabilidad demostrada como gate. | Diseño aprobado; F4.0 pendiente y sin autorización de implementación. |
| 2026-12-03 | F5 Intelligence: Tendencias como destino, descubrimiento conservador, preguntas guardadas, recálculo, cambios, investigación predictiva condicionada y avisos relevantes aprobados; R0 integrada. | Diseño aprobado; R1–R7 y piloto sin autorización de ejecución. |
| 2026-12-03 | Traspaso QA Chat 02: 18 issues (16 ejecutables + 2 seguimiento), orden F0 conciliado, siguiente #721. | Plan de Dirección; ejecución pendiente de autorización/revalidación local. |

| 2026-12-09 | Backlog conciliado: 22 abiertos, 20 ejecutables y 2 seguimientos. #727 degradado limitado, #728 superficies, #729 retiro de RIR, #730 transición residual. | RIR y degradado aprobados; diseño específico #728 pendiente; #730 requiere QA. Orden F0 actualizado, no autorización de ejecución. |

**F1–F5: definición de producto consolidada. Siguiente paso operativo:** preservar documentación en #703 y conciliar su base con main (AGENTS.md vigente y enlace a R0); integración documental requiere decisión separada. Verificar trabajo local y autorizar únicamente #721 como siguiente frente. Seguir la cola F0, revisar gates y luego activar F1 como orden inicial de evolución, salvo nueva prioridad. No iniciar frentes paralelos, no activar pilotos, migraciones o producción por cerrar la definición.
