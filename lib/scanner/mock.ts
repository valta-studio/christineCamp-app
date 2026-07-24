/**
 * Mock DocumentScanner: parses pasted/typed MRZ text with the in-house ICAO
 * 9303 parser. Stands in until the commercial SDK is licensed (2.5a); also
 * the implementation e2e tests run against. Pure TS — safe in client bundles.
 */
import { parseMrz } from '@/lib/mrz';
import { err, ok } from '@/lib/result';
import type { DocumentScanner, ScanInput } from './types';

export const mockScanner: DocumentScanner = {
  name: 'mock-mrz',

  async scan(input: ScanInput) {
    if (!input.mrzText?.trim()) {
      return err({ code: 'unreadable' as const, message: 'No MRZ text provided' });
    }
    const parsed = parseMrz(input.mrzText);
    if (!parsed.ok) {
      return err({ code: 'unreadable' as const, message: parsed.error.message });
    }
    const doc = parsed.value;
    return ok({
      mrzRaw: doc.raw.join('\n'),
      documentCode: doc.fields.documentType,
      documentNumber: doc.fields.documentNumber,
      issuingState: doc.fields.issuingState,
      nationality: doc.fields.nationality,
      lastName: doc.fields.primaryIdentifier,
      firstName: doc.fields.secondaryIdentifiers.join(' '),
      birthDate: doc.fields.birthDate.iso,
      checksumValid: doc.valid,
    });
  },
};

/**
 * Scanner registry. The commercial SDK (2.5a) registers here once licensed;
 * until then every environment gets the mock.
 */
export function getDocumentScanner(): DocumentScanner {
  return mockScanner;
}
