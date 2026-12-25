import { NextResponse, type NextRequest } from "next/server";
import { mobileApiResponseHeaders } from "@/lib/mobile-api/http";
import { mealCopyResponse } from "@/lib/mobile-api/nutrition-meal-copy-server";

export const dynamic = "force-dynamic";

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: mobileApiResponseHeaders(request) });
}

/** Copies 1..50 meals of one day to `[date]` (today or a past day): all of them or none. */
export async function POST(request: NextRequest, route: { params: Promise<{ date: string }> }) {
  return mealCopyResponse(request, (await route.params).date);
}
