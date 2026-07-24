import { allChecksPass, checkStatus, verifyCheckDigit } from './check-digit';
import {
  decodeBirthDate,
  decodeExpiryDate,
  decodeSex,
  normalizeCountry,
  parseName,
  stripFillers,
} from './fields';
import type { DocumentReadResult } from './types';

/** TD1 (3 × 30, ID cards) per ICAO 9303 part 5. Caller guarantees line lengths. */
export function parseTd1(
  line1: string,
  line2: string,
  line3: string,
  now: Date,
): DocumentReadResult {
  const documentNumber = line1.slice(5, 14);
  const optional1 = line1.slice(15, 30);
  const birthRaw = line2.slice(0, 6);
  const expiryRaw = line2.slice(8, 14);
  const optional2 = line2.slice(18, 29);

  const checks = {
    documentNumber: checkStatus(verifyCheckDigit(documentNumber, line1.slice(14, 15))),
    birthDate: checkStatus(verifyCheckDigit(birthRaw, line2.slice(6, 7))),
    expiryDate: checkStatus(verifyCheckDigit(expiryRaw, line2.slice(14, 15))),
    composite: checkStatus(
      verifyCheckDigit(
        line1.slice(5, 30) + line2.slice(0, 7) + line2.slice(8, 15) + line2.slice(18, 29),
        line2.slice(29, 30),
      ),
    ),
  };

  const { primaryIdentifier, secondaryIdentifiers } = parseName(line3);
  const optionalData = [stripFillers(optional1), stripFillers(optional2)]
    .filter((part) => part !== '')
    .join(' ');

  return {
    format: 'TD1',
    raw: [line1, line2, line3],
    fields: {
      documentType: stripFillers(line1.slice(0, 2)),
      issuingState: normalizeCountry(line1.slice(2, 5)),
      documentNumber: stripFillers(documentNumber),
      nationality: normalizeCountry(line2.slice(15, 18)),
      birthDate: decodeBirthDate(birthRaw, now),
      expiryDate: decodeExpiryDate(expiryRaw),
      sex: decodeSex(line2.slice(7, 8)),
      primaryIdentifier,
      secondaryIdentifiers,
      optionalData,
    },
    checks,
    valid: allChecksPass(Object.values(checks)),
  };
}
