import { NextResponse, type NextRequest } from "next/server";
import { mobileApiResponseHeaders } from "@/lib/mobile-api/http";
import { parseSupplementDate, supplementContextIntent } from "@/lib/mobile-api/supplements-contract";
import { supplementsMutationResponse } from "@/lib/mobile-api/supplements-server";

export const dynamic = "force-dynamic";

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: mobileApiResponseHeaders(request) });
}

/** Contexto manual de Suplementos (E1=A): nunca escribe en Entrenar ni en Nutrición. */
export async function PUT(request: NextRequest, route: { params: Promise<{ date: string }> }) {
  const { date } = await route.params;
  return supplementsMutationResponse(request, "mobile_set_supplement_day_context", payload => supplementContextIntent(parseSupplementDate(date), payload));
}
