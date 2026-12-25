use criterion::{black_box, criterion_group, criterion_main, Criterion, Throughput};
use gunbrawl_proto::{
    decode, encode, encode_into, ActorSnap, BombSnap, DropSnap, EventSnap, ProjSnap, Snapshot,
    EVENT_HIT, PHASE_PLAYING,
};

fn sample_snapshot() -> Snapshot {
    let actor = ActorSnap {
        id: 0,
        x: 1600,
        y: -320,
        vx: 240,
        vy: -160,
        impulse_x: 480,
        impulse_y: -320,
        facing: 1,
        flags: 0b1011,
        status: 0,
        stocks: 3,
        weapon: 2,
        ammo: 12,
        reserve: 48,
        fire_cd: 0,
        reload_ms: 0,
        protection: 0,
        respawn: 0,
        grounded_platform: 4,
        drop_platform: u8::MAX,
        drop_timer: 0,
        coyote_timer: 2,
        jump_timer: 0,
        bombs: 2,
        bomb_cooldown_ms: 0,
        knockouts: 1,
        falls: 0,
        self_falls: 0,
        arsenal_state: 0,
        frenzy_tenths: 0,
    };
    Snapshot {
        tick: 12_345,
        server_ms: 205_750,
        phase: PHASE_PLAYING,
        remaining_ms: 120_000,
        countdown_ms: 0,
        overtime: false,
        training_completed: 0,
        dummy_moving: false,
        external_epoch: 0,
        playing_tick: 12_000,
        acks: [42, 41, 40, 0],
        actors: vec![
            actor,
            ActorSnap { id: 1, ..actor },
            ActorSnap { id: 2, ..actor },
            ActorSnap { id: 3, ..actor },
        ],
        projectiles: (0..20)
            .map(|index| ProjSnap {
                id: index as u32,
                owner: (index % 4) as u8,
                weapon: 2,
                x: 900 + index * 40,
                y: 300,
                vx: 960,
                vy: -480,
            })
            .collect(),
        bombs: vec![BombSnap {
            id: 1,
            owner: 0,
            x: 640,
            y: 500,
            fuse_ms: 1200,
            vx: 10,
            vy: -4,
        }],
        drops: vec![DropSnap {
            id: 1,
            weapon: 5,
            x: 320,
            y: 445,
            state: 1,
            warning: false,
            timer_ms: 4000,
        }],
        events: vec![EventSnap {
            kind: EVENT_HIT,
            actor: 0,
            x: 1600,
            y: -348,
            weapon: 0,
            object: 0,
            other: 255,
            radius: 0,
        }],
    }
}

fn codec(c: &mut Criterion) {
    let snapshot = sample_snapshot();
    let bytes = encode(&snapshot).expect("encode");
    println!("snapshot wire size: {} bytes", bytes.len());

    let mut group = c.benchmark_group("snapshot");
    group.throughput(Throughput::Bytes(bytes.len() as u64));
    group.bench_function("encode_into (reused buffer)", |b| {
        let mut buffer = Vec::with_capacity(1024);
        b.iter(|| {
            encode_into(black_box(&snapshot), &mut buffer).expect("encode");
            black_box(buffer.len());
        });
    });
    group.bench_function("decode", |b| {
        b.iter(|| black_box(decode::<Snapshot>(black_box(&bytes)).expect("decode")));
    });
    group.finish();
}

criterion_group!(benches, codec);
criterion_main!(benches);
