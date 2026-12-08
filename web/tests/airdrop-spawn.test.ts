import { describe, expect, it } from 'vitest';
import { ARENAS, TRAINING_ARENA } from '../src/content/maps';
import { createMatchConfig } from '../src/content/matches';
import { AIRDROP, BOMB, FIXED_STEP } from '../src/game/core/constants';
import { idleInput } from '../src/game/core/types';
import { BattleSimulation } from './reference/core/BattleSimulation';

describe('airdrop spawn, 5s descent, delay jumps and fast air bombs', () => {
  it('spawns players at non-fixed safe airborne coordinates rather than static spawns', () => {
    const xSet = new Set<number>();
    for (const seed of [11, 29, 77, 123, 999]) {
      const sim = new BattleSimulation({ ...createMatchConfig('local-duel', seed, { mapId: TRAINING_ARENA.id }), countdown: 0 });
      const [p1, p2] = sim.state.actors;
      expect(p1!.airdropping).toBe(true);
      expect(p2!.airdropping).toBe(true);
      expect(p1!.position.y).toBe(AIRDROP.spawnY);
      expect(p2!.position.y).toBe(AIRDROP.spawnY);
      expect(p1!.jumpsRemaining).toBe(2);
      expect(p2!.jumpsRemaining).toBe(2);
      // 必须落在某个平台的有效安全水平区间正上方
      for (const actor of [p1!, p2!]) {
        const covered = TRAINING_ARENA.platforms.some(
          (platform) => actor.position.x >= platform.x && actor.position.x <= platform.x + platform.width,
        );
        expect(covered, `airdrop x=${actor.position.x} must sit above a platform`).toBe(true);
      }
      xSet.add(Math.round(p1!.position.x));
    }
    expect(xSet.size).toBeGreaterThanOrEqual(4);
  });

  it('lands in roughly 5 seconds without jumping and allows up to two delay jumps from frame 1', () => {
    const flatMap = {
      id: 'drop-lab', name: 'drop-lab', width: 1280, height: 720,
      spawns: [{ x: 340, y: 600 }, { x: 940, y: 600 }],
      bounds: { left: -96, right: 1376, top: -240, bottom: 860 },
      platforms: [{ id: 'floor', x: 100, y: 600, width: 1080, height: 24, kind: 'one-way' as const }],
    };

    // 1. 不按跳跃：自由缓降，约 5 秒落地
    const freefall = new BattleSimulation({ ...createMatchConfig('local-duel', 42), map: flatMap, countdown: 0 });
    freefall.step(FIXED_STEP, new Map()); // 退出 countdown
    const actor = freefall.state.actors[0]!;
    let landFrame = -1;
    for (let frame = 1; frame <= 450; frame++) {
      freefall.step(FIXED_STEP, new Map());
      if (actor.groundedOn === 'floor') {
        landFrame = frame;
        break;
      }
    }
    const landSeconds = landFrame * FIXED_STEP;
    expect(landSeconds).toBeGreaterThanOrEqual(4.5);
    expect(landSeconds).toBeLessThanOrEqual(6.2);
    expect(actor.airdropping).toBe(false);
    expect(actor.jumpsRemaining).toBe(2);

    // 2. 空降从一开始即可移动 + 最多按 2 次跳延迟落地（第 3 次跳无效）
    const delayed = new BattleSimulation({ ...createMatchConfig('local-duel', 42), map: flatMap, countdown: 0 });
    delayed.step(FIXED_STEP, new Map());
    const jumper = delayed.state.actors[0]!;
    const startX = jumper.position.x;
    let delayedLandFrame = -1;
    for (let frame = 1; frame <= 700; frame++) {
      const wantJump = frame === 1 || frame === 90 || frame === 180; // 第 1、2 次生效，第 3 次应无效
      delayed.step(FIXED_STEP, new Map([['p1', { ...idleInput(), moveX: frame <= 30 ? 1 : 0, jumpPressed: wantJump }]]));
      if (frame === 1) expect(jumper.jumpsRemaining).toBe(1);
      if (frame === 90) expect(jumper.jumpsRemaining).toBe(0);
      if (frame === 180) {
        expect(jumper.jumpsRemaining).toBe(0);
        expect(jumper.verticalVelocity).toBeGreaterThanOrEqual(0);
      }
      if (jumper.groundedOn === 'floor') {
        delayedLandFrame = frame;
        break;
      }
    }
    expect(jumper.position.x).toBeGreaterThan(startX + 60);
    const delayedSeconds = delayedLandFrame * FIXED_STEP;
    expect(delayedSeconds).toBeGreaterThan(landSeconds + 1.8);
  });

  it('allows throwing fast-falling ambush bombs immediately during airdrop descent', () => {
    const flatMap = {
      id: 'bomb-drop-lab', name: 'bomb-drop-lab', width: 1280, height: 720,
      spawns: [{ x: 340, y: 600 }, { x: 940, y: 600 }],
      bounds: { left: -96, right: 1376, top: -240, bottom: 860 },
      platforms: [{ id: 'floor', x: 100, y: 600, width: 1080, height: 24, kind: 'one-way' as const }],
    };
    const sim = new BattleSimulation({ ...createMatchConfig('local-duel', 88), map: flatMap, countdown: 0 });
    sim.step(FIXED_STEP, new Map()); // playing
    const [bomber, victim] = sim.state.actors;
    bomber!.position = { x: 500, y: AIRDROP.spawnY };
    bomber!.facing = 1;
    // 把下方目标放在地面等待空投偷袭
    victim!.position = { x: 600, y: 600 };
    victim!.groundedOn = 'floor';
    victim!.airdropping = false;
    victim!.protectionRemaining = 0;

    sim.step(FIXED_STEP, new Map([['p1', { ...idleInput(), bombPressed: true }]]));
    expect(sim.state.bombs).toHaveLength(1);
    const bomb = sim.state.bombs[0]!;
    expect(bomb.velocity.y).toBeGreaterThan(BOMB.airDropVelocityY);
    expect(bomber!.protectionRemaining).toBe(0);

    // 跑 15 帧（0.25s）：炸弹应大幅领先于人向下坠落
    for (let i = 0; i < 15; i++) sim.step(FIXED_STEP, new Map());
    expect(bomb.position.y - bomber!.position.y).toBeGreaterThan(150);

    // 继续推进至引爆，炸弹应砸到地面并成功偷袭下方敌人
    let hitVictim = false;
    for (let i = 0; i < 60; i++) {
      sim.step(FIXED_STEP, new Map());
      if (sim.drainEvents().some((event) => event.type === 'hit' && event.actorId === 'p2')) {
        hitVictim = true;
      }
    }
    expect(hitVictim).toBe(true);
    expect(Math.hypot(victim!.impulse.x, victim!.impulse.y)).toBeGreaterThan(500);
  });

  it('respawns every arena safely via airdrop and lands on a real platform', () => {
    for (const map of ARENAS) {
      const sim = new BattleSimulation({ ...createMatchConfig('local-duel', 55, { mapId: map.id }), countdown: 0 });
      sim.step(FIXED_STEP, new Map());
      const actor = sim.state.actors[0]!;
      actor.position.x = map.bounds.right + 120;
      sim.step(FIXED_STEP, new Map());
      expect(actor.status).toBe('respawning');

      // 等复活（1s = 60 帧）后进入空降状态
      for (let i = 0; i < 65; i++) sim.step(FIXED_STEP, new Map());
      expect(actor.status).toBe('alive');
      expect(actor.airdropping).toBe(true);

      // 最长 7.5 秒（450 帧）内必稳稳落在地图某块平台上
      let landed = false;
      for (let i = 0; i < 450; i++) {
        sim.step(FIXED_STEP, new Map());
        if (actor.groundedOn !== null) {
          landed = true;
          break;
        }
      }
      expect(landed, `${map.id} respawn airdrop must land on a platform`).toBe(true);
      expect(actor.airdropping).toBe(false);
    }
  });
});
