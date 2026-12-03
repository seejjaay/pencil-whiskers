import { describe, expect, it } from 'vitest';
import { CONFIRM_FRAMES, DEFAULT_HANDS, HandTracks } from '../src/input/handTracks';
import { fakeHand } from './helpers/hands';

// 1000 x 1000 image: normalized 0.1 = 100 px palm
const W = 1000;
const H = 1000;
const LOST = 400;
const tracks = () => new HandTracks({ ...DEFAULT_HANDS }, () => LOST);
const ids = (out: { id: number }[]) => out.map((o) => o.id);

describe('hand tracks (co-op pen ids)', () => {
  it('gives the first hand pen 0 at once, and a second hand pen 1 once it has stayed a few frames', () => {
    const tr = tracks();
    expect(ids(tr.update([fakeHand(0.3, 0.5)], 0, W, H))).toEqual([0]);
    const seen: number[][] = [];
    for (let i = 1; i <= CONFIRM_FRAMES; i++) seen.push(ids(tr.update([fakeHand(0.3, 0.5), fakeHand(0.7, 0.5)], i * 40, W, H)));
    expect(seen[0]).toEqual([0]);
    expect(seen[CONFIRM_FRAMES - 1]).toEqual([0, 1]);
  });

  it('merges the same hand reported twice in one frame (the more confident detection wins)', () => {
    const tr = tracks();
    const real = { ...fakeHand(0.5, 0.5), score: 0.95 };
    const echo = { ...fakeHand(0.51, 0.505), score: 0.6 };
    const out = tr.update([echo, real], 0, W, H);
    expect(out).toHaveLength(1);
    expect(out[0].hand).toBe(real);
  });

  it('a ghost hand seen for a single frame never gets a pen, and does not hold one back', () => {
    const tr = tracks();
    tr.update([fakeHand(0.3, 0.5)], 0, W, H);
    // a one-frame ghost far enough away not to be merged
    expect(ids(tr.update([fakeHand(0.3, 0.5), fakeHand(0.6, 0.4)], 40, W, H))).toEqual([0]);
    expect(ids(tr.update([fakeHand(0.3, 0.5)], 80, W, H))).toEqual([0]);
    // a real second hand later still gets pen 1 (the ghost's id was freed)
    let last: number[] = [];
    for (let i = 3; i < 3 + CONFIRM_FRAMES; i++) last = ids(tr.update([fakeHand(0.3, 0.5), fakeHand(0.7, 0.5)], i * 40, W, H));
    expect(last).toEqual([0, 1]);
  });

  it('two hands arriving together with nothing tracked both get pens at once', () => {
    const tr = tracks();
    expect(ids(tr.update([fakeHand(0.3, 0.5), fakeHand(0.7, 0.5)], 0, W, H))).toEqual([0, 1]);
  });

  it('keeps each hand on its pen when the model reports them in the other order', () => {
    const tr = tracks();
    tr.update([fakeHand(0.3, 0.5), fakeHand(0.7, 0.5)], 0, W, H);
    const out = tr.update([fakeHand(0.72, 0.52), fakeHand(0.32, 0.48)], 40, W, H);
    expect(ids(out)).toEqual([1, 0]);
  });

  it('a hand that jumps further than the gate is a different hand', () => {
    const tr = tracks();
    tr.update([fakeHand(0.3, 0.5)], 0, W, H);
    // 3 palm sizes away in one frame (gate is 1.5): a new hand (on probation while pen 0 may
    // still return), so it gets pen 1, not pen 0's stroke
    let last: number[] = [];
    for (let i = 1; i <= CONFIRM_FRAMES; i++) last = ids(tr.update([fakeHand(0.6, 0.5)], i * 40, W, H));
    expect(last).toEqual([1]);
  });

  it('a hand that suddenly doubles in size is a different hand', () => {
    const tr = tracks();
    tr.update([fakeHand(0.5, 0.5, { size: 0.08 })], 0, W, H);
    let last: number[] = [];
    for (let i = 1; i <= CONFIRM_FRAMES; i++) last = ids(tr.update([fakeHand(0.5, 0.5, { size: 0.2 })], i * 40, W, H));
    expect(last).toEqual([1]);
  });

  it('remembers a briefly hidden hand, and frees its pen once it has been gone too long', () => {
    const tr = tracks();
    tr.update([fakeHand(0.3, 0.5)], 0, W, H);
    tr.update([], 100, W, H);
    // back within LOST at the same spot: same pen
    expect(ids(tr.update([fakeHand(0.3, 0.5)], 200, W, H))).toEqual([0]);
    tr.update([], 300, W, H);
    // gone longer than LOST: forgotten, so a hand far away gets the lowest free pen again
    expect(ids(tr.update([fakeHand(0.8, 0.2)], 300 + LOST + 50, W, H))).toEqual([0]);
  });

  it('a solo player who leaves and comes back stays pen 0 (pink)', () => {
    const tr = tracks();
    tr.update([fakeHand(0.3, 0.5)], 0, W, H);
    tr.update([], 50, W, H);
    expect(ids(tr.update([fakeHand(0.7, 0.3)], 50 + LOST + 50, W, H))).toEqual([0]);
  });
});
