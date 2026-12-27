import type { CharacterAppearance, CharacterStyle } from '../../game/core/types';
import { artBrush, INK, shadeColor, WARM_INK } from './ArtBrush';
import { NEUTRAL_EXPRESSION, type FacialExpression } from './SpringDynamics';

type EyeStyle = 'western' | 'eastAsian' | 'feminine' | 'mediterranean';

interface HeadProfile {
  /** Anthropometric skull, cheekbone & jaw silhouette */
  cranium: string;
  jawShadow: string;
  cheekPlane: string;
  foreheadLit: string;
  /** Distinct nasal bridge & tip geometry */
  noseLit: string;
  noseShadow: string;
  nostril: readonly [number, number, number, number];
  /** Hair palette & silhouette */
  hairBase: string;
  hairLit: string;
  hairDark: string;
  hairFront: string;
  hairHighlight: string;
  /** Eye anatomy & expression geometry */
  eyeStyle: EyeStyle;
  iris: string;
  irisLit: string;
  nearEye: readonly [number, number, number, number];
  farEye: readonly [number, number, number, number];
  browWeight: number;
  /** Positive = inner brow lower, outer tail lifted (sharp martial/confident brow) */
  browLiftOuter: number;
  browY: number;
  socketShadow?: number;
  blush: number;
}

/**
 * Five distinct anthropometric head & facial archetypes:
 * - cowboy:    North American / Anglo-Celtic — sandy-chestnut hair, square jaw, crisp straight nose, deep-set hazel eyes
 * - ronin:     East Asian — jet-black topknot, refined V-taper jaw, upturned phoenix eyes & sharp sword brows
 * - operative: Sub-Saharan African — clean fade coils, high cheekbones, broader sculpted nose & full lips
 * - astronaut: Feminine Nordic/Mediterranean — copper wavy hair, heart-oval face, delicate upturned nose, large emerald eyes
 * - knight:    Mediterranean / Levantine — dark espresso wavy hair, broad noble jaw, aquiline Roman nose & full royal beard
 */
const HEAD_PROFILES: Record<CharacterStyle, HeadProfile> = {
  cowboy: {
    cranium: 'M-6.4-9.0 C-6.2-13.2-2.0-15.0 2.4-14.6 C6.3-14.2 8.0-10.6 7.9-7.0 L8.0-4.9 C8.5-4.1 8.9-3.3 8.6-2.5 C8.3-1.9 7.8-1.5 7.6-0.8 L7.3 1.7 C6.6 3.5 4.2 4.3 1.5 4.1 L-2.9 3.3 C-5.3 2.0-6.5-0.6-6.6-4.0 Z',
    jawShadow: 'M-6.3-4.2 C-4.7-2.6-3.5 0.1-1.9 1.7 C0.6 3.0 4.2 3.1 7.0 1.6 L6.3 3.4 C4.0 4.2 1.4 4.2-2.8 3.2 C-5.2 1.9-6.4-0.6-6.3-4.2 Z',
    cheekPlane: 'M-3.0-2.6 C-1.4-2.0 0.4-1.6 1.8-0.4 C0.4 0.8-1.6 0.6-3.2-0.8 Z',
    foreheadLit: 'M-1.8-12.6 C2.0-13.4 5.6-11.8 6.6-9.1 C4.2-8.6 1.2-9.0-1.8-8.6 Z',
    noseLit: 'M4.6-7.4 C5.6-5.8 6.9-4.1 8.4-2.7 C7.4-2.3 6.1-2.5 5.1-3.0 C4.7-4.5 4.5-6.0 4.6-7.4 Z',
    noseShadow: 'M5.1-2.6 C6.1-2.1 7.5-2.2 8.4-2.5 C7.9-1.6 6.7-1.4 5.4-1.7 Z',
    nostril: [6.2, -1.9, 0.38, 0.22],
    // Sun-bleached sandy chestnut hair & stubble (contrasts sharply with knight's deep espresso)
    hairBase: '#8f6239',
    hairLit: '#dfb172',
    hairDark: '#472f1d',
    hairFront: 'M-7.3-7.0 C-8.2-11.8-5.2-15.4 0.0-15.6 C5.0-15.8 8.2-13.0 8.4-9.8 C5.6-10.6 3.0-12.1 0.0-11.0 C-2.2-10.2-3.9-8.4-4.7-5.4 L-5.2-2.6-6.9-3.0 Z',
    hairHighlight: 'M-5.0-12.4 C-2.2-14.4 1.6-14.5 5.0-12.8 M-2.0-13.2 C0.6-13.6 3.2-13.0 5.4-11.6',
    eyeStyle: 'western',
    iris: '#7a5228',
    irisLit: '#dba254',
    nearEye: [0.55, -5.85, 1.72, 1.02],
    farEye: [5.55, -5.90, 1.38, 0.94],
    browWeight: 1.02,
    browLiftOuter: 0.12,
    browY: -7.9,
    socketShadow: 0.24,
    blush: 0.08,
  },
  ronin: {
    cranium: 'M-6.1-9.0 C-5.7-13.2-1.7-14.8 2.3-14.4 C6.0-14.0 7.6-10.6 7.5-7.0 L7.6-5.1 C8.0-4.3 8.3-3.5 8.0-2.8 C7.7-2.2 7.2-1.8 7.0-1.0 L6.3 1.5 C5.1 3.2 2.7 4.0 0.5 3.8 L-3.1 2.3 C-5.0 0.8-6.1-1.5-6.2-4.4 Z',
    jawShadow: 'M-5.9-4.1 C-4.3-2.2-3.1 0.2-1.5 1.5 C0.6 2.7 3.1 2.8 5.9 1.4 L4.9 3.1 C2.7 3.9 0.5 3.9-3.0 2.3 C-4.9 0.8-6.0-1.5-5.9-4.1 Z',
    cheekPlane: 'M-1.2-3.8 C1.2-4.0 3.4-3.6 4.5-2.5 C2.9-1.7 0.6-1.9-1.4-2.8 Z',
    foreheadLit: 'M-1.4-12.2 C1.8-13.0 4.9-11.6 5.9-9.1 C3.7-8.7 1.2-9.0-1.5-8.7 Z',
    noseLit: 'M4.6-6.8 C5.3-5.6 6.1-4.3 7.3-2.9 C6.5-2.6 5.6-2.8 4.9-3.2 C4.6-4.4 4.5-5.6 4.6-6.8 Z',
    noseShadow: 'M5.0-2.7 C5.8-2.3 6.8-2.4 7.4-2.7 C6.9-1.9 6.0-1.7 5.2-2.0 Z',
    nostril: [5.9, -2.15, 0.30, 0.19],
    hairBase: '#1a2030',
    hairLit: '#4c5b85',
    hairDark: '#0b0e18',
    hairFront: 'M-7.2-6.6 C-8.2-12.0-4.8-15.4 0.4-15.6 C5.2-15.8 8.0-13.0 8.2-9.8 C5.6-10.7 3.0-12.4 0.2-11.2 C-1.8-10.4-3.5-8.3-4.2-5.4 L-4.9-2.0-6.8-2.4 Z',
    hairHighlight: 'M-5.0-12.6 C-2.0-14.6 1.8-14.6 5.0-12.8 M-1.2-13.4 C1.4-13.6 3.5-12.8 5.2-11.6',
    eyeStyle: 'eastAsian',
    iris: '#182030',
    irisLit: '#475c85',
    nearEye: [0.65, -5.85, 1.82, 0.88],
    farEye: [5.48, -5.95, 1.44, 0.80],
    browWeight: 0.92,
    // Crisp martial sword-brows: inner brow slightly low, outer tail angled decisively upward!
    browLiftOuter: 0.48,
    browY: -8.0,
    socketShadow: 0.0,
    blush: 0.05,
  },
  operative: {
    cranium: 'M-6.4-9.2 C-5.9-13.4-1.6-15.0 2.5-14.6 C6.4-14.2 8.0-10.6 7.9-6.9 L7.9-4.9 C8.3-4.1 8.6-3.3 8.3-2.5 C8.0-1.9 7.5-1.5 7.4-0.8 L7.0 1.6 C6.0 3.4 3.5 4.3 1.0 4.1 L-2.9 3.1 C-5.2 1.7-6.4-0.8-6.5-4.2 Z',
    jawShadow: 'M-6.1-4.0 C-4.5-2.2-3.2 0.3-1.6 1.7 C0.8 3.0 3.9 3.1 6.7 1.6 L5.7 3.4 C3.4 4.2 0.9 4.2-2.8 3.0 C-5.1 1.6-6.2-0.8-6.1-4.0 Z',
    cheekPlane: 'M-1.4-3.6 C1.2-3.8 3.6-3.4 5.0-2.2 C3.4-1.2 1.0-1.2-1.6-2.2 Z',
    foreheadLit: 'M-1.8-12.5 C2.0-13.4 5.5-11.8 6.5-9.1 C4.2-8.7 1.2-9.0-1.8-8.6 Z',
    noseLit: 'M4.5-6.6 C5.5-5.4 6.6-4.2 7.7-2.8 C7.0-2.2 5.5-2.1 4.4-2.7 C4.3-4.0 4.3-5.4 4.5-6.6 Z',
    noseShadow: 'M4.3-2.7 C5.5-2.0 7.0-2.0 7.9-2.5 C7.4-1.5 6.0-1.2 4.6-1.6 Z',
    nostril: [5.8, -1.9, 0.52, 0.28],
    hairBase: '#1a1f28',
    hairLit: '#445264',
    hairDark: '#0e1218',
    hairFront: 'M-7.1-6.8 C-7.8-11.6-5.0-15.2 0.2-15.6 C5.2-15.8 8.0-13.4 8.2-10.2 C6.0-10.0 3.8-10.6 0.6-10.4 C-2.2-10.2-4.2-8.8-5.0-6.2 L-5.6-3.4-6.9-3.6 Z',
    hairHighlight: 'M-4.6-13.4 C-2.4-14.4 0.2-14.6 2.8-14.2 M-3.0-12.2 C-0.6-12.8 2.0-12.8 4.4-12.2',
    eyeStyle: 'western',
    iris: '#2c221d',
    irisLit: '#614a3e',
    nearEye: [0.60, -5.85, 1.72, 1.12],
    farEye: [5.55, -5.90, 1.40, 1.04],
    browWeight: 0.95,
    browLiftOuter: 0.08,
    browY: -8.0,
    socketShadow: 0.12,
    blush: 0.08,
  },
  astronaut: {
    cranium: 'M-6.0-8.8 C-5.7-13.0-1.8-14.6 2.3-14.2 C5.9-13.8 7.4-10.5 7.3-6.9 L7.3-5.1 C7.7-4.4 8.0-3.7 7.8-3.0 C7.5-2.4 7.0-2.0 6.8-1.2 L6.0 1.2 C4.9 2.9 2.6 3.6 0.6 3.3 C-2.5 2.8-5.2 0.5-6.0-3.8 Z',
    jawShadow: 'M-5.6-3.8 C-4.0-2.0-2.9 0.2-1.4 1.4 C0.6 2.5 3.1 2.5 5.6 1.2 L4.6 2.8 C2.6 3.6 0.5 3.5-2.4 2.3 C-4.6 0.9-5.7-1.1-5.6-3.8 Z',
    cheekPlane: 'M-0.2-3.4 C1.6-3.8 3.5-3.4 4.5-2.3 C3.3-1.3 1.4-1.3-0.4-2.2 Z',
    foreheadLit: 'M-1.2-12.0 C2.0-12.8 4.9-11.5 5.9-9.0 C3.8-8.5 1.3-8.9-1.4-8.5 Z',
    noseLit: 'M4.7-6.5 C5.4-5.4 6.2-4.4 7.3-3.2 C6.6-2.9 5.7-3.0 5.0-3.3 C4.8-4.4 4.6-5.5 4.7-6.5 Z',
    noseShadow: 'M5.1-3.0 C5.8-2.6 6.7-2.7 7.3-3.1 C6.9-2.3 6.0-2.1 5.2-2.4 Z',
    nostril: [5.9, -2.5, 0.25, 0.16],
    hairBase: '#91432d',
    hairLit: '#ed9861',
    hairDark: '#4a2020',
    hairFront: 'M-7.6-6.4 C-8.8-12.2-4.8-15.6 0.2-15.8 C5.0-16.0 8.0-13.2 8.2-9.4 C5.2-9.8 2.6-12.4-0.2-10.8 C-2.4-9.6-3.9-7.4-4.7-4.4 L-5.2-1.4-7.1-1.8 Z',
    hairHighlight: 'M-5.2-12.6 C-2.2-14.6 1.8-14.6 5.2-12.4 M-2.4-11.8 C0.0-13.0 2.4-12.8 4.6-11.2 M-6.4-6.4 C-6.8-4.0-6.2-1.8-5.4-0.6',
    eyeStyle: 'feminine',
    iris: '#1d7d6a',
    irisLit: '#75f0cf',
    nearEye: [0.65, -5.75, 1.82, 1.34],
    farEye: [5.40, -5.80, 1.44, 1.22],
    browWeight: 0.70,
    browLiftOuter: 0.20,
    browY: -8.25,
    socketShadow: 0.0,
    blush: 0.24,
  },
  knight: {
    cranium: 'M-6.7-9.1 C-6.2-13.4-1.8-15.0 2.5-14.6 C6.5-14.2 8.2-10.8 8.1-7.0 L8.2-5.0 C8.8-4.2 9.2-3.2 8.7-2.2 C8.4-1.6 7.8-1.2 7.6-0.5 L7.2 1.9 C6.1 3.7 3.6 4.5 1.1 4.3 L-3.1 3.2 C-5.5 1.8-6.7-0.8-6.8-4.2 Z',
    jawShadow: 'M-6.4-4.0 C-4.7-2.2-3.5 0.3-1.8 1.8 C0.7 3.1 4.1 3.2 6.9 1.7 L5.9 3.6 C3.7 4.5 1.1 4.4-3.0 3.2 C-5.4 1.8-6.5-0.8-6.4-4.0 Z',
    cheekPlane: 'M-2.2-3.0 C0.2-2.6 2.5-2.2 4.0-1.0 C2.3 0.2-0.4 0.2-2.4-1.2 Z',
    foreheadLit: 'M-1.8-12.5 C2.0-13.4 5.6-11.8 6.6-9.2 C4.2-8.8 1.2-9.2-1.8-8.8 Z',
    // Distinct slightly arched aquiline Roman nose bridge
    noseLit: 'M4.4-7.6 C5.7-6.2 7.2-4.7 8.7-2.6 C7.6-2.1 6.1-2.3 5.0-2.9 C4.5-4.4 4.3-6.0 4.4-7.6 Z',
    noseShadow: 'M5.0-2.5 C6.1-2.0 7.6-2.0 8.6-2.4 C8.1-1.4 6.8-1.1 5.3-1.5 Z',
    nostril: [6.2, -1.8, 0.42, 0.24],
    hairBase: '#33201e',
    hairLit: '#6b453a',
    hairDark: '#170f14',
    hairFront: 'M-7.7-6.8 C-8.7-11.8-5.2-15.4 0.0-15.6 C5.0-15.8 8.2-13.0 8.4-9.8 C5.6-9.8 3.2-11.5 0.2-10.6 C-2.4-9.8-4.1-7.8-4.9-5.0 L-5.5-2.0-7.5-2.0 Z',
    hairHighlight: 'M-5.2-12.6 C-2.2-14.4 1.6-14.4 5.0-12.6 M-6.4-9.2 C-4.8-10.2-2.8-10.2-1.2-9.4',
    eyeStyle: 'mediterranean',
    iris: '#2a527d',
    irisLit: '#75b8ed',
    nearEye: [0.60, -5.85, 1.74, 1.16],
    farEye: [5.55, -5.90, 1.40, 1.06],
    browWeight: 1.24,
    browLiftOuter: 0.22,
    browY: -8.0,
    socketShadow: 0.22,
    blush: 0.09,
  },
};

/** Draw one character-distinct eye tailored to its anthropometric eyeStyle and live expression. */
function paintEye(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  profile: HeadProfile,
  skinDark: string,
  expr: FacialExpression,
  farEye: boolean,
): void {
  const { eyeStyle, iris: irisColor, irisLit, hairDark: lashColor, socketShadow } = profile;
  const squeeze = Math.max(expr.blink, expr.hurt * 0.88);
  const focus = expr.focus * 0.26;
  const openY = Math.max(0.08, 1 - squeeze - focus);

  if (socketShadow && socketShadow > 0) {
    ctx.save();
    ctx.globalAlpha = socketShadow;
    ctx.fillStyle = skinDark;
    ctx.beginPath();
    ctx.ellipse(cx, cy - ry * 0.65, rx * 1.18, ry * 0.95, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (eyeStyle !== 'eastAsian') {
    ctx.strokeStyle = skinDark;
    ctx.lineWidth = eyeStyle === 'mediterranean' ? 0.44 : 0.36;
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.95, cy - ry * 1.18);
    ctx.quadraticCurveTo(cx, cy - ry * (eyeStyle === 'feminine' ? 1.62 : 1.50), cx + rx * 0.92, cy - ry * 1.12);
    ctx.stroke();
  }

  if (squeeze > 0.68) {
    ctx.strokeStyle = lashColor;
    ctx.lineWidth = eyeStyle === 'feminine' ? 0.98 : 0.88;
    ctx.beginPath();
    if (expr.hurt > 0.42) {
      const dir = farEye ? -1 : 1;
      ctx.moveTo(cx - rx * 0.85, cy - 0.52 * dir);
      ctx.lineTo(cx + rx * 0.12 * dir, cy + 0.14);
      ctx.lineTo(cx + rx * 0.85, cy + 0.52 * dir);
    } else if (eyeStyle === 'feminine') {
      ctx.moveTo(cx - rx * 0.98, cy + 0.05);
      ctx.quadraticCurveTo(cx, cy + 0.82, cx + rx * 0.98, cy - 0.12);
    } else {
      ctx.moveTo(cx - rx * 0.92, cy + 0.08);
      ctx.quadraticCurveTo(cx, cy + 0.68, cx + rx * 0.92, cy + 0.02);
    }
    ctx.stroke();
    return;
  }

  const h = ry * openY;
  // In facing-right 3/4 view: near eye outer corner is left (-x), far eye outer corner is right (+x)
  const leftCornerY = eyeStyle === 'eastAsian' ? (farEye ? 0.22 : -0.36) : 0.06;
  const rightCornerY = eyeStyle === 'eastAsian' ? (farEye ? -0.34 : 0.22) : (eyeStyle === 'feminine' ? -0.14 : -0.04);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - rx, cy + leftCornerY);
  ctx.quadraticCurveTo(cx - rx * 0.10, cy - h * (eyeStyle === 'feminine' ? 1.48 : 1.34), cx + rx, cy + rightCornerY);
  ctx.quadraticCurveTo(cx + rx * 0.08, cy + h * (eyeStyle === 'eastAsian' ? 0.92 : 1.10), cx - rx, cy + leftCornerY);
  ctx.closePath();

  const sclera = ctx.createLinearGradient(cx, cy - h, cx, cy + h);
  sclera.addColorStop(0, '#cfd5de');
  sclera.addColorStop(0.38, '#fbf8f2');
  sclera.addColorStop(1, '#ede7de');
  ctx.fillStyle = sclera;
  ctx.fill();
  ctx.clip();

  const irisX = cx + (farEye ? 0.14 : 0.26);
  const irisY = cy + expr.gazeY * 0.52;
  const irisScale = eyeStyle === 'feminine' ? 1.12 : eyeStyle === 'eastAsian' ? 0.98 : 1.02;
  const irisR = Math.min(rx * 0.68, ry * irisScale);

  const irisGrad = ctx.createLinearGradient(irisX, irisY - irisR, irisX, irisY + irisR);
  irisGrad.addColorStop(0, '#141a26');
  irisGrad.addColorStop(0.42, irisColor);
  irisGrad.addColorStop(1, irisLit);
  ctx.beginPath();
  ctx.ellipse(irisX, irisY, irisR * (farEye ? 0.86 : 0.96), irisR, 0, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(irisX + 0.05, irisY - 0.04, irisR * 0.44, irisR * 0.52, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#0e131e';
  ctx.fill();

  const glint = eyeStyle === 'feminine' ? 0.36 : 0.30;
  ctx.beginPath();
  ctx.arc(irisX - irisR * 0.32, irisY - irisR * 0.32, Math.max(0.28, irisR * glint), 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(irisX + irisR * 0.28, irisY + irisR * 0.30, Math.max(0.16, irisR * 0.18), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = lashColor;
  ctx.lineWidth = eyeStyle === 'feminine' ? 1.12 : eyeStyle === 'mediterranean' ? 1.05 : 0.92;
  ctx.beginPath();
  ctx.moveTo(cx - rx * 1.06, cy + leftCornerY);
  ctx.quadraticCurveTo(cx - rx * 0.08, cy - h * (eyeStyle === 'feminine' ? 1.52 : 1.38), cx + rx * 1.06, cy + rightCornerY);
  ctx.stroke();

  if (eyeStyle === 'feminine') {
    ctx.strokeStyle = lashColor;
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    if (!farEye) {
      ctx.moveTo(cx - rx * 0.96, cy - 0.05);
      ctx.lineTo(cx - rx * 1.32, cy - 0.58);
      ctx.moveTo(cx - rx * 0.72, cy - h * 0.72);
      ctx.lineTo(cx - rx * 1.08, cy - h * 1.05);
    } else {
      ctx.moveTo(cx + rx * 0.94, cy - 0.16);
      ctx.lineTo(cx + rx * 1.28, cy - 0.68);
    }
    ctx.stroke();
  }

  ctx.strokeStyle = skinDark;
  ctx.lineWidth = eyeStyle === 'mediterranean' ? 0.44 : 0.34;
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.65, cy + h * 0.78);
  ctx.quadraticCurveTo(cx, cy + h * 1.06, cx + rx * 0.68, cy + h * 0.72);
  ctx.stroke();
}

/** Sculpted anthropometric 3/4 adult heads: each style reads unmistakably even bareheaded & same skin tone. */
export function paintCharacterHead(
  ctx: CanvasRenderingContext2D,
  look: CharacterAppearance,
  expression: FacialExpression = NEUTRAL_EXPRESSION,
): void {
  const { shape, line, ellipse, gradient, skin, skinLight, skinWarm, skinDark, skinDeep } = artBrush(ctx, look);
  const profile = HEAD_PROFILES[look.style];
  const hair = gradient(profile.hairLit, profile.hairBase, profile.hairDark, -7, -15, 16, 14);

  // Back hair silhouettes
  if (look.style === 'ronin') {
    shape('M-5.8-10.2 C-10.4-10.6-12.8-13.6-10.4-16.6 C-8.6-18.8-5.4-18.0-4.2-15.6 L-3.6-12.6-5.4-11.0 Z', hair, INK, 0.68);
    line('M-7.9-16.8 C-9.6-16.2-9.8-14.6-9.0-13.6 M-7.4-13.4-4.9-14.8', '#e5c08b', 0.72);
    shape('M-6.4-4.4 C-8.2-1.8-8.2 1.8-6.0 3.4 L-4.8 1.2-5.4-3.4 Z', profile.hairDark, false);
  } else if (look.style === 'astronaut') {
    shape('M-7.2-10.6 C-11.0-6.0-9.6 0.8-6.6 3.2 C-5.0 4.2-3.2 3.2-2.6 1.4 L-2.6-9.8 Z', hair, WARM_INK, 0.66);
    line('M-8.6-5.2 C-9.0-1.6-7.8 1.2-6.2 2.4', profile.hairLit, 0.58);
  } else if (look.style === 'cowboy') {
    shape('M-6.6-5.4 C-7.8-2.6-7.2 0.2-5.8 1.6 L-4.8 0.0-5.4-4.2 Z', profile.hairDark, false);
  } else if (look.style === 'knight') {
    shape('M-6.8-5.8 C-8.6-2.8-8.0 0.8-6.0 2.4 L-4.8 0.4-5.4-4.2 Z', profile.hairDark, false);
  }

  // Cranium & jaw fill with warm key -> painterly SSS warmth -> cool jaw shadow
  const faceFill = ctx.createLinearGradient(-5, -14, 8, 4);
  faceFill.addColorStop(0, skinLight);
  faceFill.addColorStop(0.42, skin);
  faceFill.addColorStop(0.76, skinWarm);
  faceFill.addColorStop(1, skinDark);
  shape(profile.cranium, faceFill, WARM_INK, 0.68);

  // Subtle painterly subsurface scattering band along the jaw shadow terminator
  ctx.save();
  ctx.globalAlpha = 0.16;
  shape(profile.jawShadow, '#d96452', false);
  ctx.restore();
  shape(profile.jawShadow, skinDark, false);
  shape(profile.foreheadLit, skinLight, false);

  if (look.style === 'cowboy') {
    ctx.save();
    ctx.globalAlpha = 0.26;
    shape(profile.cheekPlane, skinDark, false);
    ctx.restore();
  } else {
    ctx.save();
    ctx.globalAlpha = look.style === 'astronaut' ? 0.34 : 0.22;
    shape(profile.cheekPlane, skinLight, false);
    ctx.restore();
  }

  const blushColor = `rgba(224,96,86,${profile.blush})`;
  ellipse(1.6, -3.2, 2.2, 1.12, blushColor);
  ellipse(5.8, -3.0, 1.0, 0.72, blushColor);

  // Character-specific nasal bridge, tip & nostril
  shape(profile.noseLit, skinLight, false);
  shape(profile.noseShadow, skinDark, false);
  ellipse(profile.nostril[0], profile.nostril[1], profile.nostril[2], profile.nostril[3], skinDeep);

  // Hair front crown, texture & cool Fresnel back-rim for dark-arena readability
  shape(profile.hairFront, hair, WARM_INK, 0.66);
  line(profile.hairHighlight, profile.hairLit, 0.72);
  line('M-6.6-8.4 C-6.8-11.6-4.6-14.2-1.4-14.8', 'rgba(212,238,255,0.34)', 0.56);
  if (look.style === 'operative') {
    shape('M-6.8-6.6 C-6.4-8.2-5.4-9.2-4.4-9.2 L-4.8-5.4-6.4-4.6 Z', 'rgba(18,24,34,0.34)', false);
  }

  // Ear
  shape('M-5.6-5.8 C-7.0-6.0-7.5-4.3-7.1-2.6 C-6.7-1.1-5.4-1.0-4.9-2.2 C-4.6-3.3-4.8-4.8-5.6-5.8 Z', skin, WARM_INK, 0.62);
  line('M-6.5-4.8 C-5.8-4.5-5.7-3.2-6.3-2.5', skinDark, 0.46);

  // Eyes & eyebrows
  const browDip = expression.focus * 0.48 + expression.hurt * 0.58;
  if (look.style === 'operative') {
    const visor = 'M-4.8-7.8 C-1.0-8.9 2.6-8.6 4.4-8.0 L7.7-8.2 C8.5-7.5 8.5-5.5 7.7-4.2 L4.6-3.8 C3.4-4.3 2.4-4.3 1.2-3.7 L-3.6-4.1 C-4.9-5.0-5.2-6.6-4.8-7.8 Z';
    const glass = gradient('#9ef0e4', '#2a5f6e', '#132634', -5, -8, 12, 5);
    shape(visor, glass, '#111b26', 0.72);
    if (expression.blink < 0.65 && expression.hurt < 0.45) {
      ellipse(0.9, -5.9, 0.95, 0.42, 'rgba(182,255,244,0.34)');
      ellipse(5.7, -5.95, 0.78, 0.38, 'rgba(182,255,244,0.34)');
    }
    shape('M-3.5-7.4-0.8-7.8-2.2-4.6-3.6-4.7 Z M5.1-7.5 7.0-7.7 5.7-4.5 4.3-4.5 Z', 'rgba(224,255,248,0.74)', false);
    line('M-3.0-6.0 0.6-6.2 M4.5-6.0 6.9-6.2', 'rgba(154,248,232,0.48)', 0.46);
    shape('M-7.5-5.6 C-6.0-6.0-4.8-4.8-5.0-2.2 C-5.2-0.7-6.9-0.6-7.6-2.0 Z', '#273847', '#111a24', 0.66);
    line('M-6.6-4.4-6.6-2.4', '#8ce8da', 0.72);
    // Compact side boom mic clear of the sculpted lips
    line('M-5.5-1.3 C-4.2 0.5-2.0 0.9 0.2 0.8', '#496472', 0.60);
    ellipse(0.4, 0.8, 0.62, 0.36, '#243a47', '#111a24', 0.38);
  } else {
    const [nx, ny, nrx, nry] = profile.nearEye;
    const [fx, fy, frx, fry] = profile.farEye;
    paintEye(ctx, nx, ny, nrx, nry, profile, skinDark, expression, false);
    paintEye(ctx, fx, fy, frx, fry, profile, skinDark, expression, true);

    // Near brow: outer tail is left (-x), inner head is right (+x)
    // Far brow: inner head is left (-x), outer tail is right (+x)
    const by = profile.browY;
    const lift = profile.browLiftOuter;
    ctx.strokeStyle = profile.hairDark;
    ctx.lineWidth = profile.browWeight;
    ctx.beginPath();
    ctx.moveTo(nx - nrx * 1.15, by - lift + browDip * 0.35);
    ctx.quadraticCurveTo(nx, by - 0.72 - lift * 0.25 + browDip * 0.2, nx + nrx * 1.05, by + lift * 0.75 + browDip);
    ctx.moveTo(fx - frx * 1.02, by + lift * 0.75 + browDip);
    ctx.quadraticCurveTo(fx, by - 0.72 - lift * 0.25 + browDip * 0.2, fx + frx * 1.08, by - lift + browDip * 0.3);
    ctx.stroke();
  }

  // Character-distinct lips, facial hair & marks (supports neutral, hurt wince & victory grin)
  const mouthColor = shadeColor(look.skin, -0.44, false);
  const lipUpper = shadeColor(look.skin, -0.34, false);
  const lipLower = shadeColor(look.skin, -0.18, false);
  const smiling = (expression.victory ?? 0) > 0.4;

  if (look.style === 'cowboy') {
    // Sandy-brown rugged western goatee & stubble framing square chin
    const beard = gradient('#a67546', '#734d30', '#3d271a', -4, -1, 11, 6);
    shape('M-4.2-1.2 C-3.2 0.4-1.4 1.0 0.6 0.6 C2.4-0.1 4.3-0.2 7.0 0.2 L6.6 2.1 C5.4 3.6 3.3 4.2 1.1 4.0 C-1.5 3.7-3.6 2.4-4.6 0.3 Z', beard, false);
    shape('M1.1 0.7 C2.7 0.2 4.6 0.3 5.7 0.8 L5.0 1.9 C3.6 2.3 2.1 2.2 1.2 1.7 Z', skinWarm, false);
    if (smiling) {
      shape('M1.5 0.9 Q3.4 1.7 5.4 0.5 Q3.6 2.2 1.5 0.9 Z', '#fbf5ea', false);
      line('M1.5 0.9 Q3.5 1.8 5.4 0.5', '#382218', 0.56);
    } else {
      line(expression.hurt > 0.3 ? 'M1.6 1.4 Q3.4 0.7 5.1 1.5' : 'M1.5 1.1 Q3.4 0.8 5.2 0.9', '#382218', 0.60);
    }
  } else if (look.style === 'knight') {
    // Deep espresso Mediterranean full royal beard & sweeping mustache
    const beard = gradient('#59382d', '#38221f', '#1a1016', -5, -1, 12, 6);
    shape('M-5.0-1.4 C-3.6-0.1-1.2 0.3 1.2 0.0 C3.4-0.5 5.2-0.4 7.5 0.1 L7.0 2.6 C5.6 4.3 3.4 4.9 1.0 4.7 C-1.8 4.3-4.2 2.8-5.3 0.6 Z', beard, false);
    shape('M0.6 0.9 C2.0 0.0 4.1 0.0 6.0 0.8 C4.9 1.3 3.3 1.2 1.8 1.4 Z', '#4d3027', false);
    line('M0.8 0.8 C2.4 0.3 4.1 0.3 5.7 0.8', '#8c614b', 0.50);
    if (smiling) {
      line('M1.7 1.5 Q3.5 2.4 5.2 1.3', '#f5ecdf', 0.62);
    } else {
      line(expression.hurt > 0.3 ? 'M1.8 1.9 Q3.4 1.3 4.9 2.0' : 'M1.8 1.7 Q3.4 1.5 5.0 1.6', '#1c1016', 0.58);
    }
  } else if (look.style === 'operative') {
    // Full sculpted lips with distinct upper bow & subtle lower lip highlight
    if (expression.hurt > 0.3) {
      shape('M1.3 1.0 C2.5 0.4 4.2 0.5 5.4 1.2 C4.3 1.9 2.5 1.9 1.3 1.0 Z', lipUpper, false);
      line('M1.5 1.2 Q3.3 0.7 5.2 1.3', '#1c1418', 0.62);
    } else if (smiling) {
      shape('M1.3 0.7 Q3.5 1.9 5.7 0.4 Q3.6 2.3 1.3 0.7 Z', '#f6f2eb', false);
      line('M1.3 0.7 Q3.5 1.8 5.7 0.4', '#1e1518', 0.58);
    } else {
      shape('M1.2 0.7 C2.2 0.1 3.2 0.2 3.9 0.4 C4.6 0.2 5.3 0.3 5.8 0.7 C4.7 1.1 2.5 1.2 1.2 0.7 Z', lipUpper, false);
      shape('M1.4 1.0 C2.7 1.2 4.5 1.1 5.6 0.9 C5.0 2.0 2.6 2.2 1.4 1.0 Z', lipLower, false);
      line('M1.3 0.9 Q3.5 1.1 5.7 0.8', '#1e1518', 0.54);
      line('M2.6 1.5 Q3.6 1.7 4.5 1.4', 'rgba(255,226,210,0.34)', 0.38);
    }
  } else if (look.style === 'astronaut') {
    // Soft luminous rose-tinted feminine lips slightly higher for sweet balanced chin
    const roseUpper = '#b85c5e';
    const roseLower = '#db7e7d';
    if (expression.hurt > 0.3) {
      line('M1.4 1.0 Q3.2 0.3 4.9 1.1', roseUpper, 0.76);
    } else if (smiling) {
      shape('M1.3 0.3 Q3.4 1.7 5.5 0.0 Q3.6 2.1 1.3 0.3 Z', '#fff6f0', false);
      line('M1.3 0.3 Q3.4 1.6 5.5 0.0', roseUpper, 0.56);
    } else {
      shape('M1.3 0.4 C2.3-0.1 3.3 0.0 3.9 0.1 C4.5-0.1 5.1 0.0 5.5 0.3 C4.5 0.7 2.4 0.8 1.3 0.4 Z', roseUpper, false);
      shape('M1.6 0.6 C2.7 1.0 4.3 1.0 5.3 0.5 C4.7 1.5 2.6 1.6 1.6 0.6 Z', roseLower, false);
      line('M1.4 0.5 Q3.3 1.0 5.4 0.3', '#7d383c', 0.44);
      line('M2.6 1.0 Q3.4 1.2 4.2 0.9', 'rgba(255,235,230,0.62)', 0.36);
    }
    ellipse(-5.9, -2.0, 0.56, 0.56, '#f7dd9c', WARM_INK, 0.38);
  } else {
    // Ronin: crisp composed sword-master mouth & refined cheek blade scar
    const mouth = expression.hurt > 0.3
      ? 'M1.2 1.4 Q3.2 0.6 5.0 1.4'
      : smiling
        ? 'M1.4 0.8 Q3.4 1.6 5.2 0.4'
        : 'M1.4 0.9 Q3.2 0.8 5.0 0.65';
    line(mouth, mouthColor, 0.64);
    line('M4.3-3.5 3.6-0.8', '#ba6d62', 0.56);
    line('M3.8-2.2 4.6-2.0', '#e3aba0', 0.38);
  }
}

/** Sculpted headwear anchored to cranial brow line (y = 0). */
export function paintHeadwear(ctx: CanvasRenderingContext2D, look: CharacterAppearance): void {
  if (look.hat === 'none') return;
  const { shape, glaze, line, ellipse, box, gradient, cylinder, gold, goldLit } = artBrush(ctx, look);

  if (look.hat === 'cowboy') {
    shape('M-9.2 1.8 Q0 4.4 9.8 1.4 Q1.0 5.0-9.2 1.8 Z', 'rgba(18,14,24,0.30)', false);
    const crown = 'M-9.8 0.2 L-8.6-5.4 C-8.0-10.2-5.0-10.6-2.0-8.0 C0.4-6.2 2.8-8.2 5.4-9.6 C8.0-10.2 8.9-7.2 9.3-5.0 L10.2 0.2 Z';
    shape(crown, cylinder('#f5ce8f', '#bd7d45', '#6e442b', '#a36b40', -9, -10, 10, 2), WARM_INK, 0.72);
    glaze(crown, 'leather', 0.35, 0.2);
    shape('M-5.4-9.2 C-3.0-6.2 0.8-6.2 3.4-7.6 L6.0-9.0 L3.6-5.6 L0.2-4.4 L-3.4-5.8 Z', 'rgba(72,40,24,0.48)', false);
    line('M-7.4-6.2 C-6.9-8.4-5.5-9.0-4.2-8.5 M2.6-7.0 5.8-8.5', '#fae4ad', 0.68);
    shape('M-9.4-2.0 Q0.2-0.2 9.6-2.4 L10.2 0.6 Q0.2 2.6-9.9 0.8 Z', '#472c24', WARM_INK, 0.66);
    line('M-8.2-1.0 Q-0.6 0.4 3.6-0.7', '#b37a54', 0.5);
    const brim = 'M-20.4-1.5 C-17.2 0.8-11.2 0.2-9.6 0.1 C0.8 2.6 11.8 0.0 15.8-1.3 C18.2-2.2 19.6-3.2 20.2-3.6 C20.4-0.3 16.6 2.0 11.8 3.3 C3.8 5.5-7.4 4.9-13.6 3.2 C-18.4 1.9-20.2-0.2-20.4-1.5 Z';
    shape(brim, cylinder('#fae0a3', '#cc9252', '#70472e', '#ad7646', -19, -2, 19, 4), WARM_INK, 0.72);
    glaze(brim, 'leather', 0.30, 0.2);
    shape('M-13.6 2.4 Q1.0 4.3 14.8 1.5 Q7.0 5.2-7.8 3.8 Z', 'rgba(54,30,22,0.56)', false);
    line('M-18.0-0.2 C-13.0 1.8-8.2 1.8 1.0 2.5 C9.0 3.2 14.8 1.3 18.4-1.1', '#fff0c2', 0.68);
    box(4.2, -2.1, 3.2, 2.4, gold, 0.5, WARM_INK);
    box(5.0, -1.5, 1.5, 1.1, '#5c3c2a', 0.2, false);
    line('M4.6-1.8 6.9-1.8', goldLit, 0.45);
    return;
  }

  if (look.hat === 'beret') {
    shape('M-8.4 1.5 Q0.2 3.5 8.8 1.1 Q0.8 4.0-8.4 1.5 Z', 'rgba(16,22,32,0.32)', false);
    const body = 'M-9.8 0.2 C-13.6-2.4-11.6-7.4-7.0-9.6 C-2.0-11.8 5.4-11.2 10.0-8.0 C13.4-5.8 13.0-2.8 9.2 0.8 Z';
    shape(body, cylinder('#9db69c', '#506c5c', '#213639', '#678572', -11, -10, 11, 2), INK, 0.72);
    glaze(body, 'fabric', 0.35, 0.2);
    shape('M-10.8-4.5 C-7.2-9.2 0.8-9.6 7.8-7.0 C1.2-7.8-5.0-6.0-9.0-3.0 Z', 'rgba(206,230,204,0.44)', false);
    shape('M-8.8-1.6 C-3.2-0.8 4.2-1.0 9.8-2.8 L9.2 0.6 C3.2 2.0-4.6 2.2-9.4 0.8 Z', 'rgba(18,28,36,0.44)', false);
    shape('M-9.6-0.5 Q0 0.4 9.6-1.3 L9.0 1.4 Q0.6 2.6-9.0 1.8 Z', '#24303a', '#121922', 0.66);
    line('M-7.8 0.4 Q-1.5 1.0 3.4 0.4', '#758b94', 0.48);
    shape('M3.8-6.0 7.4-6.5 7.7-3.6 5.9-1.8 4.0-3.0 Z', gradient('#faebb2', '#cfa968', '#7d5e32', 4, -7, 4, 5), '#1c242e', 0.58);
    line('M5.0-4.6 6.6-4.9', '#fff6d1', 0.55);
    return;
  }

  if (look.hat === 'straw') {
    shape('M-18.8 1.0 Q0 5.8 18.6 0.6 Q0 4.2-18.8 1.0 Z', 'rgba(24,18,24,0.42)', false);
    const dome = 'M-21.6-0.2 C-14.0-4.0-6.4-8.0-2.2-11.4 C-0.1-12.4 1.8-12.0 3.0-10.6 C9.2-6.4 15.2-3.2 21.4-1.0 C16.8 3.2 2.2 4.0-9.8 3.4 C-16.2 3.0-19.8 1.5-21.6-0.2 Z';
    shape(dome, cylinder('#fae5ac', '#c79a5e', '#6d503e', '#a37e55', -18, -10, 21, 6), WARM_INK, 0.72);
    glaze(dome, 'straw', 0.42, 0.22);
    shape('M-20.4 0.2 Q-8.0 1.6 2.2 0.0 L-0.4-10.8 Q7.8-5.8 20.8-1.0 Q13.6 2.6 1.2 3.3 Q-13.8 3.5-20.4 0.2 Z', 'rgba(64,42,38,0.34)', false);
    line('M-18.2-0.2 Q-9.4-4.0-1.6-10.4 M-11.2 0.6 Q-4.4-4.2-0.8-9.8 M3.2-9.0 Q9.0-4.8 15.4-1.5', '#f7da9f', 0.64);
    line('M-19.8 0.5 Q-1.8 4.2 19.0-0.4', '#fce6b0', 0.98);
    line('M-19.2 1.6 Q-2.4 5.1 17.0 1.5', '#4a3330', 0.85);
    return;
  }

  if (look.hat === 'space') {
    ctx.save();
    ctx.translate(0, 2.4);
    const dome = 'M-11.4 8.0 C-11.4-1.8-6.8-8.2 0.0-8.6 C7.2-9.0 11.8-2.2 11.8 7.8 C11.8 14.8 7.6 18.8 0.4 18.8 C-6.8 18.8-11.4 14.8-11.4 8.0 Z';
    const glass = gradient('rgba(198,244,255,0.22)', 'rgba(92,172,204,0.06)', 'rgba(28,62,92,0.26)', -10, -8, 20, 26);
    shape(dome, glass, false);
    shape('M-9.0 6.2 C-8.8-1.8-4.2-5.4-0.4-5.8 C-5.4-2.8-7.2 5.2-7.8 10.4 Z', 'rgba(238,255,252,0.58)', false);
    line('M4.2-5.4 C8.0-3.8 9.6 0.8 9.4 5.0 M7.4 14.4 C9.8 12.2 10.4 9.4 10.2 7.8', 'rgba(176,246,255,0.68)', 0.72);
    line(dome, '#192636', 2.2);
    line(dome, '#d6e6eb', 1.15);
    const ring = 'M-9.8 15.6 Q0.4 19.0 10.2 15.2 L9.0 19.0 Q0.4 22.4-8.6 19.2 Z';
    shape(ring, cylinder('#f4f7ec', '#a6c2cc', '#3b5870', '#b8d1d9', -9, 15, 10, 20), '#182433', 0.68);
    line('M-6.4 17.8 Q0.2 19.6 5.6 17.6', '#ffffff', 0.68);
    box(-13.0, 4.2, 3.6, 6.6, gradient('#8aa7ba', '#4f6d82', '#283d4f', -13, 4, 4, 7), 1.2, '#16222f');
    line('M-11.8 5.8-10.6 5.8 M-11.8 7.6-10.6 7.6', '#ffe09c', 0.72);
    ellipse(7.2, 17.4, 0.78, 0.52, '#7ef5eb');
    ctx.restore();
    return;
  }

  const plume = 'M-6.8-2.8 C-12.4-6.4-10.6-11.6-5.2-13.4 C-0.8-14.2 3.4-11.0 6.2-6.6 L5.2-1.2 Z';
  shape(plume, gradient('#f59a98', '#b03c52', '#4c2238', -9, -13, 15, 12), '#1f1928', 0.70);
  line('M-9.4-10.2 C-4.8-11.8-0.2-9.8 3.2-6.4 M-8.2-7.4-3.0-6.0', '#f7c8b2', 0.66);

  const dome = 'M-9.0 1.6 L-8.2-4.6 C-4.0-7.4-0.4-8.4 1.6-8.4 C5.4-7.6 8.2-4.8 10.2 1.6 L6.8 3.8 C2.2 4.2-3.6 4.0-7.4 3.6 Z';
  shape(dome, cylinder('#faf7ea', '#a4becd', '#425f7a', '#c4d8e2', -9, -7, 10, 4), INK, 0.72);
  glaze(dome, 'metal', 0.34, 0.18);
  shape('M1.6-8.4 C5.4-7.6 8.2-4.8 10.2 1.6 L6.8 3.6 L3.6 3.4 L5.2 1.0 Z', 'rgba(50,76,102,0.48)', false);
  shape('M0.0-7.8 1.6-8.5 2.8-7.4 4.2 2.8 2.6 4.2 1.0 2.8 Z', gradient('#fae5a8', '#d4ab68', '#7d5d32', 0, -8, 4, 12), '#1d222c', 0.60);
  line('M-6.8-0.2-5.2-4.6-1.6-5.8 M-6.4 2.5-2.0 2.9', '#ffffff', 0.72);

  const leftGuard = 'M-8.4 2.8-5.4 3.6-4.8 12.6-2.4 17.2-6.4 18.4-9.8 12.8 Z';
  shape(leftGuard, cylinder('#e6efec', '#8aa5b8', '#3c556c', '#a6bfd0', -9, 3, -3, 18), INK, 0.68);
  shape('M7.0 3.4 9.6 2.6 10.8 12.4 7.4 16.8 6.2 13.6 Z', '#6b879c', INK, 0.66);
  line('M-7.8 7.2-8.2 12.8-6.4 15.6 M8.8 7.4 9.2 12.2', '#f0f5e8', 0.58);
  ellipse(-6.8, 6.4, 0.62, 0.62, gold, '#222630', 0.38);
  ellipse(8.4, 5.4, 0.58, 0.58, gold, '#222630', 0.38);
}
