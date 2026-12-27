import type { HumanoidPart } from './HumanoidRig';
import { INK, type ArtBrush } from './ArtBrush';

/**
 * Sleek heroic orbital explorer drawn natively at 1:1 bone lengths
 * (thigh 16.5, shin 15.5, upperArm 14.5, forearm 13.5, sole y = +5).
 */
export function paintAstronaut(part: HumanoidPart, b: ArtBrush): void {
  const { shape, limb, glaze, line, ellipse, box, cylinder, cloth, light, dark, deep, steel, rubber, rubberLit, rubberDark } = b;
  const rear = part.endsWith('Back');
  const casing = rear
    ? cylinder('#a7bec5', '#74919f', '#426175', '#6e8c9c', -5, -1, 6, 16)
    : cylinder('#fffff0', '#dde8e7', '#86a9b8', '#d2e2e4', -6, -3, 7, 18);
  const seal = rear
    ? cylinder('#45606f', '#2b4150', '#1b2b38', '#334c5c', -4, 0, 4, 14)
    : cylinder('#658697', '#426272', '#263c4a', '#507284', -4, 0, 4, 14);
  const reflection = '#ffffff';
  const telemetry = '#9ef5ea';
  const accentOrange = '#e89960';

  switch (part) {
    case 'coatBack': {
      // Streamlined sci-fi EVA thruster pack
      const plss = 'M-11.6-24.2 C-7.0-25.2-4.0-22.8-3.6-19.8 L-3.6 0.2 C-6.2 1.4-9.8 1.4-12.0 0.8 L-16.0-3.2 L-16.0-19.0 C-16.0-22.4-14.2-23.8-11.6-24.2 Z';
      shape(plss, casing, INK, 0.68);
      glaze(plss, 'metal', 0.22, 0.2);
      shape('M-15.2-20.4 C-17.6-19.6-18.0-17.0-18.0-15.0 L-18.0-5.0 L-15.6-1.2 L-12.8-3.0 L-12.8-18.8 Z', steel, INK, 0.64);
      shape('M-16.6-18.8-13.8-18.0-13.8-14.4-17.0-15.2-17.0-17.8 Z', accentOrange, false);
      line('M-15.8-13.4-15.8-5.0', '#cef0f4', 0.82);
      shape('M-12.6-20.6-7.2-20.6-5.6-18.8-5.6-16.2-11.0-16.2 Z', '#345d72', false);
      line('M-11.0-18.6-8.0-18.6', telemetry, 0.85);
      break;
    }
    case 'torso': {
      shape('M-4.2-25.8 L4.4-25.8 C6.6-24.0 7.0-21.6 6.6-19.6 L-6.2-19.6 C-6.4-21.6-6.0-24.0-4.2-25.8 Z', cylinder(rubberLit, rubber, rubberDark, rubber, -6, -25, 7, -20), INK, 0.66);
      line('M-4.6-22.2 Q0.2-21.0 5.0-22.2', '#a6c4ce', 0.64);

      const hull = 'M-7.4-22.0 C-3.2-20.8 3.2-20.8 7.4-22.0 C10.0-19.8 10.6-17.0 10.0-13.6 C9.2-9.2 8.0-6.2 7.6-2.2 L7.4 2.8 C2.8 3.7-2.8 3.7-7.4 2.8 L-7.6-2.2 C-8.0-6.2-9.4-9.6-10.0-13.8 C-10.6-17.2-10.0-20.0-7.4-22.0 Z';
      shape(hull, casing, INK, 0.72);

      shape('M-9.2-17.6 Q0-13.6 9.2-17.6 L8.6-15.8 Q0-12.0-8.6-15.6 Z', dark, false);
      line('M-7.0-20.2 Q0-18.0 7.0-20.2', reflection, 0.92);

      // Chest telemetry display module
      shape('M-6.2-14.8 Q0-15.8 6.2-14.8 L6.0-8.2 L3.4-4.8 L-4.0-4.8 L-6.2-7.6 Z', '#31566b', INK, 0.64);
      shape('M-4.6-13.4 4.8-13.4 4.8-9.8-4.6-9.8 Z', '#0e2b3e', false);
      line('M-3.5-11.6-1.0-11.6 0.4-12.7 1.8-11.0 3.7-11.0', telemetry, 0.88);
      ellipse(2.9, -6.9, 0.90, 0.85, '#ffc885');
      ellipse(-2.7, -6.9, 0.68, 0.68, telemetry);

      shape('M-7.8-2.2 Q0-1.2 7.8-2.2 L7.4 2.8 Q0 3.6-7.4 2.8 Z', seal, INK, 0.66);
      box(-2.4, -2.0, 4.8, 4.4, cylinder(light, cloth, dark, cloth, -2, -2, 3, 2), 0.9, INK);
      line('M-1.2-0.2 1.2-0.2', reflection, 0.72);
      break;
    }
    case 'coatFront': {
      const pod = 'M-2.2 0.6 L3.0-0.2 Q4.8 1.0 4.8 3.8 L3.8 8.8 L-1.8 9.6 L-2.8 5.8 Z';
      shape(pod, casing, INK, 0.66);
      shape('M-2.0 1.8 3.8 1.0 3.8 3.0-2.0 3.8 Z', cloth, false);
      line('M-1.0 5.8 2.0 5.6', '#608090', 0.78);
      break;
    }
    case 'scarfTail':
      shape('M-3.0-1.0 2.0-1.8 3.0 0.2 2.0 3.0-2.0 3.6 Z', '#6b90a0', INK, 0.62);
      line('M-1.0 1.0 1.2 0.6', telemetry, 0.88);
      break;
    case 'thigh': case 'thighBack': {
      // Native 16.5 EVA ceramic thigh -> knee [-3.0, +3.0] at y = 16.5
      const fill = 'M-4.1-0.8 C-3.9-3.6-1.5-4.1 0.2-4.1 C2.4-4.1 4.1-3.0 4.2 0.2 C4.4 5.2 3.9 11.0 3.0 16.5 L-3.0 16.5 C-4.0 11.0-4.4 5.2-4.1-0.8 Z';
      const edges = 'M-4.1-0.8 C-4.4 5.2-4.0 11.0-3.0 16.5 M4.2 0.2 C4.4 5.2 3.9 11.0 3.0 16.5';
      limb(fill, edges, casing, INK, 0.68);
      shape('M-3.5 12.2 Q0 12.9 3.5 12.0 L3.0 16.5 L-3.0 16.5 Z', seal, false);
      line('M-3.5 12.2 Q0 12.9 3.5 12.0', INK, 0.52);
      if (!rear) {
        shape('M-2.9 0.6-0.4-0.2-0.3 8.0-3.3 10.0 Z', reflection, false);
        line('M2.5 1.8 2.3 8.8', dark, 0.80);
      }
      break;
    }
    case 'shin': case 'shinBack': {
      // Native 15.5 shin with ribbed pressure bellows
      const fill = 'M-3.0-1.2 L3.0-1.2 C3.3 2.6 2.9 8.2 2.1 15.8 L-2.1 15.8 C-2.9 10.8-3.6 6.8-3.4 3.0 C-3.3 1.0-3.1-0.2-3.0-1.2 Z';
      const edges = 'M-3.0-1.2 C-3.1-0.2-3.3 1.0-3.4 3.0 C-3.6 6.8-2.9 10.8-2.1 15.8 M3.0-1.2 C3.3 2.6 2.9 8.2 2.1 15.8';
      limb(fill, edges, casing, INK, 0.66);
      shape('M-3.1-1.2 L3.1-1.2 L3.2 4.0 Q0 4.6-3.3 4.0 Z', seal, false);
      line('M-3.3 4.0 Q0 4.6 3.2 4.0', INK, 0.52);
      if (!rear) {
        shape('M-2.2 6.2 2.2 5.4 2.1 11.6-2.0 13.4 Z', light, false);
        line('M-2.0 0.8 2.0 0.8 M-2.2 2.4 2.1 2.4', '#b0d4d8', 0.62);
      }
      break;
    }
    case 'boot': case 'bootBack': {
      const boot = 'M-3.2-5.4 L2.6-5.4 L3.1-0.4 C5.0 0.4 6.6 1.2 7.0 2.6 L7.0 4.2 L-4.0 4.2 L-4.0 1.4 Z';
      shape(boot, casing, INK, 0.68);
      shape('M-4.0 3.2 L7.0 3.2 L7.0 5.0 L-4.0 5.0 Z', rear ? rubberDark : '#344f60', false);
      if (!rear) {
        shape('M-3.1-4.6 2.2-4.6 2.5-2.0-3.3-2.0 Z', cloth, false);
        line('M0.8 0.4 Q3.8 0.5 5.8 2.0', reflection, 0.90);
      }
      break;
    }
    case 'upper': case 'upperBack': {
      // Native 14.5 EVA shoulder & elbow bellows [-2.6, +2.6] at y = 14.5
      const fill = 'M-3.9 0.4 C-4.0-2.9-1.9-3.7 0.2-3.7 C2.6-3.7 4.0-2.5 4.0 0.6 C4.1 4.8 3.5 9.4 2.6 14.5 L-2.6 14.5 C-3.5 9.6-4.0 4.8-3.9 0.4 Z';
      const edges = 'M-2.6 14.5 C-3.5 9.6-4.0 4.8-3.9 0.4 C-4.0-2.9-1.9-3.7 0.2-3.7 C2.6-3.7 4.0-2.5 4.0 0.6 C4.1 4.8 3.5 9.4 2.6 14.5';
      limb(fill, edges, casing, INK, 0.68);
      shape('M-3.9 0.2 C-2.4-3.2 2.4-3.2 4.0 0.4 L3.7 3.8 Q0 4.4-3.7 4.2 Z', rear ? '#688496' : cylinder(light, cloth, dark, light, -4, -2, 4, 4), INK, 0.58);
      shape('M-3.1 10.6 Q0 11.2 3.1 10.6 L2.6 14.5 L-2.6 14.5 Z', seal, false);
      line('M-3.1 10.6 Q0 11.2 3.1 10.6', INK, 0.52);
      if (!rear) {
        line('M-2.0-0.6 Q0-1.6 2.0-0.2', reflection, 0.92);
        line('M-3.6 0.0 C-2.8-2.4-0.6-3.2 1.6-2.8', b.skyRim, 0.70);
        shape('M-2.8 5.4 1.0 4.8 1.0 7.8-2.8 8.4 Z', accentOrange, false);
      }
      break;
    }
    case 'fore': case 'foreBack': {
      // Native 13.5 EVA forearm & telemetry cuff
      const fill = 'M-2.6-1.2 L2.6-1.2 C3.0 1.8 2.8 5.2 2.2 9.4 L1.8 13.8 L-1.8 13.8 L-2.2 9.4 C-2.8 5.2-2.9 1.8-2.6-1.2 Z';
      const edges = 'M-2.6-1.2 C-2.9 1.8-2.8 5.2-2.2 9.4 L-1.8 13.8 M2.6-1.2 C3.0 1.8 2.8 5.2 2.2 9.4 L1.8 13.8';
      limb(fill, edges, casing, INK, 0.66);
      shape('M-2.3 9.4 Q0 10.0 2.3 9.4 L1.8 13.8 L-1.8 13.8 Z', seal, INK, 0.56);
      if (!rear) {
        shape('M-1.8 2.4 1.0 1.6 1.0 6.0-1.8 7.0 Z', reflection, false);
        line('M-1.4 11.5 1.4 11.5', telemetry, 0.88);
      }
      break;
    }
    case 'hand': case 'handBack': {
      const glove = 'M-2.3-1.2 C-1.4-2.4 0.9-2.4 2.4-1.2 C3.2-0.4 3.2 1.2 2.4 2.3 C1.4 3.2-0.6 3.1-2.0 2.2 C-2.8 1.4-2.9-0.2-2.3-1.2 Z';
      shape(glove, casing, INK, 0.64);
      shape('M-1.7 1.4 2.1 1.2 2.5 2.2 0.4 3.0-2.0 2.1 Z', rear ? deep : seal, false);
      break;
    }
    default: break;
  }
}
