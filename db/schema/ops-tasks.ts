import { index, jsonb, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { tenantIsolationPolicy } from '../rls';
import { tenants } from './tenants';

export const opsTaskStatusEnum = pgEnum('ops_task_status', ['open', 'resolved']);

/**
 * Operator fix-it tasks surfaced on the dashboard (Hard Rule 5: failed
 * authority submissions never disappear into logs — they become tasks a human
 * can see and resolve). Created by the worker (dead-lettered jobs, rejected
 * Ubyport records) or by Server Actions; resolved by owner/manager.
 */
export const opsTasks = pgTable(
  'ops_tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    /** Machine-readable category, e.g. 'job-dead-letter', 'ubyport-rejected'. */
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    /** Structured context (queue name, job id, error, guest id, …). */
    detail: jsonb('detail').$type<Record<string, unknown>>().notNull().default({}),
    /** Optional pointer to the affected entity (e.g. 'guest' + uuid, 'job' + queue:id). */
    entity: text('entity'),
    entityId: text('entity_id'),
    status: opsTaskStatusEnum('status').notNull().default('open'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolvedBy: text('resolved_by'),
  },
  (t) => [
    index('ops_tasks_tenant_status_idx').on(t.tenantId, t.status),
    index('ops_tasks_entity_idx').on(t.tenantId, t.entity, t.entityId),
    tenantIsolationPolicy('ops_tasks'),
  ],
).enableRLS();
