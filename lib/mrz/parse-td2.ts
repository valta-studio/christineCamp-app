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

/** TD2 (2 × 36) per ICAO 9303 part 6. Caller guarantees line lengths. */
export function parseTd2(line1: string, line2: string, now: Date): DocumentReadResult {
  const documentNumber = line2.slice(0, 9);
  const birthRaw = line2.slice(13, 19);
  const expiryRaw = line2.slice(21, 27);

  const checks = {
    documentNumber: checkStatus(verifyCheckDigit(documentNumber, line2.slice(9, 10))),
    birthDate: checkStatus(verifyCheckDigit(birthRaw, line2.slice(19, 20))),
    expiryDate: checkStatus(verifyCheckDigit(expiryRaw, line2.slice(27, 28))),
    composite: checkStatus(
      verifyCheckDigit(
        line2.slice(0, 10) + line2.slice(13, 20) + line2.slice(21, 35),
        line2.slice(35, 36),
      ),
    ),
  };

  const { primaryIdentifier, secondaryIdentifiers } = parseName(line1.slice(5));

  return {
    format: 'TD2',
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
      optionalData: stripFillers(line2.slice(28, 35)),
    },
    checks,
    valid: allChecksPass(Object.values(checks)),
  };
}
