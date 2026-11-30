import { SEED_VERSION, strToSeed } from './seed';

export interface AppParams {
  seed: number | null;
  skin: string;
  mod: boolean;
  hud: boolean;
}

export function readParams(search: string, storage: Pick<Storage, 'getItem'> | null): AppParams {
  const params = new URLSearchParams(search);
  const seed = params.get('seed');
  const skin = params.get('skin');

  function readFlag(name: 'mod' | 'hud', defaultValue: boolean): boolean {
    const value = params.get(name);
    if (value === '0' || value === '1') return value === '1';

    try {
      const saved = storage?.getItem(`subversum.${name}`);
      if (saved === '0' || saved === '1') return saved === '1';
    } catch {
      // Storage can be blocked by the browser.
    }
    return defaultValue;
  }

  return {
    seed: seed !== null && params.get('v') === String(SEED_VERSION) ? strToSeed(seed.toLowerCase()) : null,
    skin: skin !== null && /^[a-z]{1,16}$/.test(skin) ? skin : 'amber',
    mod: readFlag('mod', true),
    hud: readFlag('hud', false),
  };
}
