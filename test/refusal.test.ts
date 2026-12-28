import { describe, expect, it } from 'vitest';
import { uuidFormat, type UuidFormat } from '../src/index.js';
import { refusalOf, refusalThrown, STANDARD, type Refusal } from './support.js';

/**
 * Every read of a format refuses a text exactly where `read` does, and `read` refuses it for the
 * same reason at the same index, or the same constraint, of a string and of its octets, whole and
 * as a range of a larger text, its index into the whole text.
 */

/** What each read answered of `text`, as `read`'s refusal, or the text and the halves read. */
function everyRead(format: UuidFormat, text: string | Uint8Array): readonly unknown[] {
  const read = refusalOf(format, text);
  const quiet = format.tryRead(text);
  return [
    read,
    quiet === undefined ? undefined : 'read',
    format.isValid(text),
    refusalThrown(() => format.readString(text)),
    format.tryReadString(text) === undefined ? undefined : 'read',
    refusalThrown(() => format.readValue(text, (most, least) => [most, least])),
    format.tryReadValue(text, (most, least) => [most, least]) === undefined ? undefined : 'read',
  ];
}

/** What each read answers where `read` refuses with `refused`, or reads. */
function agreed(refused: Refusal | undefined): readonly unknown[] {
  return refused === undefined
    ? [undefined, 'read', true, undefined, 'read', undefined, 'read']
    : [refused, undefined, false, refused, undefined, refused, undefined];
}

/** `text` inside a larger one, two units or two octets before it and three after. */
function within(text: string | Uint8Array): readonly [string | Uint8Array, number, number] {
  return typeof text === 'string'
    ? [`xy${text}0-0`, 2, 2 + text.length]
    : [Uint8Array.from([0x78, 0x79, ...text, 0x30, 0x2d, 0x30]), 2, 2 + text.length];
}

/** The refusal of a range: the same, its index moved by where the range starts. */
function moved(refused: Refusal | undefined, by: number): Refusal | undefined {
  return refused === undefined || !('index' in refused)
    ? refused
    : { reason: refused.reason, index: refused.index + by };
}

/** A generator of 32-bit numbers from a fixed seed, so that a failure repeats. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return (mixed ^ (mixed >>> 14)) >>> 0;
  };
}

const DIGITS = Array.from('0123456789abcdefABCDEF');

/**
 * What is put where it does not belong: a hyphen, a letter past `f`, punctuation of the other
 * forms, a control, digits of other scripts, a character outside the Basic Multilingual Plane
 * and the halves of a pair alone.
 */
const STRAY: readonly string[] = [
  '-',
  'g',
  'G',
  ' ',
  '{',
  '}',
  ':',
  '\u0000',
  '\u007f',
  'é',
  '١',
  '１',
  '\u{1d7d8}',
  '\ud83d',
  '\ude00',
];

/** The digit that holds the variant, of each of the four variants. */
const VARIANT_DIGITS = Array.from('0789abcef');

/**
 * Texts near a UUID's: a UUID of any variant and version, and two in three of them with a
 * character replaced, put in or left out, or cut short, or with more after.
 */
function texts(seed: number, count: number): string[] {
  const next = seeded(seed);
  const below = (limit: number): number => next() % limit;
  const drawn = (pool: readonly string[]): string => pool[below(pool.length)] ?? '0';
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const units: string[] = [];
    for (let at = 0; at < 36; at++) {
      const separator = at === 8 || at === 13 || at === 18 || at === 23;
      units.push(separator ? '-' : at === 19 ? drawn(VARIANT_DIGITS) : drawn(DIGITS));
    }
    for (let change = below(3); change > 0; change--) {
      const at = below(units.length + 1);
      switch (below(6)) {
        case 0:
          units.splice(at, 1, drawn(STRAY));
          break;
        case 1:
          units.splice(at, 0, drawn(STRAY));
          break;
        case 2:
          units.splice(at, 0, drawn(DIGITS));
          break;
        case 3:
          units.splice(at, 1);
          break;
        case 4:
          units.length = at;
          break;
        default:
          units.push(drawn(DIGITS), drawn(STRAY));
      }
    }
    out.push(units.join(''));
  }
  return out;
}

/** The text with each unit outside printable ASCII as its number, for the name of a failure. */
function shown(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    out +=
      unit >= 0x20 && unit <= 0x7e ? text.charAt(i) : `\\u${unit.toString(16).padStart(4, '0')}`;
  }
  return `"${out}"`;
}

/** The text as octets: UTF-8, a half of a pair alone as the three octets of its number. */
function octetsOf(text: string): Uint8Array {
  const out: number[] = [];
  for (const character of text) {
    const point = character.codePointAt(0) ?? 0;
    if (point < 0x80) {
      out.push(point);
    } else if (point < 0x800) {
      out.push(0xc0 | (point >> 6), 0x80 | (point & 0x3f));
    } else if (point < 0x10000) {
      out.push(0xe0 | (point >> 12), 0x80 | ((point >> 6) & 0x3f), 0x80 | (point & 0x3f));
    } else {
      out.push(
        0xf0 | (point >> 18),
        0x80 | ((point >> 12) & 0x3f),
        0x80 | ((point >> 6) & 0x3f),
        0x80 | (point & 0x3f),
      );
    }
  }
  return Uint8Array.from(out);
}

const NIL = '00000000-0000-0000-0000-000000000000';
const V4 = '919108f7-52d1-4320-9bac-f847db4148a8';
const V7 = '017f22e2-79b0-7cc3-98c4-dc0c0c07398f';

describe('the reads of the format of no option', () => {
  it('agree with read, of a string and of octets, whole and as a range', () => {
    let refused = 0;
    let read = 0;
    for (const text of texts(1, 20000)) {
      for (const given of [text, octetsOf(text)]) {
        const named = `${typeof given === 'string' ? 'string' : 'octets'} ${shown(text)}`;
        const answered = refusalOf(STANDARD, given);
        expect(everyRead(STANDARD, given), named).toEqual(agreed(answered));
        const [larger, from, to] = within(given);
        expect(refusalOf(STANDARD, larger, from, to), `${named} within`).toEqual(
          moved(answered, from),
        );
        expect(STANDARD.isValid(larger, from, to), `${named} within`).toBe(answered === undefined);
        if (answered === undefined) {
          read++;
        } else {
          refused++;
        }
      }
    }
    // The texts drawn are of both kinds, so that neither half of the claim is held by none.
    expect(refused).toBeGreaterThan(5000);
    expect(read).toBeGreaterThan(5000);
  });

  it('state an index with every reason, that of the length among them', () => {
    const answers = [
      refusalOf(STANDARD, ''),
      refusalOf(STANDARD, V4.slice(0, 35)),
      refusalOf(STANDARD, `${V4}0`),
      refusalOf(STANDARD, V4.replace('-', '0')),
      refusalOf(STANDARD, `${V4.slice(0, 35)}g`),
    ];
    expect(answers).toEqual([
      { reason: 'LENGTH', index: 0 },
      { reason: 'LENGTH', index: 35 },
      { reason: 'LENGTH', index: 36 },
      { reason: 'SEPARATOR', index: 8 },
      { reason: 'DIGIT', index: 35 },
    ]);
  });

  it('count what they were given: units of a string, octets of an array', () => {
    // Every character before a refusal is ASCII, so the two count alike up to it: a character
    // of two units and four octets is refused where it stands, and is past the length after.
    const first = `\u{1d7d8}${V4.slice(2)}`;
    expect(refusalOf(STANDARD, first)).toEqual({ reason: 'DIGIT', index: 0 });
    expect(refusalOf(STANDARD, octetsOf(first))).toEqual({ reason: 'DIGIT', index: 0 });
    const longer = `${V4}\u{1d7d8}`;
    expect(refusalOf(STANDARD, longer)).toEqual({ reason: 'LENGTH', index: 36 });
    expect(refusalOf(STANDARD, octetsOf(longer))).toEqual({ reason: 'LENGTH', index: 36 });
    // A view is read as its own text, and the index is into the view.
    const within = octetsOf(`xy${V4.slice(0, 20)}z${V4.slice(21)}0-0`).subarray(2, 38);
    expect(refusalOf(STANDARD, within)).toEqual({ reason: 'DIGIT', index: 20 });
    // A range of the larger array is read as the range, and the index is into the array.
    const larger = octetsOf(`xy${V4.slice(0, 20)}z${V4.slice(21)}0-0`);
    expect(refusalOf(STANDARD, larger, 2, 38)).toEqual({ reason: 'DIGIT', index: 22 });
  });
});

describe('the reads of a format with options', () => {
  const FORMATS: readonly (readonly [string, UuidFormat])[] = [
    ['no option', uuidFormat()],
    ['variants: [IETF]', uuidFormat({ variants: ['IETF'] })],
    [
      'variants: [NCS_COMPATIBLE, RESERVED_FUTURE]',
      uuidFormat({ variants: ['NCS_COMPATIBLE', 'RESERVED_FUTURE'] }),
    ],
    ['versions: [4]', uuidFormat({ versions: [4] })],
    ['versions: [1, 6, 7]', uuidFormat({ versions: [1, 6, 7] })],
    [
      'variants: [IETF, MICROSOFT_COMPATIBLE], versions: [0, 15]',
      uuidFormat({ variants: ['IETF', 'MICROSOFT_COMPATIBLE'], versions: [0, 15] }),
    ],
  ];

  it('agree with read, of a string and of octets, whole and as a range', () => {
    const constraints = new Set<string>();
    for (const text of texts(2, 2500)) {
      for (const given of [text, octetsOf(text)]) {
        for (const [options, format] of FORMATS) {
          const named = `${options}: ${typeof given === 'string' ? 'string' : 'octets'} ${shown(text)}`;
          const answered = refusalOf(format, given);
          expect(everyRead(format, given), named).toEqual(agreed(answered));
          const [larger, from, to] = within(given);
          expect(refusalOf(format, larger, from, to), `${named} within`).toEqual(
            moved(answered, from),
          );
          if (answered !== undefined && 'constraint' in answered) {
            constraints.add(answered.constraint);
          }
        }
      }
    }
    expect([...constraints].sort()).toEqual(['VARIANTS', 'VERSIONS']);
  });

  it('read as the format of no option where no option is set', () => {
    const any = uuidFormat();
    for (const text of texts(3, 2000)) {
      expect(refusalOf(any, text), shown(text)).toEqual(refusalOf(STANDARD, text));
    }
  });

  it('name the option alone where the text is a UUID', () => {
    const upper = V4.toUpperCase();
    const byVersion = refusalOf(uuidFormat({ versions: [7] }), upper);
    expect(byVersion).toEqual({ constraint: 'VERSIONS' });
    expect(refusalOf(uuidFormat({ versions: [7] }), octetsOf(upper))).toEqual(byVersion);
    // The variant is judged first, and `versions` refuses a UUID that has no version.
    expect(refusalOf(uuidFormat({ variants: ['IETF'], versions: [7] }), NIL)).toEqual({
      constraint: 'VARIANTS',
    });
    expect(refusalOf(uuidFormat({ versions: [7] }), NIL)).toEqual({ constraint: 'VERSIONS' });
    expect(refusalOf(uuidFormat({ versions: [7] }), V7)).toBeUndefined();
  });

  it('refuse a text that is no UUID as such, whatever the options', () => {
    expect(refusalOf(uuidFormat({ versions: [7] }), V4.replace('-', '0'))).toEqual({
      reason: 'SEPARATOR',
      index: 8,
    });
  });

  it('throw a TypeError for what is no text, from read, and answer none from the quiet reads', () => {
    const format = uuidFormat({ versions: [7] });
    const given: readonly unknown[] = [42, null, undefined, {}, [0x30], new Uint16Array(36)];
    for (const value of given) {
      expect(() => format.read(value as string)).toThrow(TypeError);
      expect(() => format.readString(value as string)).toThrow(TypeError);
      expect(() => format.readValue(value as string, () => 0)).toThrow(TypeError);
      expect([
        format.tryRead(value as string),
        format.tryReadString(value as string),
        format.tryReadValue(value as string, () => 0),
        format.isValid(value as string),
      ]).toEqual([undefined, undefined, undefined, false]);
    }
  });
});
