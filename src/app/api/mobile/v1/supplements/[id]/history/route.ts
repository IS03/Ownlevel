import { NextResponse, type NextRequest } from "next/server";
import { MobileApiValidationError } from "@/lib/mobile-api/auth";
import { mobileApiResponseHeaders } from "@/lib/mobile-api/http";
import { parseSupplementHistoryQuery, parseSupplementId } from "@/lib/mobile-api/supplements-contract";
import { supplementHistoryResponse } from "@/lib/mobile-api/supplements-server";

export const dynamic = "force-dynamic";

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: mobileApiResponseHeaders(request) });
}

/** F1.3a: historial y métricas de un suplemento en un período (máx. 366 días). Solo lectura. */
export async function GET(request: NextRequest, route: { params: Promise<{ id: string }> }) {
  const { id } = await route.params;
  try {
    return await supplementHistoryResponse(request, parseSupplementId(id), parseSupplementHistoryQuery(request.nextUrl.searchParams));
  } catch (error) {
    if (!(error instanceof MobileApiValidationError)) throw error;
    return NextResponse.json({ error: "VALIDATION_ERROR", message: error.message }, { status: 400, headers: mobileApiResponseHeaders(request) });
  }
}
