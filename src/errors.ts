import { codePointLength } from '@ltr8/unicode-units';

import type { UuidForm } from './format.js';

/**
 * What was wrong with a text refused as a UUID in a format's form:
 *
 * - `LENGTH`: every character the text has, up to the form's last, is as the form requires, but
 *   there are fewer than the form's length or more: 36 of `HYPHENATED`, 32 of `COMPACT` and 38 of
 *   `BRACED`.
 * - `SEPARATOR`: a character other than the form's own in a place that takes no digit: other than
 *   a hyphen at index 8, 13, 18 or 23 of `HYPHENATED`; other than `{` at 0, a hyphen at 9, 14, 19
 *   or 24, or `}` at 37 of `BRACED`. Every place of `COMPACT` takes a digit, so it never refuses
 *   for this. Every character before it is as the form requires.
 * - `DIGIT`: a character where a hexadecimal digit belongs that is not one of `0`-`9`, `a`-`f`
 *   or `A`-`F`. A hyphen or a brace out of place, and a digit of any other script, are refused as
 *   this. Every character before it is as the form requires.
 *
 * A minor version may add a reason, or a kind of refusal ({@link UuidParserError}); a caller that
 * matches every reason keeps a default case.
 */
export type UuidSyntaxReason = 'LENGTH' | 'SEPARATOR' | 'DIGIT';

/**
 * The option of a format that refused a UUID, read or written, named as the option is, in the
 * order a format judges them:
 *
 * - `VARIANTS`: `variants` is set, and the UUID's variant is not one it lists.
 * - `VERSIONS`: `versions` is set, and the UUID is not of the variant `IETF`, the only one in
 *   which a UUID has a version, or its version is not one `versions` lists.
 *
 * So a UUID of another variant than `IETF` is refused by `VARIANTS` where that option is set
 * and does not list its variant, and by `VERSIONS` otherwise; `uuidVersion` of the UUID the
 * caller's text names says which of the two refusals of `VERSIONS` it is.
 *
 * A minor version may add a constraint, or a kind of refusal ({@link UuidParserError}); a caller
 * that matches every constraint keeps a default case.
 */
export type UuidConstraint = 'VARIANTS' | 'VERSIONS';

/**
 * Thrown by a format's read refusal of no caller's, `UUID_READ_REFUSAL`, where the text is not a
 * UUID's in the format's form, and by its write refusal, `UUID_WRITE_REFUSAL`, where a text given
 * to `writeString` is not. {@link reason} and {@link index} say what was wrong and where, and are the
 * same in every port of this library. The message is for reading and may change. It states the
 * reason, the index and, where the reason is `LENGTH`, the length found, and nothing of the text:
 * no character and no octet of it, so that it is safe to log whatever the text. A caller that shows
 * the text quotes it itself, with ltr8-unicode-units' `quote`.
 */
export class UuidSyntaxError extends SyntaxError {
  override readonly name = 'UuidSyntaxError';

  /** Why the text was refused. */
  readonly reason: UuidSyntaxReason;

  /**
   * The index, from 0, of the character refused: into the UTF-16 units of a string, as
   * `String.prototype.charCodeAt` takes it, and into the octets of an array. Where the
   * {@link reason} is `LENGTH` it is of the character after the form's last where there are more
   * than the form's length, 36, 32 or 38, and the end of the text where there are fewer. Every character before it is ASCII, so the index is
   * the same counted in UTF-16 units, in code points or in UTF-8 octets. Every reason states
   * one.
   */
  readonly index: number;

  /**
   * @param text - the text refused, read only for its length, which the message of `LENGTH`
   *   states, and not kept
   * @param form - the form the text was refused in, which the message names the length and the
   *   separator of, and not kept; `HYPHENATED` where it is not given
   */
  constructor(
    reason: UuidSyntaxReason,
    index: number,
    text: string | Uint8Array,
    form: UuidForm = 'HYPHENATED',
  ) {
    super(message(reason, index, text, form));
    this.reason = reason;
    this.index = index;
  }
}

/**
 * Thrown by a format's refusals of no caller's, `UUID_READ_REFUSAL` and `UUID_WRITE_REFUSAL`,
 * where a text read is a UUID, or a UUID is written, and the format's options refuse it: another
 * class than {@link UuidSyntaxError}, so that text not of the form and a UUID outside the options
 * are told apart. {@link constraint} names the option. The message is for reading and may change;
 * it names the option and holds nothing of the text, neither the UUID nor its variant or version,
 * so that it is safe to log.
 */
export class UuidConstraintError extends RangeError {
  override readonly name = 'UuidConstraintError';

  /** The first option, in the order a format judges them, that refused the UUID. */
  readonly constraint: UuidConstraint;

  constructor(constraint: UuidConstraint) {
    super(
      constraint === 'VARIANTS'
        ? 'the UUID is of a variant the option variants does not admit'
        : 'the UUID has no version the option versions admits',
    );
    this.constraint = constraint;
  }
}

/**
 * Every error the library's own refusals throw: a {@link UuidSyntaxError} where the text is not a
 * UUID's, a {@link UuidConstraintError} where an option refused the UUID read or written. Each
 * keeps its own host class, so the union has no class of its own; {@link isUuidParserError}
 * stands for catching it, and `instanceof` narrows over it. A minor version may add a kind of
 * refusal, as it may a reason; a caller that matches every kind keeps a default case.
 */
export type UuidParserError = UuidSyntaxError | UuidConstraintError;

/**
 * Whether `e` is a {@link UuidParserError}: one of its kinds, and not any other `SyntaxError` or
 * `RangeError`, such as the `RangeError` of options no format can be made with or of octets that
 * are not 16. It throws nothing, whatever it is given.
 */
export function isUuidParserError(e: unknown): e is UuidParserError {
  return e instanceof UuidSyntaxError || e instanceof UuidConstraintError;
}

function message(
  reason: UuidSyntaxReason,
  index: number,
  text: string | Uint8Array,
  form: UuidForm,
): string {
  switch (reason) {
    case 'SEPARATOR':
      return form === 'BRACED'
        ? `expected a brace or a hyphen at index ${String(index)}`
        : `expected a hyphen at index ${String(index)}`;
    case 'DIGIT':
      return `expected a hexadecimal digit at index ${String(index)}`;
    case 'LENGTH': {
      // A form a caller outside the type checker names wrongly is read as the default.
      const length = form === 'COMPACT' ? 32 : form === 'BRACED' ? 38 : 36;
      return typeof text === 'string'
        ? `expected ${String(length)} characters, found ${String(codePointLength(text))}`
        : `expected ${String(length)} octets, found ${String(text.length)}`;
    }
  }
}
