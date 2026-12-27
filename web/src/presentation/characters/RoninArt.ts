import type { HumanoidPart } from './HumanoidRig';
import { INK, WARM_INK, type ArtBrush } from './ArtBrush';

/**
 * Heroic Eastern Ronin drawn natively at 1:1 bone lengths
 * (thigh 16.5, shin 15.5, upperArm 14.5, forearm 13.5, sole y = +5).
 */
export function paintRonin(part: HumanoidPart, b: ArtBrush): void {
  const { shape, limb, glaze, line, ellipse, gradient, cylinder, cloth, light, dark, deep, skin, skinLight, skinDark, skinDeep, gold, goldLit } = b;
  const rear = part.endsWith('Back');
  const binding = '#e4d7bd';
  const bindingMid = '#c2b096';
  const bindingShadow = '#827366';
  const sash = '#a84846';
  const sashLit = '#e2856e';
  const sashDark = '#59272f';

  switch (part) {
    case 'coatBack': {
      // Rigid lacquered katana saya & compact haori back shoulder drape (keeps blade straight!)
      const cloak = 'M-7.2-20.5-2.2-22.2 1.6-16.0 C-3.0-9.0-6.6-0.4-8.2 6.0 L-15.2 9.0-16.2 3.6 Z';
      shape(cloak, cylinder(cloth, dark, deep, dark, -16, -19, 2, 8), INK, 0.68);
      glaze(cloak, 'fabric', 0.28, 0.22);
      shape('M-4.8-16.4 C-7.2-1.6-12.2 4.2-14.2 6.0 L-15.4 4.2-11.0-12.0 Z', light, false);
      // Curved lacquered katana saya, diamond-wrapped tsuka & gilded tsuba
      const saya = 'M-6.4-25.2-2.4-23.8 C-6.4-9.2-11.4 7.8-14.6 15.0 L-18.0 13.2 C-12.4-7.8-6.4-25.2-6.4-25.2 Z';
      shape(saya, cylinder('#a88262', '#593f3e', '#26212e', '#78594c', -18, -10, -4, 14), WARM_INK, 0.70);
      line('M-16.2 12.4 Q-11.6-6.8-5.8-21.6', '#d6b082', 0.70);
      shape('M-17.2 10.6-14.0 12.0-15.2 15.2-17.8 13.9 Z', gradient(goldLit, gold, '#856235', -18, 10, 4, 5), WARM_INK, 0.58);
      shape('M-7.8-26.0-4.1-24.6 0.6-34.4 C-0.2-36.2-2.6-36.4-3.1-36.0 Z', '#3b303a', INK, 0.66);
      line('M-6.3-28.6-3.6-27.3 M-5.3-30.7-2.6-29.4 M-4.2-32.8-1.5-31.5 M-3.0-34.9-0.4-33.8', binding, 0.72);
      shape('M-9.4-26.1 C-4.8-25.5-0.6-22.2 0.8-24.3 L-8.2-28.0 Z', gradient(goldLit, gold, '#846032', -9, -28, 9, 4), WARM_INK, 0.62);
      break;
    }
    case 'torso': {
      // Sculpted neck inside open kimono V
      shape('M-2.6-26.2 L3.3-26.2 L3.5-20.0 L-2.8-20.0 Z', gradient(skin, skinDark, skinDeep, -3, -26, 6, 7), WARM_INK, 0.58);
      shape('M-2.5-26.0 L3.1-26.0 L2.5-23.4 C0.4-22.6-1.4-23.0-2.6-24.0 Z', 'rgba(24,16,22,0.38)', false);

      // Heroic V-taper kosode torso -> tight obi waist -> flared hip hem
      const body = 'M-7.0-21.8 C-2.4-23.2 3.0-23.0 7.0-21.4 C9.4-20.0 10.0-17.4 9.4-14.0 C8.6-9.6 7.0-6.6 6.8-2.6 L7.6 2.8 C2.4 3.6-2.8 3.6-7.4 2.8 L-6.8-2.6 C-7.2-7.0-8.6-10.6-9.4-14.8 C-9.8-18.0-8.8-20.4-7.0-21.8 Z';
      shape(body, cylinder(light, cloth, dark, cloth, -9, -19, 10, 2), INK, 0.72);
      glaze(body, 'fabric', 0.32, 0.2);

      shape('M-9.0-15.4 C-9.0-18.2-7.2-19.8-5.4-20.2 L-2.6-12.4-5.4-9.8-7.0-5.4-8.4-11.6 Z', 'rgba(255,250,240,0.18)', false);
      shape('M3.4-11.0 8.6-15.4 7.2-5.2 3.6-3.8 2.4-6.8 Z', 'rgba(18,24,42,0.34)', false);

      // Authentic crossed kimono lapels (left over right)
      shape('M-7.8-21.0-4.8-22.8 5.6-7.2 3.2-4.0 Z', gradient('#f6ebd4', binding, bindingMid, -7, -23, 12, 18), INK, 0.64);
      shape('M-6.5-20.8-5.6-21.4 4.6-6.2 3.6-5.0 Z', bindingShadow, false);
      shape('M4.8-22.2 8.2-19.4-3.2-4.4-6.4-6.6 Z', dark, INK, 0.64);
      shape('M5.3-21.2 7.0-19.8-4.0-5.8-5.3-6.8 Z', binding, false);
      line('M-7.2-9.6-6.0-7.2 M7.2-11.8 6.2-8.8', light, 0.56);

      // Layered crimson obi sash & braided knot
      const obi = 'M-7.6-3.6 Q0-2.8 7.8-4.0 L7.6 2.8 Q0 3.4-7.6 2.8 Z';
      shape(obi, '#332c3c', INK, 0.68);
      shape('M-7.2-2.4 Q0.6-1.8 7.4-3.0 L7.2 0.6 Q0 1.2-7.3 0.9 Z', cylinder(sashLit, sash, sashDark, sash, -7, -3, 7, 1), false);
      line('M-6.5-1.3 Q0.8-0.6 6.4-1.6', '#e6a584', 0.54);
      shape('M-1.5-2.6 1.6-3.4 3.2-1.0 1.6 1.6-1.6 0.9 Z', bindingMid, INK, 0.56);
      line('M-0.5-1.6 1.3-2.3 2.3-1.0', '#f7e4c6', 0.50);
      ellipse(-6.2, -10.4, 0.54, 0.54, bindingMid);
      break;
    }
    case 'coatFront': {
      // Soft Verlet flowing front hakama apron & crimson sageo ribbon
      const apron = 'M-11.6 1.6-4.4-0.8 2.8 1.2 C3.6 5.6 4.6 8.6 4.8 9.8 L-1.2 11.8-6.4 9.2-9.8 7.4 Z';
      shape(apron, cylinder(light, cloth, dark, cloth, -11, 0, 5, 11), INK, 0.68);
      shape('M-9.8 2.6-5.0 0.6-6.4 6.8-8.8 6.4 Z M-3.6 2.0-0.4 2.8 2.8 8.6-1.8 9.8 Z', 'rgba(255,250,238,0.18)', false);
      line('M-10.2 4.8-8.4 7.0-6.0 7.8 M-0.2 9.0 3.0 8.2', binding, 0.62);
      shape('M-4.8 0.8-1.6 0.3-0.5 4.0-1.3 12.2-3.8 11.4-4.2 5.0 Z', cylinder(sashLit, sash, sashDark, sash, -5, 1, 0, 12), INK, 0.64);
      line('M-3.8 2.4-2.6 2.1-2.0 6.8-2.4 9.8', '#e6a484', 0.52);
      break;
    }
    case 'scarfTail':
      // Trailing crimson headband/sash tail (Verlet horizontal ribbon x in [-14, +3.5])
      shape('M3.0-0.8 C-2.2-2.2-7.6-1.4-13.6 2.2 L-7.4 2.4 L-9.4 5.8 L0.4 3.4 Z', cylinder(sashLit, sash, sashDark, sash, -13, -2, 3, 6), INK, 0.64);
      line('M-11.2 1.4-5.8 0.0-0.4 0.4', '#eaab8a', 0.54);
      break;
    case 'thigh': case 'thighBack': {
      // Native 16.5 pleated hakama thigh -> knee [-3.0, +3.0] at y = 16.5
      const fill = 'M-4.3-1.0 C-3.9-3.7-1.5-4.1 0.2-4.1 C2.5-4.1 4.2-3.0 4.4 0.2 C5.0 5.2 5.0 10.4 4.2 13.4 L3.0 16.5 L-3.0 16.5 L-4.6 13.0 C-5.2 9.2-4.9 4.0-4.3-1.0 Z';
      const edges = 'M-4.3-1.0 C-4.9 4.0-5.2 9.2-4.6 13.0 L-3.0 16.5 M4.4 0.2 C5.0 5.2 5.0 10.4 4.2 13.4 L3.0 16.5';
      const clothGrad = rear
        ? cylinder(cloth, dark, deep, dark, -5, 1, 5, 15)
        : cylinder(light, cloth, dark, cloth, -5, 1, 5, 15);
      limb(fill, edges, clothGrad, INK, 0.68);
      glaze(fill, 'fabric', rear ? 0.2 : 0.32, 0.2);
      if (!rear) {
        shape('M-3.5 0.2-1.2 1.2-0.6 7.8-2.6 14.4-3.8 12.6 Z', 'rgba(255,250,240,0.18)', false);
        line('M-0.8 6.8-1.6 13.2 M1.4 5.6 2.2 12.8', 'rgba(18,24,42,0.34)', 0.52);
      }
      break;
    }
    case 'shin': case 'shinBack': {
      // Native 15.5 calf wrapped in crisp kyahan shin bindings
      const fill = 'M-3.0-1.2 L3.0-1.2 C3.2 2.4 2.7 8.2 2.0 15.8 L-2.0 15.8 C-2.7 10.8-3.6 6.8-3.4 3.0 C-3.3 1.0-3.1-0.2-3.0-1.2 Z';
      const edges = 'M-3.0-1.2 C-3.1-0.2-3.3 1.0-3.4 3.0 C-3.6 6.8-2.7 10.8-2.0 15.8 M3.0-1.2 C3.2 2.4 2.7 8.2 2.0 15.8';
      limb(fill, edges, rear ? deep : dark, INK, 0.66);
      const wrap = 'M-3.2 4.6 Q0 5.5 2.9 4.6 L2.0 15.2 L-2.0 15.4 Z';
      shape(wrap, rear ? cylinder(bindingMid, bindingShadow, '#4e4747', bindingShadow, -3, 5, 3, 15) : cylinder('#f5ebd2', binding, bindingShadow, bindingMid, -3, 5, 3, 15), false);
      line('M-3.2 4.6 Q0 5.5 2.9 4.6', INK, 0.52);
      line('M-2.9 7.2 2.5 8.8 M-2.6 10.2 2.3 11.8 M-2.3 13.2 2.0 14.4', '#4d4652', 0.58);
      break;
    }
    case 'boot': case 'bootBack':
      shape('M-2.8-5.2 L2.4-5.2 L2.8-0.4 C4.5 0.4 6.2 1.6 6.8 2.8 L6.8 4.6 L-4.0 4.6 L-4.0 1.4 Z', rear ? '#2a2734' : cylinder('#6b6374', '#453f4d', '#24212c', '#504a5a', -4, -5, 7, 5), INK, 0.68);
      shape('M-4.0 3.4 L6.9 3.6 L7.0 5.0 L-4.0 5.0 Z', '#181c26', false);
      if (!rear) {
        shape('M-2.4-3.6 2.2-3.0 2.5-1.5-2.6-2.0 Z', bindingMid, false);
        line('M-0.4 0.2 2.4 1.4 5.0 2.0', binding, 0.62);
      }
      break;
    case 'upper': case 'upperBack': {
      // Native 14.5 martial sleeve -> elbow tie [-2.5, +2.5] at y = 14.5
      const fill = 'M-3.9 0.4 C-4.0-2.9-1.9-3.7 0.2-3.7 C2.6-3.7 4.0-2.5 4.1 0.6 C4.5 4.2 4.9 7.8 4.2 11.2 L2.5 14.5 L-2.5 14.5 L-4.3 11.0 C-4.9 7.6-4.3 3.8-3.9 0.4 Z';
      const edges = 'M-2.5 14.5 L-4.3 11.0 C-4.9 7.6-4.3 3.8-3.9 0.4 C-4.0-2.9-1.9-3.7 0.2-3.7 C2.6-3.7 4.0-2.5 4.1 0.6 C4.5 4.2 4.9 7.8 4.2 11.2 L2.5 14.5';
      const sleeve = rear
        ? cylinder(cloth, dark, deep, dark, -4, 0, 4, 14)
        : cylinder(light, cloth, dark, cloth, -4, 0, 4, 14);
      limb(fill, edges, sleeve, INK, 0.68);
      shape('M-3.8 10.8 Q0 11.8 3.8 10.8 L2.5 14.5 L-2.5 14.5 Z', rear ? deep : dark, false);
      line('M-3.2 11.6 Q0 12.3 3.2 11.6', bindingMid, 0.72);
      if (!rear) line('M-3.5 0.0 C-2.8-2.4-0.6-3.1 1.6-2.8', b.skyRim, 0.65);
      break;
    }
    case 'fore': case 'foreBack': {
      // Native 13.5 bound forearm
      const fill = 'M-2.5-1.2 L2.5-1.2 C2.9 1.8 2.7 5.2 2.1 9.4 L1.7 13.8 L-1.7 13.8 L-2.2 9.4 C-2.7 5.2-2.8 1.8-2.5-1.2 Z';
      const edges = 'M-2.5-1.2 C-2.8 1.8-2.7 5.2-2.2 9.4 L-1.7 13.8 M2.5-1.2 C2.9 1.8 2.7 5.2 2.1 9.4 L1.7 13.8';
      limb(fill, edges, rear ? cylinder(skin, skinDark, skinDeep, skinDark, -3, 1, 3, 13) : cylinder(skinLight, skin, skinDark, skin, -3, 1, 3, 13), WARM_INK, 0.64);
      const wrap = 'M-2.4 4.0 Q0 4.8 2.4 4.0 L1.8 13.0 L-1.8 13.0 Z';
      shape(wrap, rear ? cylinder(bindingMid, bindingShadow, '#4e4747', bindingShadow, -2, 4, 2, 13) : cylinder('#f7ebd2', binding, bindingShadow, bindingMid, -2, 4, 2, 13), false);
      line('M-2.3 4.0 Q0 4.8 2.3 4.0', WARM_INK, 0.48);
      line('M-2.2 5.9 2.0 7.1 M-2.0 8.2 1.9 9.4 M-1.9 10.5 1.7 11.7', '#5b5254', 0.55);
      break;
    }
    case 'hand': case 'handBack': {
      const palm = 'M-2.2-1.2 C-1.4-2.4 0.8-2.4 2.2-1.2 C3.1-0.4 3.2 1.2 2.4 2.2 C1.4 3.1-0.6 3.0-1.9 2.2 C-2.7 1.4-2.8-0.2-2.2-1.2 Z';
      shape(palm, rear ? skinDark : cylinder(skinLight, skin, skinDark, skin, -2, -2, 3, 3), WARM_INK, 0.62);
      line('M-0.4-1.4 C0.8-1.4 1.6-0.8 1.9-0.1 M0.1 0.6 2.0 0.5 M0.0 1.6 1.8 1.6', rear ? skinDeep : skinDark, 0.42);
      break;
    }
    default: break;
  }
}
