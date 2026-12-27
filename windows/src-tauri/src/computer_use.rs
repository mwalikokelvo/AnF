//! Computer-use hands lane (user-granted access): click, type, key, scroll
//! and focus windows in real apps via Windows SendInput. Typed commands
//! stay primary; this acts only in apps the user granted in the panel.
//!
//! Defence in depth, native side: the panel's grant flag is necessary but
//! not sufficient — the first action in each app needs a HUD approval card
//! (session grant), and send/permanent-delete/purchase labels need a fresh
//! HUD approval for that exact action. Non-Windows says so plainly.

use std::collections::HashSet;
use std::sync::Mutex;

static SESSION_GRANTS: Mutex<Option<HashSet<String>>> = Mutex::new(None);

fn session_granted(app: &str) -> bool {
    SESSION_GRANTS
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .as_ref()
        .is_some_and(|set| set.contains(app))
}

fn remember_grant(app: &str) {
    let mut guard = SESSION_GRANTS.lock().unwrap_or_else(|e| e.into_inner());
    guard.get_or_insert_with(HashSet::new).insert(app.to_string());
}

/// Risk from the target label; mirrors the TS classifier (raise-only).
pub fn risk_of(label: &str) -> &'static str {
    let l = label.to_lowercase();
    let word = |w: &str| {
        l.split(|c: char| !c.is_alphanumeric())
            .any(|part| part == w)
    };
    if ["buy", "purchase", "pay", "checkout"].iter().any(|w| word(w))
        || l.contains("place order")
        || l.contains("confirm payment")
    {
        "purchase"
    } else if l.contains("delete permanently")
        || l.contains("permanent delete")
        || l.contains("empty trash")
        || l.contains("empty recycle")
        || ["erase", "wipe"].iter().any(|w| word(w))
    {
        "permanent-delete"
    } else if ["send", "submit", "post", "publish"].iter().any(|w| word(w)) {
        "send"
    } else if ["upload", "attach", "download", "export", "share", "rename", "overwrite"]
        .iter().any(|w| word(w)) || l.contains("save as") || l.contains("move file") {
        "file"
    } else {
        "normal"
    }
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
    target: Option<&str>,
    granted: bool,
) -> Result<(), String> {
    if !granted {
        return Err(format!("\"{app}\" is not on the grant list; nothing happened"));
    }
    if app.trim().is_empty() || label.trim().is_empty() {
        return Err("app and target label are required; nothing happened".into());
    }
    match kind {
        "click" | "double-click" | "move" | "drag" => {
            let ok = |v: Option<f64>| v.is_some_and(|v| v.is_finite() && (0.0..=20000.0).contains(&v));
            if !ok(x) || !ok(y) || (kind == "drag" && (!ok(to_x) || !ok(to_y))) {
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
        "scroll" => {}
        "navigate" => {
            if target.unwrap_or("").trim().is_empty() {
                return Err("navigate needs a window title; nothing happened".into());
            }
        }
        other => return Err(format!("unknown action kind {other}; nothing happened")),
    }
    Ok(())
}

/// Windows virtual-key codes for the named keys the executor may send.
pub fn vk_for(key: &str) -> Option<u16> {
    let k = key.to_lowercase();
    Some(match k.as_str() {
        "ctrl" | "control" => 0x11,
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
    use windows::core::BOOL;
    use windows::Win32::Foundation::{HWND, LPARAM};
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, INPUT_MOUSE, KEYBDINPUT, KEYBD_EVENT_FLAGS,
        KEYEVENTF_KEYUP, KEYEVENTF_UNICODE, MOUSEEVENTF_ABSOLUTE, MOUSEEVENTF_LEFTDOWN,
        MOUSEEVENTF_LEFTUP, MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP, MOUSEEVENTF_MOVE,
        MOUSEEVENTF_HWHEEL, MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP, MOUSEEVENTF_VIRTUALDESK,
        MOUSEEVENTF_WHEEL,
        MOUSEINPUT, MOUSE_EVENT_FLAGS, VIRTUAL_KEY,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetSystemMetrics, GetWindowTextW, IsWindowVisible, SetForegroundWindow,
        SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN, SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN,
    };

    fn send(inputs: &[INPUT]) -> Result<(), String> {
        let sent = unsafe { SendInput(inputs, std::mem::size_of::<INPUT>() as i32) };
        if sent as usize == inputs.len() {
            Ok(())
        } else {
            Err(format!("Windows accepted {sent}/{} inputs", inputs.len()))
        }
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

    pub fn click(x: f64, y: f64, button: &str, double: bool) -> Result<String, String> {
        // Absolute coords are normalised over the whole virtual desktop.
        let (vx, vy, vw, vh) = unsafe {
            (
                GetSystemMetrics(SM_XVIRTUALSCREEN),
                GetSystemMetrics(SM_YVIRTUALSCREEN),
                GetSystemMetrics(SM_CXVIRTUALSCREEN).max(1),
                GetSystemMetrics(SM_CYVIRTUALSCREEN).max(1),
            )
        };
        let nx = (((x - vx as f64) * 65535.0) / vw as f64).round() as i32;
        let ny = (((y - vy as f64) * 65535.0) / vh as f64).round() as i32;
        let (down, up) = match button {
            "right" => (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP),
            "middle" => (MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP),
            _ => (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP),
        };
        let mut inputs = vec![mouse(
            MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK,
            nx,
            ny,
            0,
        )];
        for _ in 0..if double { 2 } else { 1 } {
            inputs.push(mouse(down, 0, 0, 0));
            inputs.push(mouse(up, 0, 0, 0));
        }
        send(&inputs)?;
        Ok(format!("clicked {button} at {},{}", x as i64, y as i64))
    }

    pub fn move_to(x: f64, y: f64) -> Result<String, String> {
        let (vx, vy, vw, vh) = unsafe {
            (GetSystemMetrics(SM_XVIRTUALSCREEN), GetSystemMetrics(SM_YVIRTUALSCREEN),
             GetSystemMetrics(SM_CXVIRTUALSCREEN).max(1), GetSystemMetrics(SM_CYVIRTUALSCREEN).max(1))
        };
        let nx = (((x - vx as f64) * 65535.0) / vw as f64).round() as i32;
        let ny = (((y - vy as f64) * 65535.0) / vh as f64).round() as i32;
        send(&[mouse(MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK, nx, ny, 0)])?;
        Ok(format!("pointer moved to {},{}", x as i64, y as i64))
    }

    pub fn drag(x: f64, y: f64, to_x: f64, to_y: f64) -> Result<String, String> {
        // Move to source, press, move in steps so apps register it, release.
        move_to(x, y)?;
        let (vx, vy, vw, vh) = unsafe {
            (GetSystemMetrics(SM_XVIRTUALSCREEN), GetSystemMetrics(SM_YVIRTUALSCREEN),
             GetSystemMetrics(SM_CXVIRTUALSCREEN).max(1), GetSystemMetrics(SM_CYVIRTUALSCREEN).max(1))
        };
        let norm = |px: f64, py: f64| (
            (((px - vx as f64) * 65535.0) / vw as f64).round() as i32,
            (((py - vy as f64) * 65535.0) / vh as f64).round() as i32);
        let mut inputs = vec![mouse(MOUSEEVENTF_LEFTDOWN, 0, 0, 0)];
        for step in 1..=10 {
            let px = x + (to_x - x) * step as f64 / 10.0;
            let py = y + (to_y - y) * step as f64 / 10.0;
            let (nx, ny) = norm(px, py);
            inputs.push(mouse(MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK, nx, ny, 0));
        }
        inputs.push(mouse(MOUSEEVENTF_LEFTUP, 0, 0, 0));
        send(&inputs)?;
        Ok(format!("dragged {},{} -> {},{}", x as i64, y as i64, to_x as i64, to_y as i64))
    }

    pub fn type_text(text: &str) -> Result<String, String> {
        let mut inputs = Vec::with_capacity(text.len() * 2);
        for unit in text.encode_utf16() {
            inputs.push(key_input(0, unit, KEYEVENTF_UNICODE));
            inputs.push(key_input(0, unit, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP));
        }
        send(&inputs)?;
        Ok(format!("typed {} chars", text.chars().count()))
    }

    pub fn press_keys(vks: &[u16]) -> Result<String, String> {
        let mut inputs: Vec<INPUT> =
            vks.iter().map(|vk| key_input(*vk, 0, KEYBD_EVENT_FLAGS(0))).collect();
        inputs.extend(vks.iter().rev().map(|vk| key_input(*vk, 0, KEYEVENTF_KEYUP)));
        send(&inputs)?;
        Ok("key chord sent".into())
    }

    pub fn scroll(dx: i32, dy: i32) -> Result<String, String> {
        let mut inputs = Vec::new();
        if dy != 0 { inputs.push(mouse(MOUSEEVENTF_WHEEL, 0, 0, dy)); }
        if dx != 0 { inputs.push(mouse(MOUSEEVENTF_HWHEEL, 0, 0, dx)); }
        if inputs.is_empty() { return Err("scroll needs a delta; nothing happened".into()); }
        send(&inputs)?;
        Ok(format!("scrolled dx={dx} dy={dy}"))
    }

    pub fn focus_window(title_part: &str) -> Result<String, String> {
        struct Search {
            needle: String,
            found: Option<(HWND, String)>,
        }
        unsafe extern "system" fn visit(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let search = unsafe { &mut *(lparam.0 as *mut Search) };
            if unsafe { IsWindowVisible(hwnd) }.as_bool() {
                let mut buf = [0u16; 512];
                let len = unsafe { GetWindowTextW(hwnd, &mut buf) };
                if len > 0 {
                    let title = String::from_utf16_lossy(&buf[..len as usize]);
                    if title.to_lowercase().contains(&search.needle) {
                        search.found = Some((hwnd, title));
                        return BOOL(0);
                    }
                }
            }
            BOOL(1)
        }
        let mut search = Search { needle: title_part.to_lowercase(), found: None };
        let _ = unsafe { EnumWindows(Some(visit), LPARAM(&mut search as *mut Search as isize)) };
        match search.found {
            Some((hwnd, title)) => {
                let _ = unsafe { SetForegroundWindow(hwnd) };
                Ok(format!("focused window \"{title}\""))
            }
            None => Err(format!("no visible window matching \"{title_part}\"; nothing happened")),
        }
    }
}

#[cfg(not(windows))]
mod native {
    pub fn click(_x: f64, _y: f64, _b: &str, _d: bool) -> Result<String, String> {
        Err("computer use needs Windows SendInput or the Android Desk service; nothing happened".into())
    }
    pub fn move_to(_x: f64, _y: f64) -> Result<String, String> { click(0.0, 0.0, "left", false) }
    pub fn drag(_x: f64, _y: f64, _tx: f64, _ty: f64) -> Result<String, String> { click(0.0, 0.0, "left", false) }
    pub fn type_text(_t: &str) -> Result<String, String> { click(0.0, 0.0, "left", false) }
    pub fn press_keys(_v: &[u16]) -> Result<String, String> { click(0.0, 0.0, "left", false) }
    pub fn scroll(_dx: i32, _dy: i32) -> Result<String, String> { click(0.0, 0.0, "left", false) }
    pub fn focus_window(_t: &str) -> Result<String, String> { click(0.0, 0.0, "left", false) }
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn computer_use_perform(
    app_handle: tauri::AppHandle,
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
    granted: bool,
    approved: bool,
) -> Result<String, String> {
    validate(&app, &kind, &label, x, y, to_x, to_y, text.as_deref(), &keys, target.as_deref(), granted)?;
    let risk = risk_of(&label);
    if risk != "normal" {
        // Fresh HUD approval for this exact risky action, every time.
        let summary = format!("Computer use: {kind} \"{label}\" in {app}? This is a {risk} step.");
        if !approved || !crate::kevo_approval::ask(&app_handle, "computer-use-risky", &summary).await {
            return Err(format!("{risk} step not approved; nothing happened"));
        }
    } else if !session_granted(&app) {
        let summary = format!("Allow computer use (click/type/key/scroll) in \"{app}\" this session? Send/delete/purchase still ask each time. Esc twice stops.");
        if !crate::kevo_approval::ask(&app_handle, "computer-use-grant", &summary).await {
            return Err(format!("computer use in \"{app}\" not approved; nothing happened"));
        }
        remember_grant(&app);
    }
    tauri::async_runtime::spawn_blocking(move || match kind.as_str() {
        "click" => native::click(x.unwrap_or(0.0), y.unwrap_or(0.0), &button, false),
        "double-click" => native::click(x.unwrap_or(0.0), y.unwrap_or(0.0), &button, true),
        "drag" => native::drag(x.unwrap_or(0.0), y.unwrap_or(0.0), to_x.unwrap_or(0.0), to_y.unwrap_or(0.0)),
        "move" => native::move_to(x.unwrap_or(0.0), y.unwrap_or(0.0)),
        "type" => native::type_text(text.as_deref().unwrap_or("")),
        "key" => {
            let vks: Vec<u16> = keys.iter().filter_map(|k| vk_for(k)).collect();
            native::press_keys(&vks)
        }
        "scroll" => native::scroll(dx, dy),
        "navigate" => native::focus_window(target.as_deref().unwrap_or("")),
        _ => Err("unknown action kind; nothing happened".into()),
    })
    .await
    .map_err(|e| format!("computer-use task failed, not retried: {e}"))?
}

/// Panel un-grant / Stop: drop the native session grant so the next
/// action in that app needs a fresh HUD approval.
#[tauri::command]
pub fn computer_use_revoke(app: String) {
    let mut guard = SESSION_GRANTS.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(set) = guard.as_mut() {
        if app.is_empty() { set.clear(); } else { set.remove(&app); }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn risk_labels_raise() {
        assert_eq!(risk_of("Send button"), "send");
        assert_eq!(risk_of("Delete permanently"), "permanent-delete");
        assert_eq!(risk_of("Buy now"), "purchase");
        assert_eq!(risk_of("Save draft"), "normal");
        assert_eq!(risk_of("Attach file"), "file");
        assert_eq!(risk_of("Save as"), "file");
        assert_eq!(risk_of("Sender name field"), "normal");
    }

    #[test]
    fn validation_gates() {
        assert!(validate("Mail", "click", "Save", Some(1.0), Some(2.0), None, None, None, &[], None, false).is_err());
        assert!(validate("Mail", "click", "Save", Some(1.0), Some(2.0), None, None, None, &[], None, true).is_ok());
        assert!(validate("Mail", "click", "Save", Some(-5.0), Some(2.0), None, None, None, &[], None, true).is_err());
        assert!(validate("Mail", "key", "Undo", None, None, None, None, None, &["ctrl".into(), "z".into()], None, true).is_ok());
        assert!(validate("Mail", "key", "Nope", None, None, None, None, None, &["hyper".into()], None, true).is_err());
        assert!(validate("Mail", "type", "Body", None, None, None, None, Some("hi"), &[], None, true).is_ok());
        assert!(validate("Mail", "navigate", "Focus", None, None, None, None, None, &[], None, true).is_err());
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
