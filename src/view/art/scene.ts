/** Antha with Bailey asleep on her lap, layered: her body and lap, then Bailey, then her hands. */
import { drawCat, type CatPose } from './cat';
import { drawOwnerBack, drawOwnerFront } from './owner';

export interface ScenePose extends CatPose {
  /** ms since the current mood began. */
  elapsed: number;
}

export function drawScene(ctx: CanvasRenderingContext2D, p: ScenePose): void {
  const owner = { mood: p.mood, t: p.t, elapsed: p.elapsed, now: p.now };
  ctx.save();
  ctx.translate(p.x, p.y);
  drawOwnerBack(ctx, owner);
  ctx.restore();
  drawCat(ctx, p);
  ctx.save();
  ctx.translate(p.x, p.y);
  drawOwnerFront(ctx, owner);
  ctx.restore();
}
