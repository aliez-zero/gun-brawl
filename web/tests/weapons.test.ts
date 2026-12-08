import { describe, expect, it } from 'vitest';
import { createMatchConfig } from '../src/content/matches';
import { BASIC_PISTOL, CANNON, GATLING, HELLFIRE, RIFLE, ROCKET, SHOTGUN, SMG, SNIPER, WEAPONS, createWeapon, getWeapon } from '../src/content/weapons';
import { BotController } from './reference/ai/BotController';
import { BattleSimulation } from './reference/core/BattleSimulation';
import { groundActors } from './reference/core/groundActors';
import { FIXED_STEP } from '../src/game/core/constants';
import { idleInput } from '../src/game/core/types';
import type { MapDefinition, MatchConfig } from '../src/game/core/types';
import { equipWeapon, hasAmmo, refillWeapon, revertToPistol } from './reference/systems/WeaponSystem';

function active(overrides: Partial<MatchConfig> = {}): BattleSimulation {
  const simulation = new BattleSimulation({ ...createMatchConfig('local-duel', 42), countdown: 0, ...overrides });
  groundActors(simulation.state);
  simulation.step(FIXED_STEP, new Map());
  simulation.step(FIXED_STEP, new Map());
  simulation.drainEvents();
  return simulation;
}

function fire(simulation: BattleSimulation): void {
  simulation.step(FIXED_STEP, new Map([['p1', { ...idleInput(), shootHeld: true }]]));
}

function flatMap(): MapDefinition {
  return {
    id: 'flat-test', name: '平地', width: 1600, height: 700,
    spawns: [{ x: 200, y: 500 }, { x: 800, y: 500 }],
    bounds: { left: -100, right: 1700, top: -300, bottom: 700 },
    platforms: [{ id: 'floor', x: 0, y: 500, width: 1600, height: 40, kind: 'solid' }],
  };
}

describe('T01 weapon registry and ammo', () => {
  it('registers nine usable weapon families and exposes legal switch / refill entries', () => {
    expect(Object.keys(WEAPONS).sort()).toEqual(['cannon', 'gatling', 'hellfire', 'pistol', 'rifle', 'rocket', 'shotgun', 'smg', 'sniper']);
    expect(createWeapon('smg').ammoRemaining).toBe(35);
    expect(createWeapon('smg').reserveRemaining).toBe(140);
    expect(createWeapon('gatling').ammoRemaining).toBe(300);
    expect(createWeapon('gatling').reserveRemaining).toBe(900);
    expect(createWeapon('hellfire').ammoRemaining).toBe(3);
    expect(createWeapon('hellfire').reserveRemaining).toBe(6);
    expect(getWeapon('rocket')).toBe(ROCKET);
    expect(ROCKET.explosion).toEqual({ radius: 230, centerImpulse: 2250, edgeImpulse: 1000, proximityRadius: 72 });

    const simulation = active();
    const actor = simulation.state.actors[0]!;
    equipWeapon(actor, 'sniper');
    expect(actor.weapon.definition).toBe(SNIPER);
    expect(actor.weapon.ammoRemaining).toBe(5);
    actor.weapon.ammoRemaining = 0;
    expect(hasAmmo(actor)).toBe(false);
    refillWeapon(actor);
    expect(actor.weapon.ammoRemaining).toBe(5);
    actor.fireCooldown = 0.42;
    revertToPistol(actor);
    expect(actor.weapon.definition).toBe(BASIC_PISTOL);
    expect(actor.fireCooldown).toBe(0.42);
    equipWeapon(actor, 'rocket');
    expect(actor.weapon.definition).toBe(ROCKET);
    expect(actor.weapon.ammoRemaining).toBe(1);
    equipWeapon(actor, 'cannon');
    expect(actor.weapon.definition).toBe(CANNON);
    expect(actor.weapon.ammoRemaining).toBe(3);
    expect(actor.weapon.reserveRemaining).toBe(6);
  });

  it('keeps the pistol reference and clear role tiers across standard and ultimate guns', () => {
    expect(SMG.knockback).toBeGreaterThanOrEqual(BASIC_PISTOL.knockback * 0.32);
    expect(SMG.knockback).toBeLessThanOrEqual(BASIC_PISTOL.knockback * 0.42);
    expect(RIFLE.knockback).toBeGreaterThanOrEqual(BASIC_PISTOL.knockback * 0.65);
    expect(RIFLE.knockback).toBeLessThanOrEqual(BASIC_PISTOL.knockback * 0.85);
    expect(SHOTGUN.knockback * SHOTGUN.pellets).toBeGreaterThan(BASIC_PISTOL.knockback);
    expect(SNIPER.knockback).toBeGreaterThan(BASIC_PISTOL.knockback);
    expect(ROCKET.explosion!.centerImpulse).toBeGreaterThan(BASIC_PISTOL.knockback);
    expect(GATLING.tier).toBe('ultimate');
    expect(CANNON.tier).toBe('ultimate');
    expect(HELLFIRE.tier).toBe('ultimate');
    expect(GATLING.interval).toBeLessThan(BASIC_PISTOL.interval);
    expect(CANNON.interval).toBeGreaterThan(BASIC_PISTOL.interval);
    expect(CANNON.knockback).toBeGreaterThan(BASIC_PISTOL.knockback * 20);
  });

  it('cannon launches a full stock in one clean hit', () => {
    const simulation = active({ map: flatMap() });
    const [shooter, target] = simulation.state.actors;
    shooter!.position = { x: 700, y: 500 };
    target!.position = { x: 800, y: 500 };
    shooter!.facing = 1;
    shooter!.protectionRemaining = 0;
    target!.protectionRemaining = 0;
    equipWeapon(shooter!, 'cannon');
    fire(simulation);
    let ringout = false;
    for (let frame = 0; frame < 120 && target!.stocks === 3; frame++) {
      simulation.step(FIXED_STEP, new Map());
      ringout ||= simulation.drainEvents().some((event) => event.type === 'ringout' && event.actorId === 'p2');
    }
    expect(ringout).toBe(true);
    expect(target!.stocks).toBe(2);
    expect(target!.status).toBe('respawning');
  });

  it('gatling fires much faster than the pistol after spin-up from a 300/900 loadout', () => {
    const simulation = active({ map: flatMap() });
    const shooter = simulation.state.actors[0]!;
    const target = simulation.state.actors[1]!;
    shooter.position = { x: 300, y: 500 };
    target.position = { x: 100, y: 500 };
    shooter.facing = 1;
    equipWeapon(shooter, 'gatling');
    for (let frame = 0; frame < 48; frame++) {
      simulation.step(FIXED_STEP, new Map([['p1', { ...idleInput(), shootHeld: true }]]));
    }
    expect(shooter.weapon.ammoRemaining).toBeLessThan(290);
    const gatlingRounds = simulation.state.projectiles.filter((projectile) => projectile.weaponId === 'gatling');
    expect(gatlingRounds.length, JSON.stringify({ ammo: shooter.weapon.ammoRemaining, cooldown: shooter.fireCooldown, rounds: simulation.state.projectiles.map((projectile) => projectile.weaponId) })).toBeGreaterThan(4);

  });

  it('keeps fractional cooldown so high-RPM SMGs fire faster than low-RPM ones', () => {
    const shots = (id: 'ump45' | 'uzi' | 'vector'): number => {
      const simulation = active({ map: flatMap() });
      const shooter = simulation.state.actors[0]!;
      equipWeapon(shooter, id);
      const before = shooter.weapon.ammoRemaining ?? 0;
      for (let frame = 0; frame < 30; frame++) {
        simulation.step(FIXED_STEP, new Map([['p1', { ...idleInput(), shootHeld: true }]]));
      }
      return before - (shooter.weapon.ammoRemaining ?? 0);
    };
    const ump = shots('ump45');
    const uzi = shots('uzi');
    const vector = shots('vector');
    expect(ump).toBeGreaterThanOrEqual(6);
    expect(uzi).toBeGreaterThanOrEqual(7);
    expect(vector).toBeGreaterThanOrEqual(9);
    expect(vector).toBeGreaterThan(uzi);
    expect(uzi).toBeGreaterThanOrEqual(ump);
  });

  it.each([
    ['smg', SMG, 34],
    ['rifle', RIFLE, 31],
    ['sniper', SNIPER, 4],
  ] as const)('fires one straight %s round and consumes exactly one ammo', (id, weapon, remaining) => {
    const simulation = active();
    const shooter = simulation.state.actors[0]!;
    shooter.position.x = 400;
    shooter.facing = 1;
    equipWeapon(shooter, id);
    fire(simulation);

    const rounds = simulation.state.projectiles.filter((projectile) => projectile.weaponId === id);
    expect(rounds).toHaveLength(1);
    expect(rounds[0]!.velocity).toEqual({ x: weapon.projectileSpeed, y: 0 });
    expect(rounds[0]!.impulse).toEqual({ x: weapon.knockback, y: -weapon.knockback * 0.2 });
    expect(shooter.weapon.ammoRemaining).toBe(remaining);
    expect(shooter.fireCooldown).toBeCloseTo(weapon.interval);
    expect(shooter.impulse.x).toBeCloseTo(-weapon.recoil);
    expect(simulation.drainEvents().filter((event) => event.type === 'shot')).toHaveLength(1);
  });

  it('fires five spread pellets for one shotgun trigger, not five ammo', () => {
    const simulation = active();
    const [shooter, target] = simulation.state.actors;
    shooter!.position.x = 400;
    shooter!.facing = 1;
    target!.position.x = 200;
    equipWeapon(shooter!, 'shotgun');
    fire(simulation);

    const pellets = simulation.state.projectiles.filter((projectile) => projectile.weaponId === 'shotgun');
    expect(pellets).toHaveLength(5);
    const angles = pellets.map((projectile) => Math.atan2(projectile.velocity.y, projectile.velocity.x) * 180 / Math.PI)
      .sort((a, b) => a - b);
    const spread = getWeapon('shotgun').spreadRadians * 180 / Math.PI;
    expect(angles[0]).toBeCloseTo(-spread);
    expect(angles[1]).toBeCloseTo(-spread / 2);
    expect(angles[2]).toBeCloseTo(0);
    expect(angles[3]).toBeCloseTo(spread / 2);
    expect(angles[4]).toBeCloseTo(spread);
    for (const pellet of pellets) expect(Math.hypot(pellet.velocity.x, pellet.velocity.y)).toBeCloseTo(getWeapon('shotgun').projectileSpeed);
    expect(shooter!.weapon.ammoRemaining).toBe(5);
    expect(shooter!.fireCooldown).toBeCloseTo(0.95);
    expect(shooter!.impulse.x).toBeCloseTo(-36);
    expect(simulation.drainEvents().filter((event) => event.type === 'shot')).toHaveLength(1);
  });

  it('reverts once after the last ammo and never inserts a same-frame pistol shot', () => {
    const simulation = active();
    const shooter = simulation.state.actors[0]!;
    shooter.position.x = 400;
    shooter.facing = 1;
    equipWeapon(shooter, 'shotgun');
    shooter.weapon.ammoRemaining = 1;
    shooter.weapon.reserveRemaining = 0;
    fire(simulation);

    expect(simulation.state.projectiles.filter((projectile) => projectile.weaponId === 'shotgun')).toHaveLength(5);
    expect(simulation.state.projectiles.filter((projectile) => projectile.weaponId === 'pistol')).toHaveLength(0);
    expect(shooter.weapon.definition).toBe(BASIC_PISTOL);
    expect(shooter.weapon.ammoRemaining).toBe(12);
    expect(shooter.fireCooldown).toBeCloseTo(0.95);

    // Hold fire through 45 frames (~0.75 s): the old shotgun cadence still blocks the pistol.
    for (let frame = 0; frame < 45; frame++) {
      simulation.step(FIXED_STEP, new Map([['p1', { ...idleInput(), shootHeld: true }]]));
    }
    expect(simulation.state.projectiles.filter((projectile) => projectile.weaponId === 'pistol')).toHaveLength(0);

    // After the 0.95 s shotgun cadence the pistol fires exactly once; a same-frame extra shot would make this two.
    for (let frame = 0; frame < 15; frame++) {
      simulation.step(FIXED_STEP, new Map([['p1', { ...idleInput(), shootHeld: true }]]));
    }
    expect(simulation.state.projectiles.filter((projectile) => projectile.weaponId === 'pistol')).toHaveLength(1);
  });

  it('rocket explodes on impact instead of applying a direct bullet hit', () => {
    const simulation = active({ map: flatMap() });
    const [shooter, target] = simulation.state.actors;
    shooter!.position = { x: 400, y: 500 };
    target!.position = { x: 470, y: 500 };
    shooter!.facing = 1;
    shooter!.protectionRemaining = 0;
    target!.protectionRemaining = 0;
    equipWeapon(shooter!, 'rocket');
    fire(simulation);
    for (let frame = 0; frame < 12 && simulation.state.projectiles.length > 0; frame++) {
      simulation.step(FIXED_STEP, new Map());
    }
    const events = simulation.drainEvents();

    expect(events.some((event) => event.type === 'explosion' && event.source === 'rocket')).toBe(true);
    expect(events.some((event) => event.type === 'hit' && event.actorId === 'p2')).toBe(true);
    expect(simulation.state.projectiles).toHaveLength(0);
    expect(target!.lastHit?.by).toBe('p1');
    expect(target!.impulse.x).toBeGreaterThan(0);
    expect(shooter!.weapon.ammoRemaining).toBe(0);
  });

  it('explodes at max range, keeps the frozen rocket profile after switching guns', () => {
    const simulation = active({ map: flatMap() });
    const [shooter, target] = simulation.state.actors;
    shooter!.position = { x: 300, y: 500 };
    target!.position = { x: 100, y: 500 };
    shooter!.facing = 1;
    shooter!.protectionRemaining = 0;
    target!.protectionRemaining = 0;
    equipWeapon(shooter!, 'rocket');
    fire(simulation);
    const rocket = simulation.state.projectiles.find((projectile) => projectile.weaponId === 'rocket')!;
    expect(rocket.explosion).toEqual({ radius: 230, centerImpulse: 2250, edgeImpulse: 1000, proximityRadius: 72 });

    // Switching to the pistol must not change the rocket already in flight.
    equipWeapon(shooter!, 'pistol');
    for (let frame = 0; frame < 100 && simulation.state.projectiles.length > 0; frame++) {
      simulation.step(FIXED_STEP, new Map());
    }
    const events = simulation.drainEvents();
    expect(events.some((event) => event.type === 'explosion' && event.source === 'rocket')).toBe(true);
    expect(events.some((event) => event.type === 'hit' && event.actorId === 'p2')).toBe(false);
    expect(simulation.state.projectiles).toHaveLength(0);
  });

  it('lets the bot read the equipped weapon range instead of a fixed pistol distance', () => {
    const simulation = new BattleSimulation({ ...createMatchConfig('duel-ai', 42), countdown: 0 });
    simulation.step(FIXED_STEP, new Map());
    simulation.step(FIXED_STEP, new Map());
    const bot = simulation.state.actors[1]!;
    const target = simulation.state.actors[0]!;
    bot.position.x = 300;
    bot.facing = 1;
    target.position.x = 850;
    target.position.y = bot.position.y;

    equipWeapon(bot, 'shotgun');
    expect(new BotController('hard', 1).sample(bot, simulation.state, FIXED_STEP).shootHeld).toBe(false);
    equipWeapon(bot, 'rifle');
    expect(new BotController('hard', 1).sample(bot, simulation.state, FIXED_STEP).shootHeld).toBe(true);
  });
});
