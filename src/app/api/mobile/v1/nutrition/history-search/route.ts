import { NextResponse } from 'next/server';
import { mobileApiResponseHeaders } from '@/lib/mobile-api/http';
import { nutritionHistorySearchResponse } from '@/lib/mobile-api/nutrition-history-search-server';
export const dynamic = 'force-dynamic';
export const POST = (request: Request) => nutritionHistorySearchResponse(request);
export const OPTIONS = (request: Request) => new NextResponse(null,{ status:204,headers:mobileApiResponseHeaders(request) });
