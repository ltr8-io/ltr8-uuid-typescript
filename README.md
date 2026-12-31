# @ltr8/uuid

`@ltr8/uuid` is a TypeScript library for UUIDs, the Universally Unique Identifiers of
[RFC 9562](https://www.rfc-editor.org/rfc/rfc9562): values of 128 bits, written as 32 hexadecimal
digits in five groups, whose version says how they were made.

It is the TypeScript port of the ltr8-uuid project, one library in several languages, whose hub
is [ltr8-io/ltr8-uuid](https://github.com/ltr8-io/ltr8-uuid). The documentation of the ltr8
libraries is published at https://ltr8.io.

The current release is 1.1.0, on npm:

```sh
npm install @ltr8/uuid
```

## Use

```ts
import {
  compareUuids,
  MAX_UUID,
  NIL_UUID,
  STANDARD_UUID_FORMAT,
  uuidEpochMilliseconds,
  uuidFromBytes,
  uuidToBytes,
  uuidVariant,
  uuidVersion,
} from '@ltr8/uuid';

const UUID = STANDARD_UUID_FORMAT;
const id = UUID.read('019B0E2A-7C00-7000-8000-000000000000'); // '019b0e2a-7c00-7000-8000-000000000000'
uuidVariant(id); // 'IETF'
uuidVersion(id); // 7
uuidEpochMilliseconds(id); // 1765469223936
uuidFromBytes(uuidToBytes(id)) === id; // true
compareUuids(NIL_UUID, MAX_UUID); // -1

UUID.tryRead('019b0e2a'); // undefined
UUID.read('{"id":"019b0e2a-7c00-7000-8000-000000000000"}', 7, 43); // a range of a larger text
UUID.write(id); // '019b0e2a-7c00-7000-8000-000000000000'
```

A `Uuid` is its text in lower case, a string under a type of its own, so two are the same UUID
exactly when they are `===`, one is a key of a `Map` as it stands, and sorting them as strings is
the order of their octets. A format's `read` and `tryRead` make one, and `uuidFromBytes` makes
one of the 16 octets.

A version is of the variant `IETF` alone, the layout RFC 9562 defines, and `uuidVersion` answers
`undefined` for any other, the nil and the max UUID included. `uuidTimestamp` answers the time a
UUID of version 1, 6 or 7 carries, and `undefined` for one that carries none.

No UUID is made here: there is no clock, no randomness and no hashing. `crypto.randomUUID()` makes
one of version 4.

## The format

A `UuidFormat` reads a UUID and writes it, in one form and under one set of options. It is frozen
and holds no state, and each of its functions may be taken from it and called apart:
`const read = format.read` is the read bound to the format. `STANDARD_UUID_FORMAT` is the format of
no option, `COMPACT_UUID_FORMAT` and `BRACED_UUID_FORMAT` are those of the other two forms and of no
other option, and `uuidFormat` makes another:

```ts
import { uuidFormat } from '@ltr8/uuid';

const random = uuidFormat({ versions: [4] });
random.isValid('f81d4fae-7dec-41d0-a765-00a0c91e6bf6'); // true
random.isWritable(id); // false: version 7
random.options; // { form: 'HYPHENATED', versions: [4] }
uuidFormat({ ...random.options }); // a format that reads and writes as it does
```

| Option         | What it holds                                        | Where unset          |
| -------------- | ---------------------------------------------------- | -------------------- |
| `form`         | the text read and written: one of three forms        | `HYPHENATED`         |
| `variants`     | the variants admitted                                | every variant        |
| `versions`     | the versions admitted, each 0 to 15, of `IETF` alone | every version        |
| `readRefusal`  | what a refused read throws (A caller's refusal)      | the library's errors |
| `writeRefusal` | what a refused write throws                          | the library's errors |

`format.options` holds the form, `HYPHENATED` where none was given, and each list as it was given,
but a version of `-0` as `0`, frozen, and absent where it was not given, since an unset list admits
everything. An empty list, a version outside 0 to 15, and `versions` with `variants` that lack
`IETF` admit no UUID, and are refused where the format is made, with a `RangeError`; an option of
the wrong type, and a `form` that is none of the three, with a `TypeError`. `uuidOptionViolations`
answers every such fault as data, and throws the same `TypeError`. Each option is read once, where
the format is made, and a list by index over one read of its length, so a change to it after
changes nothing.

### The form

A form is the text a format reads and writes: one UUID, written in three ways.

| `form`       | The text                                                                 | Length |
| ------------ | ------------------------------------------------------------------------ | -----: |
| `HYPHENATED` | RFC 9562's: groups of 8, 4, 4, 4 and 12 digits, separated by hyphens     |     36 |
| `COMPACT`    | the same 32 digits, with no hyphen                                       |     32 |
| `BRACED`     | the 36 characters inside `{` and `}`, MS-DTYP's curly braced GUID string |     38 |

```ts
import { BRACED_UUID_FORMAT, COMPACT_UUID_FORMAT } from '@ltr8/uuid';

const compact = COMPACT_UUID_FORMAT.read('019B0E2A7C0070008000000000000000');
const braced = BRACED_UUID_FORMAT.read('{019b0e2a-7c00-7000-8000-000000000000}');
compact === id && braced === id; // true: the value is the same Uuid, whatever the form
COMPACT_UUID_FORMAT.write(id); // '019b0e2a7c0070008000000000000000'
BRACED_UUID_FORMAT.write(id); // '{019b0e2a-7c00-7000-8000-000000000000}'
uuidFormat({ form: 'BRACED', versions: [7] }).options.form; // 'BRACED'
```

A format reads its own form alone and writes its own form alone, so a braced format refuses a text
with no braces, and the compact one a text with hyphens. Every form reads a digit in either case and
writes lower case, and no form reads a `urn:uuid:` prefix. The form is of the text alone: a `Uuid`
is RFC 9562's 36 characters in lower case whatever the form it was read in, its 16 octets are the
same, and the variants and the versions are judged of it once the text is of the form. A caller
with a text of an unknown form picks the format by the text's length.

Each read takes a `string`, or a `Uint8Array` of the text's octets, and reads `from` to `to` of it,
the whole where they are not given. An index is into the text given, from its start and not from
`from`: UTF-16 units of a string and octets of a `Uint8Array`.

What is a `Uint8Array` is judged by the host's brand alone, the getter of
`%TypedArray%.prototype[Symbol.toStringTag]`, which runs none of the caller's code and throws for
nothing. So a `Buffer`, a subclass, a `Uint8Array` of another realm and one with no prototype are
octets, and a `DataView`, a `Float64Array` or a `Uint8ClampedArray` given `Uint8Array.prototype`
is none, nor is a proxy, a revoked one included: a read throws a `TypeError` for what is no text,
a quiet read answers `undefined` and a check `false`. `uuidFromBytes` judges its octets the same
way.

Octets are read as the host holds them: a view's buffer, offset and length through the host's own
`%TypedArray%` getters, and each octet by index, so that no `buffer`, `byteOffset`, `length`,
`subarray`, species or iterator of a subclass of the caller's is used. A view over a detached
buffer, and a view out of its buffer's bounds, hold no octets, as a view of length 0 does.

| Read                                       | Answers                                              |
| ------------------------------------------ | ---------------------------------------------------- |
| `read(text, from?, to?)`                   | the UUID: its 36 characters in lower case            |
| `readValue(text, value, from?, to?)`       | what the caller's `value` makes of the two halves    |
| `readString(text, from?, to?)`             | the text as it was given, judged as `read` judges it |
| `tryRead`, `tryReadValue`, `tryReadString` | the same, or `undefined` where the read would refuse |
| `isValid(text, from?, to?)`                | whether the read would answer                        |

The reads of one format agree: each reads a text exactly where `read` does and refuses it for the
same reason at the same index. A quiet read and `isValid` make no error, and answer `undefined` and
`false` of a value that is no text.

`readValue` is handed a `UuidValue`, a function of the two halves, `most` the first 8 octets and
`least` the last 8, each a `bigint` from 0 to 2^64 - 1, the first octet the most significant. It is
called once, after the whole text is judged, and never for a text refused. One that answers `null`
or `undefined` is the caller's fault, and throws a `TypeError`.

```ts
UUID.readValue(id, (most, least) => [most, least]); // [115701791059898368n, 9223372036854775808n]
UUID.writeParts(115701791059898368n, 9223372036854775808n); // '019b0e2a-7c00-7000-8000-000000000000'
```

| Write                                               | Answers                                    |
| --------------------------------------------------- | ------------------------------------------ |
| `write(uuid)`                                       | the UUID's text in the form, in lower case |
| `writeParts(most, least)`                           | the text of the UUID of the two halves     |
| `writeString(text)`                                 | `text` itself, where `readString` reads it |
| `isWritable`, `isWritableParts`, `isWritableString` | whether the write would answer             |

A check never throws for the value it is given, but what the caller's own code throws: it answers
`false` for what is no `Uuid`, no half or no string, where the write of the same throws a
`TypeError`. A `Uuid` is a string of the lower-case form, so a string in upper case is none: a
caller reads it first, or writes it with `writeString`. A half that is a `bigint` out of 0 to
2^64 - 1 is a `RangeError` from `writeParts`.

A range is `from` and `to`, each a whole number or `undefined`, which is absent; `null` is no whole
number, and is a `RangeError`, as a range out of the text is.

A write answers a `string`, which the caller appends where it will; a refused write throws and
answers nothing. What a format writes, its read gives back as the same UUID, and what its read
refuses it refuses to write, for the same constraint. Every 128 bits have a text in every form, so a
write is refused only for an option. `readString` and `writeString` go both ways under every option.

A caller with no `Uint8Array` to write into has the host's: `new
TextEncoder().encodeInto(format.write(uuid), destination)` writes the text's octets.

### A caller's refusal

A `UuidReadRefusal` and a `UuidWriteRefusal` say what a refused read and a refused write throw.
Each has two methods, which answer the error, and the format throws what they answer.
`UUID_READ_REFUSAL` and `UUID_WRITE_REFUSAL` are the library's, which make the errors below.

| Method of a read's refusal                                         | Called for                |
| ------------------------------------------------------------------ | ------------------------- |
| `syntax(text, from, to, format, reason, index)`                    | a text not of the form    |
| `constraint(text, from, to, format, constraint, variant, version)` | a UUID the options refuse |

A read's are handed the very text the read was given, the same string or the same `Uint8Array`,
and its range. A write's are handed the same, but for the range: `syntax(text, format, reason,
index)` of `writeString` alone, with the caller's string, and `constraint(text, format,
constraint, variant, version)` of every write, with the caller's string of `writeString`, and the
text the write would have answered of a `Uuid` or of its halves, in the format's form and in lower
case. Each is handed the format, whose `options.form` says the form. `variant` is the UUID's, as
`uuidVariant` answers it, and `version` the four version bits as written, 0 to 15, handed whatever
the variant, and a version only where the variant is `IETF`.

A refusal is called only where a read or write that throws refuses: never by a quiet read or a
check. Each method is read once, where the format is made, and called with the caller's object as
`this`; one changed after changes nothing.

```ts
const format = uuidFormat({
  versions: [4],
  readRefusal: {
    syntax: (_text, from, _to, _format, reason, index) =>
      new Error(`not a UUID: ${reason} at ${index - from}`),
    constraint: (_text, _from, _to, _format, constraint, variant, version) =>
      new Error(`a UUID of ${variant} version ${version}, outside ${constraint}`),
  },
});
```

## What it refuses

The text is the format's form: of `HYPHENATED` RFC 9562 §4's, 32 hexadecimal digits of either case
in groups of 8, 4, 4, 4 and 12 with a hyphen between; of `COMPACT` the 32 digits alone; of `BRACED`
the 36 characters inside braces. No text of another form and no `urn:uuid:` is read.

A text refused is a `UuidSyntaxError`, a `SyntaxError`, with a `reason` and an `index`, which counts
UTF-16 units of a string and octets of a `Uint8Array`. Each character is judged from the first,
before the length:

| `reason`    | What is wrong                                                                                  | `index`                                                     |
| ----------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `DIGIT`     | a character that is no hexadecimal digit where one belongs, a hyphen or a brace among them     | that character                                              |
| `SEPARATOR` | a character other than the form's own where no digit belongs: a hyphen, or a brace of `BRACED` | that character                                              |
| `LENGTH`    | the form is kept so far as it goes, and is not of its length: 36, 32 or 38                     | where the text ends, or the character after the form's last |

So under `BRACED` a text with no brace is refused for `SEPARATOR` at 0, one whose closing brace is
missing for `LENGTH` at 37, and a 13th digit in the last group for `SEPARATOR` at 37. Every place of
`COMPACT` takes a digit, so it is never refused for `SEPARATOR`: a hyphen is `DIGIT` at 8.

A minor version may add a reason; a caller that matches every reason keeps a default case.

A UUID that a format's options refuse is a `UuidConstraintError`, a `RangeError`, with the
`constraint`, the option that refused it, of a read and of a write alike. A minor version may add
a constraint; a caller that matches every constraint keeps a default case.

Either is a `UuidParserError`, the type `UuidSyntaxError | UuidConstraintError`, and
`isUuidParserError(e)` tells one from anything else thrown, such as the `RangeError` of options no
format can be made with. `instanceof` narrows over the union. A minor version may add a kind of
refusal, as it may a reason, so a caller that matches every kind keeps a default case.

```ts
try {
  format.read(text);
} catch (e) {
  if (!isUuidParserError(e)) throw e;
  if (e instanceof UuidSyntaxError) {
    e.reason; // 'LENGTH', 'SEPARATOR' or 'DIGIT'
  } else if (e instanceof UuidConstraintError) {
    e.constraint; // 'VARIANTS' or 'VERSIONS'
  }
}
```

A refusal holds nothing of the input, and is safe to log. Its message states the reason, the index
and, for `LENGTH`, the length found, or the option that refused; no message, field or cause holds a
character or an octet of the text, nor the UUID a constraint refused, its variant or its version. A
caller that shows its text quotes it itself, with `@ltr8/unicode-units`' `quote`, and one that
wants what a constraint refused has it handed to its own refusal.

## From 1.0

| 1.0                                       | Now                                                           |
| ----------------------------------------- | ------------------------------------------------------------- |
| `parseUuid(text)`                         | `STANDARD_UUID_FORMAT.read(text)`                             |
| `tryParseUuid(text)`                      | `STANDARD_UUID_FORMAT.tryRead(text)`                          |
| `isValidUuid(text)`                       | `STANDARD_UUID_FORMAT.isValid(text)`                          |
| `uuidParser(options)`                     | `uuidFormat(options)`                                         |
| a parser's `parse`, `tryParse`, `isValid` | a format's `read`, `tryRead`, `isValid`                       |
| a parser's `violation(uuid)`              | a format's `isWritable(uuid)`, and `write` for the constraint |
| `uuidRefusal(text)`, a parser's `refusal` | the error a read throws, or a caller's `readRefusal`          |
| `UuidParserOptions`, `UuidParser`         | `UuidFormatOptions`, `UuidFormat`                             |
| `UuidRefusal` and its two kinds           | the errors, which carry the same                              |

## Requirements

- Node 24 or later, or a current browser. The library uses no Node built-in and no DOM API.
- One dependency, `@ltr8/unicode-units`, of the same family, which counts a text in code points.
  Nothing outside the family.
- ESM and CommonJS builds, with type declarations for each. `uuidToBytes` returns
  `Uint8Array<ArrayBuffer>`, which the declarations need TypeScript 5.7 or later for.

## Building

```
./scripts/fetch-references.sh    # the conformance suite the tests read, from the hub
npm ci
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build            # tsup: ESM, CommonJS and declarations into dist/
npm run check:package    # publint and are-the-types-wrong over the packed archive
npm run smoke            # packs, installs into a throwaway project, imports it both ways
```

## Issues and contributions

Every port of the project answers the same questions. The ports agree on `MAJOR.MINOR`, and the
patch is each port's own: every port at one `MAJOR.MINOR` has the same surface and gives the same
answers, but for the
[differences the hub lists](https://github.com/ltr8-io/ltr8-uuid/blob/main/docs/differences.md).

A problem with this library, or with the project, is reported at the hub's
[issues](https://github.com/ltr8-io/ltr8-uuid/issues), whichever port it concerns. Pull requests
are not accepted here: the ports must answer alike, so a change is made by the project across
every port at once, from an issue at the hub, which a pull request to one port cannot do. The
hub's [CONTRIBUTING.md](https://github.com/ltr8-io/ltr8-uuid/blob/main/CONTRIBUTING.md) gives the
policy in full.

## Origin

`@ltr8/uuid` is written for [TSON](https://tson.io) (Typed Schema Object Notation), whose values
include UUIDs. It knows nothing of TSON and is useful without it.

## Licence

Copyright (c) 2026, [Litterat Pty Ltd](https://litterat.io).

Apache License 2.0; see [LICENSE](LICENSE).
