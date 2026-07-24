'use server';

import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { taxRates } from '@/db/schema';
import { mutate } from '@/lib/mutate';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const CreateTaxRateSchema = z
  .object({
    validFrom: z.string().regex(ISO_DATE),
    validTo: z.string().regex(ISO_DATE).nullable(),
    amountCents: z.number().int().min(0).max(1_000_000),
    exemptUnderAge: z.number().int().min(0).max(130).nullable(),
    label: z.string().trim().max(200).nullable(),
  })
  .refine((r) => r.validTo === null || r.validTo >= r.validFrom, {
    message: 'validTo must not be before validFrom',
    path: ['validTo'],
  });

export async function createTaxRate(tenantSlug: string, rawInput: unknown) {
  const result = await mutate(
    tenantSlug,
    {
      minRole: 'manager',
      schema: CreateTaxRateSchema,
      action: 'tax_rate.create',
      entity: 'tax_rate',
      work: async (tx, input, ctx) => {
        const [row] = await tx
          .insert(taxRates)
          .values({
            tenantId: ctx.tenantId,
            validFrom: input.validFrom,
            validTo: input.validTo,
            amountCents: input.amountCents,
            currency: ctx.country === 'AT' ? 'EUR' : 'CZK',
            exemptUnderAge: input.exemptUnderAge,
            label: input.label,
          })
          .returning({ id: taxRates.id });
        if (!row) throw new Error('tax rate insert returned no row');
        return {
          result: row.id,
          entityId: row.id,
          after: input as Record<string, unknown>,
        };
      },
    },
    rawInput,
  );

  if (result.ok) revalidatePath(`/${tenantSlug}/tax`);
  return result;
}

const DeleteTaxRateSchema = z.object({ rateId: z.string().uuid() });

export async function deleteTaxRate(tenantSlug: string, rawInput: unknown) {
  const result = await mutate(
    tenantSlug,
    {
      minRole: 'manager',
      schema: DeleteTaxRateSchema,
      action: 'tax_rate.delete',
      entity: 'tax_rate',
      work: async (tx, input) => {
        const [before] = await tx
          .select()
          .from(taxRates)
          .where(eq(taxRates.id, input.rateId));
        if (!before) throw new Error('tax rate not found in tenant');
        await tx.delete(taxRates).where(eq(taxRates.id, input.rateId));
        return {
          result: input.rateId,
          entityId: input.rateId,
          before: before as unknown as Record<string, unknown>,
        };
      },
    },
    rawInput,
  );

  if (result.ok) revalidatePath(`/${tenantSlug}/tax`);
  return result;
}
