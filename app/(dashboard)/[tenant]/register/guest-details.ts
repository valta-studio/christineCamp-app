// Whitelist mapper for the guest details modal. The guests table carries raw
// MRZ text and the signature object key (Hard Rule 2) — this module is the
// single place that decides which fields may cross to the client, and the
// unit test in tests/unit/guest-details.test.ts pins that list.

export type GuestDetailsSource = {
  documentType: string;
  documentNumber: string;
  issuingState: string | null;
  nationality: string;
  lastName: string;
  firstName: string;
  birthDate: string;
  gender: string | null;
  addressStreet: string | null;
  addressCity: string | null;
  addressPostalCode: string | null;
  addressCountry: string | null;
  arrivalDate: string;
  departureDate: string | null;
  actualDepartureDate: string | null;
  visaNumber: string | null;
  purposeCode: string | null;
  meldezettelRequired: boolean;
  confirmedDespiteChecksum: boolean;
  arrivalAt: Date;
  registeredAt: Date | null;
  checkedOutAt: Date | null;
};

export type GuestDetails = Omit<
  GuestDetailsSource,
  'arrivalAt' | 'registeredAt' | 'checkedOutAt'
> & {
  arrivalAt: string;
  registeredAt: string | null;
  checkedOutAt: string | null;
  coTravelers: Array<{ name: string; birthDate: string }>;
};

export function toGuestDetails(
  guest: GuestDetailsSource,
  coTravelers: Array<{ name: string; birthDate: string }>,
): GuestDetails {
  return {
    documentType: guest.documentType,
    documentNumber: guest.documentNumber,
    issuingState: guest.issuingState,
    nationality: guest.nationality,
    lastName: guest.lastName,
    firstName: guest.firstName,
    birthDate: guest.birthDate,
    gender: guest.gender,
    addressStreet: guest.addressStreet,
    addressCity: guest.addressCity,
    addressPostalCode: guest.addressPostalCode,
    addressCountry: guest.addressCountry,
    arrivalDate: guest.arrivalDate,
    departureDate: guest.departureDate,
    actualDepartureDate: guest.actualDepartureDate,
    visaNumber: guest.visaNumber,
    purposeCode: guest.purposeCode,
    meldezettelRequired: guest.meldezettelRequired,
    confirmedDespiteChecksum: guest.confirmedDespiteChecksum,
    arrivalAt: guest.arrivalAt.toISOString(),
    registeredAt: guest.registeredAt?.toISOString() ?? null,
    checkedOutAt: guest.checkedOutAt?.toISOString() ?? null,
    coTravelers: coTravelers.map((t) => ({ name: t.name, birthDate: t.birthDate })),
  };
}
