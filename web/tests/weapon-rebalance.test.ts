import { describe, expect, it } from 'vitest';
import { DEFAULT_DROP_POOL } from '../src/content/drops';
import { createMatchConfig } from '../src/content/matches';
import {
  AKM, ARMORY_WEAPONS, AT4, AWM, BASIC_PISTOL, CANNON, DEAGLE, GATLING, HELLFIRE, KAR98K, M24, M416, M72,
  RPG7, S12K, S1897, S686, SCAR_L, UMP45, UZI, VECTOR, getWeapon,
} from '../src/content/weapons';
import { FIXED_STEP } from '../src/game/core/constants';
import { idleInput, weaponMobility } from '../src/game/core/types';
import type { MapDefinition, WeaponId } from '../src/game/core/types';
import { trailStyle } from '../src/presentation/ProjectileStyle';
import { BattleSimulation } from './reference/core/BattleSimulation';
import { groundActors } from './reference/core/groundActors';
import { equipWeapon } from './reference/systems/WeaponSystem';

const LAB_MAP: MapDefinition = {
  id: 'rebalance-lab',
  name: 'rebalance-lab',
  width: 6000,
  height: 900,
  spawns: [{ x: 1000, y: 600 }, { x: 1300, y: 600 }],
  bounds: { left: -500, right: 6500, top: -600, bottom: 1100 },
  platforms: [{ id: 'floor', x: 0, y: 600, width: 6000, height: 40, kind: 'solid' }],
};

function setupLab(weaponId: WeaponId, shooterX = 1000, targetX = 1200, targetY = 600) {
  const sim = new BattleSimulation({ ...createMatchConfig('local-duel', 42), map: LAB_MAP, countdown: 0 });
  groundActors(sim.state);
  sim.step(FIXED_STEP, new Map());
  sim.step(FIXED_STEP, new Map());
  const [shooter, target] = sim.state.actors;
  shooter!.position = { x: shooterX, y: 600 };
  shooter!.previous = { ...shooter!.position };
  shooter!.facing = 1;
  shooter!.protectionRemaining = 0;
  target!.position = { x: targetX, y: targetY };
  target!.previous = { ...target!.position };
  target!.protectionRemaining = 0;
  equipWeapon(shooter!, weaponId);
  sim.drainEvents();
  return { sim, shooter: shooter!, target: target! };
}

describe('full-roster weapon rebalance & new mechanics', () => {
  it('enforces SMG, rifle, shotgun, sniper and rocket tier specifications', () => {
    const screen = 1280;
    const smgs = [UMP45, VECTOR, UZI];
    const rifles = [M416, AKM, SCAR_L];
    const shotguns = [S686, S1897, S12K];
    const heavySnipers = [M24, AWM];
    const rockets = [M72, RPG7, AT4];

    // SMGs: ~2/3 screen range, fastest standard cadence, strong suppression (~1/3+ pistol per shot with elevated cap), 25-40 mag.
    for (const smg of smgs) {
      expect(smg.range).toBeGreaterThanOrEqual(screen * 0.64);
      expect(smg.range).toBeLessThanOrEqual(screen * 0.70);
      expect(smg.maxAmmo).toBeGreaterThanOrEqual(25);
      expect(smg.maxAmmo).toBeLessThanOrEqual(40);
      expect(smg.knockback).toBeGreaterThanOrEqual(BASIC_PISTOL.knockback * 0.32);
      expect(smg.knockback).toBeLessThanOrEqual(BASIC_PISTOL.knockback * 0.42);
      expect(smg.impulseCap).toBeGreaterThanOrEqual(1100);
      expect(weaponMobility(smg)).toBeLessThan(weaponMobility(DEAGLE));
      for (const rifle of rifles) expect(smg.interval).toBeLessThan(rifle.interval);
    }

    // Rifles: ~3/4 screen range, ~1/2 SMG speed, ~0.68-0.84 pistol power with elevated cap, 30-35 mag, heavier than SMGs.
    for (const rifle of rifles) {
      expect(rifle.range).toBeGreaterThanOrEqual(screen * 0.72);
      expect(rifle.range).toBeLessThanOrEqual(screen * 0.78);
      expect(rifle.maxAmmo).toBeGreaterThanOrEqual(30);
      expect(rifle.maxAmmo).toBeLessThanOrEqual(35);
      expect(rifle.knockback).toBeGreaterThanOrEqual(BASIC_PISTOL.knockback * 0.65);
      expect(rifle.knockback).toBeLessThanOrEqual(BASIC_PISTOL.knockback * 0.85);
      expect(rifle.impulseCap).toBeGreaterThanOrEqual(1200);
      expect(weaponMobility(rifle)).toBeLessThan(weaponMobility(UMP45));
    }

    // Shotguns: ~1/6 screen range, large interval, distance falloff, rifle-tier mobility.
    for (const sg of shotguns) {
      expect(sg.range).toBeGreaterThanOrEqual(205);
      expect(sg.range).toBeLessThanOrEqual(225);
      expect(sg.interval).toBeGreaterThanOrEqual(0.6);
      expect(sg.rangeFalloffMin).toBeGreaterThan(0);
      expect(sg.rangeFalloffMin).toBeLessThan(1);
      expect(weaponMobility(sg)).toBeGreaterThanOrEqual(0.83);
      expect(weaponMobility(sg)).toBeLessThanOrEqual(0.86);
    }

    // Snipers: scout Kar98k matches SMG mobility; heavy snipers faster projectiles & heavier mobility.
    expect(weaponMobility(KAR98K)).toBeGreaterThanOrEqual(0.88);
    expect(weaponMobility(KAR98K)).toBeLessThanOrEqual(0.91);
    expect(AWM.projectileSpeed).toBeGreaterThan(M24.projectileSpeed);
    expect(M24.projectileSpeed).toBeGreaterThan(KAR98K.projectileSpeed);
    expect(KAR98K.projectileSpeed).toBeGreaterThan(SCAR_L.projectileSpeed);
    for (const heavy of heavySnipers) {
      expect(weaponMobility(heavy)).toBeLessThan(weaponMobility(AKM));
    }

    // Rockets: baseline pistol speed, proximity fuse, slowest reload, heavier as knockback increases.
    for (const rocket of rockets) {
      expect(rocket.projectileSpeed).toBe(BASIC_PISTOL.projectileSpeed);
      expect(rocket.explosion?.proximityRadius).toBeGreaterThan(0);
      expect(rocket.reloadTime!).toBeGreaterThan(AWM.reloadTime!);
    }
    expect(AT4.explosion!.centerImpulse).toBeGreaterThan(RPG7.explosion!.centerImpulse);
    expect(RPG7.explosion!.centerImpulse).toBeGreaterThan(M72.explosion!.centerImpulse);
    expect(weaponMobility(AT4)).toBeLessThan(weaponMobility(RPG7));
    expect(weaponMobility(RPG7)).toBeLessThan(weaponMobility(M72));
    expect(AT4.reloadTime!).toBeGreaterThan(RPG7.reloadTime!);
    expect(RPG7.reloadTime!).toBeGreaterThan(M72.reloadTime!);

    // Ultimates: shared heavy sniper-tier mobility.
    expect(weaponMobility(GATLING)).toBe(weaponMobility(CANNON));
    expect(weaponMobility(HELLFIRE)).toBe(weaponMobility(GATLING));
    expect(weaponMobility(GATLING)).toBeGreaterThanOrEqual(weaponMobility(AWM));
    expect(weaponMobility(GATLING)).toBeLessThanOrEqual(weaponMobility(M24));
    expect(CANNON.interval).toBeCloseTo(KAR98K.interval / 1.5, 2);
    expect(CANNON.knockback).toBeGreaterThanOrEqual(M24.knockback * 2.9);
    expect(HELLFIRE.reloadTime).toBe(RPG7.reloadTime);
    expect(HELLFIRE.interval).toBeCloseTo(RPG7.interval / 1.2, 2);
  });

  it('triggers rocket proximity detonation when passing near an enemy without direct collision', () => {
    // Place target 50 px above the firing axis (outside hitbox height, inside RPG-7's 70 px proximity radius).
    const { sim, target } = setupLab('rpg7', 1000, 1280, 540);
    // Keep target airborne briefly at y=540 so center is at y=514 while rocket flies at y=557 (dy = 43 px < 70 px).
    target.verticalVelocity = -120;
    sim.step(FIXED_STEP, new Map([['p1', { ...idleInput(), shootHeld: true }]]));
    let exploded = false;
    let hit = false;
    for (let frame = 0; frame < 40; frame++) {
      // Pin target elevation so the rocket passes strictly underneath the hitbox but within proximity radius.
      target.position.y = 520;
      target.verticalVelocity = 0;
      sim.step(FIXED_STEP, new Map());
      for (const event of sim.drainEvents()) {
        if (event.type === 'explosion' && event.source === 'rocket') exploded = true;
        if (event.type === 'hit' && event.actorId === 'p2') hit = true;
      }
      if (exploded) break;
    }
    expect(exploded).toBe(true);
    expect(hit).toBe(true);
    expect(Math.hypot(target.impulse.x, target.impulse.y)).toBeGreaterThan(1000);
  });

  it('spins up Gatling at rifle cadence for 0.5 s, then hits 1.5x fastest SMG speed and pushes shooter back', () => {
    const { sim, shooter } = setupLab('gatling', 1500, 3500);
    const startX = shooter.position.x;

    // First 0.5 s (30 frames): rifle-speed spin-up (~4-5 rounds).
    for (let frame = 0; frame < 30; frame++) {
      sim.step(FIXED_STEP, new Map([['p1', { ...idleInput(), shootHeld: true }]]));
    }
    const firedDuringSpinUp = 300 - shooter.weapon.ammoRemaining!;
    expect(firedDuringSpinUp).toBeGreaterThanOrEqual(4);
    expect(firedDuringSpinUp).toBeLessThanOrEqual(6);

    // Next 0.5 s (30 frames) at full speed: 30 rounds/s = 15 rounds in 0.5 s (1.5x Vector's 10 rounds/0.5 s).
    const beforeFull = shooter.weapon.ammoRemaining!;
    for (let frame = 0; frame < 30; frame++) {
      sim.step(FIXED_STEP, new Map([['p1', { ...idleInput(), shootHeld: true }]]));
    }
    const firedAtFullSpeed = beforeFull - shooter.weapon.ammoRemaining!;
    expect(firedAtFullSpeed).toBeGreaterThanOrEqual(14);
    expect(firedAtFullSpeed).toBeLessThanOrEqual(16);

    // Sustained recoil slowly pushes the shooter backward (negative X while facing right).
    expect(shooter.position.x).toBeLessThan(startX - 40);
  });

  it('guides Hellfire missiles toward the nearest enemy and flies straight when no target is in range', () => {
    // Case 1: target inside acquire radius above the barrel line -> missile curves upward and hits/explodes.
    const guided = setupLab('hellfire', 1000, 1450, 420);
    guided.sim.step(FIXED_STEP, new Map([['p1', { ...idleInput(), shootHeld: true }]]));
    let curvedUp = false;
    let exploded = false;
    for (let frame = 0; frame < 50; frame++) {
      guided.target.position.y = 420;
      guided.target.verticalVelocity = 0;
      guided.sim.step(FIXED_STEP, new Map());
      const missile = guided.sim.state.projectiles.find((p) => p.weaponId === 'hellfire');
      if (missile && missile.velocity.y < -150) curvedUp = true;
      if (guided.sim.drainEvents().some((e) => e.type === 'explosion')) {
        exploded = true;
        break;
      }
    }
    expect(curvedUp).toBe(true);
    expect(exploded).toBe(true);

    // Case 2: target beyond acquire radius (900 px) -> missile stays strictly horizontal.
    const straight = setupLab('hellfire', 1000, 2600, 320);
    straight.sim.step(FIXED_STEP, new Map([['p1', { ...idleInput(), shootHeld: true }]]));
    for (let frame = 0; frame < 15; frame++) {
      straight.target.position.y = 320;
      straight.target.verticalVelocity = 0;
      straight.sim.step(FIXED_STEP, new Map());
    }
    const missile = straight.sim.state.projectiles.find((p) => p.weaponId === 'hellfire')!;
    expect(missile).toBeDefined();
    expect(Math.abs(missile.velocity.y)).toBeLessThan(1e-6);
  });

  it('scales bullet visual width and length monotonically with weapon knockback power', () => {
    const style = (id: WeaponId) => trailStyle(id, getWeapon(id).projectileSpeed);
    const smg = style('vector');
    const rifle = style('m416');
    const pistol = style('pistol');
    const deagle = style('deagle');
    const kar = style('kar98k');
    const awm = style('awm');
    const cannon = style('cannon');

    expect(rifle.width).toBeGreaterThan(smg.width);
    expect(pistol.width).toBeGreaterThan(smg.width);
    expect(deagle.width).toBeGreaterThan(pistol.width);
    expect(kar.width).toBeGreaterThan(deagle.width);
    expect(awm.width).toBeGreaterThan(kar.width);
    expect(cannon.width).toBeGreaterThan(awm.width);

    expect(rifle.length).toBeGreaterThan(smg.length);
    expect(kar.length).toBeGreaterThan(rifle.length);
    expect(awm.length).toBeGreaterThan(kar.length);
    expect(cannon.length).toBeGreaterThan(awm.length);
  });

  it('gives every standard weapon family exactly one low, one mid, and one high grade with ordered drop weights', () => {
    const families = ['pistol', 'smg', 'rifle', 'shotgun', 'sniper', 'rocket'] as const;
    const weights = new Map(DEFAULT_DROP_POOL.map((entry) => [entry.weaponId, entry.weight]));
    for (const family of families) {
      const models = ARMORY_WEAPONS.filter((weapon) => (weapon.family ?? weapon.id) === family);
      expect(models, `${family} should have 3 grades`).toHaveLength(3);
      const grades = new Set(models.map((weapon) => weapon.grade));
      expect(grades).toEqual(new Set(['low', 'mid', 'high']));
      if (family === 'pistol') continue;
      const low = models.find((w) => w.grade === 'low')!;
      const mid = models.find((w) => w.grade === 'mid')!;
      const high = models.find((w) => w.grade === 'high')!;
      expect(weights.get(low.id)!, `${family} low weight > mid`).toBeGreaterThan(weights.get(mid.id)!);
      expect(weights.get(mid.id)!, `${family} mid weight > high`).toBeGreaterThan(weights.get(high.id)!);
      expect(weights.get(high.id)!, `${family} high weight > ultimate`).toBeGreaterThan(weights.get('gatling')!);
    }
  });

  it('hits point-blank enemies in front without misfiring onto enemies behind the shooter', () => {
    for (const weaponId of ['awm', 'kar98k', 's686', 'akm'] as const) {
      const front = setupLab(weaponId, 1000, 1004, 600);
      front.sim.step(FIXED_STEP, new Map([[front.shooter.config.id, { ...idleInput(), shootHeld: true }]]));
      const hits = front.sim.drainEvents().filter((event) => event.type === 'hit' && event.actorId === front.target.config.id);
      expect(hits.length, `${weaponId} should hit enemy 4 px ahead`).toBeGreaterThan(0);

      const behind = setupLab(weaponId, 1000, 980, 600);
      behind.sim.step(FIXED_STEP, new Map([[behind.shooter.config.id, { ...idleInput(), shootHeld: true }]]));
      const backHits = behind.sim.drainEvents().filter((event) => event.type === 'hit' && event.actorId === behind.target.config.id);
      expect(backHits.length, `${weaponId} must not hit enemy 20 px behind`).toBe(0);
    }
  });

  it('grants slight vertical forgiveness to hypervelocity sniper rounds without hitting far off-axis targets', () => {
    // Target stands on floor y = 600 -> hitbox top is 548.
    // Shooter at y = 588 (falls 0.5 px on tick 1 -> y = 588.5 -> muzzle y = 545.5, 2.5 px above target head -> within 4 px pad).
    const graze = setupLab('awm', 1000, 1080, 600);
    graze.shooter.position.y = 588;
    graze.shooter.previous.y = 588;
    graze.shooter.groundedOn = null;
    graze.sim.step(FIXED_STEP, new Map([[graze.shooter.config.id, { ...idleInput(), shootHeld: true }]]));
    const grazeHits = graze.sim.drainEvents().filter((event) => event.type === 'hit' && event.actorId === graze.target.config.id);
    expect(grazeHits.length).toBeGreaterThan(0);

    // Shooter at y = 578 (muzzle y = 535.5, 12.5 px above target head -> outside 4 px pad, must miss).
    const farMiss = setupLab('awm', 1000, 1080, 600);
    farMiss.shooter.position.y = 578;
    farMiss.shooter.previous.y = 578;
    farMiss.shooter.groundedOn = null;
    farMiss.sim.step(FIXED_STEP, new Map([[farMiss.shooter.config.id, { ...idleInput(), shootHeld: true }]]));
    const missHits = farMiss.sim.drainEvents().filter((event) => event.type === 'hit' && event.actorId === farMiss.target.config.id);
    expect(missHits.length).toBe(0);
  });
});
