import type { AudioHost } from '../audio/host';

export interface StartDeps {
  makeContext(): AudioContext;
  createHost(ctx: AudioContext, seed: number): Promise<AudioHost>;
  onError(msg: string): void;
}

/** First telemetry must arrive within this time, otherwise the start is retried on the next touch. */
export const START_TIMEOUT_MS = 10_000;

const errorMessage = (error: unknown): string => error instanceof Error ? error.message : String(error);

export class Starter {
  private context: AudioContext | null = null;
  private currentHost: AudioHost | null = null;
  private starting = false;

  constructor(private readonly deps: StartDeps, private readonly seed: number) {}

  get host(): AudioHost | null {
    return this.currentHost;
  }

  kick(): void {
    if (!this.starting && !this.currentHost) {
      this.starting = true;
      void this.start();
      return;
    }
    // On iOS, click can supply activation while the pointerdown resume is still pending.
    // After a call or alarm, Safari leaves the context 'interrupted', not 'suspended'.
    const ctx = this.context;
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') {
      void ctx.resume().catch((error: unknown) => {
        if (this.currentHost) this.deps.onError(errorMessage(error));
      });
    }
  }

  private async start(): Promise<void> {
    try {
      const ctx = this.deps.makeContext();
      this.context = ctx;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('audio start timed out')), START_TIMEOUT_MS);
      });
      try {
        await Promise.race([
          (async () => {
            await ctx.resume();
            return this.deps.createHost(ctx, this.seed);
          })().then((host) => { if (this.context === ctx) this.currentHost = host; }),
          timeout,
        ]);
      } finally {
        clearTimeout(timer);
      }
    } catch (error) {
      const failed = this.context;
      this.context = null;
      // Not awaited: an iOS context stuck in 'interrupted' may never settle close(), which would block retries.
      void failed?.close().catch(() => { /* Keep the original startup error. */ });
      this.deps.onError(errorMessage(error));
    } finally {
      this.starting = false;
    }
  }
}
