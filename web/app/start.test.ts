import { describe, expect, it, vi } from 'vitest';
import type { AudioHost } from '../audio/host';
import { Starter } from './start';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function context() {
  const ctx = {
    state: 'running' as AudioContextState,
    resume: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
  };
  // The fake models only the context lifecycle used by Starter.
  return { ctx, audio: ctx as unknown as AudioContext };
}

function setup() {
  const first = context();
  // Starter only publishes the opaque host returned by createHost.
  const host = {} as AudioHost;
  const makeContext = vi.fn(() => first.audio);
  const createHost = vi.fn<(ctx: AudioContext, seed: number) => Promise<AudioHost>>().mockResolvedValue(host);
  const onError = vi.fn();
  const starter = new Starter({ makeContext, createHost, onError }, 42);
  return { ...first, host, makeContext, createHost, onError, starter };
}

describe('Starter', () => {
  it('creates one context and one host across repeated kicks during startup', async () => {
    const { audio, ctx, host, makeContext, createHost, starter } = setup();
    const pending = deferred<AudioHost>();
    createHost.mockReturnValue(pending.promise);
    starter.kick();
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    starter.kick();
    await vi.waitFor(() => expect(createHost).toHaveBeenCalledExactlyOnceWith(audio, 42));
    starter.kick();
    expect(starter.host).toBeNull();
    expect(makeContext).toHaveBeenCalledTimes(1);
    pending.resolve(host);
    await vi.waitFor(() => expect(starter.host).toBe(host));
    expect(createHost).toHaveBeenCalledTimes(1);
  });

  it('closes a failed context, reports the error, and retries with a fresh context', async () => {
    const { audio, ctx, host, makeContext, createHost, onError, starter } = setup();
    const next = context();
    const closing = deferred<void>();
    ctx.close.mockReturnValue(closing.promise);
    makeContext.mockReturnValueOnce(audio).mockReturnValueOnce(next.audio);
    createHost.mockRejectedValueOnce(new Error('wasm unavailable')).mockResolvedValue(host);

    starter.kick();
    await vi.waitFor(() => expect(ctx.close).toHaveBeenCalledTimes(1));
    starter.kick();
    expect(makeContext).toHaveBeenCalledTimes(1);
    closing.resolve();
    await vi.waitFor(() => expect(onError).toHaveBeenCalledWith(expect.stringContaining('wasm unavailable')));
    expect(starter.host).toBeNull();
    starter.kick();
    await vi.waitFor(() => expect(starter.host).toBe(host));
    expect(makeContext).toHaveBeenCalledTimes(2);
    expect(createHost).toHaveBeenLastCalledWith(next.audio, 42);
  });

  it('resumes a suspended context after startup without creating another host', async () => {
    const { ctx, host, makeContext, createHost, starter } = setup();
    starter.kick();
    await vi.waitFor(() => expect(starter.host).toBe(host));
    ctx.state = 'suspended';
    starter.kick();
    expect(ctx.resume).toHaveBeenCalledTimes(2);
    expect(makeContext).toHaveBeenCalledTimes(1);
    expect(createHost).toHaveBeenCalledTimes(1);
  });

  it('retries resume inside click even while pointerdown is waiting for activation', async () => {
    const { ctx, host, makeContext, createHost, starter } = setup();
    const activation = deferred<void>();
    ctx.state = 'suspended';
    ctx.resume.mockReturnValueOnce(activation.promise).mockImplementationOnce(async () => {
      ctx.state = 'running';
      activation.resolve();
    });
    starter.kick();
    expect(createHost).not.toHaveBeenCalled();
    starter.kick();
    expect(ctx.resume).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(starter.host).toBe(host));
    expect(makeContext).toHaveBeenCalledTimes(1);
    expect(createHost).toHaveBeenCalledTimes(1);
  });

  it('resumes a context that iOS interrupted (call, alarm)', async () => {
    const { ctx, host, starter } = setup();
    starter.kick();
    await vi.waitFor(() => expect(starter.host).toBe(host));
    ctx.state = 'interrupted' as AudioContextState;
    starter.kick();
    expect(ctx.resume).toHaveBeenCalledTimes(2);
  });

  it('gives up on a host that never reports telemetry, then allows a retry', async () => {
    vi.useFakeTimers();
    try {
      const { ctx, host, createHost, onError, starter } = setup();
      createHost.mockReturnValueOnce(new Promise<AudioHost>(() => {})).mockResolvedValue(host);
      starter.kick();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(onError).toHaveBeenCalledWith(expect.stringContaining('timed out'));
      expect(ctx.close).toHaveBeenCalledTimes(1);
      starter.kick();
      await vi.advanceTimersByTimeAsync(0);
      expect(starter.host).toBe(host);
    } finally {
      vi.useRealTimers();
    }
  });
});
