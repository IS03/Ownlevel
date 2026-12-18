const fs = require('node:fs');
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const { assertPublicEnv } = require('./src/config/public-env-policy');
const { SHARED_SOURCE_FOLDERS } = require('./src/config/shared-source-folders');

// Every bundle (dev server, export, native embed) refuses unsafe public env values.
assertPublicEnv(process.env);

const config = getDefaultConfig(__dirname);
// Pure code shared with Web lives above apps/mobile. Expose only the folders the app
// imports (listed, with reasons, in shared-source-folders.js and guarded by its test),
// without adding the root dependency tree to Metro.
config.watchFolders = [
  ...config.watchFolders,
  ...SHARED_SOURCE_FOLDERS.map((folder) => path.resolve(__dirname, '../..', folder)),
];
// F4.1: `ownlevel-catalog-local` es la copia local del catálogo, ignorada por git (D1/D2), si existe; si no, el stub
// commiteado (catálogo vacío). Se resuelve al armar el bundle: sin la copia, la app no rompe ni muestra entradas.
const LOCAL_CATALOG = path.resolve(__dirname, 'assets-local/catalog/index.js');
const LOCAL_CATALOG_STUB = path.resolve(__dirname, 'src/catalog/local-catalog-stub.ts');
const upstreamResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'ownlevel-catalog-local') {
    return { type: 'sourceFile', filePath: fs.existsSync(LOCAL_CATALOG) ? LOCAL_CATALOG : LOCAL_CATALOG_STUB };
  }
  return (upstreamResolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};
module.exports = config;
