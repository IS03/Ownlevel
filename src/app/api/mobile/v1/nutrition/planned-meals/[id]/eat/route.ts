import { NextResponse, type NextRequest } from "next/server";
import { mobileApiResponseHeaders } from "@/lib/mobile-api/http";
import { planEatResponse } from "@/lib/mobile-api/nutrition-plan-server";

export const dynamic = "force-dynamic";

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: mobileApiResponseHeaders(request) });
}

/** «Lo comí»: creates the meal on the planned day and marks the plan, in one transaction. */
export async function POST(request: NextRequest, route: { params: Promise<{ id: string }> }) {
  return planEatResponse(request, (await route.params).id);
}
