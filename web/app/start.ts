import type { AudioHost } from '../audio/host';

export interface StartDeps {
  makeContext(): AudioContext;
  createHost(ctx: AudioContext, seed: number): Promise<AudioHost>;
  onError(msg: string): void;
}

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
    if (this.context?.state === 'suspended') {
      void this.context.resume().catch((error: unknown) => {
        if (this.currentHost) this.deps.onError(errorMessage(error));
      });
    }
  }

  private async start(): Promise<void> {
    try {
      const ctx = this.deps.makeContext();
      this.context = ctx;
      await ctx.resume();
      this.currentHost = await this.deps.createHost(ctx, this.seed);
    } catch (error) {
      const failed = this.context;
      this.context = null;
      try { await failed?.close(); } catch { /* Keep the original startup error. */ }
      this.deps.onError(errorMessage(error));
    } finally {
      this.starting = false;
    }
  }
}
