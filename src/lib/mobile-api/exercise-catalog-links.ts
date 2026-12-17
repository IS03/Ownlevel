// F4.1 PR 3: contrato Mobile API v1 del vínculo ejercicio propio ↔ catálogo.
// Spec: docs/product/specs/f4-1-catalog-contract.md §2. Parsers y mapeos puros, sin acceso a datos.
import { MobileApiConflictError, MobileApiValidationError } from "./auth";

export const CATALOG_REF_PATTERN = /^ol:[a-z0-9][a-z0-9-]{0,79}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_INT = 2_147_483_647;

export type MobileTrainingCatalogLinkDto = {
  exerciseId: string;
  catalogRef: string;
  catalogVersion: number;
  linkVersion: number;
  linkedAt: string;
};

/** Estado del vínculo de un ejercicio. `linkVersion: null` = nunca tuvo vínculo. */
export type MobileTrainingCatalogLinkStateDto = {
  link: MobileTrainingCatalogLinkDto | null;
  linkVersion: number | null;
};

export type MobileTrainingCatalogLinksDto = { links: MobileTrainingCatalogLinkDto[] };

export type MobileTrainingCatalogLinkTarget = { catalogRef: string; catalogVersion: number };

export type MobileTrainingCatalogLinkSetInput = MobileTrainingCatalogLinkTarget & {
  expectedLinkVersion: number | null;
};

function invalid(): never {
  throw new MobileApiValidationError("La referencia del catálogo no es válida.");
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]) {
  const supplied = Object.keys(value);
  if (supplied.length !== keys.length || supplied.some((key) => !keys.includes(key))) invalid();
}

function positiveInteger(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > MAX_INT) invalid();
  return value;
}

function expectedVersion(value: unknown): number | null {
  return value === null ? null : positiveInteger(value);
}

export function parseCatalogLinkTarget(value: unknown): MobileTrainingCatalogLinkTarget {
  const input = record(value);
  exactKeys(input, ["catalogRef", "catalogVersion"]);
  if (typeof input.catalogRef !== "string" || !CATALOG_REF_PATTERN.test(input.catalogRef)) invalid();
  return { catalogRef: input.catalogRef, catalogVersion: positiveInteger(input.catalogVersion) };
}

export function parseCatalogLinkSet(value: unknown): MobileTrainingCatalogLinkSetInput {
  const input = record(value);
  exactKeys(input, ["catalogRef", "catalogVersion", "expectedLinkVersion"]);
  const target = parseCatalogLinkTarget({ catalogRef: input.catalogRef, catalogVersion: input.catalogVersion });
  return { ...target, expectedLinkVersion: expectedVersion(input.expectedLinkVersion) };
}

export function parseCatalogLinkClear(value: unknown): { expectedLinkVersion: number | null } {
  const input = record(value);
  exactKeys(input, ["expectedLinkVersion"]);
  return { expectedLinkVersion: expectedVersion(input.expectedLinkVersion) };
}

/** `?catalogLinks=1` activa la lectura; cualquier otro valor (o ninguno) deja la respuesta como hoy. */
export function wantsCatalogLinks(searchParams: URLSearchParams): boolean {
  return searchParams.get("catalogLinks") === "1";
}

function isoTimestamp(value: unknown): string {
  if (typeof value !== "string") throw new Error("Invalid catalog link timestamp");
  const time = Date.parse(value);
  if (!Number.isFinite(time)) throw new Error("Invalid catalog link timestamp");
  return new Date(time).toISOString();
}

function parseLinkDto(value: unknown): MobileTrainingCatalogLinkDto {
  if (typeof value !== "object" || value === null) throw new Error("Invalid catalog link");
  const item = value as Record<string, unknown>;
  if (typeof item.exerciseId !== "string" || !UUID_PATTERN.test(item.exerciseId)
    || typeof item.catalogRef !== "string" || !CATALOG_REF_PATTERN.test(item.catalogRef)
    || typeof item.catalogVersion !== "number" || typeof item.linkVersion !== "number") {
    throw new Error("Invalid catalog link");
  }
  return { exerciseId: item.exerciseId, catalogRef: item.catalogRef, catalogVersion: item.catalogVersion,
    linkVersion: item.linkVersion, linkedAt: isoTimestamp(item.linkedAt) };
}

/** Respuesta de las RPC de escritura (`{link, linkVersion}`), validada antes de devolverla. */
export function parseCatalogLinkState(value: unknown): MobileTrainingCatalogLinkStateDto {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Invalid catalog link state");
  const state = value as Record<string, unknown>;
  const linkVersion = state.linkVersion;
  if (linkVersion !== null && typeof linkVersion !== "number") throw new Error("Invalid catalog link state");
  return { link: state.link === null ? null : parseLinkDto(state.link), linkVersion };
}

type CatalogLinkRow = {
  exercise_id: unknown; catalog_ref: unknown; catalog_version: unknown; link_version: unknown; linked_at: unknown;
};

/** Filas de la tabla (solo vínculos vigentes) a la forma pública. */
export function mapCatalogLinkRows(rows: readonly CatalogLinkRow[]): MobileTrainingCatalogLinksDto {
  return {
    links: rows.map((row) => parseLinkDto({ exerciseId: row.exercise_id, catalogRef: row.catalog_ref,
      catalogVersion: row.catalog_version, linkVersion: row.link_version, linkedAt: row.linked_at })),
  };
}

type RpcError = { code?: unknown; message?: unknown; details?: unknown };

function jsonDetails(value: unknown): unknown {
  if (typeof value !== "string") return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

/**
 * Conflictos propios del vínculo (SQLSTATE PT409). Devuelve undefined para que el resto de los
 * errores siga por la traducción común de Entrenamiento.
 */
export function catalogLinkConflict(error: unknown): MobileApiConflictError | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const { code, message, details } = error as RpcError;
  if (code !== "PT409" || typeof message !== "string") return undefined;
  if (message === "CATALOG_LINK_CHANGED") {
    let current: MobileTrainingCatalogLinkStateDto | undefined;
    try {
      current = parseCatalogLinkState(jsonDetails(details));
    } catch {
      current = undefined;
    }
    return new MobileApiConflictError("El vínculo cambió en otro lugar. Revisalo antes de cambiarlo.",
      "CATALOG_LINK_CHANGED", current ? { current } : undefined);
  }
  if (message === "EXERCISE_ARCHIVED") {
    return new MobileApiConflictError("El ejercicio está archivado. Restauralo antes de vincularlo.", "EXERCISE_ARCHIVED");
  }
  if (message === "EXERCISE_NAME_TAKEN") {
    const parsed = jsonDetails(details) as { existingExerciseId?: unknown } | undefined;
    const existing = typeof parsed?.existingExerciseId === "string" && UUID_PATTERN.test(parsed.existingExerciseId)
      ? parsed.existingExerciseId : undefined;
    return new MobileApiConflictError("Ya tenés un ejercicio con ese nombre.", "EXERCISE_NAME_TAKEN",
      existing ? { existingExerciseId: existing } : undefined);
  }
  return undefined;
}
