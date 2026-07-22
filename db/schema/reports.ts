import {
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { tenantIsolationPolicy } from '../rls';
import { guests } from './guests';
import { tenants } from './tenants';

// 'manual': the operator reported through the official Ubyport portal
// themselves (fallback while the WS client is blocked on task 0.8/2.2)
export const reportMethodEnum = pgEnum('report_method', ['ws', 'unl', 'manual']);
export const reportStatusEnum = pgEnum('report_status', [
  'pending',
  'exported',
  'submitted',
  'accepted',
  'rejected',
]);

export const policeReports = pgTable(
  'police_reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    guestId: uuid('guest_id')
      .notNull()
      .references(() => guests.id),
    method: reportMethodEnum('method').notNull(),
    status: reportStatusEnum('status').notNull().default('pending'),
    // object-storage key of the archived receipt / Doručenka (Phase 2)
    payloadRef: text('payload_ref'),
    reportedAt: timestamp('reported_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('police_reports_tenant_status_idx').on(t.tenantId, t.status),
    tenantIsolationPolicy('police_reports'),
  ],
).enableRLS();

// Tourist-tax stub for M1; the rate/exemption engine arrives in task 2.6.
export const taxRecords = pgTable(
  'tax_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    guestId: uuid('guest_id')
      .notNull()
      .references(() => guests.id),
    amountCents: integer('amount_cents'),
    currency: text('currency').notNull().default('EUR'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  () => [tenantIsolationPolicy('tax_records')],
).enableRLS();

export const retentionStatusEnum = pgEnum('retention_status', ['scheduled', 'done']);

export const retentionJobs = pgTable(
  'retention_jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    entity: text('entity').notNull(),
    entityId: uuid('entity_id').notNull(),
    deleteAfter: date('delete_after').notNull(),
    status: retentionStatusEnum('status').notNull().default('scheduled'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('retention_jobs_due_idx').on(t.deleteAfter, t.status),
    tenantIsolationPolicy('retention_jobs'),
  ],
).enableRLS();
