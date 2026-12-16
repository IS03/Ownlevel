import { beforeEach, describe, expect, it, vi } from "vitest";
import { MobileApiUnauthorizedError } from "./auth";
import { parseSupplementDate, parseSupplementHistoryQuery, supplementCatalogIntent, supplementEventsIntent, supplementValidationMessage, SUPPLEMENT_CONFLICT_CODES } from "./supplements-contract";

vi.mock("server-only", () => ({}));
vi.mock("./supabase", () => ({ authenticateMobileMutationAccessToken: vi.fn(), authenticateMobileAccessToken: vi.fn() }));
import { authenticateMobileAccessToken, authenticateMobileMutationAccessToken } from "./supabase";
import { supplementHistoryResponse, supplementsDayResponse, supplementsMutationResponse } from "./supplements-server";

const id = "41200000-0000-4000-8000-000000000001", date = "2026-12-15";
const rpc = vi.fn();
const request = (body: unknown, authorization = "Bearer valid") => new Request(`https://ownlevel.fit/api/mobile/v1/supplements/days/${date}/events`,
  { method: "POST", headers: { authorization, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const item = { supplementId: id, kind: "consume", slotKey: null, quantity: 1, unit: "g", customUnitLabel: null, declaredTime: null, revision: "a".repeat(64) };
const register = (body: unknown, authorization?: string) =>
  supplementsMutationResponse(request(body, authorization), "mobile_register_supplement_events", payload => supplementEventsIntent(date, payload));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(authenticateMobileMutationAccessToken).mockResolvedValue({ userId: id, supabase: { rpc } } as never);
  vi.mocked(authenticateMobileAccessToken).mockResolvedValue({ userId: id, supabase: { rpc } } as never);
});

describe("Suplementos — contrato", () => {
  it("la operación, la fecha y el ID salen de la ruta; nunca se aceptan identidad ni campos ajenos", () => {
    expect(supplementCatalogIntent("archive", { idempotencyKey: "k", expectedUpdatedAt: "t" }, id)).toEqual({ idempotencyKey: "k", expectedUpdatedAt: "t", operation: "archive", supplementId: id });
    expect(() => supplementCatalogIntent("archive", { idempotencyKey: "k", expectedUpdatedAt: "t", userId: id }, id)).toThrow();
    expect(() => supplementCatalogIntent("create", { idempotencyKey: "k", operation: "delete" }, null)).toThrow();
    expect(() => supplementEventsIntent(date, { idempotencyKey: "k", items: [], date: "2026-01-01" })).toThrow();
    expect(() => supplementEventsIntent(date, { items: [] })).toThrow();
    expect(supplementEventsIntent(date, { idempotencyKey: "k", items: [item] })).toEqual({ idempotencyKey: "k", items: [item], date });
  });
  it.each(["2026-02-30", "2026-1-01", "hoy", ""])("rechaza la fecha %j", value => expect(() => parseSupplementDate(value)).toThrow());
  it("declara los siete conflictos de Suplementos", () => expect(SUPPLEMENT_CONFLICT_CODES).toHaveLength(7));
  it("traduce los motivos nutricionales de F1.1b sin culpa ni exclamaciones", () => {
    for (const reason of ["INVALID_NUTRITION", "NUTRITION_GROUP_NOT_ALLOWED", "NUTRITION_NOT_CONFIGURED", "NUTRITION_WITHOUT_CALORIES",
      "NUTRITION_OUT_OF_RANGE", "FOOD_UNAVAILABLE", "FOOD_CHANGED", "FOOD_WITHOUT_CALORIES", "NUTRITION_DECISION_REQUIRED", "NUTRITION_UNIT_CHANGED"]) {
      const message = supplementValidationMessage(reason);
      expect(message).not.toBe(supplementValidationMessage(undefined)); expect(message).not.toMatch(/!/);
    }
  });
});

describe("Suplementos — adaptador HTTP autenticado", () => {
  it("exige Bearer antes de leer el cuerpo o escribir", async () => {
    expect((await register({ idempotencyKey: "k", items: [item] }, "")).status).toBe(401);
    vi.mocked(authenticateMobileMutationAccessToken).mockRejectedValueOnce(new MobileApiUnauthorizedError());
    expect((await register({ idempotencyKey: "k", items: [item] })).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("una sola RPC atómica; transmite el recibo y marca el replay", async () => {
    const body = { status: "registered", operationId: id, date, events: [] };
    rpc.mockResolvedValueOnce({ data: [{ response_status: 201, response_body: body, replayed: true }], error: null });
    const response = await register({ idempotencyKey: "k", items: [item] });
    expect(response.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith("mobile_register_supplement_events", { p_intent: { idempotencyKey: "k", items: [item], date } });
    expect(await response.json()).toEqual({ ...body, replayed: true });
  });
  it.each([...SUPPLEMENT_CONFLICT_CODES, "IDEMPOTENCY_KEY_REUSED", "DAY_HAS_HISTORICAL_SUMMARY"])("conserva el conflicto explícito %s", async error => {
    rpc.mockResolvedValueOnce({ data: [{ response_status: 409, response_body: { error, message: "m" }, replayed: false }], error: null });
    const response = await register({ idempotencyKey: "k", items: [item] });
    expect(response.status).toBe(409); expect(await response.json()).toEqual({ error, message: "m" });
  });
  it("validación de la RPC → 400 con motivo; error incierto → 503 sin detalles", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "22023", message: "FUTURE_DATE" } });
    const invalid = await register({ idempotencyKey: "k", items: [item] });
    expect(invalid.status).toBe(400); expect(await invalid.json()).toMatchObject({ error: "VALIDATION_ERROR", reason: "FUTURE_DATE" });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "57014", message: "canceling statement" } });
    const unavailable = await register({ idempotencyKey: "k", items: [item] });
    expect(unavailable.status).toBe(503); expect(await unavailable.json()).toEqual({ error: "DATA_UNAVAILABLE" });
    rpc.mockResolvedValueOnce({ data: [{ response_status: 500, response_body: {} }], error: null });
    expect((await register({ idempotencyKey: "k", items: [item] })).status).toBe(503);
  });
  it("la lectura del día deriva estados sin convertir fallos en listas vacías", async () => {
    rpc.mockResolvedValueOnce({ data: { date, today: date, context: { value: null, source: null, manual: null, revision: "r" }, supplements: [] }, error: null });
    const response = await supplementsDayResponse(new Request(`https://ownlevel.fit/api/mobile/v1/supplements/days/${date}`, { headers: { authorization: "Bearer v" } }), date);
    expect(response.status).toBe(200);
    expect((await response.json()).summary).toMatchObject({ scheduled: null, pendingContext: 0 });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "57014" } });
    const failed = await supplementsDayResponse(new Request(`https://ownlevel.fit/x`, { headers: { authorization: "Bearer v" } }), date);
    expect(failed.status).toBe(503);
  });
});

describe("Suplementos — historial F1.3a (contrato HTTP)", () => {
  const params = (q: string) => new URLSearchParams(q);
  it("solo from y to, ambos obligatorios, fechas civiles, from ≤ to y hasta 366 días inclusive", () => {
    expect(parseSupplementHistoryQuery(params("from=2026-01-01&to=2026-12-31"))).toEqual({ from: "2026-01-01", to: "2026-12-31" }); // 365 días
    expect(parseSupplementHistoryQuery(params("from=2026-12-15&to=2026-12-15"))).toEqual({ from: "2026-12-15", to: "2026-12-15" });
    expect(parseSupplementHistoryQuery(params("from=2024-01-01&to=2024-12-31"))).toEqual({ from: "2024-01-01", to: "2024-12-31" }); // bisiesto: 366 días
    for (const q of ["from=2025-12-15&to=2026-12-16", "from=2026-12-16&to=2026-12-15", "from=2026-12-15", "to=2026-12-15", "", "from=2026-02-30&to=2026-03-01",
      "from=2026-12-15&to=2026-12-15&userId=x", "from=2026-12-15&from=2026-12-14&to=2026-12-15", "from=1999-12-31&to=2000-01-02", "from=2099-12-31&to=2101-01-01"]) {
      expect(() => parseSupplementHistoryQuery(params(q)), q).toThrow();
    }
  });
  const call = (id = "41200000-0000-4000-8000-000000000001", authorization = "Bearer valid") => supplementHistoryResponse(
    new Request(`https://ownlevel.fit/api/mobile/v1/supplements/${id}/history?from=${date}&to=${date}`, { headers: { authorization } }), id, { from: date, to: date });
  const raw = { today: date, from: date, to: date, through: date, supplement: { id, name: "Magnesio", iconKey: "capsule", sortOrder: 0, archivedAt: null, updatedAt: "2026-12-01T00:00:00Z" },
    versions: [], events: [], contexts: [] };
  it("exige Bearer; una sola RPC con el ID de la ruta y sin identidad del cliente; el cuerpo cumple el contrato", async () => {
    expect((await call(id, "")).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockResolvedValueOnce({ data: raw, error: null });
    const response = await call();
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("mobile_read_supplement_history", { p_supplement: id, p_from: date, p_to: date });
    const { parseSupplementHistory } = await import("@/lib/supplements/history-contract");
    expect(parseSupplementHistory(await response.json())).toMatchObject({ through: date, days: [{ date, status: "none" }] });
  });
  it("ajeno, inexistente y eliminado: un solo 404 sin detalle; límites del RPC = 400; el resto, no disponible", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "PT404", message: "NOT_FOUND" } });
    const missing = await call();
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "NOT_FOUND", message: expect.any(String) });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "22023", message: "RANGE_TOO_LONG" } });
    expect((await call()).status).toBe(400);
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "permission denied" } });
    expect((await call()).status).toBe(503);
    rpc.mockResolvedValueOnce({ data: { ...raw, through: "2026-12-30" }, error: null }); // respuesta inconsistente → nunca se muestra
    expect((await call()).status).toBe(503);
  });
});
