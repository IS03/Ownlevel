import { NextResponse, type NextRequest } from "next/server";

import { handleMobileMutationRequest } from "@/lib/mobile-api/auth";
import { mobileApiResponseHeaders, readMobileJson } from "@/lib/mobile-api/http";
import { authenticateMobileMutationAccessToken } from "@/lib/mobile-api/supabase";
import {
  markMobileTrainingExerciseFavorite,
  unmarkMobileTrainingExerciseFavorite,
} from "@/lib/mobile-api/training-server";
import {
  measurePerformance,
  requestPerformanceContext,
} from "@/lib/request-performance";

// F4.2b: favoritos {kind, id}; PUT marca y DELETE desmarca, idempotentes (docs/product/specs/f4-2b-favorites-contract.md).
export const dynamic = "force-dynamic";

const ROUTE = "/api/mobile/v1/training/exercise-favorites";

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: mobileApiResponseHeaders(request),
  });
}

async function respond(
  request: NextRequest,
  operation: string,
  write: typeof markMobileTrainingExerciseFavorite,
) {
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
          async () => write(await readMobileJson(request), context),
        ),
    },
  );
  return NextResponse.json(result.body, {
    status: result.status,
    headers: mobileApiResponseHeaders(request),
  });
}

export async function PUT(request: NextRequest) {
  return respond(request, "mobile.training.exercise.favorite.mark", markMobileTrainingExerciseFavorite);
}

export async function DELETE(request: NextRequest) {
  return respond(request, "mobile.training.exercise.favorite.unmark", unmarkMobileTrainingExerciseFavorite);
}
