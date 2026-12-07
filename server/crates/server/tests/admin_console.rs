//! Admin console: login gate, session cookie, settings persistence.

use axum::body::Body;
use axum::http::{header, Request, StatusCode};
use gunbrawl_server::admin::MtlsConfig;
use gunbrawl_server::{admin, persist, router, AppState};
use http_body_util::BodyExt;
use tower::ServiceExt;

const PASSWORD: &str = "test-password-123";
const MTLS_SECRET: &str = "proxy-secret-0123456789abcdef";
const MTLS_FINGERPRINT: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const OTHER_FINGERPRINT: &str = "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210";

async fn body_text(response: axum::response::Response) -> String {
    let bytes = response
        .into_body()
        .collect()
        .await
        .expect("body")
        .to_bytes();
    String::from_utf8(bytes.to_vec()).expect("utf8")
}

fn form(path: &str, body: &str, cookie: Option<&str>) -> Request<Body> {
    let builder = Request::builder()
        .method("POST")
        .uri(path)
        .header(header::CONTENT_TYPE, "application/x-www-form-urlencoded");
    let builder = match cookie {
        Some(value) => builder.header(header::COOKIE, value),
        None => builder,
    };
    builder.body(Body::from(body.to_string())).expect("request")
}

fn get(path: &str, cookie: Option<&str>) -> Request<Body> {
    let builder = Request::builder().uri(path);
    let builder = match cookie {
        Some(value) => builder.header(header::COOKIE, value),
        None => builder,
    };
    builder.body(Body::empty()).expect("request")
}

async fn seeded_state() -> AppState {
    let dir = std::env::temp_dir().join(format!("gb-admin-{}-{}", std::process::id(), line!()));
    std::fs::create_dir_all(&dir).expect("temp dir");
    let credentials = dir.join("admin-credentials.txt");
    std::env::set_var("GUNBRAWL_ADMIN_FILE", &credentials);
    std::env::set_var("GUNBRAWL_ADMIN_PASSWORD", PASSWORD);

    let state = AppState::new("web/dist");
    assert!(persist::init(state.persist(), ":memory:").await);
    admin::ensure_admin(state.persist().pool().as_ref(), &state.admin_state()).await;
    assert!(
        credentials.exists(),
        "bootstrap credentials should be written"
    );
    state
}

#[tokio::test]
async fn the_console_is_closed_without_a_session() {
    let state = seeded_state().await;
    let app = router(state);

    for path in ["/admin", "/admin/rooms", "/admin/weapons"] {
        let response = app
            .clone()
            .oneshot(get(path, None))
            .await
            .expect("response");
        assert_eq!(response.status(), StatusCode::SEE_OTHER, "{path}");
        assert_eq!(
            response
                .headers()
                .get(header::LOCATION)
                .and_then(|v| v.to_str().ok()),
            Some("/admin/login"),
            "{path}",
        );
    }

    let login_page = app
        .oneshot(get("/admin/login", None))
        .await
        .expect("login page");
    assert_eq!(login_page.status(), StatusCode::OK);
    assert!(body_text(login_page).await.contains("管理员登录"));
}

#[tokio::test]
async fn a_wrong_password_is_rejected_and_the_right_one_returns_a_cookie() {
    let state = seeded_state().await;
    let app = router(state);

    let bad = app
        .clone()
        .oneshot(form("/admin/login", "username=admin&password=nope", None))
        .await
        .expect("bad login");
    assert_eq!(bad.status(), StatusCode::UNAUTHORIZED);

    let good = app
        .oneshot(form(
            "/admin/login",
            &format!("username=admin&password={PASSWORD}"),
            None,
        ))
        .await
        .expect("good login");
    assert_eq!(good.status(), StatusCode::SEE_OTHER);
    let cookie = good
        .headers()
        .get(header::SET_COOKIE)
        .and_then(|value| value.to_str().ok())
        .expect("session cookie")
        .to_string();
    assert!(cookie.contains("HttpOnly"), "{cookie}");
    assert!(cookie.contains("SameSite=Strict"), "{cookie}");
}

#[tokio::test]
async fn settings_saved_in_the_console_are_persisted() {
    let state = seeded_state().await;
    let app = router(state.clone());

    let login = app
        .clone()
        .oneshot(form(
            "/admin/login",
            &format!("username=admin&password={PASSWORD}"),
            None,
        ))
        .await
        .expect("login");
    let cookie = login
        .headers()
        .get(header::SET_COOKIE)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.split(';').next())
        .expect("cookie pair")
        .to_string();

    let save = app
        .clone()
        .oneshot(form(
            "/admin/config",
            "stocks_override=5&duration_override=300&knockback_scale=1.5\
             &map_override=&drop_mode_override=-1&bot_difficulty=2&bot_fill=1",
            Some(&cookie),
        ))
        .await
        .expect("save");
    assert_eq!(save.status(), StatusCode::SEE_OTHER);
    assert_eq!(state.settings().stocks_override, 5, "memory updated");
    assert!((state.settings().knockback_scale - 1.5).abs() < f32::EPSILON);
    assert!(state.settings().bot_fill);
    assert_eq!(state.settings().bot_difficulty, 2);

    let reloaded = gunbrawl_server::settings::load(state.persist().pool().as_ref()).await;
    assert_eq!(reloaded.stocks_override, 5, "database updated");
    assert_eq!(reloaded.duration_override, 300);

    let page = app
        .oneshot(get("/admin", Some(&cookie)))
        .await
        .expect("dashboard");
    assert_eq!(page.status(), StatusCode::OK);
    let body = body_text(page).await;
    assert!(body.contains("游戏配置"), "dashboard should render");
    let stocks_input = body
        .split("name=\"stocks_override\"")
        .nth(1)
        .map(|tail| tail.chars().take(120).collect::<String>())
        .unwrap_or_default();
    assert!(
        body.contains(r#"value="5""#),
        "saved stocks value should show; input was: {stocks_input}",
    );
}

#[tokio::test]
async fn the_weapon_reference_lists_the_content_pack() {
    let state = seeded_state().await;
    let app = router(state.clone());
    let login = app
        .clone()
        .oneshot(form(
            "/admin/login",
            &format!("username=admin&password={PASSWORD}"),
            None,
        ))
        .await
        .expect("login");
    let cookie = login
        .headers()
        .get(header::SET_COOKIE)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.split(';').next())
        .expect("cookie pair")
        .to_string();

    let page = app
        .oneshot(get("/admin/weapons", Some(&cookie)))
        .await
        .expect("weapons page");
    assert_eq!(page.status(), StatusCode::OK);
    let body = body_text(page).await;
    assert!(
        body.contains(&format!("共 {} 把", state.content().weapons.len())),
        "count line"
    );
    let first = &state.content().weapons[0];
    assert!(body.contains(&first.name), "should list {}", first.name);
}

#[tokio::test]
async fn mtls_pinned_certificate_auto_logs_in_and_issues_session_cookie() {
    let state = seeded_state().await;
    state.admin_state().set_mtls(MtlsConfig::new(
        MTLS_SECRET,
        [MTLS_FINGERPRINT.to_string()],
        "admin",
    ));
    let app = router(state.clone());

    let request = Request::builder()
        .uri("/admin")
        .header("x-admin-proxy-secret", MTLS_SECRET)
        .header(
            "x-admin-client-fingerprint",
            MTLS_FINGERPRINT.to_ascii_uppercase(),
        )
        .header("x-admin-client-subject", "CN=gunbrawl-admin-device")
        .header("x-forwarded-proto", "https")
        .body(Body::empty())
        .expect("request");
    let response = app.clone().oneshot(request).await.expect("dashboard");
    assert_eq!(response.status(), StatusCode::OK);
    let cookie_header = response
        .headers()
        .get(header::SET_COOKIE)
        .and_then(|value| value.to_str().ok())
        .expect("auto-login should set session cookie")
        .to_string();
    assert!(cookie_header.contains("HttpOnly"), "{cookie_header}");
    assert!(cookie_header.contains("SameSite=Strict"), "{cookie_header}");
    assert!(cookie_header.contains("Secure"), "{cookie_header}");
    let body = body_text(response).await;
    assert!(body.contains("游戏配置"));
    assert!(body.contains("已绑定 1 张客户端证书指纹"));

    let cookie = cookie_header.split(';').next().expect("cookie pair");
    let save = app
        .clone()
        .oneshot(form(
            "/admin/config",
            "stocks_override=4&duration_override=240&knockback_scale=1.2\
             &map_override=&drop_mode_override=-1&bot_difficulty=1",
            Some(cookie),
        ))
        .await
        .expect("save with issued cookie");
    assert_eq!(save.status(), StatusCode::SEE_OTHER);
    assert_eq!(state.settings().stocks_override, 4);

    let login_redirect = app
        .oneshot(
            Request::builder()
                .uri("/admin/login")
                .header("x-admin-proxy-secret", MTLS_SECRET)
                .header("x-admin-client-fingerprint", MTLS_FINGERPRINT)
                .body(Body::empty())
                .expect("login request"),
        )
        .await
        .expect("login redirect");
    assert_eq!(login_redirect.status(), StatusCode::SEE_OTHER);
    assert_eq!(
        login_redirect
            .headers()
            .get(header::LOCATION)
            .and_then(|value| value.to_str().ok()),
        Some("/admin"),
    );
}

#[tokio::test]
async fn mtls_rejects_wrong_secret_unpinned_cert_duplicate_headers_and_post_without_cookie() {
    let state = seeded_state().await;
    state.admin_state().set_mtls(MtlsConfig::new(
        MTLS_SECRET,
        [MTLS_FINGERPRINT.to_string()],
        "admin",
    ));
    let app = router(state.clone());

    let wrong_secret = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/admin")
                .header("x-admin-proxy-secret", "wrong-secret")
                .header("x-admin-client-fingerprint", MTLS_FINGERPRINT)
                .body(Body::empty())
                .expect("request"),
        )
        .await
        .expect("response");
    assert_eq!(wrong_secret.status(), StatusCode::SEE_OTHER);

    let unpinned_cert = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/admin")
                .header("x-admin-proxy-secret", MTLS_SECRET)
                .header("x-admin-client-fingerprint", OTHER_FINGERPRINT)
                .body(Body::empty())
                .expect("request"),
        )
        .await
        .expect("response");
    assert_eq!(unpinned_cert.status(), StatusCode::SEE_OTHER);

    let empty_cert = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/admin")
                .header("x-admin-proxy-secret", MTLS_SECRET)
                .header("x-admin-client-fingerprint", "")
                .body(Body::empty())
                .expect("request"),
        )
        .await
        .expect("response");
    assert_eq!(empty_cert.status(), StatusCode::SEE_OTHER);

    let duplicate_headers = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/admin")
                .header("x-admin-proxy-secret", MTLS_SECRET)
                .header("x-admin-proxy-secret", "second")
                .header("x-admin-client-fingerprint", MTLS_FINGERPRINT)
                .body(Body::empty())
                .expect("request"),
        )
        .await
        .expect("response");
    assert_eq!(duplicate_headers.status(), StatusCode::SEE_OTHER);

    let post_without_cookie = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/admin/config")
                .header(header::CONTENT_TYPE, "application/x-www-form-urlencoded")
                .header("x-admin-proxy-secret", MTLS_SECRET)
                .header("x-admin-client-fingerprint", MTLS_FINGERPRINT)
                .body(Body::from(
                    "stocks_override=9&duration_override=120&knockback_scale=2.0\
                     &map_override=&drop_mode_override=-1&bot_difficulty=1",
                ))
                .expect("post request"),
        )
        .await
        .expect("post response");
    assert_eq!(post_without_cookie.status(), StatusCode::SEE_OTHER);
    assert_eq!(state.settings().stocks_override, 0);
}

#[tokio::test]
async fn mtls_logout_lands_on_manual_login_page() {
    let state = seeded_state().await;
    state.admin_state().set_mtls(MtlsConfig::new(
        MTLS_SECRET,
        [MTLS_FINGERPRINT.to_string()],
        "admin",
    ));
    let app = router(state);

    let logout = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/admin/logout")
                .header("x-admin-proxy-secret", MTLS_SECRET)
                .header("x-admin-client-fingerprint", MTLS_FINGERPRINT)
                .body(Body::empty())
                .expect("logout"),
        )
        .await
        .expect("logout response");
    assert_eq!(logout.status(), StatusCode::SEE_OTHER);
    assert_eq!(
        logout
            .headers()
            .get(header::LOCATION)
            .and_then(|value| value.to_str().ok()),
        Some("/admin/login?manual=1"),
    );

    let manual_login = app
        .oneshot(
            Request::builder()
                .uri("/admin/login?manual=1")
                .header("x-admin-proxy-secret", MTLS_SECRET)
                .header("x-admin-client-fingerprint", MTLS_FINGERPRINT)
                .body(Body::empty())
                .expect("manual login"),
        )
        .await
        .expect("manual login response");
    assert_eq!(manual_login.status(), StatusCode::OK);
    assert!(body_text(manual_login).await.contains("管理员登录"));
}

#[tokio::test]
async fn ai_room_and_combat_tuning_settings_persist_and_reset() {
    let state = seeded_state().await;
    let app = router(state.clone());

    let login = app
        .clone()
        .oneshot(form(
            "/admin/login",
            &format!("username=admin&password={PASSWORD}"),
            None,
        ))
        .await
        .expect("login");
    let cookie = login
        .headers()
        .get(header::SET_COOKIE)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.split(';').next())
        .expect("cookie")
        .to_string();

    let save = app
        .clone()
        .oneshot(form(
            "/admin/config",
            "stocks_override=0&duration_override=0&knockback_scale=1.6&map_override=&drop_mode_override=-1&bot_difficulty=1\
             &private_apply_overrides=1&ai_stocks_override=6&ai_duration_override=240&ai_map_override=neon-city\
             &ai_drop_mode_override=1&ai_difficulty_override=2&ai_sidearm=deagle&ai_total_actors=4\
             &fire_rate_scale=1.5&ammo_scale=2.0&countdown_seconds=1&drop_interval_seconds=4.5&max_active_drops=5&ultimate_drop_weight_scale=2.5",
            Some(&cookie),
        ))
        .await
        .expect("save full config");
    assert_eq!(save.status(), StatusCode::SEE_OTHER);

    let saved = state.settings();
    assert!(saved.private_apply_overrides);
    assert_eq!(saved.ai_stocks_override, 6);
    assert_eq!(saved.ai_duration_override, 240);
    assert_eq!(saved.ai_map_override, "neon-city");
    assert_eq!(saved.ai_drop_mode_override, 1);
    assert_eq!(saved.ai_difficulty_override, 2);
    assert_eq!(saved.ai_sidearm, "deagle");
    assert_eq!(saved.ai_total_actors, 4);
    assert!((saved.fire_rate_scale - 1.5).abs() < 1e-5);
    assert!((saved.ammo_scale - 2.0).abs() < 1e-5);
    assert_eq!(saved.countdown_seconds, 1);
    assert!((saved.drop_interval_seconds - 4.5).abs() < 1e-5);
    assert_eq!(saved.max_active_drops, 5);
    assert!((saved.ultimate_drop_weight_scale - 2.5).abs() < 1e-5);

    // 验证一键恢复默认路由生效
    let reset = app
        .clone()
        .oneshot(form("/admin/config/reset", "", Some(&cookie)))
        .await
        .expect("reset config");
    assert_eq!(reset.status(), StatusCode::SEE_OTHER);
    let after_reset = state.settings();
    assert_eq!(after_reset.ai_stocks_override, 0);
    assert_eq!(after_reset.ai_total_actors, 0);
    assert_eq!(after_reset.fire_rate_scale, 1.0);
    assert_eq!(after_reset.countdown_seconds, 3);
}
