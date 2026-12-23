# Progreso › Nutrición: portada, historial agrupado (N1) y comparación A/B (N2)

Issue [#724](https://github.com/IS03/Ownlevel/issues/724). Base: main `7c868879`. Decisiones del PO del 22/12/2026. Solo iOS: sin backend, migraciones ni dependencias nuevas.

## Decisiones vigentes

| ID | Decisión |
|---|---|
| D1 | «Miralo por partes» es una grilla de líneas finas, sin relleno, con el valor real de cada tema. Macros deja de decir «P · C · G». |
| D2 | Agrupación inicial según el rango: hasta 3 semanas, Día; alrededor de un mes, Semana; desde 3 meses, Mes con semanas adentro. Selector Día · Semana · Mes como segmentado Liquid Glass compacto ([regla de selectores](../research/design-2.0.md)). |
| D3 | Semanas (lunes a domingo) y meses de calendario se agregan en la app desde los días: solo días cerrados, solo valores presentes, denominador a la vista. Las semanas del borde se recortan y se nombran con sus fechas reales. No se reusan los bloques de evolución de 7/31 días. |
| D4 | En A/B se restan solo promedios por día, cada uno con su denominador. Conteos y acumulados van lado a lado, sin restar. Las barras se emparejan por posición relativa solo con igual largo y granularidad; si no, dos series separadas en la misma escala. Se avisa si el objetivo cambió. |
| D5 | «Iguales» es un día dentro de ±5 % del objetivo de calorías de ese día. «Neutros» usa el mismo margen sobre el gasto estimado de ese día. |

**Cambio respecto del 14/12/2026:** aquella decisión (D3 en el issue) pedía cero exacto, sin tolerancias. D5 la reemplaza en la app iOS y, desde el 23/12/2026, también en el servidor y la Web.

## Reglas de datos

- No hay objetivo de carbohidratos ni de grasas: no se muestra ni se deduce.
- El reparto de macros (4/4/9 kcal por gramo) se muestra solo por día, y solo si los tres nutrientes están completos ese día. El del período mezclaría denominadores distintos.
- Hoy se ve aparte y no entra en ningún agregado. Un día sin dato no es cero.
- El filtro cambia los registros visibles, nunca los promedios.

### Umbrales de D2

| Días del rango | Agrupación inicial |
|---|---|
| 1 a 21 | Día |
| 22 a 88 | Semana |
| 89 o más | Mes |

El corte en 89 es el largo mínimo de tres meses de calendario. Los dos meses, que D2 no nombra, quedan en Semana.

### Margen de D5

Constante `NUTRITION_MATCH_TOLERANCE = 0.05` en `src/lib/nutrition/match.ts`.

- Usa la diferencia guardada de cada fecha y el objetivo (o gasto) de esa misma fecha. El borde del 5 % cuenta como igual.
- Sin objetivo o sin gasto, el día no es comparable y no entra en ningún grupo.
- Desde el 23/12/2026 el servidor, la Web y la app comparten la regla (`src/lib/nutrition/match.ts`): `exactTargetDays` y `neutralDays` conservan el nombre en la API y cuentan ±5 %, borde incluido. Hasta entonces contaban cero exacto.

## Estado al 23/12/2026

N1 ([#858](https://github.com/IS03/Ownlevel/pull/858)) y N2 ([#859](https://github.com/IS03/Ownlevel/pull/859)) están integradas en main. Falta la prueba en el iPhone.

En el gráfico de la portada, A y B comparten las barras si duran lo mismo y tienen los mismos cortes. El selector «A | B» de abajo elige de qué período son la fecha, las comidas y las etapas que se abren.

## Punto de partida (antes de N1 y N2)

[#753](https://github.com/IS03/Ownlevel/pull/753) y [#755](https://github.com/IS03/Ownlevel/pull/755) ya integraron la grilla sin relleno, el historial agrupado y la comparación en Proteína, Objetivos, Macros y Balance. La agregación de la app tiene test de paridad con el servidor. N1 y N2 completan lo que sigue.

**N1**
1. Macros muestra «P · C · G» en vez de un valor.
2. Los umbrales de agrupación son 14 y 62 días.
3. No hay reparto de macros por día.
4. El cambio Día · Semana · Mes reemplaza la lista de golpe.

**N2: límites de la comparación actual que se corrigen**
1. En la portada, la diferencia solo se escucha con VoiceOver.
2. Esa diferencia resta promedios ya redondeados.
3. La portada llama «Anterior» a B aunque no sea el período anterior.
4. «Qué datos hay» ignora B.
5. En la portada, la cobertura de B es una frase y no un dato comparable.
6. El gráfico de la portada nunca empareja barras, aunque los períodos coincidan.
7. La portada no avisa si el objetivo cambió, y el acumulado no explica por qué no se resta.
8. «Exacto» y «Balance cero» cuentan solo el cero exacto.

El selector de registros A/B existe, pero como fichas con texto largo: pasa a segmentado de vidrio «A | B».

El servidor ya tiene `alignNutritionComparisonBuckets` (`src/lib/nutrition/report-chart-core.ts`), que usa la Web. No sirve sin cambios: recorta al período más corto en vez de separar las series, y agrupa en los bloques de 7/31 días que D3 descarta. Se alinea en la app, sin tocar esa función.

## Fuera de alcance

Web, API, base de datos, tokens globales, objetivos nuevos de macros, predicciones de peso y juicios sobre superávit o déficit.

## QA

Física, en la próxima build Diario. Lista en [#805](https://github.com/IS03/Ownlevel/issues/805).
