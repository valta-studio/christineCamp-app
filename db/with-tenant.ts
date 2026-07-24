import { sql } from 'drizzle-orm';
import { db } from './client';

/** The transaction handle passed to withTenant/withUser callbacks. */
export type TenantTx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Db = typeof db;

/**
 * Every query against tenant-owned tables goes through here (Hard Rule 1).
 *
 * Opens a transaction and sets the `app.tenant_id` GUC via
 * `set_config(..., is_local => true)` — the parameterizable equivalent of
 * SET LOCAL. The setting dies with the transaction, so pooled connections
 * never leak tenant context.
 */
export async function withTenant<T>(
  tenantId: string,
  fn: (tx: TenantTx) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);
    return fn(tx);
  });
}

/**
 * Bootstrap scope for resolving a user's own memberships before any tenant
 * context exists (login / tenant switcher). Only tenant_memberships has a
 * policy keyed on `app.user_id`; guest data stays invisible here.
 */
export async function withUser<T>(userId: string, fn: (tx: TenantTx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    return fn(tx);
  });
}
