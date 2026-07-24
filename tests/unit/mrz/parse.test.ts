import { describe, expect, it } from 'vitest';
import { parseMrz, type DocumentReadResult, type MrzError } from '@/lib/mrz';
import { buildMrz, corrupt, type MrzFixtureFields } from '@/tests/fixtures/mrz/builder';

const NOW = new Date('2026-07-16T00:00:00Z');

// Official ICAO 9303 part 4 specimen (Utopia passport). Its composite check digit
// is 0 — confirmed by our own builder in the reproduction test below.
const SPECIMEN_LINE_1 = 'P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<';
const SPECIMEN_LINE_2 = 'L898902C36UTO7408122F1204159ZE184226B<<<<<10';
const SPECIMEN_TD3 = [SPECIMEN_LINE_1, SPECIMEN_LINE_2].join('\n');

const TD1_FIXTURE: MrzFixtureFields = {
  format: 'TD1',
  docType: 'ID',
  issuingState: 'D',
  docNumber: 'T22000129',
  nationality: 'D',
  birth: '640812',
  sex: 'M',
  expiry: '311031',
  primary: 'MUSTERMANN',
  secondary: ['ERIKA'],
  optional: 'AB123',
};

const TD2_FIXTURE: MrzFixtureFields = {
  format: 'TD2',
  issuingState: 'CZE',
  docNumber: '99000012',
  nationality: 'CZE',
  birth: '900229',
  sex: '<',
  expiry: '280715',
  primary: 'NOVAK',
  secondary: [],
  optional: 'X17',
};

const TD3_EMPTY_PERSONAL_FIXTURE: MrzFixtureFields = {
  format: 'TD3',
  issuingState: 'AUT',
  docNumber: 'P4366918',
  nationality: 'AUT',
  birth: '850623',
  sex: 'F',
  expiry: '330911',
  primary: 'BERGER',
  secondary: ['ANNA'],
  personalCheckAsFiller: true,
};

function unwrap(result: ReturnType<typeof parseMrz>): DocumentReadResult {
  if (!result.ok) throw new Error(`expected ok result, got ${result.error.code}`);
  return result.value;
}

function unwrapErr(result: ReturnType<typeof parseMrz>): MrzError {
  if (result.ok) throw new Error('expected error result, got a parsed document');
  return result.error;
}

describe('parseMrz TD3', () => {
  it('the fixture builder reproduces the ICAO specimen byte for byte', () => {
    expect(
      buildMrz({
        format: 'TD3',
        docType: 'P',
        issuingState: 'UTO',
        docNumber: 'L898902C3',
        nationality: 'UTO',
        birth: '740812',
        sex: 'F',
        expiry: '120415',
        primary: 'ERIKSSON',
        secondary: ['ANNA', 'MARIA'],
        optional: 'ZE184226B',
      }),
    ).toBe(SPECIMEN_TD3);
  });

  it('parses the ICAO specimen with all checks passing', () => {
    // No injected `now`: also exercises the default clock (stable until 2074).
    const doc = unwrap(parseMrz(SPECIMEN_TD3));
    expect(doc.format).toBe('TD3');
    expect(doc.raw).toEqual(SPECIMEN_TD3.split('\n'));
    expect(doc.fields).toEqual({
      documentType: 'P',
      issuingState: 'UTO',
      documentNumber: 'L898902C3',
      nationality: 'UTO',
      birthDate: { iso: '1974-08-12', raw: '740812' },
      expiryDate: { iso: '2012-04-15', raw: '120415' },
      sex: 'F',
      primaryIdentifier: 'ERIKSSON',
      secondaryIdentifiers: ['ANNA', 'MARIA'],
      optionalData: 'ZE184226B',
      personalNumber: 'ZE184226B',
    });
    expect(doc.checks).toEqual({
      documentNumber: 'pass',
      birthDate: 'pass',
      expiryDate: 'pass',
      composite: 'pass',
      personalNumber: 'pass',
    });
    expect(doc.valid).toBe(true);
  });

  it("reports an empty personal number with '<' check digit as not-applicable, still valid", () => {
    const doc = unwrap(parseMrz(buildMrz(TD3_EMPTY_PERSONAL_FIXTURE), { now: NOW }));
    expect(doc.fields.personalNumber).toBe('');
    expect(doc.fields.optionalData).toBe('');
    expect(doc.checks.personalNumber).toBe('not-applicable');
    expect(doc.valid).toBe(true);
  });

  it('fails the document-number check (and the composite covering it) on corruption', () => {
    const doc = unwrap(parseMrz(corrupt(SPECIMEN_TD3, 1, 0, 'X'), { now: NOW }));
    expect(doc.checks).toEqual({
      documentNumber: 'fail',
      birthDate: 'pass',
      expiryDate: 'pass',
      // The document number lies inside the composite zone, so composite fails too.
      composite: 'fail',
      personalNumber: 'pass',
    });
    expect(doc.valid).toBe(false);
  });

  it('fails only the composite check when unchecked optional data is corrupted', () => {
    // Personal number is empty with a '<' check digit, so its positions are covered
    // by the composite check alone.
    const mrz = corrupt(buildMrz(TD3_EMPTY_PERSONAL_FIXTURE), 1, 28, 'B');
    const doc = unwrap(parseMrz(mrz, { now: NOW }));
    expect(doc.checks).toEqual({
      documentNumber: 'pass',
      birthDate: 'pass',
      expiryDate: 'pass',
      composite: 'fail',
      personalNumber: 'not-applicable',
    });
    expect(doc.valid).toBe(false);
  });

  it('applies the sliding birth-century window at the now boundary', () => {
    const fixture = { ...TD3_EMPTY_PERSONAL_FIXTURE };
    const thisCentury = unwrap(parseMrz(buildMrz({ ...fixture, birth: '260101' }), { now: NOW }));
    expect(thisCentury.fields.birthDate.iso).toBe('2026-01-01');
    const lastCentury = unwrap(parseMrz(buildMrz({ ...fixture, birth: '270101' }), { now: NOW }));
    expect(lastCentury.fields.birthDate.iso).toBe('1927-01-01');
  });

  it('splits filler-heavy names into all identifiers', () => {
    const mrz = buildMrz({
      ...TD3_EMPTY_PERSONAL_FIXTURE,
      primary: 'MARTINEZ GOMEZ',
      secondary: ['MARIA', 'DEL CARMEN'],
    });
    const doc = unwrap(parseMrz(mrz, { now: NOW }));
    expect(doc.fields.primaryIdentifier).toBe('MARTINEZ GOMEZ');
    // Single '<' separates secondary identifiers, so 'DEL CARMEN' reads as two.
    expect(doc.fields.secondaryIdentifiers).toEqual(['MARIA', 'DEL', 'CARMEN']);
  });
});

describe('parseMrz TD1', () => {
  it('parses a builder-generated ID card with all checks passing', () => {
    const doc = unwrap(parseMrz(buildMrz(TD1_FIXTURE), { now: NOW }));
    expect(doc.format).toBe('TD1');
    expect(doc.fields).toEqual({
      documentType: 'ID',
      issuingState: 'DEU',
      documentNumber: 'T22000129',
      nationality: 'DEU',
      birthDate: { iso: '1964-08-12', raw: '640812' },
      expiryDate: { iso: '2031-10-31', raw: '311031' },
      sex: 'M',
      primaryIdentifier: 'MUSTERMANN',
      secondaryIdentifiers: ['ERIKA'],
      optionalData: 'AB123',
    });
    expect(doc.checks).toEqual({
      documentNumber: 'pass',
      birthDate: 'pass',
      expiryDate: 'pass',
      composite: 'pass',
    });
    expect(doc.checks.personalNumber).toBeUndefined();
    expect(doc.valid).toBe(true);
  });

  it('joins both optional-data fields when present', () => {
    const doc = unwrap(
      parseMrz(buildMrz({ ...TD1_FIXTURE, optional: 'AB123', optional2: 'ZZ9' }), { now: NOW }),
    );
    expect(doc.fields.optionalData).toBe('AB123 ZZ9');
  });

  it('fails the birth-date check (and the composite covering it) on corruption', () => {
    const doc = unwrap(parseMrz(corrupt(buildMrz(TD1_FIXTURE), 1, 0, '7'), { now: NOW }));
    expect(doc.checks).toEqual({
      documentNumber: 'pass',
      birthDate: 'fail',
      expiryDate: 'pass',
      composite: 'fail',
    });
    expect(doc.valid).toBe(false);
  });
});

describe('parseMrz TD2', () => {
  it('parses a builder-generated document with all checks passing', () => {
    const doc = unwrap(parseMrz(buildMrz(TD2_FIXTURE), { now: NOW }));
    expect(doc.format).toBe('TD2');
    expect(doc.fields).toEqual({
      documentType: 'I',
      issuingState: 'CZE',
      documentNumber: '99000012',
      nationality: 'CZE',
      birthDate: { iso: '1990-02-29', raw: '900229' },
      expiryDate: { iso: '2028-07-15', raw: '280715' },
      sex: 'X',
      primaryIdentifier: 'NOVAK',
      secondaryIdentifiers: [],
      optionalData: 'X17',
    });
    expect(doc.valid).toBe(true);
  });

  it('fails the expiry check (and the composite covering it) on corruption', () => {
    const doc = unwrap(parseMrz(corrupt(buildMrz(TD2_FIXTURE), 1, 21, '3'), { now: NOW }));
    expect(doc.checks).toEqual({
      documentNumber: 'pass',
      birthDate: 'pass',
      expiryDate: 'fail',
      composite: 'fail',
    });
    expect(doc.valid).toBe(false);
  });
});

describe('parseMrz input handling', () => {
  it('normalizes lowercase input', () => {
    const doc = unwrap(parseMrz(SPECIMEN_TD3.toLowerCase()));
    expect(doc.fields.primaryIdentifier).toBe('ERIKSSON');
    expect(doc.valid).toBe(true);
  });

  it('accepts CRLF, surrounding whitespace and blank lines', () => {
    const doc = unwrap(parseMrz(`  ${SPECIMEN_LINE_1}  \r\n${SPECIMEN_LINE_2}\r\n\r\n`));
    expect(doc.format).toBe('TD3');
    expect(doc.valid).toBe(true);
  });

  it('rejects a truncated 2-line MRZ with bad-length', () => {
    const error = unwrapErr(parseMrz(SPECIMEN_TD3.slice(0, -1)));
    expect(error.code).toBe('bad-length');
  });

  it('rejects a truncated 3-line MRZ with bad-length', () => {
    const error = unwrapErr(parseMrz(buildMrz(TD1_FIXTURE).slice(0, -1)));
    expect(error.code).toBe('bad-length');
  });

  it('rejects a single line with unknown-format', () => {
    const error = unwrapErr(parseMrz('P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<'));
    expect(error.code).toBe('unknown-format');
  });

  it('rejects empty input with unknown-format', () => {
    const error = unwrapErr(parseMrz(''));
    expect(error.code).toBe('unknown-format');
  });

  it('rejects out-of-charset characters with invalid-characters', () => {
    const error = unwrapErr(parseMrz(corrupt(SPECIMEN_TD3, 0, 0, '!')));
    expect(error.code).toBe('invalid-characters');
  });
});
