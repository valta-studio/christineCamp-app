'use server';

import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { opsTasks } from '@/db/schema';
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
          .select({ status: opsTasks.status })
          .from(opsTasks)
          .where(eq(opsTasks.id, input.taskId));
        if (!before) throw new Error('task not found in tenant');

        const now = new Date();
        await tx
          .update(opsTasks)
          .set({ status: 'resolved', resolvedAt: now, resolvedBy: ctx.userId })
          .where(eq(opsTasks.id, input.taskId));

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
