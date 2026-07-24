// Register CSV export (task 1.8, CSV half — UNL is blocked on the official
// spec, see lib/ubyport/README.md). Pure formatting: the statutory field
// REQUIREMENTS live in lib/compliance; these are the register columns per
// country in export order.

export type ExportGuest = {
  lastName: string;
  firstName: string;
  birthDate: string;
  gender: string | null;
  nationality: string;
  documentType: string;
  documentNumber: string;
  addressStreet: string | null;
  addressCity: string | null;
  addressPostalCode: string | null;
  addressCountry: string | null;
  arrivalDate: string;
  departureDate: string | null;
  actualDepartureDate: string | null;
  visaNumber: string | null;
  purposeCode: string | null;
  registeredAt: Date | null;
  coTravelers: Array<{ name: string; birthDate: string }>;
};

const AT_COLUMNS = [
  'last_name',
  'first_name',
  'birth_date',
  'gender',
  'nationality',
  'document_type',
  'document_number',
  'address_street',
  'address_city',
  'address_postal_code',
  'address_country',
  'arrival_date',
  'departure_date',
  'actual_departure_date',
  'registered_at',
  'co_travelers',
] as const;

const CZ_COLUMNS = [
  'last_name',
  'first_name',
  'birth_date',
  'nationality',
  'document_number',
  'visa_number',
  'purpose_code',
  'address_street',
  'address_city',
  'address_postal_code',
  'address_country',
  'arrival_date',
  'departure_date',
  'actual_departure_date',
  'registered_at',
  'co_travelers',
] as const;

/** RFC 4180 field quoting. */
export function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** UTF-8 BOM + CRLF CSV document (RFC 4180); shared by all CSV exports. */
export function buildCsvDocument(header: readonly string[], rows: string[][]): string {
  const lines = [header.join(','), ...rows.map((r) => r.map(csvField).join(','))];
  return '﻿' + lines.join('\r\n') + '\r\n';
}

function rowValues(guest: ExportGuest, columns: readonly string[]): string[] {
  const coTravelers = guest.coTravelers.map((c) => `${c.name} (${c.birthDate})`).join('; ');
  const map: Record<string, string> = {
    last_name: guest.lastName,
    first_name: guest.firstName,
    birth_date: guest.birthDate,
    gender: guest.gender ?? '',
    nationality: guest.nationality,
    document_type: guest.documentType,
    document_number: guest.documentNumber,
    address_street: guest.addressStreet ?? '',
    address_city: guest.addressCity ?? '',
    address_postal_code: guest.addressPostalCode ?? '',
    address_country: guest.addressCountry ?? '',
    arrival_date: guest.arrivalDate,
    departure_date: guest.departureDate ?? '',
    actual_departure_date: guest.actualDepartureDate ?? '',
    visa_number: guest.visaNumber ?? '',
    purpose_code: guest.purposeCode ?? '',
    registered_at: guest.registeredAt?.toISOString() ?? '',
    co_travelers: coTravelers,
  };
  return columns.map((c) => map[c] ?? '');
}

/** UTF-8 BOM so Excel opens umlauts/háčky correctly. CRLF line ends per RFC 4180. */
export function buildRegisterCsv(country: 'AT' | 'CZ', guests: ExportGuest[]): string {
  const columns = country === 'AT' ? AT_COLUMNS : CZ_COLUMNS;
  return buildCsvDocument(
    columns,
    guests.map((g) => rowValues(g, columns)),
  );
}
