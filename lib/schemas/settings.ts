import { z } from 'zod';

// One schema per legal form: tenant site-identity settings per country.

export const AtSettingsSchema = z.object({
  gemeinde: z.string().trim().max(200).default(''),
  meldebehoerde: z.string().trim().max(200).default(''),
});

export const CzSettingsSchema = z.object({
  idub: z.string().trim().max(50).default(''),
  zkratka: z.string().trim().max(50).default(''),
  okres: z.string().trim().max(100).default(''),
});
