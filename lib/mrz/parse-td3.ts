import { allChecksPass, checkStatus, verifyCheckDigit } from './check-digit';
import {
  decodeBirthDate,
  decodeExpiryDate,
  decodeSex,
  normalizeCountry,
  parseName,
  stripFillers,
} from './fields';
import type { CheckStatus, DocumentReadResult } from './types';

/** TD3 (2 × 44, passports) per ICAO 9303 part 4. Caller guarantees line lengths. */
export function parseTd3(line1: string, line2: string, now: Date): DocumentReadResult {
  const documentNumber = line2.slice(0, 9);
  const birthRaw = line2.slice(13, 19);
  const expiryRaw = line2.slice(21, 27);
  const personalNumberRaw = line2.slice(28, 42);
  const personalNumberDigit = line2.slice(42, 43);

  // The personal-number check digit may be '<' when the field is unused
  // (ICAO 9303-4 note j): there is no digit to verify, so we report
  // 'not-applicable' rather than 'pass'. The composite check still covers
  // these positions, so corruption there is not silently accepted.
  const personalNumber: CheckStatus =
    personalNumberDigit === '<'
      ? 'not-applicable'
      : checkStatus(verifyCheckDigit(personalNumberRaw, personalNumberDigit));

  const checks = {
    documentNumber: checkStatus(verifyCheckDigit(documentNumber, line2.slice(9, 10))),
    birthDate: checkStatus(verifyCheckDigit(birthRaw, line2.slice(19, 20))),
    expiryDate: checkStatus(verifyCheckDigit(expiryRaw, line2.slice(27, 28))),
    composite: checkStatus(
      verifyCheckDigit(
        line2.slice(0, 10) + line2.slice(13, 20) + line2.slice(21, 43),
        line2.slice(43, 44),
      ),
    ),
    personalNumber,
  };

  const { primaryIdentifier, secondaryIdentifiers } = parseName(line1.slice(5));

  return {
    format: 'TD3',
    raw: [line1, line2],
    fields: {
      documentType: stripFillers(line1.slice(0, 2)),
      issuingState: normalizeCountry(line1.slice(2, 5)),
      documentNumber: stripFillers(documentNumber),
      nationality: normalizeCountry(line2.slice(10, 13)),
      birthDate: decodeBirthDate(birthRaw, now),
      expiryDate: decodeExpiryDate(expiryRaw),
      sex: decodeSex(line2.slice(20, 21)),
      primaryIdentifier,
      secondaryIdentifiers,
      optionalData: stripFillers(personalNumberRaw),
      personalNumber: stripFillers(personalNumberRaw),
    },
    checks,
    valid: allChecksPass(Object.values(checks)),
  };
}
