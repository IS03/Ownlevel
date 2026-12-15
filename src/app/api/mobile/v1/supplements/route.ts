import { NextResponse, type NextRequest } from "next/server";
import { mobileApiResponseHeaders } from "@/lib/mobile-api/http";
import { supplementCatalogIntent } from "@/lib/mobile-api/supplements-contract";
import { supplementsCatalogResponse, supplementsMutationResponse } from "@/lib/mobile-api/supplements-server";

export const dynamic = "force-dynamic";

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: mobileApiResponseHeaders(request) });
}

export function GET(request: NextRequest) {
  return supplementsCatalogResponse(request);
}

export function POST(request: NextRequest) {
  return supplementsMutationResponse(request, "mobile_mutate_supplement", payload => supplementCatalogIntent("create", payload, null));
}
