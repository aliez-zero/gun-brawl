//! Configuration and controls for a match owned by a single browser connection.

use super::InputFrame;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PrivateMatch {
    pub mode: String,
    pub map: String,
    pub stocks: u8,
    pub duration: u16,
    pub drop_mode: u8,
    pub seed: u32,
    pub actors: Vec<PrivateActor>,
    pub training_completed: u8,
    pub campaign_level: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PrivateActor {
    pub name: String,
    /// First keyboard, second keyboard, bot, training dummy, or external AI (1..=5).
    pub kind: u8,
    pub difficulty: u8,
    /// Initial carried pistol id (e.g. `"pistol"`, `"p1911"`, `"deagle"`); empty defaults to `"pistol"`.
    pub sidearm: String,
    /// Carried Hex Augment ids (up to 3, max 1 prismatic).
    pub hexes: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum PrivateAction {
    Pause,
    Resume,
    ResetTraining,
    SetDummy {
        moving: bool,
    },
    SelectWeapon {
        weapon: String,
    },
    External {
        actor: u8,
        epoch: u32,
        sequence: u32,
        observation_tick: u32,
        hold: u8,
        input: InputFrame,
        intent: u8,
    },
    /// Extended training range controls:
    /// - command 1: set dummy mode (0 static, 1 patrol, 2 evade/jump, 3 combat bot)
    /// - command 2: place dummy at preset distance (0 near 180px, 1 mid 420px, 2 far 740px)
    /// - command 3: spawn a supply drop immediately
    TrainingRange {
        command: u8,
        value: u8,
    },
    /// Hot-swap carried Hex Augments for the human player in training mode.
    SetTrainingHexes {
        hexes: Vec<String>,
    },
}
