export const LOCK_WINDOW_MS = 1000;
export type LockResult = 'pass' | 'refused' | 'unlocked';

export class LockGate {
  locked = false;
  private pending: { dir: 1 | -1; until: number } | undefined;

  set(v: boolean): void {
    this.locked = v;
    this.pending = undefined;
  }

  attempt(dir: 1 | -1, now: number): LockResult {
    if (!this.locked) return 'pass';
    if (this.pending?.dir === dir && now < this.pending.until) {
      this.set(false);
      return 'unlocked';
    }
    this.pending = { dir, until: now + LOCK_WINDOW_MS };
    return 'refused';
  }
}
