import { AmberSkin } from '../gfx/amber/amber-skin';
import type { WorldDesc } from './world';

export const amber: WorldDesc = {
  id: 0,
  name: 'amber',
  inSwipe: true,
  skin: () => new AmberSkin(),
  mod: {
    x: ['gate', 'pluck', 'ring'],
    y: ['timbre', 'pure', 'fold'],
    p: ['fm ratio', 'pure', 'bell'],
    pt: 'accent',
    z: ['ring', 'longer'],
  },
  hud: {
    labels: ['GATE', 'TIMBRE', 'FM RATIO', 'ACCENT'],
    readout: (t) => `DEC x${t.dec.toFixed(2)}  CUT x${t.cut.toFixed(2)}\nFM  x${t.fm.toFixed(2)}  FOLD x${t.fold.toFixed(2)}`,
  },
};
