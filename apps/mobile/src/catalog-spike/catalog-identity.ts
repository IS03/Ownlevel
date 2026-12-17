/**
 * F4 spike: catalog ↔ personal identity (spec §2, decisions B1–B4, D8).
 *
 * The personal exercise stays the owner of every id, routine link, session snapshot, history and
 * record. The catalog is a read-only reference; a link is a separate, optional pointer
 * `personalId → catalogRef` that can be added or removed without touching the personal exercise.
 * Today the backend has no place to store that pointer: persisting it needs its own EXPAND
 * (question for the PO in the spike PR). The spike keeps links in memory only.
 */
import type { MobileTrainingExercise, MobileTrainingExerciseMutation } from '@/api/exercises';
import type { SessionAddInput, SessionDetailDto } from '@/api/active-session';
import type { CatalogEntry } from './catalog-types';
import { normalizeSearch } from './catalog-search';

export type CatalogLinks = Readonly<Record<string, string>>;

/** What «Crear desde el catálogo» proposes: never an automatic duplicate of a same-named exercise. */
export type CreateFromCatalogPlan =
  | { kind: 'create'; mutation: MobileTrainingExerciseMutation }
  | { kind: 'already-linked'; personal: MobileTrainingExercise }
  | { kind: 'suggest-link'; candidates: MobileTrainingExercise[]; mutation: MobileTrainingExerciseMutation };

/** The weight mode is only suggested where the implement makes it unambiguous; the editor still asks. */
function suggestedWeightMode(entry: CatalogEntry): string | null {
  if (entry.implement === 'Mancuernas') return 'Por mancuerna';
  if (entry.implement === 'Peso corporal') return 'Peso corporal';
  return 'Peso total';
}

/** Payload for the EXISTING create contract (POST exercises): no new fields, nothing about the catalog. */
export function personalMutationFromCatalog(entry: CatalogEntry): MobileTrainingExerciseMutation {
  return {
    name: entry.nameEs, muscleGroup: entry.muscleGroup, muscleGroupLabel: null, implement: entry.implement,
    weightMode: suggestedWeightMode(entry), suggestedSets: null, suggestedReps: null, suggestedWeight: null,
    suggestedRir: null, suggestedRestMinSeconds: null, suggestedRestMaxSeconds: null, notes: null,
  };
}

export function planCreateFromCatalog(entry: CatalogEntry, personals: readonly MobileTrainingExercise[], links: CatalogLinks): CreateFromCatalogPlan {
  const linked = personals.find((personal) => personal.isActive && links[personal.id] === entry.ref);
  if (linked) return { kind: 'already-linked', personal: linked };
  const mutation = personalMutationFromCatalog(entry);
  const names = new Set([entry.nameEs, ...entry.aliases].map(normalizeSearch));
  // Homonyms are possible (two «Press de banca»): every match is a candidate, the person picks one or creates anyway.
  const candidates = personals.filter((personal) => personal.isActive && !links[personal.id] && names.has(normalizeSearch(personal.name)));
  return candidates.length ? { kind: 'suggest-link', candidates, mutation } : { kind: 'create', mutation };
}

export type LinkResult = { ok: true; links: CatalogLinks } | { ok: false; reason: 'archived' | 'retired' | 'unknown-personal' };

/** Links one personal exercise to a catalog reference. The personal exercise object is not touched. */
export function linkPersonal(links: CatalogLinks, personal: MobileTrainingExercise | undefined, entry: CatalogEntry): LinkResult {
  if (!personal) return { ok: false, reason: 'unknown-personal' };
  if (!personal.isActive) return { ok: false, reason: 'archived' };
  if (entry.status === 'retired') return { ok: false, reason: 'retired' };
  return { ok: true, links: { ...links, [personal.id]: entry.ref } };
}

/** Unlinking only drops the pointer. Several personals may point to the same reference. */
export function unlinkPersonal(links: CatalogLinks, personalId: string): CatalogLinks {
  const next = { ...links };
  delete next[personalId];
  return next;
}

/** A link to a retired reference stays readable («Referencia retirada»), it is never broken silently. */
export function linkedReference(personalId: string, links: CatalogLinks, catalog: ReadonlyMap<string, CatalogEntry>):
  { state: 'none' } | { state: 'linked' | 'retired'; entry: CatalogEntry } | { state: 'missing'; ref: string } {
  const ref = links[personalId];
  if (!ref) return { state: 'none' };
  const entry = catalog.get(ref);
  if (!entry) return { state: 'missing', ref };
  return { state: entry.status === 'retired' ? 'retired' : 'linked', entry };
}

/**
 * D8: in F4 a substitution is only «agregar destino». The source exercise stays in the session with all its sets,
 * completed and pending: `remove` deletes the exercise with its completed sets, so it is never part of the plan.
 */
export type AddDestinationPlan =
  | { kind: 'add'; input: SessionAddInput; keepsSource: true; sourceCompletedSets: number; sourcePendingSets: number }
  | { kind: 'already-in-session'; sessionExerciseId: string }
  | { kind: 'blocked'; reason: 'not-in-progress' | 'unknown-source' | 'archived-destination' };

export function planAddDestination(session: SessionDetailDto, sourceSessionExerciseId: string,
  destination: { personal: MobileTrainingExercise } | { create: MobileTrainingExerciseMutation }, idempotencyKey: string): AddDestinationPlan {
  if (session.session.status !== 'in_progress') return { kind: 'blocked', reason: 'not-in-progress' };
  const source = session.exercises.find((exercise) => exercise.id === sourceSessionExerciseId);
  if (!source) return { kind: 'blocked', reason: 'unknown-source' };
  const sourceCompletedSets = source.payload.sets.filter((set) => set.isCompleted).length;
  const sourcePendingSets = source.payload.sets.length - sourceCompletedSets;
  if ('personal' in destination) {
    if (!destination.personal.isActive) return { kind: 'blocked', reason: 'archived-destination' };
    // A session never holds the same exercise twice (server invariant): open the existing one instead.
    const existing = session.exercises.find((exercise) => exercise.exerciseId === destination.personal.id);
    if (existing) return { kind: 'already-in-session', sessionExerciseId: existing.id };
    return { kind: 'add', input: { operation: 'add_existing', exerciseId: destination.personal.id, idempotencyKey }, keepsSource: true, sourceCompletedSets, sourcePendingSets };
  }
  return { kind: 'add', input: { operation: 'create_and_add', exercise: destination.create, idempotencyKey }, keepsSource: true, sourceCompletedSets, sourcePendingSets };
}
