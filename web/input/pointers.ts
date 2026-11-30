import type { Gesture } from '../audio/protocol';
import type { Controls, Finger } from '../gfx/skin';
import { DiveDetector, stripTop, StripGesture } from './fan';
import type { GestureTracker } from './gesture';
import type { LockResult } from './lock';
import { Pinch } from './pinch';
import { EdgeSwipe } from './swipe';
import { isTap } from './tap';

export interface PEvent { id: number; x: number; y: number; t: number }
export interface Viewport { w: number; h: number; safeBottom: number }

export interface PointerSink {
  gesture(g: Gesture): void;
  ptap(): void;
  swipeDrag(px: number | null, dim: number): void;
  swipeCommit(dir: 1 | -1): void;
  lockAttempt(dir: 1 | -1): LockResult;
  fanOpen(): void;
  fanHover(x: number, y: number): void;
  fanLeft(x: number, y: number): boolean;
  fanRelease(act: boolean): void;
}

interface Primary {
  start: PEvent;
  point: PEvent;
  downAt: number;
  dive: DiveDetector;
  swipeWidth: number | null;
  swiped: boolean;
  tapEligible: boolean;
}

interface FanPointer {
  id: number;
  /** A dive uses the primary finger and opens already armed. */
  strip: StripGesture | null;
}

const dist = (a: PEvent, b: PEvent): number => Math.hypot(a.x - b.x, a.y - b.y);
const axis = (value: number, size: number): number => size > 0 ? Math.max(0, Math.min(1, value / size)) : 0;
const finger = (point: PEvent | null, vp: Viewport): Finger | null =>
  point && { x: axis(point.x, vp.w), y: axis(point.y, vp.h) };

export class PointerRouter {
  readonly state = { hold: false, locked: false };
  private primary: Primary | null = null;
  private second: PEvent | null = null;
  private fan: FanPointer | null = null;
  private dragging = false;
  private readonly pinch = new Pinch();
  private readonly swipe = new EdgeSwipe();

  constructor(
    private readonly sink: PointerSink,
    private readonly tracker: GestureTracker,
    private readonly now: () => number,
  ) {}

  down(e: PEvent, vp: Viewport): void {
    const primary = this.primary;
    if (e.id === primary?.start.id || e.id === this.fan?.id || this.second) return;
    if (!this.fan && e.y >= stripTop(vp.h, vp.safeBottom)) {
      this.fan = { id: e.id, strip: new StripGesture(e.x, e.y) };
      if (primary) primary.tapEligible = false;
      return;
    }
    if (!primary) {
      const dive = new DiveDetector();
      dive.push(e.t, e.y);
      this.primary = {
        start: e, point: e, downAt: this.now(), dive, swipeWidth: vp.w,
        swiped: false, tapEligible: !this.fan,
      };
      this.swipe.down(e.x, e.y, e.t, vp.w);
      this.tracker.down(e.x, e.y, vp.w, vp.h);
    } else if (!primary.swiped && !this.fan) {
      primary.tapEligible = false;
      this.second = e;
      this.pinch.start(dist(primary.point, e));
      this.sink.ptap();
    }
  }

  move(e: PEvent, vp: Viewport): void {
    const fan = this.fan;
    const primary = this.primary;
    if (fan?.id === e.id) {
      if (fan.strip) {
        const wasOpen = fan.strip.open;
        fan.strip.move(e.x, e.y);
        if (!wasOpen && fan.strip.open) this.sink.fanOpen();
        if (fan.strip.armed) this.sink.fanHover(e.x, e.y);
        return;
      }
      if (!this.sink.fanLeft(e.x, e.y)) {
        this.sink.fanHover(e.x, e.y);
        return;
      }
      this.endFan(false);
      if (primary) primary.dive = new DiveDetector();
    }
    if (!primary) return;
    if (e.id === this.second?.id) {
      this.second = e;
      this.tracker.setPinch(this.pinch.move(dist(primary.point, e)));
      return;
    }
    if (primary.start.id !== e.id || primary.swiped) return;

    primary.dive.push(e.t, e.y);
    if (!this.fan && primary.dive.dived(e.y, stripTop(vp.h, vp.safeBottom))) {
      primary.tapEligible = false;
      this.fan = { id: e.id, strip: null };
      this.drag(null, 1);
      this.sink.fanOpen();
      this.sink.fanHover(e.x, e.y);
      return;
    }

    primary.point = e;
    this.tracker.move(e.x, e.y, vp.w, vp.h);
    if (primary.swipeWidth !== vp.w) {
      primary.swipeWidth = null;
      this.drag(null, 1);
      return;
    }
    const swipe = this.swipe.move(e.x, e.y, e.t, this.state);
    this.drag(swipe.drag, swipe.dim);
    let commit = swipe.commit;
    if (swipe.attempt !== null) {
      primary.tapEligible = false;
      if (this.sink.lockAttempt(swipe.attempt) === 'unlocked') {
        this.swipe.markSwiped();
        commit = swipe.attempt;
      }
    }
    if (commit !== null) {
      primary.swiped = true;
      this.dragging = false;
      this.sink.swipeCommit(commit);
    }
  }

  up(e: PEvent, vp: Viewport, cancelled: boolean): void {
    if (this.fan?.id === e.id) {
      const act = !cancelled && (this.fan.strip?.armed ?? true);
      if (act) this.sink.fanHover(e.x, e.y);
      this.endFan(act);
    }
    if (this.second?.id === e.id) this.second = null;
    const primary = this.primary;
    if (primary?.start.id !== e.id) return;
    if (!primary.swiped && primary.tapEligible && isTap({
      cancelled,
      heldS: (this.now() - primary.downAt) / 1000,
      movedPx: dist(primary.start, e),
      viewportPx: Math.max(vp.w, vp.h),
    })) this.sink.ptap();
    this.endPrimary();
  }

  releaseAll(): void {
    this.endFan(false);
    this.endPrimary();
  }

  controls(vp: Viewport): Controls {
    return {
      ...this.tracker.gesture,
      down: this.primary !== null,
      fp: finger(this.primary?.point ?? null, vp),
      fp2: finger(this.second, vp),
    };
  }

  resize(vp: Viewport): void {
    const primary = this.primary;
    if (!primary) return;
    if (primary.swipeWidth !== vp.w) {
      primary.swipeWidth = null;
      this.drag(null, 1);
    }
    this.tracker.move(primary.point.x, primary.point.y, vp.w, vp.h);
  }

  private drag(px: number | null, dim: number): void {
    if (px !== null || this.dragging) this.sink.swipeDrag(px, dim);
    this.dragging = px !== null;
  }

  private endPrimary(): void {
    this.primary = null;
    this.second = null;
    this.drag(null, 1);
    this.tracker.up();
  }

  private endFan(act: boolean): void {
    const fan = this.fan;
    this.fan = null;
    if (fan && (fan.strip?.open ?? true)) this.sink.fanRelease(act);
  }
}
