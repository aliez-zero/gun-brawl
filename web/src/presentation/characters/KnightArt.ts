import type { HumanoidPart } from './HumanoidRig';
import { INK, WARM_INK, type ArtBrush } from './ArtBrush';

/**
 * Heroic vanguard knight drawn natively at 1:1 bone lengths
 * (thigh 16.5, shin 15.5, upperArm 14.5, forearm 13.5, sole y = +5).
 */
export function paintKnight(part: HumanoidPart, b: ArtBrush): void {
  const { shape, limb, glaze, line, ellipse, box, gradient, cylinder, cloth, light, dark, deep, skin, skinDark, skinDeep, gold, goldLit, goldDark, leather, leatherLit, leatherDark } = b;
  const rear = part.endsWith('Back');
  const plate = rear
    ? cylinder('#a2bac8', '#638298', '#364d62', '#708ea2', -5, 0, 5, 16)
    : cylinder('#fcfdf2', '#adcbe0', '#486e8c', '#d2e6ec', -6, -2, 7, 18);
  const gambeson = rear
    ? cylinder('#4c5e74', '#314156', '#1f293a', '#394a60', -4, 0, 4, 15)
    : cylinder('#6d8299', '#4b5e75', '#2c3a4e', '#5c728a', -4, 0, 4, 15);
  const steelEdge = '#ffffff';

  switch (part) {
    case 'coatBack': {
      // Sweeping royal crimson cloak with gold trim (deformed organically by Verlet cloth ribbon)
      const cape = 'M-7.8-22.4 Q0-24.8 8.2-21.8 C6.8-7.4 10.0 4.6 12.2 14.8 L2.0 19.2 L-5.6 16.2 L-15.4 17.4 L-17.4 11.8 C-13.2-3.8-9.6-14.4-7.8-22.4 Z';
      shape(cape, cylinder('#d67482', '#9b3850', '#4c233e', '#82324c', -15, -18, 12, 18), WARM_INK, 0.72);
      glaze(cape, 'fabric', 0.28, 0.22);
      shape('M-8.8-18.8 C-11.8-6.4-15.2 5.2-15.6 12.0 L-12.4 16.2 L-8.2 15.0 L-10.2 11.8 C-7.2-2.2-5.2-11.0-4.2-19.6 Z', '#de7284', false);
      shape('M-1.0-16.0 C-3.6-1.8-0.8 9.2 2.0 18.8 L-5.6 16.2 L-7.2 11.8 C-7.8 0.8-3.4-8.4-1.0-16.0 Z', '#63263e', false);
      line('M-15.2 14.2-11.8 16.2-5.8 15.2 2.0 18.2 10.8 15.0', goldLit, 0.92);
      break;
    }
    case 'torso': {
      shape('M-2.6-26.2 L3.2-26.2 L3.5-20.5 L-2.9-20.5 Z', gradient(skin, skinDark, skinDeep, -3, -26, 6, 6), WARM_INK, 0.58);
      shape('M-2.5-26.0 L3.1-26.0 L2.5-23.4 C0.4-22.6-1.4-23.0-2.6-24.0 Z', 'rgba(20,18,26,0.38)', false);

      const base = 'M-7.2-21.8 C-3.0-23.2 3.0-23.2 7.2-21.6 C9.8-20.2 10.4-17.4 9.8-14.0 C9.0-9.6 7.4-6.6 7.2-2.4 L7.8 2.8 C2.6 3.7-2.8 3.7-7.6 2.8 L-7.2-2.4 C-7.4-6.8-9.0-10.2-9.8-14.6 C-10.2-17.8-9.4-20.4-7.2-21.8 Z';
      shape(base, gambeson, INK, 0.70);

      // Fluted steel gorget collar with gilt rim
      const gorget = 'M-7.8-22.0 L-0.8-20.0 L6.8-22.0 L9.4-18.6 L6.8-15.8 L-6.8-15.8 L-9.4-19.2 Z';
      shape(gorget, plate, INK, 0.66);
      line('M-6.8-20.2-0.8-18.6 5.8-20.2', goldLit, 0.85);

      // Sculpted hourglass breastplate
      const cuirass = 'M-9.2-17.4 L-0.8-15.8 L8.6-17.4 L9.4-9.6 L6.8-3.8 L0.8-1.2 L-7.6-3.8 L-9.4-9.6 Z';
      shape(cuirass, plate, INK, 0.72);
      glaze(cuirass, 'metal', 0.24, 0.2);
      shape('M-0.8-15.8 8.6-17.4 9.4-9.6 6.8-3.8 0.8-1.2 1.8-7.8 Z', 'rgba(38,66,94,0.34)', false);
      shape('M-8.4-15.6-0.8-13.8 0.2-10.2-7.6-12.0 Z', 'rgba(255,255,248,0.48)', false);
      line('M-7.6-14.6-7.6-9.4-5.8-4.8-0.8-2.8', steelEdge, 0.85);

      // Heraldic chest crest
      shape('M-3.8-13.8 0.8-12.2 4.6-13.8 3.8-8.6 0.8-6.0-2.8-8.6 Z', cylinder(light, cloth, dark, cloth, -4, -14, 5, -6), INK, 0.58);
      shape('M-2.2-11.2 0.8-9.8 3.2-11.2 2.6-9.0 0.8-7.8-1.8-9.0 Z', goldLit, false);

      // Knight's leather sword belt & gilded buckle
      const belt = 'M-8.2-2.0 Q0-1.2 8.2-2.0 L7.8 2.8 Q0 3.5-7.8 2.8 Z';
      shape(belt, cylinder(leatherLit, leather, leatherDark, leather, -8, -2, 8, 2), WARM_INK, 0.68);
      box(-1.6, -2.2, 4.8, 4.3, gradient(goldLit, gold, goldDark, -2, -2, 5, 4), 0.7, WARM_INK);
      box(-0.4, -1.0, 2.4, 1.8, leatherDark, 0.3, false);
      break;
    }
    case 'coatFront': {
      // Soft Verlet flowing front heraldic tabard + armored tasset
      const tabard = 'M-11.2 1.0-3.0 0.0 2.8 1.8 2.0 10.6-3.0 12.6-11.2 9.6 Z';
      shape(tabard, cylinder(light, cloth, dark, cloth, -11, 0, 3, 12), INK, 0.68);
      shape('M-11.2 1.0-7.6 1.0-6.8 8.6-3.0 12.6-11.2 9.6 Z', dark, false);
      line('M-10.2 7.6-4.8 10.6-3.0 10.6', goldLit, 0.90);
      const tasset = 'M-2.0 0.2 2.8 1.0 3.8 6.2 1.0 8.2-2.0 6.2 Z';
      shape(tasset, plate, INK, 0.64);
      line('M-0.5 2.0 1.6 2.5', steelEdge, 0.76);
      break;
    }
    case 'scarfTail':
      shape('M-3.8 0.0 2.8-1.0 2.0 3.0-2.8 3.0 Z', '#a34460', WARM_INK, 0.62);
      ellipse(1.0, 1.0, 1.05, 1.05, goldLit, WARM_INK, 0.52);
      break;
    case 'thigh': case 'thighBack': {
      // Native 16.5 steel cuisse over gambeson -> knee [-2.9, +2.9] at y = 16.5
      const fill = 'M-4.0-0.8 C-3.8-3.6-1.5-4.1 0.2-4.1 C2.3-4.1 4.1-3.0 4.2 0.2 C4.4 5.0 3.9 10.8 2.9 16.5 L-2.9 16.5 C-3.9 11.0-4.3 5.0-4.0-0.8 Z';
      const edges = 'M-4.0-0.8 C-4.3 5.0-3.9 11.0-2.9 16.5 M4.2 0.2 C4.4 5.0 3.9 10.8 2.9 16.5';
      limb(fill, edges, gambeson, INK, 0.68);
      const cuisse = 'M-3.5 0.8 L0.2-0.4 L3.5 1.4 L3.1 12.2 L-2.7 13.0 L-3.9 8.4 Z';
      shape(cuisse, plate, INK, 0.60);
      if (!rear) line('M-1.8 2.2-2.3 6.4-1.6 9.8', steelEdge, 0.78);
      break;
    }
    case 'shin': case 'shinBack': {
      // Native 15.5 poleyn knee cop & contoured greave
      const fill = 'M-2.9-1.2 L2.9-1.2 C3.1 2.8 2.7 8.0 2.1 15.8 L-2.1 15.8 C-2.8 10.8-3.6 6.8-3.4 3.0 C-3.3 1.0-3.1-0.2-2.9-1.2 Z';
      const edges = 'M-2.9-1.2 C-3.1-0.2-3.3 1.0-3.4 3.0 C-3.6 6.8-2.8 10.8-2.1 15.8 M2.9-1.2 C3.1 2.8 2.7 8.0 2.1 15.8';
      limb(fill, edges, gambeson, INK, 0.66);
      const poleyn = 'M-3.4 0.0 L0.2-1.2 L3.5 0.4 L2.7 3.6 L0.0 5.2 L-2.9 3.4 Z';
      shape(poleyn, plate, INK, 0.58);
      const greave = 'M-2.7 5.0 L0.0 6.0 L2.7 5.0 L2.5 14.8 L0.0 15.6 L-2.5 14.8 Z';
      shape(greave, plate, INK, 0.60);
      if (!rear) {
        line('M-1.8 0.8 0.2 2.3 2.0 0.9', goldLit, 0.76);
        line('M-0.6 7.4-0.4 13.6', steelEdge, 0.80);
      }
      break;
    }
    case 'boot': case 'bootBack': {
      const sabaton = 'M-3.1-5.4 L2.6-5.4 L2.8-0.4 C4.8 0.4 6.4 1.6 7.0 2.8 L7.0 4.2 L-4.0 4.2 L-4.0 1.4 Z';
      shape(sabaton, plate, INK, 0.68);
      shape('M-4.0 3.4 L7.0 3.4 L7.0 5.0 L-4.0 5.0 Z', '#202b3a', false);
      if (!rear) {
        shape('M-2.2-4.4 1.8-4.4 2.2-1.0-1.9-0.8 Z', '#dceef0', false);
        line('M0.2 0.5 4.6 2.0 M1.6 1.4 3.4 3.4', steelEdge, 0.78);
      }
      break;
    }
    case 'upper': case 'upperBack': {
      // Native 14.5 fluted pauldron & rerebrace -> elbow [-2.5, +2.5] at y = 14.5
      const fill = 'M-3.7 0.5 C-3.9-2.8-1.9-3.7 0.2-3.7 C2.5-3.7 3.9-2.4 3.9 0.9 C3.9 5.0 3.3 9.6 2.5 14.5 L-2.5 14.5 C-3.3 9.8-3.8 4.8-3.7 0.5 Z';
      const edges = 'M-2.5 14.5 C-3.3 9.8-3.8 4.8-3.7 0.5 C-3.9-2.8-1.9-3.7 0.2-3.7 C2.5-3.7 3.9-2.4 3.9 0.9 C3.9 5.0 3.3 9.6 2.5 14.5';
      limb(fill, edges, gambeson, INK, 0.66);
      const pauldron = 'M-4.8-0.8 C-2.6-4.2 2.6-4.2 4.8-0.8 L4.6 4.0 L0.8 6.2 L-4.4 4.6 Z';
      shape(pauldron, plate, INK, 0.64);
      const rerebrace = 'M-3.5 5.6 L0.2 6.6 L3.3 5.6 L2.8 11.0 L0.8 12.6 L-2.8 11.8 Z';
      shape(rerebrace, plate, INK, 0.58);
      if (!rear) {
        line('M-2.8-0.6 Q0.2-2.4 2.6-0.6', steelEdge, 0.92);
        line('M-4.0 0.4 C-3.2-2.0-1.2-3.2 1.2-3.0', b.skyRim, 0.70);
        line('M-3.2 3.4-0.2 4.4 3.2 3.2', goldLit, 0.78);
      }
      break;
    }
    case 'fore': case 'foreBack': {
      // Native 13.5 couter & vambrace
      const fill = 'M-2.5-1.2 L2.5-1.2 C2.9 1.8 2.7 5.2 2.2 9.4 L1.8 13.8 L-1.8 13.8 L-2.2 9.4 C-2.7 5.2-2.8 1.8-2.5-1.2 Z';
      const edges = 'M-2.5-1.2 C-2.8 1.8-2.7 5.2-2.2 9.4 L-1.8 13.8 M2.5-1.2 C2.9 1.8 2.7 5.2 2.2 9.4 L1.8 13.8';
      limb(fill, edges, plate, INK, 0.66);
      shape('M-2.2 8.2 2.2 7.8 1.8 13.8-1.8 13.8 Z', rear ? deep : gambeson, false);
      if (!rear) {
        line('M-1.6 1.0-0.6 5.6', steelEdge, 0.88);
        line('M-1.8 10.4 1.8 10.0', goldLit, 0.82);
      }
      break;
    }
    case 'hand': case 'handBack': {
      const gauntlet = 'M-2.3-1.2 C-1.4-2.4 0.9-2.4 2.4-1.2 C3.2-0.4 3.2 1.2 2.4 2.3 C1.4 3.2-0.6 3.1-2.0 2.2 C-2.8 1.4-2.9-0.2-2.3-1.2 Z';
      shape(gauntlet, plate, INK, 0.64);
      if (!rear) line('M-0.8 0.4 2.0 0.2 M-0.6 1.6 1.8 1.5', steelEdge, 0.72);
      break;
    }
    default: break;
  }
}
