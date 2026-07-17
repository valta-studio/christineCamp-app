'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { SignaturePad } from '@/app/(reception)/[tenant]/checkin/signature-pad';
import type { FieldError } from '@/lib/compliance';
import { getDocumentScanner } from '@/lib/scanner/mock';
import { AT_GENDERS, DOCUMENT_TYPES, documentTypeFromMrz } from '@/lib/schemas/checkin';
import type { SelfCheckInInput } from '@/lib/schemas/self-checkin';
import { submitSelfCheckin } from './actions';

type Step = 'scan' | 'details' | 'family' | 'sign' | 'done';

type Fields = {
  mrzRaw: string | null;
  documentType: (typeof DOCUMENT_TYPES)[number];
  documentNumber: string;
  issuingState: string;
  nationality: string;
  lastName: string;
  firstName: string;
  birthDate: string;
  gender: (typeof AT_GENDERS)[number] | '';
  addressStreet: string;
  addressCity: string;
  addressPostalCode: string;
  addressCountry: string;
  departureDate: string;
  visaNumber: string;
  purposeCode: string;
};

const EMPTY: Fields = {
  mrzRaw: null,
  documentType: 'passport',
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
  departureDate: '',
  visaNumber: '',
  purposeCode: '',
};

const inputCls = 'w-full rounded border border-neutral-300 px-3 py-2';
const labelCls = 'flex flex-col gap-1 text-sm';

export function SelfCheckinWizard({
  token,
  country,
  bookingLabel,
  arrivalDate,
  departureDate,
  purposeCodes,
}: {
  token: string;
  country: 'AT' | 'CZ';
  bookingLabel: string;
  arrivalDate: string;
  departureDate: string | null;
  purposeCodes: { code: string; nameEn: string }[];
}) {
  const t = useTranslations('guestCheckin');
  const [step, setStep] = useState<Step>('scan');
  const [fields, setFields] = useState<Fields>({ ...EMPTY, departureDate: departureDate ?? '' });
  const [coTravelers, setCoTravelers] = useState<{ name: string; birthDate: string }[]>([]);
  const [signature, setSignature] = useState<string | null>(null);
  const [mrzText, setMrzText] = useState('');
  const [scanWarning, setScanWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldError[]>([]);
  const [pending, startTransition] = useTransition();

  const set = (patch: Partial<Fields>) => setFields((f) => ({ ...f, ...patch }));

  async function runScan() {
    setScanWarning(null);
    const result = await getDocumentScanner().scan({ mrzText });
    if (!result.ok) {
      setScanWarning(t('scanFailed'));
      return;
    }
    const doc = result.value;
    set({
      // a failed checksum can never be guest-confirmed: drop the MRZ, keep the
      // prefill, and let reception verify the physical document (Hard Rule 3)
      mrzRaw: doc.checksumValid ? doc.mrzRaw : null,
      documentType: documentTypeFromMrz(doc.documentCode),
      documentNumber: doc.documentNumber,
      issuingState: doc.issuingState,
      nationality: doc.nationality,
      lastName: doc.lastName,
      firstName: doc.firstName,
      birthDate: doc.birthDate ?? '',
    });
    if (!doc.checksumValid) setScanWarning(t('checksumWarning'));
    setStep('details');
  }

  function submit() {
    setError(null);
    setFieldErrors([]);
    const payload: SelfCheckInInput = {
      token,
      mrzRaw: fields.mrzRaw,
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
      departureDate: fields.departureDate || null,
      visaNumber: fields.visaNumber || null,
      purposeCode: fields.purposeCode || null,
      signatureDataUrl: signature,
      coTravelers,
    };
    startTransition(async () => {
      const result = await submitSelfCheckin(payload);
      if (result.ok) {
        setStep('done');
      } else {
        setError(result.message);
        setFieldErrors(result.fieldErrors ?? []);
        if (result.code === 'compliance') setStep('details');
      }
    });
  }

  const stepOrder: Step[] = country === 'AT' ? ['scan', 'details', 'family', 'sign'] : ['scan', 'details', 'family'];

  return (
    <div data-testid="self-checkin-wizard">
      <h1 className="mb-1 text-xl font-bold">{t('title')}</h1>
      <p className="mb-4 text-sm text-neutral-600">
        {t('bookingIntro', { booking: bookingLabel, arrival: arrivalDate })}
      </p>

      {step !== 'done' && (
        <ol className="mb-4 flex gap-2 text-xs text-neutral-500">
          {stepOrder.map((s, i) => (
            <li key={s} className={s === step ? 'font-semibold text-neutral-900' : ''}>
              {i + 1}. {t(`steps.${s}`)}
            </li>
          ))}
        </ol>
      )}

      {step === 'scan' && (
        <div className="flex flex-col gap-3">
          <label className={labelCls}>
            {t('mrzLabel')}
            <textarea
              data-testid="guest-mrz"
              rows={3}
              value={mrzText}
              onChange={(e) => setMrzText(e.target.value)}
              placeholder={t('mrzPlaceholder')}
              className={`${inputCls} font-mono`}
            />
          </label>
          {scanWarning && <p className="text-sm text-amber-700">{scanWarning}</p>}
          <button
            type="button"
            data-testid="scan-document"
            onClick={() => void runScan()}
            className="rounded bg-neutral-900 px-4 py-2.5 font-medium text-white"
          >
            {t('scan')}
          </button>
          <button
            type="button"
            data-testid="enter-manually"
            onClick={() => setStep('details')}
            className="rounded border border-neutral-300 px-4 py-2.5"
          >
            {t('enterManually')}
          </button>
        </div>
      )}

      {step === 'details' && (
        <div className="flex flex-col gap-3">
          {scanWarning && <p className="text-sm text-amber-700">{scanWarning}</p>}
          <label className={labelCls}>
            {t('lastName')}
            <input data-testid="f-lastName" value={fields.lastName} onChange={(e) => set({ lastName: e.target.value })} className={inputCls} />
          </label>
          <label className={labelCls}>
            {t('firstName')}
            <input data-testid="f-firstName" value={fields.firstName} onChange={(e) => set({ firstName: e.target.value })} className={inputCls} />
          </label>
          <label className={labelCls}>
            {t('birthDate')}
            <input data-testid="f-birthDate" type="date" value={fields.birthDate} onChange={(e) => set({ birthDate: e.target.value })} className={inputCls} />
          </label>
          {country === 'AT' && (
            <label className={labelCls}>
              {t('gender')}
              <select data-testid="f-gender" value={fields.gender} onChange={(e) => set({ gender: e.target.value as Fields['gender'] })} className={inputCls}>
                <option value="">—</option>
                {AT_GENDERS.map((g) => (
                  <option key={g} value={g}>
                    {t(`genders.${g}`)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className={labelCls}>
            {t('nationality')}
            <input data-testid="f-nationality" value={fields.nationality} maxLength={3} onChange={(e) => set({ nationality: e.target.value.toUpperCase() })} className={inputCls} />
          </label>
          <label className={labelCls}>
            {t('documentType')}
            <select value={fields.documentType} onChange={(e) => set({ documentType: e.target.value as Fields['documentType'] })} className={inputCls}>
              {DOCUMENT_TYPES.map((d) => (
                <option key={d} value={d}>
                  {t(`documentTypes.${d}`)}
                </option>
              ))}
            </select>
          </label>
          <label className={labelCls}>
            {t('documentNumber')}
            <input data-testid="f-documentNumber" value={fields.documentNumber} onChange={(e) => set({ documentNumber: e.target.value })} className={inputCls} />
          </label>
          {country === 'CZ' && (
            <>
              <label className={labelCls}>
                {t('visaNumber')}
                <input value={fields.visaNumber} onChange={(e) => set({ visaNumber: e.target.value })} className={inputCls} />
              </label>
              <label className={labelCls}>
                {t('purposeCode')}
                <select data-testid="f-purposeCode" value={fields.purposeCode} onChange={(e) => set({ purposeCode: e.target.value })} className={inputCls}>
                  <option value="">—</option>
                  {purposeCodes.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.code} — {p.nameEn}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <label className={labelCls}>
            {t('addressStreet')}
            <input data-testid="f-street" value={fields.addressStreet} onChange={(e) => set({ addressStreet: e.target.value })} className={inputCls} />
          </label>
          <label className={labelCls}>
            {t('addressCity')}
            <input data-testid="f-city" value={fields.addressCity} onChange={(e) => set({ addressCity: e.target.value })} className={inputCls} />
          </label>
          <label className={labelCls}>
            {t('addressPostalCode')}
            <input data-testid="f-postal" value={fields.addressPostalCode} onChange={(e) => set({ addressPostalCode: e.target.value })} className={inputCls} />
          </label>
          <label className={labelCls}>
            {t('addressCountry')}
            <input data-testid="f-addressCountry" value={fields.addressCountry} onChange={(e) => set({ addressCountry: e.target.value })} className={inputCls} />
          </label>
          <label className={labelCls}>
            {t('departureDate')}
            <input data-testid="f-departureDate" type="date" min={arrivalDate} value={fields.departureDate} onChange={(e) => set({ departureDate: e.target.value })} className={inputCls} />
          </label>

          {fieldErrors.length > 0 && (
            <ul className="rounded bg-red-50 p-3 text-sm text-red-700">
              {fieldErrors.map((fe) => (
                <li key={fe.field}>
                  {fe.field}: {fe.message}
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            data-testid="to-family"
            onClick={() => setStep('family')}
            className="rounded bg-neutral-900 px-4 py-2.5 font-medium text-white"
          >
            {t('next')}
          </button>
        </div>
      )}

      {step === 'family' && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-neutral-600">{t('familyHint')}</p>
          {coTravelers.map((c, i) => (
            <div key={i} className="flex items-end gap-2">
              <label className={`${labelCls} flex-1`}>
                {t('familyName')}
                <input
                  value={c.name}
                  data-testid={`family-name-${i}`}
                  onChange={(e) =>
                    setCoTravelers((list) => list.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))
                  }
                  className={inputCls}
                />
              </label>
              <label className={labelCls}>
                {t('birthDate')}
                <input
                  type="date"
                  value={c.birthDate}
                  data-testid={`family-birth-${i}`}
                  onChange={(e) =>
                    setCoTravelers((list) => list.map((x, j) => (j === i ? { ...x, birthDate: e.target.value } : x)))
                  }
                  className={inputCls}
                />
              </label>
              <button
                type="button"
                onClick={() => setCoTravelers((list) => list.filter((_, j) => j !== i))}
                className="rounded border border-neutral-300 px-3 py-2"
                aria-label={t('removeFamilyMember')}
              >
                ✕
              </button>
            </div>
          ))}
          <button
            type="button"
            data-testid="add-family"
            onClick={() => setCoTravelers((list) => [...list, { name: '', birthDate: '' }])}
            className="self-start rounded border border-neutral-300 px-3 py-2 text-sm"
          >
            {t('addFamilyMember')}
          </button>
          <button
            type="button"
            data-testid="family-next"
            onClick={() => (country === 'AT' ? setStep('sign') : submit())}
            disabled={pending}
            className="rounded bg-neutral-900 px-4 py-2.5 font-medium text-white disabled:opacity-50"
          >
            {country === 'AT' ? t('next') : t('submit')}
          </button>
          {error && <p className="text-sm text-red-700">{error}</p>}
        </div>
      )}

      {step === 'sign' && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-neutral-600">{t('signatureHint')}</p>
          <SignaturePad onChange={setSignature} />
          <button
            type="button"
            data-testid="guest-submit"
            onClick={submit}
            disabled={pending || !signature}
            className="rounded bg-neutral-900 px-4 py-2.5 font-medium text-white disabled:opacity-50"
          >
            {t('submit')}
          </button>
          {error && <p className="text-sm text-red-700">{error}</p>}
        </div>
      )}

      {step === 'done' && (
        <div data-testid="checkin-done" className="flex flex-col gap-4">
          <div className="rounded border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            {t('doneMessage')}
          </div>
          <button
            type="button"
            onClick={() => {
              setFields({ ...EMPTY, departureDate: departureDate ?? '' });
              setCoTravelers([]);
              setSignature(null);
              setMrzText('');
              setScanWarning(null);
              setStep('scan');
            }}
            className="rounded border border-neutral-300 px-4 py-2.5"
          >
            {t('checkinAnother')}
          </button>
        </div>
      )}
    </div>
  );
}
