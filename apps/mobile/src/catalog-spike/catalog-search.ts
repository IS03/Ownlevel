/**
 * F4 spike: local catalog search. The index is built once per catalog (precomputed, normalized
 * strings) so a keystroke only scans flat strings: no normalization, allocation-heavy splitting or
 * locale work per entry while typing.
 *
 * Rules: accent- and case-insensitive (es-AR), every query word must match (AND), plural-tolerant,
 * a few es-AR gym synonyms, Spanish aliases and muscles are searchable, the English name too but
 * ranked last. Retired entries are never offered (they only keep existing links readable).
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

/** Plural-tolerant stem: «mancuernas» and «mancuerna» match; short words are left alone. */
function stem(word: string): string {
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s')) return word.slice(0, -1);
  return word;
}

/** es-AR gym vocabulary: each query word also matches its equivalents. Normalized, stemmed keys. */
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

type IndexedEntry = {
  entry: CatalogEntry;
  name: string;
  /** Stemmed words of each field, space-joined with leading space so `includes(' ' + w)` is a word-prefix test. */
  nameWords: string;
  aliasWords: string;
  aliases: readonly string[];
  muscleWords: string;
  englishWords: string;
  sortKey: string;
};

export type CatalogIndex = { entries: readonly IndexedEntry[]; size: number };

const words = (value: string) => ` ${normalizeSearch(value).split(' ').filter(Boolean).map(stem).join(' ')}`;

export function buildCatalogIndex(entries: readonly CatalogEntry[]): CatalogIndex {
  const indexed = entries
    .filter((entry) => entry.status === 'active')
    .map((entry): IndexedEntry => ({
      entry,
      name: normalizeSearch(entry.nameEs),
      nameWords: words(entry.nameEs),
      aliasWords: words(entry.aliases.join(' ')),
      aliases: entry.aliases.map(normalizeSearch),
      muscleWords: words([...entry.primary, ...entry.secondary].map((region) => `${REGION_LABELS[region]} ${region}`).join(' ')),
      englishWords: words(entry.nameEn ?? ''),
      sortKey: normalizeSearch(entry.nameEs),
    }))
    .sort((left, right) => (left.sortKey < right.sortKey ? -1 : left.sortKey > right.sortKey ? 1 : 0));
  return { entries: indexed, size: indexed.length };
}

function variants(word: string): string[] {
  const stemmed = stem(word);
  return [stemmed, ...(SYNONYMS[stemmed] ?? [])];
}

/** Score of one query word in one field: 3 whole word, 2 word prefix, 0 no match. */
function fieldScore(field: string, options: readonly string[]): number {
  let best = 0;
  for (const option of options) {
    const at = field.indexOf(` ${option}`);
    if (at === -1) continue;
    const end = at + option.length + 1;
    best = Math.max(best, end === field.length || field[end] === ' ' ? 3 : 2);
    if (best === 3) break;
  }
  return best;
}

/**
 * Ranked results. Ranking (higher first): exact name, exact alias, name starts with the query,
 * every word in the name, in an alias, in muscles, in the English name. Ties keep alphabetical order.
 */
export function searchCatalog(index: CatalogIndex, query: string, limit = Infinity): CatalogEntry[] {
  const normalized = normalizeSearch(query);
  if (!normalized) return index.entries.slice(0, limit === Infinity ? undefined : limit).map((item) => item.entry);
  const queryWords = normalized.split(' ').map(variants);
  const scored: { score: number; order: number; entry: CatalogEntry }[] = [];
  index.entries.forEach((item, order) => {
    let total = 0;
    for (const options of queryWords) {
      const name = fieldScore(item.nameWords, options);
      const alias = name ? 0 : fieldScore(item.aliasWords, options);
      const muscle = name || alias ? 0 : fieldScore(item.muscleWords, options);
      const english = name || alias || muscle ? 0 : fieldScore(item.englishWords, options);
      const best = name ? 40 + name : alias ? 30 + alias : muscle ? 20 + muscle : english ? 10 + english : 0;
      if (!best) return;
      total += best;
    }
    if (item.name === normalized) total += 1000;
    else if (item.aliases.includes(normalized)) total += 900;
    else if (item.name.startsWith(normalized)) total += 500;
    scored.push({ score: total, order, entry: item.entry });
  });
  scored.sort((left, right) => right.score - left.score || left.order - right.order);
  return (limit === Infinity ? scored : scored.slice(0, limit)).map((item) => item.entry);
}
