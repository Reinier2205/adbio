import { describe, it, expect } from 'vitest';
import fc from 'fast-check';

describe('test infrastructure smoke test', () => {
  it('vitest and fast-check are importable and functional', async () => {
    const result = await fc.assert(
      fc.property(fc.integer({ min: 0, max: 100 }), (n) => n >= 0 && n <= 100)
    );
    expect(result).toBe(undefined);
  });
});
