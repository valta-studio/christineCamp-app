'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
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

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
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

  const input = 'rounded border border-neutral-300 px-2 py-1.5';
  const label = 'flex flex-col gap-1 text-sm';

  return (
    <form onSubmit={onSubmit} className="flex max-w-3xl flex-col gap-4">
      <label className={label}>
        <span className="font-medium">{t('mrzLabel')}</span>
        <textarea
          ref={mrzRef}
          name="mrz"
          rows={3}
          autoFocus
          spellCheck={false}
          value={mrzRaw}
          onChange={(e) => readMrz(e.target.value)}
          placeholder={t('mrzPlaceholder')}
          className={`${input} font-mono`}
        />
        <span className="text-xs text-neutral-500">{t('mrzHint')}</span>
      </label>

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
        <label className={label}>
          {t('lastName')}
          <input required value={fields.lastName} onChange={(e) => set('lastName', e.target.value)} className={input} />
        </label>
        <label className={label}>
          {t('firstName')}
          <input required value={fields.firstName} onChange={(e) => set('firstName', e.target.value)} className={input} />
        </label>
        <label className={label}>
          {t('birthDate')}
          <input required type="date" value={fields.birthDate} onChange={(e) => set('birthDate', e.target.value)} className={input} />
        </label>
        <label className={label}>
          {t('documentType')}
          <input required value={fields.documentType} onChange={(e) => set('documentType', e.target.value)} className={input} />
        </label>
        <label className={label}>
          {t('documentNumber')}
          <input required value={fields.documentNumber} onChange={(e) => set('documentNumber', e.target.value)} className={input} />
        </label>
        <label className={label}>
          {t('nationality')}
          <input
            required
            minLength={3}
            maxLength={3}
            value={fields.nationality}
            onChange={(e) => set('nationality', e.target.value.toUpperCase())}
            className={input}
          />
        </label>
        {country === 'AT' && (
          <label className={label}>
            {t('gender')}
            <select required value={fields.gender} onChange={(e) => set('gender', e.target.value)} className={input}>
              <option value="" />
              {AT_GENDERS.map((g) => (
                <option key={g} value={g}>
                  {t(`genders.${g}`)}
                </option>
              ))}
            </select>
          </label>
        )}
        {country === 'CZ' && (
          <>
            <label className={label}>
              {t('visaNumber')}
              <input value={fields.visaNumber} onChange={(e) => set('visaNumber', e.target.value)} className={input} />
            </label>
            <label className={label}>
              {t('purposeCode')}
              <select required value={fields.purposeCode} onChange={(e) => set('purposeCode', e.target.value)} className={input}>
                <option value="" />
                {purposeCodes.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
      </div>

      <fieldset className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <legend className="mb-1 text-sm font-medium">{t('homeAddress')}</legend>
        <label className={label}>
          {t('street')}
          <input required value={fields.addressStreet} onChange={(e) => set('addressStreet', e.target.value)} className={input} />
        </label>
        <label className={label}>
          {t('city')}
          <input required value={fields.addressCity} onChange={(e) => set('addressCity', e.target.value)} className={input} />
        </label>
        <label className={label}>
          {t('postalCode')}
          <input
            required={country === 'AT'}
            value={fields.addressPostalCode}
            onChange={(e) => set('addressPostalCode', e.target.value)}
            className={input}
          />
        </label>
        <label className={label}>
          {t('country')}
          <input required value={fields.addressCountry} onChange={(e) => set('addressCountry', e.target.value)} className={input} />
        </label>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <label className={label}>
          {t('arrivalDate')}
          <input required type="date" value={fields.arrivalDate} onChange={(e) => set('arrivalDate', e.target.value)} className={input} />
        </label>
        <label className={label}>
          {t('departureDate')}
          <input
            required={country === 'CZ'}
            type="date"
            value={fields.departureDate}
            onChange={(e) => set('departureDate', e.target.value)}
            className={input}
          />
        </label>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">{t('coTravelers')}</span>
        {coTravelers.map((c, i) => (
          <div key={i} className="flex gap-2">
            <input
              placeholder={t('coTravelerName')}
              value={c.name}
              onChange={(e) =>
                setCoTravelers((list) => list.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))
              }
              className={`${input} flex-1`}
            />
            <input
              type="date"
              value={c.birthDate}
              onChange={(e) =>
                setCoTravelers((list) => list.map((x, j) => (j === i ? { ...x, birthDate: e.target.value } : x)))
              }
              className={input}
            />
            <button
              type="button"
              onClick={() => setCoTravelers((list) => list.filter((_, j) => j !== i))}
              className="rounded border border-neutral-300 px-2 hover:bg-neutral-100"
              aria-label={t('removeCoTraveler')}
            >
              ×
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setCoTravelers((list) => [...list, { name: '', birthDate: '' }])}
          className="self-start rounded border border-neutral-300 px-2 py-1 text-sm hover:bg-neutral-100"
        >
          {t('addCoTraveler')}
        </button>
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
          <input
            type="checkbox"
            checked={confirmChecksum}
            onChange={(e) => setConfirmChecksum(e.target.checked)}
          />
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

      <button
        type="submit"
        disabled={pending}
        className="self-start rounded bg-neutral-900 px-4 py-2 font-medium text-white disabled:opacity-50"
      >
        {t('save')}
      </button>
    </form>
  );
}
