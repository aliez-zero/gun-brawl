import type Phaser from 'phaser';
import { getWeapon } from '../../content/weapons';
import type { Platform, WeaponId } from '../../game/core/types';
import { clamp01 } from './RigMath';

export interface GroundShadow {
  y: number;
  widthScale: number;
  alphaScale: number;
}

/**
 * Raycast vertically downward from the actor's feet (x, y) to project the contact shadow
 * onto the nearest platform surface below, fading & shrinking smoothly with altitude.
 */
export function projectGroundShadow(
  x: number,
  y: number,
  platforms: readonly Platform[],
  maxHeight = 260,
): GroundShadow | null {
  let bestY = Infinity;
  for (const platform of platforms) {
    if (x < platform.x - 10 || x > platform.x + platform.width + 10) continue;
    if (platform.y < y - 2) continue;
    if (platform.y < bestY) bestY = platform.y;
  }
  if (!Number.isFinite(bestY)) return null;
  const height = Math.max(0, bestY - y);
  if (height > maxHeight) return null;
  const ratio = clamp01(height / maxHeight);
  return {
    y: bestY,
    widthScale: 1 - 0.56 * ratio,
    alphaScale: 1 - 0.72 * ratio,
  };
}

interface DustParticle {
  kind: 'dust';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  grow: number;
  life: number;
  maxLife: number;
  color: number;
  alpha: number;
}

interface AirRingParticle {
  kind: 'ring';
  x: number;
  y: number;
  rx: number;
  ry: number;
  growX: number;
  growY: number;
  life: number;
  maxLife: number;
  color: number;
}

interface TumblingProp {
  kind: 'casing' | 'magazine';
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  w: number;
  h: number;
  life: number;
  maxLife: number;
  color: number;
  accent: number;
  bounced: boolean;
}

type VfxItem = DustParticle | AirRingParticle | TumblingProp;

const MAX_VFX_ITEMS = 96;

function hexCss(color: number, alpha = 1): string {
  const r = (color >> 16) & 255;
  const g = (color >> 8) & 255;
  const b = color & 255;
  return alpha >= 0.999 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
}

/**
 * Deterministic locomotion & combat micro-VFX engine:
 * footstep dust, jump/landing puffs, double-jump kinetic air ring, skid sparks,
 * tumbling shell casings, and ejected reload magazines.
 * Renders cleanly to both Phaser Graphics (WebGL battle) and Canvas2D (studio preview)
 * with zero extra scene children and bit-exact dt === 0 pause freezing.
 */
export class CharacterVfx {
  private items: VfxItem[] = [];
  private seq = 1;

  get count(): number {
    return this.items.length;
  }

  /** Deterministic pseudo-random in [0, 1) without Math.random(). */
  private nextUnit(): number {
    this.seq = (Math.imul(this.seq, 1664525) + 1013904223) >>> 0;
    return this.seq / 0x100000000;
  }

  private push(item: VfxItem): void {
    this.items.push(item);
    if (this.items.length > MAX_VFX_ITEMS) {
      this.items.splice(0, this.items.length - MAX_VFX_ITEMS);
    }
  }

  emitFootstep(x: number, y: number, facing: -1 | 1): void {
    for (let i = 0; i < 2; i++) {
      const jitter = this.nextUnit();
      this.push({
        kind: 'dust',
        x: x - facing * (3 + jitter * 4),
        y: y - 1 - jitter * 2,
        vx: -facing * (26 + jitter * 36),
        vy: -14 - this.nextUnit() * 22,
        radius: 2.2 + jitter * 1.4,
        grow: 9,
        life: 0.22 + jitter * 0.08,
        maxLife: 0.22 + jitter * 0.08,
        color: 0xd9e4dc,
        alpha: 0.48,
      });
    }
  }

  emitJump(x: number, y: number): void {
    for (const dir of [-1, 1] as const) {
      for (let i = 0; i < 2; i++) {
        const u = this.nextUnit();
        this.push({
          kind: 'dust',
          x: x + dir * (4 + i * 5),
          y: y - 1,
          vx: dir * (38 + u * 44),
          vy: -16 - u * 28,
          radius: 2.8 + u * 1.8,
          grow: 12,
          life: 0.26 + u * 0.1,
          maxLife: 0.26 + u * 0.1,
          color: 0xe3ede4,
          alpha: 0.55,
        });
      }
    }
  }

  emitDoubleJump(x: number, y: number): void {
    this.push({
      kind: 'ring',
      x,
      y: y - 2,
      rx: 10,
      ry: 3,
      growX: 98,
      growY: 22,
      life: 0.24,
      maxLife: 0.24,
      color: 0xc8f6ff,
    });
    for (const dir of [-1, 1] as const) {
      const u = this.nextUnit();
      this.push({
        kind: 'dust',
        x: x + dir * 7,
        y: y - 2,
        vx: dir * (58 + u * 40),
        vy: 18 + u * 24,
        radius: 2.4 + u * 1.4,
        grow: 10,
        life: 0.20,
        maxLife: 0.20,
        color: 0xbef0ff,
        alpha: 0.58,
      });
    }
  }

  emitLanding(x: number, y: number, force = 0.7): void {
    const f = clamp01(force);
    const count = f > 0.65 ? 3 : 2;
    for (const dir of [-1, 1] as const) {
      for (let i = 0; i < count; i++) {
        const u = this.nextUnit();
        this.push({
          kind: 'dust',
          x: x + dir * (5 + i * 4),
          y: y - 1,
          vx: dir * (45 + f * 75 + u * 38),
          vy: -12 - f * 26 - u * 20,
          radius: 2.6 + f * 2.2 + u * 1.4,
          grow: 14,
          life: 0.24 + f * 0.14 + u * 0.06,
          maxLife: 0.24 + f * 0.14 + u * 0.06,
          color: 0xe2ece2,
          alpha: 0.45 + f * 0.22,
        });
      }
    }
  }

  emitSkid(x: number, y: number, slideDir: number): void {
    const dir = slideDir >= 0 ? 1 : -1;
    const u = this.nextUnit();
    this.push({
      kind: 'dust',
      x: x + dir * 6,
      y: y - 1,
      vx: -dir * (36 + u * 48),
      vy: -20 - u * 26,
      radius: 2.4 + u * 1.6,
      grow: 11,
      life: 0.24 + u * 0.08,
      maxLife: 0.24 + u * 0.08,
      color: u > 0.68 ? 0xffd58a : 0xdce6df,
      alpha: u > 0.68 ? 0.78 : 0.52,
    });
  }

  emitShellCasing(x: number, y: number, facing: -1 | 1, weaponId: WeaponId): void {
    const family = getWeapon(weaponId).family ?? weaponId;
    if (family === 'rocket' || family === 'hellfire') return;
    const isShotgun = family === 'shotgun';
    const isCannon = family === 'cannon';
    const u = this.nextUnit();
    const v = this.nextUnit();
    this.push({
      kind: 'casing',
      x: x - facing * 4,
      y: y - 3,
      vx: -facing * (55 + u * 65),
      vy: -(135 + v * 75),
      angle: u * Math.PI * 2,
      spin: -facing * (11 + v * 12),
      w: isCannon ? 5.2 : isShotgun ? 4.4 : 3.2,
      h: isCannon ? 2.1 : isShotgun ? 2.0 : 1.4,
      life: 0.72,
      maxLife: 0.72,
      color: isShotgun ? 0xd9463e : isCannon ? 0xff7b9c : 0xf4cd6a,
      accent: 0xffe9a6,
      bounced: false,
    });
  }

  emitMagazine(x: number, y: number, facing: -1 | 1, weaponId: WeaponId): void {
    const family = getWeapon(weaponId).family ?? weaponId;
    if (family === 'shotgun') return;
    const u = this.nextUnit();
    const tall = family === 'rifle' || family === 'sniper' || family === 'gatling';
    this.push({
      kind: 'magazine',
      x: x + facing * 3,
      y: y + 4,
      vx: -facing * (22 + u * 26),
      vy: 28 + u * 24,
      angle: facing * 0.25,
      spin: -facing * (5.2 + u * 4.5),
      w: tall ? 4.4 : 3.4,
      h: tall ? 9.2 : 6.6,
      life: 0.92,
      maxLife: 0.92,
      color: family === 'gatling' ? 0x4b5c4a : 0x303c47,
      accent: family === 'cannon' ? 0xff5a7c : 0xcfa962,
      bounced: false,
    });
  }

  step(dt: number, platforms: readonly Platform[] = []): void {
    if (dt <= 0) return;
    const clamped = Math.min(dt, 0.05);
    for (const item of this.items) {
      item.life -= clamped;
      if (item.kind === 'dust') {
        item.x += item.vx * clamped;
        item.y += item.vy * clamped;
        item.vx *= Math.pow(0.22, clamped);
        item.vy *= Math.pow(0.35, clamped);
        item.radius += item.grow * clamped;
      } else if (item.kind === 'ring') {
        item.rx += item.growX * clamped;
        item.ry += item.growY * clamped;
      } else {
        const prevY = item.y;
        item.vy += (item.kind === 'magazine' ? 920 : 980) * clamped;
        item.x += item.vx * clamped;
        item.y += item.vy * clamped;
        item.angle += item.spin * clamped;
        if (item.vy > 0 && platforms.length > 0) {
          for (const platform of platforms) {
            if (item.x < platform.x || item.x > platform.x + platform.width) continue;
            if (prevY <= platform.y + 2 && item.y >= platform.y) {
              item.y = platform.y - 1;
              item.vy = -item.vy * (item.bounced ? 0.28 : 0.44);
              item.vx *= 0.62;
              item.spin *= 0.58;
              item.bounced = true;
              break;
            }
          }
        }
      }
    }
    this.items = this.items.filter((item) => item.life > 0);
  }

  renderPhaser(g: Phaser.GameObjects.Graphics): void {
    for (const item of this.items) {
      const t = clamp01(item.life / item.maxLife);
      if (item.kind === 'dust') {
        g.fillStyle(item.color, item.alpha * t * t);
        g.fillCircle(item.x, item.y, item.radius);
      } else if (item.kind === 'ring') {
        g.lineStyle(2.2 * t + 0.6, item.color, 0.78 * t);
        g.strokeEllipse(item.x, item.y, item.rx * 2, item.ry * 2);
      } else {
        const fade = t < 0.25 ? t / 0.25 : 1;
        const c = Math.cos(item.angle);
        const s = Math.sin(item.angle);
        const hw = item.w * 0.5;
        const hh = item.h * 0.5;
        const dx1 = c * hw - s * hh;
        const dy1 = s * hw + c * hh;
        const dx2 = -c * hw - s * hh;
        const dy2 = -s * hw + c * hh;
        g.fillStyle(item.color, 0.95 * fade);
        g.fillPoints([
          { x: item.x - dx1, y: item.y - dy1 },
          { x: item.x + dx2, y: item.y + dy2 },
          { x: item.x + dx1, y: item.y + dy1 },
          { x: item.x - dx2, y: item.y - dy2 },
        ], true);
        g.lineStyle(1, item.accent, 0.85 * fade);
        g.lineBetween(item.x - c * hw * 0.7, item.y - s * hw * 0.7, item.x + c * hw * 0.7, item.y + s * hw * 0.7);
      }
    }
  }

  renderCanvas(ctx: CanvasRenderingContext2D): void {
    for (const item of this.items) {
      const t = clamp01(item.life / item.maxLife);
      ctx.save();
      if (item.kind === 'dust') {
        ctx.fillStyle = hexCss(item.color, item.alpha * t * t);
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.radius, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.kind === 'ring') {
        ctx.strokeStyle = hexCss(item.color, 0.78 * t);
        ctx.lineWidth = 2.0 * t + 0.6;
        ctx.beginPath();
        ctx.ellipse(item.x, item.y, item.rx, item.ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const fade = t < 0.25 ? t / 0.25 : 1;
        ctx.translate(item.x, item.y);
        ctx.rotate(item.angle);
        ctx.fillStyle = hexCss(item.color, 0.95 * fade);
        ctx.fillRect(-item.w * 0.5, -item.h * 0.5, item.w, item.h);
        ctx.fillStyle = hexCss(item.accent, 0.85 * fade);
        ctx.fillRect(-item.w * 0.4, -item.h * 0.45, item.w * 0.8, Math.max(0.7, item.h * 0.28));
      }
      ctx.restore();
    }
  }

  clear(): void {
    this.items = [];
  }
}
