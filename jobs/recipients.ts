import { and, eq, inArray } from 'drizzle-orm';
import { tenantMemberships, user } from '@/db/schema';
import type { TenantTx } from '@/db/with-tenant';

/** Email addresses of everyone who owns/manages the tenant (alert audience). */
export async function ownerManagerEmails(tx: TenantTx, tenantId: string): Promise<string[]> {
  const rows = await tx
    .select({ email: user.email })
    .from(tenantMemberships)
    .innerJoin(user, eq(user.id, tenantMemberships.userId))
    .where(
      and(
        eq(tenantMemberships.tenantId, tenantId),
        inArray(tenantMemberships.role, ['owner', 'manager']),
      ),
    );
  return rows.map((r) => r.email);
}
