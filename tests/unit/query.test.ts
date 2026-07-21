import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { TenantContext } from '@/lib/auth/context';
import { queryWithContext } from '@/lib/query';

vi.mock('@/db/with-tenant', () => ({
  withTenant: vi.fn(async (_tenantId: string, fn: (tx: unknown) => Promise<unknown>) =>
    fn({ mockTx: true }),
  ),
}));

vi.mock('@/lib/auth/context', () => ({
  getTenantContext: vi.fn(async () => null),
}));

const ctx: TenantContext = {
  userId: 'user-1',
  userEmail: 'user@example.com',
  tenantId: 'tenant-1',
  tenantSlug: 'camp',
  tenantName: 'Camp',
  role: 'reception',
  country: 'AT',
  timezone: 'Europe/Vienna',
  settings: {} as TenantContext['settings'],
};

const spec = {
  minRole: 'reception' as const,
  schema: z.object({ id: z.string().uuid() }),
  work: vi.fn(async (_tx: unknown, input: { id: string }) => ({ found: input.id })),
};

describe('queryWithContext', () => {
  it('returns a validation error for bad input without running work', async () => {
    const result = await queryWithContext(ctx, spec, { id: 'not-a-uuid' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('validation');
    expect(spec.work).not.toHaveBeenCalled();
  });

  it('returns forbidden when the role is below minRole', async () => {
    const result = await queryWithContext(
      { ...ctx, role: 'readonly' },
      { ...spec, minRole: 'reception' },
      { id: '7d4f2a52-1c1e-4f7a-9a55-2a2c8f1d9e10' },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('forbidden');
    expect(spec.work).not.toHaveBeenCalled();
  });

  it('runs work inside withTenant and returns ok', async () => {
    const { withTenant } = await import('@/db/with-tenant');
    const id = '7d4f2a52-1c1e-4f7a-9a55-2a2c8f1d9e10';
    const result = await queryWithContext(ctx, spec, { id });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toEqual({ found: id });
    expect(withTenant).toHaveBeenCalledWith('tenant-1', expect.any(Function));
    expect(spec.work).toHaveBeenCalledWith({ mockTx: true }, { id }, ctx);
  });
});
