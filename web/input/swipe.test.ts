import { describe, expect, it } from 'vitest';
import { EdgeSwipe } from './swipe';

const active = { hold: false, locked: false };
const idle = { drag: null, dim: 1, commit: null, attempt: null, swiped: false };

describe('edge swipe', () => {
  it('drags past 12 px and commits once past 56 px', () => {
    const swipe = new EdgeSwipe();
    swipe.down(20, 400, 0, 390);
    expect(swipe.move(30, 400, 50, active)).toEqual(idle);
    expect(swipe.move(32, 400, 60, active)).toEqual(idle);

    const out = swipe.move(50, 402, 100, active);
    expect(out.drag).toBeCloseTo((30 - 12) * 0.45);
    expect(out.dim).toBeCloseTo(1 - 18 / 160);
    expect(out.commit).toBeNull();
    expect(swipe.move(76, 405, 140, active).commit).toBeNull();
    expect(swipe.move(80, 405, 150, active)).toMatchObject({ commit: -1, swiped: true });
    expect(swipe.move(120, 405, 200, active)).toEqual({ ...idle, swiped: true });
  });

  it.each([
    [200, 100, 400, 100], // centre start
    [44, 124, 400, 100],  // edge boundary
    [20, 100, 400, 500],  // no longer early
    [20, 100, 340, 100],  // too steep
  ])('ignores a move from x=%i to (%i, %i) at %i ms', (startX, x, y, time) => {
    const swipe = new EdgeSwipe();
    swipe.down(startX, 400, 0, 390);
    expect(swipe.move(x, y, time, active)).toEqual(idle);
  });

  it('uses the current viewport width on every down', () => {
    const swipe = new EdgeSwipe();
    swipe.down(380, 400, 0, 390);
    expect(swipe.move(300, 400, 100, active).commit).toBe(1);

    swipe.down(380, 400, 200, 844);
    expect(swipe.move(300, 400, 300, active)).toEqual(idle);
    swipe.down(820, 400, 400, 844);
    expect(swipe.move(740, 400, 500, active).commit).toBe(1);
  });

  it('ignores swipes during hold', () => {
    const swipe = new EdgeSwipe();
    swipe.down(20, 400, 0, 390);
    expect(swipe.move(100, 400, 100, { ...active, hold: true })).toEqual(idle);
  });

  it('reports one locked attempt per touch and can be marked swiped after unlock', () => {
    const swipe = new EdgeSwipe();
    const locked = { ...active, locked: true };
    swipe.down(20, 400, 0, 390);
    expect(swipe.move(100, 400, 100, locked)).toEqual({ ...idle, attempt: -1 });
    expect(swipe.move(110, 400, 120, locked)).toEqual(idle);

    swipe.down(20, 400, 200, 390);
    expect(swipe.move(100, 400, 300, locked).attempt).toBe(-1);
    swipe.markSwiped();
    expect(swipe.move(110, 400, 320, active)).toEqual({ ...idle, swiped: true });
  });
});
