import { describe, expect, it } from 'vitest';
import { STANDARD_UUID_FORMAT, UuidSyntaxError } from '../src/index.js';

/**
 * A refusal's message can be logged whatever the text: it states the index, or the length found,
 * and nothing of the text, so that no text can break or forge a line of a log. The length counts
 * code points, a pair as one and a surrogate alone as one.
 */
function messageOf(text: string): string {
  try {
    STANDARD_UUID_FORMAT.read(text);
  } catch (e) {
    if (e instanceof UuidSyntaxError) {
      return e.message;
    }
    throw e;
  }
  return 'accepted';
}

describe('the message of a refusal', () => {
  const messages: readonly (readonly [string, string])[] = [
    ['f81d4fae7dec-11d0-a765-00a0c91e6bf6', 'expected a hyphen at index 8'],
    ['{f81d4fae-7dec-11d0-a765-00a0c91e6bf6}', 'expected a hexadecimal digit at index 0'],
    ['f81d4fae', 'expected 36 characters, found 8'],
    ['', 'expected 36 characters, found 0'],
    [
      `f81d4fae-7dec-11d0-a765-00a0c91e6bf6${'0'.repeat(1000)}`,
      'expected 36 characters, found 1036',
    ],
    ['x'.repeat(41), 'expected a hexadecimal digit at index 0'],
    ['f81d4fae\n[INFO] forged', 'expected a hyphen at index 8'],
    ['f81d4fae-7dec-11d0-a765-00a0c91e6bf ', 'expected a hexadecimal digit at index 35'],
    ['‮f81d4fae', 'expected a hexadecimal digit at index 0'],
    ['"\\', 'expected a hexadecimal digit at index 0'],
    ['\u{1D7CF}', 'expected a hexadecimal digit at index 0'],
    ['\u{e0001}', 'expected a hexadecimal digit at index 0'],
    ['\ud835', 'expected a hexadecimal digit at index 0'],
    ['f81d4fae-7dec-11d0-a765-00a0c91e6bf6\u{1D7CF}', 'expected 36 characters, found 37'],
    ['f81d4fae-7dec-11d0-a765-00a0c91e6bf6\ud835', 'expected 36 characters, found 37'],
  ];

  it.each(messages)('for %j states the fault and nothing of the text', (text, message) => {
    expect(messageOf(text)).toBe(message);
  });
});
