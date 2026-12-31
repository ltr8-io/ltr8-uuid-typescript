import { Buffer } from 'node:buffer';
import { createContext, runInContext } from 'node:vm';

import {
  BRACED_UUID_FORMAT,
  COMPACT_UUID_FORMAT,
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
  type UuidForm,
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
 * ltr8-uuid's adapter for the shared reader of `suite.ts`: what the hub's README lists of its three
 * formats, `uuid`, `uuid-compact` and `uuid-braced`, each a form of the port's one format type; how
 * this port makes the format of each from a case's options, with its own refusals and with the
 * reader's caller refusals; and what each of its reads and writes answers as a case states it.
 * Beside the format, each accepted case asks the conversion from the 16 octets, and gathers the
 * UUIDs read, whose order the test holds over the suite.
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
 * A case's options as the library's, in `form`: a case of `uuid` is asked of the format made with
 * no form, the README's reading of it, and each other format of the form it names. A name that is
 * no variant, and a version that is no whole number from 0 to 15, are passed as they are: they are
 * the library's to refuse.
 */
function optionsOf(form: UuidForm, options: Options = {}): UuidFormatOptions {
  const variants = listOf(options, 'variants');
  const versions = listOf(options, 'versions');
  return {
    ...(form === 'HYPHENATED' ? {} : { form }),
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
const OCTET_FORMS: NonNullable<FormatAdapter['octetForms']> = [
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

/**
 * The text of a UUID's 36 characters in `form`, as the README's table of formats spells it: the
 * same, without the hyphens, or inside braces. It is the adapter's own, and asks the library
 * nothing.
 */
export function spelling(form: UuidForm, uuid: string): string {
  switch (form) {
    case 'HYPHENATED':
      return uuid;
    case 'COMPACT':
      return uuid.replaceAll('-', '');
    case 'BRACED':
      return `{${uuid}}`;
  }
}

/**
 * The conversion from the 16 octets an accepted case states, which makes the UUID whose text in
 * the case's form is the text written.
 */
function conversion(form: UuidForm, c: HubCase): readonly string[] {
  if (c.accepted === undefined || c.written === undefined) return [];
  const made = outcomeOf(() => recorded(uuidFromBytes, octetsOfFields(c.accepted ?? {})));
  if (!('value' in made)) return [`${uuidFromBytes.name} threw of the octets accepted`];
  ACCEPTED.push(made.value);
  return spelling(form, made.value) === c.written
    ? []
    : [`${uuidFromBytes.name} made ${made.value}, expected the UUID written ${c.written}`];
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

/** Of each form, what its adapter is made of beside the form. */
interface Form {
  readonly name: UuidForm;
  readonly standard: { readonly name: string; readonly format: object };
  readonly reasons: FormatAdapter['listing']['reasons'];
  readonly around: FormatAdapter['around'];
  readonly aroundOctets: NonNullable<FormatAdapter['aroundOctets']>;
}

function uuidFormatAdapter(form: Form): FormatAdapter {
  return {
    listing: {
      options: ['variants', 'versions'],
      reasons: form.reasons,
      constraints: ['variants', 'versions'],
      writes: true,
      writesValue: true,
    },
    factory: uuidFormat.name,
    make: (options, asCaller) =>
      recorded(uuidFormat, {
        ...optionsOf(form.name, options),
        ...(asCaller ? { readRefusal: READ, writeRefusal: WRITE } : {}),
      }),
    standard: form.standard,
    // Options no format is made of are a `RangeError`, of that class itself: a `UuidConstraintError`
    // is a subclass, which no factory throws.
    optionsRefusal: RangeError,
    violations: {
      name: uuidOptionViolations.name,
      refuses: (options) =>
        recorded(uuidOptionViolations, optionsOf(form.name, options)).length > 0,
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
    around: form.around,
    octetForms: OCTET_FORMS,
    aroundOctets: form.aroundOctets,
    unasked: { options: 'the options the format was made with, which every read is held to' },
    more: (c) => conversion(form.name, c),
    moreRequired: (c) => [
      ...(asksValue(c) ? VALUE_FUNCTIONS : []),
      ...(c.accepted !== undefined && c.written !== undefined ? [uuidFromBytes.name] : []),
    ],
  };
}

/*
 * Characters about a text such as would continue the form, one beyond U+FFFF before it: a range is
 * read from among them. Octets about a range of octets are no UTF-8: a lone continuation octet
 * before, and a lead octet with nothing after it after, so that a read of all it is given is
 * refused.
 */

/** The format `uuid`: RFC 9562's 36 characters, the format made with no form. */
export const UUID: FormatAdapter = uuidFormatAdapter({
  name: 'HYPHENATED',
  standard: { name: 'STANDARD_UUID_FORMAT', format: STANDARD_UUID_FORMAT },
  reasons: { DIGIT: true, SEPARATOR: true, LENGTH: true },
  around: { before: 'a\u{1F600}-', after: '0-0' },
  aroundOctets: { before: Uint8Array.of(0x61, 0x80, 0x2d), after: Uint8Array.of(0x30, 0x2d, 0xc3) },
});

/** The format `uuid-compact`: the 32 digits, the format made with the form `COMPACT`. */
export const UUID_COMPACT: FormatAdapter = uuidFormatAdapter({
  name: 'COMPACT',
  standard: { name: 'COMPACT_UUID_FORMAT', format: COMPACT_UUID_FORMAT },
  // Every place of the form holds a digit, so it is never refused for the separator.
  reasons: { DIGIT: true, LENGTH: true },
  around: { before: 'a\u{1F600}0', after: '00' },
  aroundOctets: { before: Uint8Array.of(0x61, 0x80, 0x30), after: Uint8Array.of(0x30, 0x30, 0xc3) },
});

/** The format `uuid-braced`: the 36 characters in braces, the format made with the form `BRACED`. */
export const UUID_BRACED: FormatAdapter = uuidFormatAdapter({
  name: 'BRACED',
  standard: { name: 'BRACED_UUID_FORMAT', format: BRACED_UUID_FORMAT },
  reasons: { DIGIT: true, SEPARATOR: true, LENGTH: true },
  around: { before: 'a\u{1F600}{', after: '}0' },
  aroundOctets: { before: Uint8Array.of(0x61, 0x80, 0x7b), after: Uint8Array.of(0x7d, 0x30, 0xc3) },
});

/**
 * How many times over the suite at the pin the reader asks each entry point, as the tally names
 * it, every format a case is asked of counted. It changes with the pin.
 */
const ASKED: Readonly<Record<string, number>> = {
  'isValid(UTF-8)': 11595,
  'isValid(a Buffer)': 13059,
  'isValid(a Uint8Array of another realm)': 13059,
  'isValid(a range of UTF-8)': 11595,
  'isValid(a range of a string)': 11619,
  'isValid(a range of octets)': 1464,
  'isValid(a view of UTF-8)': 11595,
  'isValid(a view of a SharedArrayBuffer)': 13059,
  'isValid(a view of octets)': 1464,
  'isValid(octets)': 1464,
  'isValid(string)': 11619,
  isWritable: 5637,
  'isWritable again': 420,
  isWritableParts: 5637,
  'isWritableParts again': 420,
  isWritableString: 11619,
  'read again': 210,
  'read back': 1514,
  'read(UTF-8)': 11595,
  'read(a Buffer)': 13059,
  'read(a Uint8Array of another realm)': 13059,
  'read(a range of UTF-8)': 11595,
  'read(a range of a string)': 11619,
  'read(a range of octets)': 1464,
  'read(a view of UTF-8)': 11595,
  'read(a view of a SharedArrayBuffer)': 13059,
  'read(a view of octets)': 1464,
  'read(octets)': 1464,
  'read(string)': 11619,
  'readString(UTF-8)': 11595,
  'readString(a Buffer)': 13059,
  'readString(a Uint8Array of another realm)': 13059,
  'readString(a range of UTF-8)': 11595,
  'readString(a range of a string)': 11619,
  'readString(a range of octets)': 1464,
  'readString(a view of UTF-8)': 11595,
  'readString(a view of a SharedArrayBuffer)': 13059,
  'readString(a view of octets)': 1464,
  'readString(octets)': 1464,
  'readString(string)': 11619,
  'readValue(UTF-8)': 11595,
  'readValue(a Buffer)': 13059,
  'readValue(a Uint8Array of another realm)': 13059,
  'readValue(a range of UTF-8)': 11595,
  'readValue(a range of a string)': 11619,
  'readValue(a range of octets)': 1464,
  'readValue(a view of UTF-8)': 11595,
  'readValue(a view of a SharedArrayBuffer)': 13059,
  'readValue(a view of octets)': 1464,
  'readValue(octets)': 1464,
  'readValue(string)': 11619,
  'tryRead(UTF-8)': 11595,
  'tryRead(a Buffer)': 13059,
  'tryRead(a Uint8Array of another realm)': 13059,
  'tryRead(a range of UTF-8)': 11595,
  'tryRead(a range of a string)': 11619,
  'tryRead(a range of octets)': 1464,
  'tryRead(a view of UTF-8)': 11595,
  'tryRead(a view of a SharedArrayBuffer)': 13059,
  'tryRead(a view of octets)': 1464,
  'tryRead(octets)': 1464,
  'tryRead(string)': 11619,
  'tryReadString(UTF-8)': 11595,
  'tryReadString(a Buffer)': 13059,
  'tryReadString(a Uint8Array of another realm)': 13059,
  'tryReadString(a range of UTF-8)': 11595,
  'tryReadString(a range of a string)': 11619,
  'tryReadString(a range of octets)': 1464,
  'tryReadString(a view of UTF-8)': 11595,
  'tryReadString(a view of a SharedArrayBuffer)': 13059,
  'tryReadString(a view of octets)': 1464,
  'tryReadString(octets)': 1464,
  'tryReadString(string)': 11619,
  'tryReadValue(UTF-8)': 11595,
  'tryReadValue(a Buffer)': 13059,
  'tryReadValue(a Uint8Array of another realm)': 13059,
  'tryReadValue(a range of UTF-8)': 11595,
  'tryReadValue(a range of a string)': 11619,
  'tryReadValue(a range of octets)': 1464,
  'tryReadValue(a view of UTF-8)': 11595,
  'tryReadValue(a view of a SharedArrayBuffer)': 13059,
  'tryReadValue(a view of octets)': 1464,
  'tryReadValue(octets)': 1464,
  'tryReadValue(string)': 11619,
  uuidEpochMilliseconds: 74230,
  uuidFormat: 24,
  uuidFromBytes: 1514,
  uuidOptionViolations: 4490,
  uuidTimestamp: 74230,
  uuidTimestampField: 74230,
  uuidToBytes: 74230,
  uuidVariant: 74230,
  uuidVersion: 74230,
  write: 5637,
  'write again': 420,
  writeParts: 5637,
  'writeParts again': 420,
  writeString: 11619,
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
export const COUNTS: Counts = { run: 5042, skipped: {}, asked: ASKED };

/** The adapter of ltr8-uuid. */
export function uuidAdapter(): Adapter {
  return {
    hub: 'ltr8-uuid',
    exports: EXPORTS,
    formats: { uuid: UUID, 'uuid-compact': UUID_COMPACT, 'uuid-braced': UUID_BRACED },
    counts: COUNTS,
    // The commit of the hub these figures are of, which scripts/fetch-references.sh fetches.
    pin: 'b053b6bc44cfb864ca74edacff0602cee35a10b2',
    // A refusal's class name, the name of its reason or constraint, and its index.
    refusalFields: { name: 'name', reason: 'name', constraint: 'name', index: 'figure' },
  };
}
