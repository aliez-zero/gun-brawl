import { AIRDROP, BOMB, PROTECTION_TIME } from './constants';
import { createWeaponInstance } from './types';
import type { ActorConfig, ActorState, MapDefinition, Vec2, WeaponDefinition } from './types';

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function airdropSpawnSeed(baseSeed: number, actorIndex: number, nonce: number): number {
  return (
    (baseSeed >>> 0)
    + 0x51f28b47
    + Math.imul(actorIndex >>> 0, 0x9e3779b9)
    + Math.imul(nonce >>> 0, 0x85ebca6b)
  ) >>> 0;
}

/**
 * 在地图安全平台上空按平台宽度加权随机采样空降水平点，并与现有其他角色拉开水平距离。
 * 与 Rust `gunbrawl_core::actor::pick_airdrop_spawn` 逐位一致。
 */
export function pickAirdropSpawn(map: MapDefinition, seed: number, others: readonly Vec2[]): Vec2 {
  const margin = AIRDROP.edgeMargin;
  const segments: { start: number; span: number }[] = [];
  let totalSpan = 0;
  for (const platform of map.platforms) {
    const start = platform.width > margin * 2 ? platform.x + margin : platform.x + platform.width * 0.5;
    const end = platform.width > margin * 2 ? platform.x + platform.width - margin : start;
    const span = Math.max(1, end - start);
    segments.push({ start, span });
    totalSpan += span;
  }

  const next = mulberry32(seed);
  const sampleX = (): number => {
    if (!segments.length || totalSpan <= 0) return map.width * 0.5;
    let cursor = next() * totalSpan;
    for (const seg of segments) {
      if (cursor <= seg.span) return seg.start + Math.min(cursor, seg.span);
      cursor -= seg.span;
    }
    const last = segments[segments.length - 1]!;
    return last.start + last.span * 0.5;
  };

  const firstLandingY = (x: number): number => {
    let best = Infinity;
    for (const platform of map.platforms) {
      if (x >= platform.x && x <= platform.x + platform.width && platform.y < best) {
        best = platform.y;
      }
    }
    return best;
  };

  let bestX = sampleX();
  let bestScore = -Infinity;
  for (let i = 0; i < 10; i++) {
    const x = i === 0 ? bestX : sampleX();
    const nearest = others.length === 0
      ? 1000
      : Math.min(...others.map((other) => Math.abs(other.x - x)));
    const landY = firstLandingY(x);
    // 优先避开直接落到极高顶层小台（y < 340），让空降自然持续约 5 秒
    const heightBonus = Number.isFinite(landY) && landY >= 340 ? 1000 : 0;
    const score = heightBonus + nearest;
    if (score > bestScore) {
      bestScore = score;
      bestX = x;
    }
  }

  const minX = map.bounds.left + 80;
  const maxX = map.bounds.right - 80;
  return { x: Math.max(minX, Math.min(maxX, bestX)), y: AIRDROP.spawnY };
}

export function createActor(
  config: ActorConfig,
  spawn: Vec2,
  stocks: number,
  centerX: number,
  startingWeapon: WeaponDefinition,
): ActorState {
  const hexes = config.hexes ? [...config.hexes] : [];
  const maxJumps = hexes.includes('triple-jump') ? 3 : 2;
  const bombs = BOMB.perLife + (hexes.includes('bomb-belt') ? 3 : 0);
  return {
    config, position: { ...spawn }, previous: { ...spawn },
    moveVelocity: 0, verticalVelocity: 0, impulse: { x: 0, y: 0 },
    facing: spawn.x < centerX ? 1 : -1,
    groundedOn: null, airdropping: false, jumpsRemaining: maxJumps, coyoteRemaining: 0, jumpBuffer: 0,
    dropPlatform: null, dropRemaining: 0, stocks, status: 'alive',
    respawnRemaining: 0, protectionRemaining: PROTECTION_TIME, fireCooldown: 0, reloadRemaining: 0,
    spinUpElapsed: 0,
    weapon: createWeaponInstance(startingWeapon),
    bombsRemaining: bombs, bombCooldown: 0, bombChain: 0, lastBombExplosionAt: null,
    lastHit: null, stats: { knockouts: 0, falls: 0, selfFalls: 0 },
    hexes, arsenalTimer: hexes.includes('arsenal-drop') ? 12 : 0, arsenalCount: 0,
    frenzyRemaining: 0, clutchActive: false,
  };
}
