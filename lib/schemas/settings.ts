import { z } from 'zod';

// One schema per legal form: tenant site-identity settings per country.

// Country-agnostic settings, merged into both country schemas (the update
// action picks exactly one schema and zod strips unknown keys).
const SharedSettingsSchema = z.object({
  // OPTIONAL, not .default([]) — updateTenantSettings merges {...before, ...input},
  // so a defaulted empty array would wipe a saved list on any identity-only save.
  accommodationTypes: z
    .array(z.string().trim().min(1).max(100))
    .max(50)
    .transform((arr) => [...new Set(arr)])
    .optional(),
});

export const AtSettingsSchema = SharedSettingsSchema.extend({
  gemeinde: z.string().trim().max(200).default(''),
  meldebehoerde: z.string().trim().max(200).default(''),
});

export const CzSettingsSchema = SharedSettingsSchema.extend({
  idub: z.string().trim().max(50).default(''),
  zkratka: z.string().trim().max(50).default(''),
  okres: z.string().trim().max(100).default(''),
});
