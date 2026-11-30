import type { Telemetry } from '../audio/protocol';
import type { Controls } from '../gfx/skin';
import type { WorldDesc } from '../worlds/world';
import type { ShellState } from './mod';
import './shell.css';

const AXES = ['x', 'y', 'p'] as const;

interface Row {
  el: HTMLDivElement;
  label: HTMLElement;
  value: HTMLElement;
  fill: HTMLElement;
  shown: number;
}

function makeRow(doc: Document, axis: string): Row {
  const el = doc.createElement('div');
  el.className = 'hd-row';
  el.dataset.k = axis;
  const letter = doc.createElement('i');
  letter.textContent = axis.toUpperCase();
  const label = doc.createElement('u');
  const value = doc.createElement('em');
  value.textContent = '0.00';
  const bar = doc.createElement('span');
  bar.className = 'hd-bar';
  const fill = doc.createElement('s');
  bar.append(fill);
  el.append(letter, label, value, bar);
  return { el, label, value, fill, shown: 0 };
}

const signed = (v: number) => (v >= 0 ? '+' : '') + v.toFixed(2);

export class Hud {
  private view: ReturnType<Hud['mount']> | null = null;
  private world: WorldDesc | null = null;
  private worldChanged = false;
  private hold = false;
  private locked = false;
  private pinching = false;

  constructor(private readonly root: HTMLElement) {}

  private mount() {
    const doc = this.root.ownerDocument;
    const el = doc.createElement('div');
    el.id = 'hud';
    el.setAttribute('aria-hidden', 'true');
    const top = doc.createElement('div');
    top.className = 'hd-top';
    const worldName = doc.createElement('b');
    const chips = doc.createElement('span');
    const hold = doc.createElement('b');
    hold.textContent = 'HOLD';
    const lock = doc.createElement('b');
    lock.textContent = 'LOCK';
    const pinch = doc.createElement('b');
    pinch.textContent = 'P';
    hold.hidden = lock.hidden = pinch.hidden = true;
    const bpm = doc.createElement('i');
    bpm.style.fontStyle = 'normal';
    chips.append(hold, lock, pinch, bpm);
    top.append(worldName, chips);
    const rows = { x: makeRow(doc, 'x'), y: makeRow(doc, 'y'), p: makeRow(doc, 'p') };
    rows.x.el.classList.add('off');
    rows.y.el.classList.add('off');
    const raw = doc.createElement('div');
    raw.className = 'hd-raw';
    const readout = doc.createTextNode('');
    const protocol = doc.createElement('span');
    protocol.className = 'hd-proto';
    raw.append(readout, protocol);
    el.append(top, ...AXES.map((axis) => rows[axis].el), raw);
    this.root.append(el);
    return { el, worldName, hold, lock, pinch, bpm, rows, readout, protocol, pops: 0 };
  }

  show(world: WorldDesc): void {
    if (this.world === world) return;
    const view = this.view ??= this.mount();
    const [x, y, p] = world.hud.labels;
    view.worldName.textContent = world.name;
    view.rows.x.label.textContent = x || '-';
    view.rows.y.label.textContent = y || '-';
    view.rows.p.label.textContent = p || '-';
    this.worldChanged = this.world?.name !== world.name;
    this.world = world;
  }

  hide(): void {
    this.view?.el.remove();
    this.view = null;
    this.world = null;
    this.worldChanged = this.hold = this.locked = this.pinching = false;
  }

  frame(t: Telemetry, c: Controls, state?: ShellState): void {
    const view = this.view;
    if (!view || !this.world) return;
    const [x, y, p, tap] = this.world.hud.labels;
    const names = { x, y, p };
    const values = { x: c.x * 2 - 1, y: c.y * 2 - 1, p: c.pinch };
    const hold = state?.hold ?? false;
    const locked = state?.locked ?? false;
    const pinching = c.fp2 !== null;
    if (this.worldChanged) this.pop(view, view.rows.x, 'WORLD ' + this.world.name, true);
    if (hold !== this.hold) this.pop(view, view.rows.y, 'HOLD ' + (hold ? 'ON' : 'OFF'), true);
    if (locked !== this.locked) this.pop(view, view.rows.y, 'LOCK ' + (locked ? 'ON' : 'OFF'), true);
    if (pinching && !this.pinching && tap) this.pop(view, view.rows.p, 'TAP ' + tap, true);

    for (const axis of AXES) {
      const row = view.rows[axis];
      const name = names[axis];
      const v = values[axis];
      row.el.classList.toggle('off', axis === 'p' ? !name : !c.down);
      const formatted = axis === 'p' && !name ? '--' : signed(v);
      if (row.value.textContent !== formatted) row.value.textContent = formatted;
      row.fill.style.left = Math.min(50, 50 + v * 50) + '%';
      row.fill.style.width = Math.abs(v) * 50 + '%';
      if (this.worldChanged) {
        row.shown = v;
      } else if (name && Math.abs(v - row.shown) >= 0.25) {
        this.pop(view, row, signed(v - row.shown) + ' ' + name, false);
        row.shown = v;
      }
    }
    this.worldChanged = false;
    this.hold = hold;
    this.locked = locked;
    this.pinching = pinching;
    view.hold.hidden = !hold;
    view.lock.hidden = !locked;
    view.pinch.hidden = !pinching;
    const bpm = t.bpm > 0 ? String(t.bpm) : '';
    if (view.bpm.textContent !== bpm) view.bpm.textContent = bpm;
    const readout = this.world.hud.readout(t);
    const protocol = '\nproto v' + t.version;
    if (view.readout.data !== readout) view.readout.data = readout;
    if (view.protocol.textContent !== protocol) view.protocol.textContent = protocol;
  }

  private pop(view: ReturnType<Hud['mount']>, row: Row, message: string, event: boolean): void {
    if (view.pops > 8) return;
    view.pops++;
    const el = row.el.ownerDocument.createElement('div');
    el.className = event ? 'hd-pop ev' : 'hd-pop';
    el.textContent = message;
    el.addEventListener('animationend', () => {
      el.remove();
      view.pops--;
    }, { once: true });
    row.el.append(el);
  }
}
