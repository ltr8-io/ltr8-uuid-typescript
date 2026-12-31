import { afterEach, describe, expect, it, vi } from 'vitest';
import * as library from '../src/index.js';

/**
 * What the library publishes, exactly: a name that is not listed here is no promise to a caller.
 */
describe('the surface of the library', () => {
  it('is the names listed here and no other', () => {
    expect(Object.keys(library).sort()).toEqual(
      [
        // The value.
        'MAX_UUID',
        'NIL_UUID',
        'compareUuids',
        'uuidFromBytes',
        'uuidToBytes',
        // The format: a UUID read from its text in one form and written back, under options.
        'BRACED_UUID_FORMAT',
        'COMPACT_UUID_FORMAT',
        'STANDARD_UUID_FORMAT',
        'UUID_READ_REFUSAL',
        'UUID_WRITE_REFUSAL',
        'uuidFormat',
        'uuidOptionViolations',
        // What the bits mean.
        'uuidEpochMilliseconds',
        'uuidTimestamp',
        'uuidTimestampField',
        'uuidVariant',
        'uuidVersion',
        // A refusal.
        'isUuidParserError',
        'UuidConstraintError',
        'UuidSyntaxError',
      ].sort(),
    );
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A host in which the clock, the random and the hash are each a fault to ask for. */
function withoutSources(): void {
  const refuse = (name: string) => (): never => {
    throw new Error(`the library asked for ${name}`);
  };
  const refusing = (name: string): object =>
    new Proxy(Object, {
      get: refuse(name),
      apply: refuse(name),
      construct: refuse(name),
    });
  for (const name of ['Date', 'Temporal', 'crypto', 'performance']) {
    vi.stubGlobal(name, refusing(name));
  }
  vi.spyOn(Math, 'random').mockImplementation(refuse('Math.random'));
}

describe('no UUID is made', () => {
  it('and no function reads a clock, draws at random or hashes', () => {
    const V1 = 'c232ab00-9414-11ec-b3c8-9f6bdeced846';
    const V7 = '017f22e2-79b0-7cc3-98c4-dc0c0c07398f';
    const format = library.uuidFormat({ variants: ['IETF'], versions: [1, 7] });
    const [most, least] = [0x017f22e279b07cc3n, 0x98c4dc0c0c07398fn];
    // Each by its name in the module, so that a function the library gains is asked here too.
    const asked: Readonly<Record<string, () => unknown>> = {
      compareUuids: () => library.compareUuids(library.NIL_UUID, library.MAX_UUID),
      uuidFromBytes: () => library.uuidFromBytes(new Uint8Array(16)),
      uuidToBytes: () => library.uuidToBytes(library.MAX_UUID),
      uuidOptionViolations: () => library.uuidOptionViolations({ versions: [99] }),
      uuidFormat: () => [
        library.uuidFormat({ versions: [1] }).options,
        format.read(V1),
        format.tryRead(V7),
        format.readValue(V7, (high, low) => [high, low]),
        format.tryReadValue(V7, (high, low) => [high, low]),
        format.readString(V7.toUpperCase()),
        format.tryReadString(V7),
        format.isValid(V7),
        format.write(uuid(V7)),
        format.writeParts(most, least),
        format.writeString(V7),
        format.isWritable(library.NIL_UUID),
        format.isWritableParts(most, least),
        format.isWritableString(V7),
        thrownBy(() => format.read(library.NIL_UUID)),
        thrownBy(() => format.write(library.NIL_UUID)),
      ],
      STANDARD_UUID_FORMAT: () => [
        library.STANDARD_UUID_FORMAT.read(V7),
        library.STANDARD_UUID_FORMAT.writeParts(most, least),
      ],
      COMPACT_UUID_FORMAT: () => [
        library.COMPACT_UUID_FORMAT.read(V7.replaceAll('-', '')),
        library.COMPACT_UUID_FORMAT.write(uuid(V7)),
        library.COMPACT_UUID_FORMAT.writeParts(most, least),
      ],
      BRACED_UUID_FORMAT: () => [
        library.BRACED_UUID_FORMAT.read(`{${V7}}`),
        library.BRACED_UUID_FORMAT.write(uuid(V7)),
        library.BRACED_UUID_FORMAT.writeParts(most, least),
      ],
      UUID_READ_REFUSAL: () =>
        library.UUID_READ_REFUSAL.syntax('x', 0, 1, format, 'LENGTH', 1).message,
      UUID_WRITE_REFUSAL: () =>
        library.UUID_WRITE_REFUSAL.constraint(V7, format, 'VERSIONS', 'IETF', 7).message,
      uuidEpochMilliseconds: () =>
        [V1, V7].map((text) => library.uuidEpochMilliseconds(uuid(text))),
      uuidTimestamp: () => [V1, V7].map((text) => library.uuidTimestamp(uuid(text))),
      uuidTimestampField: () => [V1, V7].map((text) => library.uuidTimestampField(uuid(text))),
      uuidVariant: () => library.uuidVariant(library.MAX_UUID),
      uuidVersion: () => library.uuidVersion(library.MAX_UUID),
      UuidConstraintError: () => new library.UuidConstraintError('VARIANTS'),
      UuidSyntaxError: () => new library.UuidSyntaxError('LENGTH', 0, ''),
      isUuidParserError: () =>
        library.isUuidParserError(new library.UuidConstraintError('VARIANTS')),
    };
    // A format and a refusal are objects of functions, and are asked too.
    const functions = Object.entries(library).filter(([, value]) => typeof value !== 'string');
    expect(Object.keys(asked).sort()).toEqual(functions.map(([name]) => name).sort());

    const before = Object.values(asked)
      .map((ask) => ask())
      .map(written);
    withoutSources();
    const after = Object.values(asked).map((ask) => ask());
    vi.unstubAllGlobals();
    expect(after.map(written)).toEqual(before);
  });
});

function uuid(text: string): library.Uuid {
  return library.STANDARD_UUID_FORMAT.read(text);
}

function thrownBy(run: () => unknown): unknown {
  try {
    return run();
  } catch (e) {
    return e;
  }
}

/** An answer as text, so that one is compared with another made apart from it. */
function written(answer: unknown): string {
  return answer instanceof Error
    ? answer.message
    : JSON.stringify(answer, (_, value: unknown) =>
        typeof value === 'bigint' ? value.toString() : value,
      );
}
