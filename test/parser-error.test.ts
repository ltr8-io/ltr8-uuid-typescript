import { describe, expect, it } from 'vitest';
import {
  isUuidParserError,
  parseUuid,
  UuidConstraintError,
  uuidFromBytes,
  uuidParser,
  UuidSyntaxError,
  type UuidParserError,
} from '../src/index.js';

/**
 * `UuidParserError` is every kind of refusal a parse throws, and `isUuidParserError` tells it
 * from anything else thrown.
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
  const versions = uuidParser({ versions: [7] });

  it('is true of what every raising read throws, of each kind', () => {
    const thrown: Readonly<Record<string, unknown>> = {
      'parseUuid(text)': thrownBy(() => parseUuid(SHORT)),
      'parseUuid(octets)': thrownBy(() => parseUuid(octets(SHORT))),
      'parser.parse(text), of syntax': thrownBy(() => versions.parse(SHORT)),
      'parser.parse(octets), of syntax': thrownBy(() => versions.parse(octets(SHORT))),
      'parser.parse(text), of a constraint': thrownBy(() => versions.parse(V4)),
      'parser.parse(octets), of a constraint': thrownBy(() => versions.parse(octets(V4))),
    };
    const kinds = Object.fromEntries(
      Object.entries(thrown).map(([read, e]) => [
        read,
        isUuidParserError(e) ? kindOf(e) : 'no UuidParserError',
      ]),
    );
    expect(kinds).toEqual({
      'parseUuid(text)': 'syntax LENGTH',
      'parseUuid(octets)': 'syntax LENGTH',
      'parser.parse(text), of syntax': 'syntax LENGTH',
      'parser.parse(octets), of syntax': 'syntax LENGTH',
      'parser.parse(text), of a constraint': 'constraint VERSIONS',
      'parser.parse(octets), of a constraint': 'constraint VERSIONS',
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
      thrownBy(() => uuidParser({ variants: [] })),
      thrownBy(() => uuidFromBytes(new Uint8Array(15))),
      thrownBy(() => parseUuid(1 as unknown as string)),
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
