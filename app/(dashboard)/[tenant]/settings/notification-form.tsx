'use client';

import { Form } from '@base-ui/react/form';
import { X } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import type { TenantSettings } from '@/db/schema';
import { updateNotificationSettings } from './actions';

// light client-side check only; the server-side Zod schema is authoritative
const EMAIL_RE = /^\S+@\S+\.\S+$/;

export function NotificationForm({
  tenantSlug,
  country,
  settings,
}: {
  tenantSlug: string;
  country: 'AT' | 'CZ';
  settings: TenantSettings;
}) {
  const t = useTranslations('settings');
  const tc = useTranslations('common');
  const kindKey = country === 'AT' ? ('atMissingRegister' as const) : ('czEscalation' as const);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // undefined means enabled — alerts default ON
  const [enabled, setEnabled] = useState(settings.notifications?.[kindKey] ?? true);
  const [recipients, setRecipients] = useState<string[]>(
    settings.notifications?.extraRecipients ?? [],
  );
  const [draft, setDraft] = useState('');
  const [draftInvalid, setDraftInvalid] = useState(false);

  function addRecipient() {
    const value = draft.trim().toLowerCase();
    if (!value) return;
    if (!EMAIL_RE.test(value)) {
      setDraftInvalid(true);
      return;
    }
    setDraftInvalid(false);
    setDraft('');
    if (!recipients.includes(value)) setRecipients([...recipients, value]);
  }

  async function onFormSubmit() {
    setPending(true);
    setSaved(false);
    setError(null);
    const result = await updateNotificationSettings(tenantSlug, {
      [kindKey]: enabled,
      extraRecipients: recipients,
    });
    setPending(false);
    if (result.ok) setSaved(true);
    else setError(result.error.message);
  }

  return (
    <Form onFormSubmit={onFormSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-2 text-sm font-medium text-neutral-800">
          {/* deliberately unnamed so Base UI form values skip it; state is controlled */}
          <Checkbox
            checked={enabled}
            onCheckedChange={(checked) => setEnabled(checked)}
            data-testid="notification-kind-toggle"
          />
          {t(country === 'AT' ? 'notificationAtMissingRegister' : 'notificationCzEscalation')}
        </label>
        <p className="text-xs text-neutral-500">{t('notificationKindHint')}</p>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-neutral-800">
          {t('notificationExtraRecipients')}
        </span>
        <p className="text-xs text-neutral-500">{t('notificationExtraRecipientsHint')}</p>
        {recipients.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {recipients.map((email) => (
              <span
                key={email}
                data-testid="notification-recipient-chip"
                className="inline-flex items-center gap-1.5 rounded-full bg-camp-50 px-3 py-1.5 text-xs font-medium text-camp-900"
              >
                {email}
                <button
                  type="button"
                  aria-label={t('notificationRecipientRemove', { email })}
                  onClick={() => setRecipients(recipients.filter((v) => v !== email))}
                  className="rounded-full text-camp-700 transition hover:text-camp-950"
                >
                  <X aria-hidden className="size-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2">
          {/* deliberately outside a <Field> and unnamed so Base UI form values skip it */}
          <Input
            type="email"
            value={draft}
            placeholder={t('notificationRecipientPlaceholder')}
            data-testid="notification-recipient-input"
            onChange={(e) => {
              setDraft(e.target.value);
              setDraftInvalid(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addRecipient();
              }
            }}
            className="max-w-64"
          />
          <Button
            type="button"
            variant="outline"
            data-testid="notification-recipient-add"
            onClick={addRecipient}
          >
            {t('notificationRecipientAdd')}
          </Button>
        </div>
        {draftInvalid && (
          <p role="alert" className="text-xs text-red-700">
            {t('notificationRecipientInvalid')}
          </p>
        )}
      </div>

      {saved && (
        <p
          data-testid="notification-settings-saved"
          className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          {t('saved')}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {tc('error')}: {error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="self-start">
        {t('save')}
      </Button>
    </Form>
  );
}
