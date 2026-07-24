import { eq } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { guests } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import { presignSignatureUrl } from '@/lib/storage/s3';

// Renders a guest signature: membership check → 302 to a short-lived
// presigned URL on the public object-storage endpoint. Bucket stays private.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ guestId: string }> },
) {
  const { guestId } = await params;
  const tenantSlug = request.nextUrl.searchParams.get('tenant');
  if (!tenantSlug) return new NextResponse(null, { status: 400 });

  const ctx = await getTenantContext(tenantSlug);
  if (!ctx) return new NextResponse(null, { status: 404 });

  const [guest] = await withTenant(ctx.tenantId, (tx) =>
    tx
      .select({ signatureObjectKey: guests.signatureObjectKey })
      .from(guests)
      .where(eq(guests.id, guestId))
      .limit(1),
  );
  if (!guest?.signatureObjectKey) return new NextResponse(null, { status: 404 });

  return NextResponse.redirect(await presignSignatureUrl(guest.signatureObjectKey), 302);
}
