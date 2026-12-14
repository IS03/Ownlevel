# OWNLEVEL — 20 decisiones confirmadas por el propietario

14/12/2026 · Confirmación expresa del cuestionario de Dirección. Base de conciliación `818c2a14e6fe7030fda5757c609cca1335453186`. Todas las opciones recomendadas fueron elegidas. **Alcance vigente 14/12/2026:** solo evolución iOS; Web existente sin cambios de interfaz o funcionalidades, con compatibilidad de contratos y regresiones aplicables. Apple Watch fuera. QA física diferida, no acreditada ni bloqueo general de avance; capacidades nativas no demostradas siguen condicionadas. La aprobación es de planificación/producto, no de código, migraciones, builds, instalación, producción, permisos, pilotos o contratación. Las decisiones anteriores no modificadas conservan vigencia. Esta nota prevalece sobre referencias históricas contradictorias a adopción/paridad Web o decisiones aún pendientes.

- **R1:** F1 → F2 → F3 → F4 → F5; después de completar F0 y autorizar cada fase.
- **R2:** Primera evolución del banco después de F1–F5: Entrenamiento 2.0 + Lugares de entrenamiento. Preparar alcance y dependencias antes de abrir issues; no equivale a ejecutar las 19 ideas ni el laboratorio completo.
- **R3:** Continuar investigaciones pendientes exclusivamente iOS con Duet, en paralelo al único frente de código.
- **S1:** Suplementos aparece en Inicio al crear el primer suplemento; apartado accesible desde Nutrición para configurarlo.
- **S2:** Contexto confirmado de entrenamiento/descanso y selector manual cuando falte; ausencia de sesión no equivale a descanso.
- **S3:** Archivar por defecto; permitir eliminación definitiva segura, separada y confirmada. Preservar comidas independientes y datos ajenos, validar vínculos e historial. Si no se puede garantizar, detener eliminación definitiva y presentar limitación.
- **N1:** Mantener Expo 57 y evaluar Swift propio mediante preflight reproducible. No autoriza SDK upgrade, nuevas dependencias, firma o instalación.
- **N2:** Navegación y formularios precompletados primero para Siri, Atajos y avisos; escritura directa solo cuando se demuestren fiabilidad, autorización, validación, recuperación e idempotencia.
- **N3:** Widgets con personalización dinámica por instancia; diferir lo que no sea viable, no reemplazar silenciosamente por opciones fijas.
- **B1:** Mantener repositorio público sin publicar activos restringidos. Verificar derechos y mecanismo reproducible autorizado; no cambiar visibilidad ni asumir que un repositorio privado resuelve licencia.
- **B2:** RepDB gratuito como fuente preferente, condicionado a licencia vigente, procedencia, calidad, atribución y muestra revisada. No descargar/importar activos por esta decisión.
- **B3:** Preferir empaquetar imágenes si licencia, tamaño y rendimiento lo permiten; si no, conservar alternativa híbrida previamente aprobada solo si cumple derechos y gates, o elevar limitación. Sin publicación de dataset restringido.
- **B4:** Anatomía SVG propia, original, interactiva y accesible, taxonomía verificada; sin copiar trazados de terceros no autorizados.
- **I1:** Unificar sobre el núcleo de asociaciones existente si supera calibración; reutilizar lectores, no tercer motor. Preservar motor/contratos de Web existente y evitar regresiones; no retirar rutas Web por esta decisión.
- **I2:** 90 días iniciales; 180 y 365 opcionales si cobertura, método, presupuesto y validación lo permiten. Rango efectivo visible, abstención cuando corresponda.
- **I3:** Comparar políticas de falsos destacados del 1 % y 5 % mediante calibración reservada antes de elegir. Ninguna tasa queda aprobada como threshold definitivo; controlar familia y miradas repetidas.
- **I4:** Definir magnitud útil específica por variable/familia y validarla; no convertir ejemplos del informe en umbrales aprobados.
- **I5:** Delegar ceros, día de semana, faltantes y seguimiento al protocolo técnico con pruebas, reglas predefinidas, elegibilidad y cobertura; no inventar ceros ni seleccionar ventanas a posteriori.
- **I6:** Mostrar número de preguntas exploradas de forma privada si resulta útil; sin telemetría externa ni inferir evidencia por cantidad de consultas.
- **I7:** Estudio técnico primero; piloto prospectivo voluntario y autorizado por separado solo si supera requisitos. No predicciones publicadas sin temporalidad, potencia, calibración, utilidad y comparación con basal.

## Trazabilidad y ejecución

R1–R3: [ROADMAP](../../ROADMAP.md), [Entrenamiento 2.0](research/training-2.0.md), [laboratorio](research/ios-feature-lab.md). S1–S3: [F1](specs/supplements.md). N1–N2: [F2](specs/ios-integrations.md); N1/N3: [F3](specs/ios-widgets.md). B1–B4: [F4](specs/exercise-library.md). I1–I7: [F5](specs/intelligence.md) y [#690](https://github.com/IS03/Ownlevel/issues/690). AGENTS.md conserva alcance y autoridad. No abrir issues ejecutables hasta autorizar cada fase; #690 sigue seguimiento, R0 ya integrado #710. No reabrir #367/#441. F0 #715/#725 conservan sus criterios y alcance actual. Gates no resueltos: firma/runtime, licencia, tamaños/rendimiento, semántica transaccional, magnitudes/política estadística y protocolo prospectivo. No declarar validación ni usar datos reales por esta aprobación.
