# Changelog

What each version of `@ltr8/uuid` changed. Its `MAJOR.MINOR` is the project's, the same in every
port; its patch is this port's own.

## Unreleased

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
