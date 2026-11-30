// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { REST_CONTROLS } from '../gfx/skin';
import { syntheticTelemetry } from '../gfx/synthetic';
import { amber } from '../worlds/amber';
import { debug } from '../worlds/debug';
import { Hud } from './hud';
import { ModOverlay } from './mod';

it('mounts MOD labels, shows movement, fades by frame time, and hides', () => {
  const root = document.createElement('div');
  const mod = new ModOverlay(root);
  mod.show(amber);
  mod.show(amber);
  expect(root.children).toHaveLength(1);
  for (const label of ['gate', 'pluck', 'ring', 'timbre', 'pure', 'fold', 'fm ratio', 'bell', 'accent', 'longer']) {
    expect(root.textContent).toContain(label);
  }

  const gate = root.querySelector<HTMLElement>('#mod [data-k="x"]');
  const down = { ...REST_CONTROLS, down: true };
  mod.frame({ ...down, x: 0 }, 16, { hold: false, locked: false, zh: 0 });
  expect(gate?.style.opacity).toBe('0');
  mod.frame({ ...down, x: 1 }, 100, { hold: false, locked: false, zh: 0 });
  expect(gate?.style.opacity).toBe('1');
  expect(gate?.textContent).toContain('ring ▸');
  mod.frame(REST_CONTROLS, 2400, { hold: false, locked: false, zh: 0 });
  expect(gate?.style.opacity).toBe('0.5');
  mod.frame(REST_CONTROLS, 1600, { hold: false, locked: false, zh: 0 });
  expect(gate?.style.opacity).toBe('0');

  mod.hide();
  mod.hide();
  expect(root.children).toHaveLength(0);
});

it('shows the P-tap event and reports the Z countdown, opening, and return during hold', () => {
  const root = document.createElement('div');
  const mod = new ModOverlay(root);
  mod.show(amber);
  const p = root.querySelector<HTMLElement>('#mod [data-k="p"]');
  const z = root.querySelector<HTMLElement>('#mod [data-k="z"]');
  const down = { ...REST_CONTROLS, down: true };
  mod.pTap();
  mod.frame(down, 0, { hold: false, locked: false, zh: 0 });
  expect(p?.textContent).toContain('tap · accent');
  expect(Number(p?.style.opacity)).toBeGreaterThan(0);
  expect(z?.querySelector('s')?.classList.contains('cd')).toBe(true);
  expect(z?.textContent).toContain('in 1.0s');

  mod.frame({ ...down, z: 6.5 }, 900, { hold: false, locked: false, zh: 0.5 }); // engine zh after 6.5 s
  expect(p?.textContent).toContain('·');
  expect(p?.textContent).not.toContain('tap');
  expect(z?.textContent).toContain('longer 50%');
  expect(z?.querySelector('s')?.classList.contains('cd')).toBe(false);

  mod.frame(REST_CONTROLS, 16, { hold: true, locked: true, zh: 0.4 });
  expect(z?.textContent).toContain('back to 0 40%');
  expect(root.querySelector('#mod [data-k="hold"] em')?.textContent).toBe('on');
  expect(root.querySelector('#mod [data-k="lock"] em')?.textContent).toBe('on');
});

it('shows HUD labels, signed axes, sound readout and protocol, then clears the root', () => {
  const root = document.createElement('div');
  const hud = new Hud(root);
  hud.show(amber);
  expect(root.textContent).toContain('GATE');
  expect(root.textContent).toContain('FM RATIO');
  const t = { ...syntheticTelemetry(0), bpm: 123, dec: 0.75 };
  hud.frame(t, { ...REST_CONTROLS, down: true, x: 0.25, y: 1, pinch: 0.4, fp2: { x: 1, y: 0.5 } },
    { hold: true, locked: true });
  expect(root.textContent).toContain('TAP ACCENT');
  expect(root.textContent).toContain('HOLD');
  expect(root.textContent).toContain('LOCK');
  expect(root.textContent).toContain('123');
  expect(root.querySelector('#hud [data-k="x"] em')?.textContent).toBe('-0.50');
  expect(root.querySelector('#hud [data-k="y"] em')?.textContent).toBe('+1.00');
  expect(root.querySelector('#hud [data-k="p"] em')?.textContent).toBe('+0.40');
  expect(root.querySelector('#hud .hd-raw')?.textContent).toBe(amber.hud.readout(t) + '\nproto v3');

  hud.show(debug);
  hud.frame(t, REST_CONTROLS);
  expect(root.children).toHaveLength(1);
  expect(root.textContent).toContain('WORLD debug');
  hud.hide();
  expect(root.children).toHaveLength(0);
});
