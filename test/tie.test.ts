import { describe, expect, it } from 'vitest';
import {
  uuidFormat,
  type Uuid,
  type UuidFormat,
  type UuidReadRefusal,
  type UuidVariant,
} from '../src/index.js';

/**
 * A caller that binds a field's type to one read and one write of a configured format, as a
 * schema-backed serializer does, through the public surface alone. TypeScript erases a type when
 * the program runs, so the binding is by name: a format's functions are bound to it already, and
 * a caller takes them as function values.
 */

/** The facets a schema states of a UUID: the variants and versions it admits. */
interface UuidType {
  readonly variants?: readonly UuidVariant[];
  readonly versions?: readonly number[];
}

/** A caller's diagnostic, which its refusal makes so that the caller words its own message. */
class Diagnostic extends Error {}

const DIAGNOSE: UuidReadRefusal = {
  syntax: (_text, from, _to, _format, reason, index) =>
    new Diagnostic(`not a UUID: ${reason} at ${String(index - from)}`),
  constraint: (_text, _from, _to, _format, constraint, variant, version) =>
    new Diagnostic(`a UUID of ${variant} version ${String(version)}, outside ${constraint}`),
};

function configure(facets: UuidType): UuidFormat {
  return uuidFormat({
    ...(facets.variants === undefined ? {} : { variants: facets.variants }),
    ...(facets.versions === undefined ? {} : { versions: facets.versions }),
    readRefusal: DIAGNOSE,
  });
}

/** One read, the same read of a range, and one write of a field's type. */
interface Tie<T> {
  readonly read: (text: string) => T;
  readonly ranged: (text: string, from: number, to: number) => T;
  readonly write: (value: T) => string;
}

/** A caller's own type of a UUID: its two halves, as a pair of its own. */
class Pair {
  constructor(
    readonly high: bigint,
    readonly low: bigint,
  ) {}
}

const PAIR = (most: bigint, least: bigint): Pair => new Pair(most, least);

function tieUuid(format: UuidFormat): Tie<Uuid> {
  return { read: format.read, ranged: format.read, write: format.write };
}

function tieString(format: UuidFormat): Tie<string> {
  return { read: format.readString, ranged: format.readString, write: format.writeString };
}

function tiePair(format: UuidFormat): Tie<Pair> {
  return {
    read: (text) => format.readValue(text, PAIR),
    ranged: (text, from, to) => format.readValue(text, PAIR, from, to),
    write: (pair) => format.writeParts(pair.high, pair.low),
  };
}

describe('a caller that binds a field to a format', () => {
  const formats = [
    configure({}),
    configure({ variants: ['IETF'] }),
    configure({ variants: ['IETF'], versions: [4, 7] }),
  ];
  const text = '017F22E2-79B0-7CC3-98C4-DC0C0C07398F';

  it('reads and writes the UUID, the text and a type of its own', () => {
    for (const format of formats) {
      const uuid = tieUuid(format);
      const read = uuid.read(text);
      expect(read).toBe(text.toLowerCase());
      expect(uuid.ranged(`[${text}]`, 1, 37)).toBe(read);
      expect(format.read(uuid.write(read))).toBe(read);
      const string = tieString(format);
      expect(string.write(string.read(text))).toBe(text);
      const pair = tiePair(format);
      const mine = pair.read(text);
      expect(mine).toBeInstanceOf(Pair);
      expect(mine).toStrictEqual(new Pair(0x017f22e279b07cc3n, 0x98c4dc0c0c07398fn));
      expect(pair.ranged(`[${text}]`, 1, 37)).toStrictEqual(mine);
      expect(pair.read(pair.write(mine))).toStrictEqual(mine);
    }
  });

  it('words its own refusal of a range, counted from the range', () => {
    const tie = tieUuid(configure({}));
    expect(() => tie.ranged(`[${text.replace('-', '_')}]`, 1, 37)).toThrow(
      new Diagnostic('not a UUID: SEPARATOR at 8'),
    );
    expect(() => tiePair(configure({ versions: [4] })).read(text)).toThrow(
      new Diagnostic('a UUID of IETF version 7, outside VERSIONS'),
    );
  });
});
