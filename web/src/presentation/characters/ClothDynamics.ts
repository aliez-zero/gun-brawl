import type { CharacterStyle, Vec2 } from '../../game/core/types';
import { clamp01, rotate } from './RigMath';

export type RibbonPart = 'coatBack' | 'coatFront' | 'scarfTail';

export interface RibbonChain {
  nodes: Vec2[];
  anchorAngle: number;
}

export type RibbonChains = Partial<Record<RibbonPart, RibbonChain>>;

export interface RibbonSkinSpec {
  part: RibbonPart;
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** 'vertical' drapes down (+y in local art space); 'horizontal' trails left (-x in local art space). */
  axis: 'vertical' | 'horizontal';
  segments: number;
  length: number;
  stiffness: number;
  damping: number;
  windScale: number;
  gravity: number;
  flutterAmp: number;
  flutterFreq: number;
}

const RIBBON_SPECS: Readonly<Record<CharacterStyle, Partial<Record<RibbonPart, RibbonSkinSpec>>>> = {
  cowboy: {
    coatBack: {
      part: 'coatBack', left: -16.5, right: 12.5, top: -21, bottom: 20, axis: 'vertical',
      segments: 4, length: 41, stiffness: 0.42, damping: 0.86, windScale: 1.0, gravity: 420, flutterAmp: 34, flutterFreq: 5.4,
    },
    coatFront: {
      part: 'coatFront', left: -4.5, right: 9.5, top: -2, bottom: 18, axis: 'vertical',
      segments: 3, length: 20, stiffness: 0.56, damping: 0.85, windScale: 0.65, gravity: 440, flutterAmp: 20, flutterFreq: 5.8,
    },
    scarfTail: {
      part: 'scarfTail', left: -4.5, right: 6.5, top: -18, bottom: 3, axis: 'horizontal',
      segments: 4, length: 21, stiffness: 0.24, damping: 0.82, windScale: 1.45, gravity: 150, flutterAmp: 78, flutterFreq: 8.2,
    },
  },
  ronin: {
    coatFront: {
      part: 'coatFront', left: -12, right: 6.5, top: -1, bottom: 14, axis: 'vertical',
      segments: 3, length: 15, stiffness: 0.46, damping: 0.85, windScale: 0.9, gravity: 400, flutterAmp: 26, flutterFreq: 6.0,
    },
    scarfTail: {
      part: 'scarfTail', left: -3.5, right: 6.5, top: -14, bottom: 3.5, axis: 'horizontal',
      segments: 4, length: 17.5, stiffness: 0.22, damping: 0.82, windScale: 1.5, gravity: 140, flutterAmp: 82, flutterFreq: 8.6,
    },
  },
  operative: {},
  astronaut: {},
  knight: {
    coatBack: {
      part: 'coatBack', left: -18.5, right: 12.5, top: -23, bottom: 20, axis: 'vertical',
      segments: 4, length: 43, stiffness: 0.34, damping: 0.85, windScale: 1.28, gravity: 390, flutterAmp: 46, flutterFreq: 5.0,
    },
    coatFront: {
      part: 'coatFront', left: -12, right: 5.5, top: -1, bottom: 14, axis: 'vertical',
      segments: 3, length: 15, stiffness: 0.48, damping: 0.86, windScale: 0.85, gravity: 430, flutterAmp: 22, flutterFreq: 5.4,
    },
  },
};

export function ribbonSkinSpec(outfit: CharacterStyle, part: string): RibbonSkinSpec | undefined {
  return RIBBON_SPECS[outfit][part as RibbonPart];
}

function restDirection(spec: RibbonSkinSpec, anchorAngle: number): Vec2 {
  const local = spec.axis === 'horizontal' ? { x: -1, y: 0.16 } : { x: -0.06, y: 1 };
  const len = Math.hypot(local.x, local.y);
  return rotate({ x: local.x / len, y: local.y / len }, anchorAngle);
}

/** Deterministic analytic fallback chain used by static previews without simulation history. */
export function staticRibbonChain(
  spec: RibbonSkinSpec,
  anchor: Vec2,
  anchorAngle: number,
  sway: number,
  time: number,
  run: number,
): RibbonChain {
  const count = spec.segments + 1;
  const segLen = spec.length / spec.segments;
  const startOffset = rotate(
    spec.axis === 'horizontal' ? { x: spec.bottom, y: 0 } : { x: 0, y: spec.top },
    anchorAngle,
  );
  const root: Vec2 = { x: anchor.x + startOffset.x, y: anchor.y + startOffset.y };
  const nodes: Vec2[] = [root];
  const baseDir = restDirection(spec, anchorAngle);
  const baseAngle = Math.atan2(baseDir.y, baseDir.x);

  for (let i = 1; i < count; i++) {
    const t = i / spec.segments;
    const wave = Math.sin(time * spec.flutterFreq - t * 2.5) * (0.045 + run * 0.08) * spec.windScale * t;
    const trail = (sway * 1.15 + run * 0.24 * spec.windScale) * t * t;
    const angle = baseAngle + (spec.axis === 'horizontal' ? -trail * 0.55 + wave : trail + wave);
    const prev = nodes[i - 1]!;
    nodes.push({
      x: prev.x + Math.cos(angle) * segLen,
      y: prev.y + Math.sin(angle) * segLen,
    });
  }
  return { nodes, anchorAngle };
}

/**
 * Unconditionally stable 2D Verlet soft-body ribbon solver.
 * Produces organic wave propagation on capes, duster coats, and scarves
 * while preserving exact segment lengths and bit-exact dt === 0 freeze.
 */
class VerletRibbon {
  private current: Vec2[] = [];
  private previous: Vec2[] = [];
  private initialized = false;

  reset(): void {
    this.current = [];
    this.previous = [];
    this.initialized = false;
  }

  step(
    spec: RibbonSkinSpec,
    anchor: Vec2,
    anchorAngle: number,
    dt: number,
    windX: number,
    windY: number,
    time: number,
    run: number,
  ): RibbonChain {
    const count = spec.segments + 1;
    const segLen = spec.length / spec.segments;
    const startOffset = rotate(
      spec.axis === 'horizontal' ? { x: spec.bottom, y: 0 } : { x: 0, y: spec.top },
      anchorAngle,
    );
    const root: Vec2 = { x: anchor.x + startOffset.x, y: anchor.y + startOffset.y };

    if (!this.initialized || this.current.length !== count) {
      const init = staticRibbonChain(spec, anchor, anchorAngle, 0, time, run);
      this.current = init.nodes.map((p) => ({ ...p }));
      this.previous = init.nodes.map((p) => ({ ...p }));
      this.initialized = true;
      return { nodes: this.current.map((p) => ({ ...p })), anchorAngle };
    }

    if (dt <= 0) {
      return { nodes: this.current.map((p) => ({ ...p })), anchorAngle };
    }

    const clampedDt = Math.min(dt, 1 / 30);
    const dt2 = clampedDt * clampedDt;
    const damping = Math.pow(spec.damping, clampedDt * 60);
    const dir = restDirection(spec, anchorAngle);

    // Pin root node directly to garment attachment point
    this.current[0]!.x = root.x;
    this.current[0]!.y = root.y;
    this.previous[0]!.x = root.x;
    this.previous[0]!.y = root.y;

    for (let i = 1; i < count; i++) {
      const cur = this.current[i]!;
      const prev = this.previous[i]!;
      const t = i / spec.segments;

      const vx = (cur.x - prev.x) * damping;
      const vy = (cur.y - prev.y) * damping;

      // Travelling aero flutter wave along the trailing cloth
      const flutter = Math.sin(time * spec.flutterFreq - t * 3.1) * spec.flutterAmp * (0.28 + run * 0.72) * t;
      const restX = root.x + dir.x * segLen * i;
      const restY = root.y + dir.y * segLen * i;
      const springK = spec.stiffness * 180;

      const ax = windX * spec.windScale * (0.45 + 0.55 * t)
        + (spec.axis === 'vertical' ? flutter : 0)
        + (restX - cur.x) * springK;
      const ay = spec.gravity + windY * spec.windScale * (0.45 + 0.55 * t)
        + (spec.axis === 'horizontal' ? flutter : flutter * 0.25)
        + (restY - cur.y) * springK;

      prev.x = cur.x;
      prev.y = cur.y;
      cur.x += Math.max(-14, Math.min(14, vx + ax * dt2));
      cur.y += Math.max(-14, Math.min(14, vy + ay * dt2));
    }

    // Distance & anti-inversion constraint relaxation (4 iterations)
    for (let iter = 0; iter < 4; iter++) {
      this.current[0]!.x = root.x;
      this.current[0]!.y = root.y;
      for (let i = 1; i < count; i++) {
        const a = this.current[i - 1]!;
        const b = this.current[i]!;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 1e-5) {
          dx = dir.x * segLen;
          dy = dir.y * segLen;
        } else {
          const correction = (dist - segLen) / dist;
          if (i === 1) {
            b.x -= dx * correction;
            b.y -= dy * correction;
          } else {
            a.x += dx * correction * 0.22;
            a.y += dy * correction * 0.22;
            b.x -= dx * correction * 0.78;
            b.y -= dy * correction * 0.78;
          }
        }
      }
      // Keep cape/coat gently behind or below anchor without crossing through torso front
      if (spec.part === 'coatBack') {
        for (let i = 2; i < count; i++) {
          const n = this.current[i]!;
          const maxForward = root.x + 10;
          if (n.x > maxForward) n.x = maxForward;
        }
      }
    }

    return {
      nodes: this.current.map((p) => ({ x: p.x, y: p.y })),
      anchorAngle,
    };
  }
}

/** Manages all active Verlet soft-body garment ribbons for a single character instance. */
export class ClothSimulation {
  private readonly ribbons: Record<RibbonPart, VerletRibbon> = {
    coatBack: new VerletRibbon(),
    coatFront: new VerletRibbon(),
    scarfTail: new VerletRibbon(),
  };
  private lastOutfit?: CharacterStyle;

  reset(): void {
    this.ribbons.coatBack.reset();
    this.ribbons.coatFront.reset();
    this.ribbons.scarfTail.reset();
  }

  advance(input: {
    outfit: CharacterStyle;
    dt: number;
    time: number;
    run: number;
    facing: -1 | 1;
    moveVelocity: number;
    verticalVelocity: number;
    impulseX?: number;
    turn: number;
    hurt: number;
    recoil: number;
    anchors: Record<RibbonPart, { point: Vec2; angle: number }>;
  }): RibbonChains {
    if (this.lastOutfit !== input.outfit) {
      this.reset();
      this.lastOutfit = input.outfit;
    }
    // Wind in facing-right canonical character space: total world horizontal speed (move + knockback) drives aero drag.
    const totalHoriz = input.moveVelocity + (input.impulseX ?? 0);
    const forwardSpeed = totalHoriz * input.facing;
    const speedRatio = Math.max(-2.6, Math.min(2.6, forwardSpeed / 300));
    const windX = -speedRatio * 560 - input.turn * 420 - input.recoil * 160 - input.hurt * 280 - 32;
    const windY = Math.max(-520, Math.min(480, -input.verticalVelocity * 0.72));

    const result: RibbonChains = {};
    for (const part of ['coatBack', 'coatFront', 'scarfTail'] as const) {
      const spec = ribbonSkinSpec(input.outfit, part);
      if (!spec) continue;
      const { point, angle } = input.anchors[part];
      result[part] = this.ribbons[part].step(
        spec, point, angle, input.dt, windX, windY, input.time, clamp01(input.run),
      );
    }
    return result;
  }
}
