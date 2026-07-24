// Self-consistent MRZ fixture builder: computes every check digit (including the
// composite) from structured fields, so tests can corrupt exactly one character
// to make exactly the targeted check fail.
import { checkDigit } from '@/lib/mrz/check-digit';

export type MrzFixtureFields = {
  format: 'TD1' | 'TD2' | 'TD3';
  /** Defaults to 'P' for TD3 and 'I' for TD1/TD2. */
  docType?: string;
  issuingState: string;
  docNumber: string;
  nationality: string;
  /** YYMMDD */
  birth: string;
  sex: 'M' | 'F' | '<';
  /** YYMMDD */
  expiry: string;
  primary: string;
  secondary?: string[];
  /** TD1 optional data 1 / TD2 optional data / TD3 personal number. */
  optional?: string;
  /** TD1 optional data 2. */
  optional2?: string;
  /** TD3 only: emit '<' instead of a computed personal-number check digit. */
  personalCheckAsFiller?: boolean;
};

export function buildMrz(fields: MrzFixtureFields): string {
  switch (fields.format) {
    case 'TD1':
      return buildTd1(fields);
    case 'TD2':
      return buildTd2(fields);
    case 'TD3':
      return buildTd3(fields);
  }
}

/** Replaces the character at `pos` (0-indexed) of line `lineIdx` with `char`. */
export function corrupt(mrz: string, lineIdx: number, pos: number, char: string): string {
  return mrz
    .split('\n')
    .map((line, index) =>
      index === lineIdx ? line.slice(0, pos) + char + line.slice(pos + 1) : line,
    )
    .join('\n');
}

const pad = (value: string, length: number): string => value.padEnd(length, '<');

function nameField(fields: MrzFixtureFields, length: number): string {
  const primary = fields.primary.replace(/ /g, '<');
  const secondary = (fields.secondary ?? []).map((name) => name.replace(/ /g, '<')).join('<');
  return pad(`${primary}<<${secondary}`, length);
}

function buildTd1(f: MrzFixtureFields): string {
  const doc = pad(f.docNumber, 9);
  const line1 =
    pad(f.docType ?? 'I', 2) +
    pad(f.issuingState, 3) +
    doc +
    checkDigit(doc) +
    pad(f.optional ?? '', 15);
  const head =
    f.birth +
    checkDigit(f.birth) +
    f.sex +
    f.expiry +
    checkDigit(f.expiry) +
    pad(f.nationality, 3) +
    pad(f.optional2 ?? '', 11);
  const composite = checkDigit(
    line1.slice(5, 30) + head.slice(0, 7) + head.slice(8, 15) + head.slice(18, 29),
  );
  return [line1, head + composite, nameField(f, 30)].join('\n');
}

function buildTd2(f: MrzFixtureFields): string {
  const line1 = pad(f.docType ?? 'I', 2) + pad(f.issuingState, 3) + nameField(f, 31);
  const doc = pad(f.docNumber, 9);
  const head =
    doc +
    checkDigit(doc) +
    pad(f.nationality, 3) +
    f.birth +
    checkDigit(f.birth) +
    f.sex +
    f.expiry +
    checkDigit(f.expiry) +
    pad(f.optional ?? '', 7);
  const composite = checkDigit(head.slice(0, 10) + head.slice(13, 20) + head.slice(21, 35));
  return [line1, head + composite].join('\n');
}

function buildTd3(f: MrzFixtureFields): string {
  const line1 = pad(f.docType ?? 'P', 2) + pad(f.issuingState, 3) + nameField(f, 39);
  const doc = pad(f.docNumber, 9);
  const personal = pad(f.optional ?? '', 14);
  const personalDigit = f.personalCheckAsFiller ? '<' : checkDigit(personal);
  const head =
    doc +
    checkDigit(doc) +
    pad(f.nationality, 3) +
    f.birth +
    checkDigit(f.birth) +
    f.sex +
    f.expiry +
    checkDigit(f.expiry) +
    personal +
    personalDigit;
  const composite = checkDigit(head.slice(0, 10) + head.slice(13, 20) + head.slice(21, 43));
  return [line1, head + composite].join('\n');
}
