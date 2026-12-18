/**
 * F4.1 · Búsqueda local del catálogo. El índice se arma una vez por catálogo (texto normalizado y precalculado):
 * cada tecla solo recorre strings planos.
 *
 * Reglas: sin acentos ni mayúsculas (es-AR), todas las palabras tienen que coincidir (AND), tolera plurales y algunos
 * sinónimos de gimnasio. Busca en nombre ES, alias es-AR, músculos principales y músculos secundarios, en ese orden de
 * peso: una coincidencia solo por músculo secundario siempre queda debajo de una por principal, alias o nombre. Sin
 * textos del proveedor (D3, D4). Las retiradas nunca se ofrecen. Una referencia por ejercicio: el índice descarta
 * referencias repetidas, así que un resultado nunca aparece dos veces.
 */
import type { CatalogEntry, MuscleRegion } from './catalog-types';

export function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLocaleLowerCase('es-AR')
    .replace(/[^a-z0-9°]+/g, ' ')
    .trim();
}

/** Raíz tolerante a plurales: «mancuernas» y «mancuerna» coinciden; las palabras cortas no se tocan. */
function stem(word: string): string {
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s')) return word.slice(0, -1);
  return word;
}

/** Vocabulario es-AR de gimnasio: cada palabra también busca sus equivalentes. Claves normalizadas y con raíz. */
const SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  polea: ['cable'], cable: ['polea'],
  pecho: ['pectoral'], pectoral: ['pecho'],
  abdomen: ['abdominal', 'abs'], abdominal: ['abdomen', 'abs'], abs: ['abdomen', 'abdominal'],
  dorsal: ['espalda'], espalda: ['dorsal'],
  isquio: ['isquiotibial', 'femoral'], femoral: ['isquiotibial', 'isquio'],
  cuad: ['cuadricep'], gemelo: ['pantorrilla'], pantorrilla: ['gemelo'],
  vuelo: ['elevacion'], elevacion: ['vuelo'],
};

export const REGION_LABELS: Readonly<Record<MuscleRegion, string>> = {
  pecho: 'Pecho', 'deltoides-anterior': 'Hombro anterior', 'deltoides-lateral': 'Hombro lateral',
  'deltoides-posterior': 'Hombro posterior', biceps: 'Bíceps', triceps: 'Tríceps', antebrazo: 'Antebrazo',
  abdomen: 'Abdomen', oblicuos: 'Oblicuos', trapecio: 'Trapecio', dorsal: 'Dorsales', 'espalda-media': 'Espalda media',
  lumbares: 'Lumbares', gluteos: 'Glúteos', cuadriceps: 'Cuádriceps', aductores: 'Aductores',
  isquiotibiales: 'Isquiotibiales', gemelos: 'Gemelos',
};

/** Peso por campo: cada nivel supera al siguiente aunque el siguiente sea coincidencia de palabra entera. */
const FIELD_WEIGHT = { name: 40, alias: 30, primary: 20, secondary: 10 } as const;

type IndexedEntry = {
  entry: CatalogEntry;
  name: string;
  aliases: readonly string[];
  /** Palabras con raíz de cada campo, unidas con espacio inicial: `includes(' ' + w)` es prefijo de palabra. */
  nameWords: string;
  aliasWords: string;
  primaryWords: string;
  secondaryWords: string;
};

export type CatalogIndex = { entries: readonly IndexedEntry[]; size: number };

const words = (value: string) => ` ${normalizeSearch(value).split(' ').filter(Boolean).map(stem).join(' ')}`;
const muscleWords = (regions: readonly MuscleRegion[]) =>
  words(regions.map((region) => `${REGION_LABELS[region]} ${region}`).join(' '));

export function buildCatalogIndex(entries: readonly CatalogEntry[]): CatalogIndex {
  const seen = new Set<string>();
  const indexed: IndexedEntry[] = [];
  for (const entry of entries) {
    if (entry.status !== 'active' || seen.has(entry.ref)) continue;
    seen.add(entry.ref);
    indexed.push({
      entry,
      name: normalizeSearch(entry.nameEs),
      aliases: entry.aliases.map(normalizeSearch),
      nameWords: words(entry.nameEs),
      aliasWords: words(entry.aliases.join(' ')),
      primaryWords: muscleWords(entry.primary),
      secondaryWords: muscleWords(entry.secondary),
    });
  }
  indexed.sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));
  return { entries: indexed, size: indexed.length };
}

function variants(word: string): string[] {
  const stemmed = stem(word);
  return [stemmed, ...(SYNONYMS[stemmed] ?? [])];
}

/** Puntaje de una palabra en un campo: 3 palabra entera, 2 prefijo de palabra, 0 sin coincidencia. */
function fieldScore(field: string, options: readonly string[]): number {
  let best = 0;
  for (const option of options) {
    let at = field.indexOf(` ${option}`);
    while (at !== -1) {
      const end = at + option.length + 1;
      best = Math.max(best, end === field.length || field[end] === ' ' ? 3 : 2);
      if (best === 3) return best;
      at = field.indexOf(` ${option}`, at + 1);
    }
  }
  return best;
}

/** Mejor campo de una palabra de la consulta, con su peso; 0 si no coincide en ninguno. */
function wordScore(item: IndexedEntry, options: readonly string[]): number {
  const name = fieldScore(item.nameWords, options);
  if (name) return FIELD_WEIGHT.name + name;
  const alias = fieldScore(item.aliasWords, options);
  if (alias) return FIELD_WEIGHT.alias + alias;
  const primary = fieldScore(item.primaryWords, options);
  if (primary) return FIELD_WEIGHT.primary + primary;
  const secondary = fieldScore(item.secondaryWords, options);
  return secondary ? FIELD_WEIGHT.secondary + secondary : 0;
}

/**
 * Resultados ordenados (mayor primero): nombre exacto, alias exacto, nombre que empieza con la consulta, y luego por
 * campo de cada palabra (nombre, alias, principal, secundario). Si alguna palabra coincide solo en secundarios, la
 * entrada va detrás de todas las que coinciden por principal, alias o nombre. Empates en orden alfabético.
 */
export function searchCatalog(index: CatalogIndex, query: string, limit = Infinity): CatalogEntry[] {
  const normalized = normalizeSearch(query);
  const take = <T>(items: T[]) => (limit === Infinity ? items : items.slice(0, limit));
  if (!normalized) return take(index.entries.map((item) => item.entry));
  const queryWords = normalized.split(' ').map(variants);
  const scored: { tier: number; score: number; order: number; entry: CatalogEntry }[] = [];
  index.entries.forEach((item, order) => {
    let total = 0;
    let secondaryOnly = false;
    for (const options of queryWords) {
      const best = wordScore(item, options);
      if (!best) return;
      if (best < FIELD_WEIGHT.primary) secondaryOnly = true;
      total += best;
    }
    if (item.name === normalized) total += 1000;
    else if (item.aliases.includes(normalized)) total += 900;
    else if (item.name.startsWith(normalized)) total += 500;
    scored.push({ tier: secondaryOnly ? 0 : 1, score: total, order, entry: item.entry });
  });
  scored.sort((left, right) => right.tier - left.tier || right.score - left.score || left.order - right.order);
  return take(scored).map((item) => item.entry);
}
