# OWNLEVEL Diario — build posterior a la QA del 25/12

Registro solicitado el 26/12; compilación e instalación realizadas el **28/12/2026, 00:13–00:19 (Córdoba)**. Fuente: `main` **`13f15bf65651cf023f62851c34bba179024824d2`**. Solo iPhone físico y variante Diario Release; Dev y simulador no se usaron.

## Preflight de `main`

- Checkout físico único y limpio; `git switch main` y `git pull --ff-only` sin cambios. `gh pr list --state open`: **ningún PR abierto**.
- Se revisaron **735 ramas remotas** distintas de `main`: 372 tienen sus commits en `main`; 352 corresponden a PR ya integrados, incluidos squash. Las 11 restantes son antecedentes sin PR integrado asociado: `claude/active-session-reorder-jump` (cambio presente en main), `codex/367-insights-stage-0-plan` (docs), `codex/367-protein-energy-prototype` (investigación cerrada), `codex/stabilization-integration` (toolchain anterior), `codex/windows-preserve-progress-text` y `codex/windows-preserve-qa-merge` (respaldos históricos de 2026), `codex/windows-preserve-records-http-qa` (prueba), `docs/reference-suite` (docs), `integration/367-insights-candidate` (docs/prueba), `spike/798-app-intents-dev` (spike Dev cerrado, reemplazado por #965) y `spike/f4-catalogo` (spike cerrado sin merge, superado por F4.1/F4.2). No se fusionó ni borró ninguna rama.
- En main están la extensión de Live Activity y el App Intent/acción del ícono de [#965](https://github.com/IS03/Ownlevel/pull/965), que sustituyó el spike Dev de #800. No hay una ruta de spike solo Dev en main. La extensión usa `expo-widgets`; su configuración declara `widgets: []`, por lo que no se atribuyen widgets independientes a esta build.

## Compilación, firma e instalación

| Operación | Resultado |
| --- | --- |
| `npm run ios:daily -- prepare` | OK; los Swift generados coincidían con main. No hizo falta regenerar `ios/`. |
| Primer `build` y `verify` | OK, pero Xcode reutilizó perfiles que vencían el 01/01/2027; no se instaló ese producto. |
| Renovación | Se movieron a `.local/` solo los dos perfiles locales de Diario y `.daily.live`. El segundo `build` y `verify` pasaron. No se revocaron certificados ni se cambiaron identidades. |
| Firma final | App: **04/01/2027 00:17:11 Córdoba** (03:17:11 UTC). Extensión `.daily.live`: **04/01/2027 00:17:14 Córdoba** (03:17:14 UTC). Ambas superaban seis días desde la verificación. |
| `install` | OK sobre la misma identidad de Diario; repitió verify, instaló y lanzó la app. No hubo desinstalación. |

El comando de instalación acredita instalación y lanzamiento, no aceptación funcional. La QA de pantallas, notificaciones, teclado, sesión y datos reales sigue abierta en [#805](https://github.com/IS03/Ownlevel/issues/805). Sin migraciones, cambios de servidor, despliegue ni escrituras deliberadas de datos para esta build.

## Nuevo para probar frente a la build del 25/12

1. [#967](https://github.com/IS03/Ownlevel/issues/967) / [#968](https://github.com/IS03/Ownlevel/pull/968): Nutrición consume una sola vez la apertura del menú desde Inicio o un enlace.
2. [#969](https://github.com/IS03/Ownlevel/issues/969) / [#970](https://github.com/IS03/Ownlevel/pull/970): mismo menú Agregar en Inicio y Nutrición, con Buscar arriba.
3. [#971](https://github.com/IS03/Ownlevel/issues/971) / [#972](https://github.com/IS03/Ownlevel/pull/972): Proteína del día desde el resumen superior.
4. [#973](https://github.com/IS03/Ownlevel/issues/973) / [#974](https://github.com/IS03/Ownlevel/pull/974): píldora de Suplementos para la fecha elegida.
5. [#975](https://github.com/IS03/Ownlevel/issues/975) / [#976](https://github.com/IS03/Ownlevel/pull/976): formulario corto de Suplementos con selectores nativos.
6. [#977](https://github.com/IS03/Ownlevel/issues/977) / [#978](https://github.com/IS03/Ownlevel/pull/978): recordatorios locales de tomas con hora.
7. [#979](https://github.com/IS03/Ownlevel/issues/979) / [#980](https://github.com/IS03/Ownlevel/pull/980): Registrar medidas con acordeón y Deshacer.

Las decisiones y límites quedaron documentados en [#982](https://github.com/IS03/Ownlevel/pull/982); la aceptación física sigue pendiente.
