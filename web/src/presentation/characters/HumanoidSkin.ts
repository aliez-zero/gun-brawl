import type { CharacterAppearance, Vec2 } from '../../game/core/types';
import type { HumanoidPart, HumanoidPose } from './HumanoidRig';
import { paintOutfitPart } from './OutfitArt';
import { LIMB_SKINS, SKIN_ROWS, SPINE_SKIN, skinRibbonStrip, skinSpineStrip, skinStrip } from './LimbSkin';
import { ribbonSkinSpec, type RibbonPart } from './ClothDynamics';

interface StripBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const STRIP_SCALE = 3;
const MAX_STRIP_TEXTURES = 96;
// Small cropped strips only; never retain a second full-body atlas for the editor.
const textures = new Map<string, HTMLCanvasElement>();

function texture(look: CharacterAppearance, part: HumanoidPart, bounds: StripBounds): HTMLCanvasElement {
  const key = `v6-${look.outfit}-${look.color}-${look.skin}-${part}`;
  const cached = textures.get(key);
  if (cached) {
    textures.delete(key);
    textures.set(key, cached);
    return cached;
  }
  const image = document.createElement('canvas');
  image.width = Math.ceil((bounds.right - bounds.left) * STRIP_SCALE);
  image.height = Math.ceil((bounds.bottom - bounds.top) * STRIP_SCALE);
  const ctx = image.getContext('2d')!;
  ctx.scale(STRIP_SCALE, STRIP_SCALE);
  ctx.translate(-bounds.left, -bounds.top);
  paintOutfitPart(ctx, look, part);
  textures.set(key, image);
  while (textures.size > MAX_STRIP_TEXTURES) textures.delete(textures.keys().next().value!);
  return image;
}

function triangle(
  ctx: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  bounds: StripBounds,
  source: Vec2[],
  target: Vec2[],
): void {
  const s = source[0]!, a = source[1]!, b = source[2]!;
  const d = target[0]!, e = target[1]!, f = target[2]!;
  const sx = a.x - s.x, sy = a.y - s.y, tx = b.x - s.x, ty = b.y - s.y;
  const det = sx * ty - sy * tx;
  if (Math.abs(det) < 1e-6) return;
  const ax = ((e.x - d.x) * ty - (f.x - d.x) * sy) / det;
  const ay = ((e.y - d.y) * ty - (f.y - d.y) * sy) / det;
  const bx = (sx * (f.x - d.x) - tx * (e.x - d.x)) / det;
  const by = (sx * (f.y - d.y) - tx * (e.y - d.y)) / det;
  const de = Math.hypot(e.x - d.x, e.y - d.y);
  const ef = Math.hypot(f.x - e.x, f.y - e.y);
  const fd = Math.hypot(d.x - f.x, d.y - f.y);
  const perimeter = de + ef + fd;
  if (perimeter < 1e-6) return;
  ctx.save();
  ctx.beginPath();
  // Inflate the clip by half a device pixel, independently of preview scale.
  // Canvas antialiases clip edges; unexpanded shared edges create dark seams.
  const radius = Math.abs((e.x - d.x) * (f.y - d.y) - (e.y - d.y) * (f.x - d.x)) / perimeter;
  const center = {
    x: (ef * d.x + fd * e.x + de * f.x) / perimeter,
    y: (ef * d.y + fd * e.y + de * f.y) / perimeter,
  };
  const transform = ctx.getTransform();
  const pixelScale = Math.hypot(transform.a, transform.b);
  const overlap = 0.5 / (Math.max(pixelScale, 0.001) * Math.max(radius, 0.001));
  target.forEach((p, index) => {
    const x = p.x + (p.x - center.x) * overlap;
    const y = p.y + (p.y - center.y) * overlap;
    if (index) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  });
  ctx.closePath();
  ctx.clip();
  ctx.transform(ax, ay, bx, by, d.x - ax * s.x - bx * s.y, d.y - ay * s.x - by * s.y);
  ctx.drawImage(image, bounds.left, bounds.top, image.width / STRIP_SCALE, image.height / STRIP_SCALE);
  ctx.restore();
}

function renderStrip(
  ctx: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  bounds: StripBounds,
  vertices: Float32Array,
  horizontal = false,
): void {
  for (let row = 0; row < SKIN_ROWS - 1; row++) {
    const u0 = row / (SKIN_ROWS - 1);
    const u1 = (row + 1) / (SKIN_ROWS - 1);
    let source: Vec2[];
    if (horizontal) {
      // Horizontal trailing scarf: row 0 is anchor (right = bounds.right), row N-1 is tip (left = bounds.left)
      const x0 = bounds.right + (bounds.left - bounds.right) * u0;
      const x1 = bounds.right + (bounds.left - bounds.right) * u1;
      source = [
        { x: x0, y: bounds.top },
        { x: x0, y: bounds.bottom },
        { x: x1, y: bounds.top },
        { x: x1, y: bounds.bottom },
      ];
    } else {
      const y = bounds.top + (bounds.bottom - bounds.top) * u0;
      const next = bounds.top + (bounds.bottom - bounds.top) * u1;
      source = [
        { x: bounds.left, y },
        { x: bounds.right, y },
        { x: bounds.left, y: next },
        { x: bounds.right, y: next },
      ];
    }
    const point = (index: number): Vec2 => ({
      x: vertices[row * 4 + index * 2]!,
      y: vertices[row * 4 + index * 2 + 1]!,
    });
    triangle(ctx, image, bounds, [source[0]!, source[1]!, source[2]!], [point(0), point(1), point(2)]);
    triangle(ctx, image, bounds, [source[2]!, source[1]!, source[3]!], [point(2), point(1), point(3)]);
  }
}

/** Universal volume-preserving Canvas2D skinning for all 5 outfits (8 limbs + 2-bone spine + Verlet cloth ribbons). */
export function paintHumanoidSkin(
  ctx: CanvasRenderingContext2D,
  look: CharacterAppearance,
  pose: HumanoidPose,
  part: HumanoidPart,
): boolean {
  if (part === 'torso' && pose.spine) {
    const vertices = skinSpineStrip(pose.spine, undefined, pose.skinProfile);
    renderStrip(ctx, texture(look, part, SPINE_SKIN), SPINE_SKIN, vertices);
    return true;
  }
  const ribbonSpec = ribbonSkinSpec(look.outfit, part);
  const ribbonChain = ribbonSpec ? pose.ribbons?.[part as RibbonPart] : undefined;
  if (ribbonSpec && ribbonChain) {
    const vertices = skinRibbonStrip(ribbonChain, ribbonSpec);
    const bounds: StripBounds = ribbonSpec.axis === 'horizontal'
      ? { left: ribbonSpec.top, right: ribbonSpec.bottom, top: ribbonSpec.left, bottom: ribbonSpec.right }
      : { left: ribbonSpec.left, right: ribbonSpec.right, top: ribbonSpec.top, bottom: ribbonSpec.bottom };
    renderStrip(ctx, texture(look, part, bounds), bounds, vertices, ribbonSpec.axis === 'horizontal');
    return true;
  }
  const spec = LIMB_SKINS[part];
  if (!spec || !pose.limbs) return false;
  const vertices = skinStrip(pose.limbs[spec.chain], spec, undefined, pose.skinProfile);
  renderStrip(ctx, texture(look, part, spec), spec, vertices);
  return true;
}
