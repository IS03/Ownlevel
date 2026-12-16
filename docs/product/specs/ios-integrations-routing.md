# F2.1 — Catálogo de integraciones y routing autenticado

Contrato vigente de la puerta de entrada externa de la app iOS (issue [#796](https://github.com/IS03/Ownlevel/issues/796)). Implementación y pruebas en TypeScript. Diseño de origen: [preflight F2.0](../f2-0-preflight-2026-12-16.md); alcance de producto: [spec de integraciones](ios-integrations.md).

## 1. Qué existe y qué no

| | Estado |
|---|---|
| Catálogo de diez acciones, parser, puerta de URLs, intención pendiente y destinos | Implementado en TypeScript, probado en Jest |
| Arranque en frío y en caliente sobre un iPhone o un simulador | **No verificado.** Las pruebas simulan las entregas de URL |
| Acciones en Siri, Atajos o Spotlight | **No disponibles.** No hay App Intents ni Swift (F2.2/F2.4) |
| Acciones en el menú del icono | **No disponibles.** No hay `UIApplicationShortcutItems` (F2.2) |
| Escrituras desde una integración | **Ninguna.** Todo abre una pantalla o un formulario que la persona confirma (F2.3) |

## 2. Dónde vive

Todo en `apps/mobile/src/integrations/`, con un único archivo de entrada para Expo Router:

| Pieza | Archivo | Responsabilidad |
|---|---|---|
| Catálogo | `catalog.ts` | Ids, parámetros y su transporte, validación, destino, fallback. Única definición |
| Parser | `link.ts` | Puro. Clasifica una URL externa: `root`, `auth`, `legacy`, `action` o `rejected` |
| Puerta | `native-intent.ts`, `app/+native-intent.tsx` | Decide qué recibe Expo Router, para la URL de arranque y para cada evento |
| Intención pendiente | `store.ts` | Una sola, en memoria: cuenta, fecha congelada, vencimiento, consumo único |
| Resolución | `resolve.ts`, `intent-host.tsx` | Espera sesión confirmada, lee lo necesario (solo GET) y navega |
| Destinos | `use-integration-request.ts` | La pantalla de destino abre su formulario existente cuando sus propias lecturas están listas |
| Formularios abiertos | `open-surfaces.ts` | Hojas y modales en pantalla; mientras haya uno, no se navega |

## 3. Qué URLs entran

Solo con el scheme de la variante (`ownlevel-dev` o `ownlevel-daily`). Antes de F2.1, Expo Router exponía **todas** las rutas de la app por scheme; ahora llegan al router únicamente estas:

| URL | Quién la produce | Tratamiento |
|---|---|---|
| `<scheme>://auth/callback…` | Login (OAuth/PKCE) | Pasa sin cambios, con su query y su fragmento; la valida la capa de auth |
| `<scheme>://train/session/<uuid>` | Live Activity de entrenamiento (`live-activity-sync.ts`) | Pasa sin cambios; sin query |
| `<scheme>://nutrition?add=resume` | Live Activity de comida sin terminar (`use-unfinished-meals.ts`) | Pasa sin cambios; exactamente esa query |
| `<scheme>://` | Abrir la app | Raíz |
| `<scheme>://expo-development-client/…` | Dev client, solo en builds de desarrollo | Raíz |
| Las dos anteriores con `<host>:<puerto>` delante | `Linking.createURL` en un build de desarrollo conectado a Metro | Igual que sin host, solo en builds de desarrollo |
| `<scheme>://i/<id>?…` | Integraciones | **No llega al router**: se valida y queda como intención pendiente |

Cualquier otra cosa (ruta interna, ruta desconocida, otro scheme, encoding dudoso, parámetros duplicados, más de 512 caracteres) se descarta: en frío abre Inicio, en caliente no hace nada. No hay wildcard ni ruta por defecto.

Inventario de productores revisado: los dos links de Live Activity y el callback de OAuth son los únicos. Los botones de la Live Activity usan `addUserInteractionListener` y los avisos locales navegan con `router.push`; ninguno pasa por una URL y no cambian. La navegación interna no pasa por la puerta.

## 4. Acciones

Los parámetros **URL** son públicos: una fecha civil o el id opaco de algo propio, revalidado contra la cuenta. Los parámetros **en proceso** son valores personales: nunca viajan en una URL (el parser los descarta) y entran solo por `requestIntegration(id, params)`, que hoy no tiene productor y es la entrada que consumirá F2.2.

| Id | URL | En proceso | Qué abre | Si no se puede resolver |
|---|---|---|---|---|
| `train.resume` | — | — | La sesión activa que confirma el servidor | Sin sesión: Entrenar con aviso. Lectura fallida o denegada: Entrenar, sin afirmar que no hay sesión |
| `train.start` | `routine` | — | La rutina, si es propia y activa: se inicia desde ahí, con su confirmación. Sin rutina: hoja «Nueva sesión» | Rutina ajena, archivada o ilegible: la hoja. Con sesión activa: Entrenar con aviso. Sin poder leer si hay sesión: Entrenar, sin hoja |
| `food.log` | `saved` | — | Menú «Agregar» de hoy; con `saved`, la lista rápida con esa comida preseleccionada y su vista previa | La comida ya no está: lista rápida. Intento pendiente: Nutrición con su recuperación |
| `supplement.log` | `supplement`, `date` | — | La hoja del día de F1.2b, acotada al suplemento si ese día lo tiene | Suplemento ajeno: la hoja completa. Sin tomas, sin lectura o denegada: Nutrición en esa fecha. Cambio sin confirmar: su recuperación |
| `nutrition.show` | `date` | — | Nutrición en esa fecha | Los estados propios de Nutrición |
| `metric.log` | `metric`, `date` | — | La hoja de esa métrica, si es editable ese día | Sin métrica utilizable: el editor de métricas del día. Día no editable: la pantalla de métricas |
| `water.log` | `date` | — | La hoja de la métrica con `systemKey: water`, si hay exactamente una editable | El editor de métricas del día |
| `steps.log` | `date` | `total` (entero ≥ 0, el 0 cuenta) | La hoja de la métrica con `systemKey: steps`; `total` entra en modo Reemplazar, visible y editable | El editor de métricas del día, sin precompletar |
| `sleep.log` | `date` | `minutes` (0–1440) | La hoja de la métrica de duración con `systemKey: sleep`; `minutes` entra en modo Reemplazar | El editor de métricas del día, sin precompletar |
| `weight.log` | `date` | `kg` (> 0, hasta 999,99, dos decimales) | La hoja de peso de esa fecha. Con `kg`, como carga nueva: si el día ya tiene peso, aparece el «Guardá de nuevo para reemplazarlo» de siempre | Cuerpo sin hoja, con su recuperación o su estado de error |

Reglas comunes:

- Ninguna acción escribe, inicia una sesión ni confirma nada. Abrir una pantalla no se informa como éxito.
- Parámetro desconocido, id mal formado o valor fuera de rango: se descarta y la acción abre sin él.
- Fecha mal formada, inexistente o futura: se rechaza el link entero. Descartarla movería la acción a hoy sin avisar.
- Si falta la fecha, es la del día de recepción y queda fija aunque la resolución cruce la medianoche. `food.log` que cruzó la medianoche abre ese día, sin abrir un formulario de hoy.
- Ninguna métrica se identifica por nombre ni se crea.

## 5. Sesión, cuenta y entregas

- Una sola intención pendiente; una nueva reemplaza a la anterior. Vive en memoria: si la app muere, se pierde.
- Vence a los 3 minutos sin resolverse. Ya resuelta, la pantalla de destino tiene 20 segundos para abrir su formulario.
- Solo se resuelve con sesión confirmada (`SIGNED_IN`). Con sesión retenida pero sin confirmar, espera.
- Recibida con sesión, queda atada a esa cuenta: logout u otra cuenta la descartan, también si la resolución ya estaba leyendo.
- Perder la confirmación de la sesión (`TRANSIENT_ERROR`, o el `BOOTSTRAPPING` de un reintento) invalida lo que ya se había tomado: la resolución en curso y la oferta al destino, aunque después vuelva la misma cuenta. Lo que todavía no se había tomado sigue esperando a esa cuenta.
- El vencimiento de 3 minutos se vuelve a comprobar cuando terminan las lecturas, antes de navegar.
- Recibida sin sesión, después del login conservan solo la acción y la fecha: ids y valores se descartan.
- La misma URL entregada dos veces en 2 segundos (URL de arranque + evento) cuenta una vez.
- No se registran URLs en logs ni se guarda nada en disco, preferencias o App Groups.

## 6. Qué no se interrumpe

Se navega solo desde las cuatro raíces de tab, `Métricas diarias` o `Cuerpo`, y solo si no hay una hoja o un modal con formulario abierto. En cualquier otro caso se muestra «Tenés algo abierto» y la intención se descarta: no queda esperando para dispararse después. La condición se vuelve a comprobar después de las lecturas.

Lo mismo vale mientras se espera. Si durante las lecturas la persona cambia de pantalla, o abre una hoja y la cierra, no se navega. Ya en camino al destino, la oferta se descarta si la persona va a otra pantalla, sale del destino, abre una hoja o elige otro día en Nutrición o en Métricas diarias; volver después no la reactiva.

En el destino, un borrador abierto o un intento durable sin resolver (comida, métricas, peso, suplementos) gana siempre: la acción se da por terminada sin abrir nada y queda visible la recuperación existente.

## 7. Límites conocidos

- Desde una pantalla interna que no está en la lista (historial, Ajustes, un detalle) la acción se rechaza aunque esa pantalla fuera de solo lectura. Es la opción conservadora; ampliar la lista requiere comprobar cada pantalla.
- El registro de hojas abiertas es explícito (`useBlocksExternalEntry`): `AppSheet` y los modales con formulario de las pantallas alcanzables ya lo usan; **un modal nuevo con formulario que no use `AppSheet` tiene que agregarlo**. Los diálogos y menús nativos (Alert, action sheets) no se detectan.
- `water.log` no precompleta cantidad: la hoja de métricas distingue sumar y reemplazar, y qué significa un «500 ml» que llega de afuera es una decisión de F2.3.
- `metric.log`, `water.log`, `steps.log` y `sleep.log` dependen de la lectura del día; si tarda más de 20 segundos no se abre el formulario.

## 8. Pendiente de validación nativa (no acreditado)

1. Que `app/+native-intent.tsx` reciba la URL de arranque y los eventos en un build real de Diario y de Dev, con `enableSceneSupport`.
2. Que ninguna URL legítima del sistema o del dev client quede fuera de la tabla de §3.
3. El login de Google de punta a punta, con la puerta puesta.
4. Los toques en las dos Live Activities, en frío y en caliente.
5. Presentación de la hoja de destino justo después de un cambio de tab, y del aviso «Tenés algo abierto» con un modal nativo presente.

## 9. Checklist de QA física

Con un build que incluya F2.1 (no autorizado todavía). Los links se pueden abrir desde Notas o Safari con el scheme de la variante.

- [ ] Login con Google, con la app cerrada y con la app abierta.
- [ ] Tocar la Live Activity de un entrenamiento en curso: abre esa sesión.
- [ ] Tocar la Live Activity de una comida sin terminar: abre esa comida.
- [ ] `i/train.resume` con y sin entrenamiento en curso; y en modo avión.
- [ ] `i/food.log` con la app cerrada: abre Nutrición con el menú Agregar, una sola vez.
- [ ] `i/weight.log` con un peso ya cargado hoy: abre ese peso; cancelar no cambia nada.
- [ ] `i/train.start`: abre «Nueva sesión» y no inicia nada solo.
- [ ] `i/supplement.log`, `i/nutrition.show?date=<fecha pasada>`, `i/metric.log`, `i/water.log`, `i/steps.log`, `i/sleep.log`: cada uno en su destino.
- [ ] Con una comida a medio cargar, abrir `i/weight.log`: aparece «Tenés algo abierto» y la comida sigue como estaba.
- [ ] Con sesión cerrada, abrir `i/food.log`, loguearse: abre el menú Agregar después del login.
- [ ] Abrir `<scheme>://settings/delete-account`: no abre esa pantalla.
- [ ] Repetir lo anterior en Diario (`ownlevel-daily`) y comprobar que un link de Dev no abre nada en Diario.

## 10. Evidencia de F2.1 (16/12/2026)

Base `bdb057ec`. Todo en `apps/mobile`, sobre el árbol del PR:

| Verificación | Resultado |
|---|---|
| `npm run test` (suite Mobile completa, una corrida) | 333 suites, 4041 pruebas, todas pasan |
| `npm run typecheck` · `npm run lint` · `npm run config:check` | Sin errores |
| `src/integrations/*.test.*` | Parser y entradas adversariales, links existentes, frío/caliente simulado, doble entrega, vencimiento, login/logout/cambio de cuenta, respuesta tardía, pantallas y hojas abiertas |
| Tests de destino, dentro de las suites de cada pantalla (`describe('integration requests (F2.1)')`) | Nutrición, Cuerpo, Métricas diarias, Suplementos y Entrenar: formulario correcto, borrador o intento pendiente intactos, sin escrituras |

No se hicieron builds, export, simulador, instalación, pruebas SQL ni cambios de backend. Esta evidencia es de JavaScript: no sustituye §8 ni §9.

### Cierre focalizado (revisión de `09fa8b7b`)

Revocación temporal de la sesión y espera en el destino. Los casos se reprodujeron en rojo antes de corregirse.

| Verificación | Resultado |
|---|---|
| Store, host y hook (`src/integrations`, incluye `use-integration-request.test.tsx`) y los cinco consumidores (Nutrición, Métricas diarias, Cuerpo, Suplementos, Entrenar) | 9 suites, 435 pruebas, todas pasan |
| `npm run typecheck` · `npm run lint` · `npm run config:check` | Sin errores |

No se repitió la suite completa: el cambio queda en `src/integrations` y en una línea de dos consumidores. Sin build ni verificación nativa.
