import { NextResponse, type NextRequest } from 'next/server';
import { auditLog } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { getTenantContext } from '@/lib/auth/context';
import { currencyForCountry, loadStatementInputs } from '@/lib/tax/data';
import { buildMonthlyStatement, buildStatementCsv } from '@/lib/tax/statement';

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tenant: string }> },
) {
  const { tenant } = await params;
  const ctx = await getTenantContext(tenant);
  if (!ctx) return new NextResponse(null, { status: 404 });

  const month = request.nextUrl.searchParams.get('month');
  if (!month || !MONTH_RE.test(month)) {
    return new NextResponse('invalid month', { status: 400 });
  }

  const csv = await withTenant(ctx.tenantId, async (tx) => {
    const { stays, rates } = await loadStatementInputs(tx, month);
    const statement = buildMonthlyStatement(stays, rates, month);

    // exports of guest data are audited like any other guest-data access
    await tx.insert(auditLog).values({
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      action: 'export.tax_statement',
      entity: 'tax_statement',
      entityId: month,
      diff: { rows: statement.rows.length, totalCents: statement.totals.totalCents },
    });

    return buildStatementCsv(statement, currencyForCountry(ctx.country));
  });

  return new NextResponse(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="tourist-tax-${tenant}-${month}.csv"`,
    },
  });
}
