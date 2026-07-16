import { and, asc, gte, inArray, lte } from 'drizzle-orm';
import { NextResponse, type NextRequest } from 'next/server';
import { auditLog, coTravelers, guests } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import type { ExportGuest } from '@/lib/export/csv';
import { buildRegisterCsv } from '@/lib/export/csv';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tenant: string }> },
) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx) return new NextResponse(null, { status: 404 });

  const from = request.nextUrl.searchParams.get('from');
  const to = request.nextUrl.searchParams.get('to');
  const conditions = [
    from && ISO_DATE.test(from) ? gte(guests.arrivalDate, from) : undefined,
    to && ISO_DATE.test(to) ? lte(guests.arrivalDate, to) : undefined,
  ].filter((c) => c !== undefined);

  const csv = await withTenant(ctx.tenantId, async (tx) => {
    const rows = await tx
      .select()
      .from(guests)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(asc(guests.arrivalDate), asc(guests.lastName));

    const travelers = rows.length
      ? await tx
          .select()
          .from(coTravelers)
          .where(inArray(coTravelers.guestId, rows.map((g) => g.id)))
      : [];
    const byGuest = new Map<string, Array<{ name: string; birthDate: string }>>();
    for (const c of travelers) {
      const list = byGuest.get(c.guestId) ?? [];
      list.push({ name: c.name, birthDate: c.birthDate });
      byGuest.set(c.guestId, list);
    }

    const exportGuests: ExportGuest[] = rows.map((g) => ({
      ...g,
      coTravelers: byGuest.get(g.id) ?? [],
    }));

    // exports of guest data are audited like any other guest-data access
    await tx.insert(auditLog).values({
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      action: 'export.csv',
      entity: 'register',
      entityId: `${from ?? ''}..${to ?? ''}`,
      diff: { rows: rows.length, from: from ?? null, to: to ?? null },
    });

    return buildRegisterCsv(ctx.country, exportGuests);
  });

  return new NextResponse(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="register-${tenant}.csv"`,
    },
  });
}
