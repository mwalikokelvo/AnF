// debloat — narrow native side of Debloat Desk (scan / review / apply).
//
// Deliberately NOT a general registry or shell command: shell_exec stays
// unregistered in lib.rs because any script in an AnF window could call
// it. The web layer cannot ask for an arbitrary write under an
// allowlisted key: every read/write must match an exact catalogue
// tuple below (id + path + value name, compared case-insensitively)
// and a write must be exactly that entry's apply value or its restore
// value (or delete, only where restore means delete). Plugin entries
// are not in this table, so they can be reviewed and exported as a
// .reg file but never read or written natively.
//
// Renderer confirmation is not a native boundary, so every mutation
// (registry batch, app removal, Explorer restart, restore point) first
// shows a native Windows confirmation naming the exact targets; the
// grant is that one dialog answer, bound to that one validated batch,
// and is never stored or reusable. Declining changes nothing.
//
// Fail closed on the unknown: a registry query failure is "absent"
// only when reg.exe says the key/value was not found; access-denied
// and every other failure is an error, stops that write before it
// starts, and can never read back as success. Delete failure is
// accepted only for the same not-found case, and the checked readback
// must still confirm absence. App removal refuses protected (compared
// case-insensitively) / framework / resource / non-removable packages
// here as well as in the web layer, and the package name reaches
// PowerShell through an environment variable, never interpolation.
//
// On non-Windows every command returns an honest "unsupported" result
// instead of pretending; the panel then offers its labelled fixture.

use serde::{Deserialize, Serialize};
#[cfg(windows)]
use std::process::Command as StdCommand;

#[derive(Clone, Copy, PartialEq, Debug)]
enum RegWrite {
    Dword(u32),
    Text(&'static str),
}

/// What "restore" does for a catalogue entry.
#[derive(Clone, Copy, PartialEq, Debug)]
enum Restore {
    /// Delete the value (documented default is "value absent").
    Delete,
    Write(RegWrite),
}

/// Exact catalogue: (id, path, value name, apply value, restore).
/// Mirrors DEBLOAT_CATALOGUE in shared/domain/debloat-desk.ts; the
/// TypeScript test suite checks every entry against this table.
/// Adding a catalogue entry means adding its tuple here too.
const CATALOGUE: &[(&str, &str, &str, RegWrite, Restore)] = &[
    ("ads-start-recommendations", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced", "Start_IrisRecommendations", RegWrite::Dword(0), Restore::Delete),
    ("ads-start-account-notifications", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced", "Start_AccountNotifications", RegWrite::Dword(0), Restore::Delete),
    ("ads-tips-suggestions", r"HKCU\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager", "SubscribedContent-338387Enabled", RegWrite::Dword(0), Restore::Delete),
    ("ads-settings-suggestions", r"HKCU\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager", "SubscribedContent-338393Enabled", RegWrite::Dword(0), Restore::Delete),
    ("ads-settings-suggestions-2", r"HKCU\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager", "SubscribedContent-353694Enabled", RegWrite::Dword(0), Restore::Delete),
    ("ads-lock-screen-tips", r"HKCU\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager", "RotatingLockScreenOverlayEnabled", RegWrite::Dword(0), Restore::Delete),
    ("ads-explorer-sync-notifications", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced", "ShowSyncProviderNotifications", RegWrite::Dword(0), Restore::Delete),
    ("ads-tailored-experiences", r"HKCU\Software\Policies\Microsoft\Windows\CloudContent", "DisableTailoredExperiencesWithDiagnosticData", RegWrite::Dword(1), Restore::Delete),
    ("ads-consumer-features", r"HKLM\SOFTWARE\Policies\Microsoft\Windows\CloudContent", "DisableWindowsConsumerFeatures", RegWrite::Dword(1), Restore::Delete),
    ("ads-welcome-experience", r"HKCU\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager", "SubscribedContent-310093Enabled", RegWrite::Dword(0), Restore::Delete),
    ("ai-copilot-taskbar", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced", "ShowCopilotButton", RegWrite::Dword(0), Restore::Delete),
    ("ai-copilot-off", r"HKCU\Software\Policies\Microsoft\Windows\WindowsCopilot", "TurnOffWindowsCopilot", RegWrite::Dword(1), Restore::Delete),
    ("ai-recall-off", r"HKLM\SOFTWARE\Policies\Microsoft\Windows\WindowsAI", "DisableAIDataAnalysis", RegWrite::Dword(1), Restore::Delete),
    ("ai-click-to-do-off", r"HKCU\Software\Policies\Microsoft\Windows\WindowsAI", "DisableClickToDo", RegWrite::Dword(1), Restore::Delete),
    ("ai-edge-copilot-sidebar", r"HKLM\SOFTWARE\Policies\Microsoft\Edge", "HubsSidebarEnabled", RegWrite::Dword(0), Restore::Delete),
    ("edge-shopping-assistant", r"HKLM\SOFTWARE\Policies\Microsoft\Edge", "EdgeShoppingAssistantEnabled", RegWrite::Dword(0), Restore::Delete),
    ("edge-startup-boost", r"HKLM\SOFTWARE\Policies\Microsoft\Edge", "StartupBoostEnabled", RegWrite::Dword(0), Restore::Delete),
    ("edge-background-mode", r"HKLM\SOFTWARE\Policies\Microsoft\Edge", "BackgroundModeEnabled", RegWrite::Dword(0), Restore::Delete),
    ("edge-first-run", r"HKLM\SOFTWARE\Policies\Microsoft\Edge", "HideFirstRunExperience", RegWrite::Dword(1), Restore::Delete),
    ("edge-default-browser-prompt", r"HKLM\SOFTWARE\Policies\Microsoft\Edge", "DefaultBrowserSettingsCampaignEnabled", RegWrite::Dword(0), Restore::Delete),
    ("privacy-advertising-id", r"HKCU\Software\Microsoft\Windows\CurrentVersion\AdvertisingInfo", "Enabled", RegWrite::Dword(0), Restore::Delete),
    ("privacy-app-launch-tracking", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced", "Start_TrackProgs", RegWrite::Dword(0), Restore::Delete),
    ("privacy-activity-history", r"HKLM\SOFTWARE\Policies\Microsoft\Windows\System", "PublishUserActivities", RegWrite::Dword(0), Restore::Delete),
    ("privacy-diagnostic-basic", r"HKLM\SOFTWARE\Policies\Microsoft\Windows\DataCollection", "AllowTelemetry", RegWrite::Dword(1), Restore::Delete),
    ("privacy-location-deny", r"HKCU\Software\Microsoft\Windows\CurrentVersion\DeviceAccess\Global\{BFA794E4-F964-4FDB-90F6-51056BFE4B44}", "Value", RegWrite::Text("Deny"), Restore::Delete),
    ("privacy-bing-start-search", r"HKCU\Software\Policies\Microsoft\Windows\Explorer", "DisableSearchBoxSuggestions", RegWrite::Dword(1), Restore::Delete),
    ("explorer-file-extensions", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced", "HideFileExt", RegWrite::Dword(0), Restore::Write(RegWrite::Dword(1))),
    ("explorer-hidden-files", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced", "Hidden", RegWrite::Dword(1), Restore::Write(RegWrite::Dword(2))),
    ("explorer-classic-context-menu", r"HKCU\Software\Classes\CLSID\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\InprocServer32", "(Default)", RegWrite::Text(""), Restore::Delete),
    ("explorer-open-this-pc", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced", "LaunchTo", RegWrite::Dword(1), Restore::Write(RegWrite::Dword(2))),
    ("taskbar-widgets-off", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced", "TaskbarDa", RegWrite::Dword(0), Restore::Delete),
    ("taskbar-chat-off", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced", "TaskbarMn", RegWrite::Dword(0), Restore::Delete),
    ("taskbar-search-hide", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Search", "SearchboxTaskbarMode", RegWrite::Dword(0), Restore::Write(RegWrite::Dword(2))),
    ("taskbar-search-icon", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Search", "SearchboxTaskbarMode", RegWrite::Dword(1), Restore::Write(RegWrite::Dword(2))),
    ("taskbar-align-left", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced", "TaskbarAl", RegWrite::Dword(0), Restore::Write(RegWrite::Dword(1))),
    ("taskbar-end-task", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced\TaskbarDeveloperSettings", "TaskbarEndTask", RegWrite::Dword(1), Restore::Delete),
    ("appearance-dark-apps", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", RegWrite::Dword(0), Restore::Write(RegWrite::Dword(1))),
    ("appearance-light-apps", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", RegWrite::Dword(1), Restore::Write(RegWrite::Dword(1))),
    ("appearance-transparency-off", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "EnableTransparency", RegWrite::Dword(0), Restore::Write(RegWrite::Dword(1))),
    ("gaming-game-dvr-off", r"HKCU\System\GameConfigStore", "GameDVR_Enabled", RegWrite::Dword(0), Restore::Write(RegWrite::Dword(1))),
    ("gaming-app-capture-off", r"HKCU\Software\Microsoft\Windows\CurrentVersion\GameDVR", "AppCaptureEnabled", RegWrite::Dword(0), Restore::Write(RegWrite::Dword(1))),
    ("gaming-power-throttling-off", r"HKLM\SYSTEM\CurrentControlSet\Control\Power\PowerThrottling", "PowerThrottlingOff", RegWrite::Dword(1), Restore::Delete),
    ("system-verbose-logon", r"HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System", "VerboseStatus", RegWrite::Dword(1), Restore::Delete),
    ("system-bsod-details", r"HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System", "DisplayParameters", RegWrite::Dword(1), Restore::Delete),
    ("system-restart-apps-off", r"HKCU\Software\Microsoft\Windows NT\CurrentVersion\Winlogon", "RestartApps", RegWrite::Dword(0), Restore::Write(RegWrite::Dword(1))),
    ("updates-no-auto-reboot-logged-on", r"HKLM\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate\AU", "NoAutoRebootWithLoggedOnUsers", RegWrite::Dword(1), Restore::Delete),
    ("updates-delivery-optimization-local", r"HKLM\SOFTWARE\Policies\Microsoft\Windows\DeliveryOptimization", "DODownloadMode", RegWrite::Dword(0), Restore::Delete),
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

fn is_protected_package(package_family: &str) -> bool {
    let lower = package_family.to_ascii_lowercase();
    PROTECTED_PACKAGE_PREFIXES
        .iter()
        .any(|p| lower.starts_with(&p.to_ascii_lowercase()))
}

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

type CatalogueEntry = (&'static str, &'static str, &'static str, RegWrite, Restore);

/// The exact tuple for `id`, only when path and value name also match
/// the catalogue (case-insensitively, as Windows compares them).
fn catalogue_entry(id: &str, path: &str, value_name: &str) -> Result<CatalogueEntry, String> {
    let entry = CATALOGUE.iter().find(|e| e.0 == id).ok_or_else(|| {
        format!(
            "Not a Debloat Desk catalogue entry, refused: {id}. \
             Plugin entries can be reviewed and exported as a .reg file, not applied directly."
        )
    })?;
    if !entry.1.eq_ignore_ascii_case(path) || !entry.2.eq_ignore_ascii_case(value_name) {
        return Err(format!(
            "Path/value do not match catalogue entry {id}, refused: {path} \\ {value_name}"
        ));
    }
    Ok(*entry)
}

fn write_matches(write: &Option<serde_json::Value>, allowed: RegWrite) -> bool {
    match (write, allowed) {
        (Some(serde_json::Value::Number(n)), RegWrite::Dword(v)) => {
            n.as_u64() == Some(v as u64)
        }
        (Some(serde_json::Value::String(s)), RegWrite::Text(v)) => s == v,
        _ => false,
    }
}

/// A write is allowed only as the entry's exact apply value, its exact
/// restore value, or delete where restore means delete. Nothing else
/// under the key, however harmless it looks.
fn validate_write_request(req: &DebloatWriteRequest) -> Result<CatalogueEntry, String> {
    let entry = catalogue_entry(&req.id, &req.path, &req.value_name)?;
    let allowed = write_matches(&req.write, entry.3)
        || match entry.4 {
            Restore::Delete => req.write.is_none(),
            Restore::Write(w) => write_matches(&req.write, w),
        };
    if allowed {
        Ok(entry)
    } else {
        Err(format!(
            "Value is neither the apply nor the restore value for {}, refused.",
            req.id
        ))
    }
}

/// reg.exe failure classification. Only an explicit not-found means
/// "absent"; access-denied and everything else is unreadable/unknown
/// and must fail closed, never masquerade as absent or success.
#[cfg(any(windows, test))]
fn reg_failure_is_not_found(stderr: &str) -> bool {
    stderr
        .to_ascii_lowercase()
        .contains("unable to find the specified registry key or value")
}

/// Parse `reg query <key> /v <name>` output from a successful query.
/// Ok(None) only for a genuinely unset default value; a missing line,
/// an unsupported type, or an unparseable value is an error, not
/// "absent". Pure, so it is unit-tested off Windows.
#[cfg(any(windows, test))]
pub fn parse_reg_query_checked(
    stdout: &str,
    value_name: &str,
) -> Result<Option<serde_json::Value>, String> {
    for line in stdout.lines() {
        let line = line.trim();
        // "    Start_IrisRecommendations    REG_DWORD    0x0"
        // "    (Default)    REG_SZ    (value not set)" / "    Value    REG_SZ    Deny"
        let fields: Vec<&str> = line.split_whitespace().collect();
        if fields.len() < 3 { continue; }
        let (name, kind) = (fields[0], fields[1]);
        if !name.eq_ignore_ascii_case(value_name) { continue; }
        let rest = line.split(kind).nth(1).unwrap_or("").trim();
        return match kind {
            "REG_DWORD" => u32::from_str_radix(rest.trim_start_matches("0x"), 16)
                .map(|v| Some(serde_json::json!(v)))
                .map_err(|_| format!("Could not parse DWORD value for {value_name}: {rest}")),
            "REG_SZ" | "REG_EXPAND_SZ" => {
                if rest == "(value not set)" { Ok(None) }
                else { Ok(Some(serde_json::json!(rest))) }
            }
            other => Err(format!(
                "Value {value_name} has unsupported type {other}; refusing to guess."
            )),
        };
    }
    Err(format!(
        "Registry query succeeded but {value_name} was not in the output; treating as unreadable."
    ))
}

#[cfg(windows)]
fn reg_query(path: &str, value_name: &str) -> Result<Option<serde_json::Value>, String> {
    let mut cmd = StdCommand::new("reg");
    cmd.args(["query", path]);
    if value_name == "(Default)" { cmd.arg("/ve"); }
    else { cmd.args(["/v", value_name]); }
    let out = cmd.output().map_err(|e| format!("reg query failed to start: {e}"))?;
    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr);
        if reg_failure_is_not_found(&stderr) {
            return Ok(None); // genuinely absent
        }
        return Err(format!(
            "Could not read {path} \\ {value_name}: {}",
            stderr.trim()
        ));
    }
    parse_reg_query_checked(&String::from_utf8_lossy(&out.stdout), value_name)
}

#[cfg(not(windows))]
fn reg_query(_path: &str, _value_name: &str) -> Result<Option<serde_json::Value>, String> {
    Err("unsupported: Debloat Desk native scan needs Windows".into())
}

#[tauri::command]
pub fn debloat_read(refs: Vec<DebloatValueRef>) -> Vec<DebloatReadResult> {
    refs.into_iter().map(|r| {
        // Read the catalogue's own path/name, not the caller's spelling.
        match catalogue_entry(&r.id, &r.path, &r.value_name)
            .and_then(|e| reg_query(e.1, e.2))
        {
            Ok(value) => DebloatReadResult { id: r.id, value, error: None },
            Err(error) => DebloatReadResult { id: r.id, value: None, error: Some(error) },
        }
    }).collect()
}

#[cfg(windows)]
fn reg_write(entry: &CatalogueEntry, req: &DebloatWriteRequest) -> Result<(), String> {
    let (path, value_name) = (entry.1, entry.2);
    let mut cmd = StdCommand::new("reg");
    match &req.write {
        None => {
            cmd.args(["delete", path]);
            if value_name == "(Default)" { cmd.arg("/ve"); }
            else { cmd.args(["/v", value_name]); }
            cmd.arg("/f");
        }
        Some(serde_json::Value::Number(n)) => {
            cmd.args(["add", path]);
            if value_name == "(Default)" { cmd.arg("/ve"); }
            else { cmd.args(["/v", value_name]); }
            cmd.args(["/t", "REG_DWORD", "/d", &n.to_string(), "/f"]);
        }
        Some(serde_json::Value::String(s)) => {
            cmd.args(["add", path]);
            if value_name == "(Default)" { cmd.arg("/ve"); }
            else { cmd.args(["/v", value_name]); }
            cmd.args(["/t", "REG_SZ", "/d", s, "/f"]);
        }
        _ => return Err("Unsupported value.".into()),
    }
    let out = cmd.output().map_err(|e| format!("reg write failed to start: {e}"))?;
    if out.status.success() {
        return Ok(());
    }
    let stderr = String::from_utf8_lossy(&out.stderr);
    if req.write.is_none() && reg_failure_is_not_found(&stderr) {
        // Already absent. The checked readback must still confirm it;
        // if the key is unreadable that readback errors, not succeeds.
        return Ok(());
    }
    let hint = if path.starts_with("HKLM") {
        " Machine-wide key: run AnF as administrator and retry."
    } else { "" };
    Err(format!("Windows refused the change. {}{hint}", stderr.trim()))
}

#[cfg(not(windows))]
fn reg_write(_entry: &CatalogueEntry, _req: &DebloatWriteRequest) -> Result<(), String> {
    Err("unsupported: Debloat Desk native apply needs Windows".into())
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

/// One-use, target-bound native grant: a real Windows dialog naming
/// the exact action, defaulting to No. The text travels by environment
/// variable; the script is fixed. Only a Yes click in this dialog
/// authorizes this one call — nothing is stored for later reuse, and
/// no renderer script can answer it.
fn native_confirm(action: &str) -> Result<bool, String> {
    #[cfg(windows)]
    return {
        let script = "Add-Type -AssemblyName System.Windows.Forms; \
            $r = [System.Windows.Forms.MessageBox]::Show($env:ANF_DEBLOAT_CONFIRM, \
            'AnF Debloat Desk', 'YesNo', 'Warning', 'Button2'); \
            if ($r -eq 'Yes') { 'yes' } else { 'no' }";
        let answer = powershell(script, &[("ANF_DEBLOAT_CONFIRM", action)])?;
        Ok(answer.trim() == "yes")
    };
    #[cfg(not(windows))]
    {
        let _ = action;
        Err("unsupported: Debloat Desk native confirmation needs Windows".into())
    }
}

fn describe_write(req: &DebloatWriteRequest) -> String {
    match &req.write {
        None => format!("{}: delete {} \\ {}", req.id, req.path, req.value_name),
        Some(v) => format!("{}: set {} \\ {} = {}", req.id, req.path, req.value_name, v),
    }
}

/// Validate every request against the exact catalogue, ask once in a
/// native dialog naming the exact batch, then write each value and
/// read it back. `ok` is true only when the checked readback matches
/// the requested value (or confirmed absence). An unreadable current
/// value stops that write before it starts.
#[tauri::command]
pub fn debloat_write(requests: Vec<DebloatWriteRequest>) -> Vec<DebloatWriteResult> {
    let mut results: Vec<Option<DebloatWriteResult>> = Vec::with_capacity(requests.len());
    let mut valid: Vec<(usize, CatalogueEntry)> = Vec::new();
    for (i, req) in requests.iter().enumerate() {
        match validate_write_request(req) {
            Ok(entry) => {
                valid.push((i, entry));
                results.push(None);
            }
            Err(error) => results.push(Some(DebloatWriteResult {
                id: req.id.clone(), ok: false, readback: None, error: Some(error),
            })),
        }
    }
    if !valid.is_empty() {
        let listing = valid.iter()
            .map(|(i, _)| describe_write(&requests[*i]))
            .collect::<Vec<_>>().join("\n");
        let grant = native_confirm(&format!(
            "Apply exactly these Debloat Desk changes?\n\n{listing}\n\n\
             Nothing else will be changed. Choose No to cancel."
        ));
        match grant {
            Ok(true) => {
                for (i, entry) in &valid {
                    let req = &requests[*i];
                    let outcome = reg_query(entry.1, entry.2)
                        .map_err(|e| format!("Current value unreadable, not changed: {e}"))
                        .and_then(|_| reg_write(entry, req))
                        .and_then(|_| reg_query(entry.1, entry.2));
                    results[*i] = Some(match outcome {
                        Ok(readback) => {
                            let ok = readback == req.write;
                            DebloatWriteResult {
                                id: req.id.clone(), ok, readback,
                                error: if ok { None } else {
                                    Some("Readback did not match the requested value.".into())
                                },
                            }
                        }
                        Err(error) => DebloatWriteResult {
                            id: req.id.clone(), ok: false, readback: None, error: Some(error),
                        },
                    });
                }
            }
            Ok(false) => {
                for (i, _) in &valid {
                    results[*i] = Some(DebloatWriteResult {
                        id: requests[*i].id.clone(), ok: false, readback: None,
                        error: Some("Cancelled at the Windows confirmation. Nothing was changed.".into()),
                    });
                }
            }
            Err(error) => {
                for (i, _) in &valid {
                    results[*i] = Some(DebloatWriteResult {
                        id: requests[*i].id.clone(), ok: false, readback: None,
                        error: Some(format!("Native confirmation unavailable, nothing changed: {error}")),
                    });
                }
            }
        }
    }
    results.into_iter().map(|r| r.expect("every request resolved")).collect()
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

/// Remove one Store app for the current user, only after a native
/// confirmation naming the exact package. There is no undo and both
/// dialogs say so.
#[tauri::command]
pub fn debloat_remove_app(package_family: String) -> Result<String, String> {
    let valid = !package_family.is_empty()
        && package_family.len() <= 128
        && package_family.chars().all(|c| c.is_ascii_alphanumeric() || "._-".contains(c));
    if !valid { return Err(format!("Package name refused: {package_family}")); }
    if is_protected_package(&package_family) {
        return Err("Protected: Windows or the Store needs this package.".into());
    }
    if !native_confirm(&format!(
        "Remove this app for your account?\n\n{package_family}\n\n\
         There is no undo inside AnF. Choose No to cancel."
    ))? {
        return Err("Cancelled at the Windows confirmation. Nothing was removed.".into());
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

/// Offer, never force: restart Explorer only when the user taps it in
/// the panel and confirms again in the native dialog.
#[tauri::command]
pub fn debloat_restart_explorer() -> Result<String, String> {
    if !native_confirm(
        "Restart Windows Explorer now?\n\nOpen Explorer windows will close and reopen. \
         Choose No to cancel.",
    )? {
        return Err("Cancelled at the Windows confirmation. Explorer was not restarted.".into());
    }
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

/// Create a system restore point before a big run, after native
/// confirmation. Needs administrator; failure is reported plainly and
/// blocks nothing by itself — the user decides whether to proceed
/// without one.
#[tauri::command]
pub fn debloat_restore_point() -> Result<String, String> {
    if !native_confirm(
        "Create a system restore point now?\n\nThis needs administrator rights. \
         Choose No to cancel.",
    )? {
        return Err("Cancelled at the Windows confirmation. No restore point was created.".into());
    }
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

    fn req(id: &str, path: &str, name: &str, write: Option<serde_json::Value>) -> DebloatWriteRequest {
        DebloatWriteRequest {
            id: id.into(), path: path.into(), value_name: name.into(), write,
        }
    }

    #[test]
    fn parses_dword_and_string_and_absent() {
        let out = "\r\nHKEY_CURRENT_USER\\Software\\X\r\n    Start_IrisRecommendations    REG_DWORD    0x0\r\n";
        assert_eq!(parse_reg_query_checked(out, "Start_IrisRecommendations").unwrap(), Some(serde_json::json!(0)));
        let out = "    Value    REG_SZ    Deny\r\n";
        assert_eq!(parse_reg_query_checked(out, "Value").unwrap(), Some(serde_json::json!("Deny")));
        let out = "    (Default)    REG_SZ    (value not set)\r\n";
        assert_eq!(parse_reg_query_checked(out, "(Default)").unwrap(), None);
    }

    #[test]
    fn unreadable_query_output_is_error_never_absent() {
        // Successful query, value line missing: unknown, not absent.
        assert!(parse_reg_query_checked("", "Value").is_err());
        // Unsupported type and unparseable DWORD fail closed too.
        assert!(parse_reg_query_checked("    Value    REG_BINARY    01\r\n", "Value").is_err());
        assert!(parse_reg_query_checked("    Value    REG_DWORD    zz\r\n", "Value").is_err());
        // Only explicit not-found means absent; access denied does not.
        assert!(reg_failure_is_not_found(
            "ERROR: The system was unable to find the specified registry key or value."));
        assert!(!reg_failure_is_not_found("ERROR: Access is denied."));
        assert!(!reg_failure_is_not_found(""));
    }

    #[test]
    fn exact_catalogue_tuple_only() {
        let adv = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced";
        // Exact apply and restore (delete) pass; case-insensitive path/name.
        assert!(validate_write_request(&req(
            "ads-start-recommendations", adv, "Start_IrisRecommendations",
            Some(serde_json::json!(0)))).is_ok());
        assert!(validate_write_request(&req(
            "ads-start-recommendations",
            r"hkcu\software\microsoft\windows\currentversion\explorer\advanced",
            "start_irisrecommendations", None)).is_ok());
        // Arbitrary value under an allowlisted key: refused.
        assert!(validate_write_request(&req(
            "ads-start-recommendations", adv, "Start_IrisRecommendations",
            Some(serde_json::json!(999)))).is_err());
        // Arbitrary value name under an allowlisted key: refused.
        assert!(validate_write_request(&req(
            "ads-start-recommendations", adv, "SomethingElse",
            Some(serde_json::json!(0)))).is_err());
        // Winlogon logon hijack shapes: refused even though the key is
        // in the catalogue for RestartApps.
        let winlogon = r"HKCU\Software\Microsoft\Windows NT\CurrentVersion\Winlogon";
        assert!(validate_write_request(&req(
            "system-restart-apps-off", winlogon, "Shell",
            Some(serde_json::json!("evil.exe")))).is_err());
        assert!(validate_write_request(&req(
            "system-restart-apps-off", winlogon, "RestartApps",
            Some(serde_json::json!(0)))).is_ok());
        // Unknown / plugin id: refused natively.
        assert!(validate_write_request(&req(
            "plugin-entry", adv, "Start_IrisRecommendations",
            Some(serde_json::json!(0)))).is_err());
        // Delete only where restore means delete.
        assert!(validate_write_request(&req(
            "explorer-file-extensions", adv, "HideFileExt", None)).is_err());
        assert!(validate_write_request(&req(
            "explorer-file-extensions", adv, "HideFileExt",
            Some(serde_json::json!(1)))).is_ok());
    }

    #[test]
    fn protected_package_comparison_is_case_insensitive() {
        assert!(is_protected_package("Microsoft.WindowsStore_8wekyb3d8bbwe"));
        assert!(is_protected_package("microsoft.windowsstore_8wekyb3d8bbwe"));
        assert!(is_protected_package("MICROSOFT.VCLIBS.140.00_x"));
        assert!(!is_protected_package("Microsoft.BingNews_8wekyb3d8bbwe"));
    }
}
