import { NextResponse, type NextRequest } from "next/server";
import { mobileApiResponseHeaders } from "@/lib/mobile-api/http";
import { planChangeResponse } from "@/lib/mobile-api/nutrition-plan-server";

export const dynamic = "force-dynamic";

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: mobileApiResponseHeaders(request) });
}

/** Edits, removes or refreshes (brings the current values of its saved meal) one planned meal. */
export async function POST(request: NextRequest, route: { params: Promise<{ id: string }> }) {
  return planChangeResponse(request, (await route.params).id);
}
