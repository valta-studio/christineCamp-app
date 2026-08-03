// Task 2.5: pre-arrival link email — tenant-language content, link included.
import { describe, expect, it } from 'vitest';
import { localeForCountry } from '@/i18n/config';
import { precheckinLinkEmail } from '@/lib/precheckin-email';

const LINK = 'http://localhost:3000/c/aaaabbbbccccddddeeeeffff00001111.secret-secret-secret';

function build(locale: 'de' | 'cs' | 'en') {
  return precheckinLinkEmail({
    to: ['guest@example.com'],
    locale,
    tenantName: 'Camping Wachau',
    bookingLabel: 'Parcel 12',
    arrivalDate: '2026-07-20',
    link: LINK,
  });
}

describe('precheckinLinkEmail', () => {
  it('body carries the link, booking label and arrival date', async () => {
    const mail = await build('en');
    expect(mail.to).toEqual(['guest@example.com']);
    expect(mail.text).toContain(LINK);
    expect(mail.text).toContain('Parcel 12');
    expect(mail.text).toContain('Jul 20, 2026');
    expect(mail.subject).toContain('Camping Wachau');
  });

  it('formats the arrival date in the mail locale, not raw ISO', async () => {
    expect((await build('de')).text).toContain('20.07.2026');
    expect((await build('cs')).text).toContain('20. 7. 2026');
    expect((await build('en')).text).not.toContain('2026-07-20');
  });

  it('renders an HTML part with the link as a button', async () => {
    const mail = await build('en');
    expect(mail.html).toBeDefined();
    expect(mail.html).toContain(`href="${LINK}"`);
    // the raw link line is promoted to a button, so subject copy leads the card
    expect(mail.html).toContain('Camping Wachau');
  });

  it('follows the tenant country language: AT → de, CZ → cs', async () => {
    expect(localeForCountry('AT')).toBe('de');
    expect(localeForCountry('CZ')).toBe('cs');
    expect((await build('de')).subject).toContain('Anreise');
    expect((await build('cs')).subject).toContain('příjezdem');
  });
});
