use bytes::Bytes;
use gunbrawl_core::types::{ActorStatus, Control, Difficulty, GameMode};
use gunbrawl_proto::{
    decode, InputFrame, PrivateAction, PrivateActor, PrivateMatch, Snapshot, EDGE_BOMB, EDGE_DROP,
    EDGE_JUMP, EVENT_PHASE, EVENT_RINGOUT, HELD_FIRE, PHASE_COUNTDOWN, PHASE_PAUSED, PHASE_RESULT,
    S2C,
};
use tokio::sync::mpsc;

use super::tests::test_room;
use super::{Command, Player, Room};

const OWNER: u32 = 21;

fn setup(mode: &str, kinds: &[u8]) -> PrivateMatch {
    PrivateMatch {
        mode: mode.into(),
        map: "training-deck".into(),
        stocks: 3,
        duration: 180,
        drop_mode: 0,
        seed: 42,
        actors: kinds
            .iter()
            .enumerate()
            .map(|(index, kind)| PrivateActor {
                name: format!("Seat {index}"),
                kind: *kind,
                difficulty: 1,
                sidearm: "pistol".into(),
                hexes: Vec::new(),
            })
            .collect(),
        training_completed: 0,
        campaign_level: None,
    }
}

fn start(setup: PrivateMatch) -> Result<(Room, mpsc::UnboundedReceiver<Bytes>), &'static str> {
    let mut room = test_room();
    let (sender, receiver) = mpsc::unbounded_channel();
    room.start_private(
        Player {
            id: OWNER,
            name: "owner".into(),
        },
        sender,
        setup,
    )?;
    Ok((room, receiver))
}

fn advance(room: &mut Room, steps: usize) {
    for _ in 0..steps {
        room.step();
    }
}

fn input(room: &mut Room, actor: u8, seq: u32, move_x: i8, held: u8, edges: u8) {
    room.handle(Command::PrivateInput {
        player: OWNER,
        actor,
        frames: vec![InputFrame {
            seq,
            tick_hint: 0,
            move_x,
            held,
            edges,
        }],
    });
}

fn control(room: &mut Room, action: PrivateAction) {
    room.handle(Command::PrivateControl {
        player: OWNER,
        action,
    });
}

fn snapshot(room: &Room) -> Box<Snapshot> {
    match decode(room.last_snapshot.as_ref().unwrap()).unwrap() {
        S2C::Snapshot(snapshot) => snapshot,
        _ => panic!("expected snapshot"),
    }
}

fn campaign() -> PrivateMatch {
    let mut match_setup = setup("campaign", &[1, 3]);
    match_setup.map = "sky-citadel".into();
    match_setup.campaign_level = Some("level-1".into());
    match_setup.duration = 120;
    match_setup.actors[1].difficulty = 0;
    match_setup
}

#[test]
fn validates_rosters_rules_and_canonical_campaign_before_starting() {
    for (mode, kinds) in [
        ("duel-ai", &[1, 2][..]),
        ("training", &[1, 3]),
        ("local-duel", &[2, 1]),
        ("custom", &[1, 1]),
        ("custom", &[1, 2, 2]),
        ("custom", &[1, 5]),
        ("campaign", &[1, 3, 3]),
        ("unknown", &[1, 3]),
    ] {
        assert!(start(setup(mode, kinds)).is_err(), "{mode} {kinds:?}");
    }
    let custom = setup("custom", &[1, 3, 2, 3]);
    for bad in [
        PrivateMatch {
            map: "unknown".into(),
            ..custom.clone()
        },
        PrivateMatch {
            stocks: 0,
            ..custom.clone()
        },
        PrivateMatch {
            duration: 601,
            ..custom.clone()
        },
        PrivateMatch {
            drop_mode: 3,
            ..custom.clone()
        },
        PrivateMatch {
            training_completed: 1,
            ..custom.clone()
        },
        PrivateMatch {
            campaign_level: Some("level-1".into()),
            ..custom.clone()
        },
        PrivateMatch {
            training_completed: 64,
            ..setup("training", &[1, 4])
        },
        PrivateMatch {
            map: "neon-city".into(),
            ..setup("training", &[1, 4])
        },
        PrivateMatch {
            duration: 119,
            ..campaign()
        },
        PrivateMatch {
            campaign_level: None,
            ..campaign()
        },
    ] {
        assert!(start(bad).is_err());
    }
    let mut altered_difficulty = campaign();
    altered_difficulty.actors[1].difficulty = 2;
    assert!(start(altered_difficulty).is_err());
    let (room, _rx) = start(campaign()).unwrap();
    let config = &room.simulation.as_ref().unwrap().state.config;
    assert_eq!(config.mode, GameMode::Campaign);
    assert_eq!(config.actors[1].control, Control::Bot(Difficulty::Easy));
    assert_eq!(config.seed, 42);
    assert!(room.directory.list().is_empty());
}

#[test]
fn only_owner_keyboards_accept_private_frames_in_a_custom_roster() {
    let (mut room, _rx) = start(setup("custom", &[1, 3, 2, 3])).unwrap();
    input(&mut room, 2, 17, -1, 0, 0);
    input(&mut room, 1, 18, 1, 0, 0);
    input(&mut room, 255, 19, 1, 0, 0);
    let frames = vec![InputFrame {
        seq: 25,
        tick_hint: 0,
        move_x: 1,
        held: 0,
        edges: 0,
    }];
    room.handle(Command::PrivateInput {
        player: OWNER + 1,
        actor: 0,
        frames: frames.clone(),
    });
    room.handle(Command::Input {
        player: OWNER,
        frames,
    });
    room.handle(Command::PrivateControl {
        player: OWNER + 1,
        action: PrivateAction::Pause,
    });
    room.step();
    assert_eq!(snapshot(&room).acks, [0, 0, 17, 0]);
    assert_eq!(snapshot(&room).phase, PHASE_COUNTDOWN);
    assert!(room.directory.list().is_empty());
}

#[test]
fn training_credits_all_six_tasks_from_inputs_and_events_and_keeps_progress_on_reset() {
    let (mut room, _rx) = start(setup("training", &[1, 4])).unwrap();
    advance(&mut room, 183);
    let original_dummy_x = room.simulation.as_ref().unwrap().state.actors[1].position.x;
    input(&mut room, 0, 1, 1, 0, 0);
    advance(&mut room, 37);
    assert_eq!(snapshot(&room).training_completed, 1);
    assert!(snapshot(&room).dummy_moving);
    assert!(room.simulation.as_ref().unwrap().state.actors[1].position.x < original_dummy_x);
    control(&mut room, PrivateAction::SetDummy { moving: false });
    input(&mut room, 0, 2, 0, 0, EDGE_JUMP);
    room.step();
    input(&mut room, 0, 3, 0, 0, EDGE_JUMP);
    advance(&mut room, 2);
    assert_eq!(snapshot(&room).training_completed, 0b11);

    control(&mut room, PrivateAction::ResetTraining);
    advance(&mut room, 182);
    input(&mut room, 0, 4, 0, 0, EDGE_DROP);
    advance(&mut room, 2);
    assert_eq!(snapshot(&room).training_completed, 0b111);

    control(&mut room, PrivateAction::ResetTraining);
    control(
        &mut room,
        PrivateAction::SelectWeapon {
            weapon: "awm".into(),
        },
    );
    let awm = room.content.weapon_id("awm").unwrap();
    advance(&mut room, 181);
    input(&mut room, 0, 5, 0, HELD_FIRE, 0);
    advance(&mut room, 12);
    assert_eq!(snapshot(&room).training_completed, 0b1111);
    assert_eq!(
        room.simulation.as_ref().unwrap().state.actors[1]
            .last_hit
            .unwrap()
            .by,
        0
    );
    let state = &mut room.simulation.as_mut().unwrap().state;
    state.actors[1].position.y = state.config.map.bounds.bottom + 100.0;
    input(&mut room, 0, 6, 0, 0, EDGE_BOMB);
    room.step();
    assert_eq!(
        room.simulation.as_ref().unwrap().state.actors[1].status,
        ActorStatus::Respawning
    );
    control(&mut room, PrivateAction::Pause);
    let paused = snapshot(&room);
    assert_eq!(paused.phase, PHASE_PAUSED);
    assert_eq!(paused.training_completed, 0b11_1111);
    assert_eq!(paused.bombs.len(), 1);
    let pause_events = paused
        .events
        .iter()
        .any(|event| event.kind == EVENT_PHASE && event.other == PHASE_PAUSED);
    assert!(pause_events);
    advance(&mut room, 120);
    assert_eq!(snapshot(&room), paused);
    control(&mut room, PrivateAction::ResetTraining);
    let reset = snapshot(&room);
    assert_eq!(
        (reset.training_completed, reset.dummy_moving),
        (0b11_1111, false)
    );
    assert_eq!(
        (reset.phase, reset.countdown_ms, reset.server_ms),
        (PHASE_COUNTDOWN, 3000, 0)
    );
    assert_eq!(reset.actors[0].weapon, awm);
    assert_eq!(reset.actors[1].stocks, 3);
    assert_eq!(
        reset.actors[0].bombs,
        gunbrawl_core::constants::BOMB.per_life
    );
    assert!(reset.bombs.is_empty() && reset.projectiles.is_empty() && reset.drops.is_empty());
    assert!(reset.tick > paused.tick);
}

#[test]
fn a_private_campaign_sends_its_authoritative_result_once() {
    let (mut room, mut receiver) = start(campaign()).unwrap();
    advance(&mut room, 182);
    let state = &mut room.simulation.as_mut().unwrap().state;
    state.actors[1].stocks = 1;
    state.actors[1].position.y = state.config.map.bounds.bottom + 100.0;
    room.step();
    assert_eq!(room.phase, PHASE_RESULT);
    let final_frame = snapshot(&room);
    assert!(final_frame
        .events
        .iter()
        .any(|event| event.kind == EVENT_RINGOUT && event.actor == 1 && event.other == 255));
    advance(&mut room, 120);
    let mut results = Vec::new();
    while let Ok(bytes) = receiver.try_recv() {
        if let S2C::MatchEnd(result) = decode(&bytes).unwrap() {
            results.push(result);
        }
    }
    assert_eq!(results.len(), 1);
    assert_eq!(results[0].winner, Some(0));
    assert_eq!(results[0].actors[1].falls, 1);
    assert!(room.directory.list().is_empty());
}

#[test]
fn external_decisions_follow_the_playing_clock_and_invalidate_on_lifecycle_changes() {
    let (mut room, _rx) = start(setup("duel-ai", &[1, 5])).unwrap();
    advance(&mut room, 179);
    let countdown = snapshot(&room);
    assert_eq!(countdown.playing_tick, 0);
    advance(&mut room, 4);
    let playing = snapshot(&room);
    assert_eq!(playing.playing_tick, 3);
    assert!(playing.external_epoch > countdown.external_epoch);
    let decision = |epoch, sequence, observation_tick, hold| PrivateAction::External {
        actor: 1,
        epoch,
        sequence,
        observation_tick,
        hold,
        input: InputFrame {
            seq: 0,
            tick_hint: 0,
            move_x: 1,
            held: 0,
            edges: EDGE_BOMB,
        },
        intent: 0,
    };
    let clock = playing.playing_tick;
    let epoch = playing.external_epoch;
    for invalid in [
        decision(countdown.external_epoch, 1, clock, 2),
        decision(epoch, 1, clock + 1, 2),
        decision(epoch, 1, clock, 0),
        decision(epoch, 1, clock, 46),
    ] {
        assert!(!room.external.as_mut().unwrap().accept(&invalid, clock));
    }
    control(&mut room, decision(epoch, 1, clock, 3));
    assert!(!room
        .external
        .as_mut()
        .unwrap()
        .accept(&decision(epoch, 1, clock, 3), clock));
    advance(&mut room, 10);
    let actor = &room.simulation.as_ref().unwrap().state.actors[1];
    assert_eq!(
        actor.bombs_remaining,
        gunbrawl_core::constants::BOMB.per_life - 1
    );
    assert_eq!(actor.move_velocity, 0.0);
    assert!(!room
        .external
        .as_mut()
        .unwrap()
        .accept(&decision(epoch, 2, clock, 3), clock + 180));

    control(&mut room, PrivateAction::Pause);
    let paused = snapshot(&room);
    assert!(paused.external_epoch > epoch);
    advance(&mut room, 60);
    control(&mut room, PrivateAction::Resume);
    assert_eq!(snapshot(&room).playing_tick, paused.playing_tick);
    advance(&mut room, 180);
    let resumed_epoch = room.external.as_ref().unwrap().epoch();
    assert!(resumed_epoch > paused.external_epoch);
    assert_eq!(room.playing_tick, paused.playing_tick);
    let state = &mut room.simulation.as_mut().unwrap().state;
    state.actors[1].position.y = state.config.map.bounds.bottom + 100.0;
    room.step();
    let after_ringout = room.external.as_ref().unwrap().epoch();
    assert!(after_ringout > resumed_epoch);
    advance(&mut room, 62);
    assert!(room.external.as_ref().unwrap().epoch() > after_ringout);
    let tick = room.playing_tick;
    assert!(!room
        .external
        .as_mut()
        .unwrap()
        .accept(&decision(resumed_epoch, 2, tick, 2), tick));
}

#[test]
fn external_attack_intent_turns_and_fires_without_model_fire_and_rust_bot_fills_the_gap() {
    let (mut room, _rx) = start(setup("duel-ai", &[1, 5])).unwrap();
    advance(&mut room, 180);
    let state = &mut room.simulation.as_mut().unwrap().state;
    state.actors[0].position = gunbrawl_core::types::Vec2::new(340.0, 620.0);
    state.actors[0].airdropping = false;
    state.actors[1].position = gunbrawl_core::types::Vec2::new(940.0, 620.0);
    state.actors[1].airdropping = false;
    let before = state.actors[1].position.x;
    state.actors[1].facing = 1;
    let action = PrivateAction::External {
        actor: 1,
        epoch: room.external.as_ref().unwrap().epoch(),
        sequence: 1,
        observation_tick: 0,
        hold: 1,
        input: InputFrame {
            seq: 0,
            tick_hint: 0,
            move_x: 0,
            held: 0,
            edges: 0,
        },
        intent: 1,
    };
    control(&mut room, action);
    room.step();
    let frame = snapshot(&room);
    assert!(frame
        .events
        .iter()
        .any(|event| event.kind == gunbrawl_proto::EVENT_SHOT && event.actor == 1));
    assert_eq!(frame.actors[1].facing, -1);
    advance(&mut room, 18);
    assert!(room.simulation.as_ref().unwrap().state.actors[1].position.x < before - 20.0);
}

#[test]
fn snapshots_keep_distinct_entity_ids_beyond_one_byte_and_current_timers() {
    use gunbrawl_core::types::{DropState, Vec2, WeaponDrop};
    use gunbrawl_proto::{quantize_vel, EVENT_BOMB};
    let (mut room, _rx) = start(setup("training", &[1, 4])).unwrap();
    advance(&mut room, 181);
    input(&mut room, 0, 1, 0, HELD_FIRE, EDGE_BOMB);
    room.step();
    let state = &mut room.simulation.as_mut().unwrap().state;
    state.projectiles[0].id = 257;
    let bomb = &mut state.bombs[0];
    bomb.id = 513;
    let fuse = (bomb.fuse_remaining * 1000.0).round() as u16;
    let velocity = quantize_vel(bomb.velocity.y as f32);
    state.drops.push(WeaponDrop {
        id: 769,
        weapon: 1,
        position: Vec2::new(120.0, 620.0),
        state: DropState::Active,
        timer: 12.5,
        warning: false,
    });
    control(&mut room, PrivateAction::Pause);
    let frame = snapshot(&room);
    assert_eq!(
        (
            frame.projectiles[0].id,
            frame.bombs[0].id,
            frame.drops[0].id
        ),
        (257, 513, 769)
    );
    assert_eq!(
        (
            frame.bombs[0].fuse_ms,
            frame.bombs[0].vy,
            frame.drops[0].timer_ms
        ),
        (fuse, velocity, 12_500)
    );
    assert!(frame
        .events
        .iter()
        .any(|event| event.kind == EVENT_BOMB && event.actor == 0 && event.other == 255));
}

#[test]
fn snapshots_report_full_reload_and_bomb_cooldowns_from_room_inputs() {
    use gunbrawl_content::Content;
    use gunbrawl_core::FIXED_STEP;
    use gunbrawl_proto::EDGE_RELOAD;

    for weapon in Content::parse().unwrap().weapons {
        let Some(reload_time) = weapon.reload_time else {
            continue;
        };
        let (mut room, _rx) = start(setup("training", &[1, 4])).unwrap();
        control(
            &mut room,
            PrivateAction::SelectWeapon {
                weapon: weapon.id.clone(),
            },
        );
        advance(&mut room, 180);

        // A partial magazine allows manual reload. A single-round magazine
        // starts reloading automatically when fired on the next tick.
        if weapon.max_ammo != Some(1) {
            input(&mut room, 0, 1, 0, HELD_FIRE, 0);
        }
        room.step();
        input(&mut room, 0, 2, 0, HELD_FIRE, EDGE_RELOAD | EDGE_BOMB);
        room.step();
        let started = snapshot(&room);
        assert_eq!(started.acks[0], 2, "{}", weapon.id);
        let actor = started.actors[0];
        let full_ms = (reload_time * 1000.0).round() as u16;
        assert_eq!(
            (actor.reload_ms, actor.bomb_cooldown_ms),
            (full_ms, 600),
            "{}",
            weapon.id
        );

        advance(&mut room, 2);
        let actor = snapshot(&room).actors[0];
        let remaining_ms = ((reload_time - 2.0 * FIXED_STEP) * 1000.0).round() as u16;
        assert_eq!(
            (actor.reload_ms, actor.bomb_cooldown_ms),
            (remaining_ms, 567),
            "{}",
            weapon.id
        );

        advance(&mut room, 34);
        let ready = snapshot(&room);
        assert_eq!(ready.actors[0].bomb_cooldown_ms, 0, "{}", weapon.id);
        assert_eq!(ready.bombs.len(), 1, "{}", weapon.id);
    }
}

#[test]
fn private_match_applies_per_actor_sidearms_infinite_reserve_and_weight_mobility() {
    let mut bad = setup("local-duel", &[1, 2]);
    bad.actors[0].sidearm = "awm".into();
    assert!(start(bad).is_err(), "non-pistol sidearm must be rejected");

    let mut match_setup = setup("local-duel", &[1, 2]);
    match_setup.actors[0].sidearm = "deagle".into();
    match_setup.actors[1].sidearm = "p1911".into();
    let (mut room, _rx) = start(match_setup).unwrap();
    advance(&mut room, 180);

    let initial = snapshot(&room);
    let deagle = room.content.weapon_id("deagle").unwrap();
    let p1911 = room.content.weapon_id("p1911").unwrap();
    assert_eq!(initial.actors[0].weapon, deagle);
    assert_eq!(initial.actors[0].ammo, 8);
    assert_eq!(initial.actors[0].reserve, u16::MAX);
    assert_eq!(initial.actors[1].weapon, p1911);
    assert_eq!(initial.actors[1].ammo, 10);
    assert_eq!(initial.actors[1].reserve, u16::MAX);

    // Move both actors right for 20 ticks: P1911 (0.98) should outpace Deagle (0.93).
    for seq in 1..=20 {
        input(&mut room, 0, seq, 1, 0, 0);
        input(&mut room, 1, seq, 1, 0, 0);
        room.step();
    }
    let after = snapshot(&room);
    assert!(
        after.actors[1].vx > after.actors[0].vx,
        "expected lighter p1911 ({}) to run faster than deagle ({})",
        after.actors[1].vx,
        after.actors[0].vx
    );
}

#[test]
fn gatling_300_900_ammo_survives_snapshot_and_hellfire_homes_on_target() {
    let (mut room, _rx) = start(setup("training", &[1, 4])).unwrap();
    control(
        &mut room,
        PrivateAction::SelectWeapon {
            weapon: "gatling".into(),
        },
    );
    advance(&mut room, 182);
    let snap = snapshot(&room);
    assert_eq!(snap.actors[0].ammo, 300);
    assert_eq!(snap.actors[0].reserve, 900);

    // Switch to hellfire, place dummy above the firing line, and verify vertical steering.
    control(
        &mut room,
        PrivateAction::SelectWeapon {
            weapon: "hellfire".into(),
        },
    );
    {
        let state = &mut room.simulation.as_mut().unwrap().state;
        state.actors[0].position = gunbrawl_core::types::Vec2::new(300.0, 500.0);
        state.actors[0].facing = 1;
        state.actors[1].position = gunbrawl_core::types::Vec2::new(720.0, 320.0);
        state.actors[1].protection_remaining = 0.0;
    }
    input(&mut room, 0, 1, 0, HELD_FIRE, 0);
    advance(&mut room, 6);
    let rocket = room
        .simulation
        .as_ref()
        .unwrap()
        .state
        .projectiles
        .first()
        .expect("hellfire missile in flight");
    assert!(
        rocket.velocity.y < -50.0,
        "expected hellfire missile to steer upward toward target, got vy={}",
        rocket.velocity.y
    );
}

#[test]
fn admin_ai_room_overrides_and_combat_tuning_apply_to_duel_ai_only() {
    use super::{RoomConfig, RoomRules};
    use crate::lobby::RoomDirectory;
    use crate::metrics::Metrics;
    use gunbrawl_content::Content;
    use std::sync::Arc;

    let content = Arc::new(Content::parse().expect("content"));
    let rules = RoomRules {
        weapon_scale: 1.5,
        fire_rate_scale: 2.0,
        ammo_scale: 2.0,
        countdown_seconds: 1,
        drop_interval_seconds: 4.0,
        max_active_drops: 5,
        ultimate_drop_weight_scale: 0.0,
        private_apply_overrides: true,
        ai_stocks_override: 6,
        ai_duration_override: 240,
        ai_map_override: "neon-city".into(),
        ai_drop_mode_override: 1,
        ai_difficulty_override: 2,
        ai_sidearm: "deagle".into(),
        ai_total_actors: 4,
        ..RoomRules::default()
    };

    let mut room = Room::new(
        "private-ai-test".into(),
        RoomConfig {
            map: "sky-citadel".into(),
            stocks: 3,
            duration: 180,
            drop_mode: 0,
        },
        content.clone(),
        Arc::new(Metrics::default()),
        None,
        Arc::new(RoomDirectory::default()),
        rules,
    );
    let (tx, _rx) = mpsc::unbounded_channel();
    let duel = PrivateMatch {
        mode: "duel-ai".into(),
        map: "sky-citadel".into(),
        stocks: 3,
        duration: 180,
        drop_mode: 0,
        seed: 77,
        actors: vec![
            PrivateActor {
                name: "P1".into(),
                kind: 1,
                difficulty: 1,
                sidearm: "p1911".into(),
                hexes: Vec::new(),
            },
            PrivateActor {
                name: "AI 1".into(),
                kind: 3,
                difficulty: 0,
                sidearm: "pistol".into(),
                hexes: Vec::new(),
            },
        ],
        training_completed: 0,
        campaign_level: None,
    };
    room.start_private(
        Player {
            id: 1,
            name: "P1".into(),
        },
        tx,
        duel,
    )
    .expect("duel-ai room should start with admin overrides");

    let sim = room.simulation.as_ref().expect("simulation");
    assert_eq!(sim.state.config.map.id, "neon-city");
    assert_eq!(sim.state.config.stocks, 6);
    assert_eq!(sim.state.config.duration, 240.0);
    assert_eq!(sim.state.config.countdown, 1.0);
    assert_eq!(
        sim.state.config.drop_mode,
        gunbrawl_core::types::DropMode::Standard
    );
    // 1v1 人机房应被后台目标人数 4 自动补齐为 1 人类 + 3 AI，且 AI 统一为困难 + Deagle。
    assert_eq!(sim.state.actors.len(), 4);
    let deagle_id = content.weapon_id("deagle").unwrap();
    let p1911_id = content.weapon_id("p1911").unwrap();
    assert_eq!(sim.state.actors[0].weapon.weapon, p1911_id);
    for bot in &sim.state.actors[1..] {
        assert_eq!(
            bot.config.control,
            gunbrawl_core::types::Control::Bot(gunbrawl_core::types::Difficulty::Hard)
        );
        assert_eq!(bot.weapon.weapon, deagle_id);
    }
    // 校验战斗倍率：击退 1.5x（含爆炸）、射速 2x（间隔减半）、弹药 2x。
    let base_rpg = &content.weapons[content.weapon_id("rpg7").unwrap() as usize];
    let scaled_rpg = &sim.state.config.weapons[content.weapon_id("rpg7").unwrap() as usize];
    assert!((scaled_rpg.knockback - base_rpg.knockback * 1.5).abs() < 1e-6);
    assert!(
        (scaled_rpg.explosion.unwrap().center_impulse
            - base_rpg.explosion.unwrap().center_impulse * 1.5)
            .abs()
            < 1e-6
    );
    assert!((scaled_rpg.interval - base_rpg.interval / 2.0).abs() < 1e-6);
    assert_eq!(
        scaled_rpg.reserve_ammo,
        Some(base_rpg.reserve_ammo.unwrap() * 2)
    );
}

#[test]
fn automatics_push_back_a_runner_on_the_training_deck() {
    use gunbrawl_core::{types::ActorInput, FIXED_STEP, TICK_RATE};

    let mut shooter = ActorInput::IDLE;
    shooter.shoot_held = true;
    let mut runner = ActorInput::IDLE;
    runner.move_x = -1;
    let inputs = [Some(shooter), Some(runner), None, None];

    let mut max_standard_ringout = 0;
    let mut gatling_ringout = 0;
    for (weapon, minimum_push) in [
        ("uzi", 70.0),
        ("ump45", 80.0),
        ("vector", 95.0),
        ("m416", 105.0),
        ("scar-l", 115.0),
        ("akm", 125.0),
        ("gatling", 60.0),
    ] {
        let (mut room, _rx) = start(setup("training", &[1, 4])).unwrap();
        advance(&mut room, 182);
        let weapon_id = room.content.weapon_id(weapon).unwrap();
        let simulation = room.simulation.as_mut().unwrap();
        assert!(simulation.select_training_weapon(weapon_id));
        assert!(simulation.place_training_dummy(0));
        let initial_x = simulation.state.actors[1].position.x;
        let mut ringout_frame = 0;
        for frame in 1..=2 * TICK_RATE {
            simulation.step(FIXED_STEP, &inputs);
            let target = &simulation.state.actors[1];
            if frame == TICK_RATE / 2 {
                let push = target.position.x - initial_x;
                assert!(push >= minimum_push, "{weapon}: {push:.1}px after 0.5s");
            }
            if target.status == ActorStatus::Respawning {
                ringout_frame = frame;
                break;
            }
        }
        assert_eq!(
            simulation.state.actors[1].status,
            ActorStatus::Respawning,
            "{weapon} should ring out the runner within 2s"
        );
        if weapon == "gatling" {
            gatling_ringout = ringout_frame;
        } else {
            max_standard_ringout = max_standard_ringout.max(ringout_frame);
            assert!(
                ringout_frame <= 110,
                "{weapon}: ringout took {ringout_frame} frames"
            );
        }
    }
    assert!(
        gatling_ringout > 0 && gatling_ringout < max_standard_ringout,
        "gatling ({gatling_ringout}f) should ring out faster than standard automatics (max {max_standard_ringout}f)"
    );
}

#[test]
fn rocket_explosion_deals_only_mild_self_knockback_to_shooter() {
    let (mut room, _rx) = start(setup("training", &[1, 4])).unwrap();
    control(&mut room, PrivateAction::SetDummy { moving: false });
    control(
        &mut room,
        PrivateAction::SelectWeapon {
            weapon: "rpg7".into(),
        },
    );
    advance(&mut room, 182);
    {
        let state = &mut room.simulation.as_mut().unwrap().state;
        state.actors[0].position = gunbrawl_core::types::Vec2::new(600.0, 620.0);
        state.actors[0].facing = 1;
        state.actors[0].protection_remaining = 0.0;
        state.actors[1].position = gunbrawl_core::types::Vec2::new(710.0, 620.0);
        state.actors[1].protection_remaining = 0.0;
    }
    input(&mut room, 0, 1, 0, HELD_FIRE, 0);
    advance(&mut room, 6);
    let state = &room.simulation.as_ref().unwrap().state;
    let self_imp = state.actors[0].impulse.x.hypot(state.actors[0].impulse.y);
    let enemy_imp = state.actors[1].impulse.x.hypot(state.actors[1].impulse.y);
    assert!(
        enemy_imp > 1000.0,
        "enemy should take heavy blast knockback, got {enemy_imp}"
    );
    assert!(
        self_imp > 0.0 && self_imp < 450.0,
        "shooter should only take mild self-knockback, got {self_imp}"
    );
    assert!(
        state.actors[0].impulse.x < 0.0,
        "shooter should be nudged slightly backward, got {}",
        state.actors[0].impulse.x
    );
}

#[test]
fn sniper_hits_point_blank_and_vertical_graze_without_hitting_behind() {
    // 1. 贴脸 4 px 命中前方敌人
    let (mut room, _rx) = start(setup("training", &[1, 4])).unwrap();
    control(&mut room, PrivateAction::SetDummy { moving: false });
    control(
        &mut room,
        PrivateAction::SelectWeapon {
            weapon: "awm".into(),
        },
    );
    advance(&mut room, 182);
    {
        let state = &mut room.simulation.as_mut().unwrap().state;
        state.actors[0].position = gunbrawl_core::types::Vec2::new(600.0, 620.0);
        state.actors[0].facing = 1;
        state.actors[0].protection_remaining = 0.0;
        state.actors[1].position = gunbrawl_core::types::Vec2::new(604.0, 620.0);
        state.actors[1].protection_remaining = 0.0;
    }
    input(&mut room, 0, 1, 0, HELD_FIRE, 0);
    advance(&mut room, 1);
    let state = &room.simulation.as_ref().unwrap().state;
    assert!(
        state.actors[1].impulse.x > 1000.0,
        "point-blank awm should hit enemy 4 px ahead, got {}",
        state.actors[1].impulse.x
    );

    // 2. 敌人在背后 20 px 不误伤
    let (mut room_back, _rx2) = start(setup("training", &[1, 4])).unwrap();
    control(&mut room_back, PrivateAction::SetDummy { moving: false });
    control(
        &mut room_back,
        PrivateAction::SelectWeapon {
            weapon: "awm".into(),
        },
    );
    advance(&mut room_back, 182);
    {
        let state = &mut room_back.simulation.as_mut().unwrap().state;
        state.actors[0].position = gunbrawl_core::types::Vec2::new(600.0, 620.0);
        state.actors[0].facing = 1;
        state.actors[0].protection_remaining = 0.0;
        state.actors[1].position = gunbrawl_core::types::Vec2::new(580.0, 620.0);
        state.actors[1].protection_remaining = 0.0;
    }
    input(&mut room_back, 0, 1, 0, HELD_FIRE, 0);
    advance(&mut room_back, 2);
    let state_back = &room_back.simulation.as_ref().unwrap().state;
    assert!(
        state_back.actors[1].impulse.x.abs() < 1e-6,
        "awm must not hit enemy behind shooter, got {}",
        state_back.actors[1].impulse.x
    );

    // 3. 高速狙击 2.5 px 垂直擦边命中（目标站地面 y = 620 头顶 568；射手 y = 608，首帧下落 0.5 px 至 608.5，枪口 y = 565.5，处于 ±4 px 容错内）
    let (mut room_graze, _rx3) = start(setup("training", &[1, 4])).unwrap();
    control(&mut room_graze, PrivateAction::SetDummy { moving: false });
    control(
        &mut room_graze,
        PrivateAction::SelectWeapon {
            weapon: "awm".into(),
        },
    );
    advance(&mut room_graze, 182);
    {
        let state = &mut room_graze.simulation.as_mut().unwrap().state;
        state.actors[0].position = gunbrawl_core::types::Vec2::new(600.0, 608.0);
        state.actors[0].grounded_on = None;
        state.actors[0].facing = 1;
        state.actors[0].protection_remaining = 0.0;
        state.actors[1].position = gunbrawl_core::types::Vec2::new(680.0, 620.0);
        state.actors[1].protection_remaining = 0.0;
    }
    input(&mut room_graze, 0, 1, 0, HELD_FIRE, 0);
    advance(&mut room_graze, 1);
    let state_graze = &room_graze.simulation.as_ref().unwrap().state;
    assert!(
        state_graze.actors[1].impulse.x > 1000.0,
        "sniper should hit 2.5 px vertical graze, got {}",
        state_graze.actors[1].impulse.x
    );
}

#[test]
fn training_range_supports_distance_presets_immediate_drop_and_four_dummy_modes() {
    let (mut room, _rx) = start(setup("training", &[1, 4])).unwrap();
    advance(&mut room, 182);

    // 1. 一键摆距（近 180 / 中 420 / 远 740），不触发倒计时且清空冲量
    for (preset, expected_gap) in [(0_u8, 180.0_f64), (1, 420.0), (2, 740.0)] {
        control(
            &mut room,
            PrivateAction::TrainingRange {
                command: 2,
                value: preset,
            },
        );
        let state = &room.simulation.as_ref().unwrap().state;
        assert_eq!(state.phase, gunbrawl_core::types::MatchPhase::Playing);
        let gap = (state.actors[1].position.x - state.actors[0].position.x).abs();
        assert!(
            (gap - expected_gap).abs() < 1.0,
            "preset {preset} expected gap {expected_gap}, got {gap}"
        );
    }

    // 2. 一键空投立即生成补给箱
    control(
        &mut room,
        PrivateAction::TrainingRange {
            command: 3,
            value: 0,
        },
    );
    assert!(
        !room.simulation.as_ref().unwrap().state.drops.is_empty(),
        "immediate training drop should spawn a crate"
    );

    // 3. 切换跳台身法靶（2）后假人会主动离地跳跃
    control(
        &mut room,
        PrivateAction::TrainingRange {
            command: 1,
            value: 2,
        },
    );
    let mut jumped = false;
    for _ in 0..110 {
        room.step();
        if room.simulation.as_ref().unwrap().state.actors[1]
            .grounded_on
            .is_none()
        {
            jumped = true;
            break;
        }
    }
    assert!(jumped, "evade dummy mode should jump periodically");

    // 4. 切换实战对枪靶（3）启用内置 Bot，切回静止靶（0）停止移动并关闭 Bot
    control(
        &mut room,
        PrivateAction::TrainingRange {
            command: 1,
            value: 3,
        },
    );
    assert!(
        room.bots[1].is_some(),
        "combat dummy mode should attach bot"
    );
    control(
        &mut room,
        PrivateAction::TrainingRange {
            command: 1,
            value: 0,
        },
    );
    assert!(room.bots[1].is_none(), "static dummy mode should clear bot");
    assert!(!snapshot(&room).dummy_moving);
}

#[test]
fn airdrop_spawn_descends_in_about_five_seconds_allows_two_delay_jumps_and_fast_air_bombs() {
    use gunbrawl_core::constants::{AIRDROP, BOMB, PROTECTION_TIME};
    use gunbrawl_proto::EDGE_BOMB;

    // 1. 开局进入极高空加速空降，快照 flags bit 3 同步 airdropping = true，落地前无无敌
    let (mut room, _rx) = start(setup("local-duel", &[1, 2])).unwrap();
    advance(&mut room, 182);
    let start_snap = snapshot(&room);
    assert_ne!(
        start_snap.actors[0].flags & 8,
        0,
        "actor 0 should start in airdrop mode"
    );
    assert_eq!(
        (start_snap.actors[0].flags >> 1) & 3,
        2,
        "airdrop starts with 2 delay jumps"
    );
    assert_eq!(start_snap.actors[0].protection, 0);
    let y0 = room.simulation.as_ref().unwrap().state.actors[0].position.y;
    assert!((y0 - AIRDROP.spawn_y).abs() < 4.0);

    // 2. 空降一开始即可延迟跳两次并空投高速炸弹（比加速中的人快得多）
    input(&mut room, 0, 1, 1, 0, EDGE_JUMP | EDGE_BOMB);
    advance(&mut room, 2);
    let after_first = snapshot(&room);
    assert_eq!((after_first.actors[0].flags >> 1) & 3, 1);
    assert_eq!(after_first.bombs.len(), 1);
    let bomb_vy = gunbrawl_proto::dequantize_vel(after_first.bombs[0].vy) as f64;
    assert!(
        bomb_vy >= BOMB.air_drop_velocity_y,
        "airborne bomb should plummet fast, got vy={bomb_vy}"
    );
    advance(&mut room, 12);
    {
        let state = &room.simulation.as_ref().unwrap().state;
        assert!(
            state.bombs[0].position.y > state.actors[0].position.y + 120.0,
            "bomb must fall much faster than airborne player"
        );
    }

    // 第 2 次延迟跳成功
    input(&mut room, 0, 2, 0, 0, EDGE_JUMP);
    advance(&mut room, 2);
    assert_eq!((snapshot(&room).actors[0].flags >> 1) & 3, 0);

    // 3. 自由加速下落约 5 秒落地，无匀速封顶，落地瞬间立即获得落地无敌时间
    let (mut freefall, _rx2) = start(setup("local-duel", &[1, 2])).unwrap();
    advance(&mut freefall, 182);
    let mut land_ticks = 0u32;
    let mut vy_before_land = 0.0;
    for tick in 1..=450 {
        let prev_vy = freefall.simulation.as_ref().unwrap().state.actors[0].vertical_velocity;
        freefall.step();
        if freefall.simulation.as_ref().unwrap().state.actors[0]
            .grounded_on
            .is_some()
        {
            vy_before_land = prev_vy;
            land_ticks = tick;
            break;
        }
    }
    let prot_at_landing =
        freefall.simulation.as_ref().unwrap().state.actors[0].protection_remaining;
    advance(&mut freefall, 2);
    let land_secs = land_ticks as f64 / 60.0;
    assert!(
        (1.8..=2.9).contains(&land_secs),
        "high-altitude freefall should land briskly around ~2.4s, got {land_secs:.2}s"
    );
    assert!(
        vy_before_land >= AIRDROP.terminal_speed - 1.0,
        "freefall should accelerate to full terminal speed, got vy={vy_before_land}"
    );
    assert!(
        (prot_at_landing - PROTECTION_TIME).abs() < 0.1,
        "landing from airdrop must grant invulnerability, got {prot_at_landing}"
    );
    assert_eq!(
        snapshot(&freefall).actors[0].flags & 8,
        0,
        "landing must clear airdropping flag"
    );
}

#[test]
fn hex_arsenal_drop_grants_weapons_and_guarantees_ultimate_every_third_grant() {
    let mut cfg = setup("training", &[1, 4]);
    cfg.actors[0].hexes = vec!["arsenal-drop".into()];
    let (mut room, _rx) = start(cfg.clone()).unwrap();
    advance(&mut room, 182); // finish countdown

    // Verify snapshot encodes active arsenal timer/count: (count_mod << 4) | secs
    let first_snap = snapshot(&room);
    let encoded_secs = first_snap.actors[0].arsenal_state & 0x0f;
    let encoded_mod = first_snap.actors[0].arsenal_state >> 4;
    assert!((11..=12).contains(&encoded_secs));
    assert_eq!(encoded_mod, 0);

    let mut grants: Vec<(u8, u8)> = Vec::new();
    let mut last_tick = first_snap.tick;
    for _ in 0..(38 * 60) {
        room.step();
        let snap = snapshot(&room);
        if snap.tick == last_tick {
            continue;
        }
        last_tick = snap.tick;
        for ev in &snap.events {
            if ev.kind == gunbrawl_proto::EVENT_HEX && ev.actor == 0 && ev.object == 0 {
                grants.push((ev.weapon, ev.other));
            }
        }
    }
    assert_eq!(grants.len(), 3, "expected 3 grants in 38s, got {grants:?}");
    let weapons = &room.content.weapons;
    assert_eq!(grants[0].1, 1);
    assert_eq!(grants[1].1, 2);
    assert_eq!(grants[2].1, 3);
    assert_eq!(
        weapons[grants[0].0 as usize].tier,
        gunbrawl_core::types::WeaponTier::Standard
    );
    assert_eq!(
        weapons[grants[1].0 as usize].tier,
        gunbrawl_core::types::WeaponTier::Standard
    );
    assert_eq!(
        weapons[grants[2].0 as usize].tier,
        gunbrawl_core::types::WeaponTier::Ultimate,
        "3rd arsenal grant must be an ultimate weapon"
    );

    // Determinism check: identical seed produces identical grant sequence
    let (mut room2, _rx2) = start(cfg).unwrap();
    advance(&mut room2, 182);
    let mut grants2: Vec<(u8, u8)> = Vec::new();
    let mut last_tick2 = snapshot(&room2).tick;
    for _ in 0..(38 * 60) {
        room2.step();
        let snap = snapshot(&room2);
        if snap.tick == last_tick2 {
            continue;
        }
        last_tick2 = snap.tick;
        for ev in &snap.events {
            if ev.kind == gunbrawl_proto::EVENT_HEX && ev.actor == 0 && ev.object == 0 {
                grants2.push((ev.weapon, ev.other));
            }
        }
    }
    assert_eq!(grants, grants2);
}

#[test]
fn hex_triple_jump_and_training_hotswap_work_end_to_end() {
    let (mut room, _rx) = start(setup("training", &[1, 4])).unwrap();
    advance(&mut room, 182);
    // Let player land cleanly on ground
    advance(&mut room, 180);
    assert!(room.simulation.as_ref().unwrap().state.actors[0]
        .grounded_on
        .is_some());

    // Hot-swap Hex Augments in training room
    control(
        &mut room,
        PrivateAction::SetTrainingHexes {
            hexes: vec!["triple-jump".into(), "bomb-belt".into()],
        },
    );
    room.step();
    {
        let p0 = &room.simulation.as_ref().unwrap().state.actors[0];
        assert_eq!(p0.jumps_remaining, 3);
        assert_eq!(
            p0.bombs_remaining,
            gunbrawl_core::constants::BOMB.per_life + 3
        );
    }

    // Perform 3 consecutive jumps while airborne
    input(&mut room, 0, 1, 0, 0, EDGE_JUMP);
    advance(&mut room, 5);
    assert_eq!(
        room.simulation.as_ref().unwrap().state.actors[0].jumps_remaining,
        2
    );
    input(&mut room, 0, 2, 0, 0, EDGE_JUMP);
    advance(&mut room, 5);
    assert_eq!(
        room.simulation.as_ref().unwrap().state.actors[0].jumps_remaining,
        1
    );
    input(&mut room, 0, 3, 0, 0, EDGE_JUMP);
    advance(&mut room, 5);
    assert_eq!(
        room.simulation.as_ref().unwrap().state.actors[0].jumps_remaining,
        0
    );
}

#[test]
fn hex_martyrdom_bounty_and_clutch_trigger_cleanly() {
    let mut cfg = setup("local-duel", &[1, 2]);
    cfg.actors[0].hexes = vec![
        "martyrdom-nova".into(),
        "bounty-rampage".into(),
        "clutch-anchor".into(),
    ];
    let (mut room, _rx) = start(cfg).unwrap();
    advance(&mut room, 182);

    // Place both actors close together on main platform with protection cleared
    {
        let sim = room.simulation.as_mut().unwrap();
        let (px, py) = (
            sim.state.config.map.platforms[0].x,
            sim.state.config.map.platforms[0].y,
        );
        sim.state.actors[0].position = gunbrawl_core::types::Vec2::new(px + 120.0, py);
        sim.state.actors[0].grounded_on = Some(0);
        sim.state.actors[0].airdropping = false;
        sim.state.actors[0].protection_remaining = 0.0;
        sim.state.actors[1].position = gunbrawl_core::types::Vec2::new(px + 210.0, py);
        sim.state.actors[1].grounded_on = Some(0);
        sim.state.actors[1].airdropping = false;
        sim.state.actors[1].protection_remaining = 0.0;

        // Trigger a reload completion on actor 0 -> martyrdom-nova shockwave blasts actor 1, self immune
        sim.state.actors[0].weapon.ammo = Some(2);
        sim.state.actors[0].reload_remaining = 0.01;
    }
    room.step();
    {
        let state = &room.simulation.as_ref().unwrap().state;
        assert!(
            state.actors[1].impulse.x > 200.0,
            "reload shockwave should knock nearby enemy away, got {}",
            state.actors[1].impulse.x
        );
        assert!(
            state.actors[0].impulse.x.abs() < 1e-3,
            "martyrdom shockwave must not knock back owner"
        );
    }

    // Push actor 1 out of bounds with last_hit credited to actor 0 -> bounty-rampage activates frenzy
    {
        let sim = room.simulation.as_mut().unwrap();
        sim.state.actors[0].weapon.ammo = Some(1);
        let bombs_before = sim.state.actors[0].bombs_remaining;
        sim.state.actors[1].last_hit = Some(gunbrawl_core::types::LastHit {
            by: 0,
            at: sim.state.elapsed,
        });
        sim.state.actors[1].position.y = sim.state.config.map.bounds.bottom + 80.0;
        // Also move actor 0 near map left edge so clutch-anchor activates
        sim.state.actors[0].position.x = 180.0;
        advance(&mut room, 2);
        let snap = snapshot(&room);
        let state = &room.simulation.as_ref().unwrap().state;
        assert_eq!(state.actors[0].bombs_remaining, bombs_before + 1);
        assert!(state.actors[0].hex_state.frenzy_remaining > 5.5);
        assert!(state.actors[0].hex_state.clutch_active);
        assert_ne!(snap.actors[0].flags & 16, 0, "frenzy flag should be set");
        assert_ne!(snap.actors[0].flags & 32, 0, "clutch flag should be set");
        assert!(snap.actors[0].frenzy_tenths >= 55);
    }
}
