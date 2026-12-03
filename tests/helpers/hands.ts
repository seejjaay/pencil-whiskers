import type { HandFrame } from '../../src/tracking/protocol';

/**
 * A synthetic MediaPipe hand: 21 landmarks, normalized to the image. Only the points the game
 * reads are placed (wrist 0, middle-finger base 9, thumb tip 4, index tip 8); the rest sit on
 * the palm centre. `size` is the wrist-to-middle-base length in normalized units.
 */
export function fakeHand(cx: number, cy: number, opts: { size?: number; pinched?: boolean } = {}): HandFrame {
  const size = opts.size ?? 0.1;
  const lm = new Float32Array(21 * 3);
  const set = (i: number, x: number, y: number) => {
    lm[i * 3] = x;
    lm[i * 3 + 1] = y;
  };
  for (let i = 0; i < 21; i++) set(i, cx, cy);
  set(0, cx, cy + size / 2); // wrist
  set(9, cx, cy - size / 2); // middle MCP
  // pinched: tips 0.1 palm apart (ratio 0.1, well under press); open: 1 palm apart (ratio 1.0)
  const gap = opts.pinched ? size * 0.05 : size * 0.5;
  set(4, cx - gap, cy - size);
  set(8, cx + gap, cy - size);
  return { landmarks: lm, score: 1, handedness: null };
}
