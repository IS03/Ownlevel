import { NextResponse, type NextRequest } from "next/server";
import { mobileApiResponseHeaders } from "@/lib/mobile-api/http";
import { parseSupplementId, supplementCatalogIntent } from "@/lib/mobile-api/supplements-contract";
import { supplementsMutationResponse } from "@/lib/mobile-api/supplements-server";

export const dynamic = "force-dynamic";

export function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: mobileApiResponseHeaders(request) });
}

type Route = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, route: Route) {
  const { id } = await route.params;
  return supplementsMutationResponse(request, "mobile_mutate_supplement", payload => supplementCatalogIntent("edit", payload, parseSupplementId(id)));
}

/** Eliminación definitiva confirmada (E2=A: conserva comidas). Archivar es la opción por defecto. */
export async function DELETE(request: NextRequest, route: Route) {
  const { id } = await route.params;
  return supplementsMutationResponse(request, "mobile_mutate_supplement", payload => supplementCatalogIntent("delete", payload, parseSupplementId(id)));
}
