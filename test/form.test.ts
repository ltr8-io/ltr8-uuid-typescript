import { describe, expect, it } from 'vitest';
import {
  BRACED_UUID_FORMAT,
  COMPACT_UUID_FORMAT,
  STANDARD_UUID_FORMAT,
  UUID_READ_REFUSAL,
  UUID_WRITE_REFUSAL,
  UuidConstraintError,
  uuidFormat,
  uuidFromBytes,
  uuidOptionViolations,
  UuidSyntaxError,
  type Uuid,
  type UuidForm,
  type UuidFormat,
  type UuidFormatOptions,
  type UuidReadRefusal,
  type UuidWriteRefusal,
} from '../src/index.js';
import { halvesOf, refusalOf, refusalThrown, thrownBy, utf8 } from './support.js';

/**
 * The form a format reads and writes: what the suite cannot state of it. Its accessor; a form that
 * is none refused where the format is made; the format of no option and the form `HYPHENATED`
 * alike; the value the same, and its own text unchanged, whatever the form; the index of a ranged
 * read; and what a caller's refusals are handed under each form.
 */

const FORMS: readonly UuidForm[] = ['HYPHENATED', 'COMPACT', 'BRACED'];
const V4 = '919108f7-52d1-4320-9bac-f847db4148a8';
const V7 = '017f22e2-79b0-7cc3-98c4-dc0c0c07398f';

/** The text of a UUID's 36 characters in `form`, as the hub's README spells each. */
function spelling(form: UuidForm, text: string): string {
  switch (form) {
    case 'HYPHENATED':
      return text;
    case 'COMPACT':
      return text.replaceAll('-', '');
    case 'BRACED':
      return `{${text}}`;
  }
}

/** Where the place of a digit of the 36 characters is in a text of `form`. */
function placeOf(form: UuidForm, place: number): number {
  switch (form) {
    case 'HYPHENATED':
      return place;
    case 'COMPACT':
      return place - [8, 13, 18, 23].filter((hyphen) => hyphen < place).length;
    case 'BRACED':
      return place + 1;
  }
}

const LENGTHS: Readonly<Record<UuidForm, number>> = { HYPHENATED: 36, COMPACT: 32, BRACED: 38 };

/** A caller's error, which carries what its refusal was handed. */
class Handed extends Error {
  constructor(readonly args: readonly unknown[]) {
    super('refused');
  }
}

const HANDING_READ: UuidReadRefusal = {
  syntax: (...args) => new Handed(['syntax', ...args]),
  constraint: (...args) => new Handed(['constraint', ...args]),
};

const HANDING_WRITE: UuidWriteRefusal = {
  syntax: (...args) => new Handed(['syntax', ...args]),
  constraint: (...args) => new Handed(['constraint', ...args]),
};

function handed(run: () => unknown): readonly unknown[] {
  const thrown = thrownBy(run);
  if (!(thrown instanceof Handed)) throw new Error('no caller refusal was thrown');
  return thrown.args;
}

const formatOf = (form: UuidForm, options: UuidFormatOptions = {}): UuidFormat =>
  uuidFormat({ ...options, form });

describe('the form', () => {
  it('is answered by the options, HYPHENATED where it is not given', () => {
    expect(
      [
        STANDARD_UUID_FORMAT,
        uuidFormat(),
        uuidFormat({ versions: [4] }),
        ...FORMS.map((form) => formatOf(form)),
        COMPACT_UUID_FORMAT,
        BRACED_UUID_FORMAT,
      ].map((format) => format.options.form),
    ).toEqual([
      'HYPHENATED',
      'HYPHENATED',
      'HYPHENATED',
      'HYPHENATED',
      'COMPACT',
      'BRACED',
      'COMPACT',
      'BRACED',
    ]);
    expect(formatOf('BRACED', { variants: ['IETF'], versions: [7] }).options).toStrictEqual({
      form: 'BRACED',
      variants: ['IETF'],
      versions: [7],
    });
    for (const format of [COMPACT_UUID_FORMAT, BRACED_UUID_FORMAT]) {
      expect(Object.isFrozen(format)).toBe(true);
      expect(Object.isFrozen(format.options)).toBe(true);
    }
  });

  it('that is none is refused with a TypeError where the format is made, and by the judge', () => {
    const message = 'form must be HYPHENATED, COMPACT or BRACED';
    for (const form of ['URN', 'hyphenated', 'Compact', '', ' BRACED', 'toString', null, 1, {}]) {
      const options = { form } as unknown as UuidFormatOptions;
      expect(
        thrownBy(() => uuidFormat(options)),
        JSON.stringify(form),
      ).toEqual(new TypeError(message));
      expect(
        thrownBy(() => uuidOptionViolations(options)),
        JSON.stringify(form),
      ).toEqual(new TypeError(message));
    }
    for (const form of FORMS) {
      expect(uuidOptionViolations({ form })).toEqual([]);
    }
  });

  it('is judged before options no format can be made with, as a wrong type is', () => {
    const options = { form: 'URN', versions: [] } as unknown as UuidFormatOptions;
    expect(thrownBy(() => uuidFormat(options))).toBeInstanceOf(TypeError);
    expect(thrownBy(() => uuidFormat({ form: 'COMPACT', versions: [] }))).toEqual(
      new RangeError('versions is empty, so the format would admit nothing'),
    );
  });

  it('an option the format does not know is not read, as on every format', () => {
    const options = { form: 'COMPACT', shape: 'BRACED' } as unknown as UuidFormatOptions;
    expect(uuidFormat(options).options).toStrictEqual({ form: 'COMPACT' });
  });
});

describe('the format of no option', () => {
  it('reads, refuses and writes as the format of the form HYPHENATED', () => {
    const hyphenated = formatOf('HYPHENATED');
    const texts = [V4, V4.toUpperCase(), V7, ...FORMS.map((form) => spelling(form, V4))];
    for (const text of [...texts, ...texts.map((t) => t.slice(0, 20)), `${V4}0`, `x${V4}`]) {
      expect(
        refusalThrown(() => hyphenated.read(text)),
        text,
      ).toEqual(refusalThrown(() => STANDARD_UUID_FORMAT.read(text)));
      expect(hyphenated.tryReadString(text), text).toBe(STANDARD_UUID_FORMAT.tryReadString(text));
      expect(hyphenated.isWritableString(text), text).toBe(
        STANDARD_UUID_FORMAT.isWritableString(text),
      );
    }
    const uuid = STANDARD_UUID_FORMAT.read(V7);
    expect(hyphenated.write(uuid)).toBe(STANDARD_UUID_FORMAT.write(uuid));
    expect(hyphenated.writeParts(...halvesOf(V7))).toBe(V7);
  });
});

describe('the value', () => {
  it('is the same 36 characters in lower case, by ===, whatever the form it is read in', () => {
    const read = FORMS.map((form) => formatOf(form).read(spelling(form, V4).toUpperCase()));
    const [hyphenated, compact, braced] = read;
    expect(compact === hyphenated && braced === hyphenated).toBe(true);
    expect(hyphenated).toBe(V4);
    expect(new Set(read).size).toBe(1);
    const octets = Uint8Array.from(V4.replaceAll('-', '').match(/../g) ?? [], (h) =>
      parseInt(h, 16),
    );
    expect(uuidFromBytes(octets) === compact).toBe(true);
  });

  it('keeps its own text, which no form changes', () => {
    for (const form of FORMS) {
      const uuid: Uuid = formatOf(form).read(spelling(form, V7));
      expect([
        String(uuid),
        uuid.toUpperCase().toLowerCase(),
        uuid.length,
        JSON.stringify(uuid),
      ]).toEqual([V7, V7, 36, JSON.stringify(V7)]);
    }
  });

  it('is read from octets and from a string alike, and its halves are the same', () => {
    for (const form of FORMS) {
      const format = formatOf(form);
      const text = spelling(form, V7).toUpperCase();
      expect(format.read(utf8(text)), form).toBe(V7);
      expect(
        format.readValue(text, (most, least) => [most, least]),
        form,
      ).toEqual(halvesOf(V7));
      expect(format.readString(utf8(text)), form).toBe(text);
    }
  });
});

describe('each form', () => {
  it('reads its own text alone, in either case, and writes it in lower case', () => {
    for (const form of FORMS) {
      const format = formatOf(form);
      const uuid = format.read(spelling(form, V4).toUpperCase());
      expect(format.write(uuid), form).toBe(spelling(form, V4));
      expect(format.writeParts(...halvesOf(V4)), form).toBe(spelling(form, V4));
      expect(format.writeString(spelling(form, V4).toUpperCase()), form).toBe(
        spelling(form, V4).toUpperCase(),
      );
      for (const other of FORMS.filter((o) => o !== form)) {
        expect(format.isValid(spelling(other, V4)), `${form} of ${other}`).toBe(false);
      }
    }
  });

  it('refuses the text of each other form as the README states', () => {
    const refused = (form: UuidForm, other: UuidForm) =>
      refusalOf(formatOf(form), spelling(other, V4));
    expect([
      refused('HYPHENATED', 'COMPACT'),
      refused('HYPHENATED', 'BRACED'),
      refused('COMPACT', 'HYPHENATED'),
      refused('COMPACT', 'BRACED'),
      refused('BRACED', 'HYPHENATED'),
      refused('BRACED', 'COMPACT'),
    ]).toEqual([
      { reason: 'SEPARATOR', index: 8 },
      { reason: 'DIGIT', index: 0 },
      { reason: 'DIGIT', index: 8 },
      { reason: 'DIGIT', index: 0 },
      { reason: 'SEPARATOR', index: 0 },
      { reason: 'SEPARATOR', index: 0 },
    ]);
  });

  it('refuses a brace as the README states: a separator in its place, a digit elsewhere', () => {
    const braced = BRACED_UUID_FORMAT;
    expect([
      refusalOf(braced, `{${V4}`),
      refusalOf(braced, `{${V4})`),
      refusalOf(braced, `{${V4}0}`),
      refusalOf(braced, `{${V4.slice(0, -1)}}`),
      refusalOf(braced, `{${V4}}}`),
      refusalOf(braced, `{{${V4.slice(1)}}`),
      refusalOf(braced, `{${V4.slice(0, 8)}{${V4.slice(9)}}`),
      refusalOf(COMPACT_UUID_FORMAT, `{${V4.replaceAll('-', '').slice(1)}`),
    ]).toEqual([
      { reason: 'LENGTH', index: 37 },
      { reason: 'SEPARATOR', index: 37 },
      { reason: 'SEPARATOR', index: 37 },
      { reason: 'DIGIT', index: 36 },
      { reason: 'LENGTH', index: 38 },
      { reason: 'DIGIT', index: 1 },
      { reason: 'SEPARATOR', index: 9 },
      { reason: 'DIGIT', index: 0 },
    ]);
  });

  it('refuses for the length at the end of a shorter text and at its length of a longer', () => {
    for (const form of FORMS) {
      const format = formatOf(form);
      const text = spelling(form, V4);
      const length = LENGTHS[form];
      expect(text.length).toBe(length);
      expect(refusalOf(format, text.slice(0, length - 1)), form).toEqual({
        reason: 'LENGTH',
        index: length - 1,
      });
      expect(refusalOf(format, `${text}0`), form).toEqual({ reason: 'LENGTH', index: length });
      expect(refusalOf(format, ''), form).toEqual({ reason: 'LENGTH', index: 0 });
    }
  });

  it('judges the variants and the versions once the text is of the form', () => {
    for (const form of FORMS) {
      const format = formatOf(form, { versions: [7] });
      expect(refusalOf(format, spelling(form, V4)), form).toEqual({ constraint: 'VERSIONS' });
      expect(format.read(spelling(form, V7)), form).toBe(V7);
      const at = placeOf(form, 14);
      const text = spelling(form, V4);
      expect(refusalOf(format, `${text.slice(0, at)}z${text.slice(at + 1)}`), form).toEqual({
        reason: 'DIGIT',
        index: at,
      });
      const uuid = STANDARD_UUID_FORMAT.read(V4);
      expect(
        thrownBy(() => format.write(uuid)),
        form,
      ).toEqual(new UuidConstraintError('VERSIONS'));
      expect(format.isWritable(uuid), form).toBe(false);
      const ietf = formatOf(form, { variants: ['NCS_COMPATIBLE'] });
      expect(refusalOf(ietf, spelling(form, V4)), form).toEqual({ constraint: 'VARIANTS' });
    }
  });
});

describe('a ranged read', () => {
  it('names an index into the whole text, from its start, under each form', () => {
    for (const form of FORMS) {
      const format = formatOf(form);
      const text = spelling(form, V4);
      // The 17th digit, the first of the fourth group, made no digit.
      const at = placeOf(form, 19);
      const wrong = `${text.slice(0, at)}g${text.slice(at + 1)}`;
      const whole = `ab\u{1F600}${wrong}cd`;
      const from = 4;
      expect(refusalOf(format, whole, from, from + wrong.length), form).toEqual({
        reason: 'DIGIT',
        index: from + at,
      });
      // The character beyond U+FFFF is two units of a string and four octets of its UTF-8.
      expect(refusalOf(format, utf8(whole), 6, 6 + wrong.length), form).toEqual({
        reason: 'DIGIT',
        index: 6 + at,
      });
      expect(refusalOf(format, whole, from, from + wrong.length - 1), form).toEqual({
        reason: 'DIGIT',
        index: from + at,
      });
      expect(refusalOf(format, `ab\u{1F600}${text}cd`, from, from + text.length - 1), form).toEqual(
        { reason: 'LENGTH', index: from + text.length - 1 },
      );
      expect(format.read(`ab\u{1F600}${text}cd`, from, from + text.length), form).toBe(V4);
    }
  });

  it('places a separator fault of the braced text at its brace and its hyphen', () => {
    const whole = `xx{${V4.slice(0, 8)}_${V4.slice(9)}]yy`;
    expect(refusalOf(BRACED_UUID_FORMAT, whole, 2, 40)).toEqual({ reason: 'SEPARATOR', index: 11 });
    expect(refusalOf(BRACED_UUID_FORMAT, `xx[${V4}}yy`, 2, 40)).toEqual({
      reason: 'SEPARATOR',
      index: 2,
    });
    expect(refusalOf(BRACED_UUID_FORMAT, `xx{${V4}]yy`, 2, 40)).toEqual({
      reason: 'SEPARATOR',
      index: 39,
    });
  });
});

describe("a caller's refusal, under each form", () => {
  it('of a read is handed the very text, its range, the format, the reason and the index', () => {
    for (const form of FORMS) {
      const format = formatOf(form, { readRefusal: HANDING_READ });
      const text = spelling(form, V4);
      const at = placeOf(form, 0);
      const whole = `--${text.slice(0, at)}Z${text.slice(at + 1)}--`;
      const args = handed(() => format.read(whole, 2, 2 + text.length));
      expect(args, form).toEqual(['syntax', whole, 2, 2 + text.length, format, 'DIGIT', 2 + at]);
      expect(args[4], form).toBe(format);
      expect((args[4] as UuidFormat).options.form, form).toBe(form);
      const octets = utf8(whole);
      const ofOctets = handed(() => format.readValue(octets, () => 0, 2, 2 + text.length));
      expect(ofOctets[1], form).toBe(octets);
    }
  });

  it('of a read refused for a constraint is handed the variant and the version found', () => {
    for (const form of FORMS) {
      const format = formatOf(form, { versions: [7], readRefusal: HANDING_READ });
      const text = spelling(form, V4).toUpperCase();
      expect(
        handed(() => format.read(text)),
        form,
      ).toEqual(['constraint', text, 0, text.length, format, 'VERSIONS', 'IETF', 4]);
      const ncs = formatOf(form, { variants: ['IETF'], readRefusal: HANDING_READ });
      const nil = spelling(form, '00000000-0000-0000-0000-000000000000');
      expect(handed(() => ncs.read(nil)).slice(5), form).toEqual(['VARIANTS', 'NCS_COMPATIBLE', 0]);
    }
  });

  it('of a write of a value is handed the text of the form, in lower case, and why', () => {
    for (const form of FORMS) {
      const format = formatOf(form, { versions: [7], writeRefusal: HANDING_WRITE });
      const uuid = STANDARD_UUID_FORMAT.read(V4);
      const expected = ['constraint', spelling(form, V4), format, 'VERSIONS', 'IETF', 4];
      expect(
        handed(() => format.write(uuid)),
        form,
      ).toEqual(expected);
      expect(
        handed(() => format.writeParts(...halvesOf(V4))),
        form,
      ).toEqual(expected);
      const upper = spelling(form, V4).toUpperCase();
      expect(
        handed(() => format.writeString(upper)),
        form,
      ).toEqual(['constraint', upper, format, 'VERSIONS', 'IETF', 4]);
    }
  });

  it('of a write of a text is handed the caller text, the format, the reason and the index', () => {
    for (const form of FORMS) {
      const format = formatOf(form, { writeRefusal: HANDING_WRITE });
      const text = `${spelling(form, V4)}0`;
      expect(
        handed(() => format.writeString(text)),
        form,
      ).toEqual(['syntax', text, format, 'LENGTH', LENGTHS[form]]);
    }
  });
});

describe('the library refusal, under each form', () => {
  it('words the length and the separator of the form, and holds nothing of the text', () => {
    const said = (run: () => unknown): readonly unknown[] => {
      const error = thrownBy(run);
      if (!(error instanceof UuidSyntaxError)) throw new Error('no syntax refusal');
      return [Object.keys(error).sort(), error.reason, error.index, error.message];
    };
    const keys = ['index', 'name', 'reason'];
    expect([
      said(() => COMPACT_UUID_FORMAT.read(V4.replaceAll('-', '').slice(0, 30))),
      said(() => COMPACT_UUID_FORMAT.read(utf8(`${V4.replaceAll('-', '')}00`))),
      said(() => BRACED_UUID_FORMAT.read(`{${V4}`)),
      said(() => BRACED_UUID_FORMAT.writeString(V4)),
      said(() => BRACED_UUID_FORMAT.read(`{${V4})`)),
      said(() => STANDARD_UUID_FORMAT.read(V4.slice(0, 35))),
    ]).toEqual([
      [keys, 'LENGTH', 30, 'expected 32 characters, found 30'],
      [keys, 'LENGTH', 32, 'expected 32 octets, found 34'],
      [keys, 'LENGTH', 37, 'expected 38 characters, found 37'],
      [keys, 'SEPARATOR', 0, 'expected a brace or a hyphen at index 0'],
      [keys, 'SEPARATOR', 37, 'expected a brace or a hyphen at index 37'],
      [keys, 'LENGTH', 35, 'expected 36 characters, found 35'],
    ]);
    // The library's own refusals read the form from the format they are handed.
    expect(UUID_READ_REFUSAL.syntax('x', 0, 1, BRACED_UUID_FORMAT, 'LENGTH', 1).message).toBe(
      'expected 38 characters, found 1',
    );
    expect(UUID_WRITE_REFUSAL.syntax('x', COMPACT_UUID_FORMAT, 'LENGTH', 1).message).toBe(
      'expected 32 characters, found 1',
    );
    expect(new UuidSyntaxError('LENGTH', 1, 'x').message).toBe('expected 36 characters, found 1');
  });

  it('of the library, handed what is no format, words the error as the hyphenated form, as on main', () => {
    const notFormats: readonly unknown[] = [
      undefined,
      null,
      {},
      'COMPACT',
      { options: null },
      { options: { form: 'URN' } },
    ];
    for (const handed of notFormats) {
      const format = handed as UuidFormat;
      const name = JSON.stringify(handed);
      expect(UUID_READ_REFUSAL.syntax('x', 0, 1, format, 'LENGTH', 1).message, name).toBe(
        'expected 36 characters, found 1',
      );
      expect(UUID_WRITE_REFUSAL.syntax('x', format, 'SEPARATOR', 0).message, name).toBe(
        'expected a hyphen at index 0',
      );
      expect(UUID_READ_REFUSAL.constraint('x', 0, 1, format, 'VERSIONS', 'IETF', 4), name).toEqual(
        new UuidConstraintError('VERSIONS'),
      );
      expect(UUID_WRITE_REFUSAL.constraint('x', format, 'VARIANTS', 'IETF', 4), name).toEqual(
        new UuidConstraintError('VARIANTS'),
      );
    }
    const words = FORMS.map((form) => [
      UUID_READ_REFUSAL.syntax('x', 0, 1, formatOf(form), 'LENGTH', 1).message,
      UUID_WRITE_REFUSAL.syntax('x', formatOf(form), 'SEPARATOR', 0).message,
    ]);
    expect(words).toEqual([
      ['expected 36 characters, found 1', 'expected a hyphen at index 0'],
      ['expected 32 characters, found 1', 'expected a hyphen at index 0'],
      ['expected 38 characters, found 1', 'expected a brace or a hyphen at index 0'],
    ]);
  });
});
