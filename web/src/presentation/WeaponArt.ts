import { getWeapon } from '../content/weapons';
import type { WeaponId } from '../game/core/types';

const WIDTH = 160;
const HEIGHT = 80;
const SAMPLE = 3;

export const WEAPON_ART = {
  width: WIDTH,
  height: HEIGHT,
  gripX: 46,
  gripY: 46,
  /** Canvas is 3x; this display scale makes rifles readable without covering the body. */
  displayScale: 0.55 / SAMPLE,
  handX: 16,
  handY: 24,
} as const;

/**
 * Scale relative to the 160x80 art grid. The generated canvas is SAMPLE=3
 * larger, so weaponDisplayScale() divides by SAMPLE; HumanoidWeaponPose also
 * multiplies by SAMPLE=3 when converting grip/support coordinates.
 */
const MODEL_SCALE: Partial<Record<WeaponId, number>> = {
  pistol: 0.48, p1911: 0.46, deagle: 0.52,
  smg: 0.42, ump45: 0.42, vector: 0.4, uzi: 0.38,
  rifle: 0.5, m416: 0.5, akm: 0.51, 'scar-l': 0.52,
  shotgun: 0.5, s686: 0.48, s1897: 0.51, s12k: 0.47,
  sniper: 0.56, kar98k: 0.56, m24: 0.57, awm: 0.57,
  rocket: 0.54, m72: 0.48, rpg7: 0.54, at4: 0.55,
  gatling: 0.6, cannon: 0.62, hellfire: 0.58,
};

export function weaponDisplayScale(id: WeaponId): number {
  const scale = MODEL_SCALE[id];
  return (scale === undefined ? WEAPON_ART.displayScale : scale / SAMPLE) * 0.72;
}

// High-contrast tactical palette: dark arenas require crisp value separation,
// specular ridges, and deep cool-black outlines so every silhouette reads cleanly.
const OUTLINE = '#0a1116';
const STEEL_DEEP = '#242f36';
const STEEL_DARK = '#3a4852';
const STEEL = '#6d7f88';
const STEEL_LIGHT = '#a9bcc2';
const STEEL_BRIGHT = '#d4e2e6';
const POLY_DEEP = '#1f2826';
const POLY_DARK = '#323f3c';
const POLY = '#4d5d56';
const TAN_DARK = '#6d6247';
const TAN = '#a8966e';
const TAN_LIGHT = '#cbb98e';
const OLIVE_DARK = '#3d4a3a';
const OLIVE = '#5d6e54';
const WOOD_DARK = '#59361d';
const WOOD = '#965c2e';
const WOOD_LIGHT = '#c48349';
const BRASS = '#e5b84b';
const BRASS_LIGHT = '#fae18c';
const RUBBER = '#20262b';

type Ctx = CanvasRenderingContext2D;

interface GunMeta {
  tip: number;
  bore: number;
  muzzleX?: number;
  muzzleY?: number;
  accent: string;
}

const META: Record<WeaponId, GunMeta> = {
  pistol: { tip: 74, bore: 28, muzzleX: 75.5, accent: '#e8c56a' },
  p1911: { tip: 78, bore: 28, muzzleX: 79.5, accent: '#e8c56a' },
  deagle: { tip: 86, bore: 27, muzzleY: 26.25, accent: '#e8c56a' },
  smg: { tip: 114, bore: 30, accent: '#4fc3b1' },
  ump45: { tip: 114, bore: 30, accent: '#4fc3b1' },
  vector: { tip: 106, bore: 29, accent: '#f0a23a' },
  uzi: { tip: 94, bore: 30, accent: '#e05a4f' },
  rifle: { tip: 146, bore: 30, accent: '#f0a23a' },
  m416: { tip: 146, bore: 30, accent: '#f0a23a' },
  akm: { tip: 144, bore: 30, muzzleY: 30.3, accent: '#e05a4f' },
  'scar-l': { tip: 148, bore: 30, accent: '#f0a23a' },
  shotgun: { tip: 148, bore: 30, muzzleY: 25.9, accent: '#e05a4f' },
  s686: { tip: 144, bore: 29, muzzleY: 27.3, accent: '#e05a4f' },
  s1897: { tip: 148, bore: 29, muzzleY: 25.9, accent: '#e05a4f' },
  s12k: { tip: 138, bore: 30, muzzleY: 30.5, accent: '#e05a4f' },
  sniper: { tip: 150, bore: 31, muzzleY: 26.8, accent: '#b48ce0' },
  kar98k: { tip: 150, bore: 31, muzzleY: 26.8, accent: '#b48ce0' },
  m24: { tip: 148, bore: 31, muzzleY: 27.4, accent: '#b48ce0' },
  awm: { tip: 150, bore: 31, muzzleY: 27.2, accent: '#b48ce0' },
  rocket: { tip: 148, bore: 30, accent: '#f2c94c' },
  m72: { tip: 138, bore: 30, accent: '#9bc96b' },
  rpg7: { tip: 148, bore: 30, accent: '#f2c94c' },
  at4: { tip: 150, bore: 30, accent: '#f2c94c' },
  gatling: { tip: 144, bore: 31, accent: '#ff9d2e' },
  cannon: { tip: 152, bore: 31, accent: '#ff4f6d' },
  hellfire: { tip: 150, bore: 30, accent: '#ff3b1f' },
};

function tint(hex: string, amount: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number): number => {
    const base = (value >> shift) & 255;
    return Math.max(0, Math.min(255, Math.round(amount >= 0 ? base + (255 - base) * amount : base * (1 + amount))));
  };
  return `rgb(${channel(16)},${channel(8)},${channel(0)})`;
}

function verticalMetallic(ctx: Ctx, y: number, h: number, hex: string): CanvasGradient | string {
  if (h <= 2.5 || !/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, tint(hex, 0.36));
  grad.addColorStop(0.24, tint(hex, 0.14));
  grad.addColorStop(0.58, hex);
  grad.addColorStop(0.88, tint(hex, -0.34));
  grad.addColorStop(1, tint(hex, -0.18));
  return grad;
}

/** Outlined, bevel-lit metallic/polymer panel with specular ridge & bottom bounce. */
function slab(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  radius: number | number[] = 1.8,
  strokeWidth = 1.5,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = verticalMetallic(ctx, y, h, fill);
  ctx.fill();
  if (h >= 5) {
    const r = typeof radius === 'number' ? radius : Math.max(radius[0] ?? 1, radius[1] ?? 1);
    ctx.beginPath();
    ctx.moveTo(x + Math.min(r + 0.5, w * 0.25), y + 1.0);
    ctx.lineTo(x + w - Math.min(r + 0.5, w * 0.25), y + 1.0);
    ctx.strokeStyle = 'rgba(255,255,255,0.44)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
  if (h >= 9) {
    ctx.beginPath();
    ctx.moveTo(x + 2, y + h - 1.2);
    ctx.lineTo(x + w - 2, y + h - 1.2);
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
  if (strokeWidth > 0) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = strokeWidth;
    ctx.stroke();
  }
}

/** Cylindrical barrel shading: bright upper specular streak + deep lower belly. */
function barrelTube(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  radius = 1.5,
  strokeWidth = 1.4,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, tint(fill, -0.15));
  grad.addColorStop(0.26, tint(fill, 0.45));
  grad.addColorStop(0.45, tint(fill, 0.12));
  grad.addColorStop(0.82, tint(fill, -0.38));
  grad.addColorStop(1, tint(fill, -0.18));
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = strokeWidth;
  ctx.stroke();
}

/** Wood panel with warm gradient and subtle wood grain streaks. */
function woodSlab(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  fill = WOOD,
  radius: number | number[] = 2,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, tint(fill, 0.28));
  grad.addColorStop(0.45, fill);
  grad.addColorStop(1, tint(fill, -0.36));
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = 'rgba(42,18,6,0.34)';
  ctx.lineWidth = 0.9;
  for (let row = y + 3; row < y + h - 1; row += 3.5) {
    ctx.beginPath();
    ctx.moveTo(x - 2, row);
    ctx.bezierCurveTo(x + w * 0.3, row - 1.4, x + w * 0.65, row + 1.4, x + w + 2, row - 0.3);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,228,184,0.32)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x + 2, y + 1.4);
  ctx.lineTo(x + w - 2, y + 1.4);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/** Shaded polygon with vertical bevel gradient and crisp outline. */
function poly(ctx: Ctx, points: number[], fill: string, strokeWidth = 1.5, grain = false): void {
  let minY = Infinity;
  let maxY = -Infinity;
  let minX = Infinity;
  let maxX = -Infinity;
  for (let i = 0; i < points.length; i += 2) {
    minX = Math.min(minX, points[i]!);
    maxX = Math.max(maxX, points[i]!);
    minY = Math.min(minY, points[i + 1]!);
    maxY = Math.max(maxY, points[i + 1]!);
  }
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
  ctx.closePath();
  ctx.fillStyle = verticalMetallic(ctx, minY, maxY - minY, fill);
  ctx.fill();
  if (grain) {
    ctx.clip();
    ctx.strokeStyle = 'rgba(42,18,6,0.30)';
    ctx.lineWidth = 0.9;
    for (let y = minY + 3; y < maxY - 1; y += 3.8) {
      ctx.beginPath();
      ctx.moveTo(minX, y);
      ctx.bezierCurveTo(minX + (maxX - minX) * 0.35, y - 1.6, minX + (maxX - minX) * 0.7, y + 1.6, maxX, y);
      ctx.stroke();
    }
  }
  ctx.restore();
  if (strokeWidth > 0) {
    ctx.beginPath();
    ctx.moveTo(points[0]!, points[1]!);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
    ctx.closePath();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = strokeWidth;
    ctx.stroke();
  }
}

function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, width = 1.2): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function circle(ctx: Ctx, x: number, y: number, r: number, fill: string, strokeWidth = 1.3): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (strokeWidth > 0) {
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = strokeWidth;
    ctx.stroke();
  }
}

function rivet(ctx: Ctx, x: number, y: number, r = 1.35): void {
  circle(ctx, x, y, r, STEEL_DEEP, 0.7);
  circle(ctx, x - r * 0.25, y - r * 0.25, r * 0.45, STEEL_LIGHT, 0);
}

/** Picatinny top tactical rail with individual teeth and specular ticks. */
function picatinnyRail(ctx: Ctx, x: number, y: number, w: number, h = 3.2): void {
  slab(ctx, x, y, w, h, STEEL_DEEP, 0.8, 1.1);
  const step = 4.2;
  for (let tx = x + 2; tx < x + w - 2.5; tx += step) {
    ctx.fillStyle = STEEL;
    ctx.fillRect(tx, y - 0.9, 2.1, 1.4);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(tx, y - 0.9, 2.1, 0.5);
  }
}

/** Angled or vertical cooling/M-LOK slots with recessed inner lip. */
function ventSlots(ctx: Ctx, x: number, y: number, count: number, spacing: number, w: number, h: number): void {
  for (let i = 0; i < count; i++) {
    const sx = x + i * spacing;
    ctx.beginPath();
    ctx.roundRect(sx, y, w, h, Math.min(w, h) * 0.45);
    ctx.fillStyle = '#11181d';
    ctx.fill();
    line(ctx, sx + 0.5, y + h + 0.4, sx + w - 0.5, y + h + 0.4, 'rgba(255,255,255,0.22)', 0.7);
  }
}

/** Detailed trigger guard + curved trigger + ergonomic pistol grip with checkering. */
function drawErgonomicGrip(
  ctx: Ctx,
  x: number,
  topY: number,
  w: number,
  h: number,
  skew: number,
  fill: string,
  wood = false,
): void {
  // Trigger guard & curved trigger
  ctx.beginPath();
  ctx.moveTo(x + w - 1, topY + 0.5);
  ctx.lineTo(x + w + 10, topY + 0.5);
  ctx.quadraticCurveTo(x + w + 11, topY + 9.5, x + w + 4, topY + 9.5);
  ctx.lineTo(x + w - 2, topY + 9.5);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.1;
  ctx.stroke();
  ctx.strokeStyle = STEEL_DARK;
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Curved metal trigger
  ctx.beginPath();
  ctx.moveTo(x + w + 4.2, topY + 1.2);
  ctx.quadraticCurveTo(x + w + 2.0, topY + 5.2, x + w + 5.2, topY + 7.2);
  ctx.strokeStyle = STEEL_LIGHT;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Grip body
  poly(ctx, [
    x + skew, topY,
    x + w + skew, topY,
    x + w + 0.8, topY + h,
    x - 0.8, topY + h,
  ], fill, 1.5, wood);

  // Subtle grip texture ridges
  for (let row = topY + 4; row < topY + h - 3; row += 3.2) {
    const t = (row - topY) / h;
    const gx = x + skew * (1 - t);
    line(ctx, gx + 2, row, gx + w - 2, row + 0.7, 'rgba(0,0,0,0.34)', 0.9);
    line(ctx, gx + 2, row + 0.8, gx + w - 2, row + 1.5, 'rgba(255,255,255,0.12)', 0.5);
  }
  // Base magwell / grip cap
  slab(ctx, x - 1.4, topY + h - 2.4, w + 2.8, 3.2, STEEL_DEEP, 1, 1.1);
}

/** Precision optical sights: holo, acog, sniper, railgun. */
function drawOptic(
  ctx: Ctx,
  style: 'holo' | 'acog' | 'sniper' | 'railgun',
  x: number,
  railY: number,
  accent: string,
): void {
  if (style === 'holo') {
    slab(ctx, x, railY - 4, 18, 4.2, STEEL_DEEP, 1, 1.1);
    slab(ctx, x + 2, railY - 12, 14, 9, STEEL_DARK, 2, 1.3);
    // Viewing window with cyan/amber glint
    ctx.beginPath();
    ctx.roundRect(x + 4.5, railY - 10, 9, 5.2, 1);
    const glass = ctx.createLinearGradient(x + 4, railY - 10, x + 13, railY - 5);
    glass.addColorStop(0, '#9be7ff');
    glass.addColorStop(0.55, '#2b5870');
    glass.addColorStop(1, '#12222c');
    ctx.fillStyle = glass;
    ctx.fill();
    circle(ctx, x + 9, railY - 7.4, 1.1, accent, 0);
    return;
  }

  if (style === 'acog') {
    slab(ctx, x + 3, railY - 4, 14, 4.2, STEEL_DEEP, 1, 1.1);
    poly(ctx, [
      x, railY - 11.5,
      x + 8, railY - 10.5,
      x + 22, railY - 13,
      x + 25, railY - 13,
      x + 25, railY - 3.5,
      x + 22, railY - 3.5,
      x + 8, railY - 5.5,
      x, railY - 4.5,
    ], STEEL_DARK, 1.3);
    line(ctx, x + 9, railY - 11.4, x + 21, railY - 12.2, accent, 1.4);
    // Lens glint
    ctx.beginPath();
    ctx.ellipse(x + 23.6, railY - 8.2, 1.6, 3.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#89dbff';
    ctx.fill();
    return;
  }

  // Sniper & Railgun long scopes
  const isRail = style === 'railgun';
  const w = isRail ? 52 : 46;
  const h = isRail ? 13.5 : 11.5;
  const tubeY = railY - h - 2.5;
  // Twin mount rings
  slab(ctx, x + 11, railY - 6, 4.5, 6.5, STEEL_DARK, 1, 1.1);
  slab(ctx, x + w - 18, railY - 6, 4.5, 6.5, STEEL_DARK, 1, 1.1);
  // Central tube + flared ocular (left) & objective bell (right)
  poly(ctx, [
    x, tubeY + 0.5,
    x + 10, tubeY + 0.5,
    x + 14, tubeY + 2.4,
    x + w - 16, tubeY + 2.4,
    x + w - 11, tubeY - 0.8,
    x + w, tubeY - 0.8,
    x + w, tubeY + h + 0.8,
    x + w - 11, tubeY + h + 0.8,
    x + w - 16, tubeY + h - 2.4,
    x + 14, tubeY + h - 2.4,
    x + 10, tubeY + h - 0.5,
    x, tubeY + h - 0.5,
  ], isRail ? '#28313b' : '#253036', 1.4);

  // Elevation turret knob on top
  slab(ctx, x + w * 0.44, tubeY - 1.2, 6, 4.2, STEEL, 1, 1);
  // Mount rings wrapping the scope tube
  slab(ctx, x + 11, tubeY + 1.5, 4.5, h - 3, STEEL_LIGHT, 1, 1);
  slab(ctx, x + w - 18, tubeY + 1.5, 4.5, h - 3, STEEL_LIGHT, 1, 1);

  if (isRail) {
    // Low-profile laser rangefinder module with safe top margin inside 80px art grid
    slab(ctx, x + 16, tubeY - 2.6, 18, 3.6, STEEL_DARK, 1, 1);
    line(ctx, x + 18, tubeY - 0.8, x + 31, tubeY - 0.8, accent, 1.4);
  }

  // Objective & ocular coated lenses
  const lensGrad = ctx.createLinearGradient(0, tubeY, 0, tubeY + h);
  if (isRail) {
    lensGrad.addColorStop(0, '#ffd4dd');
    lensGrad.addColorStop(0.45, '#ff4f6d');
    lensGrad.addColorStop(1, '#4f1020');
  } else {
    lensGrad.addColorStop(0, '#dff7ff');
    lensGrad.addColorStop(0.45, '#5ca8cf');
    lensGrad.addColorStop(1, '#1a2f40');
  }
  ctx.beginPath();
  ctx.ellipse(x + w - 1.5, tubeY + h / 2, 2.2, h / 2 - 0.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = lensGrad;
  ctx.fill();
  circle(ctx, x + w - 2.1, tubeY + h * 0.34, 0.9, '#ffffff', 0);

  // Subtle metallic highlight stripe along scope body
  line(ctx, x + 15, tubeY + 3.8, x + w - 16, tubeY + 3.8, 'rgba(255,255,255,0.34)', 1);
}

/** Detailed muzzle attachments: cage flash hider, slant AK brake, heavy multi-chamber brake. */
function drawMuzzleDevice(
  ctx: Ctx,
  tip: number,
  bore: number,
  h: number,
  style: 'cage' | 'slant' | 'heavy-brake' | 'tactical-brake' | 'sight-ring',
  accent?: string,
): void {
  if (style === 'cage') {
    slab(ctx, tip - 10, bore - h / 2 - 1.2, 10, h + 2.4, STEEL_DARK, 1.2, 1.3);
    ventSlots(ctx, tip - 8, bore - h / 2 + 0.5, 2, 3.6, 2.1, h - 1);
    return;
  }
  if (style === 'slant') {
    poly(ctx, [
      tip - 8, bore - h / 2 - 1,
      tip - 1, bore - h / 2 - 1,
      tip, bore + h / 2 + 1,
      tip - 8, bore + h / 2 + 1,
    ], STEEL_DARK, 1.3);
    return;
  }
  if (style === 'heavy-brake') {
    // Multi-chamber anti-materiel arrowhead brake
    poly(ctx, [
      tip - 18, bore - h / 2 - 2.8,
      tip - 3, bore - h / 2 - 4,
      tip, bore - h / 2 - 1.2,
      tip, bore + h / 2 + 1.2,
      tip - 3, bore + h / 2 + 4,
      tip - 18, bore + h / 2 + 2.8,
    ], STEEL_DARK, 1.5);
    for (let sx = tip - 15; sx <= tip - 6; sx += 4.5) {
      poly(ctx, [
        sx, bore - h / 2 - 1.8,
        sx + 2.6, bore - h / 2 - 1.8,
        sx + 1.4, bore + h / 2 + 1.8,
        sx - 1.2, bore + h / 2 + 1.8,
      ], '#0c1318', 0);
    }
    if (accent) line(ctx, tip - 17, bore, tip - 2, bore, accent, 1.2);
    return;
  }
  if (style === 'tactical-brake') {
    slab(ctx, tip - 13, bore - h / 2 - 2, 13, h + 4, STEEL_DARK, 1.6, 1.4);
    ventSlots(ctx, tip - 10.5, bore - h / 2 - 0.5, 3, 3.5, 1.8, h + 1);
    return;
  }
  // sight-ring / bead
  slab(ctx, tip - 5, bore - h / 2 - 2.6, 3.6, 3.2, STEEL_DARK, 0.8, 1);
  if (accent) circle(ctx, tip - 3.2, bore - h / 2 - 2.4, 1.2, accent, 0);
}

/** Folding tactical bipod legs. */
function drawBipod(ctx: Ctx, x: number, y: number, heavy = false): void {
  const spread = heavy ? 14 : 11;
  const drop = heavy ? 22 : 18;
  const w = heavy ? 3.2 : 2.4;
  slab(ctx, x - 4, y - 1, 9, 4.5, STEEL_DARK, 1.2, 1.2);
  line(ctx, x - 1, y + 3, x - spread, y + drop, OUTLINE, w + 2.2);
  line(ctx, x - 1, y + 3, x - spread, y + drop, STEEL, w);
  line(ctx, x + 2, y + 3, x + spread, y + drop, OUTLINE, w + 2.2);
  line(ctx, x + 2, y + 3, x + spread, y + drop, STEEL_LIGHT, w);
  // Rubber feet
  circle(ctx, x - spread, y + drop, heavy ? 2.8 : 2.1, RUBBER, 1);
  circle(ctx, x + spread, y + drop, heavy ? 2.8 : 2.1, RUBBER, 1);
}

/** Accent strip + optional glowing strip for ultimates. */
function accentBar(ctx: Ctx, x: number, y: number, w: number, color: string, glow = false): void {
  if (glow) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 5;
    line(ctx, x, y, x + w, y, color, 2.2);
    ctx.restore();
  }
  line(ctx, x, y, x + w, y, color, 2.0);
}

/* ============================ PISTOLS ============================ */

function drawPistol(ctx: Ctx, id: 'pistol' | 'p1911' | 'deagle'): void {
  const { tip, bore, accent } = META[id];
  const isDeagle = id === 'deagle';
  const is1911 = id === 'p1911';

  // Grip sits around x=46, y=46
  const gx = 37;
  const slideX = isDeagle ? 24 : 28;
  const slideH = isDeagle ? 12.5 : is1911 ? 9.5 : 9.2;
  const frameH = isDeagle ? 6.5 : 5.5;
  const slideY = bore - slideH * 0.56;
  const frameY = slideY + slideH - 1.5;

  // Trigger & Ergonomic Grip
  drawErgonomicGrip(
    ctx,
    gx,
    frameY + frameH - 1.5,
    isDeagle ? 14 : 12.5,
    isDeagle ? 23 : 21,
    -4.5,
    is1911 ? WOOD : POLY_DARK,
    is1911,
  );

  // Grip side panel & brass/steel screws
  const panelColor = is1911 ? WOOD_LIGHT : isDeagle ? RUBBER : '#3f4c52';
  const px = isDeagle ? gx - 0.6 : gx - 2.2;
  poly(ctx, [
    px, frameY + frameH + 2,
    px + (isDeagle ? 9.6 : 9.5), frameY + frameH + 2,
    px + (isDeagle ? 12.6 : 11.8), frameY + frameH + (isDeagle ? 17.5 : 15.5),
    px + 3.0, frameY + frameH + (isDeagle ? 17.5 : 15.5),
  ], panelColor, 1, is1911);
  rivet(ctx, px + 4.4, frameY + frameH + 5.5, 1.1);
  rivet(ctx, px + 7.2, frameY + frameH + 14.5, 1.1);

  // Exposed hammer at rear
  poly(ctx, [
    slideX + 1, slideY + 3,
    slideX - 4.5, slideY + 1,
    slideX - 3, slideY + 7,
    slideX + 2, slideY + 8,
  ], STEEL_LIGHT, 1.2);

  // Lower frame + tactical under-rail
  const frameW = tip - slideX - (isDeagle ? 4 : 3);
  slab(ctx, slideX + 2, frameY, frameW, frameH, is1911 ? STEEL : STEEL_DARK, 1.5, 1.4);
  if (!is1911) {
    // Under-barrel accessory rail notches
    for (let rx = slideX + frameW - 14; rx < slideX + frameW - 3; rx += 3.5) {
      line(ctx, rx, frameY + frameH - 0.5, rx, frameY + frameH + 1.2, OUTLINE, 1.2);
    }
  }

  // Barrel & Slide
  if (isDeagle) {
    // Iconic heavy triangular-fluted Desert Eagle barrel shroud + rear slide
    poly(ctx, [
      slideX, slideY,
      tip - 1, slideY,
      tip, slideY + 3.5,
      tip, slideY + slideH,
      slideX, slideY + slideH,
    ], STEEL_BRIGHT, 1.5);
    // Bold angled barrel vents & side flute
    slab(ctx, slideX + 28, slideY + 3, tip - slideX - 33, 4.5, STEEL, 1, 1);
    ventSlots(ctx, tip - 17, slideY + 0.8, 3, 4.2, 2.2, 2.5);
    // Top rail & bold iron sights
    picatinnyRail(ctx, slideX + 24, slideY - 2.4, tip - slideX - 30, 2.5);
    // Rear slide serrations
    for (let sx = slideX + 4; sx <= slideX + 15; sx += 2.8) {
      line(ctx, sx, slideY + 2.2, sx - 1.2, slideY + slideH - 2, 'rgba(0,0,0,0.42)', 1.1);
    }
    // Gold/titanium inlay stripe
    accentBar(ctx, slideX + 28, slideY + slideH - 2.4, tip - slideX - 34, accent);
  } else {
    // Extended barrel tip peeking slightly out (Beretta / 1911)
    barrelTube(ctx, tip - 6, bore - 2.6, 7.5, 5.2, STEEL_BRIGHT, 1, 1.2);
    // Slide
    const slideColor = is1911 ? STEEL_LIGHT : STEEL;
    slab(ctx, slideX, slideY, tip - slideX - 3, slideH, slideColor, [2, 3, 1.5, 1.5], 1.5);
    // Ejection port exposing bright chamber
    slab(ctx, slideX + 18, slideY + 1.2, 13, 4.6, is1911 ? STEEL_BRIGHT : '#1a2328', 1, 1);
    if (!is1911) {
      // Beretta open-top barrel glimpse
      line(ctx, slideX + 19, slideY + 3.2, slideX + 30, slideY + 3.2, STEEL_BRIGHT, 1.6);
    }
    // Rear serrations
    for (let sx = slideX + 4; sx <= slideX + 13; sx += 2.6) {
      line(ctx, sx, slideY + 2, sx - (is1911 ? 1.2 : 0), slideY + slideH - 1.8, 'rgba(0,0,0,0.42)', 1.1);
    }
    // Slide catch & safety lever
    slab(ctx, slideX + 10, frameY + 0.8, 7, 2.4, STEEL_LIGHT, 0.8, 0.8);
    accentBar(ctx, slideX + 16, frameY + frameH - 1.6, 18, accent);
  }

  // Front & rear iron sights with luminous white/gold dots
  slab(ctx, slideX + 2.5, slideY - 2.6, 3.8, 2.8, STEEL_DEEP, 0.6, 0.9);
  slab(ctx, tip - 8.5, slideY - 2.8, 3.2, 3.0, STEEL_DEEP, 0.6, 0.9);
  circle(ctx, tip - 6.9, slideY - 1.8, 0.8, accent, 0);
}

/* ============================ SMGs ============================ */

function drawUmp(ctx: Ctx, accent: string): void {
  const { tip, bore } = META.ump45;
  // Folding skeleton polymer stock
  poly(ctx, [
    4, bore - 7,
    28, bore - 6,
    28, bore + 4,
    8, bore + 11,
    4, bore + 10,
  ], POLY_DARK, 1.5);
  // Stock cutout window
  poly(ctx, [9, bore - 3, 22, bore - 3, 22, bore + 2.5, 9, bore + 6.5], '#11191f', 1.1);
  slab(ctx, 2.5, bore - 7.5, 4, 18, RUBBER, 1.2, 1.2);

  // Barrel & muzzle shroud
  barrelTube(ctx, 88, bore - 3.6, tip - 88, 7.2, STEEL_DARK, 1.5);
  drawMuzzleDevice(ctx, tip, bore, 7.2, 'cage');

  // Straight slightly angled magazine with witness window
  poly(ctx, [
    64, bore + 10,
    76, bore + 10,
    79, bore + 35,
    67, bore + 35,
  ], POLY_DEEP, 1.5);
  line(ctx, 70, bore + 14, 72.5, bore + 31, 'rgba(255,255,255,0.16)', 1.2);
  // Brass rounds visible through window
  for (let i = 0; i < 4; i++) {
    line(ctx, 72 + i * 0.4, bore + 16 + i * 3.5, 75.5 + i * 0.4, bore + 16 + i * 3.5, BRASS, 1.6);
  }

  // Ergonomic grip
  drawErgonomicGrip(ctx, 41, bore + 10, 12, 19, -3.5, POLY_DARK);

  // Upper & Lower polymer receiver + ventilated forend
  slab(ctx, 26, bore - 11, 70, 14, POLY, [2, 3, 1, 1], 1.5);
  slab(ctx, 28, bore + 2.5, 52, 9.5, POLY_DARK, [1, 1, 2, 2], 1.5);
  // Forend vents (covers support grip around x=88)
  ventSlots(ctx, 71, bore - 6.5, 4, 5.2, 3.2, 4.5);
  // Ejection port + HK charging handle
  slab(ctx, 56, bore - 8.5, 12, 5.2, '#172026', 1, 1);
  circle(ctx, 84, bore - 8.5, 2.2, STEEL_LIGHT, 1);
  // Fire selector + rivets
  rivet(ctx, 44, bore + 6.5, 1.4);
  rivet(ctx, 64, bore + 6.5, 1.4);
  // Top rail + compact holo sight + front sight hood
  picatinnyRail(ctx, 30, bore - 13.8, 62, 3);
  drawOptic(ctx, 'holo', 46, bore - 13.5, accent);
  slab(ctx, 90, bore - 16, 4.5, 5.5, STEEL_DARK, 1, 1);
  accentBar(ctx, 34, bore + 9.2, 26, accent);
}

function drawVector(ctx: Ctx, accent: string): void {
  const { tip, bore } = META.vector;
  // Compact folding stock
  poly(ctx, [6, bore - 6, 26, bore - 6, 26, bore + 4, 6, bore + 9], POLY_DARK, 1.5);
  poly(ctx, [11, bore - 2.5, 21, bore - 2.5, 21, bore + 2, 11, bore + 5], '#121a20', 1);
  slab(ctx, 4.5, bore - 6.5, 3.5, 16, RUBBER, 1, 1.1);

  // Shrouded low-bore barrel
  barrelTube(ctx, 84, bore - 3.6, tip - 84, 7.2, STEEL_DARK, 1.5);
  slab(ctx, tip - 10, bore - 4.5, 10, 9, STEEL_DEEP, 1.5, 1.3);

  // Forward-raked long Glock/Vector stick magazine
  poly(ctx, [
    68, bore + 11,
    79, bore + 11,
    72, bore + 36,
    61, bore + 36,
  ], POLY_DEEP, 1.5);
  accentBar(ctx, 63, bore + 31, 8, accent);

  // Trigger grip
  drawErgonomicGrip(ctx, 38, bore + 8, 12, 19, -3.5, POLY_DARK);

  // Iconic Kriss Vector Super-V downward-swept receiver housing!
  poly(ctx, [
    26, bore - 10,
    92, bore - 10,
    94, bore - 4,
    92, bore + 5,
    80, bore + 16,
    63, bore + 16,
    55, bore + 6,
    26, bore + 6,
  ], '#9ba9ab', 1.6);

  // Iconic dark-grey upper polymer shroud & angled V-recoil seam
  poly(ctx, [
    26, bore - 10,
    92, bore - 10,
    92, bore - 2,
    64, bore - 2,
    55, bore + 4,
    26, bore + 4,
  ], STEEL_DARK, 1.3);

  // Ejection port + diagonal Super-V mechanical seam + vents
  slab(ctx, 64, bore - 8, 13, 4.8, '#172026', 1, 1);
  line(ctx, 66, bore + 13, 84, bore - 1, '#dce6e8', 2.2);
  ventSlots(ctx, 77, bore - 7, 3, 4.2, 2.2, 3.6);
  rivet(ctx, 42, bore + 2, 1.4);
  rivet(ctx, 67, bore + 11, 1.4);
  // Integrated angled foregrip lip (support grip around x=88)
  slab(ctx, 81, bore + 4, 9, 8, RUBBER, 1.5, 1.2);

  // Full-length top Picatinny rail + reflex optic
  picatinnyRail(ctx, 28, bore - 12.8, 62, 3);
  drawOptic(ctx, 'holo', 46, bore - 12.5, accent);
  accentBar(ctx, 32, bore + 3.5, 22, accent);
}

function drawUzi(ctx: Ctx, accent: string): void {
  const { tip, bore } = META.uzi;
  // Classic bent-steel folding wire stock
  line(ctx, 6, bore - 4, 28, bore - 4, OUTLINE, 5.2);
  line(ctx, 6, bore - 4, 28, bore - 4, STEEL, 2.6);
  line(ctx, 6, bore + 8, 28, bore + 2, OUTLINE, 5.2);
  line(ctx, 6, bore + 8, 28, bore + 2, STEEL, 2.6);
  slab(ctx, 4, bore - 6, 4.5, 16, STEEL_DARK, 1.2, 1.2);

  // Exposed barrel + classic knurled barrel nut
  barrelTube(ctx, 74, bore - 3.2, tip - 74, 6.4, STEEL, 1.2);
  slab(ctx, 73, bore - 5.2, 6, 10.4, STEEL_DARK, 1, 1.2);
  for (let y = bore - 4; y <= bore + 4; y += 2.2) line(ctx, 74, y, 78, y, 'rgba(0,0,0,0.45)', 0.9);

  // Iconic UZI magazine extending straight out of the pistol grip!
  slab(ctx, 41.5, bore + 26, 9.5, 15, STEEL_DEEP, 1, 1.4);
  accentBar(ctx, 43, bore + 37, 6.5, accent);

  // Upright pistol grip centered under receiver
  drawErgonomicGrip(ctx, 40, bore + 9, 13, 18, -1, POLY_DARK);

  // Stamped steel boxy receiver
  slab(ctx, 26, bore - 10, 48, 19.5, STEEL_DARK, 2, 1.6);
  // Stamped horizontal reinforcement ribs
  line(ctx, 30, bore - 4, 70, bore - 4, 'rgba(255,255,255,0.22)', 1.3);
  line(ctx, 30, bore + 1.5, 70, bore + 1.5, 'rgba(0,0,0,0.42)', 1.3);
  // Short ribbed polymer handguard under front receiver
  slab(ctx, 56, bore + 2.5, 19, 8.5, POLY, 1.5, 1.3);
  ventSlots(ctx, 59, bore + 4.5, 3, 4.8, 2.4, 4);
  // Iconic top charging knob + sight ears
  slab(ctx, 46, bore - 14.5, 10, 4.8, STEEL_LIGHT, 1.4, 1.2);
  slab(ctx, 28, bore - 14, 4.5, 4.5, STEEL_DARK, 0.8, 1.1);
  slab(ctx, 68, bore - 14.5, 4.5, 5, STEEL_DARK, 0.8, 1.1);
  slab(ctx, 52, bore - 8, 11, 4.5, '#131b20', 0.8, 1);
  rivet(ctx, 34, bore + 5, 1.3);
  rivet(ctx, 62, bore - 1.5, 1.3);
  accentBar(ctx, 30, bore + 7.2, 22, accent);
}

/* ============================ RIFLES ============================ */

function drawM416(ctx: Ctx, accent: string): void {
  const { tip, bore } = META.m416;
  // Buffer tube + adjustable tactical crane stock
  barrelTube(ctx, 10, bore - 4.5, 22, 7.5, STEEL_DARK, 1.5);
  poly(ctx, [
    3, bore - 7.5,
    24, bore - 6.5,
    24, bore + 5,
    12, bore + 11,
    3, bore + 12,
  ], TAN_DARK, 1.5);
  slab(ctx, 1.8, bore - 8, 3.6, 20.5, RUBBER, 1.2, 1.2);
  // Adjustment latch
  slab(ctx, 12, bore + 4, 8, 4.2, POLY_DEEP, 1, 1);

  // Barrel + gas block + birdcage flash hider
  barrelTube(ctx, 112, bore - 3.2, tip - 112, 6.4, STEEL_DARK, 1.2);
  slab(ctx, 120, bore - 5.2, 7, 10.4, STEEL_DEEP, 1, 1.1);
  // Folding front sight post
  poly(ctx, [121, bore - 5.2, 123, bore - 13, 125.5, bore - 13, 126.5, bore - 5.2], STEEL_DARK, 1.1);
  drawMuzzleDevice(ctx, tip, bore, 6.4, 'cage');

  // Curved STANAG magazine with reinforcing ribs
  poly(ctx, [
    64, bore + 8,
    78, bore + 8,
    80, bore + 21,
    76, bore + 32,
    63, bore + 30,
    65, bore + 19,
  ], STEEL_DARK, 1.5);
  line(ctx, 68.5, bore + 10, 68, bore + 29, 'rgba(255,255,255,0.2)', 1);
  line(ctx, 73.5, bore + 10, 72.5, bore + 29, 'rgba(0,0,0,0.4)', 1.2);
  accentBar(ctx, 65, bore + 26.5, 10, accent);

  // Ergonomic grip
  drawErgonomicGrip(ctx, 40, bore + 8.5, 12, 19.5, -4, POLY_DARK);

  // Two-tone HK416 upper & lower receiver
  slab(ctx, 28, bore - 9.5, 48, 11, TAN, [2, 2, 1, 1], 1.5);
  slab(ctx, 30, bore + 1, 46, 9.5, TAN_DARK, [1, 1, 2, 2], 1.5);
  // Ejection port dust cover + forward assist + brass deflector
  slab(ctx, 49, bore - 6.8, 15, 5, '#192228', 1, 1);
  slab(ctx, 39, bore - 5.8, 6.5, 4.2, STEEL_LIGHT, 1, 0.9);
  rivet(ctx, 44, bore + 5.2, 1.3);
  rivet(ctx, 60, bore + 5.2, 1.3);

  // Quad-rail tactical handguard with cooling vents (covers support grip x=99)
  slab(ctx, 76, bore - 8.8, 42, 16.5, TAN_LIGHT, 2, 1.5);
  ventSlots(ctx, 80, bore - 4.6, 5, 7, 4.4, 3.6);
  ventSlots(ctx, 80, bore + 1.5, 5, 7, 4.4, 3.0);
  // Angled foregrip under handguard
  poly(ctx, [92, bore + 7.5, 108, bore + 7.5, 104, bore + 13, 95, bore + 13], POLY_DARK, 1.2);

  // Full-length top rail + ACOG optic
  picatinnyRail(ctx, 30, bore - 12.2, 86, 2.8);
  drawOptic(ctx, 'acog', 44, bore - 12, accent);
  accentBar(ctx, 34, bore + 7.5, 22, accent);
}

function drawAkm(ctx: Ctx, accent: string): void {
  const { tip, bore } = META.akm;
  // Iconic downward-sloping AK laminated wood stock with metal buttplate
  poly(ctx, [
    3, bore - 2.5,
    28, bore - 7,
    28, bore + 7,
    6, bore + 15.5,
    3, bore + 14.5,
  ], WOOD, 1.5, true);
  slab(ctx, 1.8, bore - 3, 3.4, 18.5, STEEL_DARK, 1, 1.2);
  // Sling swivel
  circle(ctx, 11, bore + 13.5, 2.2, STEEL, 1);

  // Barrel + iconic upper gas tube + front sight tower + slant brake
  barrelTube(ctx, 108, bore - 2.6, tip - 108, 5.8, STEEL_DARK, 1.2);
  barrelTube(ctx, 108, bore - 7.4, 15, 4.0, STEEL, 1, 1.1);
  // Gas block diagonal connector
  poly(ctx, [119, bore - 7.8, 123.5, bore - 7.8, 125.5, bore + 2, 120.5, bore + 2], STEEL_DARK, 1.1);
  // Classic AK front sight tower
  poly(ctx, [tip - 16, bore - 2.5, tip - 14.5, bore - 12.5, tip - 11.5, bore - 12.5, tip - 10, bore - 2.5], STEEL_DARK, 1.2);
  // Cleaning rod under barrel
  line(ctx, 108, bore + 4.8, tip - 12, bore + 4.8, STEEL_LIGHT, 1.3);
  drawMuzzleDevice(ctx, tip, bore, 5.8, 'slant');

  // Iconic large curved Bakelite / stamped steel banana magazine
  poly(ctx, [
    62, bore + 8,
    77, bore + 8,
    82, bore + 21,
    88, bore + 32,
    75, bore + 36,
    67, bore + 25,
    61, bore + 15,
  ], '#944d2a', 1.5);
  line(ctx, 68, bore + 11, 79, bore + 33, 'rgba(255,210,160,0.28)', 1.1);
  line(ctx, 73, bore + 11, 83, bore + 31, 'rgba(0,0,0,0.34)', 1.1);

  // Wooden AK pistol grip
  drawErgonomicGrip(ctx, 38, bore + 8, 11.5, 19.5, -4, WOOD_DARK, true);

  // Stamped steel AKM receiver + ribbed dust cover
  slab(ctx, 26, bore - 7, 50, 16, '#5c6662', 1.8, 1.5);
  poly(ctx, [
    26, bore - 7,
    31, bore - 11.2,
    72, bore - 11.2,
    76, bore - 7,
  ], '#6d7773', 1.4);
  // Dust cover ribs
  for (let rx = 37; rx <= 57; rx += 6.5) {
    line(ctx, rx, bore - 10.6, rx, bore - 7.5, 'rgba(0,0,0,0.4)', 1.2);
  }
  // Bolt carrier + fire selector lever
  slab(ctx, 51, bore - 5.5, 18, 4.5, STEEL_BRIGHT, 1, 1);
  line(ctx, 41, bore + 1, 66, bore - 2.5, STEEL_LIGHT, 2.0);
  rivet(ctx, 32, bore + 4, 1.3);
  rivet(ctx, 70, bore + 4, 1.3);

  // Two-piece AK laminated wooden handguard (upper + lower)
  woodSlab(ctx, 76, bore - 8.6, 33, 7.2, WOOD_LIGHT, 2);
  woodSlab(ctx, 76, bore - 1, 35, 9.8, WOOD, [1, 2, 3, 2]);
  // Handguard finger swell & metal ferrule
  slab(ctx, 108, bore - 8.5, 3.8, 16.5, STEEL_DARK, 1, 1.1);
  // Rear tangent iron sight block
  slab(ctx, 74, bore - 12.6, 10, 4.5, STEEL_DARK, 1, 1.1);
  accentBar(ctx, 32, bore + 6.4, 24, accent);
}

function drawScarL(ctx: Ctx, accent: string): void {
  const { tip, bore } = META['scar-l'];
  // Iconic SCAR "UGG boot" adjustable cheek-riser stock
  poly(ctx, [
    2, bore - 8.5,
    24, bore - 8.5,
    24, bore + 5,
    13, bore + 8,
    10, bore + 16,
    2, bore + 15,
  ], TAN, 1.5);
  // Elevated cheek rest pad
  slab(ctx, 7, bore - 11.2, 14, 4.2, TAN_LIGHT, 1.5, 1.2);
  // Folding hinge & rubber buttpad
  slab(ctx, 21, bore - 7.5, 4.5, 12, TAN_DARK, 1, 1);
  slab(ctx, 1.2, bore - 8.5, 3.4, 24, RUBBER, 1.2, 1.2);

  // Barrel + three-prong flash hider + folding front sight
  barrelTube(ctx, 114, bore - 3.2, tip - 114, 6.4, STEEL_DARK, 1.2);
  slab(ctx, 116, bore - 5.5, 7, 10.5, STEEL_DARK, 1, 1.1);
  slab(ctx, 117.5, bore - 12, 4, 6.8, STEEL, 0.8, 1);
  drawMuzzleDevice(ctx, tip, bore, 6.4, 'tactical-brake');

  // Straight polymer SCAR magazine
  poly(ctx, [
    66, bore + 9,
    79, bore + 9,
    80, bore + 32,
    67, bore + 32,
  ], TAN_DARK, 1.5);
  line(ctx, 72.5, bore + 12, 73, bore + 29, 'rgba(0,0,0,0.34)', 1.2);
  accentBar(ctx, 68, bore + 28, 10, accent);

  // Grip
  drawErgonomicGrip(ctx, 40, bore + 8.5, 12, 19.5, -3.5, POLY_DARK);

  // Monolithic extruded aluminum upper receiver + contrasting polymer lower
  slab(ctx, 24, bore - 10, 92, 12.2, TAN_LIGHT, [2, 3, 1.5, 1.5], 1.5);
  slab(ctx, 28, bore + 2, 54, 9.2, TAN_DARK, [1, 1, 2, 2], 1.5);
  // Side cooling rail & vents along monolithic forend
  ventSlots(ctx, 84, bore - 6.2, 4, 7.2, 4.6, 3.8);
  slab(ctx, 84, bore + 1.5, 29, 4.2, STEEL_DARK, 1, 1);
  // Ejection port + reciprocating charging handle
  slab(ctx, 52, bore - 7.5, 14, 5, '#192228', 1, 1);
  slab(ctx, 72, bore - 5.5, 8, 3.2, STEEL_DEEP, 1, 1);
  rivet(ctx, 44, bore + 5.8, 1.3);
  rivet(ctx, 62, bore + 5.8, 1.3);

  // Monolithic full-length top black rail + holo optic + rear flip sight
  picatinnyRail(ctx, 26, bore - 12.8, 88, 2.8);
  slab(ctx, 28, bore - 15.8, 5, 3.5, STEEL_DARK, 0.8, 1);
  drawOptic(ctx, 'holo', 46, bore - 12.6, accent);
  accentBar(ctx, 34, bore + 8.4, 24, accent);
}

/* ============================ SHOTGUNS ============================ */

function drawS686(ctx: Ctx, accent: string): void {
  const { tip, bore } = META.s686;
  // Classic English sporting walnut stock (no separate tactical pistol grip!)
  poly(ctx, [
    3, bore - 1,
    24, bore - 4,
    38, bore - 1,
    46, bore + 2,
    42, bore + 13,
    26, bore + 12,
    7, bore + 18,
    3, bore + 16,
  ], WOOD, 1.5, true);
  slab(ctx, 1.6, bore - 1.5, 3.4, 18.5, RUBBER, 1.2, 1.2);
  // Trigger guard on wrist
  ctx.beginPath();
  ctx.arc(52, bore + 10, 6.2, 0.1, Math.PI - 0.1);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2;
  ctx.stroke();
  line(ctx, 51, bore + 8.5, 53, bore + 13, STEEL_LIGHT, 1.3);

  // Over-and-Under twin barrels!
  barrelTube(ctx, 62, bore - 8.2, tip - 62, 6.2, STEEL, 1.4);
  barrelTube(ctx, 62, bore - 1.4, tip - 62, 6.2, STEEL_DARK, 1.4);
  // Ventilated top sighting rib + glowing fiber-optic bead
  slab(ctx, 63, bore - 10.6, tip - 64, 2.6, STEEL_LIGHT, 0.6, 1);
  for (let rx = 68; rx < tip - 8; rx += 7) {
    ctx.fillStyle = '#0f161b';
    ctx.fillRect(rx, bore - 9.8, 3.8, 1.3);
  }
  circle(ctx, tip - 2.5, bore - 11.4, 1.7, accent, 0.7);

  // Sleek tapered walnut forend hugging lower barrel (support grip around x=101)
  woodSlab(ctx, 68, bore + 0.5, 42, 8.8, WOOD_LIGHT, [1, 4, 4, 1]);
  for (let x = 76; x <= 102; x += 4.5) line(ctx, x, bore + 2.8, x - 2, bore + 7.2, 'rgba(0,0,0,0.28)', 0.9);

  // Engraved bright-steel break-action receiver + hinge pin + top release lever
  poly(ctx, [
    38, bore - 8.2,
    66, bore - 8.2,
    66, bore + 8.2,
    46, bore + 9.5,
    38, bore + 5,
  ], STEEL_BRIGHT, 1.5);
  // Fine filigree scroll lines on steel receiver
  line(ctx, 45, bore - 3.5, 61, bore - 3.5, 'rgba(30,45,55,0.45)', 1);
  line(ctx, 47, bore + 1.5, 59, bore + 1.5, 'rgba(30,45,55,0.45)', 1);
  rivet(ctx, 62, bore + 2, 2.0);
  // Top break-open lever
  slab(ctx, 35, bore - 10.5, 11, 3.2, STEEL_DARK, 1, 1);
  accentBar(ctx, 46, bore + 6.2, 16, accent);
}

function drawS1897(ctx: Ctx, accent: string): void {
  const { tip, bore } = META.s1897;
  // Classic trench wood stock
  poly(ctx, [
    3, bore - 2,
    26, bore - 5.5,
    44, bore - 2,
    46, bore + 11,
    30, bore + 11,
    7, bore + 17.5,
    3, bore + 15.5,
  ], WOOD_DARK, 1.5, true);
  slab(ctx, 1.6, bore - 2.5, 3.4, 19, STEEL_DARK, 1, 1.2);
  // Trigger guard + trigger
  ctx.beginPath();
  ctx.arc(52, bore + 9.5, 6.2, 0.1, Math.PI - 0.1);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2;
  ctx.stroke();
  line(ctx, 51, bore + 8, 53, bore + 12.5, STEEL_LIGHT, 1.3);

  // Long steel barrel + full-length under-barrel tubular magazine
  barrelTube(ctx, 68, bore - 6.4, tip - 68, 6.6, STEEL, 1.5);
  barrelTube(ctx, 68, bore + 1.4, tip - 80, 5.8, STEEL_DARK, 1.5);
  // Perforated trench heat-shield along upper barrel
  slab(ctx, 72, bore - 7.6, 48, 5.2, STEEL_DARK, 1.5, 1.2);
  for (let hx = 76; hx < 116; hx += 5.5) circle(ctx, hx, bore - 5, 1.2, '#10181d', 0);
  // Magazine clamp + front bead sight
  slab(ctx, tip - 18, bore - 7, 5.5, 15.2, STEEL_LIGHT, 1, 1.1);
  drawMuzzleDevice(ctx, tip, bore - 3, 6.6, 'sight-ring', accent);

  // Ribbed walnut pump forend (covers support grip around x=101)
  woodSlab(ctx, 84, bore - 0.5, 34, 11.2, WOOD, 2.6);
  for (let px = 88; px <= 114; px += 3.8) {
    line(ctx, px, bore + 1.2, px, bore + 9.2, 'rgba(30,12,4,0.52)', 1.2);
  }

  // Steel pump-action receiver + exposed hammer + ejection port
  slab(ctx, 36, bore - 8, 36, 16.5, '#6a7a80', 2, 1.5);
  poly(ctx, [36, bore - 6, 30, bore - 9.5, 32, bore - 2.5, 36, bore - 1], STEEL_LIGHT, 1.1);
  slab(ctx, 52, bore - 5.5, 14, 5.2, '#182227', 1, 1);
  rivet(ctx, 43, bore + 2.5, 1.3);
  rivet(ctx, 62, bore + 4.5, 1.3);
  accentBar(ctx, 42, bore + 6.2, 22, accent);
}

function drawS12k(ctx: Ctx, accent: string): void {
  const { tip, bore } = META.s12k;
  // Modern AK-family tactical polymer stock
  poly(ctx, [
    3, bore - 7,
    28, bore - 7,
    28, bore + 6,
    7, bore + 13.5,
    3, bore + 12,
  ], POLY_DARK, 1.5);
  poly(ctx, [9, bore - 3, 22, bore - 3, 22, bore + 2, 9, bore + 7], '#11191f', 1);
  slab(ctx, 1.6, bore - 7.5, 3.5, 20.5, RUBBER, 1.2, 1.2);

  // Heavy shotgun barrel + thick gas cylinder + aggressive choke/brake
  barrelTube(ctx, 102, bore - 3.6, tip - 102, 8.2, STEEL_DARK, 1.5);
  barrelTube(ctx, 102, bore - 8.6, 14, 4.8, STEEL, 1.2);
  drawMuzzleDevice(ctx, tip, bore + 0.4, 8.2, 'tactical-brake');

  // Chunky wide vertical box magazine for 12-gauge shells
  poly(ctx, [
    62, bore + 9,
    82, bore + 9,
    85, bore + 33,
    65, bore + 33,
  ], POLY_DEEP, 1.5);
  line(ctx, 70, bore + 12, 72, bore + 30, 'rgba(255,255,255,0.18)', 1.2);
  line(ctx, 76, bore + 12, 78, bore + 30, 'rgba(0,0,0,0.4)', 1.2);
  accentBar(ctx, 67, bore + 28, 14, accent);

  // Grip
  drawErgonomicGrip(ctx, 38, bore + 8.5, 12, 19.5, -4, POLY_DARK);

  // Stamped receiver + dust cover
  slab(ctx, 26, bore - 8.5, 52, 18, OLIVE, 2, 1.5);
  slab(ctx, 51, bore - 6.2, 18, 5.8, STEEL_LIGHT, 1, 1);
  // Polymer ribbed forend
  slab(ctx, 76, bore - 8, 30, 16, POLY, 2, 1.5);
  ventSlots(ctx, 81, bore - 4, 3, 7, 4.4, 3.6);
  // Top rail + red dot
  picatinnyRail(ctx, 30, bore - 11.4, 44, 2.8);
  drawOptic(ctx, 'holo', 42, bore - 11.2, accent);
  rivet(ctx, 34, bore + 5, 1.3);
  accentBar(ctx, 32, bore + 7.2, 24, accent);
}

/* ============================ SNIPERS ============================ */

function drawKar98k(ctx: Ctx, accent: string): void {
  const { tip, bore } = META.kar98k;
  // Classic WWII full-length walnut stock extending almost to the muzzle!
  poly(ctx, [
    2, bore - 1,
    24, bore - 5,
    40, bore - 3,
    126, bore - 3,
    126, bore + 4.5,
    58, bore + 8.5,
    42, bore + 11,
    26, bore + 11,
    6, bore + 17.5,
    2, bore + 15.5,
  ], WOOD, 1.5, true);
  slab(ctx, 1, bore - 1.5, 3.2, 18.5, STEEL_DARK, 1, 1.1);

  // Exposed slender rifle barrel + front sight hood + cleaning rod
  barrelTube(ctx, 64, bore - 6.8, tip - 64, 5.2, STEEL_DARK, 1.2);
  // Upper wooden handguard over middle barrel
  woodSlab(ctx, 70, bore - 7.8, 54, 5.4, WOOD_LIGHT, 1.5);
  // Classic steel barrel bands & bayonet lug
  slab(ctx, 96, bore - 8.2, 4.5, 13.5, STEEL_LIGHT, 0.8, 1.1);
  slab(ctx, 122, bore - 8.2, 6, 13.5, STEEL_LIGHT, 0.8, 1.1);
  line(ctx, 126, bore + 2.5, tip - 10, bore + 2.5, STEEL, 1.2);
  // Tangent rear iron sight + hooded front sight
  slab(ctx, 74, bore - 11.2, 11, 3.8, STEEL_DARK, 0.8, 1);
  drawMuzzleDevice(ctx, tip, bore - 4.2, 5.2, 'sight-ring', accent);

  // Steel Mauser bolt-action receiver + iconic turned-down bolt handle with sphere knob!
  slab(ctx, 42, bore - 7.5, 32, 9.5, STEEL, 1.5, 1.4);
  slab(ctx, 51, bore - 6, 15, 4.2, STEEL_BRIGHT, 0.8, 0.9);
  // Turned-down bolt handle
  line(ctx, 52, bore - 2.5, 57, bore + 6.5, OUTLINE, 4.4);
  line(ctx, 52, bore - 2.5, 57, bore + 6.5, STEEL_BRIGHT, 2.2);
  circle(ctx, 57.5, bore + 7.2, 2.9, STEEL_BRIGHT, 1.2);

  // Trigger guard & internal magazine floorplate
  ctx.beginPath();
  ctx.arc(50, bore + 10.5, 5.8, 0.1, Math.PI - 0.1);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2;
  ctx.stroke();
  line(ctx, 49, bore + 9, 51, bore + 13, STEEL_LIGHT, 1.2);
  accentBar(ctx, 78, bore + 2.2, 16, accent);
}

function drawM24(ctx: Ctx, accent: string): void {
  const { tip, bore } = META.m24;
  // Modern matte-grey tactical composite stock with adjustable cheek piece
  poly(ctx, [
    2, bore - 5.5,
    38, bore - 5.5,
    108, bore - 3,
    108, bore + 4.5,
    62, bore + 8.5,
    46, bore + 11.5,
    32, bore + 12.5,
    6, bore + 16.5,
    2, bore + 14.5,
  ], '#4e5b5c', 1.5);
  // Adjustable cheek riser + thick rubber recoil pad
  slab(ctx, 10, bore - 9.5, 18, 5, STEEL_DARK, 2, 1.2);
  slab(ctx, 1, bore - 6, 3.6, 22, RUBBER, 1.2, 1.2);
  // Trigger guard
  ctx.beginPath();
  ctx.arc(51, bore + 10.5, 5.8, 0.1, Math.PI - 0.1);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2;
  ctx.stroke();
  line(ctx, 50, bore + 9, 52, bore + 13, STEEL_LIGHT, 1.2);

  // Heavy free-floating fluted barrel + cylindrical brake
  barrelTube(ctx, 68, bore - 6.8, tip - 68, 6.4, STEEL, 1.4);
  line(ctx, 110, bore - 3.6, tip - 14, bore - 3.6, 'rgba(0,0,0,0.45)', 1.2);
  drawMuzzleDevice(ctx, tip, bore - 3.6, 6.4, 'tactical-brake');

  // Short box magazine
  slab(ctx, 64, bore + 7, 13, 8.5, STEEL_DEEP, 1.2, 1.3);

  // Receiver + bolt action + top rail + sniper scope
  slab(ctx, 42, bore - 8.2, 34, 10.5, STEEL_DARK, 1.5, 1.4);
  slab(ctx, 52, bore - 6.5, 14, 4.4, STEEL_BRIGHT, 0.8, 0.9);
  line(ctx, 50, bore - 3, 56, bore + 2.5, STEEL_BRIGHT, 2.2);
  circle(ctx, 56.5, bore + 3.2, 2.4, STEEL_BRIGHT, 1.1);

  picatinnyRail(ctx, 44, bore - 10.8, 30, 2.6);
  drawOptic(ctx, 'sniper', 36, bore - 10.6, accent);
  rivet(ctx, 46, bore + 4.5, 1.2);
  rivet(ctx, 72, bore + 4.5, 1.2);
  accentBar(ctx, 78, bore + 2.5, 22, accent);
}

function drawAwm(ctx: Ctx, accent: string): void {
  const { tip, bore } = META.awm;
  // Iconic Accuracy International OD-green thumbhole chassis stock!
  poly(ctx, [
    2, bore - 7.5,
    40, bore - 7.5,
    112, bore - 3.5,
    112, bore + 4.5,
    76, bore + 8.5,
    46, bore + 10.5,
    38, bore + 19,
    2, bore + 16,
  ], OLIVE, 1.5);
  // Iconic thumbhole & rear monopod cutout
  ctx.beginPath();
  ctx.roundRect(14, bore + 1, 20, 9.5, 4.5);
  ctx.fillStyle = '#0e161b';
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Cheek riser + rear monopod foot + heavy buttpad
  slab(ctx, 11, bore - 11.2, 19, 4.6, RUBBER, 1.8, 1.2);
  slab(ctx, 1, bore - 8, 3.6, 24.5, RUBBER, 1.2, 1.2);
  slab(ctx, 7, bore + 16, 4.5, 5.5, STEEL_DARK, 1, 1);

  // Folding tactical bipod under forend
  drawBipod(ctx, 108, bore + 5, false);

  // Heavy fluted magnum barrel + multi-chamber square brake
  barrelTube(ctx, 68, bore - 7.4, tip - 68, 7.2, STEEL_DARK, 1.4);
  line(ctx, 114, bore - 3.8, tip - 18, bore - 3.8, 'rgba(255,255,255,0.28)', 1.2);
  drawMuzzleDevice(ctx, tip, bore - 3.8, 7.2, 'heavy-brake');

  // Trigger guard + 5-round .338 Lapua box magazine
  ctx.beginPath();
  ctx.arc(52, bore + 11.5, 6, 0.1, Math.PI - 0.1);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2;
  ctx.stroke();
  slab(ctx, 64, bore + 7.5, 15, 12.5, STEEL_DEEP, 1.4, 1.4);
  accentBar(ctx, 66, bore + 16.5, 11, accent);

  // Receiver + bolt handle + high-power sniper optic
  slab(ctx, 42, bore - 8.6, 36, 11, STEEL_DARK, 1.6, 1.5);
  slab(ctx, 54, bore - 6.6, 14, 4.6, STEEL_BRIGHT, 0.8, 1);
  line(ctx, 51, bore - 3, 57, bore + 3.5, STEEL_BRIGHT, 2.4);
  circle(ctx, 57.5, bore + 4.2, 2.6, STEEL_BRIGHT, 1.1);
  ventSlots(ctx, 84, bore - 1.5, 3, 7, 4.4, 3.2);

  picatinnyRail(ctx, 42, bore - 11.4, 38, 2.8);
  drawOptic(ctx, 'sniper', 34, bore - 11.2, accent);
  accentBar(ctx, 80, bore + 3.5, 22, accent);
}

/* ============================ ROCKETS ============================ */

function drawM72(ctx: Ctx, accent: string): void {
  const { tip, bore } = META.m72;
  // Compact telescoping M72 LAW light anti-armor tube (rear inner tube + wider front outer tube)
  // Rear flared endcap
  poly(ctx, [
    12, bore - 9.5,
    22, bore - 7.2,
    22, bore + 7.2,
    12, bore + 9.5,
  ], RUBBER, 1.4);
  // Inner rear telescoping fiberglass sleeve
  barrelTube(ctx, 21, bore - 6.2, 40, 12.4, '#516143', 1.5);
  // Telescoping collar joint
  slab(ctx, 56, bore - 8.2, 7.5, 16.4, STEEL_DARK, 1.2, 1.3);
  // Under-tube compact sling stop & grip trigger bar
  slab(ctx, 42, bore + 6.2, 15, 7, POLY_DARK, 1.5, 1.2);
  slab(ctx, 82, bore + 7.6, 13, 6.2, RUBBER, 1.5, 1.2);

  // Wider olive outer launch tube
  barrelTube(ctx, 62, bore - 7.8, tip - 72, 15.6, '#6f8255', 2);
  // Stenciled light-green band & tactical range markings
  slab(ctx, 102, bore - 7.8, 6.5, 15.6, accent, 0.8, 1.0);
  line(ctx, 70, bore - 2.6, 96, bore - 2.6, 'rgba(232,244,206,0.65)', 1.3);
  line(ctx, 70, bore + 2.2, 90, bore + 2.2, 'rgba(255,255,255,0.4)', 1.0);

  // Top rubberized squeeze-bar firing button + pop-up ladder sight
  slab(ctx, 68, bore - 11.4, 18, 4.0, RUBBER, 1.2, 1.1);
  slab(ctx, 46, bore - 12.6, 3.2, 6.6, STEEL_DARK, 0.7, 1.0);
  slab(ctx, 114, bore - 14.2, 3.4, 6.8, STEEL_DARK, 0.7, 1.0);
  circle(ctx, 115.7, bore - 12.2, 1.1, accent, 0);

  // Front thin rubber bumper ring
  poly(ctx, [
    tip - 11, bore - 8.4,
    tip - 1, bore - 10.0,
    tip, bore - 8.8,
    tip, bore + 8.8,
    tip - 1, bore + 10.0,
    tip - 11, bore + 8.4,
  ], RUBBER, 1.4);
  line(ctx, tip - 8, bore - 7.8, tip - 8, bore + 7.8, accent, 1.8);
}

function drawRpg7(ctx: Ctx, accent: string): void {
  const { tip, bore } = META.rpg7;
  // Venturi flared exhaust cone at rear
  poly(ctx, [
    2, bore - 11.5,
    18, bore - 6.5,
    18, bore + 6.5,
    2, bore + 11.5,
  ], STEEL_DARK, 1.5);
  slab(ctx, 1, bore - 12, 3.2, 24, STEEL_LIGHT, 1, 1.2);

  // Main slender steel launch tube
  barrelTube(ctx, 17, bore - 6.4, 96, 12.8, OLIVE, 1.5);

  // Dual wooden grips (rear trigger grip + front support grip at x=86)
  drawErgonomicGrip(ctx, 44, bore + 6, 11, 17.5, -2.5, WOOD, true);
  drawErgonomicGrip(ctx, 84, bore + 6, 10, 15.5, 1.5, WOOD, true);

  // Iconic swelled wooden heat-shield jacket with twin steel clamp bands
  woodSlab(ctx, 36, bore - 9.2, 56, 18.4, WOOD, 4);
  slab(ctx, 41, bore - 9.8, 4.2, 19.6, STEEL_LIGHT, 1, 1.2);
  slab(ctx, 82, bore - 9.8, 4.2, 19.6, STEEL_LIGHT, 1, 1.2);

  // Folding ladder iron sights on top
  slab(ctx, 52, bore - 16.5, 3.5, 8, STEEL_DARK, 0.8, 1);
  slab(ctx, 102, bore - 16.5, 3.5, 10.5, STEEL_DARK, 0.8, 1);
  line(ctx, 53.5, bore - 14.5, 103.5, bore - 14.5, 'rgba(255,255,255,0.16)', 0.8);

  // Iconic protruding PG-7V bulbous cone warhead + probe nose!
  barrelTube(ctx, 110, bore - 4.4, 12, 8.8, OLIVE_DARK, 1);
  poly(ctx, [
    118, bore - 4.8,
    129, bore - 12.8,
    136, bore - 11.8,
    tip - 4, bore - 2.6,
    tip, bore,
    tip - 4, bore + 2.6,
    136, bore + 11.8,
    129, bore + 12.8,
    118, bore + 4.8,
  ], '#66754b', 1.6);
  // Yellow HE warhead warning ring + nose fuse probe
  line(ctx, 130, bore - 11.5, 130, bore + 11.5, accent, 2.8);
  slab(ctx, tip - 5, bore - 2.2, 5, 4.4, STEEL_BRIGHT, 1, 1);
  accentBar(ctx, 48, bore + 5.8, 30, accent);
}

function drawAt4(ctx: Ctx, accent: string): void {
  const { tip, bore } = META.at4;
  // Rear rubber venturi bumper
  poly(ctx, [
    3, bore - 12.5,
    16, bore - 9.5,
    16, bore + 9.5,
    3, bore + 12.5,
  ], RUBBER, 1.5);
  slab(ctx, 11, bore - 10.5, 4.5, 21, accent, 1, 1.1);

  // Shoulder stop & grip assembly underneath
  poly(ctx, [36, bore + 8.5, 58, bore + 8.5, 54, bore + 21, 40, bore + 21], POLY_DARK, 1.4);
  slab(ctx, 84, bore + 8.5, 14, 7.5, RUBBER, 2, 1.2);

  // Smooth modern fiberglass cylindrical tube
  barrelTube(ctx, 15, bore - 9.2, tip - 27, 18.4, '#6b7854', 2.5);
  // Molded reinforcement bands & stenciled tactical warning stripes
  slab(ctx, 32, bore - 10.2, 6, 20.4, OLIVE_DARK, 1, 1.2);
  slab(ctx, 96, bore - 10.2, 6, 20.4, OLIVE_DARK, 1, 1.2);
  // Yellow hazard band & white stencil lines
  slab(ctx, 112, bore - 9.2, 7.5, 18.4, accent, 0.8, 1.1);
  line(ctx, 46, bore - 3.5, 86, bore - 3.5, 'rgba(242,201,76,0.75)', 1.5);
  line(ctx, 46, bore + 1.5, 76, bore + 1.5, 'rgba(255,255,255,0.45)', 1.2);

  // Side-mounted flip-up optical/iron sight housing + firing button
  slab(ctx, 56, bore - 15.2, 22, 6.5, POLY_DARK, 1.5, 1.3);
  circle(ctx, 64, bore - 12, 1.8, '#8be4ff', 0.8);
  slab(ctx, 42, bore - 13, 9, 4.2, '#d9534f', 1, 1);

  // Iconic front heavy black rubber shock-absorber ring
  poly(ctx, [
    tip - 14, bore - 10.2,
    tip - 1, bore - 12.8,
    tip, bore - 11.2,
    tip, bore + 11.2,
    tip - 1, bore + 12.8,
    tip - 14, bore + 10.2,
  ], RUBBER, 1.5);
  line(ctx, tip - 10, bore - 9.8, tip - 10, bore + 9.8, accent, 2.2);
}

/* ============================ ULTIMATES ============================ */

function drawGatling(ctx: Ctx, accent: string): void {
  const { tip, bore } = META.gatling;

  // Underslung heavy ammo drum / box + curved gleaming brass ammunition belt!
  slab(ctx, 36, bore + 11, 42, 21, OLIVE_DARK, 3, 1.6);
  // Ammo box reinforcement X-ribs & hazard stripes
  line(ctx, 41, bore + 15, 72, bore + 28, 'rgba(0,0,0,0.42)', 1.8);
  line(ctx, 72, bore + 15, 41, bore + 28, 'rgba(0,0,0,0.42)', 1.8);
  slab(ctx, 41, bore + 14, 28, 3.6, accent, 0.8, 0.8);

  // Gleaming brass cartridge belt curving cleanly from the ammo box into the feeder chute
  for (let i = 0; i < 7; i++) {
    const bx = 54 + i * 3.8;
    const by = bore + 13.5 - Math.sin((i / 6) * Math.PI * 0.72) * 5.2;
    slab(ctx, bx, by, 3.2, 6.4, BRASS, 0.8, 0.8);
    ctx.fillStyle = BRASS_LIGHT;
    ctx.fillRect(bx + 0.7, by + 0.6, 1.1, 2.4);
  }

  // Rear spade-grip / chainsaw trigger handle assembly
  poly(ctx, [
    12, bore - 10,
    24, bore - 10,
    24, bore + 14,
    12, bore + 14,
  ], STEEL_DEEP, 1.5);
  drawErgonomicGrip(ctx, 36, bore + 10, 12, 18, -2, RUBBER);

  // Iconic top Chainsaw Carry Handle spanning over motor & barrel collar
  ctx.beginPath();
  ctx.moveTo(28, bore - 12);
  ctx.lineTo(35, bore - 22);
  ctx.lineTo(86, bore - 22);
  ctx.lineTo(93, bore - 10);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 6.2;
  ctx.stroke();
  ctx.strokeStyle = STEEL_LIGHT;
  ctx.lineWidth = 3.2;
  ctx.stroke();
  // Rubberized top grip sleeve on chainsaw bar
  slab(ctx, 46, bore - 24.4, 28, 4.8, RUBBER, 2, 1.2);
  accentBar(ctx, 50, bore - 22, 20, accent);

  // Heavy cylindrical electric motor & rotary breech housing
  barrelTube(ctx, 20, bore - 14.5, 54, 29, STEEL_DARK, 4, 1.6);
  // Motor cooling fins on rear half
  for (let fx = 25; fx <= 43; fx += 4.2) {
    line(ctx, fx, bore - 13, fx, bore + 13, 'rgba(0,0,0,0.48)', 1.6);
    line(ctx, fx + 1.2, bore - 12, fx + 1.2, bore + 12, 'rgba(255,255,255,0.22)', 0.9);
  }
  // Feeder housing plate + glowing heat indicator strip
  slab(ctx, 49, bore - 11, 24, 22, STEEL, 2.2, 1.4);
  accentBar(ctx, 52, bore - 5, 18, accent, true);
  accentBar(ctx, 52, bore + 5, 18, accent);
  rivet(ctx, 53, bore - 8.5, 1.3);
  rivet(ctx, 69, bore - 8.5, 1.3);
  rivet(ctx, 53, bore + 8.5, 1.3);
  rivet(ctx, 69, bore + 8.5, 1.3);

  // 6 individual 3D-shaded rotary barrels!
  const barrelStart = 73;
  const barrelLen = tip - barrelStart;
  const offsets = [-10.2, -6.1, -2.0, 2.0, 6.1, 10.2];
  for (let i = 0; i < offsets.length; i++) {
    const by = bore + offsets[i]! - 1.7;
    const tone = i === 1 || i === 2 ? STEEL_BRIGHT : i === 0 || i === 3 ? STEEL_LIGHT : STEEL;
    barrelTube(ctx, barrelStart, by, barrelLen, 3.5, tone, 0.9, 1.0);
  }

  // 3 heavy perforated barrel clamp rings keeping the rotary cluster aligned
  for (const cx of [86, 114, tip - 7]) {
    slab(ctx, cx, bore - 12.8, 6.2, 25.6, STEEL_DARK, 1.6, 1.4);
    for (let cy = bore - 8; cy <= bore + 8; cy += 5.2) {
      circle(ctx, cx + 3.1, cy, 1.1, '#0e151a', 0);
    }
  }
  // Superheated glowing muzzle band at the front clamp!
  accentBar(ctx, tip - 5, bore - 10, 0.1, accent);
  line(ctx, tip - 3.9, bore - 10.5, tip - 3.9, bore + 10.5, accent, 2.2);
}

function drawCannon(ctx: Ctx, accent: string): void {
  const { tip, bore } = META.cannon;

  // Heavy shock-absorbing thumbhole anti-materiel stock
  poly(ctx, [
    2, bore - 9.5,
    34, bore - 9.5,
    34, bore + 8,
    24, bore + 17,
    2, bore + 16,
  ], '#343c44', 1.6);
  // Thumbhole cutout
  ctx.beginPath();
  ctx.roundRect(12, bore - 0.5, 14, 9.5, 4);
  ctx.fillStyle = '#0d1419';
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Hydraulic recoil buffer & heavy rubber buttpad
  slab(ctx, 9, bore - 13, 18, 4.6, RUBBER, 1.8, 1.2);
  slab(ctx, 1, bore - 10, 4.2, 26.5, RUBBER, 1.4, 1.3);
  line(ctx, 5, bore - 7, 5, bore + 13, accent, 1.6);

  // Heavy folding anti-materiel bipod
  drawBipod(ctx, 108, bore + 7.5, true);

  // Massive fluted anti-materiel / railgun barrel
  barrelTube(ctx, 76, bore - 7.4, tip - 90, 14.8, STEEL, 2, 1.6);
  // Deep barrel fluting channels
  line(ctx, 82, bore - 2.6, tip - 22, bore - 2.6, 'rgba(0,0,0,0.52)', 1.8);
  line(ctx, 82, bore + 2.6, tip - 22, bore + 2.6, 'rgba(0,0,0,0.52)', 1.8);

  // Glowing crimson electromagnetic accelerator coils along the barrel shroud!
  slab(ctx, 76, bore - 9.2, 42, 18.4, '#3a4652', 2, 1.5);
  ventSlots(ctx, 81, bore - 6.2, 4, 8.5, 5.2, 3.6);
  for (const rx of [92, 106, 122]) {
    slab(ctx, rx, bore - 9.5, 4.6, 19, STEEL_DARK, 1, 1.2);
    line(ctx, rx + 2.3, bore - 7.5, rx + 2.3, bore + 7.5, accent, 1.8);
  }

  // Colossal 3-chamber arrowhead muzzle brake
  drawMuzzleDevice(ctx, tip, bore, 13.5, 'heavy-brake', accent);

  // Oversized .50 BMG / rail-slug box magazine
  poly(ctx, [
    58, bore + 9.5,
    78, bore + 9.5,
    80, bore + 28.5,
    60, bore + 28.5,
  ], STEEL_DEEP, 1.6);
  line(ctx, 64, bore + 12, 65.5, bore + 25.5, 'rgba(255,255,255,0.2)', 1.2);
  line(ctx, 73, bore + 12, 74.5, bore + 25.5, 'rgba(0,0,0,0.45)', 1.2);
  accentBar(ctx, 62, bore + 24.5, 14, accent, true);

  // Trigger grip
  drawErgonomicGrip(ctx, 37, bore + 9.5, 13, 19.5, -3.5, RUBBER);

  // Heavy angular armored receiver with glowing thermal core strip
  poly(ctx, [
    26, bore - 11.5,
    78, bore - 11.5,
    82, bore - 6,
    82, bore + 9.5,
    26, bore + 9.5,
  ], '#566470', 1.6);
  // Upper/lower seam + breech block + heavy bolt handle
  slab(ctx, 48, bore - 8.5, 22, 6.2, '#172026', 1.2, 1.2);
  slab(ctx, 50, bore - 7.2, 10, 3.8, STEEL_BRIGHT, 0.8, 0.8);
  line(ctx, 30, bore + 1.5, 78, bore + 1.5, 'rgba(0,0,0,0.42)', 1.3);
  accentBar(ctx, 32, bore + 5.5, 40, accent, true);
  rivet(ctx, 32, bore - 7, 1.4);
  rivet(ctx, 74, bore - 7, 1.4);
  rivet(ctx, 32, bore + 7, 1.4);

  // Extended top rail + flagship electro-optical rangefinder scope
  picatinnyRail(ctx, 28, bore - 14.4, 84, 3);
  drawOptic(ctx, 'railgun', 32, bore - 14.2, accent);
}

function drawHellfire(ctx: Ctx, accent: string): void {
  const { tip, bore } = META.hellfire;

  // Rear heavy blast diffuser cone with glowing volcanic vent rings
  poly(ctx, [
    2, bore - 15,
    18, bore - 11,
    18, bore + 11,
    2, bore + 15,
  ], '#1e191c', 1.6);
  line(ctx, 9, bore - 12.5, 9, bore + 12.5, accent, 2.4);

  // Under-barrel grips & armored trigger guard
  drawErgonomicGrip(ctx, 38, bore + 11, 13, 19, -2.5, RUBBER);
  slab(ctx, 84, bore + 11, 18, 8.5, '#2b2226', 2, 1.3);

  // Triple-tube obsidian & crimson launcher body
  slab(ctx, 18, bore - 13.5, tip - 30, 27, '#2a2228', 3, 1.6);
  barrelTube(ctx, 24, bore - 11.2, tip - 36, 7.2, '#3d2e35', 1.6, 1.2);
  barrelTube(ctx, 24, bore - 3.6, tip - 36, 7.2, '#4a353d', 1.6, 1.2);
  barrelTube(ctx, 24, bore + 4.0, tip - 36, 7.2, '#3d2e35', 1.6, 1.2);

  // Glowing hellfire magma veins & reinforcement ribs
  for (const rx of [42, 76, 108]) {
    slab(ctx, rx, bore - 14.5, 6, 29, '#191418', 1.2, 1.3);
    line(ctx, rx + 3, bore - 11.5, rx + 3, bore + 11.5, accent, 2.0);
  }
  accentBar(ctx, 50, bore - 1, 54, '#ff7338', true);

  // Top target-acquisition seeker pod with glowing tracking lens
  slab(ctx, 52, bore - 22, 34, 9, '#221b20', 2, 1.4);
  circle(ctx, 79, bore - 17.5, 3.2, '#ff4d2e', 1.1);
  circle(ctx, 79, bore - 17.5, 1.3, '#fff0c2', 0);
  line(ctx, 56, bore - 17.5, 72, bore - 17.5, accent, 1.6);

  // Front armored muzzle shroud + protruding crimson seeker warhead tip
  poly(ctx, [
    tip - 15, bore - 14.2,
    tip - 4, bore - 16,
    tip - 2, bore - 12,
    tip - 2, bore + 12,
    tip - 4, bore + 16,
    tip - 15, bore + 14.2,
  ], '#1b1519', 1.6);
  poly(ctx, [
    tip - 6, bore - 5.2,
    tip + 1, bore,
    tip - 6, bore + 5.2,
  ], accent, 1.2);
  circle(ctx, tip - 1.5, bore, 1.4, '#ffe7a3', 0);
}

/* ============================ DISPATCH ============================ */

function renderWeapon(ctx: Ctx, id: WeaponId): void {
  const { accent } = META[id] ?? META.pistol;
  switch (id) {
    case 'pistol':
    case 'p1911':
    case 'deagle':
      drawPistol(ctx, id);
      return;
    case 'smg':
    case 'ump45':
      drawUmp(ctx, accent);
      return;
    case 'vector':
      drawVector(ctx, accent);
      return;
    case 'uzi':
      drawUzi(ctx, accent);
      return;
    case 'rifle':
    case 'm416':
      drawM416(ctx, accent);
      return;
    case 'akm':
      drawAkm(ctx, accent);
      return;
    case 'scar-l':
      drawScarL(ctx, accent);
      return;
    case 's686':
      drawS686(ctx, accent);
      return;
    case 'shotgun':
    case 's1897':
      drawS1897(ctx, accent);
      return;
    case 's12k':
      drawS12k(ctx, accent);
      return;
    case 'sniper':
    case 'kar98k':
      drawKar98k(ctx, accent);
      return;
    case 'm24':
      drawM24(ctx, accent);
      return;
    case 'awm':
      drawAwm(ctx, accent);
      return;
    case 'm72':
      drawM72(ctx, accent);
      return;
    case 'rocket':
    case 'rpg7':
      drawRpg7(ctx, accent);
      return;
    case 'at4':
      drawAt4(ctx, accent);
      return;
    case 'gatling':
      drawGatling(ctx, accent);
      return;
    case 'cannon':
      drawCannon(ctx, accent);
      return;
    case 'hellfire':
      drawHellfire(ctx, accent);
      return;
    default:
      drawPistol(ctx, 'pistol');
  }
}

export function weaponFamily(id: WeaponId): WeaponId {
  return getWeapon(id).family ?? id;
}

/** Visible barrel tip in world units, measured from the trigger grip. */
export function weaponArtMuzzleOffset(id: WeaponId): { x: number; y: number } {
  const meta = META[id] ?? META.pistol;
  const tip = meta.muzzleX ?? meta.tip;
  const bore = meta.muzzleY ?? meta.bore;
  const scale = weaponDisplayScale(id) * SAMPLE;
  return { x: (tip - WEAPON_ART.gripX) * scale, y: (bore - WEAPON_ART.gripY) * scale };
}

export function weaponAccentColor(id: WeaponId): string {
  return META[id]?.accent ?? '#aab4b7';
}

export function weaponArtKey(id: WeaponId): string {
  return `weapon-art-${id}`;
}

export function weaponIconKey(id: WeaponId): string {
  return `weapon-icon-${id}`;
}

/** Cropped silhouette for 32-64 px HUD slots and crate labels. */
export function createWeaponIconCanvas(id: WeaponId): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 120;
  canvas.height = 48;
  const ctx = canvas.getContext('2d')!;
  const source = createWeaponArtCanvas(id);
  const bounds = ICON_BOUNDS[weaponFamily(id)] ?? ICON_BOUNDS.pistol!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    source,
    bounds.x * SAMPLE, bounds.y * SAMPLE, bounds.width * SAMPLE, bounds.height * SAMPLE,
    0, 0, canvas.width, canvas.height,
  );
  return canvas;
}

/** Tight local-space content boxes for HUD / crate icons (no grip-origin margins). */
const ICON_BOUNDS: Partial<Record<WeaponId, { x: number; y: number; width: number; height: number }>> = {
  pistol: { x: 16, y: 12, width: 78, height: 54 },
  smg: { x: 2, y: 12, width: 120, height: 60 },
  rifle: { x: 0, y: 10, width: 154, height: 62 },
  shotgun: { x: 0, y: 12, width: 154, height: 60 },
  sniper: { x: 0, y: 6, width: 156, height: 70 },
  rocket: { x: 0, y: 10, width: 156, height: 60 },
  gatling: { x: 0, y: 4, width: 154, height: 70 },
  cannon: { x: 0, y: 2, width: 158, height: 74 },
  hellfire: { x: 0, y: 2, width: 158, height: 74 },
};

export function createWeaponArtCanvas(id: WeaponId): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * SAMPLE;
  canvas.height = HEIGHT * SAMPLE;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SAMPLE, SAMPLE);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  renderWeapon(ctx, id);
  // Subtle unified top-lit atmospheric glaze clipped strictly to opaque pixels.
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const volume = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  volume.addColorStop(0, 'rgba(255,248,228,0.12)');
  volume.addColorStop(0.4, 'rgba(255,255,255,0)');
  volume.addColorStop(1, 'rgba(4,10,16,0.22)');
  ctx.fillStyle = volume;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.restore();
  return canvas;
}
