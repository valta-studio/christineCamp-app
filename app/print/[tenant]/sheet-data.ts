import { getSignatureBytes } from '@/lib/storage/s3';

/**
 * Inlines the AT signature PNG as a data URL so the printed sheet never
 * depends on presigned-URL expiry. A lost object must not make the statutory
 * sheet unprintable — the signature line just stays blank.
 */
export async function loadSignatureDataUrl(key: string | null): Promise<string | null> {
  if (!key) return null;
  try {
    const bytes = await getSignatureBytes(key);
    return `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`;
  } catch {
    return null;
  }
}

/** Wall-clock print timestamp in the tenant's timezone (formatting only, no date math). */
export function formatPrintedAt(timezone: string, now: Date): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: timezone,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(now);
}
