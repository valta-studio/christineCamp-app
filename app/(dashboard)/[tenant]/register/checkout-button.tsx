'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { checkoutGuest } from './actions';

function todayInTz(timezone: string): string {
  // en-CA locale formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());
}

export function CheckoutButton({
  tenantSlug,
  guestId,
  timezone,
}: {
  tenantSlug: string;
  guestId: string;
  timezone: string;
}) {
  const t = useTranslations('register');
  const [pending, setPending] = useState(false);

  return (
    <button
      type="button"
      disabled={pending}
      data-testid="checkout-button"
      className="rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-neutral-100 disabled:opacity-50"
      onClick={async () => {
        setPending(true);
        await checkoutGuest(tenantSlug, {
          guestId,
          actualDepartureDate: todayInTz(timezone),
        });
        setPending(false);
      }}
    >
      {t('checkout')}
    </button>
  );
}
