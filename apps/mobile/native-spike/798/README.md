# Spike #798 — App Intent y menú del icono (solo Dev)

Experimento de F2.0. No es F2.2 y no se mergea por sí solo.

## Qué agrega

- Un `AppIntent` «Registrar comida» y su `AppShortcutsProvider` (`OwnlevelSpike798Intents.swift`).
- Una acción en el menú del icono, estática, en `Info.plist`, y su handler en `AppDelegate`.
- Ambos terminan en `OwnlevelSpike798.openFoodLog()`, que entrega `ownlevel-dev://i/food.log` al manejo de URLs que la app ya tiene. Desde ahí decide F2.1: allowlist, sesión y destino. No hay segundo router ni cambios de TypeScript en runtime.

No lee tokens, no hace red, no guarda nada y no escribe datos. Sin entitlements, App Groups, access groups ni dependencias nuevas.

## Cómo se genera

Los archivos viven acá, versionados. `with-spike-798.js` los copia al proyecto generado y los agrega al target de la app. Solo corre con la variable puesta al generar:

```bash
cd apps/mobile
# con apps/mobile/ios ausente (mover el actual a .local/, no borrarlo)
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 OWNLEVEL_IOS_SPIKE_798=1 npm run ios:prepare-locked
```

Sin la variable, la generación es la del baseline. Con la variable y `EXPO_PUBLIC_IOS_VARIANT=daily`, `app.config.js` falla. Diario se deriva de `ios/`, así que `ios:daily prepare` también se niega si ese proyecto contiene el spike.

## Cómo llega la URL

| Caso | Camino |
|---|---|
| Menú del icono, app cerrada | `EXExpoAppSceneDelegate` pasa `connectionOptions.shortcutItem` al `AppDelegate` en el mismo turno en que arranca React Native, antes de que corra JS. `expo-linking` guarda la URL como inicial y Expo Router la lee al montar (`initial: true`). |
| Menú del icono, app abierta o suspendida | `windowScene(_:performActionFor:)` → `AppDelegate` → `RCTLinkingManager` emite el evento `url` (`initial: false`), igual que un deep link. |
| App Intent, app cerrada | `openAppWhenRun` abre la app y después corre `perform()`. Si JS todavía no leyó la URL inicial, la toma; si ya está escuchando, llega como evento. |
| App Intent, app abierta o suspendida | Evento `url`, igual que arriba. |

Esto sale de leer el código de Expo 57; **no está probado en dispositivo**. El punto a mirar es el App Intent en frío: si `perform()` corre después de que Expo Router leyó la URL inicial y antes de que se suscriba, la app abriría en Inicio sin navegar. Si aparece, el arreglo es retener la URL en memoria hasta que JS esté listo.

## Límites conocidos

- Las frases están en español sobre la región de desarrollo por defecto del proyecto. Que Siri en español las reconozca puede necesitar un `AppShortcuts.xcstrings`; no está resuelto ni prometido.
- `openAppWhenRun` está deprecado desde iOS 26 en favor de `supportedModes`; se usa porque el target es 16.4.
- El scheme y el bundle ID de Dev están fijos a propósito.

## Cómo se revierte

Borrar esta carpeta, `src/config/ios-spike-798.test.ts` y las líneas marcadas `#798` en `app.config.js` y `scripts/ios-daily.mjs`. En el iPhone, instalar encima un build de Dev sin el spike.
