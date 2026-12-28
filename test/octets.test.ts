import { describe, expect, it } from 'vitest';
import { UuidConstraintError, uuidFormat, UuidSyntaxError, type UuidFormat } from '../src/index.js';
import { STANDARD } from './support.js';

/**
 * A text held as its octets, ASCII or UTF-8, is read as the string it encodes: the same UUID,
 * or the same refusal with the same reason and index. Octets that encode no text are refused as
 * any other, and an octet beyond ASCII is never a digit nor a hyphen.
 */
const VALID = 'f81d4fae-7dec-11d0-a765-00a0c91e6bf6';
const V1 = 'c232ab00-9414-11ec-b3c8-9f6bdeced846';
const V7 = '017f22e2-79b0-7cc3-98c4-dc0c0c07398f';
const V7_ONLY = uuidFormat({ versions: [7] });
const ANY = uuidFormat();

const TEXTS: readonly string[] = [
  VALID,
  VALID.toUpperCase(),
  'F81d4FAE-7dEc-11D0-a765-00A0c91E6bF6',
  '00000000-0000-0000-0000-000000000000',
  'ffffffff-ffff-ffff-ffff-ffffffffffff',
  V1,
  V7,
  '',
  'f81d4fae',
  'f81d4fae-',
  `${VALID}0`,
  `${VALID}\n`,
  `${VALID}é`,
  `${VALID}𝟏`,
  'f81d4fae7dec-11d0-a765-00a0c91e6bf6',
  'f81d4fae‐7dec-11d0-a765-00a0c91e6bf6',
  '1-2-3-4-5',
  `{${VALID}}`,
  `urn:uuid:${VALID}`,
  ` ${VALID}`,
  `１${VALID.slice(1)}`,
  'f81d4fae-7dec-11d0-a765-00a0c91e6bf١',
  'f81d4fae-7dec-11d0-ａ765-00a0c91e6bf6',
  'f81d4fae-7dec-11d0-a765-00a0c91e6b𝟏',
  'f81d4fae-7dec-11d0-a765-00a0c91e6bf𝟏',
  `é${VALID.slice(1)}`,
  `\u0000${VALID.slice(1)}`,
];

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function ascii(text: string): Uint8Array {
  return Uint8Array.from(text, (character) => character.charCodeAt(0));
}

/** What `parse` came to: the UUID, or the constraint, or the reason and index. */
function outcome(parse: () => string): string {
  try {
    return `value ${parse()}`;
  } catch (e) {
    if (e instanceof UuidConstraintError) {
      return `constraint ${e.constraint}`;
    }
    if (e instanceof UuidSyntaxError) {
      return `syntax ${e.reason} ${String(e.index)}`;
    }
    throw e;
  }
}

function refusalOf(parse: () => unknown): unknown {
  try {
    parse();
  } catch (e) {
    return e;
  }
  return undefined;
}

describe('a UUID read from the octets of its text', () => {
  it.each(TEXTS)('reads the octets of %j as the string they encode', (text) => {
    const octets = utf8(text);
    const expected = outcome(() => STANDARD.read(text));
    const accepted = expected.startsWith('value');
    expect([
      outcome(() => STANDARD.read(octets)),
      outcome(() => ANY.read(octets)),
      STANDARD.tryRead(octets),
      STANDARD.isValid(octets),
      ANY.tryRead(octets),
      ANY.isValid(octets),
    ]).toEqual([
      expected,
      expected,
      STANDARD.tryRead(text),
      accepted,
      STANDARD.tryRead(text),
      accepted,
    ]);
  });

  it.each(TEXTS)(
    'a format with options judges the octets of %j as it judges the string',
    (text) => {
      const octets = utf8(text);
      expect([
        outcome(() => V7_ONLY.read(octets)),
        V7_ONLY.tryRead(octets),
        V7_ONLY.isValid(octets),
      ]).toEqual([outcome(() => V7_ONLY.read(text)), V7_ONLY.tryRead(text), V7_ONLY.isValid(text)]);
    },
  );

  it('answers the text in lower case, which is the UUID', () => {
    expect(STANDARD.read(ascii(VALID.toUpperCase()))).toBe(VALID);
  });

  it('reads a view of a larger array as its own text, and indexes a refusal into the view', () => {
    const buffer = ascii(`{"id":"${V1}00"}`);
    const from = 7;
    expect([
      STANDARD.read(buffer.subarray(from, from + 36)),
      outcome(() => STANDARD.read(buffer.subarray(from, from + 9))),
      outcome(() => STANDARD.read(buffer.subarray(from, from + 37))),
      outcome(() => STANDARD.read(buffer.subarray(from, from))),
      outcome(() => STANDARD.read(buffer.subarray(from - 1, from + 35))),
      outcome(() => STANDARD.read(buffer)),
    ]).toEqual([
      V1,
      'syntax LENGTH 9',
      'syntax LENGTH 36',
      'syntax LENGTH 0',
      'syntax DIGIT 0',
      'syntax DIGIT 0',
    ]);
  });

  it('does not keep the array', () => {
    const octets = ascii(VALID);
    const uuid = STANDARD.read(octets);
    octets.fill(0x30);
    expect(uuid).toBe(VALID);
  });

  it('refuses octets that encode no text where they stand', () => {
    const at = (index: number, ...octets: number[]): Uint8Array => {
      const out = Array.from(ascii(VALID));
      out.splice(index, 1, ...octets);
      return Uint8Array.from(out);
    };
    expect([
      outcome(() => STANDARD.read(at(0, 0xff))),
      outcome(() => STANDARD.read(at(8, 0xff))),
      outcome(() => STANDARD.read(at(35, 0xc0))),
      outcome(() => STANDARD.read(Uint8Array.from([...ascii(VALID), 0xff]))),
      outcome(() => STANDARD.read(Uint8Array.from([...ascii(VALID), 0xed, 0xa0, 0x80]))),
      // An overlong encoding of a hyphen, where a hyphen belongs, is no hyphen.
      outcome(() => STANDARD.read(at(8, 0xc0, 0xad))),
    ]).toEqual([
      'syntax DIGIT 0',
      'syntax SEPARATOR 8',
      'syntax DIGIT 35',
      'syntax LENGTH 36',
      'syntax LENGTH 36',
      'syntax SEPARATOR 8',
    ]);
  });

  it('judges every octet in every place as the character of its value', () => {
    // The string of the same values, each octet a character at its own index, is what the scan
    // of a string judges: an octet whose low seven bits are a digit's or a hyphen's is neither.
    const differing: string[] = [];
    const octets = ascii(VALID);
    for (let at = 0; at < octets.length; at++) {
      const kept = octets[at] ?? 0;
      for (let value = 0; value <= 0xff; value++) {
        octets[at] = value;
        const text = String.fromCharCode(...octets);
        const expected = outcome(() => STANDARD.read(text));
        const answered = outcome(() => STANDARD.read(octets));
        if (
          answered !== expected ||
          STANDARD.isValid(octets) !== STANDARD.isValid(text) ||
          STANDARD.tryRead(octets) !== STANDARD.tryRead(text)
        ) {
          differing.push(`${String(value)} at ${String(at)}: ${answered}, expected ${expected}`);
        }
      }
      octets[at] = kept;
    }
    expect(differing).toEqual([]);
  });

  it('a refusal by a constraint names the option and holds no UUID', () => {
    const refusal = refusalOf(() => V7_ONLY.read(ascii(V1.toUpperCase())));
    expect(refusal).toEqual(new UuidConstraintError('VERSIONS'));
    expect(refusal).not.toHaveProperty('uuid');
  });

  it.each<readonly [string, Uint8Array, string]>([
    ['short', ascii('f81d4fae'), 'expected 36 octets, found 8'],
    ['none', new Uint8Array(0), 'expected 36 octets, found 0'],
    ['long', ascii(`${VALID}${'0'.repeat(100)}`), 'expected 36 octets, found 136'],
    ['beyond ASCII', utf8('\u00e981d4fae'), 'expected a hexadecimal digit at index 0'],
    ['a line of a log', ascii('f81d4fae\n[INFO] "forged"'), 'expected a hyphen at index 8'],
    ['no UTF-8', Uint8Array.from([0xff, 0x00]), 'expected a hexadecimal digit at index 0'],
  ])(
    'the message of a refusal of octets, %s, states the index or the length alone',
    (_name, octets, message) => {
      expect(refusalOf(() => STANDARD.read(octets))).toEqual(
        expect.objectContaining({ name: 'UuidSyntaxError', message }),
      );
    },
  );

  const notOctets: readonly (readonly [string, unknown])[] = [
    ['an array of numbers', Array.from(ascii(VALID))],
    ['an ArrayBuffer', ascii(VALID).buffer],
    ['a DataView', new DataView(ascii(VALID).buffer)],
    ['a Uint16Array', Uint16Array.from(ascii(VALID))],
    ['a Uint8ClampedArray', Uint8ClampedArray.from(ascii(VALID))],
  ];

  it.each(notOctets)('%s is no text: read refuses it with a TypeError', (_name, value) => {
    const reads: readonly UuidFormat['read'][] = [STANDARD.read, ANY.read];
    expect(reads.map((read) => refusalOf(() => read(value as Uint8Array)))).toEqual([
      new TypeError('text must be a string or a Uint8Array'),
      new TypeError('text must be a string or a Uint8Array'),
    ]);
  });

  it.each(notOctets)('%s is no text to the forms that do not throw', (_name, value) => {
    const given = value as Uint8Array;
    expect([
      STANDARD.tryRead(given),
      STANDARD.isValid(given),
      ANY.tryRead(given),
      ANY.isValid(given),
    ]).toEqual([undefined, false, undefined, false]);
  });
});
