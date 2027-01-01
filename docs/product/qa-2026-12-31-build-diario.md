# OWNLEVEL Diario: build del 31/12/2026 y QA física de A, D y C

Fuente: `main` **`eb3ced28e9c0fad5f1aa90ee6a96cb5e16553331`**.

**Estado de la QA física: pendiente completa.** Ninguna casilla está aprobada; todo se vio solo en simulador y con datos inventados.

## Compilación, firma e instalación

**Instalada en el iPhone 15 Pro Max el 31/12/2026 a las 21:10 (Córdoba)**, encima de `f7cde67e` y sin desinstalar. La app arrancó y quedó en ejecución; eso no es QA física.

| Dato | Resultado |
| --- | --- |
| Código | El de `f88d2bd6`, idéntico al validado con 6.060 pruebas Mobile (`c9f1611e`). Después solo cambió ROADMAP.md. |
| Variante | Diario, Release, JavaScript embebido. Xcode 27.3. |
| Compilada | 31/12/2026, 21:10 (Córdoba) |
| Tamaño | 76.904 KB |
| `build` y `verify` | OK. El perfil incluye el iPhone. |
| Firma | **Renovada.** App y extensión hasta el **07/01/2027, 21:08 (Córdoba)**. |
| Proyecto nativo | Sin cambios desde `f7cde67e`: no hizo falta regenerarlo. |
| Servidor | Sin cambios de servidor ni base desde `f7cde67e`. |
| Biblioteca | `F4_CATALOG_ENABLED` apagado. |

La build anterior, `720d3541` (A y D, 13:36), nunca se instaló: esta la reemplaza.

## Qué trae respecto de `f7cde67e`

| Bloque | Qué | SHA en main |
| --- | --- | --- |
| A1 | Mancuerna nativa a la derecha de la barra ([#1011](https://github.com/IS03/Ownlevel/issues/1011)) | `c8a663ef` |
| A2 | Progreso sin parpadeo al entrar ([#1050](https://github.com/IS03/Ownlevel/issues/1050)) | `8a711b57` |
| A3 | Inicio de rutina continuo ([#1049](https://github.com/IS03/Ownlevel/issues/1049)) | `50e26f91` |
| A4 | Inicio sin la aclaración de Balance estimado ([#1051](https://github.com/IS03/Ownlevel/issues/1051)) | `9a5634c0` |
| D1 | Sistema de movimiento ([#1059](https://github.com/IS03/Ownlevel/pull/1059)) | `08592cbe` |
| D2 | Nutrición e Inicio ([#1060](https://github.com/IS03/Ownlevel/pull/1060)) | `00e64493` |
| D3 | Gráficos de Progreso ([#1061](https://github.com/IS03/Ownlevel/pull/1061)) | `85455afd` |
| D4 | Lectura táctil ([#1062](https://github.com/IS03/Ownlevel/pull/1062)) | `720d3541` |
| C1 | Cuatro paletas ([#1064](https://github.com/IS03/Ownlevel/pull/1064)) | `0d45ea18` |
| C2 | Acentos por paleta ([#1065](https://github.com/IS03/Ownlevel/pull/1065)) | `3dead256` |
| C3 | Tres tipografías ([#1066](https://github.com/IS03/Ownlevel/pull/1066)) | `bf8f5e94` |
| C4 | Fondo y vidrio ([#1067](https://github.com/IS03/Ownlevel/pull/1067)) | `a593bc9a` |
| C5 | Ajustes → Apariencia ([#1068](https://github.com/IS03/Ownlevel/pull/1068)) | `f88d2bd6` |

No trae Biblioteca (B) ni [#1056](https://github.com/IS03/Ownlevel/issues/1056), que sigue pendiente con prioridad alta.

## Cómo usarla

- Anotá en cada caso: **bien**, **mal** o **no probado**. Si falla: qué tocaste antes, modo claro u oscuro y tamaño de texto.
- Es tu cuenta real. No cargues datos inventados; **[uso real]** marca lo que guarda algo.
- No publiques capturas con tus datos.
- Orden sugerido: 0 a 2 al instalar, 3 en tu próximo entrenamiento, 4 a 7 durante el día y 10 al final.

## 0. Al abrir (3 min)

- [ ] Abre desde el ícono, con la sesión iniciada, tus datos y tu configuración.
- [ ] Cerrar del todo y reabrir: seguís con la sesión iniciada.
- [ ] Si tenías un entrenamiento en curso, sigue ahí con sus series y borradores.

## 1. Mancuerna (A1) [uso real]

- [ ] Con sesión activa, en Inicio, Nutrición y Progreso: barra a la izquierda y círculo a la derecha, en la misma fila y altura. **Nunca encima ni debajo.**
- [ ] Tocarla abre la misma sesión, con series y borradores.
- [ ] En Entrenar, la barra tiene su ancho normal, sin hueco ni salto.
- [ ] Con descanso en curso: cápsula propia encima de la barra, sin tapar la mancuerna.
- [ ] Guardar una comida o métrica durante el descanso: ninguna pieza se tapa.
- [ ] Al terminar o descartar la sesión, la barra recupera su ancho.

## 2. Progreso sin parpadeo (A2)

- [ ] Entrar desde Inicio, Entrenar y Nutrición, varias veces: la pantalla no se oscurece ni se aclara.
- [ ] Primera entrada después de abrir la app, y entrada tras más de 30 segundos en otra pestaña.
- [ ] Volver a Progreso conserva la posición de lectura.
- [ ] Ninguna otra pestaña ni cambio de período parpadea.

## 3. Inicio de rutina (A3) [uso real]

- [ ] Al iniciar: «Iniciando…» y después la sesión con sus ejercicios. No se ve Entrenar en el medio ni una sesión vacía.
- [ ] Doble toque: se crea una sola sesión.
- [ ] Volver atrás y retomar: es la misma sesión.
- [ ] Con red lenta, sigue diciendo «Iniciando…». Si falla, lo dice y se puede reintentar sin duplicar.

## 4. Inicio (A4 y D2)

- [ ] «Balance estimado» no lleva aclaración debajo ni deja un hueco. Sin datos suficientes lo dice.
- [ ] Al registrar, editar o borrar una comida, los totales y la barra se mueven **después** de confirmarse, suben o bajan según corresponda y terminan en el valor correcto [uso real].

## 5. Navegación diaria en Nutrición (D2)

- [ ] Cambiar de día en la semana: la selección se desliza y el título, los números, los anillos y «Tu día» se mueven juntos desde su valor anterior.
- [ ] Lo mismo desde el calendario y con «Hoy».
- [ ] La pantalla conserva su estructura: sin parpadeo, sin anillos que vuelvan a cero.
- [ ] Tocar varios días rápido: queda el último, con sus datos.
- [ ] Ningún número ni comida aparece bajo una fecha que no es la suya.
- [ ] Con red lenta, los números quedan cubiertos hasta que llega el día elegido.
- [ ] Un día sin registro, uno parcial y uno con cero se distinguen.
- [ ] Un total corto (por ejemplo 50) queda alineado a la izquierda y no salta al terminar de contar.
- [ ] **Ya sabido:** la primera visita a un día puede tener una pausa corta al llegar sus suplementos. Anotá si molesta.

## 6. Gráficos de Progreso (D3)

- [ ] Cuerpo: la línea se traza de izquierda a derecha con sus puntos, una sola vez.
- [ ] Nutrición: las barras crecen desde la base; al pasar de Calorías a Proteína cambian también escala, unidad y objetivo.
- [ ] Entrenamiento: los bloques de la semana suben al aparecer.
- [ ] «Tus rutinas»: al cambiar entre Más veces, Más tiempo y Más ejercicios, las filas se deslizan y las barras crecen o se achican. Al desplegar una, ninguna la cruza.
- [ ] «Puntos del resumen»: pasar entre Entrenar, Peso y Nutrición no mueve lo de abajo.
- [ ] Mis vistas y minigráficos se comportan igual.
- [ ] Cambiar de período: lo anterior queda atenuado y lo nuevo se dibuja una vez.
- [ ] Desplazar, volver a la pestaña o refrescar **no** repite la animación.
- [ ] Interrumpir con cambios rápidos: nunca queda a medias.

## 7. Lectura con el dedo y hápticos (D4)

- [ ] Deslizar de costado en Cuerpo, Nutrición, semanas, actividad en el tiempo, un ejercicio, Horarios y «Entre sesiones»: la marca sigue al dedo sin demora.
- [ ] Fecha, valor y unidad son los del punto marcado. En Cuerpo, la marca coincide con las fechas del eje.
- [ ] «Ver registro original» abre el registro de esa fecha.
- [ ] Desplazar hacia arriba o abajo empezando sobre un gráfico sigue moviendo la pantalla.
- [ ] Horarios: al deslizar se ve cada valor y la lista cambia recién al soltar.
- [ ] Un día con cero no parece tener barra; un día sin dato no muestra anillo.
- [ ] Háptico discreto, uno por punto. Un recorrido rápido no zumba.
- [ ] Con los hápticos apagados en Ajustes, no vibra nada.

## 8. Accesibilidad

- [ ] **Reducir movimiento:** los cambios son directos, sin deslizamientos ni trazados.
- [ ] **Reducir transparencia:** barra, mancuerna y cápsulas opacas y legibles, en claro y oscuro.
- [ ] **VoiceOver:** lee solo valores finales, recorre los puntos del gráfico y anuncia «Volver a la rutina en curso».
- [ ] **Texto grande:** nada cortado en Nutrición, Cuerpo y Horarios. Las franjas se desplazan de costado.

## 9. Rendimiento

- [ ] Cambios de día, gráficos y desplazamiento sin trabas, en especial con una sesión y el descanso corriendo.
- [ ] Batería y temperatura normales tras varios minutos.
- [ ] La app no se cierra sola. Si pasa: hora, pantalla y último gesto.

**Memoria** (necesita la Mac e Instruments; se puede hacer aparte):

- [ ] Recién abierta en Inicio, sin haber entrado en Progreso.
- [ ] Después de la primera visita a Progreso y de volver a Inicio.
- [ ] Después de 10, 30 y 60 cambios Inicio → Progreso → Nutrición → Progreso: debería estabilizarse. Si crece en cada vuelta, hay una fuga.
- [ ] Dos minutos después de dejar de alternar.

No hay medición de memoria de `f7cde67e` para comparar, ni un límite aprobado: con los números decide Dirección.

## 10. Apariencia (C)

Conviene hacer primero 0 a 9 con la apariencia predeterminada.

- [ ] Al instalar, la app se ve como antes: Azul nocturno con Champagne.
- [ ] Ajustes → Apariencia: cada cambio se ve al tocar, sin saltos.
- [ ] Las cuatro paletas en claro y oscuro, con brillo bajo y al sol. En oscuro, mirar negros y bandas en la luz del fondo.
- [ ] Modo Sistema: sigue el cambio automático de iOS.
- [ ] Acentos en gráficos, anillos, barra de pestañas y botones. Prestar atención a Perla en claro.
- [ ] Redondeada y Serif en la sesión activa, Nutrición y Progreso; también con texto grande.
- [ ] Fondo Desactivado, Suave, Normal e Intenso.
- [ ] Controles en Sistema, Reducida y Sólida; repetir con Reducir transparencia de iOS.
- [ ] Con entrenamiento, descanso y un peso sin confirmar: cambiar la apariencia y volver. Todo sigue igual [uso real].
- [ ] Cerrar y reabrir la app: la apariencia se mantiene.
- [ ] Restaurar apariencia predeterminada.
- [ ] VoiceOver: cada opción se anuncia con su nombre y si está elegida.
- [ ] **Ya sabido:** la barra de pestañas, los títulos de las barras de iOS, los menús y los segmentados siguen en la tipografía del sistema; la barra de pestañas no sigue el ajuste de transparencia, y la sesión activa conserva fondo liso.

## Lo que sigue pendiente de la lista anterior

El [recorrido del 30/12](qa-2026-12-30-build-diario.md) tampoco está hecho. Su código sigue en esta build, así que sus casos valen acá. Lo que esta lista repite (mancuerna, Progreso y totales) se responde en esta.
