//! Computer-use hands lane (user-granted access): click, type, key, scroll
//! and focus windows in real apps via Windows SendInput. Typed commands
//! stay primary; this acts only in apps the user granted in the panel.
//!
//! The fences are the product, and they live here, not in the caller:
//! - Native grant record: granting an app is a HUD-approved command that
//!   stores the grant in this install. A perform call with no stored
//!   grant is refused outright; no caller-passed flag can substitute.
//!   Each grant carries a generation, minted on grant and voided by
//!   revoke/stop: a perform captures the generation before approval
//!   and re-checks it at dispatch under the dispatch lock (which
//!   revoke also takes), so a captured grant can never dispatch after
//!   a per-app revoke — even if the app is re-granted meanwhile.
//!   Approval is bound to the exact payload key (app/kind/label/
//!   coordinates/button/text/keys/deltas/target), re-verified after
//!   the HUD card; any uncertainty denies.
//! - Grant bound to identity: the first action (or navigate) binds the
//!   grant to the foreground window's process/title, shown on the HUD
//!   card. Before every SendInput the foreground window is re-verified
//!   against that binding; a mismatch refuses with a receipt.
//! - Risk from action + target: send/permanent-delete/purchase/file
//!   labels, risky key chords, newline/password-like typing, and clicks
//!   whose label matches no known-safe pattern all need a fresh HUD
//!   approval showing coordinates, typed-text preview, keys and target.
//!   The only way past unknown-click pauses is an explicit per-session
//!   auto-approve toggle (default off, HUD-approved to enable).
//! - The user's own input wins globally (Windows): a watcher polls
//!   GetAsyncKeyState/cursor while grants exist; real input pauses,
//!   Esc twice stops and revokes every native grant.
//!
//! Non-Windows says so plainly and performs nothing.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};
#[cfg(windows)]
use tauri::Emitter;

/// (receipt prefix, newly bound identity, granted window rect) from
/// verifying the foreground window against a grant before acting.
type GuardedForeground = (String, Option<(String, String)>, Option<(i32, i32, i32, i32)>);

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Grant {
    pub app: String,
    /// Bound foreground process basename, e.g. "OUTLOOK.EXE".
    #[serde(default)]
    pub process: Option<String>,
    /// Window title seen when the grant bound (receipts/HUD only).
    #[serde(default)]
    pub title: Option<String>,
    /// Grant generation: unique per grant, never reused in-process.
    #[serde(default)]
    pub generation: u64,
}

static GRANTS: Mutex<Option<HashMap<String, Grant>>> = Mutex::new(None);
static GRANTS_FILE: Mutex<Option<PathBuf>> = Mutex::new(None);
static AUTO_APPROVE_UNKNOWN: AtomicBool = AtomicBool::new(false);
static USER_PAUSED: AtomicBool = AtomicBool::new(false);
static STOPPED: AtomicBool = AtomicBool::new(false);
/// Epoch-ms until which input is presumed ours (SendInput echo).
#[cfg(windows)]
static SYNTHETIC_UNTIL_MS: AtomicU64 = AtomicU64::new(0);
static PERFORM_LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
/// Held across guard+dispatch in perform, and taken by revoke/stop/
/// grant-insert, so revocation either lands before dispatch (and the
/// generation check denies) or waits until dispatch has finished.
static DISPATCH_LOCK: Mutex<()> = Mutex::new(());
static NEXT_GENERATION: AtomicU64 = AtomicU64::new(1);
#[cfg(windows)]
static WATCHER_STARTED: AtomicBool = AtomicBool::new(false);
static APP_HANDLE: Mutex<Option<AppHandle>> = Mutex::new(None);

#[cfg(windows)]
fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

/// Load persisted grants from this install (once) and remember where to
/// save them. Grants survive restarts; bindings survive with them.
fn ensure_loaded(app_handle: &AppHandle) {
    *lock(&APP_HANDLE) = Some(app_handle.clone());
    let mut grants = lock(&GRANTS);
    if grants.is_some() {
        return;
    }
    let mut map = HashMap::new();
    if let Ok(dir) = app_handle.path().app_data_dir() {
        let file = dir.join("computer-use-grants.json");
        if let Ok(raw) = std::fs::read_to_string(&file) {
            if let Ok(list) = serde_json::from_str::<Vec<Grant>>(&raw) {
                for mut g in list.into_iter().take(50) {
                    if !g.app.trim().is_empty() {
                        // Legacy records have generation 0; mint a
                        // fresh unique generation for every loaded
                        // grant so no captured value can collide.
                        g.generation = NEXT_GENERATION.fetch_add(1, Ordering::SeqCst);
                        map.insert(g.app.clone(), g);
                    }
                }
            }
        }
        *lock(&GRANTS_FILE) = Some(file);
    }
    *grants = Some(map);
}

fn persist() {
    let file = lock(&GRANTS_FILE).clone();
    let grants = lock(&GRANTS);
    if let (Some(file), Some(map)) = (file, grants.as_ref()) {
        if let Some(dir) = file.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let list: Vec<&Grant> = map.values().collect();
        if let Ok(raw) = serde_json::to_string(&list) {
            let _ = std::fs::write(&file, raw);
        }
    }
}

fn grant_for(app: &str) -> Option<Grant> {
    lock(&GRANTS).as_ref().and_then(|m| m.get(app).cloned())
}

fn generation_matches(grant: Option<&Grant>, generation: u64) -> bool {
    generation != 0 && grant.is_some_and(|g| g.generation == generation)
}

/// Is the captured grant still the stored grant for this app?
fn grant_is_current(app: &str, generation: u64) -> bool {
    generation_matches(grant_for(app).as_ref(), generation)
}

/// Canonical exact-payload key for approval binding. Debug formatting
/// quotes/escapes strings, so field boundaries cannot be spoofed by
/// crafted labels or typed text.
#[allow(clippy::too_many_arguments)]
pub fn payload_key(
    app: &str, kind: &str, label: &str, x: Option<f64>, y: Option<f64>,
    to_x: Option<f64>, to_y: Option<f64>, button: &str, text: Option<&str>,
    keys: &[String], dx: i32, dy: i32, target: Option<&str>,
) -> String {
    format!(
        "{app:?}|{kind:?}|{label:?}|{x:?}|{y:?}|{to_x:?}|{to_y:?}|{button:?}|{text:?}|{keys:?}|{dx}|{dy}|{target:?}"
    )
}

fn store_binding(app: &str, generation: u64, process: &str, title: &str) {
    {
        let mut grants = lock(&GRANTS);
        if let Some(g) = grants.as_mut().and_then(|m| m.get_mut(app))
            .filter(|g| g.generation == generation)
        {
            g.process = Some(process.to_string());
            g.title = Some(title.to_string());
        }
    }
    persist();
}

fn revoke_all() {
    // Serialise with dispatch: an in-flight action finishes (or halts
    // on STOPPED between type chunks) before grants disappear.
    let _dispatch = lock(&DISPATCH_LOCK);
    AUTO_APPROVE_UNKNOWN.store(false, Ordering::SeqCst);
    {
        let mut grants = lock(&GRANTS);
        if let Some(map) = grants.as_mut() {
            map.clear();
        }
    }
    persist();
}

#[cfg(windows)]
fn emit(event: &str) {
    if let Some(handle) = lock(&APP_HANDLE).as_ref() {
        let _ = handle.emit(event, ());
    }
}

// --- Classifier: mirrors TS computer-use.ts and Java
// DeskAccessibilityService. Shared vectors:
// windows/tests/computer-use-vectors.json (TS + Rust tests run them).

const PURCHASE_WORDS: &[&str] = &["buy", "purchase", "pay", "checkout"];
const PURCHASE_PHRASES: &[&str] = &[
    "place order", "confirm order", "confirm payment", "complete purchase", "pay now",
];
const DELETE_WORDS: &[&str] = &["delete", "erase", "wipe", "remove", "discard"];
const DELETE_PHRASES: &[&str] = &[
    "delete permanently", "permanent delete", "empty trash", "empty recycle",
];
const SEND_WORDS: &[&str] = &[
    "send", "submit", "post", "publish", "deliver", "forward", "reply", "confirm", "ok",
    "yes", "continue", "proceed", "accept", "agree", "allow",
];
const SEND_PHRASES: &[&str] = &["reply all"];
const FILE_WORDS: &[&str] = &[
    "upload", "attach", "download", "export", "share", "rename", "overwrite",
];
const FILE_PHRASES: &[&str] = &["save as", "move file"];
const SAFE_CLICK_WORDS: &[&str] = &[
    "save", "cancel", "close", "back", "open", "select", "edit", "view", "search", "find",
    "refresh", "reload", "zoom", "play", "pause", "stop", "scroll", "focus", "field",
    "menu", "tab", "expand", "collapse",
];

fn has_word(label: &str, list: &[&str]) -> bool {
    label
        .to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .any(|part| list.contains(&part))
}
fn has_phrase(label: &str, list: &[&str]) -> bool {
    let l = label.to_lowercase();
    list.iter().any(|p| l.contains(p))
}

fn risk_rank(risk: &str) -> u8 {
    match risk {
        "file" => 1,
        "send" => 2,
        "permanent-delete" => 3,
        "purchase" => 4,
        _ => 0,
    }
}

/// Password-like typed text: one token, mixed classes, no spaces.
pub fn looks_like_password(text: &str) -> bool {
    if text.chars().count() < 8 || text.chars().any(|c| c.is_whitespace()) {
        return false;
    }
    let classes = [
        text.chars().any(|c| c.is_ascii_lowercase()),
        text.chars().any(|c| c.is_ascii_uppercase()),
        text.chars().any(|c| c.is_ascii_digit()),
        text.chars().any(|c| !c.is_ascii_alphanumeric()),
    ]
    .iter()
    .filter(|b| **b)
    .count();
    classes >= 3
}

/// Typed text that is a shell/script command, whatever the label
/// says. Mirrors TS looksLikeScriptCommand / Java mirror.
pub fn looks_like_script_command(text: &str) -> bool {
    let t = text.trim().to_lowercase();
    if t.is_empty() {
        return false;
    }
    let first = t
        .split(|c: char| !(c.is_ascii_alphanumeric() || c == '_' || c == '-'))
        .find(|s| !s.is_empty())
        .unwrap_or("");
    const COMMANDS: &[&str] = &[
        "powershell", "pwsh", "cmd", "bash", "sh", "zsh", "python", "python3",
        "node", "deno", "rm", "del", "erase", "curl", "wget", "iex",
        "invoke-expression", "start-process", "chmod", "sudo", "reg", "netsh",
        "msiexec", "rundll32",
    ];
    if COMMANDS.contains(&first) {
        return true;
    }
    if t.contains("&&") || t.contains("||") || t.contains("$(") {
        return true;
    }
    [".ps1", ".bat", ".cmd", ".sh", ".exe", ".msi"]
        .iter()
        .any(|ext| t.contains(ext))
}

/// Risk derived from action + target, never the label alone.
pub fn classify_risk(kind: &str, label: &str, keys: &[String], text: Option<&str>) -> &'static str {
    // Script/run actions are risky by kind, never by label.
    if kind == "script" || kind == "run" {
        return "send";
    }
    let mut risk = "normal";
    let mut raise = |r: &'static str| {
        if risk_rank(r) > risk_rank(risk) {
            risk = r;
        }
    };
    if has_word(label, PURCHASE_WORDS) || has_phrase(label, PURCHASE_PHRASES) {
        raise("purchase");
    } else if has_word(label, DELETE_WORDS) || has_phrase(label, DELETE_PHRASES) {
        raise("permanent-delete");
    } else if has_word(label, SEND_WORDS) || has_phrase(label, SEND_PHRASES) {
        raise("send");
    } else if has_word(label, FILE_WORDS) || has_phrase(label, FILE_PHRASES) {
        raise("file");
    }
    if kind == "key" {
        let keys: Vec<String> = keys.iter().map(|k| k.to_lowercase()).collect();
        let has = |ks: &[&str]| ks.iter().any(|k| keys.iter().any(|v| v == k));
        if has(&["delete", "del"]) {
            raise("permanent-delete");
        } else if has(&["enter", "return"])
            || (has(&["alt"]) && has(&["f4"]))
            || (has(&["ctrl", "control"]) && has(&["q", "w"]))
            || (has(&["win", "meta", "super"]) && has(&["r"])) // Run dialog
            || (has(&["ctrl", "control"]) && has(&["alt"]) && has(&["t"]))
        // terminal
        {
            raise("send");
        } else if has(&["ctrl", "control"]) && has(&["v"]) {
            raise("file");
        }
    }
    if kind == "type" {
        let text = text.unwrap_or("");
        if text.contains('\n') || text.contains('\r') {
            raise("send");
        }
        if looks_like_script_command(text) {
            raise("send"); // script by content, not label
        }
        if has_word(label, &["password", "passcode", "pin", "otp"]) {
            raise("send");
        }
        if looks_like_password(text) {
            raise("send");
        }
    }
    risk
}

/// Why this action needs fresh HUD approval, or None to run.
pub fn review_reason(
    kind: &str,
    label: &str,
    keys: &[String],
    text: Option<&str>,
    auto_approve_unknown: bool,
) -> Option<String> {
    let risk = classify_risk(kind, label, keys, text);
    if risk != "normal" {
        return Some(format!("{risk} step"));
    }
    if matches!(kind, "click" | "double-click" | "drag")
        && !auto_approve_unknown
        && !has_word(label, SAFE_CLICK_WORDS)
    {
        return Some("unrecognised click target".into());
    }
    None
}

#[allow(clippy::too_many_arguments)]
pub fn validate(
    app: &str,
    kind: &str,
    label: &str,
    x: Option<f64>,
    y: Option<f64>,
    to_x: Option<f64>,
    to_y: Option<f64>,
    text: Option<&str>,
    keys: &[String],
    dx: i32,
    dy: i32,
    target: Option<&str>,
) -> Result<(), String> {
    if app.trim().is_empty() || label.trim().is_empty() {
        return Err("app and target label are required; nothing happened".into());
    }
    // Virtual-desktop coordinates can be negative; the native side
    // checks the real virtual screen before acting.
    let coord = |v: Option<f64>| v.is_some_and(|v| v.is_finite() && v.abs() <= 20000.0);
    match kind {
        "click" | "double-click" | "move" | "drag" => {
            if !coord(x) || !coord(y) || (kind == "drag" && (!coord(to_x) || !coord(to_y))) {
                return Err("coordinates out of range; nothing happened".into());
            }
        }
        "type" => {
            let t = text.unwrap_or("");
            if t.is_empty() || t.chars().count() > 4000 {
                return Err("type needs 1..4000 chars; nothing happened".into());
            }
        }
        "key" => {
            if keys.is_empty() || keys.len() > 4 || keys.iter().any(|k| vk_for(k).is_none()) {
                return Err(format!("unknown key in {keys:?}; nothing happened"));
            }
        }
        "scroll" => {
            if (dx == 0 && dy == 0) || dx.abs() > 12000 || dy.abs() > 12000 {
                return Err("scroll delta out of range (±12000); nothing happened".into());
            }
        }
        "navigate" => {
            if target.unwrap_or("").trim().is_empty() {
                return Err("navigate needs a window title; nothing happened".into());
            }
        }
        "script" | "run" => {
            if text.unwrap_or("").trim().is_empty()
                && target.unwrap_or("").trim().is_empty()
            {
                return Err(
                    "script/run needs the command text or target named; nothing happened"
                        .into(),
                );
            }
        }
        other => return Err(format!("unknown action kind {other}; nothing happened")),
    }
    Ok(())
}

/// Does this foreground window satisfy the grant? Bound grants match on
/// process identity; unbound grants may bind only to a window whose
/// process or title names the granted app. Our own window never counts.
#[cfg(any(windows, test))]
pub fn foreground_matches(
    grant: &Grant,
    fg_process: &str,
    fg_title: &str,
    own_process: &str,
) -> Result<bool, String> {
    if !own_process.is_empty() && fg_process.eq_ignore_ascii_case(own_process) {
        return Err(format!(
            "foreground is this app itself, not \"{}\"; nothing happened",
            grant.app
        ));
    }
    if let Some(bound) = &grant.process {
        if fg_process.eq_ignore_ascii_case(bound) {
            return Ok(false); // already bound, verified
        }
        return Err(format!(
            "foreground is {fg_process} \"{fg_title}\", but \"{}\" is bound to {bound}; nothing happened",
            grant.app
        ));
    }
    let app = grant.app.to_lowercase();
    if fg_process.to_lowercase().contains(&app) || fg_title.to_lowercase().contains(&app) {
        return Ok(true); // bind to this identity
    }
    Err(format!(
        "foreground is {fg_process} \"{fg_title}\", which does not name granted app \"{}\"; bring it to the front (Navigate) first; nothing happened",
        grant.app
    ))
}

/// HUD approval text: the exact action, not a vague category.
#[allow(clippy::too_many_arguments)]
pub fn approval_summary(
    app: &str,
    kind: &str,
    label: &str,
    reason: &str,
    x: Option<f64>,
    y: Option<f64>,
    to_x: Option<f64>,
    to_y: Option<f64>,
    text: Option<&str>,
    keys: &[String],
    target: Option<&str>,
    foreground: Option<&str>,
) -> String {
    let mut parts = vec![format!(
        "Computer use {reason}: {kind} \"{label}\" in {app}?"
    )];
    if let (Some(x), Some(y)) = (x, y) {
        parts.push(format!("At {},{}.", x.round() as i64, y.round() as i64));
    }
    if let (Some(x), Some(y)) = (to_x, to_y) {
        parts.push(format!("Drag to {},{}.", x.round() as i64, y.round() as i64));
    }
    if let Some(t) = text.filter(|t| !t.is_empty()) {
        let preview: String = t.chars().take(60).collect();
        parts.push(format!(
            "Types {} chars: \"{preview}{}\".",
            t.chars().count(),
            if t.chars().count() > 60 { "…" } else { "" }
        ));
    }
    if !keys.is_empty() {
        parts.push(format!("Keys: {}.", keys.join("+")));
    }
    if let Some(t) = target.filter(|t| !t.trim().is_empty()) {
        parts.push(format!("Target window: \"{t}\"."));
    }
    if let Some(fg) = foreground {
        parts.push(format!("Foreground now: {fg}."));
    }
    parts.join(" ")
}

/// Is a point inside the virtual screen rectangle? Both drag
/// endpoints and every click/move point must pass this or the action
/// is denied before any SendInput.
/// Is a point inside a window rectangle (left, top, right, bottom,
/// right/bottom exclusive)? Coordinate endpoints must land inside the
/// granted foreground window's rect, not just anywhere on screen.
pub fn point_in_rect(x: f64, y: f64, rect: (i32, i32, i32, i32)) -> bool {
    if !x.is_finite() || !y.is_finite() {
        return false;
    }
    let (px, py) = (x.round() as i64, y.round() as i64);
    px >= rect.0 as i64 && py >= rect.1 as i64
        && px < rect.2 as i64 && py < rect.3 as i64
}

#[cfg(any(windows, test))]
pub fn point_in_virtual_screen(x: f64, y: f64, vx: i32, vy: i32, vw: i32, vh: i32) -> bool {
    if !x.is_finite() || !y.is_finite() || vw <= 0 || vh <= 0 {
        return false;
    }
    let (px, py) = (x.round() as i64, y.round() as i64);
    px >= vx as i64 && py >= vy as i64
        && px < (vx + vw) as i64 && py < (vy + vh) as i64
}

/// Windows virtual-key codes for the named keys the executor may send.
pub fn vk_for(key: &str) -> Option<u16> {
    let k = key.to_lowercase();
    Some(match k.as_str() {
        "ctrl" | "control" => 0x11,
        "win" | "meta" | "super" => 0x5B,
        "alt" => 0x12,
        "shift" => 0x10,
        "enter" | "return" => 0x0D,
        "escape" | "esc" => 0x1B,
        "tab" => 0x09,
        "backspace" => 0x08,
        "delete" | "del" => 0x2E,
        "space" => 0x20,
        "arrowleft" | "left" => 0x25,
        "arrowup" | "up" => 0x26,
        "arrowright" | "right" => 0x27,
        "arrowdown" | "down" => 0x28,
        "home" => 0x24,
        "end" => 0x23,
        "pageup" => 0x21,
        "pagedown" => 0x22,
        _ => {
            if k.len() == 1 {
                let c = k.chars().next()?;
                if c.is_ascii_alphanumeric() {
                    return Some(c.to_ascii_uppercase() as u16);
                }
                return None;
            }
            if let Some(n) = k.strip_prefix('f').and_then(|n| n.parse::<u16>().ok()) {
                if (1..=12).contains(&n) {
                    return Some(0x70 + n - 1);
                }
            }
            return None;
        }
    })
}

#[cfg(windows)]
mod native {
    use super::*;
    use windows::core::{BOOL, PWSTR};
    use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM, POINT, RECT};
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, INPUT_MOUSE, KEYBDINPUT,
        KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP, KEYEVENTF_UNICODE, MOUSEEVENTF_ABSOLUTE,
        MOUSEEVENTF_HWHEEL, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, MOUSEEVENTF_MIDDLEDOWN,
        MOUSEEVENTF_MIDDLEUP, MOUSEEVENTF_MOVE, MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP,
        MOUSEEVENTF_VIRTUALDESK, MOUSEEVENTF_WHEEL, MOUSEINPUT, MOUSE_EVENT_FLAGS, VIRTUAL_KEY,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetCursorPos, GetForegroundWindow, GetSystemMetrics, GetWindowRect,
        GetWindowTextW,
        GetWindowThreadProcessId, IsWindowVisible, SetForegroundWindow, SM_CXVIRTUALSCREEN,
        SM_CYVIRTUALSCREEN, SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN,
    };

    pub struct Foreground {
        pub process: String,
        pub title: String,
        /// GetWindowRect of the window, (left, top, right, bottom).
        pub rect: Option<(i32, i32, i32, i32)>,
    }

    fn window_title(hwnd: HWND) -> String {
        let mut buf = [0u16; 512];
        let len = unsafe { GetWindowTextW(hwnd, &mut buf) };
        if len > 0 {
            String::from_utf16_lossy(&buf[..len as usize])
        } else {
            String::new()
        }
    }

    fn process_name(pid: u32) -> String {
        unsafe {
            let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
                return String::new();
            };
            let mut buf = [0u16; 1024];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(
                handle,
                PROCESS_NAME_WIN32,
                PWSTR(buf.as_mut_ptr()),
                &mut len,
            )
            .is_ok();
            let _ = CloseHandle(handle);
            if !ok {
                return String::new();
            }
            let path = String::from_utf16_lossy(&buf[..len as usize]);
            path.rsplit(['\\', '/']).next().unwrap_or("").to_string()
        }
    }

    fn identity(hwnd: HWND) -> Foreground {
        let mut pid = 0u32;
        unsafe { GetWindowThreadProcessId(hwnd, Some(&mut pid)) };
        let mut rect = RECT::default();
        let rect = if unsafe { GetWindowRect(hwnd, &mut rect) }.is_ok()
            && rect.right > rect.left && rect.bottom > rect.top
        {
            Some((rect.left, rect.top, rect.right, rect.bottom))
        } else {
            None
        };
        Foreground {
            process: process_name(pid),
            title: window_title(hwnd),
            rect,
        }
    }

    pub fn cursor() -> Option<(f64, f64)> {
        let mut point = POINT::default();
        if unsafe { GetCursorPos(&mut point) }.is_ok() {
            Some((point.x as f64, point.y as f64))
        } else {
            None
        }
    }

    pub fn foreground() -> Foreground {
        identity(unsafe { GetForegroundWindow() })
    }

    fn own_process() -> String {
        std::env::current_exe()
            .ok()
            .and_then(|p| p.file_name().map(|n| n.to_string_lossy().into_owned()))
            .unwrap_or_default()
    }

    /// Verify the foreground window against the grant, immediately
    /// before acting. Returns (receipt prefix, newly bound identity).
    /// Returns (receipt prefix, newly bound identity, granted window
    /// rect). Coordinate endpoints are checked against that rect by
    /// the caller before any SendInput.
    pub fn guard_foreground(
        grant: &Grant,
    ) -> Result<GuardedForeground, String> {
        let fg = foreground();
        let bind = foreground_matches(grant, &fg.process, &fg.title, &own_process())?;
        let prefix = format!(
            "foreground verified: {} \"{}\"",
            if fg.process.is_empty() { "unknown process" } else { &fg.process },
            fg.title
        );
        Ok((
            prefix,
            bind.then(|| (fg.process.clone(), fg.title.clone())),
            fg.rect,
        ))
    }

    fn mark_synthetic() {
        SYNTHETIC_UNTIL_MS.store(now_ms() + 300, Ordering::SeqCst);
    }

    /// Send inputs; on partial acceptance, release whatever may be held
    /// (button/modifiers) so nothing sticks down.
    fn send_or_release(inputs: &[INPUT], releases: &[INPUT]) -> Result<(), String> {
        mark_synthetic();
        let sent = unsafe { SendInput(inputs, std::mem::size_of::<INPUT>() as i32) };
        if sent as usize == inputs.len() {
            return Ok(());
        }
        if !releases.is_empty() {
            mark_synthetic();
            let _ = unsafe { SendInput(releases, std::mem::size_of::<INPUT>() as i32) };
        }
        Err(format!(
            "Windows accepted {sent}/{} inputs; held button/modifiers released, not retried",
            inputs.len()
        ))
    }

    fn mouse(flags: MOUSE_EVENT_FLAGS, dx: i32, dy: i32, data: i32) -> INPUT {
        INPUT {
            r#type: INPUT_MOUSE,
            Anonymous: INPUT_0 {
                mi: MOUSEINPUT { dx, dy, mouseData: data as u32, dwFlags: flags, time: 0, dwExtraInfo: 0 },
            },
        }
    }

    fn key_input(vk: u16, scan: u16, flags: KEYBD_EVENT_FLAGS) -> INPUT {
        INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT { wVk: VIRTUAL_KEY(vk), wScan: scan, dwFlags: flags, time: 0, dwExtraInfo: 0 },
            },
        }
    }

    fn virtual_screen() -> (i32, i32, i32, i32) {
        unsafe {
            (
                GetSystemMetrics(SM_XVIRTUALSCREEN),
                GetSystemMetrics(SM_YVIRTUALSCREEN),
                GetSystemMetrics(SM_CXVIRTUALSCREEN).max(1),
                GetSystemMetrics(SM_CYVIRTUALSCREEN).max(1),
            )
        }
    }

    fn check_point(x: f64, y: f64) -> Result<(i64, i64), String> {
        let (vx, vy, vw, vh) = virtual_screen();
        let (px, py) = (x.round() as i64, y.round() as i64);
        if !point_in_virtual_screen(x, y, vx, vy, vw, vh) {
            return Err(format!(
                "point {px},{py} is outside the virtual screen ({vx},{vy} {vw}x{vh}); nothing happened"
            ));
        }
        Ok((px, py))
    }

    fn norm(x: f64, y: f64) -> (i32, i32) {
        let (vx, vy, vw, vh) = virtual_screen();
        (
            (((x - vx as f64) * 65535.0) / vw as f64).round() as i32,
            (((y - vy as f64) * 65535.0) / vh as f64).round() as i32,
        )
    }

    fn move_input(x: f64, y: f64) -> INPUT {
        let (nx, ny) = norm(x, y);
        mouse(MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK, nx, ny, 0)
    }

    pub fn click(x: f64, y: f64, button: &str, double: bool) -> Result<String, String> {
        let (px, py) = check_point(x, y)?;
        let (down, up) = match button {
            "right" => (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP),
            "middle" => (MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP),
            _ => (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP),
        };
        let mut inputs = vec![move_input(x, y)];
        for _ in 0..if double { 2 } else { 1 } {
            inputs.push(mouse(down, 0, 0, 0));
            inputs.push(mouse(up, 0, 0, 0));
        }
        send_or_release(&inputs, &[mouse(up, 0, 0, 0)])?;
        Ok(format!("clicked {button} at {px},{py}"))
    }

    pub fn move_to(x: f64, y: f64) -> Result<String, String> {
        let (px, py) = check_point(x, y)?;
        send_or_release(&[move_input(x, y)], &[])?;
        Ok(format!("pointer moved to {px},{py}"))
    }

    pub fn drag(x: f64, y: f64, to_x: f64, to_y: f64) -> Result<String, String> {
        let (px, py) = check_point(x, y)?;
        let (tx, ty) = check_point(to_x, to_y)?;
        move_to(x, y)?;
        let mut inputs = vec![mouse(MOUSEEVENTF_LEFTDOWN, 0, 0, 0)];
        for step in 1..=10 {
            inputs.push(move_input(
                x + (to_x - x) * step as f64 / 10.0,
                y + (to_y - y) * step as f64 / 10.0,
            ));
        }
        inputs.push(mouse(MOUSEEVENTF_LEFTUP, 0, 0, 0));
        send_or_release(&inputs, &[mouse(MOUSEEVENTF_LEFTUP, 0, 0, 0)])?;
        Ok(format!("dragged {px},{py} -> {tx},{ty}"))
    }

    pub fn type_text(text: &str, app: &str, generation: u64) -> Result<String, String> {
        // Chunked so a stop/user-input pause lands between chunks, not
        // after 4000 chars.
        let units: Vec<u16> = text.encode_utf16().collect();
        let mut typed = 0usize;
        for chunk in units.chunks(32) {
            if STOPPED.load(Ordering::SeqCst) || USER_PAUSED.load(Ordering::SeqCst)
                || !grant_is_current(app, generation)
            {
                return Err(format!(
                    "typing halted after {typed} chars (stop/your input/grant revoked); rest not typed"
                ));
            }
            let mut inputs = Vec::with_capacity(chunk.len() * 2);
            for unit in chunk {
                inputs.push(key_input(0, *unit, KEYEVENTF_UNICODE));
                inputs.push(key_input(0, *unit, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP));
            }
            let release = [key_input(
                0,
                *chunk.last().unwrap_or(&0),
                KEYEVENTF_UNICODE | KEYEVENTF_KEYUP,
            )];
            send_or_release(&inputs, &release)?;
            typed += chunk.len();
        }
        Ok(format!("typed {} chars", text.chars().count()))
    }

    pub fn press_keys(vks: &[u16]) -> Result<String, String> {
        let mut inputs: Vec<INPUT> =
            vks.iter().map(|vk| key_input(*vk, 0, KEYBD_EVENT_FLAGS(0))).collect();
        let releases: Vec<INPUT> =
            vks.iter().rev().map(|vk| key_input(*vk, 0, KEYEVENTF_KEYUP)).collect();
        inputs.extend(releases.iter().copied());
        send_or_release(&inputs, &releases)?;
        Ok("key chord sent".into())
    }

    pub fn scroll(dx: i32, dy: i32) -> Result<String, String> {
        let mut inputs = Vec::new();
        if dy != 0 {
            inputs.push(mouse(MOUSEEVENTF_WHEEL, 0, 0, dy));
        }
        if dx != 0 {
            inputs.push(mouse(MOUSEEVENTF_HWHEEL, 0, 0, dx));
        }
        send_or_release(&inputs, &[])?;
        Ok(format!("scrolled dx={dx} dy={dy}"))
    }

    /// Bring a granted app's window forward: the window must match the
    /// grant (bound process, or process/title naming the app), the
    /// foreground switch must actually take, and the result is
    /// re-verified before returning — typing never follows a guess.
    pub fn focus_window(
        grant: &Grant,
        title_part: &str,
    ) -> Result<(String, Option<(String, String)>), String> {
        struct Search {
            needle: String,
            found: Vec<(HWND, Foreground)>,
        }
        unsafe extern "system" fn visit(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let search = unsafe { &mut *(lparam.0 as *mut Search) };
            if unsafe { IsWindowVisible(hwnd) }.as_bool() {
                let title = window_title(hwnd);
                if !title.is_empty() && title.to_lowercase().contains(&search.needle) {
                    search.found.push((hwnd, identity(hwnd)));
                }
            }
            BOOL(1)
        }
        let mut search = Search { needle: title_part.to_lowercase(), found: Vec::new() };
        let _ = unsafe { EnumWindows(Some(visit), LPARAM(&mut search as *mut Search as isize)) };
        if search.found.is_empty() {
            return Err(format!(
                "no visible window matching \"{title_part}\"; nothing happened"
            ));
        }
        let own = own_process();
        let mut last_err = String::new();
        for (hwnd, fg) in &search.found {
            match foreground_matches(grant, &fg.process, &fg.title, &own) {
                Ok(bind) => {
                    if !unsafe { SetForegroundWindow(*hwnd) }.as_bool() {
                        return Err(format!(
                            "Windows refused to foreground \"{}\"; nothing happened",
                            fg.title
                        ));
                    }
                    std::thread::sleep(std::time::Duration::from_millis(150));
                    let now = foreground();
                    foreground_matches(grant, &now.process, &now.title, &own).map_err(|e| {
                        format!("foreground did not settle on the granted app: {e}")
                    })?;
                    let bound = bind.then(|| (now.process.clone(), now.title.clone()));
                    return Ok((
                        format!(
                            "focused window \"{}\" ({}); foreground re-verified",
                            now.title, now.process
                        ),
                        bound,
                    ));
                }
                Err(e) => last_err = e,
            }
        }
        Err(format!(
            "no window matching \"{title_part}\" belongs to granted app \"{}\": {last_err}",
            grant.app
        ))
    }

    /// Global user-input watcher: real keys/mouse/cursor movement pause
    /// the executor; Esc twice stops and revokes every grant. Our own
    /// SendInput echo is suppressed for 300 ms after each send (Esc is
    /// never suppressed: stop always wins).
    pub fn start_watcher() {
        if WATCHER_STARTED.swap(true, Ordering::SeqCst) {
            return;
        }
        std::thread::spawn(|| {
            let mut prev_down = [false; 256];
            let mut last_esc_ms = 0u64;
            let mut last_cursor: Option<(i32, i32)> = None;
            loop {
                std::thread::sleep(std::time::Duration::from_millis(30));
                let has_grants = lock(&GRANTS)
                    .as_ref()
                    .is_some_and(|m| !m.is_empty());
                let synthetic = now_ms() < SYNTHETIC_UNTIL_MS.load(Ordering::SeqCst);
                let mut user_input = false;
                for (vk, prev) in prev_down.iter_mut().enumerate().take(0xFF).skip(1) {
                    let down = unsafe { GetAsyncKeyState(vk as i32) } as u16 & 0x8000 != 0;
                    let edge = down && !*prev;
                    *prev = down;
                    if !edge || !has_grants {
                        continue;
                    }
                    if vk == 0x1B {
                        let t = now_ms();
                        if t.saturating_sub(last_esc_ms) <= 800 {
                            STOPPED.store(true, Ordering::SeqCst);
                            revoke_all();
                            emit("computer-use://stopped");
                            last_esc_ms = 0;
                        } else {
                            last_esc_ms = t;
                        }
                    } else if !synthetic {
                        user_input = true;
                    }
                }
                let mut point = POINT::default();
                if unsafe { GetCursorPos(&mut point) }.is_ok() {
                    if let Some((lx, ly)) = last_cursor {
                        if has_grants
                            && !synthetic
                            && ((point.x - lx).abs() > 6 || (point.y - ly).abs() > 6)
                        {
                            user_input = true;
                        }
                    }
                    last_cursor = Some((point.x, point.y));
                }
                // Input while this app itself is foreground is the user
                // directing from the panel, not a takeover.
                if user_input
                    && !foreground().process.eq_ignore_ascii_case(&own_process())
                    && !USER_PAUSED.swap(true, Ordering::SeqCst)
                {
                    emit("computer-use://user-input");
                }
            }
        });
    }
}

#[cfg(not(windows))]
mod native {
    use super::*;
    pub struct Foreground {
        pub process: String,
        pub title: String,
    }
    pub fn foreground() -> Foreground {
        Foreground { process: String::new(), title: String::new() }
    }
    pub fn cursor() -> Option<(f64, f64)> {
        None
    }
    fn unavailable<T>() -> Result<T, String> {
        Err("computer use needs Windows SendInput or the Android Desk service; nothing happened".into())
    }
    pub fn guard_foreground(
        _grant: &Grant,
    ) -> Result<GuardedForeground, String> {
        unavailable()
    }
    pub fn click(_x: f64, _y: f64, _b: &str, _d: bool) -> Result<String, String> {
        unavailable()
    }
    pub fn move_to(_x: f64, _y: f64) -> Result<String, String> {
        unavailable()
    }
    pub fn drag(_x: f64, _y: f64, _tx: f64, _ty: f64) -> Result<String, String> {
        unavailable()
    }
    pub fn type_text(_t: &str, _app: &str, _generation: u64) -> Result<String, String> {
        unavailable()
    }
    pub fn press_keys(_v: &[u16]) -> Result<String, String> {
        unavailable()
    }
    pub fn scroll(_dx: i32, _dy: i32) -> Result<String, String> {
        unavailable()
    }
    pub fn focus_window(
        _grant: &Grant,
        _t: &str,
    ) -> Result<(String, Option<(String, String)>), String> {
        unavailable()
    }
    pub fn start_watcher() {}
}

/// Grant an app: HUD-approved, stored natively in this install. The
/// grant binds to the app's foreground process/title on first action.
#[tauri::command]
pub async fn computer_use_grant(
    app_handle: AppHandle,
    app: String,
) -> Result<String, String> {
    if app.trim().is_empty() || app.chars().count() > 80 {
        return Err("name the app to grant; nothing happened".into());
    }
    ensure_loaded(&app_handle);
    if grant_for(&app).is_some() {
        native::start_watcher();
        return Ok(format!("\"{app}\" is already granted in this install"));
    }
    let summary = format!(
        "Grant computer use in \"{app}\"? Click/type/key/scroll will act only while that app is in the foreground (verified before every action). Send/delete/purchase and unrecognised clicks still ask each time. Your input pauses; Esc twice stops and revokes."
    );
    if !crate::kevo_approval::ask(&app_handle, "computer-use-grant", &summary).await {
        return Err(format!("computer use in \"{app}\" not approved; nothing happened"));
    }
    {
        // Serialise with dispatch/revoke; re-check under the lock so a
        // grant inserted while the card was up is not silently replaced
        // (which would void its generation).
        let _dispatch = lock(&DISPATCH_LOCK);
        let mut grants = lock(&GRANTS);
        let map = grants.get_or_insert_with(HashMap::new);
        if map.contains_key(&app) {
            return Ok(format!("\"{app}\" is already granted in this install"));
        }
        map.insert(
            app.clone(),
            Grant {
                app: app.clone(),
                process: None,
                title: None,
                generation: NEXT_GENERATION.fetch_add(1, Ordering::SeqCst),
            },
        );
    }
    persist();
    STOPPED.store(false, Ordering::SeqCst);
    USER_PAUSED.store(false, Ordering::SeqCst);
    native::start_watcher();
    Ok(format!(
        "\"{app}\" granted; it binds to that app's window on the first action"
    ))
}

/// Panel un-grant: drop the native grant (and its binding) for one app,
/// or every app when `app` is empty.
#[tauri::command]
pub fn computer_use_revoke(app_handle: AppHandle, app: String) {
    ensure_loaded(&app_handle);
    if app.is_empty() {
        revoke_all();
    } else {
        // Wait out any in-flight dispatch, then remove: after this
        // returns, no captured grant for the app can dispatch.
        let _dispatch = lock(&DISPATCH_LOCK);
        {
            let mut grants = lock(&GRANTS);
            if let Some(map) = grants.as_mut() {
                map.remove(&app);
            }
        }
        persist();
    }
}

/// Stop: revoke every native grant and refuse further actions until a
/// fresh grant. Same end state as Esc twice.
#[tauri::command]
pub fn computer_use_stop(app_handle: AppHandle) {
    ensure_loaded(&app_handle);
    STOPPED.store(true, Ordering::SeqCst);
    revoke_all();
}

/// Explicit resume after a user-input pause. Nothing else clears it.
#[tauri::command]
pub fn computer_use_resume() {
    USER_PAUSED.store(false, Ordering::SeqCst);
}

/// Clear stop/pause state. Grants revoked by a stop stay revoked.
#[tauri::command]
pub fn computer_use_reset() {
    STOPPED.store(false, Ordering::SeqCst);
    USER_PAUSED.store(false, Ordering::SeqCst);
}

/// Per-session auto-approve for unrecognised clicks, default off.
/// Enabling needs HUD approval; disabling is always free. Risky
/// actions ask regardless.
#[tauri::command]
pub async fn computer_use_set_auto_approve(
    app_handle: AppHandle,
    enabled: bool,
) -> Result<bool, String> {
    if !enabled {
        AUTO_APPROVE_UNKNOWN.store(false, Ordering::SeqCst);
        return Ok(false);
    }
    let summary = "Auto-approve unrecognised clicks in granted apps this session? Send/delete/purchase/file steps and risky keys/typing still ask every time. Your input still pauses; Esc twice still stops.";
    if !crate::kevo_approval::ask(&app_handle, "computer-use-auto-approve", summary).await {
        return Err("auto-approve not approved; unknown clicks still pause".into());
    }
    if STOPPED.load(Ordering::SeqCst) {
        return Err("computer use was stopped while approval was open; auto-approve stays off".into());
    }
    AUTO_APPROVE_UNKNOWN.store(true, Ordering::SeqCst);
    Ok(true)
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn computer_use_perform(
    app_handle: AppHandle,
    app: String,
    kind: String,
    label: String,
    x: Option<f64>,
    y: Option<f64>,
    to_x: Option<f64>,
    to_y: Option<f64>,
    button: String,
    text: Option<String>,
    keys: Vec<String>,
    dx: i32,
    dy: i32,
    target: Option<String>,
) -> Result<String, String> {
    // Serialise performs: a second call waits, never races the first.
    let _turn = PERFORM_LOCK.lock().await;
    ensure_loaded(&app_handle);
    validate(
        &app, &kind, &label, x, y, to_x, to_y, text.as_deref(), &keys, dx, dy,
        target.as_deref(),
    )?;
    // The stored native grant is the only grant. Direct invoke without
    // one is refused; there is no caller flag to pass instead.
    let Some(grant) = grant_for(&app) else {
        return Err(format!(
            "\"{app}\" has no native grant in this install; nothing happened"
        ));
    };
    if STOPPED.load(Ordering::SeqCst) {
        return Err("computer use is stopped and grants are revoked; nothing happened".into());
    }
    if USER_PAUSED.load(Ordering::SeqCst) {
        return Err("paused: your input — you have control; resume explicitly; nothing happened".into());
    }
    let generation = grant.generation;
    let approved_key = payload_key(
        &app, &kind, &label, x, y, to_x, to_y, &button, text.as_deref(),
        &keys, dx, dy, target.as_deref(),
    );
    native::start_watcher();
    if let Some(reason) = review_reason(
        &kind,
        &label,
        &keys,
        text.as_deref(),
        AUTO_APPROVE_UNKNOWN.load(Ordering::SeqCst),
    ) {
        let fg = native::foreground();
        let fg_text = format!("{} \"{}\"", fg.process, fg.title);
        let summary = approval_summary(
            &app, &kind, &label, &reason, x, y, to_x, to_y, text.as_deref(), &keys,
            target.as_deref(), Some(&fg_text),
        );
        if !crate::kevo_approval::ask(&app_handle, "computer-use-risky", &summary).await {
            return Err(format!("{reason} not approved; nothing happened"));
        }
        // The world may have changed while the card was up. Deny
        // uncertain: stop/pause, a revoked or re-granted app (new
        // generation), or any payload drift voids the approval.
        if STOPPED.load(Ordering::SeqCst) || USER_PAUSED.load(Ordering::SeqCst) {
            return Err("stopped/paused while approval was open; nothing happened".into());
        }
        if !grant_is_current(&app, generation) {
            return Err("grant was revoked or re-granted while approval was open; nothing happened".into());
        }
        let now_key = payload_key(
            &app, &kind, &label, x, y, to_x, to_y, &button, text.as_deref(),
            &keys, dx, dy, target.as_deref(),
        );
        if now_key != approved_key {
            return Err("approved payload changed; nothing happened".into());
        }
    }
    let app_name = app.clone();
    let dispatch_app = app.clone();
    let (detail, bound) = tauri::async_runtime::spawn_blocking(move || {
        // Dispatch fence: hold the dispatch lock across the generation
        // re-check, foreground guard and SendInput. Revoke takes the
        // same lock, so it either lands first (generation check below
        // denies) or waits until this dispatch has finished.
        let _dispatch = lock(&DISPATCH_LOCK);
        if !grant_is_current(&dispatch_app, generation) {
            return Err("grant was revoked or re-granted before dispatch; nothing happened".into());
        }
        if STOPPED.load(Ordering::SeqCst) || USER_PAUSED.load(Ordering::SeqCst) {
            return Err("stopped/paused before execution; nothing happened".into());
        }
        // Re-check the foreground at execution time, inside the same
        // blocking step that sends the input.
        if kind == "navigate" {
            return native::focus_window(&grant, target.as_deref().unwrap_or(""));
        }
        let (prefix, bound, window_rect) = native::guard_foreground(&grant)?;
        // Coordinate endpoints are bound to the granted foreground
        // window's rect (GetWindowRect): a click/drag/move outside it
        // — or a scroll whose cursor sits outside it — is denied
        // before SendInput, even if it is on the virtual screen.
        let endpoints: Vec<(f64, f64)> = match kind.as_str() {
            "click" | "double-click" | "move" => {
                vec![(x.unwrap_or(f64::NAN), y.unwrap_or(f64::NAN))]
            }
            "drag" => vec![
                (x.unwrap_or(f64::NAN), y.unwrap_or(f64::NAN)),
                (to_x.unwrap_or(f64::NAN), to_y.unwrap_or(f64::NAN)),
            ],
            "scroll" => native::cursor().into_iter().collect(),
            _ => Vec::new(),
        };
        if !endpoints.is_empty() || kind == "scroll" {
            let Some(rect) = window_rect else {
                return Err(
                    "granted window rect unavailable; coordinate action denied, nothing happened"
                        .into(),
                );
            };
            if endpoints.is_empty()
                || endpoints.iter().any(|(px, py)| !point_in_rect(*px, *py, rect))
            {
                return Err(format!(
                    "coordinate endpoint outside the granted window rect {rect:?}; nothing happened"
                ));
            }
        }
        if STOPPED.load(Ordering::SeqCst) || USER_PAUSED.load(Ordering::SeqCst)
            || !grant_is_current(&dispatch_app, generation)
        {
            return Err("stopped/paused/grant revoked before execution; nothing happened".into());
        }
        let detail = match kind.as_str() {
            "click" => native::click(x.unwrap_or(0.0), y.unwrap_or(0.0), &button, false),
            "double-click" => native::click(x.unwrap_or(0.0), y.unwrap_or(0.0), &button, true),
            "drag" => native::drag(
                x.unwrap_or(0.0),
                y.unwrap_or(0.0),
                to_x.unwrap_or(0.0),
                to_y.unwrap_or(0.0),
            ),
            "move" => native::move_to(x.unwrap_or(0.0), y.unwrap_or(0.0)),
            "type" => native::type_text(
                text.as_deref().unwrap_or(""), &dispatch_app, generation,
            ),
            "key" => {
                let vks: Vec<u16> = keys.iter().filter_map(|k| vk_for(k)).collect();
                native::press_keys(&vks)
            }
            "scroll" => native::scroll(dx, dy),
            // Script/run pauses for approval by kind (classifier), and
            // even approved there is no native script-execution lane:
            // denied honestly rather than typed into a shell.
            "script" | "run" => Err(
                "script/run execution is not a native computer-use action; nothing happened"
                    .into(),
            ),
            _ => Err("unknown action kind; nothing happened".into()),
        }?;
        Ok((format!("{detail}; {prefix}"), bound))
    })
    .await
    .map_err(|e| format!("computer-use task failed, not retried: {e}"))??;
    if let Some((process, title)) = bound {
        store_binding(&app_name, generation, &process, &title);
        return Ok(format!(
            "{detail}; grant for \"{app_name}\" now bound to {process} \"{title}\""
        ));
    }
    Ok(detail)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shared_classifier_vectors() {
        let raw = include_str!("../../tests/computer-use-vectors.json");
        let parsed: serde_json::Value = serde_json::from_str(raw).unwrap();
        let vectors = parsed["vectors"].as_array().unwrap();
        assert!(vectors.len() >= 40);
        for v in vectors {
            let kind = v["kind"].as_str().unwrap();
            let label = v["label"].as_str().unwrap();
            let keys: Vec<String> = v["keys"]
                .as_array()
                .map(|a| a.iter().filter_map(|k| k.as_str().map(String::from)).collect())
                .unwrap_or_default();
            let text = v["text"].as_str();
            assert_eq!(
                classify_risk(kind, label, &keys, text),
                v["risk"].as_str().unwrap(),
                "{v}"
            );
            assert_eq!(
                review_reason(kind, label, &keys, text, false).is_some(),
                v["review"].as_bool().unwrap(),
                "{v}"
            );
            if v["risk"].as_str() != Some("normal") {
                assert!(review_reason(kind, label, &keys, text, true).is_some(), "{v}");
            }
        }
    }

    #[test]
    fn validation_gates() {
        // No grant parameter exists to fake: validate is shape-only, the
        // stored-grant check in perform is the fence.
        assert!(validate("Mail", "click", "Save", Some(1.0), Some(2.0), None, None, None, &[], 0, 0, None).is_ok());
        assert!(validate("Mail", "click", "Save", Some(-800.0), Some(2.0), None, None, None, &[], 0, 0, None).is_ok());
        assert!(validate("Mail", "click", "Save", Some(-99999.0), Some(2.0), None, None, None, &[], 0, 0, None).is_err());
        assert!(validate("Mail", "key", "Undo", None, None, None, None, None, &["ctrl".into(), "z".into()], 0, 0, None).is_ok());
        assert!(validate("Mail", "key", "Nope", None, None, None, None, None, &["hyper".into()], 0, 0, None).is_err());
        assert!(validate("Mail", "type", "Body", None, None, None, None, Some("hi"), &[], 0, 0, None).is_ok());
        assert!(validate("Mail", "scroll", "Scroll", None, None, None, None, None, &[], 0, 999999, None).is_err());
        assert!(validate("Mail", "scroll", "Scroll", None, None, None, None, None, &[], 0, 0, None).is_err());
        assert!(validate("Mail", "scroll", "Scroll", None, None, None, None, None, &[], 0, -600, None).is_ok());
        assert!(validate("Mail", "navigate", "Focus", None, None, None, None, None, &[], 0, 0, None).is_err());
    }

    #[test]
    fn grant_binding_matches_identity() {
        let unbound = Grant { app: "Mail".into(), process: None, title: None, generation: 7 };
        // Binds to a window naming the app.
        assert_eq!(foreground_matches(&unbound, "OUTLOOK.EXE", "Inbox - Mail", "coucou.exe"), Ok(true));
        assert_eq!(foreground_matches(&unbound, "mail.exe", "Inbox", "coucou.exe"), Ok(true));
        // Refuses a different app and our own window.
        assert!(foreground_matches(&unbound, "chrome.exe", "Bank - Chrome", "coucou.exe").is_err());
        assert!(foreground_matches(&unbound, "coucou.exe", "Mail panel", "coucou.exe").is_err());
        let bound = Grant {
            app: "Mail".into(),
            process: Some("OUTLOOK.EXE".into()),
            title: Some("Inbox - Mail".into()),
            generation: 7,
        };
        assert_eq!(foreground_matches(&bound, "outlook.exe", "Calendar - Mail", "coucou.exe"), Ok(false));
        assert!(foreground_matches(&bound, "chrome.exe", "Inbox - Mail", "coucou.exe").is_err());
    }

    #[test]
    fn approval_summary_shows_exact_action() {
        let s = approval_summary(
            "Mail", "type", "Body field", "send step", Some(10.0), Some(20.0), None, None,
            Some("hello\nworld"), &[], None, Some("OUTLOOK.EXE \"Inbox\""),
        );
        assert!(s.contains("10,20"), "{s}");
        assert!(s.contains("Types 11 chars"), "{s}");
        assert!(s.contains("OUTLOOK.EXE"), "{s}");
        let s = approval_summary(
            "Mail", "key", "Send shortcut", "send step", None, None, None, None, None,
            &["ctrl".into(), "Enter".into()], None, None,
        );
        assert!(s.contains("Keys: ctrl+Enter"), "{s}");
    }

    #[test]
    fn payload_key_binds_every_field() {
        let base = payload_key("Mail", "click", "Send", Some(1.0), Some(2.0),
            None, None, "left", None, &[], 0, 0, None);
        let variants = [
            payload_key("Calendar", "click", "Send", Some(1.0), Some(2.0), None, None, "left", None, &[], 0, 0, None),
            payload_key("Mail", "double-click", "Send", Some(1.0), Some(2.0), None, None, "left", None, &[], 0, 0, None),
            payload_key("Mail", "click", "Send", Some(999.0), Some(2.0), None, None, "left", None, &[], 0, 0, None),
            payload_key("Mail", "drag", "Send", Some(1.0), Some(2.0), Some(3.0), Some(4.0), "left", None, &[], 0, 0, None),
            payload_key("Mail", "type", "Send", None, None, None, None, "left", Some("hi"), &[], 0, 0, None),
            payload_key("Mail", "key", "Send", None, None, None, None, "left", None, &["Enter".into()], 0, 0, None),
            payload_key("Mail", "scroll", "Send", None, None, None, None, "left", None, &[], 0, -600, None),
            payload_key("Mail", "navigate", "Send", None, None, None, None, "left", None, &[], 0, 0, Some("Inbox")),
        ];
        assert!(variants.iter().all(|v| v != &base));
        assert_eq!(base, payload_key("Mail", "click", "Send", Some(1.0), Some(2.0),
            None, None, "left", None, &[], 0, 0, None));
    }

    #[test]
    fn generation_check_denies_revoked_or_regranted() {
        let g = Grant { app: "Mail".into(), process: None, title: None, generation: 7 };
        assert!(generation_matches(Some(&g), 7));
        assert!(!generation_matches(Some(&g), 8)); // re-granted
        assert!(!generation_matches(None, 7)); // revoked
        assert!(!generation_matches(Some(&g), 0)); // legacy/uncertain
    }

    #[test]
    fn granted_window_rect_bounds_verified() {
        let rect = (100, 50, 900, 650);
        assert!(point_in_rect(100.0, 50.0, rect));
        assert!(point_in_rect(899.0, 649.0, rect));
        assert!(!point_in_rect(99.0, 50.0, rect));
        assert!(!point_in_rect(900.0, 50.0, rect));
        assert!(!point_in_rect(100.0, 650.0, rect));
        assert!(!point_in_rect(f64::NAN, 50.0, rect));
        // Script/run risky by kind under a benign label.
        assert_eq!(classify_risk("script", "Save", &[], Some("echo hi")), "send");
        assert_eq!(classify_risk("run", "Open", &[], None), "send");
        assert!(looks_like_script_command("powershell -enc AAA"));
        assert!(!looks_like_script_command("hello there friend"));
    }

    #[test]
    fn coordinate_endpoints_bounds_verified() {
        // Virtual screen starting left of primary (negative origin).
        assert!(point_in_virtual_screen(-800.0, 10.0, -1920, 0, 3840, 1080));
        assert!(point_in_virtual_screen(1919.0, 1079.0, -1920, 0, 3840, 1080));
        assert!(!point_in_virtual_screen(1920.0, 10.0, -1920, 0, 3840, 1080));
        assert!(!point_in_virtual_screen(-1921.0, 10.0, -1920, 0, 3840, 1080));
        assert!(!point_in_virtual_screen(10.0, 1080.0, -1920, 0, 3840, 1080));
        assert!(!point_in_virtual_screen(f64::NAN, 10.0, 0, 0, 1920, 1080));
    }

    #[test]
    fn vk_map() {
        assert_eq!(vk_for("ctrl"), Some(0x11));
        assert_eq!(vk_for("z"), Some(0x5A));
        assert_eq!(vk_for("ArrowLeft"), Some(0x25));
        assert_eq!(vk_for("F5"), Some(0x74));
        assert_eq!(vk_for("hyper"), None);
    }
}
