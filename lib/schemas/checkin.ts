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

export const CoTravelerSchema = z.object({
  name: z.string().trim().min(1),
  birthDate: z.string().regex(ISO_DATE),
});

// One schema per legal form (CLAUDE.md convention): the reception check-in.
export const CheckInSchema = z.object({
  mrzRaw: z.string().trim().min(1).nullish(),
  documentType: z.string().trim().min(1),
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
