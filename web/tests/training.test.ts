import { describe, expect, it } from 'vitest';
import { createMatchConfig } from '../src/content/matches';
import { WEAPON_SLOTS } from '../src/content/weapons';
import { BattleSimulation } from './reference/core/BattleSimulation';
import { FIXED_STEP } from '../src/game/core/constants';
import { idleInput } from '../src/game/core/types';
import { TrainingSystem } from './reference/systems/TrainingSystem';
import { TRAINING_CATEGORIES, nextTrainingWeaponForSlot, renderArmoryDrawerContent, resolveTrainingCategory } from '../src/ui/training/TrainingDock';
import { TrainingTelemetry } from '../src/ui/training/TrainingTelemetry';

function training(): BattleSimulation {
  const simulation = new BattleSimulation({ ...createMatchConfig('training', 42), countdown: 0 });
  simulation.step(FIXED_STEP, new Map());
  simulation.step(FIXED_STEP, new Map());
  return simulation;
}

describe('T08 training hotbar', () => {
  it('maps 1-8 to the eight real definitions and refills the human player', () => {
    for (let slot = 1; slot <= WEAPON_SLOTS.length; slot++) {
      const simulation = training();
      const actor = simulation.state.actors[0]!;
      actor.weapon.ammoRemaining = 0;
      expect(simulation.selectTrainingWeapon(slot)).toBe(true);
      expect(actor.weapon.definition.id).toBe(WEAPON_SLOTS[slot - 1]);
      expect(actor.weapon.ammoRemaining).toBe(actor.weapon.definition.maxAmmo);
      expect(actor.weapon.reserveRemaining).toBe(actor.weapon.definition.reserveAmmo ?? 0);
    }
  });

  it('leaves the training dummy alone and rejects invalid slots', () => {
    const simulation = training();
    const [player, dummy] = simulation.state.actors;
    expect(simulation.selectTrainingWeapon(4)).toBe(true);
    expect(player!.weapon.definition.id).toBe('shotgun');
    expect(dummy!.weapon.definition.id).toBe('pistol');
    expect(simulation.selectTrainingWeapon(0)).toBe(false);
    expect(simulation.selectTrainingWeapon(10)).toBe(false);
  });

  it('is a no-op outside training mode', () => {
    const simulation = new BattleSimulation({ ...createMatchConfig('local-duel', 42), countdown: 0 });
    simulation.step(FIXED_STEP, new Map());
    simulation.step(FIXED_STEP, new Map());
    expect(simulation.selectTrainingWeapon(2)).toBe(false);
    expect(simulation.state.actors[0]!.weapon.definition.id).toBe('pistol');
  });

  it('advances movement, double jump and drop from real simulation input only', () => {
    const simulation = training();
    expect(simulation.state.training).toBeDefined();
    const move = new Map([['p1', { ...idleInput(), moveX: 1 as const }]]);
    for (let i = 0; i < 40; i++) simulation.step(FIXED_STEP, move);
    expect(simulation.state.training?.completed.move).toBe(true);

    const jump = new Map([['p1', { ...idleInput(), jumpPressed: true }]]);
    simulation.step(FIXED_STEP, jump);
    simulation.step(FIXED_STEP, new Map());
    simulation.step(FIXED_STEP, jump);
    expect(simulation.state.training?.completed['double-jump']).toBe(true);

    const dropSimulation = training();
    const drop = new Map([['p1', { ...idleInput(), dropPressed: true }]]);
    dropSimulation.step(FIXED_STEP, drop);
    expect(dropSimulation.state.training?.completed.drop).toBe(true);
  });

  it('marks hit, ringout and bomb only from matching events', () => {
    const simulation = training();
    const system = new TrainingSystem();
    const state = simulation.state;
    const at = { x: 600, y: 500 };
    state.actors.find((actor) => actor.config.id === 'dummy')!.protectionRemaining = 1;
    system.update(state, new Map(), FIXED_STEP, [{ type: 'hit', actorId: 'dummy', position: at }]);
    expect(system.state.completed.hit).toBe(false);
    state.actors.find((actor) => actor.config.id === 'dummy')!.protectionRemaining = 0;
    system.update(state, new Map(), FIXED_STEP, [{ type: 'hit', actorId: 'dummy', position: at }]);
    expect(system.state.completed.hit).toBe(true);
    system.update(state, new Map(), FIXED_STEP, [{ type: 'ringout', actorId: 'dummy', position: at, creditedTo: 'p1' }]);
    expect(system.state.completed.ringout).toBe(true);
    system.update(state, new Map(), FIXED_STEP, [{ type: 'bomb', actorId: 'p1', position: at, bombId: 1 }]);
    expect(system.state.completed.bomb).toBe(true);

    const invalid = new TrainingSystem();
    invalid.update(state, new Map(), FIXED_STEP, [{ type: 'hit', actorId: 'p1', position: at }]);
    expect(invalid.state.completed.hit).toBe(false);
  });

  it('resets hazards and positions without clearing completed tasks', () => {
    const simulation = training();
    const state = simulation.state;
    state.training!.completed.move = true;
    state.training!.completedTasks.push('move');
    state.bombs.push({ id: 1, owner: 'p1', position: { x: 1, y: 2 }, previous: { x: 1, y: 2 }, velocity: { x: 0, y: 0 }, fuseRemaining: 1, radius: 10 });
    state.drops.push({ id: 2, weaponId: 'rifle', position: { x: 1, y: 2 }, state: 'active', timer: 4, warning: false });
    state.projectiles.push({ id: 3, owner: 'p1', weaponId: 'pistol', position: { x: 1, y: 2 }, previous: { x: 1, y: 2 }, direction: 1, velocity: { x: 10, y: 0 }, impulse: { x: 10, y: 0 }, distanceRemaining: 10 });
    expect(simulation.resetTraining()).toBe(true);
    expect(state.projectiles).toHaveLength(0);
    expect(state.bombs).toHaveLength(0);
    expect(state.drops).toHaveLength(0);
    expect(state.phase).toBe('countdown');
    expect(state.actors[0]!.position).toEqual(state.config.map.spawns[0]);
    simulation.setDummyMoving(false);
    expect(simulation.state.training?.dummyMoving).toBe(false);
    expect(simulation.state.training?.completedTasks).toContain('move');
    expect(simulation.resetTraining()).toBe(true);
  });

  it('refills ammo/bombs and clears fire cooldown on weapon switch and training reset', () => {
    const simulation = training();
    const player = simulation.state.actors[0]!;
    expect(simulation.selectTrainingWeapon('awm')).toBe(true);
    player.weapon.ammoRemaining = 1;
    player.weapon.reserveRemaining = 0;
    player.fireCooldown = 1.2;
    player.bombsRemaining = 0;

    // 切换任意型号立即满弹、满炸弹、清冷却
    expect(simulation.selectTrainingWeapon('m72')).toBe(true);
    expect(player.weapon.definition.id).toBe('m72');
    expect(player.weapon.ammoRemaining).toBe(1);
    expect(player.weapon.reserveRemaining).toBe(7);
    expect(player.fireCooldown).toBe(0);
    expect(player.bombsRemaining).toBeGreaterThan(0);

    // 打空后重置训练场，保留当前武器并补满弹匣和备弹
    player.weapon.ammoRemaining = 0;
    player.weapon.reserveRemaining = 0;
    expect(simulation.resetTraining()).toBe(true);
    expect(player.weapon.definition.id).toBe('m72');
    expect(player.weapon.ammoRemaining).toBe(1);
    expect(player.weapon.reserveRemaining).toBe(7);
  });

  it('exposes all 21 concrete weapons across 9 training dock categories and tracks knockback distance', () => {
    expect(TRAINING_CATEGORIES).toHaveLength(9);
    const totalModels = TRAINING_CATEGORIES.reduce((sum, category) => sum + category.models.length, 0);
    expect(totalModels).toBe(21);
    expect(resolveTrainingCategory('m72').family).toBe('rocket');
    expect(resolveTrainingCategory('hellfire').ultimate).toBe(true);

    // 数字键 1-9 首次切中品具体型号，连按同键循环切换该类下/中/上品
    expect(nextTrainingWeaponForSlot(4, 'pistol')).toBe('s686');
    expect(nextTrainingWeaponForSlot(4, 's686')).toBe('s1897');
    expect(nextTrainingWeaponForSlot(4, 's1897')).toBe('s12k');
    expect(nextTrainingWeaponForSlot(4, 's12k')).toBe('s686');
    expect(nextTrainingWeaponForSlot(6, 'pistol')).toBe('rpg7');
    expect(nextTrainingWeaponForSlot(6, 'rpg7')).toBe('at4');
    expect(nextTrainingWeaponForSlot(6, 'at4')).toBe('m72');
    expect(nextTrainingWeaponForSlot(9, 'pistol')).toBe('hellfire');
    expect(nextTrainingWeaponForSlot(10, 'pistol')).toBeNull();

    const simulation = training();
    simulation.setDummyMoving(false);
    const [player, dummy] = simulation.state.actors;
    player!.position = { x: 400, y: 620 };
    dummy!.position = { x: 600, y: 620 };
    player!.facing = 1;
    player!.protectionRemaining = 0;
    dummy!.protectionRemaining = 0;

    const telemetry = new TrainingTelemetry();
    telemetry.observe(simulation.state);
    simulation.selectTrainingWeapon('pistol');
    simulation.step(FIXED_STEP, new Map([['p1', { ...idleInput(), shootHeld: true }]]));
    for (let i = 0; i < 60; i++) {
      simulation.step(FIXED_STEP, new Map());
      telemetry.observe(simulation.state);
    }
    const afterPistol = telemetry.snapshot();
    expect(afterPistol.hits).toBeGreaterThanOrEqual(1);
    expect(afterPistol.bestPushPx).toBeGreaterThan(80);

    // 切换武器自动重置该武器推距记录
    simulation.selectTrainingWeapon('kar98k');
    const afterSwitch = telemetry.observe(simulation.state);
    expect(afterSwitch.weaponId).toBe('kar98k');
    expect(afterSwitch.bestPushPx).toBe(0);

    // 训练模式下假人进入 respawning 也应准确计为一次击出（兼容服务端不递增 falls 的行为）
    dummy!.status = 'respawning';
    const afterRingout = telemetry.observe(simulation.state);
    expect(afterRingout.ringouts).toBe(1);

    // 军械库抽屉应列出全部 21 把具体武器卡片
    const drawerHtml = renderArmoryDrawerContent('awm');
    const cardCount = (drawerHtml.match(/data-action="armory-pick"/g) ?? []).length;
    expect(cardCount).toBe(21);
  });

  it('accumulates every hit event during rapid bursts even when snapshots omit lastHit', () => {
    const simulation = training();
    simulation.setDummyMoving(false);
    const [player, dummy] = simulation.state.actors;
    player!.position = { x: 400, y: 620 };
    dummy!.position = { x: 580, y: 620 };
    player!.facing = 1;
    player!.protectionRemaining = 0;
    dummy!.protectionRemaining = 0;
    simulation.selectTrainingWeapon('vector');

    const telemetry = new TrainingTelemetry();
    telemetry.observe(simulation.state);
    for (let i = 0; i < 24; i++) {
      simulation.step(FIXED_STEP, new Map([['p1', { ...idleInput(), shootHeld: true }]]));
      dummy!.lastHit = null; // 模拟联机快照不携带 lastHit
      telemetry.observeEvents(simulation.drainEvents(), simulation.state);
      telemetry.observe(simulation.state);
    }
    expect(telemetry.snapshot().hits).toBeGreaterThanOrEqual(5);
  });
});
