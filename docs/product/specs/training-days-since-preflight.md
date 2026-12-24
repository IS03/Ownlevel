# Días desde el último estímulo por grupo: preflight y freno (P1.2a, idea 4)

Fecha: 23/12/2026. Estado: **resuelto**. El PO autorizó la opción B el 23/12/2026 («Autorizo el campo») y quedó integrada en [#879](https://github.com/IS03/Ownlevel/pull/879), main `54966d6c`, con la API desplegada en producción. Falta la QA física ([#805](https://github.com/IS03/Ownlevel/issues/805)).

Lo que sigue es el análisis original, previo a la decisión. Dos precisiones de lo implementado: un grupo sin registro en las ocho semanas se muestra como sin registro reciente, nunca 0; y un test compara el resultado con el de Progreso › Músculos.

## Qué se pidió

Por grupo muscular, los días desde la última sesión que lo trabajó, donde ya se ven los grupos de la semana (Inicio, «Esta semana»). Condición: sin GET nuevo en Inicio; si no hay fuente sin consulta nueva, frenar.

## Por qué se frena

La app no recibe hoy esa fecha en ninguna lectura de Inicio, y agregarla exige ampliar la respuesta de `/home`. Eso es servidor, y al integrarse en main se despliega. El encargo dice «nada en producción».

| Fuente revisada | Qué trae | Sirve en Inicio |
|---|---|---|
| `/home`, `week.summary.muscleGroups` (`apps/mobile/src/home/home-week.tsx:93`) | Series por grupo de la semana actual, sin fechas | No: un grupo ausente solo significa «esta semana no» |
| Historial de sesiones, `recent` (`apps/mobile/src/home/home-data.ts:23`) | Sesiones sin grupos musculares | No |
| #639, `muscleRecency` (`apps/mobile/src/progress/muscle-recency.ts`) | Última fecha por grupo, de todo el historial | Sigue vigente, pero sale de `/training/history/exercises`: sería un GET nuevo |
| Datos guardados para los avisos (`apps/mobile/src/notices/notices-lifetime.tsx:62`) | La misma fecha, de la última vez que se abrió Músculos o Historial | No: tras entrenar queda vieja y contaría días de más |

**La idea ya está resuelta en Progreso › Músculos** (#639): «Hoy», «Ayer», «Hace N días» o «Sin series todavía», sin colores de alarma ni recuperación. Lo que falta es solo mostrarla en Inicio.

## El hallazgo que abarata la opción B

La consulta que arma `/home` ya lee **ocho semanas** de sesiones con ejercicios, grupo y series (`src/lib/phase2/training-robust.ts:1211`), y devuelve solo la semana actual. La última fecha por grupo se puede calcular de esas filas, sin otra consulta a la base ni otro GET.

## Alternativas

| | A. Acceso a Músculos | B. Campo nuevo en `/home` | C. Leer la fuente de #639 en Inicio |
|---|---|---|---|
| Qué se ve | Los grupos de la semana abren Progreso › Músculos | «Pecho hace 3 días» en Inicio | Igual que B, con todo el historial |
| Costo | Mínimo, solo Mobile | Chico: campo opcional en el contrato, cálculo puro y UI | Medio |
| Lecturas | Ninguna nueva | Ninguna nueva | Un GET más por Inicio, sobre todo el historial |
| Servidor | No | Sí, aditivo | No |
| Migración | No | No | No |
| Riesgo | Ninguno relevante | Bajo; la ventana llega a ocho semanas | Rompe la regla de Inicio |

## Recomendación

**B**, en dos PR como se hizo con `dayType`: primero el campo opcional en `/home`, después la UI.

Contrato propuesto: `training.week.data.muscleLastDates`, una lista de `{ group, lastDate }` más `since`, el primer día leído.

- Cuenta un grupo si tuvo al menos una serie de trabajo completada, con el mismo criterio que el resumen semanal.
- Un grupo sin series en la ventana no aparece en la lista. La UI dice «Sin series desde el [fecha]» o lo omite; nunca 0 ni «hoy».
- Campo ausente (servidor anterior) o lectura fallida: Inicio queda como está.
- Antes de implementarlo, comprobar que los nombres de grupo coincidan con los de #639: `/home` usa la etiqueta guardada en cada sesión y #639 la del ejercicio.
- Texto neutro: días desde la última serie registrada. Sin colores, sin recuperación, sin «listo para entrenar».

Mientras tanto, A se puede sumar en cualquier momento; no la hice porque cambia el alcance pedido.

## Decisión (tomada el 23/12/2026: sí)

¿Se autoriza el campo aditivo en `/home` (opción B), con su despliegue al integrarlo?

## Estado (24/12/2026): Inicio ya no lo usa

Por decisión del PO tras la QA de la build Diario ([#888](https://github.com/IS03/Ownlevel/issues/888)), la línea «Última vez» salió de Inicio › Esta semana: Progreso › Músculos ya muestra esa información. El campo `muscleLastDates` de `/home` queda en el servidor, aditivo y sin uso; Mobile lo ignora.
