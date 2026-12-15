import { NextResponse, type NextRequest } from "next/server";
import { mobileApiResponseHeaders } from "@/lib/mobile-api/http";
import { MobileApiValidationError } from "@/lib/mobile-api/auth";
import { parseSupplementDate } from "@/lib/mobile-api/supplements-contract";
import { supplementsDayResponse } from "@/lib/mobile-api/supplements-server";

export const dynamic = "force-dynamic";

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: mobileApiResponseHeaders(request) });
}

export async function GET(request: NextRequest, route: { params: Promise<{ date: string }> }) {
  const { date } = await route.params;
  try {
    return await supplementsDayResponse(request, parseSupplementDate(date));
  } catch (error) {
    if (!(error instanceof MobileApiValidationError)) throw error;
    return NextResponse.json({ error: "VALIDATION_ERROR", message: error.message }, { status: 400, headers: mobileApiResponseHeaders(request) });
  }
}
