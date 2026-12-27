import type { CharacterAppearance, WeaponId } from '../../game/core/types';
import { createWeaponArtCanvas, WEAPON_ART, weaponDisplayScale } from '../WeaponArt';
import { paintCharacterHead, paintHeadwear } from './CharacterHeads';
import { COWBOY_ATLAS } from './CowboyArt';
import { HUMANOID_PARTS } from './HumanoidRig';
import type { HumanoidPart, HumanoidPose } from './HumanoidRig';
import { paintOutfitPart } from './OutfitArt';
import { paintHumanoidSkin } from './HumanoidSkin';
import type { FacialExpression, HeadExpressionVariant } from './SpringDynamics';

export const HUMANOID_ATLAS = COWBOY_ATLAS;

/** Extra atlas slots appended after HUMANOID_PARTS (indices 19..23, still inside 5x5 grid) for live WebGL expressions. */
export const HEAD_EXPRESSION_FRAMES: Readonly<Record<HeadExpressionVariant, number>> = {
  neutral: HUMANOID_PARTS.indexOf('head'),
  blink: HUMANOID_PARTS.length,
  combat: HUMANOID_PARTS.length + 1,
  hurt: HUMANOID_PARTS.length + 2,
  reload: HUMANOID_PARTS.length + 3,
  victory: HUMANOID_PARTS.length + 4,
};

const EXPRESSION_PRESETS: ReadonlyArray<{ frame: number; expression: FacialExpression }> = [
  { frame: HEAD_EXPRESSION_FRAMES.blink, expression: { blink: 1, focus: 0, hurt: 0, gazeY: 0 } },
  { frame: HEAD_EXPRESSION_FRAMES.combat, expression: { blink: 0, focus: 1, hurt: 0, gazeY: 0 } },
  { frame: HEAD_EXPRESSION_FRAMES.hurt, expression: { blink: 0.85, focus: 0.4, hurt: 1, gazeY: 0 } },
  { frame: HEAD_EXPRESSION_FRAMES.reload, expression: { blink: 0, focus: 0.35, hurt: 0, gazeY: 0.72 } },
  { frame: HEAD_EXPRESSION_FRAMES.victory, expression: { blink: 0, focus: 0, hurt: 0, gazeY: 0, victory: 1 } },
];

const TOTAL_ATLAS_SLOTS = HUMANOID_PARTS.length + EXPRESSION_PRESETS.length;
const previewWeapons = new Map<WeaponId, HTMLCanvasElement>();

export function humanoidArtKey(look: CharacterAppearance): string {
  return `humanoid-rig-v8-${look.style}-${look.outfit}-${look.hat}-${look.color}-${look.skin}`;
}

/** Faces follow style, clothes follow outfit, and helmets remain interchangeable. */
export function paintHumanoidPart(
  ctx: CanvasRenderingContext2D,
  look: CharacterAppearance,
  part: HumanoidPart,
  previewWeapon: WeaponId = 'pistol',
  expression?: FacialExpression,
): void {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (part === 'previewGun') {
    let art = previewWeapons.get(previewWeapon);
    if (!art) {
      art = createWeaponArtCanvas(previewWeapon);
      previewWeapons.set(previewWeapon, art);
    }
    const scale = weaponDisplayScale(previewWeapon);
    ctx.drawImage(art, -WEAPON_ART.gripX * 3 * scale, -WEAPON_ART.gripY * 3 * scale, art.width * scale, art.height * scale);
  } else if (part === 'head') paintCharacterHead(ctx, look, expression);
  else if (part === 'hat') paintHeadwear(ctx, look);
  else paintOutfitPart(ctx, look, part);
  ctx.restore();
}

export function createHumanoidAtlas(look: CharacterAppearance): HTMLCanvasElement {
  const a = HUMANOID_ATLAS, canvas = document.createElement('canvas');
  canvas.width = a.width * a.columns;
  canvas.height = a.height * Math.ceil(TOTAL_ATLAS_SLOTS / a.columns);
  const ctx = canvas.getContext('2d')!;
  const paintSlot = (index: number, draw: () => void): void => {
    const x = index % a.columns * a.width;
    const y = Math.floor(index / a.columns) * a.height;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, a.width, a.height); ctx.clip();
    ctx.translate(x + a.width * a.originX, y + a.height * a.originY); ctx.scale(a.sample, a.sample);
    draw();
    ctx.restore();
  };
  HUMANOID_PARTS.forEach((part, index) => {
    paintSlot(index, () => paintHumanoidPart(ctx, look, part));
  });
  for (const preset of EXPRESSION_PRESETS) {
    paintSlot(preset.frame, () => paintHumanoidPart(ctx, look, 'head', 'pistol', preset.expression));
  }
  return canvas;
}

/** Editor, thumbnails and battle use identical shapes, joint transforms, squash/stretch, and soft cloth ribbons. */
export function paintHumanoid(ctx: CanvasRenderingContext2D, look: CharacterAppearance, pose: HumanoidPose, withGun = true, previewWeapon: WeaponId = 'pistol'): void {
  const sx = pose.rootScale?.x ?? 1;
  const sy = pose.rootScale?.y ?? 1;
  const shakeX = pose.hitShakeX ?? 0;
  ctx.save();
  if (shakeX !== 0) ctx.translate(shakeX, 0);
  if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
  for (const part of pose.parts) {
    if (part.part === 'previewGun' && !withGun) continue;
    if (paintHumanoidSkin(ctx, look, pose, part.part)) continue;
    const flex = part.part === 'boot' ? (pose.footFlex?.front ?? 0) : part.part === 'bootBack' ? (pose.footFlex?.rear ?? 0) : 0;
    ctx.save(); ctx.translate(part.x, part.y); ctx.rotate(part.rotation); ctx.scale(1 + flex * 0.08, part.scaleY * (1 - flex * 0.04));
    paintHumanoidPart(ctx, look, part.part, previewWeapon, part.part === 'head' ? pose.expression : undefined); ctx.restore();
  }
  ctx.restore();
}
