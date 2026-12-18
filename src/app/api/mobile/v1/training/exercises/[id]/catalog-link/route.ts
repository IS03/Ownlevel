import { NextResponse, type NextRequest } from "next/server";

import { handleMobileMutationRequest } from "@/lib/mobile-api/auth";
import { mobileApiResponseHeaders, readMobileJson } from "@/lib/mobile-api/http";
import { authenticateMobileMutationAccessToken } from "@/lib/mobile-api/supabase";
import {
  clearMobileTrainingExerciseCatalogLink,
  setMobileTrainingExerciseCatalogLink,
} from "@/lib/mobile-api/training-server";
import {
  measurePerformance,
  requestPerformanceContext,
} from "@/lib/request-performance";

// F4.1: vínculo de un ejercicio propio con una referencia del catálogo (contrato §2.2).
export const dynamic = "force-dynamic";

type CatalogLinkRouteContext = { params: Promise<{ id: string }> };
const ROUTE = "/api/mobile/v1/training/exercises/[id]/catalog-link";

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: mobileApiResponseHeaders(request),
  });
}

async function respond(
  request: NextRequest,
  route: CatalogLinkRouteContext,
  operation: string,
  write: typeof setMobileTrainingExerciseCatalogLink,
) {
  const { id } = await route.params;
  const requestPerformance = requestPerformanceContext(request.headers);
  const performanceBase = { route: ROUTE, ...requestPerformance };
  const result = await handleMobileMutationRequest(
    request.headers.get("authorization"),
    {
      authenticate: (accessToken) =>
        measurePerformance(
          { ...performanceBase, operation: "mobile.training.auth", layer: "auth" },
          () => authenticateMobileMutationAccessToken(accessToken),
        ),
      mutate: (context) =>
        measurePerformance(
          { ...performanceBase, operation, layer: "database" },
          async () => write(id, await readMobileJson(request), context),
        ),
    },
  );
  return NextResponse.json(result.body, {
    status: result.status,
    headers: mobileApiResponseHeaders(request),
  });
}

export async function PUT(request: NextRequest, route: CatalogLinkRouteContext) {
  return respond(request, route, "mobile.training.exercise.catalog-link.set", setMobileTrainingExerciseCatalogLink);
}

export async function DELETE(request: NextRequest, route: CatalogLinkRouteContext) {
  return respond(request, route, "mobile.training.exercise.catalog-link.clear", clearMobileTrainingExerciseCatalogLink);
}
