import { describe, expect, it } from 'vitest';
import { APPEARANCE_PRESETS, presetAppearance } from '../src/content/appearances';
import { createMatchConfig } from '../src/content/matches';
import type { ActorState, CharacterStyle } from '../src/game/core/types';
import { HumanoidMotion, sampleHumanoid, type HumanoidPart, type HumanoidPose } from '../src/presentation/characters/HumanoidRig';
import { SKIN_PROFILES, SKIN_ROWS, SPINE_SKIN, skinRibbonStrip, skinSpineStrip, skinSpineVertex, skinVertex } from '../src/presentation/characters/LimbSkin';
import { ClothSimulation, ribbonSkinSpec } from '../src/presentation/characters/ClothDynamics';
import { CharacterVfx, projectGroundShadow } from '../src/presentation/characters/CharacterVfx';
import { solveSoftLimb } from '../src/presentation/characters/RigMath';
import { HumanSecondaryDynamics, Spring1D, resolveHeadExpressionVariant, sampleFacialExpression } from '../src/presentation/characters/SpringDynamics';
import { BattleSimulation } from './reference/core/BattleSimulation';

const frameTime = 1 / 120;
const boots = ['boot', 'bootBack'] as const;

function actorFor(outfit: CharacterStyle): ActorState {
  const actor = new BattleSimulation(createMatchConfig('training', 9)).state.actors[0]!;
  actor.config = { ...actor.config, appearance: presetAppearance(outfit) };
  actor.groundedOn = 'floor';
  actor.jumpsRemaining = 2;
  return actor;
}

function part(pose: HumanoidPose, name: HumanoidPart) {
  return pose.parts.find((entry) => entry.part === name)!;
}

function soleY(boot: ReturnType<typeof part>): number {
  const soleEnd = boot.rotation < 0 ? -4 : 7;
  return boot.y + 5 * Math.cos(boot.rotation) + soleEnd * Math.sin(boot.rotation);
}

describe('human locomotion', () => {
  it.each([40, 120, 230, 300])('plants both feet while moving at %i px/s', (speed) => {
    for (const facing of [-1, 1] as const) {
      const actor = actorFor('cowboy');
      actor.facing = facing;
      actor.moveVelocity = speed * facing;
      const motion = new HumanoidMotion();
      const poses = Array.from({ length: 480 }, () => motion.sample(actor, frameTime, Infinity, Infinity));
      for (const name of boots) {
        const steps = poses.slice(120).map((pose) => part(pose, name));
        const slip = steps.flatMap((boot, index) => {
          const previous = steps[index - 1];
          if (!previous || Math.abs(soleY(boot)) > 0.05 || Math.abs(soleY(previous)) > 0.05) return [];
          const footDelta = (boot.x - previous.x) * facing;
          return Math.abs(footDelta / frameTime + actor.moveVelocity);
        }).sort((a, b) => a - b);
        expect(slip.length, name).toBeGreaterThan(50);
        expect(slip[Math.floor(slip.length / 2)], name).toBeLessThan(1);
        expect(slip.at(-1), name).toBeLessThan(35);
        expect(Math.min(...steps.map(soleY)), name).toBeLessThan(-0.5);
      }
    }
  });

  it.each(APPEARANCE_PRESETS)('blends the $id rise, second jump, fall and touchdown continuously', ({ id }) => {
    const actor = actorFor(id);
    const motion = new HumanoidMotion();
    let previous = motion.sample(actor, frameTime, Infinity, Infinity);
    const step = (state: Partial<ActorState>, count: number, startVelocity = 0) => {
      const samples: HumanoidPose[] = [];
      for (let index = 0; index < count; index++) {
        Object.assign(actor, state, { verticalVelocity: state.groundedOn === null ? startVelocity + index * 15 : 0 });
        const pose = motion.sample(actor, frameTime, Infinity, Infinity);
        for (const name of boots) {
          const from = part(previous, name), to = part(pose, name);
          expect(Math.hypot(to.x - from.x, to.y - from.y), name).toBeLessThan(6);
        }
        previous = pose;
        samples.push(pose);
      }
      return samples;
    };

    step({ groundedOn: 'floor', moveVelocity: 300 }, 120);
    const rise = step({ groundedOn: null, jumpsRemaining: 1 }, 52, -720);
    const second = step({ groundedOn: null, jumpsRemaining: 0 }, 20, -620);
    const rearAnkleY = (pose: HumanoidPose) => part(pose, 'bootBack').y;
    const tuck = Math.min(...second.map(rearAnkleY));
    expect(tuck).toBeLessThan(Math.min(...rise.map(rearAnkleY)) - 2);

    const airborneState = structuredClone(actor);
    expect(motion.sample(actor, 0, Infinity, Infinity)).toEqual(previous);
    expect(actor).toEqual(airborneState);

    const fall = step({ groundedOn: null }, 59, -320);
    expect(rearAnkleY(fall.at(-1)!)).toBeGreaterThan(tuck + 8);

    const landing = step({ groundedOn: 'floor', jumpsRemaining: 2, moveVelocity: 0 }, 85);
    const deepestKneeBend = Math.max(...landing.slice(0, 12).map((pose) => part(pose, 'torso').y));
    expect(deepestKneeBend).toBeGreaterThan(part(landing.at(-1)!, 'torso').y + 2);
    for (const name of boots) expect(Math.abs(soleY(part(landing.at(-1)!, name)))).toBeLessThan(0.05);
  });

  it('emits universal skinned limbs, 2-segment spine, foot flex and expressions for all 5 outfits', () => {
    for (const { id } of APPEARANCE_PRESETS) {
      const pose = sampleHumanoid({
        outfit: id, time: 1.2, cycle: 0.35, run: 1, airborne: false, falling: false,
        doubleJump: false, landing: 0, hurt: 0, reload: 0, recoil: 0.4, weaponId: 'm416',
      });
      expect(pose.limbs, id).toBeDefined();
      expect(pose.spine, id).toBeDefined();
      expect(pose.skinProfile, id).toEqual(SKIN_PROFILES[id]);
      expect(pose.footFlex, id).toBeDefined();
      expect(pose.expression, id).toBeDefined();
      const spineBuffer = skinSpineStrip(pose.spine!, undefined, pose.skinProfile);
      expect(spineBuffer.length).toBe(SKIN_ROWS * 4);
      expect([...spineBuffer].every(Number.isFinite)).toBe(true);
    }
  });

  it('preserves joint cross-sectional volume at sharp bends across every material profile', () => {
    const bentChain = {
      root: { x: 0, y: 0 },
      joint: { x: 0, y: 15.5 },
      end: { x: -14.5, y: 15.5 },
      upper: 15.5,
      lower: 14.5,
    };
    for (const [style, profile] of Object.entries(SKIN_PROFILES)) {
      const left = skinVertex(bentChain, -3.5, 15.5, profile);
      const right = skinVertex(bentChain, 3.5, 15.5, profile);
      const width = Math.hypot(right.x - left.x, right.y - left.y);
      // Naive LBS collapses 90-degree bends by ~30% (width ~4.95); spherical PSD preserves volume.
      expect(width, style).toBeGreaterThan(6.8);
    }
  });

  it('deforms the 2-segment spine smoothly across the lumbar hinge with breathing ribcage expansion', () => {
    const rigidSpine = {
      pelvis: { x: 2, y: -32 },
      mid: { x: 2 + Math.sin(-0.18) * SPINE_SKIN.hingeY, y: -32 + Math.cos(-0.18) * SPINE_SKIN.hingeY },
      chest: { x: 2 + Math.sin(-0.18) * (SPINE_SKIN.hingeY - 11.5), y: -32 + Math.cos(-0.18) * (SPINE_SKIN.hingeY - 11.5) },
      pelvisAngle: 0.18,
      chestAngle: 0.18,
      breath: 0,
    };
    const below = skinSpineVertex(rigidSpine, 8, SPINE_SKIN.hingeY + 0.0001);
    const above = skinSpineVertex(rigidSpine, 8, SPINE_SKIN.hingeY - 0.0001);
    expect(Math.hypot(above.x - below.x, above.y - below.y)).toBeLessThan(0.002);

    const curvedSpine = { ...rigidSpine, chestAngle: 0.34, breath: 1 };
    const inhaleL = skinSpineVertex(curvedSpine, -9, -17);
    const inhaleR = skinSpineVertex(curvedSpine, 9, -17);
    const exhaleL = skinSpineVertex({ ...curvedSpine, breath: -1 }, -9, -17);
    const exhaleR = skinSpineVertex({ ...curvedSpine, breath: -1 }, 9, -17);
    expect(Math.hypot(inhaleR.x - inhaleL.x, inhaleR.y - inhaleL.y))
      .toBeGreaterThan(Math.hypot(exhaleR.x - exhaleL.x, exhaleR.y - exhaleL.y));
  });

  it('integrates closed-form springs and secondary dynamics stably with exact zero-dt freeze', () => {
    const spring = new Spring1D(0);
    expect(spring.step(1, 14, 1, 0)).toBe(0);
    for (let i = 0; i < 120; i++) spring.step(1, 14, 1, 1 / 60);
    expect(spring.value).toBeCloseTo(1, 3);

    const dynamics = new HumanSecondaryDynamics();
    const initial = dynamics.advance({
      dt: 0, outfit: 'cowboy', facing: 1, grounded: true, moveVelocity: 0, verticalVelocity: 0,
      targetCoat: 0.1, targetScarf: 0.15, recoil: 0, hurt: 0, landing: 0, takeoff: 0, turn: 0,
    });
    expect(dynamics.advance({
      dt: 0, outfit: 'cowboy', facing: 1, grounded: true, moveVelocity: 300, verticalVelocity: 0,
      targetCoat: 0.9, targetScarf: 0.9, recoil: 1, hurt: 1, landing: 1, takeoff: 0, turn: 1,
    })).toEqual(initial);

    const kicked = dynamics.advance({
      dt: 1 / 60, outfit: 'cowboy', facing: 1, grounded: true, moveVelocity: 260, verticalVelocity: 0,
      targetCoat: 0.25, targetScarf: 0.3, recoil: 1, hurt: 0, landing: 0, takeoff: 0, turn: 0,
    });
    expect(kicked.chestRecoil).toBeGreaterThan(initial.chestRecoil);
    expect(kicked.accelLean).toBeGreaterThan(0);
  });

  it('generates natural involuntary blinks, focus squint, hit wince and downward reload gaze', () => {
    const open = sampleFacialExpression({ time: 1.0, recoil: 0, hurt: 0, reload: 0, run: 0 });
    const blinking = sampleFacialExpression({ time: 3.965, recoil: 0, hurt: 0, reload: 0, run: 0 });
    const shooting = sampleFacialExpression({ time: 1.0, recoil: 0.9, hurt: 0, reload: 0, run: 0.5 });
    const hurt = sampleFacialExpression({ time: 1.0, recoil: 0, hurt: 0.85, reload: 0, run: 0 });
    const reloading = sampleFacialExpression({ time: 1.0, recoil: 0, hurt: 0, reload: 0.45, run: 0 });
    expect(open.blink).toBe(0);
    expect(blinking.blink).toBeGreaterThan(0.9);
    expect(shooting.focus).toBeGreaterThan(0.7);
    expect(hurt.hurt).toBeCloseTo(0.85, 5);
    expect(hurt.blink).toBeGreaterThan(0.7);
    expect(reloading.gazeY).toBeGreaterThan(0.5);
    expect(resolveHeadExpressionVariant(open)).toBe('neutral');
    expect(resolveHeadExpressionVariant(blinking)).toBe('blink');
    expect(resolveHeadExpressionVariant(shooting)).toBe('combat');
    expect(resolveHeadExpressionVariant(hurt)).toBe('hurt');
  });

  it('simulates Verlet cloth ribbons with wind drag, finite strips and exact zero-dt freeze', () => {
    const cloth = new ClothSimulation();
    const anchors = {
      coatBack: { point: { x: -2, y: -35 }, angle: 0.1 },
      coatFront: { point: { x: 6, y: -35 }, angle: 0.05 },
      scarfTail: { point: { x: -4, y: -54 }, angle: 0.1 },
    };
    const rest = cloth.advance({
      outfit: 'knight', dt: 1 / 60, time: 0.2, run: 0, facing: 1,
      moveVelocity: 0, verticalVelocity: 0, turn: 0, hurt: 0, recoil: 0, anchors,
    });
    expect(rest.coatBack).toBeDefined();
    expect(rest.coatFront).toBeDefined();
    expect(rest.scarfTail).toBeUndefined();

    // Exact freeze when dt === 0
    const frozen = cloth.advance({
      outfit: 'knight', dt: 0, time: 2.0, run: 1, facing: 1,
      moveVelocity: 300, verticalVelocity: -600, turn: 1, hurt: 1, recoil: 1, anchors,
    });
    expect(frozen).toEqual(rest);

    // Running forward creates backward cloth trail and valid finite mesh strips
    let flowing = rest;
    for (let i = 0; i < 30; i++) {
      flowing = cloth.advance({
        outfit: 'knight', dt: 1 / 60, time: 0.2 + i / 60, run: 1, facing: 1,
        moveVelocity: 300, verticalVelocity: 0, turn: 0, hurt: 0, recoil: 0, anchors,
      });
    }
    const restTip = rest.coatBack!.nodes.at(-1)!;
    const flowTip = flowing.coatBack!.nodes.at(-1)!;
    expect(flowTip.x).toBeLessThan(restTip.x - 1);
    const spec = ribbonSkinSpec('knight', 'coatBack')!;
    const verts = skinRibbonStrip(flowing.coatBack!, spec);
    expect(verts.length).toBe(SKIN_ROWS * 4);
    expect([...verts].every(Number.isFinite)).toBe(true);
  });

  it('cushions near-extension knee locks with Soft-IK while keeping exact bone lengths', () => {
    const exact = solveSoftLimb({ x: 0, y: 0 }, { x: 0, y: 30.8 }, 16.5, 15.5, -1, 0.55);
    expect(Math.hypot(exact.end.x, exact.end.y)).toBeCloseTo(30.8, 5);
    const over = solveSoftLimb({ x: 0, y: 0 }, { x: 0, y: 34.0 }, 16.5, 15.5, -1, 0.55);
    expect(Math.hypot(over.joint.x, over.joint.y)).toBeCloseTo(16.5, 5);
    expect(Math.hypot(over.end.x - over.joint.x, over.end.y - over.joint.y)).toBeCloseTo(15.5, 5);
    // Damped reach stays strictly below full lock (32.0) so knees keep organic micro-flex.
    expect(Math.hypot(over.end.x, over.end.y)).toBeLessThan(31.99);
    expect(Math.hypot(over.end.x, over.end.y)).toBeGreaterThan(31.5);
  });

  it('drives volume-preserving squash/stretch, 2.5D turn foreshortening, and knockback posture', () => {
    const actor = actorFor('cowboy');
    const motion = new HumanoidMotion();
    motion.sample(actor, frameTime, Infinity, Infinity);
    // Takeoff stretch (scaleY > 1, scaleX < 1, area ~= 1)
    actor.groundedOn = null;
    actor.verticalVelocity = -720;
    actor.jumpsRemaining = 1;
    let maxScaleY = 1;
    for (let i = 0; i < 8; i++) {
      const p = motion.sample(actor, frameTime, Infinity, Infinity);
      maxScaleY = Math.max(maxScaleY, p.rootScale!.y);
      expect(p.rootScale!.x * p.rootScale!.y).toBeCloseTo(1, 2);
    }
    expect(maxScaleY).toBeGreaterThan(1.04);

    // Hard landing squash (scaleY < 1, scaleX > 1)
    actor.verticalVelocity = 620;
    motion.sample(actor, frameTime, Infinity, Infinity);
    actor.groundedOn = 'floor';
    actor.verticalVelocity = 0;
    actor.jumpsRemaining = 2;
    let minScaleY = 1;
    for (let i = 0; i < 8; i++) {
      const p = motion.sample(actor, frameTime, Infinity, Infinity);
      minScaleY = Math.min(minScaleY, p.rootScale!.y);
    }
    expect(minScaleY).toBeLessThan(0.95);

    // 2.5D turn-around narrows horizontal profile transiently then recovers
    actor.facing = -1;
    const turned = motion.sample(actor, frameTime, Infinity, Infinity);
    expect(turned.rootScale!.x).toBeLessThan(0.92);
    for (let i = 0; i < 40; i++) motion.sample(actor, frameTime, Infinity, Infinity);
    const settled = motion.sample(actor, frameTime, Infinity, Infinity);
    expect(settled.rootScale!.x).toBeCloseTo(1, 1);

    // Horizontal knockback impulse tilts torso & braces stance without altering core state
    actor.facing = 1;
    actor.impulse.x = -720;
    const before = structuredClone(actor);
    let blasted = settled;
    for (let i = 0; i < 16; i++) blasted = motion.sample(actor, frameTime, Infinity, Infinity);
    expect(blasted.spine!.chestAngle).toBeGreaterThan(0.08);
    expect(actor).toEqual(before);
  });

  it('differentiates archetype idle postures and resolves reload / victory expression variants', () => {
    const cowboy = sampleHumanoid({
      outfit: 'cowboy', time: 0, cycle: 0, run: 0, airborne: false, falling: false,
      doubleJump: false, landing: 0, hurt: 0, reload: 0, recoil: 0, weaponId: 'pistol',
    });
    const ronin = sampleHumanoid({
      outfit: 'ronin', time: 0, cycle: 0, run: 0, airborne: false, falling: false,
      doubleJump: false, landing: 0, hurt: 0, reload: 0, recoil: 0, weaponId: 'pistol',
    });
    const knight = sampleHumanoid({
      outfit: 'knight', time: 0, cycle: 0, run: 0, airborne: false, falling: false,
      doubleJump: false, landing: 0, hurt: 0, reload: 0, recoil: 0, weaponId: 'pistol',
    });
    // Ronin takes a lower, wider martial stance; Knight stands prouder than Ronin.
    expect(ronin.spine!.pelvis.y).toBeGreaterThan(cowboy.spine!.pelvis.y + 0.8);
    expect(part(ronin, 'boot').x).toBeGreaterThan(part(cowboy, 'boot').x + 0.8);
    expect(knight.spine!.chestAngle).toBeLessThan(ronin.spine!.chestAngle);
    for (const pose of [cowboy, ronin, knight]) {
      for (const name of boots) expect(Math.abs(soleY(part(pose, name)))).toBeLessThan(0.05);
    }

    expect(resolveHeadExpressionVariant(sampleFacialExpression({ time: 1.0, recoil: 0, hurt: 0, reload: 0.45, run: 0 }))).toBe('reload');
    expect(resolveHeadExpressionVariant(sampleFacialExpression({ time: 1.0, recoil: 0, hurt: 0, reload: 0, run: 0, victory: 1 }))).toBe('victory');
  });

  it('projects ground shadows onto platforms below and steps/freezes CharacterVfx deterministically', () => {
    const platforms = [
      { id: 'upper', x: 100, y: 400, width: 200, height: 18, kind: 'one-way' as const },
      { id: 'floor', x: 0, y: 620, width: 1280, height: 24, kind: 'solid' as const },
    ];
    const onUpper = projectGroundShadow(180, 400, platforms);
    expect(onUpper).not.toBeNull();
    expect(onUpper!.y).toBe(400);
    expect(onUpper!.widthScale).toBeCloseTo(1, 4);

    const airborne = projectGroundShadow(180, 290, platforms);
    expect(airborne).not.toBeNull();
    expect(airborne!.y).toBe(400);
    expect(airborne!.widthScale).toBeLessThan(0.8);
    expect(airborne!.alphaScale).toBeLessThan(0.8);

    expect(projectGroundShadow(180, 900, platforms)).toBeNull();

    const vfx = new CharacterVfx();
    vfx.emitFootstep(200, 620, 1);
    vfx.emitDoubleJump(200, 520);
    vfx.emitShellCasing(210, 580, 1, 'm416');
    vfx.emitMagazine(210, 584, 1, 'm416');
    const spawned = vfx.count;
    expect(spawned).toBeGreaterThanOrEqual(7);
    vfx.step(0, platforms);
    expect(vfx.count).toBe(spawned);
    for (let i = 0; i < 60; i++) vfx.step(1 / 30, platforms);
    expect(vfx.count).toBe(0);
    vfx.emitLanding(200, 620, 1);
    vfx.clear();
    expect(vfx.count).toBe(0);
  });
});
