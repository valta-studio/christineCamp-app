/**
 * Tourist-tax engine (task 2.6) — pure calculation over effective-dated rate
 * periods. Statutory *rates and exemptions vary per Gemeinde/obec*, so they
 * are tenant configuration (tax_rates table), not hardcoded country rules;
 * the engine only implements the shared mechanics: per-person-night charging,
 * effective-dating, and age exemptions.
 */
import { ageOnDate, eachDateISO } from '@/lib/time';

export type TaxRatePeriod = {
  /** First night covered (inclusive), ISO date. */
  validFrom: string;
  /** Last night covered (inclusive), ISO date; null = until superseded. */
  validTo: string | null;
  /** Per taxable person-night, in the currency's minor unit. */
  amountCents: number;
  /** Persons younger than this on the night are exempt; null = no age exemption. */
  exemptUnderAge: number | null;
};

export type StayTaxInput = {
  /** First night, ISO date. */
  arrivalDate: string;
  /** Checkout day (exclusive night boundary), ISO date. */
  departureDate: string;
  /** Everyone in the party: the registered guest plus co-travelers. */
  persons: { birthDate: string }[];
};

export type StayTaxResult = {
  nights: number;
  personNights: number;
  taxablePersonNights: number;
  exemptPersonNights: number;
  /** Person-nights that fell on dates with NO configured rate — charged 0 and flagged. */
  unratedPersonNights: number;
  totalCents: number;
};

/**
 * The rate period covering a night. Overlapping periods resolve to the one
 * with the latest validFrom (a newer decree supersedes the older one).
 */
export function rateForNight(rates: TaxRatePeriod[], nightISO: string): TaxRatePeriod | null {
  let match: TaxRatePeriod | null = null;
  for (const rate of rates) {
    if (nightISO < rate.validFrom) continue;
    if (rate.validTo !== null && nightISO > rate.validTo) continue;
    if (match === null || rate.validFrom > match.validFrom) match = rate;
  }
  return match;
}

/** Per-stay tax over the configured rate periods. Night-by-night so rate changes mid-stay bill correctly. */
export function calculateStayTax(stay: StayTaxInput, rates: TaxRatePeriod[]): StayTaxResult {
  const nights = eachDateISO(stay.arrivalDate, stay.departureDate);
  const result: StayTaxResult = {
    nights: nights.length,
    personNights: nights.length * stay.persons.length,
    taxablePersonNights: 0,
    exemptPersonNights: 0,
    unratedPersonNights: 0,
    totalCents: 0,
  };

  for (const night of nights) {
    const rate = rateForNight(rates, night);
    for (const person of stay.persons) {
      if (rate === null) {
        result.unratedPersonNights += 1;
        continue;
      }
      const exempt =
        rate.exemptUnderAge !== null && ageOnDate(person.birthDate, night) < rate.exemptUnderAge;
      if (exempt) {
        result.exemptPersonNights += 1;
      } else {
        result.taxablePersonNights += 1;
        result.totalCents += rate.amountCents;
      }
    }
  }
  return result;
}
