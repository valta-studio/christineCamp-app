import { auditLog } from '@/db/schema';
import type { TenantTx } from '@/db/with-tenant';

export type AuditEntry = {
  tenantId: string;
  // exactly one actor: a session user, or an API key for external integrations
  actorUserId: string | null;
  actorApiKeyId?: string | null;
  action: string;
  entity: string;
  entityId: string;
  diff: Record<string, unknown>;
};

/**
 * Writes the audit row on the SAME transaction as the mutation, so record and
 * audit trail commit or roll back together (Hard Rule 7).
 */
export async function audit(tx: TenantTx, entry: AuditEntry): Promise<void> {
  await tx.insert(auditLog).values(entry);
}

// Raw MRZ is stored on the guest row itself; repeating it in every diff would
// bloat audit rows for no forensic gain.
const DIFF_EXCLUDED_KEYS = new Set(['mrzRaw', 'mrz_raw']);

/** Shallow changed-keys diff between two snapshots (create: before = undefined). */
export function jsonDiff(
  before: Record<string, unknown> | undefined,
  after: Record<string, unknown> | undefined,
): Record<string, { from: unknown; to: unknown }> {
  const diff: Record<string, { from: unknown; to: unknown }> = {};
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  for (const key of keys) {
    if (DIFF_EXCLUDED_KEYS.has(key)) continue;
    const from = before?.[key];
    const to = after?.[key];
    if (JSON.stringify(from) !== JSON.stringify(to)) {
      diff[key] = { from: from ?? null, to: to ?? null };
    }
  }
  return diff;
}
