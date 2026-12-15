import { NextResponse, type NextRequest } from "next/server";
import { mobileApiResponseHeaders } from "@/lib/mobile-api/http";
import { parseSupplementDate, supplementEventsIntent } from "@/lib/mobile-api/supplements-contract";
import { supplementsMutationResponse } from "@/lib/mobile-api/supplements-server";

export const dynamic = "force-dynamic";

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: mobileApiResponseHeaders(request) });
}

/** Registro 1..N atómico: individual, grupo, adicional, «Hoy no» y «restante omitido». */
export async function POST(request: NextRequest, route: { params: Promise<{ date: string }> }) {
  const { date } = await route.params;
  return supplementsMutationResponse(request, "mobile_register_supplement_events", payload => supplementEventsIntent(parseSupplementDate(date), payload));
}
