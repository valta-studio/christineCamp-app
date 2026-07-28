// Tenant notification settings: recipient resolution for compliance alerts.
import { describe, expect, it } from 'vitest';
import { resolveAlertRecipients } from '@/jobs/recipients';

const members = ['owner@camp.at', 'Manager@camp.at'];

describe('resolveAlertRecipients', () => {
  it('defaults to enabled when no notification settings exist', () => {
    expect(resolveAlertRecipients('at-missing-register', undefined, members)).toEqual([
      'owner@camp.at',
      'manager@camp.at',
    ]);
  });

  it('defaults to enabled when the specific kind is unset', () => {
    expect(
      resolveAlertRecipients('cz-escalation', { atMissingRegister: false }, members),
    ).toEqual(['owner@camp.at', 'manager@camp.at']);
  });

  it('suppresses only the disabled kind', () => {
    const notifications = { atMissingRegister: false, czEscalation: true };
    expect(resolveAlertRecipients('at-missing-register', notifications, members)).toBeNull();
    expect(resolveAlertRecipients('cz-escalation', notifications, members)).not.toBeNull();
  });

  it('suppresses cz-escalation when disabled', () => {
    expect(resolveAlertRecipients('cz-escalation', { czEscalation: false }, members)).toBeNull();
  });

  it('merges extra recipients after the member audience', () => {
    expect(
      resolveAlertRecipients(
        'at-missing-register',
        { extraRecipients: ['rezeption@camp.at'] },
        members,
      ),
    ).toEqual(['owner@camp.at', 'manager@camp.at', 'rezeption@camp.at']);
  });

  it('dedupes case-insensitively against member emails', () => {
    expect(
      resolveAlertRecipients(
        'at-missing-register',
        { extraRecipients: ['MANAGER@camp.at', 'rezeption@camp.at'] },
        members,
      ),
    ).toEqual(['owner@camp.at', 'manager@camp.at', 'rezeption@camp.at']);
  });

  it('handles empty extras and empty member lists', () => {
    expect(
      resolveAlertRecipients('at-missing-register', { extraRecipients: [] }, members),
    ).toEqual(['owner@camp.at', 'manager@camp.at']);
    expect(
      resolveAlertRecipients('at-missing-register', { extraRecipients: ['a@b.cz'] }, []),
    ).toEqual(['a@b.cz']);
  });
});
