import { describe, expect, it } from 'vitest';
import { readParams } from './params';

function storage(values: Record<string, string>): Pick<Storage, 'getItem'> {
  return { getItem: (key) => values[key] ?? null };
}

describe('readParams', () => {
  it.each(['abc', 'ABC'])('decodes versioned seed %s case-insensitively', (seed) => {
    expect(readParams(`?seed=${seed}&v=2`, null).seed).toBe(parseInt('abc', 36));
  });

  it.each(['?seed=ABC', '?seed=abc', '?seed=abc&v=1', '?seed=zzzzzzzz&v=2', '?seed=-1&v=2'])(
    'ignores unversioned or malformed seed in %s',
    (search) => {
      expect(readParams(search, null).seed).toBeNull();
    },
  );

  it('accepts skin names and defaults to amber for malformed names', () => {
    expect(readParams('?skin=debug', null).skin).toBe('debug');
    expect(readParams('?skin=../x', null).skin).toBe('amber');
  });

  it('uses defaults when storage is absent or blocked', () => {
    const denied = {
      getItem() {
        throw new Error('denied');
      },
    };
    const defaults = { seed: null, skin: 'amber', mod: true, hud: false };
    expect(readParams('', null)).toEqual(defaults);
    expect(readParams('', denied)).toEqual(defaults);
  });

  it('uses stored settings when the query flags are missing or invalid', () => {
    const saved = storage({ 'subversum.mod': '0', 'subversum.hud': '1' });
    expect(readParams('', saved)).toMatchObject({ mod: false, hud: true });
    expect(readParams('?mod=yes&hud=yes', saved)).toMatchObject({ mod: false, hud: true });
    expect(readParams('?hud=yes', null).hud).toBe(false);
  });

  it('gives explicit query flags priority over storage', () => {
    const off = storage({ 'subversum.mod': '0', 'subversum.hud': '0' });
    const on = storage({ 'subversum.mod': '1', 'subversum.hud': '1' });
    expect(readParams('?mod=1&hud=1', off)).toMatchObject({ mod: true, hud: true });
    expect(readParams('?mod=0&hud=0', on)).toMatchObject({ mod: false, hud: false });
  });
});
