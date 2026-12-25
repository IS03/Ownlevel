# App Intent «Registrar comida» y menú del ícono (F2.2b)

Van en **todas** las builds, sin variable de entorno. `app.config.js` incluye siempre el plugin, y `ios:daily prepare` toma el resultado del proyecto generado, como con la Live Activity.

## Qué agrega

- Un `AppIntent` «Registrar comida» y su `AppShortcutsProvider` (`OwnlevelAppIntents.swift`).
- Una acción estática en el menú del ícono (`Info.plist`) y su manejo en `AppDelegate`.
- Las dos terminan en `OwnlevelQuickEntry.openFoodLog()`, que entrega `<scheme de la variante>://i/food.log` al manejo de URLs que la app ya tiene. Desde ahí decide F2.1: allowlist, sesión y destino.

No lee tokens, no hace red, no guarda nada y no escribe datos. Sin entitlements, App Groups ni dependencias nuevas.

## Cómo se genera

`with-app-intents.js` copia los `.swift` al proyecto generado. Si cambia cualquiera de ellos, hay que regenerar `apps/mobile/ios` ([reproducibilidad](../../../../docs/mobile/ios-reproducibility.md)); `ios:daily prepare` se niega a preparar Diario desde un proyecto que no los tenga iguales, y `verify` comprueba la acción del menú y los metadatos del App Intent en el producto.

## Cómo llega la URL

| Caso | Camino |
|---|---|
| Menú del ícono, app cerrada | `EXExpoAppSceneDelegate` pasa la acción al `AppDelegate` antes de que corra JS; `expo-linking` la guarda como URL inicial. |
| Menú del ícono, app abierta o suspendida | Evento `url`, como un deep link. |
| App Intent | `openAppWhenRun` abre la app y `perform()` entrega la URL: inicial o evento, según si JS ya escucha. |

Sale de leer el código de Expo 57; **no está probado en dispositivo**. Riesgo abierto: el App Intent en frío, si `perform()` corre entre la lectura de la URL inicial y la suscripción. Si pasa, la app abre en Inicio sin navegar.

## Límites

- El menú trae solo «Registrar comida». Elegir acciones en Ajustes sigue oculto (`SHOW_QUICK_ACTIONS`) hasta que lo nativo las lea.
- Las frases de Siri están en español sobre la región de desarrollo por defecto; que se reconozcan no está probado.
- `openAppWhenRun` está deprecado desde iOS 26; se usa porque el target es 16.4.
