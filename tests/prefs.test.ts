import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, applyPrefs, changedPrefs, type Prefs } from '../src/prefs';

describe('player prefs', () => {
  it('saves only what differs from the defaults', () => {
    const p: Prefs = { ...DEFAULT_PREFS };
    expect(changedPrefs(p)).toEqual({});
    p.sound = false;
    p.tint = 0.1;
    expect(changedPrefs(p)).toEqual({ sound: false, tint: 0.1 });
  });

  it('round-trips and clamps tint; ignores junk', () => {
    const p: Prefs = { ...DEFAULT_PREFS };
    applyPrefs(p, { sound: false, shake: 'nope', tint: 9 });
    expect(p).toEqual({ sound: false, shake: DEFAULT_PREFS.shake, tint: 0.6, hearts: DEFAULT_PREFS.hearts, cat: DEFAULT_PREFS.cat, difficulty: DEFAULT_PREFS.difficulty });
    applyPrefs(p, null);
    applyPrefs(p, 'x');
    expect(p.sound).toBe(false);
  });

  it('keeps lives a whole number from 1 to 5', () => {
    const p: Prefs = { ...DEFAULT_PREFS };
    applyPrefs(p, { hearts: 3 });
    expect(p.hearts).toBe(3);
    applyPrefs(p, { hearts: 99 });
    expect(p.hearts).toBe(5);
    applyPrefs(p, { hearts: -4 });
    expect(p.hearts).toBe(1);
    applyPrefs(p, { hearts: 2.6 });
    expect(p.hearts).toBe(3);
    applyPrefs(p, { hearts: 'lots' });
    expect(p.hearts).toBe(3);
    expect(changedPrefs(p)).toEqual({ hearts: 3 });
  });

  it('keeps the picked cat only if it is one of the four', () => {
    const p: Prefs = { ...DEFAULT_PREFS };
    expect(p.cat).toBe('bailey');
    applyPrefs(p, { cat: 'beanie' });
    expect(p.cat).toBe('beanie');
    applyPrefs(p, { cat: 'garfield' });
    expect(p.cat).toBe('beanie');
    expect(changedPrefs(p)).toEqual({ cat: 'beanie' });
  });

  it('keeps difficulty to easy, medium or hard', () => {
    const p: Prefs = { ...DEFAULT_PREFS };
    expect(p.difficulty).toBe('easy');
    applyPrefs(p, { difficulty: 'hard' });
    expect(p.difficulty).toBe('hard');
    applyPrefs(p, { difficulty: 'nightmare' });
    expect(p.difficulty).toBe('hard');
    expect(changedPrefs(p)).toEqual({ difficulty: 'hard' });
  });
});
