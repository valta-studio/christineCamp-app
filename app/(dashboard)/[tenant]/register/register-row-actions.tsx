'use client';

import { Menu } from '@base-ui/react/menu';
import { LogOut, MoreVertical, Pencil, Printer } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { checkoutGuest } from './actions';
import { GuestEditDialog } from './guest-edit-dialog';

function todayInTz(timezone: string): string {
  // en-CA locale formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());
}

/**
 * Per-row actions for the guest register (domovní kniha), collapsed into a
 * three-dot menu: edit the entry, print the sheet, and check the guest out.
 * The edit dialog's open state lives here so a menu item can trigger it.
 */
export function RegisterRowActions({
  tenantSlug,
  guestId,
  guestName,
  timezone,
  country,
  purposeCodes,
  nationalities,
  checkedOut,
}: {
  tenantSlug: string;
  guestId: string;
  guestName: string;
  timezone: string;
  country: 'AT' | 'CZ';
  purposeCodes: Array<{ code: string; name: string }>;
  nationalities: Array<{ code: string; name: string }>;
  checkedOut: boolean;
}) {
  const t = useTranslations('register');
  const tCommon = useTranslations('common');
  const tPrint = useTranslations('print');
  const [editOpen, setEditOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <Menu.Root>
        <Menu.Trigger
          aria-label={t('actions')}
          data-testid="register-actions"
          disabled={pending}
          className="icon-button"
        >
          <MoreVertical aria-hidden className="size-4" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner side="bottom" align="end" sideOffset={6} className="z-50">
            <Menu.Popup className="menu-popup">
              <Menu.Item
                data-testid="edit-guest"
                onClick={() => setEditOpen(true)}
                className="menu-item"
              >
                <Pencil aria-hidden className="size-4 shrink-0" />
                {tCommon('edit')}
              </Menu.Item>

              <Menu.LinkItem
                render={<Link href={`/print/${tenantSlug}/guest/${guestId}`} />}
                className="menu-item"
              >
                <Printer aria-hidden className="size-4 shrink-0" />
                {tPrint('print')}
              </Menu.LinkItem>

              {!checkedOut && (
                <>
                  <Menu.Separator className="menu-separator" />
                  <Menu.Item
                    data-testid="checkout-button"
                    onClick={() =>
                      startTransition(async () => {
                        await checkoutGuest(tenantSlug, {
                          guestId,
                          actualDepartureDate: todayInTz(timezone),
                        });
                      })
                    }
                    className="menu-item"
                  >
                    <LogOut aria-hidden className="size-4 shrink-0" />
                    {t('checkout')}
                  </Menu.Item>
                </>
              )}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>

      <GuestEditDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        tenantSlug={tenantSlug}
        guestId={guestId}
        guestName={guestName}
        country={country}
        timezone={timezone}
        purposeCodes={purposeCodes}
        nationalities={nationalities}
      />
    </>
  );
}
