import { AudioHost } from '../audio/host';
import type { Command, Telemetry } from '../audio/protocol';
import { syntheticTelemetry } from '../gfx/synthetic';
import { GestureTracker } from '../input/gesture';
import { LockGate } from '../input/lock';
import { PointerRouter, type PEvent, type PointerSink, type Viewport } from '../input/pointers';
import { Dots } from '../shell/dots';
import { FanView, type FanAction } from '../shell/fan';
import { LockFrame } from '../shell/frame';
import { applyGlow } from '../shell/glow';
import { Hud } from '../shell/hud';
import { ModOverlay } from '../shell/mod';
import { resolveWorld, swipeNeighbor, swipeWorlds } from '../worlds/registry';
import { readParams } from './params';
import { shareLink, shareUrl } from './share';
import { Starter } from './start';
import { WakeLock } from './wake';

declare global {
  interface Window {
    subversum: { mod(v: boolean): void; hud(v: boolean): void };
  }
}

const root = document.body;
const stage = document.querySelector<HTMLElement>('#stage')!;
const hint = document.querySelector<HTMLElement>('#hint')!;
const msg = document.querySelector<HTMLElement>('#msg')!;
const params = readParams(location.search, { getItem: (key) => localStorage.getItem(key) });
const seed = params.seed ?? crypto.getRandomValues(new Uint32Array(1))[0];
let world = resolveWorld(params.skin);
let skin = world.skin();
skin.mount(stage);

const fan = new FanView(root);
const frame = new LockFrame(root);
const dots = new Dots(root);
const mod = new ModOverlay(root);
const hud = new Hud(root);
const wake = new WakeLock(navigator, document);
const lock = new LockGate();

const overlays = { mod, hud };
function showOverlays(): void {
  if (params.mod) mod.show(world);
  if (params.hud) hud.show(world);
}

function setOverlay(name: keyof typeof overlays, enabled: boolean): void {
  params[name] = enabled;
  if (enabled) overlays[name].show(world);
  else overlays[name].hide();
  try { localStorage.setItem('subversum.' + name, enabled ? '1' : '0'); } catch {
    // The setting still applies to this page when storage is blocked.
  }
}

showOverlays();
window.subversum = {
  mod: (v) => setOverlay('mod', v),
  hud: (v) => setOverlay('hud', v),
};

let telemetry: Telemetry | null = null;
let idleFrame = 0;
let idle = syntheticTelemetry(idleFrame);
const reportError = (error: string) => { msg.textContent = error; };

function noteSteps(t: Telemetry): void {
  for (const step of t.steps) skin.note(step.index, step.velocity);
}

function onTelemetry(t: Telemetry): void {
  telemetry = t;
  noteSteps(t);
  fan.fill(t);
}

const starter = new Starter({
  makeContext: () => new AudioContext(),
  async createHost(ctx, startSeed) {
    const host = await AudioHost.create(ctx, `${import.meta.env.BASE_URL}engine.wasm`, startSeed);
    return new Promise<AudioHost>((resolve, reject) => {
      host.onError = () => reject(new Error('audio processor failed'));
      // First telemetry confirms that the connected worklet can render.
      host.onTelemetry = (t) => {
        host.onError = () => {
          wake.want(false);
          reportError('audio processor failed');
        };
        host.onTelemetry = onTelemetry;
        resolve(host);
        onTelemetry(t);
      };
      host.connect(ctx.destination);
    });
  },
  onError: (error) => reportError('audio: ' + error),
}, seed);

function send(command: Command): void {
  starter.host?.send(command);
}

/** World the engine runs right after AudioHost.create. */
const ENGINE_START_WORLD = 0;

/** SwitchWorld resets the engine to seed 0; restore the session seed so share links reproduce the sound. */
function switchEngineWorld(id: number): void {
  send({ kind: 'world', id });
  send({ kind: 'seed', seed });
}

function setHold(enabled: boolean): void {
  router.state.hold = enabled;
  fan.setState({ hold: enabled, lock: router.state.locked });
  send({ kind: 'hold', on: enabled });
}

function setLocked(enabled: boolean): void {
  lock.set(enabled);
  router.state.locked = enabled;
  fan.setState({ hold: router.state.hold, lock: enabled });
  frame.setLocked(enabled);
  send({ kind: 'lock', on: enabled });
}

function setDrag(px: number | null, dim: number): void {
  stage.classList.toggle('spring', px === null);
  stage.style.setProperty('--sw', (px ?? 0) + 'px');
  stage.style.setProperty('--swo', String(dim));
  if (px !== null) dots.show(swipeWorlds(), world.name);
}

let hovered: FanAction | null = null;
const sink: PointerSink = {
  gesture: (g) => send({ kind: 'gesture', ...g }),
  ptap() {
    send({ kind: 'ptap' });
    skin.pTap();
    mod.pTap();
  },
  swipeDrag: setDrag,
  swipeCommit(dir) {
    const next = swipeNeighbor(world.name, dir);
    if (next) {
      const oldId = world.id;
      skin.dispose();
      world = next;
      skin = world.skin();
      skin.mount(stage);
      if (world.id !== oldId) switchEngineWorld(world.id);
      showOverlays();
    }
    setDrag(null, 1);
    dots.show(swipeWorlds(), world.name);
  },
  lockAttempt(dir) {
    const result = lock.attempt(dir, performance.now());
    if (result === 'unlocked') setLocked(false);
    else if (result === 'refused') {
      frame.shake(dir);
      frame.hot(1000);
    }
    return result;
  },
  fanOpen() {
    fan.fill(telemetry ?? idle);
    fan.open();
  },
  fanHover(x, y) { hovered = fan.hover(x, y); },
  fanLeft: (x, y) => fan.leftArc(x, y),
  fanRelease(act) {
    const action = act ? hovered : null;
    hovered = null;
    fan.close();
    if (action === 'hold') setHold(!router.state.hold);
    if (action === 'lock') setLocked(!router.state.locked);
    if (action === 'share') {
      void shareLink(shareUrl(location.href, world.name, seed), navigator, () => frame.hot(500));
    }
  },
};

const now = () => performance.now();
const tracker = new GestureTracker(sink.gesture, now);
const router = new PointerRouter(sink, tracker, now);

function viewport(): Viewport {
  // The hint's margin resolves the same safe-area environment value as the fan strip.
  const safeBottom = Number.parseFloat(getComputedStyle(hint).marginBottom) || 0;
  return { w: innerWidth, h: innerHeight, safeBottom };
}

let vp = viewport();
window.addEventListener('resize', () => {
  vp = viewport();
  router.resize(vp);
});

const pointer = (e: PointerEvent): PEvent => ({ id: e.pointerId, x: e.clientX, y: e.clientY, t: now() });
stage.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  starter.kick();
  router.down(pointer(e), vp);
  try { stage.setPointerCapture(e.pointerId); } catch { /* The pointer may already be gone. */ }
});
stage.addEventListener('click', () => starter.kick());
stage.addEventListener('pointermove', (e) => router.move(pointer(e), vp));
stage.addEventListener('pointerup', (e) => router.up(pointer(e), vp, false));
stage.addEventListener('pointercancel', (e) => router.up(pointer(e), vp, true));
stage.addEventListener('lostpointercapture', (e) => router.up(pointer(e), vp, true));
stage.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('blur', () => router.releaseAll());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) router.releaseAll();
});
window.addEventListener('keydown', (e) => {
  if (e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
  e.preventDefault();
  starter.kick(); // a keydown is a user activation: start audio like a touch
  sink.ptap();
});

let started = false;
let lastFrame = now();
function loop(time: number): void {
  const dtMs = Math.min(Math.max(time - lastFrame, 0), 100);
  lastFrame = time;
  if (!started && starter.host) {
    started = true;
    hint.hidden = true;
    reportError('');
    wake.want(true);
    // a swipe or ?skin= before start must reach the engine, which starts on world 0
    if (world.id !== ENGINE_START_WORLD) switchEngineWorld(world.id);
    if (router.state.hold) send({ kind: 'hold', on: true });
    if (router.state.locked) send({ kind: 'lock', on: true });
    if (!router.controls(vp).down) sink.gesture(tracker.gesture);
  }
  tracker.tick();
  if (!telemetry) {
    idle = syntheticTelemetry(idleFrame++);
    noteSteps(idle);
  }
  const t = telemetry ?? idle;
  const c = router.controls(vp);
  skin.frame(dtMs / 1000, t, c);
  mod.frame(c, dtMs, { ...router.state, zh: t.zh });
  hud.frame(t, c, router.state);
  applyGlow(document.documentElement, t);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const scope = import.meta.env.BASE_URL;
  navigator.serviceWorker.register(`${scope}sw.js`, { scope }).catch((error: unknown) => {
    console.warn('Failed to register the service worker', error);
  });
}
