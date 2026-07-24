/**
 * Public surface of the compliance engines (Hard Rule 4): UI and jobs import
 * ONLY from '@/lib/compliance' and consume requiredFields() / validate() /
 * deadlines() / retentionDate(). Never hardcode country rules elsewhere.
 */
import { atEngine } from '@/lib/compliance/at';
import { czEngine } from '@/lib/compliance/cz';
import type { ComplianceEngine, Country } from '@/lib/compliance/types';

/** Returns the compliance engine for a tenant's country. */
export function engineFor(country: Country): ComplianceEngine {
  switch (country) {
    case 'AT':
      return atEngine;
    case 'CZ':
      return czEngine;
  }
}

export {
  AT_DUE_SOON_WINDOW_HOURS,
  AT_GENDER_OPTIONS,
  AT_MELDEZETTEL_STAY_MONTHS,
  AT_REGISTER_ALERT_AFTER_HOURS,
  AT_REGISTER_DEADLINE_HOURS,
  AT_RETENTION_YEARS,
  atEngine,
  atRegisterAlertAt,
} from '@/lib/compliance/at';
export {
  CZ_DUE_SOON_WINDOW_HOURS,
  CZ_REPORT_WORKING_DAYS,
  CZ_RETENTION_YEARS,
  czEngine,
  czEscalationDateISO,
} from '@/lib/compliance/cz';
export { CZ_HOLIDAYS_2024_2030 } from '@/lib/compliance/cz-calendar';
export type {
  AtGender,
  ComplianceEngine,
  CoTraveler,
  Country,
  Deadline,
  DeadlineKind,
  DeadlineStatus,
  FieldError,
  FieldRequirement,
  GuestDraft,
  HomeAddress,
  RegisterEntry,
  TenantCtx,
} from '@/lib/compliance/types';
