// AnF for Windows — app wiring and the commands the island calls.

mod actions;
mod companion;
mod screen_help;
mod desk;
mod computer_use;
mod addons;
mod updates;
mod ai;
mod ai_tiers;
mod anf_vault_bridge;
mod audio_native;
mod video_native;
mod music_native;
mod claude;
mod local_ai;
mod model_download;
mod offline_library;
mod projects;
mod vault;
mod hashing;
mod sync_data;
mod local_link;
mod reader;
mod workspace;
mod book;
mod document_formats;
mod web_search;
mod ocr_endpoint;
mod safe_fetch;
mod reading_feeds;
mod browser_privacy;
mod koreader_sync;
mod subsonic;
mod workspace_commands;
use workspace_commands::*;
mod files;
mod hooks;
mod integrations;
mod island;
// Public: the gate has no caller until Phase 5's actions, and pub keeps it from reading as dead code.
pub mod kevo_approval;
mod kevo_float;
mod kevo_hud;
mod kevo_system;
mod debloat;
mod kevo_ears;
pub mod kevo_autotest;
pub mod kevo_memory;
pub mod kevo_schedule;
mod log;
mod pipe;
mod platform;
mod secrets;
mod settings;
mod tray;

use std::process::Command;
use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

use ai::Chat;
use claude::{ChatContext, ChatReply};
use files::DroppedFile;
use hooks::{HookPreview, HookStatus};
use island::{PollGate, ScreenInfo};
use pipe::Pending;
use settings::Settings;

pub struct Shared {
    pub settings: Mutex<Settings>,
    pub gate: Arc<PollGate>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BootInfo {
    settings: Settings,
    screen: ScreenInfo,
    version: String,
    hook_path: String,
    /// False where the OS has no global cursor (Wayland): the page then reports
    /// the cursor from its own mouse events.
    cursor_poll: bool,
}

#[tauri::command]
fn boot(app: AppHandle, shared: State<Shared>) -> BootInfo {
    let mut settings = shared.settings.lock().unwrap().clone();
    // The real state of ~/.claude/settings.json wins over whatever we stored.
    settings.hooks_installed = hooks::status().installed;
    let screen = island::screen_info(&app, &settings.screen);
    BootInfo {
        settings,
        screen,
        version: env!("CARGO_PKG_VERSION").to_string(),
        hook_path: settings::hook_exe_path().to_string_lossy().to_string(),
        cursor_poll: platform::CURSOR_POLL,
    }
}

#[tauri::command]
fn save_settings(app: AppHandle, shared: State<Shared>, settings: Settings) {
    let (screen_changed, autostart_changed) = {
        let mut current = shared.settings.lock().unwrap();
        let screen_changed = current.screen != settings.screen;
        let autostart_changed = current.autostart != settings.autostart;
        *current = settings.clone();
        (screen_changed, autostart_changed)
    };
    if let Err(err) = settings::save(&settings) {
        eprintln!("[coucou] could not save settings: {err}");
    }
    if autostart_changed {
        let manager = app.autolaunch();
        let result = if settings.autostart {
            manager.enable()
        } else {
            manager.disable()
        };
        if let Err(err) = result {
            eprintln!("[coucou] autostart: {err}");
        }
    }
    if screen_changed {
        let collapsed = shared.gate.collapsed.load(Ordering::Relaxed);
        island::apply_geometry(&app, &settings.screen, collapsed);
    }
    // Keep the other window in step (island ⇄ settings window).
    let _ = app.emit("settings-changed", settings);
}

/// Hidden island → shrink the window to the invisible wake strip and park the
/// cursor poll; anything else → full panel and 60 Hz polling.
#[tauri::command]
fn set_collapsed(app: AppHandle, shared: State<Shared>, collapsed: bool) {
    let pref = shared.settings.lock().unwrap().screen.clone();
    shared.gate.collapsed.store(collapsed, Ordering::Relaxed);
    island::apply_geometry(&app, &pref, collapsed);
    // Stop the cursor poll first so no in-flight tick can undo what follows.
    shared.gate.set_active(!collapsed);
    // The wake strip must always take the mouse, and a resize invalidates the flag.
    island::refresh_click_through(&app, &shared.gate);
}

/// The front end pushes the island shape; Rust decides click-through from it.
#[tauri::command]
fn set_island_rect(app: AppHandle, shared: State<Shared>, x: f64, y: f64, width: f64, height: f64) {
    shared.gate.set_rect(island::IslandRect {
        x,
        y,
        w: width,
        h: height,
    });
    // Without the cursor poll the input region is the click-through: it follows the island.
    if !platform::CURSOR_POLL {
        island::refresh_click_through(&app, &shared.gate);
    }
}

#[tauri::command]
fn focus_window(app: AppHandle, focused: bool) {
    let Some(win) = island::window(&app) else {
        return;
    };
    platform::set_activating(&win, focused);
    if focused {
        let _ = win.set_focus();
    }
}

#[tauri::command]
fn reposition(app: AppHandle, shared: State<Shared>) {
    let pref = shared.settings.lock().unwrap().screen.clone();
    let collapsed = shared.gate.collapsed.load(Ordering::Relaxed);
    island::apply_geometry(&app, &pref, collapsed);
}

#[tauri::command]
fn open_url(url: String) {
    // Web links, plus the dedicated apps email fallback from Settings
    // (alwaysnforeverapps@gmail.com) — no other mailto or scheme.
    if !(url.starts_with("http://")
        || url.starts_with("https://")
        || url == "mailto:alwaysnforeverapps@gmail.com"
        || url.starts_with("mailto:alwaysnforeverapps@gmail.com?"))
    {
        return;
    }
    let _ = platform::open_url(&url);
}

#[tauri::command]
fn open_spotify() -> String {
    platform::open_spotify().to_string()
}

/// "Open terminal" opens the working folder in VS Code when `code` is on PATH,
/// and falls back to the file manager otherwise.
#[tauri::command]
fn open_in_vscode(path: Option<String>) -> bool {
    // No shell anywhere near this. The path is a project folder chosen by
    // whoever is using Claude Code, and a shell would happily read `&`, `^`, `%`
    // or `$` in a folder name as syntax. Finding the launcher ourselves and
    // handing the path over as a separate argument keeps it a path.
    let path = path.filter(|p| !p.is_empty());
    // It arrives in a hook payload: only an existing folder, given by its full
    // path, goes any further. `code` would read `--something` as an option, and
    // xdg-open would launch a file with whatever handles its type.
    if let Some(p) = path.as_deref() {
        let p = std::path::Path::new(p);
        if !(p.is_absolute() && p.is_dir()) {
            return false;
        }
    }
    if let Some(code) = platform::find_on_path("code") {
        let mut cmd = Command::new(code);
        if let Some(p) = path.as_deref() {
            cmd.arg(p);
        }
        if platform::no_console(&mut cmd).spawn().is_ok() {
            return true;
        }
    }
    if let Some(p) = path.as_deref() {
        platform::reveal_folder(p);
    }
    false
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

/// Tray → Pause. Paused means paused: the pollers stop talking to the network,
/// not just the island stopping showing things.
#[tauri::command]
fn set_paused(paused: bool) {
    integrations::set_paused(paused);
}

// ── Claude Code hooks ─────────────────────────────────────────────────────────

#[tauri::command]
fn hooks_status() -> HookStatus {
    hooks::status()
}

/// Returns the diff the user has to look at before anything is written.
#[tauri::command]
fn hooks_preview(install: bool) -> Result<HookPreview, String> {
    hooks::preview(install)
}

/// Only ever called from an explicit click in the settings window.
#[tauri::command]
fn hooks_apply(
    app: AppHandle,
    shared: State<Shared>,
    install: bool,
    fingerprint: String,
) -> Result<String, String> {
    // The fingerprint comes from the preview the user actually looked at, so a
    // settings.json that changed in between is refused rather than overwritten.
    let backup = hooks::write(install, &fingerprint)?;
    let updated = {
        let mut current = shared.settings.lock().unwrap();
        current.hooks_installed = install;
        let _ = settings::save(&current);
        current.clone()
    };
    let _ = app.emit("settings-changed", updated);
    Ok(backup)
}

#[tauri::command]
fn approval_decision(app: AppHandle, request_id: String, decision: String) {
    pipe::answer(&app, &request_id, &decision);
}

/// The island has the card on screen, so the long wait for a human may begin.
/// Until this arrives the relay only waits a few hundred milliseconds, which is
/// what stops a paused or unresponsive island from freezing Claude Code.
#[tauri::command]
fn approval_ack(app: AppHandle, request_id: String) {
    pipe::acknowledge(&app, &request_id);
}

/// Nobody can act on this request — the island is paused, or another card is
/// already up. Claude Code falls back to asking in the terminal immediately.
#[tauri::command]
fn approval_decline(app: AppHandle, request_id: String) {
    pipe::decline(&app, &request_id);
}

// ── Chat, files and secrets ───────────────────────────────────────────────────

/// One chat turn. The API key and any file bytes stay on the Rust side.
#[tauri::command]
async fn chat_send(
    shared: State<'_, Shared>,
    chat: State<'_, Chat>,
    query: String,
    context: Option<ChatContext>,
) -> Result<ChatReply, String> {
    let settings = shared.settings.lock().unwrap().clone();
    ai::send(&chat, &settings, query, context).await
}

#[tauri::command]
async fn chat_reset(chat: State<'_, Chat>) -> Result<(), String> {
    chat.reset().await;
    Ok(())
}

/// Copies a dropped file into the inbox and reports its name back.
#[tauri::command]
fn ingest_file(path: String) -> Result<DroppedFile, String> {
    files::ingest(&path)
}

/// A file dropped on the island page. WebView2 hands the page the file's
/// contents, not its path, so the bytes come over as the raw request body and
/// the name (URI-encoded) in a header.
#[tauri::command]
fn ingest_bytes(request: tauri::ipc::Request<'_>) -> Result<DroppedFile, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected the file's contents.".into());
    };
    let name = request
        .headers()
        .get("x-file-name")
        .and_then(|v| v.to_str().ok())
        .map(files::percent_decode)
        .unwrap_or_else(|| "file".into());
    files::ingest_bytes(&name, bytes)
}

/// The island may only ask whether a key exists — never read it.
#[tauri::command]
fn secret_present(key: String) -> bool {
    secrets::present(&key)
}

#[tauri::command]
fn secret_set(key: String, value: String) -> Result<(), String> {
    secrets::set(&key, &value)
}

#[tauri::command]
fn secret_clear(key: String) -> Result<(), String> {
    secrets::clear(&key)
}

/// Tier 2 cloud ask; the key stays native (see ai_tiers.rs).
#[tauri::command]
async fn ai_tier_ask(provider: String, prompt: String, sensitivity: String) -> Result<String, String> {
    ai_tiers::ask(provider, prompt, sensitivity).await
}

#[tauri::command]
fn ai_tier_config_set(config: String) -> Result<(), String> {
    ai_tiers::config_set(config)
}

/// Opens the configured n8n instance — the URL lives in the Credential Manager.
#[tauri::command]
fn open_n8n() {
    if let Some(url) = secrets::get("n8n-url") {
        open_url(url);
    }
}

/// Refresh buttons in the integration cards.
#[tauri::command]
async fn refresh_integration(app: AppHandle, id: String) {
    integrations::poll_once(app, &id).await;
}

/// Lets the island write to the same log as the Rust side.
#[tauri::command]
fn log_line(message: String) {
    log::line(format!("ui  {message}"));
}

// ── Settings window ───────────────────────────────────────────────────────────

/// WebView2 allows exactly one browser environment per app, and its options are
/// fixed by whichever webview is created first. Every window must therefore ask
/// for the *same* arguments as the island (see `additionalBrowserArgs` in
/// tauri.conf.json) — a mismatch makes the second window come up blank, with no
/// error anywhere.
/// Injected into every frame of the workspace window; it acts only inside
/// YouTube player frames, where it keeps ads from playing (see the script).
const MEDIA_AD_SHIELD: &str = include_str!("media_ad_shield.js");

const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required";

/// In a dev build the pages are served by Vite, so the second window needs the
/// absolute dev URL; a bundled build resolves it inside the app bundle.
fn settings_page_url(app: &AppHandle) -> WebviewUrl {
    #[cfg(dev)]
    if let Some(mut base) = app.config().build.dev_url.clone().filter(|_| std::env::var("TAURI_DEV").is_ok()) {
        base.set_path("/settings.html");
        return WebviewUrl::External(base);
    }
    let _ = app;
    WebviewUrl::App("settings.html".into())
}

/// Create all windows at startup with one matching WebView2 profile and options.
/// Settings is kept hidden until requested, and closing it only hides it.
fn create_settings_window(app: &AppHandle) {
    let url = settings_page_url(app);
    match WebviewWindowBuilder::new(app, "settings", url)
        .additional_browser_args(BROWSER_ARGS)
        .data_directory(settings::local_dir().join("webview-v014"))
        .title("Settings — AnF")
        .inner_size(560.0, 680.0)
        .min_inner_size(460.0, 480.0)
        .resizable(true)
        .visible(false)
        .center()
        .build()
    {
        Ok(win) => {
            // Closing it must only hide it, or it could never be reopened.
            let hidden = win.clone();
            win.on_window_event(move |event| {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = hidden.hide();
                }
            });
        }
        Err(err) => log::line(format!("settings window failed: {err}")),
    }
}

pub fn show_settings_window(app: &AppHandle) {
    let Some(win) = app.get_webview_window("settings") else {
        log::line("settings window missing");
        return;
    };
    let _ = win.unminimize();
    let _ = win.show();
    let _ = win.set_focus();
}

#[tauri::command]
fn open_settings_window(app: AppHandle) {
    show_settings_window(&app);
}

pub fn show_workspace_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("workspace") {
        let _ = win.unminimize();
        let _ = win.show();
        #[cfg(windows)]
        platform::recover_workspace_placement(&win);
        let _ = win.set_focus();
    }
}

#[tauri::command]
fn open_workspace_window(app: AppHandle) {
    show_workspace_window(&app);
}

#[tauri::command]
fn workspace_save(title: String, text: String, format: String) -> Result<String, String> {
    workspace::save_document(&title, &text, &format)
}
#[tauri::command]
fn workspace_launch(app: String) -> Result<(), String> {
    workspace::launch(&app)
}
pub fn run() {
    platform::prepare_environment();
    let loaded = settings::load();
    let gate = Arc::new(PollGate::new());

    log::line(format!(
        "--- AnF {} preparing Windows workspace ---",
        env!("CARGO_PKG_VERSION")
    ));
    let built = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            show_workspace_window(app);
            let _ = app.emit_to(island::WINDOW_LABEL, "tray", "open".to_string());
        }))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            None,
        ))
        .manage(Shared {
            settings: Mutex::new(loaded.clone()),
            gate: gate.clone(),
        })
        .manage(Pending::default())
        .manage(Chat::default())
        .manage(Jobs::default())
        .manage(KevoTurn::default())
        .manage(kevo_hud::KevoHud::default())
        .manage(kevo_approval::Approvals::default())
        .manage(projects::Store::default())
        .manage(local_link::Host::default())
        .manage(actions::Plans::default())
        .manage(audio_native::AudioJobs::default())
        .manage(audio_native::AudioEditState::default())
        .manage(audio_native::AudioQueueState::default())
        .manage(audio_native::AudioMediaSession::default())
        .manage(model_download::Downloads::default())
        .manage(offline_library::PackDownloads::default())
        .manage(safe_fetch::command::RadioStreams::default())
        .invoke_handler(tauri::generate_handler![
            companion::companion_open,companion::companion_close,companion::companion_compact,companion::companion_key,companion::companion_expand,screen_help::screen_help_capture,screen_help::screen_help_ask,desk::desk_snapshot,desk::desk_invoke,computer_use::computer_use_perform,computer_use::computer_use_grant,computer_use::computer_use_revoke,computer_use::computer_use_stop,computer_use::computer_use_resume,computer_use::computer_use_reset,computer_use::computer_use_set_auto_approve,
            addons::addons_registry,addons::addons_install,addons::addons_list,addons::addons_read,addons::addons_remove,updates::update_check,updates::update_download,updates::update_download_cancel,updates::update_open_installer,
            model_download::local_ai_models,model_download::local_ai_download,model_download::local_ai_download_cancel,
            offline_library::offline_library_download,offline_library::offline_library_download_cancel,offline_library::offline_library_status,offline_library::offline_library_folder_info,offline_library::offline_library_verify,offline_library::offline_library_write_kit,
            audio_native::audio_convert,audio_native::audio_conversion_cancel,audio_native::audio_detect_silence,audio_native::audio_analyze_loudness,audio_native::audio_crossfade_curve,audio_native::audio_region_apply,audio_native::audio_region_undo,audio_native::audio_region_redo,audio_native::audio_queue_push,audio_native::audio_queue_next,audio_native::audio_queue_prev,audio_native::audio_set_item_speed,audio_native::audio_get_item_speed,audio_native::audio_media_session_update,audio_native::audio_media_session_state,audio_native::audio_media_key_dispatch,audio_native::audio_list_presets,audio_native::audio_validate_batch_job,audio_native::audio_plan_gapless,audio_native::audio_audit_clipping,audio_native::audio_waveform_envelope,audio_native::audio_estimate_bpm,audio_native::audio_analyze_dc_offset,audio_native::audio_analyze_stereo_balance,audio_native::audio_preview_fade_envelope,audio_native::audio_pitch_to_rate,
            video_native::video_ffmpeg_status,video_native::video_export,video_native::video_export_cancel,
            music_native::music_available,music_native::music_open,music_native::music_hide,music_native::music_pause,music_native::music_control,
            safe_fetch::command::safe_fetch_text,safe_fetch::command::safe_fetch_audio,safe_fetch::command::safe_fetch_image,safe_fetch::command::safe_fetch_document,safe_fetch::command::radio_stream,safe_fetch::command::radio_stream_stop,
            reading_feeds::reading_feed_add,reading_feeds::reading_feed_list,reading_feeds::reading_feed_remove,reading_feeds::reading_feed_fetch,
            browser_privacy::browser_privacy_scan,browser_privacy::browser_privacy_apply,browser_privacy::browser_privacy_undo,browser_privacy::browser_privacy_open,
            koreader_sync::koreader_sync_request,
            subsonic::subsonic_search,subsonic::subsonic_stream,subsonic::subsonic_test,
            boot,
            save_settings,
            set_collapsed,
            set_island_rect,
            focus_window,
            reposition,
            open_url,
            open_spotify,
            open_in_vscode,
            quit_app,
            hooks_status,
            hooks_preview,
            hooks_apply,
            approval_decision,
            approval_ack,
            approval_decline,
            log_line,
            chat_send,
            chat_reset,
            ingest_file,
            ingest_bytes,
            secret_present,
            secret_set,
            secret_clear,
            ai_tier_ask,
            ai_tier_config_set,
            refresh_integration,
            open_n8n,
            open_settings_window,
            open_workspace_window,
            workspace_read_file,
            workspace_read_web,
            workspace_search_web,
            workspace_save,
            workspace_launch,
            workspace_ask,
            kevo_ask,
            kevo_cancel,
            kevo_preload_model,
            kevo_float::kevo_float_open,kevo_float::kevo_float_close,kevo_float::kevo_float_resize,kevo_float::kevo_float_compact,
            kevo_hud::kevo_hud_set,
            kevo_hud::kevo_hud_set_badge,
            kevo_approval::kevo_hud_answer,
            kevo_memory::kevo_memory_remember_fact,
            kevo_memory::kevo_memory_list_facts,
            kevo_memory::kevo_memory_delete_fact,
            kevo_memory::kevo_memory_clear_facts,
            kevo_memory::kevo_memory_load_history,
            kevo_memory::kevo_memory_save_turn,
            kevo_memory::kevo_memory_clear_history,
            kevo_memory::kevo_barge_in_interrupt,
            kevo_memory::kevo_barge_in_epoch,
            kevo_memory::kevo_resolve_routine,
            kevo_memory::kevo_resolve_anaphora,
            kevo_memory::kevo_match_intent,
            kevo_memory::kevo_plan_selection_action,
            kevo_memory::kevo_record_voice_timing,
            kevo_memory::kevo_search_commands,
            kevo_memory::kevo_push_context_entity,
            kevo_memory::kevo_resolve_contextual_utterance,
            kevo_memory::kevo_detect_shortcut_conflicts,
            kevo_memory::kevo_memory_recall,
            kevo_memory::kevo_list_routine_presets,
            kevo_schedule::kevo_schedule_create_reminder,
            kevo_schedule::kevo_schedule_list_reminders,
            kevo_schedule::kevo_schedule_cancel_reminder,
            kevo_schedule::kevo_schedule_clear_reminders,
            kevo_schedule::kevo_schedule_check_due,
            kevo_schedule::kevo_schedule_trigger_alert,
            kevo_schedule::kevo_schedule_snooze_reminder,
            log::kevo_log_append,log::kevo_log_save,log::kevo_log_open_folder,
            workspace_begin,
            workspace_cancel,
            workspace_save_project,
            workspace_vault_versions,workspace_vault_restore,workspace_vault_status,
            workspace_vault_enable,
            workspace_vault_recovery_key,
            workspace_vault_recover,
            workspace_export_pack,
            workspace_restore_pack,
            local_link::link_start,
            local_link::link_stop,
            local_link::link_address,
            local_link::link_status,
            // shell_exec and app_control stay unregistered: any script in an AnF window could call them to run
            // arbitrary commands without a prompt. Re-add only behind an explicit per-command confirmation.
            kevo_system::system_stats,
            kevo_system::battery_status_snapshot,
            kevo_system::diagnostics,
            kevo_system::open_installed_app,
            kevo_system::kevo_hardware_profile,
            debloat::debloat_read,
            debloat::debloat_write,
            debloat::debloat_apps,
            debloat::debloat_remove_app,
            debloat::debloat_restart_explorer,
            debloat::debloat_restore_point,
            kevo_ears::kevo_ears_start,
            kevo_ears::kevo_ears_stop,
            kevo_ears::kevo_ears_mute,
            kevo_ears::kevo_ears_push_reference,
            kevo_ears::kevo_ears_clear_reference,
            kevo_ears::kevo_ears_status,
            kevo_ears::kevo_ears_models_installed,
            kevo_ears::kevo_ears_install_models,kevo_ears::kevo_ears_install_cancel,
            workspace_load_project,
            workspace_list_projects,
            anf_vault_bridge::workspace_related_notes,
            anf_vault_bridge::workspace_vault_health,
            anf_vault_bridge::workspace_note_backlinks,
            anf_vault_bridge::workspace_vault_tags,
            anf_vault_bridge::workspace_broken_wiki_links,
            anf_vault_bridge::workspace_note_reading_stats,
            workspace_preview_action,
            workspace_apply_action,
            workspace_diagnostics,
            workspace_self_test,
            start_ocr_service,
            ocr_status,
            ocr_request,
            ocr_configure_external,
            set_paused,
            kevo_autotest::is_kevo_selftest,
            kevo_autotest::kevo_selftest_get_clips,
            kevo_autotest::kevo_selftest_read_clip,
            kevo_autotest::kevo_selftest_save_result,
            kevo_autotest::kevo_graphics_card,
            kevo_autotest::kevo_model_device,
            kevo_autotest::kevo_measure_idle_cpu,
            kevo_autotest::kevo_autotest_check_now,
        ])
        .setup(move |app| {
            let handle = app.handle().clone();
            let is_selftest = kevo_autotest::is_kevo_selftest();
            let installed_ai = if is_selftest {
                let installed = settings::local_dir().join("local-ai");
                if installed.join("model.gguf").is_file()
                    || installed.join("DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic.Q4_K_M.gguf").is_file()
                    || crate::model_download::any_verified()
                {
                    Some(installed)
                } else {
                    None
                }
            } else {
                None
            };
            let resource = app.path().resource_dir().ok().map(|p| p.join("local-ai"));
            let portable = std::env::current_exe()
                .ok()
                .and_then(|p| p.parent().map(|p| p.join("local-ai")));
            if let Some(installed) = installed_ai {
                app.state::<Chat>().local.configure(installed);
            } else if let Some(resource) = resource.filter(|p| p.join(if cfg!(windows) { "llama-server.exe" } else { "llama-server" }).is_file()) {
                app.state::<Chat>().local.configure(resource);
            } else if let Some(path) = portable {
                app.state::<Chat>().local.configure(path);
            }
            log::line("creating workspace window");
            let mut workspace_url = settings_page_url(&handle);
            match &mut workspace_url {
                WebviewUrl::App(path) => *path = "workspace.html".into(),
                WebviewUrl::External(url) => url.set_path("/workspace.html"),
                _ => {}
            }
            let win = WebviewWindowBuilder::new(&handle, "workspace", workspace_url)
                .additional_browser_args(BROWSER_ARGS)
                // Ad blocking for media the Music Hub embeds (YouTube player frames); always on.
                .initialization_script_for_all_frames(MEDIA_AD_SHIELD)
                .data_directory(settings::local_dir().join("webview-v014"))
                .title("Workspace — AnF")
                .inner_size(820.0, 760.0)
                .min_inner_size(600.0, 500.0)
                .visible(true)
                .center()
                .build();
            let win = match win {
                Ok(win) => win,
                Err(error) => {
                    // Returning Err here makes Tauri panic inside its setup hook.
                    startup_error(&error.to_string());
                    app.handle().exit(1);
                    return Ok(());
                }
            };
            let hidden = win.clone();
            win.on_window_event(move |event| {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = hidden.hide();
                }
            });

            log::line("workspace created; creating settings window");
            create_settings_window(&handle);
            log::line("creating island window");
            let island_result =
                WebviewWindowBuilder::from_config(&handle, &app.config().app.windows[0]).and_then(
                    |builder| {
                        builder
                            .additional_browser_args(BROWSER_ARGS)
                            .data_directory(settings::local_dir().join("webview-v014"))
                            .build()
                    },
                );
            if let Err(error) = island_result {
                log::line(format!(
                    "island unavailable; workspace remains open: {error}"
                ));
            }
            if let Err(error) = tray::build(&handle) {
                log::line(format!("tray unavailable; workspace remains open: {error}"));
            }
            platform::keep_topmost(&handle);

            if let Some(win) = island::window(&handle) {
                platform::make_non_activating(&win);
                island::apply_geometry(&handle, &loaded.screen, false);
                let _ = win.show();
            }
            gate.collapsed.store(false, Ordering::Relaxed);
            // Nothing drawn yet, so nothing takes the mouse until the page
            // reports the island's shape.
            if !platform::CURSOR_POLL {
                island::refresh_click_through(&handle, &gate);
            }
            if island::window(&handle).is_some() {
                gate.set_active(true);
                island::spawn_cursor_poll(handle.clone(), gate.clone());
                island::spawn_drop_zone_watch(handle.clone(), gate.clone());
            }

            log::line(format!(
                "--- AnF {} started ---",
                env!("CARGO_PKG_VERSION")
            ));
            hooks::ensure_hook_exe(&handle);
            pipe::start(handle.clone());
            integrations::start(handle.clone());
            kevo_autotest::spawn_autotest_loop(handle.clone());
            kevo_schedule::spawn_schedule_ticker(handle.clone());
            Ok(())
        })
        .build(tauri::generate_context!());
    match built {
        Ok(app) => app.run(|app, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                music_native::shutdown();
                app.state::<Chat>().local.shutdown();
            }
        }),
        Err(error) => startup_error(&error.to_string()),
    }
}

fn startup_error(error: &str) {
    let message=format!("AnF could not start: {error}\n\nDetails: {}\nTry opening AnF normally from File Explorer. If it still fails, close other AnF windows and repair Microsoft Edge WebView2 Runtime.",settings::local_dir().join("coucou.log").display());
    log::line(&message);
    #[cfg(windows)]
    unsafe {
        use windows::{
            core::HSTRING,
            Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK},
        };
        MessageBoxW(
            None,
            &HSTRING::from(message),
            &HSTRING::from("AnF startup"),
            MB_OK | MB_ICONERROR,
        );
    }
}
