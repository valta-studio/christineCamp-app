// Shape returned by getBookingDetails (bookings/actions.ts). Lives in a plain
// module because 'use server' files may only export async functions.
// Timestamps are ISO strings; the dialog formats them in the tenant timezone.

export type BookingDetailsGuest = {
  id: string;
  lastName: string;
  firstName: string;
  nationality: string;
  documentType: string;
  documentNumber: string;
  birthDate: string;
  registered: boolean;
  coTravelers: Array<{ name: string; birthDate: string }>;
};

export type BookingDetails = {
  reservationNumber: string | null;
  label: string;
  arrivalDate: string;
  departureDate: string | null;
  partySize: number | null;
  /** Expected local time of arrival as HH:MM(:SS), or null. */
  arrivalTime: string | null;
  status: 'expected' | 'arrived' | 'cancelled';
  source: string;
  guestName: string | null;
  guestPhone: string | null;
  guestEmail: string | null;
  note: string | null;
  accommodationTypes: string[];
  arrivedAt: string | null;
  createdAt: string;
  hasLink: boolean;
  linkSentAt: string | null;
  linkExpiresAt: string | null;
  guests: BookingDetailsGuest[];
};
