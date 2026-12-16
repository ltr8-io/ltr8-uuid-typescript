# Changelog

What each version of `@ltr8/uuid` changed. Its `MAJOR.MINOR` is the project's, the same in every
port; its patch is this port's own.

## Unreleased

Every refusal of a parse is a `UuidParserError`, the type `UuidSyntaxError | UuidConstraintError`,
and `isUuidParserError(e)` tells one from anything else thrown, as catching the Java's
`UuidParserException` does (ltr8-io/ltr8-uuid#45). Each kind keeps its host class, a `SyntaxError`
or a `RangeError`, and nothing a read throws or answers changes. A minor version may add a kind of
refusal, as it may a reason, so a caller that matches every kind keeps a default case. No refusal
of this library is a limit, a refusal no option moves, so it has no kind for one.

A refusal holds nothing of the input (ltr8-io/ltr8-uuid#35). This breaks:

- `UuidConstraintError.uuid` and the `uuid` of a `UuidConstraintRefusal` are removed, and
  `UuidConstraintError`'s constructor takes the constraint alone. A caller that wants the UUID
  refused reads it from its own text with `parseUuid`.
- A message no longer quotes the text, and a constraint's message no longer names the UUID, its
  variant or its version. `expected '-' at index 8 in "f81d4fae7dec-…"` is now
  `expected a hyphen at index 8`, and `… is version 4, which is not admitted` is now
  `the UUID has no version the option versions admits`. A caller that shows its text quotes it
  itself, with `@ltr8/unicode-units`' `quote`. A message is for reading and no case states it, so
  a caller that matched one matches `reason`, `index` or `constraint` instead.

The first release. It reads and writes the UUIDs of RFC 9562. Its declarations need TypeScript 5.7
or later. It depends on `@ltr8/unicode-units`, which counts a refused text's length in code
points.
