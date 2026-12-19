import { describe, expect, it } from 'vitest';
import { createFormatter } from './formatter';

describe('list', () => {
  it('uses the comma of the language', () => {
    expect(createFormatter({ locale: 'en' }).list(['a', 'b'])).toBe('a, b');
    expect(createFormatter({ locale: 'ar-JO' }).list(['أ', 'ب'])).toBe('أ، ب');
  });
});
