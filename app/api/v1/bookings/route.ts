import { NextResponse } from 'next/server';
import { authenticateApiKey } from '@/lib/api-auth';
import { ApiCreateBookingSchema, createBookingWork } from '@/lib/booking-create';
import { mutateAsApiActor } from '@/lib/mutate';

/**
 * Public API v1: create a reservation from an external system (e.g. the
 * campsite's website). Authenticated by a tenant API key
 * (`Authorization: Bearer crk_...`) managed in Settings. Reuses the exact
 * booking pipeline of the dashboard (reservation numbering, RLS, audit);
 * bookings arrive with source 'api'. 429 is reserved for a future
 * Redis-backed rate limit — clients should already handle it.
 */
export async function POST(request: Request) {
  const auth = await authenticateApiKey(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  const body = await request.json().catch(() => undefined);
  if (body === undefined) {
    return NextResponse.json(
      { error: { code: 'bad_request', message: 'Request body must be valid JSON' } },
      { status: 400 },
    );
  }

  const result = await mutateAsApiActor(
    auth.value,
    {
      schema: ApiCreateBookingSchema,
      action: 'booking.create',
      entity: 'booking',
      work: (tx, input) => createBookingWork(tx, input, auth.value.tenantId, 'api'),
    },
    body,
  );
  if (!result.ok) {
    const status = result.error.code === 'validation' ? 422 : 500;
    return NextResponse.json({ error: result.error }, { status });
  }
  return NextResponse.json(result.value, { status: 201 });
}
