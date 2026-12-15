import { describe, expect, it } from 'vitest';
import {
  parseUuid,
  UuidConstraintError,
  uuidFromBytes,
  uuidParser,
  uuidRefusal,
  UuidSyntaxError,
  type UuidParser,
  type UuidRefusal,
} from '../src/index.js';

/**
 * A refusal holds nothing of the input: no character, no octet, no quotation, no field of the
 * text, no UUID read from it and no cause. What it says is its reason, its index and a length, or
 * the option that refused, and a caller that would show the input has it.
 */

/**
 * A UUID every three characters of which hold a letter and a digit, so that no word and no number
 * of a message can contain a piece of it: version 4, of the variant `IETF`.
 */
const SECRET = '9f3b7e1d-2c4a-4b6e-8d0f-1a3c5e7b9d2f';

/** Characters no UUID holds, as varied: each three of them hold a letter and a digit. */
const TAIL = 'Zq7Wv3Kx5Pm9';

const ANY = uuidParser();
const SOME = uuidParser({ versions: [1, 4, 7] });

/** Every way a text is read and refused, each with its name. */
const READS: readonly (readonly [string, (text: string | Uint8Array) => unknown])[] = [
  ['parseUuid', parseUuid],
  ['a parser with no option', ANY.parse],
  ['a parser with options', SOME.parse],
];

const REFUSALS: readonly (readonly [string, (text: string | Uint8Array) => unknown])[] = [
  ['uuidRefusal', uuidRefusal],
  ['the refusal of a parser with no option', ANY.refusal],
  ['the refusal of a parser with options', SOME.refusal],
];

/** Each piece of three characters of a text, in lower case, as a UUID read from it is. */
function piecesOf(text: string): string[] {
  // By code point, so that a pair is never cut.
  const characters = Array.from(text.toLowerCase());
  return Array.from({ length: Math.max(characters.length - 2, 0) }, (_, i) =>
    characters.slice(i, i + 3).join(''),
  );
}

/** What a text refused may say: no piece of the text. */
function expectNothingOf(text: string, said: string, where: string): void {
  const lower = said.toLowerCase();
  for (const piece of piecesOf(text)) {
    expect(lower.includes(piece), `${where} holds ${JSON.stringify(piece)}`).toBe(false);
  }
}

function thrown(read: () => unknown): Error {
  try {
    read();
  } catch (caught) {
    if (caught instanceof Error) return caught;
  }
  throw new Error('nothing thrown');
}

/**
 * The message, the value of every own property, and each cause, as text. A message is printable
 * ASCII, so that no character of a text is written in it, escaped or not.
 */
function everythingSaid(error: Error): string[] {
  expect(error.message).toMatch(/^[\x20-\x7e]*$/);
  const said: string[] = [];
  let at: unknown = error;
  while (at instanceof Error) {
    const own = at as unknown as Readonly<Record<string, unknown>>;
    said.push(at.message, ...Object.getOwnPropertyNames(at).map((key) => String(own[key])));
    at = at.cause;
  }
  return said;
}

/** A text refused for its syntax, each reason at each place it can be found, beyond ASCII too. */
function syntaxRefused(): readonly string[] {
  const texts: string[] = [];
  for (let i = 0; i < SECRET.length; i++) {
    const separator = SECRET[i] === '-';
    for (const wrong of separator ? ['Q', '‐', 'é'] : ['Z', '-', '١', '\u{1D7CF}', '\uD835', 'é']) {
      texts.push(`${SECRET.slice(0, i)}${wrong}${SECRET.slice(i + 1)}${TAIL}`);
    }
    texts.push(SECRET.slice(0, i));
  }
  texts.push(`${SECRET}${TAIL}`, `${SECRET}é${TAIL}`, `${TAIL}${SECRET}`, `{${SECRET}}`);
  return texts;
}

describe('a refusal of a text that is no UUID', () => {
  const texts = syntaxRefused();

  it('guards a secret no message can contain a piece of', () => {
    for (const piece of [...piecesOf(SECRET), ...piecesOf(TAIL)]) {
      expect(piece, piece).toMatch(/[0-9]/);
      expect(piece, piece).toMatch(/[a-z]/);
    }
    expect(new Set(texts.map((text) => uuidRefusal(text)?.reason))).toEqual(
      new Set(['DIGIT', 'SEPARATOR', 'LENGTH']),
    );
  });

  it.each(READS)('thrown by %s, says nothing of a string', (_name, read) => {
    for (const text of texts) {
      const error = thrown(() => read(text));
      expect(error, text).toBeInstanceOf(UuidSyntaxError);
      expect(Object.keys(error).sort()).toEqual(['index', 'name', 'reason']);
      expect('cause' in error).toBe(false);
      for (const said of everythingSaid(error)) expectNothingOf(text, said, text);
    }
  });

  it.each(READS)('thrown by %s, says nothing of octets', (_name, read) => {
    const encoder = new TextEncoder();
    const octets = texts
      .filter((text) => !/[\uD800-\uDFFF]/u.test(text))
      .map((text) => encoder.encode(text));
    // Octets that are no UTF-8, in and about the place a refusal is found, and a view of them.
    for (const bad of [[0xff], [0x80], [0xc3], [0xed, 0xa0, 0x80], [0xf0, 0x9f]]) {
      const prefix = encoder.encode(SECRET.slice(0, 14));
      const tail = encoder.encode(TAIL);
      octets.push(Uint8Array.from([...prefix, ...bad, ...tail]));
      const whole = Uint8Array.from([...tail, ...prefix, ...bad, ...tail]);
      octets.push(whole.subarray(tail.length));
    }
    const decoder = new TextDecoder();
    for (const text of octets) {
      const shown = decoder.decode(text);
      const error = thrown(() => read(text));
      expect(error, shown).toBeInstanceOf(UuidSyntaxError);
      expect(Object.keys(error).sort()).toEqual(['index', 'name', 'reason']);
      expect('cause' in error).toBe(false);
      for (const said of everythingSaid(error)) expectNothingOf(shown, said, shown);
    }
  });

  it.each(REFUSALS)('as data from %s, is its reason and index alone', (_name, refusal) => {
    for (const text of texts) {
      const answer = refusal(text) as UuidRefusal;
      expect(Object.keys(answer).sort(), text).toEqual(['index', 'reason']);
      for (const value of Object.values(answer)) expectNothingOf(text, String(value), text);
    }
  });

  it('builds its message from the reason, the index and the length alone', () => {
    expect(
      [
        new UuidSyntaxError('DIGIT', 9, `${SECRET}${TAIL}`),
        new UuidSyntaxError('SEPARATOR', 13, SECRET),
        new UuidSyntaxError('LENGTH', 36, `${SECRET}\u{1D7CF}${TAIL}`),
        new UuidSyntaxError('LENGTH', 36, new TextEncoder().encode(`${SECRET}${TAIL}`)),
      ].map((error) => error.message),
    ).toEqual([
      'expected a hexadecimal digit at index 9',
      'expected a hyphen at index 13',
      'expected 36 characters, found 49',
      'expected 36 octets, found 48',
    ]);
  });
});

describe('a refusal of a UUID by an option', () => {
  const versions = Array.from({ length: 16 }, (_, version) =>
    // The version in the 15th character, of the variant `IETF` and of the variant NCS.
    [
      `${SECRET.slice(0, 14)}${version.toString(16)}${SECRET.slice(15)}`,
      `${SECRET.slice(0, 14)}${version.toString(16)}${SECRET.slice(15, 19)}3${SECRET.slice(20)}`,
    ],
  ).flat();
  const variants = ['3', '9', 'c', 'e'].map(
    (digit) => `${SECRET.slice(0, 19)}${digit}${SECRET.slice(20)}`,
  );
  const parsers: readonly (readonly [string, UuidParser, readonly string[]])[] = [
    [
      'VERSIONS',
      uuidParser({ versions: [7] }),
      versions.filter((text) => !(text[14] === '7' && text[19] === '8')),
    ],
    [
      'VARIANTS',
      uuidParser({ variants: ['MICROSOFT_COMPATIBLE'] }),
      variants.filter((text) => text[19] !== 'c'),
    ],
    [
      'VARIANTS',
      uuidParser({ variants: ['IETF'], versions: [4] }),
      variants.filter((text) => text[19] !== '9'),
    ],
  ];

  it.each(parsers)(
    'by %s says the option alone, the same whatever the UUID',
    (constraint, parser, texts) => {
      const messages = new Set<string>();
      for (const text of [...texts, ...texts.map((uuid) => uuid.toUpperCase())]) {
        for (const given of [text, new TextEncoder().encode(text)]) {
          const error = thrown(() => parser.parse(given));
          expect(error, text).toBeInstanceOf(UuidConstraintError);
          expect(Object.keys(error).sort()).toEqual(['constraint', 'name']);
          expect('cause' in error).toBe(false);
          for (const said of everythingSaid(error)) expectNothingOf(text, said, text);
          messages.add(error.message);

          const answer = parser.refusal(given);
          expect(answer, text).toEqual({ constraint });
          expect(Object.keys(answer ?? {})).toEqual(['constraint']);
        }
      }
      expect(messages.size).toBe(1);
    },
  );

  it('builds its message from the constraint alone', () => {
    const constraints = ['VARIANTS', 'VERSIONS'] as const;
    expect(constraints.map((constraint) => new UuidConstraintError(constraint).message)).toEqual([
      'the UUID is of a variant the option variants does not admit',
      'the UUID has no version the option versions admits',
    ]);
  });
});

describe('an error of a call that cannot be answered', () => {
  const octets = new TextEncoder().encode(`${SECRET}${TAIL}`);
  const calls: readonly (readonly [string, () => unknown])[] = [
    ['parseUuid of no text', () => parseUuid([SECRET] as never)],
    ['uuidRefusal of no text', () => uuidRefusal({ toString: () => SECRET } as never)],
    ['a parser of no text', () => SOME.parse({ text: SECRET } as never)],
    ['uuidFromBytes of too many octets', () => uuidFromBytes(octets)],
    ['uuidFromBytes of no octets', () => uuidFromBytes([...octets] as never)],
  ];

  it.each(calls)('of %s names its arguments, and nothing of the text', (_name, call) => {
    const error = thrown(call);
    expect(error.constructor === TypeError || error.constructor === RangeError).toBe(true);
    expect('cause' in error).toBe(false);
    for (const said of everythingSaid(error)) {
      expectNothingOf(`${SECRET}${TAIL}`, said, error.message);
    }
  });
});
