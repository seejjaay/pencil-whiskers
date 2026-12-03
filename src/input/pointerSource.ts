import type { TrackResult, TrackerClient } from '../tracking/trackerClient';
import type { CoverMap } from '../view/coverMap';
import { OneEuro2D, type OneEuroParams } from './oneEuro';
import { HandTracks, type HandParams } from './handTracks';
import { PenState, pinchPoint, pinchRatio, type PenParams } from './pinch';
import type { PointerSample, StrokeEnd } from './strokes';

export interface CursorState {
  x: number;
  y: number;
  down: boolean;
  /** performance.now() of the observation behind this position. */
  t: number;
}

/** A cursor and which pen it belongs to (camera: one pen per hand; mouse: always pen 0). */
export interface PenCursor extends CursorState {
  pen: number;
}

/**
 * Input abstraction. Everything is in player space: mirrored screen CSS px, exactly what
 * the player sees, so strokes are recorded and matched in the same frame they are drawn.
 * Samples carry a pen id: in camera mode every hand in view is its own pen (co-op).
 */
export interface PointerSource {
  readonly kind: 'camera' | 'mouse';
  /** All samples since the last call, oldest first. Feed each pen's to its own StrokeRecorder. */
  drain(): PointerSample[];
  /** Where to draw cursors now (empty when there is nothing to show). */
  cursors(): PenCursor[];
  /** Forget any in-progress pen state (e.g. on mode switch). */
  reset(): void;
  dispose(): void;
}

const MAX_QUEUE = 256;

export interface CameraPenDebug {
  pen: number;
  ratio: number;
  down: boolean;
  /** Pen down, ratio above release, hold running. */
  releasing: boolean;
  /** Its hand is in view this frame. */
  hand: boolean;
}

export interface CameraSourceDebug {
  /** Hands in view this frame. */
  hands: number;
  pens: CameraPenDebug[];
}

/** One hand's pen: its own smoothing, pinch state and last position. */
class Pen {
  readonly filter: OneEuro2D;
  readonly state: PenState;
  last: CursorState | null = null;
  lastHandAt = -Infinity;
  ratio = NaN;
  constructor(filterParams: OneEuroParams, penParams: PenParams) {
    this.filter = new OneEuro2D(filterParams);
    this.state = new PenState(penParams);
  }
}

export class CameraPointerSource implements PointerSource {
  readonly kind = 'camera';
  readonly debug: CameraSourceDebug = { hands: 0, pens: [] };
  private queue: PointerSample[] = [];
  private pens = new Map<number, Pen>();
  /** Frame time of the newest tracking result (any hands or none). */
  private latestT = -Infinity;
  private readonly tracks: HandTracks;
  private readonly onResult = (r: TrackResult) => this.ingest(r);

  constructor(
    private readonly tracker: Pick<TrackerClient, 'listeners'>,
    private readonly getMap: () => CoverMap,
    private readonly getImageSize: () => { width: number; height: number },
    private readonly filterParams: OneEuroParams,
    private readonly penParams: PenParams,
    handParams: HandParams,
    /** Hide a cursor once its hand has been missing from tracking results for this long. */
    private readonly staleMs = 300,
    /** Hide every cursor when tracking itself has stopped answering for this long. */
    private readonly deadMs = 1000,
  ) {
    // a hand's id outlives its pen's lost grace, so its stroke has ended before the id is reused
    this.tracks = new HandTracks(handParams, () => penParams.lostGraceMs + 150);
    tracker.listeners.add(this.onResult);
  }

  private ingest(r: TrackResult): void {
    const t = r.frameTime;
    this.latestT = t;
    const size = this.getImageSize();
    const seen = this.tracks.update(r.hands, t, size.width, size.height);
    const live = new Set<number>();
    for (const { id, hand } of seen) {
      live.add(id);
      let pen = this.pens.get(id);
      if (!pen) {
        pen = new Pen(this.filterParams, this.penParams);
        this.pens.set(id, pen);
      }
      this.ingestHand(id, pen, hand.landmarks, t, size);
    }
    for (const [id, pen] of this.pens) {
      if (live.has(id)) continue;
      this.ingestMissing(id, pen, t);
      // forget a pen once it's up and its hand has been gone a while
      if (!pen.state.down && t - pen.lastHandAt > this.staleMs) this.pens.delete(id);
    }
    this.debug.hands = seen.length;
    this.debug.pens = [...this.pens].map(([id, p]) => ({ pen: id, ratio: p.ratio, down: p.state.down, releasing: p.state.releasing, hand: live.has(id) }));
  }

  /** This pen's hand is out of view this frame. */
  private ingestMissing(id: number, pen: Pen, t: number): void {
    const wasDown = pen.state.down;
    const down = pen.state.update(null, t);
    // Pen lifted by losing the hand: emit the release so the recorder closes the stroke.
    if (wasDown && !down && pen.last) this.pushEnd(id, pen, pen.last.x, pen.last.y, NaN);
    if (down && pen.last) pen.last = { ...pen.last, t };
  }

  private ingestHand(id: number, pen: Pen, lm: ArrayLike<number>, t: number, size: { width: number; height: number }): void {
    const ratio = pinchRatio(lm, size.width, size.height);
    const wasDown = pen.state.down;
    const down = pen.state.update(Number.isFinite(ratio) ? ratio : null, t);
    pen.ratio = ratio;

    const n = pinchPoint(lm);
    const raw = this.getMap()(n.x, n.y);
    if (!Number.isFinite(raw.x) || !Number.isFinite(raw.y)) {
      if (wasDown && !down && pen.last) this.pushEnd(id, pen, pen.last.x, pen.last.y, ratio);
      return;
    }
    // Hand reappeared after a gap: restart the filter so it doesn't glide from the old spot.
    if (t - pen.lastHandAt > 250) pen.filter.reset();
    pen.lastHandAt = t;
    const p = pen.filter.filter(raw.x, raw.y, t);
    pen.last = { x: p.x, y: p.y, down, t };
    if (wasDown && !down) this.pushEnd(id, pen, p.x, p.y, ratio);
    else this.push({ x: p.x, y: p.y, t, down, ratio, pen: id });
  }

  /**
   * Pen-up sample stamped just before the moment the lift really began (see PenState.lastEnd),
   * so the recorder drops the frames recorded while the release hold / lost grace was running.
   */
  private pushEnd(id: number, pen: Pen, x: number, y: number, ratio: number): void {
    const end = pen.state.lastEnd;
    const t = end ? end.at - 0.5 : performance.now();
    this.push({ x, y, t, down: false, ratio, end: end?.reason ?? 'release', pen: id });
  }

  private push(s: PointerSample): void {
    this.queue.push(s);
    if (this.queue.length > MAX_QUEUE) this.queue.shift();
  }

  drain(): PointerSample[] {
    const out = this.queue;
    this.queue = [];
    return out;
  }

  /**
   * Staleness is judged against the newest tracking result, not the wall clock: a slow frame
   * (more hands = more work per frame) must not blink every cursor off between results.
   */
  cursors(): PenCursor[] {
    if (performance.now() - this.latestT > this.deadMs) return [];
    const out: PenCursor[] = [];
    for (const [id, pen] of this.pens) {
      if (pen.last && this.latestT - pen.last.t <= this.staleMs) out.push({ ...pen.last, pen: id });
    }
    return out;
  }

  reset(): void {
    this.pens.clear();
    this.tracks.reset();
    this.queue = [];
    this.latestT = -Infinity;
    this.debug.hands = 0;
    this.debug.pens = [];
  }

  dispose(): void {
    this.tracker.listeners.delete(this.onResult);
  }
}

/** Mouse/pen/touch: hold the button to draw. Uses coalesced events for full-rate input. */
export class MousePointerSource implements PointerSource {
  readonly kind = 'mouse';
  private queue: PointerSample[] = [];
  private last: CursorState | null = null;
  private down = false;
  private readonly ac = new AbortController();

  constructor(private readonly el: HTMLElement) {
    const opts = { signal: this.ac.signal };
    el.addEventListener('pointerdown', this.onDown, opts);
    el.addEventListener('pointermove', this.onMove, opts);
    el.addEventListener('pointerup', this.onUp, opts);
    el.addEventListener('pointercancel', this.onUp, opts);
    el.addEventListener('pointerleave', this.onLeave, opts);
  }

  private sample(e: PointerEvent, down: boolean, end?: StrokeEnd): void {
    const s: PointerSample = { x: e.clientX, y: e.clientY, t: e.timeStamp, down, end };
    this.queue.push(s);
    if (this.queue.length > MAX_QUEUE) this.queue.shift();
    this.last = s;
  }

  private onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      // pointer no longer active (or synthetic): drawing still works without capture
    }
    this.down = true;
    this.sample(e, true);
  };

  private onMove = (e: PointerEvent) => {
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    if (events.length === 0) this.sample(e, this.down);
    else for (const c of events) this.sample(c, this.down);
  };

  private onUp = (e: PointerEvent) => {
    if (!this.down) return;
    this.down = false;
    this.sample(e, false, 'mouse');
  };

  private onLeave = () => {
    if (!this.down) this.last = null;
  };

  drain(): PointerSample[] {
    const out = this.queue;
    this.queue = [];
    return out;
  }

  cursors(): PenCursor[] {
    return this.last ? [{ ...this.last, pen: 0 }] : [];
  }

  reset(): void {
    this.down = false;
    this.queue = [];
  }

  dispose(): void {
    this.ac.abort();
  }
}
