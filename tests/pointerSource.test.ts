import { describe, expect, it } from 'vitest';
import { DEFAULT_HANDS } from '../src/input/handTracks';
import { DEFAULT_ONE_EURO } from '../src/input/oneEuro';
import { DEFAULT_PEN } from '../src/input/pinch';
import { CameraPointerSource } from '../src/input/pointerSource';
import type { PointerSample } from '../src/input/strokes';
import type { HandFrame } from '../src/tracking/protocol';
import type { TrackResult } from '../src/tracking/trackerClient';
import { fakeHand } from './helpers/hands';

function setup() {
  const listeners = new Set<(r: TrackResult) => void>();
  const src = new CameraPointerSource(
    { listeners },
    () => (nx: number, ny: number) => ({ x: nx * 1000, y: ny * 1000 }),
    () => ({ width: 1000, height: 1000 }),
    { ...DEFAULT_ONE_EURO },
    { ...DEFAULT_PEN },
    { ...DEFAULT_HANDS },
  );
  let id = 0;
  // frame times start at the real clock: cursors() hides anything older than 300 ms
  const base = performance.now();
  const feed = (t: number, hands: HandFrame[]) => {
    for (const fn of listeners) fn({ hands, receivedAt: base + t, frameTime: base + t, frameId: id++ });
  };
  return { src, feed, base };
}

const byPen = (samples: PointerSample[], pen: number) => samples.filter((s) => (s.pen ?? 0) === pen);

describe('camera pointer source (co-op: one pen per hand)', () => {
  it('two pinching hands draw two independent pens', () => {
    const { src, feed } = setup();
    for (let i = 0; i < 10; i++) {
      // left hand pinches the whole time; right hand only pinches for the first 5 frames
      feed(i * 40, [fakeHand(0.3, 0.5 + i * 0.005, { pinched: true }), fakeHand(0.7, 0.5 - i * 0.005, { pinched: i < 5 })]);
    }
    const out = src.drain();
    const a = byPen(out, 0);
    const b = byPen(out, 1);
    expect(a.length).toBeGreaterThan(0);
    expect(b.length).toBeGreaterThan(0);
    expect(a.every((s) => s.down)).toBe(true);
    expect(a.every((s) => s.x < 500)).toBe(true);
    expect(b.every((s) => s.x > 500)).toBe(true);
    // the right hand opened: its pen lifted (after the release hold), the left one never did
    expect(b.some((s) => !s.down && s.end === 'release')).toBe(true);
    expect(src.cursors().map((c) => c.pen).sort()).toEqual([0, 1]);
  });

  it('a second hand never moves the first hand’s pen (the old "stolen cursor" bug)', () => {
    const { src, feed } = setup();
    for (let i = 0; i < 6; i++) feed(i * 40, [fakeHand(0.3, 0.5, { pinched: true })]);
    // someone else's pinched-looking hand comes into view on the far side
    for (let i = 6; i < 12; i++) feed(i * 40, [fakeHand(0.85, 0.2, { pinched: true }), fakeHand(0.3, 0.5, { pinched: true })]);
    const a = byPen(src.drain(), 0);
    expect(a.every((s) => s.x < 400 && s.down)).toBe(true);
  });

  it('a hand that leaves mid-stroke ends only its own stroke, as lost', () => {
    const { src, feed, base } = setup();
    for (let i = 0; i < 5; i++) feed(i * 40, [fakeHand(0.3, 0.5, { pinched: true }), fakeHand(0.7, 0.5, { pinched: true })]);
    // the right hand leaves; keep the left one drawing past the lost grace (250 ms)
    for (let i = 5; i < 15; i++) feed(i * 40, [fakeHand(0.3, 0.5, { pinched: true })]);
    const out = src.drain();
    const b = byPen(out, 1);
    expect(b[b.length - 1]).toMatchObject({ down: false, end: 'lost' });
    const a = byPen(out, 0);
    expect(a.every((s) => s.down)).toBe(true);
    expect(a[a.length - 1].t).toBe(base + 14 * 40);
  });

  it('slow tracking frames do not blink the cursor off between results', () => {
    const { src, feed } = setup();
    // results 350 ms apart (slower than the 300 ms staleness window)
    for (let i = 0; i < 4; i++) {
      feed(i * 350, [fakeHand(0.3, 0.5)]);
      expect(src.cursors().map((c) => c.pen)).toEqual([0]);
    }
  });

  it('a hand that has left loses its cursor once newer results arrive without it', () => {
    const { src, feed } = setup();
    feed(0, [fakeHand(0.3, 0.5)]);
    for (let i = 1; i <= 10; i++) feed(i * 40, []);
    expect(src.cursors()).toEqual([]);
  });
});
