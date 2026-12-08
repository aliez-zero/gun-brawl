import { describe, expect, it } from 'vitest';
import { DEFAULT_DROP_POOL, STANDARD_DROP_POOL } from '../src/content/drops';
import { createMatchConfig } from '../src/content/matches';
import { BASIC_PISTOL, DEAGLE, P1911, PISTOL_WEAPONS, getWeapon } from '../src/content/weapons';
import { FIXED_STEP, MOVEMENT } from '../src/game/core/constants';
import { idleInput, weaponMobility } from '../src/game/core/types';
import type { MapDefinition, PistolId, WeaponId } from '../src/game/core/types';
import { SAVE_KEY, SaveStore, type StoragePort } from '../src/storage/SaveStore';
import { BattleSimulation } from './reference/core/BattleSimulation';
import { groundActors } from './reference/core/groundActors';
import { equipWeapon } from './reference/systems/WeaponSystem';

const FLAT_MAP: MapDefinition = {
  id: 'flat-lab',
  name: 'flat-lab',
  width: 2400,
  height: 800,
  spawns: [{ x: 400, y: 600 }, { x: 1800, y: 600 }],
  bounds: { left: -200, right: 2600, top: -400, bottom: 900 },
  platforms: [{ id: 'floor', x: 0, y: 600, width: 2400, height: 40, kind: 'solid' }],
};

function measureJumpAndRun(weaponId: WeaponId) {
  const sim = new BattleSimulation({
    ...createMatchConfig('local-duel', 99),
    map: FLAT_MAP,
    countdown: 0,
  });
  groundActors(sim.state);
  sim.step(FIXED_STEP, new Map());
  sim.step(FIXED_STEP, new Map());
  const actor = sim.state.actors[0]!;
  equipWeapon(actor, weaponId);

  // Measure steady horizontal run speed over 0.5 s.
  const startX = actor.position.x;
  for (let frame = 0; frame < 30; frame++) {
    sim.step(FIXED_STEP, new Map([['p1', { ...idleInput(), moveX: 1 }]]));
  }
  const runDistance = actor.position.x - startX;
  const peakRunVelocity = actor.moveVelocity;

  // Stop and settle on the floor before jumping.
  for (let frame = 0; frame < 30; frame++) {
    sim.step(FIXED_STEP, new Map());
  }
  const groundY = actor.position.y;
  expect(actor.groundedOn).toBe('floor');

  let minY = groundY;
  let initialAscentSpeed = 0;
  let maxLandingSpeed = 0;
  let ascentFrames = 0;
  let landed = false;

  for (let frame = 0; frame < 120; frame++) {
    sim.step(FIXED_STEP, new Map([['p1', { ...idleInput(), jumpPressed: frame === 0 }]]));
    if (frame === 0) initialAscentSpeed = -actor.verticalVelocity;
    if (actor.verticalVelocity < 0) ascentFrames++;
    if (actor.position.y < minY) minY = actor.position.y;
    if (actor.verticalVelocity > maxLandingSpeed) maxLandingSpeed = actor.verticalVelocity;
    if (frame > 2 && actor.groundedOn === 'floor') {
      landed = true;
      break;
    }
  }

  expect(landed).toBe(true);
  return {
    runDistance,
    peakRunVelocity,
    jumpHeight: groundY - minY,
    initialAscentSpeed,
    maxLandingSpeed,
    ascentFrames,
  };
}

describe('sidearm loadout, infinite pistol reserve and weapon mobility', () => {
  it('gives every pistol a finite magazine, infinite reserve and a low weight penalty', () => {
    expect(PISTOL_WEAPONS.map((weapon) => weapon.id)).toEqual(['pistol', 'p1911', 'deagle']);
    for (const pistol of PISTOL_WEAPONS) {
      expect(pistol.maxAmmo).toBeGreaterThan(0);
      expect(pistol.infiniteReserve).toBe(true);
      expect(pistol.reloadTime).toBeGreaterThan(0);
      const scale = weaponMobility(pistol);
      expect(scale).toBeGreaterThanOrEqual(0.9);
      expect(scale).toBeLessThan(1);
    }
    expect(weaponMobility(P1911)).toBeGreaterThan(weaponMobility(BASIC_PISTOL));
    expect(weaponMobility(BASIC_PISTOL)).toBeGreaterThan(weaponMobility(DEAGLE));

    // Carried pistols no longer occupy drop crates.
    for (const pool of [DEFAULT_DROP_POOL, STANDARD_DROP_POOL]) {
      for (const pistol of PISTOL_WEAPONS) {
        expect(pool.some((entry) => entry.weaponId === pistol.id)).toBe(false);
      }
    }
  });

  it('reloads every pistol repeatedly from infinite reserve without reverting', () => {
    for (const id of ['pistol', 'p1911', 'deagle'] as const) {
      const sim = new BattleSimulation({
        ...createMatchConfig('local-duel', 12, { sidearms: { 1: id, 2: 'pistol' } }),
        map: FLAT_MAP,
        countdown: 0,
      });
      sim.step(FIXED_STEP, new Map());
      const actor = sim.state.actors[0]!;
      expect(actor.weapon.definition.id).toBe(id);
      const capacity = getWeapon(id).maxAmmo!;

      // Empty two full magazines in a row.
      for (let cycle = 0; cycle < 2; cycle++) {
        actor.weapon.ammoRemaining = 1;
        actor.fireCooldown = 0;
        sim.step(FIXED_STEP, new Map([['p1', { ...idleInput(), shootHeld: true }]]));
        expect(actor.weapon.definition.id).toBe(id);
        expect(actor.weapon.ammoRemaining).toBe(0);
        expect(actor.reloadRemaining).toBeGreaterThan(0);

        for (let frame = 0; frame < 90; frame++) sim.step(FIXED_STEP, new Map());
        expect(actor.reloadRemaining).toBe(0);
        expect(actor.weapon.definition.id).toBe(id);
        expect(actor.weapon.ammoRemaining).toBe(capacity);
      }
    }
  });

  it('scales move speed, jump ascent and descent speed by weapon weight while keeping jump height invariant', () => {
    const p1911 = measureJumpAndRun('p1911');
    const p92 = measureJumpAndRun('pistol');
    const deagle = measureJumpAndRun('deagle');
    const m416 = measureJumpAndRun('m416');
    const awm = measureJumpAndRun('awm');

    // Horizontal speed follows mobility order strictly across pistols -> rifle -> heavy sniper.
    expect(p1911.peakRunVelocity).toBeCloseTo(MOVEMENT.speed * weaponMobility(P1911), 4);
    expect(p92.peakRunVelocity).toBeCloseTo(MOVEMENT.speed * weaponMobility(BASIC_PISTOL), 4);
    expect(deagle.peakRunVelocity).toBeCloseTo(MOVEMENT.speed * weaponMobility(DEAGLE), 4);
    expect(m416.peakRunVelocity).toBeCloseTo(MOVEMENT.speed * weaponMobility(getWeapon('m416')), 4);
    expect(awm.peakRunVelocity).toBeCloseTo(MOVEMENT.speed * weaponMobility(getWeapon('awm')), 4);
    expect(p1911.runDistance).toBeGreaterThan(p92.runDistance);
    expect(p92.runDistance).toBeGreaterThan(deagle.runDistance);
    expect(deagle.runDistance).toBeGreaterThan(m416.runDistance);
    expect(m416.runDistance).toBeGreaterThan(awm.runDistance);

    // Jump ascent slows down and landing speed increases with weight.
    expect(p1911.initialAscentSpeed).toBeGreaterThan(p92.initialAscentSpeed);
    expect(p92.initialAscentSpeed).toBeGreaterThan(deagle.initialAscentSpeed);
    expect(deagle.initialAscentSpeed).toBeGreaterThan(m416.initialAscentSpeed);
    expect(m416.initialAscentSpeed).toBeGreaterThan(awm.initialAscentSpeed);
    expect(awm.maxLandingSpeed).toBeGreaterThan(m416.maxLandingSpeed);
    expect(m416.maxLandingSpeed).toBeGreaterThan(deagle.maxLandingSpeed);
    expect(deagle.maxLandingSpeed).toBeGreaterThan(p1911.maxLandingSpeed);

    // Jump apex height stays invariant across all weights (within 2.5 px discrete step tolerance).
    for (const sample of [p92, deagle, m416, awm]) {
      expect(Math.abs(sample.jumpHeight - p1911.jumpHeight)).toBeLessThan(2.5);
    }
  });

  it('keeps each player on their carried sidearm across spawn, pickup depletion, respawn and overtime', () => {
    const config = createMatchConfig('local-duel', 55, { sidearms: { 1: 'deagle', 2: 'p1911' } });
    const sim = new BattleSimulation({ ...config, map: FLAT_MAP, countdown: 0 });
    sim.step(FIXED_STEP, new Map());
    const [p1, p2] = sim.state.actors;
    expect(p1!.weapon.definition.id).toBe('deagle');
    expect(p2!.weapon.definition.id).toBe('p1911');

    // Depleting a picked-up gun reverts to P1's Deagle, not the generic pistol.
    equipWeapon(p1!, 'smg');
    p1!.weapon.ammoRemaining = 1;
    p1!.weapon.reserveRemaining = 0;
    sim.step(FIXED_STEP, new Map([['p1', { ...idleInput(), shootHeld: true }]]));
    expect(p1!.weapon.definition.id).toBe('deagle');
    expect(p1!.weapon.ammoRemaining).toBe(DEAGLE.maxAmmo);

    // Respawning after ringout restores P2's P1911.
    equipWeapon(p2!, 'rifle');
    p2!.position.x = FLAT_MAP.bounds.right + 100;
    sim.step(FIXED_STEP, new Map());
    expect(p2!.status).toBe('respawning');
    for (let frame = 0; frame < 70; frame++) sim.step(FIXED_STEP, new Map());
    expect(p2!.status).toBe('alive');
    expect(p2!.weapon.definition.id).toBe('p1911');
    expect(p2!.weapon.ammoRemaining).toBe(P1911.maxAmmo);
  });

  it('persists P1 and P2 sidearms in SaveStore and normalizes invalid or missing legacy values', () => {
    const memory = new Map<string, string>();
    const storage: StoragePort = {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => { memory.set(key, value); },
      removeItem: (key) => { memory.delete(key); },
    };

    const first = new SaveStore(storage);
    expect(first.data.sidearms).toEqual({ 1: 'pistol', 2: 'pistol' });
    first.data.sidearms[1] = 'deagle';
    first.data.sidearms[2] = 'p1911';
    first.persist();

    const reloaded = new SaveStore(storage);
    expect(reloaded.data.sidearms).toEqual({ 1: 'deagle', 2: 'p1911' });

    // Non-pistol or corrupted values fall back to default pistol.
    const raw = JSON.parse(memory.get(SAVE_KEY)!) as Record<string, unknown>;
    raw.sidearms = { 1: 'awm', 2: 'p1911' as PistolId };
    memory.set(SAVE_KEY, JSON.stringify(raw));
    const normalized = new SaveStore(storage);
    expect(normalized.data.sidearms).toEqual({ 1: 'pistol', 2: 'p1911' });

    normalized.clear();
    expect(normalized.data.sidearms).toEqual({ 1: 'pistol', 2: 'pistol' });
  });
});
