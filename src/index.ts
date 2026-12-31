/**
 * UUIDs, the Universally Unique Identifiers of RFC 9562: values of 128 bits, written as 32
 * hexadecimal digits in five groups, whose version says how they were made.
 *
 * A format reads a UUID from its text, a string or the text's octets, whole or a range, and writes
 * it back, in one form and under one set of options that admits only some variants or versions.
 * The form is RFC 9562's 36 characters, the 32 digits without hyphens, or the 36 characters in
 * braces. `STANDARD_UUID_FORMAT` reads and writes the first of every UUID, `COMPACT_UUID_FORMAT`
 * and `BRACED_UUID_FORMAT` the others, and `uuidFormat` makes another. A UUID is made from
 * its 16 octets and converted back to them, ordered, and asked what its bits mean: the variant,
 * the version, and for the time-based versions the time it carries. No UUID is made otherwise:
 * there is no clock, no randomness and no hashing here.
 *
 * This is the whole surface, an explicit list.
 */

// The value: from and to its 16 octets, the two the RFC sets aside, and the order.
export { MAX_UUID, NIL_UUID, compareUuids, uuidFromBytes, uuidToBytes, type Uuid } from './uuid.js';

// The format: a UUID read from its text in one form, a string or octets, whole or a range, and
// written back; the options it is made of, judged without a format too, and what a refused read
// and write throw.
export {
  BRACED_UUID_FORMAT,
  COMPACT_UUID_FORMAT,
  STANDARD_UUID_FORMAT,
  UUID_READ_REFUSAL,
  UUID_WRITE_REFUSAL,
  uuidFormat,
  uuidOptionViolations,
  type ResolvedUuidFormatOptions,
  type UuidForm,
  type UuidFormat,
  type UuidFormatOptions,
  type UuidOption,
  type UuidOptionRule,
  type UuidOptionViolation,
  type UuidReadRefusal,
  type UuidValue,
  type UuidWriteRefusal,
} from './format.js';

// What the bits mean.
export {
  uuidEpochMilliseconds,
  uuidTimestamp,
  uuidTimestampField,
  uuidVariant,
  uuidVersion,
  type UuidTimestamp,
  type UuidVariant,
} from './fields.js';

// Why and where a text was refused, and which option refused a UUID.
export {
  isUuidParserError,
  UuidConstraintError,
  UuidSyntaxError,
  type UuidConstraint,
  type UuidParserError,
  type UuidSyntaxReason,
} from './errors.js';
