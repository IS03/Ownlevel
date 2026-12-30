# Identidad cromática: relevamiento y propuesta de comparación

Frente 05 · [#1013](https://github.com/IS03/Ownlevel/issues/1013) · 30/12/2026 · solo Mobile iOS.

**Estado: espera una decisión de Dirección y del PO.** Este documento no cambia código, tokens ni temas, y no elige paleta. Los valores de [§6](#6-las-cuatro-direcciones) son puntos de partida para comparar, no tokens.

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

«Peor caso» es el menor contraste sobre fondo, resplandor, tarjeta y elevado. Texto secundario y acento superan 4,5:1 en las cuatro. **El rojo de error no llega** sobre la capa más clara: habría que aclararlo o no usarlo como texto ahí.

Qué mirar en cada una:

- **Grafito cálido:** la más cercana a la marca y al modo claro. Riesgo: que el cambio se note poco.
- **Oliva mineral:** cálida y con carácter. Riesgo: el verde puede leerse como «bien» y competir con el color de rutina verde.
- **Azul nocturno:** la que más resalta el champagne por contraste de temperatura. Riesgo: se aleja del claro cálido y acerca el fondo a la serie azul de los gráficos.
- **Cobre oscuro:** la más expresiva. Riesgo: el champagne se distingue menos y el fondo se acerca al rojo de error y a la serie naranja.

## 7. Cómo compararlas

**Pantallas reales con paletas de prueba, sin tocar el producto.** El arnés local de los frentes anteriores ya reemplaza módulos al empaquetar y usa datos sintéticos sin red. Se sumarían dos reemplazos, la paleta de marca y `atmosphere.ts`, con los candidatos en `.local/` (ignorado por git).

1. Completar los datos sintéticos de Inicio, Entrenar y Progreso; hoy el arnés cubre sobre todo Nutrición y Suplementos.
2. **Ronda 1:** oscuro, 4 pestañas × 4 direcciones, más la versión actual como referencia: 20 capturas en láminas por pestaña.
3. Dirección y el PO dejan una o dos finalistas.
4. **Ronda 2, solo finalistas:** modo claro, texto grande, Reducir transparencia, estados vacíos y de error, gráficos de varias series, calendario de intensidad, hojas y sesión activa.
5. El PO las mira en pantalla. Las capturas del simulador no reproducen el negro de un panel OLED ni el brillo real: la elección final necesita el iPhone y, por lo tanto, una build autorizada aparte.

**Criterios de aceptación:** texto ≥ 4,5:1 sobre todas las capas, resplandor incluido; elementos gráficos ≥ 3:1; tarjeta distinguible del fondo sin borde fuerte; 0, sin dato y no disponible siguen siendo distintos; ningún color sugiere «bien» o «mal»; un degradado fijo por pantalla, sin animación ni desenfoque extra.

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
| A. Comparación | Láminas de las rondas 1 y 2 | Visto bueno de Dirección |
| B. Identidad única | IDENTIDAD.md, tokens y resplandor actualizados | Dirección elegida por el PO |
| C. Tema preparado | Paleta activa desde el proveedor, sin cambio visible | Decisión de ofrecer paletas |
| D. Selector | 2 o 3 paletas curadas en Apariencia | C integrada y QA física de B |

## 10. Decisiones pendientes

1. ¿Se autoriza la etapa A con estos puntos de partida?
2. ¿El champagne queda como acento único en las cuatro? Recomendado: sí.
3. ¿El modo claro actual se mantiene hasta la ronda 2? Recomendado: sí.
4. ¿Las paletas elegibles se deciden después de aprobar una identidad única? Recomendado: sí.

## Límites

Los contrastes se calcularon sobre los valores, no sobre capturas; el vidrio y los desenfoques dependen de lo que tengan detrás. No se hicieron láminas, no se probó todavía el reemplazo de la paleta en el arnés y no se midió rendimiento.
