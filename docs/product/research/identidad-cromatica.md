# Identidad cromática: relevamiento y propuesta de comparación

Frente 05 · [#1013](https://github.com/IS03/Ownlevel/issues/1013) · 30/12/2026 · solo Mobile iOS.

**Estado: azul nocturno integrado en Mobile ([#1039](https://github.com/IS03/Ownlevel/pull/1039)).** Dirección lo aprobó como identidad definitiva, en claro y oscuro (30/12/2026). Los valores vigentes están en [IDENTIDAD.md](../../brand/ownlevel-marca/IDENTIDAD.md) y `tema/tokens.ts`; §2 a §8 son el registro de cómo se llegó. Grafito cálido queda documentado en [§9](#9-tokens), sin implementar. Resultado de la comparación en [§8](#8-ronda-2-resultado) e implementación en [§13](#13-implementación).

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

## 8. Ronda 2: resultado

Grafito cálido y azul nocturno, en claro y oscuro, contra el diseño actual. Once pantallas reales con datos sintéticos: Inicio, Entrenar, Nutrición, Progreso, rutina en curso, formulario, hoja modal, Configuración, Apariencia, gráficos y Eliminar cuenta. Son 11 láminas y 74 capturas a 1206 × 2622, más pruebas de error, desplazamiento y accesibilidad. Quedan en `.local/frente05/entrega-r2/`, fuera de git. Todo corrió en el arnés local.

### Qué se refinó

- **Claro propio, no invertido.** Hoy las tarjetas son más oscuras que el fondo. En las propuestas son más claras, como una hoja apoyada sobre papel (grafito) o sobre bruma fría (azul).
- **Capas.** Aumenta la separación entre fondo, tarjeta y elevado en ambos modos, sin bordes nuevos.
- **Resplandor.** Usa la geometría amplia de la ronda 1. En claro cambia el matiz más que la luminosidad, porque uno más oscuro se veía sucio. El azul claro se desaturó después de la primera prueba.
- **Acento de texto en claro.** Pasa de #705F36 a #66552E. El champagne #C9B68A no cambia.
- **Error.** Texto más contrastado y tinte más liviano.
- **Día parcial.** La barra suave sube de 40 % de opacidad a 55 % en oscuro y 70 % en claro. Está en dos componentes: `chart-marks.tsx` y `panorama-atlas.tsx`.
- **Día sin datos.** El anillo punteado usa un gris legible y puntos más grandes, para que se vea a tamaño chico (`day-rings.tsx`).

Los dos últimos no se resuelven con paleta: necesitan un cambio chico en esos tres componentes al implementar.

### Contraste medido sobre las capturas

| | Actual claro | Grafito claro | Azul claro | Actual oscuro | Grafito oscuro | Azul oscuro |
| --- | --- | --- | --- | --- | --- | --- |
| Texto más débil de 19 medidos | 4,63 | 5,10 | 5,17 | 4,66 | 4,83 | 4,94 |
| «+ Comida» sobre vidrio | 4,73 | 5,51 | 5,50 | 4,93 | 4,83 | 5,01 |
| Texto gris en tarjeta | 6,49 | 7,30 | 7,26 | 5,68 | 6,26 | 6,23 |
| Error sobre su tinte | no medido | 5,59 | 5,58 | no medido | 7,16 | 6,92 |
| Error sobre su tinte, peor caso (valores) | **3,6** | 4,5 | 4,6 | **4,0** | 5,0 | 4,8 |
| Fondo → tarjeta Entrenamiento | 1,03 | 1,11 | 1,11 | 1,26 | 1,32 | 1,36 |
| Tarjeta → día en cero | 1,10 | 1,26 | 1,26 | 1,04 | 1,16 | 1,18 |
| Día en cero → una sesión | 1,90 | 2,45 | 2,48 | 2,96 | 3,47 | 3,46 |
| Barra parcial → fondo | **1,76** | 3,03 | 3,04 | **2,38** | 3,45 | 3,47 |
| Barra parcial → barra completa | 3,13 | 1,89 | 1,91 | 4,19 | 2,71 | 2,74 |
| Anillo sin datos → fondo | **1,26** | 3,38 | 3,34 | **1,34** | 3,87 | 3,89 |

La barra parcial se ve mejor contra el fondo, pero se acerca a la completa. Sigue distinguiéndose, y la leyenda la explica.

### Accesibilidad

| Prueba | Resultado |
| --- | --- |
| Texto grande (accesibilidad L) | Contraste y jerarquía se mantienen. Dos problemas de estructura, ajenos a la paleta: la fecha de Inicio se corta («dicie…») y «Ejercicios» se parte en dos líneas en la rutina en curso |
| Reducir transparencia | Textos legibles en las cuatro versiones. En oscuro, los botones redondos de Nutrición casi se pierden contra el resplandor: necesitan un tono propio o un borde fino |
| Reducir movimiento | La paleta y el fondo no agregan animación. Se capturó con el ajuste activo; las transiciones no se evaluaron |
| Cero, sin datos y no disponible | Siguen distintos: «0 páginas», «—» y anillo punteado, y «No disponible ahora» |
| Colores de rutina | No cambian. En claro, arena y amarillo no llegan a 3:1, tampoco hoy; las propuestas no lo corrigen. El nombre de la rutina siempre acompaña al punto |

El tinte suave del acento en claro baja a 4,3–4,4:1 si se apoya sobre «elevado» (hoy 3,9). No apareció en las pantallas revisadas; hay que evitar esa combinación.

### Rendimiento

Sin medición: requiere una build Release en el iPhone.

- El fondo pasa de una a dos capas de degradado del sistema (`CAGradientLayer`) por pantalla, que se rehacen solo si cambian el tamaño o el color. No hay imágenes, desenfoques ni animaciones nuevas.
- Las capas quedan fijas detrás del contenido y no se recalculan al desplazar.
- El vidrio y los desenfoques ya existían; ahora toman un fondo más grande. Es el punto a medir.
- En oscuro el degradado cambia de tono en franjas de hasta 13 pt. No se notan en las capturas; hay que mirarlo en el panel OLED con brillo bajo.

### Lectura

| | Grafito cálido | Azul nocturno |
| --- | --- | --- |
| Fortalezas | Continúa la marca. El champagne se integra y nada compite con los datos | Más personalidad y profundidad. El champagne se destaca por contraste de temperatura. El claro se ve limpio |
| Debilidades | En oscuro cambia poco; en claro todo es beige y el acento resalta menos | Se aparta de «grafito + champagne»: hay que reescribir esa parte de IDENTIDAD.md |
| Riesgos | Que se siga sintiendo negro en oscuro y apagado en claro | Parecerse a otras apps azules. En oscuro, los tonos medios del calendario se agrisan |

**Recomendación técnica, no decisión: azul nocturno.** Responde mejor al problema de origen, el fondo plano, con accesibilidad equivalente. Grafito cálido es la opción segura si pesa más la continuidad, y la candidata natural a segunda paleta.

## 9. Tokens

Azul nocturno es la paleta implementada; grafito cálido, la alternativa documentada. Sin mención, un token conserva el valor de §2: champagne, acción, hero, colores de rutina, tipografía, radios y espacios.

| Token | Grafito claro | Grafito oscuro | Azul claro | Azul oscuro |
| --- | --- | --- | --- | --- |
| `bg` | #E9E5DE | #100E0D | #E3E8EF | #090D15 |
| `surface` | #F8F6F2 | #221F1D | #F6F8FB | #17202D |
| `elevated` | #D3CDC2 | #322E2A | #C9D2DF | #253041 |
| `border` | #CDC6B9 | sin cambio | #C2CCD9 | sin cambio |
| `text` | #1B1917 | sin cambio | #141A24 | sin cambio |
| `textMuted` | #57524B | #B6B0A7 | #4C5563 | #A9B2C2 |
| `accent` | #66552E | #C9B68A | #66552E | #C9B68A |
| `accentSoft` (champagne) | 28 % | 11 % | 28 % | 11 % |
| `error` | #93291F | #F4A298 | #932A22 | #F2978E |
| `errorSoft` (color de error) | 9 % | 12 % | 9 % | 12 % |
| `field` | #FBF9F5 | #322E2A | #F9FBFD | #253041 |
| `fieldBorder` | #CFC9BD | sin cambio | #C6CFDB | sin cambio |
| `chart[0]` | #66552E | sin cambio | #66552E | sin cambio |
| `intensity` 0 | #DEDAD2 | #221F1D | #D6DDE7 | #17202D |
| `intensity` 1 | #C0B18A | #595143 | #BDB28E | #505354 |
| `intensity` 2 | #9C895E | #7E725A | #9A8A62 | #777366 |
| `intensity` 3 | #7F6C40 | #A39472 | #7E6D42 | #A09478 |
| `intensity` 4 | #66552E | #C9B68A | #66552E | #C9B68A |

Tokens de fondo, antes en `atmosphere.ts` y ahora parte de cada paleta (rgb):

| Token | Grafito claro | Grafito oscuro | Azul claro | Azul oscuro |
| --- | --- | --- | --- | --- |
| `glow` (arriba a la derecha) | 240,227,200 | 56,50,43 | 211,222,238 | 34,50,72 |
| `low` (abajo a la izquierda, nuevo) | 236,225,204 | 38,34,30 | 216,225,238 | 21,31,46 |
| `band` | 238,226,202 | 34,31,28 | 213,223,238 | 21,29,41 |
| `bandTextMuted` | #57524B | `textMuted` | #4C5563 | `textMuted` |
| `accentStrong` | #574825 | `accent` | #574825 | `accent` |
| `fieldLight.sheen` | 255,253,249 | 60,55,50 | 253,254,255 | 46,59,79 |
| `fieldLight.base` | 251,249,245 | 50,46,42 | 249,251,253 | 37,48,65 |
| `fieldLight.deep` | 243,239,231 | 43,39,36 | 238,242,248 | 32,42,57 |

- **Geometría:** elipse de 560 × 620 pt en 100 % / −6 % (opacidad 90, 40, 15 y 0 % en 0, 34, 68 y 100 %) y otra de 480 × 520 pt en −8 % / 104 % (90, 40 y 0 % en 0, 50 y 100 %).
- **Roles nuevos:** `partial`, opacidad de la marca parcial (70 % claro, 55 % oscuro), y `outline`, `textMuted` al 72 % en claro y 60 % en oscuro: anillo sin datos y borde de los controles sin vidrio.

## 10. Varias paletas desde Ajustes › Apariencia

> **Implementado el 31/12/2026** en [#1046](https://github.com/IS03/Ownlevel/issues/1046), con más alcance: cuatro paletas, acentos por paleta, tipografía, profundidad y vidrio. Lo vigente está en [IDENTIDAD.md](../../brand/ownlevel-marca/IDENTIDAD.md#apariencia-personal). Dos diferencias con lo que sigue: hay una sola clave (`ownlevel.appearance.v1`) y champagne no es fijo. El texto queda como antecedente.

Propuesta para después de validar la identidad base. La implementación de #1013 dejó hechos los puntos 2 y 3 en lo que depende del modo; faltan 1, 5 y 6.

Hoy Ajustes › App ofrece Sistema, Claro y Oscuro con una vista previa. La preferencia se guarda en el teléfono (`ownlevel.theme.v1`), no en la cuenta.

1. **Dos preferencias independientes.** El modo queda como está. La paleta usa otra clave, `ownlevel.palette.v1`; un valor ausente o desconocido vuelve a la paleta base.
2. **Un registro cerrado de paletas.** Cada una define claro y oscuro con todos los roles de §9: color, fondo, gráficos e intensidad. El tipo obliga a completarlos, y una prueba verifica los contrastes mínimos.
3. **El proveedor entrega todo resuelto.** `useOwnlevelTheme()` suma fondo, gráficos e intensidad de la paleta activa. Las pantallas dejan de elegir con `isDark ? … : …`.
4. **Migración previa.** Las pantallas que elegían gráficos, intensidad, luz o banda según el modo ya leen la paleta activa (`scheme`). Quedan lecturas directas de `brandTokens.palette`: casi todas son champagne, que no cambia entre paletas. Al sumar la segunda hay que pasar al proveedor las que dependan de fondo, texto o acento.
5. **La apariencia nativa depende solo del modo.** Barra, teclado y menús siguen con claro u oscuro del sistema y toman el tinte de la paleta.
6. **Selector:** debajo de Sistema/Claro/Oscuro, un control compacto con 2 o 3 paletas. Se reutiliza la vista previa actual, que ya dibuja componentes reales con su propio proveedor.
7. **Quedan fijos:** champagne, colores de rutina, ingreso, logo, actividades en vivo e ícono.

**Costo:** el cambio de paleta redibuja la app una vez, sin red ni servidor. Lo caro es la QA: cada paleta se valida en claro y oscuro, con texto grande y Reducir transparencia. Por eso conviene un máximo de tres.

## 11. Etapas propuestas

| Etapa | Resultado | Requiere |
| --- | --- | --- |
| A. Comparación | Rondas 1 y 2 entregadas | Hecho |
| B. Identidad única | IDENTIDAD.md, tokens, resplandor e indicadores de §8 actualizados | Dirección elegida por el PO |
| C. Tema preparado | Paleta activa desde el proveedor, sin cambio visible | Decisión de ofrecer paletas |
| D. Selector | 2 o 3 paletas curadas en Apariencia | C integrada y QA física de B |

## 12. Decisiones

Dirección autorizó la etapa A el 30/12/2026, con champagne como acento principal en todas las propuestas y la ronda 1 solo en oscuro.

Resueltas por Dirección (30/12/2026):

1. **Azul nocturno** es la identidad base, clara y oscura. Grafito cálido se conserva como alternativa documentada.
2. Las paletas elegibles se deciden después de validar esa identidad. Por ahora no hay selector ni migración grande.

## Límites

Todo se vio en el simulador: falta el iPhone, con su panel OLED y su brillo real. No se midió rendimiento. En la ronda 2 se revisó una sola hoja modal y no se vieron los 12 colores de rutina ni gráficos de varias series; esos contrastes salen de los valores. En Configuración, Plan, Energía y Datos físicos aparecen como «No disponible ahora» porque los datos sintéticos no los cubren. El cursor de texto sigue en el azul del sistema, igual que hoy.

## 13. Implementación

- **Tokens:** `azulNocturno` es un `BrandPalette` completo y `basePalette` señala la paleta vigente. `useOwnlevelTheme()` entrega sus colores y `scheme`, con el resto de la paleta activa.
- **Web sin cambios visuales:** Web leía los mismos tokens en la barra del navegador, el manifiesto, las sensaciones de entrenamiento y los colores de rutina. Ahora lee `webPalette` y `webRoutinePalette`, con los valores de siempre fijados por una prueba.
- **Contraste automático:** `palette.test.ts` exige los mínimos de §8 a cada paleta. Cubre texto, error sobre su tinte, día parcial, día sin datos y los 12 colores de rutina.
- **Rutinas:** en claro, amarillo pasa a #9A7420 (3,5:1 sobre el fondo; antes 2,6) y arena a #8F7F56 (3,2:1; antes 2,4). También se distinguen más entre sí. Las claves guardadas no cambian.
- **Reducir transparencia:** los controles son sólidos y llevan un borde neutro de 3:1.
- **Escalas vacías:** los puntos sin marcar del recibo (por ejemplo, Dolor 0) son aros con ese mismo neutro. Antes casi no se veían.
- **Texto grande:** la fecha de Inicio pasa a otra línea y «Ejercicios» se apila con «+ Agregar».
- **Etapas:** en oscuro, déficit usa #A8935F, porque el acento claro ya no se distinguía del fondo.
- **Pantalla de carga:** toma el fondo nuevo en la próxima build autorizada. El ícono no cambia.
- **Parciales, revisión previa al merge:** la barra parcial se aclaraba hacia la base y ahí quedaba en 2,5:1. Ahora es pareja, con opacidad de 75 % en claro y 60 % en oscuro, y el neutro claro pasa de 72 % a 76 %. Llegan a 3:1 en las cinco superficies.
