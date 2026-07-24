'use server';

import { cookies } from 'next/headers';
import { z } from 'zod';
import { LOCALE_COOKIE, LOCALES } from './config';

const LocaleSchema = z.enum(LOCALES);

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

/**
 * Sets the UI language for this browser. A per-browser preference cookie —
 * no tenant data, no auth required (the login page needs it too), so it
 * deliberately bypasses the mutate() pipeline and audit log.
 */
export async function setLocale(rawLocale: unknown): Promise<void> {
  const parsed = LocaleSchema.safeParse(rawLocale);
  if (!parsed.success) return;

  const store = await cookies();
  store.set(LOCALE_COOKIE, parsed.data, {
    maxAge: ONE_YEAR_SECONDS,
    path: '/',
    sameSite: 'lax',
    httpOnly: true,
  });
}
