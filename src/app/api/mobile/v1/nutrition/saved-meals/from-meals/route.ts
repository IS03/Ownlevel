import { NextResponse } from 'next/server';
import { mobileApiResponseHeaders } from '@/lib/mobile-api/http';
import { nutritionRecipeResponse } from '@/lib/mobile-api/nutrition-saved-server';
export const dynamic = 'force-dynamic';
export const POST = (request: Request) => nutritionRecipeResponse(request);
export const OPTIONS = (request: Request) => new NextResponse(null,{ status:204,headers:mobileApiResponseHeaders(request) });
