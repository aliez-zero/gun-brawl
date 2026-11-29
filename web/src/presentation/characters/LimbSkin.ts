import type { CharacterStyle, Vec2 } from '../../game/core/types';
import { clamp01, offset } from './RigMath';
import { HUMAN_BONES } from './HumanAnatomy';
import type { RibbonChain, RibbonSkinSpec } from './ClothDynamics';

export interface LimbChain { root: Vec2; joint: Vec2; end: Vec2; upper: number; lower: number }
export type LimbName = 'leg' | 'legBack' | 'arm' | 'armBack';
export type LimbChains = Record<LimbName, LimbChain>;
export interface SkinStrip { chain: LimbName; lower: boolean; left: number; right: number; top: number; bottom: number }

/** Two-segment articulated human spine (pelvis -> lumbar hinge -> thoracic ribcage). */
export interface SpineChain {
  pelvis: Vec2;
  mid: Vec2;
  chest: Vec2;
  pelvisAngle: number;
  chestAngle: number;
  breath: number;
}

export interface SpineSkinSpec {
  left: number;
  right: number;
  top: number;
  bottom: number;
  hingeY: number;
}

/** Material-aware deformation tuning: cloth/skin flexes organically, plate armor stays crisp. */
export interface SkinProfile {
  halfBand: number;
  bulge: number;
  outerArc: number;
  spineBand: number;
}

export const SKIN_PROFILES: Readonly<Record<CharacterStyle, SkinProfile>> = {
  cowboy: { halfBand: 3.6, bulge: 0.11, outerArc: 0.18, spineBand: 5.5 },
  ronin: { halfBand: 3.9, bulge: 0.12, outerArc: 0.20, spineBand: 6.0 },
  operative: { halfBand: 3.3, bulge: 0.08, outerArc: 0.15, spineBand: 4.8 },
  astronaut: { halfBand: 2.8, bulge: 0.05, outerArc: 0.12, spineBand: 3.8 },
  knight: { halfBand: 2.4, bulge: 0.03, outerArc: 0.10, spineBand: 3.2 },
};

export const DEFAULT_SKIN_PROFILE: SkinProfile = SKIN_PROFILES.cowboy;

export const SKIN_ROWS = 10;

export const LIMB_SKINS: Readonly<Record<string, SkinStrip>> = {
  thigh: { chain: 'leg', lower: false, left: -5.4, right: 5.4, top: -4.8, bottom: HUMAN_BONES.thigh },
  thighBack: { chain: 'legBack', lower: false, left: -5.4, right: 5.4, top: -4.8, bottom: HUMAN_BONES.thigh },
  shin: { chain: 'leg', lower: true, left: -4.4, right: 4.4, top: -1.6, bottom: HUMAN_BONES.shin + 1.2 },
  shinBack: { chain: 'legBack', lower: true, left: -4.4, right: 4.4, top: -1.6, bottom: HUMAN_BONES.shin + 1.2 },
  upper: { chain: 'arm', lower: false, left: -5.2, right: 5.2, top: -4.5, bottom: HUMAN_BONES.upperArm },
  upperBack: { chain: 'armBack', lower: false, left: -5.2, right: 5.2, top: -4.5, bottom: HUMAN_BONES.upperArm },
  fore: { chain: 'arm', lower: true, left: -3.6, right: 3.6, top: -1.4, bottom: HUMAN_BONES.forearm + 1.0 },
  foreBack: { chain: 'armBack', lower: true, left: -3.6, right: 3.6, top: -1.4, bottom: HUMAN_BONES.forearm + 1.0 },
};

export const SPINE_SKIN: Readonly<SpineSkinSpec> = {
  left: -13.0,
  right: 13.0,
  top: -26.5,
  bottom: 4.5,
  hingeY: -9.5,
};

function wrapAngle(delta: number): number {
  return Math.atan2(Math.sin(delta), Math.cos(delta));
}

function smoothstep(t: number): number {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
}

/**
 * Volume-preserving 2D spherical / dual-angle blend skinning with pose-space
 * anatomical correction (PSD). Unlike naive LBS, cross-sectional width never
 * collapses at sharp knee or elbow bends, while centerline landmarks stay exact.
 */
export function skinVertex(
  chain: LimbChain,
  x: number,
  y: number,
  profile: SkinProfile = DEFAULT_SKIN_PROFILE,
): Vec2 {
  const angleUpper = Math.atan2(chain.joint.y - chain.root.y, chain.joint.x - chain.root.x) - Math.PI / 2;
  const angleLower = Math.atan2(chain.end.y - chain.joint.y, chain.end.x - chain.joint.x) - Math.PI / 2;
  const bend = wrapAngle(angleLower - angleUpper);
  const halfBand = profile.halfBand;
  const weight = smoothstep((y - (chain.upper - halfBand)) / (2 * halfBand));

  const center = y <= chain.upper
    ? offset({ x: 0, y }, chain.root, angleUpper)
    : offset({ x: 0, y: y - chain.upper }, chain.joint, angleLower);
  if (x === 0) return center;

  const theta = angleUpper + bend * weight;
  const bendMagnitude = clamp01(Math.abs(bend) / 2.1);
  const jointBell = 4 * weight * (1 - weight);
  const isOuter = x * bend > 0 ? 1 : -1;
  const outerCorrection = isOuter > 0
    ? 1 + profile.outerArc * bendMagnitude * jointBell
    : 1 - 0.10 * bendMagnitude * jointBell;
  const bellyT = clamp01((y - chain.upper * 0.25) / (chain.upper * 0.55));
  const bellyBell = y < chain.upper ? 4 * bellyT * (1 - bellyT) : 0;
  const muscleScale = 1 + profile.bulge * bendMagnitude * bellyBell;
  const scaledX = x * outerCorrection * muscleScale;
  return {
    x: center.x + Math.cos(theta) * scaledX,
    y: center.y + Math.sin(theta) * scaledX,
  };
}

/** Same strip vertices are consumed by Phaser WebGL and the Canvas editor preview. */
export function skinStrip(
  chain: LimbChain,
  spec: SkinStrip,
  vertices: Float32Array = new Float32Array(SKIN_ROWS * 4),
  profile: SkinProfile = DEFAULT_SKIN_PROFILE,
): Float32Array {
  for (let row = 0; row < SKIN_ROWS; row++) {
    const y = spec.top + (spec.bottom - spec.top) * row / (SKIN_ROWS - 1);
    for (let side = 0; side < 2; side++) {
      const vertex = skinVertex(chain, side ? spec.right : spec.left, y + (spec.lower ? chain.upper : 0), profile);
      vertices[row * 4 + side * 2] = vertex.x;
      vertices[row * 4 + side * 2 + 1] = vertex.y;
    }
  }
  return vertices;
}

/** Deform the torso mesh smoothly across pelvis, lumbar hinge, and breathing ribcage. */
export function skinSpineVertex(
  spine: SpineChain,
  x: number,
  y: number,
  profile: SkinProfile = DEFAULT_SKIN_PROFILE,
): Vec2 {
  const hinge = SPINE_SKIN.hingeY;
  const upperWeight = smoothstep((hinge - y + profile.spineBand) / (2 * profile.spineBand));
  const delta = wrapAngle(spine.chestAngle - spine.pelvisAngle);
  const theta = spine.pelvisAngle + delta * upperWeight;
  const center = y >= hinge
    ? offset({ x: 0, y }, spine.pelvis, spine.pelvisAngle)
    : offset({ x: 0, y: y - hinge }, spine.mid, spine.chestAngle);
  const chestT = clamp01((-y - 10) / 14);
  const ribExpansion = 1 + spine.breath * 0.028 * 4 * chestT * (1 - chestT);
  const sx = x * ribExpansion;
  return {
    x: center.x + Math.cos(theta) * sx,
    y: center.y + Math.sin(theta) * sx,
  };
}

export function skinSpineStrip(
  spine: SpineChain,
  vertices: Float32Array = new Float32Array(SKIN_ROWS * 4),
  profile: SkinProfile = DEFAULT_SKIN_PROFILE,
): Float32Array {
  for (let row = 0; row < SKIN_ROWS; row++) {
    const y = SPINE_SKIN.top + (SPINE_SKIN.bottom - SPINE_SKIN.top) * row / (SKIN_ROWS - 1);
    for (let side = 0; side < 2; side++) {
      const vertex = skinSpineVertex(spine, side ? SPINE_SKIN.right : SPINE_SKIN.left, y, profile);
      vertices[row * 4 + side * 2] = vertex.x;
      vertices[row * 4 + side * 2 + 1] = vertex.y;
    }
  }
  return vertices;
}

function catmullRom(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/**
 * Sample a Verlet soft-body ribbon chain into a smooth Catmull-Rom triangle strip
 * for Phaser WebGL Rope and Canvas2D triangle skinning.
 */
export function skinRibbonStrip(
  chain: RibbonChain,
  spec: RibbonSkinSpec,
  vertices: Float32Array = new Float32Array(SKIN_ROWS * 4),
): Float32Array {
  const nodes = chain.nodes;
  const segCount = Math.max(1, nodes.length - 1);
  const sampleAt = (u: number): Vec2 => {
    const scaled = clamp01(u) * segCount;
    const i = Math.min(segCount - 1, Math.floor(scaled));
    const localT = scaled - i;
    const p0 = nodes[Math.max(0, i - 1)]!;
    const p1 = nodes[i]!;
    const p2 = nodes[Math.min(segCount, i + 1)]!;
    const p3 = nodes[Math.min(segCount, i + 2)]!;
    return catmullRom(p0, p1, p2, p3, localT);
  };

  for (let row = 0; row < SKIN_ROWS; row++) {
    const u = row / (SKIN_ROWS - 1);
    const center = sampleAt(u);
    const prev = sampleAt(Math.max(0, u - 0.03));
    const next = sampleAt(Math.min(1, u + 0.03));
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const len = Math.hypot(tx, ty);
    if (len < 1e-5) {
      tx = spec.axis === 'horizontal' ? -1 : 0;
      ty = spec.axis === 'horizontal' ? 0 : 1;
    } else {
      tx /= len;
      ty /= len;
    }
    // Rightward normal for vertical ribbon (+y tangent -> +x normal is (ty, -tx))
    // Downward normal for horizontal ribbon (-x tangent -> +y normal is (ty, -tx) -> wait: (-1,0) -> (0,1)!)
    // Let's check: for tangent (0, 1): nx = 1, ny = 0 -> left=-x, right=+x.
    // For tangent (-1, 0): nx = 0, ny = 1 -> left=-y (top of scarf), right=+y (bottom of scarf).
    const nx = ty;
    const ny = -tx;
    vertices[row * 4] = center.x + nx * spec.left;
    vertices[row * 4 + 1] = center.y + ny * spec.left;
    vertices[row * 4 + 2] = center.x + nx * spec.right;
    vertices[row * 4 + 3] = center.y + ny * spec.right;
  }
  return vertices;
}
