import { z } from 'zod';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const AT_GENDERS = [
  'maennlich',
  'weiblich',
  'divers',
  'inter',
  'offen',
  'keine_angabe',
] as const;

export const DOCUMENT_TYPES = ['passport', 'id_card', 'residence_permit', 'visa', 'other'] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export function isDocumentType(value: string): value is DocumentType {
  return (DOCUMENT_TYPES as readonly string[]).includes(value);
}

/**
 * ICAO 9303 document-type codes (first character) → app document type.
 * P = passport, I = ID card, A/C = other official documents (residence
 * permits, crew cards), V = visa.
 */
export function documentTypeFromMrz(code: string): DocumentType {
  switch (code.trim().charAt(0).toUpperCase()) {
    case 'P':
      return 'passport';
    case 'I':
      return 'id_card';
    case 'A':
    case 'C':
      return 'residence_permit';
    case 'V':
      return 'visa';
    default:
      return 'other';
  }
}

/**
 * Normalises any stored document-type into a known enum key for display and
 * editing. Check-in stores the enum, but legacy or raw-MRZ values (e.g. 'P',
 * 'ID') can exist; those are mapped the same way check-in maps them, so the UI
 * shows a translated title instead of falling back to the bare code.
 */
export function documentTypeLabel(value: string): DocumentType {
  return isDocumentType(value) ? value : documentTypeFromMrz(value);
}

export const CoTravelerSchema = z.object({
  name: z.string().trim().min(1),
  birthDate: z.string().regex(ISO_DATE),
});

// One schema per legal form (CLAUDE.md convention): the reception check-in.
export const CheckInSchema = z.object({
  // set when the check-in was started from a booking row; links the guest
  bookingId: z.string().uuid().nullish(),
  // set when confirming a pending self-check-in: the existing guests row to
  // complete (registered_at) instead of inserting a duplicate register entry
  guestId: z.string().uuid().nullish(),
  mrzRaw: z.string().trim().min(1).nullish(),
  documentType: z.enum(DOCUMENT_TYPES),
  documentNumber: z.string().trim().min(1),
  issuingState: z.string().trim().nullish(),
  nationality: z.string().trim().length(3).toUpperCase(),
  lastName: z.string().trim().min(1),
  firstName: z.string().trim().min(1),
  birthDate: z.string().regex(ISO_DATE),
  gender: z.enum(AT_GENDERS).nullish(),
  addressStreet: z.string().trim().nullish(),
  addressCity: z.string().trim().nullish(),
  addressPostalCode: z.string().trim().nullish(),
  addressCountry: z.string().trim().nullish(),
  arrivalDate: z.string().regex(ISO_DATE),
  departureDate: z.string().regex(ISO_DATE).nullish(),
  visaNumber: z.string().trim().nullish(),
  purposeCode: z.string().trim().nullish(),
  signatureDataUrl: z
    .string()
    .startsWith('data:image/png;base64,')
    .max(4 * 1024 * 1024)
    .nullish(),
  confirmedDespiteChecksum: z.boolean().default(false),
  coTravelers: z.array(CoTravelerSchema).default([]),
});

export type CheckInInput = z.input<typeof CheckInSchema>;
export type CheckInData = z.output<typeof CheckInSchema>;

/**
 * Register-entry correction (dashboard edit). Same statutory fields as the
 * check-in, minus the capture-only inputs: the original MRZ scan, the guest
 * signature and the checksum confirmation are never touched by an edit.
 */
export const GuestUpdateSchema = CheckInSchema.omit({
  bookingId: true,
  guestId: true,
  mrzRaw: true,
  signatureDataUrl: true,
  confirmedDespiteChecksum: true,
}).extend({
  guestId: z.string().uuid(),
});

export type GuestUpdateInput = z.input<typeof GuestUpdateSchema>;
