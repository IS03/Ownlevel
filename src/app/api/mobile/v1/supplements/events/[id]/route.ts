import { NextResponse, type NextRequest } from "next/server";
import { mobileApiResponseHeaders } from "@/lib/mobile-api/http";
import { parseSupplementId, supplementCorrectionIntent } from "@/lib/mobile-api/supplements-contract";
import { supplementsMutationResponse } from "@/lib/mobile-api/supplements-server";

export const dynamic = "force-dynamic";

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: mobileApiResponseHeaders(request) });
}

export async function PATCH(request: NextRequest, route: { params: Promise<{ id: string }> }) {
  const { id } = await route.params;
  return supplementsMutationResponse(request, "mobile_correct_supplement_event", payload => supplementCorrectionIntent(parseSupplementId(id), payload));
}
