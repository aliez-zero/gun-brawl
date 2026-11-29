import type { CharacterStyle, Vec2 } from '../../game/core/types';
import { clamp01 } from './RigMath';
import { HumanSecondaryDynamics, type SecondaryDynamicsSnapshot } from './SpringDynamics';
import { BOOT_SOLE_Y, HUMAN_HIP_HEIGHT } from './HumanAnatomy';

export interface LocomotionWeights {
  time: number;
  cycle: number;
  run: number;
  airWeight: number;
  fallWeight: number;
  tuckWeight: number;
  takeoff: number;
  landing: number;
  turn: number;
  dynamics?: SecondaryDynamicsSnapshot;
}

interface LocomotionInput {
  delta: number;
  grounded: boolean;
  moveVelocity: number;
  verticalVelocity: number;
  jumpsRemaining: number;
  facing: -1 | 1;
  outfit?: CharacterStyle;
  recoil?: number;
  hurt?: number;
  dropping?: boolean;
  landingAge?: number;
}

interface FootCycle {
  ankle: Vec2;
  roll: number;
  toeFlex: number;
}

const outfitMotion: Record<CharacterStyle, { mass: number; cloth: number; strideScale: number }> = {
  cowboy: { mass: 1.0, cloth: 1.05, strideScale: 1.0 },
  ronin: { mass: 1.04, cloth: 1.24, strideScale: 1.04 },
  operative: { mass: 0.96, cloth: 0.36, strideScale: 1.0 },
  astronaut: { mass: 0.78, cloth: 0.32, strideScale: 0.94 },
  knight: { mass: 0.86, cloth: 1.40, strideScale: 0.96 },
};

function ease(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

function mix(from: number, to: number, weight: number): number {
  return from + (to - from) * weight;
}

function pulse(age: number, attack: number, duration: number): number {
  return ease(age / attack) * (1 - ease((age - attack) / (duration - attack)));
}

function approach(value: number, target: number, rate: number, dt: number): number {
  return mix(value, target, 1 - Math.exp(-rate * dt));
}

function stride(run: number): number {
  return 13.0 * Math.sqrt(run);
}

function contactFraction(run: number): number {
  return mix(0.58, 0.34, ease(run));
}

/** A single motion clock driven by the displayed movement, including prediction. */
export class LocomotionBlend {
  private readonly secondary = new HumanSecondaryDynamics();
  private time = 0;
  private cycle = 0;
  private run = 0;
  private airWeight = 0;
  private fallWeight = 0;
  private previous?: Pick<LocomotionInput, 'grounded' | 'verticalVelocity' | 'jumpsRemaining' | 'facing'>;
  private takeoffAge = Infinity;
  private tuckAge = Infinity;
  private landingAge = Infinity;
  private landingForce = 0.65;
  private turnAge = Infinity;

  advance(input: LocomotionInput): LocomotionWeights {
    const { grounded, moveVelocity, verticalVelocity, jumpsRemaining, facing } = input;
    const dt = Math.max(0, Math.min(input.delta, 0.1));
    const speed = Math.abs(moveVelocity);
    const movement = clamp01((speed - 4) / 296);
    const fall = grounded ? 0 : input.dropping ? 1 : ease((verticalVelocity + 190) / 480);
    const previous = this.previous;
    if (!previous) {
      this.airWeight = Number(!grounded);
      this.fallWeight = fall;
      this.previous = { grounded, verticalVelocity, jumpsRemaining, facing };
    }
    if (dt > 0) {
      if (previous) {
        if (!grounded && verticalVelocity < -100 && jumpsRemaining < previous.jumpsRemaining) {
          this.takeoffAge = 0;
          if (jumpsRemaining === 0) this.tuckAge = 0;
        }
        if (grounded && !previous.grounded) {
          this.landingAge = 0;
          this.landingForce = mix(0.48, 1, ease((previous.verticalVelocity - 60) / 660));
          this.tuckAge = Infinity;
        }
        if (grounded && previous.facing !== facing) this.turnAge = 0;
      }
      this.previous = { grounded, verticalVelocity, jumpsRemaining, facing };
      this.time += dt;
      this.takeoffAge += dt;
      this.tuckAge += dt;
      this.landingAge += dt;
      this.turnAge += dt;
      this.airWeight = approach(this.airWeight, Number(!grounded), grounded ? 24 : 19, dt);
      this.fallWeight = approach(this.fallWeight, fall, 19, dt);
      this.run = approach(this.run, grounded ? movement : movement * 0.28, 16, dt);

      if (grounded && movement > 0) {
        // Match stance foot backward velocity to player speed for zero-slip contact.
        const pace = Math.min(4.2, speed * contactFraction(this.run) / (2 * Math.max(3, stride(this.run))));
        this.cycle = (this.cycle + Math.sign(moveVelocity * facing) * pace * dt + 1) % 1;
      }
    }

    const onGround = this.previous?.grounded ?? grounded;
    const externalLanding = input.landingAge !== undefined && input.landingAge >= 0 ? input.landingAge : Infinity;
    const landingAge = Math.min(this.landingAge, externalLanding);
    const takeoff = onGround ? 0 : pulse(this.takeoffAge, 0.034, 0.15);
    const landing = onGround ? pulse(landingAge, 0.045, 0.26) * this.landingForce : 0;
    const turn = onGround ? pulse(this.turnAge, 0.04, 0.19) : 0;
    const outfit = input.outfit ?? 'cowboy';
    const phase = this.cycle * Math.PI * 2;
    const ground = 1 - this.airWeight;
    const targetCoat = Math.sin(phase * 2 - 0.85) * this.run * ground * 0.08
      + this.airWeight * mix(0.12, -0.11, this.fallWeight) + takeoff * 0.13 - landing * 0.13;
    const targetScarf = targetCoat * 1.18 + Math.sin(this.time * 4.6 - 0.7) * (0.02 + this.run * 0.03);
    const dynamics = this.secondary.advance({
      dt,
      outfit,
      facing,
      grounded: onGround,
      moveVelocity,
      verticalVelocity,
      targetCoat,
      targetScarf,
      recoil: input.recoil ?? 0,
      hurt: input.hurt ?? 0,
      landing,
      takeoff,
      turn,
    });
    return {
      time: this.time, cycle: this.cycle, run: this.run, airWeight: this.airWeight, fallWeight: this.fallWeight,
      tuckWeight: onGround ? 0 : pulse(this.tuckAge, 0.058, 0.23),
      takeoff,
      landing,
      turn,
      dynamics,
    };
  }
}

/**
 * Heroic biomechanical locomotion solver (facing-right, feet at y = 0):
 * - Upright poised combat stance with athletic 12° knee readiness bend
 * - Expressive sprint drive with full rear extension, high front knee & zero-slip stance
 * - Dynamic airborne stretch, crisp double-jump tuck, elastic landing compression
 */
export function sampleLocomotion(input: LocomotionWeights & { outfit: CharacterStyle; hurt: number; recoil: number; reload?: number }): {
  waist: Vec2;
  lean: number;
  pelvisLean: number;
  chestLean: number;
  breath: number;
  shoulderTwist: number;
  sway: number;
  scarfSway: number;
  hatBob: number;
  headTilt: number;
  front: FootCycle;
  rear: FootCycle;
} {
  const { time, cycle, run, airWeight, fallWeight, tuckWeight, takeoff, landing, turn, hurt, recoil, dynamics } = input;
  const reload = input.reload ?? 0;
  const { mass, cloth } = outfitMotion[input.outfit];
  const phase = cycle * Math.PI * 2;
  const ground = 1 - airWeight;
  const step = Math.cos(phase * 2);
  const breath = Math.sin(time * 2.55) * (0.60 + 0.40 * (1 - run));
  const accelLean = dynamics?.accelLean ?? 0;
  const recoilSpring = dynamics?.chestRecoil ?? (recoil * 0.075 + hurt * 0.14);
  const headLag = dynamics?.headLag ?? 0;

  const pelvisStride = (0.052 + Math.sin(phase * 2 + 0.25) * 0.032) * run * mass;
  const pelvisLean = pelvisStride
    + airWeight * mix(-0.05, 0.07, fallWeight)
    + tuckWeight * airWeight * 0.16
    + takeoff * 0.05
    + landing * 0.14
    + accelLean * 0.55
    - turn * 0.10
    - hurt * 0.08;

  const thoracicDrive = (0.095 + Math.sin(phase * 2 - 0.35) * 0.025) * run * mass;
  const chestLean = thoracicDrive
    + airWeight * mix(0.045, 0.14, fallWeight)
    + tuckWeight * airWeight * 0.22
    + takeoff * 0.08
    + landing * 0.22
    + accelLean * 1.10
    - turn * 0.15
    - recoilSpring * 0.90
    - hurt * 0.09
    + breath * 0.015;

  const lean = chestLean;
  const waist = {
    x: run * 1.1 + step * run * 0.6 * ground + takeoff * 0.8 - turn * 2.0 - hurt * 2.4 + accelLean * 4.5,
    y: mix(-HUMAN_HIP_HEIGHT, -32.4, run * ground) - step * run * 1.05 * ground
      + breath * 0.28 * (1 - run)
      - takeoff * 1.8
      + tuckWeight * airWeight * 1.4
      + landing * 4.4
      + turn * 1.1,
  };

  const shoulderTwist = Math.sin(phase) * run * ground * 1.4 - turn * 1.1;

  const analyticalCoat = cloth * (Math.sin(phase * 2 - 0.9) * run * ground * 0.085
    + airWeight * mix(0.12, -0.11, fallWeight) + takeoff * 0.13 - landing * 0.13 - turn * 0.10);
  const sway = dynamics ? dynamics.coatSwing : analyticalCoat;
  const scarfSway = dynamics
    ? dynamics.scarfWhip
    : sway * 1.24 + Math.sin(time * 4.8 - 0.8) * (0.02 + run * 0.03);
  const hatBob = dynamics ? dynamics.hatBob : -sway * 0.12 + landing * 0.045;

  const reloadGlance = reload > 0.12 && reload < 0.78
    ? Math.sin(clamp01((reload - 0.12) / 0.66) * Math.PI) * 0.09
    : 0;
  const headTilt = -chestLean * 0.62 - airWeight * mix(0.06, 0.02, fallWeight)
    + Math.sin(time * 2.55 - 0.65) * 0.016 - turn * 0.05 + headLag * 0.45 + reloadGlance;

  const duty = contactFraction(run);
  const reach = stride(run);

  function foot(rear: boolean): FootCycle {
    const stepped = cycle + (rear ? 0.5 : 0);
    const p = stepped - Math.floor(stepped);
    const swing = clamp01((p - duty) / (1 - duty));
    const swingArc = Math.sin(swing * Math.PI);
    const lift = (swingArc ** 1.7) * (0.88 + 0.24 * Math.sin(swing * Math.PI * 0.85)) * 9.0 * run * mass;
    // Hermite swing matches stance tangent smoothly at heel-strike and toe-off.
    const tangent = -2 * (1 - duty) / duty;
    const travel = p < duty ? 1 - 2 * p / duty
      : -1 + 2 * ease(swing) + tangent * swing * (1 - swing) * (1 - 2 * swing);

    let rollGround = 0;
    let toeFlex = 0;
    if (p < duty) {
      const u = p / duty;
      if (u < 0.16) {
        rollGround = mix(-0.15 * run, 0, ease(u / 0.16));
      } else if (u > 0.68) {
        const push = ease((u - 0.68) / 0.32);
        rollGround = push * 0.22 * run;
        toeFlex = push * run;
      }
    } else {
      const pushRelease = 1 - ease(swing / 0.22);
      const prepStrike = ease((swing - 0.62) / 0.38);
      const dorsiflex = Math.sin(swing * Math.PI) * -0.24 * run;
      rollGround = pushRelease * 0.22 * run + dorsiflex - prepStrike * 0.15 * run;
      toeFlex = pushRelease * run * 0.45;
    }

    // Native 1:1 boot sole spans x in [-4, +7] at y = +BOOT_SOLE_Y (5). Keep sole exactly tangent to y = 0.
    const standY = -Math.cos(rollGround) * BOOT_SOLE_Y - (rollGround < 0 ? -4 : 7) * Math.sin(rollGround) - lift;
    const standX = (rear ? -1 : 1) * mix(4.6, 2.8, run) + travel * reach;
    const airX = mix(mix(rear ? -10.5 : 7.8, rear ? -5.5 : 8.4, fallWeight), rear ? -7.8 : 4.4, tuckWeight);
    const airY = mix(mix(rear ? -11.6 : -9.0, rear ? -6.0 : -4.8, fallWeight), rear ? -22.4 : -19.2, tuckWeight)
      + takeoff * (rear ? 4.8 : 2.4);
    const ankle = { x: mix(standX, airX, airWeight), y: mix(standY, airY, airWeight) };
    const airRoll = mix(rear ? 0.24 : -0.18, 0.04, fallWeight) + takeoff * 0.16 - tuckWeight * 0.26;
    return {
      ankle,
      roll: mix(rollGround, airRoll, airWeight),
      toeFlex: toeFlex * ground,
    };
  }

  return {
    waist,
    lean,
    pelvisLean,
    chestLean,
    breath,
    shoulderTwist,
    sway,
    scarfSway,
    hatBob,
    headTilt,
    front: foot(false),
    rear: foot(true),
  };
}
