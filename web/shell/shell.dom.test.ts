// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { syntheticTelemetry } from '../gfx/synthetic';
import { swipeWorlds } from '../worlds/registry';
import { Dots } from './dots';
import { FanView } from './fan';
import { LockFrame } from './frame';
import { applyGlow } from './glow';

afterEach(() => {
  document.body.replaceChildren();
  document.documentElement.classList.remove('locked', 'lock-shake');
  document.documentElement.style.removeProperty('--shk');
  vi.useRealTimers();
});

it('opens and closes the fan and exposes its three actions', () => {
  const fan = new FanView(document.body);
  const panel = document.getElementById('fan');
  expect(fan.isOpen).toBe(false);
  expect(panel?.getAttribute('aria-hidden')).toBe('true');

  fan.open();
  expect(fan.isOpen).toBe(true);
  expect(panel?.matches('.open[aria-hidden="false"]')).toBe(true);
  expect(panel?.querySelectorAll('[role="button"]')).toHaveLength(3);

  fan.close();
  expect(fan.isOpen).toBe(false);
  expect(panel?.matches(':not(.open)[aria-hidden="true"]')).toBe(true);
});

it('reflects hold and lock state and shows tempo and key from telemetry', () => {
  const fan = new FanView(document.body);
  fan.setState({ hold: true, lock: false });
  fan.fill({ ...syntheticTelemetry(0), bpm: 120.5, root: 9, scale: 1 });
  expect(document.getElementById('fanHold')?.matches('.on[aria-pressed="true"]')).toBe(true);
  expect(document.getElementById('fanLock')?.matches(':not(.on)[aria-pressed="false"]')).toBe(true);
  expect(document.getElementById('fanBpm')?.textContent).toBe('120.5');
  expect(document.getElementById('fanKey')?.textContent).toBe('A minor');

  fan.fill({ ...syntheticTelemetry(0), bpm: 120 });
  expect(document.getElementById('fanBpm')?.textContent).toBe('120');
});

it('highlights the hovered sector, leaving gaps along the cuts', () => {
  const fan = new FanView(document.body);
  const arc = document.querySelector<HTMLElement>('.fan-arc');
  if (!arc) throw new Error('Fan arc was not mounted');
  vi.spyOn(arc, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 100));
  fan.open();

  expect(fan.hover(40, 80)).toBe('hold');
  expect(fan.hover(100, 50)).toBe('lock');
  expect(fan.hover(160, 80)).toBe('share');
  expect(document.querySelector('.fan-sec.hot')?.id).toBe('fanShare');
  expect(fan.hover(75, 100 - 25 * Math.sqrt(3))).toBeNull();
  expect(document.querySelector('.fan-sec.hot')).toBeNull();
  expect(fan.hover(100, 101)).toBeNull();
  expect(fan.leftArc(218, 100)).toBe(false);
  expect(fan.leftArc(219, 100)).toBe(true);

  fan.hover(100, 50);
  fan.close();
  expect(document.querySelector('.fan-sec.hot')).toBeNull();
});

it('locks the document, flashes the frame and restarts the shake timer', () => {
  vi.useFakeTimers();
  const frame = new LockFrame(document.body);
  const html = document.documentElement;
  frame.setLocked(true);
  expect(html.classList.contains('locked')).toBe(true);

  frame.hot(500);
  frame.shake(1);
  expect(document.getElementById('lockframe')?.classList.contains('hot')).toBe(true);
  expect(html.style.getPropertyValue('--shk')).toBe('1');
  expect(html.classList.contains('lock-shake')).toBe(true);

  vi.advanceTimersByTime(300);
  frame.shake(-1);
  expect(html.style.getPropertyValue('--shk')).toBe('-1');
  vi.advanceTimersByTime(200);
  expect(document.getElementById('lockframe')?.classList.contains('hot')).toBe(false);
  expect(html.classList.contains('lock-shake')).toBe(true);
  vi.advanceTimersByTime(200);
  expect(html.classList.contains('lock-shake')).toBe(false);
  frame.setLocked(false);
  expect(html.classList.contains('locked')).toBe(false);
});

it('applies hue, mood (activity, brightness) and both LFOs to the glow', () => {
  const root = document.body;
  applyGlow(root, { ...syntheticTelemetry(0), hue: 38.5, brightness: 0.5, activity: 0.2, lfo: [1, -1] });
  expect(root.style.getPropertyValue('--hue')).toBe('38.5');
  expect(root.style.filter).toBe('saturate(0.73) brightness(0.99)'); // saturation from activity, as legacy applyMood
  expect(root.style.getPropertyValue('--act')).toBe('0.80');
  expect(root.style.getPropertyValue('--bx1')).toBe('52.0%');
  expect(root.style.getPropertyValue('--by1')).toBe('13.0%');
  expect(root.style.getPropertyValue('--bx2')).toBe('94.0%');
  expect(root.style.getPropertyValue('--by2')).toBe('46.0%');
  expect(root.style.getPropertyValue('--bg-a')).toBe('0.140');
  expect(root.style.getPropertyValue('--bg-b')).toBe('0.450');
});

it('shows the active world dot for 1500 ms after the latest swipe', () => {
  vi.useFakeTimers();
  const dots = new Dots(document.body);
  dots.show(swipeWorlds(), 'amber');
  const list = document.querySelector('.skindots');
  expect(list?.classList.contains('show')).toBe(true);
  expect(list?.children).toHaveLength(1);
  const activeDot = list?.firstElementChild;
  expect(activeDot?.matches('i.on')).toBe(true);

  vi.advanceTimersByTime(1000);
  dots.show(swipeWorlds(), 'amber');
  expect(list?.firstElementChild).toBe(activeDot);
  vi.advanceTimersByTime(1499);
  expect(list?.classList.contains('show')).toBe(true);
  vi.advanceTimersByTime(1);
  expect(list?.classList.contains('show')).toBe(false);
});
