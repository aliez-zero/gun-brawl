import { getWeapon, weaponMuzzle } from '../../../src/content/weapons';
import {
  ACTOR_HEIGHT,
  MOVEMENT,
  MUZZLE_SWEEP_INSET,
  SNIPER_HITBOX_MIN_SPEED,
  SNIPER_HITBOX_VERTICAL_PAD,
} from '../../../src/game/core/constants';
import { actorRect, addImpulse, segmentRect } from '../core/math';
import type { ActorInput, ActorState, BattleEvent, MatchState, Projectile, Vec2 } from '../../../src/game/core/types';
import { applyExplosionHits, ExplosionSystem } from './ExplosionSystem';
import { hasAmmo, revertToPistol, startReload, tickReload } from './WeaponSystem';

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function segmentPointClosest(from: Vec2, to: Vec2, point: Vec2): { fraction: number; distance: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lenSq = dx * dx + dy * dy;
  const fraction = lenSq <= 1e-12
    ? 0
    : clamp(((point.x - from.x) * dx + (point.y - from.y) * dy) / lenSq, 0, 1);
  const cx = from.x + dx * fraction;
  const cy = from.y + dy * fraction;
  return { fraction, distance: Math.hypot(point.x - cx, point.y - cy) };
}

function steerHoming(projectile: Projectile, actors: readonly ActorState[], dt: number): void {
  const homing = projectile.homing;
  if (!homing || homing.turnRate <= 0 || homing.acquireRadius <= 0) return;
  const speed = Math.hypot(projectile.velocity.x, projectile.velocity.y);
  if (speed <= 1e-8) return;
  let bestDist = Infinity;
  let bestTarget: Vec2 | null = null;
  for (const actor of actors) {
    if (actor.status !== 'alive' || actor.config.id === projectile.owner) continue;
    const target = { x: actor.position.x, y: actor.position.y - ACTOR_HEIGHT / 2 };
    const dist = Math.hypot(target.x - projectile.position.x, target.y - projectile.position.y);
    if (dist <= homing.acquireRadius && dist < bestDist) {
      bestDist = dist;
      bestTarget = target;
    }
  }
  if (!bestTarget) return;
  const desired = Math.atan2(bestTarget.y - projectile.position.y, bestTarget.x - projectile.position.x);
  const current = Math.atan2(projectile.velocity.y, projectile.velocity.x);
  let diff = desired - current;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const maxTurn = homing.turnRate * dt;
  const next = current + clamp(diff, -maxTurn, maxTurn);
  projectile.velocity = { x: Math.cos(next) * speed, y: Math.sin(next) * speed };
  projectile.direction = projectile.velocity.x < 0 ? -1 : 1;
}

export class CombatSystem {
  private nextProjectile = 0;
  private readonly explosions = new ExplosionSystem();

  update(state: MatchState, inputs: ReadonlyMap<string, ActorInput>, dt: number, events: BattleEvent[]): void {
    for (const actor of state.actors) {
      actor.fireCooldown = Math.max(0, actor.fireCooldown - dt);
      if (actor.status !== 'alive') { actor.spinUpElapsed = 0; continue; }
      tickReload(actor, dt);
      const input = inputs.get(actor.config.id);
      if (!input) { actor.spinUpElapsed = 0; continue; }
      if (input.reloadPressed && startReload(actor)) {
        events.push({ type: 'reload-start', actorId: actor.config.id, position: { ...actor.position }, weaponId: actor.weapon.definition.id });
      }
      const spinUpTime = actor.weapon.definition.spinUpTime;
      const hasSpinUp = spinUpTime !== undefined && spinUpTime > 1e-8;
      if (!input.shootHeld || actor.reloadRemaining > 1e-8 || !hasSpinUp) {
        actor.spinUpElapsed = 0;
      }
      if (!input.shootHeld || actor.reloadRemaining > 1e-8) continue;
      const spinUpBeforeShot = actor.spinUpElapsed ?? 0;
      if (hasSpinUp) {
        actor.spinUpElapsed = Math.min(spinUpTime, spinUpBeforeShot + dt);
      }
      if (actor.fireCooldown > 1e-8) continue;
      if (!hasAmmo(actor)) {
        actor.spinUpElapsed = 0;
        // Empty magazine: start a reload when reserve is available. Only a truly
        // depleted loadout reverts, and that frame never grants a free pistol shot.
        if (startReload(actor)) {
          events.push({ type: 'reload-start', actorId: actor.config.id, position: { ...actor.position }, weaponId: actor.weapon.definition.id });
          continue;
        }
        revertToPistol(actor);
        actor.fireCooldown = Math.max(actor.fireCooldown, getWeapon(actor.config.sidearm ?? 'pistol').interval);
        continue;
      }

      const weapon = actor.weapon.definition;
      const ammo = actor.weapon.ammoRemaining;
      actor.protectionRemaining = 0;
      const cadence = weapon.spinUpTime !== undefined && weapon.spinUpTime > 1e-8 && spinUpBeforeShot + 1e-8 < weapon.spinUpTime
        ? (weapon.spinUpInterval ?? weapon.interval)
        : weapon.interval;
      actor.fireCooldown = cadence;
      const muzzle = weaponMuzzle(weapon.id);
      const position = { x: actor.position.x + actor.facing * muzzle.x, y: actor.position.y + muzzle.y };
      const sweepOrigin = { x: actor.position.x + actor.facing * MUZZLE_SWEEP_INSET, y: position.y };
      const pellets = Math.max(1, Math.floor(weapon.pellets));
      for (let index = 0; index < pellets; index++) {
        const spread = pellets === 1 ? 0 : ((index / (pellets - 1)) * 2 - 1) * weapon.spreadRadians;
        state.projectiles.push({
          id: this.nextProjectile++, owner: actor.config.id, weaponId: weapon.id,
          position: { ...position }, previous: { ...position }, origin: { ...position }, sweepFrom: { ...sweepOrigin }, direction: actor.facing,
          velocity: {
            x: Math.cos(spread) * weapon.projectileSpeed * actor.facing,
            y: Math.sin(spread) * weapon.projectileSpeed,
          },
          impulse: { x: actor.facing * weapon.knockback, y: -weapon.knockback * 0.2 },
          distanceRemaining: weapon.range,
          maxRange: weapon.range,
          ...(weapon.rangeFalloffMin !== undefined ? { rangeFalloffMin: weapon.rangeFalloffMin } : {}),
          ...(weapon.explosion ? { explosion: { ...weapon.explosion } } : {}),
          ...(weapon.impulseCap ? { impulseCap: weapon.impulseCap } : {}),
          ...(weapon.homing ? { homing: { ...weapon.homing } } : {}),
        });
      }
      addImpulse(actor, -actor.facing * weapon.recoil, -(weapon.recoilY ?? 0));
      events.push({ type: 'shot', actorId: actor.config.id, position: { ...position }, weaponId: weapon.id });

      if (ammo !== null) {
        actor.weapon.ammoRemaining = ammo - 1;
        if (actor.weapon.ammoRemaining === 0) {
          if (actor.weapon.definition.infiniteReserve || actor.weapon.reserveRemaining > 0) {
            // Emptying the magazine starts the reload immediately, even if the
            // player releases fire on the last round.
            if (startReload(actor)) {
              events.push({ type: 'reload-start', actorId: actor.config.id, position: { ...actor.position }, weaponId: actor.weapon.definition.id });
            }
          } else {
            revertToPistol(actor);
            // Preserve cadence: a depleted SMG cannot chain into a pistol shot at 0.1 s.
            actor.fireCooldown = Math.max(actor.fireCooldown, getWeapon(actor.config.sidearm ?? 'pistol').interval);
          }
        }
      }
    }

    state.projectiles = state.projectiles.filter((projectile) => {
      projectile.previous = { ...projectile.position };
      steerHoming(projectile, state.actors, dt);
      const speed = Math.hypot(projectile.velocity.x, projectile.velocity.y);
      if (speed <= 1e-8) return false;
      const distance = Math.min(speed * dt, projectile.distanceRemaining);
      const sweepFrom = projectile.sweepFrom ?? projectile.position;
      projectile.sweepFrom = undefined;
      const to = {
        x: projectile.position.x + (projectile.velocity.x / speed) * distance,
        y: projectile.position.y + (projectile.velocity.y / speed) * distance,
      };
      let closest = Infinity;
      let target: ActorState | null = null;
      for (const platform of state.config.map.platforms) {
        if (platform.kind !== 'solid') continue;
        const hit = segmentRect(sweepFrom, to, platform);
        if (hit !== null && hit < closest) { closest = hit; target = null; }
      }
      const proximity = projectile.explosion?.proximityRadius;
      const verticalPad = speed >= SNIPER_HITBOX_MIN_SPEED && !projectile.explosion ? SNIPER_HITBOX_VERTICAL_PAD : 0;
      for (const actor of state.actors) {
        if (actor.status !== 'alive' || actor.config.id === projectile.owner) continue;
        const rect = actorRect(actor);
        if (verticalPad > 0) {
          rect.y -= verticalPad;
          rect.height += verticalPad * 2;
        }
        const hit = segmentRect(sweepFrom, to, rect);
        if (hit !== null && hit < closest) { closest = hit; target = actor; }
        if (proximity !== undefined && proximity > 1e-8) {
          const center = { x: actor.position.x, y: actor.position.y - ACTOR_HEIGHT / 2 };
          const { fraction, distance: proxDist } = segmentPointClosest(sweepFrom, to, center);
          if (proxDist <= proximity && fraction < closest) { closest = fraction; target = actor; }
        }
      }
      if (closest !== Infinity) {
        if (projectile.explosion) {
          const impact = {
            x: sweepFrom.x + (to.x - sweepFrom.x) * closest,
            y: sweepFrom.y + (to.y - sweepFrom.y) * closest,
          };
          this.explode(state, projectile, impact, events);
        } else if (target && target.protectionRemaining <= 0) {
          const maxRange = projectile.maxRange ?? 0;
          let falloff = 1;
          if (projectile.rangeFalloffMin !== undefined && maxRange > 1e-8) {
            const hitX = sweepFrom.x + (to.x - sweepFrom.x) * closest;
            const hitY = sweepFrom.y + (to.y - sweepFrom.y) * closest;
            const stepTraveled = distance > 1e-8
              ? clamp(
                ((hitX - projectile.position.x) * (to.x - projectile.position.x)
                  + (hitY - projectile.position.y) * (to.y - projectile.position.y)) / distance,
                0,
                distance,
              )
              : 0;
            const traveled = clamp(maxRange - projectile.distanceRemaining + stepTraveled, 0, maxRange);
            const frac = clamp(traveled / maxRange, 0, 1);
            falloff = 1 - (1 - clamp(projectile.rangeFalloffMin, 0.1, 1)) * frac;
          }
          const ix = projectile.impulse.x * falloff;
          const iy = projectile.impulse.y * falloff;
          addImpulse(
            target,
            ix,
            iy,
            projectile.impulseCap ?? Math.max(MOVEMENT.maxImpulse, Math.hypot(ix, iy)),
          );
          target.lastHit = { by: projectile.owner, at: state.elapsed };
          events.push({ type: 'hit', actorId: target.config.id, position: { ...target.position, y: target.position.y - 28 } });
        }
        return false;
      }
      projectile.position = to;
      projectile.distanceRemaining -= distance;
      if (projectile.distanceRemaining <= 1e-8) {
        if (projectile.explosion) this.explode(state, projectile, to, events);
        return false;
      }
      return true;
    });
  }

  private explode(state: MatchState, projectile: { owner: string; velocity: Vec2; explosion?: { radius: number; centerImpulse: number; edgeImpulse: number } }, center: Vec2, events: BattleEvent[]): void {
    if (!projectile.explosion) return;
    const request = {
      ownerId: projectile.owner,
      source: 'rocket' as const,
      center: { ...center },
      radius: projectile.explosion.radius,
      centerImpulse: projectile.explosion.centerImpulse,
      edgeImpulse: projectile.explosion.edgeImpulse,
      direction: { ...projectile.velocity },
    };
    const hits = this.explosions.resolve(state, request);
    applyExplosionHits(state, request, hits, events);
    events.push({
      type: 'explosion', source: 'rocket', ownerId: projectile.owner,
      position: { ...center }, radius: projectile.explosion.radius,
    });
  }
}
