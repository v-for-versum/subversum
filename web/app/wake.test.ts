import { expect, it, vi } from 'vitest';
import { WakeLock } from './wake';

class FakeSentinel extends EventTarget implements WakeLockSentinel {
  readonly type = 'screen';
  released = false;
  onrelease = null;

  release = vi.fn(async () => {
    this.released = true;
    this.dispatchEvent(new Event('release'));
  });
}

class FakeDocument extends EventTarget {
  hidden = false;

  setHidden(value: boolean): void {
    this.hidden = value;
    this.dispatchEvent(new Event('visibilitychange'));
  }
}

it('requests once and releases an acquired lock when no longer wanted', async () => {
  const sentinel = new FakeSentinel();
  const request = vi.fn().mockResolvedValue(sentinel);
  const wake = new WakeLock({ wakeLock: { request } }, new FakeDocument());

  wake.want(true);
  wake.want(true);
  expect(request).toHaveBeenCalledExactlyOnceWith('screen');

  await Promise.resolve();
  wake.want(true);
  expect(request).toHaveBeenCalledTimes(1);
  wake.want(false);
  expect(sentinel.release).toHaveBeenCalledOnce();
});

it('releases a lock granted after the request was withdrawn', async () => {
  const sentinel = new FakeSentinel();
  const pending = Promise.resolve(sentinel);
  const wake = new WakeLock({ wakeLock: { request: () => pending } }, new FakeDocument());

  wake.want(true);
  wake.want(false);
  await pending;
  expect(sentinel.release).toHaveBeenCalledOnce();
});

it('reacquires on visibility after the browser releases the lock, while still wanted', async () => {
  const doc = new FakeDocument();
  const first = new FakeSentinel();
  const second = new FakeSentinel();
  const request = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
  const wake = new WakeLock({ wakeLock: { request } }, doc);

  doc.setHidden(true);
  wake.want(true);
  expect(request).not.toHaveBeenCalled();
  doc.setHidden(false);
  await Promise.resolve();

  doc.setHidden(true);
  await first.release();
  expect(request).toHaveBeenCalledTimes(1);
  doc.setHidden(false);
  expect(request).toHaveBeenCalledTimes(2);
  await Promise.resolve();

  wake.want(false);
  expect(second.release).toHaveBeenCalledOnce();
  doc.setHidden(true);
  doc.setHidden(false);
  expect(request).toHaveBeenCalledTimes(2);
});

it('retries on visibility after the browser denies a request', async () => {
  const doc = new FakeDocument();
  const request = vi.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValue(new FakeSentinel());
  const wake = new WakeLock({ wakeLock: { request } }, doc);
  wake.want(true);
  await Promise.resolve();

  doc.setHidden(true);
  doc.setHidden(false);
  expect(request).toHaveBeenCalledTimes(2);
});

it('retries when a pending request is denied after the document becomes visible again', async () => {
  const doc = new FakeDocument();
  const denied = Promise.reject(new Error('hidden during request'));
  const request = vi.fn().mockReturnValueOnce(denied).mockResolvedValue(new FakeSentinel());
  const wake = new WakeLock({ wakeLock: { request } }, doc);

  wake.want(true);
  doc.setHidden(true);
  doc.setHidden(false);
  expect(request).toHaveBeenCalledTimes(1);
  await Promise.resolve();
  expect(request).toHaveBeenCalledTimes(2);
});

it('does nothing if the browser has no wake lock API', () => {
  const doc = new FakeDocument();
  for (const nav of [null, {}]) {
    // @ts-expect-error Older browsers can omit wakeLock at runtime.
    const wake = new WakeLock(nav, doc);
    expect(() => {
      wake.want(true);
      doc.setHidden(false);
      wake.want(false);
    }).not.toThrow();
  }
});
