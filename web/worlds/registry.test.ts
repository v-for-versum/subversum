import { expect, it } from 'vitest';
import { syntheticTelemetry } from '../gfx/synthetic';
import { amber } from './amber';
import { resolveWorld, swipeNeighbor, swipeWorlds } from './registry';

it('resolves selectable worlds and falls back to amber for an unknown name', () => {
  expect(resolveWorld('nope').name).toBe('amber');
  expect(resolveWorld('debug').name).toBe('debug');
});

it('excludes debug from the swipe strip and stops at either end', () => {
  expect(swipeWorlds().map((w) => w.name)).toEqual(['amber']);
  expect(swipeNeighbor('amber', 1)).toBeNull();
  expect(swipeNeighbor('amber', -1)).toBeNull();
  expect(swipeNeighbor('debug', 1)).toBeNull();
});

it('formats the four v3 amber telemetry multipliers', () => {
  const t = { ...syntheticTelemetry(0), dec: 1, cut: 1, fm: 1, fold: 1 };
  expect(amber.hud.readout(t)).toBe('DEC x1.00  CUT x1.00\nFM  x1.00  FOLD x1.00');
  expect(amber.hud.readout({ ...t, dec: 0.75, cut: 1.5, fm: 2, fold: 2.25 }))
    .toBe('DEC x0.75  CUT x1.50\nFM  x2.00  FOLD x2.25');
});
