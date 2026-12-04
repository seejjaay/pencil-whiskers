/**
 * Antha (see src/cat.ts), Bailey's person: she sits behind him with Bailey asleep on her lap.
 * Wavy black shoulder-length hair with a centre part, a white sleeveless cowl-neck top, a
 * silver satin skirt and a pearl bracelet. She reacts to Bailey's mood: calm and smiling down at
 * him while he naps, jolting with her hands up when he's startled, beaming when he pounces.
 *
 * Drawn in the cat's units (Bailey's body centre at 0,0), so the two always line up.
 * Back layer (behind Bailey): armchair (x ±118, y -125..200, runs off the bottom of the screen),
 * torso, lap, arms, hair, face. Front layer: her hands, her "!".
 *
 * Slots (cat units):
 *   head + hair   x ±64, y -198..-84        torso  x ±64, y -98..10 (mostly behind Bailey)
 *   lap           x ±88, y -6..86 (waistband x ±50 behind Bailey, knees out to the sides)
 *   arms resting  elbows x ±100, y -24; hands on Bailey's flanks: left x -103..-77, y 18..38,
 *                 right x 84..108, y -10..10 (clear of his whiskers ≤ 81 and tail ≥ y 17)
 *   arms raised   hands beside her hair, x ±(72..96), y -182..-158
 *   her "!"       x ≈ -124, y ≈ -180
 */
import { BLUSH, INK, circle, ellipse, line, outlined, roundRect } from './draw';
import type { Mood } from './cat';

export interface OwnerPose {
  mood: Mood;
  /** 0..1 progress through the current mood. */
  t: number;
  /** ms since the current mood began (startle timing must not stretch with a long mood). */
  elapsed: number;
  now: number;
}

const SKIN = '#f7d6c1';
const HAIR = '#2f2429';
const HAIR_SHINE = '#5a4852';
const TOP = '#fdfbf8';
const SKIRT = '#d6d8e1';
const SKIRT_SHINE = '#f0f1f6';
const PEARL = '#fffaf0';
const MOUTH = '#c2455f';
const FOLD = 'rgba(91,59,74,0.28)';
const CHAIR = '#a9c2b2';
const CHAIR_LIGHT = '#c0d6c8';
const CHAIR_DARK = '#8fae9d';

const HEAD_Y = -146;

type Pt = readonly [number, number];
const lerp = (a: Pt, b: Pt, k: number): Pt => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

const SHOULDER: Pt = [58, -84];
const ELBOW_REST: Pt = [100, -24];
const ELBOW_UP: Pt = [108, -122];
const HAND_UP: Pt = [84, -170];
const HAND_REST_L: Pt = [-80, 28];
const HAND_REST_R: Pt = [96, 0];

interface Rig {
  /** Upper-body jolt upward, px. */
  hop: number;
  /** 0 = hands resting on Bailey, 1 = hands up beside her face. */
  up: number;
  /** Gentle head sway while he naps, radians. */
  tilt: number;
}

function rig(p: OwnerPose): Rig {
  if (p.mood === 'startled') {
    // hands fly up in ~120 ms, hold, then settle back over the last fifth of the startle
    const up = Math.min(1, p.elapsed / 120) * Math.min(1, (1 - p.t) / 0.2);
    return { hop: 12 * Math.max(0, 1 - p.elapsed / 260), up, tilt: 0 };
  }
  return { hop: 0, up: 0, tilt: p.mood === 'sleep' ? Math.sin(p.now / 2600) * 0.045 : 0 };
}

function arm(side: -1 | 1, up: number): { shoulder: Pt; elbow: Pt; hand: Pt } {
  const m = (q: Pt): Pt => [q[0] * side, q[1]];
  const rest = side === -1 ? HAND_REST_L : HAND_REST_R;
  return { shoulder: m(SHOULDER), elbow: lerp(m(ELBOW_REST), m(ELBOW_UP), up), hand: lerp(rest, m(HAND_UP), up) };
}

export function drawOwnerBack(ctx: CanvasRenderingContext2D, p: OwnerPose): void {
  const r = rig(p);
  drawChair(ctx);
  drawLap(ctx);
  ctx.save();
  ctx.translate(0, -r.hop);
  drawTorso(ctx);
  for (const side of [-1, 1] as const) drawArm(ctx, arm(side, r.up));
  ctx.save();
  ctx.translate(0, HEAD_Y);
  ctx.rotate(r.tilt);
  drawHairBack(ctx, p.mood === 'startled' ? r.up : 0);
  drawNeck(ctx);
  drawFace(ctx, p);
  drawBangs(ctx);
  ctx.restore();
  ctx.restore();
}

/** Her hands, drawn over Bailey so they rest on him. */
export function drawOwnerFront(ctx: CanvasRenderingContext2D, p: OwnerPose): void {
  const r = rig(p);
  ctx.save();
  ctx.translate(0, -r.hop);
  for (const side of [-1, 1] as const) {
    // while he pounces his right paw swings through her right hand's spot: that hand ducks behind him
    if (side === 1 && p.mood === 'pounce') continue;
    const a = arm(side, r.up);
    drawHand(ctx, a.hand, side, r.up);
    if (side === -1) drawBracelet(ctx, a.elbow, a.hand);
  }
  if (p.mood === 'startled' && r.up > 0.5) {
    ctx.font = '900 40px ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = MOUTH;
    ctx.fillText('!', -124, -176);
  }
  ctx.restore();
}

/**
 * An armchair seen from the front so she's sitting on something: backrest behind her, armrests
 * either side of the lap, and a seat block that runs past the bottom of the screen (the figure
 * sits ~80px above the edge, so it reads as grounded at any scale). Doesn't hop when she jolts.
 */
function drawChair(ctx: CanvasRenderingContext2D): void {
  roundRect(ctx, 0, -30, 192, 190, 46);
  outlined(ctx, CHAIR, 4);
  roundRect(ctx, 0, -40, 148, 150, 32);
  outlined(ctx, CHAIR_LIGHT, 3);
  for (const s of [-1, 1]) {
    roundRect(ctx, s * 104, 36, 34, 120, 17);
    outlined(ctx, CHAIR, 4);
  }
  roundRect(ctx, 0, 124, 236, 150, 22);
  outlined(ctx, CHAIR_DARK, 4);
  // seat cushion lip just under her hem
  ctx.beginPath();
  ctx.moveTo(-108, 100);
  ctx.lineTo(108, 100);
  line(ctx, 3, FOLD);
}

function drawLap(ctx: CanvasRenderingContext2D): void {
  // a silver satin skirt across her knees: Bailey's bed
  ctx.beginPath();
  ctx.moveTo(-86, 86);
  ctx.bezierCurveTo(-91, 38, -80, 22, -62, 24);
  ctx.quadraticCurveTo(-54, 20, -50, -2);
  ctx.quadraticCurveTo(0, -8, 50, -2);
  ctx.quadraticCurveTo(54, 20, 62, 24);
  ctx.bezierCurveTo(80, 22, 91, 38, 86, 86);
  ctx.closePath();
  outlined(ctx, SKIRT, 4);
  ctx.beginPath();
  ctx.moveTo(-74, 58);
  ctx.quadraticCurveTo(-68, 42, -58, 38);
  ctx.moveTo(64, 42);
  ctx.quadraticCurveTo(76, 44, 78, 62);
  line(ctx, 5, SKIRT_SHINE);
  ctx.beginPath();
  ctx.moveTo(-52, 52);
  ctx.quadraticCurveTo(-36, 68, -46, 80);
  ctx.moveTo(44, 54);
  ctx.quadraticCurveTo(32, 70, 42, 82);
  line(ctx, 2.5, FOLD);
}

function drawTorso(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  // tapers to her waist, which the skirt's waistband covers (seen when Bailey pounces up)
  ctx.moveTo(-46, 10);
  ctx.bezierCurveTo(-56, -20, -64, -50, -62, -76);
  ctx.quadraticCurveTo(-60, -96, -40, -98);
  ctx.lineTo(40, -98);
  ctx.quadraticCurveTo(60, -96, 62, -76);
  ctx.bezierCurveTo(64, -50, 56, -20, 46, 10);
  ctx.closePath();
  outlined(ctx, TOP, 4);
  // cowl neckline: a soft V of skin and two drape folds
  ctx.beginPath();
  ctx.moveTo(-17, -97);
  ctx.quadraticCurveTo(-6, -80, 0, -68);
  ctx.quadraticCurveTo(6, -80, 17, -97);
  ctx.closePath();
  ctx.fillStyle = SKIN;
  ctx.fill();
  line(ctx, 2.5);
  ctx.beginPath();
  ctx.moveTo(-28, -84);
  ctx.quadraticCurveTo(-4, -60, 12, -62);
  ctx.moveTo(-34, -70);
  ctx.quadraticCurveTo(-6, -44, 22, -54);
  line(ctx, 2.5, FOLD);
}

function drawArm(ctx: CanvasRenderingContext2D, a: { shoulder: Pt; elbow: Pt; hand: Pt }): void {
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(...a.shoulder);
    ctx.lineTo(...a.elbow);
    ctx.lineTo(...a.hand);
  };
  path();
  line(ctx, 24);
  path();
  line(ctx, 17, SKIN);
}

function drawHand(ctx: CanvasRenderingContext2D, at: Pt, side: -1 | 1, up: number): void {
  ctx.save();
  ctx.translate(...at);
  // resting: palm down on Bailey, fingers toward him; raised: palms out, fingers up
  ctx.rotate(side * (0.5 - up * 2.1));
  ellipse(ctx, 0, 0, 13, 10);
  outlined(ctx, SKIN, 3.5);
  ctx.beginPath();
  for (const dy of [-3.5, 3.5]) {
    ctx.moveTo(-side * 4, dy);
    ctx.lineTo(-side * 11, dy);
  }
  line(ctx, 2, 'rgba(91,59,74,0.55)');
  ctx.restore();
}

function drawBracelet(ctx: CanvasRenderingContext2D, elbow: Pt, hand: Pt): void {
  const [wx, wy] = lerp(hand, elbow, 0.3);
  const ang = Math.atan2(elbow[1] - hand[1], elbow[0] - hand[0]) + Math.PI / 2;
  for (let i = -2; i <= 2; i++) {
    circle(ctx, wx + Math.cos(ang) * i * 4.6, wy + Math.sin(ang) * i * 4.6, 3);
    outlined(ctx, PEARL, 1.5);
  }
}

/** Wavy bob behind her face; puffs out a little when she's startled. Head coords (centre 0,0). */
function drawHairBack(ctx: CanvasRenderingContext2D, puff: number): void {
  // sleek and hugging the head: straight smooth sides, a soft hem, no puff when startled
  void puff;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.bezierCurveTo(-34, -49, -45, -22, -43, 8);
  ctx.bezierCurveTo(-42, 26, -43, 40, -39, 52);
  ctx.quadraticCurveTo(0, 59, 39, 52);
  ctx.bezierCurveTo(43, 40, 42, 26, 43, 8);
  ctx.bezierCurveTo(45, -22, 34, -49, 0, -48);
  ctx.closePath();
  outlined(ctx, HAIR, 4);
  // one gentle highlight each side
  ctx.beginPath();
  ctx.moveTo(-37, 12);
  ctx.quadraticCurveTo(-40, 30, -35, 44);
  ctx.moveTo(37, 12);
  ctx.quadraticCurveTo(40, 30, 35, 44);
  line(ctx, 3, HAIR_SHINE);
  ctx.restore();
}

function drawNeck(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.rect(-9, 26, 18, 34);
  ctx.fillStyle = SKIN;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-9, 30);
  ctx.lineTo(-9, 52);
  ctx.moveTo(9, 30);
  ctx.lineTo(9, 52);
  line(ctx, 2.5);
}

function drawFace(ctx: CanvasRenderingContext2D, p: OwnerPose): void {
  const { mood, now } = p;
  ellipse(ctx, 0, 2, 33, 37);
  outlined(ctx, SKIN, 4);
  ctx.fillStyle = BLUSH;
  ellipse(ctx, -21, 15, 7, 4.5);
  ctx.fill();
  ellipse(ctx, 21, 15, 7, 4.5);
  ctx.fill();

  // brows
  const browY = mood === 'startled' ? -16 : -10;
  ctx.beginPath();
  for (const s of [-1, 1]) {
    ctx.moveTo(s * 7, browY + 1);
    ctx.quadraticCurveTo(s * 13, browY - (mood === 'startled' ? 5 : 3), s * 19, browY + 1);
  }
  line(ctx, 2.5);

  // eyes
  if (mood === 'startled') {
    for (const s of [-1, 1]) {
      circle(ctx, s * 13, 2, 6.5);
      outlined(ctx, '#fff', 2.5);
      circle(ctx, s * 13, 2.5, 2.8);
      ctx.fillStyle = INK;
      ctx.fill();
    }
  } else if (mood === 'happy' || mood === 'pounce') {
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 13 - 6, 5);
      ctx.quadraticCurveTo(s * 13, -4, s * 13 + 6, 5);
      line(ctx, 3);
    }
  } else {
    // looking down at Bailey; blinks every ~5 s
    const blink = (now % 5200) < 140;
    for (const s of [-1, 1]) {
      if (blink) {
        ctx.beginPath();
        ctx.moveTo(s * 13 - 5, 4);
        ctx.quadraticCurveTo(s * 13, 7, s * 13 + 5, 4);
        line(ctx, 2.5);
      } else {
        ellipse(ctx, s * 13, 4, 3.6, 4.4);
        ctx.fillStyle = INK;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(s * 13 - 6, 0);
        ctx.quadraticCurveTo(s * 13, -3, s * 13 + 6, 0);
        line(ctx, 2.5);
      }
    }
  }

  // nose
  ctx.beginPath();
  ctx.moveTo(-1.5, 11);
  ctx.quadraticCurveTo(1, 14, -1, 15);
  line(ctx, 2, 'rgba(91,59,74,0.6)');

  // mouth
  ctx.beginPath();
  if (mood === 'startled') {
    ctx.ellipse(0, 24, 4, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = MOUTH;
    ctx.fill();
    line(ctx, 2);
  } else if (mood === 'happy' || mood === 'pounce') {
    ctx.moveTo(-8, 21);
    ctx.quadraticCurveTo(0, 32, 8, 21);
    ctx.closePath();
    ctx.fillStyle = MOUTH;
    ctx.fill();
    line(ctx, 2.5);
  } else {
    ctx.moveTo(-6, 22);
    ctx.quadraticCurveTo(0, 27, 6, 22);
    line(ctx, 2.5);
  }
}

/** Centre-parted curtain of hair framing her face. Head coords. */
function drawBangs(ctx: CanvasRenderingContext2D): void {
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.scale(s, 1);
    ctx.beginPath();
    ctx.moveTo(1, -47);
    ctx.bezierCurveTo(-30, -47, -39, -24, -37, 4);
    ctx.bezierCurveTo(-37, 20, -38, 34, -33, 46);
    ctx.bezierCurveTo(-30, 22, -31, -6, -25, -20);
    ctx.quadraticCurveTo(-14, -36, 1, -47);
    ctx.closePath();
    outlined(ctx, HAIR, 3);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, -10, 34, -2.4, -1.9);
  line(ctx, 3.5, HAIR_SHINE);
}
