import { describe, expect, it } from 'vitest';
import { createMatchConfig } from '../src/content/matches';
import type { WeaponId } from '../src/game/core/types';
import { BattleSimulation } from './reference/core/BattleSimulation';
import { groundActors } from './reference/core/groundActors';
import { FIXED_STEP } from '../src/game/core/constants';
import { idleInput } from '../src/game/core/types';
import { BASIC_PISTOL, getWeapon, weaponSustainedImpulse } from '../src/content/weapons';
import { equipWeapon } from './reference/systems/WeaponSystem';

const map = {
  id: 'knockback', name: 'knockback', width: 6000, height: 700,
  spawns: [{ x: 200, y: 500 }, { x: 800, y: 500 }],
  bounds: { left: -500, right: 6500, top: -500, bottom: 700 },
  platforms: [{ id: 'floor', x: 0, y: 500, width: 6000, height: 100, kind: 'solid' as const }],
};

/** One clean hit at `distance`, then 2.5 s of free movement; returns the push in px. */
function pushedDistance(id: WeaponId, distance = 150): number {
  const simulation = new BattleSimulation({ ...createMatchConfig('local-duel', 42), map, countdown: 0 });
  groundActors(simulation.state);
  simulation.step(FIXED_STEP, new Map());
  simulation.step(FIXED_STEP, new Map());
  const [shooter, target] = simulation.state.actors;
  shooter!.position = { x: 600, y: 500 };
  target!.position = { x: 600 + distance, y: 500 };
  shooter!.previous = { ...shooter!.position };
  target!.previous = { ...target!.position };
  shooter!.protectionRemaining = 0;
  target!.protectionRemaining = 0;
  equipWeapon(shooter!, id);
  const start = target!.position.x;
  simulation.step(FIXED_STEP, new Map([['p1', { ...idleInput(), shootHeld: true }]]));
  for (let frame = 0; frame < 150; frame++) simulation.step(FIXED_STEP, new Map());
  return Math.abs(target!.position.x - start);
}

const automatics = ['ump45', 'vector', 'uzi', 'm416', 'akm', 'scar-l'] as const;

function framesToPush(id: WeaponId): number {
  const simulation = new BattleSimulation({ ...createMatchConfig('local-duel', 42), map, countdown: 0 });
  groundActors(simulation.state);
  simulation.step(FIXED_STEP, new Map());
  simulation.step(FIXED_STEP, new Map());
  const [shooter, target] = simulation.state.actors;
  shooter!.position = { x: 600, y: 500 };
  target!.position = { x: 750, y: 500 };
  shooter!.previous = { ...shooter!.position };
  target!.previous = { ...target!.position };
  shooter!.protectionRemaining = 0;
  target!.protectionRemaining = 0;
  equipWeapon(shooter!, id);
  const start = target!.position.x;
  for (let frame = 0; frame < 240; frame++) {
    // Chase, but stop closing at 220 px so the shooter never walks past the
    // victim and ends up firing backwards.
    const gap = target!.position.x - shooter!.position.x;
    const inputs = new Map([
      ['p1', { ...idleInput(), shootHeld: true, moveX: (gap > 220 ? 1 : 0) as -1 | 0 | 1 }],
      ['p2', { ...idleInput(), moveX: -1 as const }],
    ]);
    simulation.step(FIXED_STEP, inputs);
    simulation.drainEvents();
    if (target!.position.x - start >= 640) return frame + 1;
  }
  return Infinity;
}

describe('sustained ring-out against a resisting target', () => {
  it('pushes a runner half a screen within two seconds but not faster than Gatling', () => {
    const gatlingFrames = framesToPush('gatling');
    for (const id of automatics) {
      const frames = framesToPush(id);
      expect(frames * FIXED_STEP, `${id} time to push 640px`).toBeLessThanOrEqual(2);
      expect(frames, `${id} vs gatling`).toBeGreaterThan(gatlingFrames);
    }
  });

  it('lets every SMG threaten a half-screen push in one magazine during intermittent moving fire', () => {
    // Simulates mutual strafing/jumping where only ~50% of bursts stay aligned (18 frames on, 14 frames off).
    for (const id of ['uzi', 'ump45', 'vector'] as const) {
      const simulation = new BattleSimulation({ ...createMatchConfig('local-duel', 42), map, countdown: 0 });
      groundActors(simulation.state);
      simulation.step(FIXED_STEP, new Map());
      simulation.step(FIXED_STEP, new Map());
      const [shooter, target] = simulation.state.actors;
      shooter!.position = { x: 600, y: 500 };
      target!.position = { x: 820, y: 500 };
      shooter!.previous = { ...shooter!.position };
      target!.previous = { ...target!.position };
      shooter!.protectionRemaining = 0;
      target!.protectionRemaining = 0;
      equipWeapon(shooter!, id);
      const start = target!.position.x;
      let peak = 0;
      for (let frame = 0; frame < 360; frame++) {
        if (shooter!.reloadRemaining > 0 || (shooter!.weapon.ammoRemaining ?? 0) === 0) break;
        const gap = target!.position.x - shooter!.position.x;
        const aligned = (frame % 32) < 18;
        simulation.step(FIXED_STEP, new Map([
          ['p1', { ...idleInput(), shootHeld: aligned, moveX: (gap > 260 ? 1 : 0) as -1 | 0 | 1 }],
          ['p2', { ...idleInput(), moveX: -1 as const }],
        ]));
        simulation.drainEvents();
        peak = Math.max(peak, target!.position.x - start);
      }
      expect(peak, `${id} one-mag moving push`).toBeGreaterThanOrEqual(640);
    }
  });

  it('keeps shotguns a close-range tool: nothing lands beyond their range', () => {
    // Point blank is now a one-trigger launch, so the trade-off has to be range.
    expect(pushedDistance('s1897', 80)).toBeGreaterThan(600);
    expect(pushedDistance('s1897', 500)).toBeLessThan(60);
    expect(pushedDistance('s686', 80)).toBeGreaterThan(600);
    expect(pushedDistance('s686', 500)).toBeLessThan(60);
  });
});

describe('weapon knockback tiers', () => {
  it('keeps the pistol as the 100–200 px baseline', () => {
    const pistol = pushedDistance('pistol');
    expect(pistol).toBeGreaterThan(100);
    expect(pistol).toBeLessThan(200);
  });

  it('orders single hits smg < pistol < rifle < sniper and rocket >= half-screen', () => {
    const uzi = pushedDistance('uzi');
    const m416 = pushedDistance('m416');
    const akm = pushedDistance('akm');
    const pistol = pushedDistance('pistol');
    const kar98k = pushedDistance('kar98k');
    const m24 = pushedDistance('m24');
    const awm = pushedDistance('awm');
    const rpg7 = pushedDistance('rpg7');
    const at4 = pushedDistance('at4');

    expect(pistol).toBeGreaterThan(uzi);
    expect(m416).toBeGreaterThan(pistol);
    expect(akm).toBeGreaterThan(m416);
    expect(kar98k).toBeGreaterThan(akm);
    expect(kar98k).toBeGreaterThanOrEqual(850);
    expect(m24).toBeGreaterThanOrEqual(1280);
    expect(awm).toBeGreaterThan(m24);
    expect(rpg7).toBeGreaterThanOrEqual(640);
    expect(at4).toBeGreaterThan(rpg7);
  });

  it('turns a shotgun blast into at least half-to-two-thirds screen launch with distance falloff', () => {
    // Close range pushes farther than far range, while far range still reaches >= 1/2 screen.
    const s686Close = pushedDistance('s686', 70);
    const s686Far = pushedDistance('s686', 195);
    const s1897Close = pushedDistance('s1897', 70);
    const s1897Far = pushedDistance('s1897', 190);
    const s12kClose = pushedDistance('s12k', 70);
    const s12kFar = pushedDistance('s12k', 185);

    expect(s686Close).toBeGreaterThan(s686Far);
    expect(s1897Close).toBeGreaterThan(s1897Far);
    expect(s12kClose).toBeGreaterThan(s12kFar);
    expect(s12kFar, 's12k min launch').toBeGreaterThanOrEqual(620);
    expect(s686Far, 's686 min launch').toBeGreaterThanOrEqual(700);
    expect(s1897Far, 's1897 min launch').toBeGreaterThanOrEqual(820);
    expect(s1897Close).toBeGreaterThan(s686Close);
    expect(s686Close).toBeGreaterThan(s12kClose);
  });

  it('lets heavy single shots finish at the ledge', () => {
    // Target starts at x=750 on a 1280-wide view, so >530 px leaves the screen.
    for (const id of ['m24', 'awm', 'rpg7', 'at4', 'rocket', 's686'] as const) {
      expect(750 + pushedDistance(id), `${id} ledge finish`).toBeGreaterThan(1280);
    }
  });

  it('trades single-hit push for sustained pressure', () => {
    const pressure = (id: WeaponId): number => weaponSustainedImpulse(getWeapon(id));
    const pistol = weaponSustainedImpulse(BASIC_PISTOL);
    for (const id of automatics) {
      expect(pressure(id), `${id} pressure`).toBeGreaterThan(2.9 * pistol);
    }
    for (const id of ['ump45', 'vector', 'uzi'] as const) {
      expect(getWeapon(id).knockback, `${id} per-shot`).toBeLessThan(BASIC_PISTOL.knockback);
    }
    for (const id of ['m416', 'scar-l', 'akm'] as const) {
      expect(getWeapon(id).knockback, `${id} per-shot`).toBeGreaterThan(BASIC_PISTOL.knockback);
      expect(getWeapon(id).knockback, `${id} below deagle`).toBeLessThan(getWeapon('deagle').knockback);
    }
    expect(getWeapon('awm').knockback).toBeGreaterThan(getWeapon('akm').knockback * 7);
    expect(pressure('akm')).toBeGreaterThan(pressure('m416'));
  });

  it('keeps ultimate weapons clearly above standard weapons in their roles', () => {
    const pressure = (id: WeaponId): number => weaponSustainedImpulse(getWeapon(id));
    for (const id of automatics) {
      expect(pressure('gatling'), `gatling pressure vs ${id}`).toBeGreaterThan(pressure(id));
    }
    expect(pushedDistance('cannon')).toBeGreaterThan(pushedDistance('awm') * 2);
    expect(pushedDistance('cannon')).toBeGreaterThan(3000);
    expect(pushedDistance('hellfire')).toBeGreaterThan(pushedDistance('at4'));
  });
});
