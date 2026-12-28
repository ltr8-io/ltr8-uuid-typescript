import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  compareUuids,
  UuidConstraintError,
  UuidSyntaxError,
  uuidToBytes,
  type Uuid,
} from '../../src/index.js';
import * as PACKAGE from '../../src/index.js';
import {
  ACCEPTED,
  CallerRefusal,
  COUNTS,
  REFUSALS,
  UUID,
  uuidAdapter,
  VALUE_FUNCTIONS,
} from './uuid.js';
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

  /**
   * Each plant below is judged wrong for one reason, which the test names: turned off alone, the
   * comparison that gives it lets the plant pass, or gives it another reason, and the test fails.
   */
  it('fails a read refused at another index that lands on a character, in every form', () => {
    // A text of ASCII alone, and octets of ASCII but one lone continuation octet, which is one
    // ill-formed subpart and so one code point: an index moved by one is still before a character
    // in every form, the UTF-8 forms and the ranges among them.
    const ascii = (text: string) => /^[\x20-\x7e]*$/.test(text);
    const moveable = (o: HubCase, length: number) =>
      o.refused?.reason !== undefined &&
      typeof o.refused.index === 'number' &&
      o.refused.index > 0 &&
      o.refused.index + 1 < length;
    const ofString = first(
      (o) => o.input !== undefined && ascii(o.input) && moveable(o, o.input.length),
    );
    const ofOctets = first((o) => {
      if (o.octets === undefined) return false;
      const wide = o.octets.filter((octet) => octet < 0x20 || octet > 0x7e);
      return wide.length === 1 && (wide[0] ?? 0) >= 0x80 && (wide[0] ?? 0) <= 0xbf
        ? moveable(o, o.octets.length)
        : false;
    });
    const moved = (by: number) =>
      refusing((error) => {
        if (!(error instanceof UuidSyntaxError)) throw new Error('no syntax refusal to move');
        return new UuidSyntaxError(error.reason, error.index + by, '');
      });
    const forms = Object.keys(COUNTS.asked).filter((name) => name.startsWith('read('));
    for (const c of [ofString, ofOctets]) {
      expect(planted(c, 'read', moved(0)), c.id).toEqual([]);
    }
    for (const by of [1, -1]) {
      const faults = [ofString, ofOctets].flatMap((c) => planted(c, 'read', moved(by)));
      for (const fault of faults) {
        expect(fault).toMatch(/ refused with .*: the index \d+, expected /);
      }
      for (const form of forms) {
        expect(
          faults.some((fault) => fault.includes(`.${form}`)),
          `${form} moved by ${String(by)}`,
        ).toBe(true);
      }
    }
  });

  it('fails a syntax refusal that holds no index', () => {
    const c = first((o) => o.refused?.reason === 'DIGIT' && o.input !== undefined);
    const faults = planted(
      c,
      'read',
      refusing((error) => {
        Reflect.deleteProperty(error as object, 'index');
        return error;
      }),
    );
    expect(faults).not.toEqual([]);
    for (const fault of faults) expect(fault).toMatch(/ refused with .*: no index, expected /);
  });

  it('fails the library naming an index where the case states none', () => {
    // No reason of this library names no position, so no case states a syntax refusal with no
    // index: the case is planted, and the library's refusal names its index.
    const c = first((o) => o.refused?.reason === 'DIGIT' && o.input !== undefined);
    const refused = { reason: 'DIGIT' };
    const faults = HUB === undefined ? [] : judgeCase(HUB, { ...c, refused });
    expect(faults).not.toEqual([]);
    for (const fault of faults) {
      expect(fault).toMatch(/ refused with .*: an index, where the refusal names no position, /);
    }
  });

  it('fails a constraint refusal that holds a count where none is due', () => {
    const c = first((o) => o.refused?.constraint === 'versions' && o.input !== undefined);
    const value = first((o) => valueUnder(o) && o.refused?.constraint === 'variants');
    for (const [k, member] of [
      [c, 'read'],
      [c, 'write'],
      [value, 'write'],
      [value, 'writeParts'],
    ] as const) {
      const faults = planted(
        k,
        member,
        refusing((error) => Object.assign(error as object, { count: 7 })),
      );
      expect(faults, member).not.toEqual([]);
      for (const fault of faults) expect(fault).toContain('a count, where the refusal holds none');
    }
  });

  // The contract's constraint refusal names no index, and the shared reader compares none of a
  // constraint: this fails until the reader holds it, which is the shared reader's to add.
  it.fails('fails a constraint refusal that holds an index', () => {
    const c = first((o) => o.refused?.constraint === 'versions' && o.input !== undefined);
    const faults = planted(
      c,
      'read',
      refusing((error) => Object.assign(error as object, { index: 0 })),
    );
    expect(faults).not.toEqual([]);
  });

  it('fails a syntax refusal that holds a count', () => {
    const c = first((o) => o.refused?.reason === 'LENGTH' && o.input !== undefined);
    const faults = planted(
      c,
      'read',
      refusing((error) => Object.assign(error as object, { count: 7 })),
    );
    expect(faults).not.toEqual([]);
    for (const fault of faults) expect(fault).toContain('a count, where the refusal holds none');
  });

  it('fails a value read whose members are right where no function of the package made them', () => {
    const c = first((o) => read(o) && o.written !== undefined);
    // The members the library answers of the UUID, made before the case is judged: the answer is
    // the same, and only the record of the calls is missing, as of a member spelt by hand.
    const made = UUID.valueFields?.(c.written);
    const faults = withFormat(c, { valueFields: () => made as never });
    expect(faults.filter((fault) => !fault.startsWith('fault of the judge: it asked no '))).toEqual(
      [],
    );
    expect(faults.map((fault) => fault.replace('fault of the judge: it asked no ', ''))).toEqual(
      VALUE_FUNCTIONS,
    );
    // The members asked of a case whose shape does not ask them.
    const unasked = withFormat(c, { moreRequired: () => [] });
    for (const name of [...VALUE_FUNCTIONS, 'uuidFromBytes']) {
      expect(unasked, name).toContain(
        `fault of the judge: it asked ${name}, which the case's shape does not ask`,
      );
    }
  });

  it('tells the tally a function of the package only by calling it', () => {
    const adapter = readFileSync(new URL('./uuid.ts', import.meta.url), 'utf8');
    const told = adapter.match(/\bnoteAsked\(/g) ?? [];
    expect(told.length, 'noteAsked is called in the recorder alone').toBe(1);
    expect(adapter).toMatch(/\{\n {2}noteAsked\(fn\.name\);\n {2}return fn\(\.\.\.args\);\n\}/);
  });
});

/** The package's exports no case asks, each with why. */
const SET_ASIDE: Readonly<Record<string, string>> = {
  NIL_UUID: "a constant, the RFC's nil UUID, held by test/field.test.ts",
  MAX_UUID: "a constant, the RFC's max UUID, held by test/field.test.ts",
  isUuidParserError: 'a type guard over the two refusals the reader maps by their classes',
  UUID_READ_REFUSAL: 'what a format made with no read refusal throws by: the refusals mapped',
  UUID_WRITE_REFUSAL: 'what a format made with no write refusal throws by: the refusals mapped',
  compareUuids: "the order, asked by the test of ltr8-uuid's order below over every UUID read",
};

describe("the package's exports", () => {
  it('are each asked by the reader, or set aside by name with why', () => {
    const members = new Set(
      [...UUID.reads.map((e) => e.name), ...(UUID.writes ?? []).flatMap((e) => [e.name, e.check])]
        .concat([UUID.writeText?.name, UUID.writeText?.check])
        .filter((name): name is string => name !== undefined),
    );
    // The names the tally holds that are no member of the format, and no note of the reader's.
    const called = Object.keys(COUNTS.asked)
      .map((name) => name.replace(/\(.*\)$/, '').replace(/ again$/, ''))
      .filter((name) => !members.has(name) && name !== 'read back');
    const asked = new Set([
      ...called,
      UUID.factory,
      ...(UUID.standard === undefined ? [] : [UUID.standard.name]),
      ...REFUSALS.map((refusal) => refusal.name),
    ]);
    expect(
      [...asked].filter((name) => !(name in PACKAGE)),
      'asked, and no export',
    ).toEqual([]);
    expect(
      Object.keys(SET_ASIDE).filter((name) => asked.has(name)),
      'asked and set aside',
    ).toEqual([]);
    expect(Object.keys(PACKAGE).sort()).toEqual([...asked, ...Object.keys(SET_ASIDE)].sort());
    expect(UUID.standard?.format).toBe(PACKAGE.STANDARD_UUID_FORMAT);
    expect(REFUSALS).toEqual([PACKAGE.UuidSyntaxError, PACKAGE.UuidConstraintError]);
    for (const name of [...VALUE_FUNCTIONS, PACKAGE.uuidFromBytes.name]) {
      expect(COUNTS.asked[name], name).toBeGreaterThan(0);
    }
  });
});

describe('the adapter of ltr8-uuid', () => {
  it('declares no capability lacking, no capability of its own and no difference', () => {
    const adapter = uuidAdapter();
    expect(adapter.declared ?? {}).toEqual({});
    expect(adapter.own ?? {}).toEqual({});
    expect(adapter.differences ?? {}).toEqual({});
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
