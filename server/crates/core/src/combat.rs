//! Weapons, firing, projectiles and explosions.
//!
//! Port of `WeaponSystem.ts`, `CombatSystem.ts` and `ExplosionSystem.ts`. The
//! systems stay as free functions over `MatchState` so the room loop owns all
//! mutable state and can reuse buffers.

use crate::constants::{
    ACTOR_HEIGHT, ACTOR_WIDTH, MOVEMENT, MUZZLE_SWEEP_INSET, ROCKET_SELF_IMPULSE_SCALE,
    SNIPER_HITBOX_MIN_SPEED, SNIPER_HITBOX_VERTICAL_PAD,
};
use crate::hex::{
    fire_interval_scale, has_hex, incoming_knockback_scale, is_final_mag_round, longshot_scale,
    on_reload_complete, outgoing_knockback_scale, projectile_speed_scale, recoil_scale,
    reload_time_scale, HexId,
};
use crate::math::{
    actor_rect, add_impulse, atan2, clamp, cos, hypot, segment_point_closest, segment_rect, sin,
};
use crate::types::{
    ActorState, ActorStatus, BattleEvent, ExplosionProfile, ExplosionRequest, ExplosionSource,
    InputTable, MapDef, MatchState, PlatformKind, Projectile, Vec2, WeaponDef, WeaponId,
    WeaponInstance,
};

pub fn has_ammo(actor: &ActorState) -> bool {
    actor.weapon.ammo.is_none_or(|ammo| ammo > 0)
}

pub fn can_reload(actor: &ActorState, definition: &WeaponDef) -> bool {
    match (definition.max_ammo, actor.weapon.ammo) {
        (Some(maximum), Some(magazine)) => {
            magazine < maximum as i32
                && (definition.infinite_reserve || actor.weapon.reserve > 0)
                && actor.reload_remaining <= 1e-8
        }
        _ => false,
    }
}

pub fn finish_reload(actor: &mut ActorState, definition: &WeaponDef) {
    let (Some(maximum), Some(magazine)) = (definition.max_ammo, actor.weapon.ammo) else {
        actor.reload_remaining = 0.0;
        return;
    };
    if definition.infinite_reserve {
        actor.weapon.ammo = Some(maximum as i32);
        actor.reload_remaining = 0.0;
        return;
    }
    let missing = (maximum as i32 - magazine).max(0);
    let loaded = missing.min(actor.weapon.reserve);
    actor.weapon.ammo = Some(magazine + loaded);
    actor.weapon.reserve -= loaded;
    actor.reload_remaining = 0.0;
}

pub fn start_reload(actor: &mut ActorState, definition: &WeaponDef) -> bool {
    if !can_reload(actor, definition) {
        return false;
    }
    actor.spin_up_elapsed = 0.0;
    let time = definition.reload_time.unwrap_or(1.5) * reload_time_scale(actor);
    actor.reload_remaining = time.max(0.0);
    if actor.reload_remaining <= 1e-8 {
        finish_reload(actor, definition);
    }
    true
}

/// Advances reload timer and returns `true` on the exact frame a reload completes.
pub fn tick_reload(actor: &mut ActorState, definition: &WeaponDef, dt: f64) -> bool {
    if actor.reload_remaining <= 1e-8 {
        return false;
    }
    actor.reload_remaining = (actor.reload_remaining - dt).max(0.0);
    if actor.reload_remaining <= 1e-8 {
        finish_reload(actor, definition);
        return true;
    }
    false
}

pub fn equip_weapon(actor: &mut ActorState, weapon: WeaponId, definition: &WeaponDef) {
    actor.weapon = WeaponInstance {
        weapon,
        ammo: definition.max_ammo.map(i32::from),
        reserve: definition.reserve_ammo.unwrap_or(0) as i32,
    };
    actor.reload_remaining = 0.0;
    actor.spin_up_elapsed = 0.0;
}

pub fn refill_weapon(actor: &mut ActorState, definition: &WeaponDef) {
    actor.weapon.ammo = definition.max_ammo.map(i32::from);
    actor.weapon.reserve = definition.reserve_ammo.unwrap_or(0) as i32;
    actor.reload_remaining = 0.0;
    actor.spin_up_elapsed = 0.0;
}

pub fn revert_to_pistol(actor: &mut ActorState, pistol: WeaponId, definition: &WeaponDef) {
    equip_weapon(actor, pistol, definition);
}

fn explosion_target(actor: &ActorState) -> Vec2 {
    Vec2 {
        x: actor.position.x,
        y: actor.position.y - ACTOR_HEIGHT / 2.0,
    }
}

fn explosion_center_on_segment(from: Vec2, to: Vec2, fraction: f64) -> Vec2 {
    Vec2 {
        x: from.x + (to.x - from.x) * fraction,
        y: from.y + (to.y - from.y) * fraction,
    }
}

/// Shared by bombs and rockets: reads state, returns the impulses to apply.
pub fn resolve_explosion(
    map: &MapDef,
    actors: &[ActorState],
    request: &ExplosionRequest,
) -> Vec<(u8, Vec2)> {
    let mut hits = Vec::with_capacity(4);
    for actor in actors {
        if actor.status != ActorStatus::Alive || actor.protection_remaining > 0.0 {
            continue;
        }
        let target = explosion_target(actor);
        let dx = target.x - request.center.x;
        let dy = target.y - request.center.y;
        let distance = hypot(dx, dy);
        if distance > request.radius + 1e-8 {
            continue;
        }
        if blocked(map, request.center, target) {
            continue;
        }
        let t = if request.radius <= 1e-8 {
            0.0
        } else {
            (distance / request.radius).min(1.0)
        };
        let is_owner = actor.config.id == request.owner;
        if request.source == ExplosionSource::Hex && is_owner {
            continue;
        }
        let mut magnitude =
            request.center_impulse + (request.edge_impulse - request.center_impulse) * t;
        if request.source == ExplosionSource::Rocket && is_owner {
            magnitude *= ROCKET_SELF_IMPULSE_SCALE;
        }
        magnitude *=
            incoming_knockback_scale(actor, request.source == ExplosionSource::Bomb && is_owner);
        let mut direction = if distance <= 1e-8 {
            Vec2 { x: 0.0, y: -1.0 }
        } else {
            Vec2 {
                x: dx / distance,
                y: dy / distance,
            }
        };
        if !is_owner {
            if let Some(direction_hint) = request.direction {
                if distance <= ACTOR_WIDTH {
                    let length = hypot(direction_hint.x, direction_hint.y);
                    if length > 1e-8 {
                        direction = Vec2 {
                            x: direction_hint.x / length,
                            y: direction_hint.y / length,
                        };
                    }
                }
            }
        }
        hits.push((
            actor.config.id,
            Vec2 {
                x: direction.x * magnitude,
                y: direction.y * magnitude,
            },
        ));
    }
    hits
}

fn blocked(map: &MapDef, from: Vec2, to: Vec2) -> bool {
    map.platforms
        .iter()
        .filter(|platform| platform.kind == PlatformKind::Solid)
        .any(|platform| segment_rect(from, to, platform.rect()).is_some())
}

pub fn apply_explosion_hits(
    actors: &mut [ActorState],
    elapsed: f64,
    request: &ExplosionRequest,
    hits: &[(u8, Vec2)],
    events: &mut Vec<BattleEvent>,
) {
    for (actor_id, impulse) in hits {
        let Some(actor) = actors.iter_mut().find(|actor| actor.config.id == *actor_id) else {
            continue;
        };
        if actor.status != ActorStatus::Alive || actor.protection_remaining > 0.0 {
            continue;
        }
        let cap = MOVEMENT.max_impulse.max(hypot(impulse.x, impulse.y));
        add_impulse(actor, impulse.x, impulse.y, cap);
        if actor.config.id != request.owner {
            actor.last_hit = Some(crate::types::LastHit {
                by: request.owner,
                at: elapsed,
            });
        }
        events.push(BattleEvent::Hit {
            actor: actor.config.id,
            position: Vec2 {
                x: actor.position.x,
                y: actor.position.y - 28.0,
            },
        });
    }
}

#[allow(clippy::too_many_arguments)]
fn explode_at(
    map: &MapDef,
    actors: &mut [ActorState],
    elapsed: f64,
    owner: u8,
    center: Vec2,
    profile: ExplosionProfile,
    direction: Option<Vec2>,
    events: &mut Vec<BattleEvent>,
) {
    let request = ExplosionRequest {
        owner,
        source: ExplosionSource::Rocket,
        center,
        radius: profile.radius,
        center_impulse: profile.center_impulse,
        edge_impulse: profile.edge_impulse,
        direction,
    };
    let hits = resolve_explosion(map, actors, &request);
    apply_explosion_hits(actors, elapsed, &request, &hits, events);
    events.push(BattleEvent::Explosion {
        source: ExplosionSource::Rocket,
        owner,
        position: center,
        radius: profile.radius,
    });
}

pub fn update_combat(
    state: &mut MatchState,
    inputs: &InputTable,
    dt: f64,
    events: &mut Vec<BattleEvent>,
    next_projectile: &mut u32,
) {
    let MatchState {
        config,
        actors,
        projectiles,
        elapsed,
        ..
    } = state;
    let weapons = &config.weapons;
    let default_pistol = config.pistol;

    let mut completed_reloads: Vec<usize> = Vec::new();
    for (index, actor) in actors.iter_mut().enumerate() {
        actor.fire_cooldown = (actor.fire_cooldown - dt).max(0.0);
        if actor.status != ActorStatus::Alive {
            actor.spin_up_elapsed = 0.0;
            continue;
        }
        let sidearm = actor.config.sidearm.unwrap_or(default_pistol);
        let sidearm_interval = weapons[sidearm as usize].interval;
        let definition = &weapons[actor.weapon.weapon as usize];
        if tick_reload(actor, definition, dt) {
            completed_reloads.push(index);
        }
        let Some(input) = inputs.get(index).copied().flatten() else {
            actor.spin_up_elapsed = 0.0;
            continue;
        };
        if input.reload_pressed && start_reload(actor, definition) {
            events.push(BattleEvent::ReloadStart {
                actor: actor.config.id,
                position: actor.position,
                weapon: actor.weapon.weapon,
            });
        }
        let spinning_weapon = definition.spin_up_time.filter(|time| *time > 1e-8);
        if !input.shoot_held || actor.reload_remaining > 1e-8 || spinning_weapon.is_none() {
            actor.spin_up_elapsed = 0.0;
        }
        if !input.shoot_held || actor.reload_remaining > 1e-8 {
            continue;
        }
        let spin_up_before_shot = actor.spin_up_elapsed;
        if let Some(spin_up) = spinning_weapon {
            actor.spin_up_elapsed = (actor.spin_up_elapsed + dt).min(spin_up);
        }
        if actor.fire_cooldown > 1e-8 {
            continue;
        }
        if !has_ammo(actor) {
            actor.spin_up_elapsed = 0.0;
            if start_reload(actor, definition) {
                events.push(BattleEvent::ReloadStart {
                    actor: actor.config.id,
                    position: actor.position,
                    weapon: actor.weapon.weapon,
                });
                continue;
            }
            revert_to_pistol(actor, sidearm, &weapons[sidearm as usize]);
            actor.fire_cooldown = actor.fire_cooldown.max(sidearm_interval);
            continue;
        }

        let weapon_id = actor.weapon.weapon;
        let weapon = &weapons[weapon_id as usize];
        let ammo = actor.weapon.ammo;
        actor.protection_remaining = 0.0;
        let cadence = match weapon.spin_up_time {
            Some(spin_up) if spin_up > 1e-8 && spin_up_before_shot + 1e-8 < spin_up => {
                weapon.spin_up_interval.unwrap_or(weapon.interval)
            }
            _ => weapon.interval,
        } * fire_interval_scale(actor);
        actor.fire_cooldown = cadence;
        let final_round = is_final_mag_round(ammo, weapon.max_ammo);
        let empowered = final_round && has_hex(actor, HexId::LastMagSurge);
        let grow_longshot = has_hex(actor, HexId::LongshotGrow);
        let speed_mult = projectile_speed_scale(actor);
        let kb_mult = outgoing_knockback_scale(actor, final_round);
        let recoil_mult = recoil_scale(actor);
        let scaled_explosion = weapon.explosion.map(|profile| {
            if (kb_mult - 1.0).abs() <= 1e-9 {
                profile
            } else {
                ExplosionProfile {
                    center_impulse: profile.center_impulse * kb_mult,
                    edge_impulse: profile.edge_impulse * kb_mult,
                    ..profile
                }
            }
        });
        let scaled_cap = weapon.impulse_cap.map(|cap| {
            if (kb_mult - 1.0).abs() <= 1e-9 {
                cap
            } else {
                cap * kb_mult.max(1.0)
            }
        });
        let muzzle = weapon.muzzle;
        let position = Vec2 {
            x: actor.position.x + actor.facing as f64 * muzzle.x,
            y: actor.position.y + muzzle.y,
        };
        let sweep_origin = Vec2 {
            x: actor.position.x + actor.facing as f64 * MUZZLE_SWEEP_INSET,
            y: position.y,
        };
        let pellets = weapon.pellets.max(1);
        for pellet in 0..pellets {
            let spread = if pellets == 1 {
                0.0
            } else {
                ((pellet as f64 / (pellets - 1) as f64) * 2.0 - 1.0) * weapon.spread_radians
            };
            let direction = actor.facing as f64;
            let projectile_speed = weapon.projectile_speed * speed_mult;
            let knockback = weapon.knockback * kb_mult;
            projectiles.push(Projectile {
                id: *next_projectile,
                owner: actor.config.id,
                weapon: weapon_id,
                position,
                previous: position,
                origin: Some(position),
                sweep_from: Some(sweep_origin),
                direction: actor.facing,
                velocity: Vec2 {
                    x: cos(spread) * projectile_speed * direction,
                    y: sin(spread) * projectile_speed,
                },
                impulse: Vec2 {
                    x: direction * knockback,
                    y: -knockback * 0.2,
                },
                distance_remaining: weapon.range,
                max_range: weapon.range,
                range_falloff_min: weapon.range_falloff_min,
                explosion: scaled_explosion,
                impulse_cap: scaled_cap,
                homing: weapon.homing,
                empowered,
                grow_longshot,
            });
            *next_projectile += 1;
        }
        add_impulse(
            actor,
            -(actor.facing as f64) * weapon.recoil * recoil_mult,
            -(weapon.recoil_y.unwrap_or(0.0) * recoil_mult),
            MOVEMENT.max_impulse,
        );
        events.push(BattleEvent::Shot {
            actor: actor.config.id,
            position,
            weapon: weapon_id,
        });

        if let Some(remaining) = ammo {
            actor.weapon.ammo = Some(remaining - 1);
            if actor.weapon.ammo == Some(0) {
                let current = actor.weapon.weapon;
                let current_def = &weapons[current as usize];
                if current_def.infinite_reserve || actor.weapon.reserve > 0 {
                    if start_reload(actor, current_def) {
                        events.push(BattleEvent::ReloadStart {
                            actor: actor.config.id,
                            position: actor.position,
                            weapon: current,
                        });
                    }
                } else {
                    revert_to_pistol(actor, sidearm, &weapons[sidearm as usize]);
                    actor.fire_cooldown = actor.fire_cooldown.max(sidearm_interval);
                }
            }
        }
    }

    for reloaded_index in completed_reloads {
        on_reload_complete(&config.map, actors, reloaded_index, *elapsed, events);
    }

    update_projectiles(config, actors, projectiles, *elapsed, dt, events);
}

fn steer_homing(projectile: &mut Projectile, actors: &[ActorState], dt: f64) {
    let Some(homing) = projectile.homing else {
        return;
    };
    let speed = hypot(projectile.velocity.x, projectile.velocity.y);
    if speed <= 1e-8 || homing.turn_rate <= 0.0 || homing.acquire_radius <= 0.0 {
        return;
    }
    let mut nearest: Option<(f64, Vec2)> = None;
    for actor in actors {
        if actor.status != ActorStatus::Alive || actor.config.id == projectile.owner {
            continue;
        }
        let target = explosion_target(actor);
        let dist = hypot(
            target.x - projectile.position.x,
            target.y - projectile.position.y,
        );
        if dist <= homing.acquire_radius && nearest.is_none_or(|(best, _)| dist < best) {
            nearest = Some((dist, target));
        }
    }
    let Some((_, target)) = nearest else {
        return;
    };
    let desired = atan2(
        target.y - projectile.position.y,
        target.x - projectile.position.x,
    );
    let current = atan2(projectile.velocity.y, projectile.velocity.x);
    let mut diff = desired - current;
    while diff > std::f64::consts::PI {
        diff -= 2.0 * std::f64::consts::PI;
    }
    while diff < -std::f64::consts::PI {
        diff += 2.0 * std::f64::consts::PI;
    }
    let max_turn = homing.turn_rate * dt;
    let next = current + clamp(diff, -max_turn, max_turn);
    projectile.velocity = Vec2 {
        x: cos(next) * speed,
        y: sin(next) * speed,
    };
    projectile.direction = if projectile.velocity.x < 0.0 { -1 } else { 1 };
}

fn update_projectiles(
    config: &crate::types::MatchConfig,
    actors: &mut [ActorState],
    projectiles: &mut Vec<Projectile>,
    elapsed: f64,
    dt: f64,
    events: &mut Vec<BattleEvent>,
) {
    let map = &config.map;
    let mut write = 0usize;
    for read in 0..projectiles.len() {
        let keep = {
            let projectile = &mut projectiles[read];
            projectile.previous = projectile.position;
            steer_homing(projectile, actors, dt);
            let speed = hypot(projectile.velocity.x, projectile.velocity.y);
            if speed <= 1e-8 {
                false
            } else {
                let distance = (speed * dt).min(projectile.distance_remaining);
                let sweep_from = projectile.sweep_from.take().unwrap_or(projectile.position);
                let to = Vec2 {
                    x: projectile.position.x + (projectile.velocity.x / speed) * distance,
                    y: projectile.position.y + (projectile.velocity.y / speed) * distance,
                };
                let mut closest = f64::INFINITY;
                let mut target: Option<usize> = None;
                for platform in &map.platforms {
                    if platform.kind != PlatformKind::Solid {
                        continue;
                    }
                    if let Some(hit) = segment_rect(sweep_from, to, platform.rect()) {
                        if hit < closest {
                            closest = hit;
                            target = None;
                        }
                    }
                }
                let proximity = projectile
                    .explosion
                    .and_then(|profile| profile.proximity_radius)
                    .filter(|radius| *radius > 1e-8);
                let vertical_pad =
                    if speed >= SNIPER_HITBOX_MIN_SPEED && projectile.explosion.is_none() {
                        SNIPER_HITBOX_VERTICAL_PAD
                    } else {
                        0.0
                    };
                for (index, actor) in actors.iter().enumerate() {
                    if actor.status != ActorStatus::Alive || actor.config.id == projectile.owner {
                        continue;
                    }
                    let mut rect = actor_rect(actor);
                    if vertical_pad > 0.0 {
                        rect.y -= vertical_pad;
                        rect.height += vertical_pad * 2.0;
                    }
                    if let Some(hit) = segment_rect(sweep_from, to, rect) {
                        if hit < closest {
                            closest = hit;
                            target = Some(index);
                        }
                    }
                    if let Some(radius) = proximity {
                        let (frac, dist) =
                            segment_point_closest(sweep_from, to, explosion_target(actor));
                        if dist <= radius && frac < closest {
                            closest = frac;
                            target = Some(index);
                        }
                    }
                }

                if closest.is_finite() {
                    if let Some(profile) = projectile.explosion {
                        let impact = explosion_center_on_segment(sweep_from, to, closest);
                        let owner = projectile.owner;
                        let direction = Some(projectile.velocity);
                        explode_at(
                            map, actors, elapsed, owner, impact, profile, direction, events,
                        );
                    } else if let Some(index) = target {
                        let target_actor = &mut actors[index];
                        if target_actor.protection_remaining <= 0.0 {
                            let traveled = if projectile.range_falloff_min.is_some()
                                || projectile.grow_longshot
                            {
                                let hit_x = sweep_from.x + (to.x - sweep_from.x) * closest;
                                let hit_y = sweep_from.y + (to.y - sweep_from.y) * closest;
                                let step_traveled = if distance > 1e-8 {
                                    clamp(
                                        ((hit_x - projectile.position.x)
                                            * (to.x - projectile.position.x)
                                            + (hit_y - projectile.position.y)
                                                * (to.y - projectile.position.y))
                                            / distance,
                                        0.0,
                                        distance,
                                    )
                                } else {
                                    0.0
                                };
                                clamp(
                                    projectile.max_range - projectile.distance_remaining
                                        + step_traveled,
                                    0.0,
                                    projectile.max_range,
                                )
                            } else {
                                0.0
                            };
                            let falloff = match projectile.range_falloff_min {
                                Some(min_scale) if projectile.max_range > 1e-8 => {
                                    let frac = clamp(traveled / projectile.max_range, 0.0, 1.0);
                                    1.0 - (1.0 - clamp(min_scale, 0.1, 1.0)) * frac
                                }
                                _ => 1.0,
                            };
                            let grow = if projectile.grow_longshot {
                                longshot_scale(traveled)
                            } else {
                                1.0
                            };
                            let incoming = incoming_knockback_scale(target_actor, false);
                            let total_scale = falloff * grow * incoming;
                            let ix = projectile.impulse.x * total_scale;
                            let iy = projectile.impulse.y * total_scale;
                            let cap = projectile
                                .impulse_cap
                                .map(|base| base * grow.max(1.0) * incoming.max(1.0))
                                .unwrap_or_else(|| MOVEMENT.max_impulse.max(hypot(ix, iy)));
                            add_impulse(target_actor, ix, iy, cap);
                            target_actor.last_hit = Some(crate::types::LastHit {
                                by: projectile.owner,
                                at: elapsed,
                            });
                            events.push(BattleEvent::Hit {
                                actor: target_actor.config.id,
                                position: Vec2 {
                                    x: target_actor.position.x,
                                    y: target_actor.position.y - 28.0,
                                },
                            });
                        }
                    }
                    false
                } else {
                    projectiles[read].position = to;
                    projectiles[read].distance_remaining -= distance;
                    if projectiles[read].distance_remaining <= 1e-8 {
                        if let Some(profile) = projectiles[read].explosion {
                            let owner = projectiles[read].owner;
                            let direction = Some(projectiles[read].velocity);
                            explode_at(map, actors, elapsed, owner, to, profile, direction, events);
                        }
                        false
                    } else {
                        true
                    }
                }
            }
        };
        if keep {
            if write != read {
                projectiles.swap(write, read);
            }
            write += 1;
        }
    }
    projectiles.truncate(write);
}

/// Used by the room/HUD: one trigger's total impulse.
pub fn weapon_burst_impulse(weapon: &WeaponDef) -> f64 {
    if let Some(explosion) = weapon.explosion {
        explosion.center_impulse
    } else {
        weapon.knockback * weapon.pellets.max(1) as f64
    }
}
