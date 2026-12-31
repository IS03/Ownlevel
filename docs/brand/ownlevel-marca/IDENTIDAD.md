# OWNLEVEL · Identidad de marca

Versión 1.1 · diciembre 2026. Las láminas de referencia están en el canvas de diseño (76 a 82).

## Nombre
**OWNLEVEL.** Se escribe siempre en mayúsculas en el logo. En texto corrido: OWNLEVEL.
Pendiente: registro en el INPI, clases 9 (software) y 41 (servicios de entrenamiento).

## Logo
- **Isotipo 60 A:** una "O" en bloque y una "L" con el palo bajo, ambas inclinadas, con el pie de la L en champagne.
- **Logotipo:** "OWN" en Hanken Grotesk 300 + "LEVEL" en Hanken Grotesk 700, con un espaciado entre letras de 0,2 em. En los archivos ya está convertido a curvas.
- **Versiones:**
  - Horizontal y vertical.
  - Oscuro (blanco + #C9B68A) y claro (#18181B + #7D6A3C).
  - Un solo color, blanco o negro, para fotos y sellos.
- **Tamaño mínimo del isotipo:** 20 px. Por debajo, usar el ícono de la app.
- **No:** cambiar colores, estirar, rotar, ponerle sombras ni escribir el logotipo con otra fuente.

## Ícono de la app
- Isotipo blanco y champagne sobre un degradado grafito (#26262A → #09090B), ocupando el 62 % del ícono.
- **iOS:** versión principal, oscura y teñida. El ícono de vidrio de iOS 26 se arma en Icon Composer con dos capas: la O con el palo de la L, y el pie.
- **Android:** ícono adaptativo con fondo #09090B y versión monocromática.

## Colores
**Identidad predeterminada: Azul nocturno y un solo acento champagne** (Dirección, 30/12/2026, [#1013](https://github.com/IS03/Ownlevel/issues/1013)). En la app móvil, cada persona puede elegir otra: [Apariencia](#apariencia-personal). Un fondo frío y profundo, con el champagne como única luz cálida. Las tablas completas están en `tema/tokens.ts` (`azulNocturno`).

| Rol | Oscuro | Claro |
|---|---|---|
| Fondo | #090D15 | #E3E8EF |
| Tarjeta | #17202D | #F6F8FB |
| Elevado (chips, pistas, fondos de ícono) | #253041 | #C9D2DF |
| Campo (inputs, buscador, accesos de Rápido) | #253041 | #F9FBFD con borde #C6CFDB |
| Acción principal (relleno / texto) | #C9B68A / #1A1710 | #C9B68A / #1A1710 |
| Borde | blanco al 8 % | #C2CCD9 |
| Texto | #F4F4F5 | #141A24 |
| Texto secundario | #A9B2C2 | #4C5563 |
| Acento | #C9B68A | #66552E (texto e íconos) |
| Fondo de acento | champagne al 11 % | champagne al 28 % |
| Hero | degradado #DCCBA3 → #A8935F, texto #1A1710 | igual |
| Error (solo del sistema) | #F2978E, fondo al 12 % | #932A22, fondo al 9 % |

- **Capas.** Fondo, tarjeta y elevado se distinguen por tono, sin sumar bordes. En claro, la tarjeta es más clara que el fondo, sin llegar a blanco; en oscuro, también.
- **Luz de fondo.** Cada pantalla lleva dos degradados fijos: uno amplio arriba a la derecha y otro tenue abajo a la izquierda. No se mueven con el contenido ni se animan. La sesión activa y las hojas van sin luz de fondo.
- **Campos.** Nunca un blanco plano: reciben luz desde arriba a la izquierda y se asientan abajo a la derecha. Los accesos de Rápido suman un brillo champagne tenue en la esquina. El color de campo queda como base por si el degradado no se dibuja.
- **Contraste.** Texto, texto secundario, acento y error llegan a 4,5:1 sobre fondo, luz, tarjeta, elevado y campo. El error también llega sobre su propio fondo tintado. Una prueba lo verifica para cada paleta.
- **Logo e ícono** no cambian: conservan #7D6A3C y el degradado grafito.

**Web** sigue en grafito + champagne hasta M9.4. Sus valores están congelados en `webPalette`; Mobile no los usa.

**Grafito cálido** quedó como estudio, no implementado: [identidad cromática §9](../../product/research/identidad-cromatica.md#9-tokens). Una paleta nueva define los dos modos completos (`BrandPalette`). El modo Sistema, Claro u Oscuro se elige aparte.

**Reglas:**
- **Un solo acento a la vez.** El acento activo (champagne, si no se elige otro) es para lo importante: botón principal, serie activa y récord.
- **En modo claro,** el relleno del acento (champagne #C9B68A) no se usa para texto, porque no se lee: el texto lleva su tinta (#66552E).
- **Sin rojo ni verde de "bien/mal"** sobre los datos del usuario. El rojo es solo para fallas del sistema (sincronización, pagos) y para acciones de borrar.
- **Subas y bajas** se marcan con flecha, no con color.

### Apariencia personal

En Ajustes → Apariencia ([#1046](https://github.com/IS03/Ownlevel/issues/1046)). Se guarda en el teléfono y no cambia datos. Los valores viven en `tema/paletas.ts`; las pantallas solo leen la paleta activa.

| Paleta | Carácter | Acento propio | Otros acentos |
|---|---|---|---|
| **Azul nocturno** (predeterminada) | Frío y profundo | Champagne | Acero, Perla, Cobre, Malva |
| Grafito neutro | Negro y gris, sin tinte | Perla | Champagne, Acero, Salvia, Cobre, Malva |
| Oliva mineral | Verde seco | Salvia | Champagne, Perla, Cobre |
| Cobre oscuro | Marrón rojizo | Cobre | Champagne, Perla, Salvia |

| Acento | Relleno | Tinta en claro |
|---|---|---|
| Champagne | #C9B68A | #66552E |
| Perla | #D3D6DC (en claro, #A3A8B2) | #3E434C |
| Acero | #8FB9E0 | #285680 |
| Salvia | #A9C28C | #435C29 |
| Cobre | #DCA06E | #7C451B |
| Malva | #C2ABDD | #5B4585 |

- **Paleta completa.** Cambia fondo, superficies, luz, bordes, acento, gráficos, anillos, intensidad y selección, en claro y en oscuro. El modo se elige aparte.
- **Combinaciones curadas.** Cada paleta ofrece solo los acentos que pasan los mínimos de contraste; no hay selector libre de color. Cada paleta recuerda el suyo.
- **Series.** El acento es siempre la primera; las demás se ordenan para no parecérsele.
- **No cambian:** el rojo de error, los colores de rutina, el logo, el ícono, la pantalla de carga, el ingreso y las actividades en vivo.
- **Profundidad del fondo.** Desactivado, Suave, Normal e Intenso. Intenso extiende la luz, no la aclara, para que el texto se siga leyendo.
- **Transparencia de los controles** (iOS). Sistema, Reducida y Sólida. «Reducir transparencia» de iOS siempre prevalece. La barra de pestañas la dibuja iOS y solo sigue ese ajuste.

### Colores de rutina · C4

Las claves guardadas identifican rutinas; no califican los datos personales. Solo pintan una tira o un punto de identidad y las muestras del selector de color. Nunca cambian el color de botones, acciones principales ni estados activos: esos siguen usando el acento activo. Un color ausente o desconocido no agrega una tira gris ni oculta la rutina.

Amarillo y Arena claros se oscurecieron con el mismo matiz para llegar a 3:1 sobre fondo, tarjeta y campo (30/12/2026). Las claves guardadas no cambian. Web conserva los tonos anteriores hasta M9.4: #B08A3E y #A8935F.

Decisión aprobada el 12 de octubre de 2026: conservar las ocho claves existentes y remapear sus tonos simultáneamente en Mobile y Web, sin migrar datos. Ampliar a doce claves mediante EXPAND antes de habilitar su elección en Mobile. Arena se parece al champagne, pero conserva exclusivamente el rol de identidad de rutina.

| Clave | Nombre | Claro | Oscuro |
|---|---|---|---|
| violet | Violeta | #6B5BA8 | #A99BD6 |
| indigo | Índigo | #4A5694 | #8E97D0 |
| blue | Azul | #3F6A96 | #7FA3C9 |
| cyan | Celeste | #2F7A72 | #6FB3AA |
| green | Verde | #5E7346 | #9DB07F |
| yellow | Amarillo | #9A7420 | #D4B26A |
| orange | Naranja | #A3573A | #D08C6A |
| rose | Rosa | #9C4A6B | #CF8AA6 |
| sand | Arena | #8F7F56 | #DCCBA3 |
| stone | Piedra | #8A7F72 | #B8AC9C |
| slate | Pizarra | #5B6B7A | #9AAABB |
| graphite | Grafito | #3F3F46 | #A1A1AA |

El check de selección usa el token de marca con mayor contraste sobre cada muestra, con al menos 3:1. No se presupone que deba ser blanco; los tonos oscuros de interfaz necesitan un check oscuro.

## Tipografía
- **Fuente:** SF Pro (la del sistema) en toda la interfaz, salvo que la persona elija otra en Ajustes → Apariencia: **Redondeada** (SF Rounded) o **Serif** (New York). Las tres vienen con iOS: no se agregan archivos ni licencias y conservan pesos, cifras tabulares y Dynamic Type. Las flechas se dibujan siempre en SF. Los títulos de las barras de iOS, la barra de pestañas, los menús y los segmentados nativos quedan en SF Pro. En Android se ve Roboto y en la web la fuente del sistema de cada equipo.
- **Escala de iOS:**

| Estilo | Tamaño / peso |
|---|---|
| Large Title | 34 / 700 |
| Title 1 | 28 / 700 |
| Title 2 | 22 / 700 |
| Headline | 17 / 600 |
| Body | 17 / 400 |
| Subheadline | 15 / 400 |
| Footnote | 13 / 400 |
| Caption | 12 / 500 |
| Número destacado | 56 / 700 |

- **Número destacado:** solo para el número principal de una hoja o un bloque héroe (las kcal de una comida, el valor que estás cargando). Uno por pantalla como máximo y siempre con cifras tabulares. No es un título: los títulos usan la escala de iOS.
- **Números:** siempre con cifras tabulares (`fontVariant: ['tabular-nums']`), para que no "bailen" cuando cambian.
- **Hanken Grotesk** se usa solo en el logotipo.
- **Letra grande (Dynamic Type):** el texto siempre respeta el tamaño que eligió la persona; nunca se desactiva el escalado. Con letra grande, los pares etiqueta/valor se apilan y el texto pasa a otra línea en lugar de cortarse con "…" o achicarse.
- En Mobile, el texto usa los estilos de esta escala (`AppText`, `Heading`); no se escriben tamaños sueltos en el código.

## Sistema (77 B · Equilibrado)
- **Radios:**

| Elemento | Radio |
|---|---|
| Tarjeta | 20 |
| Fila o elemento interno | 12 |
| Botón | 14 |
| Chip | 10 |
| Input | 12 |
| Hoja modal | 28 |
| Barra de pestañas | 26 |

- **Espacios:** solo 4, 8, 12, 16, 20, 24, 32 y 40.
- **Medidas fijas:**

| Medida | Valor |
|---|---|
| Margen de pantalla | 16 |
| Relleno de tarjeta | 18 |
| Separación entre bloques | 12 |
| Alto de botón | 50 |
| Alto de input | 48 |
| Alto de fila de serie | 44 |
| Zona táctil mínima | 44 |

- **Barra de pestañas:** flotante, a 16 de los bordes, con vidrio. Cuatro pestañas: Inicio, Entrenar, Nutrición y Progreso.
- **Vidrio:** solo en controles. Va en la barra de pestañas, los botones flotantes, la barra superior al hacer scroll, los controles sobre fotos o gráficos y el temporizador flotante.
- **Sin transparencia:** con "Reducir transparencia", en Android y en iOS anterior a 26, los controles son sólidos, con el color de tarjeta y un borde neutro que los separa del fondo.
- **Sin vidrio:** tarjetas, filas, listas, inputs y el hero.
- **Excepción · panel "Tu día" de Nutrición (16/10):** va en vidrio aunque contiene contenido. Se justifica porque es un panel de acciones: desde ahí cargás métricas y abrís el detalle del día. Tiene un fondo sólido de respaldo con "Reducir transparencia", en Android y en iOS anterior a 26. No se extiende a otras tarjetas.
- **Estilo editorial (16/10):** Nutrición, Ajustes y Progreso › Tus etapas no usan tarjetas blancas. El contenido va directo sobre el fondo con su luz de fondo, con titulares grandes y renglones separados por una línea fina. Las tarjetas quedan para lo que de verdad es un objeto aparte (una hoja, una comida abierta).

## Íconos (78 A)
- **Librerías:** SF Symbols en iOS (`expo-symbols`) y Lucide en Android y web, con trazo 2.
- **Tamaños:** 24 en la barra de pestañas, 20 en filas y botones, 17 junto a texto Body.
- **Color:** gris secundario en reposo y acento cuando está activo.

## Pantalla de carga (79 A)
- Solo el isotipo centrado, sobre el color de fondo de la app: #090D15, o #E3E8EF en claro. Sin texto.

## Movimiento y vibración (80 B · Nativo)
- **Duraciones:** 200 ms en lo rápido y 300 ms en lo normal. Resorte suave sin rebote visible (damping 28, stiffness 240). Al presionar, el elemento se achica al 95 %.
- **"Reducir movimiento":** si el usuario lo tiene activado, todo pasa a fundidos.
- **Al tocar:** velo champagne suave (entra 120 ms, sale 200 ms) y achicar a 98,5 % en filas y tarjetas, 95 % en controles; con Reducir movimiento, solo el velo. Valores derivados de los tokens en `apps/mobile/src/design-system/interaction.ts`.
- **Vibración por evento:**

| Evento | Vibración |
|---|---|
| Cambiar peso o reps | selección (tic) |
| Terminar una serie | impacto medio |
| Fin del descanso | impacto fuerte |
| Récord | éxito |
| Terminar entrenamiento | éxito |
| Error del sistema | error |

- La vibración se puede apagar desde los Ajustes de la app.

## Tono de los textos (81 B · Compañero de gym)
Cálido y argentino. Frases cortas, alguna exclamación, nunca exagerado.

**Reglas:**
- Voseo siempre.
- Números exactos, en el mismo formato que en pantalla (111,5 kg).
- **Nunca culpa ni presión:** nada de "no te rindas", "rompiste tu racha" o "te estás quedando atrás".
- Sin emojis en la interfaz.
- Las exclamaciones se reservan para logros reales (récord, fin de entrenamiento). Nunca en errores ni en avisos.

**Ejemplos:**

| Situación | Texto |
|---|---|
| Bienvenida | ¡Bienvenido! Arranquemos por cómo venís entrenando, así la app se adapta a vos. |
| Récord | ¡Récord! Sentadilla, 111,5 kg × 5. Eso se trabajó. |
| Sugerencia de carga | Hoy probá con 2,5 kg más en sentadilla. La última vez te sobró. |
| Fin del entrenamiento | ¡Listo! 55 minutos y 18 series. Buen día. |
| Varios días sin entrenar | Hace unos días que no pasás por el gym. Todo bien: la rutina te espera tal cual. |
| Semana floja | Semana cortita: 2 de 4. Pasa. La próxima la arrancamos de nuevo. |
| Recordatorio | Hoy es día de pierna. ¿Vamos? |
| Error | Uy, no pudimos sincronizar. Tranqui: está todo guardado y lo volvemos a intentar. |

## Estados vacíos (82 B · Vista previa de ejemplo)
- La pantalla real con datos de muestra apagados (líneas punteadas y grises) y la etiqueta **EJEMPLO** siempre visible.
- **Debajo:** una frase que explica qué va a pasar ("Con dos entrenamientos esta línea pasa a ser tuya") y el botón principal.
- **Nunca** usar datos de ejemplo con el color de acento ni con números que parezcan reales del usuario.

## Gráficos
- **Un solo dato:** el acento, con el período anterior en gris.
- **Comparar:** máximo 4 series, en este orden (Azul nocturno con Champagne; las demás combinaciones, en `tema/paletas.ts`):

| Orden | Oscuro | Claro |
|---|---|---|
| 1 | #C9B68A | #66552E |
| 2 | #7FA3C9 | #3F6A96 |
| 3 | #A99BD6 | #6B5BA8 |
| 4 | #D08C6A | #A3573A |

- Cada línea lleva su nombre al final, sin leyenda aparte.
- **Intensidad y calendario:** escala de 5 pasos, del día vacío al acento.
- **Día parcial:** el mismo color, más suave y parejo, sin degradado: 60 % en oscuro y 75 % en claro. Llega a 3:1 sobre fondo, luz, tarjeta, elevado y campo y no se confunde con un día completo.
- **Día sin datos:** anillo punteado en gris neutro. Nunca se dibuja como un cero.

## Archivos
- `logo/`, `app-icon/`, `web/` y `splash/`: archivos listos para usar (ver `LEEME.md`).
- `tema/tokens.ts`: fuente única de todos los valores, incluida la paleta congelada de Web.
- `tema/paletas.ts`: paletas y acentos elegibles en la app móvil. Web no lo usa.
- `tema/theme.ts`: tema para Expo.
- `tema/haptics.ts`: vibración.
- `tema/theme.css`: Tailwind v4, referencia para M9.4. Web todavía no lo usa.
