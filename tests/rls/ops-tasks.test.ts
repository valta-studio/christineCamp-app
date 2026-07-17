// Task 2.1: ops_tasks passes the standard isolation spec, and createOpsTask
// writes task + audit row and dedupes open tasks per (kind, entity, entityId).
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLog, opsTasks } from '@/db/schema';
import { createOpsTask, SYSTEM_ACTOR } from '@/lib/ops-tasks';
import {
  adminDb,
  assertTenantIsolation,
  closeAdmin,
  migrateTestDb,
  resetBaseFixtures,
  TENANT_A,
  TENANT_B,
} from './helpers';

beforeAll(async () => {
  await migrateTestDb();
  await resetBaseFixtures();

  for (const tenantId of [TENANT_A, TENANT_B]) {
    await adminDb.insert(opsTasks).values({
      tenantId,
      kind: 'fixture',
      title: 'Fixture task',
    });
  }
});

afterAll(async () => {
  await closeAdmin();
});

describe('ops_tasks tenant isolation', () => {
  it('passes the standard isolation spec', async () => {
    await assertTenantIsolation({ tableName: 'ops_tasks' }, (tenantId) => ({
      tenant_id: tenantId,
      kind: 'spec',
      title: 'Spec task',
    }));
  });
});

describe('createOpsTask', () => {
  it('creates the task and an audit row with the system actor', async () => {
    const id = await createOpsTask(TENANT_A, {
      kind: 'job-dead-letter',
      title: 'Job xyz failed permanently',
      detail: { error: 'boom' },
      entity: 'job',
      entityId: 'report-dispatch:42',
    });

    const [task] = await adminDb.select().from(opsTasks).where(eq(opsTasks.id, id));
    expect(task).toMatchObject({
      tenantId: TENANT_A,
      kind: 'job-dead-letter',
      status: 'open',
      detail: { error: 'boom' },
    });

    const audits = await adminDb
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entity, 'ops_task'), eq(auditLog.entityId, id)));
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      tenantId: TENANT_A,
      actorUserId: SYSTEM_ACTOR,
      action: 'ops_task.create',
    });
  });

  it('dedupes onto the existing OPEN task and refreshes detail', async () => {
    const first = await createOpsTask(TENANT_A, {
      kind: 'job-dead-letter',
      title: 'Job abc failed permanently',
      detail: { error: 'first failure' },
      entity: 'job',
      entityId: 'report-dispatch:99',
    });
    const second = await createOpsTask(TENANT_A, {
      kind: 'job-dead-letter',
      title: 'Job abc failed permanently',
      detail: { error: 'second failure' },
      entity: 'job',
      entityId: 'report-dispatch:99',
    });

    expect(second).toBe(first);
    const [task] = await adminDb.select().from(opsTasks).where(eq(opsTasks.id, first));
    expect(task?.detail).toEqual({ error: 'second failure' });
  });

  it('does NOT dedupe onto a resolved task', async () => {
    const first = await createOpsTask(TENANT_A, {
      kind: 'job-dead-letter',
      title: 'Job resolved-then-fails-again',
      entity: 'job',
      entityId: 'report-dispatch:7',
    });
    await adminDb
      .update(opsTasks)
      .set({ status: 'resolved', resolvedAt: new Date(), resolvedBy: 'test' })
      .where(eq(opsTasks.id, first));

    const second = await createOpsTask(TENANT_A, {
      kind: 'job-dead-letter',
      title: 'Job resolved-then-fails-again',
      entity: 'job',
      entityId: 'report-dispatch:7',
    });
    expect(second).not.toBe(first);
  });
});
