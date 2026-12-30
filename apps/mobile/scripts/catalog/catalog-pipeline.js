/**
 * F4.1 · Lógica pura del pipeline de importación del catálogo (contrato §3). Sin red ni disco: la usan el script
 * `import-catalog.mjs` y los tests de Jest.
 *
 * D1: en git solo viven este script, el manifiesto (IDs, archivos, blob SHA, commit y versión) y la curación (texto
 * propio). Nada del proveedor: ni imágenes, ni textos, ni su JSON.
 */
const { createHash } = require('node:crypto');

const CATALOG_REF_PATTERN = /^ol:[a-z0-9][a-z0-9-]{0,79}$/;
const SHA1_PATTERN = /^[0-9a-f]{40}$/;
const SOURCE_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
/** Pose propia ← sufijo del archivo del proveedor. */
const POSE_BY_SUFFIX = { start: 'start', peak: 'end', main: 'single' };
const SUFFIX_BY_POSE = { start: 'start', end: 'peak', single: 'main' };
const MUSCLE_REGIONS = new Set([
  'pecho', 'deltoides-anterior', 'deltoides-lateral', 'deltoides-posterior', 'biceps', 'triceps', 'antebrazo',
  'abdomen', 'oblicuos', 'trapecio', 'dorsal', 'espalda-media', 'lumbares', 'gluteos', 'cuadriceps', 'aductores',
  'isquiotibiales', 'gemelos',
]);
/**
 * Vocabulario de implementos del catálogo: el de la biblioteca personal sin «Polea con barra» (decisión de Dirección
 * del 18/12). En el catálogo el agarre va en el nombre («… en polea con barra V»). La biblioteca personal no cambia.
 */
const IMPLEMENTS = new Set(['Máquina', 'Mancuernas', 'Polea', 'Barra', 'Peso corporal', 'Smith', 'Banda', 'Otro']);
const MUSCLE_GROUPS = new Set(['pecho', 'espalda', 'piernas', 'hombros', 'bíceps', 'tríceps', 'abdomen', 'cardio']);
const PATTERNS = new Set([
  'empuje-horizontal', 'empuje-vertical', 'traccion-horizontal', 'traccion-vertical', 'sentadilla', 'bisagra',
  'zancada', 'aislamiento', 'core', 'carga', 'cardio',
]);

/** Misma normalización que la búsqueda de la app (`src/catalog/catalog-search.ts`); un test fija que coincidan. */
function normalizeSearch(value) {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLocaleLowerCase('es-AR')
    .replace(/[^a-z0-9°]+/g, ' ')
    .trim();
}

/** El hash que guarda git para un archivo: sha1("blob <tamaño>\0" + bytes). */
function gitBlobSha(bytes) {
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}

/**
 * §3.4 · Curación: referencias válidas y únicas; una referencia por ejercicio (ningún nombre o alias normalizado
 * repetido entre entradas, ni un alias igual a su propio nombre); vocabularios propios; sin músculo en las dos listas.
 * Devuelve la lista de errores (vacía = válida).
 */
function validateCuration(entries) {
  const errors = [];
  const refs = new Set();
  const owners = new Map();
  const claim = (text, ref, what) => {
    const key = normalizeSearch(text);
    if (!key) {
      errors.push(`${ref}: ${what} vacío`);
      return;
    }
    const owner = owners.get(key);
    if (owner && owner !== ref) errors.push(`${ref}: ${what} «${text}» repite un nombre o alias de ${owner}`);
    else if (owner === ref) errors.push(`${ref}: ${what} «${text}» repetido dentro de la misma entrada`);
    else owners.set(key, ref);
  };
  for (const entry of entries) {
    const ref = entry && entry.ref;
    if (typeof ref !== 'string' || !CATALOG_REF_PATTERN.test(ref)) {
      errors.push(`referencia inválida: ${String(ref)}`);
      continue;
    }
    if (refs.has(ref)) errors.push(`${ref}: referencia repetida`);
    refs.add(ref);
    if (entry.status !== 'active' && entry.status !== 'retired') errors.push(`${ref}: status inválido`);
    if (typeof entry.nameEs !== 'string') errors.push(`${ref}: sin nombre`);
    else claim(entry.nameEs, ref, 'nombre');
    if (!Array.isArray(entry.aliases)) errors.push(`${ref}: aliases no es una lista`);
    else for (const alias of entry.aliases) claim(String(alias), ref, 'alias');
    if (entry.implement !== null && !IMPLEMENTS.has(entry.implement)) errors.push(`${ref}: implemento fuera del vocabulario`);
    if (entry.muscleGroup !== null && !MUSCLE_GROUPS.has(entry.muscleGroup)) errors.push(`${ref}: grupo fuera del vocabulario`);
    if (entry.pattern !== null && !PATTERNS.has(entry.pattern)) errors.push(`${ref}: patrón fuera del vocabulario`);
    const primary = Array.isArray(entry.primary) ? entry.primary : [];
    const secondary = Array.isArray(entry.secondary) ? entry.secondary : [];
    if (!primary.length) errors.push(`${ref}: sin músculos principales`);
    for (const region of [...primary, ...secondary]) {
      if (!MUSCLE_REGIONS.has(region)) errors.push(`${ref}: región desconocida ${region}`);
    }
    for (const region of primary) if (secondary.includes(region)) errors.push(`${ref}: ${region} es principal y secundario`);
  }
  return errors;
}

function validImages(entry, errors) {
  const images = Array.isArray(entry.images) ? entry.images : [];
  if (!images.length) {
    errors.push(`${entry.ref}: sin imágenes`);
    return;
  }
  const poses = new Set();
  for (const image of images) {
    const suffix = SUFFIX_BY_POSE[image && image.pose];
    if (!suffix) {
      errors.push(`${entry.ref}: pose inválida ${String(image && image.pose)}`);
      continue;
    }
    if (poses.has(image.pose)) errors.push(`${entry.ref}: pose ${image.pose} repetida`);
    poses.add(image.pose);
    if (image.file !== `images/flat/${entry.sourceId}-${suffix}.webp`) errors.push(`${entry.ref}: archivo inesperado ${String(image.file)}`);
    if (typeof image.blob !== 'string' || !SHA1_PATTERN.test(image.blob)) errors.push(`${entry.ref}: blob inválido`);
  }
  if (poses.has('single') && poses.size > 1) errors.push(`${entry.ref}: una pose única no se combina con inicial/final`);
}

/**
 * §3.4 · Manifiesto contra curación: un registro de origen por referencia, ninguna referencia del manifiesto puede
 * desaparecer de la curación (las retiradas se conservan para siempre) y toda referencia curada tiene su registro.
 */
function validateManifest(manifest, curation) {
  const errors = [];
  if (!manifest || typeof manifest !== 'object') return ['manifiesto inválido'];
  if (typeof manifest.repository !== 'string' || !/^[\w.-]+\/[\w.-]+$/.test(manifest.repository)) errors.push('repository inválido');
  if (typeof manifest.commit !== 'string' || !SHA1_PATTERN.test(manifest.commit)) errors.push('commit inválido (40 hex)');
  if (!Number.isInteger(manifest.catalogVersion) || manifest.catalogVersion < 1) errors.push('catalogVersion inválido');
  const entries = Array.isArray(manifest.entries) ? manifest.entries : [];
  const refs = new Set();
  const sources = new Map();
  for (const entry of entries) {
    if (!entry || typeof entry.ref !== 'string' || !CATALOG_REF_PATTERN.test(entry.ref)) {
      errors.push(`referencia inválida en el manifiesto: ${String(entry && entry.ref)}`);
      continue;
    }
    if (refs.has(entry.ref)) errors.push(`${entry.ref}: repetida en el manifiesto`);
    refs.add(entry.ref);
    if (typeof entry.sourceId !== 'string' || !SOURCE_ID_PATTERN.test(entry.sourceId)) {
      errors.push(`${entry.ref}: sourceId inválido`);
      continue;
    }
    const other = sources.get(entry.sourceId);
    if (other) errors.push(`${entry.ref}: el registro de origen ${entry.sourceId} ya es de ${other}`);
    sources.set(entry.sourceId, entry.ref);
    validImages(entry, errors);
  }
  const curated = new Set(curation.map((entry) => entry.ref));
  for (const ref of refs) if (!curated.has(ref)) errors.push(`${ref}: está en el manifiesto y desapareció de la curación (las retiradas se conservan)`);
  for (const ref of curated) if (!refs.has(ref)) errors.push(`${ref}: curada sin registro en el manifiesto`);
  return errors;
}

/**
 * Referencias estables entre versiones: una referencia publicada nunca desaparece ni cambia de registro de origen;
 * cualquier cambio de entradas o de commit exige subir `catalogVersion`, que nunca baja.
 */
function validateManifestEvolution(previous, next) {
  const errors = [];
  if (!previous) return errors;
  if (next.catalogVersion < previous.catalogVersion) errors.push('catalogVersion bajó');
  const before = new Map(previous.entries.map((entry) => [entry.ref, entry]));
  const after = new Map(next.entries.map((entry) => [entry.ref, entry]));
  for (const [ref, entry] of before) {
    const now = after.get(ref);
    if (!now) errors.push(`${ref}: una referencia publicada no puede desaparecer`);
    else if (now.sourceId !== entry.sourceId) errors.push(`${ref}: cambió de registro de origen (${entry.sourceId} → ${now.sourceId})`);
  }
  const changed = previous.commit !== next.commit
    || JSON.stringify(previous.entries) !== JSON.stringify(next.entries);
  if (changed && next.catalogVersion === previous.catalogVersion) errors.push('las entradas o el commit cambiaron sin subir catalogVersion');
  return errors;
}

/** Arma las imágenes de cada entrada desde el árbol git del commit fijado (path → blob SHA). */
function resolveManifestImages(sources, treeEntries) {
  const blobs = new Map(treeEntries.filter((item) => item.type === 'blob').map((item) => [item.path, item.sha]));
  const errors = [];
  const entries = sources.map(({ ref, sourceId }) => {
    const images = [];
    for (const [suffix, pose] of Object.entries(POSE_BY_SUFFIX)) {
      const file = `images/flat/${sourceId}-${suffix}.webp`;
      const blob = blobs.get(file);
      if (blob) images.push({ pose, file, blob });
    }
    if (!images.length) errors.push(`${ref}: ${sourceId} no tiene imágenes en el commit fijado`);
    return { ref, sourceId, images };
  });
  return { entries, errors };
}

const POSES = ['start', 'end', 'single'];

/**
 * Módulo generado `assets-local/catalog/index.js` (forma `LocalCatalogModule` de `src/catalog/catalog-types.ts`):
 * referencias `ol:`, versión y `require` de cada imagen clara y oscura. Metro lo resuelve vía `ownlevel-catalog-local`.
 */
function renderCatalogModule({ catalogVersion, records }) {
  const requireOf = (file) => `require(${JSON.stringify(`./images/${file}`)})`;
  const lines = records.map((record) => {
    const poses = POSES.map((pose) => {
      const image = record.images[pose];
      return `${pose}: ${image ? `{ light: ${requireOf(image.light)}, dark: ${requireOf(image.dark)} }` : 'null'}`;
    });
    return `    { ref: ${JSON.stringify(record.ref)}, images: { ${poses.join(', ')} } },`;
  });
  return [
    '// Generado por scripts/catalog/import-catalog.mjs. Copia local ignorada por git: nunca se commitea (D1).',
    'module.exports = {',
    `  catalogVersion: ${JSON.stringify(catalogVersion)},`,
    '  records: [',
    ...lines,
    '  ],',
    '};',
    '',
  ].join('\n');
}

/** Lee el color oscuro neutro de la paleta de marca (`palette.dark.<token>`, la de `basePalette`) desde el texto de los tokens. */
function darkPaletteColor(tokensSource, token = 'elevated') {
  const base = /export const basePalette = (\w+);/.exec(tokensSource);
  const start = base ? tokensSource.indexOf(`export const ${base[1]} = {`) : -1;
  const dark = start < 0 ? null : /\bdark:\s*\{\s*colors:\s*\{([^}]*)\}/.exec(tokensSource.slice(start));
  const match = dark && new RegExp(`\\b${token}:\\s*'(#[0-9A-Fa-f]{6})'`).exec(dark[1]);
  if (!match) throw new Error(`palette.dark.${token} no encontrado en los tokens de marca`);
  return match[1].toUpperCase();
}

module.exports = {
  CATALOG_REF_PATTERN,
  POSE_BY_SUFFIX,
  darkPaletteColor,
  gitBlobSha,
  normalizeSearch,
  renderCatalogModule,
  resolveManifestImages,
  validateCuration,
  validateManifest,
  validateManifestEvolution,
};
