// Tenant notification settings: server-side validation.
import { describe, expect, it } from 'vitest';
import { NotificationSettingsSchema } from '@/lib/schemas/settings';

describe('NotificationSettingsSchema', () => {
  it('accepts a full valid payload', () => {
    const parsed = NotificationSettingsSchema.parse({
      atMissingRegister: false,
      extraRecipients: ['front-desk@camp.at'],
    });
    expect(parsed).toEqual({ atMissingRegister: false, extraRecipients: ['front-desk@camp.at'] });
  });

  it('does not inject defaults for absent booleans (undefined must mean enabled)', () => {
    const parsed = NotificationSettingsSchema.parse({ extraRecipients: [] });
    expect('atMissingRegister' in parsed).toBe(false);
    expect('czEscalation' in parsed).toBe(false);
  });

  it('rejects invalid email addresses', () => {
    expect(
      NotificationSettingsSchema.safeParse({ extraRecipients: ['not-an-email'] }).success,
    ).toBe(false);
  });

  it('trims, lowercases and dedupes recipients', () => {
    const parsed = NotificationSettingsSchema.parse({
      extraRecipients: ['  Front-Desk@Camp.AT ', 'front-desk@camp.at'],
    });
    expect(parsed.extraRecipients).toEqual(['front-desk@camp.at']);
  });

  it('caps the recipient list at 20', () => {
    const many = Array.from({ length: 21 }, (_, i) => `user${i}@camp.cz`);
    expect(NotificationSettingsSchema.safeParse({ extraRecipients: many }).success).toBe(false);
  });

  it('strips unknown keys', () => {
    const parsed = NotificationSettingsSchema.parse({ czEscalation: true, gemeinde: 'Wien' });
    expect(parsed).toEqual({ czEscalation: true });
  });
});
