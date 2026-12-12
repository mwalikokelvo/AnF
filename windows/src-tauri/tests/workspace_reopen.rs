// Run against an isolated desktop test session with its AnF workspace open:
// ANF_WORKSPACE_TEST_PID=<pid> cargo test --test workspace_reopen -- --ignored
#![cfg(windows)]

use std::{
    io,
    process::{Child, Command},
    thread::sleep,
    time::{Duration, Instant},
};
use windows::{
    core::w,
    Win32::{
        Foundation::RECT,
        Graphics::Gdi::{MonitorFromWindow, MONITOR_DEFAULTTONULL},
        UI::WindowsAndMessaging::*,
    },
};

fn wait_for(description: &str, mut ready: impl FnMut() -> bool) {
    let deadline = Instant::now() + Duration::from_secs(10);
    while !ready() {
        assert!(
            Instant::now() < deadline,
            "timed out waiting for {description}"
        );
        sleep(Duration::from_millis(50));
    }
}

fn wait_for_second_launch(mut child: Child, timeout: Duration) -> io::Result<()> {
    let deadline = Instant::now() + timeout;
    let error = loop {
        match child.try_wait() {
            Ok(Some(_)) => return Ok(()),
            Ok(None) if Instant::now() < deadline => sleep(Duration::from_millis(50)),
            Ok(None) => {
                break io::Error::new(io::ErrorKind::TimedOut, "second launch did not exit")
            }
            Err(error) => break error,
        }
    };
    // This handle belongs only to the second launch, even if the workspace
    // process is still running. Wait only after termination was requested.
    child.kill()?;
    child.wait()?;
    Err(error)
}

#[test]
#[ignore = "requires an interactive Windows desktop and an explicit AnF test process"]
fn second_launch_recovers_the_hidden_workspace() {
    let pid: u32 = std::env::var("ANF_WORKSPACE_TEST_PID")
        .unwrap()
        .parse()
        .unwrap();
    unsafe {
        let hwnd = FindWindowW(None, w!("Workspace — AnF")).unwrap();
        let mut owner = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut owner));
        assert_eq!(owner, pid, "specify the PID of the isolated test workspace");
        let bounds = || {
            let mut rect = RECT::default();
            GetWindowRect(hwnd, &mut rect).unwrap();
            rect
        };
        let reachable = || !MonitorFromWindow(hwnd, MONITOR_DEFAULTTONULL).0.is_null();
        let close = || {
            PostMessageW(Some(hwnd), WM_CLOSE, Default::default(), Default::default()).unwrap();
            wait_for("Close to hide the workspace", || {
                !IsWindowVisible(hwnd).as_bool()
            });
        };
        let reopen = || {
            let child = Command::new(env!("CARGO_BIN_EXE_coucou")).spawn().unwrap();
            wait_for_second_launch(child, Duration::from_secs(10)).unwrap();
            wait_for("second launch to show the same workspace", || {
                IsWindowVisible(hwnd).as_bool()
            });
        };

        assert!(
            reachable() && !IsZoomed(hwnd).as_bool() && !IsIconic(hwnd).as_bool(),
            "start with a reachable, restored workspace"
        );
        let visible = bounds();
        close();
        reopen();
        assert_eq!(bounds(), visible, "keep a reachable workspace in place");

        close();
        // Model a removed monitor by moving the hidden HWND left of every display.
        let left = GetSystemMetrics(SM_XVIRTUALSCREEN) - (visible.right - visible.left) - 200;
        let move_offscreen = || {
            SetWindowPos(
                hwnd,
                None,
                left,
                visible.top,
                0,
                0,
                SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
            )
            .unwrap();
        };
        move_offscreen();
        assert!(!reachable(), "fixture must start entirely off screen");
        reopen();
        wait_for("recovered workspace", reachable);
        assert!(!IsZoomed(hwnd).as_bool());

        let restored = bounds();
        let _ = ShowWindow(hwnd, SW_MAXIMIZE);
        close();
        reopen();
        wait_for("maximized workspace", || {
            IsZoomed(hwnd).as_bool() && reachable()
        });
        let _ = ShowWindow(hwnd, SW_RESTORE);
        wait_for("reachable restored workspace", || {
            !IsZoomed(hwnd).as_bool() && reachable()
        });
        assert_eq!(bounds(), restored);

        move_offscreen();
        assert!(!reachable());
        let _ = ShowWindow(hwnd, SW_MAXIMIZE);
        close();
        reopen();
        wait_for("reopened maximized workspace", || {
            IsZoomed(hwnd).as_bool() && reachable()
        });
        let _ = ShowWindow(hwnd, SW_RESTORE);
        wait_for("Restore after the original monitor disappeared", || {
            !IsZoomed(hwnd).as_bool() && reachable()
        });
    }
}
