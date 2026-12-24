# Tu semana: estudio previo (Entrenamiento 2.0 P2, ideas 8 + 9 + 11)

Fecha: 24/12/2026. Base: `29482f40`. Estado: **alternativa A integrada el 24/12/2026** ([PR #919](https://github.com/IS03/Ownlevel/pull/919) y [PR #921](https://github.com/IS03/Ownlevel/pull/921)); B sin decidir y sin QA física. Este documento no autoriza migraciones, cambios de servidor ni builds. Origen: ideas 8, 9 y 11 y decisiones D4 y D6 de [training-2.0.md](../research/training-2.0.md).

# Idea

Responder tres preguntas en un solo lugar, Progreso › Músculos:

- **Series por grupo (8):** cuántas series de trabajo llevó cada grupo esta semana, al lado de tu promedio.
- **Tu semana (9):** sesiones, series, duración y récords de la semana.
- **Objetivo de sesiones (11):** un número opcional que elige la persona. Vacío de fábrica.

Todo es conteo de lo registrado. Nada cambia la rutina ni sugiere carga, reps o qué entrenar.

## Problema

- Músculos dice **cuándo** fue la última vez de cada grupo, pero no **cuánto** se trabajó.
- El cuánto ya existe en Progreso › Entrenamiento con el período en Semana («Qué trabajaste»), al final de una pantalla larga. Compara contra una sola semana, que puede haber sido atípica.
- El informe semanal existente («Semanas y días») recorre los últimos tres meses civiles completos. La semana en curso nunca está ahí.
- Hoy no se puede anotar cuántas veces por semana se quiere entrenar.

## Valor

- Ver en segundos qué grupos llevan series y cuáles no, contra lo propio y no contra un ideal.
- Una referencia de cuatro semanas, menos sensible a una semana rara.
- Un objetivo propio a la vista, sin rachas ni avisos.

## Flujo ideal

1. Progreso › Músculos abre en **Esta semana**. Un control segmentado permite pasar a **Semana pasada**.
2. Arriba, una línea: «3 sesiones · 48 series · 2 h 30 min». Debajo, «Hasta hoy, jueves» si la semana sigue abierta. Los récords aparecen solo si hubo.
3. La lista es la misma de hoy, con un dato más por fila:

   | Fila | Derecha |
   |---|---|
   | **Espalda** · promedio 12,5 por semana | **8 series** · hace 2 días |
   | **Hombros** · promedio 6 por semana | **0 series** · hace 9 días |

4. **Objetivo semanal** es una fila con menú nativo: «Sin objetivo» o un número. Con objetivo, la línea de arriba dice «3 sesiones · objetivo 4».
5. «Ver detalle» abre Progreso › Entrenamiento en esa misma semana. No se copian sus gráficos.

## Definiciones

| Concepto | Regla |
|---|---|
| **Semana** | Lunes a domingo, en `America/Argentina/Cordoba`, también de viaje. Es la regla vigente (`mondayOfIsoDate`, `todayInCordoba`) |
| **Fecha de una sesión** | La de su día registrado (`day_logs.log_date`), no la hora de cierre. Si cruza la medianoche, cuenta entera en su día registrado |
| **Semana en curso** | De lunes a hoy, siempre marcada como parcial. El domingo sigue abierta; se cierra el lunes |
| **Serie de trabajo** | Completada, que no sea calentamiento (`completedWorkSet`), dentro de una sesión terminada. Una serie vieja sin tipo cuenta como trabajo |
| **Lo que no cuenta** | Series sin completar, sesiones en curso y descartadas |
| **Grupo principal** | `grupo_muscular_snapshot`: el grupo del ejercicio guardado en la sesión. Cada serie suma en un solo grupo. Cambiar el ejercicio después no mueve semanas viejas |
| **Músculo específico** | `muscle_group_label_snapshot` («Abductores») es un detalle y nunca reemplaza al grupo. Los secundarios quedan para F4 (D4) |
| **Sin grupo** | Se muestra como «Sin grupo», al final. No se adivina por el nombre |
| **Cardio** | No es una fila de Músculos. Sus sesiones y series sí están en el total, como hoy; si las hay, una nota lo aclara |
| **Sesión para el objetivo** | Cada sesión terminada, también las de cardio. Dos el mismo día son dos, igual que en Inicio y al terminar |
| **Día entrenado** | Fecha con al menos una sesión. Es otro conteo y no se mezcla |
| **Récord** | El que ya calcula Progreso, contra el historial anterior a la semana. Uno por ejercicio |

### Referencia de cuatro semanas cerradas

- Son las **cuatro semanas completas anteriores a la que se mira**, 28 días. La semana mirada nunca entra en su propia referencia.
- Es el promedio: series de esas cuatro semanas dividido cuatro, con un decimal como máximo.
- Una semana sin entrenar dentro del tramo vale cero y se cuenta. Es un cero registrado, no un dato que falta.
- **Aparece solo si hay alguna sesión en la primera de esas cuatro semanas o antes, dentro de lo leído.** Si no, «Todavía sin referencia». Quien arrancó hace dos semanas no recibe ceros inventados. Tras una pausa larga puede tardar en volver a aparecer: se prefiere no mostrarla a mostrar una mala.
- **Semana parcial:** se muestran los dos números y la marca «Hasta hoy». Sin diferencia, porcentaje, flecha ni «te faltan». La comparación directa queda para semanas cerradas.
- Si falla la lectura, no se muestra cero: se avisa y se puede reintentar.

### Objetivo

- Vacío de fábrica. El menú ofrece «Sin objetivo» y de 1 a 14. El 14 es el límite del selector, no una recomendación.
- Se muestra solo en la semana en curso. No se guarda historia: aplicar el objetivo de hoy a semanas viejas sería reescribirlas.
- Superarlo se lee «5 sesiones · objetivo 4». No llegar no genera mensaje, color ni aviso.

## MVP

Dos entregas, solo Mobile:

1. **La semana en Músculos:** resumen, series por grupo, promedio y semana pasada.
2. **Objetivo opcional:** preferencia local por cuenta, visible en Músculos.

## Después

- Comparar contra el **mismo tramo** (lunes a jueves contra lunes a jueves) y mostrar el rango en vez del promedio. Pide servidor: alternativa B.
- Mostrar el objetivo junto al número de Inicio › Esta semana.
- Que el aviso «Resumen semanal» abra esta vista. Es trabajo de Avisos ([#723](https://github.com/IS03/Ownlevel/issues/723)).
- Músculos secundarios, con F4 y sin duplicar series.

## Datos necesarios

### Qué hay hoy

| Dato | Dónde | Sirve para |
|---|---|---|
| Sesiones, ejercicios y series | `workout_sessions`, `workout_session_exercises`, `workout_sets`; la fecha sale de `day_logs` | Todo el estudio |
| Tipo de serie | `workout_sets.set_kind` | Dejar afuera el calentamiento |
| Totales, series por grupo y récords de un período | `GET /progress/training` (`trainingDto`, `trainingStoryDto`) | Semana, promedio y récords |
| Referencia elegida | `compareFrom` y `compareTo` en esa misma ruta; vuelve en `story.muscles[].previousSets` y `summary.comparisons.*.previous` | Las cuatro semanas |
| Sesiones por día | `GET /training/history/days` (`fetchTrainingHistoryMonth`) | Saber si la referencia alcanza |
| Última vez de cada grupo | `GET /training/history/exercises` y `muscleRecency` | La lista actual de Músculos |
| Resumen semanal de Inicio | `buildWeeklyTrainingSummaries`, dentro de `/home` | Sesiones, series y minutos de Inicio |
| Preferencia por cuenta | `AccountPreferences`, como `load-step-storage.ts` | El objetivo |

**La referencia no necesita servidor.** Pedir la semana con las cuatro anteriores como comparación devuelve los totales de 28 días, también por grupo. Se comprobó con el motor actual y datos ficticios: 3 series por semana dieron 3 y 12. El contrato acepta una referencia más larga que el período. Mobile divide por cuatro y **no usa** el cambio que calcula el servidor, porque compara 28 días contra una semana.

### Diferencias que aparecieron al leer el código

| Hallazgo | Consecuencia |
|---|---|
| **Inicio todavía muestra «Series por grupo».** [#888](https://github.com/IS03/Ownlevel/issues/888) sacó solo «Última vez»; la línea de [#862](https://github.com/IS03/Ownlevel/pull/862) sigue en `home-week.tsx` | Si los grupos salen de Inicio, falta sacar esa línea. Decisión 4 |
| Esa línea agrupa por músculo específico si existe (`muscleGroupName`); Progreso agrupa por grupo principal | La misma semana puede dar listas distintas. Tu semana usa Progreso, no `/home` |
| «Última vez» exige el ejercicio completado y usa el grupo de su última sesión. Las series cuentan aunque el ejercicio no se haya marcado y usan el grupo de cada sesión | Una fila podría decir «4 series» y «hace 9 días». Hay que resolverlo antes de unirlas: con series en la semana, la última vez no puede ser anterior a ella |
| Una duración que falta suma 0 en `summary.minutes` | Reusar la regla de Entrenamiento: «Duración incompleta», no un total parcial |

### Qué cambiaría

- **Mobile:** la pantalla de Músculos, un modelo puro para semana y referencia, y una preferencia local.
- **Lecturas:** Músculos pasa de una a dos, más el calendario de dos o tres meses. Sale de cachés compartidas cuando ya se leyó.
- **Servidor, base y Web:** nada en el MVP.

## Riesgos

- **Leer el promedio como meta.** Se llama «promedio», nunca «ideal», «mínimo» ni «te falta».
- **Culpa por el cero.** Los grupos sin series van en el mismo tono que el resto.
- **Demasiado en una fila.** Si nombre, series, promedio y última vez no entran con texto grande, el promedio pasa al detalle de la fila.
- **Peso de la lectura.** `/progress/training` lee todo el historial. Medir antes de integrar; si Músculos se siente lento, la salida es B.
- **Series no equivalentes.** Diez series no dicen esfuerzo ni recuperación. No se suman kilos entre ejercicios.
- **Cambios posteriores.** Corregir o descartar una sesión cambia su semana y los promedios que la incluyen. Es correcto, y hay que releer después de esas escrituras.
- **El objetivo local se pierde** al reinstalar y no se comparte entre dispositivos.

## Fuera de alcance

- Volver a poner grupos musculares en Inicio.
- Cambiar la rutina, sugerir ejercicios, cargas, reps o días, y volver a «Te toca» (D-C, 24/12/2026).
- Rachas, medallas, colores de alarma, porcentaje de recuperación y volumen óptimo.
- Avisos nuevos y cambios en los existentes.
- Rehacer «Últimos 3 meses» ([#714](https://github.com/IS03/Ownlevel/issues/714)) o «Semanas y días».
- IA, bloques, descargas, Web y Apple Watch.

## Encaje con OWNLEVEL

| Pantalla | Qué responde | Qué cambia |
|---|---|---|
| Progreso › Músculos | Cuánto y cuándo, por grupo, esta semana | Se amplía |
| Progreso › Entrenamiento | El detalle de cualquier período | Nada; es el destino de «Ver detalle» |
| Últimos 3 meses (#714) | Tres meses civiles cerrados | Nada |
| Semanas y días | Semanas dentro de esos tres meses | Nada |
| Inicio › Esta semana | Cuántas veces entrené | Nada en el MVP, salvo la decisión 4 |
| Avisos | Recordar mirar | Nada |

El diseño usa filas nativas, un segmentado con Liquid Glass y un menú. Sin tarjetas nuevas, gráficos ni párrafos de ayuda.

## Alternativas

| | A. Ampliar Músculos | B. A más una lectura semanal del servidor | C. Pantalla nueva «Tu semana» |
|---|---|---|---|
| Qué es | Semana, promedio y objetivo en la pantalla que ya existe | Lo mismo, con cada una de las cinco semanas por separado: mismo tramo y rango | Pantalla propia, con objetivo e historia en la base |
| Costo | Chico a medio | Medio | Alto |
| Migración | No | No | Sí: tabla del objetivo con RLS y borrado de cuenta |
| Mobile | Músculos, un modelo y una preferencia | Lo de A más contrato y lectura de respaldo | Pantalla, navegación y edición del objetivo |
| Servidor | Nada | Campo opcional en `/progress/training`, pedido por parámetro, sin consultas nuevas | Lectura y escritura nuevas |
| Web | Nada | Nada | Nada visible, pero comparte la tabla |
| Riesgo | Bajo: peso de la lectura y filas cargadas | Medio: contrato y despliegue antes que la app | Alto: repite Músculos y Entrenamiento |
| Contra | La semana en curso se lee contra un promedio completo | Depende de un despliegue | Más superficie para el mismo dato |

En B el campo tiene que ser pedido: las apps instaladas rechazan claves que no conocen.

**Recomendación: A, en dos entregas.** Usa datos y rutas que ya están, no toca servidor y deja un solo lugar para los grupos. B se decide después de usarla, si el promedio confunde a mitad de semana o la lectura resulta lenta. C no se justifica hoy.

### Decisiones del PO (24/12/2026)

1. Va la alternativa A, en dos entregas. B se decide después de usarla.
2. El objetivo cuenta sesiones, no días.
3. El objetivo se guarda solo en el teléfono, por cuenta, como el paso de carga.
4. Los grupos musculares salen de Inicio por completo ([PR #917](https://github.com/IS03/Ownlevel/pull/917)).

### Cómo quedó, frente a este estudio

- «Todavía sin referencia» aparece una sola vez, junto al resumen, porque vale para toda la lista.
- Si hay series en la semana y la última vez guardada es anterior, la fila dice «Esta semana» o «La semana pasada».
- La fila perdió la cantidad de ejercicios y la fecha corta para hacer lugar.
- El cálculo de la ruta tardó 61 ms de mediana con tres años de historial ficticio (626 sesiones), sin contar base de datos ni red. Falta medirlo con el historial real en el iPhone.

## Dónde entra en roadmap

Entrenamiento 2.0, P2. La alternativa A está en main y espera la próxima build Diario. No adelanta F2.2b, F3 ni F4, y no autoriza la etapa 2 de [rango de repeticiones](training-p2-rep-range-load-step.md).
