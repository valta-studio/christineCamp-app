// Password-reset link email — requester-language content, link included.
import { describe, expect, it } from 'vitest';
import { localeFromCookieHeader } from '@/i18n/config';
import { resetPasswordEmail } from '@/lib/reset-password-email';

const LINK =
  'http://localhost:3000/api/auth/reset-password/secret-token?callbackURL=%2Freset-password';

function build(locale: 'de' | 'cs' | 'en') {
  return resetPasswordEmail({ to: ['owner@example.com'], locale, link: LINK });
}

describe('resetPasswordEmail', () => {
  it('body carries the reset link', async () => {
    const mail = await build('en');
    expect(mail.to).toEqual(['owner@example.com']);
    expect(mail.text).toContain(LINK);
    expect(mail.subject).toContain('CampReg');
  });

  it('renders an HTML part with the link as a button', async () => {
    const mail = await build('en');
    expect(mail.html).toBeDefined();
    expect(mail.html).toContain(`href="${LINK.replaceAll('&', '&amp;')}"`);
  });

  it('is translated per locale', async () => {
    expect((await build('de')).subject).toContain('zurücksetzen');
    expect((await build('cs')).subject).toContain('hesla');
  });
});

describe('localeFromCookieHeader', () => {
  it('reads NEXT_LOCALE from a cookie header', () => {
    expect(localeFromCookieHeader('NEXT_LOCALE=de')).toBe('de');
    expect(localeFromCookieHeader('a=1; NEXT_LOCALE=cs; b=2')).toBe('cs');
  });

  it('falls back to the default locale', () => {
    expect(localeFromCookieHeader(undefined)).toBe('en');
    expect(localeFromCookieHeader(null)).toBe('en');
    expect(localeFromCookieHeader('')).toBe('en');
    expect(localeFromCookieHeader('NEXT_LOCALE=sk')).toBe('en');
    expect(localeFromCookieHeader('OTHER=de')).toBe('en');
  });
});
