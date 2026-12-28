// macOS: ~/Library directories for files, `open` for links and folders, and a
// regular always-on-top island window.
//
// Honest limits of this first macOS build (no Mac was available to test on;
// CI on a macOS runner is the proof, and until it is green this is UNVERIFIED):
//   * no notch/layer-shell island: the window is an ordinary always-on-top
//     window, and the whole window takes the mouse (no click-through region);
//   * the cursor is not polled globally, same as Linux: the page reports it
//     over the island;
//   * no bundled local-AI sidecar or ffmpeg: audio conversion uses a system
//     `ffmpeg` when one is installed, and says so plainly when it is not.

use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::Command;

use tauri::{AppHandle, WebviewWindow};

use super::{home_dir, LocalTime};

/// File name of the Claude Code relay.
pub const HOOK_EXE: &str = "coucou-hook";

/// Environment variable holding the home directory.
pub const HOME_VAR: &str = "HOME";

// ── Files ─────────────────────────────────────────────────────────────────────

/// ~/Library/Application Support/coucou — preferences.
pub fn config_dir() -> PathBuf {
    home_dir()
        .join("Library/Application Support")
        .join("coucou")
}

/// ~/Library/Application Support/coucou — where coucou-hook, the inbox and the
/// log live. Same folder as the preferences: macOS has no XDG-style split, and
/// the relay has to sit at a stable path outside the .app bundle.
pub fn local_dir() -> PathBuf {
    config_dir()
}

/// Nothing to prepare: WKWebView needs no environment from us.
pub fn prepare_environment() {}

pub fn local_time() -> LocalTime {
    let mut tm: libc::tm = unsafe { std::mem::zeroed() };
    unsafe {
        let now = libc::time(std::ptr::null_mut());
        libc::localtime_r(&now, &mut tm);
    }
    LocalTime {
        year: (tm.tm_year + 1900) as u32,
        month: (tm.tm_mon + 1) as u32,
        day: tm.tm_mday as u32,
        hour: tm.tm_hour as u32,
        minute: tm.tm_min as u32,
        second: tm.tm_sec as u32,
    }
}

/// Creates `dir` and closes it to other users, same promise as Linux.
pub fn ensure_private_dir(dir: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(dir)?;
    std::fs::set_permissions(dir, std::fs::Permissions::from_mode(0o700))
}

/// True when `dir` is a real directory (not a symlink), owned by us, with no
/// access for group or others.
fn is_private_dir(dir: &Path) -> bool {
    use std::os::unix::fs::MetadataExt;
    std::fs::symlink_metadata(dir)
        .map(|m| {
            m.file_type().is_dir() && m.uid() == unsafe { libc::getuid() } && m.mode() & 0o077 == 0
        })
        .unwrap_or(false)
}

/// Where coucou-hook finds us: `$TMPDIR/coucou.sock`. On macOS `$TMPDIR` is a
/// per-user directory under /var/folders, mode 0700 — the closest equivalent
/// of `$XDG_RUNTIME_DIR`. When it is missing or not private there is no relay
/// at all, never a fallback to a shared place like /tmp. Must match
/// `socket_path()` in hook/src/unix.rs exactly.
pub fn relay_socket_path() -> Option<PathBuf> {
    let dir = std::env::var_os("TMPDIR")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())?;
    is_private_dir(&dir).then(|| dir.join("coucou.sock"))
}

// ── Processes ─────────────────────────────────────────────────────────────────

/// Nothing to hide: a spawned process only gets a terminal if it asks for one.
pub fn no_console(cmd: &mut Command) -> &mut Command {
    cmd
}

/// No parent-death guard on macOS; the startup orphan sweep covers it.
pub fn guard_child_lifetime(_child: &std::process::Child) -> isize {
    0
}

pub fn release_child_guard(_guard: isize) {}

/// Hands a link or file to the system opener. A spawn failure is returned, not
/// swallowed, same as Linux.
pub fn open_url(url: &str) -> std::io::Result<()> {
    Command::new("open").arg(url).spawn().map(|_| ())
}

/// Open the installed Spotify app, or the official website if it is not installed.
pub fn open_spotify() -> &'static str {
    if Command::new("open")
        .args(["-a", "Spotify"])
        .spawn()
        .is_ok()
    {
        return "Opened the Spotify app. Sign in there. AnF does not see the password.";
    }
    let _ = open_url("https://open.spotify.com");
    "Spotify is not installed, so the Spotify website was opened. Sign in there."
}

pub fn reveal_folder(path: &str) {
    let _ = Command::new("open").arg(path).spawn();
}

/// Our own `which`: the first executable file named `stem` on $PATH.
pub fn find_on_path(stem: &str) -> Option<PathBuf> {
    let dirs = std::env::var_os("PATH")?;
    std::env::split_paths(&dirs)
        .map(|dir| dir.join(stem))
        .find(|p| {
            std::fs::metadata(p)
                .map(|m| m.is_file() && m.permissions().mode() & 0o111 != 0)
                .unwrap_or(false)
        })
}

// ── Cursor ────────────────────────────────────────────────────────────────────

/// Nothing polls the cursor here, same as Linux.
pub const CURSOR_POLL: bool = false;

pub fn cursor_physical() -> Option<(f64, f64)> {
    None
}

pub fn left_button_down() -> bool {
    false
}

// ── Island window ─────────────────────────────────────────────────────────────

/// The island stays a regular always-on-top window (see the top of this file).
pub fn make_non_activating(_win: &WebviewWindow) {
    crate::log::line("island is a regular always-on-top window (macOS)");
}

/// The window is focusable by default on macOS, so typing already works;
/// there is no layer-shell keyboard mode to toggle.
pub fn set_activating(_win: &WebviewWindow, _activating: bool) {}

/// No click-through input region on macOS yet: the whole window takes the
/// mouse. Labelled honestly rather than pretending the Linux region applies.
pub fn set_input_region(_win: &WebviewWindow, _rect: Option<(f64, f64, f64, f64)>) {}

pub fn raise_topmost(win: &WebviewWindow) {
    let _ = win.set_always_on_top(true);
}

pub fn keep_topmost(_app: &AppHandle) {}

pub fn moving_window() -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn private_dirs_are_closed_to_everyone_else() {
        use std::os::unix::fs::MetadataExt;
        let dir = std::env::temp_dir().join(format!("coucou-priv-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o755)).unwrap();
        ensure_private_dir(&dir).unwrap();
        assert_eq!(std::fs::metadata(&dir).unwrap().mode() & 0o777, 0o700);
        assert!(is_private_dir(&dir));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
