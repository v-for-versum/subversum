import type { Telemetry } from '../audio/protocol';

/** Position normalized to the viewport, with y growing downwards. */
export interface Finger { x: number; y: number }

export interface Controls {
  // Gesture axes (y grows upwards), hold time in seconds, and bipolar pinch.
  x: number;
  y: number;
  z: number;
  pinch: number;
  down: boolean; // First finger touching the screen.
  fp: Finger | null;
  fp2: Finger | null;
}

export const REST_CONTROLS: Controls = {
  x: 0.5, y: 0.5, z: 0, pinch: 0, down: false, fp: null, fp2: null,
};

/** A skin only draws; it never touches audio. */
export interface Skin {
  mount(root: HTMLElement): void;
  frame(dt: number, t: Telemetry, c: Controls): void;
  note(index: number, velocity: number): void;
  pTap(): void;
  dispose(): void;
}
