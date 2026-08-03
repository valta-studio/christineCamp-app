'use client';

import { Menu } from '@base-ui/react/menu';
import { Ban, Copy, MoreVertical, Pencil, Plus, RotateCw, Send, Trash2, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, type SelectOption } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { TimePicker } from '@/components/ui/time-picker';
import { accommodationTypeLabel, mergeAccommodationOptions } from '@/lib/accommodation-types';
import {
  cancelBooking,
  createBooking,
  generateCheckinLink,
  getBookingDetails,
  revokeCheckinLink,
  sendCheckinLink,
  updateBooking,
} from './actions';

/**
 * Multi-select checkbox group for the tenant's configured accommodation
 * types. Base UI checkboxes don't land in FormData, so selection lives in
 * caller state. Hidden entirely when the tenant configured no types.
 */
function AccommodationTypeCheckboxes({
  options,
  selected,
  onChange,
  testIdPrefix,
}: {
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  testIdPrefix: string;
}) {
  const t = useTranslations('bookings');
  const tTypes = useTranslations('settings.accommodationSuggestions');
  if (options.length === 0) return null;
  return (
    <fieldset className="sm:col-span-2">
      <legend className="text-sm font-medium text-neutral-800">{t('accommodationTypes')}</legend>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
        {options.map((type) => (
          <label key={type} className="flex items-center gap-2 text-sm text-neutral-700">
            <Checkbox
              // test id keeps the stored value; only the label is localized
              data-testid={`${testIdPrefix}-${type}`}
              checked={selected.includes(type)}
              onCheckedChange={(checked) =>
                onChange(checked ? [...selected, type] : selected.filter((v) => v !== type))
              }
            />
            {accommodationTypeLabel(type, tTypes)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function NewBookingDialog({
  tenantSlug,
  accommodationTypes,
  nationalities,
  open: openProp,
  onOpenChange,
  defaultArrivalDate,
  showTrigger = true,
}: {
  tenantSlug: string;
  accommodationTypes: string[];
  nationalities: SelectOption[];
  /** Controlled open state — pass with onOpenChange (e.g. calendar day click).
      Callers re-key the component per defaultArrivalDate, so the date state
      never needs syncing. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  defaultArrivalDate?: string;
  showTrigger?: boolean;
}) {
  const t = useTranslations('bookings');
  const tCommon = useTranslations('common');
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [arrivalDate, setArrivalDate] = useState(defaultArrivalDate ?? '');
  const [departureDate, setDepartureDate] = useState('');
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);

  function setOpenState(next: boolean) {
    if (openProp === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  }

  function close() {
    setOpenState(false);
    setError(null);
    setArrivalDate(defaultArrivalDate ?? '');
    setDepartureDate('');
    setSelectedTypes([]);
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => (next ? setOpenState(true) : close())}>
      {showTrigger && (
        <Dialog.Trigger
          data-testid="new-booking"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-camp-800 bg-camp-800 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-camp-950/10 transition hover:border-camp-700 hover:bg-camp-700 active:translate-y-px"
        >
          <Plus aria-hidden className="size-4" />
          {t('newBooking')}
        </Dialog.Trigger>
      )}

      <DialogContent size="md" data-testid="new-booking-modal">
        <DialogHeader title={t('newBooking')} description={t('newBookingDescription')} />

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                startTransition(async () => {
                  const result = await createBooking(tenantSlug, {
                    label: String(data.get('label') ?? '').trim() || null,
                    arrivalDate: String(data.get('arrivalDate') ?? ''),
                    departureDate: String(data.get('departureDate') ?? '').trim() || null,
                    adults: String(data.get('adults') ?? '').trim()
                      ? Number(data.get('adults'))
                      : null,
                    children: String(data.get('children') ?? '').trim()
                      ? Number(data.get('children'))
                      : null,
                    pets: String(data.get('pets') ?? '').trim() ? Number(data.get('pets')) : null,
                    arrivalTime: String(data.get('arrivalTime') ?? '').trim() || null,
                    guestName: String(data.get('guestName') ?? '').trim() || null,
                    guestPhone: String(data.get('guestPhone') ?? '').trim() || null,
                    guestEmail: String(data.get('guestEmail') ?? '').trim() || null,
                    guestNationality: String(data.get('guestNationality') ?? '').trim() || null,
                    note: String(data.get('note') ?? '').trim() || null,
                    accommodationTypes: selectedTypes,
                  });
                  if (!result.ok) {
                    setError(result.error.message);
                  } else {
                    close();
                  }
                });
              }}
            >
          <DialogBody className="flex-1">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field name="label" className="sm:col-span-2">
                  <FieldLabel>{t('label')}</FieldLabel>
                  <Input data-testid="booking-label" />
                  <FieldDescription>{t('autoNumberHint')}</FieldDescription>
                </Field>
                <Field name="guestName">
                  <FieldLabel>{t('guestName')}</FieldLabel>
                  <Input autoComplete="off" data-testid="booking-guest-name" />
                </Field>
                <Field name="guestPhone">
                  <FieldLabel>{t('guestPhone')}</FieldLabel>
                  <Input type="tel" autoComplete="off" data-testid="booking-guest-phone" />
                </Field>
                <Field name="guestEmail">
                  <FieldLabel>{t('guestEmail')}</FieldLabel>
                  <Input type="email" autoComplete="off" />
                </Field>
                <Field name="guestNationality">
                  <FieldLabel>{t('guestNationality')}</FieldLabel>
                  <Select
                    name="guestNationality"
                    items={nationalities}
                    placeholder={tCommon('select')}
                    data-testid="booking-nationality"
                  />
                  <FieldDescription>{t('guestNationalityHint')}</FieldDescription>
                </Field>
                <Field name="arrivalDate">
                  <FieldLabel>{t('arrival')}</FieldLabel>
                  <DatePicker
                    name="arrivalDate"
                    required
                    data-testid="booking-arrival"
                    value={arrivalDate}
                    onValueChange={setArrivalDate}
                  />
                </Field>
                <Field name="departureDate">
                  <FieldLabel>{t('departure')}</FieldLabel>
                  <DatePicker
                    name="departureDate"
                    data-testid="booking-departure"
                    value={departureDate}
                    onValueChange={setDepartureDate}
                    min={arrivalDate || undefined}
                  />
                </Field>
                <div className="grid grid-cols-3 gap-4 sm:col-span-2">
                  <Field name="adults">
                    <FieldLabel>{t('adults')}</FieldLabel>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={999}
                      autoComplete="off"
                      data-testid="booking-adults"
                    />
                  </Field>
                  <Field name="children">
                    <FieldLabel>{t('children')}</FieldLabel>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={999}
                      autoComplete="off"
                      data-testid="booking-children"
                    />
                  </Field>
                  <Field name="pets">
                    <FieldLabel>{t('pets')}</FieldLabel>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={99}
                      autoComplete="off"
                      data-testid="booking-pets"
                    />
                  </Field>
                  <p className="col-span-3 text-xs text-neutral-500">{t('partyHint')}</p>
                </div>
                <Field name="arrivalTime">
                  <FieldLabel>{t('arrivalTime')}</FieldLabel>
                  <TimePicker name="arrivalTime" data-testid="booking-arrival-time" />
                  <FieldDescription>{t('arrivalTimeHint')}</FieldDescription>
                </Field>
                <AccommodationTypeCheckboxes
                  options={accommodationTypes}
                  selected={selectedTypes}
                  onChange={setSelectedTypes}
                  testIdPrefix="booking-accommodation"
                />
                <Field name="note" className="sm:col-span-2">
                  <FieldLabel>{t('note')}</FieldLabel>
                  <Textarea rows={3} data-testid="booking-note" />
                  <FieldDescription>{t('noteHint')}</FieldDescription>
                </Field>
              </div>

              {error && (
                <p role="alert" className="mt-4 text-sm text-red-700">
                  {error}
                </p>
              )}
          </DialogBody>

          <DialogFooter>
            <Button variant="outline" type="button" onClick={close}>
              {tCommon('cancel')}
            </Button>
            <Button type="submit" disabled={pending} data-testid="create-booking">
              {t('create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog.Root>
  );
}

type BookingEditFields = {
  label: string;
  arrivalDate: string;
  departureDate: string;
  adults: string;
  children: string;
  pets: string;
  arrivalTime: string;
  guestName: string;
  guestPhone: string;
  guestEmail: string;
  guestNationality: string;
  note: string;
  accommodationTypes: string[];
};

/**
 * Controlled edit dialog opened from the row actions menu. Prefill is
 * fetch-on-open via getBookingDetails, so the table DTO stays slim.
 */
function EditBookingDialog({
  tenantSlug,
  bookingId,
  accommodationTypes,
  nationalities,
  open,
  onOpenChange,
}: {
  tenantSlug: string;
  bookingId: string;
  accommodationTypes: string[];
  nationalities: SelectOption[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('bookings');
  const tCommon = useTranslations('common');
  const [pending, startTransition] = useTransition();
  const [fields, setFields] = useState<BookingEditFields | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setFields(null);
    setError(null);
    void getBookingDetails(tenantSlug, { bookingId }).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      setFields({
        label: result.value.label,
        arrivalDate: result.value.arrivalDate,
        departureDate: result.value.departureDate ?? '',
        adults: result.value.adults?.toString() ?? '',
        children: result.value.children?.toString() ?? '',
        pets: result.value.pets?.toString() ?? '',
        // the TimePicker value is HH:MM; the DB returns HH:MM:SS
        arrivalTime: result.value.arrivalTime?.slice(0, 5) ?? '',
        guestName: result.value.guestName ?? '',
        guestPhone: result.value.guestPhone ?? '',
        guestEmail: result.value.guestEmail ?? '',
        guestNationality: result.value.guestNationality ?? '',
        note: result.value.note ?? '',
        accommodationTypes: result.value.accommodationTypes,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [open, tenantSlug, bookingId]);

  function set<K extends keyof BookingEditFields>(key: K, value: string) {
    setFields((f) => (f ? { ...f, [key]: value } : f));
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md" data-testid="edit-booking-modal">
        <DialogHeader title={t('edit')} />
        {fields === null && error === null ? (
          <>
            <DialogBody>
              <p className="py-8 text-center text-sm text-neutral-500">{tCommon('loading')}</p>
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>
                {tCommon('cancel')}
              </Button>
            </DialogFooter>
          </>
        ) : fields === null ? (
          <>
            <DialogBody>
              <p role="alert" className="py-8 text-center text-sm text-red-700">
                {tCommon('error')}: {error}
              </p>
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>
                {tCommon('cancel')}
              </Button>
            </DialogFooter>
          </>
        ) : (
            <form
              className="flex min-h-0 flex-1 flex-col"
              onSubmit={(e) => {
                e.preventDefault();
                startTransition(async () => {
                  const result = await updateBooking(tenantSlug, {
                    bookingId,
                    label: fields.label.trim() || null,
                    arrivalDate: fields.arrivalDate,
                    departureDate: fields.departureDate || null,
                    adults: fields.adults.trim() ? Number(fields.adults) : null,
                    children: fields.children.trim() ? Number(fields.children) : null,
                    pets: fields.pets.trim() ? Number(fields.pets) : null,
                    arrivalTime: fields.arrivalTime.trim() || null,
                    guestName: fields.guestName.trim() || null,
                    guestPhone: fields.guestPhone.trim() || null,
                    guestEmail: fields.guestEmail.trim() || null,
                    guestNationality: fields.guestNationality || null,
                    note: fields.note.trim() || null,
                    accommodationTypes: fields.accommodationTypes,
                  });
                  if (!result.ok) setError(result.error.message);
                  else onOpenChange(false);
                });
              }}
            >
              <DialogBody className="flex-1">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field name="label" className="sm:col-span-2">
                  <FieldLabel>{t('label')}</FieldLabel>
                  <Input
                    data-testid="edit-booking-label"
                    value={fields.label}
                    onChange={(e) => set('label', e.target.value)}
                  />
                  <FieldDescription>{t('autoNumberHint')}</FieldDescription>
                </Field>
                <Field name="guestName">
                  <FieldLabel>{t('guestName')}</FieldLabel>
                  <Input
                    autoComplete="off"
                    value={fields.guestName}
                    onChange={(e) => set('guestName', e.target.value)}
                  />
                </Field>
                <Field name="guestPhone">
                  <FieldLabel>{t('guestPhone')}</FieldLabel>
                  <Input
                    type="tel"
                    autoComplete="off"
                    value={fields.guestPhone}
                    onChange={(e) => set('guestPhone', e.target.value)}
                  />
                </Field>
                <Field name="guestEmail">
                  <FieldLabel>{t('guestEmail')}</FieldLabel>
                  <Input
                    type="email"
                    autoComplete="off"
                    value={fields.guestEmail}
                    onChange={(e) => set('guestEmail', e.target.value)}
                  />
                </Field>
                <Field name="guestNationality">
                  <FieldLabel>{t('guestNationality')}</FieldLabel>
                  <Select
                    items={nationalities}
                    placeholder={tCommon('select')}
                    data-testid="edit-booking-nationality"
                    value={fields.guestNationality || null}
                    onValueChange={(v) => set('guestNationality', v ?? '')}
                  />
                  <FieldDescription>{t('guestNationalityHint')}</FieldDescription>
                </Field>
                <Field name="arrivalDate">
                  <FieldLabel>{t('arrival')}</FieldLabel>
                  <DatePicker
                    required
                    data-testid="edit-booking-arrival"
                    value={fields.arrivalDate}
                    onValueChange={(value) => set('arrivalDate', value)}
                  />
                </Field>
                <Field name="departureDate">
                  <FieldLabel>{t('departure')}</FieldLabel>
                  <DatePicker
                    data-testid="edit-booking-departure"
                    value={fields.departureDate}
                    onValueChange={(value) => set('departureDate', value)}
                    min={fields.arrivalDate || undefined}
                  />
                </Field>
                <div className="grid grid-cols-3 gap-4 sm:col-span-2">
                  <Field name="adults">
                    <FieldLabel>{t('adults')}</FieldLabel>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={999}
                      autoComplete="off"
                      data-testid="edit-booking-adults"
                      value={fields.adults}
                      onChange={(e) => set('adults', e.target.value)}
                    />
                  </Field>
                  <Field name="children">
                    <FieldLabel>{t('children')}</FieldLabel>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={999}
                      autoComplete="off"
                      data-testid="edit-booking-children"
                      value={fields.children}
                      onChange={(e) => set('children', e.target.value)}
                    />
                  </Field>
                  <Field name="pets">
                    <FieldLabel>{t('pets')}</FieldLabel>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={99}
                      autoComplete="off"
                      data-testid="edit-booking-pets"
                      value={fields.pets}
                      onChange={(e) => set('pets', e.target.value)}
                    />
                  </Field>
                </div>
                <Field name="arrivalTime">
                  <FieldLabel>{t('arrivalTime')}</FieldLabel>
                  <TimePicker
                    data-testid="edit-booking-arrival-time"
                    value={fields.arrivalTime}
                    onValueChange={(value) => set('arrivalTime', value)}
                  />
                </Field>
                <AccommodationTypeCheckboxes
                  // union keeps a since-removed type visible and uncheckable
                  options={mergeAccommodationOptions(
                    accommodationTypes,
                    fields.accommodationTypes,
                  )}
                  selected={fields.accommodationTypes}
                  onChange={(next) => setFields((f) => (f ? { ...f, accommodationTypes: next } : f))}
                  testIdPrefix="edit-booking-accommodation"
                />
                <Field name="note" className="sm:col-span-2">
                  <FieldLabel>{t('note')}</FieldLabel>
                  <Textarea
                    rows={3}
                    data-testid="edit-booking-note"
                    value={fields.note}
                    onChange={(e) => set('note', e.target.value)}
                  />
                  <FieldDescription>{t('noteHint')}</FieldDescription>
                </Field>
              </div>

              {error && (
                <p role="alert" className="mt-4 text-sm text-red-700">
                  {error}
                </p>
              )}
              </DialogBody>

              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>
                  {tCommon('cancel')}
                </Button>
                <Button type="submit" disabled={pending} data-testid="save-booking">
                  {tCommon('save')}
                </Button>
              </DialogFooter>
            </form>
          )}
      </DialogContent>
    </Dialog.Root>
  );
}

type ActionStatus = { tone: 'ok' | 'error'; message: string } | null;

// The plaintext link is shown exactly once after generate/rotate, but the
// action's revalidatePath remounts the table row (and this hook with it) —
// module-level storage keeps the chip visible until it is revoked or replaced.
const generatedLinks = new Map<string, string>();

/**
 * Link + lifecycle actions shared by the row menu and the details-modal
 * action bar. The plaintext link is returned once on generate/rotate and
 * never re-fetchable, so it lives in session state to allow copying
 * without another rotation.
 */
function useBookingActions(tenantSlug: string, bookingId: string, onChanged?: () => void) {
  const t = useTranslations('bookings');
  const [pending, startTransition] = useTransition();
  const [link, setLinkState] = useState<string | null>(
    () => generatedLinks.get(bookingId) ?? null,
  );
  const [status, setStatus] = useState<ActionStatus>(null);

  function setLink(url: string | null) {
    if (url === null) generatedLinks.delete(bookingId);
    else generatedLinks.set(bookingId, url);
    setLinkState(url);
  }

  async function copyLink(url: string) {
    // Best effort — the link is also shown as a selectable chip as a fallback.
    try {
      await navigator.clipboard.writeText(url);
      setStatus({ tone: 'ok', message: t('linkCopied') });
    } catch {
      setStatus(null);
    }
  }

  function generate() {
    startTransition(async () => {
      setStatus(null);
      const result = await generateCheckinLink(tenantSlug, { bookingId });
      if (result.ok) {
        const url = `${window.location.origin}${result.value}`;
        setLink(url);
        await copyLink(url);
        onChanged?.();
      } else {
        setStatus({ tone: 'error', message: result.error.message });
      }
    });
  }

  function send() {
    startTransition(async () => {
      setStatus(null);
      const result = await sendCheckinLink(tenantSlug, { bookingId });
      if (result.ok) {
        setLink(null);
        onChanged?.();
      } else {
        setStatus({
          tone: 'error',
          message: result.error.code === 'mail-failed' ? t('sendFailed') : result.error.message,
        });
      }
    });
  }

  function revoke() {
    startTransition(async () => {
      setStatus(null);
      const result = await revokeCheckinLink(tenantSlug, { bookingId });
      if (result.ok) {
        setLink(null);
        onChanged?.();
      } else {
        setStatus({ tone: 'error', message: result.error.message });
      }
    });
  }

  function cancel() {
    startTransition(async () => {
      setStatus(null);
      const result = await cancelBooking(tenantSlug, { bookingId });
      if (result.ok) onChanged?.();
      else setStatus({ tone: 'error', message: result.error.message });
    });
  }

  return { pending, link, status, copyLink, generate, send, revoke, cancel };
}

function ActionFeedback({ status, link }: { status: ActionStatus; link: string | null }) {
  return (
    <>
      {status && (
        <span
          className={
            status.tone === 'ok'
              ? 'max-w-52 truncate text-[0.68rem] font-medium text-camp-700'
              : 'max-w-52 truncate text-[0.68rem] font-medium text-red-700'
          }
          title={status.message}
        >
          {status.message}
        </span>
      )}
      {link && (
        <code
          data-testid="checkin-link"
          title={link}
          className="max-w-52 truncate rounded-lg bg-neutral-100 px-2 py-1 text-[0.68rem] text-neutral-600"
        >
          {link}
        </code>
      )}
    </>
  );
}

export function BookingActionsMenu({
  tenantSlug,
  bookingId,
  accommodationTypes,
  nationalities,
  hasLink,
  hasEmail,
  cancelled,
}: {
  tenantSlug: string;
  bookingId: string;
  accommodationTypes: string[];
  nationalities: SelectOption[];
  hasLink: boolean;
  hasEmail: boolean;
  cancelled: boolean;
}) {
  const t = useTranslations('bookings');
  const [editOpen, setEditOpen] = useState(false);
  const { pending, link, status, copyLink, generate, send, revoke, cancel } = useBookingActions(
    tenantSlug,
    bookingId,
  );

  const linkActive = hasLink || link !== null;

  if (cancelled) {
    return <span className="text-xs font-medium text-neutral-400">—</span>;
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Menu.Root>
        <Menu.Trigger
          aria-label={t('actions')}
          data-testid="booking-actions"
          disabled={pending}
          className="icon-button"
        >
          <MoreVertical aria-hidden className="size-4" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner side="bottom" align="end" sideOffset={6} className="z-50">
            <Menu.Popup className="menu-popup">
              <Menu.Item
                data-testid="checkin-from-booking"
                render={<Link href={`/${tenantSlug}/checkin?booking=${bookingId}`} />}
                className="menu-item"
              >
                <UserCheck aria-hidden className="size-4 shrink-0" />
                {t('checkIn')}
              </Menu.Item>

              <Menu.Item
                data-testid="edit-booking"
                onClick={() => setEditOpen(true)}
                className="menu-item"
              >
                <Pencil aria-hidden className="size-4 shrink-0" />
                {t('edit')}
              </Menu.Item>

              <Menu.Item data-testid="generate-link" onClick={generate} className="menu-item">
                <RotateCw aria-hidden className="size-4 shrink-0" />
                {linkActive ? t('rotateLink') : t('generateLink')}
              </Menu.Item>

              {link && (
                <Menu.Item onClick={() => void copyLink(link)} className="menu-item">
                  <Copy aria-hidden className="size-4 shrink-0" />
                  {t('copyLink')}
                </Menu.Item>
              )}

              {hasEmail && (
                <Menu.Item data-testid="send-checkin-link" onClick={send} className="menu-item">
                  <Send aria-hidden className="size-4 shrink-0" />
                  {t('send')}
                </Menu.Item>
              )}

              {linkActive && (
                <Menu.Item onClick={revoke} className="menu-item">
                  <Ban aria-hidden className="size-4 shrink-0" />
                  {t('revokeLink')}
                </Menu.Item>
              )}

              <Menu.Separator className="menu-separator" />

              <Menu.Item
                data-testid="cancel-booking"
                onClick={cancel}
                className="menu-item menu-item-danger"
              >
                <Trash2 aria-hidden className="size-4 shrink-0" />
                {t('cancel')}
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>

      <EditBookingDialog
        tenantSlug={tenantSlug}
        bookingId={bookingId}
        accommodationTypes={accommodationTypes}
        nationalities={nationalities}
        open={editOpen}
        onOpenChange={setEditOpen}
      />

      <ActionFeedback status={status} link={link} />
    </div>
  );
}

/**
 * Same actions as the row menu, rendered as a visible button bar for the
 * booking details modal. onChanged lets the modal refetch its details
 * after a successful mutation.
 */
export function BookingActionBar({
  tenantSlug,
  bookingId,
  accommodationTypes,
  nationalities,
  hasLink,
  hasEmail,
  cancelled,
  onChanged,
}: {
  tenantSlug: string;
  bookingId: string;
  accommodationTypes: string[];
  nationalities: SelectOption[];
  hasLink: boolean;
  hasEmail: boolean;
  cancelled: boolean;
  onChanged?: () => void;
}) {
  const t = useTranslations('bookings');
  const [editOpen, setEditOpen] = useState(false);
  const { pending, link, status, copyLink, generate, send, revoke, cancel } = useBookingActions(
    tenantSlug,
    bookingId,
    onChanged,
  );

  const linkActive = hasLink || link !== null;

  if (cancelled) return null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          data-testid="details-checkin"
          nativeButton={false}
          render={<Link href={`/${tenantSlug}/checkin?booking=${bookingId}`} />}
        >
          <UserCheck aria-hidden className="size-3.5 shrink-0" />
          {t('checkIn')}
        </Button>

        <Button
          size="sm"
          variant="outline"
          data-testid="details-edit-booking"
          onClick={() => setEditOpen(true)}
        >
          <Pencil aria-hidden className="size-3.5 shrink-0" />
          {t('edit')}
        </Button>

        <Button
          size="sm"
          variant="outline"
          data-testid="details-generate-link"
          disabled={pending}
          onClick={generate}
        >
          <RotateCw aria-hidden className="size-3.5 shrink-0" />
          {linkActive ? t('rotateLink') : t('generateLink')}
        </Button>

        {link && (
          <Button size="sm" variant="outline" onClick={() => void copyLink(link)}>
            <Copy aria-hidden className="size-3.5 shrink-0" />
            {t('copyLink')}
          </Button>
        )}

        {hasEmail && (
          <Button
            size="sm"
            variant="outline"
            data-testid="details-send-link"
            disabled={pending}
            onClick={send}
          >
            <Send aria-hidden className="size-3.5 shrink-0" />
            {t('send')}
          </Button>
        )}

        {linkActive && (
          <Button size="sm" variant="outline" disabled={pending} onClick={revoke}>
            <Ban aria-hidden className="size-3.5 shrink-0" />
            {t('revokeLink')}
          </Button>
        )}

        <Button
          size="sm"
          variant="outline"
          data-testid="details-cancel-booking"
          disabled={pending}
          onClick={cancel}
          className="border-red-200 text-red-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
        >
          <Trash2 aria-hidden className="size-3.5 shrink-0" />
          {t('cancel')}
        </Button>
      </div>

      <ActionFeedback status={status} link={link} />

      <EditBookingDialog
        tenantSlug={tenantSlug}
        bookingId={bookingId}
        accommodationTypes={accommodationTypes}
        nationalities={nationalities}
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) onChanged?.();
        }}
      />
    </div>
  );
}
