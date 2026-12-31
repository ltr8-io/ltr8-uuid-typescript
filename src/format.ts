import {
  UuidConstraintError,
  UuidSyntaxError,
  type UuidConstraint,
  type UuidSyntaxReason,
} from './errors.js';
import type { UuidVariant } from './fields.js';
import { isUint8Array, octetsOf } from './octets.js';
import { minted, type Uuid } from './uuid.js';

/**
 * The text a format reads and writes a UUID in, of 32 hexadecimal digits in groups of 8, 4, 4, 4
 * and 12:
 *
 * - `HYPHENATED`: RFC 9562's, the groups separated by single hyphens, 36 characters, as in
 *   `f81d4fae-7dec-11d0-a765-00a0c91e6bf6`.
 * - `COMPACT`: the 32 digits with no hyphen, as in `f81d4fae7dec11d0a76500a0c91e6bf6`.
 * - `BRACED`: the 36 characters of `HYPHENATED` inside `{` and `}`, 38 characters, as in
 *   `{f81d4fae-7dec-11d0-a765-00a0c91e6bf6}`: the curly braced GUID string of Microsoft's MS-DTYP,
 *   section 2.3.4.3.
 *
 * One UUID, written in three ways: a text of each form of it reads to the same `Uuid`.
 *
 * A minor version may add a form; a caller that matches every form keeps a default case.
 */
export type UuidForm = 'HYPHENATED' | 'COMPACT' | 'BRACED';

/**
 * The options a format is made of. Each is unset until given, and a list given is the set of what
 * it holds, in any order and any number of times: never a way of saying the option is unset. Each
 * list admits what it holds, so an empty one admits no UUID and makes no format. The lists are
 * copied when the format is made, so changing one later changes nothing.
 *
 * - `form`: the text read and written, `HYPHENATED` where it is not given.
 * - `variants`: the variants admitted. Unset, every variant is admitted.
 * - `versions`: the versions admitted, each a whole number from 0 to 15. Unset, every version is
 *   admitted. Set, only the variant `IETF` is admitted, the only one in which a UUID has a
 *   version, whatever else `variants` holds.
 * - `readRefusal`, `writeRefusal`: what a refused read and a refused write throw, the library's
 *   own errors where they are not given.
 *
 * A format writes its form in lower case, whatever the other options.
 */
export interface UuidFormatOptions {
  readonly form?: UuidForm;
  readonly variants?: readonly UuidVariant[];
  readonly versions?: readonly number[];
  readonly readRefusal?: UuidReadRefusal;
  readonly writeRefusal?: UuidWriteRefusal;
}

/**
 * The options a format holds: the form, `HYPHENATED` where none was given, and each list as given,
 * frozen, and absent where it was not given, since an unset option admits everything. A format made
 * again from them, with the same refusals, reads and writes as the first. It holds no refusal.
 */
export interface ResolvedUuidFormatOptions {
  readonly form: UuidForm;
  readonly variants?: readonly UuidVariant[];
  readonly versions?: readonly number[];
}

/** An option of a format, named as the options object spells it. */
export type UuidOption = 'variants' | 'versions';

/**
 * What is wrong with options no format can be made with:
 *
 * - `EMPTY`: the option is set to an empty list, which admits no UUID.
 * - `OUT_OF_RANGE`: the entry of `versions` at {@link UuidOptionViolation.index} is not one a
 *   UUID can have: a whole number from 0 to 15.
 * - `CONFLICT`: the option and {@link UuidOptionViolation.other} admit no UUID between them:
 *   `versions` is set while `variants` is set without `IETF`, the only variant in which a UUID
 *   has a version.
 *
 * A minor version may add a reason; a caller that matches every reason keeps a default case.
 */
export type UuidOptionRule = 'EMPTY' | 'OUT_OF_RANGE' | 'CONFLICT';

/** One reason options make no format, as frozen plain data. */
export interface UuidOptionViolation {
  /** What is wrong. */
  readonly rule: UuidOptionRule;
  /** The option at fault. */
  readonly option: UuidOption;
  /** For `CONFLICT`: the option it admits no UUID with. Absent otherwise. */
  readonly other?: UuidOption;
  /** For `OUT_OF_RANGE`: the index in the list of the entry at fault. Absent otherwise. */
  readonly index?: number;
  /** The violation in words, for reading: it may change. */
  readonly message: string;
}

/**
 * What a read makes of a UUID's two halves, given at the read in place of a `Uuid` made: `most`
 * the first 8 octets and `least` the last 8, each a whole number from 0 to 2^64 - 1, the first
 * octet the most significant. It is called once, after the whole text is judged, and never for a
 * text refused. What it answers is the read's answer; an answer of `null` or `undefined` is the
 * caller's fault, a `TypeError`.
 */
export type UuidValue<T> = (most: bigint, least: bigint) => T;

/**
 * What a read of a {@link UuidFormat} throws in place of the UUID of a text it refuses: the format
 * is made with one, and throws what it answers. Each method is handed the very text the read was
 * given, the same string or the same `Uint8Array`, and the range read, `from` to `to` in the
 * text's own unit; then the format that refused, whose options it may read back; then why. It
 * answers the error to throw. It is called only where a read that throws refuses: never by a
 * `tryRead…` or `isValid`. No method has a default.
 */
export interface UuidReadRefusal {
  /**
   * The error for `from` to `to` of `text`, which is not a UUID's text in the format's form, for
   * `reason` at `index`: an index into `text`, not into the range, counting UTF-16 units of a
   * string and octets of a `Uint8Array`.
   */
  syntax(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: UuidFormat,
    reason: UuidSyntaxReason,
    index: number,
  ): Error;

  /**
   * The error for `from` to `to` of `text`, a UUID's form whose UUID breaks `constraint`, the first
   * option in judging order it breaks. The variant and the version found are handed whichever
   * option refused, so that a refusal words what it found without reading the text again:
   * `variant` the UUID's, as `uuidVariant` answers it, and `version` the four version bits as
   * written, 0 to 15, the first digit of the third group, handed whatever the variant and a version
   * only where `variant` is `IETF`.
   */
  constraint(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: UuidFormat,
    constraint: UuidConstraint,
    variant: UuidVariant,
    version: number,
  ): Error;
}

/**
 * What a write of a {@link UuidFormat} throws in place of the text of a value it refuses: the
 * format is made with one, and throws what it answers. A write refuses where the format's read
 * would refuse the text it would write: a UUID the options refuse, and a text given to
 * `writeString` that is not a UUID's form or names one they refuse. Every 128 bits have a text, so
 * no value is refused for want of one. Each method is handed a text, then the format that refused,
 * then why: of `writeString` the caller's own string, and of a UUID or its halves the text the
 * write would have answered, the format's form in lower case. It answers
 * the error to throw. It is called only where a write refuses: never by an `isWritable…`. No
 * method has a default.
 */
export interface UuidWriteRefusal {
  /**
   * The error for `text`, given to {@link UuidFormat.writeString}, which the format's read refuses
   * for `reason` at `index`, an index into `text`. Only a write of a text reaches it: the text of
   * a UUID or of its halves is always of the form.
   */
  syntax(text: string, format: UuidFormat, reason: UuidSyntaxReason, index: number): Error;

  /**
   * The error for a UUID the format's options refuse, given as a text, as a `Uuid` or as its
   * halves, which breaks `constraint`, the first option in judging order it breaks. `text` is all
   * of the UUID in the format's form: 36, 32 or 38 characters. `variant` and `version` are handed
   * as a read's refusal is handed them, of the first digits of the fourth and the third groups of
   * `text`.
   */
  constraint(
    text: string,
    format: UuidFormat,
    constraint: UuidConstraint,
    variant: UuidVariant,
    version: number,
  ): Error;
}

/**
 * Reads a UUID and writes it, in one form and under one set of options: from {@link uuidFormat}.
 * It is frozen, holds no state, and keeps nothing it read; each of its functions may be taken from
 * it and called apart, so that `const read = format.read` is the read bound to the format.
 *
 * **A read** takes a `string`, or a `Uint8Array` of the text's octets as ASCII or UTF-8, and reads
 * `from` to `to` of it, all of it where they are not given. The text is exactly of the format's
 * form ({@link UuidForm}): 36 characters of `HYPHENATED`, 32 of `COMPACT` and 38 of `BRACED`. A
 * digit is `0` to `9`, `a` to `f` or `A` to `F`, and the cases may be mixed; each other place takes
 * its one character, a hyphen or a brace. Nothing else is accepted: no text of another form, no
 * `urn:uuid:` prefix, no space before or after, and no digit of another script. Each character is
 * judged from the left, before the length, and a refusal names the first out of place, or the
 * length where every character up to the form's last is as the form requires. Then the UUID is
 * judged by the options: `variants`, then `versions`. A refusal's index is into the text given,
 * from its start and not from `from`: UTF-16 units of a string, octets of a `Uint8Array`. Every
 * character before it is ASCII. Each octet is judged as it stands, so one beyond ASCII is never a
 * digit, a hyphen nor a brace. The reads of a format agree: each reads a text exactly where the
 * others do.
 *
 * **A write** answers the text, a `string`, which the caller appends where it will; a write that
 * refuses throws and answers nothing. It writes the format's form in lower case under every
 * option, and what it writes, its read gives back as the same UUID. It refuses what its read would
 * refuse the text of, for the same constraint. {@link readString} and {@link writeString} go both
 * ways, the text as given.
 *
 * @throws TypeError from any read, where `text` is neither a string nor a `Uint8Array`, but from a
 *   `tryRead…` and `isValid`, which answer none; from any write, where its argument is not of its
 *   type
 * @throws RangeError from any read, where `from` and `to` are not integers with
 *   `0 <= from <= to <= text.length`
 */
export interface UuidFormat {
  /** The options the format holds, its form among them. */
  readonly options: ResolvedUuidFormatOptions;

  /**
   * The UUID `from` to `to` of `text` names: RFC 9562's 36 characters in lower case, whatever the
   * form it was read in.
   *
   * @throws what the format's read refusal answers, by default a {@link UuidSyntaxError} or a
   *   {@link UuidConstraintError}
   */
  readonly read: (text: string | Uint8Array, from?: number, to?: number) => Uuid;

  /** The UUID {@link read} would answer, or `undefined` where it would refuse. */
  readonly tryRead: (text: string | Uint8Array, from?: number, to?: number) => Uuid | undefined;

  /**
   * What `value` makes of the two halves of the UUID `from` to `to` of `text` names: {@link read}'s
   * UUID, made into the caller's own value with no `Uuid` made.
   *
   * @throws what the format's read refusal answers, as {@link read} does
   * @throws TypeError where `value` is not a function, or it answers `null` or `undefined`
   */
  readonly readValue: <T>(
    text: string | Uint8Array,
    value: UuidValue<T>,
    from?: number,
    to?: number,
  ) => T;

  /**
   * What {@link readValue} would answer, or `undefined` where the format would refuse the text.
   *
   * @throws TypeError as {@link readValue} does, but for a text
   */
  readonly tryReadValue: <T>(
    text: string | Uint8Array,
    value: UuidValue<T>,
    from?: number,
    to?: number,
  ) => T | undefined;

  /**
   * `from` to `to` of `text` as it was given, its digits in their case, judged as {@link read}
   * judges it. Octets are answered as the ASCII text they are.
   *
   * @throws what the format's read refusal answers, as {@link read} does
   */
  readonly readString: (text: string | Uint8Array, from?: number, to?: number) => string;

  /** What {@link readString} would answer, or `undefined` where it would refuse. */
  readonly tryReadString: (
    text: string | Uint8Array,
    from?: number,
    to?: number,
  ) => string | undefined;

  /** Whether {@link read} would answer a UUID. It calls no refusal and makes no error. */
  readonly isValid: (text: string | Uint8Array, from?: number, to?: number) => boolean;

  /**
   * The text of `uuid` in the format's form, in lower case: of `HYPHENATED` `uuid` itself.
   *
   * @throws what the format's write refusal answers for `constraint`, by default a
   *   {@link UuidConstraintError}, where an option refuses the UUID
   * @throws TypeError where `uuid` is not a UUID's lower-case text
   */
  readonly write: (uuid: Uuid) => string;

  /**
   * The text of the UUID of the halves `most` and `least`, the halves a {@link UuidValue} is
   * handed: the write of a caller's own value, the inverse of {@link readValue}.
   *
   * @throws what the format's write refusal answers, as {@link write} does
   * @throws TypeError where a half is not a `bigint`
   * @throws RangeError where a half is outside 0 to 2^64 - 1
   */
  readonly writeParts: (most: bigint, least: bigint) => string;

  /**
   * `text` itself, its digits in their case, where {@link readString} reads it.
   *
   * @throws what the format's write refusal answers: `syntax`, by default a
   *   {@link UuidSyntaxError}, where the text is not of the form, and `constraint` as
   *   {@link write}
   * @throws TypeError where `text` is not a string
   */
  readonly writeString: (text: string) => string;

  /**
   * Whether {@link write} would answer a text: `false` for what is no UUID, where `write` throws
   * `TypeError`. It never throws for the value it is given, but what the caller's own code throws;
   * it calls no refusal and makes no error.
   */
  readonly isWritable: (uuid: Uuid) => boolean;

  /**
   * Whether {@link writeParts} would answer a text: `false` for halves that are no `bigint` or are
   * outside 0 to 2^64 - 1. It never throws for the value it is given, but what the caller's own
   * code throws; it calls no refusal and makes no error.
   */
  readonly isWritableParts: (most: bigint, least: bigint) => boolean;

  /**
   * Whether {@link writeString} would answer a text, which is where {@link isValid} answers true:
   * `false` for what is no string. It never throws for the value it is given, but what the
   * caller's own code throws; it calls no refusal and makes no error.
   */
  readonly isWritableString: (text: string) => boolean;
}

const LENGTH = 36;
const HYPHEN = 0x2d;
const VERSIONS = 16;
/** The index in a UUID's text of the version's digit, the first of the third group. */
const VERSION_AT = 14;
/** The index in a UUID's text of the variant's digit, the first of the fourth group. */
const VARIANT_AT = 19;
const HALF = 1n << 64n;
const OPEN = 0x7b;
const CLOSE = 0x7d;

/**
 * Where a form's text holds what: its length; `digits`, the place of each of its 32 digits in
 * order; and `variantAt` and `versionAt`, the places of the first digits of the fourth and the
 * third groups. `out` is a text of the form as character codes, whose digits a read or a write
 * sets just before it makes its one string of them: no caller's code runs between the two.
 */
interface Layout {
  readonly length: number;
  readonly digits: readonly number[];
  readonly variantAt: number;
  readonly versionAt: number;
  readonly out: number[];
}

function layoutOf(open: string, hyphen: string, close: string): Layout {
  const groups = [8, 4, 4, 4, 12].map((size) => '0'.repeat(size));
  const text = `${open}${groups.join(hyphen)}${close}`;
  const digits: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '0') {
      digits.push(i);
    }
  }
  return {
    length: text.length,
    digits,
    variantAt: digits[16] ?? 0,
    versionAt: digits[12] ?? 0,
    out: Array.from(text, (character) => character.charCodeAt(0)),
  };
}

/** Each form once, with its layout: the type refuses a table that lacks one. */
const LAYOUTS: Readonly<Record<UuidForm, Layout>> = {
  HYPHENATED: layoutOf('', '-', ''),
  COMPACT: layoutOf('', '', ''),
  BRACED: layoutOf('{', '-', '}'),
};

/** Each variant once, with its bit in a format's set: the type refuses a table that lacks one. */
const VARIANT_BITS: Readonly<Record<UuidVariant, number>> = {
  NCS_COMPATIBLE: 1,
  IETF: 2,
  MICROSOFT_COMPATIBLE: 4,
  RESERVED_FUTURE: 8,
};

/**
 * What a read of a {@link UuidFormat} throws where it is made with no read refusal: a
 * {@link UuidSyntaxError} of the reason and the index, or a {@link UuidConstraintError} of the
 * constraint, and nothing of the text, nor the UUID, its variant or its version. A caller that
 * refuses one kind its own way spreads it: `{ ...UUID_READ_REFUSAL, syntax }`.
 */
export const UUID_READ_REFUSAL: UuidReadRefusal = Object.freeze({
  syntax: (
    text: string | Uint8Array,
    from: number,
    to: number,
    format: UuidFormat,
    reason: UuidSyntaxReason,
    index: number,
  ) => new UuidSyntaxError(reason, index, part(text, from, to), formHanded(format)),
  constraint: (
    _text: string | Uint8Array,
    _from: number,
    _to: number,
    _format: UuidFormat,
    constraint: UuidConstraint,
  ) => new UuidConstraintError(constraint),
});

/**
 * What a write of a {@link UuidFormat} throws where it is made with no write refusal: a
 * {@link UuidSyntaxError} or a {@link UuidConstraintError}, holding nothing of what it is handed.
 */
export const UUID_WRITE_REFUSAL: UuidWriteRefusal = Object.freeze({
  syntax: (text: string, format: UuidFormat, reason: UuidSyntaxReason, index: number) =>
    new UuidSyntaxError(reason, index, text, formHanded(format)),
  constraint: (_text: string, _format: UuidFormat, constraint: UuidConstraint) =>
    new UuidConstraintError(constraint),
});

/** The options as a format holds them, each read once from the caller's object. */
interface Given {
  readonly form: UuidForm;
  readonly variants?: readonly UuidVariant[];
  readonly versions?: readonly number[];
  readonly readRefusal: UuidReadRefusal;
  readonly writeRefusal: UuidWriteRefusal;
}

/**
 * Judges options without making a format: every violation, in this order. First `variants`, and
 * then `versions`, set to an empty list, as `EMPTY`. Then each entry of `versions` that is not a
 * whole number from 0 to 15, in the order given, as `OUT_OF_RANGE` with its index. Then
 * `versions` set while `variants` is set without `IETF`, as `CONFLICT` with `variants`. Options a
 * format can be made with answer an empty list. The list and each violation are frozen. The
 * refusals are checked for their type alone.
 *
 * @throws TypeError if `options` is not an object, `form` is not one of the three forms, a list
 *   is not an array, `variants` holds a value that is not one of the four variants, `versions`
 *   holds a value that is not a number, or a refusal is not an object of the functions its type
 *   names
 */
export function uuidOptionViolations(
  options: UuidFormatOptions = {},
): readonly UuidOptionViolation[] {
  return violationsOf(given(options));
}

/**
 * Makes a format of the form given that admits only the variants and versions given. With no
 * option set it reads and writes RFC 9562's 36 characters of every UUID, as
 * {@link STANDARD_UUID_FORMAT} does, with the library's own refusals. A form changes the text
 * alone: the UUID read, and what the options judge of it, are the same in every form.
 *
 * A UUID is judged in the order `UuidConstraint` lists, and a refusal names the option that
 * refused it. Its variant must be one of `variants` where that is set. Then, where `versions` is
 * set, its variant must be `IETF` and its version one of `versions`. So `versions` refuses a UUID
 * of any other variant whether or not `variants` is set, the all-zero and the all-one UUIDs among
 * them.
 *
 * Each option is read once from `options`, and each method of a refusal once, when the format is
 * made; a list is read by index, its length once, and copied.
 *
 * @throws RangeError for options no format can be made with, at the first violation
 *   {@link uuidOptionViolations} lists
 * @throws TypeError as {@link uuidOptionViolations} does
 */
export function uuidFormat(options: UuidFormatOptions = {}): UuidFormat {
  const held = given(options);
  const [first] = violationsOf(held);
  if (first !== undefined) {
    throw new RangeError(first.message);
  }
  const { form, variants, versions, readRefusal, writeRefusal } = held;
  const layout = LAYOUTS[form];
  const { variantAt, versionAt } = layout;
  const variantSet = variants === undefined ? undefined : bitsOf(variants, VARIANT_BITS);
  const versionSet = versions === undefined ? undefined : versionBits(versions);
  const resolved: ResolvedUuidFormatOptions = Object.freeze({
    form,
    ...(variants === undefined ? {} : { variants }),
    ...(versions === undefined ? {} : { versions }),
  });

  /** The first option a UUID of these two digits breaks, or `undefined` where none does. */
  const broken = (variantDigit: number, versionDigit: number): UuidConstraint | undefined => {
    const variant = variantOf(variantDigit);
    if (variantSet !== undefined && (variantSet & VARIANT_BITS[variant]) === 0) {
      return 'VARIANTS';
    }
    if (
      versionSet !== undefined &&
      (variant !== 'IETF' || (versionSet & (1 << versionDigit)) === 0)
    ) {
      return 'VERSIONS';
    }
    return undefined;
  };

  /** Whether `from` to `to` of a text the library holds is read: its form, then the options. */
  const admits = (text: string | Uint8Array, from: number, to: number): boolean =>
    faultAt(text, from, to, form) < 0 &&
    broken(digitAt(text, from + variantAt), digitAt(text, from + versionAt)) === undefined;

  /**
   * The text of a read that throws, as the library holds it, and the start of its range; or the
   * refusal thrown, which is handed the caller's own text.
   */
  const judged = (
    given: string | Uint8Array,
    from: number | undefined,
    to: number | undefined,
  ): readonly [string | Uint8Array, number, number] => {
    const text = heldText(checkedText(given));
    const [start, end] = rangeOf(text, from, to);
    const at = faultAt(text, start, end, form);
    if (at >= 0) {
      throw readRefusal.syntax(given, start, end, format, reasonAt(at, start, end, form), at);
    }
    const variantDigit = digitAt(text, start + variantAt);
    const versionDigit = digitAt(text, start + versionAt);
    const constraint = broken(variantDigit, versionDigit);
    if (constraint !== undefined) {
      throw readRefusal.constraint(
        given,
        start,
        end,
        format,
        constraint,
        variantOf(variantDigit),
        versionDigit,
      );
    }
    return [text, start, end];
  };

  /**
   * The text of a quiet read, as the library holds it, and its range; or `undefined` where the
   * text is refused or is none.
   */
  const quiet = (
    given: string | Uint8Array,
    from: number | undefined,
    to: number | undefined,
  ): readonly [string | Uint8Array, number, number] | undefined => {
    if (!isText(given)) {
      return undefined;
    }
    const text = heldText(given);
    const [start, end] = rangeOf(text, from, to);
    return admits(text, start, end) ? [text, start, end] : undefined;
  };

  /** The UUID of a text whose form is judged, which is its text, or its digits, in lower case. */
  const uuidOf = (text: string | Uint8Array, from: number): Uuid => {
    if (form !== 'HYPHENATED') {
      return uuidOfDigits(text, from, layout);
    }
    if (typeof text === 'string') {
      return minted(text.slice(from, from + LENGTH).toLowerCase());
    }
    let out = '';
    for (let i = from; i < from + LENGTH; i++) {
      // Of a digit, a letter and a hyphen of ASCII, the bit 0x20 is set exactly in lower case.
      out += String.fromCharCode((text[i] ?? 0) | 0x20);
    }
    return minted(out);
  };

  const made = <T>(text: string | Uint8Array, from: number, value: UuidValue<T>): T => {
    const uuid = uuidOf(text, from);
    return answered(
      value(
        BigInt(`0x${uuid.slice(0, 8)}${uuid.slice(9, 13)}${uuid.slice(14, 18)}`),
        BigInt(`0x${uuid.slice(19, 23)}${uuid.slice(24, LENGTH)}`),
      ),
    );
  };

  /** A text of the form judged by the options, or the refusal thrown, handed the text. */
  const written = (text: string): string => {
    const variantDigit = digitAt(text, variantAt);
    const versionDigit = digitAt(text, versionAt);
    const constraint = broken(variantDigit, versionDigit);
    if (constraint !== undefined) {
      throw writeRefusal.constraint(
        text,
        format,
        constraint,
        variantOf(variantDigit),
        versionDigit,
      );
    }
    return text;
  };

  const format: UuidFormat = Object.freeze({
    options: resolved,
    read: (given: string | Uint8Array, from?: number, to?: number) => {
      const [text, start] = judged(given, from, to);
      return uuidOf(text, start);
    },
    tryRead: (given: string | Uint8Array, from?: number, to?: number) => {
      const read = quiet(given, from, to);
      return read === undefined ? undefined : uuidOf(read[0], read[1]);
    },
    readValue: <T>(
      given: string | Uint8Array,
      value: UuidValue<T>,
      from?: number,
      to?: number,
    ): T => {
      const checked = checkedValue(value);
      const [text, start] = judged(given, from, to);
      return made(text, start, checked);
    },
    tryReadValue: <T>(
      given: string | Uint8Array,
      value: UuidValue<T>,
      from?: number,
      to?: number,
    ): T | undefined => {
      const checked = checkedValue(value);
      const read = quiet(given, from, to);
      return read === undefined ? undefined : made(read[0], read[1], checked);
    },
    readString: (given: string | Uint8Array, from?: number, to?: number) => {
      const [text, start, end] = judged(given, from, to);
      return stringOf(text, start, end);
    },
    tryReadString: (given: string | Uint8Array, from?: number, to?: number) => {
      const read = quiet(given, from, to);
      return read === undefined ? undefined : stringOf(...read);
    },
    isValid: (text: string | Uint8Array, from?: number, to?: number) =>
      quiet(text, from, to) !== undefined,
    write: (uuid: Uuid) => {
      const checked = checkedUuid(uuid);
      return written(form === 'HYPHENATED' ? checked : respelt(checked, layout));
    },
    writeParts: (most: bigint, least: bigint) => {
      const high = checkedHalf(most, 'most');
      const low = checkedHalf(least, 'least');
      return written(form === 'HYPHENATED' ? spelt(high, low) : speltIn(high, low, layout));
    },
    writeString: (text: string) => {
      if (typeof text !== 'string') {
        throw new TypeError('text must be a string');
      }
      const at = faultAt(text, 0, text.length, form);
      if (at >= 0) {
        throw writeRefusal.syntax(text, format, reasonAt(at, 0, text.length, form), at);
      }
      return written(text);
    },
    isWritable: (uuid: Uuid) =>
      isUuid(uuid) && broken(digitAt(uuid, VARIANT_AT), digitAt(uuid, VERSION_AT)) === undefined,
    isWritableParts: (most: bigint, least: bigint) =>
      isHalf(most) &&
      isHalf(least) &&
      broken(Number(least >> 60n), Number((most >> 12n) & 0xfn)) === undefined,
    isWritableString: (text: string) => typeof text === 'string' && admits(text, 0, text.length),
  });
  return format;
}

/**
 * The format of no option: it reads and writes RFC 9562's 36 characters of every UUID, and refuses
 * with the library's own errors.
 */
export const STANDARD_UUID_FORMAT: UuidFormat = uuidFormat();

/** The format of the form `COMPACT` and of no other option: the 32 digits of every UUID. */
export const COMPACT_UUID_FORMAT: UuidFormat = uuidFormat({ form: 'COMPACT' });

/** The format of the form `BRACED` and of no other option: the 38 characters of every UUID. */
export const BRACED_UUID_FORMAT: UuidFormat = uuidFormat({ form: 'BRACED' });

/**
 * The index a refusal of `from` to `to` of `text` states in `form`, and -1 where the range is a
 * text of the form: of the first character out of place, and, where only the length is wrong, of
 * the character after the form's last where there are more and the end of the range where there
 * are fewer.
 */
function faultAt(text: string | Uint8Array, from: number, to: number, form: UuidForm): number {
  if (form === 'COMPACT') {
    return compactFaultAt(text, from, to);
  }
  if (form === 'BRACED') {
    return bracedFaultAt(text, from, to);
  }
  const end = from + Math.min(to - from, LENGTH);
  // Each character is judged before the length, so that the refusal names the same index in
  // every port, whose strings count a character outside ASCII in units of their own, and the
  // same index over a text's octets.
  for (let i = from; i < end; i++) {
    const unit = typeof text === 'string' ? text.charCodeAt(i) : (text[i] ?? 0);
    if (isSeparatorPlace(i - from) ? unit !== HYPHEN : !isHexDigit(unit)) {
      return i;
    }
  }
  return to - from === LENGTH ? -1 : end;
}

/** {@link faultAt} of `COMPACT`, every place of which takes a digit. */
function compactFaultAt(text: string | Uint8Array, from: number, to: number): number {
  const length = LAYOUTS.COMPACT.length;
  const end = from + Math.min(to - from, length);
  for (let i = from; i < end; i++) {
    if (!isHexDigit(typeof text === 'string' ? text.charCodeAt(i) : (text[i] ?? 0))) {
      return i;
    }
  }
  return to - from === length ? -1 : end;
}

/** {@link faultAt} of `BRACED`, the places of `HYPHENATED` one further on, between braces. */
function bracedFaultAt(text: string | Uint8Array, from: number, to: number): number {
  const length = LAYOUTS.BRACED.length;
  const end = from + Math.min(to - from, length);
  for (let i = from; i < end; i++) {
    const unit = typeof text === 'string' ? text.charCodeAt(i) : (text[i] ?? 0);
    const place = i - from;
    if (
      place === 0
        ? unit !== OPEN
        : place === length - 1
          ? unit !== CLOSE
          : isSeparatorPlace(place - 1)
            ? unit !== HYPHEN
            : !isHexDigit(unit)
    ) {
      return i;
    }
  }
  return to - from === length ? -1 : end;
}

/**
 * The reason for a refusal at `index` in `form`: a character within the form's length is judged
 * before the length, and one in a place that takes no digit is the separator's.
 */
function reasonAt(index: number, from: number, to: number, form: UuidForm): UuidSyntaxReason {
  const { length } = LAYOUTS[form];
  if (index === from + Math.min(to - from, length)) {
    return 'LENGTH';
  }
  const place = index - from;
  switch (form) {
    case 'HYPHENATED':
      return isSeparatorPlace(place) ? 'SEPARATOR' : 'DIGIT';
    case 'COMPACT':
      return 'DIGIT';
    case 'BRACED':
      return place === 0 || place === length - 1 || isSeparatorPlace(place - 1)
        ? 'SEPARATOR'
        : 'DIGIT';
  }
}

function isSeparatorPlace(place: number): boolean {
  return place === 8 || place === 13 || place === 18 || place === 23;
}

/** By unit and not by the host's own conversion, which takes the digits of every script. */
function isHexDigit(unit: number): boolean {
  return (
    (unit >= 0x30 && unit <= 0x39) ||
    (unit >= 0x61 && unit <= 0x66) ||
    (unit >= 0x41 && unit <= 0x46)
  );
}

/** The value of the hexadecimal digit at `index` of a text whose form is judged. */
function digitAt(text: string | Uint8Array, index: number): number {
  const unit = typeof text === 'string' ? text.charCodeAt(index) : (text[index] ?? 0);
  // `0`-`9` are below 0x40; of a letter, the bit 0x20 is its case, and its low bits 1 to 6.
  return unit < 0x40 ? unit - 0x30 : (unit & 0x7) + 9;
}

/** The variant of the first digit of a UUID's fourth group. */
function variantOf(digit: number): UuidVariant {
  if (digit < 0x8) {
    return 'NCS_COMPATIBLE';
  }
  if (digit < 0xc) {
    return 'IETF';
  }
  return digit < 0xe ? 'MICROSOFT_COMPATIBLE' : 'RESERVED_FUTURE';
}

/** The text of the halves of a UUID, RFC 9562's form in lower case. */
function spelt(most: bigint, least: bigint): string {
  const high = most.toString(16).padStart(16, '0');
  const low = least.toString(16).padStart(16, '0');
  return (
    `${high.slice(0, 8)}-${high.slice(8, 12)}-${high.slice(12, 16)}-` +
    `${low.slice(0, 4)}-${low.slice(4, 16)}`
  );
}

/**
 * The UUID of the 32 digits from `from` of a text of `layout`'s form whose form is judged: the one
 * string the read of a form other than `HYPHENATED` makes, whose text is never the UUID's own.
 */
function uuidOfDigits(text: string | Uint8Array, from: number, layout: Layout): Uuid {
  const { out, digits } = LAYOUTS.HYPHENATED;
  for (let k = 0; k < 32; k++) {
    const at = from + (layout.digits[k] ?? 0);
    const unit = typeof text === 'string' ? text.charCodeAt(at) : (text[at] ?? 0);
    // Of a digit and a letter of ASCII, the bit 0x20 is set exactly in lower case.
    out[digits[k] ?? 0] = unit | 0x20;
  }
  return minted(String.fromCharCode.apply(null, out));
}

/** The text of `uuid` in `layout`'s form: the one string the write makes. */
function respelt(uuid: Uuid, layout: Layout): string {
  const { out, digits } = layout;
  const from = LAYOUTS.HYPHENATED.digits;
  for (let k = 0; k < 32; k++) {
    out[digits[k] ?? 0] = uuid.charCodeAt(from[k] ?? 0);
  }
  return String.fromCharCode.apply(null, out);
}

/**
 * The text of the halves of a UUID in `layout`'s form, in lower case: the digits of each half as
 * {@link spelt} makes them, and then one string.
 */
function speltIn(most: bigint, least: bigint, layout: Layout): string {
  const high = most.toString(16).padStart(16, '0');
  const low = least.toString(16).padStart(16, '0');
  const { out, digits } = layout;
  for (let k = 0; k < 16; k++) {
    out[digits[k] ?? 0] = high.charCodeAt(k);
    out[digits[k + 16] ?? 0] = low.charCodeAt(k);
  }
  return String.fromCharCode.apply(null, out);
}

/** Whether a value given as a half is one: a caller outside the type checker may give anything. */
function isHalf(half: unknown): half is bigint {
  return typeof half === 'bigint' && half >= 0n && half < HALF;
}

function checkedHalf(half: unknown, name: string): bigint {
  if (typeof half !== 'bigint') {
    throw new TypeError(`${name} must be a bigint`);
  }
  if (half < 0n || half >= HALF) {
    throw new RangeError(`${name} must be from 0 to 2^64 - 1`);
  }
  return half;
}

/**
 * Whether a value given as a UUID is one: a string of RFC 9562's form in lower case, as only a
 * read and `uuidFromBytes` make one. The type holds only when a program is compiled.
 */
function isUuid(uuid: unknown): uuid is Uuid {
  if (typeof uuid !== 'string' || uuid.length !== LENGTH) {
    return false;
  }
  for (let i = 0; i < LENGTH; i++) {
    const unit = uuid.charCodeAt(i);
    if (
      isSeparatorPlace(i)
        ? unit !== HYPHEN
        : !((unit >= 0x30 && unit <= 0x39) || (unit >= 0x61 && unit <= 0x66))
    ) {
      return false;
    }
  }
  return true;
}

function checkedUuid(uuid: unknown): Uuid {
  if (!isUuid(uuid)) {
    throw new TypeError('uuid must be a UUID, its text in lower case');
  }
  return uuid;
}

function checkedValue<T>(value: UuidValue<T>): UuidValue<T> {
  const given: unknown = value;
  if (typeof given !== 'function') {
    throw new TypeError('value must be a function of the two halves');
  }
  return value;
}

function answered<T>(value: T): T {
  if (value === null || value === undefined) {
    throw new TypeError('the value function answered no value');
  }
  return value;
}

/**
 * Whether a value given as a text is one: a caller outside the type checker may give anything. A
 * `Uint8Array` is judged by the host's brand alone, so that a `Buffer`, a subclass and a view of
 * another realm are read, and a `DataView` or another typed array given `Uint8Array.prototype`,
 * or a proxy, is none. The judgment runs none of the caller's code and throws for nothing.
 */
function isText(text: unknown): text is string | Uint8Array {
  return typeof text === 'string' || isUint8Array(text);
}

function checkedText(text: unknown): string | Uint8Array {
  if (!isText(text)) {
    throw new TypeError('text must be a string or a Uint8Array');
  }
  return text;
}

/** A text as the library reads it: a string itself, and octets as a plain view of its own. */
function heldText(text: string | Uint8Array): string | Uint8Array {
  return typeof text === 'string' ? text : octetsOf(text);
}

/** The range `from` to `to` of `text`, the whole of it where they are not given. */
function rangeOf(
  text: string | Uint8Array,
  from: number | undefined,
  to: number | undefined,
): readonly [number, number] {
  // Only `undefined` is an absent bound: `null` is no integer, and is refused below, where `??`
  // would read it as absent.
  // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
  const start = from === undefined ? 0 : from;
  // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
  const end = to === undefined ? text.length : to;
  if (!(Number.isInteger(start) && Number.isInteger(end) && 0 <= start && start <= end)) {
    throw new RangeError('from and to must be integers with 0 <= from <= to');
  }
  if (end > text.length) {
    throw new RangeError('to must be at most the length of the text');
  }
  // Adding 0 makes an index written -0 the zero every other is.
  return [start + 0, end + 0];
}

/** `from` to `to` of a text judged to be a UUID's, as given: of octets, the ASCII they are. */
function stringOf(text: string | Uint8Array, from: number, to: number): string {
  if (typeof text === 'string') {
    return text.slice(from, to);
  }
  let out = '';
  for (let i = from; i < to; i++) {
    out += String.fromCharCode(text[i] ?? 0);
  }
  return out;
}

/**
 * `from` to `to` of a text a refusal is handed, for the length its message states: of octets, a
 * plain view the library makes, so that nothing of the caller's view is called.
 */
function part(text: string | Uint8Array, from: number, to: number): string | Uint8Array {
  if (typeof text === 'string') {
    return from === 0 && to === text.length ? text : text.slice(from, to);
  }
  return octetsOf(text).subarray(from, to);
}

/** The set of `members`, as the bits the table gives each. */
function bitsOf<K extends string>(
  members: readonly K[],
  bits: Readonly<Record<K, number>>,
): number {
  let set = 0;
  for (const member of members) {
    set |= bits[member];
  }
  return set;
}

function versionBits(versions: readonly number[]): number {
  let set = 0;
  for (const version of versions) {
    set |= 1 << version;
  }
  return set;
}

/**
 * The options read once each, each list copied by index over one read of its length, so that a
 * hole is `undefined` and no iterator of the caller's is called; or a `TypeError`.
 */
function given(options: UuidFormatOptions): Given {
  // A caller without types can pass anything: `null` is an object to `typeof`.
  const object: unknown = options;
  if (typeof object !== 'object' || object === null) {
    throw new TypeError('options must be an object');
  }
  const form = settledForm(Reflect.get(object, 'form'));
  const variants = copied(Reflect.get(object, 'variants'), 'variants');
  if (variants !== undefined) {
    for (const variant of variants) {
      if (typeof variant !== 'string' || !Object.hasOwn(VARIANT_BITS, variant)) {
        throw new TypeError('variants must hold only variants of a UUID');
      }
    }
  }
  const versions = copied(Reflect.get(object, 'versions'), 'versions');
  if (versions !== undefined) {
    for (const version of versions) {
      if (typeof version !== 'number') {
        throw new TypeError('versions must hold only numbers');
      }
    }
  }
  return {
    form,
    ...(variants === undefined ? {} : { variants: variants as readonly UuidVariant[] }),
    // Adding 0 makes a version written -0 the 0 every other is.
    ...(versions === undefined
      ? {}
      : { versions: Object.freeze((versions as readonly number[]).map((v) => v + 0)) }),
    readRefusal: settledRefusal(
      Reflect.get(object, 'readRefusal'),
      UUID_READ_REFUSAL,
      'readRefusal',
    ),
    writeRefusal: settledRefusal(
      Reflect.get(object, 'writeRefusal'),
      UUID_WRITE_REFUSAL,
      'writeRefusal',
    ),
  };
}

/** The form given, `HYPHENATED` where it is not given; or a `TypeError`. */
function settledForm(form: unknown): UuidForm {
  if (form === undefined) {
    return 'HYPHENATED';
  }
  if (typeof form !== 'string' || !Object.hasOwn(LAYOUTS, form)) {
    throw new TypeError('form must be HYPHENATED, COMPACT or BRACED');
  }
  return form as UuidForm;
}

/**
 * The form of what the library's refusals are handed as the format, for the words of the error
 * alone: `HYPHENATED` where it holds no form, as of a caller's refusal built on them that hands
 * something that is no format. It throws nothing but what the caller's own getters throw.
 */
function formHanded(format: unknown): UuidForm {
  const options: unknown =
    typeof format === 'object' && format !== null ? Reflect.get(format, 'options') : undefined;
  const form: unknown =
    typeof options === 'object' && options !== null ? Reflect.get(options, 'form') : undefined;
  return typeof form === 'string' && Object.hasOwn(LAYOUTS, form)
    ? (form as UuidForm)
    : 'HYPHENATED';
}

/** A list given, copied and frozen: read by index over one read of its length. */
function copied(list: unknown, option: string): readonly unknown[] | undefined {
  if (list === undefined) {
    return undefined;
  }
  if (!Array.isArray(list)) {
    throw new TypeError(`${option} must be an array`);
  }
  const given = list as readonly unknown[];
  const length = given.length;
  const copy: unknown[] = [];
  for (let i = 0; i < length; i++) {
    copy.push(given[i]);
  }
  return Object.freeze(copy);
}

/**
 * A refusal as the format keeps it: each method read once from the caller's object, where the
 * format is made, checked to be a function, and held in a frozen record that calls it with the
 * caller's object as `this`. A getter of a method, or a method changed after, changes nothing.
 */
function settledRefusal<R extends object>(refusal: unknown, fallback: R, name: string): R {
  const given = refusal === undefined ? fallback : refusal;
  if (typeof given !== 'object' || given === null) {
    throw new TypeError(`${name} must be an object`);
  }
  const record: Record<string, (...args: readonly unknown[]) => unknown> = {};
  for (const method of ['syntax', 'constraint']) {
    const fn: unknown = Reflect.get(given, method);
    if (typeof fn !== 'function') {
      throw new TypeError(`${name}.${method} must be a function`);
    }
    record[method] = (...args: readonly unknown[]): unknown =>
      Reflect.apply(fn as (...args: readonly unknown[]) => unknown, given, args);
  }
  return Object.freeze(record) as R;
}

function violationsOf(options: Given): readonly UuidOptionViolation[] {
  const { variants, versions } = options;
  const violations: UuidOptionViolation[] = [];
  const admitsNothing = (option: UuidOption): UuidOptionViolation =>
    Object.freeze({
      rule: 'EMPTY',
      option,
      message: `${option} is empty, so the format would admit nothing`,
    });
  if (variants?.length === 0) {
    violations.push(admitsNothing('variants'));
  }
  if (versions?.length === 0) {
    violations.push(admitsNothing('versions'));
  }
  (versions ?? []).forEach((value, index) => {
    if (!(Number.isInteger(value) && value >= 0 && value < VERSIONS)) {
      violations.push(
        Object.freeze({
          rule: 'OUT_OF_RANGE',
          option: 'versions',
          index,
          // A number is written in ASCII, so the message is safe to log.
          message: `versions holds ${String(value)}, outside 0-15, the versions a UUID can have`,
        }),
      );
    }
  });
  if (
    versions !== undefined &&
    versions.length > 0 &&
    variants !== undefined &&
    variants.length > 0 &&
    !variants.includes('IETF')
  ) {
    violations.push(
      Object.freeze({
        rule: 'CONFLICT',
        option: 'versions',
        other: 'variants',
        // Every part is a variant's own name, so the message is safe to log.
        message:
          `versions is set and variants [${variants.join(', ')}] does not hold IETF, the only ` +
          'variant in which a UUID has a version, so the format would admit nothing',
      }),
    );
  }
  return Object.freeze(violations);
}
