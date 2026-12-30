# Registro no bloqueante (Frente 05 bis, [#1038](https://github.com/IS03/Ownlevel/issues/1038))

Solo Mobile iOS. Confirmás un registro, la hoja se cierra y seguís usando la app; una cápsula sobre la navbar cuenta cómo va.
Sin contratos, migraciones, dependencias ni persistencia nuevas.

## Preflight de escrituras

| Flujo | Intento guardado en el teléfono | Clave idempotente / versión | En segundo plano |
| --- | --- | --- | --- |
| Comida rápida y alimento por cantidad | Uno por cuenta | Sí | Sí |
| Plato | Uno por cuenta | Sí | Sí |
| Comida a mano, alta y edición | Uno por cuenta | Sí; la edición además exige la versión | Sí |
| Métrica del día e Inicio (un toque) | Uno por cuenta, compartido por Inicio, Nutrición y Métricas | Sí, con versión | Sí |
| Borrar comida; copias, recetas y previstos | Sí | Sí | No: conservan su revisión |
| Comidas guardadas, biblioteca de alimentos, objetivos y contexto | Sí | Sí | No: son configuración |
| Suplementos | Propio | Sí | No: conserva su respuesta en la fila |
| Rutina activa y cierre de sesión | Propio | Sí | No: conservan sus conflictos y su revisión |

## Reglas

- La hoja se cierra **después** de validar y de guardar el intento en el teléfono, nunca antes. Cancelar no guarda.
- Cerrar la hoja o cambiar de pestaña no cancela, repite ni deshace la escritura. La tilde aparece solo con la confirmación del servidor.
- Hay **una** cápsula. Orden: lo que necesita atención, lo que sigue guardando, lo confirmado. Con varios registros muestra el recuento y se abre en una lista.
- Un error no se descarta ni vence. «Comprobar» repite el **mismo** intento con su clave; «Revisar» reabre la hoja con lo escrito. Nada se reenvía solo.
- Una métrica con problemas no frena las comidas, ni al revés. Una comida sin confirmar sí frena las otras formas de agregar comidas, para no cargarla dos veces.
- Métricas: Inicio, Nutrición y Métricas comparten un intento, y escribe una sola a la vez por cuenta. El turno se toma **antes** de leer el intento
  guardado y se suelta después de enviar, conciliar y limpiar. Salir de la pantalla o de la cuenta no lo suelta hasta que el pedido termina.
- Comprobar relee el teléfono al recibir el turno: lo ya resuelto se suelta sin enviar nada, y un intento distinto se muestra, no se envía.
- Un segundo registro escrito mientras el primero quedó sin confirmar se conserva en su hoja, solo en memoria. Resuelto el primero, se guarda con otro toque.
- «Deshacer» conserva su plazo y su regla: la confirmación más nueva retira a la anterior (#635). Si el registro es de otro día, la cápsula lo nombra y «Deshacer» espera en ese día.
- La cápsula queda por encima del descanso y de su botón en la rutina. Con texto grande se apila; respeta Reducir transparencia y Reducir movimiento.
- Al cerrar y reabrir la app con un intento pendiente se usa la recuperación que ya existía. No se promete guardar con la app cerrada.

## Limitaciones vigentes

- Un registro pendiente por familia (ver abajo). Si un pedido tarda, las demás métricas de esa cuenta esperan hasta que termine o venza.
- Un segundo borrador vive solo en memoria: si la app se cierra antes de guardarlo, se pierde.
- Si el servidor rechaza el primer registro mientras hay un segundo esperando, el aviso dice qué métrica no se guardó, pero hay que volver a cargarla.
- No se garantiza guardar con la app suspendida o cerrada: al volver, el intento queda para comprobar.
- Falta la QA física en iPhone, con háptico, VoiceOver y Reducir movimiento ([#1020](https://github.com/IS03/Ownlevel/issues/1020)).

## Un intento por familia

**Decisión de Dirección (30/12/2026):** se mantiene una escritura pendiente por familia; la cola persistente no se implementa por ahora.


Cada familia guarda **un** solo intento. Una comida y una métrica viajan a la vez, y también un Plato y una comida a mano; dos registros seguidos
de la misma familia no: el segundo espera al primero. En la práctica dura lo que tarda la red.

Quitar ese límite requiere una **cola persistente** por familia: varios intentos guardados, orden de envío, versiones encadenadas para métricas,
recuperación de cada uno y migración del formato actual. Es persistencia nueva, así que no se programó. Se puede volver a evaluar
después de la QA física, si la espera se nota en el uso real.
