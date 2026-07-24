import { NextResponse } from 'next/server';
import { apiDocument } from '@/lib/api-docs';

/** Machine-readable spec for the public API; rendered by /api/v1/docs. */
export function GET() {
  return NextResponse.json(apiDocument);
}
