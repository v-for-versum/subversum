import { amber } from './amber';
import { debug } from './debug';
import type { WorldDesc } from './world';

export const WORLDS: readonly WorldDesc[] = [amber, debug];

export function resolveWorld(name: string): WorldDesc {
  return WORLDS.find((w) => w.name === name) ?? amber;
}

export function swipeWorlds(): readonly WorldDesc[] {
  return WORLDS.filter((w) => w.inSwipe);
}

export function swipeNeighbor(current: string, dir: 1 | -1): WorldDesc | null {
  const worlds = swipeWorlds();
  const i = worlds.findIndex((w) => w.name === current);
  return i < 0 ? null : worlds[i + dir] ?? null;
}
