#!/usr/bin/env node
/**
 * F4.1 · Importación del catálogo a la copia local ignorada por git (contrato §3, D1/D2).
 *
 *   npm run catalog:import                       → importa: verifica, descarga, recolorea y genera el módulo.
 *   npm run catalog:resolve -- <fuentes.json> [--version N]
 *                                                → arma o actualiza el manifiesto ({ref, sourceId}[] → archivos y
 *                                                  blob SHA del commit fijado) respetando referencias estables.
 *
 * Importar:
 * 1. Se niega a escribir si `assets-local/` no está ignorada por git.
 * 2. Valida curación y manifiesto (§3.4: una referencia por ejercicio, un registro de origen por referencia, las
 *    retiradas nunca desaparecen).
 * 3. Descarga cada imagen del commit fijado y la verifica contra su blob SHA. La variante clara son los bytes
 *    originales verificados (512 px, sin recodificar); la oscura la genera `recolor.py` con Pillow fijado en el
 *    entorno fuera del repo, con el tono `palette.dark.elevated` de la marca.
 * 4. Escribe `assets-local/catalog/index.js` (lo resuelve Metro como `ownlevel-catalog-local`), `catalog-meta.json`
 *    (lo lee el control de build) y una hoja de revisión local en `assets-local/catalog-review/`.
 *
 * Del proveedor solo se usan, en la copia local, las imágenes. Nunca textos, JSON, técnica, etiquetas ni MET.
 * Requiere Node con `--experimental-strip-types` (lo pasa el script de npm) para leer `catalog-curation.ts`.
 */
import { Buffer } from 'node:buffer';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const pipeline = require('./catalog-pipeline.js');

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const repoRoot = resolve(appRoot, '../..');
const manifestPath = join(appRoot, 'scripts/catalog/catalog-manifest.json');
const curationPath = join(appRoot, 'src/catalog/catalog-curation.ts');
const tokensPath = join(repoRoot, 'docs/brand/ownlevel-marca/tema/tokens.ts');
const localRoot = join(appRoot, 'assets-local');
const outDir = join(localRoot, 'catalog');
const cacheDir = join(localRoot, 'catalog-source', 'cache');
const reviewDir = join(localRoot, 'catalog-review');
const python = process.env.OWNLEVEL_CATALOG_PYTHON
  ?? join(homedir(), 'Developer', 'OWNLEVEL-local', 'catalog-venv', 'bin', 'python');

function fail(message) {
  throw new Error(message);
}

function assertIgnored(path) {
  try {
    execFileSync('git', ['check-ignore', '-q', relative(appRoot, path)], { cwd: appRoot });
  } catch {
    fail(`${relative(appRoot, path)} no está ignorada por git: me niego a escribir archivos del proveedor ahí.`);
  }
}

function readManifest() {
  return existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null;
}

async function readCuration() {
  const module = await import(pathToFileURL(curationPath).href);
  return module.CATALOG_CURATION;
}

function report(errors, what) {
  if (errors.length) fail(`${what}:\n- ${errors.join('\n- ')}`);
}

async function fetchBytes(url) {
  const response = await fetch(url);
  if (!response.ok) fail(`${url}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function verifiedImage(manifest, image) {
  const cached = join(cacheDir, `${image.blob}.webp`);
  if (existsSync(cached)) {
    const bytes = readFileSync(cached);
    if (pipeline.gitBlobSha(bytes) === image.blob) return bytes;
  }
  const bytes = await fetchBytes(`https://raw.githubusercontent.com/${manifest.repository}/${manifest.commit}/${image.file}`);
  const actual = pipeline.gitBlobSha(bytes);
  if (actual !== image.blob) fail(`${image.file}: blob ${actual} no coincide con el manifiesto (${image.blob}).`);
  writeFileSync(cached, bytes);
  return bytes;
}

async function resolveCommand(sourcesFile, version) {
  const previous = readManifest();
  const curation = await readCuration();
  report(pipeline.validateCuration(curation), 'Curación inválida');
  const sources = JSON.parse(readFileSync(resolve(sourcesFile), 'utf8'));
  const commit = previous?.commit ?? '240f80216db18050f19d9cd8402ca126476d2b96';
  const repository = previous?.repository ?? 'RepDB/exercise-dataset';
  const tree = await fetch(`https://api.github.com/repos/${repository}/git/trees/${commit}?recursive=1`, {
    headers: { accept: 'application/vnd.github+json' },
  }).then((response) => (response.ok ? response.json() : fail(`árbol del commit: HTTP ${response.status}`)));
  if (tree.truncated) fail('el árbol del commit vino truncado');
  const { entries, errors } = pipeline.resolveManifestImages(sources, tree.tree);
  report(errors, 'Fuentes sin imágenes');
  const next = {
    _comment: 'F4.1 (D1): solo IDs, archivos y blob SHA del proveedor, más commit y versión. Ningún contenido del proveedor. import-catalog.mjs verifica cada archivo descargado contra estos hashes.',
    repository,
    commit,
    catalogVersion: version ?? previous?.catalogVersion ?? 1,
    entries,
  };
  report(pipeline.validateManifestEvolution(previous, next), 'Cambio de manifiesto no permitido');
  report(pipeline.validateManifest(next, curation), 'Manifiesto inválido');
  writeFileSync(manifestPath, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`Manifiesto: ${entries.length} referencias, ${entries.reduce((sum, entry) => sum + entry.images.length, 0)} imágenes, versión ${next.catalogVersion}, commit ${commit.slice(0, 7)}.`);
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** Safari no carga `../` desde file://: la hoja local lleva las imágenes embebidas (sigue en assets-local/). */
function dataUri(file) {
  const bytes = readFileSync(join(outDir, 'images', file));
  if (bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP') fail(`${file}: no es WebP.`);
  return `data:image/webp;base64,${bytes.toString('base64')}`;
}

function writeReview(records, curation) {
  rmSync(reviewDir, { recursive: true, force: true });
  mkdirSync(reviewDir, { recursive: true });
  const byRef = new Map(curation.map((entry) => [entry.ref, entry]));
  const step = Math.max(1, Math.floor(records.length / 10));
  const sample = records.filter((_, index) => index % step === 0).slice(0, 10);
  const cells = sample.map((record) => {
    const pose = record.images.start ?? record.images.single;
    const name = byRef.get(record.ref)?.nameEs ?? record.ref;
    return `<tr><td>${name}<br><small>${record.ref}</small></td>`
      + `<td class="light"><img src="${dataUri(pose.light)}" data-file="${pose.light}"></td>`
      + `<td class="dark"><img src="${dataUri(pose.dark)}" data-file="${pose.dark}"></td></tr>`;
  });
  writeFileSync(join(reviewDir, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Revisión local del catálogo</title>
<style>body{font:15px -apple-system;margin:24px}img{width:256px;border-radius:12px}td{padding:8px;vertical-align:middle}
.light{background:#E9E3D6}.dark{background:#18181B}</style>
<p>Copia local, ignorada por git. Muestra de 10: original (claro) y recoloreada (oscuro) sobre las superficies de la marca.</p>
<table>${cells.join('\n')}</table>\n`);
}

async function importCommand() {
  assertIgnored(join(outDir, 'index.js'));
  assertIgnored(join(cacheDir, 'x.webp'));
  assertIgnored(join(reviewDir, 'index.html'));
  const manifest = readManifest() ?? fail('Falta scripts/catalog/catalog-manifest.json: corré catalog:resolve primero.');
  const curation = await readCuration();
  report(pipeline.validateCuration(curation), 'Curación inválida');
  report(pipeline.validateManifest(manifest, curation), 'Manifiesto inválido');
  const check = spawnSync(python, ['-I', join(appRoot, 'scripts/catalog/recolor.py'), '--check'], { encoding: 'utf8' });
  if (check.status !== 0) fail(`Entorno del recolor no disponible (${python}): ${check.stderr || check.error}`);
  const dark = pipeline.darkPaletteColor(readFileSync(tokensPath, 'utf8'), 'elevated');

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(join(outDir, 'images'), { recursive: true });
  mkdirSync(cacheDir, { recursive: true });
  const jobs = [];
  const records = [];
  let lightBytes = 0;
  for (const entry of manifest.entries) {
    const slug = entry.ref.slice(3);
    const images = { start: null, end: null, single: null };
    for (const image of entry.images) {
      const bytes = await verifiedImage(manifest, image);
      const light = `${slug}-${image.pose}.webp`;
      const darkFile = `${slug}-${image.pose}-dark.webp`;
      writeFileSync(join(outDir, 'images', light), bytes);
      lightBytes += bytes.length;
      jobs.push([join(outDir, 'images', light), join(outDir, 'images', darkFile)]);
      images[image.pose] = { light, dark: darkFile };
    }
    records.push({ ref: entry.ref, images });
  }
  const jobsFile = join(localRoot, 'catalog-source', 'recolor-jobs.json');
  writeFileSync(jobsFile, JSON.stringify(jobs));
  const run = spawnSync(python, ['-I', join(appRoot, 'scripts/catalog/recolor.py'), '--dark', dark, '--jobs', jobsFile], {
    encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
  });
  if (run.status !== 0) fail(`recolor.py falló: ${run.stderr}`);
  const stats = run.stdout.trim().split('\n').map((line) => JSON.parse(line));
  if (stats.length !== jobs.length) fail(`recolor.py procesó ${stats.length} de ${jobs.length} imágenes.`);
  const darkBytes = jobs.reduce((sum, [, target]) => sum + statSync(target).size, 0);

  writeFileSync(join(outDir, 'index.js'), pipeline.renderCatalogModule({ catalogVersion: manifest.catalogVersion, records }));
  const meta = {
    catalogVersion: manifest.catalogVersion,
    count: records.length,
    images: jobs.length,
    sourceCommit: manifest.commit,
    lightBytes,
    darkBytes,
    darkColor: dark,
  };
  writeFileSync(join(outDir, 'catalog-meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
  writeReview(records, curation);

  const filled = stats.map((item) => item.filled);
  const enclosed = stats.map((item) => ({ value: item.enclosedBackground, file: relative(outDir, item.source) }))
    .sort((a, b) => b.value - a.value);
  console.log(`OK: ${records.length} ejercicios, ${jobs.length} imágenes por variante, hashes verificados en ${manifest.commit.slice(0, 7)}.`);
  console.log(`Claras: ${lightBytes} bytes. Oscuras (${dark}): ${darkBytes} bytes. Total: ${lightBytes + darkBytes} bytes.`);
  const pockets = stats.filter((item) => item.enclosedFilled > 0).length;
  console.log(`Fondo recoloreado por imagen: mínimo ${Math.min(...filled)}, mediana ${median(filled)}; ${pockets} imágenes con huecos encerrados rellenados.`);
  console.log(`Motas de fondo sin recolorear (< 32 px), máximo ${enclosed[0].value} (${enclosed[0].file}).`);
  console.log(`Revisión local (no se sube): ${relative(appRoot, join(reviewDir, 'index.html'))}`);
}

try {
  const [command = 'import', ...rest] = process.argv.slice(2);
  if (command === 'import') await importCommand();
  else if (command === 'resolve') {
    const versionAt = rest.indexOf('--version');
    const version = versionAt >= 0 ? Number(rest[versionAt + 1]) : undefined;
    const file = rest.find((arg, index) => !arg.startsWith('--') && rest[index - 1] !== '--version');
    if (!file) fail('Uso: catalog:resolve -- <fuentes.json> [--version N]');
    await resolveCommand(file, version);
  } else fail(`Comando desconocido: ${command}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
