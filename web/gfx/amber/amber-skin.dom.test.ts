// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { REST_CONTROLS, type Controls } from '../skin';
import { syntheticTelemetry } from '../synthetic';
import { AmberSkin } from './amber-skin';

function mountSkin(reducedMotion = false) {
  const root = document.createElement('div');
  let width = 390;
  let height = 844;
  Object.defineProperties(root, {
    clientWidth: { get: () => width },
    clientHeight: { get: () => height },
  });

  let now = 0;
  const skin = new AmberSkin({ reducedMotion, now: () => now });
  skin.mount(root);
  const svg = root.querySelector('svg');
  if (!svg) throw new Error('Amber skin must mount an SVG');

  return {
    root,
    svg,
    skin,
    resize(w: number, h: number) {
      width = w;
      height = h;
    },
    frame(i: number, controls = REST_CONTROLS, { elapsedMs = 16.7, dt = 1 / 60, silent = false } = {}) {
      now += elapsedMs;
      const telemetry = syntheticTelemetry(i);
      if (silent) {
        telemetry.activity = 0;
        telemetry.gateEnv = 0;
        telemetry.zh = 0;
      }
      skin.frame(dt, telemetry, controls);
    },
  };
}

it('mounts a centered, sliced SVG and disposes only its own scene', () => {
  const { root, svg, skin } = mountSkin();
  expect(root.children).toHaveLength(1);
  expect(root.dataset.skin).toBe('amber');
  expect(svg.getAttribute('viewBox')).toBe('-195 -422 390 844');
  expect(svg.getAttribute('preserveAspectRatio')).toBe('xMidYMid slice');

  const sibling = document.createElement('div');
  root.append(sibling);
  skin.dispose();
  expect(root.children).toHaveLength(1);
  expect(root.firstElementChild).toBe(sibling);
  expect(root.dataset.skin).toBeUndefined();
  sibling.remove();
  expect(root.children).toHaveLength(0);
});

it('keeps SVG attributes finite over 600 active frames with notes, taps and a resize', () => {
  const { svg, skin, resize, frame } = mountSkin();
  for (let i = 0; i < 600; i++) {
    if (i === 299) resize(0, 0);
    if (i === 300) resize(844, 390);
    const x = (i % 60) / 60;
    const controls: Controls = {
      x, y: 1 - x, z: i / 60, pinch: 2 * x - 1, down: true,
      fp: { x, y: x },
      fp2: i % 120 < 60 ? { x: 0.8 - 0.5 * x, y: 0.2 } : null,
    };
    if (i % 15 === 0) skin.note(i % 16, 0.75);
    if (i % 100 === 0) skin.pTap();
    frame(i, controls);

    for (const element of svg.querySelectorAll('*')) {
      for (const name of element.getAttributeNames()) {
        const value = element.getAttribute(name);
        if (value !== null && /NaN|Infinity/.test(value)) {
          throw new Error(`Frame ${i}: ${element.tagName}.${name} is "${value}"`);
        }
      }
    }
  }
  expect(svg.querySelector('path.nd-p')?.getAttribute('d')).toMatch(/^M/);
});

it('keeps the newest 32 bars and clears them after 600 silent frames', () => {
  const { svg, skin, frame } = mountSkin();
  skin.note(0, 1);
  const oldest = svg.querySelector('path.nd-p');
  expect(oldest).not.toBeNull();

  for (let i = 1; i < 200; i++) skin.note(0, 1);
  expect(svg.querySelectorAll('path.nd-p')).toHaveLength(32);
  expect(svg.contains(oldest)).toBe(false);

  for (let i = 0; i < 600; i++) frame(i, REST_CONTROLS, { silent: true });
  expect(svg.querySelectorAll('path.nd-p')).toHaveLength(0);
});

it('throttles draws at high refresh rates and lets the kick decay', () => {
  const { svg, skin, frame } = mountSkin();
  const sun = svg.querySelector('circle');
  const fastFrame = { elapsedMs: 8, dt: 0.008, silent: true };
  expect(sun?.getAttribute('r')).toBe('130.0');
  skin.note(0, 1);

  frame(0, REST_CONTROLS, fastFrame);
  expect(sun?.getAttribute('r')).toBe('130.0');
  frame(1, REST_CONTROLS, fastFrame);
  expect(Number(sun?.getAttribute('r'))).toBeGreaterThan(133);

  for (let i = 2; i < 120; i++) frame(i, REST_CONTROLS, fastFrame);
  expect(sun?.getAttribute('r')).toBe('130.0');
});

it('holds the initial reduced-motion scene through notes, taps and frames', () => {
  const { svg, skin, frame } = mountSkin(true);
  const initial = svg.outerHTML;
  expect(svg.querySelector('path.nd-v')?.getAttribute('d')).toMatch(/^M/);
  skin.note(0, 1);
  skin.pTap();
  frame(0);
  frame(1);
  expect(svg.outerHTML).toBe(initial);
});
