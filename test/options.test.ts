import { describe, expect, it } from 'vitest';
import {
  UuidConstraintError,
  uuidFormat,
  UuidSyntaxError,
  type Uuid,
  type UuidConstraint,
  type UuidFormat,
  type UuidFormatOptions,
  type UuidVariant,
} from '../src/index.js';
import { refusalThrown, STANDARD } from './support.js';

/**
 * `uuidFormat`: its options, the order they are judged in, what each refuses and that a refusal
 * names the option that made it, a write judged as the read of its text is, and the forms that
 * do not throw agreeing with `read`.
 */
const NIL = '00000000-0000-0000-0000-000000000000';
const MAX = 'ffffffff-ffff-ffff-ffff-ffffffffffff';
const V1 = 'c232ab00-9414-11ec-b3c8-9f6bdeced846';
const V4 = '919108f7-52d1-4320-9bac-f847db4148a8';
const V6 = '1ec9414c-232a-6b00-b3c8-9f6bdeced846';
const V7 = '017f22e2-79b0-7cc3-98c4-dc0c0c07398f';
/** Version digit 4 in each of the three other variants, where it is no version. */
const NCS = '919108f7-52d1-4320-1bac-f847db4148a8';
const MICROSOFT = '919108f7-52d1-4320-cbac-f847db4148a8';
const RESERVED = '919108f7-52d1-4320-ebac-f847db4148a8';
/** Version 15, which RFC 9562 gives no meaning, in the RFC's variant. */
const V15 = '919108f7-52d1-f320-9bac-f847db4148a8';

const UUIDS = [NIL, MAX, V1, V4, V6, V7, NCS, MICROSOFT, RESERVED, V15] as const;

const ALL_VARIANTS: readonly UuidVariant[] = [
  'NCS_COMPATIBLE',
  'IETF',
  'MICROSOFT_COMPATIBLE',
  'RESERVED_FUTURE',
];

const ANY = uuidFormat();
const OF_THE_RFC = uuidFormat({ variants: ['IETF'] });
const TIME_BASED = uuidFormat({ versions: [1, 6, 7] });
const V7_ONLY = uuidFormat({ versions: [7] });
const MICROSOFT_ONLY = uuidFormat({ variants: ['MICROSOFT_COMPATIBLE'] });

type Verdict = UuidConstraint | undefined;
const variant: Verdict = 'VARIANTS';
const version: Verdict = 'VERSIONS';
const admitted: Verdict = undefined;

/** What a developer writes, the parser, and its verdict on each of `UUIDS` in their order. */
const VERDICTS: readonly (readonly [string, UuidFormat, readonly Verdict[]])[] = [
  [
    'no option',
    ANY,
    [
      admitted,
      admitted,
      admitted,
      admitted,
      admitted,
      admitted,
      admitted,
      admitted,
      admitted,
      admitted,
    ],
  ],
  [
    'variants: [IETF]',
    OF_THE_RFC,
    [variant, variant, admitted, admitted, admitted, admitted, variant, variant, variant, admitted],
  ],
  [
    'versions: [1, 6, 7]',
    TIME_BASED,
    [version, version, admitted, version, admitted, admitted, version, version, version, version],
  ],
  [
    'versions: [7]',
    V7_ONLY,
    [version, version, version, version, version, admitted, version, version, version, version],
  ],
  [
    'variants: [MICROSOFT_COMPATIBLE]',
    MICROSOFT_ONLY,
    [variant, variant, variant, variant, variant, variant, variant, admitted, variant, variant],
  ],
];

/**
 * The constraint a write of `uuid` is refused for, as the read of its text would be, or
 * `undefined` where the format writes it; and `isWritable` answers so too.
 */
function violation(format: UuidFormat, uuid: Uuid): UuidConstraint | undefined {
  const refused = refusalThrown(() => format.write(uuid));
  expect(format.isWritable(uuid)).toBe(refused === undefined);
  expect(format.isWritableString(uuid.toUpperCase())).toBe(refused === undefined);
  return refused === undefined
    ? undefined
    : 'constraint' in refused
      ? refused.constraint
      : undefined;
}

/** What `read` came to: the UUID, or the constraint or the syntax reason and index refused. */
function outcome(parser: UuidFormat, text: string): string {
  try {
    return parser.read(text);
  } catch (e) {
    if (e instanceof UuidConstraintError) {
      return `${e.constraint} ${STANDARD.read(text)}`;
    }
    if (e instanceof UuidSyntaxError) {
      return `${e.reason} ${String(e.index)}`;
    }
    throw e;
  }
}

/** What the throwing form answers, as the forms that do not throw would. */
function parsed(parser: UuidFormat, text: string): Uuid | undefined {
  try {
    return parser.read(text);
  } catch (e) {
    if (e instanceof UuidConstraintError || e instanceof UuidSyntaxError) {
      return undefined;
    }
    throw e;
  }
}

function refusalOf(parse: () => unknown): unknown {
  try {
    parse();
  } catch (e) {
    return e;
  }
  return undefined;
}

/** Texts the form refuses, one of each reason, beside those of `UUIDS`. */
const NOT_UUIDS = [
  '',
  'f81d4fae',
  `${V4}0`,
  'f81d4fae7dec-11d0-a765-00a0c91e6bf6',
  '1-2-3-4-5',
  `{${V4}}`,
  `urn:uuid:${V4}`,
  ` ${V4}`,
  `${V4}\n`,
  'f81d4fae-7dec-11d0-a765-00a0c91e6bf١',
  'f81d4fae-7dec-11d0-a765-00a0c91e6bf𝟏',
] as const;

describe('uuidFormat', () => {
  it.each(VERDICTS)('%s admits and refuses as written', (_written, parser, verdicts) => {
    expect(UUIDS.map((text) => outcome(parser, text))).toEqual(
      UUIDS.map((text, i) => {
        const verdict = verdicts[i];
        return verdict === undefined ? text : `${verdict} ${text}`;
      }),
    );
  });

  it.each(VERDICTS)('%s judges a value as it judges its text', (_written, parser, verdicts) => {
    expect(UUIDS.map((text) => violation(parser, STANDARD.read(text)))).toEqual(verdicts);
  });

  it('variants is judged before versions, and a refusal names the option that made it', () => {
    const parser = uuidFormat({ variants: ['IETF', 'NCS_COMPATIBLE'], versions: [7] });
    // A variant `variants` does not list; one it lists, which has no version; a version
    // `versions` does not list; and one it does.
    expect([MICROSOFT, NCS, V4, V7].map((text) => violation(parser, STANDARD.read(text)))).toEqual([
      'VARIANTS',
      'VERSIONS',
      'VERSIONS',
      undefined,
    ]);
  });

  it('a variant refused by both options is refused by variants', () => {
    const parser = uuidFormat({ variants: ['IETF'], versions: [4] });
    expect([NIL, MAX, NCS, V7].map((text) => outcome(parser, text))).toEqual([
      `VARIANTS ${NIL}`,
      `VARIANTS ${MAX}`,
      `VARIANTS ${NCS}`,
      `VERSIONS ${V7}`,
    ]);
  });

  it('versions refuse every other variant whether or not variants is set', () => {
    const withVariants = uuidFormat({ variants: ALL_VARIANTS, versions: [4] });
    const others = [NIL, MAX, NCS, MICROSOFT, RESERVED].map((text) => STANDARD.read(text));
    expect([
      others.map((uuid) => violation(V7_ONLY, uuid)),
      others.map((uuid) => violation(withVariants, uuid)),
      withVariants.isValid(V4),
    ]).toEqual([
      ['VERSIONS', 'VERSIONS', 'VERSIONS', 'VERSIONS', 'VERSIONS'],
      ['VERSIONS', 'VERSIONS', 'VERSIONS', 'VERSIONS', 'VERSIONS'],
      true,
    ]);
  });

  it('no options admit every UUID', () => {
    const parser = uuidFormat({});
    expect(UUIDS.map((text) => parser.tryRead(text))).toEqual(UUIDS);
  });

  it.each<readonly [string, UuidFormatOptions]>([
    ['both lists empty', { variants: [], versions: [] }],
    ['variants empty', { variants: [] }],
    ['versions empty', { versions: [] }],
  ])('%s admit no UUID, and make no format', (_name, options) => {
    expect(() => uuidFormat(options)).toThrow(RangeError);
  });

  it('a list is the set it holds, in any order and any number of times', () => {
    const once = uuidFormat({ versions: [1, 7] });
    const twice = uuidFormat({ versions: [7, 1, 7] });
    expect(UUIDS.map((text) => twice.tryRead(text))).toEqual(
      UUIDS.map((text) => once.tryRead(text)),
    );
  });

  it('the options are answered as given, the form HYPHENATED and an unset list absent', () => {
    const options = [
      TIME_BASED.options,
      OF_THE_RFC.options,
      ANY.options,
      uuidFormat({ versions: [7, 1, 7] }).options,
      uuidFormat({ variants: ['IETF'], versions: [-0, 4] }).options,
    ];
    const form = 'HYPHENATED';
    expect(options).toStrictEqual([
      { form, versions: [1, 6, 7] },
      { form, variants: ['IETF'] },
      { form },
      { form, versions: [7, 1, 7] },
      { form, variants: ['IETF'], versions: [0, 4] },
    ]);
    expect(options.map((held) => Object.keys(held))).toEqual([
      ['form', 'versions'],
      ['form', 'variants'],
      ['form'],
      ['form', 'versions'],
      ['form', 'variants', 'versions'],
    ]);
    expect(Object.is(options[4]?.versions?.[0], 0)).toBe(true);
  });

  it('the format made again from its options reads and writes as the first', () => {
    for (const format of [ANY, OF_THE_RFC, TIME_BASED, V7_ONLY, MICROSOFT_ONLY]) {
      const again = uuidFormat({ ...format.options });
      for (const text of [...UUIDS, ...NOT_UUIDS]) {
        expect(outcome(again, text), text).toBe(outcome(format, text));
      }
      for (const text of UUIDS) {
        const uuid = STANDARD.read(text);
        expect(violation(again, uuid), text).toBe(violation(format, uuid));
      }
    }
  });

  it('the format, its options and their lists cannot be changed', () => {
    expect([
      Object.isFrozen(TIME_BASED),
      Object.isFrozen(TIME_BASED.options),
      Object.isFrozen(TIME_BASED.options.versions),
      Object.isFrozen(OF_THE_RFC.options.variants),
    ]).toEqual([true, true, true, true]);
  });

  it('the options are copied when the format is made', () => {
    const versions = [4];
    const variants: UuidVariant[] = ['IETF'];
    const parser = uuidFormat({ variants, versions });
    versions.push(7);
    variants.pop();
    expect([parser.options, parser.isValid(V7), parser.isValid(V4)]).toEqual([
      { form: 'HYPHENATED', variants: ['IETF'], versions: [4] },
      false,
      true,
    ]);
  });

  it('a format made with no option reads as the format of no option does', () => {
    const texts = [...UUIDS, ...UUIDS.map((text) => text.toUpperCase()), ...NOT_UUIDS];
    expect(texts.map((text) => [ANY.tryRead(text), ANY.isValid(text)])).toEqual(
      texts.map((text) => [STANDARD.tryRead(text), STANDARD.isValid(text)]),
    );
  });

  it('each function of a format is called alone', () => {
    const { read, tryRead, isValid, isWritable, write } = V7_ONLY;
    expect([read(V7), tryRead(V4), isValid(V7), isWritable(STANDARD.read(V4))]).toEqual([
      V7,
      undefined,
      true,
      false,
    ]);
    expect(refusalThrown(() => write(STANDARD.read(V4)))).toEqual({ constraint: 'VERSIONS' });
  });

  it('both ends of the version field are admitted', () => {
    const parser = uuidFormat({ versions: [0, 15] });
    expect([parser.isValid('919108f7-52d1-0320-9bac-f847db4148a8'), parser.isValid(V15)]).toEqual([
      true,
      true,
    ]);
  });

  it.each([-1, 16, 99, 4.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'a version of %d, which no UUID has, is refused naming the option',
    (wrong) => {
      expect(refusalOf(() => uuidFormat({ versions: [4, wrong] }))).toEqual(
        new RangeError(
          `versions holds ${String(wrong)}, outside 0-15, the versions a UUID can have`,
        ),
      );
    },
  );

  it('versions with variants that lack the RFC are refused naming both options', () => {
    expect(
      refusalOf(() =>
        uuidFormat({ variants: ['NCS_COMPATIBLE', 'RESERVED_FUTURE'], versions: [4] }),
      ),
    ).toEqual(
      new RangeError(
        'versions is set and variants [NCS_COMPATIBLE, RESERVED_FUTURE] does not hold IETF, ' +
          'the only variant in which a UUID has a version, so the format would admit nothing',
      ),
    );
  });

  it.each<readonly [string, unknown, string]>([
    ['null options', null, 'options must be an object'],
    ['options that are text', 'versions', 'options must be an object'],
    ['variants that are no array', { variants: 'IETF' }, 'variants must be an array'],
    ['versions that are no array', { versions: 7 }, 'versions must be an array'],
    ['a variant unknown', { variants: ['RFC_9562'] }, 'variants must hold only variants of a UUID'],
    [
      'a variant of the prototype',
      { variants: ['toString'] },
      'variants must hold only variants of a UUID',
    ],
    ['a null variant', { variants: ['IETF', null] }, 'variants must hold only variants of a UUID'],
    ['a version that is text', { versions: ['7'] }, 'versions must hold only numbers'],
    ['a version that is a bigint', { versions: [7n] }, 'versions must hold only numbers'],
    ['a null version', { versions: [4, null] }, 'versions must hold only numbers'],
    // A hole reads as `undefined`, which is no number.
    ['a version left out', { versions: new Array<number>(1) }, 'versions must hold only numbers'],
    ['a form unknown', { form: 'URN' }, 'form must be HYPHENATED, COMPACT or BRACED'],
    ['a form in lower case', { form: 'compact' }, 'form must be HYPHENATED, COMPACT or BRACED'],
    ['a form of the prototype', { form: 'toString' }, 'form must be HYPHENATED, COMPACT or BRACED'],
    ['a null form', { form: null }, 'form must be HYPHENATED, COMPACT or BRACED'],
    ['a form that is a number', { form: 0 }, 'form must be HYPHENATED, COMPACT or BRACED'],
    [
      'a form that is a String object',
      { form: new String('COMPACT') },
      'form must be HYPHENATED, COMPACT or BRACED',
    ],
  ])('%s are refused with a TypeError', (_name, options, message) => {
    expect(refusalOf(() => uuidFormat(options as UuidFormatOptions))).toEqual(
      new TypeError(message),
    );
  });

  it('an option explicitly undefined is the option unset', () => {
    const options = {
      form: undefined,
      variants: undefined,
      versions: undefined,
    } as unknown as UuidFormatOptions;
    expect(uuidFormat(options).options).toStrictEqual({ form: 'HYPHENATED' });
  });

  it('a refusal carries the constraint, and nothing of the UUID', () => {
    const ofVariant = refusalOf(() => OF_THE_RFC.read(NIL));
    const ofNoVersion = refusalOf(() => V7_ONLY.read(NIL));
    const ofVersion = refusalOf(() => V7_ONLY.read(V4.toUpperCase()));
    expect([ofVariant, ofNoVersion, ofVersion]).toEqual([
      new UuidConstraintError('VARIANTS'),
      new UuidConstraintError('VERSIONS'),
      new UuidConstraintError('VERSIONS'),
    ]);
    expect([ofVariant, ofNoVersion, ofVersion]).toEqual([
      expect.objectContaining({
        name: 'UuidConstraintError',
        constraint: 'VARIANTS',
        message: 'the UUID is of a variant the option variants does not admit',
      }),
      expect.objectContaining({
        name: 'UuidConstraintError',
        constraint: 'VERSIONS',
        message: 'the UUID has no version the option versions admits',
      }),
      expect.objectContaining({
        name: 'UuidConstraintError',
        constraint: 'VERSIONS',
        message: 'the UUID has no version the option versions admits',
      }),
    ]);
  });

  it('a refusal by a constraint is a RangeError and no SyntaxError', () => {
    const refusal = refusalOf(() => MICROSOFT_ONLY.read(MAX));
    expect([
      refusal instanceof UuidConstraintError,
      refusal instanceof RangeError,
      refusal instanceof SyntaxError,
      refusal instanceof UuidConstraintError ? refusal.constraint : undefined,
    ]).toEqual([true, true, false, 'VARIANTS']);
  });

  it('text not of the form is a syntax refusal whatever the options', () => {
    expect(NOT_UUIDS.map((text) => outcome(V7_ONLY, text))).toEqual(
      NOT_UUIDS.map((text) => outcome(ANY, text)),
    );
    expect(outcome(V7_ONLY, '1-2-3-4-5')).toBe('DIGIT 1');
  });

  it.each(VERDICTS)('the forms of %s that do not throw agree with read', (_written, parser) => {
    const texts = [...UUIDS, ...UUIDS.map((text) => text.toUpperCase()), ...NOT_UUIDS];
    expect(texts.map((text) => [parser.tryRead(text), parser.isValid(text)])).toEqual(
      texts.map((text) => {
        const uuid = parsed(parser, text);
        return [uuid, uuid !== undefined];
      }),
    );
  });

  const notStrings: readonly unknown[] = [undefined, null, 12345, {}, [V4]];

  it.each(notStrings)('read refuses %j, which is no text, with a TypeError', (value) => {
    expect(refusalOf(() => V7_ONLY.read(value as string))).toEqual(
      new TypeError('text must be a string or a Uint8Array'),
    );
  });

  it.each(notStrings)(
    '%j, which is no text, is no UUID to the forms that do not throw',
    (value) => {
      expect([V7_ONLY.tryRead(value as string), V7_ONLY.isValid(value as string)]).toEqual([
        undefined,
        false,
      ]);
    },
  );
});
