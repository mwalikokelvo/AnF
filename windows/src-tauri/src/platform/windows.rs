// Windows: Win32 for the island window and the cursor, %APPDATA% for files.

use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::Command;

use tauri::{AppHandle, Manager, WebviewWindow};

use ::windows::core::PWSTR;
use ::windows::Win32::Foundation::{CloseHandle, HANDLE, HLOCAL, HWND, LocalFree, POINT};
use ::windows::Win32::Security::Authorization::ConvertSidToStringSidW;
use ::windows::Win32::Security::{GetTokenInformation, TokenUser, TOKEN_QUERY, TOKEN_USER};
use ::windows::Win32::System::SystemInformation::GetLocalTime;
use ::windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};
use ::windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
use ::windows::Win32::UI::WindowsAndMessaging::{
    GetCursorPos, GetWindowLongPtrW, SetWindowLongPtrW,
    GWL_EXSTYLE, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
};

use super::LocalTime;
use crate::island::WINDOW_LABEL;

/// File name of the Claude Code relay.
pub const HOOK_EXE: &str = "coucou-hook.exe";

/// Environment variable holding the home directory.
pub const HOME_VAR: &str = "USERPROFILE";

/// Keeps spawned helpers from flashing a console window.
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

// ── Files ─────────────────────────────────────────────────────────────────────

/// %APPDATA%\Coucou — preferences.
pub fn config_dir() -> PathBuf {
    let base = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    base.join("Coucou")
}

/// %LOCALAPPDATA%\Coucou — where coucou-hook.exe, the inbox and the log live.
pub fn local_dir() -> PathBuf {
    let base = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    base.join("Coucou")
}

/// %APPDATA% and %LOCALAPPDATA% are already private to the user.
pub fn ensure_private_dir(dir: &std::path::Path) -> std::io::Result<()> {
    std::fs::create_dir_all(dir)
}

/// Nothing to set up before the webview starts.
pub fn prepare_environment() {}

pub fn local_time() -> LocalTime {
    let t = unsafe { GetLocalTime() };
    LocalTime {
        year: t.wYear.into(),
        month: t.wMonth.into(),
        day: t.wDay.into(),
        hour: t.wHour.into(),
        minute: t.wMinute.into(),
        second: t.wSecond.into(),
    }
}

// ── Processes ─────────────────────────────────────────────────────────────────

/// Spawned helpers must never flash a console window.
pub fn no_console(cmd: &mut Command) -> &mut Command {
    cmd.creation_flags(CREATE_NO_WINDOW)
}

/// Ties a child's life to ours with a job object: if AnF dies for any reason
/// (End Task, crash), the OS closes the job handle and kills the child, so
/// llama-server never orphans with a model resident. Returns the job handle
/// as isize (0 = guard unavailable; the startup orphan sweep still applies).
pub fn guard_child_lifetime(child: &std::process::Child) -> isize {
    use std::os::windows::io::AsRawHandle;
    use ::windows::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation,
        SetInformationJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
        JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };
    unsafe {
        let Ok(job) = CreateJobObjectW(None, None) else { return 0 };
        let mut info = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
        info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        let set = SetInformationJobObject(
            job,
            JobObjectExtendedLimitInformation,
            &info as *const _ as *const std::ffi::c_void,
            std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
        );
        let assigned = set.is_ok()
            && AssignProcessToJobObject(job, HANDLE(child.as_raw_handle())).is_ok();
        if assigned {
            job.0 as isize
        } else {
            let _ = CloseHandle(job);
            0
        }
    }
}

pub fn release_child_guard(guard: isize) {
    if guard != 0 {
        unsafe {
            let _ = CloseHandle(HANDLE(guard as *mut std::ffi::c_void));
        }
    }
}

/// Hands a link or file to the system opener. A spawn failure is returned, not swallowed:
/// callers opening something the user is waiting for (the verified installer) say so plainly.
pub fn open_url(url: &str) -> std::io::Result<()> {
    no_console(Command::new("rundll32.exe").args(["url.dll,FileProtocolHandler", url]))
        .spawn()
        .map(|_| ())
}

/// Open the installed Spotify app, or the official website if it is not installed.
/// This does not log in, hide ads, or play Spotify audio inside AnF.
pub fn open_spotify() -> &'static str {
    let mut candidates = Vec::new();
    if let Some(dir) = std::env::var_os("APPDATA") {
        candidates.push(PathBuf::from(dir).join("Spotify").join("Spotify.exe"));
    }
    if let Some(dir) = std::env::var_os("LOCALAPPDATA") {
        candidates.push(PathBuf::from(dir).join("Microsoft").join("WindowsApps").join("Spotify.exe"));
    }
    for path in candidates {
        if path.is_file() && Command::new(&path).spawn().is_ok() {
            return "Opened the Spotify app. Sign in there. AnF does not see the password.";
        }
    }
    let _ = open_url("https://open.spotify.com");
    "Spotify is not installed, so the Spotify website was opened. Sign in there."
}

pub fn reveal_folder(path: &str) {
    let _ = Command::new("explorer").arg(path).spawn();
}

/// Our own `where`: walks %PATH% against %PATHEXT%, no shell involved.
/// Rust quotes arguments correctly for `.cmd`/`.bat` targets since 1.77, so
/// spawning `code.cmd` directly is safe.
pub fn find_on_path(stem: &str) -> Option<PathBuf> {
    let exts = std::env::var("PATHEXT").unwrap_or_else(|_| ".COM;.EXE;.BAT;.CMD".into());
    let dirs = std::env::var_os("PATH")?;
    for dir in std::env::split_paths(&dirs) {
        for ext in exts.split(';').filter(|e| !e.is_empty()) {
            let candidate = dir.join(format!("{stem}{}", ext.to_lowercase()));
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

// ── Who we are ────────────────────────────────────────────────────────────────
//
// Named pipes share one machine-wide namespace, so the SID in the name is what
// keeps two accounts on the same machine from ever meeting on `coucou-*`.
// coucou-hook computes the same string (hook/src/win.rs) and additionally checks
// that the process serving the pipe really is us.

/// The SID of the account this process runs as, as `S-1-5-21-…`.
pub fn current_user_sid() -> Option<String> {
    unsafe {
        let mut token = HANDLE::default();
        OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token).ok()?;

        // First call sizes the buffer, second fills it.
        let mut needed = 0u32;
        let _ = GetTokenInformation(token, TokenUser, None, 0, &mut needed);
        if needed == 0 {
            let _ = CloseHandle(token);
            return None;
        }
        let mut buf = vec![0u8; needed as usize];
        let ok = GetTokenInformation(
            token,
            TokenUser,
            Some(buf.as_mut_ptr().cast()),
            needed,
            &mut needed,
        )
        .is_ok();
        let _ = CloseHandle(token);
        if !ok {
            return None;
        }

        let user = &*(buf.as_ptr() as *const TOKEN_USER);
        let mut text = PWSTR::null();
        ConvertSidToStringSidW(user.User.Sid, &mut text).ok()?;
        let sid = text.to_string().ok();
        let _ = LocalFree(Some(HLOCAL(text.0 as *mut _)));
        sid
    }
}

// ── Cursor ────────────────────────────────────────────────────────────────────

/// The 60 Hz poll reads the cursor and flips click-through from it.
pub const CURSOR_POLL: bool = true;

/// Cursor position in physical screen pixels.
pub fn cursor_physical() -> Option<(f64, f64)> {
    let mut p = POINT::default();
    unsafe { GetCursorPos(&mut p).ok()? };
    Some((p.x as f64, p.y as f64))
}

/// True while the left mouse button is held — the only signal we get that a
/// drag might be in flight before it reaches the window.
pub fn left_button_down() -> bool {
    unsafe { (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0 }
}

// ── Island window ─────────────────────────────────────────────────────────────

fn hwnd_of(win: &WebviewWindow) -> Option<HWND> {
    let raw = win.hwnd().ok()?.0 as isize;
    if raw == 0 {
        return None;
    }
    Some(HWND(raw as *mut _))
}

/// True while the foreground window is being moved or resized by its title bar
/// or border — a held button that is not a drag the island should answer.
pub fn moving_window() -> bool {
    use ::windows::Win32::UI::WindowsAndMessaging::{GetGUIThreadInfo, GUITHREADINFO, GUI_INMOVESIZE};
    let mut info = GUITHREADINFO {
        cbSize: std::mem::size_of::<GUITHREADINFO>() as u32,
        ..Default::default()
    };
    unsafe { GetGUIThreadInfo(0, &mut info).is_ok() && (info.flags.0 & GUI_INMOVESIZE.0) != 0 }
}

/// Puts the island back on top of the other always-on-top windows.
///
/// Every topmost window shares one band, and whichever was raised last wins.
/// A full-width status bar along the top of the screen is often topmost too, and
/// then covers the strip that wakes the island and takes dropped files. Raising the island
/// again hands that edge back to it. Never activates, never moves or resizes.
pub fn raise_topmost(win: &WebviewWindow) {
    let Some(hwnd) = hwnd_of(win) else { return };
    raise_hwnd(hwnd);
}

fn raise_hwnd(hwnd: HWND) {
    use ::windows::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, HWND_TOPMOST, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
    };
    unsafe {
        let _ = SetWindowPos(
            hwnd,
            Some(HWND_TOPMOST),
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS,
        );
    }
}

/// Such bars can raise themselves again later (on a redraw, or coming back from
/// a full-screen app), so the island checks back every couple of seconds. One
/// cheap call, no wake-up of the page.
pub fn keep_topmost(app: &AppHandle) {
    let Some(win) = app.get_webview_window(WINDOW_LABEL) else { return };
    let Some(hwnd) = hwnd_of(&win) else { return };
    let raw = hwnd.0 as isize; // HWND isn't Send; the handle itself is just a number
    std::thread::spawn(move || loop {
        std::thread::sleep(std::time::Duration::from_secs(2));
        raise_hwnd(HWND(raw as *mut _));
    });
}

/// WS_EX_NOACTIVATE keeps clicks from stealing focus; WS_EX_TOOLWINDOW keeps the
/// island out of Alt-Tab.
pub fn make_non_activating(win: &WebviewWindow) {
    let Some(hwnd) = hwnd_of(win) else { return };
    unsafe {
        let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        let want = ex | WS_EX_NOACTIVATE.0 as isize | WS_EX_TOOLWINDOW.0 as isize;
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, want);
    }
}

/// Temporarily allow activation so a text field inside the island can be typed in.
pub fn set_activating(win: &WebviewWindow, activating: bool) {
    let Some(hwnd) = hwnd_of(win) else { return };
    unsafe {
        let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        let want = if activating {
            ex & !(WS_EX_NOACTIVATE.0 as isize)
        } else {
            ex | WS_EX_NOACTIVATE.0 as isize
        };
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, want);
    }
}

/// Click-through here is the poll's WS_EX_TRANSPARENT toggle, not a region.
pub fn set_input_region(_win: &WebviewWindow, _rect: Option<(f64, f64, f64, f64)>) {}

/// Reapply the workspace's native placement on its owner thread. Windows adjusts
/// completely off-screen placement for the current monitor configuration. The
/// paired APIs use the same workspace coordinates and retain the normal bounds
/// separately from the maximized bounds, including across DPI boundaries.
pub fn recover_workspace_placement(win: &WebviewWindow) {
    use ::windows::Win32::Graphics::Gdi::{MonitorFromWindow, MONITOR_DEFAULTTONULL};
    use ::windows::Win32::UI::WindowsAndMessaging::{
        GetWindowPlacement, IsZoomed, SetWindowPlacement, WINDOWPLACEMENT,
    };

    let workspace = win.clone();
    let _ = win.run_on_main_thread(move || {
        let Ok(handle) = workspace.hwnd() else { return };
        let hwnd = HWND(handle.0);
        // A reachable normal window (including a snapped one) needs no mutation.
        let on_screen = unsafe { !MonitorFromWindow(hwnd, MONITOR_DEFAULTTONULL).0.is_null() };
        if on_screen && !unsafe { IsZoomed(hwnd).as_bool() } {
            return;
        }
        let mut placement = WINDOWPLACEMENT {
            length: std::mem::size_of::<WINDOWPLACEMENT>() as u32,
            ..Default::default()
        };
        if unsafe { GetWindowPlacement(hwnd, &mut placement) }.is_err() {
            return;
        }
        if on_screen {
            let Ok(monitors) = workspace.available_monitors() else { return };
            let rect = placement.rcNormalPosition;
            // For a normal top-level HWND, rcNormalPosition uses workspace
            // coordinates. Each work area begins at its monitor's origin in
            // that space. All inputs are physical pixels, even at mixed DPI.
            if monitors.is_empty() || monitors.iter().any(|monitor| {
                let origin = monitor.position();
                let size = monitor.work_area().size;
                i64::from(rect.left) < i64::from(origin.x) + i64::from(size.width)
                    && rect.right > origin.x
                    && i64::from(rect.top) < i64::from(origin.y) + i64::from(size.height)
                    && rect.bottom > origin.y
            }) {
                return;
            }
            // The maximized frame is already reachable. Give Restore a valid
            // normal position on that same monitor before reapplying its state.
            let Ok(Some(current)) = workspace.current_monitor() else { return };
            let origin = current.position();
            let normal = &mut placement.rcNormalPosition;
            let width = normal.right.saturating_sub(normal.left);
            let height = normal.bottom.saturating_sub(normal.top);
            normal.left = origin.x;
            normal.top = origin.y;
            normal.right = origin.x.saturating_add(width);
            normal.bottom = origin.y.saturating_add(height);
        }
        let _ = unsafe { SetWindowPlacement(hwnd, &placement) };
    });
}
