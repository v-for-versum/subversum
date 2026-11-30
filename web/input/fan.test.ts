import { describe, expect, it } from 'vitest';
import { DiveDetector, StripGesture, stripTop } from './fan';

describe('fan strip', () => {
  it('includes the bottom safe area', () => {
    expect(stripTop(844, 34)).toBe(714);
  });

  it('opens past 16 px and arms at 36 px', () => {
    const gesture = new StripGesture(100, 800);
    gesture.move(100, 790);
    expect(gesture.open).toBe(false);
    gesture.move(100, 784);
    expect(gesture.open).toBe(false);
    gesture.move(110, 785);
    expect(gesture.open).toBe(true);
    expect(gesture.armed).toBe(false);
    gesture.move(100, 764);
    expect(gesture.armed).toBe(true);
    gesture.move(100, 800);
    expect(gesture.armed).toBe(true);
  });

  it('ignores downward movement from a closed strip', () => {
    const gesture = new StripGesture(100, 800);
    gesture.move(100, 820);
    expect(gesture.open).toBe(false);
  });
});

describe('fan dive', () => {
  it('detects a fast dive only once the finger reaches the strip', () => {
    const dive = new DiveDetector();
    dive.push(0, 600);
    dive.push(80, 700);
    expect(dive.dived(700, 714)).toBe(false);
    dive.push(100, 720);
    expect(dive.dived(720, 714)).toBe(true);
  });

  it('rejects a slow descent even when the last two samples span the window', () => {
    const dive = new DiveDetector();
    dive.push(0, 640);
    dive.push(400, 720);
    expect(dive.dived(720, 714)).toBe(false);
  });

  it('keeps the last two samples even when they span the window', () => {
    const dive = new DiveDetector();
    dive.push(0, 600);
    dive.push(150, 720);
    expect(dive.dived(720, 714)).toBe(true);
  });

  it('uses recent samples when older history can be dropped', () => {
    const dive = new DiveDetector();
    dive.push(0, 600);
    dive.push(200, 640);
    dive.push(280, 720);
    expect(dive.dived(720, 714)).toBe(true);
  });
});
