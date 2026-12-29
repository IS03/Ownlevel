# Rango de repeticiones y paso mínimo de carga: estudio previo (Entrenamiento 2.0 P2, ideas 7 + 12)

Fecha: 24/12/2026. Base: `f9d8488a` más [#908](https://github.com/IS03/Ownlevel/pull/908). Estado: **alternativa B elegida por el PO el 24/12/2026. Etapa 1 en main ([#914](https://github.com/IS03/Ownlevel/pull/914)), sin QA física; etapa 2 autorizada por el PO el 29/12/2026 e implementada en [#994](https://github.com/IS03/Ownlevel/issues/994), con la migración sin aplicar en remoto**. Aplicarla pide autorización aparte. Origen: ideas 7 y 12 y decisión D3 de [training-2.0.md](../research/training-2.0.md).

# Idea

Dos ajustes opcionales por ejercicio, que elige la persona:

- **Rango de repeticiones:** «8–10» en vez de un número único. El número que precarga la sesión sigue siendo uno.
- **Paso mínimo de carga:** cuánto suman y restan los botones − y + en ese ejercicio. De fábrica es 2,5 kg para todos.

Ninguno cambia un valor por su cuenta.

## Problema

- El objetivo de reps es un número único. Quien trabaja «8 a 10» tiene que elegir uno y acordarse del otro.
- El paso es el mismo para todo. En una mancuerna que salta de 2 en 2 o una polea de a 5, los botones − y + dan cargas que no existen y hay que escribir a mano.
- La idea original traía «doble progresión»: al llegar al techo, la app sugería subir la carga. Eso choca con D-C (24/12/2026) y queda afuera.

## Valor

- **Paso:** ahorra tipeo en cada serie, todos los días. Es la mejora más frecuente de las dos.
- **Rango:** el plan dice lo que la persona de verdad busca, y la decisión de «Próxima vez» se toma con el dato a la vista.

## Flujo ideal

1. En la rutina, «Objetivos» del ejercicio suma una fila opcional **Rango**, vacía de fábrica. Se elige mínimo y máximo.
2. La sesión arranca igual que hoy: peso y reps salen de lo cargado en la rutina. El rango se lee al lado del objetivo («60 kg × 8–10»).
3. Los botones − y + usan el paso del ejercicio. El paso se cambia desde el menú del ejercicio.
4. Al terminar, la persona decide con «Próxima vez», como hoy. Si no toca nada, la próxima sesión es idéntica.

### Encaje con D-C

| Regla | Cómo se cumple |
|---|---|
| La sesión arranca con lo cargado | La precarga sigue siendo el objetivo único. El rango no participa |
| Solo «Próxima vez» cambia el plan | Llegar al techo no escribe nada ni abre avisos |
| La sugerencia automática no vuelve | Sin mensajes del tipo «ya podés subir». El rango es un dato que la persona cargó |
| El paso no prescribe | Solo define cuánto mueve cada toque en − y + |

## MVP

**Etapa 1, paso por ejercicio.** Solo Mobile, guardado en el dispositivo por cuenta, como la calculadora de discos. Sin servidor.

**Etapa 2, rango por ejercicio de la rutina.** Mínimo y máximo opcionales, visibles en el editor de la rutina, en Preparar sesión y en la sesión. Pide migración y contrato, los dos aditivos.

## Después

- Pasar el paso al servidor si hace falta en más de un dispositivo.
- En «Próxima vez», un atajo que la persona toca: «Sumar un paso y volver a 8». Cambia la rutina recién al terminar la sesión, por el camino actual de «Tomar resultado de hoy». Necesita su propia decisión del PO.
- Rango por serie, si alguien arma series con rangos distintos.

## Datos necesarios

### Qué hay hoy

| Dato | Dónde vive | Límite |
|---|---|---|
| Reps objetivo | `routine_exercise_sets.target_reps`, un entero por serie | 0 a 1000, puede faltar |
| Reps de la sesión | `workout_sets.target_reps` y `actual_reps`, copiadas al arrancar | Igual |
| Sugerencia del ejercicio | `exercises.reps_sugeridas` y `peso_sugerido`; se usan si la rutina no trae valor | Un solo número |
| Decisión para la próxima | `routine_exercises.next_adjustment`, un recordatorio | No mueve valores |
| Paso | `SET_STEPS` en `active-session-model.ts`: 2,5 kg, 1 rep, 5 s | Fijo en la app |
| Discos disponibles | Dispositivo, por cuenta (`plates-storage.ts`) | Una sola barra |
| Texto de un rango | `repsGoalLabel` en `session-today-model.ts` ya escribe «8–10» | El contrato manda un número |

No existe ningún mínimo, máximo ni paso guardado en la base.

### Qué cambiaría

**Paso (etapa 1).** Una preferencia local: ejercicio, paso y unidad. La unidad importa porque el campo de carga guarda kilos, segundos o lingotes según la modalidad. Si la modalidad cambia y la unidad ya no coincide, se usa el paso de fábrica. Sin migración ni contrato.

**Rango (etapa 2).**

- `routine_exercises`: `target_reps_min` y `target_reps_max`, enteros opcionales. Los dos o ninguno, con mínimo ≤ máximo.
- `workout_session_exercises`: los mismos dos valores como foto del momento, para que una sesión vieja no cambie si después se edita la rutina.
- Contrato: campos opcionales que solo se devuelven a quien los pide, con un parámetro como `setKinds=1`. Las apps instaladas rechazan claves que no conocen, así que mandarlos siempre las rompería.
- Al guardar, un campo ausente significa «no lo toques» y un nulo explícito significa «sacalo».

**Por qué en el ejercicio de la rutina y no en cada serie.** Guardar un ejercicio borra y vuelve a crear sus series. Una columna en las series se perdería con cada guardado de la Web o de una app vieja, salvo que se corrijan todas las funciones que las escriben, como pasó con el tipo de serie en #537. La fila de `routine_exercises` se actualiza campo por campo: un cliente que no conoce el rango no lo borra.

**Funciones que habría que ampliar:** las dos que inician una sesión (copiar la foto), guardar la plantilla, duplicar una rutina, sumar un ejercicio a la rutina al terminar y la lectura del detalle. Antes de la migración hay que revisar también la importación de planes.

### Impacto

| | Etapa 1, paso | Etapa 2, rango |
|---|---|---|
| Mobile | Preferencia, menú del ejercicio y botones − y + | Editor de rutina, Preparar sesión y sesión |
| Servidor | Nada | Contrato opcional y funciones de la base |
| Migración | No | Sí, aditiva y sin tocar datos existentes |
| Web | Nada | Sin interfaz nueva; sigue mostrando el número único y no pierde el rango |
| Análisis y récords | Nada | Nada: siguen usando el objetivo único y lo realizado |

## Riesgos

- **El objetivo puede quedar fuera del rango.** «Tomar resultado de hoy» guarda lo realizado: 12 reps con un rango 8–10 es válido. No hay que corregirlo ni rechazarlo; se muestran los dos datos.
- **Dos números para lo mismo.** Hay que dejar claro que la sesión precarga el objetivo y que el rango es la referencia. Si confunde en el boceto, frenar.
- **La sugerencia vuelve por la ventana.** Un aviso de «llegaste al techo» sería progresión automática con otro nombre.
- **El paso local se pierde** al reinstalar la app, y no se comparte entre dispositivos. Es el mismo trato que la calculadora.
- **Paso y discos pueden no coincidir.** Un paso de 1 kg con discos que no lo permiten es decisión de la persona. No se deduce uno del otro.
- **Series por tiempo, calentamiento y peso corporal.** El rango es solo para series por reps. En tiempo no se ofrece y en calentamiento no se muestra.
- **Pérdida silenciosa.** La etapa 2 necesita pruebas de que un guardado desde la Web o desde una app vieja conserva el rango.

## Fuera de alcance

- Doble progresión, avisos al llegar al techo y cualquier cambio automático de carga o reps.
- Recomendaciones de carga, IA, esfuerzo percibido o RIR.
- Interfaz nueva en la Web y Apple Watch.
- Migrar rutinas existentes o inventarles un rango.
- Bloques, descargas y objetivos semanales.

## Encaje con OWNLEVEL

- **Lógica determinista:** dos números elegidos y una suma.
- **Dato ausente no es cero:** sin rango se ve el número de siempre; sin paso, el de fábrica.
- **Historial estable:** la sesión guarda la foto del rango.
- **Diseño:** filas nativas con el valor a la derecha y selector que se abre, sin tarjetas nuevas ni texto de ayuda largo.

## Alternativas

| | A. Solo el paso, local | B. Por etapas: paso local y después rango en la rutina | C. Todo junto en el servidor, rango por serie |
|---|---|---|---|
| Qué resuelve | El tipeo de cada serie | El tipeo primero y el plan «8–10» después | Todo, con rangos distintos por serie |
| Costo | Chico | Chico y después medio | Alto |
| Migración | No | Solo en la etapa 2 | Sí, en series, ejercicios y sesiones |
| Riesgo | Bajo | Bajo; el de datos queda aislado en la etapa 2 | Alto: toca todas las funciones que reescriben series |
| Contra | Deja afuera el rango | Dos entregas | Más superficie para un caso poco común |

**Recomendación: B.** La etapa 1 da valor en cada serie, no toca el servidor y se puede probar en la build Diario. La etapa 2 se decide después de usarla, con el riesgo de datos aislado en un solo lugar. C solo se justifica si hace falta un rango distinto en cada serie.

### Decisiones del PO

1. ¿Va la alternativa B? **Sí**, 24/12/2026, solo la etapa 1 por ahora.
2. ¿El paso puede vivir solo en el dispositivo, como la calculadora de discos? **Sí**, 24/12/2026, por cuenta.
3. ¿Un solo rango por ejercicio alcanza? **Sí**, 29/12/2026.

## Etapa 2, como quedó

- **Dónde se elige:** Objetivos del ejercicio, fila «Rango de reps» debajo de las series. Se abre con dos ruedas, como Descanso. «Sin rango» de fábrica; los dos extremos o ninguno.
- **Dónde se lee:** en Preparar sesión («60 kg × 8–12») y en la sesión, al lado de la serie pendiente («Serie 1 de 3 · 8–12 reps»). No se muestra en calentamiento ni en ejercicios por tiempo.
- **Series con objetivos distintos, o un objetivo fuera del rango:** se dicen los dos («60 kg × 14 · rango 8–12»). No se corrige ninguno.
- **Contrato:** `repsRange` en los objetivos (ausente conserva, `null` borra) y `repsRangeSnapshot` en la sesión, solo con `repsRange=1`. Si el servidor no lo manda, la app no ofrece la fila.
- **Base:** `target_reps_min` y `target_reps_max` en `routine_exercises`, con su foto `_snapshot` en `workout_session_exercises`. Migración `20261229210000_training_rep_range_expand.sql`, con rollback.
- **Orden de salida:** primero la migración, después el servidor, después la app. Al revés, la app nueva no puede abrir la rutina.

## Dónde entra en roadmap

Entrenamiento 2.0, P2. La etapa 1 puede entrar en un frente de pulido Mobile posterior a la próxima build Diario. La etapa 2 pide su propia autorización de migración y sigue EXPAND → ADOPT → OBSERVE → CONTRACT. No adelanta F2.2b, F3 ni F4.
