import { pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { tenantIsolationPolicy } from '../rls';
import { tenants } from './tenants';

/**
 * Durable "this one-shot alert was sent" ledger. BullMQ job ids are NOT a
 * durable dedup key — completed jobs are evicted by removeOnComplete, after
 * which the recurring scans would happily re-enqueue and re-send the same
 * alert. Every one-shot email checks and records itself here instead.
 */
export const sentAlerts = pgTable(
  'sent_alerts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    /** e.g. 'at-missing-register' (entity: booking), 'cz-escalation' (entity: guest). */
    kind: text('kind').notNull(),
    entityId: uuid('entity_id').notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('sent_alerts_once_idx').on(t.tenantId, t.kind, t.entityId),
    tenantIsolationPolicy('sent_alerts'),
  ],
).enableRLS();
