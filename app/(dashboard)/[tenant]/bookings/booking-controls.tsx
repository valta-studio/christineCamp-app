'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { createBooking, generateCheckinLink, revokeCheckinLink } from './actions';

export function NewBookingForm({ tenantSlug }: { tenantSlug: string }) {
  const t = useTranslations('bookings');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="flex flex-wrap items-end gap-2 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        startTransition(async () => {
          const result = await createBooking(tenantSlug, {
            label: String(data.get('label') ?? ''),
            arrivalDate: String(data.get('arrivalDate') ?? ''),
            departureDate: String(data.get('departureDate') ?? '').trim() || null,
          });
          if (!result.ok) {
            setError(result.error.message);
          } else {
            setError(null);
            form.reset();
          }
        });
      }}
    >
      <label className="flex flex-col gap-1">
        {t('label')}
        <input name="label" required data-testid="booking-label" className="rounded border border-neutral-300 px-2 py-1.5" />
      </label>
      <label className="flex flex-col gap-1">
        {t('arrival')}
        <input name="arrivalDate" type="date" required data-testid="booking-arrival" className="rounded border border-neutral-300 px-2 py-1.5" />
      </label>
      <label className="flex flex-col gap-1">
        {t('departure')}
        <input name="departureDate" type="date" data-testid="booking-departure" className="rounded border border-neutral-300 px-2 py-1.5" />
      </label>
      <button
        type="submit"
        disabled={pending}
        data-testid="create-booking"
        className="rounded bg-neutral-900 px-3 py-1.5 font-medium text-white disabled:opacity-50"
      >
        {t('create')}
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </form>
  );
}

export function CheckinLinkControls({
  tenantSlug,
  bookingId,
  hasLink,
}: {
  tenantSlug: string;
  bookingId: string;
  hasLink: boolean;
}) {
  const t = useTranslations('bookings');
  const [pending, startTransition] = useTransition();
  const [link, setLink] = useState<string | null>(null);

  return (
    <span className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        data-testid="generate-link"
        onClick={() =>
          startTransition(async () => {
            const result = await generateCheckinLink(tenantSlug, { bookingId });
            if (result.ok) setLink(`${window.location.origin}${result.value}`);
          })
        }
        className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-100 disabled:opacity-50"
      >
        {hasLink || link ? t('rotateLink') : t('generateLink')}
      </button>
      {(hasLink || link) && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await revokeCheckinLink(tenantSlug, { bookingId });
              setLink(null);
            })
          }
          className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-100 disabled:opacity-50"
        >
          {t('revokeLink')}
        </button>
      )}
      {link && (
        <span className="flex items-center gap-1">
          <code data-testid="checkin-link" className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs">
            {link}
          </code>
          <button
            type="button"
            onClick={() => void navigator.clipboard.writeText(link)}
            className="rounded border border-neutral-300 px-1.5 py-0.5 text-xs hover:bg-neutral-100"
          >
            {t('copy')}
          </button>
        </span>
      )}
    </span>
  );
}
