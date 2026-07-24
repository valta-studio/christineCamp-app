import { describe, expect, it } from 'vitest';
import type { ExportGuest } from '@/lib/export/csv';
import { buildRegisterCsv } from '@/lib/export/csv';

const guest = (overrides: Partial<ExportGuest>): ExportGuest => ({
  lastName: 'MUSTERMANN',
  firstName: 'ERIKA',
  birthDate: '1985-03-15',
  gender: 'weiblich',
  nationality: 'DEU',
  documentType: 'P',
  documentNumber: 'C01X00T47',
  addressStreet: 'Musterweg 1',
  addressCity: 'Berlin',
  addressPostalCode: '10115',
  addressCountry: 'Deutschland',
  arrivalDate: '2026-07-01',
  departureDate: '2026-07-05',
  actualDepartureDate: null,
  visaNumber: null,
  purposeCode: null,
  registeredAt: new Date('2026-07-01T10:00:00.000Z'),
  coTravelers: [],
  ...overrides,
});

describe('buildRegisterCsv', () => {
  it('AT golden file matches byte for byte', () => {
    const csv = buildRegisterCsv('AT', [
      guest({ coTravelers: [{ name: 'MUSTERMANN MAX', birthDate: '2015-06-01' }] }),
    ]);
    const expected =
      '﻿' +
      'last_name,first_name,birth_date,gender,nationality,document_type,document_number,' +
      'address_street,address_city,address_postal_code,address_country,arrival_date,' +
      'departure_date,actual_departure_date,registered_at,co_travelers\r\n' +
      'MUSTERMANN,ERIKA,1985-03-15,weiblich,DEU,P,C01X00T47,Musterweg 1,Berlin,10115,' +
      'Deutschland,2026-07-01,2026-07-05,,2026-07-01T10:00:00.000Z,' +
      'MUSTERMANN MAX (2015-06-01)\r\n';
    expect(csv).toBe(expected);
  });

  it('CZ golden file includes visa and purpose columns', () => {
    const csv = buildRegisterCsv('CZ', [
      guest({ gender: null, visaNumber: 'V123', purposeCode: 'ZZZ-1' }),
    ]);
    const expected =
      '﻿' +
      'last_name,first_name,birth_date,nationality,document_number,visa_number,purpose_code,' +
      'address_street,address_city,address_postal_code,address_country,arrival_date,' +
      'departure_date,actual_departure_date,registered_at,co_travelers\r\n' +
      'MUSTERMANN,ERIKA,1985-03-15,DEU,C01X00T47,V123,ZZZ-1,Musterweg 1,Berlin,10115,' +
      'Deutschland,2026-07-01,2026-07-05,,2026-07-01T10:00:00.000Z,\r\n';
    expect(csv).toBe(expected);
  });

  it('starts with the UTF-8 BOM', () => {
    expect(buildRegisterCsv('AT', []).charCodeAt(0)).toBe(0xfeff);
  });

  it('quotes fields containing commas and doubles quotes (RFC 4180)', () => {
    const csv = buildRegisterCsv('AT', [
      guest({ addressStreet: 'Weg 1, Haus "B"', coTravelers: [] }),
    ]);
    expect(csv).toContain('"Weg 1, Haus ""B"""');
  });
});
