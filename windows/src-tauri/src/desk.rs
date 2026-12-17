//! Desk wiring: native accessibility tree behind one abstraction.
//!
//! Typed deterministic commands stay primary (AGENTS.md §5.10). This is the
//! user-invoked desk lane: dry-run by default in the shared TS contract,
//! approval before anything acts, password/editable/disabled controls are
//! never exposed as targets, and a backend that cannot read the tree says
//! so plainly instead of pretending (screenshot fallback lives in TS).

use serde::Serialize;

#[derive(Clone, Debug, Serialize, PartialEq)]
pub struct Bounds {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DeskControl {
    pub id: String,
    pub name: String,
    pub role: String,
    pub bounds: Bounds,
    pub enabled: bool,
    pub editable: bool,
    pub password: bool,
    pub invokable: bool,
    pub window_id: String,
}

impl DeskControl {
    pub fn eligible(&self) -> bool {
        self.enabled
            && !self.editable
            && !self.password
            && self.bounds.w > 0.0
            && self.bounds.h > 0.0
            && !self.name.trim().is_empty()
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeskSnapshot {
    pub backend: String,
    pub available: bool,
    pub note: String,
    pub controls: Vec<DeskControl>,
}

/// One native accessibility backend per OS; mock in tests.
pub trait AccessibilityBackend {
    fn name(&self) -> &'static str;
    fn snapshot(&self) -> DeskSnapshot;
    /// Invoke one control by id. `expected` is the bounds the user approved;
    /// drift beyond tolerance refuses instead of acting on a moved target.
    fn invoke(&self, id: &str, name: &str, role: &str, window_id: &str, expected: &Bounds) -> Result<String, String>;
}

pub fn drifted(a: &Bounds, b: &Bounds, tolerance_px: f64) -> bool {
    (a.x - b.x).abs() > tolerance_px
        || (a.y - b.y).abs() > tolerance_px
        || (a.w - b.w).abs() > tolerance_px
        || (a.h - b.h).abs() > tolerance_px
}

/// Shared invoke guard every backend runs before touching the OS.
pub fn guard_invoke(controls: &[DeskControl], id: &str, name: &str, role: &str, window_id: &str, expected: &Bounds) -> Result<DeskControl, String> {
    if ![expected.x, expected.y, expected.w, expected.h].iter().all(|v| v.is_finite()) {
        return Err("invalid target bounds; nothing happened".into());
    }
    let control = controls
        .iter()
        .find(|c| c.id == id)
        .ok_or_else(|| "control no longer present; nothing happened".to_string())?;
    // Approval is bound to identity, not just position: a same-rect swap
    // (Cancel -> Delete) must refuse, never invoke the unapproved control.
    if control.name != name || control.role != role || control.window_id != window_id {
        return Err("target changed since approval; nothing happened".into());
    }
    if !control.eligible() || !control.invokable {
        return Err("control is not an eligible target; nothing happened".into());
    }
    if drifted(&control.bounds, expected, 24.0) {
        return Err("target moved since approval; nothing happened".into());
    }
    Ok(control.clone())
}

#[cfg(test)]
pub struct MockBackend {
    pub controls: Vec<DeskControl>,
}

#[cfg(test)]
impl AccessibilityBackend for MockBackend {
    fn name(&self) -> &'static str {
        "mock"
    }
    fn snapshot(&self) -> DeskSnapshot {
        DeskSnapshot {
            backend: self.name().into(),
            available: true,
            note: "mock accessibility tree".into(),
            controls: self.controls.clone(),
        }
    }
    fn invoke(&self, id: &str, name: &str, role: &str, window_id: &str, expected: &Bounds) -> Result<String, String> {
        let control = guard_invoke(&self.controls, id, name, role, window_id, expected)?;
        Ok(format!("invoked {}", control.name))
    }
}

#[cfg(windows)]
mod native {
    use super::*;
    use windows::core::Interface;
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Accessibility::{
        CUIAutomation, IUIAutomation, IUIAutomationElement, IUIAutomationInvokePattern,
        TreeScope_Subtree, UIA_InvokePatternId,
    };
    use windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow;

    pub struct NativeBackend;

    fn automation() -> Result<IUIAutomation, String> {
        unsafe {
            // Already-initialized is fine; UIA needs an apartment on this thread.
            let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
            CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)
                .map_err(|e| format!("UI Automation unavailable: {e}"))
        }
    }

    fn role_name(control_type: i32) -> String {
        match control_type {
            50000 => "button",
            50004 => "edit",
            50005 => "link",
            50007 => "list-item",
            50011 => "menu-item",
            50020 => "text",
            50032 => "window",
            _ => "control",
        }
        .into()
    }

    fn convert(el: &IUIAutomationElement, index: usize, window_id: &str) -> Option<DeskControl> {
        unsafe {
            let password = el.CurrentIsPassword().map(|b| b.as_bool()).unwrap_or(true);
            let control_type_pre = el.CurrentControlType().ok()?.0;
            let editable = matches!(control_type_pre, 50003 | 50004 | 50030);
            let name = if password || editable {
                String::new() // never expose typed-field names/content to JS
            } else {
                el.CurrentName().ok()?.to_string()
            };
            let rect = el.CurrentBoundingRectangle().ok()?;
            let control_type = el.CurrentControlType().ok()?.0;
            let invokable = el
                .GetCurrentPattern(UIA_InvokePatternId)
                .map(|p| p.cast::<IUIAutomationInvokePattern>().is_ok())
                .unwrap_or(false);
            Some(DeskControl {
                id: format!("uia-{index}"),
                name,
                role: role_name(control_type),
                bounds: Bounds {
                    x: rect.left as f64,
                    y: rect.top as f64,
                    w: (rect.right - rect.left) as f64,
                    h: (rect.bottom - rect.top) as f64,
                },
                enabled: el.CurrentIsEnabled().map(|b| b.as_bool()).unwrap_or(false),
                editable,
                password,
                invokable,
                window_id: window_id.into(),
            })
        }
    }

    fn elements() -> Result<Vec<(DeskControl, IUIAutomationElement)>, String> {
        let auto = automation()?;
        unsafe {
            let hwnd = GetForegroundWindow();
            let root = auto
                .ElementFromHandle(hwnd)
                .map_err(|e| format!("no foreground window element: {e}"))?;
            let window_id = format!("hwnd-{}", hwnd.0 as usize);
            let condition = auto
                .CreateTrueCondition()
                .map_err(|e| format!("UI Automation condition failed: {e}"))?;
            let all = root
                .FindAll(TreeScope_Subtree, &condition)
                .map_err(|e| format!("accessibility tree read failed: {e}"))?;
            let len = all.Length().unwrap_or(0).min(300);
            let mut out = Vec::new();
            for i in 0..len {
                if let Ok(el) = all.GetElement(i) {
                    if let Some(control) = convert(&el, i as usize, &window_id) {
                        out.push((control, el));
                    }
                }
            }
            Ok(out)
        }
    }

    impl AccessibilityBackend for NativeBackend {
        fn name(&self) -> &'static str {
            "windows-uia"
        }
        fn snapshot(&self) -> DeskSnapshot {
            match elements() {
                Ok(pairs) => DeskSnapshot {
                    backend: self.name().into(),
                    available: true,
                    note: "foreground window accessibility tree".into(),
                    controls: pairs.into_iter().map(|(c, _)| c).collect(),
                },
                Err(note) => DeskSnapshot {
                    backend: self.name().into(),
                    available: false,
                    note,
                    controls: Vec::new(),
                },
            }
        }
        fn invoke(&self, id: &str, name: &str, role: &str, window_id: &str, expected: &Bounds) -> Result<String, String> {
            let pairs = elements()?;
            let controls: Vec<DeskControl> = pairs.iter().map(|(c, _)| c.clone()).collect();
            let control = guard_invoke(&controls, id, name, role, window_id, expected)?;
            let (_, el) = pairs
                .into_iter()
                .find(|(c, _)| c.id == id)
                .ok_or("control vanished; nothing happened")?;
            unsafe {
                let pattern = el
                    .GetCurrentPattern(UIA_InvokePatternId)
                    .and_then(|p| p.cast::<IUIAutomationInvokePattern>())
                    .map_err(|_| "no invoke pattern; use approved click-centre".to_string())?;
                pattern
                    .Invoke()
                    .map_err(|e| format!("invoke failed, not retried: {e}"))?;
            }
            Ok(format!("invoked {}", control.name))
        }
    }
}

#[cfg(target_os = "linux")]
mod native {
    use super::*;

    pub struct NativeBackend;

    fn atspi_present() -> bool {
        std::env::var_os("DBUS_SESSION_BUS_ADDRESS").is_some()
            && std::process::Command::new("busctl")
                .args(["--user", "status", "org.a11y.Bus"])
                .output()
                .map(|o| o.status.success())
                .unwrap_or(false)
    }

    impl AccessibilityBackend for NativeBackend {
        fn name(&self) -> &'static str {
            "linux-atspi"
        }
        fn snapshot(&self) -> DeskSnapshot {
            let present = atspi_present();
            DeskSnapshot {
                backend: self.name().into(),
                available: false,
                note: if present {
                    "AT-SPI bus present; tree walk not wired yet, screenshot fallback applies".into()
                } else {
                    "AT-SPI accessibility bus not running; screenshot fallback applies".into()
                },
                controls: Vec::new(),
            }
        }
        fn invoke(&self, id: &str, name: &str, role: &str, window_id: &str, expected: &Bounds) -> Result<String, String> {
            // Guard first (identity/eligibility/drift), then honest refusal:
            // AT-SPI tree walk is not wired yet, so snapshot is empty and
            // this always refuses before any action.
            let snap = self.snapshot();
            guard_invoke(&snap.controls, id, name, role, window_id, expected)?;
            Err("AT-SPI invoke not wired yet; nothing happened".into())
        }
    }
}

#[cfg(not(any(windows, target_os = "linux")))]
mod native {
    use super::*;

    pub struct NativeBackend;

    impl AccessibilityBackend for NativeBackend {
        fn name(&self) -> &'static str {
            "unsupported"
        }
        fn snapshot(&self) -> DeskSnapshot {
            DeskSnapshot {
                backend: self.name().into(),
                available: false,
                note: "no native accessibility backend on this platform".into(),
                controls: Vec::new(),
            }
        }
        fn invoke(&self, _id: &str, _name: &str, _role: &str, _window_id: &str, _expected: &Bounds) -> Result<String, String> {
            Err("no native accessibility backend; nothing happened".into())
        }
    }
}

#[tauri::command]
pub async fn desk_snapshot() -> DeskSnapshot {
    tauri::async_runtime::spawn_blocking(|| native::NativeBackend.snapshot())
        .await
        .unwrap_or_else(|_| DeskSnapshot {
            backend: "unavailable".into(),
            available: false,
            note: "snapshot task failed; nothing happened".into(),
            controls: Vec::new(),
        })
}

/// Two independent approvals: pill confirm (`approve`) AND the native HUD
/// gate (`kevo_approval::ask`, 60 s deny), so JS alone can never click.
/// Identity (name/role/window) is re-verified natively before acting.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn desk_invoke(
    app: tauri::AppHandle,
    id: String,
    approve: bool,
    name: String,
    role: String,
    window_id: String,
    x: f64,
    y: f64,
    w: f64,
    h: f64,
) -> Result<String, String> {
    if !approve {
        return Err("not approved; nothing happened".into());
    }
    let summary = format!("Desk: invoke \u{201c}{name}\u{201d} ({role}) in the foreground window?");
    if !crate::kevo_approval::ask(&app, "desk-invoke", &summary).await {
        return Err("not approved on the HUD card; nothing happened".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        native::NativeBackend.invoke(&id, &name, &role, &window_id, &Bounds { x, y, w, h })
    })
    .await
    .map_err(|e| format!("invoke task failed, not retried: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn control(id: &str, name: &str) -> DeskControl {
        DeskControl {
            id: id.into(),
            name: name.into(),
            role: "button".into(),
            bounds: Bounds { x: 10.0, y: 10.0, w: 80.0, h: 30.0 },
            enabled: true,
            editable: false,
            password: false,
            invokable: true,
            window_id: "w1".into(),
        }
    }

    #[test]
    fn mock_tree_invoke_and_guards() {
        let mut password = control("pw", "Password");
        password.password = true;
        password.editable = true;
        let backend = MockBackend { controls: vec![control("search", "Search"), password] };
        let snap = backend.snapshot();
        assert!(snap.available && snap.controls.len() == 2);
        let bounds = Bounds { x: 10.0, y: 10.0, w: 80.0, h: 30.0 };
        assert_eq!(backend.invoke("search", "Search", "button", "w1", &bounds).unwrap(), "invoked Search");
        assert!(backend.invoke("pw", "", "button", "w1", &bounds).is_err());
        assert!(backend.invoke("gone", "Gone", "button", "w1", &bounds).is_err());
        let moved = Bounds { x: 300.0, ..bounds.clone() };
        assert!(backend.invoke("search", "Search", "button", "w1", &moved).is_err());
        // Same-rect identity swap refuses.
        assert!(backend.invoke("search", "Delete", "button", "w1", &bounds).is_err());
        assert!(backend.invoke("search", "Search", "button", "other", &bounds).is_err());
    }

    #[test]
    fn drift_tolerance() {
        let a = Bounds { x: 0.0, y: 0.0, w: 10.0, h: 10.0 };
        assert!(!drifted(&a, &Bounds { x: 10.0, ..a.clone() }, 24.0));
        assert!(drifted(&a, &Bounds { x: 100.0, ..a }, 24.0));
    }
}
