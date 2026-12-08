import { describe, expect, it } from 'vitest';
import { ARENAS, TRAINING_ARENA } from '../src/content/maps';
import { createMatchConfig } from '../src/content/matches';
import { AIRDROP, BOMB, FIXED_STEP, PROTECTION_TIME } from '../src/game/core/constants';
import { idleInput } from '../src/game/core/types';
import { BattleSimulation } from './reference/core/BattleSimulation';

describe('high-altitude accelerating airdrop spawn, landing protection, delay jumps and fast air bombs', () => {
  it('spawns players at non-fixed high-altitude safe coordinates rather than static ground spawns', () => {
    const xSet = new Set<number>();
    for (const seed of [11, 29, 77, 123, 999]) {
      const sim = new BattleSimulation({ ...createMatchConfig('local-duel', seed, { mapId: TRAINING_ARENA.id }), countdown: 0 });
      const [p1, p2] = sim.state.actors;
      expect(p1!.airdropping).toBe(true);
      expect(p2!.airdropping).toBe(true);
      expect(p1!.position.y).toBe(AIRDROP.spawnY);
      expect(p2!.position.y).toBe(AIRDROP.spawnY);
      expect(p1!.position.y).toBeLessThan(-500);
      expect(p1!.protectionRemaining).toBe(0);
      expect(p1!.jumpsRemaining).toBe(2);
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

  it('accelerates continuously from high altitude, lands in ~5s with landing invulnerability, and supports up to two delay jumps', () => {
    const flatMap = {
      id: 'drop-lab', name: 'drop-lab', width: 1280, height: 720,
      spawns: [{ x: 340, y: 600 }, { x: 940, y: 600 }],
      bounds: { left: -96, right: 1376, top: -240, bottom: 860 },
      platforms: [{ id: 'floor', x: 100, y: 600, width: 1080, height: 24, kind: 'one-way' as const }],
    };

    // 1. 不按跳跃：使用正常 1800 重力从极高空自由落体，约 5 秒高速落地并获得落地无敌保护
    const freefall = new BattleSimulation({ ...createMatchConfig('local-duel', 42), map: flatMap, countdown: 0 });
    freefall.step(FIXED_STEP, new Map());
    const actor = freefall.state.actors[0]!;
    let vyAtQuarterSec = 0;
    let vyBeforeLand = 0;
    let landFrame = -1;
    for (let frame = 1; frame <= 450; frame++) {
      const prevVy = actor.verticalVelocity;
      freefall.step(FIXED_STEP, new Map());
      expect(actor.status).toBe('alive'); // 高空 y < bounds.top 绝不能误判顶部出界
      if (frame === 15) vyAtQuarterSec = actor.verticalVelocity;
      if (actor.groundedOn === 'floor') {
        vyBeforeLand = prevVy;
        landFrame = frame;
        break;
      }
    }
    // 0.25s 时已按正常 1800 重力加速至 ~450 px/s，着陆瞬间达到终端自由落体高速 900 px/s
    expect(vyAtQuarterSec).toBeGreaterThan(400);
    expect(vyBeforeLand).toBeGreaterThanOrEqual(AIRDROP.terminalSpeed - 1);
    const landSeconds = landFrame * FIXED_STEP;
    expect(landSeconds).toBeGreaterThanOrEqual(4.5);
    expect(landSeconds).toBeLessThanOrEqual(5.6);
    expect(actor.airdropping).toBe(false);
    expect(actor.jumpsRemaining).toBe(2);
    expect(actor.protectionRemaining).toBeCloseTo(PROTECTION_TIME, 2);

    // 2. 空降从一开始即可移动 + 最多按 2 次正常空中跳延迟落地（第 3 次无效）
    const delayed = new BattleSimulation({ ...createMatchConfig('local-duel', 42), map: flatMap, countdown: 0 });
    delayed.step(FIXED_STEP, new Map());
    const jumper = delayed.state.actors[0]!;
    const startX = jumper.position.x;
    let delayedLandFrame = -1;
    for (let frame = 1; frame <= 650; frame++) {
      const wantJump = frame === 60 || frame === 140 || frame === 220;
      delayed.step(FIXED_STEP, new Map([['p1', { ...idleInput(), moveX: frame <= 30 ? 1 : 0, jumpPressed: wantJump }]]));
      if (frame === 60) expect(jumper.jumpsRemaining).toBe(1);
      if (frame === 140) expect(jumper.jumpsRemaining).toBe(0);
      if (frame === 220) expect(jumper.jumpsRemaining).toBe(0);
      if (jumper.groundedOn === 'floor') {
        delayedLandFrame = frame;
        break;
      }
    }
    expect(jumper.position.x).toBeGreaterThan(startX + 60);
    expect(delayedLandFrame * FIXED_STEP).toBeGreaterThan(landSeconds + 1.2);
  });

  it('drops ambush bombs much faster than the accelerating airborne player', () => {
    const flatMap = {
      id: 'bomb-drop-lab', name: 'bomb-drop-lab', width: 1280, height: 720,
      spawns: [{ x: 340, y: 600 }, { x: 940, y: 600 }],
      bounds: { left: -96, right: 1376, top: -240, bottom: 860 },
      platforms: [{ id: 'floor', x: 100, y: 600, width: 1080, height: 24, kind: 'one-way' as const }],
    };
    const sim = new BattleSimulation({ ...createMatchConfig('local-duel', 88), map: flatMap, countdown: 0 });
    sim.step(FIXED_STEP, new Map());
    const [bomber, victim] = sim.state.actors;
    // 模拟已俯冲到屏幕顶部（vy = 600）时顺手扔雷偷袭地面目标
    bomber!.position = { x: 500, y: 20 };
    bomber!.verticalVelocity = 600;
    bomber!.facing = 1;
    victim!.position = { x: 590, y: 600 };
    victim!.groundedOn = 'floor';
    victim!.airdropping = false;
    victim!.protectionRemaining = 0;

    sim.step(FIXED_STEP, new Map([['p1', { ...idleInput(), bombPressed: true }]]));
    expect(sim.state.bombs).toHaveLength(1);
    const bomb = sim.state.bombs[0]!;
    expect(bomb.velocity.y).toBeGreaterThan(600 + BOMB.airDropVelocityY);

    for (let i = 0; i < 12; i++) sim.step(FIXED_STEP, new Map());
    expect(bomb.position.y - bomber!.position.y).toBeGreaterThan(120);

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

  it('respawns every arena from high altitude and grants landing protection upon touching a platform', () => {
    for (const map of ARENAS) {
      const sim = new BattleSimulation({ ...createMatchConfig('local-duel', 55, { mapId: map.id }), countdown: 0 });
      sim.step(FIXED_STEP, new Map());
      const actor = sim.state.actors[0]!;
      actor.position.x = map.bounds.right + 120;
      sim.step(FIXED_STEP, new Map());
      expect(actor.status).toBe('respawning');

      for (let i = 0; i < 65; i++) sim.step(FIXED_STEP, new Map());
      expect(actor.status).toBe('alive');
      expect(actor.airdropping).toBe(true);
      expect(actor.protectionRemaining).toBe(0);

      let landed = false;
      for (let i = 0; i < 420; i++) {
        sim.step(FIXED_STEP, new Map());
        if (actor.groundedOn !== null) {
          landed = true;
          break;
        }
      }
      expect(landed, `${map.id} respawn airdrop must land on a platform`).toBe(true);
      expect(actor.airdropping).toBe(false);
      expect(actor.protectionRemaining).toBeCloseTo(PROTECTION_TIME, 2);
    }
  });
});
