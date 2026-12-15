import { NextResponse, type NextRequest } from "next/server";
import { mobileApiResponseHeaders } from "@/lib/mobile-api/http";
import { parseSupplementId, supplementUndoIntent } from "@/lib/mobile-api/supplements-contract";
import { supplementsMutationResponse } from "@/lib/mobile-api/supplements-server";

export const dynamic = "force-dynamic";

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: mobileApiResponseHeaders(request) });
}

export async function POST(request: NextRequest, route: { params: Promise<{ operationId: string }> }) {
  const { operationId } = await route.params;
  return supplementsMutationResponse(request, "mobile_undo_supplement_operation", payload => supplementUndoIntent(parseSupplementId(operationId), payload));
}
