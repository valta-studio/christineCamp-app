'use client';

import { Form } from '@base-ui/react/form';
import { Plus, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from '@/components/ui/dialog';
import {
  Field,
  FieldError,
  FieldLabel,
  Fieldset,
  FieldsetLegend,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import type { GuestDraft } from '@/lib/compliance';
import { engineFor } from '@/lib/compliance';
import { AT_GENDERS, DOCUMENT_TYPES, documentTypeLabel } from '@/lib/schemas/checkin';
import type { GuestUpdateActionResult } from './actions';
import { getGuestDetails, updateGuest } from './actions';

type FieldsState = {
  documentType: string;
  documentNumber: string;
  issuingState: string;
  nationality: string;
  lastName: string;
  firstName: string;
  birthDate: string;
  gender: string;
  addressStreet: string;
  addressCity: string;
  addressPostalCode: string;
  addressCountry: string;
  arrivalDate: string;
  departureDate: string;
  visaNumber: string;
  purposeCode: string;
};

type CoTraveler = { name: string; birthDate: string };

export function GuestEditDialog({
  open,
  onOpenChange,
  tenantSlug,
  guestId,
  guestName,
  country,
  timezone,
  purposeCodes,
  nationalities,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenantSlug: string;
  guestId: string;
  guestName: string;
  country: 'AT' | 'CZ';
  timezone: string;
  purposeCodes: Array<{ code: string; name: string }>;
  nationalities: Array<{ code: string; name: string }>;
}) {
  const t = useTranslations('register');
  const tCheckin = useTranslations('checkin');
  const tCommon = useTranslations('common');
  const tDoc = useTranslations('documentTypes');
  const [loading, startLoading] = useTransition();
  const [pending, startSaving] = useTransition();
  const [fields, setFields] = useState<FieldsState | null>(null);
  const [coTravelers, setCoTravelers] = useState<CoTraveler[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [result, setResult] = useState<GuestUpdateActionResult | null>(null);

  function set<K extends keyof FieldsState>(key: K, value: string) {
    setFields((f) => (f ? { ...f, [key]: value } : f));
  }

  // Statutory requiredness comes from the compliance engine (Hard Rule 4) —
  // e.g. CZE nationals at a CZ tenant are exempt from the police-report
  // fields (purpose of stay, departure date), so the form must not force them.
  const requiredFields = useMemo(() => {
    if (!fields) return new Set<string>();
    const draft: GuestDraft = {
      nationality: fields.nationality,
      documentType: fields.documentType,
      documentNumber: fields.documentNumber,
      firstName: fields.firstName,
      lastName: fields.lastName,
      birthDate: fields.birthDate,
      gender: null,
      homeAddress: {},
      arrivalDate: fields.arrivalDate,
      departureDate: fields.departureDate || null,
    };
    return new Set(
      engineFor(country)
        .requiredFields(draft, { timezone })
        .filter((f) => f.required)
        .map((f) => f.field),
    );
  }, [country, timezone, fields]);

  // Fetch fresh on every open — an edit may have been saved in between. Open
  // state is owned by the parent (the row's actions menu triggers it), so the
  // load is keyed off `open` rather than a trigger's onOpenChange.
  useEffect(() => {
    if (!open) return;
    setFields(null);
    setCoTravelers([]);
    setLoadError(null);
    setResult(null);
    startLoading(async () => {
      const details = await getGuestDetails(tenantSlug, { guestId });
      if (!details.ok) {
        setLoadError(details.error.message);
        return;
      }
      const guest = details.value;
      setFields({
        documentType: documentTypeLabel(guest.documentType),
        documentNumber: guest.documentNumber,
        issuingState: guest.issuingState ?? '',
        nationality: guest.nationality,
        lastName: guest.lastName,
        firstName: guest.firstName,
        birthDate: guest.birthDate,
        gender: guest.gender ?? '',
        addressStreet: guest.addressStreet ?? '',
        addressCity: guest.addressCity ?? '',
        addressPostalCode: guest.addressPostalCode ?? '',
        addressCountry: guest.addressCountry ?? '',
        arrivalDate: guest.arrivalDate,
        departureDate: guest.departureDate ?? '',
        visaNumber: guest.visaNumber ?? '',
        purposeCode: guest.purposeCode ?? '',
      });
      setCoTravelers(guest.coTravelers);
    });
  }, [open, tenantSlug, guestId, startLoading]);

  async function submit() {
    if (!fields) return;
    startSaving(async () => {
      const response = await updateGuest(tenantSlug, {
        guestId,
        documentType: fields.documentType,
        documentNumber: fields.documentNumber,
        issuingState: fields.issuingState || null,
        nationality: fields.nationality,
        lastName: fields.lastName,
        firstName: fields.firstName,
        birthDate: fields.birthDate,
        gender: fields.gender || null,
        addressStreet: fields.addressStreet || null,
        addressCity: fields.addressCity || null,
        addressPostalCode: fields.addressPostalCode || null,
        addressCountry: fields.addressCountry || null,
        arrivalDate: fields.arrivalDate,
        departureDate: fields.departureDate || null,
        visaNumber: fields.visaNumber || null,
        purposeCode: fields.purposeCode || null,
        coTravelers,
      });
      setResult(response);
      if (response.ok) onOpenChange(false);
    });
  }

  const serverErrors = useMemo(() => {
    if (!result || result.ok || !result.fieldErrors) return undefined;
    return Object.fromEntries(result.fieldErrors.map((fe) => [fe.field, fe.message]));
  }, [result]);

  const genderItems = AT_GENDERS.map((g) => ({ value: g, label: tCheckin(`genders.${g}`) }));
  const documentTypeItems = DOCUMENT_TYPES.map((d) => ({ value: d, label: tDoc(d) }));
  const purposeItems = purposeCodes.map((p) => ({ value: p.code, label: `${p.code} — ${p.name}` }));
  const nationalityItems = nationalities.map((n) => ({
    value: n.code,
    label: `${n.code} — ${n.name}`,
  }));

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="guest-edit-modal">
        <DialogHeader eyebrow={t('editEntry')} title={guestName} />
        {loading || (!fields && !loadError) ? (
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
        ) : loadError ? (
          <>
            <DialogBody>
              <p role="alert" className="py-8 text-center text-sm text-red-700">
                {tCommon('error')}: {loadError}
              </p>
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>
                {tCommon('cancel')}
              </Button>
            </DialogFooter>
          </>
        ) : fields ? (
            <Form
              onFormSubmit={submit}
              errors={serverErrors}
              className="flex min-h-0 flex-1 flex-col"
            >
              <DialogBody className="flex-1">
              <div className="flex flex-col gap-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                <Field name="lastName">
                  <FieldLabel>{tCheckin('lastName')}</FieldLabel>
                  <Input
                    required
                    data-testid="edit-lastName"
                    value={fields.lastName}
                    onChange={(e) => set('lastName', e.target.value)}
                  />
                  <FieldError />
                </Field>
                <Field name="firstName">
                  <FieldLabel>{tCheckin('firstName')}</FieldLabel>
                  <Input
                    required
                    value={fields.firstName}
                    onChange={(e) => set('firstName', e.target.value)}
                  />
                  <FieldError />
                </Field>
                <Field name="birthDate">
                  <FieldLabel>{tCheckin('birthDate')}</FieldLabel>
                  <DatePicker
                    required
                    value={fields.birthDate}
                    onValueChange={(value) => set('birthDate', value)}
                  />
                  <FieldError />
                </Field>
                <Field name="documentType">
                  <FieldLabel>{tCheckin('documentType')}</FieldLabel>
                  <Select
                    required
                    data-testid="edit-documentType"
                    items={documentTypeItems}
                    placeholder={tCommon('select')}
                    value={fields.documentType || null}
                    onValueChange={(v) => set('documentType', v ?? '')}
                  />
                  <FieldError />
                </Field>
                <Field name="documentNumber">
                  <FieldLabel>{tCheckin('documentNumber')}</FieldLabel>
                  <Input
                    required
                    value={fields.documentNumber}
                    onChange={(e) => set('documentNumber', e.target.value)}
                  />
                  <FieldError />
                </Field>
                <Field name="nationality">
                  <FieldLabel>{tCheckin('nationality')}</FieldLabel>
                  <Select
                    required
                    items={nationalityItems}
                    placeholder={tCommon('select')}
                    value={fields.nationality || null}
                    onValueChange={(v) => set('nationality', v ?? '')}
                  />
                  <FieldError />
                </Field>
                {country === 'AT' && (
                  <Field name="gender">
                    <FieldLabel>{tCheckin('gender')}</FieldLabel>
                    <Select
                      required
                      data-testid="edit-gender"
                      items={genderItems}
                      placeholder={tCommon('select')}
                      value={fields.gender || null}
                      onValueChange={(v) => set('gender', v ?? '')}
                    />
                    <FieldError />
                  </Field>
                )}
                {country === 'CZ' && (
                  <>
                    <Field name="visaNumber">
                      <FieldLabel>{tCheckin('visaNumber')}</FieldLabel>
                      <Input
                        value={fields.visaNumber}
                        onChange={(e) => set('visaNumber', e.target.value)}
                      />
                    </Field>
                    <Field name="purposeCode">
                      <FieldLabel>{tCheckin('purposeCode')}</FieldLabel>
                      <Select
                        required={requiredFields.has('purposeCode')}
                        data-testid="edit-purposeCode"
                        items={purposeItems}
                        placeholder={tCommon('select')}
                        value={fields.purposeCode || null}
                        onValueChange={(v) => set('purposeCode', v ?? '')}
                      />
                      <FieldError />
                    </Field>
                  </>
                )}
              </div>

              <Fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FieldsetLegend className="col-span-full">
                  {tCheckin('homeAddress')}
                </FieldsetLegend>
                <Field name="homeAddress.street">
                  <FieldLabel>{tCheckin('street')}</FieldLabel>
                  <Input
                    required
                    data-testid="edit-street"
                    value={fields.addressStreet}
                    onChange={(e) => set('addressStreet', e.target.value)}
                  />
                  <FieldError />
                </Field>
                <Field name="homeAddress.city">
                  <FieldLabel>{tCheckin('city')}</FieldLabel>
                  <Input
                    required
                    data-testid="edit-city"
                    value={fields.addressCity}
                    onChange={(e) => set('addressCity', e.target.value)}
                  />
                  <FieldError />
                </Field>
                <Field name="homeAddress.postalCode">
                  <FieldLabel>{tCheckin('postalCode')}</FieldLabel>
                  <Input
                    required={requiredFields.has('homeAddress.postalCode')}
                    data-testid="edit-postalCode"
                    value={fields.addressPostalCode}
                    onChange={(e) => set('addressPostalCode', e.target.value)}
                  />
                  <FieldError />
                </Field>
                <Field name="homeAddress.country">
                  <FieldLabel>{tCheckin('country')}</FieldLabel>
                  <Input
                    required
                    data-testid="edit-addressCountry"
                    value={fields.addressCountry}
                    onChange={(e) => set('addressCountry', e.target.value)}
                  />
                  <FieldError />
                </Field>
              </Fieldset>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field name="arrivalDate">
                  <FieldLabel>{tCheckin('arrivalDate')}</FieldLabel>
                  <DatePicker
                    required
                    value={fields.arrivalDate}
                    onValueChange={(value) => set('arrivalDate', value)}
                  />
                  <FieldError />
                </Field>
                <Field name="departureDate">
                  <FieldLabel>{tCheckin('departureDate')}</FieldLabel>
                  <DatePicker
                    required={requiredFields.has('departureDate')}
                    data-testid="edit-departureDate"
                    min={fields.arrivalDate || undefined}
                    value={fields.departureDate}
                    onValueChange={(value) => set('departureDate', value)}
                  />
                  <FieldError />
                </Field>
              </div>

              <div className="flex flex-col gap-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-neutral-600">
                  {tCheckin('coTravelers')}
                </span>
                {coTravelers.map((c, i) => (
                  <div key={i} className="flex flex-wrap gap-2 sm:flex-nowrap">
                    <Input
                      placeholder={tCheckin('coTravelerName')}
                      value={c.name}
                      onChange={(e) =>
                        setCoTravelers((list) =>
                          list.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
                        )
                      }
                      className="flex-1"
                    />
                    <DatePicker
                      value={c.birthDate}
                      onValueChange={(value) =>
                        setCoTravelers((list) =>
                          list.map((x, j) => (j === i ? { ...x, birthDate: value } : x)),
                        )
                      }
                      wrapperClassName="w-full shrink-0 sm:w-44"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setCoTravelers((list) => list.filter((_, j) => j !== i))}
                      aria-label={tCheckin('removeCoTraveler')}
                    >
                      <X aria-hidden className="size-4" />
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex items-center gap-1 self-start"
                  onClick={() => setCoTravelers((list) => [...list, { name: '', birthDate: '' }])}
                >
                  <Plus aria-hidden className="size-3.5" />
                  {tCheckin('addCoTraveler')}
                </Button>
              </div>

              {result && !result.ok && (
                <div
                  role="alert"
                  data-testid="edit-guest-errors"
                  className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                  <p>{result.message}</p>
                  {result.fieldErrors && (
                    <ul className="mt-1 list-inside list-disc">
                      {result.fieldErrors.map((fe) => (
                        <li key={fe.field}>{fe.field}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              </div>
              </DialogBody>

              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>
                  {tCommon('cancel')}
                </Button>
                <Button type="submit" disabled={pending} data-testid="save-guest">
                  {tCommon('save')}
                </Button>
              </DialogFooter>
            </Form>
          ) : null}
      </DialogContent>
    </Dialog.Root>
  );
}
