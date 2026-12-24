import { NextResponse, type NextRequest } from 'next/server';
import { MobileApiValidationError } from '@/lib/mobile-api/auth';
import { mobileApiResponseHeaders } from '@/lib/mobile-api/http';
import { sessionReadResponse } from '@/lib/mobile-api/training-session-route';
import { readMobileSessionSummary } from '@/lib/mobile-api/training-session-highlights-server';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ sessionId: string }> };
export const OPTIONS = (request: NextRequest) => new NextResponse(null, { status: 204, headers: mobileApiResponseHeaders(request) });
export async function GET(request: NextRequest, { params }: Context) {
  return sessionReadResponse(request, '/api/mobile/v1/training/sessions/[sessionId]/summary', async (context, performance) => {
    // Opt-in: installed apps reject a record with the same load (more reps).
    const query = [...request.nextUrl.searchParams], repRecords = query.length === 1 && query[0]![0] === 'repRecords' && query[0]![1] === '1';
    if (query.length && !repRecords) throw new MobileApiValidationError('Parámetro no válido.');
    return readMobileSessionSummary((await params).sessionId, context, performance, repRecords);
  });
}
