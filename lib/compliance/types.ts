/**
 * Shared types for the country compliance engines (Hard Rule 4: all country
 * rules live in /lib/compliance; UI and jobs only consume the engine surface).
 */
import type { Result } from '@/lib/result';

export type Country = 'AT' | 'CZ';

/** The six gender options of the Austrian Meldegesetz. */
export type AtGender = 'maennlich' | 'weiblich' | 'divers' | 'inter' | 'offen' | 'keine_angabe';

/** Home address as captured at check-in; all parts optional in the draft. */
export type HomeAddress = {
  street?: string;
  city?: string;
  postalCode?: string;
  country?: string;
};

/** Co-travelling family member (AT: name + date of birth rows only). */
export type CoTraveler = {
  name: string;
  birthDate: string;
};

/** The fields captured at check-in, before validation. */
export type GuestDraft = {
  /** ISO 3166-1 alpha-3, e.g. 'DEU', 'CZE'. */
  nationality: string;
  documentType: string;
  documentNumber: string;
  firstName: string;
  lastName: string;
  /** ISO date `YYYY-MM-DD`. */
  birthDate: string;
  gender?: AtGender | null;
  homeAddress: HomeAddress;
  /** ISO date `YYYY-MM-DD`. */
  arrivalDate: string;
  /** ISO date `YYYY-MM-DD`, or null when open-ended at check-in. */
  departureDate: string | null;
  visaNumber?: string | null;
  purposeCode?: string | null;
  signatureObjectKey?: string | null;
  coTravelers?: CoTraveler[];
};

export type TenantCtx = {
  /** IANA timezone of the tenant, e.g. 'Europe/Vienna'. */
  timezone: string;
  /** Public-holiday calendar as ISO dates; engines fall back to their built-in calendar. */
  holidays?: ReadonlySet<string>;
};

export type FieldRequirement = {
  field: string;
  required: boolean;
  reason?: string;
};

export type FieldError = {
  field: string;
  code: string;
  message: string;
};

export type RegisterEntry = {
  /** Instant the guest arrived / the record was created. */
  arrivalAt: Date;
  /** Instant the register entry was completed, or null while pending. */
  registeredAt: Date | null;
  /** Instant of the police report (CZ only), or null while pending. */
  reportedAt: Date | null;
  /** ISO 3166-1 alpha-3. */
  nationality: string;
  /** ISO date `YYYY-MM-DD` of arrival (calendar date in the tenant's timezone). */
  arrivalDate: string;
};

export type DeadlineKind = 'at-register-entry' | 'cz-police-report';

export type DeadlineStatus = 'ok' | 'due-soon' | 'overdue' | 'done';

export type Deadline = {
  kind: DeadlineKind;
  dueAt: Date;
  status: DeadlineStatus;
  doneAt: Date | null;
};

export interface ComplianceEngine {
  country: Country;
  /** Whether this engine's statutory duties apply to the given guest at all. */
  appliesTo(guest: { nationality: string }): boolean;
  /** Field checklist (required + informational flags) for the check-in form. */
  requiredFields(draft: GuestDraft, ctx: TenantCtx): FieldRequirement[];
  /** Full validation of a draft; returns ALL failures, never just the first. */
  validate(draft: GuestDraft, ctx: TenantCtx): Result<true, FieldError[]>;
  /** Statutory deadline clocks for a register entry, evaluated at the injected `now`. */
  deadlines(entry: RegisterEntry, ctx: TenantCtx & { now: Date }): Deadline[];
  /** Date (ISO `YYYY-MM-DD`) until which records must be retained, from the last entry date. */
  retentionDate(lastEntryDateISO: string): string;
}
