import { NextResponse, type NextRequest } from "next/server";
import { mobileApiResponseHeaders } from "@/lib/mobile-api/http";
import { plannedDayResponse, planCreateResponse } from "@/lib/mobile-api/nutrition-plan-server";

export const dynamic = "force-dynamic";

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: mobileApiResponseHeaders(request) });
}

/** What is planned for `[date]` and not eaten yet. Never part of the day's meals or totals. */
export async function GET(request: NextRequest, route: { params: Promise<{ date: string }> }) {
  return plannedDayResponse(request, (await route.params).date);
}

/** Plans one option, or copies 1..50 meals to the plan, from today to seven days ahead: all of them or none. */
export async function POST(request: NextRequest, route: { params: Promise<{ date: string }> }) {
  return planCreateResponse(request, (await route.params).date);
}
