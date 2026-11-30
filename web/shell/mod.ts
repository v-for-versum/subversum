import type { Controls } from '../gfx/skin';
import type { WorldDesc } from '../worlds/world';
import './shell.css';

const MOD_HOLD = 800;
const MOD_FADE = 3200;
const MOD_SLOT = 30;
const MOD_RANK = [1, 0.8, 0.6, 0.42];
const AXES = ['x', 'y', 'p'] as const;
const KEYS = [...AXES, 'z', 'world', 'hold', 'lock'] as const;
const ARROWS = { x: ['◂', '▸'], y: ['▾', '▴'], p: ['›‹', '‹›'] } as const;
type Key = typeof KEYS[number];

export interface ShellState {
  hold: boolean;
  locked: boolean;
}

interface ModRow {
  el: HTMLDivElement;
  label: HTMLElement;
  detail: HTMLElement;
  fill: HTMLElement;
  head: HTMLElement;
  value: number;
  ref: number;
  changedAt: number;
}

function makeRow(doc: Document, key: Key): ModRow {
  const axis = key.length === 1;
  const el = doc.createElement('div');
  el.className = 'md ' + (axis ? (key === 'z' ? 'uni' : 'bi') : 'ev');
  el.dataset.k = key;
  el.style.opacity = '0';
  const header = doc.createElement('div');
  header.className = 'mh';
  const axisName = doc.createElement('i');
  axisName.textContent = axis ? key.toUpperCase() : '';
  const label = doc.createElement('b');
  const detail = doc.createElement('em');
  header.append(axisName, label, detail);
  const bar = doc.createElement('span');
  bar.className = 'mb';
  const fill = doc.createElement('s');
  const head = doc.createElement('u');
  bar.append(fill, head);
  el.append(header, bar);
  return { el, label, detail, fill, head, value: 0, ref: 0, changedAt: -Infinity };
}

const clampAxis = (v: number) => Math.max(-1, Math.min(1, v));

function zFromHoldTime(seconds: number): number {
  // Same one-second delay and smoothstep ramp as the engine's ZHold.
  const u = Math.max(0, Math.min(1, (seconds - 1) / 11));
  return u * u * (3 - 2 * u);
}

export class ModOverlay {
  private view: ReturnType<ModOverlay['mount']> | null = null;
  private world: WorldDesc | null = null;
  private now = 0;
  private tapUntil = 0;
  private down = false;
  private pinching = false;
  private hold = false;
  private locked = false;
  private zStep = -1;
  private zReleasing = false;

  constructor(private readonly root: HTMLElement) {}

  private mount() {
    const doc = this.root.ownerDocument;
    const el = doc.createElement('div');
    el.id = 'mod';
    el.setAttribute('aria-hidden', 'true');
    const rows = {
      x: makeRow(doc, 'x'),
      y: makeRow(doc, 'y'),
      p: makeRow(doc, 'p'),
      z: makeRow(doc, 'z'),
      world: makeRow(doc, 'world'),
      hold: makeRow(doc, 'hold'),
      lock: makeRow(doc, 'lock'),
    };
    const order = KEYS.map((key) => rows[key]);
    el.append(...order.map((row) => row.el));
    this.root.append(el);
    return { el, rows, order };
  }

  show(world: WorldDesc): void {
    if (this.world === world) return;
    const view = this.view ??= this.mount();
    view.el.dataset.world = world.name;
    const m = world.mod;
    for (const axis of AXES) {
      const [label, ...ends] = m[axis];
      view.rows[axis].label.textContent = label ?? '';
      view.rows[axis].detail.textContent = ends.join(' · ');
    }
    view.rows.p.detail.textContent += ' · ' + m.pt;
    view.rows.z.label.textContent = m.z[0];
    view.rows.z.detail.textContent = m.z[1];
    if (this.world && this.world.name !== world.name) this.event(view, 'world', world.name);
    this.world = world;
  }

  hide(): void {
    this.view?.el.remove();
    this.view = null;
    this.world = null;
    this.now = this.tapUntil = 0;
    this.down = this.pinching = this.hold = this.locked = this.zReleasing = false;
    this.zStep = -1;
  }

  pTap(): void {
    if (!this.view) return;
    this.tapUntil = this.now + 900;
    this.activate(this.view, this.view.rows.p, true);
  }

  frame(c: Controls, dtMs: number, state?: ShellState & { zh?: number }): void {
    const view = this.view;
    if (!view || !this.world) return;
    this.now += dtMs;
    const { rows, order } = view;
    const m = this.world.mod;
    const target = { x: clampAxis(2 * c.x - 1), y: clampAxis(2 * c.y - 1), p: clampAxis(c.pinch) };
    const pinching = c.fp2 !== null;
    const smoothing = 1 - Math.exp(-Math.min(100, dtMs) * 0.014);
    for (const axis of AXES) {
      const row = rows[axis];
      const live = axis === 'p' ? pinching && this.pinching : c.down && this.down;
      const value = target[axis];
      if (!live) {
        row.value = row.ref = value;
        continue;
      }
      row.value += (value - row.value) * smoothing;
      if (Math.abs(value - row.ref) > 0.03) {
        row.ref = value;
        this.activate(view, row, true);
      }
    }

    const hold = state?.hold ?? false;
    const locked = state?.locked ?? false;
    if (hold !== this.hold) this.event(view, 'hold', hold ? 'on' : 'off');
    if (locked !== this.locked) this.event(view, 'lock', locked ? 'on' : 'off');

    this.updateZ(view, m.z[1], c, hold, state?.zh);
    this.down = c.down;
    this.pinching = pinching;
    this.hold = hold;
    this.locked = locked;

    let rank = 0;
    for (const row of order) {
      const age = this.now - row.changedAt;
      const base = Math.max(0, 1 - Math.max(0, age - MOD_HOLD) / MOD_FADE);
      const weight = base > 0.01 ? MOD_RANK[rank++] ?? 0 : 0;
      const opacity = String(Math.round(base * weight * 100) / 100);
      if (row.el.style.opacity !== opacity) row.el.style.opacity = opacity;
      if (weight) {
        const offset = `translateY(${(rank - 1) * MOD_SLOT}px)`;
        if (row.el.style.transform !== offset) row.el.style.transform = offset;
      }
    }
    for (const axis of AXES) {
      const row = rows[axis];
      if (row.el.style.opacity === '0') continue;
      const v = row.value;
      const [, low = '', high = ''] = m[axis];
      const [left, right] = ARROWS[axis];
      let detail = '·';
      if (axis === 'p' && this.now < this.tapUntil) detail = 'tap · ' + m.pt;
      else if (v <= -0.1 && low) detail = left + ' ' + low;
      else if (v >= 0.1 && high) detail = high + ' ' + right;
      if (row.detail.textContent !== detail) row.detail.textContent = detail;
      row.fill.style.left = Math.min(50, 50 + v * 50) + '%';
      row.fill.style.width = Math.abs(v) * 50 + '%';
      row.head.style.left = (50 + v * 50) + '%';
    }
  }

  private activate(view: ReturnType<ModOverlay['mount']>, row: ModRow, front: boolean): void {
    if (front && this.now - row.changedAt > 400) {
      view.order.splice(view.order.indexOf(row), 1);
      view.order.unshift(row);
    }
    row.changedAt = this.now;
  }

  private event(view: ReturnType<ModOverlay['mount']>, key: 'world' | 'hold' | 'lock', text: string): void {
    const row = view.rows[key];
    row.label.textContent = key;
    row.detail.textContent = text;
    this.activate(view, row, true);
  }

  private updateZ(
    view: ReturnType<ModOverlay['mount']>, label: string, c: Controls, hold: boolean, zh?: number,
  ): void {
    const row = view.rows.z;
    const value = zh ?? (c.down ? zFromHoldTime(c.z) : 0);
    const waiting = c.down && c.z < 1;
    const releasing = !c.down && hold && value > 0.003;
    if (c.down && !this.down) {
      this.zStep = -1;
      this.activate(view, row, true);
    }
    if (waiting) {
      this.activate(view, row, false);
    } else if (c.down) {
      const step = Math.floor(value * 10);
      if (step !== this.zStep) {
        this.zStep = step;
        this.activate(view, row, step === 0 || step >= 10);
      }
    }
    if (releasing) this.activate(view, row, !this.zReleasing);
    this.zReleasing = releasing;

    const remaining = 1 - c.z;
    const percent = Math.round(value * 100) + '%';
    const width = (waiting ? remaining : c.down || releasing ? value : 0) * 100 + '%';
    row.fill.classList.toggle('cd', waiting);
    row.fill.style.left = '0';
    row.fill.style.width = row.head.style.left = width;
    if (waiting) row.detail.textContent = `in ${remaining.toFixed(1)}s`;
    else if (releasing) row.detail.textContent = 'back to 0 ' + percent;
    else if (c.down) row.detail.textContent = value > 0.995 ? 'full' : label + ' ' + percent;
  }
}
