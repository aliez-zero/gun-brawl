//! Actor construction, airdrop spawn selection and respawn in the authoritative simulation.

use crate::constants::{AIRDROP, BOMB, PROTECTION_TIME};
use crate::hex::{HexId, HexRuntime};
use crate::random::Random;
use crate::types::{
    ActorConfig, ActorId, ActorState, ActorStatus, MapDef, MatchState, Stats, Vec2, WeaponDef,
    WeaponId, WeaponInstance,
};

pub fn create_weapon_instance(weapon_id: WeaponId, definition: &WeaponDef) -> WeaponInstance {
    WeaponInstance {
        weapon: weapon_id,
        ammo: definition.max_ammo.map(i32::from),
        reserve: definition.reserve_ammo.unwrap_or(0) as i32,
    }
}

pub fn create_actor(
    config: ActorConfig,
    spawn: Vec2,
    stocks: i32,
    center_x: f64,
    starting: WeaponId,
    starting_definition: &WeaponDef,
) -> ActorState {
    let max_jumps = if config.hexes.contains(&HexId::TripleJump) {
        3
    } else {
        2
    };
    let bombs = BOMB.per_life
        + if config.hexes.contains(&HexId::BombBelt) {
            3
        } else {
            0
        };
    ActorState {
        config,
        position: spawn,
        previous: spawn,
        move_velocity: 0.0,
        vertical_velocity: 0.0,
        impulse: Vec2::ZERO,
        facing: if spawn.x < center_x { 1 } else { -1 },
        grounded_on: None,
        airdropping: false,
        jumps_remaining: max_jumps,
        coyote_remaining: 0.0,
        jump_buffer: 0.0,
        drop_platform: None,
        drop_remaining: 0.0,
        stocks,
        status: ActorStatus::Alive,
        respawn_remaining: 0.0,
        protection_remaining: PROTECTION_TIME,
        fire_cooldown: 0.0,
        reload_remaining: 0.0,
        spin_up_elapsed: 0.0,
        weapon: create_weapon_instance(starting, starting_definition),
        bombs_remaining: bombs,
        bomb_cooldown: 0.0,
        bomb_chain: 0,
        last_bomb_explosion_at: None,
        last_hit: None,
        stats: Stats::default(),
        hex_state: HexRuntime::default(),
    }
}

pub fn airdrop_spawn_seed(base_seed: u32, actor_index: usize, nonce: u32) -> u32 {
    base_seed
        .wrapping_add(0x51f2_8b47)
        .wrapping_add((actor_index as u32).wrapping_mul(0x9e37_79b9))
        .wrapping_add(nonce.wrapping_mul(0x85eb_ca6b))
}

/// Deterministically picks a random airborne entry point above the map's safe platform spans,
/// maximizing horizontal separation from other actors / already chosen spawns.
pub fn pick_airdrop_spawn(map: &MapDef, seed: u32, others: &[Vec2]) -> Vec2 {
    let margin = AIRDROP.edge_margin;
    let mut segments: Vec<(f64, f64)> = Vec::with_capacity(map.platforms.len());
    let mut total_span = 0.0;
    for platform in &map.platforms {
        let (start, end) = if platform.width > margin * 2.0 {
            (platform.x + margin, platform.x + platform.width - margin)
        } else {
            let mid = platform.x + platform.width * 0.5;
            (mid, mid)
        };
        let span = (end - start).max(1.0);
        segments.push((start, span));
        total_span += span;
    }

    let mut rng = Random::new(seed);
    let mut sample_x = || -> f64 {
        if segments.is_empty() || total_span <= 0.0 {
            return map.width * 0.5;
        }
        let mut cursor = rng.next_f64() * total_span;
        for &(start, span) in &segments {
            if cursor <= span {
                return start + cursor.min(span);
            }
            cursor -= span;
        }
        let (last_start, last_span) = segments[segments.len() - 1];
        last_start + last_span * 0.5
    };

    let first_landing_y = |x: f64| -> f64 {
        map.platforms
            .iter()
            .filter(|platform| x >= platform.x && x <= platform.x + platform.width)
            .map(|platform| platform.y)
            .fold(f64::INFINITY, f64::min)
    };

    let mut best_x = sample_x();
    let mut best_score = f64::NEG_INFINITY;
    for candidate_index in 0..10 {
        let x = if candidate_index == 0 {
            best_x
        } else {
            sample_x()
        };
        let nearest = if others.is_empty() {
            1000.0
        } else {
            others
                .iter()
                .map(|other| (other.x - x).abs())
                .fold(f64::INFINITY, f64::min)
        };
        let land_y = first_landing_y(x);
        // 避开直接落在最顶层极高小台（y < 340）导致 1–2 秒就提前落地，保证约 5 秒缓降体验
        let height_bonus = if land_y.is_finite() && land_y >= 340.0 {
            1000.0
        } else {
            0.0
        };
        let score = height_bonus + nearest;
        if score > best_score {
            best_score = score;
            best_x = x;
        }
    }

    let min_x = map.bounds.left + 80.0;
    let max_x = map.bounds.right - 80.0;
    Vec2::new(best_x.clamp(min_x, max_x), AIRDROP.spawn_y)
}

/// Rebuild one actor in place, entering via random airdrop descent while keeping stocks and stats.
pub fn respawn_actor(state: &mut MatchState, index: usize) {
    let others: Vec<Vec2> = state
        .actors
        .iter()
        .enumerate()
        .filter(|(other_index, actor)| *other_index != index && actor.status == ActorStatus::Alive)
        .map(|(_, actor)| actor.position)
        .collect();
    let nonce = 1_u32
        .wrapping_add(state.actors[index].stats.falls)
        .wrapping_add((state.elapsed * 60.0).round() as u32);
    let seed = airdrop_spawn_seed(state.config.seed, index, nonce);
    let spawn = pick_airdrop_spawn(&state.config.map, seed, &others);
    let center_x = state.config.map.width / 2.0;
    let starting = state.actors[index]
        .config
        .sidearm
        .unwrap_or(state.config.starting_weapon);
    let definition = state.config.weapons[starting as usize].clone();
    let config = state.actors[index].config.clone();
    let stocks = state.actors[index].stocks;
    let stats = state.actors[index].stats;
    let mut hex_state = state.actors[index].hex_state;
    hex_state.frenzy_remaining = 0.0;
    hex_state.clutch_active = false;
    let mut fresh = create_actor(config, spawn, stocks, center_x, starting, &definition);
    fresh.airdropping = true;
    fresh.protection_remaining = 0.0;
    fresh.stats = stats;
    fresh.hex_state = hex_state;
    state.actors[index] = fresh;
}

/// Ids of every living actor except `index`; used by spawn selection and tests.
pub fn living_others(state: &MatchState, index: usize) -> Vec<ActorId> {
    state
        .actors
        .iter()
        .enumerate()
        .filter(|(other_index, actor)| *other_index != index && actor.status == ActorStatus::Alive)
        .map(|(_, actor)| actor.config.id)
        .collect()
}
