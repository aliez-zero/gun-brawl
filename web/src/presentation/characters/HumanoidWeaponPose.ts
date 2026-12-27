import { getWeapon, UNIFIED_MUZZLE } from '../../content/weapons';
import type { Vec2, WeaponId } from '../../game/core/types';
import { CHARACTER_GRIP } from '../CharacterMotion';
import { WEAPON_ART, weaponArtMuzzleOffset, weaponDisplayScale } from '../WeaponArt';
import { supportGrip } from '../WeaponSupport';
import { clamp01, offset, rotate, solveLimb } from './RigMath';
import { HUMAN_HIP_HEIGHT } from './HumanAnatomy';

export interface WeaponMount extends Vec2 {
  rotation: number;
  alpha: number;
}

interface WeaponPoseInput {
  weaponId: WeaponId;
  base?: WeaponMount;
  body(local: Vec2): Vec2;
  chest(local: Vec2): Vec2;
  waist: Vec2;
  triggerShoulder: Vec2;
  supportShoulder: Vec2;
  upper: number;
  lower: number;
  time: number;
  cycle: number;
  run: number;
  airWeight: number;
  fallWeight: number;
  takeoff: number;
  landing: number;
  turn: number;
  hurt: number;
  reload: number;
  recoil: number;
  knockback?: number;
  victory?: number;
}

/**
 * Ergonomic heroic combat carry offsets relative to CHARACTER_GRIP (22, -32):
 * - Pistols sit forward in a crisp chest-level shooting extension
 * - Rifles / snipers seat cleanly against the front shoulder pocket below the jawline (never clipping the face)
 * - Heavy weapons brace low at the ribs with counterbalance
 * Vertical rest position is derived per-weapon from UNIFIED_MUZZLE.y so every barrel centerline matches the firing line.
 */
const CARRY = {
  pistol: { x: -4.2, runningTilt: 0.08, recoilKick: 2.2 },
  smg: { x: -9.0, runningTilt: 0.075, recoilKick: 1.7 },
  twoHanded: { x: -12.6, runningTilt: 0.07, recoilKick: 1.5 },
  heavy: { x: -13.4, runningTilt: 0.06, recoilKick: 2.4 },
} as const;

export function humanoidSupportGrip(id: WeaponId): Vec2 | null {
  return supportGrip(id);
}

function ease(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function mix(a: Vec2, b: Vec2, weight: number): Vec2 {
  return { x: a.x + (b.x - a.x) * weight, y: a.y + (b.y - a.y) * weight };
}

function inReach(point: Vec2, shoulder: Vec2, reach: number): Vec2 {
  const length = distance(point, shoulder);
  return length > reach ? mix(shoulder, point, reach / length) : point;
}

/** Horizontal interval reachable at height y from center with given arm reach. */
function horizontalReachBounds(y: number, center: Vec2, reach: number): [number, number] | null {
  const dy = y - center.y;
  if (Math.abs(dy) >= reach) return null;
  const dx = Math.sqrt(reach * reach - dy * dy);
  return [center.x - dx, center.x + dx];
}

/** Position the whole weapon in the overlap of both arms' reach circles. */
function placeGrip(desired: Vec2, shoulder: Vec2, supportCenter: Vec2 | null, reach: number): Vec2 {
  const primary = inReach(desired, shoulder, reach);
  if (!supportCenter || distance(primary, supportCenter) <= reach) return primary;
  const secondary = inReach(desired, supportCenter, reach);
  if (distance(secondary, shoulder) <= reach) return secondary;
  const separation = distance(shoulder, supportCenter);
  if (separation >= 2 * reach) return primary;
  const middle = mix(shoulder, supportCenter, 0.5);
  const perpendicular = { x: (shoulder.y - supportCenter.y) / separation, y: (supportCenter.x - shoulder.x) / separation };
  const side = (desired.x - middle.x) * perpendicular.x + (desired.y - middle.y) * perpendicular.y >= 0 ? 1 : -1;
  const height = Math.sqrt(reach * reach - separation * separation / 4) * side;
  return { x: middle.x + perpendicular.x * height, y: middle.y + perpendicular.y * height };
}

function wristAngle(joint: Vec2, hand: Vec2): number {
  return Math.atan2(hand.y - joint.y, hand.x - joint.x);
}

function angleDelta(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * Four-phase human reload choreography:
 * 0.00-0.18 cant & detach -> 0.18-0.44 reach belt pouch -> 0.44-0.72 insert mag (with tactile seat bump)
 * -> 0.72-1.00 rack bolt & smoothly re-acquire forend.
 */
function reloadChoreography(reload: number) {
  if (reload <= 0 || reload >= 1) {
    return { handBlend: 0, pouchToMag: 0, rackPull: 0, seatBump: 0, cantBonus: 0 };
  }
  const handBlend = reload < 0.16
    ? ease(reload / 0.16)
    : reload < 0.84
      ? 1
      : 1 - ease((reload - 0.84) / 0.16);
  const pouchToMag = reload < 0.36
    ? 0
    : reload < 0.64
      ? ease((reload - 0.36) / 0.28)
      : 1;
  const rackPull = reload > 0.68 && reload < 0.90
    ? Math.sin(((reload - 0.68) / 0.22) * Math.PI)
    : 0;
  const seatBump = reload > 0.58 && reload < 0.72
    ? Math.sin(((reload - 0.58) / 0.14) * Math.PI)
    : 0;
  const cantBonus = Math.sin(reload * Math.PI) * 0.12 - seatBump * 0.06;
  return { handBlend, pouchToMag, rackPull, seatBump, cantBonus };
}

/** Solve the carried weapon and both arms together in canonical 3/4 facing-right space. */
export function solveHumanoidWeapon(input: WeaponPoseInput) {
  const {
    weaponId, base, body, chest, waist, triggerShoulder, supportShoulder, upper, lower,
    time, cycle, run, airWeight, fallWeight, takeoff, landing, turn, hurt, reload, recoil,
  } = input;
  const attachment = humanoidSupportGrip(weaponId);
  const family = getWeapon(weaponId).family ?? weaponId;
  const heavy = family === 'cannon' || family === 'gatling' || family === 'rocket' || family === 'hellfire';
  const carry = heavy ? CARRY.heavy : family === 'smg' ? CARRY.smg : attachment ? CARRY.twoHanded : CARRY.pistol;
  const step = cycle * Math.PI * 2;
  const running = run * (1 - airWeight);
  const reloadWave = Math.sin(reload * Math.PI);
  const choreo = reloadChoreography(reload);
  const baseline = base ?? {
    x: CHARACTER_GRIP.x - recoil * 1.6,
    y: CHARACTER_GRIP.y + reloadWave * 2,
    rotation: -recoil * 0.025 - reloadWave * 0.4,
    alpha: 1,
  };
  const victory = clamp01(input.victory ?? 0);
  const knockback = input.knockback ?? 0;
  const carryTilt = running * carry.runningTilt + airWeight * (0.08 + 0.09 * fallWeight)
    + landing * 0.10 + turn * 0.12 - knockback * 0.06 * airWeight;
  const rotation = baseline.rotation + carryTilt * (1 - recoil) - choreo.cantBonus
    - takeoff * 0.11 - hurt * 0.12 - victory * 0.36;
  const artMuzzle = weaponArtMuzzleOffset(weaponId);
  const restGripY = UNIFIED_MUZZLE.y - artMuzzle.y;
  const baseYOffset = baseline.y - CHARACTER_GRIP.y;
  const desired = {
    x: baseline.x + carry.x + waist.x + Math.sin(step) * running * 1.3
      - turn * 2.0 - takeoff * 1.6 - recoil * (carry.recoilKick - 1.0) - choreo.rackPull * 1.1,
    y: restGripY + baseYOffset + (waist.y + HUMAN_HIP_HEIGHT) * 0.78
      + Math.cos(step * 2 - 0.3) * running * 0.8 + Math.sin(time * 2.55) * 0.35
      - takeoff * 1.9 + airWeight * fallWeight * 1.8 + landing * 1.8 + turn * 1.5 + hurt * 2.0
      - choreo.seatBump * 1.6 - victory * 3.8,
  };
  const scale = weaponDisplayScale(weaponId) * 3;
  const gripOffset = attachment && rotate({
    x: (attachment.x - WEAPON_ART.gripX) * scale,
    y: (attachment.y - WEAPON_ART.gripY) * scale,
  }, rotation);
  const supportCenter = gripOffset && { x: supportShoulder.x - gripOffset.x, y: supportShoulder.y - gripOffset.y };
  const reach = upper + lower - 1.0;
  const trigBounds = horizontalReachBounds(desired.y, triggerShoulder, reach);
  const suppBounds = supportCenter ? horizontalReachBounds(desired.y, supportCenter, reach) : null;
  if (trigBounds && (!supportCenter || suppBounds)) {
    const minX = suppBounds ? Math.max(trigBounds[0], suppBounds[0]) : trigBounds[0];
    const maxX = suppBounds ? Math.min(trigBounds[1], suppBounds[1]) : trigBounds[1];
    if (minX <= maxX) {
      desired.x = Math.max(minX, Math.min(maxX, desired.x));
    }
  }
  const grip = placeGrip(desired, triggerShoulder, supportCenter, reach);
  const trigger = solveLimb(triggerShoulder, grip, upper, lower, 1);
  const weapon = { ...trigger.end, rotation, alpha: baseline.alpha };

  // Natural athletic off-hand (far-side arm from supportShoulder at x ~ +4.4):
  // Poised forward balance guard at idle, energetic counter-phase sprint arm swing while running,
  // and open athletic counterbalance in midair — never awkwardly tucked behind the hip.
  const openHand = chest({
    x: 8.6 + Math.cos(step) * running * 8.2 + airWeight * (3.6 - 1.8 * fallWeight) - takeoff * 2.2 - turn * 2.4 + recoil * 1.4,
    y: 9.2 - running * 2.8 - Math.abs(Math.cos(step)) * running * 2.6 - airWeight * (5.2 + 2.2 * fallWeight)
      - landing * 3.8 - hurt * 4.4 + Math.sin(time * 2.55 + 0.5) * 0.45,
  });
  const carryHand = gripOffset ? { x: weapon.x + gripOffset.x, y: weapon.y + gripOffset.y } : openHand;
  const reloadBelt = body({ x: 2.2, y: 3.5 });
  const reloadSeat = offset({ x: attachment ? 4.8 : -0.8, y: attachment ? 4.2 : 3.0 }, weapon, rotation);
  const reloadBolt = offset({ x: attachment ? -0.6 : -3.0, y: attachment ? -2.4 : -2.0 }, weapon, rotation);
  const magHand = mix(reloadBelt, reloadSeat, choreo.pouchToMag);
  const reloadHand = mix(magHand, reloadBolt, choreo.rackPull * 0.85);
  const supportTarget = mix(carryHand, reloadHand, choreo.handBlend);
  const support = solveLimb(supportShoulder, supportTarget, upper, lower, 1);
  const supportEngaged = gripOffset !== null && choreo.handBlend === 0 && distance(support.end, carryHand) < 0.01;
  const freeWrist = wristAngle(support.joint, support.end);
  const supportWrist = gripOffset
    ? rotation + angleDelta(rotation, freeWrist) * choreo.handBlend
    : freeWrist;
  const fingers = angleDelta(rotation, wristAngle(trigger.joint, trigger.end));
  const triggerWrist = rotation + (clamp01((fingers + 0.32) / 0.64) - 0.5) * 0.32;
  return { weapon, trigger, support, triggerWrist, supportWrist, supportEngaged };
}
