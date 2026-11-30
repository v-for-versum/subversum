import type { Telemetry } from '../audio/protocol';
import type { Skin } from '../gfx/skin';

export interface WorldDesc {
  id: number;
  name: string;
  inSwipe: boolean;
  skin(): Skin;
  mod: {
    x: [string, string, string];
    y: [string, string, string];
    p: string[];
    pt: string;
    z: [string, string];
  };
  hud: {
    labels: [string, string, string, string];
    readout(t: Telemetry): string;
  };
}
