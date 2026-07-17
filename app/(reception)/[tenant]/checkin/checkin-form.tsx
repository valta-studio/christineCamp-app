'use client';

import { Form } from '@base-ui/react/form';
import { Plus, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import type { DocumentReadResult } from '@/lib/mrz';
import { parseMrz } from '@/lib/mrz';
import { AT_GENDERS } from '@/lib/schemas/checkin';
import type { CheckInActionResult } from './actions';
import { checkInGuest } from './actions';
import { SignaturePad } from './signature-pad';

type Props = {
  tenantSlug: string;
  country: 'AT' | 'CZ';
  purposeCodes: Array<{ code: string; name: string }>;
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

export function CheckinForm({ tenantSlug, country, purposeCodes }: Props) {
  const t = useTranslations('checkin');
  const tc = useTranslations('common');
  const mrzRef = useRef<HTMLTextAreaElement>(null);
  const [fields, setFields] = useState<FieldsState>(EMPTY);
  const [mrzRaw, setMrzRaw] = useState('');
  const [mrzResult, setMrzResult] = useState<DocumentReadResult | null>(null);
  const [mrzError, setMrzError] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const [coTravelers, setCoTravelers] = useState<Array<{ name: string; birthDate: string }>>([]);
  const [confirmChecksum, setConfirmChecksum] = useState(false);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [result, setResult] = useState<CheckInActionResult | null>(null);
  const [pending, setPending] = useState(false);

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
      documentType: doc.fields.documentType,
      documentNumber: doc.fields.documentNumber,
      issuingState: doc.fields.issuingState,
      nationality: doc.fields.nationality,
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
      setFields(EMPTY);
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

  const genderItems = AT_GENDERS.map((g) => ({ value: g, label: t(`genders.${g}`) }));
  const purposeItems = purposeCodes.map((p) => ({ value: p.code, label: `${p.code} — ${p.name}` }));

  return (
    <Form onFormSubmit={submit} errors={serverErrors} className="flex max-w-3xl flex-col gap-4">
      <Field name="mrzRaw">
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
        <p role="alert" className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {t('mrzUnreadable')}: {mrzError}
        </p>
      )}
      {failedChecks.length > 0 && (
        <p role="alert" data-testid="checksum-warning" className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          {t('checksumWarning')} ({failedChecks.map(([name]) => name).join(', ')})
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Field name="lastName">
          <FieldLabel>{t('lastName')}</FieldLabel>
          <Input required value={fields.lastName} onChange={(e) => set('lastName', e.target.value)} />
          <FieldError />
        </Field>
        <Field name="firstName">
          <FieldLabel>{t('firstName')}</FieldLabel>
          <Input required value={fields.firstName} onChange={(e) => set('firstName', e.target.value)} />
          <FieldError />
        </Field>
        <Field name="birthDate">
          <FieldLabel>{t('birthDate')}</FieldLabel>
          <Input required type="date" value={fields.birthDate} onChange={(e) => set('birthDate', e.target.value)} />
          <FieldError />
        </Field>
        <Field name="documentType">
          <FieldLabel>{t('documentType')}</FieldLabel>
          <Input required value={fields.documentType} onChange={(e) => set('documentType', e.target.value)} />
          <FieldError />
        </Field>
        <Field name="documentNumber">
          <FieldLabel>{t('documentNumber')}</FieldLabel>
          <Input required value={fields.documentNumber} onChange={(e) => set('documentNumber', e.target.value)} />
          <FieldError />
        </Field>
        <Field name="nationality">
          <FieldLabel>{t('nationality')}</FieldLabel>
          <Input
            required
            minLength={3}
            maxLength={3}
            value={fields.nationality}
            onChange={(e) => set('nationality', e.target.value.toUpperCase())}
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
              <Input value={fields.visaNumber} onChange={(e) => set('visaNumber', e.target.value)} />
            </Field>
            <Field name="purposeCode">
              <FieldLabel>{t('purposeCode')}</FieldLabel>
              <Select
                required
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

      <Fieldset className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <FieldsetLegend>{t('homeAddress')}</FieldsetLegend>
        <Field name="homeAddress.street">
          <FieldLabel>{t('street')}</FieldLabel>
          <Input required value={fields.addressStreet} onChange={(e) => set('addressStreet', e.target.value)} />
          <FieldError />
        </Field>
        <Field name="homeAddress.city">
          <FieldLabel>{t('city')}</FieldLabel>
          <Input required value={fields.addressCity} onChange={(e) => set('addressCity', e.target.value)} />
          <FieldError />
        </Field>
        <Field name="homeAddress.postalCode">
          <FieldLabel>{t('postalCode')}</FieldLabel>
          <Input
            required={country === 'AT'}
            value={fields.addressPostalCode}
            onChange={(e) => set('addressPostalCode', e.target.value)}
          />
          <FieldError />
        </Field>
        <Field name="homeAddress.country">
          <FieldLabel>{t('country')}</FieldLabel>
          <Input required value={fields.addressCountry} onChange={(e) => set('addressCountry', e.target.value)} />
          <FieldError />
        </Field>
      </Fieldset>

      <div className="grid grid-cols-2 gap-3">
        <Field name="arrivalDate">
          <FieldLabel>{t('arrivalDate')}</FieldLabel>
          <Input required type="date" value={fields.arrivalDate} onChange={(e) => set('arrivalDate', e.target.value)} />
          <FieldError />
        </Field>
        <Field name="departureDate">
          <FieldLabel>{t('departureDate')}</FieldLabel>
          <Input
            required={country === 'CZ'}
            type="date"
            value={fields.departureDate}
            onChange={(e) => set('departureDate', e.target.value)}
          />
          <FieldError />
        </Field>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">{t('coTravelers')}</span>
        {coTravelers.map((c, i) => (
          <div key={i} className="flex gap-2">
            <Input
              placeholder={t('coTravelerName')}
              value={c.name}
              onChange={(e) =>
                setCoTravelers((list) => list.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))
              }
              className="flex-1"
            />
            <Input
              type="date"
              value={c.birthDate}
              onChange={(e) =>
                setCoTravelers((list) => list.map((x, j) => (j === i ? { ...x, birthDate: e.target.value } : x)))
              }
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
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium">{t('signature')}</span>
          <SignaturePad onChange={setSignature} />
        </div>
      )}

      {needsConfirm && (
        <label
          data-testid="confirm-checksum"
          className="flex items-center gap-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          <Checkbox checked={confirmChecksum} onCheckedChange={(checked) => setConfirmChecksum(checked)} />
          {t('confirmChecksum')}
        </label>
      )}

      {result && !result.ok && result.code !== 'checksum-failed' && (
        <div
          role="alert"
          data-testid="checkin-errors"
          className="rounded bg-red-50 px-3 py-2 text-sm text-red-700"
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
        <p role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          {t('checksumBlocked')}
        </p>
      )}
      {result?.ok && (
        <p
          data-testid="checkin-success"
          data-guest-id={result.guestId}
          className="rounded bg-green-50 px-3 py-2 text-sm text-green-800"
        >
          {t('saved')}
        </p>
      )}

      <Button type="submit" disabled={pending} className="self-start px-4 text-base">
        {t('save')}
      </Button>
    </Form>
  );
}
