export class Pinch {
  d = 0;
  private d0 = 90;
  private base = 0;

  start(dist: number): void {
    if (!Number.isFinite(dist)) return;
    this.d0 = Math.max(90, dist);
    this.base = this.d;
  }

  move(dist: number): number {
    if (!Number.isFinite(dist)) return this.d;
    const raw = Math.log2(Math.max(24, dist) / this.d0);
    const delta = Math.abs(raw) < 0.08 ? 0 : raw;
    this.d = Math.max(-1, Math.min(1, this.base + delta));
    return this.d;
  }
}
