# @ltr8/uuid — RFC 9562 UUIDs

A TypeScript library for UUIDs, the Universally Unique Identifiers of RFC 9562. Its runtime
dependencies are of the ltr8 family alone. It has one, `@ltr8/unicode-units`, which counts a text
in code points, and `scripts/smoke.sh` checks that the archive installs nothing but itself and
that.

`README.md` is the account a consumer reads.

This repository is the TypeScript port of the ltr8-uuid project, one library in several
languages, managed from its hub, `../ltr8-uuid`
([ltr8-io/ltr8-uuid](https://github.com/ltr8-io/ltr8-uuid)). The hub holds what every port
shares:

- the issues, for every port: this repository takes none and keeps no list of outstanding work;
- `conformance/` — the suite that says the ports agree;
- `docs/surface.md` — each question's name in each language;
- `docs/differences.md` — the differences that are deliberate;
- `docs/releasing.md` — the rules every release keeps.

Three rules are the project's:

- **No port is the reference.** Where two ports differ is settled by RFC 9562, and never by what
  another port answers.
- **A change starts from an issue at the hub**, which a commit and a pull request name as
  `Refs ltr8-io/ltr8-uuid#N` and never close: an issue that names ports is closed at the hub, when
  its fix is released in every port it names. No issue is opened here, and no pull request is
  taken from outside the project (`CONTRIBUTING.md`): a change is made in every port at once.
- **The ports agree on `MAJOR.MINOR`, and the patch is this port's own.** Every port at one
  `MAJOR.MINOR` has the same surface and gives the same answers, but for the differences
  `docs/differences.md` lists. A minor or major version changes what a caller sees, and is released
  in every port together, on the owner's word; a port with nothing to change still releases the
  number. A patch is this port's alone: a fix to a defect against the suite, to the cost or to the
  build, or what npm alone needs for the packaging, that breaks no dependent. It changes no surface
  and no answer the suite asks for, and moves no other port's number. A prerelease is this port's
  own, `1.0.1-rc.0`, and claims no alignment.

The library was written in the TSON implementation for TypeScript,
`litterat/ltr8-io-tson-typescript`, and imported here with its tests; the commit that brought it
names its source in an `Imported-from:` trailer.

## Build

**This list is the CI job, in order** (`.github/workflows/ci.yml`).

```bash
./scripts/fetch-references.sh    # the hub's suite, at its pinned commit
npm ci
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build            # tsup, ESM + CJS + dts
npm run check:package    # publint + are-the-types-wrong
npm run smoke            # packs, installs into a throwaway project, imports it both ways
```

CI runs the job on Node 24, the oldest `package.json` admits, and on the newest released line.

`test/hub/` asks the library every case of the hub's conformance suite, through every entry point it
gives the case's format. `test/hub/suite.ts` is the reader: it reads a suite to the contract in its
`README.md`, at version 3 of the case format, and judges each case. It holds nothing of this
library, so that another TypeScript port whose hub is at version 3 copies it unchanged, with its own
tests `test/hub/suite.test.ts` and `test/hub/engine.test.ts`; its header says what a library's
adapter gives. `test/hub/engine.test.ts` proves, by a small made-up library, each part of the
contract this library's suite does not reach, each by a wrong answer it fails.
`test/hub/uuid.ts` is this library's adapter: its three formats, `uuid`, `uuid-compact` and
`uuid-braced`, each the one format type made with a form, its entry points, its refusals, the
caller's refusals each read and write is asked through as well, the members of a UUID read and the
conversion from the 16 octets, the package's exports set aside by name each with why, and the
figures a run comes to (`COUNTS`) at the commit it states (`pin`). It makes the format and judges
options through the reader's `recorded`, and calls each function of the package that makes a member
of the value, and `uuidFromBytes`, through it as well: `recorded` tells the tally the function's own
name and then calls it. It passes on every figure of a refusal the thrown error holds, by the
reader's `refusalFigures`, and lists the fields a refusal holds (`refusalFields`), which the reader
holds to nothing of the input. Its caller refusals state which side made them, the read's or the
write's, and keep what the library handed them. It gives the host's other forms of octets the
library takes, a `Buffer`, a view of a `SharedArrayBuffer` and a `Uint8Array` of another realm,
and octets about a range of octets that are no UTF-8. Each case's judge tells a tally every
entry point it asks, and is faulted for one the case's shape requires and it did not ask, and for
one it asked that the shape does not require; the totals over the suite are held to exact figures,
which change with the pin. The reader holds the package's exports both ways to the names it asks
and those set aside.
`test/hub/uuid.test.ts` runs the suite through it. It plants wrong answers of the library, and the
test of each names the comparison that fails it: the reason, the kind, the index moved onto another
character in every form, a syntax refusal with no index, an index where the case states none or on a
constraint refusal, a count where none is due, a caller refusal handed another reason, index or
constraint, the judgement of options refusing none, and each member and conversion asked without
the call. It holds the declarations, the README's list of limits and the differences empty, and the
order of every UUID the suite accepts.
The port declares no capability lacking. It finds the hub where `LTR8_HUB_UUID` names a checkout,
or in the directory `LTR8_HUBS` names, or in `.references/hubs/`, or beside this repository. **A
hub that is not found reads green**: its cases skip unless `LTR8_REQUIRE_HUB_VECTORS` is set, as CI
and the release set it. The commit is pinned in `scripts/fetch-references.sh`, which writes it to
`PIN` beside the cases; the adapter states the same commit, and a checkout at another is a fault.
Moving it is a change like any other.

Packing builds first (`prepack`), so an archive made by `npm pack` or any publish holds the source
at hand, never a `dist/` left from an earlier build.

## A change

All work goes through a pull request: a branch off `main`, a pull request against `main`, and
nothing committed to `main` directly. A commit to a branch waits for nothing.

A pull request of code is assessed by an agent that did not write it, one given this repository
and the pull request and nothing else, and its assessment is a comment on the pull request. Code
is everything but prose: sources, tests, the build, the workflows and the scripts. A pull request
of documentation alone, the Markdown files, needs no assessment. The hub's manager merges, as a
merge commit, when the assessment is clean and CI is green for the head commit. A finding goes
back to the writer, and the pull request is assessed again.

Whoever writes a change does not assess it and does not merge it.

### Before a pull request

Run these and report the results; fix what fails.

1. **The CI job, every step and in its order** (Build): `npm ci` and never a fresh resolve,
   typecheck, lint, format, the tests, the build, `check:package`, the smoke test. Count the tests
   that ran from the test run's summary, and say which Node ran them: CI runs the Nodes this
   machine lacks.
2. **A fix's test fails without the fix.** Undo the source change in the working tree, rerun the
   new test, watch it fail, restore. Say in the report that you did. A test that passes either
   way guards nothing.
3. **Comments in every edited file say why, never what**: the ones the edit made untrue or
   unnecessary are deleted, and none was added to describe the change (Conventions).
4. **`README.md` says what the library now does.** A change a caller can see changes the README
   in the same pull request.
5. **This file's invariants are updated only if an invariant changed**, and each still names the
   test that holds it.
6. **A change to the surface is a change for its consumers.** `test/surface.test.ts` and
   `scripts/smoke.sh` list the exports exactly, and the hub's `docs/surface.md` names each. Until
   a version is published the names are free to change.
7. **Check the hub's open issues**, which are the outstanding work
   (`gh issue list -R ltr8-io/ltr8-uuid`). Ask of each "does this branch settle it, or make it
   false?", not only the issue the work started from, and name each one that it does in the
   report, for the manager. Closing an issue is the hub's.

### The pull request

1. The issue at the hub that the work starts from (`gh issue view <n> -R ltr8-io/ltr8-uuid`): the
   defect or the goal, with the reproduction, and the durable record of _why_. It exists before
   the work does. No issue is opened in this repository; where the work has none at the hub, say
   so and wait for it.
2. One commit, or the cadence the manager set; the message ends `Refs ltr8-io/ltr8-uuid#N`, then
   the co-author line. Never a closing keyword (`Closes`, `Fixes`, `Resolves`) against a hub
   issue, in the commit or in the pull request: it would close the issue at the merge, and an
   issue that names ports is closed when its fix is released in every port it names.
3. `git push -u origin <branch>`, then `gh pr create --base main`.
4. CI, matched to the head commit: `gh pr checks --watch` can return at once with the _previous_
   commit's finished run.

   ```
   SHA=$(git rev-parse HEAD)
   gh run list --commit "$SHA" --json databaseId,status,conclusion
   gh run watch <id> --exit-status        # never piped: a pipe reports the last command's status
   ```

   Report the pull request's link and the conclusion for that SHA, with each Node of the matrix.
   Then stop: the assessment and the merge are not the writer's.

A tag is no part of a change: pushing `v<version>` starts a release.

## Releasing

A release waits for the owner's word for that version, and it is the one thing here that does. It
goes to npm, and once published a version is permanent. No npm token is stored anywhere.
`.github/workflows/release.yml` stages a version and nothing more, and staging publishes nothing.

A minor or major version is the project's: every port releases it together, each by its own steps,
under the rules of the hub's `docs/releasing.md`. A patch is this port's own, and is released here
alone.

1. A pull request sets the version to the release, in `package.json` and `package-lock.json`
   alike (`npm version <version> --no-git-tag-version`), gives the changelog's `## Unreleased`
   section the version and the day, `## <version> - <YYYY-MM-DD>`, and gives the README its
   install line in place of "Nothing is released yet". Once CI is green for its merge commit on
   `main`, matched by SHA, that commit is tagged `v<version>`. Where npm publishes on another day, a
   pull request corrects the day.
2. Pushing the tag runs the release workflow. It refuses a tag that is not `v` and the version
   `package.json` states, or whose commit is not on `main`, and an npm that cannot stage, runs the
   steps of the CI job, and ends with `npm stage publish --provenance`, under the tag `latest`, or
   `next` for a prerelease. npm holds the version and shows it to nobody.
3. The owner looks at what is held (`npm stage list @ltr8/uuid`,
   `npm stage download <stage-id>`) and publishes it with `npm stage approve <stage-id>`, or on
   npmjs.com; either asks for the owner's second factor. Nothing else publishes it.

The `npm stage` commands need npm 11.15.0 or later, the version they are new in. The workflow
stages with the npm its Node brings and installs none, so it states the same number (`needed`, in
the step that refuses) and stops before it builds anything where that npm is older.

The workflow is the package's trusted publisher only once the owner makes it so, and a package
that does not exist yet has none: the first version is staged by the owner, signed in. After it,
`npm trust github @ltr8/uuid --file release.yml --repo ltr8-io/ltr8-uuid-typescript
--allow-stage-publish` makes the workflow the trusted publisher. A workflow with no trusted
publisher fails its last step with E401.

## Conventions

- No runtime dependency outside the ltr8 family. Node 24 or later and current browsers: no Node
  built-in and no DOM API in `src/`, which `tsconfig.json`'s empty `types` enforces.
- Functions over plain data.
- **A comment says why, never what.** Present tense, current contract: no dates, no "used to", no
  "no longer". An edit deletes the comments it makes untrue.
- `src/index.ts` is the whole surface, an explicit list. Its comment, and that of each exported
  declaration, says what: what a caller may pass and what comes back.
- A behaviour is pinned by a test that asserts results exactly, and a fix's test is shown to fail
  without the fix.
- No literal control, BOM, NEL, LS or PS character and no lone surrogate in source or tests:
  `\uXXXX` escapes.
- `noUncheckedIndexedAccess` is on and non-null assertions are not used: an indexed read is
  written `?? 0` where the index is in bounds by construction.
- Dev dependencies are pinned exactly, so that a tool's release breaks no build. A change moves a
  pin.

## Invariants

Each is easy to break silently; the test that holds it is named.

- The runtime exports are exactly those `surface.test.ts` lists, in the ES module and in the
  CommonJS build alike (`surface.test.ts`, `scripts/smoke.sh`).
- **A UUID is its text in lower case**, so `===` compares two and the order of the strings is the
  order of the octets (`parse.test.ts`, `ordering.test.ts`).
- **A text is judged from the left, and its length where the form stops or goes on**, so that one text
  has one refusal, and every refusal has an index (`parse.test.ts`, `refusal.test.ts`).
- **An index counts what was given**: UTF-16 units of a string, octets of a `Uint8Array`
  (`octets.test.ts`, `refusal.test.ts`).
- **The variant RFC 9562 defines is named `IETF`, and only a UUID of it has a version**
  (`field.test.ts`).
- **`versions` refuses every other variant, whether or not `variants` is set, and `variants` is judged
  first** (`options.test.ts`).
- **An empty list, a version outside 0 to 15, and `versions` with variants that lack `IETF` make no
  format** (`option-violation.test.ts`).
- **The reads of a format agree**: each reads a text exactly where `read` does, and refuses it for
  the same reason at the same index, of a string, of octets and of a range (`refusal.test.ts`).
- **What a format writes, its read gives back as the same UUID, and what its read refuses it
  refuses to write, for the same constraint**; a write is of the format's form, in lower case,
  under every option (`format.test.ts`, `options.test.ts`, `form.test.ts`).
- **A form is of the text alone**: a format reads its own form and no other, the `Uuid` read is
  the same 36 characters whatever the form, and the format of no option is the form `HYPHENATED`
  (`form.test.ts`).
- **A caller's refusal is handed the very text, its range, the format and why**, and is never
  called by a quiet read or a check; each option and each refusal method is read once, where the
  format is made (`format.test.ts`).
- **The octets are the caller's**: none given is kept, and each handed out is new
  (`conversion.test.ts`).
- **A time is exact to its version's field, and its milliseconds round towards the past**
  (`timestamp.test.ts`).
- **No UUID is made**: nothing here reads a clock, draws at random or hashes (`surface.test.ts`).
- **A check never throws for the value it is given**, but what the caller's own code throws, and
  holds no `try`: ESLint refuses a `try` in `src/` (`format.test.ts`, `eslint.config.js`).
- **A `Uint8Array` is judged by the host's brand alone**, the `%TypedArray%` getter of
  `Symbol.toStringTag`, with no `instanceof` and no `ArrayBuffer.isView`, and its octets are read
  through the host's `%TypedArray%` getters, not a subclass's `buffer`, `byteOffset`, `length`,
  `subarray`, species or iterator (`format.test.ts`, `conversion.test.ts`).
- **Every refusal the library's own refusals throw is a `UuidParserError`**, a union of the kinds
  with no class of its own, and `isUuidParserError` is true of each kind and of nothing else
  (`parser-error.test.ts`).
  No refusal of this library is a limit, as the hub's README lists none (`test/hub/uuid.test.ts`).
- **A refusal holds nothing of the input**, and is safe to log: its message states the reason,
  the index and a length, or the option that refused, and no message, field or cause holds a
  character or an octet of the text, nor the UUID a constraint refused, its variant or its version.
  A caller that shows its text quotes it with ltr8-unicode-units' `quote` (`no-input.test.ts`,
  `refusal-message.test.ts`).
- **Every case of the hub's suite runs and passes, skipping none** (`test/hub/uuid.test.ts`). The
  test asserts how many there are. A failing case is a defect of the library or of the case, and
  either is an issue at the hub: neither the reader nor the case is bent to pass.
