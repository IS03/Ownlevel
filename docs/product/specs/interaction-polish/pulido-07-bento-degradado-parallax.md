# Encargo pulido-07: bento, degradado de logros y parallax, solo en lugares puntuales

Repo: ~/Developer/OWNLEVEL (IS03/Ownlevel), apps/mobile. Sin build, sin instalación, sin backend, sin dependencias nuevas. Rama `feat/pulido-07-acentos`, PR en borrador.
Spec: docs/product/specs/interaction-polish.md, tabla «Evaluación de estilos pedidos» y D5 (aprobada el 19/12/2026: hacerlo después de 01 a 06).
**Gate:** arrancar solo con pulido-01 a 06 en main y vistos por el PO en el iPhone. Si no se cumple, no empezar.
**Estado, 24/12/2026:** gate cumplido e integrado en main ([PR #938](https://github.com/IS03/Ownlevel/pull/938)); falta la QA física ([#805](https://github.com/IS03/Ownlevel/issues/805)).

## Problema
Nacho pidió evaluar bento, glassmorphism, gradient mesh, parallax y neumorphism. La spec decidió: neumorphism afuera; glass ya está donde corresponde (solo controles); los otros tres, en uno o dos lugares donde suman sin romper la marca.

## Qué hacer
1. **Bento en Progreso › Mis vistas** (`src/progress/my-views.tsx`): la grilla ya es de mosaicos; darle pesos distintos (una pieza de ancho completo para la vista principal, el resto en dos columnas) con radio `card` 20, padding 18 y espacio 12. Sin vidrio en las piezas. Con texto grande (fontScale > 1,3), una columna.
2. **Bento en el resumen al terminar** (`src/training/post-workout-screen.tsx`): agrupar las cifras del resumen en piezas de distinto peso (la principal con número Hero, el resto en dos columnas). Usa el `AnimatedNumber` con `countFromZero` de pulido-05; no agregar cifras que el contrato no trae.
3. **Degradado de logros**: el degradado hero de marca (IDENTIDAD.md, de `#DCCBA3` a `#A8935F`, tomado de los tokens, nunca copiado) solo en el récord y en el entreno terminado. No en fondos diarios ni en tarjetas comunes (D8 de Diseño 2.0: sin colores de atmósfera nuevos). Contraste del texto encima ≥ 4,5:1.
4. **Parallax en la ficha de catálogo** (`src/catalog/catalog-detail-screen.tsx`): la imagen de cabecera se estira al tirar hacia abajo y sube un poco más lento que el contenido al bajar. Reanimated con `useAnimatedScrollHandler`, en el hilo de UI. Con «Reducir movimiento», imagen fija. Sin parallax en listas ni en Inicio.

## Criterios de aceptación
- Ningún cambio de datos, cifras, guardado ni navegación.
- Sin vidrio en tarjetas ni neumorphism. Colores solo desde tokens.
- Reduce Motion: parallax apagado; el resumen aparece sin conteo.
- Dynamic Type grande: las grillas pasan a una columna sin cortar texto.
- npm run validate en verde.

## Cómo verificar en el iPhone (QA física diferida)
Mis vistas en claro y oscuro con texto normal y grande; terminar un entreno y ver el resumen; abrir un récord; abrir una ficha del catálogo (interruptor encendido en la build de prueba) y tirar hacia abajo.

## Cierre
Informe con HEAD y qué se dejó afuera con motivo. Sin capturas.
Modelo: Sonnet con esfuerzo medio.
