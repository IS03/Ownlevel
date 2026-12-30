# Identidad cromática: relevamiento y propuesta de comparación

Frente 05 · [#1013](https://github.com/IS03/Ownlevel/issues/1013) · 30/12/2026 · solo Mobile iOS.

**Estado: ronda 1 entregada (30/12/2026); espera que el PO elija finalistas.** Resultado en [§7](#7-ronda-1-resultado). Este documento no cambia código, tokens ni temas, y no elige paleta. Los valores de §6 y §7 son provisionales, no tokens.

## 1. Conclusiones

1. **La identidad global se puede cambiar desde dos archivos.** La paleta de marca (`docs/brand/ownlevel-marca/tema/tokens.ts`) y el resplandor de fondo (`apps/mobile/src/design-system/atmosphere.ts`). Las cuatro pestañas heredan de ahí, sin editar cada pantalla.
2. **El negro se siente uniforme por una causa medible.** En oscuro el fondo es casi negro y neutro (#09090B), la tarjeta apenas se separa de él (1,12:1) y el único degradado es un resplandor chico en la esquina superior derecha, el mismo en las cuatro pestañas.
3. **Separar Sistema/Claro/Oscuro de la paleta es viable**, sin dependencias ni cambios de servidor. Requiere ampliar el proveedor de tema y migrar 19 archivos de pantalla que hoy leen la paleta fija.
4. **Recomendación:** comparar primero las cuatro direcciones solo en oscuro, con el mismo acento champagne. Elegir una como identidad única y decidir después si vale la pena ofrecer más paletas.

## 2. Tokens actuales

| Rol | Oscuro | Claro |
| --- | --- | --- |
| Fondo | #09090B | #F3F1EC |
| Tarjeta | #18181B | #E9E3D6 |
| Elevado | #27272A | #DFD8C8 |
| Texto / secundario | #F4F4F5 / #9F9FA9 | #18181B / #5A5A62 |
| Acento (texto e íconos) | #C9B68A | #705F36 |
| Acción (relleno) | #C9B68A | #C9B68A |
| Resplandor (fuera de la marca) | rgb 42,39,32 | rgb 228,222,201 |

Recorrido: `tema/tokens.ts` → `packages/brand` → `design-system/tokens.ts` (roles) → `useOwnlevelTheme().colors`, que usan 296 archivos.

- El resplandor, la banda y la luz de los campos **no son tokens de marca**: viven en `atmosphere.ts`, marcados como «pendiente de revisión de marca». IDENTIDAD.md tampoco los tiene en su tabla de color. Si se aprueba una dirección, deberían pasar a la paleta.
- La Web no importa `packages/brand`, así que cambiar estos valores no la altera. `tema/theme.css` repite los valores a mano y habría que mantenerlo igual.

### Separación entre capas (contraste medido)

| | Oscuro | Claro |
| --- | --- | --- |
| Fondo → resplandor (en su punto más intenso) | 1,34 | 1,19 |
| Fondo → tarjeta | 1,12 | 1,13 |
| Tarjeta → elevado | 1,19 | 1,11 |

La separación es parecida en los dos modos. Lo que cambia es el matiz: en claro todas las capas son cálidas; en oscuro son grises neutros sobre casi negro.

## 3. Fondos y degradados de las cuatro pestañas

| Pestaña | Fondo | Propio de la pestaña |
| --- | --- | --- |
| Inicio | `ScrollScreen` con `ScreenGlow` | Nutrición sin tarjeta, directo sobre el resplandor |
| Entrenar | igual | Botón de vidrio teñido con el acento; tarjeta champagne con una sesión en curso |
| Nutrición | igual | «Tu día» en vidrio (excepción aprobada) |
| Progreso | igual, vía `ProgressScroll` | Comparar períodos suma una banda con el mismo tipo de degradado |

- `ScreenGlow` es una elipse de 300 × 400 pt fija en la esquina superior derecha. No se mueve con el contenido y no aparece en pantallas con encabezado nativo ni en la sesión activa.
- El degradado champagne «hero» se usa en la tarjeta «Sesión en curso» de Entrenar y en los récords. No es un fondo de pantalla.
- Ajustes dibuja el mismo resplandor por su cuenta (`settings/editorial.tsx`).

## 4. Superficies, materiales y transparencias

- **Sólidas:** tarjetas, filas y hojas usan los roles `surface`, `surfaceRaised` y `background`.
- **Vidrio:** `GlassSurface` concentra el material de los controles. Con Reducir transparencia usa la tarjeta de la marca al 94 %.
- **Desenfoques:** bordes superior e inferior del scroll. Con Reducir transparencia pasan al color de fondo.
- **Barra de pestañas:** nativa; toma los roles del tema y el material del sistema.
- **Velos detrás de hojas y menús:** 19 líneas con negro translúcido escrito a mano, con opacidades de 0,08 a 0,4. Funcionan con cualquier paleta; unificarlos es una mejora aparte.

El vidrio y los desenfoques muestran lo que tienen detrás. Un fondo más rico los cambia sin tocarlos, y por eso hay que evaluarlos en pantalla real y no solo en una muestra de color.

## 5. Acentos, gráficos e indicadores

- **Acento:** champagne, único. `colors.primary` es el rol más usado en las pantallas de Entrenar, Nutrición y Progreso.
- **Gráficos:** seis colores por modo; la primera serie es el champagne. Las barras simples usan `primary`.
- **Intensidad (calendarios):** cinco pasos, de «elevado» a champagne. El paso 0 repite el valor de «elevado»: si cambia uno, cambia el otro.
- **Anillos y barras de Nutrición:** derivan de los extremos del hero y del acento.
- **Colores de rutina:** 12 colores que identifican rutinas guardadas. No deben cambiar con la paleta.
- **Error:** solo fallas del sistema y acciones de borrar.

### Qué cambia solo y qué no

| Grupo | Archivos | Cambio de identidad única | Paletas elegibles |
| --- | --- | --- | --- |
| Roles del tema (`colors`) | 296 | Automático | Automático |
| Base de `design-system` (vidrio, campos, resplandor, hero, selección, respuesta al toque) | 7 | Automático | Leer la paleta activa |
| Pantallas que leen la paleta o el resplandor fijos | 19 | Automático | Migrar uno por uno |
| Deliberadamente fijos: ingreso, logo, actividades en vivo, colores de rutina | 6 | Decidir | No cambian |
| Ícono y pantalla de arranque (`app.json`) | 1 | Requiere una build | No cambian |

Los 19: `home-dashboard`, `panorama-atlas`, `comparison-screen`, `feeling-outcome-sections`, `stages-ui`, `settings/editorial`, `calendar-screen`, `training/history-screen`, `training-hub-dashboard`, `post-workout-screen`, `finish-session-sheet`, `finish-note-sheet`, `finish-week-intro`, `finish-save-animation`, `day-details`, `day-rings`, `day-summary`, `meal-detail-sheet`, `indicator-gradient`.

Hay 13 archivos de prueba con valores hexadecimales actuales escritos a mano; habrá que revisarlos con cualquier cambio.

## 6. Las cuatro direcciones

Condiciones iguales para que la comparación sea justa: misma estructura y contenido, SF Pro, champagne como único acento y vidrio solo en controles. Cambian únicamente fondo, superficies, texto secundario y resplandor.

| Punto de partida (oscuro) | Grafito cálido | Oliva mineral | Azul nocturno | Cobre oscuro |
| --- | --- | --- | --- | --- |
| Fondo | #131211 | #10130E | #0C1119 | #15100D |
| Tarjeta | #201E1C | #1C2018 | #171E29 | #231B17 |
| Elevado | #2E2B28 | #292E23 | #232C3A | #322722 |
| Resplandor | #38332B | #30382A | #22314A | #44291D |
| Texto secundario | #A9A49C | #A3A899 | #9EA7B5 | #AEA199 |
| Fondo → resplandor (hoy 1,34) | 1,49 | 1,54 | 1,45 | 1,42 |
| Texto secundario, peor caso (hoy 5,7) | 5,1 | 5,0 | 5,4 | 5,3 |
| Acento, peor caso (hoy 7,5) | 6,3 | 6,1 | 6,6 | 6,7 |
| Error, peor caso (hoy 5,0) | **4,2** | **4,1** | **4,4** | **4,4** |

«Peor caso» es el menor contraste sobre fondo, resplandor, tarjeta y elevado. Texto secundario y acento superan 4,5:1 en las cuatro. **El rojo de error no llega** sobre la capa más clara; en la ronda 1 se aclaró.

Qué mirar en cada una:

- **Grafito cálido:** la más cercana a la marca y al modo claro. Riesgo: que el cambio se note poco.
- **Oliva mineral:** cálida y con carácter. Riesgo: el verde puede leerse como «bien» y competir con el color de rutina verde.
- **Azul nocturno:** la que más resalta el champagne por contraste de temperatura. Riesgo: se aleja del claro cálido y acerca el fondo a la serie azul de los gráficos.
- **Cobre oscuro:** la más expresiva. Riesgo: el champagne se distingue menos y el fondo se acerca al rojo de error y a la serie naranja.

## 7. Ronda 1: resultado

Cuatro láminas (Inicio, Entrenar, Nutrición y Progreso) con cinco versiones cada una: 20 capturas de las pantallas reales, en oscuro, con el mismo simulador, contenido, posición y datos sintéticos. Las imágenes se entregaron al PO y quedan en `.local/frente05/entrega/` (fuera de git). La paleta se reemplazó solo en el arnés local; el producto no cambió.

### Valores probados

Ajustados sobre los de §6 para separar más las capas y corregir el error. Champagne #C9B68A, acción y colores de rutina quedan iguales.

| | Grafito cálido | Oliva mineral | Azul nocturno | Cobre oscuro |
| --- | --- | --- | --- | --- |
| Fondo | #100E0D | #0C100B | #090D15 | #120C09 |
| Tarjeta (y día en cero) | #221F1D | #1D231A | #17202D | #271C17 |
| Elevado y campos | #322E2A | #2C3426 | #253041 | #392A23 |
| Texto secundario | #B6B0A7 | #B0B7A4 | #A9B2C2 | #BAADA4 |
| Error | #EE8A80 | #EE8A80 | #EE8A82 | #EF8C81 |
| Resplandor superior (rgb, al 90 %) | 61,54,46 | 50,61,42 | 34,50,72 | 66,43,33 |
| Apoyo inferior (rgb, al 90 %) | 38,34,30 | 30,38,26 | 21,31,46 | 41,29,23 |

- **Degradado:** la elipse superior derecha pasa de 300 × 400 a 560 × 620 pt y se suma otra tenue abajo a la izquierda. Ambas quedan fijas, así que el fondo no se vuelve plano al desplazar.
- **Tinte suave del acento:** baja de 16 % a 11 %. Sin ese ajuste, «+ Comida» quedaba cerca de 4:1 sobre el vidrio.
- **Día en cero del calendario:** usa el color de tarjeta en vez de «elevado», y ahora se distingue del panel.

### Mediciones

Sobre los píxeles de las 20 capturas, salvo las filas de error y separación por valores.

| | Actual | Grafito | Oliva | Azul | Cobre |
| --- | --- | --- | --- | --- | --- |
| Texto más débil medido | 4,66 | 4,76 | 4,73 | 4,94 | 4,94 |
| «+ Comida» sobre vidrio | 4,93 | 4,76 | 4,73 | 5,01 | 4,94 |
| Texto gris en tarjeta | 5,68 | 6,09 | 6,24 | 6,23 | 6,14 |
| Barra de pestañas, en reposo | 13,5 | 11,3 | 11,1 | 11,0 | 11,5 |
| Punto de rutina más débil de los tres visibles | 7,2 | 6,6 | 6,6 | 6,8 | 6,7 |
| Fondo → panel «Tu día» | 1,33 | 1,39 | 1,39 | 1,38 | 1,38 |
| Panel → día en cero | 1,04 | 1,16 | 1,18 | 1,18 | 1,15 |
| Fondo → tarjeta (valores) | 1,12 | 1,18 | 1,19 | 1,19 | 1,17 |
| Error como texto, peor caso (valores) | 5,0 | 5,2 | 5,0 | 5,5 | 5,7 |
| Error sobre su fondo suave, peor caso (valores) | **4,0** | **4,1** | **4,0** | **4,3** | **4,4** |

- **Cero, sin dato y no disponible** siguen distintos en las cinco versiones: «0 páginas», «—» y «Calendario diario no disponible». Este último se comprobó con capturas auxiliares de Progreso, tomadas antes del último ajuste del resplandor.
- **Desplazamiento:** revisado en Nutrición con las cuatro propuestas; el fondo conserva profundidad y la barra se lee sobre el contenido.

### Lectura de cada dirección

| | Fortalezas | Debilidades | Riesgos |
| --- | --- | --- | --- |
| **Grafito cálido** | La más coherente con la marca y con el modo claro. El champagne se integra y nada compite con los datos | Es la que menos cambia respecto de hoy | Que el PO siga sintiendo el fondo «negro» |
| **Oliva mineral** | Personalidad propia, con aire deportivo y natural | Tiñe de verde paneles y textos grises | Que el verde se lea como «bien»; se acerca al color de rutina verde |
| **Azul nocturno** | La mayor sensación de profundidad; el champagne es donde más resalta | La más fría; el calendario se ve algo grisáceo | Se aleja del claro cálido y se parece a otras apps oscuras azules; convive con la rutina y la serie azul |
| **Cobre oscuro** | La más cálida y expresiva | Champagne y fondo son de la misma familia: el acento destaca menos | Puede cansar en uso diario; se acerca al rojo de error y a la rutina naranja |

**Recomendación técnica, no decisión:** pasar a la ronda 2 grafito cálido, por continuidad, y azul nocturno, por contraste.

### Pendiente para la ronda 2, solo finalistas

1. Modo claro, texto grande, Reducir transparencia, estados vacíos y de error, gráficos de varias series, hojas y sesión activa.
2. Error sobre su fondo suave: no llega a 4,5:1 en ninguna versión, tampoco en la actual.
3. Dos indicadores tenues que ya existen hoy: la barra de día parcial (2,4:1 contra el fondo) y el anillo de un día sin datos. La paleta no los corrige.
4. Verlas en el iPhone: el simulador no reproduce un panel OLED ni el brillo real. Requiere una build autorizada aparte.

**Criterios de aceptación:** texto ≥ 4,5:1 sobre todas las capas; gráficos ≥ 3:1; tarjeta distinguible sin borde fuerte; 0, sin dato y no disponible distintos; ningún color sugiere «bien» o «mal»; degradado fijo, sin animación ni desenfoque extra.

## 8. Separar modo y paleta

Hoy Ajustes › App ofrece Sistema, Claro y Oscuro con una vista previa. La preferencia se guarda en el teléfono (`ownlevel.theme.v1`), no en la cuenta.

Diseño propuesto, para más adelante:

- **Dos preferencias independientes.** El modo queda como está; la paleta se guarda en otra clave. Un valor desconocido vuelve a la paleta principal.
- **Cada paleta define claro y oscuro** con los mismos roles, incluidos resplandor, gráficos e intensidad.
- **El proveedor de tema entrega todo eso ya resuelto.** Las pantallas dejan de elegir con `isDark ? … : …`.
- **La apariencia nativa depende solo del modo**, como hoy.
- **La vista previa se reutiliza**: ya dibuja componentes reales dentro de otro proveedor de tema.

Costo relativo: una identidad única es un cambio de valores más su revisión visual. Paletas elegibles suman la migración de los 26 archivos y multiplican la QA: cada paleta se valida en claro y en oscuro.

## 9. Etapas propuestas

| Etapa | Resultado | Requiere |
| --- | --- | --- |
| A. Comparación | Ronda 1 entregada; ronda 2 pendiente | Finalistas elegidas por el PO |
| B. Identidad única | IDENTIDAD.md, tokens y resplandor actualizados | Dirección elegida por el PO |
| C. Tema preparado | Paleta activa desde el proveedor, sin cambio visible | Decisión de ofrecer paletas |
| D. Selector | 2 o 3 paletas curadas en Apariencia | C integrada y QA física de B |

## 10. Decisiones

Dirección autorizó la etapa A el 30/12/2026, con champagne como acento principal en todas las propuestas y la ronda 1 solo en oscuro.

Pendientes:

1. ¿Qué una o dos direcciones pasan a la ronda 2? Decide el PO.
2. ¿Las paletas elegibles se deciden después de aprobar una identidad única? Recomendado: sí.

## Límites

El color de error no aparece en las 20 capturas: su contraste está calculado sobre los valores. Se vieron tres de los 12 colores de rutina; el más débil por cálculo es el índigo, 4,4:1 en oliva, suficiente para un punto. No se midió rendimiento del degradado ni se probó en un iPhone.
