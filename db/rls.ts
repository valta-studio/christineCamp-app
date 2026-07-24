import { sql } from 'drizzle-orm';
import { pgPolicy, pgRole } from 'drizzle-orm/pg-core';

// Created by db/init/01-roles.sql — drizzle must not try to create it.
export const appRole = pgRole('campreg_app').existing();

// Deny-by-default: with no GUC set (i.e. outside withTenant), nullif() yields
// NULL, the comparison is never true, SELECT sees nothing and writes fail.
export const tenantGuc = sql`nullif(current_setting('app.tenant_id', true), '')::uuid`;
export const userGuc = sql`nullif(current_setting('app.user_id', true), '')`;

/**
 * Standard isolation policy for tenant-owned tables (Hard Rule 1).
 * Every table with a tenant_id column gets exactly this, via the table's
 * third argument: `(t) => [tenantIsolationPolicy('table_name')]`.
 */
export function tenantIsolationPolicy(tableName: string) {
  return pgPolicy(`${tableName}_tenant_isolation`, {
    for: 'all',
    to: appRole,
    using: sql`tenant_id = ${tenantGuc}`,
    withCheck: sql`tenant_id = ${tenantGuc}`,
  });
}
