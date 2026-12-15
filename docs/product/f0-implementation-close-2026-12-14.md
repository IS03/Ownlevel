# F0 — cierre de implementación · 14/12/2026 (Córdoba)

**20/20 incrementos por issue integrados (100 % de implementación), no cierre de QA ni de todos los issues.** Base de producto verificada `d8aa97423ada3f1d9524316601614dbfef9d4313`. Dirección comprobó el estado merged de los 25 PR relacionados, incluyendo el antecedente #698 de #689. No se repitieron pruebas locales ni se accedió a registros personales. No se certifica despliegue de producción, build, firma, instalación o QA física. Los checks Vercel de los últimos PR #761/#765/#766/#767 fueron verificados al integrar; no equivalen a ejecución iOS real.

| Issue | Alcance integrado | PR | Squash (abreviado) |
|---|---|---|---|
| [#721](https://github.com/IS03/Ownlevel/issues/721) | Salida de Todo lo registrado ese día | [#733](https://github.com/IS03/Ownlevel/pull/733) | 69f31c9 |
| [#730](https://github.com/IS03/Ownlevel/issues/730) | Salida de resumen de sesión | [#734](https://github.com/IS03/Ownlevel/pull/734) | 3c7cba9 |
| [#712](https://github.com/IS03/Ownlevel/issues/712) | Cero explícito en métricas | [#735](https://github.com/IS03/Ownlevel/pull/735) | 12d3c3f |
| [#689](https://github.com/IS03/Ownlevel/issues/689) | Carga de Progreso y precarga adoptada | [#698](https://github.com/IS03/Ownlevel/pull/698), [#737](https://github.com/IS03/Ownlevel/pull/737) | 7233143, 928a700 |
| [#713](https://github.com/IS03/Ownlevel/issues/713) | Editor de métricas inmediato | [#739](https://github.com/IS03/Ownlevel/pull/739) | 14e3f12 |
| [#726](https://github.com/IS03/Ownlevel/issues/726) | Expansión de Evolución | [#740](https://github.com/IS03/Ownlevel/pull/740) | 43c1c36 |
| [#717](https://github.com/IS03/Ownlevel/issues/717) | Selectores de Progreso y Cuerpo | [#741](https://github.com/IS03/Ownlevel/pull/741) | eff7d7a |
| [#719](https://github.com/IS03/Ownlevel/issues/719) | Comparación de pesajes | [#742](https://github.com/IS03/Ownlevel/pull/742) | a3c9790 |
| [#720](https://github.com/IS03/Ownlevel/issues/720) | Historial corporal | [#743](https://github.com/IS03/Ownlevel/pull/743) | c497fa2 |
| [#702](https://github.com/IS03/Ownlevel/issues/702) | Live Activity y progreso confirmado | [#744](https://github.com/IS03/Ownlevel/pull/744) | a4782de |
| [#722](https://github.com/IS03/Ownlevel/issues/722) | Comparaciones de entrenamiento | [#745](https://github.com/IS03/Ownlevel/pull/745), [#747](https://github.com/IS03/Ownlevel/pull/747) | 06d8363, 761c9fe |
| [#729](https://github.com/IS03/Ownlevel/issues/729) | Retirar RIR de edición habitual | [#748](https://github.com/IS03/Ownlevel/pull/748) | 37ca57b |
| [#728](https://github.com/IS03/Ownlevel/issues/728) | Diseño editorial de ejercicios | [#749](https://github.com/IS03/Ownlevel/pull/749) | 40c3e3e |
| [#716](https://github.com/IS03/Ownlevel/issues/716) | Energía y fatiga finales | [#750](https://github.com/IS03/Ownlevel/pull/750) | b1e20b0 |
| [#724](https://github.com/IS03/Ownlevel/issues/724) | Informes nutricionales N1/N2 | [#753](https://github.com/IS03/Ownlevel/pull/753), [#755](https://github.com/IS03/Ownlevel/pull/755) | ae9c9bf, 1667533 |
| [#727](https://github.com/IS03/Ownlevel/issues/727) | Degradado de indicadores | [#756](https://github.com/IS03/Ownlevel/pull/756) | 24e3c3e |
| [#714](https://github.com/IS03/Ownlevel/issues/714) | Informe trimestral T1/T2 | [#758](https://github.com/IS03/Ownlevel/pull/758), [#759](https://github.com/IS03/Ownlevel/pull/759) | d5c3b16, 2e34284 |
| [#723](https://github.com/IS03/Ownlevel/issues/723) | Avisos agrupados | [#761](https://github.com/IS03/Ownlevel/pull/761) | 75b735d |
| [#715](https://github.com/IS03/Ownlevel/issues/715) | Relaciones y períodos | [#765](https://github.com/IS03/Ownlevel/pull/765) | 54ef770 |
| [#725](https://github.com/IS03/Ownlevel/issues/725) | Qué influye I1/I2 | [#766](https://github.com/IS03/Ownlevel/pull/766), [#767](https://github.com/IS03/Ownlevel/pull/767) | 2ed12f6, d8aa974 |

## Evidencia reciente y límites

- #723: cinco grupos, conteos y pausa, 11 recordatorios preservados, permiso de lectura sin prompt al navegar. 44 pruebas focalizadas, typecheck/lint reportados. Entrega física, bloqueo, Live Activity/descanso no verificados.
- #715: checklist coincide con gate exploratorio y valores publicados, null no comprobable, cobertura por carril y períodos efectivos. 72 Mobile +120 motor/contrato, typecheck/lint reportados. Fixtures sintéticos; diagnóstico del resultado autenticado sigue abierto, no se descartó error personal. Sin cambiar motor/umbrales.
- #725 I1: catálogo existente y 14 filas candidatas compatibles con contrato manual, variantes, cobertura por seguimiento cerrado y comparación descriptiva. 76 Mobile +39 contrato, typecheck/lint reportados. I2: máximo dos descripciones por cobertura, pares, orden fijo y diversidad de ámbito/outcome, solo lote existente. 81 Mobile +39 contrato, typecheck/lint reportados; una lectura de lote y cero de detalle en fixture de apertura en frío; selector puro mediana 5,17 μs (5,41 μs máximo entre medias de corridas) sintético, no latencia de red/UI ni medición física. No sumar pruebas de distintos PR como casos únicos. Ampliación del lote sigue #690, [comentario](https://github.com/IS03/Ownlevel/issues/690#issuecomment-7718919082), sin contrato/motor nuevo.

## Disposición de los issues y pendientes

No cerrar en masa: mantener trazabilidad de implementación acreditada y verificaciones físicas diferidas. #718 sigue seguimiento de Cuerpo (B1–B3 integrados); #690 sigue épica F5, R0 #710 ya integrado y ampliación de lote diferida; #715 conserva diagnóstico personal pendiente sin acceso autenticado seguro. #689/#726 conservan mediciones físicas/residuales pendientes. Otros pendientes físicos: navegación/hojas/safe areas, render claro/oscuro y accesibilidad, Live Activity y cierre de sesión, avisos y entrega, gráficos y comportamiento de dispositivo. No inferir éxito de las pruebas locales ni solicitar build/instalación/QA física hasta pedido expreso del propietario. No borrar datos ni modificar producción por este cierre. No afirmar que la versión instalada contiene estos cambios.

## Transición

F0 finalizado como frente de implementación. Próximo candidato F1.0 — preflight focalizado de Suplementos, de solo lectura hasta autorización de producto/código y gates específicos. Usar [spec](specs/supplements.md) §12–13 y S1–S3 del [registro aprobado](decisions-2026-12-14.md); no repetir estudio Duet. Contrastar contexto/fecha civil, versiones de pauta y slots, parciales/omisiones/cobertura, precisión, vínculo nutricional atómico/ownership, CAS/idempotencia/undo, RLS, archivo/restauración y eliminación segura, API compatible y plan incremental. No abrir ejecución F1.1 sin aprobar contratos. F1→F2→F3→F4→F5 intactos; primera evolución posterior Entrenamiento 2.0 + Lugares. Web y Apple Watch fuera; Apple Salud iPhone sigue. Duet sigue investigación de experiencia cotidiana en paralelo, no bloquear F1.0. 
