//! Hex Augment definitions, modifiers, and deterministic triggers for the authoritative core.

use serde::{Deserialize, Serialize};

use crate::combat::{apply_explosion_hits, equip_weapon, resolve_explosion};
use crate::constants::BOMB;
use crate::random::Lcg;
use crate::types::{
    ActorId, ActorState, ActorStatus, BattleEvent, ExplosionRequest, ExplosionSource, MapDef,
    MatchState, Vec2, WeaponDef, WeaponId, WeaponTier,
};

pub const MAX_HEX_SLOTS: usize = 3;
pub const MAX_PRISMATIC_HEXES: usize = 1;
pub const ARSENAL_INTERVAL: f64 = 12.0;
pub const FRENZY_DURATION: f64 = 6.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum HexId {
    #[serde(rename = "arsenal-drop")]
    ArsenalDrop = 0,
    #[serde(rename = "triple-jump")]
    TripleJump = 1,
    #[serde(rename = "glass-cannon")]
    GlassCannon = 2,
    #[serde(rename = "martyrdom-nova")]
    MartyrdomNova = 3,
    #[serde(rename = "last-mag-surge")]
    LastMagSurge = 4,
    #[serde(rename = "longshot-grow")]
    LongshotGrow = 5,
    #[serde(rename = "bounty-rampage")]
    BountyRampage = 6,
    #[serde(rename = "clutch-anchor")]
    ClutchAnchor = 7,
    #[serde(rename = "sleight-of-hand")]
    SleightOfHand = 8,
    #[serde(rename = "steady-stance")]
    SteadyStance = 9,
    #[serde(rename = "bomb-belt")]
    BombBelt = 10,
    #[serde(rename = "rapid-trigger")]
    RapidTrigger = 11,
}

impl HexId {
    pub const ALL: [HexId; 12] = [
        HexId::ArsenalDrop,
        HexId::TripleJump,
        HexId::GlassCannon,
        HexId::MartyrdomNova,
        HexId::LastMagSurge,
        HexId::LongshotGrow,
        HexId::BountyRampage,
        HexId::ClutchAnchor,
        HexId::SleightOfHand,
        HexId::SteadyStance,
        HexId::BombBelt,
        HexId::RapidTrigger,
    ];

    pub fn index(self) -> u8 {
        self as u8
    }

    pub fn from_index(index: u8) -> Option<Self> {
        Self::ALL.get(index as usize).copied()
    }

    pub fn as_str(self) -> &'static str {
        match self {
            HexId::ArsenalDrop => "arsenal-drop",
            HexId::TripleJump => "triple-jump",
            HexId::GlassCannon => "glass-cannon",
            HexId::MartyrdomNova => "martyrdom-nova",
            HexId::LastMagSurge => "last-mag-surge",
            HexId::LongshotGrow => "longshot-grow",
            HexId::BountyRampage => "bounty-rampage",
            HexId::ClutchAnchor => "clutch-anchor",
            HexId::SleightOfHand => "sleight-of-hand",
            HexId::SteadyStance => "steady-stance",
            HexId::BombBelt => "bomb-belt",
            HexId::RapidTrigger => "rapid-trigger",
        }
    }

    pub fn parse(id: &str) -> Option<Self> {
        match id {
            "arsenal-drop" => Some(HexId::ArsenalDrop),
            "triple-jump" => Some(HexId::TripleJump),
            "glass-cannon" => Some(HexId::GlassCannon),
            "martyrdom-nova" => Some(HexId::MartyrdomNova),
            "last-mag-surge" => Some(HexId::LastMagSurge),
            "longshot-grow" => Some(HexId::LongshotGrow),
            "bounty-rampage" => Some(HexId::BountyRampage),
            "clutch-anchor" => Some(HexId::ClutchAnchor),
            "sleight-of-hand" => Some(HexId::SleightOfHand),
            "steady-stance" => Some(HexId::SteadyStance),
            "bomb-belt" => Some(HexId::BombBelt),
            "rapid-trigger" => Some(HexId::RapidTrigger),
            _ => None,
        }
    }

    pub fn is_prismatic(self) -> bool {
        matches!(
            self,
            HexId::ArsenalDrop | HexId::TripleJump | HexId::GlassCannon | HexId::MartyrdomNova
        )
    }
}

/// Deduplicates and enforces max 3 augments, max 1 prismatic.
pub fn normalize_hex_names<S: AsRef<str>>(raw: &[S]) -> Vec<HexId> {
    let mut out = Vec::with_capacity(MAX_HEX_SLOTS);
    let mut prismatics = 0usize;
    for item in raw {
        let Some(hex) = HexId::parse(item.as_ref()) else {
            continue;
        };
        if out.contains(&hex) {
            continue;
        }
        if hex.is_prismatic() {
            if prismatics >= MAX_PRISMATIC_HEXES {
                continue;
            }
            prismatics += 1;
        }
        out.push(hex);
        if out.len() >= MAX_HEX_SLOTS {
            break;
        }
    }
    out
}

pub fn normalize_hex_ids(raw: &[HexId]) -> Vec<HexId> {
    let mut out = Vec::with_capacity(MAX_HEX_SLOTS);
    let mut prismatics = 0usize;
    for &hex in raw {
        if out.contains(&hex) {
            continue;
        }
        if hex.is_prismatic() {
            if prismatics >= MAX_PRISMATIC_HEXES {
                continue;
            }
            prismatics += 1;
        }
        out.push(hex);
        if out.len() >= MAX_HEX_SLOTS {
            break;
        }
    }
    out
}

#[derive(Debug, Clone, Copy, Default)]
pub struct HexRuntime {
    pub arsenal_timer: f64,
    pub arsenal_count: u8,
    pub arsenal_rng_state: u32,
    pub frenzy_remaining: f64,
    pub clutch_active: bool,
}

impl HexRuntime {
    pub fn initial(hexes: &[HexId], base_seed: u32, actor_index: usize) -> Self {
        let has_arsenal = hexes.contains(&HexId::ArsenalDrop);
        Self {
            arsenal_timer: if has_arsenal { ARSENAL_INTERVAL } else { 0.0 },
            arsenal_count: 0,
            arsenal_rng_state: base_seed
                ^ 0x51a7_3c91
                ^ ((actor_index as u32).wrapping_mul(0x9e37_79b9)),
            frenzy_remaining: 0.0,
            clutch_active: false,
        }
    }
}

pub fn has_hex(actor: &ActorState, hex: HexId) -> bool {
    actor.config.hexes.contains(&hex)
}

pub fn max_jumps(actor: &ActorState) -> u8 {
    if has_hex(actor, HexId::TripleJump) {
        3
    } else {
        2
    }
}

pub fn move_speed_scale(actor: &ActorState) -> f64 {
    let mut mult = 1.0;
    if has_hex(actor, HexId::TripleJump) {
        mult *= 1.08;
    }
    if actor.hex_state.frenzy_remaining > 1e-8 {
        mult *= 1.10;
    }
    mult
}

pub fn jump_power_scale(actor: &ActorState) -> f64 {
    if has_hex(actor, HexId::TripleJump) {
        1.10
    } else {
        1.0
    }
}

pub fn fire_interval_scale(actor: &ActorState) -> f64 {
    let mut mult = 1.0;
    if has_hex(actor, HexId::RapidTrigger) {
        mult *= 0.86;
    }
    if actor.hex_state.frenzy_remaining > 1e-8 {
        mult *= 0.82;
    }
    mult
}

pub fn projectile_speed_scale(actor: &ActorState) -> f64 {
    let mut mult = 1.0;
    if has_hex(actor, HexId::RapidTrigger) {
        mult *= 1.12;
    }
    if has_hex(actor, HexId::GlassCannon) {
        mult *= 1.15;
    }
    mult
}

pub fn recoil_scale(actor: &ActorState) -> f64 {
    if has_hex(actor, HexId::SteadyStance) {
        0.55
    } else {
        1.0
    }
}

pub fn reload_time_scale(actor: &ActorState) -> f64 {
    if has_hex(actor, HexId::SleightOfHand) {
        0.65
    } else {
        1.0
    }
}

pub fn is_final_mag_round(ammo: Option<i32>, max_ammo: Option<u16>) -> bool {
    let (Some(remaining), Some(max)) = (ammo, max_ammo) else {
        return false;
    };
    if remaining <= 0 || max == 0 {
        return false;
    }
    let threshold = if max <= 2 {
        1
    } else {
        ((max as i32) / 4).max(2)
    };
    remaining <= threshold
}

pub fn outgoing_knockback_scale(actor: &ActorState, final_mag_round: bool) -> f64 {
    let mut mult = 1.0;
    if has_hex(actor, HexId::GlassCannon) {
        mult *= 1.35;
    }
    if has_hex(actor, HexId::ClutchAnchor) && actor.hex_state.clutch_active {
        mult *= 1.25;
    }
    if final_mag_round && has_hex(actor, HexId::LastMagSurge) {
        mult *= 1.45;
    }
    mult
}

pub fn incoming_knockback_scale(actor: &ActorState, is_own_bomb: bool) -> f64 {
    let mut mult = 1.0;
    if has_hex(actor, HexId::GlassCannon) {
        mult *= 1.28;
    }
    if has_hex(actor, HexId::ClutchAnchor) && actor.hex_state.clutch_active {
        mult *= 0.72;
    }
    if has_hex(actor, HexId::SteadyStance) && actor.grounded_on.is_some() {
        mult *= 0.86;
    }
    if is_own_bomb && has_hex(actor, HexId::BombBelt) {
        mult *= 0.50;
    }
    mult
}

pub fn longshot_scale(traveled: f64) -> f64 {
    if traveled <= 200.0 {
        1.0
    } else {
        let t = ((traveled - 200.0) / 550.0).clamp(0.0, 1.0);
        1.0 + 0.42 * t
    }
}

pub fn initial_bombs(actor: &ActorState) -> u8 {
    BOMB.per_life
        + if has_hex(actor, HexId::BombBelt) {
            3
        } else {
            0
        }
}

pub fn bomb_cooldown_scale(actor: &ActorState) -> f64 {
    if has_hex(actor, HexId::BombBelt) {
        0.70
    } else {
        1.0
    }
}

pub fn bomb_radius_scale(actor: &ActorState) -> f64 {
    if has_hex(actor, HexId::BombBelt) {
        1.18
    } else {
        1.0
    }
}

fn is_standard_grant_weapon(def: &WeaponDef) -> bool {
    if def.tier != WeaponTier::Standard {
        return false;
    }
    // Concrete non-pistol standard models (smg, rifle, shotgun, sniper, rocket families).
    matches!(
        def.family.as_deref(),
        Some("smg" | "rifle" | "shotgun" | "sniper" | "rocket")
    )
}

fn pick_arsenal_weapon(
    weapons: &[WeaponDef],
    current: WeaponId,
    rng_state: &mut u32,
    ultimate: bool,
) -> Option<WeaponId> {
    let mut pool: Vec<WeaponId> = weapons
        .iter()
        .enumerate()
        .filter(|(_, def)| {
            if ultimate {
                def.tier == WeaponTier::Ultimate
            } else {
                is_standard_grant_weapon(def)
            }
        })
        .map(|(index, _)| index as WeaponId)
        .collect();
    if pool.is_empty() {
        return None;
    }
    if pool.len() > 1 {
        let filtered: Vec<WeaponId> = pool.iter().copied().filter(|id| *id != current).collect();
        if !filtered.is_empty() {
            pool = filtered;
        }
    }
    let mut rng = Lcg::new(*rng_state);
    let pick = pool[rng.below(pool.len())];
    *rng_state = rng.state();
    Some(pick)
}

/// Ticks per-actor Hex timers (Arsenal Drop, Bounty Rampage frenzy, Clutch Anchor edge check).
pub fn update_hex_timers(state: &mut MatchState, dt: f64, events: &mut Vec<BattleEvent>) {
    let width = state.config.map.width;
    let weapons = state.config.weapons.clone();
    for actor in &mut state.actors {
        if actor.config.hexes.is_empty() {
            continue;
        }
        if actor.hex_state.frenzy_remaining > 0.0 {
            actor.hex_state.frenzy_remaining = (actor.hex_state.frenzy_remaining - dt).max(0.0);
        }
        if has_hex(actor, HexId::ClutchAnchor) {
            actor.hex_state.clutch_active = actor.status == ActorStatus::Alive
                && (actor.position.x < 220.0
                    || actor.position.x > width - 220.0
                    || actor.impulse.x.abs() >= 500.0);
        } else {
            actor.hex_state.clutch_active = false;
        }
        if actor.status != ActorStatus::Alive {
            continue;
        }
        if has_hex(actor, HexId::ArsenalDrop) {
            if actor.hex_state.arsenal_timer <= 0.0 {
                actor.hex_state.arsenal_timer = ARSENAL_INTERVAL;
            }
            actor.hex_state.arsenal_timer = (actor.hex_state.arsenal_timer - dt).max(0.0);
            if actor.hex_state.arsenal_timer <= 1e-8 {
                actor.hex_state.arsenal_timer = ARSENAL_INTERVAL;
                actor.hex_state.arsenal_count = actor.hex_state.arsenal_count.wrapping_add(1);
                let grant_num = actor.hex_state.arsenal_count;
                let ultimate = grant_num.is_multiple_of(3);
                if let Some(weapon_id) = pick_arsenal_weapon(
                    &weapons,
                    actor.weapon.weapon,
                    &mut actor.hex_state.arsenal_rng_state,
                    ultimate,
                ) {
                    equip_weapon(actor, weapon_id, &weapons[weapon_id as usize]);
                    events.push(BattleEvent::HexTrigger {
                        actor: actor.config.id,
                        hex: HexId::ArsenalDrop,
                        position: actor.position,
                        weapon: Some(weapon_id),
                        count: grant_num,
                    });
                }
            }
        }
    }
}

/// Triggers reload-completion Hex effects (Sleight of Hand stabilization, Martyrdom Nova shockwave).
pub fn on_reload_complete(
    map: &MapDef,
    actors: &mut [ActorState],
    actor_index: usize,
    elapsed: f64,
    events: &mut Vec<BattleEvent>,
) {
    let actor_id = actors[actor_index].config.id;
    let position = actors[actor_index].position;
    if has_hex(&actors[actor_index], HexId::SleightOfHand) {
        actors[actor_index].impulse.x *= 0.65;
        events.push(BattleEvent::HexTrigger {
            actor: actor_id,
            hex: HexId::SleightOfHand,
            position,
            weapon: None,
            count: 0,
        });
    }
    if has_hex(&actors[actor_index], HexId::MartyrdomNova) {
        trigger_hex_nova(
            map, actors, elapsed, actor_id, position, 165.0, 950.0, 420.0, 1, events,
        );
    }
}

/// Triggers ring-out Hex effects: victim Martyrdom Nova blast & killer Bounty Rampage frenzy.
pub fn on_ringout(
    state: &mut MatchState,
    victim_index: usize,
    credited_index: Option<usize>,
    position: Vec2,
    events: &mut Vec<BattleEvent>,
) {
    let victim_id = state.actors[victim_index].config.id;
    if has_hex(&state.actors[victim_index], HexId::MartyrdomNova) {
        let clamped = Vec2::new(
            position.x.clamp(
                state.config.map.bounds.left + 20.0,
                state.config.map.bounds.right - 20.0,
            ),
            position.y.clamp(
                state.config.map.bounds.top + 20.0,
                state.config.map.bounds.bottom - 20.0,
            ),
        );
        trigger_hex_nova(
            &state.config.map,
            &mut state.actors,
            state.elapsed,
            victim_id,
            clamped,
            240.0,
            1600.0,
            700.0,
            2,
            events,
        );
    }
    if let Some(killer_idx) = credited_index {
        if killer_idx != victim_index
            && state.actors[killer_idx].status == ActorStatus::Alive
            && has_hex(&state.actors[killer_idx], HexId::BountyRampage)
        {
            let weapon_id = state.actors[killer_idx].weapon.weapon;
            let max_ammo = state.config.weapons[weapon_id as usize].max_ammo;
            if let Some(cap) = max_ammo {
                state.actors[killer_idx].weapon.ammo = Some(i32::from(cap));
                state.actors[killer_idx].reload_remaining = 0.0;
            }
            state.actors[killer_idx].bombs_remaining = state.actors[killer_idx]
                .bombs_remaining
                .saturating_add(1)
                .min(20);
            state.actors[killer_idx].hex_state.frenzy_remaining = FRENZY_DURATION;
            let killer = &state.actors[killer_idx];
            events.push(BattleEvent::HexTrigger {
                actor: killer.config.id,
                hex: HexId::BountyRampage,
                position: killer.position,
                weapon: Some(weapon_id),
                count: 1,
            });
        }
    }
}

#[allow(clippy::too_many_arguments)]
fn trigger_hex_nova(
    map: &MapDef,
    actors: &mut [ActorState],
    elapsed: f64,
    owner: ActorId,
    center: Vec2,
    radius: f64,
    center_impulse: f64,
    edge_impulse: f64,
    kind_count: u8,
    events: &mut Vec<BattleEvent>,
) {
    let blast_center = Vec2::new(center.x, center.y - 26.0);
    let request = ExplosionRequest {
        owner,
        source: ExplosionSource::Hex,
        center: blast_center,
        radius,
        center_impulse,
        edge_impulse,
        direction: None,
    };
    let hits = resolve_explosion(map, actors, &request);
    apply_explosion_hits(actors, elapsed, &request, &hits, events);
    events.push(BattleEvent::Explosion {
        source: ExplosionSource::Hex,
        owner,
        position: blast_center,
        radius,
    });
    events.push(BattleEvent::HexTrigger {
        actor: owner,
        hex: HexId::MartyrdomNova,
        position: blast_center,
        weapon: None,
        count: kind_count,
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_enforces_max_slots_dedup_and_single_prismatic() {
        let out = normalize_hex_names(&[
            "arsenal-drop",
            "triple-jump",
            "arsenal-drop",
            "bounty-rampage",
            "rapid-trigger",
            "bomb-belt",
        ]);
        assert_eq!(
            out,
            vec![
                HexId::ArsenalDrop,
                HexId::BountyRampage,
                HexId::RapidTrigger
            ]
        );
        assert!(normalize_hex_names(&["unknown-hex"]).is_empty());
    }

    #[test]
    fn final_mag_and_longshot_curves_match_spec() {
        assert!(is_final_mag_round(Some(1), Some(2)));
        assert!(!is_final_mag_round(Some(2), Some(2)));
        assert!(is_final_mag_round(Some(2), Some(8)));
        assert!(!is_final_mag_round(Some(3), Some(8)));
        assert!(is_final_mag_round(Some(7), Some(30)));
        assert!(!is_final_mag_round(Some(8), Some(30)));
        assert!(!is_final_mag_round(None, None));

        assert!((longshot_scale(0.0) - 1.0).abs() < 1e-9);
        assert!((longshot_scale(200.0) - 1.0).abs() < 1e-9);
        assert!((longshot_scale(475.0) - 1.21).abs() < 1e-6);
        assert!((longshot_scale(900.0) - 1.42).abs() < 1e-9);
    }
}
