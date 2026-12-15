// Mobile API v1 — Suplementos (F1.1a #774, F1.1b #776). Contrato: docs/mobile/supplements-api.md.
// El cuerpo se valida en forma aquí y estrictamente en la RPC; la identidad sale del bearer, nunca del cuerpo.
import { MobileApiValidationError } from "./auth";

export const SUPPLEMENT_CONFLICT_CODES = [
  "SUPPLEMENT_CHANGED",
  "SUPPLEMENT_DAY_CHANGED",
  "SUPPLEMENT_EVENT_CHANGED",
  "SUPPLEMENT_CONTEXT_CHANGED",
  "SUPPLEMENT_NUTRITION_CHANGED",
  "SUPPLEMENT_SCHEDULE_DAY_OBSERVED",
  "SUPPLEMENT_DELETED",
] as const;
export type SupplementConflictCode = (typeof SUPPLEMENT_CONFLICT_CODES)[number];

export type SupplementCatalogOperation = "create" | "edit" | "reorder" | "schedule" | "archive" | "restore" | "delete";

/** Campos del cuerpo permitidos por operación de catálogo (además de idempotencyKey). */
const CATALOG_FIELDS: Record<SupplementCatalogOperation, readonly string[]> = {
  create: ["name", "iconKey", "effectiveFrom", "schedule"],
  edit: ["expectedUpdatedAt", "name", "iconKey"],
  reorder: ["order", "expectedOrderRevision"],
  schedule: ["expectedUpdatedAt", "effectiveFrom", "schedule"],
  archive: ["expectedUpdatedAt"],
  restore: ["expectedUpdatedAt"],
  delete: ["expectedUpdatedAt", "confirmation"],
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function objectBody(payload: unknown, fields: readonly string[]): Record<string, unknown> {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new MobileApiValidationError("Revisá los datos del suplemento.");
  }
  const body = payload as Record<string, unknown>;
  const allowed = new Set(["idempotencyKey", ...fields]);
  if (Object.keys(body).some(key => !allowed.has(key)) || typeof body.idempotencyKey !== "string") {
    throw new MobileApiValidationError("Revisá los datos del suplemento.");
  }
  return body;
}

export function parseSupplementId(value: unknown): string {
  if (typeof value !== "string" || !UUID.test(value)) throw new MobileApiValidationError("El suplemento no es válido.");
  return value;
}

export function parseSupplementDate(value: unknown): string {
  if (typeof value !== "string" || !DATE.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))
    || new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) {
    throw new MobileApiValidationError("La fecha no es válida.");
  }
  return value;
}

/** Intención de catálogo: la operación y el ID salen de la ruta, no del cuerpo. */
export function supplementCatalogIntent(operation: SupplementCatalogOperation, payload: unknown, supplementId: string | null) {
  const body = objectBody(payload, CATALOG_FIELDS[operation]);
  return { ...body, operation, ...(supplementId ? { supplementId } : {}) };
}

export type SupplementHistoryQuery = { from: string; to: string };
/** `GET /supplements/[id]/history?from&to`: ambos obligatorios, fechas civiles, `from ≤ to`, máximo 366 días inclusive; ningún otro parámetro. */
export function parseSupplementHistoryQuery(params: URLSearchParams): SupplementHistoryQuery {
  const names = [...params.keys()];
  if (names.some(n => n !== "from" && n !== "to") || params.getAll("from").length !== 1 || params.getAll("to").length !== 1) {
    throw new MobileApiValidationError("Indicá el período con from y to.");
  }
  const from = parseSupplementDate(params.get("from")), to = parseSupplementDate(params.get("to"));
  if (from > to) throw new MobileApiValidationError("El período no es válido.");
  if ((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 > 365) throw new MobileApiValidationError("El período puede tener hasta 366 días.");
  if (from < "2000-01-01" || to > "2100-12-31") throw new MobileApiValidationError("La fecha no es válida.");
  return { from, to };
}

export function supplementEventsIntent(date: string, payload: unknown) {
  return { ...objectBody(payload, ["items"]), date };
}

export function supplementCorrectionIntent(eventId: string, payload: unknown) {
  return { ...objectBody(payload, ["expectedUpdatedAt", "quantity", "declaredTime"]), eventId };
}

export function supplementUndoIntent(operationId: string, payload: unknown) {
  return { ...objectBody(payload, ["events"]), operationId };
}

export function supplementContextIntent(date: string, payload: unknown) {
  return { ...objectBody(payload, ["context", "expectedUpdatedAt"]), date };
}

/** Motivos de validación de la RPC (22023) → mensaje en el tono de la app. */
const VALIDATION_MESSAGES: Record<string, string> = {
  INVALID_AMOUNT: "La cantidad tiene que ser mayor que cero, con hasta 4 decimales.",
  INVALID_TIME: "La hora no es válida.",
  INVALID_DATE: "La fecha no es válida.",
  INVALID_RANGE: "El período no es válido.",
  RANGE_TOO_LONG: "El período puede tener hasta 366 días.",
  FUTURE_DATE: "No se pueden registrar tomas en días que todavía no llegaron.",
  EFFECTIVE_FROM_IN_PAST: "La pauta puede empezar hoy o más adelante.",
  INVALID_NAME: "El nombre tiene que tener entre 1 y 80 caracteres.",
  INVALID_ICON: "Elegí un ícono de la lista.",
  INVALID_SCHEDULE: "Revisá la pauta: frecuencia, unidad y tomas.",
  INVALID_SLOT_KEY: "Esa toma no pertenece a este suplemento.",
  INVALID_UNIT: "La unidad no coincide con la pauta de ese día.",
  NOT_SCHEDULED: "Ese día no tiene esa toma programada. Registrala como adicional.",
  DUPLICATE_OCCURRENCE: "La misma toma aparece dos veces.",
  CONFIRMATION_MISMATCH: "Para eliminarlo, escribí el nombre del suplemento.",
  INVALID_ORDER: "Revisá el orden de tus suplementos.",
  INVALID_NUTRITION: "Revisá cómo querés registrar el aporte nutricional.",
  NUTRITION_GROUP_NOT_ALLOWED: "En grupo solo se registra el suplemento. Para sumar la comida, registralo solo.",
  NUTRITION_NOT_CONFIGURED: "Este suplemento no tiene un alimento vinculado para ese día.",
  NUTRITION_WITHOUT_CALORIES: "Con esa cantidad el alimento no suma calorías. Registralo solo como suplemento.",
  NUTRITION_OUT_OF_RANGE: "Esa cantidad da valores nutricionales fuera de rango.",
  FOOD_UNAVAILABLE: "Ese alimento ya no está disponible.",
  FOOD_CHANGED: "El alimento cambió. Volvé a elegirlo.",
  FOOD_WITHOUT_CALORIES: "Un alimento sin calorías no se puede registrar como comida.",
  NUTRITION_UNIT_CHANGED: "Cambiaste la unidad: quitá el alimento o configurá cuánto equivale una unidad nueva.",
  NUTRITION_DECISION_REQUIRED: "Elegí si querés conservar, cambiar o quitar el alimento vinculado.",
};

export function supplementValidationMessage(reason: string | undefined): string {
  return (reason && VALIDATION_MESSAGES[reason]) || "Revisá los datos del suplemento.";
}
