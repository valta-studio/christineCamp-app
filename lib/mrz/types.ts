export type MrzFormat = 'TD1' | 'TD2' | 'TD3';

export type CheckStatus = 'pass' | 'fail' | 'not-applicable';

export type MrzSex = 'M' | 'F' | 'X';

/** A YYMMDD MRZ date; `iso` is null when the raw value is not a plausible date. */
export type MrzDate = { iso: string | null; raw: string };

export type DocumentReadResult = {
  format: MrzFormat;
  /** Normalized MRZ lines as parsed (uppercase, trimmed). */
  raw: string[];
  fields: {
    documentType: string;
    issuingState: string;
    documentNumber: string;
    nationality: string;
    birthDate: MrzDate;
    expiryDate: MrzDate;
    sex: MrzSex;
    primaryIdentifier: string;
    secondaryIdentifiers: string[];
    optionalData: string;
    /** TD3 only. */
    personalNumber?: string;
  };
  checks: {
    documentNumber: CheckStatus;
    birthDate: CheckStatus;
    expiryDate: CheckStatus;
    composite: CheckStatus;
    /** TD3 only. */
    personalNumber?: CheckStatus;
  };
  /** True when every applicable check passed ('not-applicable' does not count against it). */
  valid: boolean;
};

export type MrzErrorCode = 'unknown-format' | 'bad-length' | 'invalid-characters';

export type MrzError = { code: MrzErrorCode; message: string };
