//! Fixed-step simulation and the systems' order.
//!
//! Port of `BattleSimulation.step`: life timers, movement, combat, grenades,
//! ring-outs, drops, match resolution — in that exact order.

use crate::actor::{airdrop_spawn_seed, create_actor, pick_airdrop_spawn};
use crate::combat::{equip_weapon, update_combat};
use crate::drops::{DropPoolEntry, DropRuntime};
use crate::grenade::update_grenades;
use crate::hex::{
    initial_bombs, max_jumps, normalize_hex_ids, update_hex_timers, HexId, HexRuntime,
};
use crate::life::{resolve_ringouts, update_life_timers};
use crate::match_rule::resolve_match;
use crate::movement::move_actor;
use crate::training::{DummyMode, Training};
use crate::types::{
    ActorInput, ActorStatus, BattleEvent, Control, GameMode, InputTable, MatchConfig, MatchPhase,
    MatchState, Vec2, WeaponId,
};

pub struct Simulation {
    pub state: MatchState,
    pub training: Option<Training>,
    next_projectile: u32,
    next_bomb: u32,
    drops: DropRuntime,
    events: Vec<BattleEvent>,
}

impl Simulation {
    pub fn new(config: MatchConfig, drop_pool: Vec<DropPoolEntry>) -> Self {
        let airdrop_start = config.mode != GameMode::Training;
        let mut chosen: Vec<Vec2> = Vec::with_capacity(config.actors.len());
        let actors = config
            .actors
            .iter()
            .enumerate()
            .map(|(index, actor)| {
                let spawn = if airdrop_start {
                    let seed = airdrop_spawn_seed(config.seed, index, 0);
                    let point = pick_airdrop_spawn(&config.map, seed, &chosen);
                    chosen.push(point);
                    point
                } else {
                    config.map.spawns.get(index).copied().unwrap_or(Vec2::ZERO)
                };
                let starting = actor.sidearm.unwrap_or(config.starting_weapon);
                let mut created = create_actor(
                    actor.clone(),
                    spawn,
                    config.stocks,
                    config.map.width / 2.0,
                    starting,
                    &config.weapons[starting as usize],
                );
                created.airdropping = airdrop_start;
                if airdrop_start {
                    created.protection_remaining = 0.0;
                }
                created.hex_state = HexRuntime::initial(&actor.hexes, config.seed, index);
                created
            })
            .collect();
        let training = (config.mode == GameMode::Training).then(Training::default);
        let state = MatchState {
            phase: MatchPhase::Countdown,
            remaining: config.duration,
            countdown_remaining: config.countdown,
            config,
            actors,
            projectiles: Vec::new(),
            bombs: Vec::new(),
            drops: Vec::new(),
            elapsed: 0.0,
            overtime: false,
            result: None,
        };
        Self {
            state,
            training,
            next_projectile: 0,
            next_bomb: 0,
            drops: DropRuntime::new(drop_pool),
            events: Vec::new(),
        }
    }

    pub fn configure_drops(&mut self, drop_interval: f64, max_active: usize) {
        self.drops.configure(drop_interval, max_active);
    }

    pub fn step(&mut self, dt: f64, inputs: &InputTable) {
        if !dt.is_finite() || dt <= 0.0 || dt > 0.1 {
            return;
        }
        match self.state.phase {
            MatchPhase::Paused | MatchPhase::Finished => return,
            MatchPhase::Countdown => {
                self.state.countdown_remaining = (self.state.countdown_remaining - dt).max(0.0);
                if self.state.countdown_remaining <= 1e-8 {
                    self.state.countdown_remaining = 0.0;
                    self.state.phase = MatchPhase::Playing;
                    self.events.push(BattleEvent::Phase(MatchPhase::Playing));
                }
                return;
            }
            MatchPhase::Playing => {}
        }

        let first_event = self.events.len();
        self.state.elapsed += dt;
        if self.state.config.mode != GameMode::Training {
            self.state.remaining = (self.state.remaining - dt).max(0.0);
        }
        update_life_timers(&mut self.state, dt, &mut self.events);
        update_hex_timers(&mut self.state, dt, &mut self.events);

        for index in 0..self.state.actors.len() {
            let input = inputs
                .get(index)
                .copied()
                .flatten()
                .unwrap_or(ActorInput::IDLE);
            let mobility = self
                .state
                .config
                .weapons
                .get(self.state.actors[index].weapon.weapon as usize)
                .map_or(1.0, |weapon| weapon.mobility_scale());
            let map = &self.state.config.map;
            move_actor(&mut self.state.actors[index], input, map, dt, mobility);
        }

        update_combat(
            &mut self.state,
            inputs,
            dt,
            &mut self.events,
            &mut self.next_projectile,
        );
        update_grenades(
            &mut self.state,
            inputs,
            dt,
            &mut self.events,
            &mut self.next_bomb,
        );
        resolve_ringouts(&mut self.state, &mut self.events);
        self.drops.update(&mut self.state, dt, &mut self.events);
        resolve_match(&mut self.state, &mut self.events);
        if let Some(training) = &mut self.training {
            training.observe(&self.state, inputs, dt, &self.events[first_event..]);
        }
    }

    pub fn reset_training(&mut self) -> bool {
        let Some(training) = &mut self.training else {
            return false;
        };
        training.reset(&mut self.state);
        self.events.clear();
        self.events.push(BattleEvent::Phase(MatchPhase::Countdown));
        true
    }

    pub fn select_training_weapon(&mut self, id: WeaponId) -> bool {
        let Some(weapon) = self.state.config.weapons.get(id as usize) else {
            return false;
        };
        if self.training.is_none() {
            return false;
        }
        let mut equipped = false;
        for actor in &mut self.state.actors {
            if matches!(actor.config.control, Control::Human(_))
                && actor.status == ActorStatus::Alive
            {
                equip_weapon(actor, id, weapon);
                actor.fire_cooldown = 0.0;
                actor.bombs_remaining = crate::constants::BOMB.per_life;
                equipped = true;
            }
        }
        equipped
    }

    pub fn set_training_dummy_mode(&mut self, mode: DummyMode) -> bool {
        let Some(training) = &mut self.training else {
            return false;
        };
        training.set_dummy_mode(mode)
    }

    /// Places the human player and training dummy face-to-face on the main deck at a preset gap
    /// (0 = 180 px near, 1 = 420 px mid, 2 = 740 px far) without triggering a countdown.
    pub fn place_training_dummy(&mut self, preset: u8) -> bool {
        if self.training.is_none() {
            return false;
        }
        let gap = match preset {
            0 => 180.0,
            1 => 420.0,
            _ => 740.0,
        };
        let main =
            self.state
                .config
                .map
                .platforms
                .first()
                .cloned()
                .unwrap_or(crate::types::Platform {
                    id: 0,
                    x: 140.0,
                    y: 620.0,
                    width: 1000.0,
                    height: 24.0,
                    kind: crate::types::PlatformKind::OneWay,
                });
        let center = main.x + main.width * 0.5;
        let min_x = main.x + 60.0;
        let max_x = main.x + main.width - 60.0;
        let human_x = (center - gap * 0.5).clamp(min_x, max_x - 80.0);
        let dummy_x = (human_x + gap).min(max_x);
        let deck_y = main.y;

        self.state.projectiles.clear();
        self.state.bombs.clear();

        for actor in &mut self.state.actors {
            let (target_x, facing) = match actor.config.control {
                Control::Human(_) => (human_x, 1_i8),
                Control::Dummy => (dummy_x, -1_i8),
                _ => continue,
            };
            let pos = Vec2::new(target_x, deck_y);
            actor.status = ActorStatus::Alive;
            actor.respawn_remaining = 0.0;
            actor.protection_remaining = 0.0;
            actor.position = pos;
            actor.previous = pos;
            actor.move_velocity = 0.0;
            actor.vertical_velocity = 0.0;
            actor.impulse = Vec2::ZERO;
            actor.facing = facing;
            actor.grounded_on = Some(main.id);
            actor.airdropping = false;
            actor.jumps_remaining = max_jumps(actor);
            actor.coyote_remaining = 0.0;
            actor.jump_buffer = 0.0;
            actor.drop_platform = None;
            actor.drop_remaining = 0.0;
            actor.fire_cooldown = 0.0;
            if matches!(actor.config.control, Control::Human(_)) {
                let weapon_id = actor.weapon.weapon;
                if let Some(def) = self.state.config.weapons.get(weapon_id as usize) {
                    equip_weapon(actor, weapon_id, def);
                }
                actor.bombs_remaining = initial_bombs(actor);
            }
        }
        true
    }

    pub fn spawn_training_drop(&mut self) -> bool {
        if self.training.is_none() {
            return false;
        }
        self.drops
            .spawn_immediate(&mut self.state, &mut self.events)
    }

    /// Hot-swaps the human player's Hex Augments in training mode for instant testing.
    pub fn set_training_hexes(&mut self, hexes: &[HexId]) -> bool {
        if self.training.is_none() {
            return false;
        }
        let normalized = normalize_hex_ids(hexes);
        let seed = self.state.config.seed;
        let mut updated = false;
        for (index, actor) in self.state.actors.iter_mut().enumerate() {
            if matches!(actor.config.control, Control::Human(_)) {
                actor.config.hexes = normalized.clone();
                actor.hex_state = HexRuntime::initial(&normalized, seed, index);
                actor.jumps_remaining = max_jumps(actor);
                actor.bombs_remaining = initial_bombs(actor);
                updated = true;
            }
        }
        updated
    }

    pub fn pause(&mut self) {
        if self.state.phase == MatchPhase::Playing || self.state.phase == MatchPhase::Countdown {
            self.state.phase = MatchPhase::Paused;
            self.events.push(BattleEvent::Phase(MatchPhase::Paused));
        }
    }

    pub fn resume(&mut self) {
        if self.state.phase == MatchPhase::Paused {
            self.state.phase = MatchPhase::Countdown;
            self.state.countdown_remaining = 3.0;
            self.events.push(BattleEvent::Phase(MatchPhase::Countdown));
        }
    }

    /// Take the events produced since the last call.
    pub fn drain_events(&mut self) -> Vec<BattleEvent> {
        std::mem::take(&mut self.events)
    }

    pub fn pending_events(&self) -> &[BattleEvent] {
        &self.events
    }
}
