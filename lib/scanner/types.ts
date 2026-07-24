/**
 * Document scanning abstraction for guest self-check-in (task 2.5). The
 * commercial SDK decision (2.5a — Regula / BlinkID / Dynamsoft) is a blocked
 * human task; every implementation plugs in behind this interface.
 *
 * CONTRACT (Hard Rule 2): a scanner returns extracted FIELDS and raw MRZ text
 * only. Document images never leave the device — the interface has no way to
 * express an image, by design.
 */
import type { Result } from '@/lib/result';

export type ScannedDocument = {
  /** Raw MRZ lines as read, for server-side re-validation (Hard Rule 3). */
  mrzRaw: string;
  /** ICAO document-type code (first character, e.g. 'P', 'I'). */
  documentCode: string;
  documentNumber: string;
  /** ISO 3166-1 alpha-3 issuing state. */
  issuingState: string;
  /** ISO 3166-1 alpha-3 nationality. */
  nationality: string;
  lastName: string;
  firstName: string;
  /** ISO date, or null when the MRZ birth date was implausible. */
  birthDate: string | null;
  /** False when any MRZ check digit failed — the wizard falls back to manual entry. */
  checksumValid: boolean;
};

export type ScanError = { code: 'unreadable' | 'unsupported'; message: string };

export type ScanInput = {
  /** MRZ text (mock scanner / hardware readers). Camera SDKs will add their own input. */
  mrzText?: string;
};

export interface DocumentScanner {
  readonly name: string;
  scan(input: ScanInput): Promise<Result<ScannedDocument, ScanError>>;
}
