# OWNLEVEL Diario: build del 30/12/2026 y recorrido de QA física

Instalada el **30/12/2026, 20:55 (Córdoba)**, con confirmación del PO. Fuente: `main` **`f7cde67ead6e5efefd2af2c129c327197f8f4a39`**.

**Estado de la QA física: pendiente completa.** Ninguna casilla está aprobada; todo lo anterior se vio solo en simulador.

## Compilación, firma e instalación

| Operación | Resultado |
| --- | --- |
| Integración | Frentes 01, 02, 03, 04, 05, 05 bis y 05 ter, hasta [#1043](https://github.com/IS03/Ownlevel/pull/1043) y [#1044](https://github.com/IS03/Ownlevel/pull/1044). |
| Servidor | El código desplegado (`b791b32c`) coincide con el de main; `training_rep_range_expand` y `nutrition_recipe_from_meals_expand` ya estaban aplicadas. Sin cambios en producción. |
| Proyecto nativo | Regenerado con `ios:prepare-locked`: el del 25/12 tenía los colores de arranque anteriores a [#1039](https://github.com/IS03/Ownlevel/pull/1039). Lock de Pods sin cambios; solo cambió la pantalla de carga. |
| `build` y `verify` | OK, Xcode 27.3, Release, 76.820 KB. |
| Firma | App y extensión `.daily.live` hasta el **05/01/2027, 23:52 (Córdoba)**. Se reutilizó el perfil existente. |
| `install` | OK sobre la misma identidad, sin desinstalar. La app abrió y seguía en ejecución. |
| Biblioteca | `F4_CATALOG_ENABLED` apagado, como en main. Esta build reemplaza a la build B del gate de catálogo, que sigue guardada en la Mac; la medición A/B no se hizo. |
| Pruebas | Sin repetir: 5.526 aprobadas sobre código idéntico; después solo cambió ROADMAP.md. |

Instalar y abrir no acredita sesión, datos ni funcionamiento.

**Si cambian los colores o la imagen de arranque en `app.json`**, `prepare` no lo detecta: hay que regenerar `ios/` con `ios:prepare-locked` antes de compilar.

## Cómo usarlo

- Anotá en cada caso: **bien**, **mal** o **no probado**. Si algo falla: qué tocaste justo antes, modo claro u oscuro y tamaño de texto.
- La app usa tu cuenta real. Probá con tu uso normal: tu próximo entrenamiento, tus comidas y tus tomas. No cargues datos inventados.
- **[uso real]** marca los casos que guardan algo. Hacelos solo cuando corresponda de verdad.
- No publiques capturas con tus datos.
- Orden sugerido: 0 y 1 al instalar, 2 a 4 en tu próximo entrenamiento, 5 a 8 durante el día, 9 a 12 al final.

## 0. Al abrir por primera vez (5 min)

- [ ] La app abre desde el ícono, con la sesión iniciada y tus datos.
- [ ] Pantalla de carga: fondo Azul nocturno, sin salto de color al entrar. Probar en claro y en oscuro.
- [ ] Cerrar del todo y reabrir: seguís con la sesión iniciada.
- [ ] La Biblioteca con catálogo no aparece: es lo esperado, el flag de main está apagado.

## 1. Inicio

- [ ] «Esta semana» y «Semana pasada», sin fechas en el selector.
- [ ] Cambiar de semana en las tres páginas: indicadores, página y scroll quietos. Nada baja, se corta ni salta.
- [ ] Cambios rápidos seguidos, y salir de Inicio y volver: no queda un hueco.
- [ ] Los números de la semana pasada coinciden con Entrenar, Nutrición y Progreso.
- [ ] «Tu día» se cierra arrastrando desde el tirador, el encabezado y el contenido con el scroll arriba.
- [ ] «Tu día» con el contenido desplazado solo hace scroll. Un roce corto no la cierra; la X y el fondo sí.
- [ ] Interrumpir el gesto con el Centro de control: la hoja vuelve a su lugar.
- [ ] Tocar «Objetivo» y «Gasto estimado» abre el editor.

## 2. Entrenamiento activo [uso real]

**Tabla y edición**
- [ ] Se distinguen de un vistazo la serie actual, las hechas y las pendientes.
- [ ] La columna dice KG, PLACAS o SEG según el ejercicio.
- [ ] Peso, repeticiones, incrementos y tilde con una mano, sin toques equivocados.
- [ ] Editar una serie ya completada: conserva la tilde y el valor nuevo.
- [ ] Con el teclado abierto no aparece un bloque opaco (#988) y los ajustes rápidos responden (#989).
- [ ] Animación y háptico al completar una serie (#990). **Decidir:** ¿el rebote de la tilde, cerca de 1 s, se siente largo?
- [ ] Desplegar un ejercicio no hace titilar a los demás (#991).

**Reordenar**
- [ ] Mantener apretado, mover y soltar una serie y un ejercicio: háptico, fluidez y orden final correctos.
- [ ] Soltar en el mismo lugar no cambia nada.

**Descanso y mancuerna**
- [ ] «Descanso» no tapa contenido útil al llegar al final. El degradado inferior es parejo (#987).
- [ ] En Inicio, Nutrición y Progreso, la mancuerna queda a la derecha de la barra, a su altura y nunca encima. Tocarla retoma la sesión.
- [ ] Con descanso en curso: mancuerna en la fila de la barra y descanso en su cápsula.
- [ ] Salir de Entrenar y volver: la separación de la barra se ve fluida.

## 3. Discos y gestos laterales [uso real]

- [ ] Una carga exacta muestra total, barra y discos por lado. Ejemplo: 35 kg con barra de 15 son 10 por lado.
- [ ] Una carga imposible lo dice y ofrece las más cercanas, sin dibujo. Si cambiás un peso para probar, devolvelo antes de tildar la serie.
- [ ] «Tu equipo»: la barra y los discos elegidos se conservan al reabrir.
- [ ] Deslizar una serie: Calentamiento, Resetear y Eliminar separados y enteros.
- [ ] Deslizar un ejercicio y, en el editor de rutinas, ver «Quitar». La papelera aparece de a poco y no se dispara sola.
- [ ] La confirmación y el deshacer funcionan.

## 4. Finalización [uso real]

- [ ] Título, rutina y fecha se leen de un vistazo. «Guardar entrenamiento» es la única acción de abajo.
- [ ] Al desplazar, el contenido se desvanece bajo el encabezado, sin corte.
- [ ] Responder sensaciones, escribir una nota, cerrar con la X y reabrir: está todo y la sesión sigue en curso.
- [ ] Se llega a la nota y al último campo con el teclado abierto.
- [ ] Resumen sin récord: series, duración y volumen compactos. Con récord: es lo único destacado.
- [ ] Cierre, celebración y háptico se sienten bien. El volumen aparece sin correr las otras cifras.
- [ ] Al terminar, la mancuerna desaparece y la barra recupera su ancho.
- [ ] Solo si te pasa de verdad: sin series completadas aparecen «Volver a la sesión» y «Descartar entrenamiento».

## 5. Nutrición y registro en segundo plano

**Buscar y Rápido**
- [ ] El índice de letras flota, no tapa calorías ni «+», y da un háptico discreto por letra.
- [ ] Se acierta la letra con el pulgar. Un «+» cercano no dispara el índice.
- [ ] El índice desaparece con el teclado abierto y vuelve al cerrarlo.
- [ ] Sin escribir: Fijadas, Recientes y A–Z, fluido con tu biblioteca real. ¿«Recientes» te sirve?
- [ ] Todo, Comidas, Recetas y Alimentos filtran bien. Al escribir con la lista desplazada, empieza desde el primero.
- [ ] Abrir un resultado y volver conserva texto, filtro y lugar.
- [ ] Sin conexión avisa qué no pudo leer; nunca dice «sin resultados». Un día futuro solo permite prever.
- [ ] Abrir una reciente no la registra ni la guarda como habitual sin confirmar.

**Alimento y Plato**
- [ ] Nombre, cantidad, macros y calorías claros, también con nombres largos.
- [ ] «Nuevo alimento» se encuentra fácil. Dentro de Plato, suma el creado y conserva el resto [uso real].
- [ ] Una búsqueda sin resultados ofrece crear el alimento con ese nombre.
- [ ] En Plato se distingue lo ya agregado. Cerrar y reabrir conserva borrador, cantidades y fecha.

**Registro no bloqueante** [uso real]
- [ ] Comida rápida, alimento, Plato y comida a mano: la hoja se cierra y la cápsula pasa de «Guardando…» a la tilde.
- [ ] Una métrica, desde su hoja y con un toque en Inicio, hace el mismo recorrido.
- [ ] Un solo háptico leve al confirmar, y otro distinto si hay error.
- [ ] Una comida y una métrica seguidas: el resultado de cada una es correcto.
- [ ] Cambiar de pestaña y de día mientras guarda: la cápsula sigue y nombra el día.
- [ ] Con descanso activo, la cápsula no tapa el descanso, la mancuerna ni las pestañas.
- [ ] «Deshacer» funciona dentro de su plazo.
- [ ] **Decidir:** ¿se nota la espera entre dos registros seguidos del mismo tipo?

**Sin red** [uso real: una comida o métrica verdadera, en modo avión]
- [ ] «No sabemos si se guardó» queda visible. Al volver la red, «Comprobar» no duplica.
- [ ] Con una métrica dudosa en Inicio, otra en Nutrición conserva lo escrito y pide comprobar la anterior. Se guarda recién con otro toque.
- [ ] Comprobar la misma métrica desde dos pantallas: un solo cambio y ninguna sigue en duda.
- [ ] Suspender, cerrar y reabrir con un registro pendiente: aparece para comprobar, nunca duplicado.

## 6. Suplementos

- [ ] Editor con una y varias tomas; «− n +» cómodo con el pulgar. Se ve el campo con el teclado abierto y se llega a la última opción.
- [ ] Hora: X o deslizar conserva la anterior, la tilde la cambia y «Dejar sin hora» la quita.
- [ ] Registrar una toma: botón, carga, tilde y un háptico, sin que la lista se mueva [uso real].
- [ ] Varias tomas seguidas o doble toque: cada una queda una sola vez y el contador coincide [uso real].
- [ ] Marcar una toma y cambiar de día enseguida: el otro día no muestra carga ni tilde ajenas [uso real].
- [ ] Omitir, corregir o deshacer en la hoja: la tilde de la tarjeta coincide [uso real].
- [ ] Con red mala, el error o «Comprobar» aparece en su fila y no duplica. Al cerrar la app, lo no enviado sigue pendiente [uso real].
- [ ] Ficha: pauta, resumen y «Detalles del registro» claros. Sin registros dice «sin dato», no cero.
- [ ] Calendario y leyenda distinguibles en Mes, 3 meses y 12 meses. La última fecha se ve completa y se puede tocar.

## 7. Medidas corporales

- [ ] Encabezados alineados; contadores, tildes y flechas en columna.
- [ ] «Siguiente» recorre las 10 medidas sin tapar el campo. «Listo» solo cierra el teclado.
- [ ] Condición y Notas quedan visibles al escribir, también con una nota larga.
- [ ] El cursor es del color de la marca. En simulador, el de Notas se vio azul: anotá qué ves.
- [ ] Las guías abren y cierran sin perder lo escrito.
- [ ] Guardar solo algunas medidas, reabrir y editar: lo no medido sigue vacío [uso real].

## 8. Progreso

- [ ] Deslizar sobre un gráfico lee valores y no vuelve atrás; desde el borde izquierdo sí vuelve.
- [ ] Un scroll vertical que empieza sobre el gráfico sigue andando. El háptico no molesta en períodos largos.
- [ ] Un día parcial, un día sin datos y un cero no se confunden entre sí. Mirarlo también en Inicio y en Nutrición.
- [ ] Mis vistas y Explorar cargan completas, sin saltos.

## 9. Identidad clara y oscura

- [ ] Las cuatro pestañas en claro y oscuro, con brillo alto y bajo. ¿El fondo oscuro se ve en franjas?
- [ ] Campos, teclado, botones habilitados y deshabilitados, y un botón de borrar: todo legible.
- [ ] Sesión, descanso, Finalizar y recibo en los dos modos.
- [ ] Rutinas Amarillo y Arena en claro: se reconocen y se distinguen.
- [ ] Cambiar de modo con la app abierta: no se cierra ni quedan partes con el color anterior.

## 10. Liquid Glass, hápticos y accesibilidad

**Liquid Glass**
- [ ] Barra de pestañas, botones redondos y controles flotantes legibles sobre el contenido.
- [ ] Reducir transparencia: esas superficies pasan a opacas, en los dos modos. Incluye el índice de letras.

**Reducir movimiento**
- [ ] Hojas, pestañas, recibo y reordenamiento sin rebotes. «Tu día» se cierra con fundido.

**Texto grande, y después el máximo**
- [ ] Sesión: «Finalizar» entero, «Entrenar» como flecha, ningún número cortado y las acciones laterales completas. La fila se puede cerrar.
- [ ] Inicio: la fecha entra completa y «Ejercicios» no se corta en la sesión.
- [ ] Hojas de Suplementos, Medidas, Finalizar y Buscar: nada cortado ni inaccesible.

**VoiceOver**
- [ ] Inicio: dice «Resumen de esta semana» o «de la semana pasada», y deslizar arriba o abajo cambia de página.
- [ ] Sesión: se puede completar una serie, mover y quitar con las acciones del rotor.
- [ ] Nutrición, Suplementos y Medidas: orden lógico y botones con nombre.

## 11. Rendimiento y estabilidad

- [ ] Desplazar Nutrición y Progreso: fluido con vidrio y degradados. ¿Mejor, igual o peor que la build anterior?
- [ ] Entrenamiento completo con cambios de pestaña y bloqueo de pantalla: no se pierde la sesión ni el descanso.
- [ ] Volver después de más de una hora: la sesión sigue iniciada.
- [ ] Batería y temperatura normales durante el entrenamiento.
- [ ] Si la app se cierra sola: hora, pantalla y último gesto. El informe queda en Ajustes › Privacidad y seguridad › Análisis y mejoras › Datos de análisis.

## 12. Problemas abiertos: qué anotar si aparecen

| Problema | Qué se sabe | Qué anotar |
| --- | --- | --- |
| Botones superiores de la sesión vacíos | Solo se vio un instante en simulador, con texto máximo. Al bajar se ocultan a propósito | Si queda vacío o se completa solo, y qué hiciste antes |
| «Variante no disponible por ahora» | Aparece cuando falla la lectura; causa sin diagnosticar | Ejercicio, hora, red y si «Reintentar» lo resuelve |
| Deslizar muy rápido desde la tilde | En simulador no abre las acciones; ya pasaba antes | Si te molesta con el dedo |
| Hoja que se cierra sola | Pasa al cambiar tamaño de texto o transparencia con la hoja abierta; es previo | Qué hoja y si se perdió algo |
| Cierre al cambiar esos ajustes o el modo | Solo se vio en desarrollo, al recargar | Hora e informe |
| «Descanso» tapa parte de una fila con texto grande | Previo, corregido en parte | En qué tamaño empieza |

**Con texto máximo ya se sabe que:** «+ Agregar» del editor de rutinas se sale de la pantalla, algunos títulos se parten y, en pantallas angostas, «Descanso» se parte. No hace falta reportarlos de nuevo.

## Quedan fuera de este recorrido

- **iOS anterior a 26:** el descanso sin acceso repetido necesita otro iPhone.
- **Pendientes heredados de [#805](https://github.com/IS03/Ownlevel/issues/805), [#785](https://github.com/IS03/Ownlevel/issues/785) y [#689](https://github.com/IS03/Ownlevel/issues/689):** copiar comidas, plan del día, rango de repeticiones, avisos de músculos y medición de Progreso siguen abiertos con sus propias listas.
- **Biblioteca 2.0:** no está activada en esta build.
