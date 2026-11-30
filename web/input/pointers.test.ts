import { describe, expect, it, vi } from 'vitest';
import type { Gesture } from '../audio/protocol';
import { GestureTracker } from './gesture';
import type { LockResult } from './lock';
import { PointerRouter, type PointerSink } from './pointers';

const vp = { w: 390, h: 844, safeBottom: 34 };

function setup() {
  let time = 0;
  const now = () => time;
  const sink = {
    gesture: vi.fn<(g: Gesture) => void>(),
    ptap: vi.fn(),
    swipeDrag: vi.fn(),
    swipeCommit: vi.fn(),
    lockAttempt: vi.fn<() => LockResult>().mockReturnValue('refused'),
    fanOpen: vi.fn(),
    fanHover: vi.fn(),
    fanLeft: vi.fn(() => false),
    fanRelease: vi.fn(),
  } satisfies PointerSink;
  const tracker = new GestureTracker(sink.gesture, now);
  const router = new PointerRouter(sink, tracker, now);

  function event(id: number, x: number, y: number, t: number) {
    time = t;
    return { id, x, y, t };
  }
  return {
    sink,
    router,
    down: (id: number, x: number, y: number, t = 0) => router.down(event(id, x, y, t), vp),
    move: (id: number, x: number, y: number, t: number) => router.move(event(id, x, y, t), vp),
    up: (id: number, x: number, y: number, t: number, cancelled = false) =>
      router.up(event(id, x, y, t), vp, cancelled),
    controls: () => router.controls(vp),
  };
}

describe('PointerRouter', () => {
  it('routes the first finger to XY and the second to a P-tap and pinch', () => {
    const { down, move, up, controls, sink } = setup();
    down(1, 195, 422);
    expect(sink.gesture).toHaveBeenLastCalledWith(expect.objectContaining({ x: 0.5, y: 0.5 }));
    down(2, 195, 522, 20);
    expect(sink.ptap).toHaveBeenCalledTimes(1);
    move(2, 195, 622, 50);
    expect(sink.gesture).toHaveBeenLastCalledWith(expect.objectContaining({ pinch: 1 }));
    expect(controls().fp2).toEqual({ x: 0.5, y: 622 / 844 });
    up(2, 195, 622, 80);
    expect(controls()).toMatchObject({ down: true, fp2: null, pinch: 1 });
    move(1, 220, 420, 90);
    expect(sink.gesture).toHaveBeenLastCalledWith(expect.objectContaining({ pinch: 1 }));
    up(1, 220, 420, 100);
    expect(sink.ptap).toHaveBeenCalledTimes(1);
    expect(sink.gesture).toHaveBeenLastCalledWith(expect.objectContaining({ z: 0, pinch: 1 }));
  });

  it('never promotes the second finger when the first lifts before it', () => {
    const { down, move, up, controls, sink } = setup();
    down(1, 195, 422);
    down(2, 195, 522, 20);
    up(1, 195, 422, 50);
    expect(controls()).toMatchObject({ down: false, fp: null, fp2: null, z: 0 });
    sink.gesture.mockClear();
    move(2, 195, 622, 60);
    expect(sink.gesture).not.toHaveBeenCalled();
    up(2, 195, 622, 80);
    expect(controls().fp2).toBeNull();
    down(3, 90, 180, 90);
    expect(controls().down).toBe(true);
    expect(sink.gesture).toHaveBeenLastCalledWith(expect.objectContaining({ x: 90 / 390 }));
  });

  it('cancels the first finger without a tap and clears Z', () => {
    const { down, move, up, controls, sink } = setup();
    down(1, 195, 422);
    move(1, 197, 422, 60);
    expect(controls().z).toBeGreaterThan(0);
    up(1, 197, 422, 90, true);
    expect(sink.ptap).not.toHaveBeenCalled();
    expect(controls()).toMatchObject({ down: false, fp: null, z: 0 });
    expect(sink.gesture).toHaveBeenLastCalledWith(expect.objectContaining({ z: 0 }));
  });

  it('releases both fingers on blur without clearing pinch', () => {
    const { down, move, controls, router, sink } = setup();
    down(1, 195, 422);
    down(2, 195, 522, 20);
    move(2, 195, 622, 50);
    router.releaseAll();
    expect(controls()).toMatchObject({ down: false, fp: null, fp2: null, z: 0, pinch: 1 });
    expect(sink.gesture).toHaveBeenLastCalledWith(expect.objectContaining({ z: 0, pinch: 1 }));
    expect(sink.ptap).toHaveBeenCalledTimes(1);
    down(3, 180, 400, 70);
    expect(controls()).toMatchObject({ down: true, pinch: 1 });
  });

  it('ignores a third finger even in the fan strip', () => {
    const { down, move, up, controls, sink } = setup();
    down(1, 195, 422);
    down(2, 195, 522, 20);
    const before = controls();
    down(3, 220, 800, 30);
    move(3, 220, 690, 80);
    up(3, 220, 690, 100);
    expect(sink.ptap).toHaveBeenCalledTimes(1);
    expect(sink.gesture).toHaveBeenCalledTimes(1);
    expect(sink.fanOpen).not.toHaveBeenCalled();
    expect(controls()).toEqual(before);
  });

  it('opens and arms the fan from its strip without moving the axes', () => {
    const { down, move, up, controls, sink } = setup();
    down(1, 195, 800);
    move(1, 195, 760, 100);
    expect(sink.fanOpen).toHaveBeenCalledTimes(1);
    expect(sink.fanHover).toHaveBeenCalledWith(195, 760);
    up(1, 195, 760, 120);
    expect(sink.fanRelease).toHaveBeenCalledWith(true);
    expect(sink.gesture).not.toHaveBeenCalled();
    expect(controls().down).toBe(false);
  });

  it('closes a cancelled fan without executing its action', () => {
    const { down, move, up, sink } = setup();
    down(1, 195, 800);
    move(1, 195, 760, 100);
    up(1, 195, 760, 120, true);
    expect(sink.fanRelease).toHaveBeenCalledWith(false);
  });

  it('opens the fan on the first dive move and gives the finger back to XY on exit', () => {
    const { down, move, up, controls, sink } = setup();
    down(1, 195, 600);
    move(1, 195, 720, 100);
    expect(sink.fanOpen).toHaveBeenCalledTimes(1);
    move(1, 200, 750, 110);
    expect(sink.fanHover).toHaveBeenLastCalledWith(200, 750);
    expect(sink.gesture).toHaveBeenCalledTimes(1);
    sink.fanLeft.mockReturnValue(true);
    move(1, 205, 640, 120);
    expect(sink.fanRelease).toHaveBeenCalledWith(false);
    expect(sink.gesture).toHaveBeenLastCalledWith(expect.objectContaining({ x: 205 / 390 }));
    up(1, 195, 600, 140);
    expect(sink.ptap).not.toHaveBeenCalled();
    expect(controls()).toMatchObject({ down: false, fp: null, z: 0 });
  });

  it('attempts to unlock once per touch and commits the repeated swipe', () => {
    const { router, down, move, up, sink } = setup();
    router.state.locked = true;
    down(1, 10, 420);
    move(1, 80, 420, 70);
    move(1, 100, 420, 80);
    expect(sink.lockAttempt).toHaveBeenCalledExactlyOnceWith(-1);
    expect(sink.swipeCommit).not.toHaveBeenCalled();
    up(1, 100, 420, 90);
    sink.lockAttempt.mockReturnValue('unlocked');
    down(2, 10, 420, 200);
    move(2, 80, 420, 260);
    expect(sink.swipeCommit).toHaveBeenCalledExactlyOnceWith(-1);
  });

  it('renormalizes the axes on resize and requires a fresh edge for the next swipe', () => {
    const { router, down, sink } = setup();
    down(1, 370, 180);
    const rotated = { w: 844, h: 390, safeBottom: 0 };
    router.resize(rotated);
    expect(router.controls(rotated)).toMatchObject({ x: 370 / 844, y: 1 - 180 / 390 });
    router.move({ id: 1, x: 305, y: 180, t: 70 }, rotated);
    expect(sink.swipeCommit).not.toHaveBeenCalled();
    router.up({ id: 1, x: 305, y: 180, t: 90 }, rotated, false);
    router.down({ id: 2, x: 820, y: 180, t: 100 }, rotated);
    router.move({ id: 2, x: 750, y: 180, t: 170 }, rotated);
    expect(sink.swipeCommit).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('taps on a short first press but ignores a second finger after a committed swipe', () => {
    const { down, move, up, controls, sink } = setup();
    down(1, 195, 422);
    up(1, 195, 422, 100);
    expect(sink.ptap).toHaveBeenCalledTimes(1);
    down(2, 10, 420, 200);
    move(2, 80, 420, 270);
    down(3, 180, 480, 300);
    expect(sink.swipeCommit).toHaveBeenCalledExactlyOnceWith(-1);
    expect(sink.ptap).toHaveBeenCalledTimes(1);
    expect(controls().fp2).toBeNull();
    up(2, 10, 420, 320);
    expect(sink.ptap).toHaveBeenCalledTimes(1);
  });
});
