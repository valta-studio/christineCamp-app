import { and, eq, sql } from 'drizzle-orm';
import { opsTasks } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { audit } from './audit';

/** Audit actor for rows written by background jobs rather than a signed-in user. */
export const SYSTEM_ACTOR = 'system:worker';

export type NewOpsTask = {
  kind: string;
  title: string;
  detail?: Record<string, unknown>;
  entity?: string;
  entityId?: string;
};

/**
 * Creates a dashboard fix-it task (Hard Rule 5). Deduplicates on an already
 * OPEN task for the same (kind, entity, entityId) so a job that keeps failing
 * does not bury the operator in copies — the newest error is merged into
 * `detail` instead.
 */
export async function createOpsTask(
  tenantId: string,
  task: NewOpsTask,
  actor: string = SYSTEM_ACTOR,
): Promise<string> {
  return withTenant(tenantId, async (tx) => {
    if (task.entity && task.entityId) {
      const [existing] = await tx
        .select({ id: opsTasks.id })
        .from(opsTasks)
        .where(
          and(
            eq(opsTasks.tenantId, tenantId),
            eq(opsTasks.status, 'open'),
            eq(opsTasks.kind, task.kind),
            eq(opsTasks.entity, task.entity),
            eq(opsTasks.entityId, task.entityId),
          ),
        );
      if (existing) {
        await tx
          .update(opsTasks)
          .set({ detail: sql`${JSON.stringify(task.detail ?? {})}::jsonb` })
          .where(eq(opsTasks.id, existing.id));
        return existing.id;
      }
    }

    const [row] = await tx
      .insert(opsTasks)
      .values({
        tenantId,
        kind: task.kind,
        title: task.title,
        detail: task.detail ?? {},
        entity: task.entity,
        entityId: task.entityId,
      })
      .returning({ id: opsTasks.id });
    if (!row) throw new Error('ops task insert returned no row');

    await audit(tx, {
      tenantId,
      actorUserId: actor,
      action: 'ops_task.create',
      entity: 'ops_task',
      entityId: row.id,
      diff: { kind: { from: null, to: task.kind }, title: { from: null, to: task.title } },
    });
    return row.id;
  });
}
