import type { ActorState, CharacterAppearance, CharacterStyle, Vec2, WeaponId } from '../../game/core/types';
import { CHARACTER_GRIP, weaponPose } from '../CharacterMotion';
import type { CharacterPose } from '../CharacterMotion';
import { weaponArtMuzzleOffset } from '../WeaponArt';
import { clamp01, offset, solveSoftLimb } from './RigMath';
import { SKIN_PROFILES, SPINE_SKIN, type LimbChains, type SkinProfile, type SpineChain } from './LimbSkin';
import { ClothSimulation, ribbonSkinSpec, staticRibbonChain, type RibbonChains, type RibbonPart } from './ClothDynamics';
import { LocomotionBlend, sampleLocomotion, type LocomotionEvents } from './HumanoidLocomotion';
import { solveHumanoidWeapon, type WeaponMount } from './HumanoidWeaponPose';
import { sampleFacialExpression, type FacialExpression, type SecondaryDynamicsSnapshot } from './SpringDynamics';
import { HUMAN_BONES } from './HumanAnatomy';
export { humanoidSupportGrip, type WeaponMount } from './HumanoidWeaponPose';
export type { LocomotionEvents } from './HumanoidLocomotion';

export const HUMANOID_PARTS = [
  'coatBack', 'thighBack', 'shinBack', 'bootBack', 'thigh', 'shin', 'boot',
  'torso', 'coatFront', 'scarfTail', 'head', 'hat',
  'upperBack', 'foreBack', 'handBack', 'upper', 'fore', 'hand', 'previewGun',
] as const;
export type HumanoidPart = typeof HUMANOID_PARTS[number];

/** Bone lengths stay constant across speed, poses and weapon families. */
export const HUMANOID_BONES = HUMAN_BONES;

export interface RigPartPose extends Vec2 {
  part: HumanoidPart;
  rotation: number;
  scaleY: number;
  depth: number;
}
export interface HumanoidPose {
  parts: RigPartPose[];
  /** Facing-right, feet-relative coordinates. The view mirrors the whole assembly. */
  weapon: WeaponMount;
  triggerHand: Vec2;
  supportHand: Vec2;
  /** All five archetypes consume these solved chains for volume-preserving mesh skinning. */
  limbs?: LimbChains;
  /** Articulated 2-segment spine (pelvis -> lumbar -> thorax) for organic torso deformation. */
  spine?: SpineChain;
  /** Soft-body Verlet cloth ribbons for capes, duster coats & trailing scarves. */
  ribbons?: RibbonChains;
  /** Material-aware deformation profile matching the active outfit. */
  skinProfile?: SkinProfile;
  /** Forefoot push-off bend [0..1] for front and rear boots. */
  footFlex?: { front: number; rear: number };
  /** Live micro-expression (blink, focus squint, hurt wince, reload gaze, victory grin). */
  expression?: FacialExpression;
  /** Volume-preserving root squash/stretch & 2.5D turn foreshortening around planted feet. */
  rootScale?: Vec2;
  /** Fighting-game hit-vibrate offset in logical pixels. */
  hitShakeX?: number;
}

export interface HumanoidMotionInput {
  outfit?: CharacterStyle;
  time: number;
  cycle: number;
  run: number;
  airborne: boolean;
  falling: boolean;
  doubleJump: boolean;
  landing: number;
  hurt: number;
  reload: number;
  recoil: number;
  weaponId: WeaponId;
  weapon?: WeaponMount;
  airWeight?: number;
  fallWeight?: number;
  tuckWeight?: number;
  takeoff?: number;
  turn?: number;
  knockback?: number;
  skidBrace?: number;
  victory?: number;
  dynamics?: SecondaryDynamicsSnapshot;
  events?: LocomotionEvents;
  /** Optional externally stepped cloth simulation (used by HumanoidMotion & studio preview). */
  cloth?: ClothSimulation;
  clothStep?: { dt: number; facing: -1 | 1; moveVelocity: number; verticalVelocity: number; impulseX?: number };
}

/** Layered poses are evaluated continuously; firing and reloading do not replace the legs. */
export function sampleHumanoid(input: HumanoidMotionInput): HumanoidPose {
  const { time, cycle, run, airborne, falling, doubleJump, landing, hurt, reload, recoil, weaponId } = input;
  const outfit = input.outfit ?? 'cowboy';
  const airWeight = input.airWeight ?? Number(airborne);
  const fallWeight = input.fallWeight ?? Number(falling);
  const tuckWeight = input.tuckWeight ?? Number(doubleJump);
  const takeoff = input.takeoff ?? 0;
  const turn = input.turn ?? 0;
  const knockback = input.knockback ?? 0;
  const skidBrace = input.skidBrace ?? 0;
  const victory = input.victory ?? 0;
  const motion = {
    outfit, time, cycle, run, airWeight, fallWeight, tuckWeight, takeoff, landing, turn,
    knockback, skidBrace, victory, hurt, recoil, reload, dynamics: input.dynamics,
  };
  const {
    waist, pelvisLean, chestLean, breath, shoulderTwist, sway, scarfSway, hatBob, headTilt,
    front: frontFoot, rear: rearFoot,
  } = sampleLocomotion(motion);

  const spineMid = offset({ x: 0, y: SPINE_SKIN.hingeY }, waist, pelvisLean);
  const spineChest = offset({ x: 0, y: -11.5 }, spineMid, chestLean);
  const spine: SpineChain = {
    pelvis: waist,
    mid: spineMid,
    chest: spineChest,
    pelvisAngle: pelvisLean,
    chestAngle: chestLean,
    breath,
  };
  const pelvisPoint = (point: Vec2): Vec2 => offset(point, waist, pelvisLean);
  const chestPoint = (point: Vec2): Vec2 => offset(point, spineMid, chestLean);

  const parts: RigPartPose[] = [];
  const limbs = {} as LimbChains;
  const add = (part: HumanoidPart, point: Vec2, rotation: number, depth: number, scaleY = 1): void => {
    parts.push({ part, ...point, rotation, depth, scaleY });
  };
  const segment = (part: HumanoidPart, a: Vec2, b: Vec2, length: number, depth: number): void => {
    add(part, a, Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2, depth, Math.hypot(b.x - a.x, b.y - a.y) / length);
  };

  const coatBackAnchor = pelvisPoint({ x: -1.8, y: -0.6 });
  const coatFrontAnchor = pelvisPoint({ x: 5.8, y: 0.2 });
  const scarfAnchor = chestPoint({ x: -4.4, y: -10.2 });
  const coatBackAngle = pelvisLean + sway;
  const coatFrontAngle = pelvisLean - sway * 0.50;
  const scarfAngle = chestLean + scarfSway;

  add('coatBack', coatBackAnchor, coatBackAngle, 1.80);
  for (const side of [-1, 1] as const) {
    const back = side < 0;
    const foot = back ? rearFoot : frontFoot;
    const hip = pelvisPoint({ x: side * 2.5, y: 0 });
    // Soft-IK cushions knee lock near hyperextension while keeping exact bone lengths and forward bend.
    const limb = solveSoftLimb(hip, foot.ankle, HUMANOID_BONES.thigh, HUMANOID_BONES.shin, -1, 0.55);
    limbs[back ? 'legBack' : 'leg'] = { root: hip, joint: limb.joint, end: limb.end, upper: HUMANOID_BONES.thigh, lower: HUMANOID_BONES.shin };
    const z = back ? 1.90 : 2.02;
    segment(back ? 'thighBack' : 'thigh', hip, limb.joint, HUMANOID_BONES.thigh, z);
    segment(back ? 'shinBack' : 'shin', limb.joint, limb.end, HUMANOID_BONES.shin, z + 0.01);
    add(back ? 'bootBack' : 'boot', limb.end, foot.roll, z + 0.02);
  }
  add('torso', waist, chestLean, 2.12);
  add('coatFront', coatFrontAnchor, coatFrontAngle, 2.16);
  add('scarfTail', scarfAnchor, scarfAngle, 2.10);

  const head = chestPoint({ x: 0.4, y: -15.6 - breath * 0.22 });
  add('head', head, headTilt, 2.30);
  add('hat', offset({ x: 0, y: -11.6 }, head, headTilt), headTilt + hatBob, 2.31);

  // True 3/4 perspective shoulders:
  // - foreShoulder (trigger arm, foreground depth 2.45/3.31) sits on near-side chest (-x)
  // - backShoulder (support / balance arm, background depth 1.96) sits on far-side chest (+x)
  const shoulderY = -9.4 - breath * 0.18;
  const foreShoulder = chestPoint({ x: -3.8 - shoulderTwist * 0.45, y: shoulderY });
  const backShoulder = chestPoint({ x: 4.4 + shoulderTwist * 0.55, y: shoulderY });
  const { weapon, trigger: front, support: back, triggerWrist, supportWrist, supportEngaged } = solveHumanoidWeapon({
    ...motion, weaponId, reload, base: input.weapon, waist,
    body: pelvisPoint,
    chest: chestPoint,
    triggerShoulder: foreShoulder,
    supportShoulder: backShoulder,
    upper: HUMANOID_BONES.upperArm, lower: HUMANOID_BONES.forearm,
  });
  limbs.arm = { root: foreShoulder, joint: front.joint, end: front.end, upper: HUMANOID_BONES.upperArm, lower: HUMANOID_BONES.forearm };
  limbs.armBack = { root: backShoulder, joint: back.joint, end: back.end, upper: HUMANOID_BONES.upperArm, lower: HUMANOID_BONES.forearm };
  const supportInFront = supportEngaged || reload > 0;
  segment('upperBack', backShoulder, back.joint, HUMANOID_BONES.upperArm, 1.96);
  segment('foreBack', back.joint, back.end, HUMANOID_BONES.forearm, supportInFront ? 2.75 : 1.97);
  add('handBack', back.end, supportWrist, supportInFront ? 3.20 : 1.99);
  segment('upper', foreShoulder, front.joint, HUMANOID_BONES.upperArm, 2.45);
  segment('fore', front.joint, front.end, HUMANOID_BONES.forearm, 3.31);
  add('hand', front.end, triggerWrist, 3.40);
  add('previewGun', weapon, weapon.rotation, 3);

  // Soft-body Verlet cloth ribbons (simulated when cloth engine is active; analytic fallback for static shots)
  const anchors: Record<RibbonPart, { point: Vec2; angle: number }> = {
    coatBack: { point: coatBackAnchor, angle: coatBackAngle },
    coatFront: { point: coatFrontAnchor, angle: coatFrontAngle },
    scarfTail: { point: scarfAnchor, angle: scarfAngle },
  };
  let ribbons: RibbonChains;
  if (input.cloth && input.clothStep) {
    ribbons = input.cloth.advance({
      outfit,
      dt: input.clothStep.dt,
      time,
      run,
      facing: input.clothStep.facing,
      moveVelocity: input.clothStep.moveVelocity,
      verticalVelocity: input.clothStep.verticalVelocity,
      impulseX: input.clothStep.impulseX,
      turn,
      hurt,
      recoil,
      anchors,
    });
  } else {
    ribbons = {};
    for (const part of ['coatBack', 'coatFront', 'scarfTail'] as const) {
      const spec = ribbonSkinSpec(outfit, part);
      if (!spec) continue;
      const a = anchors[part];
      ribbons[part] = staticRibbonChain(spec, a.point, a.angle, part === 'scarfTail' ? scarfSway : sway, time, run);
    }
  }

  return {
    parts: parts.sort((a, b) => a.depth - b.depth),
    weapon,
    triggerHand: front.end,
    supportHand: back.end,
    limbs,
    spine,
    ribbons,
    skinProfile: SKIN_PROFILES[outfit],
    footFlex: { front: frontFoot.toeFlex, rear: rearFoot.toeFlex },
    expression: sampleFacialExpression({ time, recoil, hurt, reload, run, victory }),
    rootScale: input.dynamics ? { x: input.dynamics.scaleX, y: input.dynamics.scaleY } : { x: 1, y: 1 },
    hitShakeX: input.dynamics?.hitShakeX ?? 0,
  };
}

export function previewHumanoidPose(pose: CharacterPose = {}, look?: CharacterAppearance): HumanoidPose {
  return sampleHumanoid({
    outfit: look?.outfit,
    time: (pose.breath ?? 0) * 0.5, cycle: pose.cycle ?? 0,
    run: pose.cycle === undefined ? 0 : 1, airborne: Boolean(pose.airborne), falling: Boolean(pose.falling),
    doubleJump: Boolean(pose.doubleJump), landing: pose.landing ? 1 : 0,
    hurt: pose.hurt ? 1 : 0, reload: pose.reload ?? 0, recoil: pose.recoil ?? 0, weaponId: 'pistol',
  });
}

export class HumanoidMotion {
  private readonly locomotion = new LocomotionBlend();
  private readonly cloth = new ClothSimulation();
  /** One-frame biomechanical events emitted during the most recent non-zero step. */
  lastEvents: LocomotionEvents = {};

  sample(actor: Readonly<ActorState>, delta: number, hurtAge: number, landingAge: number, victory = 0): HumanoidPose {
    const airborne = actor.groundedOn === null;
    const verticalVelocity = actor.verticalVelocity + actor.impulse.y;
    const outfit = actor.config.appearance?.outfit ?? 'cowboy';
    const duration = actor.weapon.definition.reloadTime ?? 1;
    const pose = weaponPose(actor);
    const sinceShot = actor.weapon.definition.interval - actor.fireCooldown;
    const hurt = hurtAge >= 0 ? Math.max(0, 1 - hurtAge / 0.16) : 0;
    const recoil = actor.fireCooldown > 0 && sinceShot >= 0 ? clamp01(1 - sinceShot / 0.11) : 0;
    const weights = this.locomotion.advance({
      delta, grounded: !airborne, verticalVelocity, moveVelocity: actor.moveVelocity,
      impulseX: actor.impulse.x, impulseY: actor.impulse.y,
      jumpsRemaining: actor.jumpsRemaining, facing: actor.facing, outfit, recoil, hurt,
      dropping: actor.dropPlatform !== null, landingAge,
    });
    this.lastEvents = delta > 0 ? (weights.events ?? {}) : {};
    return sampleHumanoid({
      outfit,
      ...weights, airborne, falling: verticalVelocity > 0, doubleJump: actor.jumpsRemaining === 0,
      hurt,
      victory,
      reload: actor.reloadRemaining > 0 ? clamp01(1 - actor.reloadRemaining / duration) : 0,
      recoil,
      weaponId: actor.weapon.definition.id,
      weapon: { x: CHARACTER_GRIP.x + pose.x, y: CHARACTER_GRIP.y + pose.y, rotation: pose.rotation * actor.facing, alpha: pose.alpha },
      cloth: this.cloth,
      clothStep: {
        dt: Math.max(0, Math.min(delta, 0.1)),
        facing: actor.facing,
        moveVelocity: actor.moveVelocity,
        verticalVelocity,
        impulseX: actor.impulse.x,
      },
    });
  }
}

export function worldWeaponMount(pose: HumanoidPose, feet: Vec2, facing: -1 | 1, scale = 1): WeaponMount {
  const sx = pose.rootScale?.x ?? 1;
  const sy = pose.rootScale?.y ?? 1;
  const shakeX = (pose.hitShakeX ?? 0) * scale;
  return {
    x: feet.x + shakeX + facing * pose.weapon.x * scale * sx,
    y: feet.y + pose.weapon.y * scale * sy,
    rotation: pose.weapon.rotation * facing,
    alpha: pose.weapon.alpha,
  };
}

/** Cosmetic flash follows the rendered stock/arms; projectile collision stays in the core. */
export function mountedWeaponMuzzle(mount: WeaponMount, id: WeaponId, facing: -1 | 1): Vec2 {
  const muzzle = weaponArtMuzzleOffset(id);
  return offset({ x: muzzle.x * facing, y: muzzle.y }, mount, mount.rotation);
}
