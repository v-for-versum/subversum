import type { Telemetry } from '../audio/protocol';
import './shell.css';

export type FanAction = 'hold' | 'lock' | 'share';

const KEY_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
// Indices match the engine's legacy-ordered SCALES.
const SCALE_NAMES = ['major', 'minor', 'dorian', 'lydian', 'mixolydian', 'min penta', 'maj penta'];
const ACTIONS: readonly FanAction[] = ['hold', 'lock', 'share'];
const ARC_SLOP = 18;
const CUT_MARGIN = 0.05;

function svgElement<K extends keyof SVGElementTagNameMap>(
  parent: Element,
  tag: K,
  attrs: Record<string, string>,
): SVGElementTagNameMap[K] {
  const el = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  parent.append(el);
  return el;
}

function makeSector(svg: SVGSVGElement, action: FanAction, id: string, label: string, path: string): SVGGElement {
  const sector = svgElement(svg, 'g', {
    class: 'fan-sec', id, 'data-act': action, role: 'button', 'aria-label': label,
  });
  svgElement(sector, 'path', { class: 'sec', d: path });
  return sector;
}

export class FanView {
  private readonly panel: HTMLDivElement;
  private readonly bpm: HTMLElement;
  private readonly key: HTMLSpanElement;
  private readonly tip: HTMLDivElement;
  private readonly arc: HTMLDivElement;
  private readonly sectors: Record<FanAction, SVGGElement>;

  constructor(root: HTMLElement) {
    const doc = root.ownerDocument;
    this.panel = doc.createElement('div');
    this.panel.id = 'fan';
    this.panel.setAttribute('aria-hidden', 'true');

    const top = doc.createElement('div');
    top.className = 'fan-top';
    this.bpm = doc.createElement('b');
    this.bpm.id = 'fanBpm';
    this.bpm.textContent = '—';
    const unit = doc.createElement('i');
    unit.textContent = 'BPM';
    this.key = doc.createElement('span');
    this.key.id = 'fanKey';
    top.append(this.bpm, unit, this.key);

    this.tip = doc.createElement('div');
    this.tip.className = 'fan-tip';
    this.tip.id = 'fanTip';
    this.arc = doc.createElement('div');
    this.arc.className = 'fan-arc';
    this.panel.append(top, this.tip, this.arc);

    const svg = svgElement(this.arc, 'svg', {
      class: 'fan-svg', viewBox: '0 0 200 100', role: 'group', 'aria-label': 'Quick actions',
    });
    const hold = makeSector(svg, 'hold', 'fanHold', 'Hold', 'M100 100L0 100A100 100 0 0 1 50 13.40Z');
    const holdIcon = svgElement(hold, 'g', { class: 'ico', transform: 'translate(34.3 57)' });
    svgElement(holdIcon, 'circle', { cx: '12', cy: '12', r: '10', 'stroke-dasharray': '2 3.2' });
    svgElement(holdIcon, 'circle', { cx: '12', cy: '12', r: '5.8' });
    svgElement(holdIcon, 'circle', { class: 'dot', cx: '12', cy: '12', r: '2.2' });

    const lock = makeSector(svg, 'lock', 'fanLock', 'Lock patch', 'M100 100L50 13.40A100 100 0 0 1 150 13.40Z');
    const lockIcon = svgElement(lock, 'g', { class: 'ico', transform: 'translate(88 26)' });
    svgElement(lockIcon, 'rect', { x: '5', y: '11', width: '14', height: '10', rx: '2' });
    svgElement(lockIcon, 'path', { class: 'shut', d: 'M8 11V8a4 4 0 0 1 8 0v3' });
    svgElement(lockIcon, 'path', { class: 'open', d: 'M8 11V8a4 4 0 0 1 7.6-1.7' });

    const share = makeSector(svg, 'share', 'fanShare', 'Share link', 'M100 100L150 13.40A100 100 0 0 1 200 100Z');
    const shareIcon = svgElement(share, 'g', { class: 'ico', transform: 'translate(141.7 57)' });
    svgElement(shareIcon, 'path', { d: 'M12 15V4 M8 8l4-4 4 4 M5 13v6h14v-6' });

    this.sectors = { hold, lock, share };
    this.setState({ hold: false, lock: false });
    root.append(this.panel);
  }

  get isOpen(): boolean {
    return this.panel.classList.contains('open');
  }

  open(): void {
    this.panel.classList.add('open');
    this.panel.setAttribute('aria-hidden', 'false');
  }

  close(): void {
    this.panel.classList.remove('open');
    this.panel.setAttribute('aria-hidden', 'true');
    this.highlight(null);
  }

  hover(x: number, y: number): FanAction | null {
    const { dx, dy, radius } = this.arcPoint(x, y);
    let action: FanAction | null = null;
    if (this.isOpen && dy >= 0 && Math.hypot(dx, dy) <= radius + ARC_SLOP) {
      const position = (Math.PI - Math.atan2(dy, dx)) / (Math.PI / ACTIONS.length);
      const index = Math.min(ACTIONS.length - 1, Math.floor(position));
      const fraction = position - index;
      const onCut = (fraction < CUT_MARGIN && index > 0)
        || (fraction > 1 - CUT_MARGIN && index < ACTIONS.length - 1);
      if (!onCut) action = ACTIONS[index];
    }
    this.highlight(action);
    return action;
  }

  leftArc(x: number, y: number): boolean {
    const { dx, dy, radius } = this.arcPoint(x, y);
    return Math.hypot(dx, dy) > radius + ARC_SLOP;
  }

  setState(s: { hold: boolean; lock: boolean }): void {
    for (const action of ['hold', 'lock'] as const) {
      this.sectors[action].classList.toggle('on', s[action]);
      this.sectors[action].setAttribute('aria-pressed', String(s[action]));
    }
  }

  fill(t: Telemetry): void {
    this.bpm.textContent = Number.isInteger(t.bpm) ? String(t.bpm) : t.bpm.toFixed(1);
    const key = KEY_NAMES[t.root];
    const scale = SCALE_NAMES[t.scale];
    this.key.textContent = key && scale ? key + ' ' + scale : '';
  }

  private arcPoint(x: number, y: number): { dx: number; dy: number; radius: number } {
    const rect = this.arc.getBoundingClientRect();
    return { dx: x - (rect.left + rect.width / 2), dy: rect.bottom - y, radius: rect.height };
  }

  private highlight(action: FanAction | null): void {
    for (const item of ACTIONS) this.sectors[item].classList.toggle('hot', item === action);
    switch (action) {
      case 'hold':
        this.tip.textContent = this.sectors.hold.classList.contains('on') ? 'hold off' : 'hold on';
        break;
      case 'lock':
        this.tip.textContent = this.sectors.lock.classList.contains('on') ? 'unlock patch' : 'lock patch';
        break;
      case 'share':
        this.tip.textContent = 'share link';
        break;
      case null:
        this.tip.textContent = '';
    }
  }
}
