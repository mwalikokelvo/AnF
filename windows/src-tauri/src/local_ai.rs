//! On-demand bundled CPU inference. Only loopback, authenticated, no cloud service.
use crate::platform;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    path::PathBuf,
    process::{Child, Command, Stdio},
    sync::Mutex,
};

struct Running {
    child: Child,
    /// OS handle tying the child's life to ours (Windows job object); 0 = none.
    guard: isize,
    url: String,
    key: String,
    profile: String,
    context: usize,
    /// Actual model file served (a fallback brain must be named honestly).
    model_file: String,
    load_mode: &'static str,
}
/// The offline pack is the engine (and OCR files); the model is downloaded separately, so it is not part of the check.
fn pack_available(path: &std::path::Path) -> bool {
    path.join(if cfg!(windows) { "llama-server.exe" } else { "llama-server" }).is_file()
}
/// A model `Engine::start` can load: the verified download, or a model file in the offline pack.
pub(crate) fn model_available(path: &std::path::Path) -> bool {
    path.join("model.gguf").is_file()
        || path.join("model-fast.gguf").is_file()
        || path.join("DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic.Q4_K_M.gguf").is_file()
        || path.join("models").join("DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic.Q4_K_M.gguf").is_file()
        || crate::model_download::any_verified()
}

/// Dynamically checks whether the host system has at least one Vulkan physical device available.
pub fn has_vulkan_device() -> bool {
    #[cfg(windows)]
    {
        extern "system" {
            fn LoadLibraryA(lpLibFileName: *const u8) -> *mut std::ffi::c_void;
            fn GetProcAddress(hModule: *mut std::ffi::c_void, lpProcName: *const u8) -> *mut std::ffi::c_void;
            fn FreeLibrary(hModule: *mut std::ffi::c_void) -> i32;
        }

        unsafe {
            let lib = LoadLibraryA(c"vulkan-1.dll".as_ptr() as *const u8);
            if lib.is_null() {
                return false;
            }

            type PfnVkCreateInstance = unsafe extern "system" fn(
                *const VkInstanceCreateInfo,
                *const std::ffi::c_void,
                *mut *mut std::ffi::c_void,
            ) -> i32;
            type PfnVkDestroyInstance = unsafe extern "system" fn(*mut std::ffi::c_void, *const std::ffi::c_void);
            type PfnVkEnumeratePhysicalDevices = unsafe extern "system" fn(
                *mut std::ffi::c_void,
                *mut u32,
                *mut *mut std::ffi::c_void,
            ) -> i32;

            #[repr(C)]
            struct VkApplicationInfo {
                s_type: u32,
                p_next: *const std::ffi::c_void,
                p_application_name: *const std::ffi::c_char,
                application_version: u32,
                p_engine_name: *const std::ffi::c_char,
                engine_version: u32,
                api_version: u32,
            }

            #[repr(C)]
            struct VkInstanceCreateInfo {
                s_type: u32,
                p_next: *const std::ffi::c_void,
                flags: u32,
                p_application_info: *const VkApplicationInfo,
                enabled_layer_count: u32,
                pp_enabled_layer_names: *const *const std::ffi::c_char,
                enabled_extension_count: u32,
                pp_enabled_extension_names: *const *const std::ffi::c_char,
            }

            let p_create = GetProcAddress(lib, c"vkCreateInstance".as_ptr() as *const u8);
            let p_destroy = GetProcAddress(lib, c"vkDestroyInstance".as_ptr() as *const u8);
            let p_enum = GetProcAddress(lib, c"vkEnumeratePhysicalDevices".as_ptr() as *const u8);

            if p_create.is_null() || p_destroy.is_null() || p_enum.is_null() {
                FreeLibrary(lib);
                return false;
            }

            let vk_create_instance: PfnVkCreateInstance = std::mem::transmute(p_create);
            let vk_destroy_instance: PfnVkDestroyInstance = std::mem::transmute(p_destroy);
            let vk_enum_physical_devices: PfnVkEnumeratePhysicalDevices = std::mem::transmute(p_enum);

            let app_info = VkApplicationInfo {
                s_type: 0,
                p_next: std::ptr::null(),
                p_application_name: c"AnF".as_ptr(),
                application_version: 1,
                p_engine_name: c"AnF".as_ptr(),
                engine_version: 1,
                api_version: 1 << 22,
            };

            let create_info = VkInstanceCreateInfo {
                s_type: 1,
                p_next: std::ptr::null(),
                flags: 0,
                p_application_info: &app_info,
                enabled_layer_count: 0,
                pp_enabled_layer_names: std::ptr::null(),
                enabled_extension_count: 0,
                pp_enabled_extension_names: std::ptr::null(),
            };

            let mut instance: *mut std::ffi::c_void = std::ptr::null_mut();
            let res = vk_create_instance(&create_info, std::ptr::null(), &mut instance);
            if res != 0 || instance.is_null() {
                FreeLibrary(lib);
                return false;
            }

            let mut device_count: u32 = 0;
            let enum_res = vk_enum_physical_devices(instance, &mut device_count, std::ptr::null_mut());
            vk_destroy_instance(instance, std::ptr::null());
            FreeLibrary(lib);

            enum_res == 0 && device_count > 0
        }
    }
    #[cfg(target_os = "linux")]
    {
        extern "C" {
            fn dlopen(filename: *const std::ffi::c_char, flag: std::ffi::c_int) -> *mut std::ffi::c_void;
            fn dlsym(handle: *mut std::ffi::c_void, symbol: *const std::ffi::c_char) -> *mut std::ffi::c_void;
            fn dlclose(handle: *mut std::ffi::c_void) -> std::ffi::c_int;
        }

        unsafe {
            let lib = dlopen(c"libvulkan.so.1".as_ptr(), 1);
            if lib.is_null() {
                return false;
            }

            type PfnVkCreateInstance = unsafe extern "C" fn(
                *const VkInstanceCreateInfo,
                *const std::ffi::c_void,
                *mut *mut std::ffi::c_void,
            ) -> i32;
            type PfnVkDestroyInstance = unsafe extern "C" fn(*mut std::ffi::c_void, *const std::ffi::c_void);
            type PfnVkEnumeratePhysicalDevices = unsafe extern "C" fn(
                *mut std::ffi::c_void,
                *mut u32,
                *mut *mut std::ffi::c_void,
            ) -> i32;

            #[repr(C)]
            struct VkApplicationInfo {
                s_type: u32,
                p_next: *const std::ffi::c_void,
                p_application_name: *const std::ffi::c_char,
                application_version: u32,
                p_engine_name: *const std::ffi::c_char,
                engine_version: u32,
                api_version: u32,
            }

            #[repr(C)]
            struct VkInstanceCreateInfo {
                s_type: u32,
                p_next: *const std::ffi::c_void,
                flags: u32,
                p_application_info: *const VkApplicationInfo,
                enabled_layer_count: u32,
                pp_enabled_layer_names: *const *const std::ffi::c_char,
                enabled_extension_count: u32,
                pp_enabled_extension_names: *const *const std::ffi::c_char,
            }

            let p_create = dlsym(lib, c"vkCreateInstance".as_ptr());
            let p_destroy = dlsym(lib, c"vkDestroyInstance".as_ptr());
            let p_enum = dlsym(lib, c"vkEnumeratePhysicalDevices".as_ptr());

            if p_create.is_null() || p_destroy.is_null() || p_enum.is_null() {
                dlclose(lib);
                return false;
            }

            let vk_create_instance: PfnVkCreateInstance = std::mem::transmute(p_create);
            let vk_destroy_instance: PfnVkDestroyInstance = std::mem::transmute(p_destroy);
            let vk_enum_physical_devices: PfnVkEnumeratePhysicalDevices = std::mem::transmute(p_enum);

            let app_info = VkApplicationInfo {
                s_type: 0,
                p_next: std::ptr::null(),
                p_application_name: c"AnF".as_ptr(),
                application_version: 1,
                p_engine_name: c"AnF".as_ptr(),
                engine_version: 1,
                api_version: 1 << 22,
            };

            let create_info = VkInstanceCreateInfo {
                s_type: 1,
                p_next: std::ptr::null(),
                flags: 0,
                p_application_info: &app_info,
                enabled_layer_count: 0,
                pp_enabled_layer_names: std::ptr::null(),
                enabled_extension_count: 0,
                pp_enabled_extension_names: std::ptr::null(),
            };

            let mut instance: *mut std::ffi::c_void = std::ptr::null_mut();
            let res = vk_create_instance(&create_info, std::ptr::null(), &mut instance);
            if res != 0 || instance.is_null() {
                dlclose(lib);
                return false;
            }

            let mut device_count: u32 = 0;
            let enum_res = vk_enum_physical_devices(instance, &mut device_count, std::ptr::null_mut());
            vk_destroy_instance(instance, std::ptr::null());
            dlclose(lib);

            enum_res == 0 && device_count > 0
        }
    }
    #[cfg(not(any(windows, target_os = "linux")))]
    {
        false
    }
}

/// Health-check polls while llama-server loads: 600 x 500 ms = 5 minutes.
/// A cold load of the 5.78 GB model on an 8 GB Windows laptop was still
/// paging after 2 minutes (Dec 11, 2026), so the old 60 s wait gave up on
/// machines that would have loaded fine; 5 minutes is bounded, not forever.
const STARTUP_ATTEMPTS: usize = 600;

/// Device arguments for one llama-server launch. The CPU path must also pass
/// `--device none --no-op-offload`: with `--n-gpu-layers 0` alone, llama.cpp
/// still allocates Vulkan compute buffers, which fails with
/// ErrorOutOfDeviceMemory on integrated GPUs sharing system RAM.
fn device_args(use_vulkan: bool) -> &'static [&'static str] {
    if use_vulkan {
        &["--n-gpu-layers", "99"]
    } else {
        &["--n-gpu-layers", "0", "--device", "none", "--no-op-offload"]
    }
}

/// RAM at or below which the routine brain is forced onto the pinned CPU
/// launch (see `force_cpu_resident`). Matches the first-run brain choice:
/// <=12 GB machines get the always-on 4B.
const LOW_RAM_BYTES: u64 = 12 << 30;

/// Whether the routine brain must skip Vulkan and launch CPU + mmap+mlock.
/// Dec 12, 2026 real-load retest on the user's 8.3 GB integrated-GPU laptop:
/// the Vulkan launch used plain mmap (pinning is CPU-only, the device copy
/// was assumed resident), Windows paged the working set to 0-1 MB with
/// 0.22 GB free, and a cold routine call produced no token in >273 s.
/// Integrated GPUs share system RAM, so there is no separate resident copy
/// to rely on; the pinned CPU launch is the resident one. Escalation keeps
/// Vulkan-first (it is occasional, and the 9B cannot pin on small RAM
/// anyway); unmeasured RAM never forces anything.
fn force_cpu_resident(profile: &str, total_ram: u64) -> bool {
    is_routine_profile(profile) && total_ram > 0 && total_ram <= LOW_RAM_BYTES
}

/// Launch order as (use_vulkan, residency_args): Vulkan first when present,
/// then CPU, then CPU with the legacy argument set. The last step means an
/// older bundled llama-server that does not know the residency flags (or a
/// load mode this machine rejects) can never break startup — it just runs
/// the way it did before. A launch that exits or hangs during startup falls
/// through to the next attempt (Vulkan hang -> CPU, residency -> legacy).
/// `force_cpu` (low-RAM routine brain) skips Vulkan entirely so the first
/// launch is already the pinned resident one.
fn startup_attempts(has_vulkan: bool, force_cpu: bool) -> &'static [(bool, bool)] {
    if has_vulkan && !force_cpu {
        &[(true, true), (false, true), (false, false)]
    } else {
        &[(false, true), (false, false)]
    }
}

/// How one launch attempt failed, for the fall-through decision below.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum StartupFailure {
    /// Process exited while loading (GPU OOM, unknown residency flags).
    Exited,
    /// Process stayed alive but never answered the health check (a hung
    /// Vulkan load, or residency args this machine cannot load under).
    TimedOut,
    /// Anything else (spawn/bind/key): the next attempt would fail the same.
    Other,
}

/// Fall through to the next launch attempt only when there is one and the
/// failure is one a different device/argument set could fix.
fn should_try_next_attempt(failure: StartupFailure, index: usize, attempts: usize) -> bool {
    matches!(failure, StartupFailure::Exited | StartupFailure::TimedOut) && index + 1 < attempts
}

/// Routine profiles run the always-on 4B; everything else is escalation.
fn is_routine_profile(profile: &str) -> bool {
    matches!(
        profile,
        "fast" | "balanced" | "qwen3.5-4b" | "qwen3-0.6b-fast" | "qwen3-1.7b-balanced"
    )
}

/// Context for a tool/voice turn. The pruned prompt is ~1-1.5k tokens and
/// history is capped, so the routine brain gets 4096 (half the KV cache of
/// 8192); an oversized prompt or the escalation brain keeps 8192. The byte
/// cap is set for dense text (code/CJK/numbers run ~2 bytes per token, not
/// the ~4 of plain English): 7000 bytes stays under 4096 tokens with room
/// for the answer, where 9000 dense bytes could overflow. Chat and the
/// Ready self-test keep their existing sizes via `reply_sized`.
pub fn tools_context_for(profile: &str, messages: &[Value], tools: Option<&[Value]>) -> usize {
    let bytes: usize = messages
        .iter()
        .filter_map(|m| m["content"].as_str())
        .map(str::len)
        .sum::<usize>()
        + tools.map_or(0, |t| {
            t.iter().map(|v| v.to_string().len()).sum::<usize>()
        });
    if is_routine_profile(profile) && bytes <= 7000 {
        4096
    } else {
        8192
    }
}

/// Context for a plain chat turn. A small routine turn gets 4096, matching
/// the preloaded routine brain, instead of restarting it at 8192 (the
/// Dec 12 gate launch). The byte cap leaves room for the 1536-token reply
/// even at dense ~2 bytes/token; long or large turns and the escalation
/// brain keep their existing sizes.
fn chat_context_for(profile: &str, input_bytes: usize, long: bool) -> usize {
    if long || input_bytes > 6200 {
        16384
    } else if is_routine_profile(profile) && input_bytes <= 4000 {
        4096
    } else {
        8192
    }
}

/// Memory footprint choices for one launch, from measured facts only.
/// Dec 12, 2026 on the user's 8 GB laptop the 4B working set collapsed to
/// 1-108 MB under normal load and a routine call paged for >900 s, so the
/// routine brain is pinned resident when it fits with room to spare.
struct LaunchPlan {
    load_mode: &'static str,
    cache_ram_mib: u32,
    batch: u32,
    ubatch: u32,
    threads: usize,
}

/// Min chunk size for llama-server `--cache-reuse` (KV-shifting reuse of
/// cached prompt chunks that moved offset). Per-query tool pruning moves
/// shared tool schemas to new prompt positions every turn, so prefix
/// matching alone re-prefills them; 32 tokens is about one compact schema.
/// A hybrid/recurrent model may be unable to shift and ignore the flag --
/// efficacy is measured by the report-only perf job, not assumed. The CI
/// gate passes the same flag (kevo-ci-gate.mjs). If an older bundled
/// runtime rejects it, the legacy-args launch attempt still starts.
const CACHE_REUSE_MIN_CHUNK: &str = "32";

/// The residency argument set for one launch, as strings for the command.
fn residency_launch_args(plan: &LaunchPlan) -> Vec<String> {
    vec![
        "--load-mode".into(),
        plan.load_mode.into(),
        "--cache-ram".into(),
        plan.cache_ram_mib.to_string(),
        "--cache-reuse".into(),
        CACHE_REUSE_MIN_CHUNK.into(),
        "--batch-size".into(),
        plan.batch.to_string(),
        "--ubatch-size".into(),
        plan.ubatch.to_string(),
        "--threads".into(),
        plan.threads.to_string(),
        "--threads-batch".into(),
        plan.threads.to_string(),
    ]
}

fn launch_plan(
    profile: &str,
    use_vulkan: bool,
    total_ram: u64,
    model_bytes: u64,
    physical_cores: Option<usize>,
) -> LaunchPlan {
    let routine = is_routine_profile(profile);
    // mmap+mlock (llama.cpp b11380 --load-mode; the old --mlock/--no-mmap
    // flags no longer exist there) keeps the weights in RAM instead of
    // swapping/compressing. Pin only on CPU (on Vulkan the device copy is
    // resident and pinning the host mapping would double the footprint)
    // and only when the model is at most half of RAM minus 1 GiB headroom:
    // the 4B pins on 8 GB, the 9B never pins there. A failed lock is a
    // warning inside llama.cpp, not a startup failure.
    let pin = !use_vulkan
        && total_ram > 0
        && model_bytes > 0
        && model_bytes.saturating_mul(2).saturating_add(1 << 30) <= total_ram;
    LaunchPlan {
        load_mode: if pin { "mmap+mlock" } else { "mmap" },
        // llama-server's prompt-cache default is 8192 MiB — a whole 8 GB
        // machine. The cached system+tools prefix is ~1.5k tokens, so a
        // few hundred MiB keeps the reuse without the footprint.
        cache_ram_mib: if routine { 256 } else { 512 },
        // Smaller physical batch = smaller compute buffers; the routine
        // prompt is ~1.5k tokens, so 512/256 still prefills in a few passes.
        batch: if routine { 512 } else { 1024 },
        ubatch: if routine { 256 } else { 512 },
        // Generation is memory-bound: physical cores, not hyperthreads,
        // capped so Kevo leaves the machine usable.
        threads: physical_cores.unwrap_or(4).clamp(1, 8),
    }
}

/// Whether a background preload/keep-alive may touch the engine. Warming
/// must never kill or queue behind a real answer: skip while a turn is in
/// flight, and skip when a different profile/context is already serving
/// (starting the routine 4096 brain would drop an 8192/escalation answer).
/// `running` is the live process only; a dead child does not block warming.
fn should_preload(
    turn_in_flight: bool,
    running: Option<(&str, usize)>,
    profile: &str,
    context: usize,
) -> bool {
    !turn_in_flight && running.is_none_or(|(p, c)| p == profile && c == context)
}

/// Honest tier name from the file actually served, never the requested slot.
fn tier_label(model_file: &str) -> &'static str {
    if model_file.contains("4B") {
        "4B routine"
    } else if model_file.contains("9B") {
        "9B escalation"
    } else {
        "local model"
    }
}

impl Drop for Running {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
        platform::release_child_guard(self.guard);
    }
}

/// A llama-server from a previous AnF that died without its exit handler
/// (End Task, crash, installer force-close) keeps a whole model resident;
/// the next load then pages/OOMs on an 8 GB machine (Dec 11, 2026). Only
/// our own bundled exe path counts — never a user's own llama-server.
fn is_orphan_server(exe: Option<&std::path::Path>, pid: u32, own_pid: u32, target: &std::path::Path) -> bool {
    pid != own_pid && exe.is_some_and(|p| p == target)
}

/// Kills orphaned copies of our bundled llama-server before spawning a new
/// one. Our own child is already gone when this runs (start() takes it), and
/// the orphan's port/key are unknowable, so reuse is not an option.
fn kill_orphan_servers(exe: &std::path::Path) {
    let target = exe.canonicalize().unwrap_or_else(|_| exe.to_path_buf());
    let own_pid = std::process::id();
    for _ in 0..20 {
        let mut system = sysinfo::System::new();
        system.refresh_processes(sysinfo::ProcessesToUpdate::All);
        let mut found = false;
        for process in system.processes().values() {
            // Filename prefilter: only canonicalize plausible matches.
            let Some(proc_exe) = process.exe().filter(|p| p.file_name() == target.file_name()) else {
                continue;
            };
            let proc_exe = proc_exe.canonicalize().unwrap_or_else(|_| proc_exe.to_path_buf());
            if is_orphan_server(Some(&proc_exe), process.pid().as_u32(), own_pid, &target) {
                found = true;
                if !process.kill() {
                    crate::log::line(format!(
                        "orphan llama-server pid {} would not die; starting anyway",
                        process.pid()
                    ));
                }
            }
        }
        if !found {
            return;
        }
        std::thread::sleep(std::time::Duration::from_millis(100));
    }
    crate::log::line("orphan llama-server still present after sweep; starting anyway");
}
#[derive(Default)]
pub struct Engine {
    directory: Mutex<Option<PathBuf>>,
    process: Mutex<Option<Running>>,
    reply_lock: tokio::sync::Mutex<()>,
    /// Serializes start(): preload and a question racing must not sweep
    /// each other's freshly spawned server.
    start_lock: std::sync::Arc<tokio::sync::Mutex<()>>,
    device: Mutex<Option<String>>,
}
impl Engine {
    pub fn configure(&self, directory: PathBuf) {
        *self.directory.lock().unwrap() = Some(directory);
    }
    pub fn directory(&self) -> Option<PathBuf> {
        let mut directory = self.directory.lock().unwrap();
        if directory.as_ref().is_some_and(|p| pack_available(p)) {
            return directory.clone();
        }
        // An installer/repair can restore the pack after this process started.
        // Never cache a missing pack for the lifetime of the application.
        let portable = std::env::current_exe().ok()
            .and_then(|p| p.parent().map(|p| p.join("local-ai")));
        if let Some(path) = portable.filter(|p| pack_available(p)) {
            *directory = Some(path);
        }
        directory.clone()
    }
    pub fn shutdown(&self) {
        self.process.lock().unwrap().take();
    }
    pub fn device(&self) -> String {
        // Only what a launch actually used; never guess from hardware
        // presence (a low-RAM routine brain runs CPU even with Vulkan
        // present, and nothing running has no device at all).
        self.device
            .lock()
            .unwrap()
            .clone()
            .unwrap_or_else(|| "Local".into())
    }

    /// Measured residency for diagnostics: what is actually running, on
    /// which device (plain "CPU" after fallback), and how much of it is
    /// resident right now. Zero bytes means "could not measure".
    pub fn residency(&self) -> Value {
        let mut process = self.process.lock().unwrap();
        // A child that already exited is not resident, whatever we spawned.
        if process.as_mut().is_some_and(|p| !matches!(p.child.try_wait(), Ok(None))) {
            process.take();
        }
        let Some(running) = process.as_mut() else {
            return json!({"running": false, "device": self.device()});
        };
        let pid = sysinfo::Pid::from_u32(running.child.id());
        let mut system = sysinfo::System::new();
        system.refresh_processes(sysinfo::ProcessesToUpdate::Some(&[pid]));
        let (resident, virtual_bytes) = system
            .process(pid)
            .map(|p| (p.memory(), p.virtual_memory()))
            .unwrap_or((0, 0));
        json!({
            "running": true,
            "device": self.device(),
            "profile": running.profile,
            "tier": tier_label(&running.model_file),
            "model": running.model_file,
            "context": running.context,
            "loadMode": running.load_mode,
            "residentBytes": resident,
            "virtualBytes": virtual_bytes,
        })
    }

    pub async fn start(&self, profile: &str, context:usize) -> Result<(String, String), String> {
        let starting = std::sync::Arc::new(self.start_lock.clone().lock_owned().await);
        {
            let mut current = self.process.lock().unwrap();
            if let Some(p) = current.as_mut() {
                if p.profile == profile && p.context==context && p.child.try_wait().map_err(|e| e.to_string())?.is_none()
                {
                    return Ok((p.url.clone(), p.key.clone()));
                }
            }
            current.take();
        }
        let directory = self.directory().ok_or("AnF could not locate its offline pack. Close AnF from its tray menu, then run the full installer again to repair it. Your saved projects and settings are kept.")?;
        let exe = directory.join(if cfg!(windows) {
            "llama-server.exe"
        } else {
            "llama-server"
        });
        let model = crate::model_download::verified_model(profile).unwrap_or_else(|| {
            let single = directory.join("DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic.Q4_K_M.gguf");
            let in_models = directory.join("models").join("DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic.Q4_K_M.gguf");
            if single.is_file() {
                single
            } else if in_models.is_file() {
                in_models
            } else if directory.join("model.gguf").is_file() {
                directory.join("model.gguf")
            } else {
                directory.join("model-fast.gguf")
            }
        });
        if !exe.is_file() {
            return Err(format!("The offline pack in {} is incomplete: the local engine is missing. Run the full installer again to repair it, then reopen AnF. Your saved projects and settings are kept.", directory.display()));
        }
        // The model is not in the installer: it is downloaded once, from Settings.
        if !model.is_file() {
            return Err("The local model is not downloaded yet. Download it in Settings → Conversations and AI → Offline models, then ask again.".into());
        }
        // Clear any orphan from a previous AnF that died ungracefully, or its
        // resident model starves this load on small-RAM machines.
        let sweep_exe = exe.clone();
        // The blocking sweep shares the start guard: if this start future is
        // cancelled mid-sweep, the lock stays held until the sweep ends, so
        // it can never kill the next start's freshly spawned server.
        let sweep_guard = starting.clone();
        let _ = tokio::task::spawn_blocking(move || {
            let _held = sweep_guard;
            kill_orphan_servers(&sweep_exe)
        })
        .await;
        let mut last_error = String::new();
        let mut system = sysinfo::System::new();
        system.refresh_memory();
        let force_cpu = force_cpu_resident(profile, system.total_memory());
        if force_cpu {
            crate::log::line(format!(
                "llama-server routine brain forced to pinned CPU launch ({} GiB RAM)",
                system.total_memory() >> 30
            ));
        }
        let attempts = startup_attempts(has_vulkan_device(), force_cpu);
        for (index, &(use_vulkan, residency_args)) in attempts.iter().enumerate() {
            match self
                .try_start(
                    &directory,
                    &exe,
                    &model,
                    profile,
                    context,
                    use_vulkan,
                    residency_args,
                )
                .await
            {
                Ok(started) => return Ok(started),
                Err((message, failure)) => {
                    last_error = message;
                    // A launch that dies or hangs while loading (integrated
                    // GPU out of device memory, a hung Vulkan load, or an
                    // older runtime rejecting/hanging on the residency
                    // flags) falls through to the next attempt; the last
                    // attempt's failure is reported as-is.
                    if !should_try_next_attempt(failure, index, attempts.len()) {
                        *self.device.lock().unwrap() = None;
                        return Err(last_error);
                    }
                }
            }
        }
        *self.device.lock().unwrap() = None;
        Err(last_error)
    }

    /// One llama-server launch. The error kind says whether falling through
    /// to the next attempt (CPU, then legacy args) could help.
    #[allow(clippy::too_many_arguments)]
    async fn try_start(
        &self,
        directory: &std::path::Path,
        exe: &std::path::Path,
        model: &std::path::Path,
        profile: &str,
        context: usize,
        use_vulkan: bool,
        residency_args: bool,
    ) -> Result<(String, String), (String, StartupFailure)> {
        *self.device.lock().unwrap() = Some(if use_vulkan { "GPU (Vulkan)".into() } else { "CPU".into() });
        let key = random_key().map_err(|e| (e, StartupFailure::Other))?;
        let listener = std::net::TcpListener::bind("127.0.0.1:0").map_err(|e| (e.to_string(), StartupFailure::Other))?;
        let port = listener.local_addr().map_err(|e| (e.to_string(), StartupFailure::Other))?.port();
        drop(listener);
        let mut command = Command::new(exe);
        command
            .current_dir(directory)
            .args(["-m"])
            .arg(model)
            .args([
                "--host",
                "127.0.0.1",
                "--port",
                &port.to_string(),
                "--api-key",
                &key,
                "--alias",
                "coucou-local",
                "--ctx-size",
                &context.to_string(),
                "--parallel",
                "1",
            ])
            .args(device_args(use_vulkan));
        let plan = if residency_args {
            let mut system = sysinfo::System::new();
            system.refresh_memory();
            system.refresh_cpu_all();
            Some(launch_plan(
                profile,
                use_vulkan,
                system.total_memory(),
                std::fs::metadata(model).map(|m| m.len()).unwrap_or(0),
                system.physical_core_count(),
            ))
        } else {
            None
        };
        let load_mode = match &plan {
            Some(plan) => {
                command.args(residency_launch_args(plan));
                plan.load_mode
            }
            // Legacy argument set, exactly as before residency tuning.
            None => {
                command.args(["--threads", "4"]);
                "legacy"
            }
        };
        crate::log::line(format!(
            "llama-server launch profile={profile} ctx={context} device={} load={load_mode}",
            if use_vulkan { "GPU (Vulkan)" } else { "CPU" }
        ));
        command.args(["--no-webui", "--offline", "--log-disable", "--jinja"]);
        let template = directory.join("chat-template.jinja");
        if template.is_file() {
            command.arg("--chat-template-file").arg(template);
        }
        command
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        let child = platform::no_console(&mut command)
            .spawn()
            .map_err(|e| (format!("Could not start the offline model: {e}"), StartupFailure::Other))?;
        let guard = platform::guard_child_lifetime(&child);
        let url = format!("http://127.0.0.1:{port}");
        *self.process.lock().unwrap() = Some(Running {
            child,
            guard,
            url: url.clone(),
            key: key.clone(),
            profile: profile.into(),
            context,
            model_file: model
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_default(),
            load_mode,
        });
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(2))
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .map_err(|e| (e.to_string(), StartupFailure::Other))?;
        for _ in 0..STARTUP_ATTEMPTS {
            let alive = self
                .process
                .lock()
                .unwrap()
                .as_mut()
                .and_then(|p| p.child.try_wait().ok())
                .is_some_and(|status| status.is_none());
            if !alive {
                self.shutdown();
                return Err((
                    "The offline runtime stopped during startup. Check that this is a Windows x64 computer with enough free memory.".into(),
                    StartupFailure::Exited,
                ));
            }
            if let Ok(response) = client
                .get(format!("{url}/v1/models"))
                .bearer_auth(&key)
                .send()
                .await
            {
                if response.status().is_success() {
                    if let Ok(value) = response.json::<Value>().await {
                        if value["data"]
                            .as_array()
                            .is_some_and(|models| models.iter().any(|m| m["id"] == "coucou-local"))
                        {
                            return Ok((url, key));
                        }
                    }
                }
            }
            tokio::time::sleep(std::time::Duration::from_millis(500)).await;
        }
        self.shutdown();
        Err((
            "The offline model could not finish loading. Free some memory and try again.".into(),
            StartupFailure::TimedOut,
        ))
    }

    pub async fn reply(&self, messages: &[Value]) -> Result<(String, bool), String> {
        self.reply_profile(messages, "balanced").await
    }
    pub async fn reply_profile(
        &self,
        messages: &[Value],
        profile: &str,
    ) -> Result<(String, bool), String> {
        self.reply_sized(messages,profile,false).await
    }
    pub async fn reply_sized(&self,messages:&[Value],profile:&str,long:bool)->Result<(String,bool),String>{
        self.reply_sized_streaming(messages,profile,long,|_|{}).await
    }
    /// Workspace-sized answer, streamed: `on_text` receives each piece as
    /// the model writes it (the voice path's SSE parsing, this path's own
    /// context, token size, thinking and timeouts — a long answer is not a
    /// 180-second voice turn). Returns the whole trimmed text and whether
    /// the model stopped at the token limit, exactly as the non-streaming
    /// version did, so Continue and the notices keep working.
    pub async fn reply_sized_streaming(&self,messages:&[Value],profile:&str,long:bool,mut on_text:impl FnMut(&str))->Result<(String,bool),String>{
        supported_profile(profile)?;
        let _turn = self.reply_lock.lock().await;
        let input_bytes:usize=messages.iter().filter_map(|m|m["content"].as_str()).map(str::len).sum();
        let context=chat_context_for(profile,input_bytes,long);
        let (url, key) = self.start(profile,context).await?;
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(if long {1200}else{600}))
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .map_err(|e| e.to_string())?;
        let started = std::time::Instant::now();
        let mut response = client.post(format!("{url}/v1/chat/completions")).bearer_auth(key)
            .json(&json!({"model":"coucou-local","messages":messages,"stream":true,
                // Explicit, not assumed (as on the voice path): reuse the
                // cached prompt prefix and report usage so the log can prove it.
                "cache_prompt":true,"stream_options":{"include_usage":true},
                "max_tokens":if long{4096}else if profile=="fast"{768}else{1536},
                "temperature":0.7,"chat_template_kwargs":{"enable_thinking":long}}))
            .send().await.map_err(|_|"The local model did not respond. Try again or free some memory.".to_string())?;
        if !response.status().is_success() {
            return Err(format!(
                "Offline model error {}. Start a new chat or shorten the question.",
                response.status()
            ));
        }
        let mut pending = Vec::<u8>::new();
        let mut text = String::new();
        let mut incomplete = false;
        let mut first_token_ms: Option<u128> = None;
        let mut timings: Option<TurnTimings> = None;
        while let Some(chunk) = response.chunk().await.map_err(|_|"The local model stopped answering.".to_string())? {
            pending.extend_from_slice(&chunk);
            while let Some(end) = pending.iter().position(|b| *b == b'\n') {
                let line: Vec<u8> = pending.drain(..=end).collect();
                if let Some(delta) = parse_stream_line(&String::from_utf8_lossy(&line)) {
                    if delta.timings.is_some() { timings = delta.timings; }
                    if delta.finish_reason.as_deref() == Some("length") { incomplete = true; }
                    if let Some(piece) = delta.content {
                        if first_token_ms.is_none() { first_token_ms = Some(started.elapsed().as_millis()); }
                        text.push_str(&piece);
                        on_text(&piece);
                    }
                }
            }
        }
        // A final line without its newline still counts.
        if let Some(delta) = parse_stream_line(&String::from_utf8_lossy(&pending)) {
            if delta.finish_reason.as_deref() == Some("length") { incomplete = true; }
            if let Some(piece) = delta.content { text.push_str(&piece); on_text(&piece); }
        }
        let text = text.trim().to_string();
        if text.is_empty() {
            return Err("The offline model returned no text. Try a shorter question.".into());
        }
        // One line per turn (never the question text), same shape as the
        // voice turn log: ttft is when the person first saw words.
        let t = timings.as_ref();
        let show = |v: Option<u64>| v.map_or_else(|| "-".to_string(), |n| n.to_string());
        crate::log::line(format!(
            "workspace turn profile={profile} long={long} prompt_bytes={input_bytes} ttft_ms={} wall_ms={} cache_n={} prompt_n={} predicted_n={} incomplete={incomplete}",
            first_token_ms.map_or_else(|| "-".to_string(), |n| n.to_string()),
            started.elapsed().as_millis(),
            show(t.and_then(|t| t.cache_n)),
            show(t.and_then(|t| t.prompt_n)),
            show(t.and_then(|t| t.predicted_n)),
        ));
        Ok((text, incomplete))
    }
    /// Background preload / keep-alive warm. A no-op (never an error, never
    /// a restart) while a turn is in flight or a different profile/context
    /// is serving, so warming cannot kill an answer; the try-lock also
    /// stops stacked warms queueing behind each other. With nothing (or a
    /// dead child) running it starts the routine brain as before, and
    /// `warm` leaves the prompt in the cache with a one-token reply.
    pub async fn preload(
        &self,
        messages: &[Value],
        tools: Option<&[Value]>,
        profile: &str,
        warm: bool,
    ) -> Result<(), String> {
        let context = tools_context_for(profile, messages, tools);
        let Ok(_turn) = self.reply_lock.try_lock() else {
            return Ok(()); // a real answer is in flight; do not disturb it
        };
        let running = {
            let mut process = self.process.lock().unwrap();
            if process.as_mut().is_some_and(|p| !matches!(p.child.try_wait(), Ok(None))) {
                process.take(); // dead child: warming may start fresh
            }
            process.as_ref().map(|p| (p.profile.clone(), p.context))
        };
        // The try-lock above proved no turn is in flight.
        let running = running.as_ref().map(|(p, c)| (p.as_str(), *c));
        if !should_preload(false, running, profile, context) {
            return Ok(()); // a different brain/context is serving; leave it
        }
        self.start(profile, context).await?;
        if warm {
            // The one-token answer is not wanted, only the cache it leaves.
            let _ = self.reply_tools_turn(messages, tools, profile, 1, |_| {}).await;
        }
        Ok(())
    }

    /// Evaluates a spoken question against local AI, supporting both plain speech and OpenAI-style tool calls.
    pub async fn reply_tools(
        &self,
        messages: &[Value],
        tools: Option<&[Value]>,
        profile: &str,
        max_tokens: u32,
        on_text: impl FnMut(&str),
    ) -> Result<KevoAskReply, String> {
        let _turn = self.reply_lock.lock().await;
        self.reply_tools_turn(messages, tools, profile, max_tokens, on_text).await
    }

    /// `reply_tools` with the turn lock already held (preload holds it via
    /// try-lock so a warm can never interleave with a real answer).
    async fn reply_tools_turn(
        &self,
        messages: &[Value],
        tools: Option<&[Value]>,
        profile: &str,
        max_tokens: u32,
        mut on_text: impl FnMut(&str),
    ) -> Result<KevoAskReply, String> {
        supported_profile(profile)?;
        let context = tools_context_for(profile, messages, tools);
        let (url, key) = self.start(profile, context).await?;
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(180))
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .map_err(|e| e.to_string())?;

        let has_tools = tools.is_some_and(|t| !t.is_empty());
        let prompt_bytes: usize = messages
            .iter()
            .filter_map(|m| m["content"].as_str())
            .map(str::len)
            .sum::<usize>()
            + tools.map_or(0, |t| t.iter().map(|v| v.to_string().len()).sum::<usize>());
        let started = std::time::Instant::now();
        let mut body = json!({
            "model": "coucou-local",
            "messages": messages,
            "max_tokens": max_tokens,
            "temperature": 0.3,
            "chat_template_kwargs": {"enable_thinking": false},
            "stream": true,
            // Explicit, not assumed: reuse the cached prompt prefix, and
            // report usage/timings so each turn's log line can prove it.
            "cache_prompt": true,
            "stream_options": {"include_usage": true}
        });

        if has_tools {
            body["tools"] = json!(tools);
            body["tool_choice"] = json!("auto");
        }

        let mut response = client
            .post(format!("{url}/v1/chat/completions"))
            .bearer_auth(&key)
            .json(&body)
            .send()
            .await
            .map_err(|_| "The local model did not respond. Try again or free some memory.".to_string())?;
        if !response.status().is_success() {
            return Err(format!("Offline model error {}.", response.status()));
        }

        let mut pending = Vec::<u8>::new();
        let mut first_token_ms: Option<u128> = None;
        let mut timings: Option<TurnTimings> = None;
        let mut raw_content = String::new();
        let mut tool_acc = Vec::<ToolCallAccumulator>::new();
        let mut filter = StreamToolFilter::default();

        while let Some(chunk) = response.chunk().await.map_err(|_| "The local model stopped answering.".to_string())? {
            pending.extend_from_slice(&chunk);
            while let Some(end) = pending.iter().position(|b| *b == b'\n') {
                let line: Vec<u8> = pending.drain(..=end).collect();
                if let Some(delta) = parse_stream_line(&String::from_utf8_lossy(&line)) {
                    if delta.timings.is_some() {
                        timings = delta.timings.clone();
                    }
                    if first_token_ms.is_none()
                        && (delta.content.is_some() || !delta.tool_calls.is_empty())
                    {
                        first_token_ms = Some(started.elapsed().as_millis());
                    }
                    if let Some(content_chunk) = delta.content {
                        raw_content.push_str(&content_chunk);
                        filter.process_chunk(&content_chunk, &mut on_text);
                    }
                    for tc in delta.tool_calls {
                        if tool_acc.len() <= tc.index {
                            tool_acc.resize_with(tc.index + 1, ToolCallAccumulator::default);
                        }
                        let item = &mut tool_acc[tc.index];
                        if let Some(id) = tc.id {
                            item.id = id;
                        }
                        if let Some(name) = tc.name {
                            item.name.push_str(&name);
                        }
                        if let Some(args) = tc.arguments_chunk {
                            item.arguments_buf.push_str(&args);
                        }
                    }
                }
            }
        }
        filter.finish(&mut on_text);

        let mut tool_calls = Vec::new();
        for item in tool_acc {
            if !item.name.is_empty() {
                let args = if !item.arguments_buf.trim().is_empty() {
                    serde_json::from_str::<Value>(&item.arguments_buf).unwrap_or_else(|_| json!({}))
                } else {
                    json!({})
                };
                tool_calls.push(KevoToolCall {
                    name: item.name,
                    arguments: args,
                });
            }
        }

        let (cleaned_text, inline_tool_calls) = parse_tool_calls_and_clean_text(&raw_content);
        for tc in inline_tool_calls {
            if !tool_calls.iter().any(|existing| existing.name == tc.name && existing.arguments == tc.arguments) {
                tool_calls.push(tc);
            }
        }

        let reply = KevoAskReply {
            text: cleaned_text,
            tool_calls,
        };

        // One line per turn in coucou.log (never the query text): the
        // cache-on proof. cache_n near prompt_n means the warm prefix hit;
        // cache_n near 0 with a large prompt_n means it did not.
        let t = timings.as_ref();
        let show = |v: Option<u64>| v.map_or_else(|| "-".to_string(), |n| n.to_string());
        let show_ms = |v: Option<f64>| v.map_or_else(|| "-".to_string(), |n| format!("{n:.0}"));
        crate::log::line(format!(
            "kevo turn profile={profile} tools={} prompt_bytes={prompt_bytes} ttft_ms={} wall_ms={} cache_n={} prompt_n={} predicted_n={} prompt_ms={} predicted_ms={}",
            tools.map_or(0, |t| t.len()),
            first_token_ms.map_or_else(|| "-".to_string(), |n| n.to_string()),
            started.elapsed().as_millis(),
            show(t.and_then(|t| t.cache_n)),
            show(t.and_then(|t| t.prompt_n)),
            show(t.and_then(|t| t.predicted_n)),
            show_ms(t.and_then(|t| t.prompt_ms)),
            show_ms(t.and_then(|t| t.predicted_ms)),
        ));

        if reply.tool_calls.is_empty() && reply.text.is_none() {
            return Err("The offline model returned no text or tool calls. Try asking another way.".into());
        }

        Ok(reply)
    }

    /// A short answer delivered as it is written, for the voice assistant: `on_text` receives each new piece.
    /// Uses the same model process as chat (same profile and context size), so nothing is reloaded.
    pub async fn reply_stream(
        &self,
        messages: &[Value],
        profile: &str,
        max_tokens: u32,
        on_text: impl FnMut(&str),
    ) -> Result<String, String> {
        let reply = self.reply_tools(messages, None, profile, max_tokens, on_text).await?;
        reply.text.ok_or_else(|| "The offline model returned no text. Try asking another way.".into())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct KevoToolCall {
    pub name: String,
    pub arguments: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct KevoAskReply {
    pub text: Option<String>,
    #[serde(default)]
    pub tool_calls: Vec<KevoToolCall>,
}

/// Extracts tool calls from `<tool_call>` tags in raw text and strips them, returning cleaned text and tool calls.
pub fn parse_tool_calls_and_clean_text(raw_content: &str) -> (Option<String>, Vec<KevoToolCall>) {
    let mut tool_calls = Vec::new();
    let mut cleaned = raw_content.to_string();

    while let Some(start_idx) = cleaned.find("<tool_call>") {
        let after_start = start_idx + "<tool_call>".len();
        if let Some(end_rel) = cleaned[after_start..].find("</tool_call>") {
            let end_idx = after_start + end_rel;
            let call_block = cleaned[after_start..end_idx].trim();
            if let Ok(parsed) = serde_json::from_str::<Value>(call_block) {
                if let Some(name) = parsed.get("name").and_then(|n| n.as_str()) {
                    let arguments = parsed.get("arguments").cloned().unwrap_or(json!({}));
                    tool_calls.push(KevoToolCall {
                        name: name.to_string(),
                        arguments,
                    });
                }
            }
            cleaned.replace_range(start_idx..end_idx + "</tool_call>".len(), "");
        } else {
            let call_block = cleaned[after_start..].trim();
            if let Ok(parsed) = serde_json::from_str::<Value>(call_block) {
                if let Some(name) = parsed.get("name").and_then(|n| n.as_str()) {
                    let arguments = parsed.get("arguments").cloned().unwrap_or(json!({}));
                    tool_calls.push(KevoToolCall {
                        name: name.to_string(),
                        arguments,
                    });
                }
            }
            cleaned.truncate(start_idx);
            break;
        }
    }

    let cleaned_text = cleaned
        .replace("<tool_call>", "")
        .replace("</tool_call>", "")
        .trim()
        .to_string();

    let text_opt = if cleaned_text.is_empty() {
        None
    } else {
        Some(cleaned_text)
    };

    (text_opt, tool_calls)
}

/// Parses an OpenAI-compatible /v1/chat/completions response value into KevoAskReply.
#[allow(dead_code)]
pub fn parse_kevo_ask_response(value: &Value) -> KevoAskReply {
    let mut tool_calls = Vec::new();

    // 1. OpenAI choices[0].message.tool_calls
    if let Some(calls) = value.pointer("/choices/0/message/tool_calls").and_then(Value::as_array) {
        for c in calls {
            if let Some(name) = c.pointer("/function/name").and_then(Value::as_str) {
                let args = if let Some(arg_str) = c.pointer("/function/arguments").and_then(Value::as_str) {
                    serde_json::from_str::<Value>(arg_str).unwrap_or_else(|_| json!({}))
                } else if let Some(arg_val) = c.pointer("/function/arguments") {
                    arg_val.clone()
                } else {
                    json!({})
                };
                tool_calls.push(KevoToolCall {
                    name: name.to_string(),
                    arguments: args,
                });
            }
        }
    }

    // 2. Parse any raw <tool_call> tags from message.content and clean the text
    let raw_content = value
        .pointer("/choices/0/message/content")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim();

    let (cleaned_text, inline_tool_calls) = parse_tool_calls_and_clean_text(raw_content);
    for tc in inline_tool_calls {
        if !tool_calls.iter().any(|existing| existing.name == tc.name && existing.arguments == tc.arguments) {
            tool_calls.push(tc);
        }
    }

    KevoAskReply {
        text: cleaned_text,
        tool_calls,
    }
}

fn supported_profile(profile: &str) -> Result<(), String> {
    if matches!(
        profile,
        "deepseek-v4-pro-qwen3.5-9b"
            | "default"
            | "local"
            | "fast"
            | "balanced"
            | "deepseek-v4.1-flash"
            | "deepseek-v3.2-reasoning"
            | "deepseek-v3.2"
            | "deepseek-r1-distill-qwen-1.5b"
            | "deepseek-r1-distill"
            | "kimi-k3-thinking"
            | "kimi-k3"
            | "kimi-linear-a3b"
            | "kimi-linear"
    ) {
        Ok(())
    } else {
        Err("Choose a supported model profile.".into())
    }
}

#[derive(Debug, Default, Clone)]
pub struct StreamChunkDelta {
    pub content: Option<String>,
    pub tool_calls: Vec<StreamToolCallDelta>,
    pub timings: Option<TurnTimings>,
    pub finish_reason: Option<String>,
}

/// llama-server's own account of one turn, from the final stream chunk.
/// `cache_n` is how many prompt tokens came from the prompt cache instead
/// of being read again — the number that proves (or disproves) that the
/// warm prefix is being reused on the owner's machine.
#[derive(Debug, Default, Clone, PartialEq)]
pub struct TurnTimings {
    pub cache_n: Option<u64>,
    pub prompt_n: Option<u64>,
    pub predicted_n: Option<u64>,
    pub prompt_ms: Option<f64>,
    pub predicted_ms: Option<f64>,
}

fn parse_timings(value: &Value) -> Option<TurnTimings> {
    let t = value.get("timings");
    let usage = value.get("usage");
    if t.is_none() && usage.is_none() {
        return None;
    }
    let num = |v: Option<&Value>| v.and_then(Value::as_u64);
    let ms = |v: Option<&Value>| v.and_then(Value::as_f64);
    Some(TurnTimings {
        cache_n: num(t.and_then(|t| t.get("cache_n"))),
        prompt_n: num(t.and_then(|t| t.get("prompt_n")))
            .or_else(|| num(usage.and_then(|u| u.get("prompt_tokens")))),
        predicted_n: num(t.and_then(|t| t.get("predicted_n")))
            .or_else(|| num(usage.and_then(|u| u.get("completion_tokens")))),
        prompt_ms: ms(t.and_then(|t| t.get("prompt_ms"))),
        predicted_ms: ms(t.and_then(|t| t.get("predicted_ms"))),
    })
}

#[derive(Debug, Clone)]
pub struct StreamToolCallDelta {
    pub index: usize,
    pub id: Option<String>,
    pub name: Option<String>,
    pub arguments_chunk: Option<String>,
}

#[derive(Default, Debug)]
pub struct ToolCallAccumulator {
    pub id: String,
    pub name: String,
    pub arguments_buf: String,
}

/// Parses one line of SSE from /v1/chat/completions into content or tool call deltas.
pub fn parse_stream_line(line: &str) -> Option<StreamChunkDelta> {
    let data = line.trim().strip_prefix("data:")?.trim();
    if data == "[DONE]" || data.is_empty() {
        return None;
    }
    let value: Value = serde_json::from_str(data).ok()?;
    let timings = parse_timings(&value);
    let empty = json!({});
    let delta = value.pointer("/choices/0/delta").unwrap_or(&empty);

    let content = delta.get("content")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string());

    let mut tool_calls = Vec::new();
    if let Some(calls) = delta.get("tool_calls").and_then(Value::as_array) {
        for c in calls {
            let index = c.get("index").and_then(Value::as_u64).unwrap_or(0) as usize;
            let id = c.get("id").and_then(Value::as_str).map(|s| s.to_string());
            let name = c.pointer("/function/name").and_then(Value::as_str).map(|s| s.to_string());
            let arguments_chunk = c.pointer("/function/arguments").and_then(Value::as_str).map(|s| s.to_string());
            if name.is_some() || arguments_chunk.is_some() || id.is_some() {
                tool_calls.push(StreamToolCallDelta {
                    index,
                    id,
                    name,
                    arguments_chunk,
                });
            }
        }
    }

    let finish_reason = value.pointer("/choices/0/finish_reason")
        .and_then(Value::as_str)
        .map(|s| s.to_string());
    if content.is_some() || !tool_calls.is_empty() || timings.is_some() || finish_reason.is_some() {
        Some(StreamChunkDelta { content, tool_calls, timings, finish_reason })
    } else {
        None
    }
}

/// Returns the length of the longest suffix of `s` that matches a non-empty prefix of `tag`.
pub fn find_tag_prefix_len(s: &str, tag: &str) -> usize {
    for len in (1..=tag.len().min(s.len())).rev() {
        if s.ends_with(&tag[..len]) {
            return len;
        }
    }
    0
}

/// Buffers text chunks to withhold `<tool_call>...</tool_call>` blocks while immediately
/// forwarding conversational text to `on_text`.
#[derive(Default, Debug)]
pub struct StreamToolFilter {
    buffer: String,
    in_tool_call: bool,
}

impl StreamToolFilter {
    #[allow(dead_code)]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn process_chunk<F: FnMut(&str)>(&mut self, chunk: &str, mut on_text: F) {
        self.buffer.push_str(chunk);
        loop {
            if !self.in_tool_call {
                if let Some(idx) = self.buffer.find("<tool_call>") {
                    if idx > 0 {
                        let text = self.buffer[..idx].to_string();
                        on_text(&text);
                    }
                    self.buffer.drain(..idx);
                    self.in_tool_call = true;
                    continue;
                }
                let prefix_len = find_tag_prefix_len(&self.buffer, "<tool_call>");
                if prefix_len > 0 {
                    let safe_len = self.buffer.len() - prefix_len;
                    if safe_len > 0 {
                        let text = self.buffer[..safe_len].to_string();
                        self.buffer.drain(..safe_len);
                        on_text(&text);
                    }
                    break;
                } else {
                    if !self.buffer.is_empty() {
                        let text = std::mem::take(&mut self.buffer);
                        on_text(&text);
                    }
                    break;
                }
            } else {
                if let Some(end_rel) = self.buffer.find("</tool_call>") {
                    let end_idx = end_rel + "</tool_call>".len();
                    self.buffer.drain(..end_idx);
                    self.in_tool_call = false;
                    continue;
                }
                break;
            }
        }
    }

    pub fn finish<F: FnMut(&str)>(mut self, mut on_text: F) {
        if !self.in_tool_call && !self.buffer.is_empty() {
            on_text(&self.buffer);
            self.buffer.clear();
        }
    }
}

#[allow(dead_code)]
/// The text carried by one line of a streamed chat completion ("data: {json}"), if any.
pub fn stream_delta(line: &str) -> Option<String> {
    parse_stream_line(line).and_then(|d| d.content)
}

#[allow(dead_code)]
/// Takes the complete sentences off the front of `buffer`, leaving the unfinished remainder in it.
pub fn take_sentences(buffer: &mut String) -> Option<String> {
    let bytes = buffer.as_bytes();
    let cut = (0..bytes.len()).rev().find(|&i| {
        matches!(bytes[i], b'.' | b'!' | b'?') && bytes.get(i + 1).is_some_and(|b| b.is_ascii_whitespace())
            // "3.5" or "e.g." mid-number/abbreviation is not an end; a sentence is at least a few words long
            && i >= 12
    })?;
    let done = buffer[..=cut].trim().to_string();
    *buffer = buffer[cut + 1..].trim_start().to_string();
    Some(done)
}

/// Takes complete sentences off the front of `buffer`, ensuring that incomplete
/// `<tool_call` tags are withheld and never sliced into.
/// When `first` and no sentence has ended yet, yields at the first clause boundary
/// (comma, colon or semicolon after 40 bytes) so the first audio starts sooner;
/// later parts stay whole sentences so the rest of the answer is not choppy.
pub fn take_streamable_sentences(buffer: &mut String, first: bool) -> Option<String> {
    let limit = buffer.find('<').unwrap_or(buffer.len());
    if limit < 12 {
        return None;
    }
    let slice = &buffer[..limit];
    let bytes = slice.as_bytes();

    let sentence_cut = (0..bytes.len()).rev().find(|&i| {
        matches!(bytes[i], b'.' | b'!' | b'?')
            && (i + 1 == limit || bytes.get(i + 1).is_some_and(|b| b.is_ascii_whitespace()))
            && i >= 10
    });

    let clause_cut = || {
        if !first {
            return None;
        }
        (40..bytes.len()).find(|&i| {
            matches!(bytes[i], b',' | b':' | b';')
                && (bytes.get(i + 1).is_some_and(|b| b.is_ascii_whitespace())
                    || (i + 1 == limit && limit < buffer.len()))
        })
    };
    let cut = sentence_cut.or_else(clause_cut)?;

    let done = buffer[..=cut].trim().to_string();
    *buffer = buffer[cut + 1..].trim_start().to_string();
    (!done.is_empty()).then_some(done)
}

pub(crate) fn random_key() -> Result<String, String> {
    let mut bytes = [0u8; 32];
    #[cfg(windows)]
    {
        #[link(name = "bcrypt")]
        extern "system" {
            fn BCryptGenRandom(
                algorithm: *mut std::ffi::c_void,
                buffer: *mut u8,
                count: u32,
                flags: u32,
            ) -> i32;
        }
        let result = unsafe {
            BCryptGenRandom(
                std::ptr::null_mut(),
                bytes.as_mut_ptr(),
                bytes.len() as u32,
                2,
            )
        };
        if result < 0 {
            return Err("Could not secure the local AI connection.".into());
        }
    }
    #[cfg(not(windows))]
    {
        use std::io::Read;
        std::fs::File::open("/dev/urandom")
            .and_then(|mut f| f.read_exact(&mut bytes))
            .map_err(|e| e.to_string())?;
    }
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}

/// Keep the local prompt well inside its finite context, even for UTF-8 input.
/// Old turns are dropped whole; oversized new questions are shortened explicitly.
pub fn bounded_messages(history: &[Value], query: &str) -> (Vec<Value>, bool) {
    let system = json!({"role":"system","content":"You are Mochi, an offline assistant. Answer clearly in the user's language. Do not claim web access. /no_think"});
    let question = truncate_utf8(query, 11000);
    let mut remaining = 11500usize.saturating_sub(question.len());
    let mut retained = Vec::new();
    for message in history.iter().rev().take(20) {
        let text = message["content"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|p| p["text"].as_str())
            .collect::<Vec<_>>()
            .join("\n");
        if text.len() > remaining {
            break;
        }
        remaining -= text.len();
        retained.push(json!({"role":message["role"],"content":text}));
    }
    retained.reverse();
    // A conversation should start with a user turn, never an orphaned answer.
    while retained.first().is_some_and(|m| m["role"] != "user") {
        retained.remove(0);
    }
    let trimmed = retained.len() < history.len() || question.len() < query.len();
    let mut messages = vec![system];
    messages.extend(retained);
    messages.push(json!({"role":"user","content":question}));
    (messages, trimmed)
}
fn truncate_utf8(text: &str, max: usize) -> &str {
    let mut end = text.len().min(max);
    while !text.is_char_boundary(end) {
        end -= 1;
    }
    &text[..end]
}

/// Retain the ending of a long answer so a short "continue" prompt still works.
pub fn history_reply(text: &str) -> (String, bool) {
    if text.len() <= 2000 {
        return (text.to_string(), false);
    }
    let mut start = text.len() - 2000;
    while !text.is_char_boundary(start) {
        start += 1;
    }
    (format!("[Earlier reply omitted]\n{}", &text[start..]), true)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cpu_launch_never_touches_vulkan() {
        // --n-gpu-layers 0 alone still allocates Vulkan compute buffers and
        // dies on integrated GPUs; the CPU path must disable the device.
        assert_eq!(
            device_args(false),
            ["--n-gpu-layers", "0", "--device", "none", "--no-op-offload"]
        );
        assert_eq!(device_args(true), ["--n-gpu-layers", "99"]);
    }
    #[test]
    fn residency_args_carry_cache_reuse() {
        // Production and the CI gate must agree on chunk cache-reuse, or
        // the gate would measure a launch users never run.
        let plan = launch_plan("balanced", false, 16 << 30, 1 << 30, Some(4));
        let args = residency_launch_args(&plan);
        let pair = args
            .windows(2)
            .find(|w| w[0] == "--cache-reuse")
            .expect("residency args must pass --cache-reuse");
        assert_eq!(pair[1], CACHE_REUSE_MIN_CHUNK);
        assert_eq!(CACHE_REUSE_MIN_CHUNK, "32");
    }
    #[test]
    fn vulkan_launch_falls_back_to_cpu() {
        // Vulkan, then CPU, then CPU with legacy args: an older bundled
        // runtime that rejects the residency flags still starts.
        assert_eq!(
            startup_attempts(true, false),
            [(true, true), (false, true), (false, false)]
        );
        assert_eq!(startup_attempts(false, false), [(false, true), (false, false)]);
        // Low-RAM routine brain: Vulkan is skipped even when present, so
        // the first launch is the pinned CPU one; legacy args still last.
        assert_eq!(startup_attempts(true, true), [(false, true), (false, false)]);
    }
    #[test]
    fn low_ram_routine_brain_forces_pinned_cpu() {
        const GIB: u64 = 1 << 30;
        // The user's laptop (8.3 GB, integrated Vulkan): routine forces CPU,
        // where launch_plan pins the 4B; escalation keeps Vulkan-first.
        assert!(force_cpu_resident("balanced", 83 * GIB / 10));
        assert!(force_cpu_resident("fast", 12 * GIB));
        assert!(!force_cpu_resident("balanced", 12 * GIB + 1));
        assert!(!force_cpu_resident("balanced", 16 * GIB));
        assert!(!force_cpu_resident("deepseek-v4-pro-qwen3.5-9b", 8 * GIB));
        assert!(!force_cpu_resident("default", 8 * GIB));
        // Unmeasured RAM never forces a launch change.
        assert!(!force_cpu_resident("balanced", 0));
    }
    #[test]
    fn routine_chat_gets_preload_context() {
        assert_eq!(chat_context_for("balanced", 500, false), 4096);
        assert_eq!(chat_context_for("balanced", 4000, false), 4096);
        assert_eq!(chat_context_for("balanced", 4001, false), 8192);
        assert_eq!(chat_context_for("balanced", 6201, false), 16384);
        assert_eq!(chat_context_for("balanced", 500, true), 16384);
        assert_eq!(chat_context_for("deepseek-v4-pro-qwen3.5-9b", 500, false), 8192);
    }
    #[test]
    fn residency_plan_pins_only_what_fits() {
        const GIB: u64 = 1 << 30;
        let four_b = 2_912_109_728u64;
        let nine_b = 5_780_092_768u64;
        // The user's laptop: 7.8 GB RAM, CPU fallback — the 4B pins, the 9B
        // (also when it is only serving as the routine fallback) never does.
        assert_eq!(launch_plan("balanced", false, 78 * GIB / 10, four_b, Some(4)).load_mode, "mmap+mlock");
        assert_eq!(launch_plan("deepseek-v4-pro-qwen3.5-9b", false, 78 * GIB / 10, nine_b, Some(4)).load_mode, "mmap");
        assert_eq!(launch_plan("balanced", false, 78 * GIB / 10, nine_b, Some(4)).load_mode, "mmap");
        // A 16 GB machine can pin the escalation brain; Vulkan never pins
        // the host mapping, and unmeasured RAM never pins.
        assert_eq!(launch_plan("default", false, 16 * GIB, nine_b, Some(8)).load_mode, "mmap+mlock");
        assert_eq!(launch_plan("balanced", true, 16 * GIB, four_b, Some(8)).load_mode, "mmap");
        assert_eq!(launch_plan("balanced", false, 0, four_b, None).load_mode, "mmap");
    }
    #[test]
    fn residency_plan_caps_footprint_and_threads() {
        let routine = launch_plan("fast", false, 8 << 30, 2_912_109_728, Some(4));
        assert_eq!((routine.cache_ram_mib, routine.batch, routine.ubatch, routine.threads), (256, 512, 256, 4));
        let escalation = launch_plan("default", false, 16 << 30, 5_780_092_768, Some(16));
        assert_eq!((escalation.cache_ram_mib, escalation.batch, escalation.ubatch, escalation.threads), (512, 1024, 512, 8));
        assert_eq!(launch_plan("fast", false, 8 << 30, 1, None).threads, 4);
    }
    #[test]
    fn routine_tools_get_smaller_context() {
        let small = vec![json!({"role":"user","content":"open wikipedia"})];
        assert_eq!(tools_context_for("balanced", &small, None), 4096);
        assert_eq!(tools_context_for("deepseek-v4-pro-qwen3.5-9b", &small, None), 8192);
        let huge = vec![json!({"role":"system","content":"x".repeat(9500)})];
        assert_eq!(tools_context_for("balanced", &huge, None), 8192, "oversized prompt keeps room");
        // Dense text runs ~2 bytes/token: 7500 bytes can overflow 4096
        // tokens even though plain English at that size would not.
        let dense = vec![json!({"role":"user","content":"x".repeat(7500)})];
        assert_eq!(tools_context_for("balanced", &dense, None), 8192, "dense prompt keeps room");
        let edge = vec![json!({"role":"user","content":"x".repeat(7000)})];
        assert_eq!(tools_context_for("balanced", &edge, None), 4096);
    }
    #[test]
    fn preload_skips_in_flight_and_mismatched_engine() {
        // Nothing running, no turn: the first preload may start the brain.
        assert!(should_preload(false, None, "balanced", 4096));
        // Same profile/context already serving: re-warming is safe.
        assert!(should_preload(false, Some(("balanced", 4096)), "balanced", 4096));
        // A turn in flight is never disturbed, even by a matching warm.
        assert!(!should_preload(true, Some(("balanced", 4096)), "balanced", 4096));
        assert!(!should_preload(true, None, "balanced", 4096));
        // An 8192 or escalation answer must not be dropped for a 4096 warm.
        assert!(!should_preload(false, Some(("balanced", 8192)), "balanced", 4096));
        assert!(!should_preload(false, Some(("deepseek-v4-pro-qwen3.5-9b", 8192)), "balanced", 4096));
        assert!(!should_preload(false, Some(("balanced", 4096)), "fast", 4096));
    }
    #[test]
    fn startup_timeout_falls_through_to_next_attempt() {
        // Vulkan hang -> CPU attempt; residency hang -> legacy attempt.
        assert!(should_try_next_attempt(StartupFailure::TimedOut, 0, 3));
        assert!(should_try_next_attempt(StartupFailure::TimedOut, 1, 3));
        assert!(should_try_next_attempt(StartupFailure::Exited, 0, 2));
        // The last attempt's failure is reported, not retried forever.
        assert!(!should_try_next_attempt(StartupFailure::TimedOut, 2, 3));
        assert!(!should_try_next_attempt(StartupFailure::Exited, 1, 2));
        // Spawn/bind/key failures would repeat identically; report them.
        assert!(!should_try_next_attempt(StartupFailure::Other, 0, 3));
    }
    #[test]
    fn tier_names_the_file_actually_served() {
        assert_eq!(tier_label("Qwen3.5-4B-UD-Q4_K_XL.gguf"), "4B routine");
        assert_eq!(tier_label("DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic.Q4_K_M.gguf"), "9B escalation");
        assert_eq!(tier_label("model.gguf"), "local model");
    }
    #[test]
    fn orphan_sweep_only_kills_our_bundled_server() {
        let target = std::path::Path::new("/app/local-ai/llama-server");
        assert!(is_orphan_server(Some(target), 42, 7, target));
        // Never ourselves, never a user's own llama-server elsewhere.
        assert!(!is_orphan_server(Some(target), 7, 7, target));
        assert!(!is_orphan_server(
            Some(std::path::Path::new("/usr/bin/llama-server")),
            42,
            7,
            target
        ));
        assert!(!is_orphan_server(None, 42, 7, target));
    }
    #[test]
    fn startup_wait_covers_slow_cold_loads() {
        // 500 ms per attempt: at least 4 minutes for paging 8 GB machines,
        // at most 10 so a hung load still fails honestly.
        let wait_ms = STARTUP_ATTEMPTS * 500;
        assert!((240_000..=600_000).contains(&wait_ms), "{wait_ms}");
    }
    #[test]
    fn repaired_pack_is_detected_without_restarting() {
        let root = std::env::temp_dir().join(format!("coucou-pack-repair-{}", std::process::id()));
        std::fs::create_dir_all(&root).unwrap();
        let e = Engine::default();
        e.configure(root.clone());
        assert!(!pack_available(&root));
        std::fs::write(root.join(if cfg!(windows) { "llama-server.exe" } else { "llama-server" }), b"fixture").unwrap();
        // No model yet: the pack is still found, so the missing model can be named and downloaded.
        assert!(pack_available(&e.directory().unwrap()));
        std::fs::remove_dir_all(root).unwrap();
    }
    #[test]
    #[ignore = "runs both bundled CPU models"]
    fn switches_between_fast_and_balanced_models_without_keys() {
        let e = Engine::default();
        e.configure(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../local-ai"));
        let rt = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap();
        let messages = vec![
            json!({"role":"user","content":"What is 2 plus 2? Reply with the number only. /no_think"}),
        ];
        for profile in ["fast", "balanced"] {
            let (reply, _) = rt.block_on(e.reply_profile(&messages, profile)).unwrap();
            assert!(reply.contains('4'), "{profile}: {reply}");
            assert_eq!(e.process.lock().unwrap().as_ref().unwrap().profile, profile);
        }
        e.shutdown();
        assert!(e.process.lock().unwrap().is_none());
    }
    #[test]
    #[ignore = "streams from the real bundled model"]
    fn streams_a_short_answer_from_the_real_model() {
        let e = Engine::default();
        e.configure(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../local-ai"));
        let rt = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
        let messages = vec![json!({"role":"user","content":"Count from one to five in words, then say what 2 plus 2 is. /no_think"})];
        // Load the model first, so the timing below is about answering, not loading.
        rt.block_on(e.reply_profile(&[json!({"role":"user","content":"Say OK. /no_think"})], "fast")).unwrap();
        let (started, mut first, mut pieces) = (std::time::Instant::now(), None, 0);
        let text = rt.block_on(e.reply_stream(&messages, "fast", 160, |_| {
            first.get_or_insert_with(|| started.elapsed());
            pieces += 1;
        })).unwrap();
        assert!(pieces > 1, "the answer arrived in one piece, so nothing was streamed: {text}");
        assert!(text.contains('4') || text.to_lowercase().contains("four"), "{text}");
        println!("Kevo stream live check: first words after {:?}, whole answer after {:?}, {pieces} pieces", first.unwrap(), started.elapsed());
        e.shutdown();
    }
    #[test]
    #[ignore = "starts and cancels real local inference"]
    fn cancellation_stops_the_owned_model_process() {
        let e = Engine::default();
        e.configure(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../local-ai"));
        let rt = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap();
        rt.block_on(async{let messages=vec![json!({"role":"user","content":"Write a very long story about a forest. /no_think"})];tokio::select!{_ = e.reply_profile(&messages,"fast")=>panic!("Inference ended before cancellation test"),_ = tokio::time::sleep(std::time::Duration::from_secs(2))=>{e.shutdown();}}});
        assert!(e.process.lock().unwrap().is_none());
    }
    #[test]
    fn budgets_unicode_and_drops_whole_old_turns() {
        let long = "😀".repeat(4000);
        let h = vec![
            json!({"role":"user","content":[{"text":"old".repeat(3000)}]}),
            json!({"role":"assistant","content":[{"text":"answer"}]}),
        ];
        let (messages, trimmed) = bounded_messages(&h, &long);
        assert!(trimmed);
        assert_eq!(messages.len(), 2);
        assert!(messages[1]["content"].as_str().unwrap().len() <= 11000);
        assert!(messages[1]["content"].as_str().unwrap().ends_with('😀'));
    }
    #[test]
    fn local_authentication_keys_are_random_and_never_persistent() {
        let a = random_key().unwrap();
        let b = random_key().unwrap();
        assert_eq!(a.len(), 64);
        assert_ne!(a, b);
    }
    #[test]
    #[ignore = "runs the real bundled model with a long response budget"]
    fn long_response_uses_expanded_context() {
        let e=Engine::default();e.configure(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../local-ai"));
        let rt=tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
        let messages=vec![json!({"role":"user","content":"Write an approximately 1700-word practical guide to building a weekly reading habit, with eight developed sections and examples. Keep writing until all sections are developed; do not claim or print a word count. /no_think"})];
        let (text,incomplete)=rt.block_on(e.reply_sized(&messages,"fast",true)).unwrap();
        assert!(!text.trim().is_empty());
        assert_eq!(e.process.lock().unwrap().as_ref().unwrap().context,16384);
        println!("Long-response live check: {} words, token-limit reached: {}",text.split_whitespace().count(),incomplete);
        e.shutdown();
    }
    #[test]
    fn continuation_retains_the_ending_of_a_long_answer() {
        let (reply, shortened) = history_reply(&format!("{}ENDING", "😀".repeat(2000)));
        assert!(shortened);
        let history = vec![
            json!({"role":"user","content":[{"text":"question"}]}),
            json!({"role":"assistant","content":[{"text":reply}]}),
        ];
        let (messages, _) = bounded_messages(&history, "Please continue");
        assert_eq!(messages.len(), 4);
        assert!(messages[2]["content"].as_str().unwrap().ends_with("ENDING"));
    }
    #[test]
    fn parses_single_and_chained_tool_calls_and_cleans_tags() {
        let raw = "<tool_call>\n{\"name\": \"open_app\", \"arguments\": {\"name\": \"Brave\"}}\n</tool_call>\n<tool_call>\n{\"name\": \"youtube_search\", \"arguments\": {\"query\": \"lofi\"}}\n</tool_call>";
        let (text, calls) = parse_tool_calls_and_clean_text(raw);
        assert_eq!(text, None);
        assert_eq!(calls.len(), 2);
        assert_eq!(calls[0].name, "open_app");
        assert_eq!(calls[0].arguments["name"], "Brave");
        assert_eq!(calls[1].name, "youtube_search");
        assert_eq!(calls[1].arguments["query"], "lofi");

        // Plain text with no tool call
        let plain = "The sky is blue due to Rayleigh scattering.";
        let (t_plain, c_plain) = parse_tool_calls_and_clean_text(plain);
        assert_eq!(t_plain, Some(plain.to_string()));
        assert!(c_plain.is_empty());

        // Text mixed with tool call
        let mixed = "Opening your browser now: <tool_call>{\"name\":\"open_app\",\"arguments\":{\"name\":\"Chrome\"}}</tool_call>";
        let (t_mix, c_mix) = parse_tool_calls_and_clean_text(mixed);
        assert_eq!(t_mix, Some("Opening your browser now:".to_string()));
        assert_eq!(c_mix.len(), 1);
        assert_eq!(c_mix[0].name, "open_app");
        assert_eq!(c_mix[0].arguments["name"], "Chrome");
        assert!(!t_mix.unwrap().contains("<tool_call>"), "no raw tag leaks");
    }
    #[test]
    fn parses_openai_tool_calls_response() {
        let resp = json!({
            "choices": [{
                "message": {
                    "role": "assistant",
                    "content": null,
                    "tool_calls": [
                        {
                            "type": "function",
                            "function": {
                                "name": "open_site",
                                "arguments": "{\"url\":\"https://github.com\"}"
                            }
                        }
                    ]
                }
            }]
        });
        let parsed = parse_kevo_ask_response(&resp);
        assert_eq!(parsed.text, None);
        assert_eq!(parsed.tool_calls.len(), 1);
        assert_eq!(parsed.tool_calls[0].name, "open_site");
        assert_eq!(parsed.tool_calls[0].arguments["url"], "https://github.com");
    }
    #[test]
    fn tag_prefix_matching_identifies_partial_tool_tags() {
        assert_eq!(find_tag_prefix_len("hello <", "<tool_call>"), 1);
        assert_eq!(find_tag_prefix_len("hello <tool", "<tool_call>"), 5);
        assert_eq!(find_tag_prefix_len("hello <tool_call", "<tool_call>"), 10);
        assert_eq!(find_tag_prefix_len("hello <tool_call>", "<tool_call>"), 11);
        assert_eq!(find_tag_prefix_len("hello world", "<tool_call>"), 0);
        assert_eq!(find_tag_prefix_len("temperature < 10", "<tool_call>"), 0);
    }
    #[test]
    fn stream_tool_filter_withholds_tool_calls_and_streams_text() {
        let mut filter = StreamToolFilter::new();
        let mut streamed = Vec::new();

        // 1. Pure text streaming
        filter.process_chunk("Hello, ", |t| streamed.push(t.to_string()));
        filter.process_chunk("world!", |t| streamed.push(t.to_string()));
        filter.finish(|t| streamed.push(t.to_string()));
        assert_eq!(streamed.concat(), "Hello, world!");

        // 2. Pure tool call streaming - should NOT emit any tool tags or content
        let mut filter2 = StreamToolFilter::new();
        let mut streamed2 = Vec::new();
        filter2.process_chunk("<tool", |t| streamed2.push(t.to_string()));
        assert!(streamed2.is_empty(), "withheld partial opening tag");
        filter2.process_chunk("_call>\n{\"name\":\"timer_set\"}\n</tool_call>", |t| streamed2.push(t.to_string()));
        filter2.finish(|t| streamed2.push(t.to_string()));
        assert!(streamed2.is_empty(), "entire tool call was swallowed");

        // 3. Conversational intro preceding tool call - intro emits immediately
        let mut filter3 = StreamToolFilter::new();
        let mut streamed3 = Vec::new();
        filter3.process_chunk("Setting a timer for you now. <tool", |t| streamed3.push(t.to_string()));
        assert_eq!(streamed3.concat(), "Setting a timer for you now. ");
        filter3.process_chunk("_call>{\"name\":\"timer_set\"}</tool_call>", |t| streamed3.push(t.to_string()));
        filter3.finish(|t| streamed3.push(t.to_string()));
        assert_eq!(streamed3.concat(), "Setting a timer for you now. ");

        // 4. Text following tool call
        let mut filter4 = StreamToolFilter::new();
        let mut streamed4 = Vec::new();
        filter4.process_chunk("<tool_call>{\"name\":\"app\"}</tool_call>All done, sir.", |t| streamed4.push(t.to_string()));
        filter4.finish(|t| streamed4.push(t.to_string()));
        assert_eq!(streamed4.concat(), "All done, sir.");
    }
    #[test]
    fn parse_stream_line_extracts_deltas_and_tool_calls() {
        let content_line = r#"data: {"choices":[{"delta":{"content":"Good morning!"}}]}"#;
        let delta = parse_stream_line(content_line).unwrap();
        assert_eq!(delta.content.as_deref(), Some("Good morning!"));
        assert!(delta.tool_calls.is_empty());

        let tool_line = r#"data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"name":"open_app","arguments":"{\"name\":"}}]}}]}"#;
        let delta2 = parse_stream_line(tool_line).unwrap();
        assert_eq!(delta2.tool_calls.len(), 1);
        assert_eq!(delta2.tool_calls[0].index, 0);
        assert_eq!(delta2.tool_calls[0].name.as_deref(), Some("open_app"));
        assert_eq!(delta2.tool_calls[0].arguments_chunk.as_deref(), Some("{\"name\":"));

        let done_line = "data: [DONE]";
        assert!(parse_stream_line(done_line).is_none());
    }
    #[test]
    fn parse_stream_line_carries_finish_reason_for_continue() {
        // The token-limit chunk often has no content at all; dropping it
        // would silently lose "Use Continue for the next part."
        let d = parse_stream_line(r#"data: {"choices":[{"delta":{},"finish_reason":"length"}]}"#).unwrap();
        assert_eq!(d.finish_reason.as_deref(), Some("length"));
        assert!(d.content.is_none());
        let d = parse_stream_line(r#"data: {"choices":[{"delta":{"content":"hi"},"finish_reason":null}]}"#).unwrap();
        assert_eq!(d.content.as_deref(), Some("hi"));
        assert!(d.finish_reason.is_none());
    }
    #[test]
    fn parse_stream_line_extracts_timings_from_final_chunk() {
        // llama-server's final chunk may carry timings with an empty delta,
        // or usage with no choices at all; both must survive parsing.
        let line = r#"data: {"choices":[{"delta":{},"finish_reason":"stop"}],"timings":{"cache_n":612,"prompt_n":701,"predicted_n":18,"prompt_ms":4200.5,"predicted_ms":900.0},"usage":{"prompt_tokens":701,"completion_tokens":18}}"#;
        let delta = parse_stream_line(line).unwrap();
        let t = delta.timings.unwrap();
        assert_eq!(t.cache_n, Some(612));
        assert_eq!(t.prompt_n, Some(701));
        assert_eq!(t.predicted_n, Some(18));
        assert_eq!(t.prompt_ms, Some(4200.5));

        let usage_only = r#"data: {"choices":[],"usage":{"prompt_tokens":50,"completion_tokens":3}}"#;
        let t2 = parse_stream_line(usage_only).unwrap().timings.unwrap();
        assert_eq!(t2.cache_n, None);
        assert_eq!(t2.prompt_n, Some(50));
        assert_eq!(t2.predicted_n, Some(3));
    }
    #[test]
    fn take_streamable_sentences_guards_against_partial_tags() {
        let mut buf = "I will check that for you right away. <tool_call>{\"name\":\"weather\"}".to_string();
        let s = take_streamable_sentences(&mut buf, true);
        assert_eq!(s, Some("I will check that for you right away.".to_string()));
        assert_eq!(buf, "<tool_call>{\"name\":\"weather\"}");

        let s2 = take_streamable_sentences(&mut buf, true);
        assert_eq!(s2, None);

        let mut buf2 = "First sentence here. Second sentence starts".to_string();
        let s3 = take_streamable_sentences(&mut buf2, true);
        assert_eq!(s3, Some("First sentence here.".to_string()));
        assert_eq!(buf2, "Second sentence starts");
    }

    #[test]
    fn take_streamable_sentences_splits_long_sentence_at_first_clause_boundary() {
        // When a sentence runs long without a period, yields at the first clause boundary after ~40 chars
        let mut buf = "To calculate a 15 percent tip on a 60 dollar restaurant bill step by step, first calculate ten percent which is six dollars".to_string();
        let s = take_streamable_sentences(&mut buf, true);
        assert_eq!(
            s,
            Some("To calculate a 15 percent tip on a 60 dollar restaurant bill step by step,".to_string())
        );
        assert_eq!(buf, "first calculate ten percent which is six dollars");

        // When a clause boundary is too early (< 40 characters), it waits for a sentence end
        let mut buf2 = "Yes, sir, I am working on it right now.".to_string();
        let s2 = take_streamable_sentences(&mut buf2, true);
        assert_eq!(s2, Some("Yes, sir, I am working on it right now.".to_string()));
        assert_eq!(buf2, "");
    }

    fn stream_parts(answer: &str) -> Vec<String> {
        let (mut buf, mut parts) = (String::new(), Vec::new());
        for token in answer.split_inclusive(' ') {
            buf.push_str(token);
            if let Some(part) = take_streamable_sentences(&mut buf, parts.is_empty()) {
                parts.push(part);
            }
        }
        parts.extend((!buf.trim().is_empty()).then(|| buf.trim().to_string()));
        parts
    }

    #[test]
    fn take_streamable_sentences_cuts_only_the_first_part_at_a_clause_when_streamed() {
        let parts = stream_parts("The weather in Nairobi today is sunny and warm, with a high of 27 degrees and a light breeze, a chance of rain after six in the evening, and cooler air overnight, so take a jacket.");
        assert_eq!(parts, vec![
            "The weather in Nairobi today is sunny and warm,",
            "with a high of 27 degrees and a light breeze, a chance of rain after six in the evening, and cooler air overnight, so take a jacket.",
        ]);
        // Numbers and times are never cut inside.
        let parts = stream_parts("The total for your trip comes to about 1,000 dollars and the bus leaves at 3:30 pm on Friday, so plan ahead.");
        assert_eq!(parts[0], "The total for your trip comes to about 1,000 dollars and the bus leaves at 3:30 pm on Friday,");
    }
}
