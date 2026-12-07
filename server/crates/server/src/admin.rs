//! Admin console: password login, game settings, room list and a weapon reference.
//!
//! Everything is server-rendered HTML so the console works even if the game bundle is
//! broken, and so it never ships in the player bundle.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use argon2::password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::Argon2;
use axum::extract::{Form, Query, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::{Html, IntoResponse, Response};
use gunbrawl_proto::{SLOT_BOT, SLOT_DUMMY, SLOT_EMPTY, SLOT_EXTERNAL};
use rand_core::OsRng;
use serde::Deserialize;
use sqlx::SqlitePool;
use tracing::{info, warn};

use crate::settings::{self, GameSettings};
use crate::AppState;

const SESSION_COOKIE: &str = "gb_admin";
const SESSION_TTL: Duration = Duration::from_secs(12 * 60 * 60);
const MAX_FAILURES: u32 = 8;
const FAILURE_WINDOW: Duration = Duration::from_secs(5 * 60);
const MTLS_SECRET_HEADER: &str = "x-admin-proxy-secret";
const MTLS_FINGERPRINT_HEADER: &str = "x-admin-client-fingerprint";
const MTLS_SUBJECT_HEADER: &str = "x-admin-client-subject";

struct Session {
    username: String,
    expires: Instant,
}

#[derive(Default)]
struct Attempts {
    failures: u32,
    reset_at: Option<Instant>,
}

#[derive(Clone, Debug)]
pub struct MtlsConfig {
    proxy_secret: String,
    fingerprints: Vec<String>,
    username: String,
}

impl MtlsConfig {
    pub fn new(
        proxy_secret: impl Into<String>,
        fingerprints: impl IntoIterator<Item = String>,
        username: impl Into<String>,
    ) -> Option<Self> {
        let proxy_secret = proxy_secret.into().trim().to_string();
        if proxy_secret.is_empty() {
            return None;
        }
        let fingerprints: Vec<String> = fingerprints
            .into_iter()
            .filter_map(|raw| normalize_fingerprint(&raw))
            .collect();
        if fingerprints.is_empty() {
            return None;
        }
        let username = username.into().trim().to_string();
        let username = if username.is_empty() {
            "admin".to_string()
        } else {
            username
        };
        Some(Self {
            proxy_secret,
            fingerprints,
            username,
        })
    }

    pub fn from_env() -> Option<Self> {
        let proxy_secret = std::env::var("GUNBRAWL_ADMIN_PROXY_SECRET").ok()?;
        let raw_fingerprints = std::env::var("GUNBRAWL_ADMIN_MTLS_FINGERPRINTS").ok()?;
        let username = std::env::var("GUNBRAWL_ADMIN_USER").unwrap_or_else(|_| "admin".to_string());
        Self::new(
            proxy_secret,
            raw_fingerprints.split(',').map(str::to_string),
            username,
        )
    }
}

pub struct AdminState {
    sessions: Mutex<HashMap<String, Session>>,
    attempts: Mutex<Attempts>,
    tokens_issued: AtomicU64,
    mtls: Mutex<Option<MtlsConfig>>,
    /// Where the bootstrap credentials were written (kept for the console footer).
    pub credentials_path: std::path::PathBuf,
}

impl Default for AdminState {
    fn default() -> Self {
        Self {
            sessions: Mutex::new(HashMap::new()),
            attempts: Mutex::new(Attempts::default()),
            tokens_issued: AtomicU64::new(0),
            mtls: Mutex::new(MtlsConfig::from_env()),
            credentials_path: std::path::PathBuf::from("admin-credentials.txt"),
        }
    }
}

impl AdminState {
    pub fn new(credentials_path: std::path::PathBuf) -> Self {
        Self {
            credentials_path,
            ..Self::default()
        }
    }

    pub fn set_mtls(&self, config: Option<MtlsConfig>) {
        if let Ok(mut guard) = self.mtls.lock() {
            *guard = config;
        }
    }

    fn mtls_config(&self) -> Option<MtlsConfig> {
        self.mtls.lock().ok().and_then(|guard| guard.clone())
    }
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as i64)
        .unwrap_or(0)
}

fn hash_password(password: &str) -> Option<String> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .ok()
        .map(|hash| hash.to_string())
}

fn verify_password(hash: &str, password: &str) -> bool {
    PasswordHash::new(hash)
        .map(|parsed| {
            Argon2::default()
                .verify_password(password.as_bytes(), &parsed)
                .is_ok()
        })
        .unwrap_or(false)
}

fn random_password(length: usize) -> String {
    // Crockford-ish alphabet: no 0/O/1/l/I so the password survives being read aloud.
    const ALPHABET: &[u8] = b"abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let mut bytes = [0u8; 32];
    for chunk in bytes.chunks_mut(8) {
        let value = rand_u64();
        for (index, slot) in chunk.iter_mut().enumerate() {
            *slot = (value >> (index * 6)) as u8;
        }
    }
    bytes
        .iter()
        .take(length.max(8))
        .map(|byte| ALPHABET[(*byte as usize) % ALPHABET.len()] as char)
        .collect()
}

fn rand_u64() -> u64 {
    use std::hash::{BuildHasher, Hasher};
    // RandomState is seeded from OS entropy; hashing the clock adds per-call variation.
    let state = std::collections::hash_map::RandomState::new();
    let mut hasher = state.build_hasher();
    hasher.write_i64(now_ms());
    hasher.write_u64(std::process::id() as u64);
    hasher.finish()
}

fn random_token() -> String {
    format!("{:016x}{:016x}", rand_u64(), rand_u64())
}

fn cookie_value(headers: &HeaderMap, name: &str) -> Option<String> {
    let raw = headers.get(header::COOKIE)?.to_str().ok()?;
    raw.split(';')
        .filter_map(|part| part.trim().split_once('='))
        .find(|(key, _)| *key == name)
        .map(|(_, value)| value.to_string())
}

fn session_user(state: &AdminState, headers: &HeaderMap) -> Option<String> {
    let token = cookie_value(headers, SESSION_COOKIE)?;
    let mut sessions = state.sessions.lock().ok()?;
    let session = sessions.get(&token)?;
    if session.expires < Instant::now() {
        sessions.remove(&token);
        return None;
    }
    Some(session.username.clone())
}

fn normalize_fingerprint(raw: &str) -> Option<String> {
    let normalized: String = raw
        .trim()
        .chars()
        .filter(|character| *character != ':' && !character.is_whitespace())
        .map(|character| character.to_ascii_lowercase())
        .collect();
    if normalized.len() == 64 && normalized.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        Some(normalized)
    } else {
        None
    }
}

fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    if left.len() != right.len() {
        return false;
    }
    let mut diff = 0u8;
    for (left_byte, right_byte) in left.iter().zip(right.iter()) {
        diff |= left_byte ^ right_byte;
    }
    diff == 0
}

fn single_header<'a>(headers: &'a HeaderMap, name: &str) -> Option<&'a str> {
    let mut values = headers.get_all(name).iter();
    let first = values.next()?;
    if values.next().is_some() {
        return None;
    }
    first.to_str().ok()
}

fn is_https_request(headers: &HeaderMap) -> bool {
    headers
        .get("x-forwarded-proto")
        .and_then(|value| value.to_str().ok())
        .map(|proto| proto.eq_ignore_ascii_case("https"))
        .unwrap_or(false)
}

fn issue_session_cookie(state: &AdminState, username: &str, secure: bool) -> String {
    let token = random_token();
    state.tokens_issued.fetch_add(1, Ordering::Relaxed);
    if let Ok(mut sessions) = state.sessions.lock() {
        sessions.retain(|_, session| session.expires > Instant::now());
        sessions.insert(
            token.clone(),
            Session {
                username: username.to_string(),
                expires: Instant::now() + SESSION_TTL,
            },
        );
    }
    let secure_attr = if secure { "; Secure" } else { "" };
    format!(
        "{SESSION_COOKIE}={token}; Path=/admin; HttpOnly; SameSite=Strict{secure_attr}; Max-Age={}",
        SESSION_TTL.as_secs()
    )
}

fn verify_mtls(state: &AdminState, headers: &HeaderMap) -> Option<String> {
    let config = state.mtls_config()?;
    let secret = single_header(headers, MTLS_SECRET_HEADER)?;
    if !constant_time_eq(secret.as_bytes(), config.proxy_secret.as_bytes()) {
        return None;
    }
    let raw_fingerprint = single_header(headers, MTLS_FINGERPRINT_HEADER)?;
    let fingerprint = normalize_fingerprint(raw_fingerprint)?;
    let mut matched = false;
    for allowed in &config.fingerprints {
        if constant_time_eq(fingerprint.as_bytes(), allowed.as_bytes()) {
            matched = true;
        }
    }
    if !matched {
        return None;
    }
    let subject = single_header(headers, MTLS_SUBJECT_HEADER).unwrap_or("-");
    info!(
        subject = %subject,
        fingerprint_prefix = &fingerprint[..12],
        username = %config.username,
        "admin auto-login verified via mTLS client certificate"
    );
    Some(config.username)
}

/// Create the bootstrap admin account the first time the server starts with a database.
pub async fn ensure_admin(pool: Option<&SqlitePool>, state: &AdminState) {
    let Some(pool) = pool else {
        warn!("no database; the admin console is disabled");
        return;
    };
    if let Err(error) = sqlx::query(
        "CREATE TABLE IF NOT EXISTS admins (
            username TEXT PRIMARY KEY,
            password_hash TEXT NOT NULL,
            created_at INTEGER NOT NULL
        )",
    )
    .execute(pool)
    .await
    {
        warn!(%error, "could not create the admins table");
        return;
    }
    let existing: Option<(String,)> = sqlx::query_as("SELECT username FROM admins LIMIT 1")
        .fetch_optional(pool)
        .await
        .unwrap_or(None);
    if existing.is_some() {
        return;
    }

    let username = std::env::var("GUNBRAWL_ADMIN_USER").unwrap_or_else(|_| "admin".to_string());
    let password = std::env::var("GUNBRAWL_ADMIN_PASSWORD")
        .ok()
        .filter(|value| value.len() >= 8)
        .unwrap_or_else(|| random_password(16));
    let Some(hash) = hash_password(&password) else {
        warn!("could not hash the admin password; console login disabled");
        return;
    };
    if let Err(error) =
        sqlx::query("INSERT INTO admins (username, password_hash, created_at) VALUES (?, ?, ?)")
            .bind(&username)
            .bind(&hash)
            .bind(now_ms())
            .execute(pool)
            .await
    {
        warn!(%error, "could not create the admin account");
        return;
    }

    let content = format!(
        "# gun-brawl admin credentials\n\
         # generated: {}\n\
         # change with GUNBRAWL_ADMIN_PASSWORD (only used when no admin exists yet)\n\
         username: {username}\n\
         password: {password}\n",
        now_ms()
    );
    if let Some(parent) = state.credentials_path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    match std::fs::write(&state.credentials_path, content) {
        Ok(()) => {
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                let _ = std::fs::set_permissions(
                    &state.credentials_path,
                    std::fs::Permissions::from_mode(0o600),
                );
            }
            info!(path = %state.credentials_path.display(), "admin account created, credentials written");
        }
        Err(error) => {
            warn!(%error, path = %state.credentials_path.display(), "could not write admin credentials")
        }
    }
}

// ---------------------------------------------------------------- pages

fn esc(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

fn shell(title: &str, user: Option<&str>, body: &str) -> String {
    let nav = match user {
        None => String::new(),
        Some(name) => format!(
            r#"<nav>
      <a href="/admin">游戏配置</a>
      <a href="/admin/rooms">房间</a>
      <a href="/admin/weapons">武器</a>
      <span class="spacer"></span>
      <span class="who">{}</span>
      <form method="post" action="/admin/logout" class="inline"><button class="ghost">退出</button></form>
    </nav>"#,
            esc(name)
        ),
    };
    format!(
        r#"<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} · 混枪大乱战 后台</title>
<style>
  :root {{ color-scheme: dark; }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; background: #0b100d; color: #e6eee2;
         font: 14px/1.6 ui-sans-serif, "Microsoft YaHei", system-ui, sans-serif; }}
  header {{ display: flex; align-items: center; gap: 16px; padding: 14px 24px;
            border-bottom: 1px solid #223026; background: #0f1712; }}
  header b {{ color: #d8ff6b; letter-spacing: .18em; font-size: 13px; }}
  nav {{ display: flex; align-items: center; gap: 18px; padding: 10px 24px;
         border-bottom: 1px solid #1b2620; background: #0c120e; font-size: 13px; }}
  nav a {{ color: #9fb3a4; text-decoration: none; }}
  nav a:hover {{ color: #d8ff6b; }}
  nav .spacer {{ flex: 1; }}
  nav .who {{ color: #6f8a78; font-family: ui-monospace, Consolas, monospace; }}
  main {{ max-width: 1040px; margin: 0 auto; padding: 26px 24px 60px; }}
  h1 {{ font-size: 20px; margin: 0 0 18px; }}
  h2 {{ font-size: 15px; color: #d8ff6b; margin: 26px 0 10px; letter-spacing: .08em; }}
  .card {{ background: #111a14; border: 1px solid #223026; border-radius: 10px; padding: 18px 20px; }}
  label {{ display: block; margin: 12px 0 4px; color: #8fa694; font-size: 12px;
           letter-spacing: .08em; text-transform: uppercase; }}
  input, select {{ width: 100%; padding: 9px 11px; border-radius: 6px; font: inherit;
                   background: #0a120d; color: #eaf1e6; border: 1px solid #2b3b31; }}
  .row {{ display: flex; gap: 14px; flex-wrap: wrap; }}
  .row > div {{ flex: 1 1 180px; }}
  button {{ margin-top: 16px; padding: 9px 18px; border-radius: 6px; cursor: pointer;
            background: #d8ff6b; color: #0b100d; border: 0; font-weight: 700; letter-spacing: .06em; }}
  button.ghost {{ background: transparent; color: #9fb3a4; border: 1px solid #2b3b31; margin: 0; padding: 5px 12px; font-weight: 400; }}
  button.danger {{ background: #3a1414; color: #ff9d9d; border: 1px solid #5c2020; margin: 0; padding: 4px 10px; font-weight: 400; }}
  table {{ width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }}
  th, td {{ text-align: left; padding: 8px 10px; border-bottom: 1px solid #1b2620; }}
  th {{ color: #7d947f; font-weight: 500; font-size: 12px; letter-spacing: .06em; }}
  code, .mono {{ font-family: ui-monospace, Consolas, monospace; }}
  .ok {{ color: #d8ff6b; }} .err {{ color: #ff9d9d; }}
  .hint {{ color: #6f8a78; font-size: 12px; margin-top: 6px; }}
  .inline {{ display: inline; }}
  form.inline button {{ margin: 0; }}
</style></head>
<body>
<header><b>混枪大乱战 · 后台</b></header>
{nav}
<main>
{body}
</main>
</body></html>"#,
        title = esc(title),
        nav = nav,
        body = body,
    )
}

#[derive(Deserialize)]
pub struct LoginForm {
    username: String,
    password: String,
}

#[derive(Deserialize, Default)]
pub struct LoginQuery {
    #[serde(default)]
    manual: Option<u8>,
}

pub async fn login_page(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<LoginQuery>,
) -> Response {
    if query.manual.is_none() {
        if session_user(&state.admin, &headers).is_some() {
            return (StatusCode::SEE_OTHER, [(header::LOCATION, "/admin")]).into_response();
        }
        if let Some(username) = verify_mtls(&state.admin, &headers) {
            let cookie = issue_session_cookie(&state.admin, &username, is_https_request(&headers));
            return (
                StatusCode::SEE_OTHER,
                [
                    (header::SET_COOKIE, cookie),
                    (header::LOCATION, "/admin".to_string()),
                ],
            )
                .into_response();
        }
    }
    Html(shell(
        "登录",
        None,
        r#"<h1>管理员登录</h1>
<div class="card" style="max-width:420px">
  <form method="post" action="/admin/login">
    <label for="u">用户名</label>
    <input id="u" name="username" autocomplete="username" autofocus>
    <label for="p">密码</label>
    <input id="p" name="password" type="password" autocomplete="current-password">
    <button>登录</button>
  </form>
  <p class="hint">初始账号密码见服务器 <span class="mono">admin-credentials.txt</span></p>
</div>"#,
    ))
    .into_response()
}

fn login_failed(message: &str, status: StatusCode) -> Response {
    let body = format!(
        r#"<h1>管理员登录</h1>
<div class="card" style="max-width:420px">
  <p class="err">{}</p>
  <form method="post" action="/admin/login">
    <label for="u">用户名</label>
    <input id="u" name="username" autocomplete="username" autofocus>
    <label for="p">密码</label>
    <input id="p" name="password" type="password" autocomplete="current-password">
    <button>登录</button>
  </form>
</div>"#,
        esc(message)
    );
    (status, Html(shell("登录", None, &body))).into_response()
}

pub async fn login_submit(
    State(state): State<AppState>,
    headers: HeaderMap,
    Form(form): Form<LoginForm>,
) -> Response {
    {
        let mut attempts = match state.admin.attempts.lock() {
            Ok(attempts) => attempts,
            Err(_) => return login_failed("内部错误", StatusCode::INTERNAL_SERVER_ERROR),
        };
        if let Some(reset_at) = attempts.reset_at {
            if reset_at < Instant::now() {
                attempts.failures = 0;
                attempts.reset_at = None;
            }
        }
        if attempts.failures >= MAX_FAILURES {
            return login_failed(
                "尝试次数过多，请五分钟后再试",
                StatusCode::TOO_MANY_REQUESTS,
            );
        }
    }

    let Some(pool) = state.persist.pool() else {
        return login_failed(
            "服务端没有可用数据库，后台不可用",
            StatusCode::SERVICE_UNAVAILABLE,
        );
    };
    let row: Option<(String,)> =
        sqlx::query_as("SELECT password_hash FROM admins WHERE username = ?")
            .bind(form.username.trim())
            .fetch_optional(&pool)
            .await
            .unwrap_or(None);
    let ok = row
        .map(|(hash,)| verify_password(&hash, &form.password))
        .unwrap_or(false);

    if !ok {
        if let Ok(mut attempts) = state.admin.attempts.lock() {
            attempts.failures += 1;
            attempts.reset_at = Some(Instant::now() + FAILURE_WINDOW);
        }
        warn!(username = %form.username, "admin login failed");
        return login_failed("用户名或密码错误", StatusCode::UNAUTHORIZED);
    }

    if let Ok(mut attempts) = state.admin.attempts.lock() {
        attempts.failures = 0;
        attempts.reset_at = None;
    }
    let cookie = issue_session_cookie(
        &state.admin,
        form.username.trim(),
        is_https_request(&headers),
    );
    (
        StatusCode::SEE_OTHER,
        [
            (header::SET_COOKIE, cookie),
            (header::LOCATION, "/admin".to_string()),
        ],
    )
        .into_response()
}

pub async fn logout(State(state): State<AppState>, headers: HeaderMap) -> Response {
    if let Some(token) = cookie_value(&headers, SESSION_COOKIE) {
        if let Ok(mut sessions) = state.admin.sessions.lock() {
            sessions.remove(&token);
        }
    }
    let secure_attr = if is_https_request(&headers) {
        "; Secure"
    } else {
        ""
    };
    let location = if verify_mtls(&state.admin, &headers).is_some() {
        "/admin/login?manual=1"
    } else {
        "/admin/login"
    };
    (
        StatusCode::SEE_OTHER,
        [
            (
                header::SET_COOKIE,
                format!(
                    "{SESSION_COOKIE}=; Path=/admin; HttpOnly; SameSite=Strict{secure_attr}; Max-Age=0"
                ),
            ),
            (header::LOCATION, location.to_string()),
        ],
    )
        .into_response()
}

/// `Response` is a large type, but every admin handler needs to return one on rejection.
#[allow(clippy::result_large_err)]
fn require_user(state: &AppState, headers: &HeaderMap) -> Result<String, Response> {
    session_user(&state.admin, headers).ok_or_else(|| {
        (StatusCode::SEE_OTHER, [(header::LOCATION, "/admin/login")]).into_response()
    })
}

struct Authenticated {
    username: String,
    set_cookie: Option<String>,
}

#[allow(clippy::result_large_err)]
fn require_page_user(state: &AppState, headers: &HeaderMap) -> Result<Authenticated, Response> {
    if let Some(username) = session_user(&state.admin, headers) {
        return Ok(Authenticated {
            username,
            set_cookie: None,
        });
    }
    if let Some(username) = verify_mtls(&state.admin, headers) {
        let cookie = issue_session_cookie(&state.admin, &username, is_https_request(headers));
        return Ok(Authenticated {
            username,
            set_cookie: Some(cookie),
        });
    }
    Err((StatusCode::SEE_OTHER, [(header::LOCATION, "/admin/login")]).into_response())
}

fn attach_cookie(mut response: Response, cookie: Option<String>) -> Response {
    if let Some(value) = cookie {
        if let Ok(header_value) = HeaderValue::from_str(&value) {
            response
                .headers_mut()
                .append(header::SET_COOKIE, header_value);
        }
    }
    response
}

#[derive(Default, Deserialize)]
pub struct DashboardQuery {
    #[serde(default)]
    saved: Option<String>,
    #[serde(default)]
    reset: Option<String>,
}

fn map_options(maps: &[gunbrawl_core::types::MapDef], selected_id: &str) -> String {
    maps.iter()
        .filter(|map| map.id != "training-deck")
        .map(|map| {
            let selected = if selected_id == map.id {
                " selected"
            } else {
                ""
            };
            format!(
                r#"<option value="{}"{}>{}</option>"#,
                esc(&map.id),
                selected,
                esc(&map.name)
            )
        })
        .collect()
}

fn select_i16_options(choices: &[(i16, &str)], current: i16) -> String {
    choices
        .iter()
        .map(|(value, label)| {
            let selected = if current == *value { " selected" } else { "" };
            format!(r#"<option value="{value}"{selected}>{label}</option>"#)
        })
        .collect()
}

fn select_str_options(choices: &[(&str, &str)], current: &str) -> String {
    choices
        .iter()
        .map(|(value, label)| {
            let selected = if current == *value { " selected" } else { "" };
            format!(r#"<option value="{value}"{selected}>{label}</option>"#)
        })
        .collect()
}

pub async fn dashboard(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<DashboardQuery>,
) -> Response {
    let auth = match require_page_user(&state, &headers) {
        Ok(auth) => auth,
        Err(response) => return response,
    };
    let settings = state
        .settings
        .read()
        .map(|settings| settings.clone())
        .unwrap_or_default();
    let shared_rooms = state.directory.list().len();
    let private_rooms = state.directory.list_private().len();
    let total_rooms = shared_rooms + private_rooms;

    let drop_choices = [
        (-1i16, "保持房间/玩家设置"),
        (0, "全部武器（含终极）"),
        (1, "仅标准武器"),
        (2, "关闭空投"),
    ];
    let public_maps = map_options(&state.content.maps, &settings.map_override);
    let ai_maps = map_options(&state.content.maps, &settings.ai_map_override);
    let public_drops = select_i16_options(&drop_choices, settings.drop_mode_override);
    let ai_drops = select_i16_options(&drop_choices, settings.ai_drop_mode_override);
    let public_difficulty = select_str_options(
        &[("0", "简单"), ("1", "普通"), ("2", "困难")],
        &settings.bot_difficulty.to_string(),
    );
    let ai_difficulty = select_i16_options(
        &[(-1, "保持前端选择"), (0, "简单"), (1, "普通"), (2, "困难")],
        i16::from(settings.ai_difficulty_override),
    );
    let ai_sidearms = select_str_options(
        &[
            ("", "默认（基础手枪）"),
            ("p1911", "P1911（下品 · 轻快）"),
            ("pistol", "基础手枪（中品 · 均衡）"),
            ("deagle", "Deagle（上品 · 重手炮）"),
        ],
        &settings.ai_sidearm,
    );
    let ai_totals = select_str_options(
        &[
            ("0", "保持原人数（默认 1v1）"),
            ("2", "2 人（1v1）"),
            ("3", "3 人（1v2 混战）"),
            ("4", "4 人（1v3 混战）"),
        ],
        &settings.ai_total_actors.to_string(),
    );

    let banner = if query.saved.is_some() {
        r#"<div class="card" style="border-color:#5f8c42;color:#c9f298">配置已保存并持久化，对所有新开人机房与联机房立即生效。</div>"#
    } else if query.reset.is_some() {
        r#"<div class="card" style="border-color:#5f8c42;color:#c9f298">所有后台配置已恢复出厂默认值。</div>"#
    } else {
        ""
    };

    let body = format!(
        r#"<h1>游戏配置</h1>
<p class="hint">配置立即作用于<strong>新创建的人机房间与联机房间</strong>；覆盖项填 0 或选「保持」表示沿用玩家端选择。训练场与战役关卡保留固定地图与结构。</p>
{banner}

<form method="post" action="/admin/config">
  <h2>人机房间参数（人机对战 / 自定义人机 / 本地对战）</h2>
  <div class="card">
    <label style="display:flex;gap:8px;align-items:center;margin:0 0 14px;text-transform:none;letter-spacing:0">
      <input type="checkbox" name="private_apply_overrides" value="1" style="width:auto"{private_apply}>
      启用后台覆盖人机与私密房间规则
    </label>
    <div class="row">
      <div>
        <label for="ai_stocks">人机房生命数（0 = 不覆盖）</label>
        <input id="ai_stocks" name="ai_stocks_override" type="number" min="0" max="9" value="{ai_stocks}">
      </div>
      <div>
        <label for="ai_duration">人机房时长，秒（0 = 不覆盖）</label>
        <input id="ai_duration" name="ai_duration_override" type="number" min="0" max="900" value="{ai_duration}">
      </div>
      <div>
        <label for="ai_difficulty">人机 AI 难度覆盖</label>
        <select id="ai_difficulty" name="ai_difficulty_override">{ai_difficulty}</select>
      </div>
    </div>
    <div class="row">
      <div>
        <label for="ai_map">人机房强制地图</label>
        <select id="ai_map" name="ai_map_override">
          <option value=""{ai_map_none}>保持玩家选择</option>
          {ai_maps}
        </select>
      </div>
      <div>
        <label for="ai_drop">人机房空投模式</label>
        <select id="ai_drop" name="ai_drop_mode_override">{ai_drops}</select>
      </div>
      <div>
        <label for="ai_total">人机房目标人数（自动补 AI）</label>
        <select id="ai_total" name="ai_total_actors">{ai_totals}</select>
      </div>
    </div>
    <div class="row">
      <div>
        <label for="ai_sidearm">AI 随身手枪（人机房 &amp; 联机补位 AI 共用）</label>
        <select id="ai_sidearm" name="ai_sidearm">{ai_sidearms}</select>
      </div>
      <div></div>
      <div></div>
    </div>
  </div>

  <h2>联机房间参数（房间码公开联机）</h2>
  <div class="card">
    <div class="row">
      <div>
        <label for="stocks">联机生命数覆盖（0 = 不覆盖）</label>
        <input id="stocks" name="stocks_override" type="number" min="0" max="9" value="{stocks}">
      </div>
      <div>
        <label for="duration">联机时长覆盖，秒（0 = 不覆盖）</label>
        <input id="duration" name="duration_override" type="number" min="0" max="900" value="{duration}">
      </div>
      <div>
        <label for="difficulty">联机补位 AI 难度</label>
        <select id="difficulty" name="bot_difficulty">{public_difficulty}</select>
      </div>
    </div>
    <div class="row">
      <div>
        <label for="map">联机强制地图</label>
        <select id="map" name="map_override">
          <option value=""{map_none}>保持房间设置</option>
          {public_maps}
        </select>
      </div>
      <div>
        <label for="drop">联机掉落模式</label>
        <select id="drop" name="drop_mode_override">{public_drops}</select>
      </div>
      <div style="display:flex;align-items:flex-end;padding-bottom:6px">
        <label style="display:flex;gap:8px;align-items:center;margin:0;text-transform:none;letter-spacing:0">
          <input type="checkbox" name="bot_fill" value="1" style="width:auto"{bot_fill}>
          联机开局用 AI 填满空位
        </label>
      </div>
    </div>
  </div>

  <h2>全局战斗与空投调优（联机 + 人机通用）</h2>
  <div class="card">
    <div class="row">
      <div>
        <label for="knockback">击退倍率（0.3 – 3.0×，含爆炸）</label>
        <input id="knockback" name="knockback_scale" type="number" step="0.05" min="0.3" max="3" value="{knockback}">
      </div>
      <div>
        <label for="fire_rate">射速倍率（0.5 – 2.5×）</label>
        <input id="fire_rate" name="fire_rate_scale" type="number" step="0.05" min="0.5" max="2.5" value="{fire_rate}">
      </div>
      <div>
        <label for="ammo">弹药容量倍率（0.5 – 3.0×）</label>
        <input id="ammo" name="ammo_scale" type="number" step="0.1" min="0.5" max="3" value="{ammo}">
      </div>
    </div>
    <div class="row">
      <div>
        <label for="countdown">开局倒计时，秒（0 – 5）</label>
        <input id="countdown" name="countdown_seconds" type="number" min="0" max="5" value="{countdown}">
      </div>
      <div>
        <label for="drop_interval">空投刷新间隔，秒（2 – 30）</label>
        <input id="drop_interval" name="drop_interval_seconds" type="number" step="0.5" min="2" max="30" value="{drop_interval}">
      </div>
      <div>
        <label for="max_drops">场上最大同时空投数（1 – 6）</label>
        <input id="max_drops" name="max_active_drops" type="number" min="1" max="6" value="{max_drops}">
      </div>
    </div>
    <div class="row">
      <div>
        <label for="ult_weight">终极武器空投权重倍率（0 = 禁用，最高 5×）</label>
        <input id="ult_weight" name="ultimate_drop_weight_scale" type="number" step="0.25" min="0" max="5" value="{ult_weight}">
      </div>
      <div></div>
      <div></div>
    </div>
    <div style="display:flex;gap:12px;align-items:center;margin-top:16px">
      <button type="submit">保存全部配置</button>
    </div>
  </div>
</form>

<form method="post" action="/admin/config/reset" style="margin-bottom:16px">
  <button type="submit" class="ghost">恢复全部出厂默认配置</button>
</form>

<h2>当前状态</h2>
<div class="card">
  <table>
    <tr><th>活跃房间</th><td>联机房 {shared_rooms} · 人机 / 私密房 {private_rooms}（共 {room_count}）</td></tr>
    <tr><th>战斗倍率</th><td>击退 {knockback}× · 射速 {fire_rate}× · 弹药 {ammo}× · 倒计时 {countdown}s</td></tr>
    <tr><th>空投节拍</th><td>每 {drop_interval}s 刷新 · 同场上限 {max_drops} · 终极权重 {ult_weight}×</td></tr>
    <tr><th>人机覆盖</th><td>{ai_summary}</td></tr>
    <tr><th>客户端证书自动登录</th><td>{mtls_status}</td></tr>
    <tr><th>凭据文件</th><td class="mono">{credentials}</td></tr>
  </table>
  <p class="hint">首次启动时生成的管理员账号密码写在该文件里，权限 600。</p>
</div>"#,
        banner = banner,
        private_apply = if settings.private_apply_overrides {
            " checked"
        } else {
            ""
        },
        ai_stocks = settings.ai_stocks_override,
        ai_duration = settings.ai_duration_override,
        ai_difficulty = ai_difficulty,
        ai_maps = ai_maps,
        ai_map_none = if settings.ai_map_override.is_empty() {
            " selected"
        } else {
            ""
        },
        ai_drops = ai_drops,
        ai_totals = ai_totals,
        ai_sidearms = ai_sidearms,
        stocks = settings.stocks_override,
        duration = settings.duration_override,
        public_difficulty = public_difficulty,
        public_maps = public_maps,
        map_none = if settings.map_override.is_empty() {
            " selected"
        } else {
            ""
        },
        public_drops = public_drops,
        bot_fill = if settings.bot_fill { " checked" } else { "" },
        knockback = format!("{:.2}", settings.knockback_scale),
        fire_rate = format!("{:.2}", settings.fire_rate_scale),
        ammo = format!("{:.2}", settings.ammo_scale),
        countdown = settings.countdown_seconds,
        drop_interval = format!("{:.1}", settings.drop_interval_seconds),
        max_drops = settings.max_active_drops,
        ult_weight = format!("{:.2}", settings.ultimate_drop_weight_scale),
        shared_rooms = shared_rooms,
        private_rooms = private_rooms,
        room_count = total_rooms,
        ai_summary = if settings.private_apply_overrides {
            format!(
                "已启用（生命 {} · 时长 {} · 难度 {} · 目标人数 {}）",
                if settings.ai_stocks_override == 0 {
                    "默认".to_string()
                } else {
                    format!("{}命", settings.ai_stocks_override)
                },
                if settings.ai_duration_override == 0 {
                    "默认".to_string()
                } else {
                    format!("{}s", settings.ai_duration_override)
                },
                match settings.ai_difficulty_override {
                    0 => "简单",
                    1 => "普通",
                    2 => "困难",
                    _ => "默认",
                },
                if settings.ai_total_actors == 0 {
                    "默认".to_string()
                } else {
                    format!("{}人", settings.ai_total_actors)
                },
            )
        } else {
            "已关闭（仅生效于联机公开房）".to_string()
        },
        mtls_status = match state.admin.mtls_config() {
            Some(config) => format!(
                r#"<span class="ok">已启用</span>（已绑定 {} 张客户端证书指纹）"#,
                config.fingerprints.len()
            ),
            None => "未启用（仅密码登录）".to_string(),
        },
        credentials = esc(&state.admin.credentials_path.display().to_string()),
    );

    attach_cookie(
        Html(shell("游戏配置", Some(&auth.username), &body)).into_response(),
        auth.set_cookie,
    )
}

#[derive(Deserialize)]
pub struct ConfigForm {
    stocks_override: u8,
    duration_override: u16,
    knockback_scale: f32,
    #[serde(default)]
    map_override: String,
    drop_mode_override: i16,
    bot_difficulty: u8,
    #[serde(default)]
    bot_fill: Option<String>,

    // 以下人机房与全局调优字段全部带 Option 默认，兼容旧客户端/测试仅提交基础字段。
    #[serde(default)]
    private_apply_overrides: Option<String>,
    #[serde(default)]
    ai_stocks_override: Option<u8>,
    #[serde(default)]
    ai_duration_override: Option<u16>,
    #[serde(default)]
    ai_map_override: Option<String>,
    #[serde(default)]
    ai_drop_mode_override: Option<i16>,
    #[serde(default)]
    ai_difficulty_override: Option<i8>,
    #[serde(default)]
    ai_sidearm: Option<String>,
    #[serde(default)]
    ai_total_actors: Option<u8>,
    #[serde(default)]
    fire_rate_scale: Option<f32>,
    #[serde(default)]
    ammo_scale: Option<f32>,
    #[serde(default)]
    countdown_seconds: Option<u8>,
    #[serde(default)]
    drop_interval_seconds: Option<f32>,
    #[serde(default)]
    max_active_drops: Option<u8>,
    #[serde(default)]
    ultimate_drop_weight_scale: Option<f32>,
}

pub async fn save_config(
    State(state): State<AppState>,
    headers: HeaderMap,
    Form(form): Form<ConfigForm>,
) -> Response {
    if require_user(&state, &headers).is_err() {
        return (StatusCode::SEE_OTHER, [(header::LOCATION, "/admin/login")]).into_response();
    }
    let current = state.settings();
    // 只有表单确实包含新版人机区域字段时才依据 checkbox 开关更新 private_apply_overrides；
    // 旧表单（仅 POST 7 个基础字段）保持原有开关不变。
    let has_ai_fields = form.ai_stocks_override.is_some()
        || form.ai_duration_override.is_some()
        || form.ai_difficulty_override.is_some()
        || form.private_apply_overrides.is_some();
    let settings = GameSettings {
        stocks_override: form.stocks_override,
        duration_override: form.duration_override,
        map_override: form.map_override,
        drop_mode_override: form.drop_mode_override,
        bot_fill: form.bot_fill.is_some(),
        bot_difficulty: form.bot_difficulty,

        private_apply_overrides: if has_ai_fields {
            form.private_apply_overrides.is_some()
        } else {
            current.private_apply_overrides
        },
        ai_stocks_override: form
            .ai_stocks_override
            .unwrap_or(current.ai_stocks_override),
        ai_duration_override: form
            .ai_duration_override
            .unwrap_or(current.ai_duration_override),
        ai_map_override: form.ai_map_override.unwrap_or(current.ai_map_override),
        ai_drop_mode_override: form
            .ai_drop_mode_override
            .unwrap_or(current.ai_drop_mode_override),
        ai_difficulty_override: form
            .ai_difficulty_override
            .unwrap_or(current.ai_difficulty_override),
        ai_sidearm: form.ai_sidearm.unwrap_or(current.ai_sidearm),
        ai_total_actors: form.ai_total_actors.unwrap_or(current.ai_total_actors),

        knockback_scale: form.knockback_scale,
        fire_rate_scale: form.fire_rate_scale.unwrap_or(current.fire_rate_scale),
        ammo_scale: form.ammo_scale.unwrap_or(current.ammo_scale),
        countdown_seconds: form.countdown_seconds.unwrap_or(current.countdown_seconds),
        drop_interval_seconds: form
            .drop_interval_seconds
            .unwrap_or(current.drop_interval_seconds),
        max_active_drops: form.max_active_drops.unwrap_or(current.max_active_drops),
        ultimate_drop_weight_scale: form
            .ultimate_drop_weight_scale
            .unwrap_or(current.ultimate_drop_weight_scale),
    }
    .sanitize();

    let pool = state.persist.pool();
    let persisted = settings::save(pool.as_ref(), &settings).await;
    if let Ok(mut guard) = state.settings.write() {
        *guard = settings.clone();
    }
    match persisted {
        Ok(()) => info!("game settings updated from the admin console"),
        Err(error) => warn!(%error, "game settings kept in memory only"),
    }
    (
        StatusCode::SEE_OTHER,
        [(header::LOCATION, "/admin?saved=1")],
    )
        .into_response()
}

pub async fn reset_config(State(state): State<AppState>, headers: HeaderMap) -> Response {
    if require_user(&state, &headers).is_err() {
        return (StatusCode::SEE_OTHER, [(header::LOCATION, "/admin/login")]).into_response();
    }
    let defaults = GameSettings::default();
    let pool = state.persist.pool();
    let persisted = settings::save(pool.as_ref(), &defaults).await;
    if let Ok(mut guard) = state.settings.write() {
        *guard = defaults.clone();
    }
    match persisted {
        Ok(()) => info!("game settings reset to defaults from the admin console"),
        Err(error) => warn!(%error, "reset game settings kept in memory only"),
    }
    (
        StatusCode::SEE_OTHER,
        [(header::LOCATION, "/admin?reset=1")],
    )
        .into_response()
}

pub async fn rooms_page(State(state): State<AppState>, headers: HeaderMap) -> Response {
    let auth = match require_page_user(&state, &headers) {
        Ok(auth) => auth,
        Err(response) => return response,
    };
    let mut rooms = state.directory.list();
    rooms.extend(state.directory.list_private());
    rooms.sort_by(|left, right| left.code.cmp(&right.code));

    let rows = if rooms.is_empty() {
        r#"<tr><td colspan="7" class="hint">当前没有活跃房间</td></tr>"#.to_string()
    } else {
        rooms
            .iter()
            .map(|room| {
                let is_private = room.code.starts_with("private-");
                let has_dummy = room.slots.iter().any(|slot| slot.kind == SLOT_DUMMY);
                let has_bot = room.slots.iter().any(|slot| slot.kind == SLOT_BOT);
                let has_ext = room.slots.iter().any(|slot| slot.kind == SLOT_EXTERNAL);
                let kind_label = if !is_private {
                    "联机房"
                } else if has_dummy {
                    "训练场"
                } else if has_ext {
                    "DeepSeek 房"
                } else if has_bot {
                    "人机房"
                } else {
                    "本地对战"
                };
                let slots = room
                    .slots
                    .iter()
                    .filter(|slot| slot.kind != SLOT_EMPTY)
                    .map(|slot| {
                        let kind = match slot.kind {
                            SLOT_BOT => "AI",
                            SLOT_DUMMY => "假人",
                            SLOT_EXTERNAL => "外部AI",
                            _ => "玩家",
                        };
                        format!("{}（{kind}）", esc(&slot.name))
                    })
                    .collect::<Vec<_>>()
                    .join("、");
                let phase = match room.phase {
                    0 => "等待",
                    1 => "倒计时",
                    2 => "对局中",
                    3 => "已暂停",
                    _ => "结算",
                };
                format!(
                    r#"<tr>
  <td class="mono">{code}</td>
  <td>{kind_label}</td>
  <td>{map}</td>
  <td>{phase}</td>
  <td>{stocks} 命 · {duration} 秒</td>
  <td>{slots}</td>
  <td>
    <form method="post" action="/admin/rooms/close" class="inline">
      <input type="hidden" name="code" value="{code}">
      <button class="danger">关闭</button>
    </form>
  </td>
</tr>"#,
                    code = esc(&room.code),
                    kind_label = kind_label,
                    map = esc(&room.map),
                    phase = phase,
                    stocks = room.stocks,
                    duration = room.duration,
                    slots = if slots.is_empty() {
                        "—".to_string()
                    } else {
                        slots
                    },
                )
            })
            .collect::<String>()
    };

    let body = format!(
        r#"<h1>房间</h1>
<p class="hint">列出当前全部运行中的联机房与人机 / 私密房；关闭会立即结束该房间并从注册表移除。</p>
<div class="card">
<table>
  <tr><th>房间码</th><th>类型</th><th>地图</th><th>阶段</th><th>规则</th><th>槽位</th><th></th></tr>
  {rows}
</table>
</div>"#
    );
    attach_cookie(
        Html(shell("房间", Some(&auth.username), &body)).into_response(),
        auth.set_cookie,
    )
}

#[derive(Deserialize)]
pub struct CloseRoomForm {
    code: String,
}

pub async fn close_room(
    State(state): State<AppState>,
    headers: HeaderMap,
    Form(form): Form<CloseRoomForm>,
) -> Response {
    if require_user(&state, &headers).is_err() {
        return (StatusCode::SEE_OTHER, [(header::LOCATION, "/admin/login")]).into_response();
    }
    let trimmed = form.code.trim();
    let code = if trimmed.starts_with("private-") {
        trimmed.to_string()
    } else {
        trimmed.to_uppercase()
    };
    state.lobby.close(&code);
    state.directory.remove(&code);
    state.directory.remove_private(&code);
    info!(room = %code, "room closed from the admin console");
    (StatusCode::SEE_OTHER, [(header::LOCATION, "/admin/rooms")]).into_response()
}

pub async fn weapons_page(State(state): State<AppState>, headers: HeaderMap) -> Response {
    let auth = match require_page_user(&state, &headers) {
        Ok(auth) => auth,
        Err(response) => return response,
    };
    let scale = state
        .settings
        .read()
        .map(|settings| settings.knockback_scale)
        .unwrap_or(1.0);

    let rows = state
        .content
        .weapons
        .iter()
        .map(|weapon| {
            let magazine = match weapon.max_ammo {
                None => "∞".to_string(),
                Some(ammo) if weapon.infinite_reserve => format!("{ammo}/∞"),
                Some(ammo) => format!("{ammo}/{}", weapon.reserve_ammo.unwrap_or(0)),
            };
            let grade = if weapon.tier == gunbrawl_core::types::WeaponTier::Ultimate {
                "终极"
            } else {
                match weapon.grade {
                    Some(gunbrawl_core::types::WeaponGrade::Low) => "下品",
                    Some(gunbrawl_core::types::WeaponGrade::Mid) => "中品",
                    Some(gunbrawl_core::types::WeaponGrade::High) => "上品",
                    None => "通用",
                }
            };
            let mobility = (weapon.mobility_scale() * 100.0).round() as i32;
            format!(
                r#"<tr>
  <td class="mono">{id}</td>
  <td>{name}</td>
  <td class="mono">{grade}</td>
  <td class="mono">{interval:.2} s</td>
  <td class="mono">{knockback:.0} → <span class="ok">{effective:.0}</span></td>
  <td class="mono">{range:.0}</td>
  <td class="mono">{pellets}</td>
  <td class="mono">{magazine}</td>
  <td class="mono">{mobility}%</td>
</tr>"#,
                id = esc(&weapon.id),
                name = esc(&weapon.name),
                grade = grade,
                interval = weapon.interval,
                knockback = weapon.knockback,
                effective = weapon.knockback * f64::from(scale),
                range = weapon.range,
                pellets = weapon.pellets,
                magazine = magazine,
                mobility = mobility,
            )
        })
        .collect::<String>();

    let body = format!(
        r#"<h1>武器</h1>
<p class="hint">数据来自编译进服务端的 content 包，共 {count} 把。击退列右侧是当前击退倍率 {scale:.2}× 生效后的数值。</p>
<div class="card">
<table>
  <tr><th>ID</th><th>名称</th><th>品级</th><th>射速</th><th>击退（当前）</th><th>射程</th><th>弹丸</th><th>弹匣/备弹</th><th>机动</th></tr>
  {rows}
</table>
</div>"#,
        count = state.content.weapons.len(),
        scale = scale,
    );
    attach_cookie(
        Html(shell("武器", Some(&auth.username), &body)).into_response(),
        auth.set_cookie,
    )
}
