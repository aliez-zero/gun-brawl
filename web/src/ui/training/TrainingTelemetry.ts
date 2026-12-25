import type { BattleEvent, MatchState, WeaponId } from '../../game/core/types';

export interface TrainingTelemetrySnapshot {
  weaponId: WeaponId;
  hits: number;
  ringouts: number;
  lastPushPx: number;
  bestPushPx: number;
  activePushPx: number;
  lastImpulse: number;
}

const IMPULSE_TRIGGER = 40;
const IMPULSE_SETTLE = 25;

/**
 * 纯只读训练场击退测距器：监测训练假人受击后的实际水平推距与击出次数，不修改任何核心模拟状态。
 */
export class TrainingTelemetry {
  private weaponId: WeaponId = 'pistol';
  private hits = 0;
  private ringouts = 0;
  private lastPushPx = 0;
  private bestPushPx = 0;
  private activePushPx = 0;
  private lastImpulse = 0;
  private tracking = false;
  private originX = 0;
  private lastHitAt: number | null = null;
  private eventDrivenHits = false;
  private lastDummyStatus: 'alive' | 'respawning' | 'eliminated' = 'alive';
  private lastDummyFalls = 0;

  reset(weaponId?: WeaponId): void {
    if (weaponId) this.weaponId = weaponId;
    this.hits = 0;
    this.lastPushPx = 0;
    this.bestPushPx = 0;
    this.activePushPx = 0;
    this.lastImpulse = 0;
    this.tracking = false;
    this.lastHitAt = null;
    this.eventDrivenHits = false;
  }

  observeEvents(events: readonly BattleEvent[], state: Readonly<MatchState> | null): void {
    if (!state || state.phase === 'countdown') return;
    const dummy = state.actors.find((actor) => actor.config.control === 'dummy');
    if (!dummy) return;
    const human = state.actors.find((actor) => actor.config.control === 'human');
    if (human && human.weapon.definition.id !== this.weaponId) {
      this.reset(human.weapon.definition.id);
    }
    for (const event of events) {
      if (event.type !== 'hit' || event.actorId !== dummy.config.id) continue;
      this.eventDrivenHits = true;
      this.hits += 1;
      const impulseMag = Math.hypot(dummy.impulse.x, dummy.impulse.y);
      if (impulseMag > this.lastImpulse) this.lastImpulse = Math.round(impulseMag);
      if (!this.tracking) {
        this.tracking = true;
        this.originX = dummy.position.x;
        this.activePushPx = 0;
      }
    }
  }

  resetAll(weaponId?: WeaponId): void {
    this.reset(weaponId);
    this.ringouts = 0;
    this.lastDummyFalls = 0;
    this.lastDummyStatus = 'alive';
  }

  observe(state: Readonly<MatchState>): TrainingTelemetrySnapshot {
    const human = state.actors.find((actor) => actor.config.control === 'human');
    const dummy = state.actors.find((actor) => actor.config.control === 'dummy');

    if (human && human.weapon.definition.id !== this.weaponId) {
      this.reset(human.weapon.definition.id);
    }

    if (state.phase === 'countdown') {
      this.tracking = false;
      this.activePushPx = 0;
      return this.snapshot();
    }

    if (dummy) {
      let countedRingout = false;
      // 1. 通过 falls 统计（本地参考引擎）
      if (dummy.stats.falls > this.lastDummyFalls) {
        this.ringouts += dummy.stats.falls - this.lastDummyFalls;
        this.lastDummyFalls = dummy.stats.falls;
        countedRingout = true;
        if (this.tracking) {
          this.commitPush();
          this.tracking = false;
        }
      } else if (dummy.stats.falls < this.lastDummyFalls) {
        this.lastDummyFalls = dummy.stats.falls;
        this.tracking = false;
        this.activePushPx = 0;
      }

      if (dummy.status !== 'alive') {
        // 2. 训练模式下 Rust 权威服不累加 falls，通过 alive -> respawning 状态跳变精准计数
        if (this.lastDummyStatus === 'alive') {
          if (!countedRingout && dummy.status === 'respawning') {
            this.ringouts += 1;
          }
          if (this.tracking) {
            this.commitPush();
            this.tracking = false;
          }
        }
        this.lastDummyStatus = dummy.status;
        return this.snapshot();
      }

      // 刚复活回来，不把复活瞬移算入推距
      if (this.lastDummyStatus !== 'alive') {
        this.tracking = false;
        this.activePushPx = 0;
        this.lastDummyStatus = 'alive';
      }

      const hitAt = dummy.lastHit?.at ?? null;
      const impulseMag = Math.hypot(dummy.impulse.x, dummy.impulse.y);
      const newHit = !this.eventDrivenHits && hitAt !== null && hitAt !== this.lastHitAt;

      if (newHit) {
        this.lastHitAt = hitAt;
        this.hits += 1;
        if (impulseMag > 1) this.lastImpulse = Math.round(impulseMag);
        if (!this.tracking) {
          this.tracking = true;
          this.originX = dummy.position.x;
          this.activePushPx = 0;
        }
      } else if (!this.eventDrivenHits && !this.tracking && impulseMag >= IMPULSE_TRIGGER) {
        // 兼容未接入事件流的调用方：通过瞬时击退冲量起算
        this.tracking = true;
        this.originX = dummy.position.x;
        this.activePushPx = 0;
        this.hits += 1;
        this.lastImpulse = Math.round(impulseMag);
      }

      if (this.tracking) {
        if (impulseMag > this.lastImpulse) this.lastImpulse = Math.round(impulseMag);
        const delta = Math.abs(dummy.position.x - this.originX);
        if (delta > this.activePushPx) {
          this.activePushPx = delta;
          if (delta > this.bestPushPx) this.bestPushPx = delta;
        }
        if (impulseMag < IMPULSE_SETTLE && Math.abs(dummy.verticalVelocity) < 40) {
          this.commitPush();
          this.tracking = false;
        }
      }
    }

    return this.snapshot();
  }

  snapshot(): TrainingTelemetrySnapshot {
    return {
      weaponId: this.weaponId,
      hits: this.hits,
      ringouts: this.ringouts,
      lastPushPx: Math.round(this.lastPushPx),
      bestPushPx: Math.round(this.bestPushPx),
      activePushPx: Math.round(this.activePushPx),
      lastImpulse: Math.round(this.lastImpulse),
    };
  }

  private commitPush(): void {
    if (this.activePushPx >= 8) {
      this.lastPushPx = this.activePushPx;
      if (this.activePushPx > this.bestPushPx) {
        this.bestPushPx = this.activePushPx;
      }
    }
    this.activePushPx = 0;
  }
}
