//! Functioning browser-privacy: local detection, deep links, apply-with-
//! approval. Reads Brave Preferences/Local State or LibreWolf prefs.js on
//! this machine only (granted path or standard location), reports each
//! checklist item hardened / needs-change / unknown with the exact pref
//! evidence. Nothing is sent anywhere. Applying one item is one explicit
//! tap in the UI: timestamped backup first, undo receipt returned, and
//! Brave applies refuse while Brave is running (it would overwrite the
//! file on exit). LibreWolf applies write user.js overrides, which take
//! effect on next start; the session-restore guard is the user's first
//! step before any restart.

use serde::Serialize;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::process::Command;

#[derive(Serialize, Clone)]
pub struct Detected {
    pub id: String,
    /// "hardened" | "needs-change" | "unknown"
    pub status: String,
    pub evidence: String,
    pub applyable: bool,
}

#[derive(Serialize)]
pub struct Scan {
    pub browser: String,
    pub profile: String,
    pub items: Vec<Detected>,
    pub note: String,
}

#[derive(Serialize)]
pub struct Applied {
    pub id: String,
    pub backup: String,
    pub receipt: String,
}

/// One checklist item's pref mapping. Brave: JSON path in Preferences
/// (or Local State when `local_state`). LibreWolf: user_pref name.
/// `hardened` is the value that counts as done; `apply` is what a tap
/// writes (None = detect-only, flip it in the browser via deep link).
struct Rule {
    id: &'static str,
    key: &'static str,
    local_state: bool,
    hardened: Value,
    apply: Option<Value>,
}

fn v(x: Value) -> Value { x }
fn brave_rules() -> Vec<Rule> {
    vec![
        Rule { id: "brave-p3a", key: "brave.p3a.enabled", local_state: true, hardened: v(json!(false)), apply: Some(json!(false)) },
        Rule { id: "brave-daily-ping", key: "brave.stats.reporting_enabled", local_state: true, hardened: v(json!(false)), apply: Some(json!(false)) },
        Rule { id: "brave-diagnostics", key: "user_experience_metrics.reporting_enabled", local_state: false, hardened: v(json!(false)), apply: Some(json!(false)) },
        Rule { id: "brave-search-suggestions", key: "search.suggest_enabled", local_state: false, hardened: v(json!(false)), apply: Some(json!(false)) },
        Rule { id: "brave-session-restore", key: "session.restore_on_startup", local_state: false, hardened: v(json!(1)), apply: Some(json!(1)) },
        Rule { id: "brave-background-apps", key: "background_mode.enabled", local_state: true, hardened: v(json!(false)), apply: Some(json!(false)) },
        Rule { id: "brave-webrtc", key: "webrtc.ip_handling_policy", local_state: false, hardened: v(json!("disable_non_proxied_udp")), apply: Some(json!("disable_non_proxied_udp")) },
        Rule { id: "brave-secure-dns", key: "dns_over_https.mode", local_state: false, hardened: v(json!("secure")), apply: None },
        Rule { id: "brave-safe-browsing", key: "safebrowsing.enabled", local_state: false, hardened: v(json!(true)), apply: None },
        Rule { id: "brave-translate", key: "translate.enabled", local_state: false, hardened: v(json!(false)), apply: Some(json!(false)) },
        Rule { id: "brave-passwords-autofill", key: "credentials_enable_service", local_state: false, hardened: v(json!(false)), apply: Some(json!(false)) },
        Rule { id: "brave-preload-prediction", key: "net.network_prediction_options", local_state: false, hardened: v(json!(2)), apply: Some(json!(2)) },
        Rule { id: "brave-location", key: "profile.default_content_setting_values.geolocation", local_state: false, hardened: v(json!(2)), apply: None },
    ]
}
fn librewolf_rules() -> Vec<Rule> {
    let r = |id, key, hardened, apply| Rule { id, key, local_state: false, hardened, apply };
    vec![
        r("librewolf-telemetry", "toolkit.telemetry.enabled", json!(false), Some(json!(false))),
        r("librewolf-sponsored", "browser.newtabpage.activity-stream.showSponsored", json!(false), Some(json!(false))),
        r("librewolf-tracking", "privacy.trackingprotection.enabled", json!(true), Some(json!(true))),
        r("librewolf-total-cookie-protection", "network.cookie.cookieBehavior", json!(5), None),
        r("librewolf-rfp", "privacy.resistFingerprinting", json!(true), Some(json!(true))),
        r("librewolf-letterboxing", "privacy.resistFingerprinting.letterboxing", json!(true), Some(json!(true))),
        r("librewolf-https-only", "dom.security.https_only_mode", json!(true), Some(json!(true))),
        r("librewolf-doh", "network.trr.mode", json!(3), None),
        r("librewolf-drm", "media.eme.enabled", json!(false), Some(json!(false))),
        r("librewolf-sync-search", "identity.fxaccounts.enabled", json!(false), None),
        r("librewolf-safe-browsing", "browser.safebrowsing.malware.enabled", json!(false), None),
        r("librewolf-session-restore", "browser.startup.page", json!(3), Some(json!(3))),
        r("librewolf-history-autofill-cache", "browser.formfill.enable", json!(false), Some(json!(false))),
    ]
}

fn home() -> Option<PathBuf> {
    std::env::var_os("HOME").map(PathBuf::from)
        .or_else(|| std::env::var_os("USERPROFILE").map(PathBuf::from))
}

/// Standard profile locations; the user may grant an explicit path instead.
fn candidates(browser: &str) -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        let l = PathBuf::from(local);
        if browser == "brave" { out.push(l.join("BraveSoftware/Brave-Browser/User Data")); }
    }
    if let Some(app) = std::env::var_os("APPDATA") {
        if browser == "librewolf" { out.push(PathBuf::from(app).join("librewolf")); }
    }
    if let Some(h) = home() {
        if browser == "brave" {
            out.push(h.join(".config/BraveSoftware/Brave-Browser"));
            out.push(h.join("Library/Application Support/BraveSoftware/Brave-Browser"));
            out.push(h.join("snap/brave/common/BraveSoftware/Brave-Browser"));
        } else {
            out.push(h.join(".librewolf"));
            out.push(h.join(".mozilla/librewolf"));
            out.push(h.join("Library/Application Support/librewolf"));
        }
    }
    out
}

/// Resolve to the folder holding Preferences (Brave) or prefs.js (LibreWolf).
fn resolve_profile(browser: &str, granted: Option<&str>) -> Result<PathBuf, String> {
    let roots: Vec<PathBuf> = match granted.filter(|s| !s.trim().is_empty()) {
        Some(p) => vec![PathBuf::from(p.trim())],
        None => candidates(browser),
    };
    for root in &roots {
        if browser == "brave" {
            if root.join("Preferences").is_file() { return Ok(root.clone()); }
            if root.join("Default/Preferences").is_file() { return Ok(root.join("Default")); }
        } else {
            if root.join("prefs.js").is_file() { return Ok(root.clone()); }
            // profiles.ini / *.default* subfolders
            if let Ok(entries) = std::fs::read_dir(root) {
                for e in entries.flatten() {
                    let p = e.path();
                    if p.is_dir() && p.join("prefs.js").is_file() { return Ok(p); }
                }
            }
        }
    }
    Err(format!(
        "No {} profile found at the standard location. Paste your profile folder path above (the folder containing {}) and scan again. Nothing was read.",
        if browser == "brave" { "Brave" } else { "LibreWolf" },
        if browser == "brave" { "Preferences" } else { "prefs.js" },
    ))
}

fn json_get<'a>(doc: &'a Value, dotted: &str) -> Option<&'a Value> {
    let mut cur = doc;
    for part in dotted.split('.') { cur = cur.get(part)?; }
    Some(cur)
}
fn json_set(doc: &mut Value, dotted: &str, value: Value) {
    let parts: Vec<&str> = dotted.split('.').collect();
    let mut cur = doc;
    for part in &parts[..parts.len() - 1] {
        if !cur.get(*part).map(|x| x.is_object()).unwrap_or(false) {
            cur[*part] = json!({});
        }
        cur = &mut cur[*part];
    }
    cur[parts[parts.len() - 1]] = value;
}

fn read_json(path: &Path) -> Value {
    std::fs::read_to_string(path).ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_else(|| json!({}))
}

/// Parse user_pref("name", value); lines. Later lines win (user.js over prefs.js).
fn parse_prefs(text: &str, into: &mut std::collections::HashMap<String, Value>) {
    for line in text.lines() {
        let line = line.trim();
        let Some(rest) = line.strip_prefix("user_pref(\"") else { continue };
        let Some(end) = rest.find('"') else { continue };
        let name = &rest[..end];
        let tail = rest[end + 1..].trim_start_matches([',', ' ']);
        let Some(close) = tail.find(");") else { continue };
        let val = &tail[..close];
        let parsed: Value = serde_json::from_str(val.trim()).unwrap_or(Value::Null);
        if !parsed.is_null() { into.insert(name.to_string(), parsed); }
    }
}

fn scan_at(browser: &str, profile: &Path) -> Scan {
    let rules = if browser == "brave" { brave_rules() } else { librewolf_rules() };
    let mut items = Vec::new();
    if browser == "brave" {
        let prefs = read_json(&profile.join("Preferences"));
        let local = read_json(&profile.parent().unwrap_or(profile).join("Local State"));
        for rule in &rules {
            let doc = if rule.local_state { &local } else { &prefs };
            match json_get(doc, rule.key) {
                Some(found) => items.push(Detected {
                    id: rule.id.into(),
                    status: if *found == rule.hardened { "hardened" } else { "needs-change" }.into(),
                    evidence: format!("{} = {} (hardened: {})", rule.key, found, rule.hardened),
                    applyable: rule.apply.is_some() && *found != rule.hardened,
                }),
                None => items.push(Detected {
                    id: rule.id.into(), status: "unknown".into(),
                    evidence: format!("{} not set in profile — browser default applies; open settings to see it", rule.key),
                    applyable: rule.apply.is_some(),
                }),
            }
        }
    } else {
        let mut map = std::collections::HashMap::new();
        if let Ok(s) = std::fs::read_to_string(profile.join("prefs.js")) { parse_prefs(&s, &mut map); }
        if let Ok(s) = std::fs::read_to_string(profile.join("user.js")) { parse_prefs(&s, &mut map); }
        for rule in &rules {
            match map.get(rule.key) {
                Some(found) => items.push(Detected {
                    id: rule.id.into(),
                    status: if *found == rule.hardened { "hardened" } else { "needs-change" }.into(),
                    evidence: format!("{} = {} (hardened: {})", rule.key, found, rule.hardened),
                    applyable: rule.apply.is_some() && *found != rule.hardened,
                }),
                None => items.push(Detected {
                    id: rule.id.into(), status: "unknown".into(),
                    evidence: format!("{} not set in prefs.js — LibreWolf built-in default applies", rule.key),
                    applyable: rule.apply.is_some(),
                }),
            }
        }
    }
    Scan {
        browser: browser.into(),
        profile: profile.display().to_string(),
        items,
        note: "Read locally from your profile on this machine. Nothing sent anywhere. Items with no pref mapping stay manual via Open settings.".into(),
    }
}

#[tauri::command]
pub fn browser_privacy_scan(browser: String, profile_path: Option<String>) -> Result<Scan, String> {
    if browser != "brave" && browser != "librewolf" { return Err("unknown browser".into()); }
    let profile = resolve_profile(&browser, profile_path.as_deref())?;
    Ok(scan_at(&browser, &profile))
}

fn backup(path: &Path) -> Result<PathBuf, String> {
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let name = format!("{}.anf-backup-{stamp}", path.file_name().unwrap_or_default().to_string_lossy());
    let dest = path.with_file_name(name);
    if path.is_file() {
        std::fs::copy(path, &dest).map_err(|e| format!("backup failed, nothing changed: {e}"))?;
    } else {
        std::fs::write(&dest, "").map_err(|e| format!("backup marker failed, nothing changed: {e}"))?;
    }
    Ok(dest)
}

#[tauri::command]
pub fn browser_privacy_apply(browser: String, id: String, profile_path: Option<String>) -> Result<Applied, String> {
    let profile = resolve_profile(&browser, profile_path.as_deref())?;
    let rules = if browser == "brave" { brave_rules() } else { librewolf_rules() };
    let rule = rules.iter().find(|r| r.id == id).ok_or("This item has no safe pref mapping — flip it in the browser via Open settings.")?;
    let value = rule.apply.clone().ok_or("Detect-only item — flip it in the browser via Open settings.")?;
    if browser == "brave" {
        // Brave rewrites Preferences on exit; editing under a running
        // Brave would be silently lost. Refuse plainly instead.
        let user_data = profile.parent().unwrap_or(&profile);
        if user_data.join("SingletonLock").exists() || profile.join("SingletonLock").exists() {
            return Err("Brave is running. Verify session restore, close Brave fully, then tap Apply — editing under a running Brave would be overwritten on exit.".into());
        }
        let file = if rule.local_state { user_data.join("Local State") } else { profile.join("Preferences") };
        let bak = backup(&file)?;
        let mut doc = read_json(&file);
        let before = json_get(&doc, rule.key).cloned().unwrap_or(Value::Null);
        json_set(&mut doc, rule.key, value.clone());
        std::fs::write(&file, serde_json::to_string(&doc).map_err(|e| e.to_string())?)
            .map_err(|e| format!("write failed (backup kept at {}): {e}", bak.display()))?;
        Ok(Applied {
            id, backup: bak.display().to_string(),
            receipt: format!("{}: {} → {} in {}. Backup: {}. Re-scan to verify; Undo restores the backup.", rule.key, before, value, file.display(), bak.display()),
        })
    } else {
        let file = profile.join("user.js");
        let bak = backup(&file)?;
        let mut text = std::fs::read_to_string(&file).unwrap_or_default();
        let line = format!("user_pref(\"{}\", {}); // AnF browser-privacy apply\n", rule.key, value);
        // Replace any earlier AnF line for this key, keep the user's own lines.
        text = text.lines()
            .filter(|l| !(l.contains(&format!("user_pref(\"{}\"", rule.key)) && l.contains("AnF browser-privacy")))
            .map(|l| format!("{l}\n")).collect();
        text.push_str(&line);
        std::fs::write(&file, text).map_err(|e| format!("write failed (backup kept at {}): {e}", bak.display()))?;
        Ok(Applied {
            id, backup: bak.display().to_string(),
            receipt: format!("{} → {} written to user.js. Takes effect next LibreWolf start — verify session restore before restarting. Backup: {}. Undo restores it.", rule.key, value, bak.display()),
        })
    }
}

#[tauri::command]
pub fn browser_privacy_undo(backup_path: String) -> Result<String, String> {
    let bak = PathBuf::from(&backup_path);
    let name = bak.file_name().unwrap_or_default().to_string_lossy().to_string();
    let original = name.split(".anf-backup-").next().unwrap_or("").to_string();
    if original.is_empty() || !bak.is_file() { return Err("backup file not found; nothing changed".into()); }
    let dest = bak.with_file_name(&original);
    let content = std::fs::read(&bak).map_err(|e| e.to_string())?;
    if content.is_empty() {
        let _ = std::fs::remove_file(&dest);
        return Ok(format!("Removed {} (it did not exist before Apply).", dest.display()));
    }
    std::fs::write(&dest, content).map_err(|e| e.to_string())?;
    Ok(format!("Restored {} from backup.", dest.display()))
}

/// Open the browser at an exact settings page. Allowlisted URLs only,
/// launched as a separate argument (no shell).
#[tauri::command]
pub fn browser_privacy_open(browser: String, url: String) -> Result<String, String> {
    let ok = (browser == "brave" && url.starts_with("brave://settings"))
        || (browser == "librewolf" && (url.starts_with("about:preferences") || url == "about:config"));
    if !ok { return Err("only browser settings pages can be opened from here".into()); }
    let names: &[&str] = if browser == "brave" {
        &["brave", "brave-browser", "brave.exe"]
    } else { &["librewolf", "librewolf.exe"] };
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        candidates.push(PathBuf::from(&local).join("BraveSoftware/Brave-Browser/Application/brave.exe"));
    }
    if let Some(pf) = std::env::var_os("ProgramFiles") {
        candidates.push(PathBuf::from(&pf).join("BraveSoftware/Brave-Browser/Application/brave.exe"));
        candidates.push(PathBuf::from(&pf).join("LibreWolf/librewolf.exe"));
    }
    for name in names {
        if let Some(p) = crate::platform::find_on_path(name) { candidates.push(p); }
    }
    for exe in candidates {
        if exe.is_file() && Command::new(&exe).arg(&url).spawn().is_ok() {
            return Ok(format!("Opened {url} in {}.", if browser == "brave" { "Brave" } else { "LibreWolf" }));
        }
    }
    Err(format!("Could not find the {} program to open {url}. Open the browser yourself and paste that address — it is the exact settings page.", if browser == "brave" { "Brave" } else { "LibreWolf" }))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn fixture_brave() -> PathBuf {
        let dir = std::env::temp_dir().join(format!("anf-bp-test-{}", std::process::id()));
        let profile = dir.join("Default");
        std::fs::create_dir_all(&profile).unwrap();
        std::fs::write(profile.join("Preferences"), r#"{"search":{"suggest_enabled":true},"session":{"restore_on_startup":5},"safebrowsing":{"enabled":true}}"#).unwrap();
        std::fs::write(dir.join("Local State"), r#"{"brave":{"p3a":{"enabled":false},"stats":{"reporting_enabled":true}}}"#).unwrap();
        profile
    }
    #[test]
    fn brave_scan_detects_hardened_needs_change_unknown() {
        let profile = fixture_brave();
        let scan = scan_at("brave", &profile);
        let get = |id: &str| scan.items.iter().find(|i| i.id == id).unwrap();
        assert_eq!(get("brave-p3a").status, "hardened");
        assert_eq!(get("brave-daily-ping").status, "needs-change");
        assert_eq!(get("brave-daily-ping").applyable, true);
        assert_eq!(get("brave-session-restore").status, "needs-change");
        assert_eq!(get("brave-webrtc").status, "unknown");
        assert!(get("brave-p3a").evidence.contains("brave.p3a.enabled = false"));
    }
    #[test]
    fn librewolf_scan_parses_prefs_and_user_js_wins() {
        let dir = std::env::temp_dir().join(format!("anf-bp-lw-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("prefs.js"), "user_pref(\"toolkit.telemetry.enabled\", true);\nuser_pref(\"privacy.resistFingerprinting\", true);\n").unwrap();
        std::fs::write(dir.join("user.js"), "user_pref(\"toolkit.telemetry.enabled\", false); // AnF browser-privacy apply\n").unwrap();
        let scan = scan_at("librewolf", &dir);
        let get = |id: &str| scan.items.iter().find(|i| i.id == id).unwrap();
        assert_eq!(get("librewolf-telemetry").status, "hardened");
        assert_eq!(get("librewolf-rfp").status, "hardened");
        assert_eq!(get("librewolf-drm").status, "unknown");
    }
    #[test]
    fn json_set_creates_nested_and_preserves_siblings() {
        let mut doc = json!({"brave": {"stats": {"x": 1}}});
        json_set(&mut doc, "brave.p3a.enabled", json!(false));
        assert_eq!(json_get(&doc, "brave.p3a.enabled"), Some(&json!(false)));
        assert_eq!(json_get(&doc, "brave.stats.x"), Some(&json!(1)));
    }
}
