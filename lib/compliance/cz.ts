/**
 * Czech Republic — z. 326/1999 Sb. (pobyt cizinců) compliance engine.
 *
 * Duties implemented:
 * - applies to every guest without Czech citizenship, children included;
 * - domovní kniha fields incl. visa number (if issued) and purpose-of-stay code;
 * - police report (Ubyport) by the end of the 3rd working day after arrival;
 * - 6-year retention from the last register entry.
 */
import { CZ_HOLIDAYS_2024_2030 } from '@/lib/compliance/cz-calendar';
import { deadlineStatus, isBlank } from '@/lib/compliance/status';
import type { ComplianceEngine, FieldError, FieldRequirement } from '@/lib/compliance/types';
import { err, ok } from '@/lib/result';
import { addWorkingDays, addYearsToDateISO, endOfDayInTz, MS_PER_HOUR } from '@/lib/time';

/**
 * §101 z. 326/1999 Sb.: the accommodation provider must report the foreigner
 * to the police "do 3 pracovních dnů po ubytování cizince" — within 3 working
 * days AFTER accommodating the guest. The arrival day itself does not count;
 * working days are Mon–Fri excluding Czech public holidays. The report is due
 * by the END of the 3rd working day (local time).
 */
export const CZ_REPORT_WORKING_DAYS = 3;

/** Dashboard alerting window: flag entries as due-soon within 24 hours of the deadline. */
export const CZ_DUE_SOON_WINDOW_HOURS = 24;

/** Retention: 6 years from the date of the last register entry. */
export const CZ_RETENTION_YEARS = 6;

/** ISO 3166-1 alpha-3 code for Czech citizens, who are exempt from the reporting duty. */
const CZ_NATIONALITY = 'CZE';

/**
 * Escalation policy for the police-report duty (task 2.3): alert at T-1
 * working day, i.e. from the start of the working day immediately before the
 * due date. Due = 3rd working day after arrival ⇒ escalation date = 2nd.
 */
export function czEscalationDateISO(
  arrivalDateISO: string,
  holidays: ReadonlySet<string> = CZ_HOLIDAYS_2024_2030,
): string {
  return addWorkingDays(arrivalDateISO, CZ_REPORT_WORKING_DAYS - 1, holidays);
}

/** No age exemption: foreign children must be reported too. */
function appliesToCz(guest: { nationality: string }): boolean {
  return guest.nationality !== CZ_NATIONALITY;
}

function required(field: string, message: string): FieldError {
  return { field, code: 'required', message };
}

export const czEngine: ComplianceEngine = {
  country: 'CZ',

  appliesTo: appliesToCz,

  requiredFields(draft) {
    if (!appliesToCz(draft)) return [];
    const fields: FieldRequirement[] = [
      { field: 'firstName', required: true },
      { field: 'lastName', required: true },
      { field: 'birthDate', required: true },
      { field: 'nationality', required: true },
      { field: 'documentNumber', required: true },
      // Only required when the guest actually holds a visa — cannot be enforced blindly.
      { field: 'visaNumber', required: false, reason: 'if-issued' },
      { field: 'purposeCode', required: true, reason: 'official-ciselnik' },
      { field: 'homeAddress.street', required: true, reason: 'address-abroad' },
      { field: 'homeAddress.city', required: true, reason: 'address-abroad' },
      { field: 'homeAddress.country', required: true, reason: 'address-abroad' },
      { field: 'homeAddress.postalCode', required: false },
      { field: 'arrivalDate', required: true, reason: 'stay-start' },
      { field: 'departureDate', required: true, reason: 'stay-end' },
    ];
    return fields;
  },

  validate(draft) {
    // Czech citizens are outside the scope of z. 326/1999 Sb. — nothing to validate.
    if (!appliesToCz(draft)) return ok(true as const);

    const errors: FieldError[] = [];

    if (isBlank(draft.firstName)) errors.push(required('firstName', 'First name is required'));
    if (isBlank(draft.lastName)) errors.push(required('lastName', 'Last name is required'));
    if (isBlank(draft.birthDate)) errors.push(required('birthDate', 'Date of birth is required'));
    if (isBlank(draft.nationality)) {
      errors.push(required('nationality', 'Nationality is required'));
    }
    if (isBlank(draft.documentNumber)) {
      errors.push(required('documentNumber', 'Travel document number is required'));
    }
    // visaNumber: only required if issued — presence cannot be validated here.
    if (isBlank(draft.purposeCode)) {
      errors.push(required('purposeCode', 'Purpose-of-stay code is required'));
    }

    if (isBlank(draft.homeAddress.street)) {
      errors.push(required('homeAddress.street', 'Home address (abroad) street is required'));
    }
    if (isBlank(draft.homeAddress.city)) {
      errors.push(required('homeAddress.city', 'Home address (abroad) city is required'));
    }
    if (isBlank(draft.homeAddress.country)) {
      errors.push(required('homeAddress.country', 'Home address (abroad) country is required'));
    }

    if (isBlank(draft.arrivalDate)) {
      errors.push(required('arrivalDate', 'Stay start date is required'));
    }
    if (draft.departureDate === null || isBlank(draft.departureDate)) {
      errors.push(required('departureDate', 'Stay end date is required'));
    }

    return errors.length > 0 ? err(errors) : ok(true as const);
  },

  deadlines(entry, ctx) {
    // Czech citizens have no police-report duty.
    if (!appliesToCz(entry)) return [];

    const holidays = ctx.holidays ?? CZ_HOLIDAYS_2024_2030;
    // Day 1 is the first working day AFTER the arrival date; due by the end of day 3.
    const dueDateISO = addWorkingDays(entry.arrivalDate, CZ_REPORT_WORKING_DAYS, holidays);
    const dueAt = endOfDayInTz(dueDateISO, ctx.timezone);
    return [
      {
        kind: 'cz-police-report',
        dueAt,
        status: deadlineStatus({
          dueAt,
          doneAt: entry.reportedAt,
          now: ctx.now,
          dueSoonWindowMs: CZ_DUE_SOON_WINDOW_HOURS * MS_PER_HOUR,
        }),
        doneAt: entry.reportedAt,
      },
    ];
  },

  retentionDate(lastEntryDateISO) {
    return addYearsToDateISO(lastEntryDateISO, CZ_RETENTION_YEARS);
  },
};
