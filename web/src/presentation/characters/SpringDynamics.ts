import type { CharacterStyle } from '../../game/core/types';
import { clamp01 } from './RigMath';

/**
 * Exact analytical damped harmonic oscillator (critically damped when zeta >= 1,
 * underdamped when 0 < zeta < 1). Unconditionally stable at any frame step and
 * bit-exact frozen when dt === 0.
 */
export class Spring1D {
  value: number;
  velocity = 0;

  constructor(initial = 0) {
    this.value = initial;
  }

  reset(value = 0): void {
    this.value = value;
    this.velocity = 0;
  }

  impulse(deltaVelocity: number): void {
    this.velocity += deltaVelocity;
  }

  step(target: number, omega: number, zeta: number, dt: number): number {
    if (dt <= 0) return this.value;
    const dx = this.value - target;
    if (zeta >= 1) {
      const decay = Math.exp(-omega * dt);
      const next = target + (dx + (this.velocity + omega * dx) * dt) * decay;
      this.velocity = (this.velocity - omega * (this.velocity + omega * dx) * dt) * decay;
      this.value = next;
      return next;
    }
    const damped = omega * Math.sqrt(Math.max(1e-6, 1 - zeta * zeta));
    const decay = Math.exp(-zeta * omega * dt);
    const cos = Math.cos(damped * dt);
    const sin = Math.sin(damped * dt);
    const amplitude = (this.velocity + zeta * omega * dx) / damped;
    this.value = target + decay * (dx * cos + amplitude * sin);
    this.velocity = decay * (
      (amplitude * damped - dx * zeta * omega) * cos
      - (dx * damped + amplitude * zeta * omega) * sin
    );
    return this.value;
  }
}

export interface SecondaryDynamicsSnapshot {
  accelLean: number;
  chestRecoil: number;
  headLag: number;
  coatSwing: number;
  scarfWhip: number;
  hatBob: number;
}

export interface FacialExpression {
  /** 0 = open, 1 = closed blink */
  blink: number;
  /** 0 = relaxed, 1 = focused combat squint (firing / high speed) */
  focus: number;
  /** 0 = normal, 1 = hit wince / grimace */
  hurt: number;
  /** -1 = glance up, 0 = level, 1 = glance down toward belt / magwell */
  gazeY: number;
}

export type HeadExpressionVariant = 'neutral' | 'blink' | 'combat' | 'hurt';

export function resolveHeadExpressionVariant(expr?: FacialExpression): HeadExpressionVariant {
  if (!expr) return 'neutral';
  if (expr.hurt > 0.35) return 'hurt';
  if (expr.blink > 0.55) return 'blink';
  if (expr.focus > 0.48) return 'combat';
  return 'neutral';
}

export const NEUTRAL_EXPRESSION: Readonly<FacialExpression> = {
  blink: 0,
  focus: 0,
  hurt: 0,
  gazeY: 0,
};

interface ClothTuning {
  coatOmega: number;
  coatZeta: number;
  scarfOmega: number;
  scarfZeta: number;
  dragGain: number;
}

const CLOTH_TUNING: Record<CharacterStyle, ClothTuning> = {
  cowboy: { coatOmega: 11.5, coatZeta: 0.54, scarfOmega: 15.5, scarfZeta: 0.42, dragGain: 1.08 },
  ronin: { coatOmega: 10.8, coatZeta: 0.50, scarfOmega: 14.5, scarfZeta: 0.40, dragGain: 1.24 },
  operative: { coatOmega: 16.5, coatZeta: 0.78, scarfOmega: 19.0, scarfZeta: 0.72, dragGain: 0.38 },
  astronaut: { coatOmega: 18.0, coatZeta: 0.85, scarfOmega: 20.0, scarfZeta: 0.82, dragGain: 0.30 },
  knight: { coatOmega: 9.0, coatZeta: 0.46, scarfOmega: 13.5, scarfZeta: 0.44, dragGain: 1.42 },
};

/**
 * Multi-channel secondary motion engine for human biomechanics:
 * horizontal acceleration lean, recoil wave through thorax/shoulders,
 * vestibulo-ocular head stabilization, and two-stage garment inertia.
 */
export class HumanSecondaryDynamics {
  private readonly accelSpring = new Spring1D(0);
  private readonly recoilSpring = new Spring1D(0);
  private readonly headSpring = new Spring1D(0);
  private readonly coatSpring = new Spring1D(0);
  private readonly scarfSpring = new Spring1D(0);
  private readonly hatSpring = new Spring1D(0);
  private previousMoveVelocity?: number;
  private previousVerticalVelocity?: number;
  private previousRecoil = 0;

  advance(input: {
    dt: number;
    outfit: CharacterStyle;
    facing: -1 | 1;
    grounded: boolean;
    moveVelocity: number;
    verticalVelocity: number;
    targetCoat: number;
    targetScarf: number;
    recoil: number;
    hurt: number;
    landing: number;
    takeoff: number;
    turn: number;
  }): SecondaryDynamicsSnapshot {
    const {
      dt, outfit, facing, grounded, moveVelocity, verticalVelocity,
      targetCoat, targetScarf, recoil, hurt, landing, takeoff, turn,
    } = input;
    const tuning = CLOTH_TUNING[outfit];
    if (dt > 0) {
      const prevMove = this.previousMoveVelocity ?? moveVelocity;
      const prevVert = this.previousVerticalVelocity ?? verticalVelocity;
      const rawAccel = (moveVelocity - prevMove) / dt;
      const facingAccel = Math.max(-1800, Math.min(1800, rawAccel * facing));
      const accelTarget = grounded ? (facingAccel / 1800) * 0.13 : (facingAccel / 2200) * 0.06;

      if (recoil > this.previousRecoil + 0.32) {
        this.recoilSpring.impulse(3.6);
        this.headSpring.impulse(0.72);
        this.hatSpring.impulse(-0.62);
      }
      const vertJolt = verticalVelocity - prevVert;
      if (grounded && vertJolt < -140) {
        const impact = clamp01(-vertJolt / 750);
        this.headSpring.impulse(impact * 2.5);
        this.coatSpring.impulse(-impact * 1.5 * tuning.dragGain);
        this.hatSpring.impulse(impact * 1.45);
      } else if (!grounded && vertJolt < -220) {
        this.coatSpring.impulse(1.7 * tuning.dragGain);
        this.scarfSpring.impulse(2.2 * tuning.dragGain);
        this.hatSpring.impulse(-0.95);
      }

      const windDraft = clamp01(Math.abs(moveVelocity) / 300) * 0.075 * Math.sign(moveVelocity * facing || 1);
      const fallUpdraft = grounded ? 0 : Math.max(-0.20, Math.min(0.26, verticalVelocity / 1600));
      const turnWhip = turn * 0.16;
      const coatGoal = targetCoat + (windDraft + fallUpdraft + turnWhip) * tuning.dragGain;
      const scarfGoal = targetScarf + this.coatSpring.value * 0.58 + (windDraft * 1.4 + fallUpdraft * 1.25) * tuning.dragGain;

      this.accelSpring.step(accelTarget, 14, 1, dt);
      this.recoilSpring.step(recoil * 0.095 + hurt * 0.16, 24, 0.90, dt);
      this.headSpring.step(landing * 0.095 - takeoff * 0.065 - accelTarget * 0.55, 16, 0.84, dt);
      this.coatSpring.step(coatGoal, tuning.coatOmega, tuning.coatZeta, dt);
      this.scarfSpring.step(scarfGoal, tuning.scarfOmega, tuning.scarfZeta, dt);
      this.hatSpring.step(landing * 0.08 - takeoff * 0.06 - this.coatSpring.value * 0.16, 15, 0.60, dt);

      this.previousMoveVelocity = moveVelocity;
      this.previousVerticalVelocity = verticalVelocity;
      this.previousRecoil = recoil;
    } else if (this.previousMoveVelocity === undefined) {
      this.previousMoveVelocity = moveVelocity;
      this.previousVerticalVelocity = verticalVelocity;
      this.coatSpring.reset(targetCoat);
      this.scarfSpring.reset(targetScarf);
    }

    return {
      accelLean: this.accelSpring.value,
      chestRecoil: this.recoilSpring.value,
      headLag: this.headSpring.value,
      coatSwing: this.coatSpring.value,
      scarfWhip: this.scarfSpring.value,
      hatBob: this.hatSpring.value,
    };
  }
}

/**
 * Deterministic physiological facial expression curve:
 * natural involuntary blinks (~4.15s period, 0.17s fast close/open),
 * combat focus squint, hit wince, and subtle downward gaze during reload.
 */
export function sampleFacialExpression(input: {
  time: number;
  recoil: number;
  hurt: number;
  reload: number;
  run: number;
}): FacialExpression {
  const period = 4.15;
  const phase = ((input.time % period) + period) % period;
  const blinkWindow = phase > 3.88 && phase < 4.05
    ? Math.sin(((phase - 3.88) / 0.17) * Math.PI)
    : 0;
  const blink = input.hurt > 0.25 ? Math.max(blinkWindow, 0.72) : blinkWindow;
  const focus = clamp01(input.recoil * 0.85 + input.run * 0.28 + (input.reload > 0 ? 0.35 : 0));
  const hurt = clamp01(input.hurt);
  const gazeY = input.reload > 0.12 && input.reload < 0.78
    ? Math.sin(clamp01((input.reload - 0.12) / 0.66) * Math.PI) * 0.65
    : 0;
  return { blink, focus, hurt, gazeY };
}
