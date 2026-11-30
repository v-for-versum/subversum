import type { Telemetry } from '../audio/protocol';
import './shell.css';

export function applyGlow(root: HTMLElement, t: Telemetry): void {
  const { hue, brightness, activity, lfo: [x, y] } = t;
  const v = (x + y) / 2;
  const { style } = root;

  style.setProperty('--hue', String(hue));
  style.setProperty('--accent', `hsl(var(--hue) 100% ${(56 + 14 * brightness).toFixed(0)}%)`);
  // legacy applyMood: saturation from activity, brightness from brightness
  style.setProperty('--act', (0.6 + activity).toFixed(2));
  style.filter = `saturate(${(0.6 + 0.65 * activity).toFixed(2)}) brightness(${(0.8 + 0.38 * brightness).toFixed(2)})`;
  style.setProperty('--bg-a', (0.14 + 0.1 * v).toFixed(3));
  style.setProperty('--bx1', (30 + 22 * x).toFixed(1) + '%');
  style.setProperty('--by1', (35 + 22 * y).toFixed(1) + '%');
  style.setProperty('--bx2', (72 - 22 * y).toFixed(1) + '%');
  style.setProperty('--by2', (68 - 22 * x).toFixed(1) + '%');
  style.setProperty('--bg-b', (0.45 + 0.35 * v).toFixed(3));
}
