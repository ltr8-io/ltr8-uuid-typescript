import { describe, expect, it } from 'vitest';

import {
  compareUuids,
  STANDARD_UUID_FORMAT,
  UuidConstraintError,
  uuidEpochMilliseconds,
  uuidFormat,
  uuidFromBytes,
  uuidOptionViolations,
  UuidSyntaxError,
  uuidTimestamp,
  uuidTimestampField,
  uuidToBytes,
  uuidVariant,
  uuidVersion,
  type Uuid,
  type UuidFormat,
  type UuidFormatOptions,
  type UuidVariant,
} from '../../src/index.js';
import {
  base16,
  codePointIndex,
  type Counts,
  describeHubSuite,
  describeThrown,
  type Format,
  hasLoneSurrogate,
  hubCases,
  type HubCase,
  type Json,
  jsonDiffers,
  judgeOptions,
  judgeRead,
  judgeWrite,
  namesConstraint,
  octetsOf,
  type Outcome,
  outcomeOf,
  type Question,
  suiteLimits,
  utf8Index,
} from './suite.js';

/**
 * ltr8-uuid's stated cases, each asked of every entry point of a format: its read, its read of
 * the text as given and its read through a value function, each with its quiet form, and its
 * check; each of a string and of octets, whole, as a view of a larger array and as a range of a
 * larger text; the write of the value read, of a case's value and of its two halves, with their
 * checks; the write of each text read; and the conversion to and from the 16 octets. A case that
 * states options is asked of a format made with them, and one that states none of the format of
 * no option and of one made with none.
 *
 * A text the case refuses for an option is read again with no option, and the UUID read is
 * written by the case's format, which refuses it for the same option.
 */

const HUB = 'ltr8-uuid';

const FORMAT: Format = {
  options: ['variants', 'versions'],
  reasons: { DIGIT: true, SEPARATOR: true, LENGTH: true },
  constraints: ['variants', 'versions'],
  writes: true,
};

/** Every UUID the suite accepts, for the order, which no single case states. */
const accepted: Uuid[] = [];

/** The members of an option that is an array, or `undefined` where the case does not set it. */
function membersOf(c: HubCase, option: string): readonly Json[] | undefined {
  const value = c.options?.[option];
  if (value === undefined) return undefined;
  if (typeof value !== 'object' || !Array.isArray(value)) {
    throw new TypeError(`the option ${option} is no array`);
  }
  return value as readonly Json[];
}

function optionsOf(c: HubCase): UuidFormatOptions {
  const variants = membersOf(c, 'variants')?.map((name) => {
    if (typeof name !== 'string') throw new TypeError('the option variants holds no name');
    // A name that is no variant is the library's to refuse, so none is judged here.
    return name as UuidVariant;
  });
  const versions = membersOf(c, 'versions')?.map((version) => {
    if (typeof version !== 'number') throw new TypeError('the option versions holds no integer');
    return version;
  });
  return {
    ...(variants === undefined ? {} : { variants }),
    ...(versions === undefined ? {} : { versions }),
  };
}

/** The formats a case is asked of, by the name a difference states each under. */
function formatsOf(c: HubCase): readonly (readonly [string, UuidFormat])[] {
  const made: [string, UuidFormat][] = [['uuidFormat(options)', uuidFormat(optionsOf(c))]];
  if (c.options === undefined) made.push(['STANDARD_UUID_FORMAT', STANDARD_UUID_FORMAT]);
  return made;
}

/**
 * The value read as the README's table of members states it, each from the library's own
 * answer: the 16 octets, and the time exactly as its count of nanoseconds since 1970.
 */
function valueOf(uuid: Uuid): Json {
  const version = uuidVersion(uuid);
  const field = uuidTimestampField(uuid);
  const millis = uuidEpochMilliseconds(uuid);
  const time = uuidTimestamp(uuid);
  return {
    octets: base16(uuidToBytes(uuid)),
    variant: uuidVariant(uuid),
    ...(version === undefined ? {} : { version }),
    ...(field === undefined ? {} : { timestamp: field.toString() }),
    ...(millis === undefined ? {} : { unix_millis: millis }),
    ...(time === undefined ? {} : { instant: time.epochNanoseconds.toString() }),
  };
}

/** The 16 octets a value of a case states, as its `octets`. */
function octetsOfValue(value: Json): Uint8Array {
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('the value is no object');
  }
  const { octets } = value as Readonly<Record<string, Json>>;
  if (typeof octets !== 'string') {
    throw new TypeError('the value holds no octets');
  }
  return octetsOf(octets);
}

/** The two halves of 16 octets, as a `UuidValue` is handed them and a write by parts takes. */
function halvesOfOctets(octets: Uint8Array): readonly [bigint, bigint] {
  const digits = base16(octets);
  return [BigInt(`0x${digits.slice(0, 16)}`), BigInt(`0x${digits.slice(16)}`)];
}

/**
 * The constraint the library names, as the case names it where the library's name is the
 * case's in the library's casing, and as the library names it where it is not.
 */
function stated(c: HubCase, named: string): string {
  const expected = c.refused?.constraint;
  return expected !== undefined && namesConstraint(named, expected) ? expected : named;
}

/**
 * A text the case reads, as one read is given it: the whole of `text`, or a range `from` to `to`
 * of a larger one. `index` turns the library's index, into the text given, into the unit the case
 * states.
 */
interface Given {
  readonly kind: string;
  readonly text: string | Uint8Array;
  readonly from?: number;
  readonly to?: number;
  readonly index: (index: number) => number;
  /** The text as given, as `readString` answers it. */
  readonly asGiven: string;
}

/** Characters about a text such as would continue the form: a range is read from among them. */
const BEFORE = 'a-';
const AFTER = '0-0';

/** Octets before and after those read, so that a view and a range are seen read as their own. */
const BEFORE_OCTETS = [0x78, 0x79];
const AFTER_OCTETS = [0x30, 0x2d, 0x30];

function larger(octets: Uint8Array): Uint8Array {
  return Uint8Array.from([...BEFORE_OCTETS, ...octets, ...AFTER_OCTETS]);
}

/** The texts a case reads, as each read is given one. */
function givens(c: HubCase): readonly Given[] {
  const out: Given[] = [];
  const octetsGiven = (kind: string, octets: Uint8Array, asGiven: string): Given[] => {
    const around = larger(octets);
    const from = BEFORE_OCTETS.length;
    return [
      { kind, text: octets, index: (at) => at, asGiven },
      {
        kind: `a view of ${kind}`,
        text: around.subarray(from, from + octets.length),
        index: (at) => at,
        asGiven,
      },
      {
        kind: `a range of ${kind}`,
        text: around,
        from,
        to: from + octets.length,
        index: (at) => at - from,
        asGiven,
      },
    ];
  };
  const text = c.input;
  if (text !== undefined) {
    out.push({ kind: 'string', text, index: (at) => codePointIndex(text, at), asGiven: text });
    out.push({
      kind: 'a range of a string',
      text: `${BEFORE}${text}${AFTER}`,
      from: BEFORE.length,
      to: BEFORE.length + text.length,
      index: (at) => codePointIndex(text, at - BEFORE.length),
      asGiven: text,
    });
    // The same text as its UTF-8 octets, where it has any: the index then counts octets.
    if (!hasLoneSurrogate(text)) {
      out.push(...octetsGiven('UTF-8', new TextEncoder().encode(text), text));
    }
  } else if (c.octets !== undefined) {
    out.push(...octetsGiven('octets', c.octets, String.fromCharCode(...c.octets)));
  }
  return out;
}

/** The case as asked of octets: a code-point index becomes an octet's. */
function inOctets(c: HubCase): HubCase {
  const refused = c.refused;
  const text = c.input;
  if (text === undefined || refused?.index === undefined) return c;
  return { ...c, refused: { ...refused, index: utf8Index(text, refused.index) } };
}

/** The halves read, as a caller's own value. */
const HALVES = (most: bigint, least: bigint): readonly [bigint, bigint] => [most, least];

/** The entry points of each format over one text, held to `c`, each of one kind of answer. */
function questions(c: HubCase, given: Given): readonly Question<unknown>[] {
  const { text, from, to, kind } = given;
  const formats = formatsOf(c);
  const each = <T>(entry: string, ask: (format: UuidFormat) => T): Record<string, T> =>
    Object.fromEntries(formats.map(([of, format]) => [`${of}.${entry}(${kind})`, ask(format)]));
  const syntax = (thrown: unknown) =>
    thrown instanceof UuidSyntaxError
      ? { reason: thrown.reason, index: given.index(thrown.index) }
      : undefined;
  // The library names the option that refused, in upper case.
  const constraint = (thrown: unknown) =>
    thrown instanceof UuidConstraintError ? stated(c, thrown.constraint) : undefined;
  const [, writer] = formats[0] ?? ['', STANDARD_UUID_FORMAT];
  const uuid: Question<Uuid> = {
    raising: each('read', (format) => () => format.read(text, from, to)),
    optional: each('tryRead', (format) => () => format.tryRead(text, from, to)),
    boolean: each('isValid', (format) => () => format.isValid(text, from, to)),
    syntax,
    constraint,
    differs: (read, expected) => jsonDiffers(valueOf(read), expected),
    write: (read) => writer.write(read),
  };
  const asGiven: Question<string> = {
    raising: each('readString', (format) => () => format.readString(text, from, to)),
    optional: each('tryReadString', (format) => () => format.tryReadString(text, from, to)),
    syntax,
    constraint,
    differs: (read) =>
      read === given.asGiven
        ? undefined
        : `the text ${JSON.stringify(read)}, expected ${JSON.stringify(given.asGiven)}`,
  };
  const halves: Question<readonly [bigint, bigint]> = {
    raising: each('readValue', (format) => () => format.readValue(text, HALVES, from, to)),
    optional: each('tryReadValue', (format) => () => format.tryReadValue(text, HALVES, from, to)),
    syntax,
    constraint,
    differs: (read, expected) => {
      const [most, least] = halvesOfOctets(octetsOfValue(expected));
      return read[0] === most && read[1] === least
        ? undefined
        : `the halves ${read.join(', ')}, expected ${String(most)}, ${String(least)}`;
    },
  };
  return [uuid, asGiven, halves] as readonly Question<unknown>[];
}

/**
 * The writes of a UUID and of its halves, and their checks, by each format the case is asked of:
 * each writes the case's `written`, or each refuses for the case's constraint.
 */
function judgeWrites(c: HubCase, uuid: Uuid, octets: Uint8Array): string[] {
  const [most, least] = halvesOfOctets(octets);
  const out: string[] = [];
  const isRefusal = (thrown: unknown) =>
    thrown instanceof UuidConstraintError && stated(c, thrown.constraint) === c.refused?.constraint;
  for (const [name, format] of formatsOf(c)) {
    out.push(
      ...judgeWrite(c, () => format.write(uuid), isRefusal).map((said) => `${name}.write: ${said}`),
      ...judgeWrite(c, () => format.writeParts(most, least), isRefusal).map(
        (said) => `${name}.writeParts: ${said}`,
      ),
    );
    const writable = c.refused === undefined;
    if (format.isWritable(uuid) !== writable) {
      out.push(`${name}.isWritable answered ${String(!writable)}`);
    }
    if (format.isWritableParts(most, least) !== writable) {
      out.push(`${name}.isWritableParts answered ${String(!writable)}`);
    }
  }
  return out;
}

/**
 * A text given to `writeString`: written as it is where every read accepts it, and refused where
 * they refuse it, for the same reason at the same index or the same constraint.
 */
function judgeWriteString(c: HubCase): string[] {
  const text = c.input;
  if (text === undefined) return [];
  const out: string[] = [];
  for (const [name, format] of formatsOf(c)) {
    const written: Outcome<string> = outcomeOf((): string => format.writeString(text));
    const writable = format.isWritableString(text);
    if (c.refused === undefined) {
      if (!('value' in written) || written.value !== text) {
        out.push(
          `${name}.writeString ${'value' in written ? `wrote ${JSON.stringify(written.value)}` : `threw ${describeThrown(written.thrown)}`}`,
        );
      }
      if (!writable) out.push(`${name}.isWritableString answered false of a text accepted`);
      continue;
    }
    if (writable) out.push(`${name}.isWritableString answered true of a text refused`);
    const thrown = 'thrown' in written ? written.thrown : undefined;
    if (c.refused.reason !== undefined) {
      if (
        !(thrown instanceof UuidSyntaxError) ||
        thrown.reason !== c.refused.reason ||
        codePointIndex(text, thrown.index) !== c.refused.index
      ) {
        out.push(`${name}.writeString did not refuse for ${c.refused.reason}`);
      }
    } else if (
      !(thrown instanceof UuidConstraintError) ||
      stated(c, thrown.constraint) !== c.refused.constraint
    ) {
      out.push(`${name}.writeString did not refuse for ${String(c.refused.constraint)}`);
    }
  }
  return out;
}

function judge(c: HubCase): string[] {
  const options = optionsOf(c);
  const violations = uuidOptionViolations(options);

  if (c.refused?.options === true) {
    const out = judgeOptions(
      c,
      { 'uuidFormat(options)': () => uuidFormat(options) },
      (thrown) => thrown instanceof RangeError && !(thrown instanceof UuidConstraintError),
    );
    if (violations.length === 0) {
      out.push('uuidOptionViolations found none, expected a refusal of the options');
    }
    return out;
  }

  const out: string[] = [];
  if (violations.length > 0) {
    out.push('uuidOptionViolations found one, and the case builds a format');
  }

  // A value to write is its 16 octets, and the conversion from them makes the UUID written.
  if (c.value !== undefined) {
    const octets = octetsOfValue(c.value);
    return [...out, ...judgeWrites(c, uuidFromBytes(octets), octets)];
  }

  if (c.input === undefined && c.octets === undefined) {
    return [...out, 'the case holds no input, no octets and no value'];
  }
  for (const given of givens(c)) {
    const asked = typeof given.text === 'string' ? c : inOctets(c);
    const [uuid, ...others] = questions(c, given);
    if (uuid !== undefined) out.push(...judgeRead(asked, uuid));
    // The text as given and the halves have no writer: the UUID read is the one written.
    const { written: _written, ...unwritten } = asked;
    for (const question of others) out.push(...judgeRead(unwritten, question));
  }
  out.push(...judgeWriteString(c));

  if (c.accepted !== undefined) {
    // What the case states, so that a wrong read is not also what the next checks are held to.
    const octets = octetsOfValue(c.accepted);
    const uuid = uuidFromBytes(octets);
    accepted.push(uuid);
    if (uuid !== c.written) {
      out.push(`uuidFromBytes read ${uuid} from ${base16(octets)}, expected ${String(c.written)}`);
    }
    if (base16(uuidToBytes(uuid)) !== base16(octets)) {
      out.push(`uuidToBytes wrote ${base16(uuidToBytes(uuid))}, expected ${base16(octets)}`);
    }
    out.push(...judgeWrites(c, uuid, octets));
  } else if (c.refused?.constraint !== undefined) {
    // The text is of the form, so it is read with no option, and written by the case's format,
    // which refuses it for the option that refused the text.
    const read = STANDARD_UUID_FORMAT.tryRead(c.input ?? c.octets ?? '');
    if (read === undefined) {
      out.push('the format of no option refused a text refused for an option');
    } else {
      out.push(...judgeWrites(c, read, uuidToBytes(read)));
    }
  }
  return out;
}

/** What the suite comes to at the pinned commit. It changes with the pin. */
const COUNTS: Counts = { run: 1813, skipped: {} };

describeHubSuite(HUB, { uuid: FORMAT }, judge, COUNTS);

/**
 * The README's list of limits, mapped onto this library's kinds of refusal: it has no limit kind,
 * so the list is empty, and no case is refused for a limit.
 */
describe(`${HUB}'s limits`, () => {
  const where = hubCases(HUB);
  it.skipIf('missing' in where)('are none, so no case is refused for one', () => {
    if ('missing' in where) return;
    expect(suiteLimits(where.directory)).toEqual([]);
  });
});

/**
 * The README's order: by the 16 octets as unsigned numbers, the first most significant, which is
 * the order of the lower-case text. It follows the suite's tests, which gather the values.
 */
describe(`${HUB}'s order`, () => {
  it.skipIf('missing' in hubCases(HUB))('is that of the octets, over every UUID accepted', () => {
    expect(accepted.length, "the suite's tests ran first and gathered values").toBeGreaterThan(0);
    const number = (uuid: Uuid): bigint => BigInt(`0x${base16(uuidToBytes(uuid))}`);
    const byOctets = [...accepted].sort((a, b) => {
      const [x, y] = [number(a), number(b)];
      return x < y ? -1 : x > y ? 1 : 0;
    });
    expect([...accepted].sort(compareUuids)).toEqual(byOctets);
    expect([...accepted].sort()).toEqual(byOctets);
    const wrong: string[] = [];
    for (let i = 1; i < byOctets.length; i++) {
      const [a, b] = [byOctets[i - 1], byOctets[i]];
      if (a === undefined || b === undefined) continue;
      const expected = number(a) < number(b) ? -1 : 0;
      if (
        Math.sign(compareUuids(a, b)) !== expected ||
        Math.sign(compareUuids(b, a)) !== -expected
      ) {
        wrong.push(`${a} and ${b}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
