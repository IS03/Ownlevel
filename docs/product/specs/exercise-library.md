# OWNLEVEL — F4 · Biblioteca de ejercicios 2.0

## Decisiones vigentes del Product Owner — 14/12/2026

**Alcance vigente 14/12/2026:** solo evolución iOS; Web existente sin cambios de interfaz o funcionalidades, con compatibilidad de contratos y regresiones aplicables. Apple Watch fuera. QA física diferida, no acreditada ni bloqueo general de avance; capacidades nativas no demostradas siguen condicionadas. La aprobación es de planificación/producto, no de código, migraciones, builds, instalación, producción, permisos, pilotos o contratación. Las decisiones anteriores no modificadas conservan vigencia. Esta nota prevalece sobre referencias históricas contradictorias a adopción/paridad Web o decisiones aún pendientes.

- **B1:** Mantener repositorio público sin publicar activos restringidos. Verificar derechos y mecanismo reproducible autorizado; no cambiar visibilidad ni asumir que un repositorio privado resuelve licencia.
- **B2:** RepDB gratuito como fuente preferente, condicionado a licencia vigente, procedencia, calidad, atribución y muestra revisada. No descargar/importar activos por esta decisión.
- **B3:** Preferir empaquetar imágenes si licencia, tamaño y rendimiento lo permiten; si no, conservar alternativa híbrida previamente aprobada solo si cumple derechos y gates, o elevar limitación. Sin publicación de dataset restringido.
- **B4:** Anatomía SVG propia, original, interactiva y accesible, taxonomía verificada; sin copiar trazados de terceros no autorizados.

Equivalencia con las decisiones históricas de §13: B1=D1 (repo público sin activos restringidos), B2=D2 (RepDB Free condicional), B3=D3 (A preferida bajo gate; sustituye preferencia híbrida solo si viable), B4=D4 (SVG original). F4.0 debe verificar licencia exacta, derechos de distribución, procedencia, manifiesto, muestra, tamaño real y rendimiento; no se aprueba proveedor incondicional ni importación de 150 ejercicios. F4.6 valida iOS y compatibilidad de Web existente, sin nueva adopción Web.

Registro íntegro: [20 decisiones confirmadas](../decisions-2026-12-14.md). Los bloques de investigación anteriores son antecedentes; los gates técnicos siguen pendientes.

**Revisión 1 · 2026-12-03 · Especificación de producto aprobada.** Pendiente de autorización de ejecución y preflight F4.0. No implica fuente aprobada, licencia verificada para distribución, importación ni rendimiento medido. [Roadmap](../../../ROADMAP.md) · [AGENTS.md](../../../AGENTS.md) · [Biblioteca M9 y QA](../../mobile/m9-exercise-library-qa.md) · [Identidad](../../brand/ownlevel-marca/IDENTIDAD.md).

## Decisiones vigentes del 17/12/2026 (F4.0)

Registro completo en la [auditoría F4.0, «Decisiones del 17/12/2026»](../f4-0-audit-2026-12-17.md). Prevalecen sobre lo que se oponga más abajo, sin reescribirlo:

- **Fuente y repo (D1, D2):** ningún contenido de RepDB en el repo público; datos e imágenes empaquetados en la build iOS desde una copia local fuera de git, con script y manifiesto de IDs y hashes. Reemplaza «recursos visuales bajo demanda con caché» de §1 y §9 para F4.1. Fallback: catálogo textual propio.
- **Contenido de F4.1 (D3, D4):** nombre, alias, músculos e imágenes; sin técnica (§6, vista Técnica «no disponible») hasta un voseo revisado. Sin etiquetas de «seguridad» ni MET.
- **Imágenes (D5, D6):** recuadro con su fondo, igual en claro y oscuro; sin imagen en las filas de la lista; original en la ficha.
- **Atribución (D7):** créditos en Ajustes y una línea al pie de Explorar, «Exercise data by RepDB (repdb.co)».
- **Sustitución (D8):** en F4 solo «agregar destino». El reemplazo de la tabla de §8 queda bloqueado hasta un EXPAND (serie no realizada) diseñado en F4.5.
- **Spike (D9):** autorizado en simulador sin medición acreditada; la medición Release de §10–§11 espera el iPhone. Excepción al orden R1 aprobada por el PO.

### Decisiones de Dirección del 17/12/2026 tras el spike ([#821](https://github.com/IS03/Ownlevel/pull/821))

- **D5 pasa a (b):** en oscuro se recolorea el fondo celeste de las ilustraciones a un tono oscuro neutro de la paleta (término 4 de la licencia); en claro queda el original. El recolor lo hace el script de empaquetado sobre la copia local, nunca en el repo.
- **Mapa muscular:** más contraste en oscuro, con principales y secundarios en tonos claramente distintos, también para daltonismo, sin cambiar el dibujo.
- **Fila tras vincular o agregar:** siempre el nombre completo con implemento («Press de banca con barra»), nunca el nombre corto.
- **Texto interno** (códigos como `add_existing`, UUID): prohibido en cualquier pantalla de producto.
- **Búsqueda (§4.2):** los músculos secundarios cuentan, pero rankean debajo de nombre, alias y músculo principal.
- **Fuentes duplicadas:** una sola referencia por ejercicio. Por ahora la única fuente es RepDB; la deduplicación es parte del script de importación.
- **Vínculo propio ↔ catálogo (§5):** se persiste en backend y se diseña en F4.1 ([contrato](f4-1-catalog-contract.md)). La migración se aplica solo con autorización aparte del PO.

### Resultado del spike ([#821](https://github.com/IS03/Ownlevel/pull/821), cerrado el 19/12/2026 sin mergear)

El spike cumplió su función: su modelo de identidad pasó a F4.1 ([contrato](f4-1-catalog-contract.md), #825), su script de copia local a la importación (#826) y sus hallazgos a las decisiones de arriba. Se cerró para no dejar el PR abierto; la rama `spike/f4-catalogo` y su historia (incluido `61f4f361`, por decisión del PO) quedan accesibles. Las capturas siguen fuera del repo (`OWNLEVEL-local/spike-f4/`). Mediciones orientativas en simulador Debug, **no acreditadas** para §10:

- **Búsqueda por pulsación**, P95: 0,30 ms con 150 entradas y 1,34 ms con 708, frente a 2,18 y 12,36 ms del modelo de la biblioteca actual (índice precalculado: 7,2 y 31,5 ms una vez por catálogo).
- **Apertura** (tocar hasta la primera fila): Explorar 91,4 ms en frío y 79,3 ms en caliente con 150, frente a 73,4/73,7 ms de la línea de base.
- **Tamaño**: 19 imágenes de 512 × 512, 337.474 bytes; proyección ≈ 4,6 MB para 150 (inferida; la importación real midió 9,83 MB con claro y oscuro).

La medición acreditada sigue siendo la Release en el iPhone (gate de F4.3).

## Decisiones vigentes del 18/12/2026

El PO aceptó las recomendaciones de Dirección («hagamos lo que vos recomendás»):

- **Ficha (F4.3):** una sola, sin selector. La división General · Técnica llega con F4.4.
- **Ejercicio propio vinculado:** su ficha muestra adentro el material del catálogo.
- **Técnica propia:** en voseo, como piloto de 20 ejercicios revisados por el PO. Más adelante; no entra en F4.2b.
- **Favoritos:** se hacen ahora, como F4.2b, con el contrato A: una tabla propia con dos espacios separados, personal y catálogo ([contrato](f4-2b-favorites-contract.md)). La migración está aplicada en producción desde el 22/12/2026, con autorización del PO.
- **Selectores compactos:** menú nativo, carrusel de una línea o segmentado; nunca listas largas ni hojas con scroll para elegir ([regla](../research/design-2.0.md)). Los filtros de Explorar pasan a un menú por faceta.

## 1. Propósito, decisiones y alcance

Enriquecer Entrenar con una biblioteca que permita descubrir ejercicios, aprender su ejecución y consultar rendimiento personal. Conservar la rapidez de la biblioteca habitual, identidad de ejercicios personales, rutinas, series, cargas, unidades, registros y récords. No sustituir Entrenar ni desarrollar un motor de estadísticas paralelo.

| Tema | Decisión aprobada |
| --- | --- |
| Organización | Mis ejercicios + Explorar, con Mis ejercicios como acceso habitual. |
| Catálogo | Curado, aproximadamente 150 ejercicios frecuentes; ampliar después de validar. |
| Fuente | Auditar RepDB primero; elegir únicamente después de verificar licencia, procedencia y calidad. |
| Recursos visuales | Híbridos: ilustraciones y animaciones según disponibilidad, licencia y rendimiento. |
| Anatomía | Mapa interactivo anterior/posterior y filtros tradicionales. |
| Ficha | General, Rendimiento y Técnica mediante selector. |
| Funciones | Técnica, músculos principales/secundarios, alternativas, historial/gráficos, récords, notas personales y favoritos. |
| Ejercicios personales | Crear desde catálogo y vincular existentes sin sustituir sus identidades. |
| Coincidencias | Sugerencias deterministas, confirmación manual y desvinculación reversible. Sin vinculación masiva automática. |
| Entrenamiento activo | Consulta contextual de ficha, historial/notas y sustituciones. |
| Sustitución | Elegir sesión actual o también rutina habitual, preservando registros. |
| Favoritos | En Mis ejercicios y Explorar. |
| Almacenamiento | Índice textual local, recursos visuales bajo demanda con caché. |
| Offline | Catálogo textual disponible y medios previamente almacenados; no descarga integral manual en F4. |

Requisito explícito del PO: rapidez, fluidez, utilidad y viabilidad demostrada; no prometer galería, datasets, animaciones o compatibilidad técnica sin comprobarlos. Evolución iOS, preservar comportamiento y contratos Web existentes. Excluir modelo 3D, IA en tiempo real para sugerencias, prescripción médica, importación indiscriminada, dependencia de API externa por búsqueda, reconstrucción completa de Entrenar, actualización automática de ejercicios personales y nuevos motores de récords. No crear nueva tab principal.

## 2. Baseline comprobada y riesgos de compatibilidad

Lectura de GitHub al diseñar F4, main `11d2da369b53552dce5cce03e1950dcf841b6f8c` (revalidar al ejecutar):

- `apps/mobile/src/training/exercise-library-screen.tsx`: biblioteca existente con SectionList virtualizada, filas memoizadas, búsqueda, chips y filtros, acciones y menús. `exercise-library-model.ts`: normalización de acentos/es-AR, nombre, músculo, equipamiento y modo de carga; filtros por uso/rutina, estado y grupos. Ocho grupos principales actuales: pecho, espalda, piernas, hombros, bíceps, tríceps, abdomen, cardio; sin clasificar permitido.
- `use-exercise-library.ts`: ConfirmedReadCache compartida por biblioteca/ficha, retorno dentro de ventana de 30 s documentada en código, invalidación tras mutaciones; datos obsoletos separados de ausencia, CAS de identidad con lectura fresca, creación idempotente, archivo/restauración y Deshacer. No degradar estas garantías.
- `apps/mobile/src/api/exercises.ts`: DTO personal con UUID, muscleGroup, muscleGroupLabel, implement, weightMode, notas y configuración. update_identity preserva campos sugeridos y usa expectedUpdatedAt. El contrato actual no constituye catálogo global; no añadir IDs externos a rutas que esperan UUID personales.
- `exercise-detail-screen.tsx`, `exercise-detail-model.ts`: ficha personal, grupos/implemento, notas/rutinas, última sesión confirmada y series completadas; acceso al historial. fetchLastExercise encadena historial y detalle de sesión; medir latencia, no bloquear cabecera por esas lecturas.
- `exercise-history-screen.tsx`: historial, mejor marca, filtro de rutina, sesiones y gráficos; existen contratos de récords y de modos/series históricos. Revisar específicamente compatibilidad de modos de carga, series válidas, cero y ausencia antes de reutilizar. No asumir que «mejor carga» es una única métrica válida para todos.
- `src/lib/phase2/exercise-library.ts` y pantallas Web de Entrenar: modelo/filtros equivalentes. [QA M9](../../mobile/m9-exercise-library-qa.md) documenta preservación de sugeridos Web, identidad, rutinas, inicio de sesión, errores y clientes antiguos; catálogo externo e imágenes no implementados en ese antecedente.
- Dependencias Mobile observadas: Expo ~57.0.24, RN 0.86.3, react-native-svg 15.15.4 y react-native-reanimated 4.5.1. No figura expo-image en dependencias revisadas. SVG/animaciones existentes son candidatos para anatomía y presentación; no garantizan fluidez. Evaluar caché/decodificación existente y expo-image solo si aporta mejora demostrable.
- Migraciones a inspeccionar: `20261013211730_mobile_exercise_identity_template_start_expand.sql`, `20261030235611_training_records_read_expand.sql`, `20261110222214_training_records_read_v2_expand.sql`, `20261124200000_training_set_kind_expand.sql`, `20261127091954_training_records_work_sets_expand.sql` y contratos vigentes de sesión activa/rutina. La existencia de migraciones no prueba que permitan sustitución segura ni que estén desplegadas.

No hubo modificación de código, descarga/importación de recursos, prototipo ejecutado ni medición en iPhone durante diseño. PM confirma estado actual, no extrapola a runtime o producción.

## 3. Fuente, licencias y curación

### 3.1 Candidatos, no selección definitiva

| Fuente a auditar | Motivo / incertidumbre |
| --- | --- |
| [RepDB](https://github.com/RepDB/exercise-dataset) / [galería anunciada](https://exercise-dataset.com/) | Primera candidata por consistencia visual y textos en español; se mencionaron 708 ejercicios y 1.231 ilustraciones. Condiciones publicadas descritas en conversación: uso en apps con atribución, restricción de redistribución del dataset, animaciones completas pagas. Revisar texto exacto vigente y activos específicos. |
| [Free Exercise DB](https://github.com/yuhonas/free-exercise-db) / [galería anunciada](https://yuhonas.github.io/free-exercise-db/) | Alternativa con fotografías, instrucciones y clasificación; declaración Unlicense del repositorio no acredita derechos sobre todas las fotos originales. |
| [wger](https://github.com/wger-project/wger) | Alternativa; licencias y traducciones por recurso, no asumir licencia única de todo el contenido. |
| [ExerciseDB](https://oss.exercisedb.dev/docs) | Evaluar únicamente si condiciones de uso, costo y redistribución compatibles; se mencionó limitación no comercial en oferta gratuita. No incorporar por inercia. |

Los números y descripciones son antecedentes de búsqueda de diseño, no inventario auditado. Verificar enlaces/galerías reales, repositorio/tag/commit, acceso público y licencias de datos, imágenes, textos, traducciones y animaciones por separado. Galería pública no equivale a permiso de copiar; licencia de código no implica licencia de media. Exigir procedencia, titular/derecho declarado, atribución exacta, permiso de almacenamiento, caché, transformación (miniaturas/WebP), exhibición en Mobile/Web, redistribución con app, publicación futura y condiciones comerciales. Especial atención a si un índice local de 150 entradas o una copia de imágenes podría constituir redistribución restringida. No subir dataset a repo público ni CDN antes de verificar; una app personal no justifica ignorar restricciones. Si falta derecho verificable, descartar ese activo/fuente y probar alternativa, usar contenido propio revisado o texto sin recurso. No contratar servicios ni requerir API key de pago sin autorización.

Crear manifiesto reproducible por versión/asset con ID de fuente, URL, commit/versión, hash, tipo, licencia/atribución, modificaciones, fecha de revisión y estado (aprobado/rechazado/pendiente). Conservar aviso/licencia y acceso a créditos en app/Web según obligación. Si una fuente se retira o cambia licencia, revisar política por versión; no reemplazar automáticamente contenidos ni borrar ejercicios personales. No utilizar recursos de los bocetos como activos finales: eran referencias ilustrativas.

### 3.2 F4.0 antes de importar

Muestra de aproximadamente diez ejercicios de distintos grupos, implementos y variantes (barra, mancuernas, polea, máquina, peso corporal). Comparar nombre ES/alias, precisión técnica, anatomía principal/secundaria, equipamiento, patrón, calidad de posiciones/media y licencia. Verificar que la galería y archivos elegidos sean accesibles y descargables en condiciones reales, sin depender de scraping no autorizado o URLs inestables. Prototipo aislado y autorizado: catálogo textual, búsqueda, listado virtualizado, ficha con media y SVG anterior/posterior, fallback sin imagen/offline. Probar mapeo a ejercicio personal y plan de sustitución con fixtures, medir en Release física cuando autorizada. No importar 150 ni aplicar migración remota antes de pasar el gate.

### 3.3 Catálogo inicial

Objetivo aproximado: 150 entradas curadas, priorizar cobertura de ejercicios frecuentes y variantes útiles de la biblioteca actual, sin extraer datos reales privados del PO sin autorización. Curar por grupo/equipamiento/patrón, no llenar cuota con duplicados o media sin licencia. Un nombre similar no demuestra equivalencia; distinguir ángulo, implemento, bilateral/unilateral, modalidad de carga, agarre y diferencias relevantes. Los conteos por grupo y selección final corresponden al PM con revisión de producto si se reduce alcance material.

Datos de referencia candidatos: ID estable interno, fuente y externalId, versión, nombre ES, alias ES/EN, descripción técnica, grupos/músculos principales y secundarios, implemento(s), patrón/tipo de movimiento, modo de registro sugerible (no valor obligatorio), relaciones de alternativas con razón, manifiesto de recursos y atribución. No copiar recomendaciones de peso/series/RIR ni crear objetivos por defecto. Validación de importación idempotente y versionada, deduplicación explícita y reporte de faltantes; no normalizar IDs personales por coincidencia de nombre. Cambios de catálogo no sobrescriben configuración o historial del usuario.

## 4. Organización y búsqueda

### 4.1 Mis ejercicios + Explorar

Mantener ruta existente de biblioteca y acciones crear/editar, archivo/restauración, agregar a rutina, filtro por uso/estado y agrupación. Selector Liquid Glass nativo donde compatible para alternar Mis ejercicios (predeterminada) y Explorar. No añadir portada que obligue a más pasos. Explorar contiene buscador, filtros y acceso a anatomía; filas de catálogo con nombre, grupo y equipamiento, favorito y señal «En tu biblioteca» solo si existe vínculo confirmado. Si hay varios ejercicios personales asociados, indicar y elegir explícitamente; no inferir uno.

Boceto conceptual:
```text
Ejercicios                          [Filtros] [+]
[ Mis ejercicios | Explorar ]
Buscar ejercicio, músculo o equipamiento
Todos  Favoritos  Pecho  Espalda ...
[Explorar anatomía] (en Explorar)
N ejercicios
Press banca          Pecho · Barra          ♡ ›
Jalón al pecho        Espalda · Polea        ♡ ›
```

Mis ejercicios debe abrir sin depender de descarga/lectura de Explorar. Conservar contexto, scroll, búsqueda y filtros al regresar; no mezclar estado de ambas colecciones de forma inesperada. Filtros avanzados combinables por equipamiento, grupo principal, músculo detallado y rol primario/secundario, tipo/patrón si disponible, favoritos, activos/archivados y uso/rutina en biblioteca personal. Definir semántica AND entre facetas/OR dentro de faceta y etiquetas de filtros; no aplicar filtro de rutina a catálogo global como si fueran objetos personales. Contador coincide con resultados. Estados vacío, sin coincidencias, cargando, caché vieja, offline, acceso denegado y error distintos; preservar caché confirmada solo si autorizado.

### 4.2 Búsqueda local

Índice textual versionado ligero, normalización de acentos y mayúsculas, tokenización de términos, aliases ES/EN y vocabulario argentino. Coincidencias exactas/nombre personal primero; luego alias, coincidencias parciales y filtros, favoritos como señal dentro de relevancia sin ocultar resultados mejores. Ejemplos: banca → press plano/inclinado; lat pulldown → jalón al pecho; gemelos → elevaciones de talones; polea tríceps → extensiones en polea. Verificar clasificación y ranking con fixtures; no sugerir movimientos no relacionados por una coincidencia superficial. No IA, llamadas remotas por letra ni búsqueda vectorial como dependencia. Precalcular claves y evitar ordenar/normalizar todo catálogo en cada render; conservar SectionList/virtualización existente y memoización si adecuados. En Web, reutilizar semántica no necesariamente componentes RN.

### 4.3 Favoritos

Disponibles en Mis ejercicios y Explorar; acción reversible, filtro claro, sin guardar automáticamente en biblioteca personal al marcar un favorito de catálogo. Definir namespaces de identidad (personal vs catálogo), persistencia por usuario y paridad Web/Mobile; un vínculo no fusiona ni borra favoritos silenciosamente. Si se presenta estado compartido entre entidades vinculadas, decidir contrato explícito y conservar posibilidad de favoritos personales diferenciados. No usar ranking por frecuencia para fijar o vincular ejercicios automáticamente. Guardado confirmado/pendiente/error y recuperación conforme a patrones de app; no filtrar preferencias de otra cuenta.

## 5. Identidad personal y relación con catálogo

Catálogo de referencia inmutable por versión frente a ejercicios personales editables. El ID personal es el que siguen utilizando rutinas, sesiones, series, snapshots y estadísticas. El ID de referencia jamás reemplaza al personal ni se introduce en FK existentes sin contrato demostrado. El vínculo complementa información, no cambia el significado del entrenamiento.

Acciones explícitas desde ficha de catálogo:
1. **Agregar a mis ejercicios:** crear objeto personal editable con ID nuevo y referencia opcional; mostrar campos esenciales, modo de carga compatible y sin objetivos/series/peso/RIR/descanso sugeridos automáticamente. Respetar defaults existentes de plantilla (en Mobile, una serie vacía al agregar según contrato actual).
2. **Vincular con un ejercicio existente:** seleccionar candidato propio, comparar nombre/equipamiento/músculo/modalidad y confirmar. Preservar ID, nombre, notas, configuración, archivo, rutinas, historial, récords y carga histórica. No copiar campos técnicos sobre identidad personal sin elección separada.
3. **Agregar directamente a rutina:** resolver si existe personal vinculado elegible, permitir elegir o crear; asignación explícita a rutina mediante contrato de versión/recibo, sin duplicados. Si creación y asignación son dos operaciones, usar flujo atómico o recuperable que distinga ejercicio creado de asignación pendiente/fallida; no repetir creación al reintentar.

Sugerencias de coincidencia por reglas de nombre normalizado, aliases, implemento, patrón y modo de carga, sin IA ni equivalencia asumida. Si no hay evidencia suficiente, no sugerir o indicar diferencias. No compartir contenido privado con proveedor ni enviar nombres personales fuera del proyecto. Manual y reversible: buscar, vincular, cambiar vínculo o desvincular sin alterar historia; vista previa de qué se complementa. Múltiples personales pueden referir un mismo catálogo si son variantes/configuraciones distintas; no fusionar estadísticas. El PM define cardinalidad y versión de relación, ownership, CAS y borrado/archivo; una actualización de catálogo puede actualizar material de referencia identificado, pero no redefinir retrospectivamente métricas ni unidad. Si referencia se retira, conservar objeto personal y datos propios, indicar material no disponible o usar versión permitida. No borrar en cascada series, rutinas ni notas.

Ejemplo ficticio: «Press inclinado con mancuernas» personal con 28 sesiones y 84 series se vincula a referencia equivalente. Después de vincular, los mismos IDs, sesiones y series siguen consultables; desvincular revierte solo el enriquecimiento. Probar antes/después con fixtures de snapshots, Web/Mobile, unidades y conflictos. Crear y vincular son acciones distintas; no deduplicar automáticamente dos personales homónimos.

## 6. Ficha individual reutilizable

Tres vistas mediante selector: **General · Rendimiento · Técnica**. Cabecera y navegación inmediata a partir de dato ya confirmado; media, estadísticas y detalles tienen cargas independientes, sin bloquear toda ficha. No montar todos los gráficos y animaciones al abrir, ni descargar historial para cada fila de biblioteca. Mantener contexto desde biblioteca, edición de rutina, sesión activa e historial.

**General:** nombre personal o de catálogo claramente identificado, equipamiento/músculo/modo de carga, recurso visual si disponible, mapa muscular con principales/secundarios y leyenda textual, alternativas, rutinas reales asociadas (solo personal), favorito y acciones según contexto. Catálogo sin personal: no mostrar récords de otro ejercicio ni 0 sesiones ficticio; indicar «Agregá o vinculá a tu biblioteca para consultar tu rendimiento». Si hay varios vínculos, elegir personal de forma inequívoca.

**Rendimiento:** reutilizar historial/lecturas de récords canónicos (incluidas reglas de series de trabajo, completitud, fecha, modo histórico y rutina). Última vez, mejor marca válida, sesiones y evolución de carga/reps/tiempo según modo; gráfico temporal con período (90 días como ejemplo, no requisito fijo), cobertura y acceso a historial completo/filtros existentes. No crear segundo cálculo de mejor marca, e1RM o volumen. Separar peso por mancuerna/por brazo/total con barra/placas/segundos/peso corporal; no sumar ni comparar modos incompatibles ni deducir kg a partir de placas. Si hay cambios de configuración histórica, usar snapshots y separar series incompatibles. Sin información: estado vacío real; error/caché vieja distintos. No inventar récords ni rendimiento de catálogo vinculado. Las cifras de los bocetos fueron ficticias.

**Técnica:** instrucciones revisadas y traducidas, posición inicial/final, ilustración/animación disponible, errores frecuentes o indicaciones solo si fuente fiable y revisión técnica; no inferir instrucciones de imágenes. Notas personales editables mediante contrato existente, separadas del texto general, visibles también desde sesión. Evitar texto prescriptivo médico, promesas de seguridad o precisión biomecánica no validada. No generar técnica automáticamente por nombre. Si no hay material verificado, mostrar «Técnica no disponible» y conservar funciones personales. No impedir registro por falta de imagen.

CTA «Agregar a rutina» o «Agregar a mis ejercicios»/«Vincular» según origen; en entrenamiento activo usar acciones contextuales y no duplicar CTA de registro. Conservar menús/gestos nativos, retorno y accesibilidad.

## 7. Anatomía, clasificación y alternativas

### 7.1 Anatomía

Conservar los ocho grupos actuales y filtros/historial compatibles. Agregar taxonomía complementaria de músculos detallados con IDs estables, roles principal/secundario (sin porcentajes de activación inventados) y mapeo explícito a grupos generales, sin reescribir registros existentes. Ejemplos orientativos: pecho (pectoral mayor, porciones), espalda (dorsales, trapecios, romboides, erectores), hombros (deltoides anterior/lateral/posterior), piernas (cuádriceps, isquiotibiales, glúteos, pantorrillas, aductores), bíceps/braquial/braquiorradial, tríceps, abdomen/tronco. Cardio y sin clasificar siguen disponibles; evitar forzar una región muscular para cardio. Revisar clasificación anatómica con fuente competente. La taxonomía no habilita automáticamente cálculos de volumen por músculo ni relaciones en Intelligence.

Mapa anterior/posterior vectorial propio o recurso con licencia verificada, regiones seleccionables, resaltado champagne y leyenda principal/secundario, selección por lista alternativa accesible. No usar silueta simplificada del boceto como anatomía definitiva. SVG con regiones agrupadas y semántica de hit targets/VoiceOver; no motor 3D. La selección filtra Explorar por músculo y rol explícito; no afectar Mis ejercicios sin intención. En ficha, mostrar solo regiones con datos confirmados; no pintar todo un grupo como activación exacta. Reusar react-native-svg/Reanimated existentes si pruebas confirman rendimiento, Reduce Motion y compatibilidad.

### 7.2 Alternativas

Reglas estructuradas/relaciones curadas: patrón de movimiento, músculos y rol, equipamiento, modalidad, variante relevante. Mostrar razón legible, no puntuación científica ni porcentaje de eficacia. Ordenar por similitud funcional y disponibilidad seleccionada; mismo grupo muscular no implica sustitución equivalente. Ejemplo press banca: press mancuernas (mismo patrón, otro equipamiento), máquina horizontal (patrón similar), flexiones (peso corporal), aperturas (músculo parecido, movimiento diferente). No afirmar equivalencia terapéutica, cargas comparables o resultados iguales. Distinguir alternativa para descubrir de sustitución ejecutable en sesión. Si no hay alternativas curadas/seguras, ofrecer búsqueda manual. No generar sustitutos con IA ni inferir cargas/reps.

## 8. Entrenamiento activo y sustitución

Acceso contextual desde menú del ejercicio: Ver ejecución, Músculos trabajados, Mi historial, Mis notas, Sustituir. Presentar hoja compatible con Entrenar y navbar, conservar sesión y retorno, borrador de serie, cronómetro y descanso/Live Activity. No detener, reiniciar, finalizar ni guardar series implícitamente al abrir/cerrar ficha. Consultas no bloquean registro principal. Si hay cambios pendientes, mantener o resolver mediante comportamiento canónico, sin descartar automáticamente.

Sustituir requiere identificar ejercicio original y destino personal (existente o creación/vinculación explícita desde catálogo), revalidar sesión activa, versión, pertenencia, series y borradores; mostrar diferencia de implemento/modo y alcance. No trasladar carga, récords ni series previas automáticamente.

| Situación | Resultado aprobado |
| --- | --- |
| Sin series realizadas/confirmadas | Sustituir ejercicio pendiente si contrato lo permite; conservar trazabilidad y objetivos solo cuando son compatibles y elegidos. |
| Con series realizadas | Conservar series e identidad original; resolver pendientes no realizadas de forma explícita según modelo, agregar sustituto para continuar. |
| Ejercicio terminado | Conservarlo; permitir agregar otro, sin reescribir el ejercicio terminado. |

Ejemplo ficticio: press banca 65 kg × 10, 65 kg × 9 completadas; tercera pendiente. Sustitución por press máquina: dos series permanecen en banca, pendiente original no cuenta como realizada, nueva serie se registra con ID y modo de máquina. No trasladar 65 kg. PM debe verificar si existe representación de serie pendiente/cancelada/no realizada; no inventar un estado backend ni transformar una serie incompleta en realizada. Si el contrato actual impide reemplazar sin perder historia, preservar original y ofrecer agregar destino como fallback explícito, dejar reemplazo bloqueado hasta ampliar contrato con autorización.

Elección de alcance:
- **Solo esta sesión** (default recomendado para evitar cambios accidentales): ninguna modificación de plantilla.
- **También mi rutina habitual:** mostrar rutina exacta y cambio futuro, preservar sesiones históricas y configuración de otros ejercicios. Requiere intención explícita y versión de plantilla; no modificar varias rutinas por pertenencia. Si no hay rutina origen válida o fue archivada/modificada, mantener sesión y pedir resolución.

La escritura combinada sesión/rutina exige atomicidad o recuperación durable con resultados separados; si una confirma y la otra falla, no afirmar éxito conjunto ni repetir sustitución. Respetar ledger/idempotencia, CAS, relectura de conflicto y edición concurrente Web/Mobile, fin de sesión, orden y prevención de duplicados. Si destino ya está en sesión, usar flujo canónico o elegir alternativa explícita; no agregar entrada duplicada incompatible. Revalidar antes de mutar tras confirmación. Deshacer solo si contrato garantiza revertir efecto propio sin perder series nuevas; si hay series del sustituto o cambios posteriores, ofrecer corrección segura en vez de borrado. Probar sesión suspendida/reanudada, respuestas tardías, temporizador, cambio de cuenta, carga incompleta, repeticiones de intento y clientes viejos. No reconstruir toda la sesión por sustitución.

## 9. Recursos visuales, almacenamiento y offline

Media híbrida: ilustraciones/fotografías de procedencia y licencia confirmadas, animaciones reales cuando disponibles y compatibles; no exigir GIF/video para cada entrada. Si solo hay posiciones inicial/final, mostrar ambas con selector o transición discreta; etiquetar «Posición inicial/final», no simular una trayectoria biomecánica continua a partir de dos imágenes ni llamarlo animación completa. No interpolar poses incorrectas. Animación bajo demanda en ficha visible (pausar al salir/background/Reduce Motion), nunca autoplay de muchas filas. No inventar archivos/URLs; mostrar placeholder simple y texto si falta media.

Índice local de metadatos versionado, pequeño y separado de biblioteca personal. Distribución/bundle o descarga inicial ligera según licencia y compatibilidad; garantizar catálogo textual offline una vez disponible, idealmente primera instalación si licencia/tamaño permiten. No prometer primer uso offline si necesita una descarga aún no realizada; especificar fallback. Recursos bajo demanda, miniaturas dimensionadas, formatos compatibles y caché acotada con política de expiración/evicción por versión/asset, descarga cancelable, fallback y reintento explícito. No descargar todos los recursos al inicio ni almacenar bytes de imágenes en filas de historial/base64 de API. No depender de hotlinks de terceros en runtime: alojamiento propio permitido o distribución aprobada con manifiesto; si licencia no permite, no copiar. Evaluar costo de storage/egress real en stack existente y evitar servicios pagos no autorizados. No comprometer CDN, Supabase bucket público o provider antes de revisión.

Ejercicio sin imagen sigue siendo plenamente utilizable; offline muestra índice y recursos ya cacheados, lecturas privadas confirmadas solo según política vigente, no promete escritura offline que no exista. Sin imagen cacheada: texto/placeholder, no spinner infinito. Configuración de catálogo global no almacena datos de usuario; separar caché de medios públicos permitidos de notas/historial/favoritos/vínculos privados. Limpiar/inutilizar privados al cerrar sesión o cambiar cuenta; no exponerlos en caché de imagen o logs. No caché de credenciales. Revisar licencias de transformación/almacenamiento antes de optimizar.

Estimación ilustrativa previa: 150 × 80 KB ≈ 12 MB de imágenes (decimal); no es inventario medido ni tamaño de bundle. Medir archivos originales, miniaturas, animaciones, índice, caché, picos y distribución real. Meta de miniatura ≤30 KB si calidad/legibilidad lo permiten. No imponer calidad visual deficiente para cumplir cifra.

## 10. Rendimiento, diseño y arquitectura

**Rendimiento es requisito**, no promesa. Objetivos iniciales de conversación: respuesta de búsqueda ≤100 ms, biblioteca con caché ≤300 ms, desplazamiento objetivo 60 FPS, miniaturas ≤30 KB. Definir métricas reproducibles (inicio de input a render de resultados, navegación a contenido utilizable, frame times/jank, P50/P95, dispositivo/build y condiciones), medir baseline actual y comparación en Release de iPhone 15 Pro Max cuando autorizada. No dar por conseguido con simulador, test unitario o cálculo teórico. 60 FPS como objetivo mínimo fluido, no límite artificial para ProMotion. Si un objetivo no es viable, reportar evidencia, costo y alternativa; no ocultar degradación. Priorizar experiencia de Mis ejercicios y sesión activa; comparar arranque general, memoria, JS/UI frame drops, payloads, bytes, red y caché con 10/150 entradas y dataset de estrés mayor, frío/caliente, offline y media lenta.

- Carga diferida de Explorar, media, historial, récords y mapa anatómico. Búsqueda local preindexada, SectionList/virtualización y filas estables, no N+1 de detalle/recursos/estadísticas, no consulta por letra. Skeletons de tamaño estable solo donde faltan datos; cabecera/registro disponibles con información confirmada.
- Preservar ConfirmedReadCache, invalidación, aislamiento y recuperación; separar lectura global de catálogo versionado de objetos privados. Si el actual grouping/sort/filter cuesta al crecer, optimizar con evidencia sin introducir refactor global. Cancelar lecturas al cambiar búsqueda/ficha, prevenir respuestas tardías y saltos de layout. No cargar imágenes/animaciones en listas de sesión activa si afecta rendimiento.
- Mobile API v1 y dominio canónico, RLS/ownership, tokens de usuario, nada de acceso directo a tablas de producto desde Mobile ni service_role. Diseñar esquema aditivo/contratos versionados solo después de preflight. Catálogo público de referencia (si licencia permite) separado de datos personales; privilegios mínimos para curación, usuario no altera catálogo global. No adoptar UUID externos como identidad personal. Versiones, CAS, recibos/idempotencia y EXPAND → ADOPT → OBSERVE → CONTRACT para compatibilidad Web/clientes anteriores. Probar migraciones en aislado, sin tocar producción por leer este documento.
- Marca: SF Pro, SF Symbols, champagne como acento, superficies ligeras y cálidas en claro, evitar tarjetas pesadas, viñetas decorativas, bordes/franjas sólidas y paleta paralela. Liquid Glass en selector/controles/hojas nativas donde compatible, no detrás de cada fila ni gráfico. Animaciones/hápticos sutiles, acciones confirmadas, accesibilidad (VoiceOver, Dynamic Type, Reduce Motion, hit targets, texto y leyenda además de color), safe areas y retorno contextual. Bocetos son conceptuales, no assets finales ni medidas fijas. Mantener modo oscuro/tokens y Web adaptados.

## 11. Preflight, incrementos y autonomía

F4.0 obligatorio, antes de comprometer fuente o importación:
1. Revalidar main, worktree, estado F0 y contratos reales de personal/catálogo, rutina/activa/historial, seguridad y dependencias. Inventario de acciones existentes y semántica que no se altera.
2. Auditoría documentada de candidatos/licencias y galerías accesibles, 10 ejercicios de prueba con manifiesto y clasificación validada. Si no se puede usar fuente visual, identificar alternativa o fallback textual sin prometer media.
3. Spike aislado autorizado: lista/ficha, miniaturas/caché, índice, SVG y offline, sin uso de datos reales ni importación masiva. Prueba de identidad/vinculación y de sustitución en fixture, incluyendo series completadas, rutina y conflictos.
4. Medir objetivos §10 en Release y conservar matriz de evidencia; no afirmar iPhone real si no hubo QA física. Identificar límites de dependencia, costos, almacenamiento y permisos. Decisión documentada de fuente, esquema, distribución, compatibilidad y alcance; escalar cambios materiales al PO.
5. Solo tras aprobación de ejecución y gate: curar/importar aproximadamente 150 entradas permitidas, incremental, reproducible y reversible en referencia. No bloquear biblioteca personal por problemas del proveedor.

| Incremento | Entrega propuesta |
| --- | --- |
| F4.0 | Auditoría, prototipo y prueba técnica obligatoria. |
| F4.1 | Catálogo curado, importación versionada, clasificación e índice local. |
| F4.2 | Mis ejercicios + Explorar, filtros/favoritos, creación/vinculación/desvinculación. |
| F4.3 | Ficha General/Técnica, recursos visuales y anatomía interactiva. |
| F4.4 | Rendimiento, récords, historial y notas reutilizados; ficha completa. |
| F4.5 | Alternativas y sustituciones contextuales en sesión/rutina, garantías y recuperación. |
| F4.6 | Validación integral iOS, optimización y regresión de compatibilidad Web existente; QA física diferida. |

PM puede reorganizar por dependencias y agrupar slices útiles (no siete PR obligatorios). Un solo frente de implementación; subagentes eficientes para auditoría de licencias, taxonomía, UI o pruebas independientes, modelo principal para arquitectura/seguridad/sesión y revisión. No malgastar tokens duplicando auditorías. No ampliar alcance/costo/infraestructura o redefinir identidad/unidades/privacidad sin aprobación. No iniciar F5 ni crear issue ejecutable por guardar este spec. Al autorizar F4, crear issues enlazados y registrar evidencia en cuerpo.

## 12. Criterios de aceptación y registro de decisiones

- [ ] F4.0: fuente y licencias por recurso verificadas, galería/archivos accesibles, manifiesto, muestra 10, prototipo y métricas baseline/nuevo; no activos pendientes de derechos en producto.
- [ ] Catálogo curado de ~150, IDs estables, versión, importación idempotente, variantes/alias y mapeo muscular revisados; no dependencia de proveedor en cada consulta.
- [ ] Mis ejercicios predeterminada, Explorar separado, lista virtualizada y filtros útiles, normalización ES/EN, favoritos en ambas, retorno/archivo/estado de error conservados. Sin catálogo disponible, biblioteca personal no degradada.
- [ ] Crear personal desde referencia, sugerir coincidencias sin autoenlace, vincular/desvincular/cambiar con confirmación, IDs/series/historial/rutinas/notas/modos y récords invariantes; agregar a rutina con recuperación ante fallo parcial.
- [ ] Ficha tres vistas, media/texto y estadísticas independientes, técnica revisada, notas personales, favoritos, historial/record engine canónico; catálogo sin vínculo no muestra métricas falsas ni personales ajenas.
- [ ] Anatomía anterior/posterior interactiva, roles principal/secundario y alternativa textual accesible, taxonomía compatible con ocho grupos/ausentes; no asignar porcentajes ni cambiar estadísticas retrospectivas.
- [ ] Alternativas con razón curada, no equivalencia de carga; consulta contextual no altera borradores/descanso/cronómetro/sesión.
- [ ] Sustitución sin series, parcial, terminada; preservar series realizadas y modos históricos, resolver pendientes sin contarlas, no copiar pesos. Solo sesión vs también rutina, CAS, doble intento, pérdida respuesta, conflicto, destino duplicado, fin de sesión, clientes viejos.
- [ ] Media híbrida con derechos, carga diferida/cache y fallback sin imagen; offline índice disponible tras inicialización documentada y media cacheada, sin falsa escritura offline.
- [ ] RLS y aislamiento por usuario/variante, metadata de referencia no mezcla privados, logout/late responses; compatibilidad de clientes/API, pruebas de migración aislada.
- [ ] Rendimiento medido P50/P95 y jank/frame times, memoria/bytes/red, 10/150/estrés, frío/caliente, media lenta/offline, no regresión en biblioteca actual/Entrenar. Objetivos y desviaciones explícitos.
- [ ] Diseño OWNLEVEL claro/oscuro, controles nativos, sin franjas sólidas, accesibilidad y Reduce Motion, nombres largos y unidades. Compatibilidad y acciones Web existentes preservadas.
- [ ] Evidencia de pruebas y decisiones en issue/spec, SHA/PR, licencia y costo, límites reales; separar merge/deploy/build/firma/instalación/simulador/QA física. No afirmar prueba física no hecha; política general de cierre con evidencia del roadmap.

Fixtures mínimos: dos personales homónimos, varios vínculos a un catálogo, ejercicio archivado y referencia retirada, nombre ES/EN con acentos, modo kg vs placas/por mancuerna/tiempo, falta de imagen/técnica, caché fría/obsoleta, historial sin datos, sustitución parcial con serie pendiente, destino ya incluido, conflicto de rutina y respuesta perdida, logout durante media o lectura.

**Registro 03/12/2026:** PO aprobó biblioteca both, catálogo curated, recursos hybrid, anatomía interactive, funciones technique/muscles/alternatives/history/records/notes/favorites; fuente audit, 150, vinculación both, entrenamiento activo full, almacenamiento hybrid; ficha tabs, coincidencias manual, sustituciones choice, favoritos both y offline cached. Insistió explícitamente en rapidez, fluidez y viabilidad real y autorizó consolidación y actualización de roadmap.

**Decisiones delegadas / límites:** muestra de 10, selección exacta de 150, ranking, taxonomía/ilustración final, cardinalidad/versiones de vínculo, favoritos vinculados, formato de almacenamiento, umbrales técnicos/medición y secuencia de incrementos son propuestas a validar. RepDB es candidata prioritaria, no licencia aprobada ni proveedor contratado; no se ha descargado ni probado ningún dataset. No se demostró sustitución compatible, rendimiento Release ni disponibilidad de una galería/asset específico en runtime. Resolverlo en F4.0 antes de implementación amplia. Si falla una garantía, fallback seguro y aprobación de cambios materiales. Este MD no autoriza ejecutar código ni modificar producción.

## 13. Investigación anticipada Duet — 13/12/2026 (insumos F4.0)

**Estado: candidato recomendado, no proveedor/activos aprobados ni prueba de rendimiento.** Se conserva el diseño aprobado de §1–12 y la estrategia híbrida hasta decisión del PO. Duet consultó documentación y una muestra de 10 ejercicios/19 imágenes, sin leer código de la biblioteca actual, fijar commit completo del proveedor ni compilar. GitHub confirmó que OWNLEVEL es público.

### Resultados y límites

- RepDB Free, según informe: 708 ejercicios, 1.231 ilustraciones WebP de 512 px, textos EN/DE/ES, aproximadamente 306 ejercicios de fuerza con equipamiento y 140 de peso corporal. Datos/imágenes con licencia propia y atribución, no dataset de libre redistribución. Animaciones premium y muestras de evaluación no aptas para producto gratuito. No usar imágenes licenciadas como insumo generativo si la licencia lo prohíbe.
- Alternativas investigadas: Free Exercise DB (texto con licencia Unlicense, imágenes de derechos no confirmados), wger (licencia por entrada, cobertura visual no comprobada), ExerciseDB (dependencia API/condiciones no verificadas), Everkinetic (sin catálogo utilizable en consulta). No afirmar que todas las alternativas son inviables sin evidencia; RepDB queda primera candidata.
- Muestra del informe: press banca con barra, press inclinado con mancuernas, jalón al pecho, sentadilla, prensa, peso muerto rumano, elevación lateral, curl, extensión de tríceps en polea, plancha. Solo nombres genéricos; no se incorporan datos de proveedor ni imágenes. Validar los 10 visualmente, técnica y variantes, alias argentinos/voseo y taxonomía canónica. Excluir etiquetas de supuesta seguridad de articulaciones, no importar afirmaciones clínicas ni porcentajes de activación. Preservar roles musculares y modos de registro personal.
- Estimación a partir de muestra: 10–38 KB por imagen (media ~18 KB), ~2,3 KB de texto/ejercicio, ~0,35 MB texto y ~4,6 MB imágenes para 150; no medición de Release ni tamaño definitivo. Índice normalizado precalculado, lista virtualizada, evitar normalización/reorden en render; medir búsqueda, jank/memoria/offline en iPhone según §10–11.
- Anatomía: candidato SVG anterior/posterior original sobre react-native-svg existente, regiones accesibles y lista alternativa. react-native-body-highlighter MIT puede servir de referencia de viabilidad solo si se verifica procedencia/licencia de trazados; agrupa deltoides/espalda. No copiar ilustraciones ajenas ni usar recursos premium.

### Decisiones históricas del informe (resueltas por B1–B4 el 14/12/2026; gates pendientes)

| ID | Opciones | Recomendación preliminar |
| --- | --- | --- |
| D1 | Repo privado / recursos no públicos incorporados por build / autorización escrita de RepDB para repo público | Mantener repo público sin activos, verificar permiso y mecanismo reproducible de importación privado/ignorado dentro del checkout o fuente autorizada. No crear copias/servicios nuevos por defecto. |
| D2 | RepDB Free con atribución / alternativa de texto propio sin imágenes | RepDB condicionado a revisión de licencia vigente y procedencia; atribución visible `Exercise data by RepDB (repdb.co)` según informe, confirmar forma exacta. |
| D3 | A: índice + poses en app / B: media bajo demanda con caché (aprobado actual) / C: una pose local y otra bajo demanda | A propuesta por offline inicial y bajo peso estimado, sujeto a licencia, build reproducible, mediciones y aprobación. La estrategia Web/PWA debe respetar términos y paridad sin publicar un dataset descargable. |
| D4 | SVG original / paquete MIT de regiones agrupadas | SVG propio con taxonomía y accesibilidad verificadas; no mapa anatómico definitivo sin revisar diseño. |

**Gate legal y operativo:** la licencia reportada limita republicar/reempaquetar dataset aun modificado. No subir JSON curado, imágenes ni ZIP al repo público, Storage público o API de dataset; no asumir que un repo privado resuelve todos los derechos. Confirmar alcance de uso app/Web, atribución, adaptación y distribución, versión/licencia/commit/hash completo en manifiesto (el informe solo incluye hash abreviado), fuente/obtención autorizada y reproducibilidad de builds. Guardar artefactos de evaluación dentro de directorio ignorado del checkout, sin divulgar assets ni contenido privado. No importar 150, cambiar visibilidad del repo, contratar servicios ni modificar la estrategia aprobada hasta F4.0 y decisión.

F4.0 debe conservar el informe como punto de partida, validar solo lo faltante: licencia y mecanismo, muestra 10, prototipo con biblioteca/identidad/sesión real, calidad de anatomía/técnica, medición Release, fallback sin catálogo/media. No repetir la comparación completa si no cambian las fuentes.

Referencias: [RepDB](https://github.com/RepDB/exercise-dataset), [licencia datos](https://github.com/RepDB/exercise-dataset/blob/main/LICENSE-DATA.md), [Free Exercise DB](https://github.com/yuhonas/free-exercise-db), [wger](https://github.com/wger-project/wger), [ExerciseDB](https://github.com/ExerciseDB/exercisedb-api), [body highlighter](https://github.com/HichamELBSI/react-native-body-highlighter). Confirmar URLs/versiones/licencias exactas al ejecutar.
