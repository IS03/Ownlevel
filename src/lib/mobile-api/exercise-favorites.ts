// F4.2b: contrato Mobile API v1 de los favoritos de ejercicios (propios y del catálogo).
// Spec: docs/product/specs/f4-2b-favorites-contract.md. Parsers y mapeos puros, sin acceso a datos.
import { MobileApiValidationError } from "./auth";
import { CATALOG_REF_PATTERN } from "./exercise-catalog-links";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `personal`: id de un ejercicio propio. `catalog`: referencia `ol:<slug>`. Espacios separados. */
export type MobileTrainingFavoriteTarget = { kind: "personal" | "catalog"; id: string };
export type MobileTrainingFavoriteStateDto = MobileTrainingFavoriteTarget & { favorite: boolean };
export type MobileTrainingFavoritesDto = { personal: string[]; catalog: string[] };

function isTarget(kind: unknown, id: unknown): boolean {
  if (typeof id !== "string") return false;
  return kind === "personal" ? UUID_PATTERN.test(id) : kind === "catalog" && CATALOG_REF_PATTERN.test(id);
}

export function parseFavoriteTarget(value: unknown): MobileTrainingFavoriteTarget {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const input = value as Record<string, unknown>;
    if (Object.keys(input).length === 2 && isTarget(input.kind, input.id)) {
      const kind = input.kind as MobileTrainingFavoriteTarget["kind"], id = input.id as string;
      return { kind, id: kind === "personal" ? id.toLowerCase() : id };
    }
  }
  throw new MobileApiValidationError("El favorito no es válido.");
}

/** `?favorites=1` activa la lectura; cualquier otro valor (o ninguno) deja la respuesta como hoy. */
export function wantsFavorites(searchParams: URLSearchParams): boolean {
  return searchParams.get("favorites") === "1";
}

/** Respuesta de las RPC de escritura, validada antes de devolverla. */
export function parseFavoriteState(value: unknown): MobileTrainingFavoriteStateDto {
  const state = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  if (!isTarget(state.kind, state.id) || typeof state.favorite !== "boolean") throw new Error("Invalid favorite state");
  return { kind: state.kind as MobileTrainingFavoriteTarget["kind"], id: state.id as string, favorite: state.favorite };
}

type FavoriteRow = { target_kind: unknown; exercise_id: unknown; catalog_ref: unknown };

export function mapFavoriteRows(rows: readonly FavoriteRow[]): MobileTrainingFavoritesDto {
  const favorites: MobileTrainingFavoritesDto = { personal: [], catalog: [] };
  for (const row of rows) {
    const id = row.target_kind === "personal" ? row.exercise_id : row.catalog_ref;
    if (!isTarget(row.target_kind, id)) throw new Error("Invalid favorite");
    favorites[row.target_kind as MobileTrainingFavoriteTarget["kind"]].push(id as string);
  }
  return favorites;
}
