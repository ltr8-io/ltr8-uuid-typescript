import {
  STANDARD_UUID_FORMAT,
  UuidConstraintError,
  UuidSyntaxError,
  type UuidConstraint,
  type UuidFormat,
  type UuidSyntaxReason,
} from '../src/index.js';

/** The format of no option. */
export const STANDARD = STANDARD_UUID_FORMAT;

/** Why a read refused a text, as the library's error states it. */
export type Refusal =
  | { readonly reason: UuidSyntaxReason; readonly index: number }
  | { readonly constraint: UuidConstraint };

/**
 * Why `format`'s read refuses `text`, as the error it throws states it, or `undefined` where it
 * reads it. Anything else it throws is thrown.
 */
export function refusalOf(
  format: UuidFormat,
  text: string | Uint8Array,
  from?: number,
  to?: number,
): Refusal | undefined {
  return refusalThrown(() => format.read(text, from, to));
}

/**
 * Why `run` refused, as the library's error it throws states it, or `undefined` where it answers.
 * Anything else it throws is thrown.
 */
export function refusalThrown(run: () => unknown): Refusal | undefined {
  try {
    run();
  } catch (e) {
    if (e instanceof UuidSyntaxError) {
      return { reason: e.reason, index: e.index };
    }
    if (e instanceof UuidConstraintError) {
      return { constraint: e.constraint };
    }
    throw e;
  }
  return undefined;
}

/** What `run` threw, or a failure where it threw nothing. */
export function thrownBy(run: () => unknown): unknown {
  try {
    run();
  } catch (e) {
    return e;
  }
  throw new Error('nothing was thrown');
}

/** The octets of the UTF-8 of a string that holds no lone surrogate. */
export function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/** The two halves of the UUID of a text of the form, as a `UuidValue` is handed them. */
export function halvesOf(text: string): readonly [bigint, bigint] {
  const digits = text.replaceAll('-', '');
  return [BigInt(`0x${digits.slice(0, 16)}`), BigInt(`0x${digits.slice(16)}`)];
}

/** Values no text is: a caller outside the type checker may give anything. */
export const NOT_TEXTS: readonly unknown[] = [
  undefined,
  null,
  12345,
  {},
  ['f81d4fae-7dec-11d0-a765-00a0c91e6bf6'],
  new Uint8ClampedArray(36),
  // An instance of it by its prototype, and no view.
  Object.create(Uint8Array.prototype),
];
