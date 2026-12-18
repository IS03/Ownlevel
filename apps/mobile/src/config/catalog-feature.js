/**
 * F4 · Interruptor del catálogo de referencia en la app. Apagado hasta F4.2 (Explorar, ficha y vínculos): mientras
 * esté en false ninguna pantalla lo muestra. Lo lee el control de build (`scripts/catalog/catalog-build-check.js`
 * vía `scripts/ios-daily.mjs`): con F4 activo, una build Release sin catálogo empaquetado falla.
 */
const F4_CATALOG_ENABLED = false;

module.exports = { F4_CATALOG_ENABLED };
