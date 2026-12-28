import { describe, expect, it } from 'vitest';

import {
  compareUuids,
  UuidConstraintError,
  UuidSyntaxError,
  uuidToBytes,
  type Uuid,
} from '../../src/index.js';
import { ACCEPTED, CallerRefusal, COUNTS, UUID, uuidAdapter } from './uuid.js';
import {
  base16,
  describeHubSuite,
  describeReaderProofs,
  type Hub,
  hubCases,
  type HubCase,
  judgeCase,
  openHub,
  plantedAdapter,
  withMember,
} from './suite.js';

/**
 * ltr8-uuid's stated cases, judged by the shared reader through this port's adapter; the reader's
 * proofs over them; the answers of this library planted wrong, each failing a case; the README's
 * list of limits, which is empty; and the order of every UUID the suite accepts.
 */

describeHubSuite(uuidAdapter());
describeHubSuite({ ...uuidAdapter(), counts: { ...COUNTS, run: COUNTS.run - 1 } }, true);
describeReaderProofs(uuidAdapter());

const SUITE = hubCases('ltr8-uuid');
const OPENED = 'directory' in SUITE ? openHub(uuidAdapter(), SUITE.directory) : undefined;
const HUB: Hub | undefined = OPENED === undefined || 'faults' in OPENED ? undefined : OPENED;
const ALL: readonly HubCase[] = HUB?.suite.files.flatMap((file) => file.cases) ?? [];

/** The first case of the suite that `fits`, which the reader passes as the library answers. */
function first(fits: (c: HubCase) => boolean): HubCase {
  const found = ALL.find(fits);
  if (found === undefined || HUB === undefined) throw new Error('the suite holds no such case');
  expect(judgeCase(HUB, found), found.id).toEqual([]);
  return found;
}

type Member = (...args: unknown[]) => unknown;

/** What the reader finds in `c` where `member` of the format answers as `planted`. */
function planted(
  c: HubCase,
  member: string,
  plant: (original: Member, caller: boolean) => Member,
): readonly string[] {
  if (HUB === undefined) return [];
  const adapter = plantedAdapter(HUB.adapter, c.format, (made, caller) =>
    withMember(made, member, (original) => plant(original, caller)),
  );
  return judgeCase({ ...HUB, adapter }, c);
}

/**
 * A member that throws what `thrown` makes of the library's refusal where the library refuses,
 * and answers as it does elsewhere; of a format with the reader's caller refusals, the library's
 * own.
 */
function refusing(
  thrown: (error: unknown) => unknown,
): (original: Member, caller?: boolean) => Member {
  return (original, caller = false) =>
    (...args) => {
      if (caller) return original(...args);
      try {
        return original(...args);
      } catch (error) {
        throw thrown(error);
      }
    };
}

/** The index of the library's syntax refusal, in what the read was given. */
function indexOf(error: unknown): number {
  if (!(error instanceof UuidSyntaxError)) throw new Error('no syntax refusal was planted on');
  return error.index;
}

/** The reader with the adapter of one format changed, judging `c`. */
function withFormat(c: HubCase, change: Partial<typeof UUID>): readonly string[] {
  if (HUB === undefined) return [];
  const adapter = { ...HUB.adapter, formats: { uuid: { ...UUID, ...change } } };
  return judgeCase({ ...HUB, adapter }, c);
}

const read = (c: HubCase) => c.input !== undefined && c.refused === undefined;
const valueUnder = (c: HubCase) => c.value !== undefined && c.options !== undefined;

describe.skipIf(HUB === undefined)('the reader of ltr8-uuid, given a wrong answer', () => {
  it('fails a read refused for another reason, at another index, or of another kind', () => {
    const c = first((o) => o.refused?.reason === 'SEPARATOR' && o.input !== undefined);
    const syntax = (reason: 'DIGIT' | 'SEPARATOR', moved: number) => (error: unknown) =>
      new UuidSyntaxError(reason, indexOf(error) + moved, '');
    expect(planted(c, 'read', refusing(syntax('SEPARATOR', 0)))).toEqual([]);
    expect(planted(c, 'read', refusing(syntax('DIGIT', 0)))).not.toEqual([]);
    expect(planted(c, 'read', refusing(syntax('SEPARATOR', 1)))).not.toEqual([]);
    expect(
      planted(
        c,
        'read',
        refusing(() => new UuidConstraintError('VERSIONS')),
      ),
    ).not.toEqual([]);
    expect(
      planted(
        c,
        'read',
        refusing(() => new RangeError('planted')),
      ),
    ).not.toEqual([]);
  });

  it('fails a read or a write refused for another constraint, or of another kind', () => {
    const c = first((o) => o.refused?.constraint === 'variants' && o.input !== undefined);
    expect(
      planted(
        c,
        'read',
        refusing(() => new UuidConstraintError('VERSIONS')),
      ),
    ).not.toEqual([]);
    expect(
      planted(
        c,
        'read',
        refusing(() => new UuidSyntaxError('DIGIT', 0, '')),
      ),
    ).not.toEqual([]);
    const value = first((o) => valueUnder(o) && o.refused?.constraint === 'versions');
    for (const member of ['write', 'writeParts']) {
      expect(
        planted(
          value,
          member,
          refusing(() => new UuidConstraintError('VARIANTS')),
        ),
        member,
      ).not.toEqual([]);
    }
    // A text read again with no option, and written again: refused for another constraint.
    expect(
      planted(
        c,
        'write',
        refusing(() => new UuidConstraintError('VERSIONS')),
      ),
    ).not.toEqual([]);
    expect(
      planted(
        c,
        'writeParts',
        refusing(() => new UuidConstraintError('VERSIONS')),
      ),
    ).not.toEqual([]);
  });

  it("fails a caller refusal handed another reason, index or constraint than the library's", () => {
    const c = first((o) => o.refused?.reason === 'DIGIT' && o.input !== undefined);
    const handed =
      (refusal: (index: number) => CallerRefusal['refusal']) =>
      (original: Member, caller: boolean): Member =>
        caller
          ? (...args) => {
              try {
                return original(...args);
              } catch (error) {
                if (!(error instanceof CallerRefusal)) throw error;
                throw new CallerRefusal(refusal(error.refusal.index ?? 0));
              }
            }
          : original;
    const syntax = (name: string, moved: number) => (index: number) =>
      ({ kind: 'syntax', name, index: index + moved, caller: true }) as const;
    expect(planted(c, 'read', handed(syntax('DIGIT', 0)))).toEqual([]);
    expect(planted(c, 'read', handed(syntax('DIGIT', 1)))).not.toEqual([]);
    expect(planted(c, 'read', handed(syntax('SEPARATOR', 0)))).not.toEqual([]);
    const value = first((o) => valueUnder(o) && o.refused?.constraint === 'variants');
    expect(
      planted(
        value,
        'write',
        handed(() => ({ kind: 'constraint', name: 'VERSIONS', caller: true })),
      ),
    ).not.toEqual([]);
  });

  it('fails a UUID read, its halves, its text as given and a write, each of one entry alone', () => {
    const c = first((o) => read(o) && o.input !== o.written);
    const other = '00000000-0000-0000-0000-000000000000' as Uuid;
    expect(planted(c, 'read', () => () => other)).not.toEqual([]);
    expect(planted(c, 'tryRead', () => () => other)).not.toEqual([]);
    expect(planted(c, 'readValue', () => () => ['0', '0'])).not.toEqual([]);
    expect(planted(c, 'tryReadValue', () => () => ['0', '0'])).not.toEqual([]);
    expect(planted(c, 'readString', () => () => c.written)).not.toEqual([]);
    expect(planted(c, 'tryReadString', () => () => c.written)).not.toEqual([]);
    expect(planted(c, 'write', () => () => c.input)).not.toEqual([]);
    expect(planted(c, 'writeParts', () => () => c.input)).not.toEqual([]);
    expect(planted(c, 'writeString', () => () => c.written)).not.toEqual([]);
    expect(planted(c, 'isWritable', () => () => false)).not.toEqual([]);
    expect(planted(c, 'isWritableParts', () => () => false)).not.toEqual([]);
    expect(planted(c, 'isWritableString', () => () => false)).not.toEqual([]);
    expect(planted(c, 'isValid', () => () => false)).not.toEqual([]);
  });

  it('fails a value written under options where the options are not given to the write', () => {
    const c = first((o) => valueUnder(o) && o.refused !== undefined);
    expect(withFormat(c, { make: (_options, caller) => UUID.make(undefined, caller) })).not.toEqual(
      [],
    );
  });

  it('fails a value read where a member of the value is stated wrongly', () => {
    const timed = first(
      (o) =>
        read(o) && typeof o.accepted === 'object' && JSON.stringify(o.accepted).includes('instant'),
    );
    for (const member of ['octets', 'variant', 'version', 'timestamp', 'unix_millis', 'instant']) {
      const wrong = withFormat(timed, {
        valueFields: (held) => {
          const fields = UUID.valueFields?.(held) as Record<string, unknown>;
          const wrong = member === 'octets' ? '00'.repeat(16) : 'planted';
          return { ...fields, [member]: wrong } as never;
        },
      });
      expect(wrong, member).not.toEqual([]);
    }
  });

  it('fails the conversion from the octets where it makes another UUID, and counts it', () => {
    const c = first((o) => read(o) && o.written !== undefined);
    const wrong = withFormat(c, {
      more: () => ['uuidFromBytes made another'],
    });
    expect(wrong).not.toEqual([]);
    const unasked = withFormat(c, { more: () => [] });
    expect(unasked.join()).toContain('uuidFromBytes');
    // The adapter's own conversion, held to a case whose written UUID is another.
    const more = UUID.more ?? (() => []);
    expect(more(c)).toEqual([]);
    const nil = '00000000-0000-0000-0000-000000000000';
    const other = c.written === nil ? 'ffffffff-ffff-ffff-ffff-ffffffffffff' : nil;
    expect(more({ ...c, written: other })).not.toEqual([]);
  });

  it("fails options the library refuses with another kind of error than a factory's", () => {
    const c = first((o) => o.refused?.options === true);
    expect(withFormat(c, { refusesOptions: () => false })).not.toEqual([]);
    // A factory that throws what is no refusal of the options: another error, or a refusal of a
    // UUID, which is a RangeError too.
    for (const thrown of [new TypeError('planted'), new UuidConstraintError('VERSIONS')]) {
      const throwing = withFormat(c, {
        make: (options, caller) => {
          if (options !== undefined) throw thrown;
          return UUID.make(options, caller);
        },
      });
      expect(throwing, thrown.name).not.toEqual([]);
    }
    expect(
      withFormat(c, { violations: { name: 'uuidOptionViolations', refuses: () => false } }),
    ).not.toEqual([]);
  });
});

describe.skipIf(HUB === undefined)("the README's list of limits", () => {
  it('is empty: no refusal of this library is a limit', () => {
    expect(HUB?.readme.limits).toEqual([]);
  });
});

/**
 * The README's order: by the 16 octets as unsigned numbers, the first most significant, which is
 * the order of the lower-case text. It follows the suite's tests, which gather the UUIDs read.
 */
describe.skipIf(HUB === undefined)("ltr8-uuid's order", () => {
  it('is that of the octets, over every UUID the suite accepts', () => {
    expect(ACCEPTED.length, "the suite's tests ran first and gathered values").toBeGreaterThan(0);
    const number = (uuid: Uuid): bigint => BigInt(`0x${base16(uuidToBytes(uuid))}`);
    const byOctets = [...ACCEPTED].sort((a, b) => {
      const [x, y] = [number(a), number(b)];
      return x < y ? -1 : x > y ? 1 : 0;
    });
    expect([...ACCEPTED].sort(compareUuids)).toEqual(byOctets);
    expect([...ACCEPTED].sort()).toEqual(byOctets);
    const wrong: string[] = [];
    for (let i = 1; i < byOctets.length; i++) {
      const [a, b] = [byOctets[i - 1], byOctets[i]];
      if (a === undefined || b === undefined) continue;
      const expected = number(a) < number(b) ? -1 : 0;
      if (
        Math.sign(compareUuids(a, b)) !== expected ||
        Math.sign(compareUuids(b, a)) !== -expected
      ) {
        wrong.push(`${a} and ${b}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
