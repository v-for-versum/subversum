import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, test, vi } from 'vitest';

const origin = 'https://x.test';
const publicDir = new URL('./public/', import.meta.url);
const cacheName = 'subversum-next-v1';

interface WorkerRequest {
  method: string;
  mode: string;
  url: string;
}

interface WorkerEvent {
  request?: WorkerRequest;
  respondWith?: (response: Promise<Response>) => void;
  waitUntil?: (work: Promise<unknown>) => void;
}

function loadWorker() {
  const listeners = new Map<string, (event: WorkerEvent) => void>();
  const cache = {
    match: vi.fn(async (_request: WorkerRequest): Promise<Response | undefined> => undefined),
    put: vi.fn(async (_request: WorkerRequest, _response: Response) => {}),
  };
  const caches = {
    open: vi.fn(async (_name: string) => cache),
    keys: vi.fn(async () => ['subversum-next-v0', 'subversum-v3', cacheName]),
    delete: vi.fn(async (_name: string) => true),
  };
  const self = {
    addEventListener: (type: string, listener: (event: WorkerEvent) => void) => listeners.set(type, listener),
    skipWaiting: vi.fn(async () => {}),
    clients: { claim: vi.fn(async () => {}) },
  };
  const fetch = vi.fn(async (_request: WorkerRequest) => new Response('network'));
  runInNewContext(readFileSync(new URL('sw.js', publicDir), 'utf8'), {
    self, caches, fetch, URL, Response, location: { origin },
  });

  function lifecycle(type: 'install' | 'activate') {
    const listener = listeners.get(type);
    assert(listener);
    const waitUntil = vi.fn<(work: Promise<unknown>) => void>();
    listener({ waitUntil });
    expect(waitUntil).toHaveBeenCalledExactlyOnceWith(expect.anything());
    const work = waitUntil.mock.calls[0][0];
    expect(typeof work.then).toBe('function');
    return work;
  }

  function request(path: string, options: Partial<WorkerRequest> = {}) {
    const listener = listeners.get('fetch');
    assert(listener);
    const respondWith = vi.fn<(response: Promise<Response>) => void>();
    listener({ request: { method: 'GET', mode: 'cors', url: origin + path, ...options }, respondWith });
    return respondWith;
  }

  return { cache, caches, self, fetch, lifecycle, request };
}

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

test('waits for installation and removes only obsolete /next/ caches before claiming clients', async () => {
  const worker = loadWorker();
  const installation = deferred<void>();
  worker.self.skipWaiting.mockReturnValue(installation.promise);
  const installed = vi.fn();
  const install = worker.lifecycle('install').then(installed);
  await Promise.resolve();
  expect(worker.self.skipWaiting).toHaveBeenCalledOnce();
  expect(installed).not.toHaveBeenCalled();
  installation.resolve();
  await install;

  const deletion = deferred<boolean>();
  worker.caches.delete.mockReturnValue(deletion.promise);
  const activate = worker.lifecycle('activate');
  await vi.waitFor(() => expect(worker.caches.delete).toHaveBeenCalledExactlyOnceWith('subversum-next-v0'));
  expect(worker.self.clients.claim).not.toHaveBeenCalled();
  deletion.resolve(true);
  await activate;
  expect(worker.self.clients.claim).toHaveBeenCalledOnce();
});

test.each([
  { url: origin + '/', mode: 'navigate' },
  { url: origin + '/nextgen/a.js' },
  { url: 'https://other.test/next/' },
  { url: origin + '/next/', method: 'POST' },
])('does not intercept %o', (options) => {
  expect(loadWorker().request('/next/', options)).not.toHaveBeenCalled();
});

test('falls back to cached navigation when the network is offline', async () => {
  const worker = loadWorker();
  const cached = new Response('offline navigation');
  worker.fetch.mockRejectedValue(new Error('offline'));
  worker.cache.match.mockResolvedValue(cached);
  const response = worker.request('/next/', { mode: 'navigate' });
  await expect(response.mock.calls[0][0]).resolves.toBe(cached);
  expect(worker.fetch).toHaveBeenCalledBefore(worker.cache.match);
  expect(worker.caches.open).toHaveBeenCalledExactlyOnceWith(cacheName);
});

test('fetches engine.wasm before checking the cache and caches a copy', async () => {
  const worker = loadWorker();
  const asset = new Response('current engine');
  worker.fetch.mockResolvedValue(asset);
  worker.cache.match.mockResolvedValue(new Response('old engine'));
  const response = worker.request('/next/engine.wasm');
  await expect(response.mock.calls[0][0]).resolves.toBe(asset);
  expect(worker.fetch).toHaveBeenCalledOnce();
  expect(worker.cache.match).not.toHaveBeenCalled();
  expect(worker.cache.put).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ url: origin + '/next/engine.wasm' }),
    expect.any(Response),
  );
  const copy = worker.cache.put.mock.calls[0][1];
  expect(copy).not.toBe(asset);
  await expect(copy.text()).resolves.toBe('current engine');
});

test('serves a hashed asset from the cache without fetching', async () => {
  const worker = loadWorker();
  const cached = new Response('cached asset');
  worker.cache.match.mockResolvedValue(cached);
  const response = worker.request('/next/assets/a-123.js');
  await expect(response.mock.calls[0][0]).resolves.toBe(cached);
  expect(worker.fetch).not.toHaveBeenCalled();
});

test.each([200, 404])('fetches a cache miss and only stores successful responses (%i)', async (status) => {
  const worker = loadWorker();
  const asset = new Response('network asset', { status });
  worker.fetch.mockResolvedValue(asset);
  const response = worker.request('/next/assets/a-123.js');
  await expect(response.mock.calls[0][0]).resolves.toBe(asset);
  expect(worker.cache.match).toHaveBeenCalledBefore(worker.fetch);
  expect(worker.cache.put).toHaveBeenCalledTimes(asset.ok ? 1 : 0);
});

test('scopes the manifest to /next/ and ships every icon', () => {
  const manifest: unknown = JSON.parse(readFileSync(new URL('manifest.webmanifest', publicDir), 'utf8'));
  expect(manifest).toMatchObject({ id: '/next/', start_url: '/next/', scope: '/next/' });
  assert(manifest && typeof manifest === 'object' && 'icons' in manifest && Array.isArray(manifest.icons));
  expect(manifest.icons).toHaveLength(3);
  const icons: unknown[] = manifest.icons;
  for (const icon of icons) {
    assert(icon && typeof icon === 'object' && 'src' in icon && typeof icon.src === 'string');
    expect(icon.src).toMatch(/^icons\//);
    expect(existsSync(new URL(icon.src, publicDir))).toBe(true);
  }
});
