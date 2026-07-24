import { describe, expect, it } from 'vitest';
import { toGuestDetails } from '@/app/(dashboard)/[tenant]/register/guest-details';

// A full guests row including the fields that must NEVER reach the client
// (Hard Rule 2: raw MRZ / signature key stay server-side).
const fullGuestRow = {
  id: 'guest-1',
  tenantId: 'tenant-1',
  bookingId: 'booking-1',
  mrzRaw: 'P<AUTMUSTERMANN<<MAX<<<<<<<<<<<<<<<<<<<<<<<<',
  signatureObjectKey: 'signatures/tenant-1/guest-1.png',
  documentType: 'passport',
  documentNumber: 'X1234567',
  issuingState: 'AUT',
  nationality: 'AUT',
  lastName: 'Mustermann',
  firstName: 'Max',
  birthDate: '1990-01-01',
  gender: 'maennlich',
  addressStreet: 'Hauptstraße 1',
  addressCity: 'Wien',
  addressPostalCode: '1010',
  addressCountry: 'AT',
  arrivalDate: '2026-07-01',
  departureDate: '2026-07-10',
  actualDepartureDate: null,
  visaNumber: null,
  purposeCode: null,
  meldezettelRequired: false,
  confirmedDespiteChecksum: true,
  arrivalAt: new Date('2026-07-01T10:00:00Z'),
  registeredAt: new Date('2026-07-01T10:05:00Z'),
  checkedOutAt: null,
  createdAt: new Date('2026-07-01T10:00:00Z'),
  updatedAt: new Date('2026-07-01T10:05:00Z'),
};

describe('toGuestDetails', () => {
  it('never exposes mrzRaw, signatureObjectKey, or ids even when fed a full row', () => {
    const details = toGuestDetails(fullGuestRow, [{ name: 'Mia Mustermann', birthDate: '2015-05-05' }]);
    const keys = Object.keys(details);
    for (const forbidden of ['mrzRaw', 'signatureObjectKey', 'tenantId', 'id', 'bookingId']) {
      expect(keys).not.toContain(forbidden);
    }
    expect(JSON.stringify(details)).not.toContain(fullGuestRow.mrzRaw);
    expect(JSON.stringify(details)).not.toContain(fullGuestRow.signatureObjectKey);
  });

  it('maps whitelisted fields and serializes timestamps to ISO strings', () => {
    const details = toGuestDetails(fullGuestRow, [{ name: 'Mia Mustermann', birthDate: '2015-05-05' }]);
    expect(details.lastName).toBe('Mustermann');
    expect(details.gender).toBe('maennlich');
    expect(details.confirmedDespiteChecksum).toBe(true);
    expect(details.arrivalAt).toBe('2026-07-01T10:00:00.000Z');
    expect(details.registeredAt).toBe('2026-07-01T10:05:00.000Z');
    expect(details.checkedOutAt).toBeNull();
    expect(details.coTravelers).toEqual([{ name: 'Mia Mustermann', birthDate: '2015-05-05' }]);
  });
});
