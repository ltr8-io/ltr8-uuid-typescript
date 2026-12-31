import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import {
  MAX_UUID,
  NIL_UUID,
  STANDARD_UUID_FORMAT,
  UUID_READ_REFUSAL,
  UUID_WRITE_REFUSAL,
  UuidConstraintError,
  uuidFormat,
  uuidFromBytes,
  UuidSyntaxError,
  uuidToBytes,
  uuidVariant,
  type Uuid,
  type UuidFormat,
  type UuidFormatOptions,
  type UuidReadRefusal,
  type UuidValue,
  type UuidVariant,
  type UuidWriteRefusal,
} from '../src/index.js';
import { halvesOf, NOT_TEXTS, refusalOf, refusalThrown, thrownBy, utf8 } from './support.js';

/**
 * The format: each read and write, of a string and of octets, whole and as a range; the value
 * function; what a caller's refusal is handed; the write rule; and the checks of its options,
 * read once each, and of octets, read through the host.
 */

const STANDARD = STANDARD_UUID_FORMAT;
const V4 = '919108f7-52d1-4320-9bac-f847db4148a8';
const V7 = '017f22e2-79b0-7cc3-98c4-dc0c0c07398f';
const UPPER = V4.toUpperCase();

const HALVES: UuidValue<readonly [bigint, bigint]> = (most, least) => [most, least];

/** A caller's error, which carries what its refusal was handed. */
class Handed extends Error {
  constructor(readonly args: readonly unknown[]) {
    super('refused');
  }
}

/** A read refusal that answers a {@link Handed} of what each method is handed. */
const HANDING_READ: UuidReadRefusal = {
  syntax: (...args) => new Handed(['syntax', ...args]),
  constraint: (...args) => new Handed(['constraint', ...args]),
};

const HANDING_WRITE: UuidWriteRefusal = {
  syntax: (...args) => new Handed(['syntax', ...args]),
  constraint: (...args) => new Handed(['constraint', ...args]),
};

/** A refusal that fails the test where it is called. */
const NEVER_READ: UuidReadRefusal = {
  syntax: () => {
    throw new Error('the read refusal was called');
  },
  constraint: () => {
    throw new Error('the read refusal was called');
  },
};

const NEVER_WRITE: UuidWriteRefusal = {
  syntax: () => {
    throw new Error('the write refusal was called');
  },
  constraint: () => {
    throw new Error('the write refusal was called');
  },
};

function handed(run: () => unknown): readonly unknown[] {
  const error = thrownBy(run);
  if (!(error instanceof Handed)) throw new Error(`the refusal was not called: ${String(error)}`);
  return error.args;
}

/** The text of a UUID with the digit `variant` at 19 and `version` at 14. */
function withDigits(variant: string, version: string): string {
  return `${V4.slice(0, 14)}${version}${V4.slice(15, 19)}${variant}${V4.slice(20)}`;
}

describe('the format of no option', () => {
  it('is frozen, and holds the form HYPHENATED and no other option', () => {
    expect(Object.isFrozen(STANDARD)).toBe(true);
    expect(Object.isFrozen(STANDARD.options)).toBe(true);
    expect(STANDARD.options).toStrictEqual({ form: 'HYPHENATED' });
  });

  it('reads every UUID, of each variant and version', () => {
    for (const variant of '0123456789abcdef') {
      for (const version of '0123456789abcdef') {
        const text = withDigits(variant, version);
        expect(STANDARD.read(text)).toBe(text);
        expect(STANDARD.write(STANDARD.read(text))).toBe(text);
      }
    }
  });

  it('has its functions taken from it and called apart', () => {
    const { read, tryRead, readValue, readString, isValid, write, writeParts, writeString } =
      STANDARD;
    expect([read(UPPER), tryRead('x'), readString(UPPER), isValid(V4)]).toEqual([
      V4,
      undefined,
      UPPER,
      true,
    ]);
    expect(readValue(V4, HALVES)).toEqual(halvesOf(V4));
    expect([write(read(V4)), writeParts(...halvesOf(V4)), writeString(UPPER)]).toEqual([
      V4,
      V4,
      UPPER,
    ]);
  });
});

describe('the reads', () => {
  it('answer the UUID in lower case, the text as given, and the halves', () => {
    for (const text of [UPPER, utf8(UPPER)]) {
      expect(STANDARD.read(text)).toBe(V4);
      expect(STANDARD.tryRead(text)).toBe(V4);
      expect(STANDARD.readString(text)).toBe(UPPER);
      expect(STANDARD.tryReadString(text)).toBe(UPPER);
      expect(STANDARD.readValue(text, HALVES)).toEqual([0x919108f752d14320n, 0x9bacf847db4148a8n]);
      expect(STANDARD.tryReadValue(text, HALVES)).toEqual(halvesOf(V4));
      expect(STANDARD.isValid(text)).toBe(true);
    }
  });

  it('read a range, each index into the whole text', () => {
    const text = `{"id":"${UPPER}"}`;
    expect(STANDARD.read(text, 7, 43)).toBe(V4);
    expect(STANDARD.readString(text, 7, 43)).toBe(UPPER);
    expect(STANDARD.readValue(text, HALVES, 7, 43)).toEqual(halvesOf(V4));
    expect(STANDARD.isValid(text, 7, 43)).toBe(true);
    expect(STANDARD.isValid(text)).toBe(false);
    expect(refusalOf(STANDARD, text, 7, 42)).toEqual({ reason: 'LENGTH', index: 42 });
    expect(refusalOf(STANDARD, text, 7, 44)).toEqual({ reason: 'LENGTH', index: 43 });
    expect(refusalOf(STANDARD, text, 6, 42)).toEqual({ reason: 'DIGIT', index: 6 });
    expect(refusalOf(STANDARD, text, 8, 44)).toEqual({ reason: 'DIGIT', index: 15 });
    expect(refusalOf(STANDARD, text, 7, 7)).toEqual({ reason: 'LENGTH', index: 7 });
    const octets = utf8(text);
    expect(STANDARD.read(octets, 7, 43)).toBe(V4);
    expect(STANDARD.readString(octets, 7, 43)).toBe(UPPER);
    expect(refusalOf(STANDARD, octets, 6, 42)).toEqual({ reason: 'DIGIT', index: 6 });
    const versions = uuidFormat({ versions: [7] });
    expect(refusalOf(versions, text, 7, 43)).toEqual({ constraint: 'VERSIONS' });
    expect(versions.read(`[${V7}]`, 1, 37)).toBe(V7);
  });

  it('read a range beyond the Basic Multilingual Plane by the units of a string', () => {
    const text = `\u{1f600}${V4}\u{1f600}`;
    expect(STANDARD.read(text, 2, 38)).toBe(V4);
    expect(refusalOf(STANDARD, text, 0, 36)).toEqual({ reason: 'DIGIT', index: 0 });
    expect(refusalOf(STANDARD, text, 2, 40)).toEqual({ reason: 'LENGTH', index: 38 });
    const octets = utf8(text);
    expect(STANDARD.read(octets, 4, 40)).toBe(V4);
    expect(refusalOf(STANDARD, octets, 4, 41)).toEqual({ reason: 'LENGTH', index: 40 });
  });

  it('throw RangeError for a range that is not one of the text, quiet or not', () => {
    const ranges: readonly (readonly [number | undefined, number | undefined])[] = [
      [-1, 36],
      [0, 37],
      [2, 1],
      [0.5, 36],
      [0, Number.NaN],
      [Number.POSITIVE_INFINITY, undefined],
      [37, undefined],
    ];
    for (const text of [V4, utf8(V4)]) {
      for (const [from, to] of ranges) {
        for (const run of [
          () => STANDARD.read(text, from, to),
          () => STANDARD.tryRead(text, from, to),
          () => STANDARD.readValue(text, HALVES, from, to),
          () => STANDARD.tryReadValue(text, HALVES, from, to),
          () => STANDARD.readString(text, from, to),
          () => STANDARD.tryReadString(text, from, to),
          () => STANDARD.isValid(text, from, to),
        ]) {
          expect(run, `${String(from)} ${String(to)}`).toThrow(RangeError);
        }
      }
    }
    expect(STANDARD.read(V4, -0, 36)).toBe(V4);
    // A bound written -0 is the 0 every other is: in what a refusal is handed and in its index.
    const format = uuidFormat({ readRefusal: HANDING_READ });
    expect(handed(() => format.read('x', -0))).toStrictEqual([
      'syntax',
      'x',
      0,
      1,
      format,
      'DIGIT',
      0,
    ]);
    expect(handed(() => format.read('', -0, -0))).toStrictEqual([
      'syntax',
      '',
      0,
      0,
      format,
      'LENGTH',
      0,
    ]);
    expect(Object.is((thrownBy(() => STANDARD.read('x', -0)) as UuidSyntaxError).index, 0)).toBe(
      true,
    );
  });

  it('answer what a quiet read of a value that is no text answers: nothing', () => {
    for (const value of NOT_TEXTS) {
      const given = value as string;
      expect(STANDARD.tryRead(given)).toBeUndefined();
      expect(STANDARD.tryReadString(given)).toBeUndefined();
      expect(STANDARD.tryReadValue(given, HALVES)).toBeUndefined();
      expect(STANDARD.isValid(given)).toBe(false);
      expect(() => STANDARD.read(given)).toThrow(TypeError);
      expect(() => STANDARD.readString(given)).toThrow(TypeError);
      expect(() => STANDARD.readValue(given, HALVES)).toThrow(TypeError);
    }
  });
});

describe('the value function', () => {
  it('is handed the two halves exactly, from 0 to 2^64 - 1', () => {
    expect(STANDARD.readValue(NIL_UUID, HALVES)).toEqual([0n, 0n]);
    expect(STANDARD.readValue(MAX_UUID, HALVES)).toEqual([2n ** 64n - 1n, 2n ** 64n - 1n]);
    expect(STANDARD.readValue('80000000-0000-0000-0000-000000000001', HALVES)).toEqual([
      2n ** 63n,
      1n,
    ]);
  });

  it('is called once, after the whole text is judged, and never for a text refused', () => {
    const calls: (readonly bigint[])[] = [];
    const value: UuidValue<string> = (most, least) => {
      calls.push([most, least]);
      return 'made';
    };
    expect(STANDARD.readValue(V4, value)).toBe('made');
    expect(calls).toEqual([halvesOf(V4)]);
    const versions = uuidFormat({ versions: [7] });
    expect(() => versions.readValue(V4, value)).toThrow(UuidConstraintError);
    expect(versions.tryReadValue(V4, value)).toBeUndefined();
    expect(() => STANDARD.readValue(`${V4}0`, value)).toThrow(UuidSyntaxError);
    expect(STANDARD.tryReadValue(V4.slice(1), value)).toBeUndefined();
    expect(calls).toHaveLength(1);
  });

  it('answering no value is the caller fault, raised as TypeError, and never a refusal', () => {
    for (const answer of [null, undefined]) {
      const value = (() => answer) as UuidValue<unknown>;
      expect(() => STANDARD.readValue(V4, value)).toThrow(TypeError);
      expect(() => STANDARD.tryReadValue(V4, value)).toThrow(TypeError);
    }
    expect(STANDARD.readValue(V4, () => 0)).toBe(0);
    expect(STANDARD.readValue(V4, () => false)).toBe(false);
  });

  it('is checked to be a function, whatever the text and from the quiet read', () => {
    for (const notAFunction of [undefined, null, {}, 'f']) {
      const value = notAFunction as UuidValue<unknown>;
      expect(() => STANDARD.readValue(V4, value)).toThrow(TypeError);
      expect(() => STANDARD.readValue('x', value)).toThrow(TypeError);
      expect(() => STANDARD.tryReadValue(V4, value)).toThrow(TypeError);
      expect(() => STANDARD.tryReadValue('x', value)).toThrow(TypeError);
    }
  });

  it('what it throws passes through', () => {
    const failing: UuidValue<never> = () => {
      throw new Error('the caller’s value');
    };
    expect(() => STANDARD.readValue(V4, failing)).toThrow('the caller’s value');
    expect(() => {
      STANDARD.tryReadValue(V4, failing);
    }).toThrow('the caller’s value');
  });
});

describe('the writes', () => {
  it('write a UUID, its halves and a text as given', () => {
    const uuid = STANDARD.read(UPPER);
    expect(STANDARD.write(uuid)).toBe(V4);
    expect(STANDARD.writeParts(...halvesOf(V4))).toBe(V4);
    expect(STANDARD.writeParts(0n, 0n)).toBe(NIL_UUID);
    expect(STANDARD.writeParts(2n ** 64n - 1n, 2n ** 64n - 1n)).toBe(MAX_UUID);
    expect(STANDARD.writeParts(1n, 2n ** 63n)).toBe('00000000-0000-0001-8000-000000000000');
    expect(STANDARD.writeString(UPPER)).toBe(UPPER);
    expect(STANDARD.writeString('F81d4FAE-7dEc-11D0-a765-00A0c91E6bF6')).toBe(
      'F81d4FAE-7dEc-11D0-a765-00A0c91E6bF6',
    );
    expect([
      STANDARD.isWritable(uuid),
      STANDARD.isWritableParts(...halvesOf(V4)),
      STANDARD.isWritableString(UPPER),
    ]).toEqual([true, true, true]);
  });

  it('write the one spelling, lower case, under every option', () => {
    const formats = [
      STANDARD,
      uuidFormat({ variants: ['IETF'] }),
      uuidFormat({ versions: [4] }),
      uuidFormat({ variants: ['IETF', 'NCS_COMPATIBLE'], versions: [4, 7] }),
    ];
    for (const format of formats) {
      expect(format.write(format.read(UPPER))).toBe(V4);
      expect(format.writeParts(...halvesOf(UPPER))).toBe(V4);
      expect(format.writeString(UPPER)).toBe(UPPER);
    }
  });

  it('refuse a UUID the options refuse, for the constraint the read gives', () => {
    const versions = uuidFormat({ versions: [7] });
    const variants = uuidFormat({ variants: ['IETF'] });
    const uuid = STANDARD.read(V4);
    expect(refusalThrown(() => versions.write(uuid))).toEqual({ constraint: 'VERSIONS' });
    expect(refusalThrown(() => versions.writeParts(...halvesOf(V4)))).toEqual({
      constraint: 'VERSIONS',
    });
    expect(refusalThrown(() => versions.writeString(UPPER))).toEqual({ constraint: 'VERSIONS' });
    expect(refusalThrown(() => variants.write(NIL_UUID))).toEqual({ constraint: 'VARIANTS' });
    expect(refusalThrown(() => variants.writeParts(0n, 0n))).toEqual({ constraint: 'VARIANTS' });
    expect([
      versions.isWritable(uuid),
      versions.isWritableParts(...halvesOf(V4)),
      versions.isWritableString(UPPER),
      variants.isWritable(MAX_UUID),
    ]).toEqual([false, false, false, false]);
  });

  it('refuse a text not of the form as its read does, with the reason and the index', () => {
    expect(refusalThrown(() => STANDARD.writeString(`${V4}0`))).toEqual({
      reason: 'LENGTH',
      index: 36,
    });
    expect(refusalThrown(() => STANDARD.writeString(`{${V4}}`))).toEqual({
      reason: 'DIGIT',
      index: 0,
    });
    expect(refusalThrown(() => STANDARD.writeString(V4.replace('-', '+')))).toEqual({
      reason: 'SEPARATOR',
      index: 8,
    });
    expect(STANDARD.isWritableString(`${V4}0`)).toBe(false);
  });

  it('throw TypeError from a write of what is no value, and answer false from a check', () => {
    const notUuids: readonly unknown[] = [
      undefined,
      null,
      42,
      {},
      [V4],
      UPPER,
      `${V4}0`,
      V4.slice(1),
      V4.replace('-', '0'),
      ` ${V4.slice(1)}`,
      new String(V4),
    ];
    for (const value of notUuids) {
      expect(() => STANDARD.write(value as Uuid), String(value)).toThrow(TypeError);
      expect(STANDARD.isWritable(value as Uuid), String(value)).toBe(false);
    }
    for (const value of [undefined, null, 42, [V4], new String(V4), utf8(V4)]) {
      expect(() => STANDARD.writeString(value as string)).toThrow(TypeError);
      expect(STANDARD.isWritableString(value as string)).toBe(false);
    }
  });

  it('take halves of bigints from 0 to 2^64 - 1, and no other', () => {
    const notHalves: readonly unknown[] = [undefined, null, 0, 1, '0', {}, Object(0n)];
    for (const value of notHalves) {
      const half = value as bigint;
      expect(() => STANDARD.writeParts(half, 0n), String(value)).toThrow(TypeError);
      expect(() => STANDARD.writeParts(0n, half), String(value)).toThrow(TypeError);
      expect(STANDARD.isWritableParts(half, 0n)).toBe(false);
      expect(STANDARD.isWritableParts(0n, half)).toBe(false);
    }
    for (const half of [-1n, 2n ** 64n, -(2n ** 63n), 2n ** 100n]) {
      expect(() => STANDARD.writeParts(half, 0n), String(half)).toThrow(RangeError);
      expect(() => STANDARD.writeParts(0n, half), String(half)).toThrow(RangeError);
      expect(STANDARD.isWritableParts(half, 0n)).toBe(false);
      expect(STANDARD.isWritableParts(0n, half)).toBe(false);
    }
    // A bigint out of range is no UUID, and no refusal of the caller's is asked for it.
    const format = uuidFormat({ versions: [7], writeRefusal: NEVER_WRITE });
    expect(() => format.writeParts(-1n, 0n)).toThrow(RangeError);
  });
});

/** UUIDs of every variant digit and version digit, in either case, and the ends of the range. */
function samples(): readonly string[] {
  const out: string[] = [NIL_UUID, MAX_UUID];
  for (const variant of '0123456789abcdef') {
    for (const version of '0123456789abcdef') {
      out.push(withDigits(variant, version));
    }
  }
  return [...out, ...out.map((text) => text.toUpperCase())];
}

const RULE_FORMATS: readonly UuidFormat[] = [
  STANDARD,
  uuidFormat({ variants: ['IETF'] }),
  uuidFormat({ variants: ['NCS_COMPATIBLE', 'RESERVED_FUTURE'] }),
  uuidFormat({ variants: ['MICROSOFT_COMPATIBLE'] }),
  uuidFormat({ versions: [4] }),
  uuidFormat({ versions: [0, 15] }),
  uuidFormat({ variants: ['IETF', 'MICROSOFT_COMPATIBLE'], versions: [1, 6, 7] }),
];

describe('the write rule', () => {
  it('a value written reads back as the same, and a value refused is refused as its text is', () => {
    let written = 0;
    let refused = 0;
    for (const format of RULE_FORMATS) {
      for (const text of samples()) {
        const uuid = STANDARD.read(text);
        const halves = halvesOf(text);
        const read = refusalOf(format, text);
        const write = refusalThrown(() => format.write(uuid));
        const parts = refusalThrown(() => format.writeParts(...halves));
        const string = refusalThrown(() => format.writeString(text));
        expect([write, parts, string], text).toEqual([read, read, read]);
        expect(format.isWritable(uuid), text).toBe(read === undefined);
        expect(format.isWritableParts(...halves), text).toBe(read === undefined);
        expect(format.isWritableString(text), text).toBe(format.isValid(text));
        if (read === undefined) {
          written++;
          expect(format.read(format.write(uuid))).toBe(uuid);
          expect(format.readValue(format.writeParts(...halves), HALVES)).toEqual(halves);
          expect(format.readString(format.writeString(text))).toBe(text);
          expect(format.write(uuid)).toBe(text.toLowerCase());
        } else {
          refused++;
        }
      }
    }
    expect(written).toBeGreaterThan(500);
    expect(refused).toBeGreaterThan(500);
  });

  it('of the 16 octets, every value of each one in each place', () => {
    const octets = new Uint8Array(16);
    for (let at = 0; at < 16; at++) {
      for (let value = 0; value < 256; value++) {
        octets.fill(at % 2 === 0 ? 0x5a : 0xa5);
        octets[at] = value;
        const uuid = uuidFromBytes(octets);
        const digits = [...octets].map((octet) => octet.toString(16).padStart(2, '0')).join('');
        const halves = [BigInt(`0x${digits.slice(0, 16)}`), BigInt(`0x${digits.slice(16)}`)];
        expect(STANDARD.writeParts(halves[0] ?? 0n, halves[1] ?? 0n)).toBe(uuid);
        expect(STANDARD.readValue(uuid, HALVES)).toEqual(halves);
        expect(uuidToBytes(STANDARD.read(STANDARD.write(uuid)))).toEqual(octets);
      }
    }
  });
});

describe('a refusal of the caller', () => {
  it('of a read is handed the very text, its range, the format and why', () => {
    const format = uuidFormat({ versions: [7], readRefusal: HANDING_READ });
    const text = `zz${V4.replace('-', '+')}zz`;
    expect(handed(() => format.read(text, 2, 38))).toStrictEqual([
      'syntax',
      text,
      2,
      38,
      format,
      'SEPARATOR',
      10,
    ]);
    const octets = utf8(`${V4}0`);
    const syntax = handed(() => format.readString(octets));
    expect(syntax).toStrictEqual(['syntax', octets, 0, 37, format, 'LENGTH', 36]);
    expect(syntax[1]).toBe(octets);
    const ranged = `[${UPPER}]`;
    const constraint = handed(() => format.readValue(ranged, HALVES, 1, 37));
    expect(constraint).toStrictEqual(['constraint', ranged, 1, 37, format, 'VERSIONS', 'IETF', 4]);
    expect(constraint[1]).toBe(ranged);
    const view = utf8(`xx${V4}`).subarray(2);
    const ofView = handed(() => format.read(view));
    expect(ofView[1]).toBe(view);
    expect(ofView.slice(2)).toStrictEqual([0, 36, format, 'VERSIONS', 'IETF', 4]);
  });

  it('is handed the variant and the version bits found, of each variant and version', () => {
    const variants: Readonly<Record<string, UuidVariant>> = {
      '0': 'NCS_COMPATIBLE',
      '7': 'NCS_COMPATIBLE',
      '8': 'IETF',
      b: 'IETF',
      c: 'MICROSOFT_COMPATIBLE',
      d: 'MICROSOFT_COMPATIBLE',
      e: 'RESERVED_FUTURE',
      f: 'RESERVED_FUTURE',
    };
    const byVersion = uuidFormat({
      versions: [7],
      readRefusal: HANDING_READ,
      writeRefusal: HANDING_WRITE,
    });
    const byVariant = uuidFormat({
      variants: ['IETF'],
      readRefusal: HANDING_READ,
      writeRefusal: HANDING_WRITE,
    });
    let listed = 0;
    for (const [digit, variant] of Object.entries(variants)) {
      for (let version = 0; version < 16; version++) {
        const text = withDigits(digit, version.toString(16)).toUpperCase();
        const uuid = STANDARD.read(text);
        expect(uuidVariant(uuid)).toBe(variant);
        for (const format of [byVersion, byVariant]) {
          if (format.isValid(text)) {
            listed++;
            continue;
          }
          const constraint = format === byVersion ? 'VERSIONS' : 'VARIANTS';
          expect(handed(() => format.read(text))).toStrictEqual([
            'constraint',
            text,
            0,
            36,
            format,
            constraint,
            variant,
            version,
          ]);
          const written = ['constraint', uuid, format, constraint, variant, version];
          expect(handed(() => format.write(uuid))).toStrictEqual(written);
          expect(handed(() => format.writeParts(...halvesOf(text)))).toStrictEqual(written);
          const string = handed(() => format.writeString(text));
          expect(string).toStrictEqual(['constraint', text, format, constraint, variant, version]);
          expect(string[1]).toBe(text);
        }
      }
    }
    // Version 7 of the variant IETF, by each of its two digits, is admitted by both.
    expect(listed).toBe(2 * 16 + 2);
  });

  it('of a read is never called by a quiet read or a check', () => {
    const format = uuidFormat({ variants: ['IETF'], readRefusal: NEVER_READ });
    for (const text of ['x', NIL_UUID, `${V4}0`, utf8(MAX_UUID)]) {
      expect(format.tryRead(text)).toBeUndefined();
      expect(format.tryReadString(text)).toBeUndefined();
      expect(format.tryReadValue(text, HALVES)).toBeUndefined();
      expect(format.isValid(text)).toBe(false);
    }
  });

  it('of a write is never called by a check', () => {
    const format = uuidFormat({ variants: ['IETF'], writeRefusal: NEVER_WRITE });
    expect(format.isWritable(NIL_UUID)).toBe(false);
    expect(format.isWritableParts(0n, 0n)).toBe(false);
    expect(format.isWritableString('x')).toBe(false);
    expect(format.isWritableString(NIL_UUID)).toBe(false);
  });

  it('of a write of a text is handed the caller text, the reason and the index', () => {
    const format = uuidFormat({ writeRefusal: HANDING_WRITE });
    const text = `${UPPER.slice(0, 35)}g`;
    const args = handed(() => format.writeString(text));
    expect(args).toStrictEqual(['syntax', text, format, 'DIGIT', 35]);
    expect(args[1]).toBe(text);
  });

  it('answers the error thrown, which the format throws as it is', () => {
    const mine = new TypeError('mine');
    const format = uuidFormat({
      versions: [7],
      readRefusal: { ...UUID_READ_REFUSAL, syntax: () => mine },
      writeRefusal: { ...UUID_WRITE_REFUSAL, constraint: () => mine },
    });
    expect(thrownBy(() => format.read('x'))).toBe(mine);
    expect(thrownBy(() => format.write(STANDARD.read(V4)))).toBe(mine);
    expect(thrownBy(() => format.read(V4))).toBeInstanceOf(UuidConstraintError);
    expect(thrownBy(() => format.writeString('x'))).toBeInstanceOf(UuidSyntaxError);
    const notAnError = uuidFormat({
      readRefusal: { ...UUID_READ_REFUSAL, syntax: () => 'no' as never },
    });
    expect(thrownBy(() => notAnError.read('x'))).toBe('no');
  });

  it('of the library is frozen, and holds nothing of what it is handed', () => {
    expect(Object.isFrozen(UUID_READ_REFUSAL)).toBe(true);
    expect(Object.isFrozen(UUID_WRITE_REFUSAL)).toBe(true);
    const secret = 'Zq7Wv3Kx5Pm9';
    const errors = [
      UUID_READ_REFUSAL.syntax(secret, 0, 12, STANDARD, 'LENGTH', 12),
      UUID_READ_REFUSAL.syntax(utf8(secret), 0, 12, STANDARD, 'DIGIT', 0),
      UUID_READ_REFUSAL.constraint(V4, 0, 36, STANDARD, 'VERSIONS', 'IETF', 4),
      UUID_WRITE_REFUSAL.syntax(secret, STANDARD, 'DIGIT', 0),
      UUID_WRITE_REFUSAL.constraint(V4, STANDARD, 'VARIANTS', 'IETF', 4),
    ];
    for (const error of errors) {
      const said = `${error.message}${JSON.stringify(Object.entries(error))}`;
      expect(said).not.toContain('Zq7');
      expect(said).not.toContain('919108');
      expect(said).not.toContain('IETF');
      expect('cause' in error).toBe(false);
    }
    expect(errors.map((error) => error.message)).toEqual([
      'expected 36 characters, found 12',
      'expected a hexadecimal digit at index 0',
      'the UUID has no version the option versions admits',
      'expected a hexadecimal digit at index 0',
      'the UUID is of a variant the option variants does not admit',
    ]);
    // The length a message states is of the range the read was given.
    expect(UUID_READ_REFUSAL.syntax(`xx${secret}`, 2, 6, STANDARD, 'LENGTH', 6).message).toBe(
      'expected 36 characters, found 4',
    );
    expect(UUID_READ_REFUSAL.syntax(utf8(`xx${secret}`), 2, 6, STANDARD, 'LENGTH', 6).message).toBe(
      'expected 36 octets, found 4',
    );
  });

  it('of the caller may narrow its parameters, as a method may', () => {
    const narrow = {
      ...UUID_READ_REFUSAL,
      syntax: (text: string, _from: number, _to: number) => new SyntaxError(text.slice(0, 0)),
    };
    const format = uuidFormat({ readRefusal: narrow });
    expect(() => format.read('a')).toThrow(SyntaxError);
  });
});

/** An object whose `name` answers each of `values` in turn, the last again after them. */
function turning<T extends object>(base: T, name: string, values: readonly unknown[]): T {
  let asked = 0;
  return Object.defineProperty({ ...base }, name, {
    enumerable: true,
    get: () => values[Math.min(asked++, values.length - 1)],
  });
}

/** What a call answers, or the kind and message of what it throws. */
function answerOf(run: () => unknown): unknown {
  try {
    return run();
  } catch (error) {
    return error instanceof Error ? `${error.name}: ${error.message}` : error;
  }
}

describe('the options and the refusals are read once', () => {
  it('a factory reads each option once, and builds the format of the first value it read', () => {
    const turns: readonly (readonly [string, readonly unknown[]])[] = [
      ['variants', [['IETF'], ['NCS_COMPATIBLE']]],
      ['variants', [['IETF'], []]],
      ['variants', [[], ['IETF']]],
      ['variants', [['RFC'], ['IETF']]],
      ['versions', [[4], [7]]],
      ['versions', [[4], [99]]],
      ['versions', [[99], [4]]],
      ['versions', [[4], []]],
      ['form', ['COMPACT', 'BRACED']],
      ['form', ['BRACED', 'NONE']],
      ['form', ['NONE', 'COMPACT']],
    ];
    for (const [name, values] of turns) {
      const built = answerOf(() => uuidFormat(turning({}, name, values)));
      const first = answerOf(() => uuidFormat({ [name]: values[0] }));
      if (typeof first === 'string') {
        expect(built, `${name} ${JSON.stringify(values[0])}`).toBe(first);
        continue;
      }
      const [made, expected] = [built as UuidFormat, first as UuidFormat];
      expect(made.options, name).toStrictEqual(expected.options);
      for (const text of samples()) {
        expect(made.isValid(text), text).toBe(expected.isValid(text));
        expect(made.isWritable(STANDARD.read(text)), text).toBe(
          expected.isWritable(STANDARD.read(text)),
        );
      }
    }
    // Both options turning: variants with IETF and then without, versions set.
    const both = turning(turning({}, 'variants', [['IETF'], ['NCS_COMPATIBLE']]), 'versions', [
      [4],
      [99],
    ]);
    expect(uuidFormat(both).options).toStrictEqual({
      form: 'HYPHENATED',
      variants: ['IETF'],
      versions: [4],
    });
  });

  it('a list is read by index over one read of its length, and its iterator is not called', () => {
    let lengths = 0;
    const proxied = new Proxy([4, 7], {
      get(target, key, receiver) {
        if (key === 'length') lengths++;
        return Reflect.get(target, key, receiver) as unknown;
      },
    });
    expect(uuidFormat({ versions: proxied }).options.versions).toStrictEqual([4, 7]);
    expect(lengths).toBe(1);
    const iterated = Object.assign([4], {
      *[Symbol.iterator]() {
        yield 99;
      },
    });
    expect(uuidFormat({ versions: iterated }).options.versions).toStrictEqual([4]);
    class Variants extends Array<UuidVariant> {}
    expect(uuidFormat({ variants: Variants.of('IETF') }).options.variants).toStrictEqual(['IETF']);
    // An element read once: what is kept is what was judged.
    let reads = 0;
    const shifting: number[] = [4];
    Object.defineProperty(shifting, 1, {
      enumerable: true,
      get: () => (reads++ === 0 ? 7 : 99),
    });
    const format = uuidFormat({ versions: shifting });
    expect(reads).toBe(1);
    expect(format.options.versions).toStrictEqual([4, 7]);
    expect(format.isValid(V7)).toBe(true);
    // A hole is undefined, which is no version.
    // eslint-disable-next-line no-sparse-arrays
    const sparse = [4, , 7] as unknown as number[];
    expect(() => uuidFormat({ versions: sparse })).toThrow(TypeError);
    // What the caller's own code throws passes through.
    const failing = new Proxy([4], {
      get(target, key, receiver) {
        if (key === '0') throw new Error('the caller’s getter');
        return Reflect.get(target, key, receiver) as unknown;
      },
    });
    expect(() => uuidFormat({ versions: failing })).toThrow('the caller’s getter');
  });

  it('a factory reads a refusal and each of its methods once', () => {
    let asked = 0;
    const options = {
      get readRefusal() {
        asked++;
        return asked === 1 ? UUID_READ_REFUSAL : undefined;
      },
    } as unknown as UuidFormatOptions;
    expect(() => uuidFormat(options).read('a')).toThrow(UuidSyntaxError);
    expect(asked).toBe(1);
  });

  it('a refusal method reassigned after the format is made changes nothing', () => {
    const mine = { ...UUID_READ_REFUSAL, syntax: () => new SyntaxError('first') };
    const format = uuidFormat({ readRefusal: mine });
    mine.syntax = () => new SyntaxError('second');
    expect(() => format.read('a')).toThrow('first');
    const write = { ...UUID_WRITE_REFUSAL, constraint: () => new RangeError('first') };
    const writer = uuidFormat({ versions: [7], writeRefusal: write });
    write.constraint = () => new RangeError('second');
    expect(() => writer.writeParts(0n, 0n)).toThrow('first');
  });

  it('a refusal whose method is a getter answering two functions keeps the first', () => {
    const readRefusal = turning({ ...UUID_READ_REFUSAL }, 'syntax', [
      () => new SyntaxError('first'),
      () => new SyntaxError('second'),
    ]);
    const format = uuidFormat({ readRefusal });
    expect(() => format.read('a')).toThrow('first');
    expect(() => format.read('b')).toThrow('first');
    const notAFunction = turning({ ...UUID_WRITE_REFUSAL }, 'constraint', [1, () => new Error()]);
    expect(() => uuidFormat({ writeRefusal: notAFunction })).toThrow(TypeError);
  });

  it("a refusal's method is called with the caller's object as this", () => {
    const seen: unknown[] = [];
    const readRefusal: UuidReadRefusal & { readonly mark: string } = {
      ...UUID_READ_REFUSAL,
      mark: 'mine',
      syntax(this: unknown) {
        seen.push(this);
        return new SyntaxError('mine');
      },
    };
    expect(() => uuidFormat({ readRefusal }).read('a')).toThrow('mine');
    expect(seen).toEqual([readRefusal]);
  });
});

describe('a check never throws for the value it is given', () => {
  it('answers false of an object, a proxy and a revoked proxy, and catches nothing', () => {
    const { proxy, revoke } = Proxy.revocable({}, {});
    revoke();
    const objects: readonly unknown[] = [proxy, new Proxy({}, {}), { toString: () => V4 }];
    for (const value of objects) {
      expect(STANDARD.isWritable(value as Uuid)).toBe(false);
      expect(STANDARD.isWritableParts(value as bigint, 0n)).toBe(false);
      expect(STANDARD.isWritableString(value as string)).toBe(false);
      expect(STANDARD.isValid(value as string)).toBe(false);
      expect(() => STANDARD.write(value as Uuid)).toThrow(TypeError);
    }
  });

  it('an absent range bound is undefined alone: null is a RangeError', () => {
    const none = null as unknown as number;
    for (const run of [
      () => STANDARD.read(V4, none),
      () => STANDARD.read(V4, 0, none),
      () => STANDARD.tryRead(V4, none),
      () => STANDARD.isValid(V4, none),
      () => STANDARD.readString(V4, 0, none),
      () => STANDARD.tryReadValue(V4, HALVES, none, none),
    ]) {
      expect(run).toThrow(RangeError);
    }
    expect(STANDARD.read(V4, undefined, undefined)).toBe(V4);
  });
});

describe('octets are read through the host', () => {
  it('a detached, an out-of-bounds and an empty view are none', () => {
    const detached = detachedView();
    expect(detached.length).toBe(0);
    const outOfBounds = outOfBoundsView();
    const format = uuidFormat({ readRefusal: HANDING_READ });
    for (const none of [detached, outOfBounds, new Uint8Array(0)]) {
      expect(refusalOf(STANDARD, none)).toEqual({ reason: 'LENGTH', index: 0 });
      expect(STANDARD.tryRead(none)).toBeUndefined();
      expect(STANDARD.isValid(none)).toBe(false);
      expect(STANDARD.isValid(none, 0, 0)).toBe(false);
      expect(() => STANDARD.read(none, 0, 1)).toThrow(RangeError);
      const args = handed(() => format.read(none));
      expect(args[1]).toBe(none);
      expect(args.slice(2)).toStrictEqual([0, 0, format, 'LENGTH', 0]);
    }
  });

  it('octets at an offset in their buffer are read from it, whole and as a range', () => {
    const buffer = utf8(`xx${UPPER}yy`).buffer;
    const view = new Uint8Array(buffer, 2, 36);
    expect(STANDARD.read(view)).toBe(V4);
    expect(STANDARD.readString(view)).toBe(UPPER);
    const wider = new Uint8Array(buffer, 1, 38);
    expect(STANDARD.read(wider, 1, 37)).toBe(V4);
    expect(refusalOf(STANDARD, wider)).toEqual({ reason: 'DIGIT', index: 0 });
  });

  it('octets of a subclass are read through the host, not its own getters, subarray or species', () => {
    const other = new ArrayBuffer(40);
    class Lying extends Uint8Array {
      static get [Symbol.species]() {
        return Array;
      }
      override get length() {
        return 1;
      }
      override get buffer(): ArrayBuffer {
        return other;
      }
      override get byteOffset() {
        return 2;
      }
      override subarray(): Uint8Array<ArrayBuffer> {
        return new Uint8Array(utf8(NIL_UUID));
      }
      override [Symbol.iterator](): ArrayIterator<number> {
        return utf8(NIL_UUID)[Symbol.iterator]();
      }
    }
    const lying = new Lying(utf8(`${UPPER}0`));
    expect(refusalOf(STANDARD, lying)).toEqual({ reason: 'LENGTH', index: 36 });
    expect(STANDARD.read(lying, 0, 36)).toBe(V4);
    expect(STANDARD.readString(lying, 0, 36)).toBe(UPPER);
    expect(STANDARD.readValue(lying, HALVES, 0, 36)).toEqual(halvesOf(V4));
    expect(STANDARD.isValid(lying, 0, 36)).toBe(true);
    const short = new Lying(utf8('0123'));
    expect(UUID_READ_REFUSAL.syntax(short, 0, 4, STANDARD, 'LENGTH', 4).message).toBe(
      'expected 36 octets, found 4',
    );
  });

  it('a Uint8Array is judged by the host brand: a forged view is no text, and no check throws', () => {
    const forged = (view: object): Uint8Array => {
      Object.setPrototypeOf(view, Uint8Array.prototype);
      return view as unknown as Uint8Array;
    };
    const octets = utf8(V4);
    // A Float64Array whose buffer's first 36 octets spell a UUID, and one whose elements do.
    const spelling = new Float64Array(36);
    new Uint8Array(spelling.buffer).set(octets);
    const buffer = new ArrayBuffer(36);
    new Uint8Array(buffer).set(octets);
    const notTexts = [
      forged(new DataView(buffer)),
      forged(spelling),
      forged(Float64Array.from(octets)),
      forged(new Uint16Array(36)),
      forged(new Uint8ClampedArray(octets)),
      new Uint8ClampedArray(octets) as unknown as Uint8Array,
      Object.create(Uint8Array.prototype) as Uint8Array,
    ];
    const format = uuidFormat({ readRefusal: NEVER_READ });
    for (const notText of notTexts) {
      for (const each of [STANDARD, format]) {
        expect(each.isValid(notText)).toBe(false);
        expect(each.isValid(notText, 0, 0)).toBe(false);
        expect(each.tryRead(notText)).toBeUndefined();
        expect(each.tryReadString(notText)).toBeUndefined();
        expect(each.tryReadValue(notText, HALVES)).toBeUndefined();
        expect(() => each.read(notText)).toThrow(
          new TypeError('text must be a string or a Uint8Array'),
        );
        expect(() => each.readString(notText)).toThrow(TypeError);
        expect(() => each.readValue(notText, HALVES)).toThrow(TypeError);
        expect(() => each.read(notText, 0, 36)).toThrow(TypeError);
      }
      expect(() => uuidFromBytes(notText)).toThrow(new TypeError('octets must be a Uint8Array'));
    }
    class Sub extends Uint8Array {}
    const realm = (source: string) => vm.runInNewContext(source) as Uint8Array;
    const bytes = `[${[...octets].join(', ')}]`;
    const texts = [
      Buffer.from(octets),
      new Sub(octets),
      Object.setPrototypeOf(new Uint8Array(octets), null) as Uint8Array,
      realm(`new Uint8Array(${bytes})`),
      realm(`new Uint8Array(new Uint8Array([0x7e, ...${bytes}, 0x7e]).buffer, 1, 36)`),
    ];
    for (const text of texts) {
      expect(STANDARD.read(text)).toBe(V4);
      expect(STANDARD.tryRead(text)).toBe(V4);
      expect(STANDARD.readString(text)).toBe(V4);
      expect(STANDARD.tryReadString(text)).toBe(V4);
      expect(STANDARD.readValue(text, HALVES)).toEqual(halvesOf(V4));
      expect(STANDARD.tryReadValue(text, HALVES)).toEqual(halvesOf(V4));
      expect(STANDARD.isValid(text)).toBe(true);
      expect(refusalOf(STANDARD, text, 0, 35)).toEqual({ reason: 'LENGTH', index: 35 });
    }
    // Another realm's view is the caller's own text, handed to its refusal, and refused as any.
    const foreign = realm(`new Uint8Array(new Uint8Array([0x7e, ...${bytes}]).buffer, 1, 36)`);
    const versions = uuidFormat({ versions: [7], readRefusal: HANDING_READ });
    const args = handed(() => versions.read(foreign));
    expect(args[1]).toBe(foreign);
    expect(args.slice(2)).toStrictEqual([0, 36, versions, 'VERSIONS', 'IETF', 4]);
    expect(refusalOf(STANDARD, foreign, 1, 36)).toEqual({ reason: 'DIGIT', index: 8 });
  });

  it('a view whose prototype is a proxy is read, and runs no trap of the caller', () => {
    let traps = 0;
    const counting = new Proxy(Uint8Array.prototype, {
      getPrototypeOf(target) {
        traps++;
        return Reflect.getPrototypeOf(target);
      },
      get(target, key, receiver) {
        traps++;
        return Reflect.get(target, key, receiver) as unknown;
      },
    });
    const view = Object.setPrototypeOf(new Uint8Array(utf8(V4)), counting) as Uint8Array;
    const sixteen = Object.setPrototypeOf(uuidToBytes(STANDARD.read(V4)), counting) as Uint8Array;
    expect([
      STANDARD.isValid(view),
      STANDARD.tryRead(view),
      STANDARD.read(view),
      STANDARD.readString(view, 0, 36),
      STANDARD.tryReadValue(view, HALVES),
      uuidFromBytes(sixteen),
    ]).toEqual([true, V4, V4, V4, halvesOf(V4), V4]);
    expect(traps).toBe(0);
  });

  it('an Array or a revoked proxy given as octets is no text', () => {
    const { proxy, revoke } = Proxy.revocable(utf8(V4), {});
    revoke();
    // A hole at index 3, which is no octet.
    const sparse: number[] = [...utf8(V4.slice(0, 3))];
    sparse[4] = 0x30;
    class Octets extends Array<number> {}
    const own = Object.assign([...utf8(V4)], {
      [Symbol.iterator]: () => utf8(V4)[Symbol.iterator](),
    });
    for (const notText of [proxy, sparse, Octets.from(utf8(V4)), own, [...utf8(V4)]]) {
      const given = notText as unknown as Uint8Array;
      expect(STANDARD.isValid(given)).toBe(false);
      expect(STANDARD.tryRead(given)).toBeUndefined();
      expect(() => STANDARD.read(given)).toThrow(TypeError);
    }
  });
});

/** A view of 36 octets over a buffer since detached, by a transfer. */
function detachedView(): Uint8Array {
  const view = utf8(V4);
  structuredClone(view.buffer, { transfer: [view.buffer as ArrayBuffer] });
  return view;
}

/** A view of 36 octets at offset 4 of a resizable buffer since shrunk to 2. */
function outOfBoundsView(): Uint8Array {
  const Resizable = ArrayBuffer as unknown as new (
    length: number,
    options: { readonly maxByteLength: number },
  ) => ArrayBuffer & { resize(length: number): void };
  const buffer = new Resizable(40, { maxByteLength: 40 });
  const view = new Uint8Array(buffer, 4, 36);
  view.set(utf8(V4));
  buffer.resize(2);
  return view;
}
