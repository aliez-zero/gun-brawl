import type { HumanoidPart } from './HumanoidRig';

/**
 * Heroic stylized athletic proportions (5.5-head combat silhouette, feet at y = 0).
 * All garment painters draw natively at 1:1 in this coordinate space — no non-uniform stretching.
 */
export const HUMAN_BONES = {
  thigh: 16.5,
  shin: 15.5,
  upperArm: 14.5,
  forearm: 13.5,
} as const;

/** Standing hip center height above feet (y = 0). Leaves a crisp, athletic ~12° knee readiness bend. */
export const HUMAN_HIP_HEIGHT = 35.8;

/** Ankle-to-sole vertical offset shared by all five boot archetypes. */
export const BOOT_SOLE_Y = 5;

export const HUMAN_TORSO_SCALE = { x: 1, y: 1 } as const;

/** Native 1:1 art scale — kept as a helper for compatibility with legacy callers. */
export function bodyArtScale(_part: HumanoidPart): { x: number; y: number } {
  return HUMAN_TORSO_SCALE;
}
