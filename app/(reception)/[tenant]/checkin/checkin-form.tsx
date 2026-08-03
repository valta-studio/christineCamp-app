'use client';

import { Form } from '@base-ui/react/form';
import { Plus, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Fieldset,
  FieldsetLegend,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import type { GuestDraft } from '@/lib/compliance';
import { engineFor } from '@/lib/compliance';
import type { DocumentReadResult } from '@/lib/mrz';
import { parseMrz } from '@/lib/mrz';
import { AT_GENDERS, DOCUMENT_TYPES, documentTypeFromMrz } from '@/lib/schemas/checkin';
import type { CheckInActionResult } from './actions';
import { checkInGuest } from './actions';
import { SignaturePad } from './signature-pad';

export type CheckinPrefill = {
  bookingId: string;
  bookingLabel: string;
  firstName: string;
  lastName: string;
  arrivalDate: string;
  departureDate: string;
  // set when confirming a pending self-check-in entry: the whole form is
  // prefilled from the guest record and the save completes it in place
  guestId?: string;
  mrzRaw?: string;
  documentType?: string;
  documentNumber?: string;
  issuingState?: string;
  nationality?: string;
  birthDate?: string;
  gender?: string;
  addressStreet?: string;
  addressCity?: string;
  addressPostalCode?: string;
  addressCountry?: string;
  visaNumber?: string;
  purposeCode?: string;
  coTravelers?: Array<{ name: string; birthDate: string }>;
};

type Props = {
  tenantSlug: string;
  country: 'AT' | 'CZ';
  timezone: string;
  purposeCodes: Array<{ code: string; name: string }>;
  nationalities: Array<{ code: string; name: string }>;
  prefill?: CheckinPrefill | null;
};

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

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

const EMPTY: FieldsState = {
  documentType: '',
  documentNumber: '',
  issuingState: '',
  nationality: '',
  lastName: '',
  firstName: '',
  birthDate: '',
  gender: '',
  addressStreet: '',
  addressCity: '',
  addressPostalCode: '',
  addressCountry: '',
  arrivalDate: today(),
  departureDate: '',
  visaNumber: '',
  purposeCode: '',
};

export function CheckinForm({
  tenantSlug,
  country,
  timezone,
  purposeCodes,
  nationalities,
  prefill,
}: Props) {
  const t = useTranslations('checkin');
  const tc = useTranslations('common');
  const td = useTranslations('documentTypes');
  const mrzRef = useRef<HTMLTextAreaElement>(null);
  // After a save the stay dates (and booking link) survive the reset so the
  // rest of the party can be checked in without retyping them.
  const baseFields: FieldsState = prefill
    ? {
        ...EMPTY,
        arrivalDate: prefill.arrivalDate || today(),
        departureDate: prefill.departureDate,
      }
    : EMPTY;
  const [fields, setFields] = useState<FieldsState>(() =>
    prefill
      ? {
          ...baseFields,
          firstName: prefill.firstName,
          lastName: prefill.lastName,
          documentType: prefill.documentType ?? '',
          documentNumber: prefill.documentNumber ?? '',
          issuingState: prefill.issuingState ?? '',
          nationality: prefill.nationality ?? '',
          birthDate: prefill.birthDate ?? '',
          gender: prefill.gender ?? '',
          addressStreet: prefill.addressStreet ?? '',
          addressCity: prefill.addressCity ?? '',
          addressPostalCode: prefill.addressPostalCode ?? '',
          addressCountry: prefill.addressCountry ?? '',
          visaNumber: prefill.visaNumber ?? '',
          purposeCode: prefill.purposeCode ?? '',
        }
      : baseFields,
  );
  // The pending self-check-in entry being completed; cleared after the save
  // so checking in the rest of the party inserts new guests instead of
  // hitting the already-registered entry again.
  const [guestId, setGuestId] = useState(prefill?.guestId ?? null);
  // Bumped after a successful save: remounting the form subtree resets the
  // fields' touched state, so the emptied required inputs don't light up
  // with native "fill out this field" errors.
  const [formKey, setFormKey] = useState(0);
  const [mrzRaw, setMrzRaw] = useState(prefill?.mrzRaw ?? '');
  const [mrzResult, setMrzResult] = useState<DocumentReadResult | null>(null);
  const [mrzError, setMrzError] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const [coTravelers, setCoTravelers] = useState<Array<{ name: string; birthDate: string }>>(
    prefill?.coTravelers ?? [],
  );
  const [confirmChecksum, setConfirmChecksum] = useState(false);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [result, setResult] = useState<CheckInActionResult | null>(null);
  const [pending, setPending] = useState(false);
  const toast = useToast();

  function set<K extends keyof FieldsState>(key: K, value: string) {
    setFields((f) => ({ ...f, [key]: value }));
  }

  function readMrz(raw: string) {
    setMrzRaw(raw);
    setMrzResult(null);
    setMrzError(null);
    if (raw.trim().split('\n').length < 2) return;
    const parsed = parseMrz(raw);
    if (!parsed.ok) {
      setMrzError(parsed.error.message);
      return;
    }
    const doc = parsed.value;
    setMrzResult(doc);
    setFields((f) => ({
      ...f,
      documentType: documentTypeFromMrz(doc.fields.documentType),
      documentNumber: doc.fields.documentNumber,
      issuingState: doc.fields.issuingState,
      // an MRZ code outside the reference list stays unselected for manual pick
      nationality: nationalities.some((n) => n.code === doc.fields.nationality)
        ? doc.fields.nationality
        : '',
      lastName: doc.fields.primaryIdentifier,
      firstName: doc.fields.secondaryIdentifiers.join(' '),
      birthDate: doc.fields.birthDate.iso ?? f.birthDate,
      gender:
        country === 'AT'
          ? doc.fields.sex === 'M'
            ? 'maennlich'
            : doc.fields.sex === 'F'
              ? 'weiblich'
              : f.gender
          : f.gender,
    }));
  }

  async function submit() {
    setPending(true);
    setResult(null);
    const response = await checkInGuest(tenantSlug, {
      bookingId: prefill?.bookingId ?? null,
      guestId,
      mrzRaw: mrzRaw.trim() || null,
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
      signatureDataUrl: signature,
      confirmedDespiteChecksum: confirmChecksum,
      coTravelers,
    });
    setPending(false);
    setResult(response);
    if (!response.ok && response.code === 'checksum-failed') {
      setNeedsConfirm(true);
      return;
    }
    if (response.ok) {
      // fixed id: a follow-up check-in refreshes the toast instead of stacking
      // a second copy; the guest id rides along for the e2e assertions
      toast.add({
        id: 'checkin-saved',
        type: 'success',
        description: t('saved'),
        data: {
          attributes: { 'data-testid': 'checkin-success', 'data-guest-id': response.guestId },
        },
      });
      setGuestId(null);
      setFormKey((k) => k + 1);
      setFields(baseFields);
      setMrzRaw('');
      setMrzResult(null);
      setSignature(null);
      setCoTravelers([]);
      setConfirmChecksum(false);
      setNeedsConfirm(false);
      mrzRef.current?.focus();
    }
  }

  const failedChecks = mrzResult
    ? Object.entries(mrzResult.checks).filter(([, status]) => status === 'fail')
    : [];

  const serverErrors = useMemo(() => {
    if (!result || result.ok || !result.fieldErrors) return undefined;
    return Object.fromEntries(result.fieldErrors.map((fe) => [fe.field, fe.message]));
  }, [result]);

  // Statutory requiredness comes from the compliance engine (Hard Rule 4) —
  // e.g. CZE nationals at a CZ tenant are exempt from the police-report
  // fields (purpose of stay, departure date), so the form must not force them.
  const requiredFields = useMemo(() => {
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

  const genderItems = AT_GENDERS.map((g) => ({ value: g, label: t(`genders.${g}`) }));
  const purposeItems = purposeCodes.map((p) => ({ value: p.code, label: `${p.code} — ${p.name}` }));
  const documentTypeItems = DOCUMENT_TYPES.map((d) => ({ value: d, label: td(d) }));
  const nationalityItems = nationalities.map((n) => ({
    value: n.code,
    label: `${n.code} — ${n.name}`,
  }));

  return (
    <Form
      key={formKey}
      onFormSubmit={submit}
      errors={serverErrors}
      className="flex max-w-4xl flex-col gap-5"
    >
      {prefill && (
        <p
          data-testid="checkin-booking-banner"
          className="rounded-xl border border-camp-200 bg-camp-50 px-4 py-3 text-sm font-medium text-camp-800"
        >
          {t('forBooking', { label: prefill.bookingLabel })}
        </p>
      )}

      <Field name="mrzRaw" className="form-panel">
        <FieldLabel className="font-medium">{t('mrzLabel')}</FieldLabel>
        <Textarea
          ref={mrzRef}
          rows={3}
          autoFocus
          spellCheck={false}
          value={mrzRaw}
          onChange={(e) => readMrz(e.target.value)}
          placeholder={t('mrzPlaceholder')}
          className="font-mono"
        />
        <FieldDescription>{t('mrzHint')}</FieldDescription>
      </Field>

      {mrzError && (
        <p
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {t('mrzUnreadable')}: {mrzError}
        </p>
      )}
      {failedChecks.length > 0 && (
        <p
          role="alert"
          data-testid="checksum-warning"
          className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {t('checksumWarning')} ({failedChecks.map(([name]) => name).join(', ')})
        </p>
      )}

      <div className="form-panel grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
        <Field name="lastName">
          <FieldLabel>{t('lastName')}</FieldLabel>
          <Input
            required
            value={fields.lastName}
            onChange={(e) => set('lastName', e.target.value)}
          />
          <FieldError />
        </Field>
        <Field name="firstName">
          <FieldLabel>{t('firstName')}</FieldLabel>
          <Input
            required
            value={fields.firstName}
            onChange={(e) => set('firstName', e.target.value)}
          />
          <FieldError />
        </Field>
        <Field name="birthDate">
          <FieldLabel>{t('birthDate')}</FieldLabel>
          <DatePicker
            required
            max={today()}
            value={fields.birthDate}
            onValueChange={(value) => set('birthDate', value)}
          />
          <FieldError />
        </Field>
        <Field name="documentType">
          <FieldLabel>{t('documentType')}</FieldLabel>
          <Select
            required
            items={documentTypeItems}
            placeholder={tc('select')}
            value={fields.documentType || null}
            onValueChange={(v) => set('documentType', v ?? '')}
          />
          <FieldError />
        </Field>
        <Field name="documentNumber">
          <FieldLabel>{t('documentNumber')}</FieldLabel>
          <Input
            required
            value={fields.documentNumber}
            onChange={(e) => set('documentNumber', e.target.value)}
          />
          <FieldError />
        </Field>
        <Field name="nationality">
          <FieldLabel>{t('nationality')}</FieldLabel>
          <Select
            required
            items={nationalityItems}
            placeholder={tc('select')}
            value={fields.nationality || null}
            onValueChange={(v) => set('nationality', v ?? '')}
          />
          <FieldError />
        </Field>
        {country === 'AT' && (
          <Field name="gender">
            <FieldLabel>{t('gender')}</FieldLabel>
            <Select
              required
              items={genderItems}
              placeholder={tc('select')}
              value={fields.gender || null}
              onValueChange={(v) => set('gender', v ?? '')}
            />
            <FieldError />
          </Field>
        )}
        {country === 'CZ' && (
          <>
            <Field name="visaNumber">
              <FieldLabel>{t('visaNumber')}</FieldLabel>
              <Input
                value={fields.visaNumber}
                onChange={(e) => set('visaNumber', e.target.value)}
              />
            </Field>
            <Field name="purposeCode">
              <FieldLabel>{t('purposeCode')}</FieldLabel>
              <Select
                required={requiredFields.has('purposeCode')}
                items={purposeItems}
                placeholder={tc('select')}
                value={fields.purposeCode || null}
                onValueChange={(v) => set('purposeCode', v ?? '')}
              />
              <FieldError />
            </Field>
          </>
        )}
      </div>

      <Fieldset className="form-panel grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
        <FieldsetLegend className="col-span-full">{t('homeAddress')}</FieldsetLegend>
        <Field name="homeAddress.street">
          <FieldLabel>{t('street')}</FieldLabel>
          <Input
            required
            value={fields.addressStreet}
            onChange={(e) => set('addressStreet', e.target.value)}
          />
          <FieldError />
        </Field>
        <Field name="homeAddress.city">
          <FieldLabel>{t('city')}</FieldLabel>
          <Input
            required
            value={fields.addressCity}
            onChange={(e) => set('addressCity', e.target.value)}
          />
          <FieldError />
        </Field>
        <Field name="homeAddress.postalCode">
          <FieldLabel>{t('postalCode')}</FieldLabel>
          <Input
            required={requiredFields.has('homeAddress.postalCode')}
            value={fields.addressPostalCode}
            onChange={(e) => set('addressPostalCode', e.target.value)}
          />
          <FieldError />
        </Field>
        <Field name="homeAddress.country">
          <FieldLabel>{t('country')}</FieldLabel>
          <Input
            required
            value={fields.addressCountry}
            onChange={(e) => set('addressCountry', e.target.value)}
          />
          <FieldError />
        </Field>
      </Fieldset>

      <div className="form-panel grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field name="arrivalDate">
          <FieldLabel>{t('arrivalDate')}</FieldLabel>
          <DatePicker
            required
            value={fields.arrivalDate}
            onValueChange={(value) => set('arrivalDate', value)}
          />
          <FieldError />
        </Field>
        <Field name="departureDate">
          <FieldLabel>{t('departureDate')}</FieldLabel>
          <DatePicker
            required={requiredFields.has('departureDate')}
            min={fields.arrivalDate || undefined}
            value={fields.departureDate}
            onValueChange={(value) => set('departureDate', value)}
          />
          <FieldError />
        </Field>
      </div>

      <div className="form-panel flex flex-col gap-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-neutral-600">
          {t('coTravelers')}
        </span>
        {coTravelers.map((c, i) => (
          <div key={i} className="flex flex-wrap gap-2 sm:flex-nowrap">
            <Input
              placeholder={t('coTravelerName')}
              value={c.name}
              onChange={(e) =>
                setCoTravelers((list) =>
                  list.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
                )
              }
              className="flex-1"
            />
            <DatePicker
              max={today()}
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
              aria-label={t('removeCoTraveler')}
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
          {t('addCoTraveler')}
        </Button>
      </div>

      {country === 'AT' && (
        <div className="form-panel flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-neutral-600">
            {t('signature')}
          </span>
          <SignaturePad onChange={setSignature} />
        </div>
      )}

      {needsConfirm && (
        <label
          data-testid="confirm-checksum"
          className="flex items-center gap-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          <Checkbox
            checked={confirmChecksum}
            onCheckedChange={(checked) => setConfirmChecksum(checked)}
          />
          {t('confirmChecksum')}
        </label>
      )}

      {result && !result.ok && result.code !== 'checksum-failed' && (
        <div
          role="alert"
          data-testid="checkin-errors"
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
      {result && !result.ok && result.code === 'checksum-failed' && (
        <p
          role="alert"
          className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {t('checksumBlocked')}
        </p>
      )}
      <Button type="submit" disabled={pending} className="self-start px-6 text-base">
        {t('save')}
      </Button>
    </Form>
  );
}
