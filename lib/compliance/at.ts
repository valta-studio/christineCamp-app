/**
 * Austria — Meldegesetz (Gästeverzeichnis) compliance engine.
 *
 * Duties implemented:
 * - register entry within 24 hours of arrival (instant-based clock);
 * - required guest fields incl. the six MeldeG gender options and a signature;
 * - "Meldezettel required" flag for stays longer than 2 calendar months;
 * - 7-year retention from the last register entry.
 */
import { deadlineStatus, isBlank } from '@/lib/compliance/status';
import type {
  AtGender,
  ComplianceEngine,
  FieldError,
  FieldRequirement,
  GuestDraft,
} from '@/lib/compliance/types';
import { err, ok } from '@/lib/result';
import { addHoursInstant, addMonthsToDateISO, addYearsToDateISO, MS_PER_HOUR } from '@/lib/time';

/** §5 MeldeG: the register entry must be completed within 24 hours of arrival. */
export const AT_REGISTER_DEADLINE_HOURS = 24;

/** Dashboard alerting window: flag entries as due-soon within 4 hours of the deadline. */
export const AT_DUE_SOON_WINDOW_HOURS = 4;

/** Retention: 7 years from the date of the last register entry. */
export const AT_RETENTION_YEARS = 7;

/** Stays longer than this many calendar months require a Meldezettel (residence registration). */
export const AT_MELDEZETTEL_STAY_MONTHS = 2;

/**
 * Alerting policy for the 24h duty (task 2.4): warn owner/manager 4 hours
 * before the register-entry deadline, i.e. 20 elapsed hours after arrival.
 */
export const AT_REGISTER_ALERT_AFTER_HOURS = 20;

/** Instant at which the "booking arrived but no register entry" alert fires. */
export function atRegisterAlertAt(arrivedAt: Date): Date {
  return addHoursInstant(arrivedAt, AT_REGISTER_ALERT_AFTER_HOURS);
}

/** The six gender options accepted by the Meldegesetz forms. */
export const AT_GENDER_OPTIONS: readonly AtGender[] = [
  'maennlich',
  'weiblich',
  'divers',
  'inter',
  'offen',
  'keine_angabe',
];

/**
 * "Stay longer than 2 months" = departure strictly after arrival + 2 calendar
 * months. Departure exactly on the 2-month anniversary does NOT trigger the flag.
 */
function isStayLongerThanTwoMonths(draft: GuestDraft): boolean {
  if (draft.departureDate === null || isBlank(draft.departureDate) || isBlank(draft.arrivalDate)) {
    return false;
  }
  return draft.departureDate > addMonthsToDateISO(draft.arrivalDate, AT_MELDEZETTEL_STAY_MONTHS);
}

function required(field: string, message: string): FieldError {
  return { field, code: 'required', message };
}

export const atEngine: ComplianceEngine = {
  country: 'AT',

  // The Gästeverzeichnis duty applies to every guest, regardless of nationality.
  appliesTo() {
    return true;
  },

  requiredFields(draft) {
    const fields: FieldRequirement[] = [
      { field: 'firstName', required: true, reason: 'name-per-document' },
      { field: 'lastName', required: true, reason: 'name-per-document' },
      { field: 'birthDate', required: true },
      { field: 'gender', required: true, reason: 'meldegesetz-six-options' },
      { field: 'documentType', required: true },
      { field: 'documentNumber', required: true },
      { field: 'homeAddress.street', required: true },
      { field: 'homeAddress.city', required: true },
      { field: 'homeAddress.postalCode', required: true },
      { field: 'homeAddress.country', required: true },
      { field: 'arrivalDate', required: true },
      { field: 'departureDate', required: false, reason: 'optional-at-check-in' },
      { field: 'signatureObjectKey', required: true, reason: 'guest-signature' },
      // Co-travelling family members need name + birth date rows only.
      { field: 'coTravelers', required: false, reason: 'family-name-and-birthdate-only' },
    ];
    if (isStayLongerThanTwoMonths(draft)) {
      // Informational flag, not a blocking requirement.
      fields.push({ field: 'meldezettel', required: false, reason: 'meldezettel-required' });
    }
    return fields;
  },

  validate(draft) {
    const errors: FieldError[] = [];

    if (isBlank(draft.firstName)) errors.push(required('firstName', 'First name is required'));
    if (isBlank(draft.lastName)) errors.push(required('lastName', 'Last name is required'));
    if (isBlank(draft.birthDate)) errors.push(required('birthDate', 'Date of birth is required'));
    if (isBlank(draft.documentType)) {
      errors.push(required('documentType', 'Document type is required'));
    }
    if (isBlank(draft.documentNumber)) {
      errors.push(required('documentNumber', 'Document number is required'));
    }

    if (draft.gender === undefined || draft.gender === null) {
      errors.push(required('gender', 'Gender is required'));
    } else if (!(AT_GENDER_OPTIONS as readonly string[]).includes(draft.gender)) {
      errors.push({
        field: 'gender',
        code: 'invalid',
        message: `Gender must be one of: ${AT_GENDER_OPTIONS.join(', ')}`,
      });
    }

    if (isBlank(draft.homeAddress.street)) {
      errors.push(required('homeAddress.street', 'Home address street is required'));
    }
    if (isBlank(draft.homeAddress.city)) {
      errors.push(required('homeAddress.city', 'Home address city is required'));
    }
    if (isBlank(draft.homeAddress.postalCode)) {
      errors.push(required('homeAddress.postalCode', 'Home address postal code is required'));
    }
    if (isBlank(draft.homeAddress.country)) {
      errors.push(required('homeAddress.country', 'Home address country is required'));
    }

    if (isBlank(draft.arrivalDate)) {
      errors.push(required('arrivalDate', 'Arrival date is required'));
    }

    if (isBlank(draft.signatureObjectKey)) {
      errors.push(required('signatureObjectKey', 'Guest signature is required'));
    }

    (draft.coTravelers ?? []).forEach((coTraveler, index) => {
      if (isBlank(coTraveler.name)) {
        errors.push(required(`coTravelers[${index}].name`, 'Co-traveler name is required'));
      }
      if (isBlank(coTraveler.birthDate)) {
        errors.push(
          required(`coTravelers[${index}].birthDate`, 'Co-traveler date of birth is required'),
        );
      }
    });

    return errors.length > 0 ? err(errors) : ok(true as const);
  },

  deadlines(entry, ctx) {
    // Pure instant math: 24 elapsed hours from arrival, independent of DST shifts.
    const dueAt = addHoursInstant(entry.arrivalAt, AT_REGISTER_DEADLINE_HOURS);
    return [
      {
        kind: 'at-register-entry',
        dueAt,
        status: deadlineStatus({
          dueAt,
          doneAt: entry.registeredAt,
          now: ctx.now,
          dueSoonWindowMs: AT_DUE_SOON_WINDOW_HOURS * MS_PER_HOUR,
        }),
        doneAt: entry.registeredAt,
      },
    ];
  },

  retentionDate(lastEntryDateISO) {
    return addYearsToDateISO(lastEntryDateISO, AT_RETENTION_YEARS);
  },
};
