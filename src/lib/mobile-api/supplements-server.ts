import "server-only";
import { NextResponse } from "next/server";
import { deriveSupplementDay, type RawSupplementDay } from "@/lib/supplements/derive";
import { MobileApiUnauthorizedError, MobileApiValidationError, mobileBearerToken } from "./auth";
import { mobileApiResponseHeaders, readMobileJson } from "./http";
import { supplementValidationMessage } from "./supplements-contract";
import { authenticateMobileAccessToken, authenticateMobileMutationAccessToken } from "./supabase";

type Receipt = { response_status: number; response_body: Record<string, unknown>; replayed: boolean };
type RpcError = { code?: string; message?: string } | null;

const VALIDATION_CODES = new Set(["22023", "22007", "22008", "22P02", "22003"]);

class SupplementsValidation extends MobileApiValidationError {
  constructor(readonly reason: string | undefined) {
    super(supplementValidationMessage(reason));
  }
}

function rpcFailure(error: RpcError): never {
  if (error?.code === "PT401") throw new MobileApiUnauthorizedError();
  if (error?.code && VALIDATION_CODES.has(error.code)) throw new SupplementsValidation(error.message);
  throw new Error("Supplements RPC unavailable");
}

function failureResponse(error: unknown): { status: number; body: Record<string, unknown> } {
  if (error instanceof MobileApiUnauthorizedError) return { status: 401, body: { error: "UNAUTHORIZED" } };
  if (error instanceof SupplementsValidation) return { status: 400, body: { error: "VALIDATION_ERROR", message: error.message, reason: error.reason ?? null } };
  if (error instanceof MobileApiValidationError) return { status: 400, body: { error: "VALIDATION_ERROR", message: error.message } };
  // Sin nombres, cantidades ni cuerpos en logs.
  console.warn("[mobile.supplements] unavailable");
  return { status: 503, body: { error: "DATA_UNAVAILABLE" } };
}

/**
 * Escritura con recibo: la RPC decide y guarda el recibo en el ledger; acá solo se transmite.
 * 200/201 = efecto confirmado, 404/409 = recibo de conflicto (también idempotente), replay incluido en `replayed`.
 */
export async function supplementsMutationResponse(
  request: Request,
  rpc: "mobile_mutate_supplement" | "mobile_register_supplement_events" | "mobile_correct_supplement_event"
    | "mobile_undo_supplement_operation" | "mobile_set_supplement_day_context",
  buildIntent: (payload: unknown) => Record<string, unknown>,
) {
  let status: number, body: Record<string, unknown>;
  try {
    const context = await authenticateMobileMutationAccessToken(mobileBearerToken(request.headers.get("authorization")));
    const intent = buildIntent(await readMobileJson(request));
    const { data, error } = await context.supabase.rpc(rpc, { p_intent: intent });
    if (error) rpcFailure(error);
    const receipt: Receipt | null = Array.isArray(data) && data.length === 1 ? data[0] : null;
    if (!receipt || ![200, 201, 404, 409].includes(receipt.response_status) || !receipt.response_body || typeof receipt.response_body !== "object") {
      throw new Error("Invalid supplements receipt");
    }
    status = receipt.response_status;
    body = receipt.replayed ? { ...receipt.response_body, replayed: true } : receipt.response_body;
  } catch (error) {
    ({ status, body } = failureResponse(error));
  }
  return NextResponse.json(body, { status, headers: mobileApiResponseHeaders(request) });
}

async function readResponse(request: Request, read: (context: Awaited<ReturnType<typeof authenticateMobileAccessToken>>) => Promise<unknown>) {
  let status = 200, body: unknown;
  try {
    const context = await authenticateMobileAccessToken(mobileBearerToken(request.headers.get("authorization")));
    body = await read(context);
  } catch (error) {
    ({ status, body } = failureResponse(error));
  }
  return NextResponse.json(body, { status, headers: mobileApiResponseHeaders(request) });
}

export function supplementsCatalogResponse(request: Request) {
  return readResponse(request, async context => {
    const { data, error } = await context.supabase.rpc("mobile_read_supplements");
    if (error) rpcFailure(error);
    return data;
  });
}

/** Una sola lectura por día: hechos de la RPC + derivación pura compartida (estados, adicionales, resumen). */
export function supplementsDayResponse(request: Request, date: string) {
  return readResponse(request, async context => {
    const { data, error } = await context.supabase.rpc("mobile_read_supplements_day", { p_date: date });
    if (error) rpcFailure(error);
    return deriveSupplementDay(data as RawSupplementDay);
  });
}
