import type { CharacterAppearance } from '../../game/core/types';
import type { HumanoidPart, HumanoidPose } from './HumanoidRig';
import { paintHumanoidSkin } from './HumanoidSkin';

/** Compatibility wrapper delegating to universal humanoid skinning. */
export function paintCowboySkin(ctx: CanvasRenderingContext2D, look: CharacterAppearance, pose: HumanoidPose, part: HumanoidPart): boolean {
  return paintHumanoidSkin(ctx, look, pose, part);
}
