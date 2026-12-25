import { NextResponse, type NextRequest } from "next/server";
import { mobileApiResponseHeaders } from "@/lib/mobile-api/http";
import { mealCopyUndoResponse } from "@/lib/mobile-api/nutrition-meal-copy-server";

export const dynamic = "force-dynamic";

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: mobileApiResponseHeaders(request) });
}

/** Removes the whole copied group, only while none of its meals changed. */
export async function POST(request: NextRequest, route: { params: Promise<{ operationId: string }> }) {
  return mealCopyUndoResponse(request, (await route.params).operationId);
}
