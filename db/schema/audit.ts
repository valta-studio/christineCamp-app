import { sql } from 'drizzle-orm';
import { bigserial, index, jsonb, pgPolicy, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { appRole, tenantGuc } from '../rls';
import { tenants } from './tenants';

export const auditLog = pgTable(
  'audit_log',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    actorUserId: text('actor_user_id').notNull(),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entityId: text('entity_id').notNull(),
    diff: jsonb('diff').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('audit_log_tenant_entity_idx').on(t.tenantId, t.entity, t.entityId),
    // Append-only through the app role: INSERT + SELECT policies exist,
    // UPDATE/DELETE have none → denied (Hard Rule 7).
    pgPolicy('audit_log_select', {
      for: 'select',
      to: appRole,
      using: sql`tenant_id = ${tenantGuc}`,
    }),
    pgPolicy('audit_log_insert', {
      for: 'insert',
      to: appRole,
      withCheck: sql`tenant_id = ${tenantGuc}`,
    }),
  ],
).enableRLS();
