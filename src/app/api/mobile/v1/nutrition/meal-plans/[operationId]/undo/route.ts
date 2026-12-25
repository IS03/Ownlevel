import { NextResponse, type NextRequest } from "next/server";
import { mobileApiResponseHeaders } from "@/lib/mobile-api/http";
import { planUndoResponse } from "@/lib/mobile-api/nutrition-plan-server";

export const dynamic = "force-dynamic";

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: mobileApiResponseHeaders(request) });
}

/** One undo per operation: removes what was just planned, or the eaten meal and gives the plan back. */
export async function POST(request: NextRequest, route: { params: Promise<{ operationId: string }> }) {
  return planUndoResponse(request, (await route.params).operationId);
}
