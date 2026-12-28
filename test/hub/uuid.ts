import {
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
  type UuidFormatOptions,
  type UuidReadRefusal,
  type UuidVariant,
  type UuidWriteRefusal,
} from '../../src/index.js';
import {
  type Adapter,
  base16,
  type Counts,
  type FormatAdapter,
  type HubCase,
  isFields,
  type Json,
  noteAsked,
  octetsOf,
  type Options,
  outcomeOf,
  type PortRefusal,
  type RefusalKind,
} from './suite.js';

/**
 * ltr8-uuid's adapter for the shared reader of `suite.ts`: what the hub's README lists of its one
 * format, `uuid`; how this port makes the format from a case's options, with its own refusals and
 * with the reader's caller refusals; and what each of its reads and writes answers as a case states
 * it. Beside the format, each accepted case asks the conversion from the 16 octets, and gathers
 * the UUIDs read, whose order the test holds over the suite.
 */

type Fields = Readonly<Record<string, Json>>;

/** A refusal the reader's caller refusals give, holding what the library handed them. */
export class CallerRefusal extends Error {
  constructor(readonly refusal: PortRefusal) {
    super('the reader’s caller refusal');
  }
}

function caller(kind: RefusalKind, name: string, more: Partial<PortRefusal> = {}): CallerRefusal {
  return new CallerRefusal({ kind, name, ...more, caller: true });
}

/** The reader's read refusal: it answers what it is handed. */
const READ: UuidReadRefusal = {
  syntax: (_text, _from, _to, _format, reason, index) => caller('syntax', reason, { index }),
  constraint: (_text, _from, _to, _format, constraint) => caller('constraint', constraint),
};

/** The reader's write refusal: it answers what it is handed. */
const WRITE: UuidWriteRefusal = {
  syntax: (_text, _format, reason, index) => caller('syntax', reason, { index }),
  constraint: (_text, _format, constraint) => caller('constraint', constraint),
};

/** The fields of a refusal the reader compares, beside its kind and its name. */
const REFUSAL_FIELDS = ['index', 'count', 'bound'] as const;

/**
 * Every field of {@link REFUSAL_FIELDS} the thrown error holds, as it holds it, so that the reader
 * judges the library's refusal and not what this adapter passes on: a count or an index where none
 * is due is the library's, and the reader faults it.
 */
function fieldsOfRefusal(thrown: object): Partial<PortRefusal> {
  const out: Record<string, unknown> = {};
  for (const field of REFUSAL_FIELDS) {
    if (field in thrown) out[field] = Reflect.get(thrown, field);
  }
  return out;
}

/** The library's refusals, by the classes the reader maps, as its package exports them. */
export const REFUSALS = [UuidSyntaxError, UuidConstraintError] as const;

/** The library's refusal, or the reader's, in what was thrown. */
function refusalOf(thrown: unknown): PortRefusal | undefined {
  if (thrown instanceof CallerRefusal) return thrown.refusal;
  if (thrown instanceof UuidSyntaxError) {
    return { ...fieldsOfRefusal(thrown), kind: 'syntax', name: thrown.reason, caller: false };
  }
  if (thrown instanceof UuidConstraintError) {
    return {
      ...fieldsOfRefusal(thrown),
      kind: 'constraint',
      name: thrown.constraint,
      caller: false,
    };
  }
  return undefined;
}

/**
 * The answer of `fn`, a function of the package, told to the tally by the function's own name:
 * the name recorded is taken from the call made, and no name is recorded without the call.
 */
function recorded<A extends readonly unknown[], R>(fn: (...args: A) => R, ...args: A): R {
  noteAsked(fn.name);
  return fn(...args);
}

/** A list a case's options hold, or `undefined` where the case does not set it. */
function listOf(options: Options, name: string): readonly Json[] | undefined {
  const held = options[name];
  if (held === undefined) return undefined;
  if (!Array.isArray(held)) throw new TypeError(`the option ${name} is no array`);
  return held as readonly Json[];
}

/**
 * A case's options as the library's. A name that is no variant, and a version that is no whole
 * number from 0 to 15, are passed as they are: they are the library's to refuse.
 */
function optionsOf(options: Options = {}): UuidFormatOptions {
  const variants = listOf(options, 'variants');
  const versions = listOf(options, 'versions');
  return {
    ...(variants === undefined ? {} : { variants: variants as readonly UuidVariant[] }),
    ...(versions === undefined ? {} : { versions: versions as readonly number[] }),
  };
}

function fieldsOf(value: Json): Fields {
  if (!isFields(value)) throw new TypeError('the value is no object of fields');
  return value;
}

/** The 16 octets a case's value or `accepted` states, as its `octets`. */
function octetsOfFields(value: Json): Uint8Array {
  const { octets } = fieldsOf(value);
  if (typeof octets !== 'string') throw new TypeError('the value holds no octets');
  return octetsOf(octets);
}

/** The two halves of 16 octets, as a `UuidValue` is handed them and `writeParts` takes them. */
function halvesOf(octets: Uint8Array): readonly [bigint, bigint] {
  const digits = base16(octets);
  return [BigInt(`0x${digits.slice(0, 16)}`), BigInt(`0x${digits.slice(16)}`)];
}

/** The halves as a case would state them: each a decimal string, as JSON holds no `bigint`. */
const HALVES = (most: bigint, least: bigint): Json => [String(most), String(least)];

/** The functions of the package that make the members of a UUID read, each recorded. */
export const VALUE_FUNCTIONS: readonly string[] = [
  uuidToBytes.name,
  uuidVariant.name,
  uuidVersion.name,
  uuidTimestampField.name,
  uuidEpochMilliseconds.name,
  uuidTimestamp.name,
];

/**
 * The UUID read, as the README's table of members states it, each from the library's own answer
 * and each function recorded: the 16 octets, the variant, the version, the timestamp field, the
 * milliseconds and the time exactly as its count of nanoseconds since 1970.
 */
function fieldsOfUuid(uuid: Uuid): Json {
  const octets = recorded(uuidToBytes, uuid);
  const variant = recorded(uuidVariant, uuid);
  const version = recorded(uuidVersion, uuid);
  const field = recorded(uuidTimestampField, uuid);
  const millis = recorded(uuidEpochMilliseconds, uuid);
  const time = recorded(uuidTimestamp, uuid);
  return {
    octets: base16(octets),
    variant,
    ...(version === undefined ? {} : { version }),
    ...(field === undefined ? {} : { timestamp: field.toString() }),
    ...(millis === undefined ? {} : { unix_millis: millis }),
    ...(time === undefined ? {} : { instant: time.epochNanoseconds.toString() }),
  };
}

/** Every UUID an accepted case reads, for the order, which no single case states. */
export const ACCEPTED: Uuid[] = [];

/** The conversion from the 16 octets an accepted case states, which makes the UUID written. */
function conversion(c: HubCase): readonly string[] {
  if (c.accepted === undefined || c.written === undefined) return [];
  const made = outcomeOf(() => recorded(uuidFromBytes, octetsOfFields(c.accepted ?? {})));
  if (!('value' in made)) return [`${uuidFromBytes.name} threw of the octets accepted`];
  ACCEPTED.push(made.value);
  return made.value === c.written
    ? []
    : [`${uuidFromBytes.name} made ${made.value}, expected ${c.written}`];
}

/**
 * Whether a case's shape asks the members of a UUID read: an accepted case, whose reads and whose
 * value read back are compared by them, and a text refused for a constraint, which is read again
 * without it, as every constraint of this library is on the value.
 */
function asksValue(c: HubCase): boolean {
  if (c.value !== undefined) return false;
  if (c.refused === undefined) return c.accepted !== undefined;
  return c.refused.constraint !== undefined && c.refused.options !== true;
}

export const UUID: FormatAdapter = {
  listing: {
    options: ['variants', 'versions'],
    reasons: { DIGIT: true, SEPARATOR: true, LENGTH: true },
    constraints: ['variants', 'versions'],
    writes: true,
  },
  factory: uuidFormat.name,
  make: (options, asCaller) =>
    uuidFormat({
      ...optionsOf(options),
      ...(asCaller ? { readRefusal: READ, writeRefusal: WRITE } : {}),
    }),
  standard: { name: 'STANDARD_UUID_FORMAT', format: STANDARD_UUID_FORMAT },
  // Options no format is made of are a `RangeError`; a `UuidConstraintError` is one too, but no
  // factory throws it.
  refusesOptions: (thrown) =>
    thrown instanceof RangeError && !(thrown instanceof UuidConstraintError),
  violations: {
    name: uuidOptionViolations.name,
    refuses: (options) => uuidOptionViolations(optionsOf(options)).length > 0,
  },
  reads: [
    { name: 'read', kind: 'raising' },
    { name: 'tryRead', kind: 'quiet' },
    { name: 'isValid', kind: 'whether' },
    {
      name: 'readValue',
      kind: 'raising',
      extra: [HALVES],
      answer: (answer) => answer as Json,
      expected: (accepted) => {
        const [most, least] = halvesOf(octetsOfFields(accepted));
        return [String(most), String(least)];
      },
    },
    {
      name: 'tryReadValue',
      kind: 'quiet',
      extra: [HALVES],
      answer: (answer) => answer as Json,
      expected: (accepted) => {
        const [most, least] = halvesOf(octetsOfFields(accepted));
        return [String(most), String(least)];
      },
    },
    {
      name: 'readString',
      kind: 'raising',
      answer: (answer) => answer as Json,
      expected: (_accepted, given) => given,
    },
    {
      name: 'tryReadString',
      kind: 'quiet',
      answer: (answer) => answer as Json,
      expected: (_accepted, given) => given,
    },
  ],
  writes: [
    { name: 'write', check: 'isWritable', args: (_fields, held) => [held] },
    {
      name: 'writeParts',
      check: 'isWritableParts',
      args: (fields) => halvesOf(octetsOfFields(fields)),
    },
  ],
  writeText: { name: 'writeString', check: 'isWritableString' },
  refusal: refusalOf,
  value: (fields) => uuidFromBytes(octetsOfFields(fields)),
  valueFields: (held) => fieldsOfUuid(held as Uuid),
  // Characters about a text such as would continue the form: a range is read from among them.
  around: { before: 'a-', after: '0-0' },
  more: conversion,
  moreRequired: (c) => [
    ...(asksValue(c) ? VALUE_FUNCTIONS : []),
    ...(c.accepted !== undefined && c.written !== undefined ? [uuidFromBytes.name] : []),
  ],
};

/**
 * How many times over the suite at the pin the reader asks each entry point, as the tally names
 * it, every format a case is asked of counted. It changes with the pin.
 */
const ASKED: Readonly<Record<string, number>> = {
  'isValid(UTF-8)': 4722,
  'isValid(a range of UTF-8)': 4722,
  'isValid(a range of a string)': 4728,
  'isValid(a range of octets)': 489,
  'isValid(a view of UTF-8)': 4722,
  'isValid(a view of octets)': 489,
  'isValid(octets)': 489,
  'isValid(string)': 4728,
  isWritable: 2429,
  'isWritable again': 140,
  isWritableParts: 2429,
  'isWritableParts again': 140,
  isWritableString: 4728,
  'read again': 70,
  'read back': 688,
  'read(UTF-8)': 4722,
  'read(a range of UTF-8)': 4722,
  'read(a range of a string)': 4728,
  'read(a range of octets)': 489,
  'read(a view of UTF-8)': 4722,
  'read(a view of octets)': 489,
  'read(octets)': 489,
  'read(string)': 4728,
  'readString(UTF-8)': 4722,
  'readString(a range of UTF-8)': 4722,
  'readString(a range of a string)': 4728,
  'readString(a range of octets)': 489,
  'readString(a view of UTF-8)': 4722,
  'readString(a view of octets)': 489,
  'readString(octets)': 489,
  'readString(string)': 4728,
  'readValue(UTF-8)': 4722,
  'readValue(a range of UTF-8)': 4722,
  'readValue(a range of a string)': 4728,
  'readValue(a range of octets)': 489,
  'readValue(a view of UTF-8)': 4722,
  'readValue(a view of octets)': 489,
  'readValue(octets)': 489,
  'readValue(string)': 4728,
  'tryRead(UTF-8)': 4722,
  'tryRead(a range of UTF-8)': 4722,
  'tryRead(a range of a string)': 4728,
  'tryRead(a range of octets)': 489,
  'tryRead(a view of UTF-8)': 4722,
  'tryRead(a view of octets)': 489,
  'tryRead(octets)': 489,
  'tryRead(string)': 4728,
  'tryReadString(UTF-8)': 4722,
  'tryReadString(a range of UTF-8)': 4722,
  'tryReadString(a range of a string)': 4728,
  'tryReadString(a range of octets)': 489,
  'tryReadString(a view of UTF-8)': 4722,
  'tryReadString(a view of octets)': 489,
  'tryReadString(octets)': 489,
  'tryReadString(string)': 4728,
  'tryReadValue(UTF-8)': 4722,
  'tryReadValue(a range of UTF-8)': 4722,
  'tryReadValue(a range of a string)': 4728,
  'tryReadValue(a range of octets)': 489,
  'tryReadValue(a view of UTF-8)': 4722,
  'tryReadValue(a view of octets)': 489,
  'tryReadValue(octets)': 489,
  'tryReadValue(string)': 4728,
  uuidEpochMilliseconds: 21736,
  uuidFormat: 24,
  uuidFromBytes: 688,
  uuidOptionViolations: 1790,
  uuidTimestamp: 21736,
  uuidTimestampField: 21736,
  uuidToBytes: 21736,
  uuidVariant: 21736,
  uuidVersion: 21736,
  write: 2429,
  'write again': 140,
  writeParts: 2429,
  'writeParts again': 140,
  writeString: 4728,
};

/** What the suite comes to at the pinned commit. It changes with the pin. */
export const COUNTS: Counts = { run: 1974, skipped: {}, asked: ASKED };

/** The adapter of ltr8-uuid. */
export function uuidAdapter(): Adapter {
  return { hub: 'ltr8-uuid', formats: { uuid: UUID }, counts: COUNTS };
}
