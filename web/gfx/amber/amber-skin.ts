import type { Telemetry } from '../../audio/protocol';
import { REST_CONTROLS, type Controls, type Skin } from '../skin';
import './amber.css';

const SVG_NS = 'http://www.w3.org/2000/svg';
const VIEW_WIDTH = 390;
const VIEW_HEIGHT = 844;
const MAX_BARS = 32;
let nextSceneId = 0;

interface Bar {
  el: SVGPathElement;
  progress: number;
  strength: number;
}

const f1 = (value: number): string => value.toFixed(1);

function buildAmber(root: HTMLElement, reducedMotion: boolean, now: () => number) {
  const svg = root.ownerDocument.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'amber-scene');
  svg.setAttribute('viewBox', '-195 -422 390 844');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  svg.setAttribute('aria-hidden', 'true');

  function mk<K extends keyof SVGElementTagNameMap>(
    tag: K,
    attrs: Record<string, string | number> = {},
    parent: SVGElement = svg,
  ): SVGElementTagNameMap[K] {
    const element = root.ownerDocument.createElementNS(SVG_NS, tag);
    for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, String(value));
    parent.append(element);
    return element;
  }

  // Night drive: the grid bends toward the fingers and each note sends a bar down the road.
  const id = `amber-${nextSceneId++}`;
  const defs = mk('defs');
  function verticalGradient(name: string, stops: ReadonlyArray<readonly [number, string]>): string {
    const gradientId = `${id}-${name}`;
    const gradient = mk('linearGradient', { id: gradientId, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    for (const [offset, stopClass] of stops) mk('stop', { offset, class: stopClass }, gradient);
    return `url(#${gradientId})`;
  }

  const skyFill = verticalGradient('sky', [[0, 'nd-s0'], [0.6, 'nd-s1'], [1, 'nd-s2']]);
  const sunFill = verticalGradient('sun', [[0, 'nd-u0'], [1, 'nd-u1']]);
  const groundFill = verticalGradient('ground', [[0, 'nd-g0'], [1, 'nd-g1']]);
  const horizon = -90;
  const bottom = 430;
  const laneGradient = mk('linearGradient', {
    id: `${id}-lanes`, gradientUnits: 'userSpaceOnUse', x1: 0, y1: horizon, x2: 0, y2: bottom,
  }, defs);
  mk('stop', { offset: 0, class: 'nd-vs0', 'stop-color': '#fff', 'stop-opacity': 0 }, laneGradient);
  mk('stop', { offset: 1, class: 'nd-vs1', 'stop-color': '#fff', 'stop-opacity': 0 }, laneGradient);
  const mask = mk('mask', { id: `${id}-stripes` }, defs);
  mk('rect', { x: -300, y: -500, width: 600, height: 1000, fill: '#fff' }, mask);
  mk('rect', { x: -2000, y: -520, width: 4000, height: 520, fill: skyFill });
  const sun = mk('circle', { r: 130, fill: sunFill, mask: `url(#${id}-stripes)` });
  const stripes = Array.from({ length: 6 }, (_, j) =>
    mk('rect', { x: -300, width: 600, height: 3 + j * 2.4, fill: '#000' }, mask));
  const city = mk('path', { class: 'nd-city' });
  const windows = mk('path', {
    class: 'nd-win nd-wins', 'stroke-width': 2.4, 'stroke-linecap': 'round', fill: 'none',
  });
  const ground = mk('rect', { x: -2000, width: 4000, height: 2000, fill: groundFill });
  const glow = [0, 1, 2].map(n => mk('path', {
    class: 'nd-glow', 'stroke-opacity': (0.12 + 0.1 * n).toFixed(2),
  }));
  const core = [0, 1, 2].map(n => mk('path', {
    class: 'nd-core', 'stroke-opacity': (0.3 + 0.3 * n).toFixed(2), 'stroke-width': f1(0.8 + 0.5 * n),
  }));
  const lanes = mk('path', { class: 'nd-v', stroke: `url(#${id}-lanes)` });
  const bars: Bar[] = [];

  // Build the skyline once around x = 0 and shift it with the vanishing point.
  const rnd = (min: number, max: number): number => min + Math.random() * (max - min);
  let cityPath = 'M-420 0';
  let windowPath = '';
  for (let x = -420; x < 420;) {
    const w = rnd(14, 34);
    const h = rnd(10, 70) * (Math.abs(x) < 150 ? 1 : 1.5);
    cityPath += `L${x} ${-h}L${x + w} ${-h}`;
    if (Math.random() < 0.5) windowPath += `M${f1(x + w * 0.4)} ${f1(-h * rnd(0.2, 0.9))}h0`;
    x += w;
  }
  city.setAttribute('d', cityPath + 'L420 0Z');
  windows.setAttribute('d', windowPath);

  let vx = 0;
  let hy = horizon;
  let phase = 0;
  let smoothX = 0.5;
  let smoothY = 0.5;
  let kick = 0;
  let secondFinger = false;
  let lastDraw = now();
  let pendingDt = 0;

  function roadLine(y: number): string {
    const half = 14 + (y - hy) * 2.6;
    return `M${f1(vx - half)} ${f1(y)}H${f1(vx + half)}`;
  }

  function draw(dt: number, env: number, zh: number, c: Controls): void {
    let targetX = vx * 0.97;
    let targetY = horizon + (hy - horizon) * 0.97;
    if (c.down && c.fp) {
      const width = root.clientWidth;
      const height = root.clientHeight;
      const scale = Math.max(width / VIEW_WIDTH, height / VIEW_HEIGHT) || 1;
      const fingerX = c.fp2 ? (c.fp.x + c.fp2.x) / 2 : c.fp.x;
      targetX = ((fingerX * width - width / 2) / scale) * 0.55;
      targetY = horizon + ((c.fp.y * height - height / 2) / scale) * 0.12;
    }
    const follow = Math.min(1, dt * 4);
    vx += (targetX - vx) * follow;
    hy += (targetY - hy) * follow;

    sun.setAttribute('cx', f1(vx * 0.6));
    sun.setAttribute('cy', f1(hy - 6));
    sun.setAttribute('r', f1(130 * (1 + 0.025 * kick + 0.02 * env + 0.1 * zh)));
    stripes.forEach((stripe, j) => {
      stripe.setAttribute('y', f1(hy - 60 + j * 17 + (3 + 18 * smoothY + 9 * zh) * Math.sin(phase * 0.6 + j)));
    });
    const skylinePosition = `translate(${f1(vx * 0.35)} ${f1(hy + 1)})`;
    city.setAttribute('transform', skylinePosition);
    windows.setAttribute('transform', skylinePosition);
    ground.setAttribute('y', f1(hy));

    laneGradient.setAttribute('y1', f1(hy));
    const rows = ['', '', ''];
    const rowCount = 13;
    for (let i = 0; i < rowCount; i++) {
      const f = ((i + phase) % rowCount) / rowCount;
      const y = hy + (bottom - hy) * f * f * f;
      const band = f < 0.34 ? 0 : f < 0.67 ? 1 : 2;
      rows[band] += roadLine(y);
    }
    for (let n = 0; n < rows.length; n++) {
      glow[n].setAttribute('stroke-opacity', Math.min(0.6, (0.12 + 0.1 * n) * (0.4 + 1.4 * smoothX)).toFixed(2));
      core[n].setAttribute('stroke-opacity', Math.min(1, (0.3 + 0.3 * n) * (0.5 + smoothX) * (1 + 0.4 * zh)).toFixed(2));
      glow[n].setAttribute('d', rows[n]);
      core[n].setAttribute('d', rows[n]);
    }

    let lanePath = '';
    for (let k = -8; k <= 8; k++) {
      const end = `${f1(vx + k * 95 * (1 + 0.35 * c.pinch))} ${bottom}`;
      lanePath += `M${f1(vx)} ${f1(hy)}L${end}L${end}`;
    }
    lanes.setAttribute('d', lanePath);

    for (let q = bars.length - 1; q >= 0; q--) {
      const bar = bars[q];
      bar.progress += dt * (0.55 + 0.5 * bar.strength);
      const f = bar.progress;
      if (f >= 1) {
        bar.el.remove();
        bars.splice(q, 1);
        continue;
      }
      const y = hy + (bottom - hy) * f * f * f;
      bar.el.setAttribute('d', roadLine(y));
      bar.el.setAttribute('stroke-width', f1(1 + 4 * f * bar.strength));
      bar.el.setAttribute('stroke-opacity', (0.95 * Math.min(1, f * 4) * (1 - f * 0.3)).toFixed(2));
    }
  }

  function addBar(strength: number): void {
    if (bars.length >= MAX_BARS) bars.shift()?.el.remove();
    bars.push({ el: mk('path', { class: 'nd-p', d: '' }), progress: 0, strength });
  }

  draw(0, 0, 0, REST_CONTROLS);
  root.prepend(svg);
  root.dataset.skin = 'amber';

  return {
    frame(dt: number, t: Telemetry, c: Controls): void {
      if (reducedMotion) return;
      secondFinger = c.fp2 !== null;
      kick *= Math.exp(-dt / 0.2);
      pendingDt += dt;
      const time = now();
      // Music always plays in 3a, so use legacy's 16 ms active threshold.
      if (time - lastDraw < 16) return;
      lastDraw = time;
      const drawDt = Math.min(0.1, pendingDt);
      pendingDt = 0;
      phase += drawDt * (0.5 + 1.8 * t.gateEnv + 1.2 * kick) * (1 + 0.6 * t.zh) * t.activity;
      const smooth = Math.min(1, drawDt * 6);
      smoothX += (c.x - smoothX) * smooth;
      smoothY += (c.y - smoothY) * smooth;
      draw(drawDt, t.gateEnv, t.zh, c);
    },
    note(velocity: number): void {
      if (reducedMotion) return;
      kick = Math.min(1.4, 0.5 + 0.8 * velocity);
      addBar(0.5 + 0.5 * velocity + (secondFinger ? 0.4 : 0));
    },
    pTap(): void {
      if (!reducedMotion) addBar(2);
    },
    dispose(): void {
      svg.remove();
      if (root.dataset.skin === 'amber') delete root.dataset.skin;
    },
  };
}

export class AmberSkin implements Skin {
  private readonly reducedMotion: boolean;
  private readonly now: () => number;
  private scene: ReturnType<typeof buildAmber> | null = null;

  constructor(opts: { reducedMotion?: boolean; now?: () => number } = {}) {
    this.reducedMotion = opts.reducedMotion ?? globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.now = opts.now ?? (() => performance.now());
  }

  mount(root: HTMLElement): void {
    this.dispose();
    this.scene = buildAmber(root, this.reducedMotion, this.now);
  }

  frame(dt: number, t: Telemetry, c: Controls): void {
    this.scene?.frame(dt, t, c);
  }

  note(_index: number, velocity: number): void {
    this.scene?.note(velocity);
  }

  pTap(): void {
    this.scene?.pTap();
  }

  dispose(): void {
    this.scene?.dispose();
    this.scene = null;
  }
}
