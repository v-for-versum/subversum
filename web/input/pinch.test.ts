import { describe, expect, it } from 'vitest';
import { Pinch } from './pinch';

describe('Pinch', () => {
  it('ignores small movements and clamps the logarithmic change', () => {
    const pinch = new Pinch();
    pinch.start(100);

    expect(pinch.move(100)).toBe(0);
    expect(pinch.move(105)).toBe(0);
    expect(pinch.move(200)).toBeCloseTo(1);
    expect(pinch.move(400)).toBe(1);
    expect(pinch.move(50)).toBeCloseTo(-1);
  });

  it('continues from the previous value on each new pinch', () => {
    const pinch = new Pinch();
    pinch.start(100);
    pinch.move(100 * Math.SQRT2);
    expect(pinch.d).toBeCloseTo(0.5);

    pinch.start(100);
    expect(pinch.move(100 * Math.SQRT2)).toBeCloseTo(1);

    pinch.start(100);
    expect(pinch.move(100 / Math.SQRT2)).toBeCloseTo(0.5);

    pinch.start(10);
    expect(pinch.move(1)).toBe(-1);
    pinch.start(40);
    expect(pinch.move(90)).toBeCloseTo(-1);
  });

  it('floors the start and move distances at 90px and 24px', () => {
    const pinch = new Pinch();
    pinch.start(100);
    pinch.move(200);

    pinch.start(40);
    expect(pinch.move(90)).toBe(1);
    expect(pinch.move(1)).toBeCloseTo(1 + Math.log2(24 / 90));
  });

  it.each([NaN, Infinity, -Infinity])('ignores non-finite distance %s', (distance) => {
    const pinch = new Pinch();
    pinch.start(100);
    pinch.move(100 * Math.SQRT2);

    expect(pinch.move(distance)).toBeCloseTo(0.5);
    pinch.start(distance);
    expect(pinch.d).toBeCloseTo(0.5);
    expect(pinch.move(100)).toBe(0);
  });
});
