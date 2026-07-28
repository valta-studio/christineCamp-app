import { and, eq, inArray } from 'drizzle-orm';
import { tenantMemberships, tenants, user } from '@/db/schema';
import type { TenantSettings } from '@/db/schema';
import type { TenantTx } from '@/db/with-tenant';

export type AlertKind = 'at-missing-register' | 'cz-escalation';

/**
 * Pure recipient decision for a compliance alert kind: `null` means the tenant
 * disabled this alert (suppress the email); otherwise the owner/manager
 * audience plus any configured extra recipients, lowercased and deduped.
 * Undefined preferences mean enabled — alerts default ON.
 */
export function resolveAlertRecipients(
  kind: AlertKind,
  notifications: TenantSettings['notifications'],
  memberEmails: string[],
): string[] | null {
  const enabled =
    kind === 'at-missing-register'
      ? (notifications?.atMissingRegister ?? true)
      : (notifications?.czEscalation ?? true);
  if (!enabled) return null;
  return [
    ...new Set(
      [...memberEmails, ...(notifications?.extraRecipients ?? [])].map((e) => e.toLowerCase()),
    ),
  ];
}

/** Recipient list for a compliance alert per tenant settings; `null` = disabled. */
export async function alertRecipients(
  tx: TenantTx,
  tenantId: string,
  kind: AlertKind,
): Promise<string[] | null> {
  const [row] = await tx
    .select({ settings: tenants.settings })
    .from(tenants)
    .where(eq(tenants.id, tenantId));
  return resolveAlertRecipients(kind, row?.settings.notifications, await ownerManagerEmails(tx, tenantId));
}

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
