import { and, eq, isNull, sql } from 'drizzle-orm';
import { apiKeys } from '@/db/schema';
import { withTenant } from '@/db/with-tenant';
import { parseApiKeyToken } from './api-key-token';
import type { ApiActor } from './mutate';
import type { DomainError, Result } from './result';
import { err, ok } from './result';

const UNAUTHORIZED: DomainError = { code: 'unauthorized', message: 'Invalid API key' };

/**
 * Authenticates a public API request via `Authorization: Bearer crk_...`.
 * The tenant id embedded in the token selects the RLS context, so the hash
 * lookup itself is tenant-isolated: a key presented with a foreign tenant id
 * matches zero rows and fails closed. The lookup doubles as the last_used_at
 * bump — one atomic statement, no second round-trip.
 */
export async function authenticateApiKey(request: Request): Promise<Result<ApiActor, DomainError>> {
  const header = request.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) return err(UNAUTHORIZED);
  const parsed = parseApiKeyToken(header.slice('Bearer '.length).trim());
  if (!parsed) return err(UNAUTHORIZED);

  const rows = await withTenant(parsed.tenantId, (tx) =>
    tx
      .update(apiKeys)
      .set({ lastUsedAt: sql`now()` })
      .where(and(eq(apiKeys.secretHash, parsed.secretHash), isNull(apiKeys.revokedAt)))
      .returning({ id: apiKeys.id }),
  );
  const key = rows[0];
  if (!key) return err(UNAUTHORIZED);
  return ok({ tenantId: parsed.tenantId, apiKeyId: key.id });
}
