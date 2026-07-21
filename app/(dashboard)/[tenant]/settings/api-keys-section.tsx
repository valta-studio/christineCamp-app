'use client';

import { Form } from '@base-ui/react/form';
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { createApiKey, revokeApiKey } from './actions';

export type ApiKeyRow = {
  id: string;
  name: string;
  keyPrefix: string;
  createdAt: Date;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
};

export function ApiKeysSection({ tenantSlug, keys }: { tenantSlug: string; keys: ApiKeyRow[] }) {
  const t = useTranslations('settings');
  const tc = useTranslations('common');
  const format = useFormatter();
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);

  async function onFormSubmit(values: Record<string, unknown>) {
    setPending(true);
    setError(null);
    setCreatedToken(null);
    setCopied(false);
    const result = await createApiKey(tenantSlug, { name: String(values.apiKeyName ?? '') });
    setPending(false);
    if (result.ok) setCreatedToken(result.value.token);
    else setError(result.error.message);
  }

  async function onRevoke(id: string) {
    if (confirmRevokeId !== id) {
      setConfirmRevokeId(id);
      return;
    }
    setConfirmRevokeId(null);
    setError(null);
    const result = await revokeApiKey(tenantSlug, { apiKeyId: id });
    if (!result.ok) setError(result.error.message);
  }

  const instant = (d: Date) => format.dateTime(d, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <div className="flex flex-col gap-4">
      <Form onFormSubmit={onFormSubmit} className="flex flex-wrap items-end gap-3">
        <Field name="apiKeyName" className="min-w-56 flex-1">
          <FieldLabel>{t('apiKeyName')}</FieldLabel>
          <Input required data-testid="api-key-name" />
        </Field>
        <Button type="submit" disabled={pending} data-testid="api-key-create">
          {t('apiKeyCreate')}
        </Button>
      </Form>

      {createdToken && (
        <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm">
          <p className="mb-2 font-medium text-emerald-800">{t('apiKeyCreatedOnce')}</p>
          <div className="flex items-center gap-2">
            <code data-testid="api-key-token" className="min-w-0 break-all text-xs text-emerald-900">
              {createdToken}
            </code>
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                await navigator.clipboard.writeText(createdToken);
                setCopied(true);
              }}
            >
              {copied ? <Check aria-hidden className="size-3.5" /> : <Copy aria-hidden className="size-3.5" />}
              {copied ? t('apiKeyCopied') : t('apiKeyCopy')}
            </Button>
          </div>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {tc('error')}: {error}
        </p>
      )}

      {keys.length === 0 ? (
        <p className="text-sm text-neutral-500">{t('apiKeysEmpty')}</p>
      ) : (
        <ul className="divide-y divide-neutral-100 overflow-hidden rounded-xl border border-neutral-100 text-sm">
          {keys.map((key) => (
            <li
              key={key.id}
              className="flex flex-wrap items-center justify-between gap-3 bg-neutral-50/60 px-4 py-3"
            >
              <div className="min-w-0">
                <p className="font-medium text-neutral-800">{key.name}</p>
                <p className="text-xs text-neutral-500">
                  <code>crk_…{key.keyPrefix}</code>
                  {' · '}
                  {t('apiKeyCreatedAt', { date: instant(key.createdAt) })}
                  {' · '}
                  {key.lastUsedAt
                    ? t('apiKeyLastUsed', { date: instant(key.lastUsedAt) })
                    : t('apiKeyNeverUsed')}
                </p>
              </div>
              {key.revokedAt ? (
                <span className="status-pill bg-neutral-200 text-neutral-600">
                  {t('apiKeyRevoked')}
                </span>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  data-testid={`api-key-revoke-${key.keyPrefix}`}
                  onClick={() => onRevoke(key.id)}
                >
                  {confirmRevokeId === key.id ? t('apiKeyRevokeConfirm') : t('apiKeyRevoke')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
