import { describe, expect, it } from 'vitest';
import { LOCK_WINDOW_MS, LockGate } from './lock';

describe('LockGate', () => {
  it('passes attempts while unlocked', () => {
    const gate = new LockGate();

    expect(gate.attempt(1, 0)).toBe('pass');
  });

  it('restarts the window on a direction change and unlocks on a repeat', () => {
    const gate = new LockGate();
    gate.set(true);

    expect(gate.attempt(1, 0)).toBe('refused');
    expect(gate.attempt(-1, 500)).toBe('refused');
    expect(gate.attempt(-1, 1499)).toBe('unlocked');
    expect(gate.locked).toBe(false);
    expect(gate.attempt(-1, 1500)).toBe('pass');
  });

  it('refuses a repeat at the deadline and starts a fresh window', () => {
    const gate = new LockGate();
    gate.set(true);

    expect(LOCK_WINDOW_MS).toBe(1000);
    expect(gate.attempt(1, 0)).toBe('refused');
    expect(gate.attempt(1, 1000)).toBe('refused');
    expect(gate.attempt(1, 1999)).toBe('unlocked');
  });

  it('clears a pending attempt when set is called', () => {
    const gate = new LockGate();
    gate.set(true);
    expect(gate.attempt(1, 0)).toBe('refused');

    gate.set(true);
    expect(gate.attempt(1, 1)).toBe('refused');

    gate.set(false);
    expect(gate.attempt(1, 2)).toBe('pass');
  });
});
