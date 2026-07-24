import { err, ok, type Result } from '@/lib/result';
import { parseTd1 } from './parse-td1';
import { parseTd2 } from './parse-td2';
import { parseTd3 } from './parse-td3';
import type { DocumentReadResult, MrzError } from './types';

export type {
  CheckStatus,
  DocumentReadResult,
  MrzDate,
  MrzError,
  MrzErrorCode,
  MrzFormat,
  MrzSex,
} from './types';
export { checkDigit, verifyCheckDigit } from './check-digit';

const MRZ_CHARSET = /^[A-Z0-9<]+$/;

export function parseMrz(
  input: string,
  opts?: { now?: Date },
): Result<DocumentReadResult, MrzError> {
  const lines = input
    .split(/\r?\n/)
    .map((line) => line.trim().toUpperCase())
    .filter((line) => line !== '');

  const badLine = lines.find((line) => !MRZ_CHARSET.test(line));
  if (badLine !== undefined) {
    return err({
      code: 'invalid-characters',
      message: `MRZ lines may only contain A-Z, 0-9 and '<': ${JSON.stringify(badLine)}`,
    });
  }

  const now = opts?.now ?? new Date();
  // Line lengths are validated below, so slicing the concatenation yields exact
  // lines without `T | undefined` indexing.
  const joined = lines.join('');

  if (lines.length === 3) {
    if (lines.every((line) => line.length === 30)) {
      return ok(parseTd1(joined.slice(0, 30), joined.slice(30, 60), joined.slice(60), now));
    }
    return err({ code: 'bad-length', message: 'TD1 requires 3 lines of exactly 30 characters' });
  }

  if (lines.length === 2) {
    if (lines.every((line) => line.length === 36)) {
      return ok(parseTd2(joined.slice(0, 36), joined.slice(36), now));
    }
    if (lines.every((line) => line.length === 44)) {
      return ok(parseTd3(joined.slice(0, 44), joined.slice(44), now));
    }
    return err({
      code: 'bad-length',
      message: '2-line MRZs must be 36 (TD2) or 44 (TD3) characters per line',
    });
  }

  return err({
    code: 'unknown-format',
    message: `cannot infer MRZ format from ${lines.length} line(s)`,
  });
}
