export const SEED_VERSION = 2;

export function seedToStr(n: number): string {
  return (n >>> 0).toString(36);
}

export function strToSeed(t: string): number | null {
  if (!/^[0-9a-z]{1,7}$/.test(t)) return null;
  const seed = Number.parseInt(t, 36);
  return seed < 2 ** 32 ? seed : null;
}

export function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}
