/**
 * The cat, one of four (picked in Settings, see src/cat.ts): a round loaf asleep on Antha's lap
 * (her art is in ./owner.ts; ./scene.ts layers the two). Each cat has a coat and a personality
 * face that shows whenever he's awake, and in his brows and mouth even while he naps:
 *   Bailey  grey, three black stripes on his head      wow    (round eyes, little "o" mouth)
 *   Thomas  orange                                     angry  (scowling brows, glare, frown)
 *   Fluffy  white with light-brown patches             sad    (worried brows, watery eyes)
 *   Beanie  pure black                                 poker  (half-lidded stare, flat mouth)
 * Procedural animations: breathing, a sleepy one-eye peek, ear twitches, tail swish, pounce
 * (stretch + paw raised out to the side), happy squish, and a startled fur-puff.
 *
 * Layout rule: every part has its own slot and no pose moves one part into another's.
 * Measured in body units (body centre at 0,0, unscaled):
 *   ears        x ±22..±58, y -74..-34      eyes      x ±10..±30, y -22..-3
 *   brows       x ±8..±30, y -36..-23       muzzle    x -18..18,  y -2..20
 *   cheeks      x ±24..±44, y -2..10        whiskers  x ±46..±74, y -8..16
 *   paws        y 25..47 (raised paw: x 75..109, y -41..-19)
 *   tail        right side, x ≥ 58 below y 18 (asleep) / x ≥ 70 when puffed
 *   stripes     forehead, x -15..15, y -50..-33 (between the ears, above the brows)
 * Markings are clipped to the body and the outline is stroked last, so they never cross it.
 * Captions sit outside the body and clear of Antha's arms: "zzz" right of x 126, "!" left of x -118.
 */
import type { CatId } from '../../cat';
import { BLUSH, INK, circle, ellipse, line } from './draw';

export type Mood = 'sleep' | 'pounce' | 'startled' | 'happy';
export type Personality = 'wow' | 'angry' | 'sad' | 'poker';

export interface CatPose {
  x: number;
  y: number;
  mood: Mood;
  /** 0..1 progress through the current mood (sleep ignores it). */
  t: number;
  now: number;
  /** -1..1: which way a pounce leans. */
  lean: number;
  cat: CatId;
}

interface Look {
  body: string;
  /** A slightly deeper back, if any. */
  cap?: string;
  belly: string;
  muzzle: string;
  innerEar: string;
  /** [left, right] ear colour when they differ from the body. */
  ears?: readonly [string, string];
  tail: string;
  /** Paw colour, when not the body's. */
  paw?: string;
  /** Eye, brow, mouth and toe lines: dark on light coats, light on a black one. */
  feature: string;
  whisker: string;
  blush: boolean;
  personality: Personality;
  /** Drawn inside the body clip, under the face. */
  markings?: (ctx: CanvasRenderingContext2D) => void;
}

const TEAR = '#9fd3f5';
const MOUTH = '#c2455f';
const FLUFFY_BROWN = '#d9b28b';

const LOOKS: Record<CatId, Look> = {
  bailey: {
    body: '#b4b0ba',
    belly: '#f3f0f5',
    muzzle: '#f3f0f5',
    innerEar: '#f2b9c6',
    tail: '#b4b0ba',
    feature: INK,
    whisker: 'rgba(91,59,74,0.7)',
    blush: true,
    personality: 'wow',
    markings: (ctx) => {
      // three short black stripes on his forehead, the middle one longest
      ctx.beginPath();
      ctx.moveTo(-12, -47);
      ctx.lineTo(-10, -39);
      ctx.moveTo(0, -48);
      ctx.lineTo(0, -36);
      ctx.moveTo(12, -47);
      ctx.lineTo(10, -39);
      line(ctx, 5, '#352c32');
    },
  },
  thomas: {
    body: '#f5a04a',
    cap: '#e8893a',
    belly: '#fff1df',
    muzzle: '#fff1df',
    innerEar: '#f7b9a6',
    tail: '#f5a04a',
    feature: INK,
    whisker: 'rgba(91,59,74,0.7)',
    blush: true,
    personality: 'angry',
  },
  fluffy: {
    body: '#fffaf4',
    belly: '#fffaf4',
    muzzle: '#ffffff',
    innerEar: '#f6c0c8',
    ears: [FLUFFY_BROWN, '#fffaf4'],
    tail: FLUFFY_BROWN,
    paw: '#fffaf4',
    feature: INK,
    whisker: 'rgba(91,59,74,0.6)',
    blush: true,
    personality: 'sad',
    markings: (ctx) => {
      // light-brown patches: over his left ear and eye, and on his right flank
      ctx.fillStyle = FLUFFY_BROWN;
      ctx.beginPath();
      ctx.ellipse(-42, -40, 36, 24, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(62, 16, 30, 28, 0.3, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  beanie: {
    body: '#2e292d',
    belly: '#2e292d',
    muzzle: '#3a3338',
    innerEar: '#b8808f',
    tail: '#2e292d',
    feature: '#efe7ee',
    whisker: 'rgba(239,231,238,0.7)',
    blush: false,
    personality: 'poker',
  },
};

export function drawCat(ctx: CanvasRenderingContext2D, p: CatPose): void {
  const { now, mood } = p;
  const look = LOOKS[p.cat];
  let sx = 1;
  let sy = 1;
  let lift = 0;
  if (mood === 'sleep') {
    const breath = Math.sin(now / 900) * 0.035;
    sx = 1 + breath;
    sy = 1 - breath * 0.7;
  } else if (mood === 'pounce') {
    const arc = Math.sin(p.t * Math.PI);
    lift = 30 * arc;
    sy = 1 + 0.1 * arc;
    sx = 1 - 0.06 * arc;
  } else if (mood === 'happy') {
    const k = Math.sin(p.t * Math.PI * 2) * (1 - p.t);
    sx = 1 + 0.1 * k;
    sy = 1 - 0.1 * k;
  } else {
    lift = 14 * Math.max(0, 1 - p.t * 4);
    sx = 0.96;
    sy = 1.05;
  }

  ctx.save();
  ctx.translate(p.x + p.lean * 8 * (mood === 'pounce' ? Math.sin(p.t * Math.PI) : 0), p.y - lift);
  drawTail(ctx, now, mood, look);
  ctx.save();
  ctx.scale(sx, sy);
  drawEars(ctx, now, mood, look);
  drawBody(ctx, mood, look);
  drawPaws(ctx, mood, p.t, look);
  drawFace(ctx, p, look);
  ctx.restore();
  ctx.restore();

  drawCaption(ctx, p);
}

function bodyPath(ctx: CanvasRenderingContext2D, mood: Mood): void {
  ctx.beginPath();
  if (mood === 'startled') {
    const spikes = 26;
    for (let i = 0; i <= spikes; i++) {
      const a = (i / spikes) * Math.PI * 2;
      const r = i % 2 ? 1 : 1.06;
      const x = Math.cos(a) * 80 * r;
      const y = Math.sin(a) * 52 * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  } else {
    ctx.moveTo(-78, 18);
    ctx.bezierCurveTo(-84, -40, -40, -54, 0, -54);
    ctx.bezierCurveTo(40, -54, 84, -40, 78, 18);
    ctx.bezierCurveTo(74, 44, -74, 44, -78, 18);
    ctx.closePath();
  }
}

function drawBody(ctx: CanvasRenderingContext2D, mood: Mood, look: Look): void {
  bodyPath(ctx, mood);
  ctx.fillStyle = look.body;
  ctx.fill();
  ctx.save();
  ctx.clip();
  if (look.cap) {
    ctx.fillStyle = look.cap;
    ellipse(ctx, 0, -60, 70, 22);
    ctx.fill();
  }
  ctx.fillStyle = look.belly;
  ellipse(ctx, 0, 34, 44, 18);
  ctx.fill();
  look.markings?.(ctx);
  ctx.restore();
  // outline last, so markings never eat into it
  bodyPath(ctx, mood);
  line(ctx, 5);
}

function drawTail(ctx: CanvasRenderingContext2D, now: number, mood: Mood, look: Look): void {
  const path = () => {
    ctx.beginPath();
    if (mood === 'startled') {
      // puffed straight up, well outside the whiskers (x ≤ 74) and the right ear (x ≤ 58)
      ctx.moveTo(70, 30);
      ctx.quadraticCurveTo(124, 12, 110, -58);
    } else {
      const swish = Math.sin(now / 1100) * 0.5;
      ctx.moveTo(58, 26);
      ctx.bezierCurveTo(104, 30, 108, 50 + swish * 8, 70 + swish * 14, 52);
    }
  };
  ctx.save();
  path();
  line(ctx, mood === 'startled' ? 24 : 18);
  path();
  line(ctx, mood === 'startled' ? 15 : 10, look.tail);
  ctx.restore();
}

function drawEars(ctx: CanvasRenderingContext2D, now: number, mood: Mood, look: Look): void {
  const cycle = (now / 4300) % 1;
  for (const s of [-1, 1]) {
    const twitch = mood === 'sleep' && s === 1 && cycle > 0.92 ? Math.sin((cycle - 0.92) * 80) * 0.18 : 0;
    const perk = mood === 'startled' ? -0.12 : 0;
    ctx.save();
    ctx.translate(s * 40, -44);
    ctx.rotate(s * (0.32 + perk) + twitch);
    ctx.beginPath();
    ctx.moveTo(-18, 10);
    ctx.quadraticCurveTo(-6, -30, 2, -28);
    ctx.quadraticCurveTo(12, -24, 18, 10);
    ctx.closePath();
    ctx.fillStyle = look.ears ? look.ears[s === -1 ? 0 : 1] : look.body;
    ctx.fill();
    line(ctx, 5);
    ctx.beginPath();
    ctx.moveTo(-9, 6);
    ctx.quadraticCurveTo(-2, -16, 2, -15);
    ctx.quadraticCurveTo(7, -12, 9, 6);
    ctx.closePath();
    ctx.fillStyle = look.innerEar;
    ctx.fill();
    ctx.restore();
  }
}

function drawPaws(ctx: CanvasRenderingContext2D, mood: Mood, t: number, look: Look): void {
  const raise = mood === 'pounce' ? Math.sin(t * Math.PI) : 0;
  const paw = look.paw ?? look.body;
  for (const s of [-1, 1]) {
    const up = s === 1 ? raise : 0;
    ctx.save();
    if (up > 0.05) {
      // The pounce paw goes OUT first (below and past the whisker tips at x 74), then up beside
      // the head, so at no moment does it cross the whiskers or the face.
      const k1 = Math.min(1, up / 0.5);
      const k2 = Math.max(0, (up - 0.5) / 0.5);
      const px = 30 + 70 * k1;
      const py = 36 - 6 * k1 - 60 * k2;
      // arm leaves the body edge below the whiskers; half-width 7 keeps it ≥ 3 px off their tips
      ctx.beginPath();
      ctx.moveTo(84, 12);
      ctx.lineTo(px - 8, py + 2);
      line(ctx, 14);
      ctx.beginPath();
      ctx.moveTo(84, 12);
      ctx.lineTo(px - 8, py + 2);
      line(ctx, 7, paw);
      ctx.translate(px, py);
      ctx.rotate(-up * 0.6);
    } else {
      ctx.translate(s * 30, 36);
      ctx.rotate(-s * 0.1);
    }
    ellipse(ctx, 0, 0, 17, 11);
    ctx.fillStyle = paw;
    ctx.fill();
    line(ctx, 4);
    ctx.beginPath();
    for (const dx of [-5, 5]) {
      ctx.moveTo(dx, 2);
      ctx.lineTo(dx, 9);
    }
    line(ctx, 2.5, look.feature);
    if (up > 0.4) {
      ctx.beginPath();
      for (const dy of [-12, -2, 8]) {
        ctx.moveTo(22, dy);
        ctx.lineTo(36, dy - 6);
      }
      line(ctx, 3, '#d36f98');
    }
    ctx.restore();
  }
}

function drawFace(ctx: CanvasRenderingContext2D, p: CatPose, look: Look): void {
  const { mood, now } = p;
  const fc = look.feature;
  // muzzle and cheeks
  ellipse(ctx, 0, 9, 18, 11);
  ctx.fillStyle = look.muzzle;
  ctx.fill();
  if (look.blush) {
    ctx.fillStyle = BLUSH;
    ellipse(ctx, -34, 4, 10, 6);
    ctx.fill();
    ellipse(ctx, 34, 4, 10, 6);
    ctx.fill();
  }

  drawBrows(ctx, look.personality, mood, fc);

  if (mood === 'sleep') {
    // every ~7 s his right eye peeks half open for a moment, then slowly closes again
    const cycle = (now / 7000) % 1;
    const peek = cycle > 0.86 ? Math.sin(((cycle - 0.86) / 0.14) * Math.PI) : 0;
    for (const s of [-1, 1] as const) {
      if (s === 1 && peek > 0.08) drawPeekingEye(ctx, look, peek);
      else drawClosedEye(ctx, look.personality, s, fc);
    }
  } else {
    for (const s of [-1, 1] as const) drawOpenEye(ctx, look, s, mood);
  }

  // nose
  ctx.beginPath();
  ctx.moveTo(-5, 1);
  ctx.lineTo(5, 1);
  ctx.lineTo(0, 6);
  ctx.closePath();
  ctx.fillStyle = '#e06f86';
  ctx.fill();
  line(ctx, 2);

  drawMouth(ctx, look.personality, mood, fc);

  // whiskers (their own slot: x 46..74)
  ctx.beginPath();
  for (const s of [-1, 1]) {
    for (const [dy, tilt] of [[-2, -6], [4, 0], [10, 6]] as const) {
      ctx.moveTo(s * 46, dy);
      ctx.lineTo(s * 74, dy + tilt);
    }
  }
  line(ctx, 2, look.whisker);
}

/** Brows carry the personality even in his sleep. Poker face has none. */
function drawBrows(ctx: CanvasRenderingContext2D, who: Personality, mood: Mood, fc: string): void {
  ctx.beginPath();
  for (const s of [-1, 1]) {
    if (who === 'angry') {
      // scowl: inner ends low
      ctx.moveTo(s * 9, -24);
      ctx.lineTo(s * 30, -32);
    } else if (who === 'sad') {
      // worried: inner ends high
      ctx.moveTo(s * 9, -33);
      ctx.lineTo(s * 29, -26);
    } else if (who === 'wow' && mood !== 'sleep') {
      // raised high in amazement
      const y = mood === 'startled' ? -31 : -28;
      ctx.moveTo(s * 11, y + 2);
      ctx.quadraticCurveTo(s * 20, y - 6, s * 29, y + 2);
    }
  }
  line(ctx, who === 'angry' ? 4.5 : 3.5, fc);
}

function drawClosedEye(ctx: CanvasRenderingContext2D, who: Personality, s: -1 | 1, fc: string): void {
  ctx.beginPath();
  if (who === 'poker') {
    ctx.moveTo(s * 12, -11);
    ctx.lineTo(s * 28, -11);
  } else if (who === 'angry') {
    // a cross squint
    ctx.moveTo(s * 11, -12);
    ctx.quadraticCurveTo(s * 20, -7, s * 29, -13);
  } else {
    ctx.arc(s * 20, -14, 9, 0.15 * Math.PI, 0.85 * Math.PI);
  }
  line(ctx, 4, fc);
}

function drawOpenEye(ctx: CanvasRenderingContext2D, look: Look, s: -1 | 1, mood: Mood): void {
  const fc = look.feature;
  const x = s * 20;
  const startled = mood === 'startled';
  switch (look.personality) {
    case 'wow': {
      // big round eyes; pupils shrink to pins when he's startled
      circle(ctx, x, -12, 9.5);
      ctx.fillStyle = '#fff';
      ctx.fill();
      line(ctx, 3);
      circle(ctx, x, -11, startled ? 2.6 : 4.2);
      ctx.fillStyle = INK;
      ctx.fill();
      if (!startled) {
        circle(ctx, x + 1.6, -13, 1.4);
        ctx.fillStyle = '#fff';
        ctx.fill();
      }
      break;
    }
    case 'angry': {
      if (startled) {
        circle(ctx, x, -12, 8);
        ctx.fillStyle = '#fff';
        ctx.fill();
        line(ctx, 3);
        circle(ctx, x, -11, 3);
        ctx.fillStyle = INK;
        ctx.fill();
        break;
      }
      // a glare: the lid slants down toward his nose
      ctx.beginPath();
      ctx.moveTo(s * 11, -14);
      ctx.lineTo(s * 29, -19);
      ctx.quadraticCurveTo(s * 30, -4, x, -4);
      ctx.quadraticCurveTo(s * 10, -4, s * 11, -14);
      ctx.closePath();
      ctx.fillStyle = fc;
      ctx.fill();
      circle(ctx, x + 2, -10, 1.8);
      ctx.fillStyle = '#fff';
      ctx.fill();
      break;
    }
    case 'sad': {
      // big watery eyes, wetter when startled
      circle(ctx, x, -12, 8.5);
      ctx.fillStyle = fc;
      ctx.fill();
      circle(ctx, x + 3, -15, 2.8);
      circle(ctx, x - 3, -8, 1.4);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, -12, 10.5, 0.2 * Math.PI, 0.8 * Math.PI);
      line(ctx, 2.5, TEAR);
      if (startled && s === 1) {
        // one tear rolling down beside the cheek
        ctx.beginPath();
        ctx.moveTo(31, -4);
        ctx.quadraticCurveTo(35, 4, 31, 7);
        ctx.quadraticCurveTo(27, 4, 31, -4);
        ctx.fillStyle = TEAR;
        ctx.fill();
      }
      break;
    }
    case 'poker': {
      // half-lidded yellow eyes; startled opens them to full circles, the rest of the face stays flat
      ctx.beginPath();
      if (startled) ctx.ellipse(x, -12, 7.5, 7.5, 0, 0, Math.PI * 2);
      else ctx.ellipse(x, -11, 8, 6, 0, 0, Math.PI);
      ctx.fillStyle = '#f2d14b';
      ctx.fill();
      ellipse(ctx, x, startled ? -12 : -8, 1.8, startled ? 5 : 3);
      ctx.fillStyle = '#1c1719';
      ctx.fill();
      if (!startled) {
        ctx.beginPath();
        ctx.moveTo(s * 11, -11);
        ctx.lineTo(s * 29, -11);
        line(ctx, 3.5, fc);
      }
      break;
    }
  }
}

/** The right eye during a sleepy peek: his open eye, shown only below a lid that lifts with `peek`. */
function drawPeekingEye(ctx: CanvasRenderingContext2D, look: Look, peek: number): void {
  const lidY = -4 - 9 * peek;
  ctx.save();
  ctx.beginPath();
  ctx.rect(6, lidY, 30, 20);
  ctx.clip();
  drawOpenEye(ctx, look, 1, 'happy');
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(10, lidY);
  ctx.quadraticCurveTo(20, lidY - 3, 30, lidY);
  line(ctx, 3.5, look.feature);
}

function drawMouth(ctx: CanvasRenderingContext2D, who: Personality, mood: Mood, fc: string): void {
  const startled = mood === 'startled';
  ctx.beginPath();
  switch (who) {
    case 'wow':
      // a little "o", even asleep (he naps with his mouth open)
      ctx.ellipse(0, 13, startled ? 5 : mood === 'sleep' ? 3 : 4, startled ? 6 : mood === 'sleep' ? 3.5 : 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = MOUTH;
      ctx.fill();
      line(ctx, 2.5, fc);
      return;
    case 'angry':
      if (startled) {
        ctx.ellipse(0, 13, 5, 6, 0, 0, Math.PI * 2);
        ctx.fillStyle = MOUTH;
        ctx.fill();
        line(ctx, 2.5, fc);
        // fangs
        ctx.beginPath();
        for (const s of [-1, 1]) {
          ctx.moveTo(s * 4.5, 8.5);
          ctx.lineTo(s * 1.5, 8);
          ctx.lineTo(s * 3, 12);
        }
        ctx.fillStyle = '#fff';
        ctx.fill();
        return;
      }
      ctx.moveTo(-8, 15);
      ctx.quadraticCurveTo(0, 7, 8, 15);
      break;
    case 'sad':
      if (startled) {
        ctx.moveTo(-7, 15);
        ctx.quadraticCurveTo(-3.5, 9, 0, 12);
        ctx.quadraticCurveTo(3.5, 9, 7, 15);
        ctx.quadraticCurveTo(0, 18, -7, 15);
        ctx.fillStyle = MOUTH;
        ctx.fill();
        break;
      }
      // a wobbly frown
      ctx.moveTo(-9, 15);
      ctx.quadraticCurveTo(-4.5, 9, 0, 12);
      ctx.quadraticCurveTo(4.5, 9, 9, 15);
      break;
    case 'poker':
      ctx.moveTo(-6, 12);
      ctx.lineTo(6, 12);
      break;
  }
  line(ctx, 3, fc);
}

/** "zzz" while napping (up and right, past Antha's arm); "!" when startled (left, past her elbow). */
function drawCaption(ctx: CanvasRenderingContext2D, p: CatPose): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  if (p.mood === 'sleep') {
    for (let i = 0; i < 3; i++) {
      const k = (((p.now / 2000 + i / 3) % 1) + 1) % 1;
      ctx.globalAlpha = Math.sin(k * Math.PI) * 0.75;
      ctx.font = `800 ${13 + i * 5}px ui-rounded, system-ui, sans-serif`;
      ctx.fillText('z', p.x + 126 + k * 34 + i * 9, p.y - 44 - k * 54);
    }
  } else if (p.mood === 'startled') {
    ctx.font = '900 44px ui-rounded, system-ui, sans-serif';
    ctx.fillStyle = MOUTH;
    ctx.fillText('!', p.x - 132, p.y - 20);
  }
  ctx.restore();
}
