//! Bomb runtime, port of `web/tests/reference/systems/GrenadeSystem.ts`.

use crate::combat::{apply_explosion_hits, resolve_explosion};
use crate::constants::{bomb_chain_multiplier, BOMB};
use crate::hex::{bomb_cooldown_scale, bomb_radius_scale, outgoing_knockback_scale};
use crate::types::{
    ActorState, ActorStatus, BattleEvent, Bomb, ExplosionRequest, ExplosionSource, InputTable,
    MapDef, MatchState, Platform, Vec2,
};

fn horizontal_overlap(x: f64, radius: f64, platform: &Platform) -> bool {
    x + radius > platform.x && x - radius < platform.x + platform.width
}

fn vertical_overlap(y: f64, radius: f64, platform: &Platform) -> bool {
    y + radius > platform.y && y - radius < platform.y + platform.height
}

fn bounce(speed: f64) -> f64 {
    let next = -speed * BOMB.bounce;
    if next.abs() < BOMB.min_bounce_speed {
        0.0
    } else {
        next
    }
}

fn throw_bomb(
    actor: &mut ActorState,
    bombs: &mut Vec<Bomb>,
    events: &mut Vec<BattleEvent>,
    next_bomb: &mut u32,
) {
    if actor.bomb_cooldown > 0.0 {
        return;
    }
    let active = bombs
        .iter()
        .filter(|bomb| bomb.owner == actor.config.id)
        .count();
    if actor.bombs_remaining == 0 || active >= BOMB.max_active {
        events.push(BattleEvent::BombEmpty {
            actor: actor.config.id,
            position: actor.position,
        });
        return;
    }
    let position = Vec2 {
        x: actor.position.x + actor.facing as f64 * BOMB.throw_offset_x,
        y: actor.position.y - BOMB.throw_offset_y,
    };
    actor.bombs_remaining -= 1;
    actor.bomb_cooldown = BOMB.cooldown * bomb_cooldown_scale(actor);
    actor.protection_remaining = 0.0;
    let airborne = actor.grounded_on.is_none();
    let (vx, vy) = if airborne {
        (
            actor.facing as f64 * BOMB.air_throw_velocity_x,
            actor.vertical_velocity.max(0.0) + BOMB.air_drop_velocity_y,
        )
    } else {
        (
            actor.facing as f64 * BOMB.throw_velocity_x,
            BOMB.throw_velocity_y,
        )
    };
    bombs.push(Bomb {
        id: *next_bomb,
        owner: actor.config.id,
        position,
        previous: position,
        velocity: Vec2 { x: vx, y: vy },
        fuse_remaining: BOMB.fuse,
        radius: BOMB.body_radius,
    });
    events.push(BattleEvent::Bomb {
        actor: actor.config.id,
        position,
        bomb_id: *next_bomb,
    });
    *next_bomb += 1;
}

fn step_bomb(bomb: &mut Bomb, map: &MapDef, dt: f64) {
    bomb.previous = bomb.position;
    let radius = bomb.radius;
    let old_x = bomb.position.x;
    bomb.position.x += bomb.velocity.x * dt;
    for platform in &map.platforms {
        if platform.kind != crate::types::PlatformKind::Solid {
            continue;
        }
        if !vertical_overlap(bomb.position.y, radius, platform) {
            continue;
        }
        if bomb.velocity.x > 0.0
            && old_x + radius <= platform.x + 0.01
            && bomb.position.x + radius >= platform.x
        {
            bomb.position.x = platform.x - radius;
            bomb.velocity.x = bounce(bomb.velocity.x);
            break;
        }
        if bomb.velocity.x < 0.0
            && old_x - radius >= platform.x + platform.width - 0.01
            && bomb.position.x - radius <= platform.x + platform.width
        {
            bomb.position.x = platform.x + platform.width + radius;
            bomb.velocity.x = bounce(bomb.velocity.x);
            break;
        }
    }

    let old_y = bomb.position.y;
    bomb.velocity.y += BOMB.gravity * dt;
    bomb.position.y += bomb.velocity.y * dt;
    for platform in &map.platforms {
        if !horizontal_overlap(bomb.position.x, radius, platform) {
            continue;
        }
        let old_bottom = old_y + radius;
        let new_bottom = bomb.position.y + radius;
        if bomb.velocity.y >= 0.0 && old_bottom <= platform.y + 0.01 && new_bottom >= platform.y {
            bomb.position.y = platform.y - radius;
            bomb.velocity.y = bounce(bomb.velocity.y);
            break;
        }
        if platform.kind == crate::types::PlatformKind::Solid
            && bomb.velocity.y < 0.0
            && old_y - radius >= platform.y + platform.height - 0.01
            && bomb.position.y - radius < platform.y + platform.height
        {
            bomb.position.y = platform.y + platform.height + radius;
            bomb.velocity.y = bounce(bomb.velocity.y);
            break;
        }
    }
    bomb.fuse_remaining -= dt;
}

fn explode_bomb(
    map: &MapDef,
    actors: &mut [ActorState],
    elapsed: f64,
    bomb: &Bomb,
    events: &mut Vec<BattleEvent>,
) {
    let (step, hex_radius_scale, hex_power_scale) = if let Some(owner) = actors
        .iter_mut()
        .find(|actor| actor.config.id == bomb.owner)
    {
        let within_window = owner
            .last_bomb_explosion_at
            .is_some_and(|at| elapsed - at <= BOMB.chain_window + 1e-9);
        let next_chain = if within_window {
            owner.bomb_chain.saturating_add(1)
        } else {
            1
        };
        owner.bomb_chain = next_chain;
        owner.last_bomb_explosion_at = Some(elapsed);
        (
            next_chain - 1,
            bomb_radius_scale(owner),
            outgoing_knockback_scale(owner, false),
        )
    } else {
        (0, 1.0, 1.0)
    };
    let radius_multiplier =
        bomb_chain_multiplier(step, BOMB.chain_radius_step, BOMB.chain_decay) * hex_radius_scale;
    let power_multiplier =
        bomb_chain_multiplier(step, BOMB.chain_power_step, BOMB.chain_decay) * hex_power_scale;
    let radius = BOMB.radius * radius_multiplier;
    let request = ExplosionRequest {
        owner: bomb.owner,
        source: ExplosionSource::Bomb,
        center: bomb.position,
        radius,
        center_impulse: BOMB.center_impulse * power_multiplier,
        edge_impulse: BOMB.edge_impulse * power_multiplier,
        direction: None,
    };
    let hits = resolve_explosion(map, actors, &request);
    apply_explosion_hits(actors, elapsed, &request, &hits, events);
    events.push(BattleEvent::Explosion {
        source: ExplosionSource::Bomb,
        owner: bomb.owner,
        position: bomb.position,
        radius,
    });
}

pub fn update_grenades(
    state: &mut MatchState,
    inputs: &InputTable,
    dt: f64,
    events: &mut Vec<BattleEvent>,
    next_bomb: &mut u32,
) {
    let MatchState {
        config,
        actors,
        bombs,
        elapsed,
        ..
    } = state;
    let map = &config.map;

    for actor in actors.iter_mut() {
        actor.bomb_cooldown = (actor.bomb_cooldown - dt).max(0.0);
    }
    for (index, actor) in actors.iter_mut().enumerate() {
        if actor.status != ActorStatus::Alive {
            continue;
        }
        let pressed = inputs
            .get(index)
            .copied()
            .flatten()
            .is_some_and(|input| input.bomb_pressed);
        if pressed {
            throw_bomb(actor, bombs, events, next_bomb);
        }
    }

    let mut survivors: Vec<Bomb> = Vec::with_capacity(bombs.len());
    for mut bomb in bombs.drain(..) {
        step_bomb(&mut bomb, map, dt);
        if bomb.fuse_remaining <= 0.0 {
            explode_bomb(map, actors, *elapsed, &bomb, events);
        } else {
            survivors.push(bomb);
        }
    }
    *bombs = survivors;
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::constants::{ACTOR_HEIGHT, FIXED_STEP};
    use crate::types::{
        ActorConfig, Bounds, Control, DropMode, MapDef, MatchConfig, MatchPhase, PlatformKind,
        WeaponDef, WeaponId, WeaponTier,
    };
    use crate::Simulation;

    fn test_sim() -> Simulation {
        let map = MapDef {
            id: "bomb-stack".into(),
            name: "bomb-stack".into(),
            width: 1000.0,
            height: 700.0,
            spawns: vec![Vec2 { x: 200.0, y: 500.0 }, Vec2 { x: 600.0, y: 500.0 }],
            drop_points: vec![],
            bounds: Bounds {
                left: -100.0,
                right: 1100.0,
                top: -200.0,
                bottom: 700.0,
            },
            platforms: vec![Platform {
                id: 0,
                x: 0.0,
                y: 500.0,
                width: 1000.0,
                height: 40.0,
                kind: PlatformKind::Solid,
            }],
            theme: None,
        };
        let weapons = vec![WeaponDef {
            id: "pistol".into(),
            name: "P92".into(),
            family: None,
            tier: WeaponTier::Standard,
            grade: None,
            interval: 0.3,
            projectile_speed: 1200.0,
            range: 750.0,
            knockback: 360.0,
            recoil: 12.0,
            recoil_y: None,
            pellets: 1,
            spread_radians: 0.0,
            max_ammo: None,
            reserve_ammo: None,
            infinite_reserve: true,
            reload_time: None,
            mobility: None,
            impulse_cap: None,
            range_falloff_min: None,
            spin_up_time: None,
            spin_up_interval: None,
            homing: None,
            explosion: None,
            muzzle: crate::types::Muzzle { x: 30.0, y: -43.0 },
        }];
        let config = MatchConfig {
            mode: crate::types::GameMode::LocalDuel,
            seed: 7,
            map,
            actors: vec![
                ActorConfig {
                    id: 0,
                    name: "P1".into(),
                    color: 0xffffff,
                    control: Control::Human(1),
                    sidearm: None,
                    hexes: Vec::new(),
                },
                ActorConfig {
                    id: 1,
                    name: "P2".into(),
                    color: 0xffffff,
                    control: Control::Human(2),
                    sidearm: None,
                    hexes: Vec::new(),
                },
            ],
            stocks: 3,
            duration: 90.0,
            countdown: 0.0,
            starting_weapon: 0 as WeaponId,
            pistol: 0 as WeaponId,
            weapons,
            drop_mode: DropMode::None,
        };
        let mut sim = Simulation::new(config, vec![]);
        sim.state.phase = MatchPhase::Playing;
        for actor in &mut sim.state.actors {
            actor.protection_remaining = 0.0;
        }
        sim
    }

    #[test]
    fn initial_bombs_and_decaying_consecutive_blast_stacking() {
        let mut sim = test_sim();
        assert_eq!(BOMB.per_life, 10);
        assert_eq!(sim.state.actors[0].bombs_remaining, 10);

        let mut radii = Vec::new();
        let mut impulses = Vec::new();
        let empty: InputTable = [None; 4];
        for step in 0..4u32 {
            sim.state.actors[0].position = Vec2 { x: 100.0, y: 500.0 };
            sim.state.actors[0].airdropping = false;
            sim.state.actors[1].position = Vec2 { x: 600.0, y: 500.0 };
            sim.state.actors[1].airdropping = false;
            sim.state.actors[1].protection_remaining = 0.0;
            sim.state.actors[1].impulse = Vec2::ZERO;
            sim.state.actors[1].move_velocity = 0.0;
            sim.state.actors[1].vertical_velocity = 0.0;
            sim.state.bombs.push(Bomb {
                id: 100 + step,
                owner: 0,
                position: Vec2 {
                    x: 500.0,
                    y: 500.0 - ACTOR_HEIGHT / 2.0,
                },
                previous: Vec2 {
                    x: 500.0,
                    y: 500.0 - ACTOR_HEIGHT / 2.0,
                },
                velocity: Vec2::ZERO,
                fuse_remaining: 0.01,
                radius: BOMB.body_radius,
            });
            sim.step(FIXED_STEP, &empty);
            let events = sim.drain_events();
            let radius = events
                .iter()
                .find_map(|event| match *event {
                    BattleEvent::Explosion { radius, .. } => Some(radius),
                    _ => None,
                })
                .expect("explosion event");
            radii.push(radius);
            let imp = sim.state.actors[1].impulse;
            impulses.push(imp.x.hypot(imp.y));
            sim.state.actors[1].impulse = Vec2::ZERO;
            for _ in 0..30 {
                sim.step(FIXED_STEP, &empty);
            }
        }

        assert!((radii[0] - BOMB.radius).abs() < 1e-6);
        for i in 1..radii.len() {
            assert!(radii[i] > radii[i - 1]);
            assert!(impulses[i] > impulses[i - 1]);
        }
        let r_gain1 = radii[1] - radii[0];
        let r_gain2 = radii[2] - radii[1];
        let r_gain3 = radii[3] - radii[2];
        assert!(r_gain2 < r_gain1 && r_gain3 < r_gain2);
        assert!(((r_gain2 / r_gain1) - BOMB.chain_decay).abs() < 1e-6);
        assert!(((r_gain3 / r_gain2) - BOMB.chain_decay).abs() < 1e-6);

        let p_gain1 = impulses[1] - impulses[0];
        let p_gain2 = impulses[2] - impulses[1];
        let p_gain3 = impulses[3] - impulses[2];
        assert!(p_gain2 < p_gain1 && p_gain3 < p_gain2);

        // Wait past chain_window and confirm stack resets.
        for _ in 0..140 {
            sim.step(FIXED_STEP, &empty);
        }
        sim.state.actors[1].position = Vec2 { x: 600.0, y: 500.0 };
        sim.state.actors[1].impulse = Vec2::ZERO;
        sim.state.bombs.push(Bomb {
            id: 200,
            owner: 0,
            position: Vec2 {
                x: 500.0,
                y: 500.0 - ACTOR_HEIGHT / 2.0,
            },
            previous: Vec2 {
                x: 500.0,
                y: 500.0 - ACTOR_HEIGHT / 2.0,
            },
            velocity: Vec2::ZERO,
            fuse_remaining: 0.01,
            radius: BOMB.body_radius,
        });
        sim.step(FIXED_STEP, &empty);
        let events = sim.drain_events();
        let reset_radius = events
            .iter()
            .find_map(|event| match *event {
                BattleEvent::Explosion { radius, .. } => Some(radius),
                _ => None,
            })
            .expect("reset explosion");
        assert!((reset_radius - BOMB.radius).abs() < 1e-6);
    }
}
