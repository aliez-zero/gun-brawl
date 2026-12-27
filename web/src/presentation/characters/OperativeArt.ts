import type { HumanoidPart } from './HumanoidRig';
import { INK, WARM_INK, type ArtBrush } from './ArtBrush';

/**
 * Heroic tactical operative drawn natively at 1:1 bone lengths
 * (thigh 16.5, shin 15.5, upperArm 14.5, forearm 13.5, sole y = +5).
 */
export function paintOperative(part: HumanoidPart, b: ArtBrush): void {
  const { shape, limb, glaze, line, ellipse, box, gradient, cylinder, cloth, light, dark, deep, skyRim, skin, skinLight, skinDark, skinDeep, rubber, rubberLit, rubberDark } = b;
  const rear = part.endsWith('Back');
  const armor = cylinder('#89aba0', '#486a64', '#213640', '#70988e', -9, -21, 10, 4);
  const armorBack = cylinder('#608078', '#365250', '#1a2c36', '#567874', -12, -21, -2, 2);
  const slate = rear ? rubberDark : rubber;
  const marker = '#a6f5d8';
  const buckle = '#a6bab8';

  switch (part) {
    case 'coatBack': {
      const pack = 'M-9.4-21.0 C-6.2-22.4-2.4-21.2-2.0-18.4 L-2.6-2.4 C-4.2-0.2-8.6 0.4-11.2-1.8 C-13.0-5.0-13.0-13.4-12.0-18.4 C-11.6-19.8-10.6-20.6-9.4-21.0 Z';
      shape(pack, armorBack, INK, 0.68);
      glaze(pack, 'ripstop', 0.30, 0.2);
      shape('M-12.0-14.8-8.2-16.0-8.0-3.0-10.4-1.8-12.2-5.0 Z', '#4f736b', false);
      line('M-11.8-18.0 C-12.4-12.4-12.4-6.4-11.2-2.4', skyRim, 0.78);
      line('M-10.6-14.6-10.4-7.0 M-8.8-20.4-7.6-26.4', '#8ab2a4', 0.72);
      ellipse(-7.6, -26.6, 0.65, 0.65, marker);
      break;
    }
    case 'torso': {
      shape('M-2.6-26.2 L3.2-26.2 L3.5-20.5 L-2.9-20.5 Z', gradient(skin, skinDark, skinDeep, -3, -26, 6, 6), WARM_INK, 0.58);
      shape('M-2.5-26.0 L3.1-26.0 L2.5-23.4 C0.4-22.6-1.4-23.0-2.6-24.0 Z', 'rgba(20,20,28,0.38)', false);
      shape('M-5.0-22.2 Q0.2-20.2 5.4-22.0 L4.6-18.8 Q0.2-17.8-4.6-19.0 Z', rubberDark, INK, 0.58);

      const shirt = 'M-7.2-22.0 C-3.0-23.2 2.8-23.2 7.0-21.6 C9.6-20.2 10.2-17.4 9.6-14.0 C8.8-9.8 7.2-6.8 7.0-2.6 L7.6 2.8 C2.6 3.7-2.8 3.7-7.4 2.8 L-6.8-2.6 C-7.2-7.0-8.8-10.6-9.6-14.8 C-9.8-18.0-9.0-20.6-7.2-22.0 Z';
      shape(shirt, cylinder(light, cloth, dark, cloth, -9, -19, 10, 2), INK, 0.72);
      glaze(shirt, 'ripstop', 0.30, 0.2);

      // Sculpted ballistic plate carrier & crisp glowing IFF chevron
      const vest = 'M-7.6-21.2 L-3.8-19.2 L4.0-19.2 L7.8-21.0 L8.6-11.8 L6.8-3.0 L-7.0-3.0 L-8.6-12.2 Z';
      shape(vest, armor, INK, 0.68);
      shape('M-7.2-16.4-3.4-17.0 0.2-15.6 4.4-16.6 6.8-14.8 5.8-10.2-5.8-10.2-7.6-12.8 Z', '#1e323c', false);
      shape('M-6.2-15.4-2.8-16.0 0.8-14.6 5.4-15.4 4.8-13.8 0.8-13.0-2.8-14.4-6.2-13.8 Z', marker, false);
      shape('M-7.4-9.2-2.4-8.6-1.8-3.4-7.0-3.4 Z', '#5e8277', INK, 0.56);
      shape('M-0.8-8.6 6.6-9.2 6.4-3.4-0.2-3.4 Z', '#466962', INK, 0.56);
      line('M-6.2-7.6-3.2-7.2 M0.8-7.2 5.0-7.6', '#b0d1c2', 0.62);

      shape('M-7.8-2.2 Q0.2-1.4 7.8-2.2 L7.6 2.8 Q0.2 3.5-7.6 2.8 Z', cylinder(rubberLit, rubber, rubberDark, rubber, -8, -2, 8, 2), INK, 0.68);
      box(-2.4, -2.2, 4.8, 4.4, gradient('#dceae7', buckle, '#576b6c', -2, -2, 5, 4), 0.7, INK);
      line('M-1.0 0.0 1.0 0.0', '#244242', 0.88);
      break;
    }
    case 'coatFront': {
      const pouch = 'M-2.8 0.4 L3.0-0.4 L4.8 2.8 L3.8 10.0 L-2.0 10.6 L-3.2 6.4 Z';
      shape(pouch, armor, INK, 0.66);
      shape('M-2.2 1.4 3.0 0.6 4.0 2.8-2.2 4.4 Z', light, false);
      line('M-0.4 6.8 2.8 6.2', '#b0d1c2', 0.65);
      break;
    }
    case 'scarfTail':
      shape('M-3.8-0.8-0.8-2.8 3.0-1.8 3.2 1.0-2.0 3.0 Z', '#2d464f', INK, 0.64);
      line('M-2.0 0.2 1.2-0.8', marker, 0.85);
      break;
    case 'thigh': case 'thighBack': {
      // Native 16.5 tactical cargo thigh -> knee [-2.9, +2.9] at y = 16.5
      const fill = 'M-4.0-0.8 C-3.8-3.6-1.5-4.1 0.2-4.1 C2.3-4.1 4.1-3.0 4.2 0.2 C4.4 5.0 3.9 10.8 2.9 16.5 L-2.9 16.5 C-3.9 11.0-4.3 5.0-4.0-0.8 Z';
      const edges = 'M-4.0-0.8 C-4.3 5.0-3.9 11.0-2.9 16.5 M4.2 0.2 C4.4 5.0 3.9 10.8 2.9 16.5';
      const bdu = rear
        ? cylinder(cloth, dark, deep, dark, -4, 1, 4, 15)
        : cylinder(light, cloth, dark, cloth, -4, 1, 4, 15);
      limb(fill, edges, bdu, INK, 0.68);
      glaze(fill, 'ripstop', rear ? 0.2 : 0.32, 0.19);
      if (!rear) {
        shape('M-3.1 3.8 L2.3 3.0 L3.1 6.2 L1.5 11.2 L-2.9 10.4 Z', '#466b64', INK, 0.56);
        line('M-2.0 5.0 1.4 4.3', '#aed4c4', 0.58);
        line('M-3.5 11.4 2.9 11.0', rubberDark, 0.78);
      }
      break;
    }
    case 'shin': case 'shinBack': {
      // Native 15.5 shin with molded polymer knee pad
      const fill = 'M-2.9-1.2 L2.9-1.2 C3.1 2.8 2.6 8.0 2.0 15.8 L-2.0 15.8 C-2.7 10.8-3.6 7.0-3.4 3.0 C-3.3 1.0-3.1-0.2-2.9-1.2 Z';
      const edges = 'M-2.9-1.2 C-3.1-0.2-3.3 1.0-3.4 3.0 C-3.6 7.0-2.7 10.8-2.0 15.8 M2.9-1.2 C3.1 2.8 2.6 8.0 2.0 15.8';
      const bdu = rear
        ? cylinder(cloth, dark, deep, dark, -3, 2, 3, 15)
        : cylinder(light, cloth, dark, cloth, -3, 2, 3, 15);
      limb(fill, edges, bdu, INK, 0.66);
      shape('M-2.5-0.4 C-0.4-1.6 1.8-1.2 3.3 0.8 L2.7 5.0 C0.8 5.4-1.2 5.0-2.5 4.4 Z', rear ? rubberDark : cylinder(rubberLit, rubber, rubberDark, rubber, -2, -1, 3, 5), INK, 0.58);
      if (!rear) {
        line('M-1.2 0.8 0.8 0.2 2.2 1.2', '#b0d0c2', 0.65);
        line('M-2.2 12.2 1.6 12.4', rubberDark, 0.62);
      }
      break;
    }
    case 'boot': case 'bootBack': {
      const boot = 'M-3.0-5.4 L2.6-5.4 L2.8-0.4 C4.6 0.4 6.4 1.4 6.9 2.6 L6.9 4.5 L-4.0 4.5 L-4.0 1.6 Z';
      shape(boot, rear ? cylinder('#3b4d59', '#23323c', '#162029', '#293a46', -4, -5, 7, 5) : cylinder(rubberLit, rubber, rubberDark, '#3f5564', -4, -5, 7, 5), INK, 0.68);
      shape('M-4.0 3.4 L7.0 3.5 L7.0 5.0 L-4.0 5.0 Z', '#161f28', false);
      if (!rear) {
        shape('M-2.0-4.6 1.8-4.6 2.1-0.2 5.8 2.0 2.2 2.2-1.0 0.0 Z', '#587d75', false);
        line('M-1.4-3.2 1.4-3.2 M-1.2-1.6 1.6-1.6', '#b0ccbe', 0.62);
      }
      break;
    }
    case 'upper': case 'upperBack': {
      // Native 14.5 ballistic deltoid sleeve -> elbow [-2.5, +2.5] at y = 14.5
      const fill = 'M-3.7 0.5 C-3.9-2.8-1.9-3.7 0.2-3.7 C2.5-3.7 3.9-2.4 3.9 0.9 C3.9 5.0 3.3 9.6 2.5 14.5 L-2.5 14.5 C-3.3 9.8-3.8 4.8-3.7 0.5 Z';
      const edges = 'M-2.5 14.5 C-3.3 9.8-3.8 4.8-3.7 0.5 C-3.9-2.8-1.9-3.7 0.2-3.7 C2.5-3.7 3.9-2.4 3.9 0.9 C3.9 5.0 3.3 9.6 2.5 14.5';
      const sleeve = rear
        ? cylinder(cloth, dark, deep, dark, -4, 0, 4, 14)
        : cylinder(light, cloth, dark, cloth, -4, 0, 4, 14);
      limb(fill, edges, sleeve, INK, 0.68);
      shape('M-3.6 0.2 C-1.4-2.4 1.6-2.2 3.7 0.8 L3.0 5.6 L-3.2 6.2 Z', rear ? '#35514d' : cylinder('#7aa092', '#4e7269', '#294242', '#5d8177', -3, -1, 3, 6), INK, 0.58);
      if (!rear) {
        line('M-2.0 1.4 0.8 0.4 2.2 1.4', marker, 0.82);
        line('M-3.3-0.4 C-2.6-2.2-0.4-2.8 1.6-2.2', skyRim, 0.72);
      }
      break;
    }
    case 'fore': case 'foreBack': {
      // Native 13.5 sleeve + wrist tactical comms
      const fill = 'M-2.5-1.2 L2.5-1.2 C2.9 1.8 2.7 5.2 2.1 9.4 L1.8 13.8 L-1.8 13.8 L-2.2 9.4 C-2.7 5.2-2.8 1.8-2.5-1.2 Z';
      const edges = 'M-2.5-1.2 C-2.8 1.8-2.7 5.2-2.2 9.4 L-1.8 13.8 M2.5-1.2 C2.9 1.8 2.7 5.2 2.1 9.4 L1.8 13.8';
      const sleeve = rear
        ? cylinder(cloth, dark, deep, dark, -3, 1, 3, 13)
        : cylinder(light, cloth, dark, cloth, -3, 1, 3, 13);
      limb(fill, edges, sleeve, INK, 0.64);
      shape('M-2.2 7.4 Q0 8.0 2.2 7.2 L1.8 13.8 L-1.8 13.8 Z', slate, INK, 0.58);
      if (!rear) {
        box(-2.1, 7.6, 4.2, 3.3, '#4a6e68', 0.6, INK);
        line('M-1.0 9.2 1.0 9.2', marker, 0.82);
      }
      break;
    }
    case 'hand': case 'handBack': {
      const palm = 'M-2.2-1.2 C-1.4-2.4 0.8-2.4 2.2-1.2 C3.1-0.4 3.2 1.2 2.4 2.2 C1.4 3.1-0.6 3.0-1.9 2.2 C-2.7 1.4-2.8-0.2-2.2-1.2 Z';
      shape(palm, slate, INK, 0.62);
      shape('M-0.6-0.8 2.0-0.6 2.5 1.0-0.8 1.2 Z', rear ? skinDark : skinLight, false);
      if (!rear) line('M-1.4 1.8 1.6 1.8', cloth, 0.65);
      break;
    }
    default: break;
  }
}
