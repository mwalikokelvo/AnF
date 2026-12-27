// debloat — narrow native side of Debloat Desk (scan / review / apply).
//
// Deliberately NOT a general registry or shell command: shell_exec stays
// unregistered in lib.rs because any script in an AnF window could call
// it. These commands only touch an exact allowlist of Windows settings
// keys (the keys the Debloat Desk catalogue uses), only DWORD / short
// string values, and every write is read back before success is
// reported. App removal refuses protected / framework / resource /
// non-removable packages here as well as in the web layer, and the
// package name reaches PowerShell through an environment variable,
// never through string interpolation into a script.
//
// On non-Windows every command returns an honest "unsupported" result
// instead of pretending; the panel then offers its labelled fixture.

use serde::{Deserialize, Serialize};
#[cfg(windows)]
use std::process::Command as StdCommand;

/// Exact keys Debloat Desk may read or write. Adding a catalogue entry
/// on a new key means adding the key here too — the test suite checks
/// the catalogue against this list.
const ALLOWED_KEYS: &[&str] = &[
    r"HKCU\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager",
    r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced",
    r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced\TaskbarDeveloperSettings",
    r"HKCU\Software\Classes\CLSID\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\InprocServer32",
    r"HKCU\Software\Microsoft\Windows NT\CurrentVersion\Winlogon",
    r"HKCU\Software\Microsoft\Windows\CurrentVersion\AdvertisingInfo",
    r"HKCU\Software\Microsoft\Windows\CurrentVersion\DeviceAccess\Global\{BFA794E4-F964-4FDB-90F6-51056BFE4B44}",
    r"HKCU\Software\Microsoft\Windows\CurrentVersion\GameDVR",
    r"HKCU\Software\Microsoft\Windows\CurrentVersion\Search",
    r"HKCU\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize",
    r"HKCU\Software\Policies\Microsoft\Windows\CloudContent",
    r"HKCU\Software\Policies\Microsoft\Windows\Explorer",
    r"HKCU\Software\Policies\Microsoft\Windows\WindowsAI",
    r"HKCU\Software\Policies\Microsoft\Windows\WindowsCopilot",
    r"HKCU\System\GameConfigStore",
    r"HKLM\SOFTWARE\Policies\Microsoft\Edge",
    r"HKLM\SOFTWARE\Policies\Microsoft\Windows\CloudContent",
    r"HKLM\SOFTWARE\Policies\Microsoft\Windows\DataCollection",
    r"HKLM\SOFTWARE\Policies\Microsoft\Windows\DeliveryOptimization",
    r"HKLM\SOFTWARE\Policies\Microsoft\Windows\System",
    r"HKLM\SOFTWARE\Policies\Microsoft\Windows\WindowsAI",
    r"HKLM\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate\AU",
    r"HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System",
    r"HKLM\SYSTEM\CurrentControlSet\Control\Power\PowerThrottling",
];

const PROTECTED_PACKAGE_PREFIXES: &[&str] = &[
    "Microsoft.WindowsStore", "Microsoft.StorePurchaseApp",
    "Microsoft.DesktopAppInstaller", "Microsoft.Windows.ShellExperienceHost",
    "Microsoft.Windows.StartMenuExperienceHost", "Microsoft.Windows.Search",
    "Microsoft.Windows.SecHealthUI", "Microsoft.SecHealthUI",
    "Microsoft.Windows.CloudExperienceHost", "Microsoft.AAD.BrokerPlugin",
    "Microsoft.AccountsControl", "Microsoft.Windows.CredDialogHost",
    "Microsoft.Windows.OOBENetworkCaptivePortal", "Microsoft.VCLibs",
    "Microsoft.NET.", "Microsoft.UI.Xaml", "Microsoft.WindowsAppRuntime",
];

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DebloatValueRef {
    pub id: String,
    pub path: String,
    pub value_name: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DebloatReadResult {
    pub id: String,
    /// null = value absent or unreadable; `error` tells them apart.
    pub value: Option<serde_json::Value>,
    pub error: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DebloatWriteRequest {
    pub id: String,
    pub path: String,
    pub value_name: String,
    /// null = delete the value (restore-to-absent).
    pub write: Option<serde_json::Value>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DebloatWriteResult {
    pub id: String,
    pub ok: bool,
    pub readback: Option<serde_json::Value>,
    pub error: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DebloatApp {
    pub name: String,
    pub package_family: String,
    pub non_removable: bool,
    pub is_framework: bool,
    pub is_resource_package: bool,
}

fn validate_key(path: &str) -> Result<(), String> {
    if ALLOWED_KEYS.iter().any(|k| k.eq_ignore_ascii_case(path)) {
        Ok(())
    } else {
        Err(format!(
            "Key not on the Debloat Desk allowlist, refused: {path}. \
             Export a .reg file from the panel to apply it by hand."
        ))
    }
}

fn validate_value_name(name: &str) -> Result<(), String> {
    let ok = name == "(Default)"
        || (!name.is_empty()
            && name.len() <= 128
            && name.chars().all(|c| c.is_ascii_alphanumeric() || "-_ ".contains(c)));
    if ok { Ok(()) } else { Err(format!("Value name refused: {name}")) }
}

fn validate_write(write: &Option<serde_json::Value>) -> Result<(), String> {
    match write {
        None => Ok(()),
        Some(serde_json::Value::Number(n)) if n.as_u64().is_some_and(|v| v <= u32::MAX as u64) => Ok(()),
        Some(serde_json::Value::String(s))
            if s.len() <= 64 && s.chars().all(|c| !c.is_control() && c != '"') => Ok(()),
        _ => Err("Only DWORD numbers, short strings, or delete are allowed.".into()),
    }
}

/// Parse `reg query <key> /v <name>` output. Returns the value, or None
/// when the value is absent. Pure, so it is unit-tested off Windows.
#[cfg(any(windows, test))]
pub fn parse_reg_query(stdout: &str, value_name: &str) -> Option<serde_json::Value> {
    for line in stdout.lines() {
        let line = line.trim();
        // "    Start_IrisRecommendations    REG_DWORD    0x0"
        // "    (Default)    REG_SZ    (value not set)" / "    Value    REG_SZ    Deny"
        // Split on runs of whitespace but keep a string value with spaces.
        let fields: Vec<&str> = line.split_whitespace().collect();
        if fields.len() < 3 { continue; }
        let (name, kind) = (fields[0], fields[1]);
        let wanted = if value_name == "(Default)" { "(Default)" } else { value_name };
        if !name.eq_ignore_ascii_case(wanted) { continue; }
        let rest = line.split(kind).nth(1).unwrap_or("").trim();
        return match kind {
            "REG_DWORD" => u32::from_str_radix(rest.trim_start_matches("0x"), 16)
                .ok().map(|v| serde_json::json!(v)),
            "REG_SZ" | "REG_EXPAND_SZ" => {
                if rest == "(value not set)" { None }
                else { Some(serde_json::json!(rest)) }
            }
            _ => None,
        };
    }
    None
}

#[cfg(windows)]
fn reg_query(path: &str, value_name: &str) -> Result<Option<serde_json::Value>, String> {
    let mut cmd = StdCommand::new("reg");
    cmd.args(["query", path]);
    if value_name == "(Default)" { cmd.arg("/ve"); }
    else { cmd.args(["/v", value_name]); }
    let out = cmd.output().map_err(|e| format!("reg query failed to start: {e}"))?;
    if !out.status.success() {
        // Missing key/value is a normal scan result, not an error.
        return Ok(None);
    }
    Ok(parse_reg_query(&String::from_utf8_lossy(&out.stdout), value_name))
}

#[cfg(not(windows))]
fn reg_query(_path: &str, _value_name: &str) -> Result<Option<serde_json::Value>, String> {
    Err("unsupported: Debloat Desk native scan needs Windows".into())
}

#[tauri::command]
pub fn debloat_read(refs: Vec<DebloatValueRef>) -> Vec<DebloatReadResult> {
    refs.into_iter().map(|r| {
        let checked = validate_key(&r.path).and_then(|_| validate_value_name(&r.value_name));
        match checked.and_then(|_| reg_query(&r.path, &r.value_name)) {
            Ok(value) => DebloatReadResult { id: r.id, value, error: None },
            Err(error) => DebloatReadResult { id: r.id, value: None, error: Some(error) },
        }
    }).collect()
}

#[cfg(windows)]
fn reg_write(req: &DebloatWriteRequest) -> Result<(), String> {
    let mut cmd = StdCommand::new("reg");
    match &req.write {
        None => {
            cmd.args(["delete", &req.path]);
            if req.value_name == "(Default)" { cmd.arg("/ve"); }
            else { cmd.args(["/v", &req.value_name]); }
            cmd.arg("/f");
        }
        Some(serde_json::Value::Number(n)) => {
            cmd.args(["add", &req.path]);
            if req.value_name == "(Default)" { cmd.arg("/ve"); }
            else { cmd.args(["/v", &req.value_name]); }
            cmd.args(["/t", "REG_DWORD", "/d", &n.to_string(), "/f"]);
        }
        Some(serde_json::Value::String(s)) => {
            cmd.args(["add", &req.path]);
            if req.value_name == "(Default)" { cmd.arg("/ve"); }
            else { cmd.args(["/v", &req.value_name]); }
            cmd.args(["/t", "REG_SZ", "/d", s, "/f"]);
        }
        _ => return Err("Unsupported value.".into()),
    }
    let out = cmd.output().map_err(|e| format!("reg write failed to start: {e}"))?;
    if out.status.success() || req.write.is_none() {
        // Deleting an already-absent value is success; readback decides.
        Ok(())
    } else {
        let stderr = String::from_utf8_lossy(&out.stderr);
        let hint = if req.path.starts_with("HKLM") {
            " Machine-wide key: run AnF as administrator and retry."
        } else { "" };
        Err(format!("Windows refused the change. {}{hint}", stderr.trim()))
    }
}

#[cfg(not(windows))]
fn reg_write(_req: &DebloatWriteRequest) -> Result<(), String> {
    Err("unsupported: Debloat Desk native apply needs Windows".into())
}

/// Write, then read back. `ok` is true only when readback matches the
/// requested value (or absence) — never merely because reg.exe exited 0.
#[tauri::command]
pub fn debloat_write(requests: Vec<DebloatWriteRequest>) -> Vec<DebloatWriteResult> {
    requests.into_iter().map(|req| {
        let checked = validate_key(&req.path)
            .and_then(|_| validate_value_name(&req.value_name))
            .and_then(|_| validate_write(&req.write));
        if let Err(error) = checked {
            return DebloatWriteResult { id: req.id, ok: false, readback: None, error: Some(error) };
        }
        match reg_write(&req).and_then(|_| reg_query(&req.path, &req.value_name)) {
            Ok(readback) => {
                let ok = readback == req.write;
                DebloatWriteResult {
                    id: req.id, ok, readback,
                    error: if ok { None } else { Some("Readback did not match the requested value.".into()) },
                }
            }
            Err(error) => DebloatWriteResult { id: req.id, ok: false, readback: None, error: Some(error) },
        }
    }).collect()
}

#[cfg(windows)]
fn powershell(script: &str, env: &[(&str, &str)]) -> Result<String, String> {
    let mut cmd = StdCommand::new("powershell");
    cmd.args(["-NoProfile", "-NonInteractive", "-Command", script]);
    for (k, v) in env { cmd.env(k, v); }
    let out = cmd.output().map_err(|e| format!("PowerShell failed to start: {e}"))?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).into_owned())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

#[tauri::command]
pub fn debloat_apps() -> Result<Vec<DebloatApp>, String> {
    #[cfg(windows)]
    return {
        let script = "Get-AppxPackage | Select-Object Name,PackageFamilyName,\
            NonRemovable,IsFramework,IsResourcePackage | ConvertTo-Json -Compress";
        let text = powershell(script, &[])?;
        let raw: serde_json::Value = serde_json::from_str(text.trim())
            .map_err(|e| format!("Could not read the installed-app list: {e}"))?;
        let items = match raw { serde_json::Value::Array(a) => a, other => vec![other] };
        Ok(items.iter().filter_map(|item| {
            Some(DebloatApp {
                name: item.get("Name")?.as_str()?.to_string(),
                package_family: item.get("PackageFamilyName")?.as_str()?.to_string(),
                non_removable: item.get("NonRemovable").and_then(|v| v.as_bool()).unwrap_or(false),
                is_framework: item.get("IsFramework").and_then(|v| v.as_bool()).unwrap_or(false),
                is_resource_package: item.get("IsResourcePackage").and_then(|v| v.as_bool()).unwrap_or(false),
            })
        }).collect())
    };
    #[cfg(not(windows))]
    Err("unsupported: installed-app scan needs Windows".into())
}

/// Remove one Store app for the current user. The caller must already
/// have asked the user again; there is no undo and the panel says so.
#[tauri::command]
pub fn debloat_remove_app(package_family: String) -> Result<String, String> {
    let valid = !package_family.is_empty()
        && package_family.len() <= 128
        && package_family.chars().all(|c| c.is_ascii_alphanumeric() || "._-".contains(c));
    if !valid { return Err(format!("Package name refused: {package_family}")); }
    if PROTECTED_PACKAGE_PREFIXES.iter().any(|p| package_family.starts_with(p)) {
        return Err("Protected: Windows or the Store needs this package.".into());
    }
    #[cfg(windows)]
    return {
        // Package name travels by environment variable, never interpolated.
        let script = "$p = Get-AppxPackage | Where-Object { $_.PackageFamilyName -eq $env:ANF_DEBLOAT_PKG }; \
            if (-not $p) { Write-Error 'Package not found for this user.'; exit 1 }; \
            if ($p.NonRemovable -or $p.IsFramework -or $p.IsResourcePackage) { \
              Write-Error 'Protected package refused.'; exit 2 }; \
            $p | Remove-AppxPackage -ErrorAction Stop; 'removed'";
        powershell(script, &[("ANF_DEBLOAT_PKG", &package_family)])
    };
    #[cfg(not(windows))]
    Err("unsupported: app removal needs Windows".into())
}

/// Offer, never force: restart Explorer only when the user taps it.
#[tauri::command]
pub fn debloat_restart_explorer() -> Result<String, String> {
    #[cfg(windows)]
    return {
        let _ = StdCommand::new("taskkill").args(["/f", "/im", "explorer.exe"]).output();
        StdCommand::new("explorer.exe").spawn()
            .map_err(|e| format!("Could not restart Explorer: {e}"))?;
        Ok("Explorer restarted.".into())
    };
    #[cfg(not(windows))]
    Err("unsupported: Explorer restart needs Windows".into())
}

/// Create a system restore point before a big run. Needs administrator;
/// failure is reported plainly and blocks nothing by itself — the user
/// decides whether to proceed without one.
#[tauri::command]
pub fn debloat_restore_point() -> Result<String, String> {
    #[cfg(windows)]
    return {
        let script = "Checkpoint-Computer -Description 'AnF Debloat Desk' \
            -RestorePointType 'MODIFY_SETTINGS' -ErrorAction Stop; 'Restore point created.'";
        powershell(script, &[])
    };
    #[cfg(not(windows))]
    Err("unsupported: restore points need Windows".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_dword_and_string_and_absent() {
        let out = "\r\nHKEY_CURRENT_USER\\Software\\X\r\n    Start_IrisRecommendations    REG_DWORD    0x0\r\n";
        assert_eq!(parse_reg_query(out, "Start_IrisRecommendations"), Some(serde_json::json!(0)));
        let out = "    Value    REG_SZ    Deny\r\n";
        assert_eq!(parse_reg_query(out, "Value"), Some(serde_json::json!("Deny")));
        let out = "    (Default)    REG_SZ    (value not set)\r\n";
        assert_eq!(parse_reg_query(out, "(Default)"), None);
        assert_eq!(parse_reg_query("", "Value"), None);
    }

    #[test]
    fn allowlist_refuses_run_key_and_persistence() {
        assert!(validate_key(r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run").is_err());
        assert!(validate_key(r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced").is_ok());
        assert!(validate_value_name("Evil; rm").is_err());
        assert!(validate_write(&Some(serde_json::json!("a\"b"))).is_err());
    }
}
