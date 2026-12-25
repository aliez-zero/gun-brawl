import { getWeapon } from '../content/weapons';
import type { WeaponId } from '../game/core/types';

export interface TrailStyle {
  width: number;
  length: number;
  color: number;
  glow: number;
  glowWidth: number;
  glowAlpha: number;
}

const TRAIL_STYLES: Record<string, TrailStyle> = {
  pistol: { width: 2.0, length: 12, color: 0xfff1c4, glow: 0xffcf78, glowWidth: 5, glowAlpha: 0.16 },
  smg: { width: 1.8, length: 14, color: 0xffe39a, glow: 0xffc45c, glowWidth: 5.2, glowAlpha: 0.24 },
  rifle: { width: 2.1, length: 16, color: 0xffc766, glow: 0xff9a3d, glowWidth: 6.4, glowAlpha: 0.22 },
  shotgun: { width: 1.9, length: 9, color: 0xffb56d, glow: 0xff7d3d, glowWidth: 5.5, glowAlpha: 0.18 },
  sniper: { width: 2.4, length: 22, color: 0xd8f6ff, glow: 0x7fd8ff, glowWidth: 7.5, glowAlpha: 0.24 },
  rocket: { width: 2.4, length: 18, color: 0xffd28a, glow: 0xff6a2d, glowWidth: 10, glowAlpha: 0.22 },
  gatling: { width: 2.2, length: 16, color: 0xffe794, glow: 0xff9d2e, glowWidth: 7.5, glowAlpha: 0.26 },
  cannon: { width: 3.4, length: 34, color: 0xfff6f8, glow: 0xff3b64, glowWidth: 11, glowAlpha: 0.34 },
  hellfire: { width: 2.9, length: 24, color: 0xffa654, glow: 0xff2b1f, glowWidth: 13, glowAlpha: 0.32 },
};

/** Compute tracer thickness & length scaled monotonically by single-round knockback power. */
export function trailStyle(id: WeaponId, speed: number): TrailStyle {
  const weapon = getWeapon(id);
  const family = weapon.family ?? id;
  const base = TRAIL_STYLES[family] ?? TRAIL_STYLES.rifle!;
  const refKnockback = weapon.explosion ? weapon.explosion.centerImpulse : weapon.knockback;
  const power = Math.max(0.54, Math.min(2.8, Math.pow(Math.max(40, refKnockback) / 360, 0.42)));
  const pace = Math.max(0.7, Math.min(1.6, speed / 1800));
  const widthScale = family === 'shotgun' ? Math.max(0.85, Math.min(1.35, power)) : power;
  const lengthScale = family === 'shotgun' ? Math.max(0.8, Math.min(1.25, power)) : Math.pow(power, 1.08);
  return {
    ...base,
    width: base.width * widthScale * (0.9 + pace * 0.12),
    length: base.length * lengthScale * (0.62 + pace * 0.58),
    glowWidth: base.glowWidth * widthScale * (0.85 + pace * 0.18),
  };
}
