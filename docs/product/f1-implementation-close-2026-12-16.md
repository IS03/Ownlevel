# F1 Suplementos — cierre de implementación · 16/12/2026 (Córdoba)

**Los siete incrementos de F1 (F1.0 a F1.3b) están integrados en `main`. Es un cierre de implementación: no acredita compilación de iOS, instalación ni aceptación física.** Base verificada: `98c479e7e872e79a48a7238a7f1fcb630b691565` (squash de #792). Este documento consolida estados y enlaces; las decisiones, contratos y evidencia detallada siguen en la [spec de Suplementos](specs/supplements.md) §14 y en [supplements-api.md](../mobile/supplements-api.md), sin copiarse acá.

## Trazabilidad

| Incremento | Issue | PR | Squash | Detalle |
|---|---|---|---|---|
| F1.0 Diseño y preflight | — | [#770](https://github.com/IS03/Ownlevel/pull/770) | `6ded23a` | [§14–14.13](specs/supplements.md#14-preflight-técnico-f10--15122026) |
| F1.1a Modelo, seguridad y API | [#774](https://github.com/IS03/Ownlevel/issues/774) | [#775](https://github.com/IS03/Ownlevel/pull/775) | `002d6e8` | [§14.14](specs/supplements.md#1414-implementación-f11a--15122026) |
| F1.1b Integración nutricional y operaciones fiables | [#776](https://github.com/IS03/Ownlevel/issues/776) | [#778](https://github.com/IS03/Ownlevel/pull/778) | `ff7ac4b` | [§14.15–14.16](specs/supplements.md#1415-implementación-f11b--15122026) |
| Activación remota F1.1a/F1.1b | [#780](https://github.com/IS03/Ownlevel/issues/780) | [#781](https://github.com/IS03/Ownlevel/pull/781) | `6fb5e25` | [§14.17](specs/supplements.md#1417-activación-remota-del-backend-f11af11b--15122026-780-paso-b) |
| F1.2a Administración iOS | [#782](https://github.com/IS03/Ownlevel/issues/782) | [#783](https://github.com/IS03/Ownlevel/pull/783) | `388d08d` | [§14.18–14.19](specs/supplements.md#1418-implementación-f12a--administración-de-suplementos-en-ios--15122026-782) |
| F1.2b Registro cotidiano | [#784](https://github.com/IS03/Ownlevel/issues/784) | [#786](https://github.com/IS03/Ownlevel/pull/786) | `a3c86ee` | [§14.20–14.21](specs/supplements.md#1420-implementación-f12b--registro-cotidiano-de-suplementos-en-ios--15122026-784) |
| F1.3a Historial y métricas | [#787](https://github.com/IS03/Ownlevel/issues/787) | [#788](https://github.com/IS03/Ownlevel/pull/788) | `dfa5c27` | [§14.22](specs/supplements.md#1422-implementación-f13a--historial-y-métricas-de-suplementos-datos-contrato-y-explorar--16122026-787) |
| Activación remota F1.3a | [#789](https://github.com/IS03/Ownlevel/issues/789) | [#790](https://github.com/IS03/Ownlevel/pull/790) | `4935457` | [§14.23](specs/supplements.md#1423-activación-remota-del-historial-f13a--16122026-789) |
| F1.3b Calendario, ficha y Explorar | [#791](https://github.com/IS03/Ownlevel/issues/791) | [#792](https://github.com/IS03/Ownlevel/pull/792) | `98c479e` | [§14.24](specs/supplements.md#1424-implementación-f13b--historial-y-progreso-en-ios--16122026-791) |

#792 se integró el 16/12/2026 17:13 UTC, fijado al HEAD aprobado `23c97c8a68e12e402cbee7660c34734111529fa5`; el árbol resultante en `main` es idéntico al de ese HEAD (`e63a4ac5d788dd030b5456439b819cabef963655`).

## Funcionalidades entregadas

| Capacidad | Backend | Cliente iOS | Incremento |
|---|---|---|---|
| Alta, edición, orden, archivo, restauración y eliminación segura | Sí | Sí, desde Nutrición | F1.1a, F1.2a |
| Pautas versionadas con fecha efectiva; unidades estándar y propias | Sí | Sí | F1.1a, F1.2a |
| Frecuencias diaria, días elegidos, entrenamiento, descanso y ocasional; contexto del día | Sí | Sí | F1.1a, F1.2b |
| Registro de tomas, parciales, «Hoy no», otra toma, grupo y retroactivo | Sí | Sí, en Inicio y Nutrición | F1.1a, F1.2b |
| Corrección y Deshacer | Sí | Sí | F1.1a, F1.2b, F1.3b |
| Vínculo nutricional: solo suplemento, crear comida, vincular comida | Sí, atómico | Sí, elección explícita | F1.1b, F1.2a, F1.2b |
| Idempotencia, CAS e intento durable por cuenta con recuperación | Sí | Sí | F1.1a, F1.2a, F1.2b |
| Historial por período con cantidades por unidad, constancia y coberturas | Sí | Sí, ficha y calendario | F1.3a, F1.3b |
| Medidas de suplemento en Explorar, con comparación A/B | Sí | Sí | F1.3a, F1.3b |
| Retiro de lecturas ante pérdida de autorización (401/403) | — | Sí, en Suplementos | F1.3b |

## Estado por capa

Cada columna es una afirmación distinta. Ninguna implica la siguiente.

| Capa | Estado |
|---|---|
| Implementación integrada en `main` | **Sí**, F1.0–F1.3b |
| Backend activado en remoto | **Sí**: `supplements_expand` (`20261215181257`), `supplements_nutrition_expand` (`20261215181557`), `supplements_history_expand` (`20261216095745`); 90 migraciones remotas al corte de #789 |
| API desplegada | **Sí** para las rutas de F1, comprobada en cada activación con 401 anónimo (§14.17, §14.23). #792 no agrega migraciones ni requiere activación |
| Lectura o escritura autenticada contra producción | **No realizada** |
| Validación automatizada | **Sí**, ver abajo |
| Adopción Mobile en código | **Sí**: administración, registro diario, ficha, calendario y Explorar |
| Compilación nativa de iOS con F1 | **No acreditada** |
| Instalación en un iPhone | **No realizada ni acreditada** |
| Aceptación física por el propietario | **Pendiente** |

## Evidencia automatizada existente

Corridas ya realizadas y registradas en la spec; este cierre no las repitió. No sumar cifras de distintos PR como casos únicos.

- F1.1a y F1.1b sobre Supabase local descartable con datos sintéticos: 16 y 14 casos; más pruebas de contrato y derivación en la raíz (§14.14–14.16).
- F1.2a y F1.2b: typecheck, lint, `config:check` y Jest de Mobile; suite completa de 325 suites en `d6200b5a`, correcciones posteriores con Jest focalizado (§14.18–14.21).
- F1.3a: Vitest focalizado y Postgres local (37 casos en la corrida inicial; 95 pruebas focalizadas tras la revisión), incluido el apagado antes y después de la RPC de historial (§14.22).
- F1.3b: suite completa de Mobile en el HEAD aprobado, 329 suites y 3.804 pruebas en verde, typecheck, lint y `config:check`; 41 regresiones de autorización con cliente, provider, controlador, caché y journal reales (§14.24).

## Limitaciones aceptadas

- Los formularios de administración pierden lo no guardado si llega un 401 o 403 con uno abierto. Aceptado temporalmente por Dirección en la revisión de #792.
- El historial vive en memoria: sin conexión y sin lectura previa en la sesión, la ficha muestra «no disponible».
- El contrato devuelve resúmenes por fecha; no hay lista global de tomas con hora.
- La ficha navega por meses civiles; los rangos libres están en Explorar.
- La cobertura y la constancia miden lo registrado. No son cumplimiento clínico ni prueba de que algo no se haya tomado.
- Sin certificación de ausencia general de deadlocks ni medición con volumen real en producción.

## Fuera del alcance de F1

- Recordatorios y stock.
- Accesos a Suplementos desde Entrenar.
- Acciones de Siri, Atajos, Spotlight y menú del icono (F2) y widgets (F3).
- Medidas de suplemento en Mis vistas y en «Qué influye»; correlaciones y recomendaciones (F5).
- Interfaz Web y Apple Watch.

## Pendientes

Ninguno impide dar por terminada la implementación. Ninguno está resuelto por este cierre.

| Pendiente | Qué falta | Gate |
|---|---|---|
| Compilación efectiva de iOS | Build de `main` con F1 completa. Antes hay una diferencia de toolchain: Xcode instalado 27.3, baseline fijado 27.2 ([preflight F2.0](f2-0-preflight-2026-12-16.md#2-estado-técnico-actual)) | Autorización del propietario |
| Instalación | Instalar o actualizar Diario sobre la app existente | Autorización del propietario |
| QA física | Recorridos en iPhone: alta, registro, vínculo nutricional, corrección y Deshacer, ficha y calendario, Explorar, claro/oscuro, Dynamic Type, VoiceOver | Pedido expreso del propietario |
| Lectura autenticada remota | Historial y Explorar contra producción con una sesión real; hasta ahora solo 401 anónimo | Autorización para usar una sesión real |
| Respaldo / PITR | No acreditado (organización en plan Free) | Decisión del propietario; puede implicar costo |

## Disposición de issues

Este cierre no cierra ni reabre issues. Quedan abiertos en GitHub #774, #776, #782, #787, #789 y #791 aunque su implementación esté integrada; #780 y #784 ya estaban cerrados. Su cierre es una decisión de Dirección, caso por caso, y no debe leerse como QA física.

Residual detectado fuera de F1 durante la revisión de #792: [#793](https://github.com/IS03/Ownlevel/issues/793), el mismo caso de 401 en dos lecturas de Entrenamiento. Se trata en su propio PR.

## Transición

El siguiente frente del orden aprobado es F2. Su preflight documental está en [f2-0-preflight-2026-12-16.md](f2-0-preflight-2026-12-16.md); ese documento no autoriza implementación ni builds.
