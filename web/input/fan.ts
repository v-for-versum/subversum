export const STRIP_PX = 96, OPEN_PX = 16, ARM_PX = 36, DIVE_DY = 70, DIVE_V = 0.7, DIVE_WINDOW_MS = 140;

export const stripTop = (viewportH: number, safeBottom: number): number => viewportH - (STRIP_PX + safeBottom);

export class StripGesture {
  open = false;
  armed = false;

  constructor(private readonly x0: number, private readonly y0: number) {}

  move(x: number, y: number): void {
    const distance = Math.hypot(x - this.x0, y - this.y0);
    if (!this.open && distance > OPEN_PX && y <= this.y0 + 4) this.open = true;
    if (this.open && distance >= ARM_PX) this.armed = true;
  }
}

export class DiveDetector {
  private readonly samples: { t: number; y: number }[] = [];

  push(t: number, y: number): void {
    this.samples.push({ t, y });
    while (this.samples.length > 2 && t - this.samples[0].t > DIVE_WINDOW_MS) {
      this.samples.shift();
    }
  }

  dived(y: number, top: number): boolean {
    if (y < top || this.samples.length < 2) return false;

    const oldest = this.samples[0];
    const latest = this.samples[this.samples.length - 1];
    const dy = y - oldest.y;
    const dt = Math.max(1, latest.t - oldest.t);
    return dy > DIVE_DY && dy / dt > DIVE_V;
  }
}
