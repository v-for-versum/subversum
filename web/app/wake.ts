export class WakeLock {
  private wanted = false;
  private pending = false;
  private retryOnSettle = false;
  private sentinel?: WakeLockSentinel;

  constructor(
    private readonly nav: Pick<Navigator, 'wakeLock'> | null,
    private readonly doc: Pick<Document, 'hidden' | 'addEventListener'>,
  ) {
    if (nav?.wakeLock) {
      doc.addEventListener('visibilitychange', () => {
        if (doc.hidden || !this.wanted) return;
        if (this.pending) this.retryOnSettle = true;
        else void this.acquire();
      });
    }
  }

  want(v: boolean): void {
    this.wanted = v;
    if (v) {
      void this.acquire();
    } else if (this.sentinel) {
      const sentinel = this.sentinel;
      this.sentinel = undefined;
      void this.release(sentinel);
    }
  }

  private async acquire(): Promise<void> {
    const api = this.nav?.wakeLock;
    if (!api || !this.wanted || this.doc.hidden || this.pending) return;
    if (this.sentinel && !this.sentinel.released) return;

    this.pending = true;
    try {
      const sentinel = await api.request('screen');
      if (!this.wanted || this.doc.hidden) {
        void this.release(sentinel);
        return;
      }
      this.sentinel = sentinel;
      sentinel.addEventListener('release', () => {
        if (this.sentinel === sentinel) this.sentinel = undefined;
      }, { once: true });
    } catch {
      // The browser can deny a lock. A later visibility change can retry it.
    } finally {
      this.pending = false;
      if (this.retryOnSettle) {
        this.retryOnSettle = false;
        void this.acquire();
      }
    }
  }

  private async release(sentinel: WakeLockSentinel): Promise<void> {
    try {
      await sentinel.release();
    } catch {
      // Release is best effort when the browser is already withdrawing the lock.
    }
  }
}
