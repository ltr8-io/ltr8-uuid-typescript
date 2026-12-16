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
        // The value from its text, and a parser of some variants or versions.
        'isValidUuid',
        'parseUuid',
        'tryParseUuid',
        'uuidOptionViolations',
        'uuidParser',
        'uuidRefusal',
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
    const parser = library.uuidParser({ variants: ['IETF'], versions: [1, 7] });
    // Each by its name in the module, so that a function the library gains is asked here too.
    const asked: Readonly<Record<string, () => unknown>> = {
      compareUuids: () => library.compareUuids(library.NIL_UUID, library.MAX_UUID),
      uuidFromBytes: () => library.uuidFromBytes(new Uint8Array(16)),
      uuidToBytes: () => library.uuidToBytes(library.MAX_UUID),
      isValidUuid: () => library.isValidUuid(V7),
      parseUuid: () => library.parseUuid(V7),
      tryParseUuid: () => library.tryParseUuid(V7),
      uuidOptionViolations: () => library.uuidOptionViolations({ versions: [99] }),
      uuidParser: () => [
        library.uuidParser({ versions: [1] }),
        parser.parse(V1),
        parser.tryParse(V7),
        parser.isValid(V7),
        parser.refusal(library.NIL_UUID),
        parser.violation(library.NIL_UUID),
      ],
      uuidRefusal: () => library.uuidRefusal('x'),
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
    const functions = Object.entries(library).filter(([, value]) => typeof value === 'function');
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
  return library.parseUuid(text);
}

/** An answer as text, so that one is compared with another made apart from it. */
function written(answer: unknown): string {
  return answer instanceof Error
    ? answer.message
    : JSON.stringify(answer, (_, value: unknown) =>
        typeof value === 'bigint' ? value.toString() : value,
      );
}
