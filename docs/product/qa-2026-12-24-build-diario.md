# QA física — build Diario del 24/12/2026

Build OWNLEVEL Diario (Release) instalada en el iPhone del PO con main `58be1af` o posterior. Hallazgos de Nacho (PO) con su decisión; cada punto tiene su issue con el criterio de aceptación. Frente y orden en [ROADMAP.md](../../ROADMAP.md) («QA build Diario 24/12»). Este registro no autoriza builds, instalación ni producción; la aceptación física de cada arreglo queda en [#805](https://github.com/IS03/Ownlevel/issues/805).

| # | Issue | Tipo | Pantalla | Qué se ve | Decisión del PO |
| --- | --- | --- | --- | --- | --- |
| 1 | [#883](https://github.com/IS03/Ownlevel/issues/883) | Gusto, decidido | Sesión activa | «Para hoy» (Objetivo + Última vez) repite los valores precargados y lo que ya está en Historial. | Opción 3: quitar el bloque completo. La sugerencia de progresión ([#537](https://github.com/IS03/Ownlevel/issues/537)) tampoco vuelve: el PO la retiró el mismo día ([#907](https://github.com/IS03/Ownlevel/issues/907)). **Revierte D1 de P1.1 ([#872](https://github.com/IS03/Ownlevel/pull/872)).** |
| 2 | [#884](https://github.com/IS03/Ownlevel/issues/884) | Bug visual | Sesión activa | «Ejercicios» queda cortado bajo el encabezado fijo. | Corregir. |
| 3 | [#885](https://github.com/IS03/Ownlevel/issues/885) | Bug visual | Sesión activa | La píldora «Descanso» tapa el nombre del ejercicio de abajo. | Corregir. |
| 4 | [#886](https://github.com/IS03/Ownlevel/issues/886) | Gusto | Inicio › Ahora | «Arrancar rutina · Elegí qué entrenar» se ve pobre frente a la tarjeta previa a [#862](https://github.com/IS03/Ownlevel/pull/862). | Recuperar esa tarjeta para la acción de entrenar. |
| 5 | [#887](https://github.com/IS03/Ownlevel/issues/887) | Gusto | Inicio › Nutrición | Bloque largo; Proteína dos veces; agua dentro de Nutrición. | Calorías + una fila de macros. El agua queda en Inicio como métrica del sistema D9 (Ajustes › Inicio), no como barra fija: se retira la idea 1 de [home-2.0.md](research/home-2.0.md). |
| 6 | [#888](https://github.com/IS03/Ownlevel/issues/888) | Bug visual | Inicio › Esta semana | «Última vez · Hace 6 días: …» corrido, cortado y bajo la barra de pestañas. | Sacarlo de Inicio (Progreso › Músculos ya lo muestra). **El campo de `/home` de [#879](https://github.com/IS03/Ownlevel/pull/879) queda en el servidor sin uso**, no se quita. |
| 7 | [#889](https://github.com/IS03/Ownlevel/issues/889) | Hallazgo | Inicio | El módulo Métricas ya tiene Agua; la barra bajo proteína es un duplicado. | Quitar la barra; el agua solo en Métricas (confirma el 5). |
| 8 | [#890](https://github.com/IS03/Ownlevel/issues/890) | Bug visual | Inicio › Esta semana | Hueco vacío entre el contenido y los puntos del carrusel. | Altura que siga a la página visible, o espaciado previo a Inicio 2.0. |
| 9 | [#891](https://github.com/IS03/Ownlevel/issues/891) | Gusto | Hoja de métrica | Barra «Listo» sobre el teclado aunque la hoja tiene ✓. | Sacarla en las hojas con ✓ propio; revisar las demás. |
| 10 | [#892](https://github.com/IS03/Ownlevel/issues/892) | Bug visual, transversal | `PressFeedback` | El velo champagne queda recortado al borde del contenido. | Velo con outset (~12 pt horizontal, ~8 pt vertical) y radio acorde, sin mover el layout, con token en el adaptador; sin salirse del margen de 16 pt. |
| 11 | [#893](https://github.com/IS03/Ownlevel/issues/893) | Gusto fuerte | Nutrición › Suplementos | Fila suelta con relleno marrón, sin ícono ni dato. | Tarjeta propia con el estado del día como «Tu día», marcar pendiente con un toque con el guardado existente. |
| 12 | [#894](https://github.com/IS03/Ownlevel/issues/894) | Observación de bug | Nutrición › Tu día | Balance «↘ 2.300 kcal» sin comidas cargadas. | Con 0 comidas, «sin dato» (regla de vacío de Inicio 2.0). |
| 13 | [#895](https://github.com/IS03/Ownlevel/issues/895) | Gusto fuerte | Ajustes › Inicio | «Muy compleja de entender». | «Dale así»: nombre + interruptor y «Ordenar» con arrastre; «Ahora» dentro de Entrenamiento; Métricas con nombres; un interruptor de Modo privado; «Balance estimado» a Ajustes › Nutrición; ayudas de una línea; «Restablecer Inicio» al final. |
| 14 | [#896](https://github.com/IS03/Ownlevel/issues/896) | Gusto fuerte | Ajustes › Integraciones | «Muy fea y poco intuitiva». | «Dale así»: grupos por área con ícono + nombre, tocar copia el enlace, una línea de aviso arriba, «Cómo usarlo en Atajos» en hoja, seguridad en una nota al pie; mismos deep links. |

## Estado — 24/12/2026

**Los 14 puntos están en main**, solo Mobile, sin migraciones ni cambios de servidor. Falta la aceptación física de todos: qué probar está en [#805](https://github.com/IS03/Ownlevel/issues/805), para la próxima build Diario.

| PR | Puntos | main |
| --- | --- | --- |
| [#899](https://github.com/IS03/Ownlevel/pull/899) | 2, 3, 6, 8, 10 | `05120f90` |
| [#900](https://github.com/IS03/Ownlevel/pull/900) | 12 | `9682d0ff` |
| [#901](https://github.com/IS03/Ownlevel/pull/901) | 1 | `24ba69c2` |
| [#902](https://github.com/IS03/Ownlevel/pull/902) | 4, 5, 7 | `7d75c732` |
| [#903](https://github.com/IS03/Ownlevel/pull/903) | 9 | `aa060c19` |
| [#904](https://github.com/IS03/Ownlevel/pull/904) | 11 | `789efc86` |
| [#905](https://github.com/IS03/Ownlevel/pull/905) | 13 | `fd445d5e` |
| [#906](https://github.com/IS03/Ownlevel/pull/906) | 14 | `f9d8488a` |

El mismo día, por decisión del PO, salieron también «Te toca», la rotación y la progresión automática ([#907](https://github.com/IS03/Ownlevel/issues/907), [#908](https://github.com/IS03/Ownlevel/pull/908), main `e5caa39f`).

Queda anotado, fuera de estos puntos: en Historial › Día, «Diferencia al objetivo» tiene el mismo problema que tenía Balance cuando no hay comidas.

## Orden de ejecución

1. Bugs visuales: 2, 3, 6, 8, 10, 12.
2. Ajustes de pantallas: 1, 4, 5 + 7 (juntos), 9, 11.
3. Ajustes: 13, 14.

Todo es Mobile, sin migraciones. El 12 se resolvió solo en Mobile. El 6 no toca el servidor.

## Efectos sobre decisiones anteriores

- D1 de P1.1 («Para hoy» unificado, [#872](https://github.com/IS03/Ownlevel/pull/872)) queda revertida por el punto 1; anotado en [training-2.0.md](research/training-2.0.md).
- La idea 1 de Inicio 2.0 (agua bajo proteína, [#862](https://github.com/IS03/Ownlevel/pull/862)) se retira por los puntos 5 y 7; anotado en [home-2.0.md](research/home-2.0.md).
- Días desde el último estímulo ([#879](https://github.com/IS03/Ownlevel/pull/879)) deja de mostrarse en Inicio; el campo de `/home` sigue en producción sin uso.
