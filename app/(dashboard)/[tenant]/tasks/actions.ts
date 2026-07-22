'use server';

import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { guests, opsTasks, policeReports } from '@/db/schema';
import { audit } from '@/lib/audit';
import { mutate } from '@/lib/mutate';

const ResolveOpsTaskSchema = z.object({
  taskId: z.string().uuid(),
});

export async function resolveOpsTask(tenantSlug: string, rawInput: unknown) {
  const result = await mutate(
    tenantSlug,
    {
      minRole: 'manager',
      schema: ResolveOpsTaskSchema,
      action: 'ops_task.resolve',
      entity: 'ops_task',
      work: async (tx, input, ctx) => {
        const [before] = await tx
          .select({
            status: opsTasks.status,
            kind: opsTasks.kind,
            entity: opsTasks.entity,
            entityId: opsTasks.entityId,
          })
          .from(opsTasks)
          .where(eq(opsTasks.id, input.taskId));
        if (!before) throw new Error('task not found in tenant');

        const now = new Date();
        await tx
          .update(opsTasks)
          .set({ status: 'resolved', resolvedAt: now, resolvedBy: ctx.userId })
          .where(eq(opsTasks.id, input.taskId));

        // Resolving the manual-report task IS the submission record: without
        // a police_reports row the dispatcher scan keeps treating the guest
        // as unreported and re-creates the task (and the escalation) as soon
        // as BullMQ evicts the completed job (Hard Rule 5: receipt archived).
        if (
          before.status === 'open' &&
          before.kind === 'ubyport-manual-report-needed' &&
          before.entity === 'guest' &&
          before.entityId
        ) {
          const [guest] = await tx
            .select({ id: guests.id })
            .from(guests)
            .where(eq(guests.id, before.entityId));
          if (guest) {
            await tx.insert(policeReports).values({
              tenantId: ctx.tenantId,
              guestId: guest.id,
              method: 'manual',
              status: 'submitted',
              reportedAt: now,
            });
            await audit(tx, {
              tenantId: ctx.tenantId,
              actorUserId: ctx.userId,
              action: 'police_report.manual_submitted',
              entity: 'guest',
              entityId: guest.id,
              diff: {
                method: { from: null, to: 'manual' },
                status: { from: null, to: 'submitted' },
                reportedAt: { from: null, to: now.toISOString() },
              },
            });
          }
        }

        return {
          result: input.taskId,
          entityId: input.taskId,
          before: before as Record<string, unknown>,
          after: { status: 'resolved', resolvedAt: now.toISOString(), resolvedBy: ctx.userId },
        };
      },
    },
    rawInput,
  );

  if (result.ok) revalidatePath(`/${tenantSlug}/tasks`);
  return result;
}
