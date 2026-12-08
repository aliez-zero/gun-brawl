//! Tuning constants, mirrored from `web/src/game/core/constants.ts`.

pub const TICK_RATE: u32 = 60;
pub const SNAPSHOT_RATE: u32 = 30;
pub const FIXED_STEP: f64 = 1.0 / TICK_RATE as f64;

pub const ACTOR_WIDTH: f64 = 36.0;
pub const ACTOR_HEIGHT: f64 = 52.0;

pub struct Movement {
    pub speed: f64,
    pub acceleration: f64,
    pub braking: f64,
    pub gravity: f64,
    pub jump: f64,
    pub air_jump: f64,
    pub coyote_time: f64,
    pub input_buffer: f64,
    pub drop_time: f64,
    pub impulse_half_life: f64,
    pub max_impulse: f64,
}

pub const MOVEMENT: Movement = Movement {
    speed: 300.0,
    acceleration: 2500.0,
    braking: 3000.0,
    gravity: 1800.0,
    jump: 720.0,
    air_jump: 620.0,
    coyote_time: 0.1,
    input_buffer: 0.1,
    drop_time: 0.2,
    impulse_half_life: 0.3,
    max_impulse: 900.0,
};

pub const RESPAWN_DELAY: f64 = 1.0;
pub const PROTECTION_TIME: f64 = 1.5;
pub const HIT_CREDIT_WINDOW: f64 = 5.0;

pub struct AirdropParams {
    pub spawn_y: f64,
    pub fall_speed: f64,
    pub gravity: f64,
    pub jump_velocity: f64,
    pub edge_margin: f64,
}

pub const AIRDROP: AirdropParams = AirdropParams {
    spawn_y: 36.0,
    fall_speed: 98.0,
    gravity: 480.0,
    jump_velocity: 260.0,
    edge_margin: 36.0,
};

pub struct BombParams {
    pub per_life: u8,
    pub cooldown: f64,
    pub max_active: usize,
    pub fuse: f64,
    pub radius: f64,
    pub center_impulse: f64,
    pub edge_impulse: f64,
    pub chain_window: f64,
    pub chain_power_step: f64,
    pub chain_radius_step: f64,
    pub chain_decay: f64,
    pub gravity: f64,
    pub throw_velocity_x: f64,
    pub throw_velocity_y: f64,
    pub air_throw_velocity_x: f64,
    pub air_drop_velocity_y: f64,
    pub throw_offset_x: f64,
    pub throw_offset_y: f64,
    pub bounce: f64,
    pub body_radius: f64,
    pub min_bounce_speed: f64,
}

pub const BOMB: BombParams = BombParams {
    per_life: 10,
    cooldown: 0.6,
    max_active: 2,
    fuse: 1.0,
    radius: 215.0,
    center_impulse: 1850.0,
    edge_impulse: 620.0,
    chain_window: 2.0,
    chain_power_step: 0.28,
    chain_radius_step: 0.20,
    chain_decay: 0.65,
    gravity: 3400.0,
    throw_velocity_x: 380.0,
    throw_velocity_y: -260.0,
    air_throw_velocity_x: 220.0,
    air_drop_velocity_y: 520.0,
    throw_offset_x: 18.0,
    throw_offset_y: 34.0,
    bounce: 0.45,
    body_radius: 10.0,
    min_bounce_speed: 40.0,
};

/// Rocket blast impulse multiplier applied to the firing owner (mild self-nudge only).
pub const ROCKET_SELF_IMPULSE_SCALE: f64 = 0.16;

/// First-tick projectile sweep inset from the shooter's center toward the muzzle,
/// eliminating point-blank (< 12 px) misses where the enemy stands behind the muzzle tip.
pub const MUZZLE_SWEEP_INSET: f64 = 6.0;

/// Minimum speed (px/s) for single-round hypervelocity projectiles (sniper / rail cannon)
/// to receive a small vertical hitbox tolerance on live targets.
pub const SNIPER_HITBOX_MIN_SPEED: f64 = 2800.0;

/// Vertical hitbox forgiveness (px on both top and bottom edges) for hypervelocity sniper rounds.
pub const SNIPER_HITBOX_VERTICAL_PAD: f64 = 4.0;

pub fn bomb_chain_multiplier(step: u8, base_step: f64, decay: f64) -> f64 {
    let mut bonus = 0.0;
    let mut factor = 1.0;
    for _ in 0..step {
        bonus += base_step * factor;
        factor *= decay;
    }
    1.0 + bonus
}
