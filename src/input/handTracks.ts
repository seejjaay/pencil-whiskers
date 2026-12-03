import { LM, type HandFrame } from '../tracking/protocol';

/**
 * Co-op hands: MediaPipe reports every hand in view, but in no stable order, so this gives each
 * hand a persistent id (its pen) from frame to frame.
 *
 * A hand is matched to an existing track by its palm centre (wrist + middle-finger base, in
 * image px), within `gate` x its palm size, and only if its palm size is similar (a hand doesn't
 * halve or double in one frame). Closest pairs are matched first. Anything left over starts a new
 * track; a track unseen for `lostMs` is forgotten (keep that longer than the pen's lost grace, so
 * its stroke has ended before the id can go to another hand). If two hands cross and can't be told
 * apart, a track is broken (one stroke ends) rather than two hands' strokes being joined.
 *
 * Against flicker: with several hands allowed, the model now and then reports one real hand twice
 * for a frame. Near-identical detections are merged (the more confident one wins), and a new hand
 * has to be seen for CONFIRM_FRAMES frames in a row before it gets a pen, unless no other hand is
 * being tracked (so a solo player's hand still appears at once).
 */
export interface HandParams {
  /** Most hands tracked at once (each can draw). Applies when the hand model loads (reload). */
  maxHands: number;
  /** How far a palm may move between frames and still be the same hand, in palm sizes. */
  gate: number;
}

export const DEFAULT_HANDS: HandParams = { maxHands: 4, gate: 1.5 };

/** Palm size may change by at most this factor between frames. */
const SIZE_RATIO = 1.6;
/** Two detections whose palms are closer than this (in palm sizes) are one hand seen twice. */
const DUPLICATE = 0.6;
/** Frames in a row a new hand must be seen before it gets a pen (when another hand is tracked). */
export const CONFIRM_FRAMES = 3;

export interface TrackedHand {
  /** Stable for as long as this hand stays in view. Used as the pen id: the lowest free slot,
   *  so a solo player is always pen 0 (pink), even after leaving the frame and coming back. */
  id: number;
  hand: HandFrame;
}

interface Track {
  id: number;
  x: number;
  y: number;
  size: number;
  seenAt: number;
  /** Frames in a row this hand has been seen. */
  hits: number;
  /** Has a pen: survived probation (or arrived when no other hand was tracked). */
  confirmed: boolean;
}

export interface Palm {
  x: number;
  y: number;
  size: number;
}

/** Palm centre and size in image pixels (so a 16:9 frame doesn't stretch distances). */
export function palmOf(lm: ArrayLike<number>, imgW: number, imgH: number): Palm {
  const w = LM.WRIST * 3;
  const m = LM.MIDDLE_MCP * 3;
  const wx = lm[w] * imgW;
  const wy = lm[w + 1] * imgH;
  const mx = lm[m] * imgW;
  const my = lm[m + 1] * imgH;
  return { x: (wx + mx) / 2, y: (wy + my) / 2, size: Math.hypot(mx - wx, my - wy) };
}

/** Indexes of detections that repeat another, more confident detection of the same hand. */
function duplicates(hands: readonly HandFrame[], palms: readonly Palm[]): Set<number> {
  const out = new Set<number>();
  for (let i = 0; i < palms.length; i++) {
    for (let j = i + 1; j < palms.length; j++) {
      if (out.has(i) || out.has(j)) continue;
      const a = palms[i];
      const b = palms[j];
      const ratio = a.size / b.size;
      if (!(ratio <= SIZE_RATIO && ratio >= 1 / SIZE_RATIO)) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) < DUPLICATE * Math.max(a.size, b.size)) out.add(hands[j].score > hands[i].score ? i : j);
    }
  }
  return out;
}

export class HandTracks {
  private tracks: Track[] = [];

  constructor(
    private readonly params: HandParams,
    /** Forget a track after this long unseen (ms). */
    private readonly lostMs: () => number,
  ) {}

  update(hands: readonly HandFrame[], t: number, imgW: number, imgH: number): TrackedHand[] {
    const lost = this.lostMs();
    this.tracks = this.tracks.filter((tr) => t - tr.seenAt <= lost);
    const palms = hands.map((h) => palmOf(h.landmarks, imgW, imgH));
    const dropped = duplicates(hands, palms);
    const anyConfirmed = this.tracks.some((tr) => tr.confirmed);

    // every acceptable (hand, track) pair, closest first
    const pairs: { h: number; k: number; d: number }[] = [];
    palms.forEach((p, h) => {
      if (!(p.size > 0) || dropped.has(h)) return;
      this.tracks.forEach((tr, k) => {
        const ratio = p.size / tr.size;
        if (ratio > SIZE_RATIO || ratio < 1 / SIZE_RATIO) return;
        const d = Math.hypot(p.x - tr.x, p.y - tr.y);
        if (d <= this.params.gate * Math.max(p.size, tr.size)) pairs.push({ h, k, d });
      });
    });
    pairs.sort((a, b) => a.d - b.d);

    const handTrack = new Map<number, Track>();
    const usedTracks = new Set<number>();
    for (const { h, k } of pairs) {
      if (handTrack.has(h) || usedTracks.has(k)) continue;
      handTrack.set(h, this.tracks[k]);
      usedTracks.add(k);
    }

    // a hand on probation that missed a frame was a ghost: forget it (and free its id)
    this.tracks = this.tracks.filter((tr, k) => tr.confirmed || usedTracks.has(k));

    const out: TrackedHand[] = [];
    palms.forEach((p, h) => {
      if (!(p.size > 0) || dropped.has(h)) return;
      let tr = handTrack.get(h);
      if (!tr) {
        tr = { id: this.freeId(), x: p.x, y: p.y, size: p.size, seenAt: t, hits: 0, confirmed: !anyConfirmed };
        this.tracks.push(tr);
      }
      tr.x = p.x;
      tr.y = p.y;
      tr.size = p.size;
      tr.hits++;
      tr.seenAt = t;
      if (tr.hits >= CONFIRM_FRAMES) tr.confirmed = true;
      if (tr.confirmed) out.push({ id: tr.id, hand: hands[h] });
    });
    return out;
  }

  private freeId(): number {
    let id = 0;
    while (this.tracks.some((tr) => tr.id === id)) id++;
    return id;
  }

  reset(): void {
    this.tracks = [];
  }
}
