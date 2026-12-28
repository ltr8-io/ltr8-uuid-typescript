import { describe, expect, it } from 'vitest';
import {
  isUuidParserError,
  UuidConstraintError,
  uuidFormat,
  uuidFromBytes,
  UuidSyntaxError,
  type UuidParserError,
} from '../src/index.js';
import { halvesOf, STANDARD } from './support.js';

/**
 * `UuidParserError` is every kind of refusal the library's own refusals throw, of a read and of a
 * write, and `isUuidParserError` tells it from anything else thrown.
 */

const V4 = '0f8fad5b-d9cb-469f-a165-70867728950e';
const SHORT = '0f8fad5b-d9cb-469f-a165-70867728950';

/** What `read` threw, or a failure where it threw nothing. */
function thrownBy(read: () => unknown): unknown {
  try {
    read();
  } catch (e) {
    return e;
  }
  throw new Error('the read threw nothing');
}

/** The kind of a refusal, by a switch over the union that names each kind. */
function kindOf(e: UuidParserError): string {
  if (e instanceof UuidSyntaxError) return `syntax ${e.reason}`;
  if (e instanceof UuidConstraintError) return `constraint ${e.constraint}`;
  // A minor version may add a kind, so a caller keeps this arm.
  return 'another kind';
}

describe('isUuidParserError', () => {
  const octets = (text: string): Uint8Array => new TextEncoder().encode(text);
  const versions = uuidFormat({ versions: [7] });
  const [most, least] = halvesOf(V4);

  it('is true of what every read and write that throws throws, of each kind', () => {
    const thrown: Readonly<Record<string, unknown>> = {
      'read(text)': thrownBy(() => STANDARD.read(SHORT)),
      'read(octets)': thrownBy(() => STANDARD.read(octets(SHORT))),
      'format.read(text), of syntax': thrownBy(() => versions.read(SHORT)),
      'format.read(octets), of syntax': thrownBy(() => versions.read(octets(SHORT))),
      'format.read(text), of a constraint': thrownBy(() => versions.read(V4)),
      'format.read(octets), of a constraint': thrownBy(() => versions.read(octets(V4))),
      'format.writeString, of syntax': thrownBy(() => versions.writeString(SHORT)),
      'format.write, of a constraint': thrownBy(() => versions.write(STANDARD.read(V4))),
      'format.writeParts, of a constraint': thrownBy(() => versions.writeParts(most, least)),
    };
    const kinds = Object.fromEntries(
      Object.entries(thrown).map(([read, e]) => [
        read,
        isUuidParserError(e) ? kindOf(e) : 'no UuidParserError',
      ]),
    );
    expect(kinds).toEqual({
      'read(text)': 'syntax LENGTH',
      'read(octets)': 'syntax LENGTH',
      'format.read(text), of syntax': 'syntax LENGTH',
      'format.read(octets), of syntax': 'syntax LENGTH',
      'format.read(text), of a constraint': 'constraint VERSIONS',
      'format.read(octets), of a constraint': 'constraint VERSIONS',
      'format.writeString, of syntax': 'syntax LENGTH',
      'format.write, of a constraint': 'constraint VERSIONS',
      'format.writeParts, of a constraint': 'constraint VERSIONS',
    });
  });

  it('is true of each kind made directly, and each keeps its host class', () => {
    const syntax = new UuidSyntaxError('DIGIT', 0, 'x');
    const constraint = new UuidConstraintError('VARIANTS');
    expect(isUuidParserError(syntax)).toBe(true);
    expect(isUuidParserError(constraint)).toBe(true);
    expect(syntax).toBeInstanceOf(SyntaxError);
    expect(constraint).toBeInstanceOf(RangeError);
  });

  it('is false of every other error and of what is no error', () => {
    const others: readonly unknown[] = [
      new Error('x'),
      new SyntaxError('x'),
      new RangeError('x'),
      new TypeError('x'),
      thrownBy(() => uuidFormat({ variants: [] })),
      thrownBy(() => uuidFromBytes(new Uint8Array(15))),
      thrownBy(() => STANDARD.read(1 as unknown as string)),
      thrownBy(() => STANDARD.read(V4, 0, 37)),
      thrownBy(() => STANDARD.writeParts(-1n, 0n)),
      Object.assign(new RangeError('x'), { name: 'UuidConstraintError', constraint: 'VARIANTS' }),
      { name: 'UuidSyntaxError', reason: 'DIGIT', index: 0 },
      undefined,
      null,
      0,
      'UuidSyntaxError',
      UuidSyntaxError,
    ];
    expect(others.filter((e) => isUuidParserError(e))).toEqual([]);
  });
});
