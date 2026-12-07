//! Runtime game settings edited from the admin console.
//!
//! Values are stored as one JSON row in the `settings` table and mirrored in memory, so
//! the hot path (room creation) never touches the database. A zero/empty value means
//! "leave what the player asked for alone".

use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;

use crate::room::{RoomConfig, RoomRules};

fn default_true() -> bool {
    true
}
fn default_neg_one_i16() -> i16 {
    -1
}
fn default_neg_one_i8() -> i8 {
    -1
}
fn default_one_u8() -> u8 {
    1
}
fn default_one_f32() -> f32 {
    1.0
}
fn default_countdown() -> u8 {
    3
}
fn default_drop_interval() -> f32 {
    8.0
}
fn default_max_active_drops() -> u8 {
    3
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct GameSettings {
    // ---- 联机公开房间覆盖 ----
    /// 1..=9 overrides the lobby choice; 0 keeps it.
    pub stocks_override: u8,
    /// 30..=900 seconds overrides the lobby choice; 0 keeps it.
    pub duration_override: u16,
    /// Non-empty forces this map on every new public room.
    pub map_override: String,
    /// -1 keeps the lobby choice, 0..=2 forces all/standard/none.
    #[serde(default = "default_neg_one_i16")]
    pub drop_mode_override: i16,
    /// Fill empty slots with bots when the host starts a public room.
    pub bot_fill: bool,
    /// Difficulty for auto-filled bots in public rooms: 0 easy, 1 normal, 2 hard.
    #[serde(default = "default_one_u8")]
    pub bot_difficulty: u8,

    // ---- 人机 / 私密房间覆盖 ----
    /// Whether admin overrides apply to private AI / custom / local rooms.
    #[serde(default = "default_true")]
    pub private_apply_overrides: bool,
    /// 1..=9 overrides stocks for AI / private rooms; 0 keeps player choice.
    pub ai_stocks_override: u8,
    /// 30..=900 seconds overrides duration for AI / private rooms; 0 keeps player choice.
    pub ai_duration_override: u16,
    /// Non-empty forces this map on AI / private duel rooms.
    pub ai_map_override: String,
    /// -1 keeps player choice, 0..=2 forces all/standard/none on AI / private rooms.
    #[serde(default = "default_neg_one_i16")]
    pub ai_drop_mode_override: i16,
    /// -1 keeps player choice, 0..=2 forces bot difficulty on AI rooms.
    #[serde(default = "default_neg_one_i8")]
    pub ai_difficulty_override: i8,
    /// Optional sidearm pistol id for AI actors (`""` = default pistol, or `p1911`/`pistol`/`deagle`).
    pub ai_sidearm: String,
    /// 0 keeps original roster size; 2..=4 expands duel-ai / custom AI rooms with extra bots.
    pub ai_total_actors: u8,

    // ---- 全局战斗与空投调优（联机 + 人机通用） ----
    /// Multiplier applied to every weapon's knockback & blast impulse when a match starts.
    #[serde(default = "default_one_f32")]
    pub knockback_scale: f32,
    /// Multiplier applied to firing cadence (> 1.0 fires faster).
    #[serde(default = "default_one_f32")]
    pub fire_rate_scale: f32,
    /// Multiplier applied to magazine & reserve ammo capacity.
    #[serde(default = "default_one_f32")]
    pub ammo_scale: f32,
    /// Pre-match countdown seconds (0..=5).
    #[serde(default = "default_countdown")]
    pub countdown_seconds: u8,
    /// Seconds between weapon drops (2.0..=30.0).
    #[serde(default = "default_drop_interval")]
    pub drop_interval_seconds: f32,
    /// Max simultaneous drops on the stage (1..=6).
    #[serde(default = "default_max_active_drops")]
    pub max_active_drops: u8,
    /// Multiplier for ultimate weapon weights in drop pools (0.0 disables ultimates).
    #[serde(default = "default_one_f32")]
    pub ultimate_drop_weight_scale: f32,
}

impl Default for GameSettings {
    fn default() -> Self {
        Self {
            stocks_override: 0,
            duration_override: 0,
            map_override: String::new(),
            drop_mode_override: -1,
            bot_fill: false,
            bot_difficulty: 1,

            private_apply_overrides: true,
            ai_stocks_override: 0,
            ai_duration_override: 0,
            ai_map_override: String::new(),
            ai_drop_mode_override: -1,
            ai_difficulty_override: -1,
            ai_sidearm: String::new(),
            ai_total_actors: 0,

            knockback_scale: 1.0,
            fire_rate_scale: 1.0,
            ammo_scale: 1.0,
            countdown_seconds: 3,
            drop_interval_seconds: 8.0,
            max_active_drops: 3,
            ultimate_drop_weight_scale: 1.0,
        }
    }
}

impl GameSettings {
    /// Clamp whatever the admin form posted into a range the simulation can survive.
    pub fn sanitize(mut self) -> Self {
        self.stocks_override = self.stocks_override.min(9);
        if self.duration_override != 0 {
            self.duration_override = self.duration_override.clamp(30, 900);
        }
        if !(-1..=2).contains(&self.drop_mode_override) {
            self.drop_mode_override = -1;
        }
        self.bot_difficulty = self.bot_difficulty.min(2);
        self.map_override = clamp_short_id(self.map_override, 40);

        self.ai_stocks_override = self.ai_stocks_override.min(9);
        if self.ai_duration_override != 0 {
            self.ai_duration_override = self.ai_duration_override.clamp(30, 900);
        }
        if !(-1..=2).contains(&self.ai_drop_mode_override) {
            self.ai_drop_mode_override = -1;
        }
        if !(-1..=2).contains(&self.ai_difficulty_override) {
            self.ai_difficulty_override = -1;
        }
        self.ai_map_override = clamp_short_id(self.ai_map_override, 40);
        self.ai_sidearm = clamp_short_id(self.ai_sidearm, 20);
        if !matches!(self.ai_sidearm.as_str(), "" | "pistol" | "p1911" | "deagle") {
            self.ai_sidearm.clear();
        }
        if self.ai_total_actors != 0 {
            self.ai_total_actors = self.ai_total_actors.clamp(2, 4);
        }

        if !(0.3..=3.0).contains(&self.knockback_scale) || !self.knockback_scale.is_finite() {
            self.knockback_scale = 1.0;
        }
        if !(0.5..=2.5).contains(&self.fire_rate_scale) || !self.fire_rate_scale.is_finite() {
            self.fire_rate_scale = 1.0;
        }
        if !(0.5..=3.0).contains(&self.ammo_scale) || !self.ammo_scale.is_finite() {
            self.ammo_scale = 1.0;
        }
        self.countdown_seconds = self.countdown_seconds.min(5);
        if !(2.0..=30.0).contains(&self.drop_interval_seconds)
            || !self.drop_interval_seconds.is_finite()
        {
            self.drop_interval_seconds = 8.0;
        }
        self.max_active_drops = self.max_active_drops.clamp(1, 6);
        if !(0.0..=5.0).contains(&self.ultimate_drop_weight_scale)
            || !self.ultimate_drop_weight_scale.is_finite()
        {
            self.ultimate_drop_weight_scale = 1.0;
        }
        self
    }

    pub fn apply(&self, config: &mut RoomConfig) {
        if self.stocks_override > 0 {
            config.stocks = self.stocks_override;
        }
        if self.duration_override > 0 {
            config.duration = self.duration_override;
        }
        if !self.map_override.is_empty() {
            config.map = self.map_override.clone();
        }
        if self.drop_mode_override >= 0 {
            config.drop_mode = self.drop_mode_override as u8;
        }
    }

    pub fn room_rules(&self) -> RoomRules {
        RoomRules {
            weapon_scale: self.knockback_scale,
            fire_rate_scale: self.fire_rate_scale,
            ammo_scale: self.ammo_scale,
            countdown_seconds: self.countdown_seconds,
            drop_interval_seconds: self.drop_interval_seconds,
            max_active_drops: self.max_active_drops,
            ultimate_drop_weight_scale: self.ultimate_drop_weight_scale,
            bot_fill: self.bot_fill,
            bot_difficulty: self.bot_difficulty,
            private_apply_overrides: self.private_apply_overrides,
            ai_stocks_override: self.ai_stocks_override,
            ai_duration_override: self.ai_duration_override,
            ai_map_override: self.ai_map_override.clone(),
            ai_drop_mode_override: self.ai_drop_mode_override,
            ai_difficulty_override: self.ai_difficulty_override,
            ai_sidearm: self.ai_sidearm.clone(),
            ai_total_actors: self.ai_total_actors,
        }
    }
}

fn clamp_short_id(value: String, max_len: usize) -> String {
    let mut trimmed = value.trim().to_string();
    if trimmed.len() > max_len {
        trimmed.truncate(max_len);
    }
    trimmed
}

pub const SETTINGS_KEY: &str = "game";

pub async fn load(pool: Option<&SqlitePool>) -> GameSettings {
    let Some(pool) = pool else {
        return GameSettings::default();
    };
    let row: Option<(String,)> = sqlx::query_as("SELECT value FROM settings WHERE key = ?")
        .bind(SETTINGS_KEY)
        .fetch_optional(pool)
        .await
        .unwrap_or(None);
    match row.and_then(|(value,)| serde_json::from_str::<GameSettings>(&value).ok()) {
        Some(settings) => settings.sanitize(),
        None => GameSettings::default(),
    }
}

pub async fn save(pool: Option<&SqlitePool>, settings: &GameSettings) -> Result<(), String> {
    let Some(pool) = pool else {
        return Err("没有数据库，配置只存在于内存中".to_string());
    };
    let value = serde_json::to_string(settings).map_err(|error| error.to_string())?;
    sqlx::query("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
        .bind(SETTINGS_KEY)
        .bind(value)
        .execute(pool)
        .await
        .map_err(|error| error.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn overrides_are_applied_only_when_set() {
        let config = RoomConfig {
            map: "sky-citadel".into(),
            stocks: 3,
            duration: 120,
            drop_mode: 0,
        };
        let mut untouched = config.clone();
        GameSettings::default().apply(&mut untouched);
        assert_eq!(untouched.map, "sky-citadel");
        assert_eq!(untouched.stocks, 3);

        let mut forced = config;
        GameSettings {
            stocks_override: 5,
            duration_override: 300,
            map_override: "sky-citadel".into(),
            drop_mode_override: 2,
            ..GameSettings::default()
        }
        .apply(&mut forced);
        assert_eq!(forced.stocks, 5);
        assert_eq!(forced.duration, 300);
        assert_eq!(forced.drop_mode, 2);
    }

    #[test]
    fn sanitize_clamps_hostile_input() {
        let settings = GameSettings {
            stocks_override: 250,
            duration_override: 5,
            drop_mode_override: 9,
            bot_difficulty: 7,
            knockback_scale: f32::NAN,
            fire_rate_scale: 99.0,
            ammo_scale: -1.0,
            countdown_seconds: 50,
            drop_interval_seconds: 0.1,
            max_active_drops: 99,
            ultimate_drop_weight_scale: 12.0,
            ai_stocks_override: 99,
            ai_duration_override: 10,
            ai_drop_mode_override: 8,
            ai_difficulty_override: 9,
            ai_sidearm: "awm".into(),
            ai_total_actors: 9,
            map_override: "x".repeat(80),
            ..GameSettings::default()
        }
        .sanitize();
        assert_eq!(settings.stocks_override, 9);
        assert_eq!(settings.duration_override, 30);
        assert_eq!(settings.drop_mode_override, -1);
        assert_eq!(settings.bot_difficulty, 2);
        assert_eq!(settings.knockback_scale, 1.0);
        assert_eq!(settings.fire_rate_scale, 1.0);
        assert_eq!(settings.ammo_scale, 1.0);
        assert_eq!(settings.countdown_seconds, 5);
        assert_eq!(settings.drop_interval_seconds, 8.0);
        assert_eq!(settings.max_active_drops, 6);
        assert_eq!(settings.ultimate_drop_weight_scale, 1.0);
        assert_eq!(settings.ai_stocks_override, 9);
        assert_eq!(settings.ai_duration_override, 30);
        assert_eq!(settings.ai_drop_mode_override, -1);
        assert_eq!(settings.ai_difficulty_override, -1);
        assert_eq!(settings.ai_sidearm, "");
        assert_eq!(settings.ai_total_actors, 4);
        assert_eq!(settings.map_override.len(), 40);
    }

    #[test]
    fn deserializes_legacy_json_without_new_fields() {
        let legacy = r#"{"stocksOverride":4,"durationOverride":180,"mapOverride":"","dropModeOverride":-1,"botFill":true,"botDifficulty":2,"knockbackScale":1.2}"#;
        let parsed: GameSettings = serde_json::from_str(legacy).expect("legacy settings");
        assert_eq!(parsed.stocks_override, 4);
        assert!(parsed.private_apply_overrides);
        assert_eq!(parsed.fire_rate_scale, 1.0);
        assert_eq!(parsed.countdown_seconds, 3);
        assert_eq!(parsed.drop_interval_seconds, 8.0);
        assert_eq!(parsed.max_active_drops, 3);
        assert_eq!(parsed.ai_difficulty_override, -1);
    }
}
