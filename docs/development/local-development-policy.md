# OWNLEVEL — Política permanente de desarrollo local, almacenamiento y recuperación (Mac)

Vigente por decisión del Product Owner del 12/12/2026 una vez integrada en main. [AGENTS.md](../../AGENTS.md) obliga a todos los agentes (Codex, Claude Code, Claude Desktop, ChatGPT Work, subagentes y futuras herramientas) a aplicar esta política. No modifica arquitectura, producto, permisos ni los gates de merge/deploy. Las rutas y checkouts de checkpoints históricos no son instrucciones vigentes.

## 1. Una copia física y fuentes de verdad

- Directorio principal acordado: `~/Developer/OWNLEVEL` (una sola copia del repositorio IS03/Ownlevel, fuera de iCloud). No usar Escritorio, Documentos, Descargas, iCloud Drive, carpetas de renovación de firma, ni directorios de agente para duplicar fuentes, dependencias, builds o artefactos. No usar enlaces simbólicos que redirijan la raíz o sus artefactos a estas ubicaciones.
- Antes de cada tarea en Mac, verificar desde el checkout: `git rev-parse --show-toplevel`, `git remote get-url origin`, `git status -sb`, `git worktree list --porcelain`, `git branch -vv`, `pwd -P`. Confirmar identidad de repo, ruta física bajo el Developer físico del usuario (no solo prefijo textual), rama autorizada y cambios locales/no publicados. Si no coincide, parar sin mover/borrar nada. Los scripts resuelven rutas desde su archivo o raíz Git; nunca incluir un nombre de usuario o ruta absoluta personal versionada.
- GitHub conserva código, migraciones, lockfiles, parches, configuración no sensible, instrucciones y PRs. Main es lo integrado; una rama publicada no equivale a main, ni main equivale a datos de producción o binario instalado. No asumir que un push conserva cambios no incluidos, archivos ignorados, credenciales, datos locales/privados ni sesión del iPhone. Recuperar estos por medios seguros, no por clones paralelos. Antes de descartar una copia antigua verificar trabajo no publicado y datos no reconstruibles. No usar clones como respaldo.
- Agentes remotos sin acceso al checkout Mac: usar conectores GitHub/lectura remota; no fingir preflight/QA local. Si una plataforma exige un checkout remoto efímero para ejecutar código, informar alcance y retención, obtener autorización antes de crearlo y no descargar una copia adicional a la Mac. No exponer secretos ni datos reales al entorno remoto.

### Inicio obligatorio de cada conversación o sesión de agente

Recuperar continuidad desde el mismo repositorio GitHub IS03/Ownlevel, sin reiniciar el proyecto ni reabrir decisiones aprobadas. Antes de modificar: comprobar acceso, identidad y estado físico del checkout; consultar GitHub (main/HEAD vigente, PR abiertos y merges recientes, issues abiertos y cerrados relevantes, ramas/commits y decisiones). Si hay acceso local, `git fetch origin` actualiza referencias sin cambiar la rama ni el árbol de trabajo; inspeccionar `git log -1 origin/main`, `git status -sb` y divergencia de la rama, sin pull/switch automático. No asumir que el clon está limpio por el solo hecho de ser nuevo. Si no hay conectividad, acceso a GitHub o Mac, indicar qué quedó sin verificar y no iniciar modificaciones que dependan de ese dato.

Leer AGENTS.md y CLAUDE.md, README, índice docs/README.md, roadmap vigente y pendientes (incluidos PRs documentales si todavía no se integraron), manual operativo y prompts de coordinación; consultar las especificaciones, arquitectura, identidad/diseño, guías técnicas, pruebas, versiones y decisiones que correspondan a la tarea. En un traspaso general recuperar también el contexto de las implementaciones recientes. No repetir auditorías completas por cada corrección pequeña: usar el contexto verificado y releer solo lo cambiado o directamente relevante. Separar decisión aprobada, propuesta, código integrado, despliegue y QA física. Un PR de roadmap no es autorización de ejecución. Si la política todavía está en PR, respetar también AGENTS vigente de main y resolver diferencias sin perder reglas.

### Codex y otras herramientas: asociación persistente

La ubicación autorizada para este proyecto es exactamente `~/Developer/OWNLEVEL`; no trabajar sobre Margen ni Argentina-universo-sur ni cambiar su configuración. Preferir modo Local, abrir/asociar el proyecto existente a esa carpeta (no clonar ni crear un worktree). En la app de escritorio actual, menú del proyecto → Edit project → Add folder (seleccionar el directorio existente) → Make primary en esa carpeta; retirar del proyecto la referencia a la ruta antigua si la interfaz lo permite, sin borrar archivos ni conversaciones. Para nuevos chats Codex: Work in → This computer y Local (no Worktree ni Cloud). Si un chat antiguo sigue ligado a un worktree, revisar cambios y ruta antes de usar Hand off → Local; no restaurar un worktree borrado automáticamente. Si la versión de la app no ofrece estos controles, abrir la carpeta existente y mantener las conversaciones anteriores; no borrar/recrear el proyecto como atajo. Referencias oficiales: [Projects and chats](https://learn.chatgpt.com/docs/projects), [Codex environments](https://learn.chatgpt.com/docs/environments/modes) y [Worktrees](https://learn.chatgpt.com/docs/environments/git-worktrees). No borrar proyectos/chats ni editar bases internas de la app como atajo. Si se usa CLI, iniciar desde `cd "$HOME/Developer/OWNLEVEL"` y ejecutar `codex` con la instalación existente. Verificar `pwd -P` y Git antes de escribir. No afirmar que se cambió la asociación de la app desde un agente remoto. En Claude Desktop/Cowork, conservar el proyecto existente y revisar su contexto/carpeta local en la interfaz; seleccionar la carpeta autorizada cuando la versión lo permita. Si no se puede cambiar una asociación sin perder historial, conservar el proyecto/chats y abrir una sesión local apuntando al checkout existente, sin duplicarlo; no editar almacenamiento interno de aplicaciones. En Claude Code, iniciar desde la raíz y usar CLAUDE.md. En ChatGPT Work, usar carpeta local cuando esté disponible o conectores remotos; no crear una copia física extra. Referencia Claude: https://support.claude.com/en/articles/14116274-organize-your-tasks-with-projects-in-claude-cowork.

AGENTS.md y esta guía son las instrucciones persistentes versionadas para Codex; CLAUDE.md importa AGENTS.md. Si existe un campo de instrucciones por proyecto, agregar solo una referencia a AGENTS.md y esta guía, sin duplicar el texto ni modificar instrucciones globales. No crear .codex/config.toml solo para repetir instrucciones Markdown. Las nuevas sesiones y todos los subagentes deben aplicar el protocolo de inicio y cierre. Una herramienta que no puede utilizar el checkout existente debe informar la limitación antes de crear otro entorno.

## 2. Ramas, coordinación y exclusión

El agente principal conserva la organización de agentes/modelos aprobada del proyecto y responde por arquitectura, contratos de producto, seguridad, planificación, integración y revisión final. Puede delegar investigación, revisión o tareas independientes delimitadas a modelos más eficientes cuando convenga, sin cambiar decisiones aprobadas, duplicar contexto ni repetir auditorías. El agente principal utiliza la copia existente; una rama Git no requiere una nueva copia física. Un solo frente de implementación, salvo decisión expresa de Dirección/PO. Subagentes preferentemente de lectura (investigación, auditoría, pruebas/revisión delimitadas). Si escriben, asignar archivos disjuntos, contratos y responsable integrador; no cambiar ramas, instalar dependencias, compilar ni hacer staging concurrente sin coordinación. Compartir instalaciones y evitar duplicar caches y servidores. Serializar operaciones nativas, cambios de lockfiles y pruebas que compitan por recursos; una QA/build no debe cambiar el checkout bajo otra tarea.

No crear automáticamente clones ni worktrees. Un worktree excepcional requiere aprobación explícita previa con motivo, ruta propuesta **dentro del Developer físico**, espacio estimado, duración operativa, responsable y procedimiento de retirada. No crear worktrees anidados en la raíz. Antes de retirar uno, comprobar que no está en uso, revisar status, archivos ignorados útiles y commits no publicados; conservar todo lo necesario, y usar `git worktree remove` sin force solo tras autorización y verificación. No borrar ramas con cambios/commits útiles o de otro agente. No usar auto-stash, reset destructivo ni force push.

## 3. Artefactos y configuración de herramientas

Mantener temporales de tarea, capturas QA, reportes y logs en `.local/<tarea>/` (ignorado, sin secretos ni evidencia privada publicada), o rutas generadas ya existentes. Crear únicamente lo necesario. No mover caches globales a ciegas ni forzar a la herramienta a escribir en lugares que no soporta.

| Herramienta | Ubicación y política |
| --- | --- |
| npm/Node | Raíz `node_modules/`, y `apps/mobile/node_modules/`: son dos árboles de dependencias legítimos, no workspaces; conservar y reutilizar mientras lockfiles y entorno coincidan. Cache global de npm según `npm config get cache`, reutilizar; no limpiar por rutina. No instalar dependencias nuevas solo para mantenimiento. |
| Expo | `apps/mobile/.expo/`, `apps/mobile/ios/`, `apps/mobile/android/` generados e ignorados. No confundir con Capacitor legado `ios/` y `mobile/` versionados. No borrar ni regenerar nativo por renovación. Metro: reutilizar proceso de la variante correcta; detener solo procesos propios cuando ya no se necesiten. |
| Xcode / Diario | `apps/mobile/.expo/ios-daily/native` es workspace generado, no clon; usa el proyecto Expo y Pods existentes. `device` y `simulator` dentro de `.expo/ios-daily/` separan DerivedData por destino, no por rama. `ios:daily` ya pasa `-derivedDataPath`; no duplicarlo con un checkout para firmar. Conservar producto válido más reciente y reutilizar build incremental. |
| Xcode Dev / CocoaPods | `apps/mobile/ios/Pods` pertenece al proyecto generado; lock canónico en `apps/mobile/native-lock/Podfile.lock`. DerivedData por defecto puede estar en `~/Library/Developer/Xcode/DerivedData`. En Xcode Settings > Locations revisar Derived Data; si una compilación propia admite ruta relativa/controlada, usar una ubicación estable bajo `.local/` o la ruta existente. No cambiar ajustes globales que afecten a otros proyectos; cualquier excepción requiere autorización específica. No borrar Pods/DerivedData mientras estén en uso; si se identifica una build obsoleta, revisar antes de eliminar solo ese directorio. CocoaPods y compiladores conservan caches compartidas necesarias. |
| Docker/Supabase local | Docker Desktop conserva imágenes, capas, contenedores y volúmenes en su almacenamiento administrado. Un único stack de pruebas del repo, solo cuando haga falta. No mover su disco, usar prune/reset ni borrar volúmenes sin autorización; revisar primero `docker system df`, `docker ps -a`, `docker volume ls`. Detener solo stack propio cuando ya no se use, sin opciones de borrado. |
| Next/Vercel | `.next/`, `coverage/`, `out/`, `.vercel/` ya ignorados; reutilizar caches útiles. Vercel remoto genera artefactos fuera de la Mac: no descargar builds ni logs completos si no hacen falta. |

Excepciones necesarias: macOS, Xcode/SDKs y simuladores (Library/CoreSimulator), perfiles de provisioning (ubicaciones administradas por Xcode), Keychain/certificados, caches de npm/Pods/Metro, directorios de temporales del sistema y almacenamiento interno obligatorio de agentes/aplicaciones. No modificar ni eliminar globalmente. Inspeccionar por herramienta (Xcode Settings/Platforms, Simulator, Docker Desktop, npm); retirar solo una versión/runtime/cache identificado como prescindible tras comprobar dependencias y pedir aprobación si afecta datos/otros proyectos. Los logs de herramienta inevitables pueden quedar donde esta los administra; documentar la excepción. Si una herramienta insiste en copiar el repo, usar modo de carpeta local/in-place o no usarla hasta que se autorice una alternativa.

## 4. Reinstalación reproducible desde GitHub (Mac)

Si el repositorio ya fue clonado nuevamente, no repetir clonación: comenzar por el preflight, instalar únicamente dependencias faltantes y recuperar configuración no versionada sin sobrescribir valores existentes. No desinstalar Diario, Dev ni Capacitor del iPhone, no tocar Keychain, datos del teléfono, App Groups, credenciales ni producción. Eliminar un checkout no borra la BD remota, pero sí pudo eliminar archivos ignorados o cambios no publicados. Si falta una credencial/dato, recuperar por su fuente segura; no inventarlo.

### A. Clonar y verificar una sola vez

Solo para reinstalaciones futuras cuando no exista el checkout. En Terminal, autenticado a GitHub con SSH o HTTPS mediante el método de credenciales habitual (nunca token dentro de la URL). Si existe el directorio, no clonar encima: inspeccionarlo primero. Confirmar en Finder/Terminal que Developer no es sincronizado ni un symlink a iCloud.

```sh
mkdir -p "$HOME/Developer"
cd "$HOME/Developer"
pwd -P
git clone https://github.com/IS03/Ownlevel.git OWNLEVEL
cd OWNLEVEL
git remote get-url origin
git status -sb
git rev-parse HEAD
git worktree list --porcelain
```

Usar main actualizado o el commit/branch autorizado para esa tarea. No usar un clon independiente para renovación. Antes de reinstalar dependencias en una copia existente, comprobar lockfiles y si ya funcionan.

### B. Toolchain y dependencias

Instalar Xcode y su SDK/runtime compatible con el iPhone y con el baseline versionado; abrirlo una vez, completar los componentes/licencia y comprobar selección activa. Mantener un solo runtime de simulador necesario si es posible. Usar el gestor de Node existente y CocoaPods; no agregar gestores duplicados. La fuente vigente de versiones es `apps/mobile/native-lock/toolchain.json`. En main revisado el 12/12/2026: Node v22.19.0, npm 10.9.3, Xcode 27.0, CocoaPods 1.17.0. El script de reconstrucción exige coincidencia exacta, no solo compatibilidad mayor. Si la Mac utiliza otra versión (p.ej. Xcode más nuevo necesario para el iPhone), **detenerse y coordinar actualización revisada del baseline/lock**; no editar el JSON para engañar al guard, no saltarse el script ni descargar otro Xcode sin evaluar espacio/compatibilidad. No se presupone que la combinación actual ya está validada en esta Mac. Caso comunicado en la reorganización 12/12/2026: Xcode 27.2 y proyecto nativo ausente frente al baseline 27.0. Es un bloqueo determinista del guard, no evidencia de incompatibilidad de Expo. Resolver mediante PR de infraestructura nativa revisado, validando con Xcode 27.2 la generación, parches, Podfile.lock, targets, entitlements, App Groups, build sin instalar y pruebas pertinentes. No cambiar el baseline ni lock a ciegas, ni forzar el guard. No se ha validado ese procedimiento en la Mac.

```sh
node --version
npm --version
xcode-select -p
xcodebuild -version
xcodebuild -checkFirstLaunchStatus
pod --version
xcrun simctl list devices available
```

Desde la raíz, cuando corresponda instalar ambos entornos:
```sh
npm ci
npm --prefix apps/mobile ci
```
Los dos lockfiles son independientes. Mobile aplica parches en postinstall. No sustituir por npm install, actualizar versiones o instalar globalmente por defecto. Si solo se trabaja en Mobile, no repetir la instalación Web salvo necesidad del flujo.

### C. Variables y servicios

```sh
# No sobrescribir si ya existen
test -e .env.local || cp .env.example .env.local
test -e apps/mobile/.env.local || cp apps/mobile/.env.example apps/mobile/.env.local
git check-ignore .env.local apps/mobile/.env.local .local/probe
```

Rellenar los archivos con un editor local, recuperando URL y claves públicas desde Supabase Dashboard > API del proyecto correcto y configuración no pública desde el gestor de secretos autorizado/Vercel (solo si el trabajo realmente requiere backend). No copiar ni publicar los valores en issues, chats, capturas, logs, commits o cliente. El entorno Web usa `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_OWNLEVEL_API_BASE_URL` y, para operaciones privadas autorizadas de servidor, `SUPABASE_SECRET_KEY` (fallback legacy documentado en template); nunca exponerla. Mobile usa solo `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (prefijo publishable real), `EXPO_PUBLIC_OWNLEVEL_API_URL=https://www.ownlevel.fit` y `EXPO_PUBLIC_APP_ENV=development`. No fijar `EXPO_PUBLIC_IOS_VARIANT=daily` en el entorno habitual. Diario requiere HTTPS y el script establece la variante/producción en su proceso.

**Recuperación de un archivo de entorno antiguo:** no hacer `source`, imprimir, adjuntar al chat ni copiarlo íntegro. Revisar en local únicamente los cuatro nombres Mobile autorizados; usar un parser dotenv/Node compatible (sin evaluar comandos), validar que URL de Supabase y API sean los orígenes HTTPS del proyecto OWNLEVEL vigentes, comparar la publishable key exacta con una clave activa del Dashboard del proyecto correcto (sin mostrarla ni usar una secret/anon JWT) y confirmar `EXPO_PUBLIC_APP_ENV=development` para Dev. No confundir fecha de archivo con validez, ni inferir que una respuesta HTTP demuestra pertenencia de clave o restauración de sesión. Solo tras comprobar los cuatro valores, escribir los campos autorizados en `apps/mobile/.env.local` ignorado, sin sobrescribir otro entorno ni transferir credenciales de Margen. Validar con la política pública de Mobile y comprobar conectividad por operaciones de solo lectura sin exponer claves. Si el valor no coincide, recuperar el vigente del Dashboard. Mantener el original protegido hasta comprobar recuperación y obtener autorización para retirarlo; no versionar rutas personales del respaldo, contenido ni credenciales. No mostrar salidas de comandos que incluyan configuración embebida.

Servicios reales existentes: Vercel gymapp/ownlevel.fit y Supabase gym; comprobar proyecto, sesión y callbacks existentes sin modificar producción. La app Expo habla con Mobile API v1 y Supabase Auth; no consulta directamente tablas de producto. No se necesita Docker ni Supabase local para renovar Diario con backend real. No hacer `supabase link`, `db push`, reset o cambios de Auth como parte de la reinstalación. Si falta un redirect exacto, reportarlo y solicitar autorización específica.

Mantener un único entorno habitual de Supabase local para OWNLEVEL, reutilizable entre tareas y separado de Margen y otros proyectos: project_id, puertos, contenedores, volúmenes, configuración, credenciales y datos exclusivos; se permite compartir el runtime Docker y caches de descarga no sensibles, no árboles de dependencias ni bases de datos. Arrancar cuando haga falta y detener al cierre los servicios propios que ya no se usan, conservando volúmenes. No usar producción como base de pruebas. El stack versionado actual es de pruebas OAuth/MCP: no asumir que constituye un entorno general de desarrollo/fixtures con paridad completa. Antes de adoptarlo para otros flujos, validar compatibilidad de API, Auth, migraciones y datos sintéticos en una tarea de infraestructura separada; no crear un segundo stack por defecto. Si falta Supabase CLI global, comprobar primero si existe una versión aprobada local/documentada; el repo actual no declara Supabase CLI en sus package.json. Elegir y fijar una versión revisada antes de usarla, preferentemente ejecutada con npm exec --package=supabase@VERSION -- supabase ... (o npx supabase@VERSION ...); no instalar global con npm ni introducir un lockfile pnpm por disponibilidad de pnpm. Revisar --help y versión de CLI antes de start/stop. Node 22 cumple el requisito de Node >=20 para npm/npx. No ejecutar supabase init sobre supabase/config.toml existente. Referencia: https://supabase.com/docs/guides/local-development/cli/getting-started. Para pruebas aisladas que requieran BD local, usar Docker y la versión de CLI aprobada. Revisar `supabase/config.toml`: stack `ownlevel-oauth-mcp`, API 55421, Postgres 55422, migraciones CLI y seed desactivados. Solo tras comprobar que no existe un stack ajeno y se trata del entorno de pruebas:
```sh
supabase start
# Solo primera inicialización de stack vacío de pruebas autorizado:
node scripts/testing/oauth-db-bootstrap.mjs
```
El script aplica migraciones en el contenedor local específico y rechaza esquema ya inicializado. Para CLI no global, sustituir el comando supabase por el runner fijado antes descrito. El bootstrap no es transaccional global ni registra por sí mismo historial CLI; no usarlo para reconstruir bases existentes o aplicar migraciones incrementalmente sin revisar. No repetir sobre una base con datos, no cargar datos personales, no vincular a producción. Si falla a mitad, preservar e investigar, no resetear.

Web cuando sea necesario: `npm run dev` (localhost:3000), `npm test`, `npm run lint` y `npm run build` según alcance. Mobile: `npm --prefix apps/mobile run config:check`, typecheck/lint/tests pertinentes; validate completo cuando corresponda. Las pruebas no sustituyen QA física.

### D. Reconstruir iOS generado una sola vez

Con variables públicas correctas, dependencias Mobile instaladas, baseline exacto y `apps/mobile/ios` ausente:
```sh
cd apps/mobile
npm run ios:prepare-locked
```
Si `ios/` existe, inspeccionar versión, Pods/Manifest.lock, Podfile.lock y cambios locales; no ejecutar preparación encima. El script genera iOS y aplica Pods con lock versionado sin borrados. Ver [ios-reproducibility.md](../mobile/ios-reproducibility.md). Si falla, detenerse, preservar la evidencia local y revisar toolchain/lock; no usar prebuild --clean. No abrir el proyecto Capacitor raíz. Development y Diario son variantes legítimas, no dos repositorios.

### E. Firmar e instalar OWNLEVEL Diario sobre la app existente

Confirmar Xcode > Settings > Accounts, mismo Apple Account y Personal Team ya utilizado, certificados válidos (no revocar ni regenerar por rutina). Conectar iPhone por USB, desbloquear, confiar, activar Developer Mode si es necesario. En Terminal desde `apps/mobile`:

```sh
xcrun devicectl list devices
# Reemplazar los valores por Team y UDID comprobados (no publicarlos):
npm run ios:daily -- prepare --team TEAMID
open .expo/ios-daily/native/OWNLEVELDaily.xcworkspace
npm run ios:daily -- build --device UDID --team TEAMID
npm run ios:daily -- verify --device UDID
# Solo con verify correcto y autorización de instalación:
npm run ios:daily -- install --device UDID
```

Usar Xcode para confirmar firma automática y destino; usar script para compilar, no Run como sustituto. Mantener `fit.ownlevel.app.daily`, extensión `fit.ownlevel.app.daily.live`, App Group `group.fit.ownlevel.app.daily`, callback `ownlevel-daily://auth/callback` y servicio Keychain `fit.ownlevel.app.daily.auth`; Dev conserva sus propios identificadores. Verificar app y extensión embebida, team, perfiles vigentes y entitlements antes de instalar. Si la extensión no está presente o firma no coincide, no instalar. `verify` actual valida identidad/entitlements principales y, si existe, identidad/grupo de extensión; revisar presencia/firma/perfil de la extensión también en Xcode/producto, no asumir que el script cubre todo. Conservar mismo equipo/identidad y actualizar in-place; no se garantiza recuperación de datos si cambia el team o se desinstala. Si hay riesgo de borrado/estado local pendiente, detenerse.

Distinguir recuperar el entorno (sin instalar), renovar firma del binario instalado y actualizar versión del producto. Renovar desde main puede incorporar cambios de código respecto al SHA instalado: comprobar ese SHA primero, conservar el producto firmado/verificado si existe o coordinar una compilación del commit exacto autorizado en el mismo checkout, sin modificar identidad. Si no se puede identificar/reconstruir ese SHA, informar y solicitar decisión explícita antes de instalar. Diario es Release con JS embebido, no usa Metro. Renovación posterior: mismo repo, mismos Pods/toolchain, ejecutar build/verify/install, confirmar expiración impresa; no clonar ni regenerar iOS para renovar. Ver [ios-daily-release.md](../mobile/ios-daily-release.md) para detalle de firma/recuperación y [native-auth.md](../mobile/native-auth.md) para auth. Los resultados históricos de la guía no certifican el binario actual.

### F. Comprobar funcionamiento y persistencia

Registrar SHA exacto antes de build, variante, resultado de verify, fecha de expiración (app y extensión cuando aplique) y evidencia de instalación, sin publicar identificadores privados. Abrir en iPhone sin Metro con Internet: comprobar login Google y retorno a Diario, cierre/reapertura y restauración, lectura de registros reales esperados en Inicio/Entrenar/Nutrición/Progreso y coherencia con Web. Probar pérdida y recuperación de red sin falso vacío ni cierre de sesión; comprobar próxima escritura real deliberada del usuario, no crear registros ficticios en producción. Si algo falla, preservar app/datos y reportar. No equiparar build, firma, instalación, login ni QA física.

## 5. Cierre obligatorio de cada tarea y auditoría segura

Antes de declarar entrega, detener los servidores, procesos Metro/Next y contenedores temporales iniciados por la propia tarea si ya no son necesarios; no detener servicios compartidos o usados por otro agente ni eliminar sus datos/volúmenes. Registrar qué se detuvo o conservó y por qué. Verificar estado y diffs, preservar cambios de todos los agentes y comprobar SHA/PR publicado si hubo autorización. Eliminar únicamente temporales propios, prescindibles e identificados después de revisar su contenido; no borrar capturas/reportes que deban conservarse. Inventariar ramas/worktrees/builds obsoletos y solicitar aprobación cuando corresponda. Conservar dependencias, caches útiles y última build válida. Reportar residuos, rutas externas inevitables, trabajo no publicado y confirmar si se crearon copias externas (o que no se crearon). Si falta acceso a Mac, declararlo explícitamente. No usar git clean -fdx, reset --hard, rm -rf genérico, docker prune/reset, borrar entornos, credenciales, bases, simuladores, volúmenes o perfiles. No borrar fuera del scope de tarea.

Auditoría manual de solo lectura desde la raíz:
```sh
git status -sb
git worktree list --porcelain
git branch -vv
git log --branches --not --remotes --oneline
git status --ignored --short
git clean -ndX    # SOLO vista previa; incluye cosas que NO se deben borrar
du -sh .git node_modules apps/mobile/node_modules apps/mobile/ios apps/mobile/.expo .next .local 2>/dev/null
npm config get cache
```
Verificar la ruta física con `pwd -P` y `git rev-parse --show-toplevel`, y que no esté en CloudStorage/Mobile Documents ni enlazada a iCloud. El resultado de git clean no es una lista de eliminación: incluye secretos, bases y dependencias. Seleccionar una ruta propia específica, comprobar que no esté en uso ni contenga datos únicos, mostrar vista previa (nombre, tamaño, motivo), y eliminar solo tras la revisión requerida; no automatizar borrados globales. Si el mantenimiento manual resulta repetitivo, proponer un script de auditoría read-only que use estas mismas herramientas y una allowlist explícita para temporales propios, con pruebas antes de habilitar cualquier borrado. No incorporar nuevas dependencias ni un limpiador destructivo en esta política.

Formato de entrega obligatorio: repo/rama/SHA, servidores y contenedores propios detenidos/conservados, status y cambios preservados, publicación autorizada sí/no, temporales retirados, artefactos/caches conservados, worktrees/ramas obsoletos detectados, residuos pendientes y motivo, copias externas sí/no/no verificable, pruebas realizadas y límites.

### Auditoría de worktrees huérfanos y respaldos de agentes (solo OWNLEVEL)

No borrar carpetas completas de `~/.codex/worktrees`, `~/.codex/backups` ni otros directorios de agentes. Una carpeta puede apuntar a un gitdir de un clon eliminado: que falle git status no prueba que sea prescindible. Inspección en Mac, sin modificaciones: inventariar metadatos .git y nombres/rutas de candidatos; identificar OWNLEVEL por remote IS03/Ownlevel o evidencia verificable del gitdir/proyecto. No recorrer contenidos de repos ajenos. Para cada candidato identificado, consultar `git -C "$ruta" status -sb`, `git -C "$ruta" worktree list --porcelain`, `git -C "$ruta" branch -vv`, `git -C "$ruta" log -1 --oneline`, `git -C "$ruta" log --branches --not --remotes --oneline`, `git -C "$ruta" status --ignored --short` y `du -sh "$ruta"`; comparar HEAD y referencias con origin actualizado, incluidos HEAD detached, commits no publicados y diferencias de archivos tracked/untracked/ignored. No considerar una rama publicada prueba de igualdad del árbol de trabajo. Para respaldos sin Git o punteros rotos, revisar procedencia y diferencias localmente sin ejecutar scripts, abrir datos sensibles en chat ni mostrar archivos de entorno; preservar cualquier archivo exclusivo o historial recuperable. No asumir que los artefactos ignorados son regenerables: pueden incluir credenciales, datos, binarios útiles o configuración nativa.

Entregar tabla por candidato: ruta (relativa a HOME si se reporta), tamaño, identidad comprobada/no comprobada, SHA/ref, estado de trabajo y cambios no publicados, existencia de configuraciones/datos únicos (solo presencia, no contenido), acción propuesta (conservar/recuperar/retirar tras aprobación). Si no se puede demostrar pertenencia o ausencia de trabajo/datos únicos, conservar. El propietario autoriza la retirada de cada candidato; no ejecutar prune/force/remove ni borrar metadatos ajenos como parte de auditoría. Cuando se autorice y corresponda, usar el mecanismo de Git/Codex compatible y la eliminación selectiva segura; nunca borrar un worktree activo. Si no hay acceso físico, entregar procedimiento a agente Local y declarar pendiente la verificación.

## 6. Alcance y mantenimiento

Cambios en scripts, baseline, permisos o configuración global requieren su propia revisión y autorización. Esta guía complementa [AGENTS.md](../../AGENTS.md), [manual operativo](../coordination/ROADMAP-OPERATIVO.md) y las guías nativas existentes. No repetir la política en prompts: referenciarla y conservar los checkpoints históricos como antecedentes. Revalidar versiones y comandos contra los archivos vigentes en el commit autorizado antes de cada reinstalación. Al adoptar otra herramienta, aplicar las mismas reglas y documentar sus excepciones.
