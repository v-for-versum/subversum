import { describe, expect, it } from 'vitest';
import { randomSeed, seedToStr, strToSeed } from './seed';

describe('seed codec', () => {
  it('encodes the u32 boundaries in base36', () => {
    expect(seedToStr(0)).toBe('0');
    expect(seedToStr(4294967295)).toBe('1z141z3');
    expect(strToSeed('1z141z3')).toBe(4294967295);
  });

  it.each(['1z141z4', '', '12345678', 'a-b', 'ABC'])('rejects seed %j', (value) => {
    expect(strToSeed(value)).toBeNull();
  });

  it.each([0, 1, 35, 36, 16777217, 4294967295])('round-trips seed %i', (seed) => {
    expect(strToSeed(seedToStr(seed))).toBe(seed);
  });

  it('generates an unsigned 32-bit seed', () => {
    const seed = randomSeed();
    expect(Number.isInteger(seed)).toBe(true);
    expect(seed).toBeGreaterThanOrEqual(0);
    expect(seed).toBeLessThan(2 ** 32);
  });
});
