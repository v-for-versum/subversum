// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { DebugSkin } from './debug-skin';
import { REST_CONTROLS } from './skin';
import { syntheticTelemetry } from './synthetic';

it('mounts and disposes a canvas even when a 2D context is unavailable', () => {
  const root = document.createElement('div');
  const skin = new DebugSkin(() => null);

  skin.mount(root);
  try {
    expect(root.children).toHaveLength(1);
    expect(root.firstElementChild?.matches('canvas.debug-skin')).toBe(true);
    expect(() => skin.frame(1 / 60, syntheticTelemetry(0), REST_CONTROLS)).not.toThrow();
  } finally {
    skin.dispose();
  }

  expect(root.children).toHaveLength(0);
});
