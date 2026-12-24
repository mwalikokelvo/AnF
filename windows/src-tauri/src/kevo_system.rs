// kevo_system — system-level commands and self-diagnostics for the AnF Tauri backend.
//
// Exposes Tauri commands to the front end:
//   shell_exec        — run an arbitrary shell command and return its output.
//   app_control       — start or stop an application.
//   system_stats      — aggregate host metrics (CPU / memory / disks).
//   battery_status_snapshot — one local Windows power-status read.
//   diagnostics       — a self-report snapshot of the host added to a timestamp.
//
// Depends on the `sysinfo` crate for cross-platform system information.

use serde::{Deserialize, Serialize};
use sysinfo::{Disks, ProcessesToUpdate, System};
use std::process::Command as StdCommand;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

// ── Response types ────────────────────────────────────────────────────────────

/// A single disk (volume) as reported by the OS.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskInfo {
    pub name: String,
    pub file_system: String,
    pub mount_point: String,
    pub total_bytes: u64,
    pub available_bytes: u64,
    /// None when the OS reports no size for the volume — never 0 as a measurement.
    pub usage_percent: Option<f32>,
}

/// Aggregate host metrics.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemStats {
    pub host_name: String,
    pub os: String,
    pub os_version: String,
    pub arch: String,
    pub cpu_cores: u32,
    /// None when no processor could be sampled — never an invented number.
    pub cpu_usage_percent: Option<f32>,
    pub memory_total_bytes: u64,
    pub memory_available_bytes: u64,
    pub memory_used_bytes: u64,
    pub memory_usage_percent: Option<f32>,
    pub process_count: u64,
    pub disks: Vec<DiskInfo>,
}

/// Result of running a shell command.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShellResult {
    pub command: String,
    pub exit_code: i32,
    pub stdout: String,
    pub stderr: String,
}

/// Result of starting or stopping an application.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppControlResult {
    pub action: String,
    pub target: String,
    pub pid: String,
    pub ok: bool,
}

/// Self-report diagnostic snapshot of the host.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Diagnostics {
    pub generated_at_unix: u64,
    pub host_name: String,
    pub os: String,
    pub os_version: String,
    pub arch: String,
    pub cpu_cores: u32,
    /// None when no processor could be sampled — never an invented number.
    pub cpu_usage_percent: Option<f32>,
    pub memory_total_bytes: u64,
    pub memory_available_bytes: u64,
    pub memory_used_bytes: u64,
    pub memory_usage_percent: Option<f32>,
    pub process_count: u64,
    pub disks: Vec<DiskInfo>,
}

/// Detailed hardware profile used by Phase 6 model tiering.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct KevoHardwareProfile {
    pub total_ram_gb: f32,
    pub available_ram_gb: f32,
    pub cpu_cores: u32,
    pub arch: String,
    pub recommended_tier: String,
    pub recommended_threads: u32,
    pub avx2_supported: bool,
}

/// One read-only host power snapshot. Unknown values stay null.
#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct NativeBatteryStatus {
    battery_present: Option<bool>,
    level_percent: Option<u8>,
    on_ac: Option<bool>,
    charging: Option<bool>,
    remaining_seconds: Option<u32>,
}

/// Win32 SYSTEM_POWER_STATUS sentinels: 255 means unknown (not all bits set);
/// the no-system-battery and charging bits are meaningful only otherwise.
/// BatteryLifeTime is a discharge estimate, not a time-to-full estimate.
#[cfg(any(windows, test))]
fn normalize_battery_status(ac: u8, flags: u8, percent: u8, lifetime: u32) -> NativeBatteryStatus {
    let battery_present = (flags != 255).then_some(flags & 128 == 0);
    let on_ac = match ac { 0 => Some(false), 1 => Some(true), _ => None };
    let charging = (battery_present == Some(true)).then_some(flags & 8 != 0);
    let level_percent = (battery_present != Some(false) && percent <= 100).then_some(percent);
    let remaining_seconds = (battery_present != Some(false) && on_ac == Some(false)
        && charging != Some(true) && (lifetime > 0 || (percent == 0 && battery_present == Some(true))) && lifetime != u32::MAX).then_some(lifetime);
    NativeBatteryStatus { battery_present, level_percent, on_ac, charging, remaining_seconds }
}

#[tauri::command]
pub fn battery_status_snapshot() -> Result<Option<NativeBatteryStatus>, String> {
    #[cfg(windows)]
    {
        use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
        let mut status = SYSTEM_POWER_STATUS::default();
        // SAFETY: the API writes to this correctly sized, aligned stack struct.
        unsafe { GetSystemPowerStatus(&mut status) }.map_err(|_| "Windows battery status could not be read".to_string())?;
        Ok(Some(normalize_battery_status(status.ACLineStatus, status.BatteryFlag,
            status.BatteryLifePercent, status.BatteryLifeTime)))
    }
    #[cfg(not(windows))]
    {
        Ok(None)
    }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

fn shell_quote(s: &str) -> String {
    format!("\"{}\"", s)
}

fn to_string_os_str(s: &std::ffi::OsStr) -> String {
    s.to_string_lossy().into_owned()
}

fn to_string_path(s: &std::path::Path) -> String {
    s.to_string_lossy().into_owned()
}

/// How far apart the two processor samples must be. sysinfo computes usage
/// from the difference between refreshes, so a fresh `System` refreshed once
/// (what this did before) reports a meaningless value, commonly 0.
const CPU_SAMPLE_INTERVAL: Duration = Duration::from_millis(250);
/// A baseline older than this describes the time since the last status check,
/// not the processor now, so it is taken again instead of reused.
const CPU_BASELINE_MAX_AGE: Duration = Duration::from_secs(10);

struct CpuSampler {
    system: System,
    sampled_at: Option<Instant>,
}

static CPU_SAMPLER: OnceLock<Mutex<CpuSampler>> = OnceLock::new();

/// A percentage only when it is a real one: finite and inside 0..=100.
fn real_percent(value: f32) -> Option<f32> {
    (value.is_finite() && (0.0..=100.0).contains(&value)).then_some(value)
}

/// Builds a `SystemStats` snapshot from sysinfo.
///
/// The `System` is kept between calls so processor usage is a real difference
/// between two samples. The first call, a call too soon after the last one,
/// and a call long after it take a fresh baseline and wait one sample
/// interval; the commands below run off the main thread, so that wait never
/// freezes the window. Only processor, memory and processes are refreshed —
/// `refresh_all` on every status check is needless work on a small laptop.
/// No temperature is reported: the OS does not expose a trustworthy one here,
/// and a guessed degree would be worse than none.
fn build_system_stats() -> SystemStats {
    let sampler = CPU_SAMPLER.get_or_init(|| {
        Mutex::new(CpuSampler {
            system: System::new(),
            sampled_at: None,
        })
    });
    let mut guard = sampler.lock().unwrap_or_else(|e| e.into_inner());
    let reusable = guard
        .sampled_at
        .map(|at| at.elapsed())
        .is_some_and(|age| age >= CPU_SAMPLE_INTERVAL && age <= CPU_BASELINE_MAX_AGE);
    if !reusable {
        guard.system.refresh_cpu_all();
        std::thread::sleep(CPU_SAMPLE_INTERVAL);
    }
    guard.system.refresh_cpu_all();
    guard.sampled_at = Some(Instant::now());
    guard.system.refresh_memory();
    guard.system.refresh_processes(ProcessesToUpdate::All);
    let system = &guard.system;

    let disks = Disks::new_with_refreshed_list();
    let mut disk_infos = Vec::new();
    for disk in disks.list() {
        let total = disk.total_space();
        let available = disk.available_space();
        disk_infos.push(DiskInfo {
            name: to_string_os_str(disk.name()),
            file_system: to_string_os_str(disk.file_system()),
            mount_point: to_string_path(disk.mount_point()),
            total_bytes: total,
            available_bytes: available,
            usage_percent: (total > 0 && available <= total)
                .then(|| ((total - available) as f32 / total as f32) * 100.0)
                .and_then(real_percent),
        });
    }

    let cpu_cores = system.cpus().len() as u32;
    let memory_total = system.total_memory();
    let memory_used = system.used_memory();

    SystemStats {
        host_name: System::host_name().unwrap_or_else(|| "-".to_string()),
        os: System::os_version().unwrap_or_else(|| "-".to_string()),
        os_version: System::long_os_version().unwrap_or_else(|| "-".to_string()),
        arch: System::cpu_arch().unwrap_or_else(|| "-".to_string()),
        cpu_cores,
        cpu_usage_percent: (cpu_cores > 0)
            .then(|| system.global_cpu_usage())
            .and_then(real_percent),
        memory_total_bytes: memory_total,
        memory_available_bytes: system.available_memory(),
        memory_used_bytes: memory_used,
        memory_usage_percent: (memory_total > 0 && memory_used <= memory_total)
            .then(|| (memory_used as f32 / memory_total as f32) * 100.0)
            .and_then(real_percent),
        process_count: system.processes().len() as u64,
        disks: disk_infos,
    }
}

// ── Commands ──────────────────────────────────────────────────────────────────

/// Runs `cmd` in the platform shell and returns stdout, stderr and the exit code.
///
/// On Windows this uses `cmd /C`, on other platforms `sh -c`. A blank command is
/// rejected before anything is spawned.
#[allow(dead_code)] // not registered as a command; see lib.rs
#[tauri::command]
pub fn shell_exec(cmd: String) -> Result<ShellResult, String> {
    if cmd.trim().is_empty() {
        return Err("Command must not be empty.".into());
    }

    let shell = if cfg!(windows) {
        "cmd"
    } else {
        "sh"
    };
    let args = if cfg!(windows) {
        vec!["/C".to_string(), cmd.clone()]
    } else {
        vec!["-c".to_string(), cmd.clone()]
    };

    let output = StdCommand::new(shell)
        .args(&args)
        .output()
        .map_err(|e| format!("Failed to spawn shell: {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout).into_owned();
    let stderr = String::from_utf8_lossy(&output.stderr).into_owned();
    let exit_code = output.status.code().unwrap_or(-1) as i32;

    Ok(ShellResult {
        command: cmd,
        exit_code,
        stdout,
        stderr,
    })
}

/// Starts or stops an application by name or path.
///
/// `action` must be `"start"` or `"stop"`; `target` is either an absolute file
/// path (for `"start"`) or an executable image name (for `"stop"`.
#[allow(dead_code)] // not registered as a command; see lib.rs
#[tauri::command]
pub fn app_control(action: String, target: String) -> Result<AppControlResult, String> {
    let action = action.trim().to_lowercase();
    if action != "start" && action != "stop" {
        return Err(format!(
            "Unsupported action '{action}'. Use 'start' or 'stop'."
        ));
    }
    let target = target.trim().to_string();
    if target.is_empty() {
        return Err("Target must not be empty.".into());
    }

    let result = if action == "start" {
        app_control_start(&target)?
    } else {
        app_control_stop(&target)?
    };

    Ok(AppControlResult {
        action,
        target,
        pid: result.pid,
        ok: result.ok,
    })
}

fn app_control_start(target: &str) -> Result<AppControlResult, String> {
    // Absolute file path, or a recognised executable extension -> launch directly.
    let is_path = target.contains('\\')
        || target.contains('/')
        || target.ends_with(".exe")
        || target.ends_with(".cmd")
        || target.ends_with(".bat")
        || target.ends_with(".com");

    if is_path {
        let mut cmd = StdCommand::new(target);
        #[cfg(windows)]
        {
            crate::platform::no_console(&mut cmd);
        }
        let child = cmd.spawn().map_err(|e| format!("Failed to start '{target}': {e}"))?;
        return Ok(AppControlResult {
            action: "start".to_string(),
            target: target.to_string(),
            pid: child.id().to_string(),
            ok: true,
        });
    }

    // Bare name on PATH -> delegate to the shell's `start` command.
    let cmdline = format!("start \"\" {}", shell_quote(target));
    let output = StdCommand::new("cmd")
        .args(["/C", &cmdline])
        .output()
        .map_err(|e| format!("Failed to spawn 'start': {e}"))?;

    let mut summary = String::new();
    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);
    if !stdout.is_empty() {
        summary.push_str(&stdout);
    }
    if !stderr.is_empty() {
        if !summary.is_empty() {
            summary.push('\n');
        }
        summary.push_str(&stderr);
    }
    if !summary.is_empty() {
        eprintln!("[kevo_system app_control start] {summary}");
    }

    Ok(AppControlResult {
        action: "start".to_string(),
        target: target.to_string(),
        pid: "-1".to_string(),
        ok: output.status.code() == Some(0),
    })
}

fn app_control_stop(target: &str) -> Result<AppControlResult, String> {
    // `taskkill /F /IM <name>` forcefully terminates the process by image name.
    let cmdline = format!("taskkill /F /IM {}", shell_quote(target));
    let output = StdCommand::new("cmd")
        .args(["/C", &cmdline])
        .output()
        .map_err(|e| format!("Failed to spawn 'taskkill': {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);
    let mut summary = String::new();
    if !stdout.is_empty() {
        summary.push_str(&stdout);
    }
    if !stderr.is_empty() {
        if !summary.is_empty() {
            summary.push('\n');
        }
        summary.push_str(&stderr);
    }
    if !summary.is_empty() {
        eprintln!("[kevo_system app_control stop] {summary}");
    }

    Ok(AppControlResult {
        action: "stop".to_string(),
        target: target.to_string(),
        pid: String::new(),
        ok: output.status.code() == Some(0),
    })
}

/// Returns aggregate host metrics. Off the main thread: a first processor
/// sample waits one sample interval, and the window must not freeze for it.
#[tauri::command(async)]
pub fn system_stats() -> Result<SystemStats, String> {
    Ok(build_system_stats())
}

/// Returns a timestamped, self-report diagnostic snapshot.
#[tauri::command(async)]
pub fn diagnostics() -> Result<Diagnostics, String> {
    let generated_at_unix = std::time::SystemTime::now()
        .duration_since(std::time::SystemTime::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let stats = build_system_stats();
    Ok(Diagnostics {
        generated_at_unix,
        host_name: stats.host_name,
        os: stats.os,
        os_version: stats.os_version,
        arch: stats.arch,
        cpu_cores: stats.cpu_cores,
        cpu_usage_percent: stats.cpu_usage_percent,
        memory_total_bytes: stats.memory_total_bytes,
        memory_available_bytes: stats.memory_available_bytes,
        memory_used_bytes: stats.memory_used_bytes,
        memory_usage_percent: stats.memory_usage_percent,
        process_count: stats.process_count,
        disks: stats.disks,
    })
}

/// Computes the recommended tier and thread allocation based on raw hardware parameters.
pub fn compute_hardware_profile(
    total_ram_gb: f32,
    available_ram_gb: f32,
    cpu_cores: u32,
    arch: String,
    avx2: bool,
) -> KevoHardwareProfile {
    let recommended_tier = if total_ram_gb >= 15.5 && avx2 {
        "quality".to_string()
    } else if total_ram_gb >= 7.5 {
        "balanced".to_string()
    } else {
        "fast".to_string()
    };

    let recommended_threads = cpu_cores.clamp(1, 8);

    KevoHardwareProfile {
        total_ram_gb,
        available_ram_gb,
        cpu_cores,
        arch,
        recommended_tier,
        recommended_threads,
        avx2_supported: avx2,
    }
}

/// Evaluates host hardware (RAM, CPU cores, AVX2 support) and returns the recommended local AI tier (Phase 6 Step 6.1).
#[tauri::command]
pub fn kevo_hardware_profile() -> Result<KevoHardwareProfile, String> {
    let mut system = System::new_all();
    system.refresh_memory();
    system.refresh_cpu_usage();

    let total_bytes = system.total_memory();
    let avail_bytes = system.available_memory();
    let total_ram_gb = (total_bytes as f64 / 1_073_741_824.0) as f32;
    let available_ram_gb = (avail_bytes as f64 / 1_073_741_824.0) as f32;
    let cpu_cores = system.cpus().len() as u32;

    #[cfg(target_arch = "x86_64")]
    let avx2_supported = is_x86_feature_detected!("avx2");
    #[cfg(not(target_arch = "x86_64"))]
    let avx2_supported = true;

    let arch = System::cpu_arch().unwrap_or_else(|| "unknown".to_string());

    Ok(compute_hardware_profile(
        total_ram_gb,
        available_ram_gb,
        cpu_cores,
        arch,
        avx2_supported,
    ))
}

// ---------------------------------------------------------------------------
// Opening an installed app by name ("Kevo, open Brave browser")
// ---------------------------------------------------------------------------

/// Words people add that are not part of an app's name.
#[cfg_attr(not(windows), allow(dead_code))]
const APP_FILLER: [&str; 6] = ["browser", "app", "application", "program", "the", "my"];

/// Start Menu names of common web browsers, in the order "open browser" tries them.
#[cfg_attr(not(windows), allow(dead_code))]
const BROWSERS: [&str; 6] = ["Brave", "Google Chrome", "Firefox", "Opera", "Vivaldi", "Microsoft Edge"];

#[cfg_attr(not(windows), allow(dead_code))]
fn app_words(text: &str) -> Vec<String> {
    text.to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty())
        .map(str::to_string)
        .collect()
}

/// Picks the Start Menu entry a spoken name refers to: every word the person said (ignoring filler such as
/// "browser") must be in the entry's name, and the shortest such name wins ("Brave" over "Brave Beta").
/// Uninstallers and help links are never chosen.
#[cfg_attr(not(windows), allow(dead_code))]
fn best_app_match<'a>(spoken: &str, names: &'a [String]) -> Option<&'a String> {
    let all = app_words(spoken);
    let wanted: Vec<&String> = all.iter().filter(|w| !APP_FILLER.contains(&w.as_str())).collect();
    if all.iter().any(|w| w == "browser") && wanted.iter().all(|w| w.as_str() == "web") {
        // Just "browser": the first web browser installed, Edge last because every PC has it.
        // Exact name first, then a variant such as "Brave Beta" or "Opera Browser".
        return BROWSERS.iter().find_map(|b| {
            let b = b.to_lowercase();
            names.iter().find(|n| n.to_lowercase() == b).or_else(|| {
                names.iter().find(|n| n.to_lowercase().starts_with(&format!("{b} ")))
            })
        });
    }
    let wanted: Vec<&String> = if wanted.is_empty() { all.iter().collect() } else { wanted };
    if wanted.is_empty() {
        return None;
    }
    names
        .iter()
        .filter(|name| {
            let words = app_words(name);
            !words.iter().any(|w| ["uninstall", "uninstaller", "help", "readme", "website"].contains(&w.as_str()))
                && wanted.iter().all(|w| words.contains(w))
        })
        .min_by_key(|name| name.len())
}

#[cfg(windows)]
fn start_menu_shortcuts() -> Vec<(String, std::path::PathBuf)> {
    fn walk(dir: &std::path::Path, depth: u8, out: &mut Vec<(String, std::path::PathBuf)>) {
        let Ok(entries) = std::fs::read_dir(dir) else { return };
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                if depth < 4 {
                    walk(&path, depth + 1, out);
                }
            } else if path.extension().is_some_and(|e| e.eq_ignore_ascii_case("lnk")) {
                if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                    out.push((stem.to_string(), path.clone()));
                }
            }
        }
    }
    let mut out = Vec::new();
    for var in ["APPDATA", "ProgramData"] {
        if let Some(base) = std::env::var_os(var) {
            walk(&std::path::Path::new(&base).join("Microsoft\\Windows\\Start Menu\\Programs"), 0, &mut out);
        }
    }
    out
}

/// Opens an app the owner installed, chosen by name from the Start Menu, and returns its name.
///
/// Unlike `app_control`, a caller cannot pass a path, a command or arguments: the only thing that can be
/// started is a Start Menu shortcut that already exists on this computer, exactly as if it were clicked.
#[tauri::command]
pub fn open_installed_app(name: String) -> Result<String, String> {
    let name = name.trim();
    if name.is_empty() || name.len() > 80 {
        return Err("Say which app to open.".into());
    }
    #[cfg(windows)]
    {
        let shortcuts = start_menu_shortcuts();
        let names: Vec<String> = shortcuts.iter().map(|(n, _)| n.clone()).collect();
        let chosen = best_app_match(name, &names)
            .ok_or_else(|| format!("I could not find an app called {name} in the Start Menu."))?;
        let path = &shortcuts.iter().find(|(n, _)| n == chosen).expect("chosen from this list").1;
        // Windows keeps a window started through Explorer behind AnF (it only flashes in the taskbar), and an app
        // that is already running in the background never shows. AnF is in front, so it may let the app come forward.
        // SAFETY: plain Win32 call with a constant argument; it changes no memory of ours.
        let _ = unsafe {
            ::windows::Win32::UI::WindowsAndMessaging::AllowSetForegroundWindow(
                ::windows::Win32::UI::WindowsAndMessaging::ASFW_ANY,
            )
        };
        let mut cmd = StdCommand::new("explorer.exe");
        cmd.arg(path);
        crate::platform::no_console(&mut cmd);
        cmd.spawn().map_err(|e| format!("Could not open {chosen}: {e}"))?;
        Ok(chosen.clone())
    }
    #[cfg(not(windows))]
    {
        Err(format!("Opening apps by name works on Windows only, so {name} was not opened."))
    }
}

#[cfg(test)]
mod open_app_tests {
    use super::best_app_match;

    fn names() -> Vec<String> {
        ["Brave", "Brave Beta", "Uninstall Brave", "Google Chrome", "Spotify", "Visual Studio Code", "Word"]
            .iter()
            .map(|s| s.to_string())
            .collect()
    }

    #[test]
    fn spoken_names_find_the_installed_app() {
        let n = names();
        assert_eq!(best_app_match("Brave browser", &n).unwrap(), "Brave");
        assert_eq!(best_app_match("chrome", &n).unwrap(), "Google Chrome");
        assert_eq!(best_app_match("the Spotify app", &n).unwrap(), "Spotify");
        assert_eq!(best_app_match("visual studio code", &n).unwrap(), "Visual Studio Code");
    }

    #[test]
    fn unknown_apps_and_uninstallers_are_not_opened() {
        let n = names();
        assert!(best_app_match("photoshop", &n).is_none());
        assert_eq!(best_app_match("uninstall brave", &n), None);
        assert!(best_app_match("  ", &n).is_none());
        // "wor" is not "Word": whole words only, so a misheard fragment opens nothing.
        assert!(best_app_match("wor", &n).is_none());
    }

    #[test]
    fn just_browser_opens_an_installed_browser() {
        let n = names();
        assert_eq!(best_app_match("browser", &n).unwrap(), "Brave");
        assert_eq!(best_app_match("the browser", &n).unwrap(), "Brave");
        let edge_only: Vec<String> = ["Microsoft Edge", "Word"].iter().map(|s| s.to_string()).collect();
        assert_eq!(best_app_match("web browser", &edge_only).unwrap(), "Microsoft Edge");
        let variants: Vec<String> = ["Brave Beta", "Opera Browser", "Microsoft Edge"].iter().map(|s| s.to_string()).collect();
        assert_eq!(best_app_match("browser", &variants).unwrap(), "Brave Beta");
        let none: Vec<String> = vec!["Word".to_string()];
        assert!(best_app_match("browser", &none).is_none());
    }

    #[test]
    fn hardware_profile_tier_allocation() {
        use super::compute_hardware_profile;

        // Low RAM (< 8GB) maps to fast tier
        let low = compute_hardware_profile(4.0, 2.0, 2, "x86_64".into(), true);
        assert_eq!(low.recommended_tier, "fast");
        assert_eq!(low.recommended_threads, 2);

        // Mid RAM (8-16GB) maps to balanced tier
        let mid = compute_hardware_profile(12.0, 6.0, 6, "x86_64".into(), true);
        assert_eq!(mid.recommended_tier, "balanced");
        assert_eq!(mid.recommended_threads, 6);

        // High RAM (>= 16GB) with AVX2 maps to quality tier
        let high = compute_hardware_profile(16.0, 10.0, 12, "x86_64".into(), true);
        assert_eq!(high.recommended_tier, "quality");
        assert_eq!(high.recommended_threads, 8); // clamped to 8

        // High RAM without AVX2 falls back to balanced tier
        let high_no_avx = compute_hardware_profile(32.0, 20.0, 8, "x86_64".into(), false);
        assert_eq!(high_no_avx.recommended_tier, "balanced");
    }

    #[test]
    fn system_stats_never_invent_a_measurement() {
        use super::{build_system_stats, real_percent};
        assert_eq!(real_percent(0.0), Some(0.0));
        assert_eq!(real_percent(100.0), Some(100.0));
        assert_eq!(real_percent(f32::NAN), None);
        assert_eq!(real_percent(-1.0), None);
        assert_eq!(real_percent(101.0), None);
        // Two calls in a row: the second reuses or re-takes a baseline, and
        // either way a reported value is a real percentage, never a guess.
        for _ in 0..2 {
            let stats = build_system_stats();
            // Not vacuous: the machine running this has processors and
            // memory, so a reading that measured neither must fail here
            // instead of passing every conditional below.
            assert!(stats.cpu_cores > 0, "no processors measured");
            assert!(stats.memory_total_bytes > 0, "no memory measured");
            if let Some(cpu) = stats.cpu_usage_percent {
                assert!((0.0..=100.0).contains(&cpu), "cpu {cpu}");
            }
            for disk in &stats.disks {
                if disk.total_bytes == 0 {
                    assert_eq!(disk.usage_percent, None);
                }
            }
        }
    }
}

#[cfg(test)]
mod battery_snapshot_tests {
    use super::normalize_battery_status;
    #[test]
    fn windows_battery_sentinels_and_power() {
        let discharge = normalize_battery_status(0, 1, 70, 8100);
        assert_eq!(discharge.battery_present, Some(true));
        assert_eq!(discharge.on_ac, Some(false));
        assert_eq!(discharge.charging, Some(false));
        assert_eq!(discharge.level_percent, Some(70));
        assert_eq!(discharge.remaining_seconds, Some(8100));
        let charge = normalize_battery_status(1, 8, 50, 8000);
        assert_eq!(charge.charging, Some(true));
        assert_eq!(charge.remaining_seconds, None);
        let plugged = normalize_battery_status(1, 1, 100, u32::MAX);
        assert_eq!(plugged.charging, Some(false));
        assert_eq!(plugged.on_ac, Some(true));
        let absent = normalize_battery_status(1, 128, 100, 100);
        assert_eq!(absent.battery_present, Some(false));
        assert_eq!(absent.level_percent, None);
        assert_eq!(absent.remaining_seconds, None);
        let unknown = normalize_battery_status(255, 255, 255, u32::MAX);
        assert_eq!(unknown.battery_present, None);
        assert_eq!(unknown.charging, None);
        assert_eq!(unknown.on_ac, None);
        assert_eq!(unknown.level_percent, None);
        assert_eq!(unknown.remaining_seconds, None);
        let empty = normalize_battery_status(0, 4, 0, 0);
        assert_eq!(empty.level_percent, Some(0));
        assert_eq!(empty.remaining_seconds, Some(0));
        assert_eq!(normalize_battery_status(0, 0, 40, 0).remaining_seconds, None);
        assert_eq!(normalize_battery_status(0, 0, 40, u32::MAX).remaining_seconds, None);
        assert_eq!(normalize_battery_status(0, 255, 40, 600).battery_present, None);
    }
}
