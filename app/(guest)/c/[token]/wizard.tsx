'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { SignaturePad } from '@/app/(reception)/[tenant]/checkin/signature-pad';
import { DatePicker } from '@/components/ui/date-picker';
import { Select } from '@/components/ui/select';
import type { FieldError } from '@/lib/compliance';
import { getDocumentScanner } from '@/lib/scanner/mock';
import { AT_GENDERS, DOCUMENT_TYPES, documentTypeFromMrz } from '@/lib/schemas/checkin';
import type { SelfCheckInInput } from '@/lib/schemas/self-checkin';
import { formatDateISO } from '@/lib/time';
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

const inputCls =
  'min-h-11 w-full rounded-xl border border-neutral-200 bg-white px-3 py-2.5 shadow-sm transition placeholder:text-neutral-400 hover:border-neutral-300 focus:border-camp-500 focus:ring-3 focus:ring-camp-100';
const labelCls =
  'flex flex-col gap-1.5 text-xs font-semibold uppercase tracking-wide text-neutral-600';
const selectCls =
  'min-h-11 w-full text-sm font-normal normal-case tracking-normal text-neutral-900';
const primaryButton =
  'min-h-11 rounded-xl border border-camp-800 bg-camp-800 px-4 py-2.5 font-semibold text-white shadow-sm transition hover:bg-camp-700 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryButton =
  'min-h-11 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 font-semibold text-neutral-700 shadow-sm transition hover:border-camp-200 hover:bg-camp-50 hover:text-camp-800';

export function SelfCheckinWizard({
  token,
  country,
  bookingLabel,
  arrivalDate,
  departureDate,
  purposeCodes,
  nationalities,
}: {
  token: string;
  country: 'AT' | 'CZ';
  bookingLabel: string;
  arrivalDate: string;
  departureDate: string | null;
  purposeCodes: { code: string; nameEn: string }[];
  nationalities: { code: string; name: string }[];
}) {
  const t = useTranslations('guestCheckin');
  const tc = useTranslations('common');
  const locale = useLocale();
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
      // an MRZ code outside the reference list stays unselected for manual pick
      nationality: nationalities.some((n) => n.code === doc.nationality) ? doc.nationality : '',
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
        // known codes get localized copy; the raw server message (English,
        // developer-facing) is only the fallback for unexpected codes
        const known = ['invalid-token', 'mrz-rejected', 'compliance', 'duplicate-guest'];
        setError(known.includes(result.code) ? t(`errors.${result.code}`) : result.message);
        setFieldErrors(result.fieldErrors ?? []);
        if (result.code === 'compliance') setStep('details');
      }
    });
  }

  const stepOrder: Step[] =
    country === 'AT' ? ['scan', 'details', 'family', 'sign'] : ['scan', 'details', 'family'];

  const back = () => {
    const prev = stepOrder[stepOrder.indexOf(step) - 1];
    if (prev) setStep(prev);
  };

  return (
    <div data-testid="self-checkin-wizard">
      <h1 className="font-display mb-1 text-2xl font-semibold text-neutral-950">{t('title')}</h1>
      <p className="mb-6 text-sm leading-relaxed text-neutral-600">
        {t('bookingIntro', { booking: bookingLabel, arrival: formatDateISO(arrivalDate, locale) })}
      </p>

      {step !== 'done' && (
        <ol className="mb-7 flex items-start text-xs text-neutral-500">
          {stepOrder.map((s, i) => (
            <li key={s} className="relative flex flex-1 flex-col items-center gap-1.5 text-center">
              {i < stepOrder.length - 1 && (
                <span className="absolute left-[calc(50%+1rem)] top-3 h-px w-[calc(100%-2rem)] bg-neutral-200" />
              )}
              <span
                className={`relative z-10 flex size-6 items-center justify-center rounded-full text-[0.65rem] font-bold ${s === step ? 'bg-camp-800 text-white ring-4 ring-camp-100' : stepOrder.indexOf(step) > i ? 'bg-camp-100 text-camp-800' : 'bg-neutral-100 text-neutral-500'}`}
              >
                {i + 1}
              </span>
              <span className={s === step ? 'font-semibold text-camp-900' : ''}>
                {t(`steps.${s}`)}
              </span>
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
            className={primaryButton}
          >
            {t('scan')}
          </button>
          <button
            type="button"
            data-testid="enter-manually"
            onClick={() => setStep('details')}
            className={secondaryButton}
          >
            {t('enterManually')}
          </button>
        </div>
      )}

      {step === 'details' && (
        <div className="flex flex-col gap-3">
          {scanWarning && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              {scanWarning}
            </p>
          )}
          <label className={labelCls}>
            {t('lastName')}
            <input
              data-testid="f-lastName"
              value={fields.lastName}
              onChange={(e) => set({ lastName: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className={labelCls}>
            {t('firstName')}
            <input
              data-testid="f-firstName"
              value={fields.firstName}
              onChange={(e) => set({ firstName: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className={labelCls}>
            {t('birthDate')}
            <DatePicker
              data-testid="f-birthDate"
              className="min-h-11"
              value={fields.birthDate}
              onValueChange={(value) => set({ birthDate: value })}
            />
          </label>
          {country === 'AT' && (
            <label className={labelCls}>
              {t('gender')}
              <Select
                data-testid="f-gender"
                items={AT_GENDERS.map((gender) => ({
                  value: gender,
                  label: t(`genders.${gender}`),
                }))}
                placeholder={tc('select')}
                value={fields.gender || null}
                onValueChange={(value) => set({ gender: (value ?? '') as Fields['gender'] })}
                className={selectCls}
              />
            </label>
          )}
          <label className={labelCls}>
            {t('nationality')}
            <Select
              data-testid="f-nationality"
              items={nationalities.map((n) => ({
                value: n.code,
                label: `${n.code} — ${n.name}`,
              }))}
              placeholder={tc('select')}
              value={fields.nationality || null}
              onValueChange={(value) => set({ nationality: value ?? '' })}
              className={selectCls}
            />
          </label>
          <label className={labelCls}>
            {t('documentType')}
            <Select
              items={DOCUMENT_TYPES.map((documentType) => ({
                value: documentType,
                label: t(`documentTypes.${documentType}`),
              }))}
              value={fields.documentType}
              onValueChange={(value) => {
                if (value) set({ documentType: value as Fields['documentType'] });
              }}
              className={selectCls}
            />
          </label>
          <label className={labelCls}>
            {t('documentNumber')}
            <input
              data-testid="f-documentNumber"
              value={fields.documentNumber}
              onChange={(e) => set({ documentNumber: e.target.value })}
              className={inputCls}
            />
          </label>
          {country === 'CZ' && (
            <>
              <label className={labelCls}>
                {t('visaNumber')}
                <input
                  value={fields.visaNumber}
                  onChange={(e) => set({ visaNumber: e.target.value })}
                  className={inputCls}
                />
              </label>
              <label className={labelCls}>
                {t('purposeCode')}
                <Select
                  data-testid="f-purposeCode"
                  items={purposeCodes.map((purpose) => ({
                    value: purpose.code,
                    label: `${purpose.code} — ${purpose.nameEn}`,
                  }))}
                  placeholder={tc('select')}
                  value={fields.purposeCode || null}
                  onValueChange={(value) => set({ purposeCode: value ?? '' })}
                  className={selectCls}
                />
              </label>
            </>
          )}
          <label className={labelCls}>
            {t('addressStreet')}
            <input
              data-testid="f-street"
              value={fields.addressStreet}
              onChange={(e) => set({ addressStreet: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className={labelCls}>
            {t('addressCity')}
            <input
              data-testid="f-city"
              value={fields.addressCity}
              onChange={(e) => set({ addressCity: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className={labelCls}>
            {t('addressPostalCode')}
            <input
              data-testid="f-postal"
              value={fields.addressPostalCode}
              onChange={(e) => set({ addressPostalCode: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className={labelCls}>
            {t('addressCountry')}
            <input
              data-testid="f-addressCountry"
              value={fields.addressCountry}
              onChange={(e) => set({ addressCountry: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className={labelCls}>
            {t('departureDate')}
            <DatePicker
              data-testid="f-departureDate"
              className="min-h-11"
              min={arrivalDate}
              value={fields.departureDate}
              onValueChange={(value) => set({ departureDate: value })}
            />
          </label>

          {fieldErrors.length > 0 && (
            <ul className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700">
              {fieldErrors.map((fe) => (
                <li key={fe.field}>
                  {fe.field}: {fe.message}
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={back} className={secondaryButton}>
              {t('back')}
            </button>
            <button
              type="button"
              data-testid="to-family"
              onClick={() => setStep('family')}
              className={`${primaryButton} flex-1`}
            >
              {t('next')}
            </button>
          </div>
        </div>
      )}

      {step === 'family' && (
        <div className="flex flex-col gap-3">
          <p className="rounded-xl bg-camp-50 p-3 text-sm leading-relaxed text-camp-900">
            {t('familyHint')}
          </p>
          {coTravelers.map((c, i) => (
            <div
              key={i}
              className="flex flex-col items-stretch gap-2 rounded-xl border border-neutral-100 bg-neutral-50/70 p-3 sm:flex-row sm:items-end"
            >
              <label className={`${labelCls} flex-1`}>
                {t('familyName')}
                <input
                  value={c.name}
                  data-testid={`family-name-${i}`}
                  onChange={(e) =>
                    setCoTravelers((list) =>
                      list.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
                    )
                  }
                  className={inputCls}
                />
              </label>
              <label className={labelCls}>
                {t('birthDate')}
                <DatePicker
                  data-testid={`family-birth-${i}`}
                  className="min-h-11"
                  value={c.birthDate}
                  onValueChange={(value) =>
                    setCoTravelers((list) =>
                      list.map((x, j) => (j === i ? { ...x, birthDate: value } : x)),
                    )
                  }
                />
              </label>
              <button
                type="button"
                onClick={() => setCoTravelers((list) => list.filter((_, j) => j !== i))}
                className="min-h-11 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-neutral-500 shadow-sm transition hover:bg-red-50 hover:text-red-700"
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
            className={`${secondaryButton} self-start text-sm`}
          >
            {t('addFamilyMember')}
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={back} className={secondaryButton}>
              {t('back')}
            </button>
            <button
              type="button"
              data-testid="family-next"
              onClick={() => (country === 'AT' ? setStep('sign') : submit())}
              disabled={pending}
              className={`${primaryButton} flex-1`}
            >
              {country === 'AT' ? t('next') : t('submit')}
            </button>
          </div>
          {error && <p className="text-sm text-red-700">{error}</p>}
        </div>
      )}

      {step === 'sign' && (
        <div className="flex flex-col gap-3">
          <p className="rounded-xl bg-camp-50 p-3 text-sm leading-relaxed text-camp-900">
            {t('signatureHint')}
          </p>
          <SignaturePad onChange={setSignature} />
          <div className="flex gap-2">
            <button type="button" onClick={back} className={secondaryButton}>
              {t('back')}
            </button>
            <button
              type="button"
              data-testid="guest-submit"
              onClick={submit}
              disabled={pending || !signature}
              className={`${primaryButton} flex-1`}
            >
              {t('submit')}
            </button>
          </div>
          {error && <p className="text-sm text-red-700">{error}</p>}
        </div>
      )}

      {step === 'done' && (
        <div data-testid="checkin-done" className="flex flex-col gap-4">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm font-medium leading-relaxed text-emerald-800">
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
            className={secondaryButton}
          >
            {t('checkinAnother')}
          </button>
        </div>
      )}
    </div>
  );
}
