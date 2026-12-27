import type { CharacterAppearance } from '../../game/core/types';
import { surfacePattern, type SurfaceKind } from './MaterialSurface';

/** Colored-ink outlines: deep slate-indigo & rich espresso instead of harsh pure black. */
export const INK = '#161f2c';
export const WARM_INK = '#241718';

// Previews repaint the same local geometry at two sizes on every animation frame.
const paths = new Map<string, Path2D>();

export function artPath(source: string): Path2D {
  let path = paths.get(source);
  if (!path) {
    path = new Path2D(source);
    paths.set(source, path);
  }
  return path;
}

export const colorCss = (value: number): string => `#${value.toString(16).padStart(6, '0')}`;

export function tint(value: number, amount: number): string {
  const channel = (shift: number): number => {
    const n = (value >> shift) & 255;
    return Math.round(amount > 0 ? n + (255 - n) * amount : n * (1 + amount));
  };
  return `rgb(${channel(16)},${channel(8)},${channel(0)})`;
}

/**
 * Hue-shifted cel/volume lighting: highlights shift warm sunlit ivory,
 * shadows shift rich cool indigo-slate (or warm plum for skin).
 */
export function shadeColor(value: number, lightDelta: number, coolShadow = true): string {
  const r0 = (value >> 16) & 255;
  const g0 = (value >> 8) & 255;
  const b0 = value & 255;
  if (lightDelta >= 0) {
    const t = Math.min(1, lightDelta);
    const r = Math.round(r0 + (255 - r0) * t);
    const g = Math.round(g0 + (248 - g0) * t * 0.94);
    const b = Math.round(b0 + (232 - b0) * t * 0.80);
    return `rgb(${r},${g},${b})`;
  }
  const t = Math.min(1, -lightDelta);
  const targetR = coolShadow ? 18 : 34;
  const targetG = coolShadow ? 24 : 20;
  const targetB = coolShadow ? 46 : 30;
  const r = Math.round(r0 + (targetR - r0) * t);
  const g = Math.round(g0 + (targetG - g0) * t);
  const b = Math.round(b0 + (targetB - b0) * t);
  return `rgb(${r},${g},${b})`;
}

/** Shared studio cel-volume brush; crisp silhouettes, hue-shifted shadows, subtle sky rim light. */
export function artBrush(ctx: CanvasRenderingContext2D, look: CharacterAppearance) {
  const gradient = (light: string, mid: string, dark: string, x = -9, y = -22, w = 20, h = 35): CanvasGradient => {
    const result = ctx.createLinearGradient(x, y, x + w, y + h);
    result.addColorStop(0, light);
    result.addColorStop(0.50, mid);
    result.addColorStop(1, dark);
    return result;
  };

  /** Clean 3-point cel-volume gradient: sunlit key -> crisp midtone -> cool core shadow -> sky rim bounce. */
  const cylinder = (
    key: string, mid: string, coreShadow: string, rim: string,
    x1: number, y1: number, x2: number, y2: number,
  ): CanvasGradient => {
    const result = ctx.createLinearGradient(x1, y1, x2, y2);
    result.addColorStop(0, key);
    result.addColorStop(0.28, mid);
    result.addColorStop(0.74, coreShadow);
    result.addColorStop(0.92, rim);
    result.addColorStop(1, rim);
    return result;
  };

  const shape = (path: string, fill: string | CanvasGradient, outline: boolean | string = true, width = 0.68): void => {
    const outlinePath = artPath(path);
    ctx.fillStyle = fill;
    ctx.fill(outlinePath);
    if (outline) {
      ctx.strokeStyle = typeof outline === 'string' ? outline : INK;
      ctx.lineWidth = width;
      ctx.stroke(outlinePath);
    }
  };

  /** Fill a seamless skinned limb without stroking horizontal joint cut edges. */
  const limb = (fillPath: string, edgePath: string, fill: string | CanvasGradient, ink = INK, width = 0.68): void => {
    ctx.fillStyle = fill;
    ctx.fill(artPath(fillPath));
    ctx.strokeStyle = ink;
    ctx.lineWidth = width;
    ctx.stroke(artPath(edgePath));
  };

  /** Subtle restrained micro-grain glaze so silhouettes stay crisp at 1x battle scale. */
  const glaze = (path: string, kind: SurfaceKind, alpha = 0.24, scale = 0.22): void => {
    const pattern = surfacePattern(ctx, kind, scale);
    if (!pattern) return;
    ctx.save();
    ctx.globalAlpha = alpha * 0.55;
    ctx.fillStyle = pattern;
    ctx.fill(artPath(path));
    ctx.restore();
  };

  const line = (path: string, color: string, width = 0.58): void => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(artPath(path));
  };

  const ellipse = (x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, outline: boolean | string = false, width = 0.6): void => {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
    if (outline) { ctx.strokeStyle = typeof outline === 'string' ? outline : INK; ctx.lineWidth = width; ctx.stroke(); }
  };

  const box = (x: number, y: number, w: number, h: number, fill: string | CanvasGradient, radius = 1, outline: boolean | string = true): void => {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, radius); ctx.fillStyle = fill; ctx.fill();
    if (outline) { ctx.strokeStyle = typeof outline === 'string' ? outline : INK; ctx.lineWidth = 0.62; ctx.stroke(); }
  };

  const cloth = colorCss(look.color);
  const light = shadeColor(look.color, 0.38);
  const dark = shadeColor(look.color, -0.44, true);
  const deep = shadeColor(look.color, -0.64, true);
  const rim = shadeColor(look.color, 0.28);

  const skin = colorCss(look.skin);
  const skinLight = shadeColor(look.skin, 0.26, false);
  const skinWarm = shadeColor(look.skin, -0.08, false);
  const skinDark = shadeColor(look.skin, -0.28, false);
  const skinDeep = shadeColor(look.skin, -0.46, true);
  const skinBlush = 'rgba(224,104,88,0.18)';
  const skyRim = 'rgba(186,232,255,0.52)';

  return {
    ctx, shape, limb, glaze, line, ellipse, box, gradient, cylinder,
    cloth, light, dark, deep, rim, skyRim,
    skin, skinLight, skinWarm, skinDark, skinDeep, skinBlush,
    fabric: cylinder(light, cloth, dark, rim, -9, -18, 10, 4),
    fabricBack: cylinder(cloth, dark, deep, dark, -6, -12, 6, 12),
    steel: cylinder('#f4f8f5', '#a6c0cf', '#46627a', '#cae0e8', -6, -6, 8, 16),
    steelBack: cylinder('#9bb4c3', '#627f94', '#31475c', '#6e8a9e', -6, -6, 8, 16),
    gold: '#e6be6a',
    goldLit: '#fff0bd',
    goldDark: '#8c632d',
    leather: '#623d2d',
    leatherLit: '#a6714f',
    leatherDark: '#301d1b',
    rubber: '#2e3d4c',
    rubberLit: '#546b7d',
    rubberDark: '#19232e',
  };
}

export type ArtBrush = ReturnType<typeof artBrush>;
