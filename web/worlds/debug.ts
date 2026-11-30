import { DebugSkin } from '../gfx/debug-skin';
import { amber } from './amber';
import type { WorldDesc } from './world';

export const debug: WorldDesc = {
  ...amber,
  name: 'debug',
  inSwipe: false,
  skin: () => new DebugSkin(),
};
