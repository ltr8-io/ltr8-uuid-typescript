# Changelog

What each version of `@ltr8/uuid` changed. Its `MAJOR.MINOR` is the project's, the same in every
port; its patch is this port's own.

## Unreleased

A format in place of the parsers, for ltr8-io/ltr8-io-standards#99, as the Java port's is. Against
1.0.0 it removes released names; it is not released, and no version is set for it. The README's
From 1.0 lists what replaces each.

What a caller of 1.0.0 loses:

- `parseUuid`, `tryParseUuid` and `isValidUuid`: `STANDARD_UUID_FORMAT`'s `read`, `tryRead` and
  `isValid`.
- `uuidParser`, and the types `UuidParser` and `UuidParserOptions`, with a parser's `parse`,
  `tryParse`, `isValid` and `options`: `uuidFormat`, `UuidFormat` and `UuidFormatOptions`, and a
  format's `read`, `tryRead`, `isValid` and `options`.
- A parser's `violation(uuid)`, which answered the constraint a UUID breaks: a format's
  `isWritable(uuid)` answers whether it breaks one, and `write(uuid)` throws the
  `UuidConstraintError` that names it, or hands it to the caller's `writeRefusal`.
- `uuidRefusal` and a parser's `refusal`, and the types `UuidRefusal`, `UuidSyntaxRefusal` and
  `UuidConstraintRefusal`, the refusal as data: the errors carry the same, and a caller's
  `readRefusal` is handed it with no error made.

What it gains:

- `UuidFormat`: one frozen object that reads a UUID and writes it, made by `uuidFormat(options)` of
  `variants`, `versions`, `readRefusal` and `writeRefusal`. `STANDARD_UUID_FORMAT` is the format of
  no option.
- Its reads `read`, `readValue` and `readString`, with a `tryRead…` beside each and `isValid`, each
  of a string or a `Uint8Array`, whole or a range `from` to `to`, an index into the whole text. A
  range is new: 1.0.0 read no part of a larger text. `readValue` hands the two halves, each a
  `bigint` from 0 to 2^64 - 1, to a caller's `UuidValue`, which is new. `readString` answers the
  text as given.
- Its writes `write` of a `Uuid`, `writeParts` of the two halves and `writeString` of a text, each
  answering a string, with `isWritable`, `isWritableParts` and `isWritableString`, which never throw
  for the value they are given: each answers `false` for what is no value of its kind, where the
  write throws `TypeError`, and `writeParts` a `RangeError` for a half out of its range. A write
  refuses a UUID the options refuse, for the constraint its read would give.
- `UuidReadRefusal` and `UuidWriteRefusal`, whose methods `syntax` and `constraint` answer the error
  a refused read or write throws; `UUID_READ_REFUSAL` and `UUID_WRITE_REFUSAL` are the library's.
  Each is handed the format that refused, then why: a read's the very text it was given and its
  range, a write's the caller's text, or the text the write would have answered. A `constraint`
  is handed the constraint, the UUID's variant and its four version bits.

What changed:

- `options` holds each list as given, and is absent where it was not given: 1.0.0's parser
  answered an empty list for an option unset. A version of `-0` is held as `0`.
- A message of an option no format can be made with says "format" where it said "parser".
- Octets are read through the host's own `%TypedArray%` getters and by index, and not through a
  subclass's `length`, `subarray`, species or iterator. A view over a detached buffer or out of its
  buffer's bounds holds no octets.
- Each option is read once, where the format is made, and a list by index over one read of its
  length, so no iterator of the caller's is called. A refusal's methods are read once, and called
  with the caller's object as `this`; a method changed after changes nothing.
- The hub's suite is read at its commit `0e21886`, whose cases are those 1.0.0 was held to.

`Uuid`, `NIL_UUID`, `MAX_UUID`, the functions of the value, the reasons, the constraints, the
errors and `isUuidParserError` are unchanged.

## 1.0.0 - 2026-12-17

The first release. It reads, writes and inspects the UUIDs of RFC 9562, and makes none
([ltr8-io/ltr8-uuid#16](https://github.com/ltr8-io/ltr8-uuid/issues/16)).

- A `Uuid` is the lower-case text under a branded type, compared with `===` and ordered as a
  string in the order of its octets. `parseUuid`, `tryParseUuid` and `isValidUuid` read RFC 9562's
  36-character text and no other form, from a string or from the text's octets in a `Uint8Array`.
- `uuidToBytes` and `uuidFromBytes` convert the 16 octets, and `uuidToBytes` returns a
  `Uint8Array<ArrayBuffer>`, which passes to `Blob` and `crypto.subtle` with no cast
  ([ltr8-io/ltr8-uuid#20](https://github.com/ltr8-io/ltr8-uuid/issues/20)). `compareUuids`
  orders by the octets, and `NIL_UUID` and `MAX_UUID` are the two UUIDs the RFC sets aside.
- `uuidVariant` answers the variant, `uuidVersion` the version in the variant `IETF` alone, and
  `uuidTimestampField`, `uuidEpochMilliseconds` and `uuidTimestamp` the time of versions 1, 6 and 7.
- `uuidParser` makes a parser that admits only the variants and versions it is given, and
  `uuidOptionViolations` says why options make none.
- A text not of the form is refused with a `UuidSyntaxError`, whose `reason`, `LENGTH`,
  `SEPARATOR` or `DIGIT`, and `index` are the same in every port of the project. A UUID a parser's
  options refuse is a `UuidConstraintError`, which names the option. `uuidRefusal` and a parser's
  `refusal` answer the same as data, with nothing thrown.
- Every refusal of a parse is a `UuidParserError`, the type `UuidSyntaxError | UuidConstraintError`,
  and `isUuidParserError(e)` tells one from anything else thrown. A minor version may add a kind of
  refusal, as it may a reason, so a caller that matches every kind keeps a default case
  ([ltr8-io/ltr8-uuid#45](https://github.com/ltr8-io/ltr8-uuid/issues/45)).
- A refusal holds nothing of the input, and is safe to log: its message states the reason, the
  index and, for `LENGTH`, the length found, and no field or cause holds a character or an octet
  of the text, nor the UUID a constraint refused. A caller that shows its text quotes it itself,
  with `@ltr8/unicode-units`' `quote`
  ([ltr8-io/ltr8-uuid#35](https://github.com/ltr8-io/ltr8-uuid/issues/35)).

Its declarations need TypeScript 5.7 or later. It depends on `@ltr8/unicode-units`, which counts
a refused text's length in code points
([ltr8-io/ltr8-uuid#32](https://github.com/ltr8-io/ltr8-uuid/issues/32)).
