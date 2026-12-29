import { Buffer } from 'node:buffer';
import { createContext, runInContext } from 'node:vm';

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
import * as PACKAGE from '../../src/index.js';
import {
  type Adapter,
  base16,
  type Counts,
  type FormatAdapter,
  type HubCase,
  isFields,
  type Json,
  octetsOf,
  type Options,
  outcomeOf,
  type PackageExports,
  type PortRefusal,
  recorded,
  refusalFigures,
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

/** A refusal of the reader's caller refusal of a read, holding what the library handed it. */
function read(
  handed: { text: unknown; from: number; to: number; format: unknown },
  kind: RefusalKind,
  name: string,
  more: Partial<PortRefusal> = {},
): CallerRefusal {
  return new CallerRefusal({ kind, name, ...more, caller: 'read', handed });
}

/**
 * A refusal of the reader's caller refusal of a write, holding what the library handed it: the
 * format, and of a write of a text refused as syntax, which only a write of a text reaches, the
 * text it was given, all of which it reads. A constraint is handed the text the write would
 * write, which the reader compares with none of a write of a value, so it is not kept.
 */
function write(
  handed: { text?: string; format: unknown },
  kind: RefusalKind,
  name: string,
  more: Partial<PortRefusal> = {},
): CallerRefusal {
  const { text, format } = handed;
  return new CallerRefusal({
    kind,
    name,
    ...more,
    caller: 'write',
    handed: text === undefined ? { format } : { text, from: 0, to: text.length, format },
  });
}

/** The reader's read refusal: it answers what it is handed. */
const READ: UuidReadRefusal = {
  syntax: (text, from, to, format, reason, index) =>
    read({ text, from, to, format }, 'syntax', reason, { index }),
  constraint: (text, from, to, format, constraint) =>
    read({ text, from, to, format }, 'constraint', constraint),
};

/** The reader's write refusal: it answers what it is handed. */
const WRITE: UuidWriteRefusal = {
  syntax: (text, format, reason, index) => write({ text, format }, 'syntax', reason, { index }),
  constraint: (_text, format, constraint) => write({ format }, 'constraint', constraint),
};

/** The library's refusal, or the reader's, in what was thrown. */
function refusalOf(thrown: unknown): PortRefusal | undefined {
  if (thrown instanceof CallerRefusal) return thrown.refusal;
  if (thrown instanceof UuidSyntaxError) {
    return { ...refusalFigures(thrown), kind: 'syntax', name: thrown.reason };
  }
  if (thrown instanceof UuidConstraintError) {
    return {
      ...refusalFigures(thrown),
      kind: 'constraint',
      name: thrown.constraint,
    };
  }
  return undefined;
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

/** The `Uint8Array` of another realm, whose views the library takes by the host's brand. */
const OTHER_REALM = runInContext('Uint8Array', createContext()) as typeof Uint8Array;

/**
 * The host's other forms of octets, beside the plain `Uint8Array` and a view of it at an offset
 * that the reader asks itself: each is a `Uint8Array` by the host's brand, which the library takes.
 * It refuses with a `TypeError` what is none: a `DataView`, another typed array, an `ArrayBuffer`.
 */
const OCTET_FORMS: FormatAdapter['octetForms'] = [
  { name: 'a Buffer', make: (octets) => Buffer.from(octets) },
  {
    name: 'a view of a SharedArrayBuffer',
    make: (octets) => {
      const view = new Uint8Array(new SharedArrayBuffer(octets.length + 3), 3, octets.length);
      view.set(octets);
      return view;
    },
  },
  { name: 'a Uint8Array of another realm', make: (octets) => new OTHER_REALM(octets) },
];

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
    writesValue: true,
  },
  factory: uuidFormat.name,
  make: (options, asCaller) =>
    recorded(uuidFormat, {
      ...optionsOf(options),
      ...(asCaller ? { readRefusal: READ, writeRefusal: WRITE } : {}),
    }),
  standard: { name: 'STANDARD_UUID_FORMAT', format: STANDARD_UUID_FORMAT },
  // Options no format is made of are a `RangeError`, of that class itself: a `UuidConstraintError`
  // is a subclass, which no factory throws.
  optionsRefusal: RangeError,
  violations: {
    name: uuidOptionViolations.name,
    refuses: (options) => recorded(uuidOptionViolations, optionsOf(options)).length > 0,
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
  // Characters about a text such as would continue the form, one beyond U+FFFF before it: a range
  // is read from among them.
  around: { before: 'a\u{1F600}-', after: '0-0' },
  octetForms: OCTET_FORMS,
  // Octets about a range of octets that are no UTF-8: a lone continuation octet before, and a
  // lead octet with nothing after it after, so that a read of all it is given is refused.
  aroundOctets: { before: Uint8Array.of(0x61, 0x80, 0x2d), after: Uint8Array.of(0x30, 0x2d, 0xc3) },
  unasked: { options: 'the options the format was made with, which every read is held to' },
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
  'isValid(a Buffer)': 5211,
  'isValid(a Uint8Array of another realm)': 5211,
  'isValid(a range of UTF-8)': 4722,
  'isValid(a range of a string)': 4728,
  'isValid(a range of octets)': 489,
  'isValid(a view of UTF-8)': 4722,
  'isValid(a view of a SharedArrayBuffer)': 5211,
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
  'read(a Buffer)': 5211,
  'read(a Uint8Array of another realm)': 5211,
  'read(a range of UTF-8)': 4722,
  'read(a range of a string)': 4728,
  'read(a range of octets)': 489,
  'read(a view of UTF-8)': 4722,
  'read(a view of a SharedArrayBuffer)': 5211,
  'read(a view of octets)': 489,
  'read(octets)': 489,
  'read(string)': 4728,
  'readString(UTF-8)': 4722,
  'readString(a Buffer)': 5211,
  'readString(a Uint8Array of another realm)': 5211,
  'readString(a range of UTF-8)': 4722,
  'readString(a range of a string)': 4728,
  'readString(a range of octets)': 489,
  'readString(a view of UTF-8)': 4722,
  'readString(a view of a SharedArrayBuffer)': 5211,
  'readString(a view of octets)': 489,
  'readString(octets)': 489,
  'readString(string)': 4728,
  'readValue(UTF-8)': 4722,
  'readValue(a Buffer)': 5211,
  'readValue(a Uint8Array of another realm)': 5211,
  'readValue(a range of UTF-8)': 4722,
  'readValue(a range of a string)': 4728,
  'readValue(a range of octets)': 489,
  'readValue(a view of UTF-8)': 4722,
  'readValue(a view of a SharedArrayBuffer)': 5211,
  'readValue(a view of octets)': 489,
  'readValue(octets)': 489,
  'readValue(string)': 4728,
  'tryRead(UTF-8)': 4722,
  'tryRead(a Buffer)': 5211,
  'tryRead(a Uint8Array of another realm)': 5211,
  'tryRead(a range of UTF-8)': 4722,
  'tryRead(a range of a string)': 4728,
  'tryRead(a range of octets)': 489,
  'tryRead(a view of UTF-8)': 4722,
  'tryRead(a view of a SharedArrayBuffer)': 5211,
  'tryRead(a view of octets)': 489,
  'tryRead(octets)': 489,
  'tryRead(string)': 4728,
  'tryReadString(UTF-8)': 4722,
  'tryReadString(a Buffer)': 5211,
  'tryReadString(a Uint8Array of another realm)': 5211,
  'tryReadString(a range of UTF-8)': 4722,
  'tryReadString(a range of a string)': 4728,
  'tryReadString(a range of octets)': 489,
  'tryReadString(a view of UTF-8)': 4722,
  'tryReadString(a view of a SharedArrayBuffer)': 5211,
  'tryReadString(a view of octets)': 489,
  'tryReadString(octets)': 489,
  'tryReadString(string)': 4728,
  'tryReadValue(UTF-8)': 4722,
  'tryReadValue(a Buffer)': 5211,
  'tryReadValue(a Uint8Array of another realm)': 5211,
  'tryReadValue(a range of UTF-8)': 4722,
  'tryReadValue(a range of a string)': 4728,
  'tryReadValue(a range of octets)': 489,
  'tryReadValue(a view of UTF-8)': 4722,
  'tryReadValue(a view of a SharedArrayBuffer)': 5211,
  'tryReadValue(a view of octets)': 489,
  'tryReadValue(octets)': 489,
  'tryReadValue(string)': 4728,
  uuidEpochMilliseconds: 33910,
  uuidFormat: 24,
  uuidFromBytes: 688,
  uuidOptionViolations: 1790,
  uuidTimestamp: 33910,
  uuidTimestampField: 33910,
  uuidToBytes: 33910,
  uuidVariant: 33910,
  uuidVersion: 33910,
  write: 2429,
  'write again': 140,
  writeParts: 2429,
  'writeParts again': 140,
  writeString: 4728,
};

const REFUSAL_CLASS = "a class of the library's refusals, which the adapter maps by class";
const LIBRARY_REFUSAL =
  "what a format made with no caller's refusal throws by: each refusal the adapter maps";

/** The package's exports the reader does not ask, each with why. */
const EXPORTS: PackageExports = {
  index: PACKAGE,
  setAside: {
    UuidSyntaxError: REFUSAL_CLASS,
    UuidConstraintError: REFUSAL_CLASS,
    UUID_READ_REFUSAL: LIBRARY_REFUSAL,
    UUID_WRITE_REFUSAL: LIBRARY_REFUSAL,
    NIL_UUID: "a constant, the RFC's nil UUID; test/field.test.ts asks it",
    MAX_UUID: "a constant, the RFC's max UUID; test/field.test.ts asks it",
    isUuidParserError: "a guard of the library's refusals; test/parser-error.test.ts asks it",
    compareUuids:
      'an order, which no case states; test/hub/uuid.test.ts asks it of every UUID read',
  },
};

/** What the suite comes to at the pinned commit. It changes with the pin. */
export const COUNTS: Counts = { run: 1974, skipped: {}, asked: ASKED };

/** The adapter of ltr8-uuid. */
export function uuidAdapter(): Adapter {
  return {
    hub: 'ltr8-uuid',
    exports: EXPORTS,
    formats: { uuid: UUID },
    counts: COUNTS,
    // The commit of the hub these figures are of, which scripts/fetch-references.sh fetches.
    pin: '082eaf0a1f6ff9b094e655bbb8e7e2378ce690b1',
    // A refusal's class name, the name of its reason or constraint, and its index.
    refusalFields: { name: 'name', reason: 'name', constraint: 'name', index: 'figure' },
  };
}
