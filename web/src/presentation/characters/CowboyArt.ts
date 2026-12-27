import type { CharacterAppearance } from '../../game/core/types';
import type { CowboyPart, CowboyPose } from './CowboyRig';
import { COWBOY_PARTS } from './CowboyRig';
import { artBrush, INK, shadeColor, WARM_INK } from './ArtBrush';
import { paintCharacterHead, paintHeadwear } from './CharacterHeads';

type Context = CanvasRenderingContext2D;

/**
 * Heroic 2.5D frontier gunslinger drawn natively at 1:1 bone lengths
 * (thigh 16.5, shin 15.5, upperArm 14.5, forearm 13.5, sole y = +5).
 */
export function paintCowboyPart(ctx: Context, look: CharacterAppearance, part: CowboyPart): void {
  if (part === 'head') { paintCharacterHead(ctx, look); return; }
  if (part === 'hat') { paintHeadwear(ctx, look); return; }

  const b = artBrush(ctx, look);
  const { shape, limb, glaze, line, ellipse, box, gradient, cylinder, cloth, light, dark, deep, skin, skinLight, skinDark, skinDeep, gold, goldLit, leather, leatherLit, leatherDark } = b;
  const piping = shadeColor(look.color, 0.50);
  const cream = '#f0dec0';
  const oxblood = '#632a38';
  const bandana = '#cf4f48';
  const bandanaLit = '#f59270';
  const rear = part.endsWith('Back');

  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  switch (part) {
    case 'coatBack': {
      // Sweeping split-tail frontier duster coat (deformed organically by Verlet ribbon)
      const coat = 'M-6.6-20.5 C-10.0-20.6-10.8-12.6-10.2-3.6 C-10.2 4.6-12.8 12.2-15.6 17.6 C-11.4 20.4-5.2 19.2-2.4 16.6 L0.8 7.2 L4.4 17.0 C8.2 17.6 11.0 15.4 11.6 12.6 C9.6 4.2 8.8-8.0 8.4-19.2 Z';
      shape(coat, cylinder(cloth, dark, deep, dark, -14, -14, 11, 18), WARM_INK, 0.72);
      glaze(coat, 'fabric', 0.32, 0.22);
      shape('M-9.4-14.2 C-9.4 2.8-12.2 11.4-14.6 16.4 C-11.6 18.4-7.8 18.0-5.4 16.4 L-1.2-4.6 Z', gradient(light, cloth, dark, -14, -8, -1, 18), false);
      shape('M0.8 7.0 2.2-3.6 5.8 3.0 9.4 14.8 4.8 16.4 Z', oxblood, false);
      line('M-9.2-10.6 C-9.2 2.8-11.6 10.8-13.8 15.6 C-11.4 18.0-8.0 17.6-5.8 16.2 M5.6 15.0 9.4 13.8', piping, 0.62);
      break;
    }
    case 'thighBack': case 'thigh': {
      // Native length 16.5; seamless knee cross-section [-2.9, +2.9] at y = 16.5
      const fill = 'M-4.0-0.8 C-3.9-3.6-1.5-4.1 0.2-4.1 C2.3-4.1 4.1-3.0 4.2 0.2 C4.4 5.0 3.9 10.8 2.9 16.5 L-2.9 16.5 C-3.8 11.0-4.3 5.0-4.0-0.8 Z';
      const edges = 'M-4.0-0.8 C-4.3 5.0-3.8 11.0-2.9 16.5 M4.2 0.2 C4.4 5.0 3.9 10.8 2.9 16.5';
      const denim = rear
        ? cylinder('#4c6073', '#324456', '#1e2a38', '#334556', -4, 2, 4, 15)
        : cylinder('#8ca9b8', '#527387', '#2b3e50', '#628396', -4, 2, 4, 15);
      limb(fill, edges, denim, INK, 0.68);
      glaze(fill, 'fabric', rear ? 0.22 : 0.34, 0.2);
      if (!rear) {
        shape('M-2.6 0.4 C-0.9-0.6 1.5 0.2 2.3 4.8 C1.7 8.8 1.1 12.2 0.9 15.8 L-1.5 14.4 C-2.4 9.0-2.6 4.2-2.6 0.4 Z', 'rgba(196,222,235,0.24)', false);
        line('M2.6 1.8 C2.5 6.2 2.0 10.2 1.5 14.6', '#d4b894', 0.48);
      }
      break;
    }
    case 'shinBack': case 'shin': {
      // Native length 15.5; seamless knee top [-2.9, +2.9] at y = -1.2 -> tapered ankle [-2.0, +2.0] at y = 15.8
      const fill = 'M-2.9-1.2 L2.9-1.2 C3.1 2.8 2.7 8.0 2.0 15.8 L-2.0 15.8 C-2.7 10.8-3.6 7.0-3.4 3.0 C-3.3 1.0-3.1-0.2-2.9-1.2 Z';
      const edges = 'M-2.9-1.2 C-3.1-0.2-3.3 1.0-3.4 3.0 C-3.6 7.0-2.7 10.8-2.0 15.8 M2.9-1.2 C3.1 2.8 2.7 8.0 2.0 15.8';
      const denim = rear
        ? cylinder('#45596b', '#2c3d4f', '#1a2533', '#2e3f50', -3, 2, 3, 15)
        : cylinder('#7d9aa9', '#49687c', '#263748', '#56768a', -3, 2, 3, 15);
      limb(fill, edges, denim, INK, 0.66);
      glaze(fill, 'fabric', rear ? 0.2 : 0.3, 0.2);
      if (!rear) {
        shape('M0.1 0.2 C1.5 0.4 2.2 1.9 2.0 4.6 C1.4 3.9 0.4 3.6-0.3 2.5 Z', 'rgba(210,232,242,0.26)', false);
        line('M-1.5 10.4 1.2 11.0', '#a4bac4', 0.46);
      }
      break;
    }
    case 'bootBack': case 'boot': {
      const body = 'M-2.9-5.4 L-0.4-4.2 L2.4-5.4 L2.7-0.4 C4.6 0.5 6.4 1.4 6.9 2.6 L6.9 4.5 C4.2 5.0 0.8 4.6-1.2 4.3 L-3.8 4.8 L-4.1 1.6 Z';
      const fill = rear
        ? cylinder('#6f4938', '#422a24', '#23171a', '#3d2825', -4, -5, 7, 5)
        : cylinder('#c48f60', leather, leatherDark, '#82573e', -4, -5, 7, 5);
      shape(body, fill, WARM_INK, 0.70);
      glaze(body, 'leather', rear ? 0.22 : 0.34, 0.18);
      shape('M-4.0 3.5 L-1.2 3.7 L1.2 4.1 L6.9 3.6 L7.0 5.0 L1.0 5.0 L-1.2 4.6 L-4.0 5.0 Z', '#1b1d26', false);
      if (!rear) {
        shape('M-2.6-4.6-0.4-3.2 1.8-4.5 1.8-1.4 Q-0.5-1.6-2.5-0.9 Z', '#855136', false);
        line('M-2.6-4.2-0.4-3.1 1.7-4.1 M2.2 1.1 Q4.6 1.2 6.0 2.6', '#e6ba84', 0.50);
        line('M-2.9-0.7 2.2-0.4', leatherDark, 0.90);
        ellipse(-0.9, -0.5, 0.64, 0.56, gold);
      }
      break;
    }
    case 'torso': {
      // Sculpted neck + jaw occlusion shadow
      shape('M-2.5-26.2 L3.1-26.2 L3.5-20.5 L-2.8-20.5 Z', gradient(skin, skinDark, skinDeep, -3, -26, 6, 6), WARM_INK, 0.58);
      shape('M-2.4-26.0 L3.0-26.0 L2.5-23.4 C0.4-22.6-1.4-23.0-2.5-24.0 Z', 'rgba(26,16,22,0.38)', false);

      // Heroic V-taper torso: broad shoulders (-21.8), trim athletic waist (-8), solid pelvis (+3)
      const torso = 'M-7.0-21.8 C-3.2-23.0 2.6-23.0 6.8-21.4 C9.6-20.2 10.2-17.6 9.6-14.2 C8.8-9.8 7.2-6.8 7.0-2.6 L7.6 2.8 C2.6 3.8-2.8 3.8-7.4 2.8 L-6.8-2.6 C-7.2-7.0-8.8-10.4-9.4-14.8 C-9.8-18.0-9.0-20.6-7.0-21.8 Z';
      shape(torso, cylinder(light, cloth, dark, shadeColor(look.color, 0.16), -9, -20, 10, 2), WARM_INK, 0.72);
      glaze(torso, 'fabric', 0.30, 0.2);

      // Crisp cream frontier shirt V-opening
      shape('M-3.5-21.2 L4.5-21.2 C4.6-11.6 3.3-4.8 2.7-1.2 L-2.1-1.2 C-2.7-6.0-3.3-12.4-3.5-21.2 Z', gradient('#fff7e0', cream, '#ad9374', -3, -21, 7, 19), false);
      line('M-0.1-14.6 0.2-2.0', '#a68868', 0.45);
      for (const y of [-11.0, -6.8]) ellipse(0.6, y, 0.5, 0.52, leather);

      // Tailored leather-trimmed vest lapels
      shape('M-7.4-21.4-3.8-21.4 1.2-9.6-4.2-10.0-6.9-6.2-7.6-12.2-9.2-16.2 Z', dark, WARM_INK, 0.64);
      shape('M4.5-21.2 8.6-19.4 7.8-14.2 8.6-11.8 4.4-7.0 2.6-5.8 Z', light, WARM_INK, 0.62);
      line('M-8.8-15.4-6.8-18.0-4.4-20.4 M7.8-18.4 6.4-14.4 7.2-12.8', piping, 0.58);

      // Gleaming sheriff star
      shape('M-6.4-15.8-5.6-14.8-4.1-15.0-4.6-13.6-4.0-12.4-5.4-12.4-6.3-11.3-7.0-12.5-8.4-12.4-7.8-13.6-8.5-14.9-7.1-14.7 Z', gradient(goldLit, gold, '#8b6430', -8, -16, 4, 5), WARM_INK, 0.46);
      ellipse(-6.2, -13.6, 0.68, 0.68, '#fff7d4');

      // Tooled leather gunbelt & brass buckle
      const belt = 'M-7.8-1.4 Q0.2-0.2 7.8-1.8 L7.9 2.4 Q0.2 3.5-7.6 2.6 Z';
      shape(belt, cylinder(leatherLit, leather, leatherDark, '#7a523c', -8, -1, 8, 2), WARM_INK, 0.68);
      line('M-6.6-0.2 Q0.2 0.8 6.6-0.5', '#cc9868', 0.48);
      box(-1.2, -1.6, 4.8, 3.9, gradient(goldLit, gold, '#8c6531', -1, -2, 5, 4), 0.55, WARM_INK);
      box(-0.1, -0.6, 2.6, 1.9, leatherDark, 0.25, false);

      // Sculpted draped crimson neck bandana
      shape('M-6.4-22.0 Q0.2-19.8 7.0-22.4 L5.5-18.4 L2.0-14.2 L-4.5-18.0 Z', gradient(bandanaLit, bandana, oxblood, -5, -22, 10, 8), WARM_INK, 0.64);
      shape('M-3.6-20.0 Q1.0-18.6 6.0-20.2 L5.5-18.4 2.0-14.2 1.8-17.0 Z', oxblood, false);
      line('M-4.6-20.6 Q0-19.0 4.4-19.8 M-1.8-18.0 1.5-16.2', bandanaLit, 0.64);
      break;
    }
    case 'coatFront': {
      const flap = 'M-2.6-0.6 L3.0-1.8 C4.0 5.4 5.6 11.2 7.8 15.2 C5.0 17.8 0.6 17.2-1.4 13.6 Z';
      shape(flap, cylinder(light, cloth, dark, cloth, -2, 0, 8, 16), WARM_INK, 0.68);
      shape('M1.8 8.2 C3.8 12.4 5.6 14.0 7.2 15.0 L4.8 16.8 L1.0 16.0 Z', oxblood, false);
      line('M0.2 12.0 Q2.8 15.8 5.8 15.2', piping, 0.55);
      const holster = 'M-0.2-0.2 L4.6-0.2 L5.8 4.4 L4.6 11.2 L0.2 10.6 L-0.7 5.8 Z';
      shape(holster, cylinder(leatherLit, leather, leatherDark, '#764d38', -1, 0, 6, 11), WARM_INK, 0.68);
      shape('M1.3 0.8 2.1-2.8 4.7-2.4 4.0 1.8 Z', '#464a53', INK, 0.62);
      line('M0.8 4.6 4.4 5.4 3.4 9.8', '#dfb07c', 0.48);
      ellipse(2.6, 4.1, 0.58, 0.58, gold);
      break;
    }
    case 'scarfTail':
      // Sweeping twin-tail bandana (deformed smoothly by Verlet horizontal ribbon x in [-18, +3])
      shape('M2.5-1.2 C-4.4-3.0-11.2-2.2-17.6-0.8 L-12.4 1.4 L-16.4 5.4 C-7.8 4.8-1.4 3.4 2.5 1.8 Z', gradient(bandanaLit, bandana, oxblood, -16, -2, 18, 7), WARM_INK, 0.66);
      shape('M-16.4 5.4 C-10.8 2.4-5.0 1.2 2.5 1.8 C-5.6 4.6-12.0 5.2-16.4 5.4 Z', oxblood, false);
      line('M-13.6-0.4 Q-5.6-1.6-0.6 0.0', bandanaLit, 0.60);
      break;
    case 'upperBack': case 'upper': {
      // Native length 14.5; rounded deltoid cap -> seamless elbow [-2.5, +2.5] at y = 14.5
      const fill = 'M-3.7 0.5 C-3.9-2.8-1.9-3.7 0.2-3.7 C2.5-3.7 3.9-2.4 3.9 0.9 C3.9 5.0 3.3 9.6 2.5 14.5 L-2.5 14.5 C-3.3 9.8-3.8 4.8-3.7 0.5 Z';
      const edges = 'M-2.5 14.5 C-3.3 9.8-3.8 4.8-3.7 0.5 C-3.9-2.8-1.9-3.7 0.2-3.7 C2.5-3.7 3.9-2.4 3.9 0.9 C3.9 5.0 3.3 9.6 2.5 14.5';
      const sleeve = rear
        ? cylinder(cloth, dark, deep, dark, -4, 0, 4, 14)
        : cylinder(light, cloth, dark, shadeColor(look.color, 0.18), -4, 0, 4, 14);
      limb(fill, edges, sleeve, WARM_INK, 0.68);
      glaze(fill, 'fabric', rear ? 0.2 : 0.3, 0.2);
      const cuff = 'M-2.9 10.6 Q0 11.8 2.9 10.6 L2.5 14.5 L-2.5 14.5 Z';
      shape(cuff, rear ? '#7a563d' : cylinder('#d19f6e', leatherLit, leather, '#9e6d4a', -3, 10, 3, 14), false);
      line('M-2.9 10.6 Q0 11.8 2.9 10.6', WARM_INK, 0.60);
      if (!rear) {
        line('M-2.0 1.0-1.3 4.8 M-1.5 6.8-1.7 9.4', piping, 0.50);
        line('M-3.3 0.2 C-2.6-2.4-0.6-3.1 1.4-2.8', b.skyRim, 0.65);
        line('M-1.8 12.1 Q0 12.8 1.8 12.0', '#f0d8b2', 0.44);
      }
      break;
    }
    case 'foreBack': case 'fore': {
      // Native length 13.5; seamless elbow [-2.5, +2.5] at y = -1.2 -> tapered wrist [-1.7, +1.7] at y = 13.8
      const fill = 'M-2.5-1.2 L2.5-1.2 C2.9 1.8 2.7 5.2 2.1 9.4 L1.7 13.8 L-1.7 13.8 L-2.2 9.4 C-2.7 5.2-2.8 1.8-2.5-1.2 Z';
      const edges = 'M-2.5-1.2 C-2.8 1.8-2.7 5.2-2.2 9.4 L-1.7 13.8 M2.5-1.2 C2.9 1.8 2.7 5.2 2.1 9.4 L1.7 13.8';
      const armSkin = rear
        ? cylinder(skin, skinDark, skinDeep, skinDark, -3, 1, 3, 13)
        : cylinder(skinLight, skin, skinDark, skin, -3, 1, 3, 13);
      limb(fill, edges, armSkin, WARM_INK, 0.64);
      shape('M-2.1 10.2 Q0 10.8 2.1 10.2 L1.8 13.8 L-1.8 13.8 Z', rear ? leatherDark : cylinder(leatherLit, leather, leatherDark, leather, -2, 10, 2, 13), WARM_INK, 0.58);
      if (!rear) line('M-1.1 11.9 1.1 11.9', '#d6a678', 0.46);
      break;
    }
    case 'handBack': case 'hand': {
      const palm = 'M-2.2-1.2 C-1.4-2.4 0.8-2.4 2.2-1.2 C3.1-0.4 3.2 1.2 2.4 2.2 C1.4 3.1-0.6 3.0-1.9 2.2 C-2.7 1.4-2.8-0.2-2.2-1.2 Z';
      shape(palm, rear ? skinDark : cylinder(skinLight, skin, skinDark, skin, -2, -2, 3, 3), WARM_INK, 0.62);
      line('M-0.4-1.4 C0.8-1.4 1.6-0.8 1.9-0.1', rear ? skinDeep : skinDark, 0.45);
      line('M0.1 0.5 2.1 0.4 M0.0 1.6 1.8 1.6', rear ? skinDeep : skinDark, 0.42);
      break;
    }
    case 'previewGun':
      shape('M-2-4 4-4 1 5-4 4Z', leather);
      shape('M-4-11 20-11 21-5-4-5Z', gradient('#c9d2cc', '#748894', '#3b4b57', 0, -12, 0, -4));
      box(18, -10, 4, 4, INK, 0.4); line('M-2-10 15-10', '#e9ddbc');
      break;
  }
  ctx.restore();
}

export const COWBOY_ATLAS = { width: 240, height: 288, columns: 5, sample: 3, originX: 0.5, originY: 56 / 96 } as const;

export function cowboyArtKey(look: CharacterAppearance): string {
  return `cowboy-rig-v6-${look.hat}-${look.color}-${look.skin}`;
}

export function createCowboyAtlas(look: CharacterAppearance): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = COWBOY_ATLAS.width * COWBOY_ATLAS.columns;
  canvas.height = COWBOY_ATLAS.height * Math.ceil(COWBOY_PARTS.length / COWBOY_ATLAS.columns);
  const ctx = canvas.getContext('2d')!;
  COWBOY_PARTS.forEach((part, index) => {
    const x = index % COWBOY_ATLAS.columns * COWBOY_ATLAS.width;
    const y = Math.floor(index / COWBOY_ATLAS.columns) * COWBOY_ATLAS.height;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, COWBOY_ATLAS.width, COWBOY_ATLAS.height); ctx.clip();
    ctx.translate(x + COWBOY_ATLAS.width * COWBOY_ATLAS.originX, y + COWBOY_ATLAS.height * COWBOY_ATLAS.originY);
    ctx.scale(COWBOY_ATLAS.sample, COWBOY_ATLAS.sample);
    paintCowboyPart(ctx, look, part); ctx.restore();
  });
  return canvas;
}

/** Editor and battle use the very same parts and joint transforms. */
export function paintCowboy(ctx: Context, look: CharacterAppearance, pose: CowboyPose, withGun = true): void {
  for (const bone of pose.parts) {
    if (bone.part === 'previewGun' && !withGun) continue;
    ctx.save(); ctx.translate(bone.x, bone.y); ctx.rotate(bone.rotation); ctx.scale(1, bone.scaleY);
    paintCowboyPart(ctx, look, bone.part); ctx.restore();
  }
}
