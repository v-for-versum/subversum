export const EDGE_PX = 44, EARLY_MS = 500, DRAG_START_PX = 12, COMMIT_PX = 56;

export interface SwipeOut {
  drag: number | null;
  dim: number;
  commit: 1 | -1 | null;
  attempt: 1 | -1 | null;
  swiped: boolean;
}

export class EdgeSwipe {
  private x0 = 0;
  private y0 = 0;
  private t0 = 0;
  private edge = false;
  private attempted = false;
  private swiped = false;

  down(x: number, y: number, t: number, viewportW: number): void {
    this.x0 = x;
    this.y0 = y;
    this.t0 = t;
    this.edge = x < EDGE_PX || x > viewportW - EDGE_PX;
    this.attempted = false;
    this.swiped = false;
  }

  move(x: number, y: number, t: number, s: { hold: boolean; locked: boolean }): SwipeOut {
    const out: SwipeOut = { drag: null, dim: 1, commit: null, attempt: null, swiped: this.swiped };
    if (this.swiped || !this.edge || s.hold || t - this.t0 >= EARLY_MS) return out;

    const dx = x - this.x0;
    const absDx = Math.abs(dx);
    if (absDx <= 1.5 * Math.abs(y - this.y0)) return out;

    if (!s.locked && absDx > DRAG_START_PX) {
      const excess = dx - Math.sign(dx) * DRAG_START_PX;
      out.drag = excess * 0.45;
      out.dim = 1 - Math.min(0.5, Math.abs(excess) / 160);
    }

    if (absDx <= COMMIT_PX) return out;
    const direction = dx < 0 ? 1 : -1;
    if (!s.locked) {
      this.markSwiped();
      out.swiped = true;
      out.commit = direction;
    } else if (!this.attempted) {
      this.attempted = true;
      out.attempt = direction;
    }
    return out;
  }

  /** Called when the lock gate unlocks on a swipe attempt. */
  markSwiped(): void {
    this.swiped = true;
  }
}
