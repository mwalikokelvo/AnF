//! Bounded, local-only FFmpeg timeline export. The plan arrives as data
//! (order, trims, speed, captions, colour, aspect, ambient) and is
//! re-validated here; filter graphs are built in this file, never accepted
//! from the webview, and user paths never enter a shell.
//!
//! Sound rule: every export has measured sound. Audio level is measured
//! with ffmpeg volumedetect on each trimmed segment and on the rendered
//! file; it must beat mean -60 dB and max -50 dB or the export is refused
//! (a silent AAC track or a silent trim included) and any rendered file
//! deleted. A segment whose source has no audio stream is refused unless
//! the declared ambient/foley track is on, in which case the track is
//! mixed in (optionally ducked under clip audio) and labelled in the file
//! metadata and the receipt, which states the measured level.
//! If the FFmpeg binary is missing, status/export say so plainly and no
//! file is produced — never a fake export.

use serde::{Deserialize, Serialize};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::cell::Cell;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};
#[cfg(not(target_os = "linux"))]
use tauri::Manager;

const MAX_CLIPS: usize = 12;
const MAX_CLIP_BYTES: usize = 64_000_000;
const MAX_TOTAL_BYTES: usize = 128_000_000;
const MAX_EXPORT_SEC: f64 = 600.0;
/// Sound gate thresholds (volumedetect): measured level must beat both.
const SOUND_GATE_MIN_MEAN_DB: f64 = -60.0;
const SOUND_GATE_MIN_MAX_DB: f64 = -50.0;
/// `-fs` output cap; a file at the cap was truncated, never a receipt.
const MAX_OUTPUT_BYTES: u64 = 268_435_456;
/// Demuxers allowed for clip inputs. Playlists (hls/concat/dash) are
/// absent on purpose: they can point ffmpeg at other local files.
const ALLOWED_DEMUXERS: &str = "mov,matroska,webm,avi,mpeg,mpegts,ogg,asf";
const ALLOWED_EXTENSIONS: &[&str] = &[
    "mp4", "mov", "mkv", "webm", "m4v", "avi", "mpg", "mpeg", "ts", "m2ts", "ogv", "wmv",
];
const PROBE_TIMEOUT: Duration = Duration::from_secs(30);
/// Per-export generation fence. video_export_cancel records exactly
/// which generation was cancelled; starting a new export never resets
/// an earlier cancel, and a cancel for one generation cannot kill (or
/// be erased by) another. Bounded runners poll it and kill ffmpeg.
static ACTIVE_GENERATION: AtomicU64 = AtomicU64::new(0);
static CANCELLED_GENERATION: AtomicU64 = AtomicU64::new(0);
static NEXT_GENERATION: AtomicU64 = AtomicU64::new(1);
thread_local! {
    static CURRENT_GENERATION: Cell<u64> = const { Cell::new(0) };
}

fn cancelled_for(generation: u64) -> bool {
    generation != 0 && CANCELLED_GENERATION.load(Ordering::SeqCst) == generation
}

fn cancelled() -> bool {
    cancelled_for(CURRENT_GENERATION.with(|g| g.get()))
}

#[derive(Debug, Clone)]
pub struct VideoClipInput {
    pub name: String,
    pub bytes: Vec<u8>,
}

/// Wire form: base64 (~1.33x) instead of a JSON number array (~4x).
/// The encoded length is capped before any decoding happens.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoClipWire {
    pub name: String,
    pub bytes_base64: String,
}

fn base64_decode(text: &str) -> Result<Vec<u8>, String> {
    fn value(byte: u8) -> Result<u32, String> {
        match byte {
            b'A'..=b'Z' => Ok(u32::from(byte - b'A')),
            b'a'..=b'z' => Ok(u32::from(byte - b'a') + 26),
            b'0'..=b'9' => Ok(u32::from(byte - b'0') + 52),
            b'+' => Ok(62),
            b'/' => Ok(63),
            _ => Err("Clip data was not valid base64.".into()),
        }
    }
    let bytes = text.as_bytes();
    if !bytes.len().is_multiple_of(4) {
        return Err("Clip data was not valid base64.".into());
    }
    let mut out = Vec::with_capacity(bytes.len() / 4 * 3);
    for chunk in bytes.as_chunks::<4>().0 {
        let pad = chunk.iter().filter(|b| **b == b'=').count();
        if pad > 2 || (pad > 0 && chunk[..4 - pad].contains(&b'=')) {
            return Err("Clip data was not valid base64.".into());
        }
        let mut acc: u32 = 0;
        for (i, byte) in chunk.iter().enumerate() {
            let v = if *byte == b'=' { 0 } else { value(*byte)? };
            acc |= v << (18 - 6 * i);
        }
        out.push((acc >> 16) as u8);
        if pad < 2 {
            out.push((acc >> 8) as u8);
        }
        if pad < 1 {
            out.push(acc as u8);
        }
    }
    Ok(out)
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoSegmentInput {
    pub source_index: usize,
    pub trim_start_sec: f64,
    pub trim_end_sec: Option<f64>,
    pub speed: f64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoCaptionInput {
    pub start_sec: f64,
    pub end_sec: f64,
    pub text: String,
}

#[derive(Debug, Clone)]
pub struct VideoExportRequest {
    pub clips: Vec<VideoClipInput>,
    pub segments: Vec<VideoSegmentInput>,
    pub captions: Vec<VideoCaptionInput>,
    /// burned | sidecar | both | none
    pub caption_mode: String,
    /// landscape | vertical | square
    pub aspect: String,
    pub brightness: f64,
    pub contrast: f64,
    pub saturation: f64,
    pub ambient: bool,
    pub duck_ambient: bool,
    pub title: String,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct VideoExportReceipt {
    pub path: String,
    pub sidecar_path: Option<String>,
    pub thumbnail_path: Option<String>,
    pub duration_sec: f64,
    pub width: u32,
    pub height: u32,
    pub audio_present: bool,
    pub audio_label: String,
    /// Measured volumedetect level of the rendered file.
    pub audio_mean_volume_db: Option<f64>,
    pub audio_max_volume_db: Option<f64>,
    pub size_bytes: u64,
    pub sha256: String,
    pub caption_mode: String,
    pub segment_order: Vec<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct VideoFfmpegStatus {
    pub available: bool,
    pub detail: String,
}

fn aspect_size(aspect: &str) -> Result<(u32, u32), String> {
    match aspect {
        "landscape" => Ok((1280, 720)),
        "vertical" => Ok((720, 1280)),
        "square" => Ok((960, 960)),
        _ => Err("Unknown export aspect.".into()),
    }
}

fn validate(req: &VideoExportRequest) -> Result<(u32, u32), String> {
    let size = aspect_size(&req.aspect)?;
    if req.clips.is_empty() || req.clips.len() > MAX_CLIPS {
        return Err("Choose between 1 and 12 clips.".into());
    }
    if req.segments.is_empty() || req.segments.len() > MAX_CLIPS {
        return Err("The timeline needs between 1 and 12 segments.".into());
    }
    if req.clips.iter().any(|c| {
        let ext = c
            .name
            .rsplit('.')
            .next()
            .unwrap_or("")
            .to_ascii_lowercase();
        !c.name.contains('.') || !ALLOWED_EXTENSIONS.contains(&ext.as_str())
    }) {
        return Err(
            "Clips must be plain video containers (mp4, mov, mkv, webm, …).              Playlists are refused — they can point at other files."
                .into(),
        );
    }
    let total: usize = req.clips.iter().map(|c| c.bytes.len()).sum();
    if req.clips.iter().any(|c| c.bytes.is_empty() || c.bytes.len() > MAX_CLIP_BYTES)
        || total > MAX_TOTAL_BYTES
    {
        return Err("Clips must each be under 64 MB and 128 MB in total for this build.".into());
    }
    if !matches!(req.caption_mode.as_str(), "burned" | "sidecar" | "both" | "none") {
        return Err("Unknown caption mode.".into());
    }
    if req.captions.len() > 200
        || req.captions.iter().any(|c| {
            !c.start_sec.is_finite()
                || !c.end_sec.is_finite()
                || c.start_sec < 0.0
                || c.end_sec <= c.start_sec
                || c.text.trim().is_empty()
                || c.text.chars().count() > 200
        })
    {
        return Err("Captions need start before end and short text (200 max).".into());
    }
    if !(-0.5..=0.5).contains(&req.brightness)
        || !(0.5..=1.5).contains(&req.contrast)
        || !(0.0..=2.0).contains(&req.saturation)
    {
        return Err("Colour values are out of range.".into());
    }
    if req.title.chars().count() > 80 || req.title.contains(['\n', '\r']) {
        return Err("Title must be one line of at most 80 characters.".into());
    }
    for seg in &req.segments {
        if seg.source_index >= req.clips.len()
            || !seg.trim_start_sec.is_finite()
            || seg.trim_start_sec < 0.0
            || seg.trim_end_sec.is_some_and(|e| !e.is_finite() || e <= seg.trim_start_sec)
            || !(0.25..=4.0).contains(&seg.speed)
        {
            return Err("A timeline segment is invalid (source, trim or speed).".into());
        }
    }
    Ok(size)
}

#[derive(Debug, Default, Clone, PartialEq)]
struct Probe {
    duration_sec: f64,
    width: u32,
    height: u32,
    has_video: bool,
    has_audio: bool,
    /// Demuxer names from the `Input #0, mov,mp4,…` line.
    format: String,
}

/// Parse `ffmpeg -i` stderr. The bundled runtime ships ffmpeg without
/// ffprobe, so this is the probe of record in the app.
fn parse_probe(stderr: &str) -> Probe {
    let mut probe = Probe::default();
    for line in stderr.lines() {
        let line = line.trim();
        if let Some(rest) = line.strip_prefix("Input #0, ") {
            probe.format = rest.split(", from").next().unwrap_or("").trim().to_string();
        }
        if let Some(rest) = line.strip_prefix("Duration:") {
            let stamp = rest.split(',').next().unwrap_or("").trim();
            let parts: Vec<&str> = stamp.split(':').collect();
            if parts.len() == 3 {
                let h: f64 = parts[0].parse().unwrap_or(0.0);
                let m: f64 = parts[1].parse().unwrap_or(0.0);
                let s: f64 = parts[2].parse().unwrap_or(0.0);
                probe.duration_sec = h * 3600.0 + m * 60.0 + s;
            }
        }
        if line.contains(" Video:") {
            probe.has_video = true;
            // First WxH token after the codec list.
            for token in line.split([' ', ',']) {
                if let Some((w, h)) = token.split_once('x') {
                    if let (Ok(w), Ok(h)) = (w.parse::<u32>(), h.parse::<u32>()) {
                        if w >= 16 && h >= 16 {
                            probe.width = w;
                            probe.height = h;
                            break;
                        }
                    }
                }
            }
        }
        if line.contains(" Audio:") {
            probe.has_audio = true;
        }
    }
    probe
}

/// Run ffmpeg capturing stderr, bounded by `timeout` and cancellable
/// through the generation fence. Returns (success, stderr text).
fn run_capture(mut command: Command, timeout: Duration, what: &str) -> Result<(bool, String), String> {
    command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    let mut child = command
        .spawn()
        .map_err(|_| "FFmpeg could not start.".to_string())?;
    let mut pipe = child.stderr.take();
    let reader = std::thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(p) = pipe.as_mut() {
            let _ = p.read_to_end(&mut buf);
        }
        buf
    });
    let started = Instant::now();
    loop {
        if cancelled() {
            let _ = child.kill();
            let _ = child.wait();
            let _ = reader.join();
            return Err(format!("{what} cancelled."));
        }
        if started.elapsed() > timeout {
            let _ = child.kill();
            let _ = child.wait();
            let _ = reader.join();
            return Err(format!("{what} exceeded its time limit and was stopped."));
        }
        match child.try_wait() {
            Ok(Some(status)) => {
                let buf = reader.join().unwrap_or_default();
                return Ok((status.success(), String::from_utf8_lossy(&buf).to_string()));
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(50)),
            Err(_) => {
                let _ = child.kill();
                let _ = child.wait();
                let _ = reader.join();
                return Err(format!("FFmpeg stopped unexpectedly during {what}."));
            }
        }
    }
}

fn input_command(exe: &Path, path: &Path) -> Command {
    let mut command = Command::new(exe);
    command
        .args([
            "-nostdin",
            "-hide_banner",
            "-protocol_whitelist",
            "file",
            "-format_whitelist",
            ALLOWED_DEMUXERS,
            "-i",
        ])
        .arg(path);
    command
}

fn probe_file(exe: &Path, path: &Path) -> Result<Probe, String> {
    // ffmpeg -i with no output exits non-zero; the probe text is on stderr.
    let (_, stderr) = run_capture(input_command(exe, path), PROBE_TIMEOUT, "Clip probe")?;
    let probe = parse_probe(&stderr);
    // Second layer under -format_whitelist: a playlist demuxer (hls,
    // concat, dash) or an unknown container is refused by name.
    let formats: Vec<&str> = probe.format.split(',').collect();
    let allowed = ["mov", "mp4", "m4a", "matroska", "webm", "avi", "mpeg", "mpegts", "ogg", "asf"];
    if formats.iter().any(|f| matches!(*f, "hls" | "concat" | "dash"))
        || !formats.iter().any(|f| allowed.contains(f))
    {
        return Err(
            "Refused: that file is a playlist or an unsupported container.              Playlists can point at other local files, so only plain video containers are accepted."
                .into(),
        );
    }
    Ok(probe)
}

/// Parse volumedetect output: (mean dB, max dB). Silence reads -91 dB.
fn parse_volume_detect(stderr: &str) -> Option<(f64, f64)> {
    let mut mean = None;
    let mut max = None;
    for line in stderr.lines() {
        if let Some(rest) = line.split("mean_volume:").nth(1) {
            mean = rest.trim().trim_end_matches("dB").trim().parse::<f64>().ok();
        }
        if let Some(rest) = line.split("max_volume:").nth(1) {
            max = rest.trim().trim_end_matches("dB").trim().parse::<f64>().ok();
        }
    }
    match (mean, max) {
        (Some(m), Some(x)) => Some((m, x)),
        _ => None,
    }
}

fn sound_gate_passes(mean_db: f64, max_db: f64) -> bool {
    mean_db > SOUND_GATE_MIN_MEAN_DB && max_db > SOUND_GATE_MIN_MAX_DB
}

/// Measure actual audio level, optionally only a trimmed region.
fn measure_audio_level(
    exe: &Path,
    path: &Path,
    region: Option<(f64, f64)>,
) -> Result<(f64, f64), String> {
    let mut command = Command::new(exe);
    command.args(["-nostdin", "-hide_banner", "-protocol_whitelist", "file", "-format_whitelist", ALLOWED_DEMUXERS]);
    if let Some((start, duration)) = region {
        command
            .arg("-ss")
            .arg(format!("{start:.3}"))
            .arg("-t")
            .arg(format!("{duration:.3}"));
    }
    command
        .arg("-i")
        .arg(path)
        .args(["-map", "0:a:0", "-af", "volumedetect", "-f", "null", "-"]);
    let (_, stderr) = run_capture(command, PROBE_TIMEOUT, "Audio level measurement")?;
    parse_volume_detect(&stderr)
        .ok_or_else(|| "Audio level could not be measured; export refused rather than assumed.".to_string())
}

fn run_bounded(mut command: Command, what: &str, timeout: Duration) -> Result<(), String> {
    command.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    let mut child = command
        .spawn()
        .map_err(|_| format!("FFmpeg could not start for {what}."))?;
    let started = Instant::now();
    loop {
        if cancelled() {
            let _ = child.kill();
            let _ = child.wait();
            return Err(format!("{what} cancelled."));
        }
        if started.elapsed() > timeout {
            let _ = child.kill();
            let _ = child.wait();
            return Err(format!("{what} exceeded its processing time limit."));
        }
        match child.try_wait() {
            Ok(Some(status)) => {
                return if status.success() {
                    Ok(())
                } else {
                    Err(format!(
                        "{what} failed. A clip format may be unsupported or damaged."
                    ))
                };
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(100)),
            Err(_) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(format!("FFmpeg stopped unexpectedly during {what}."));
            }
        }
    }
}

fn atempo_chain(speed: f64) -> String {
    // atempo accepts 0.5..=100 per instance; chain for slow motion.
    let mut parts = Vec::new();
    let mut rest = speed;
    while rest < 0.5 {
        parts.push("atempo=0.5".to_string());
        rest /= 0.5;
    }
    parts.push(format!("atempo={rest:.4}"));
    parts.join(",")
}

fn srt_time(sec: f64) -> String {
    let ms = (sec * 1000.0).round() as u64;
    format!(
        "{:02}:{:02}:{:02},{:03}",
        ms / 3_600_000,
        (ms / 60_000) % 60,
        (ms / 1000) % 60,
        ms % 1000
    )
}

fn build_srt(captions: &[VideoCaptionInput]) -> String {
    let mut sorted: Vec<&VideoCaptionInput> = captions.iter().collect();
    sorted.sort_by(|a, b| a.start_sec.total_cmp(&b.start_sec));
    sorted
        .iter()
        .enumerate()
        .map(|(i, c)| {
            format!(
                "{}\n{} --> {}\n{}\n",
                i + 1,
                srt_time(c.start_sec),
                srt_time(c.end_sec),
                c.text.split_whitespace().collect::<Vec<_>>().join(" ")
            )
        })
        .collect::<Vec<_>>()
        .join("\n")
}

fn title_font() -> Option<PathBuf> {
    let candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "C:\\Windows\\Fonts\\arialbd.ttf",
        "C:\\Windows\\Fonts\\arial.ttf",
    ];
    candidates.iter().map(PathBuf::from).find(|p| p.is_file())
}

/// Escape a path for use inside a filter argument (drawtext fontfile).
fn filter_escape(path: &Path) -> String {
    path.to_string_lossy()
        .replace('\\', "/")
        .replace(':', "\\:")
        .replace('\'', "\\'")
}

/// Title overlay filter. expansion=none: the title is literal text,
/// never drawtext %{...} expansion.
fn drawtext_filter(video_label: &str, font: &Path, width: u32) -> String {
    format!(
        "[{video_label}]drawtext=fontfile='{}':textfile=title.txt:expansion=none:fontcolor=white:\
         fontsize={}:box=1:boxcolor=black@0.55:boxborderw=12:\
         x=(w-text_w)/2:y=h-text_h-90:enable='lt(t,4)'[vtitle]",
        filter_escape(font),
        (width / 28).max(24)
    )
}

#[cfg(test)]
fn execute(
    exe: &Path,
    req: &VideoExportRequest,
    dir: &Path,
) -> Result<VideoExportReceipt, String> {
    execute_generation(exe, req, dir, 0)
}

fn execute_generation(
    exe: &Path,
    req: &VideoExportRequest,
    dir: &Path,
    generation: u64,
) -> Result<VideoExportReceipt, String> {
    if cancelled_for(generation) {
        return Err("Video export cancelled.".into());
    }
    CURRENT_GENERATION.with(|g| g.set(generation));
    let result = (|| {
        let (width, height) = validate(req)?;
        crate::platform::ensure_private_dir(dir).map_err(|e| e.to_string())?;
        let key = crate::local_ai::random_key()?;
        let job = dir.join(format!(".job-{key}"));
        crate::platform::ensure_private_dir(&job).map_err(|e| e.to_string())?;
        let result = execute_in(exe, req, dir, &job, &key, width, height);
        let _ = std::fs::remove_dir_all(&job);
        result
    })();
    CURRENT_GENERATION.with(|g| g.set(0));
    // Cancel that landed at the very end: delete every written file
    // and report cancelled, never success.
    if cancelled_for(generation) {
        if let Ok(receipt) = &result {
            let _ = std::fs::remove_file(&receipt.path);
            if let Some(sidecar) = &receipt.sidecar_path {
                let _ = std::fs::remove_file(sidecar);
            }
            if let Some(thumb) = &receipt.thumbnail_path {
                let _ = std::fs::remove_file(thumb);
            }
        }
        return Err("Video export cancelled.".into());
    }
    result
}

fn execute_in(
    exe: &Path,
    req: &VideoExportRequest,
    dir: &Path,
    job: &Path,
    key: &str,
    width: u32,
    height: u32,
) -> Result<VideoExportReceipt, String> {
    // Stage and probe only clips the timeline actually uses. A removed
    // or otherwise unreferenced clip is never staged, probed or sent on.
    let mut staged_of: std::collections::HashMap<usize, usize> = std::collections::HashMap::new();
    let mut clip_paths: Vec<PathBuf> = Vec::new();
    let mut probes: Vec<Probe> = Vec::new();
    for seg in &req.segments {
        if staged_of.contains_key(&seg.source_index) {
            continue;
        }
        if cancelled() {
            return Err("Video export cancelled.".into());
        }
        let clip = &req.clips[seg.source_index];
        let path = job.join(format!("clip-{}.input", clip_paths.len()));
        std::fs::write(&path, &clip.bytes).map_err(|e| e.to_string())?;
        let probe = probe_file(exe, &path)?;
        if !probe.has_video || probe.duration_sec <= 0.0 {
            return Err(format!(
                "\"{}\" has no readable video stream; export refused.",
                clip.name
            ));
        }
        staged_of.insert(seg.source_index, clip_paths.len());
        clip_paths.push(path);
        probes.push(probe);
    }
    let probe_of = |seg: &VideoSegmentInput| &probes[staged_of[&seg.source_index]];

    // Sound gate + planned duration, from probed truth.
    let mut total = 0.0;
    for seg in &req.segments {
        let probe = probe_of(seg);
        if !probe.has_audio && !req.ambient {
            return Err(format!(
                "Refused: \"{}\" has no sound, and every export must have sound. \
                 Turn the declared ambient/foley track on or remove the silent clip.",
                req.clips[seg.source_index].name
            ));
        }
        let end = seg.trim_end_sec.unwrap_or(probe.duration_sec);
        if seg.trim_start_sec >= probe.duration_sec || end > probe.duration_sec + 0.25 {
            return Err(format!(
                "Trim for \"{}\" runs past its {:.1}s length.",
                req.clips[seg.source_index].name, probe.duration_sec
            ));
        }
        total += (end - seg.trim_start_sec) / seg.speed;
        // Measured sound gate per trimmed segment: an audio stream that
        // is actually silent (silent AAC track, silent trim region) is
        // refused unless the declared ambient track covers it.
        if probe.has_audio && !req.ambient {
            let (mean_db, max_db) = measure_audio_level(
                exe,
                &clip_paths[staged_of[&seg.source_index]],
                Some((seg.trim_start_sec, end - seg.trim_start_sec)),
            )?;
            if !sound_gate_passes(mean_db, max_db) {
                return Err(format!(
                    "Refused: \"{}\" measures silent in the trimmed region                      (mean {mean_db:.1} dB, max {max_db:.1} dB; gate mean > {SOUND_GATE_MIN_MEAN_DB:.0} dB,                      max > {SOUND_GATE_MIN_MAX_DB:.0} dB), and every export must have sound.                      Turn the declared ambient/foley track on or choose a part with sound.",
                    req.clips[seg.source_index].name
                ));
            }
        }
    }
    if total <= 0.0 || total > MAX_EXPORT_SEC {
        return Err("Export must be between a moment and 10 minutes.".into());
    }

    // Filter graph, built here from validated numbers only.
    let mut graph: Vec<String> = Vec::new();
    for (i, seg) in req.segments.iter().enumerate() {
        let probe = probe_of(seg);
        let end = seg.trim_end_sec.unwrap_or(probe.duration_sec);
        graph.push(format!(
            "[{i}:v]trim=start={:.3}:end={:.3},setpts=(PTS-STARTPTS)/{:.4},\
             scale={width}:{height}:force_original_aspect_ratio=decrease,\
             pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p,\
             eq=brightness={:.3}:contrast={:.3}:saturation={:.3}[v{i}]",
            seg.trim_start_sec, end, seg.speed, req.brightness, req.contrast, req.saturation
        ));
        if probe.has_audio {
            graph.push(format!(
                "[{i}:a]atrim=start={:.3}:end={:.3},asetpts=PTS-STARTPTS,{},\
                 aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[a{i}]",
                seg.trim_start_sec,
                end,
                atempo_chain(seg.speed)
            ));
        } else {
            // Silent segment under a declared ambient track: digital silence
            // for the segment so concat keeps one continuous audio stream;
            // the labelled ambient track is mixed over the whole timeline.
            graph.push(format!(
                "anullsrc=channel_layout=stereo:sample_rate=48000,atrim=0:{:.3},\
                 aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[a{i}]",
                (end - seg.trim_start_sec) / seg.speed
            ));
        }
    }
    let concat_inputs: String = (0..req.segments.len())
        .map(|i| format!("[v{i}][a{i}]"))
        .collect();
    graph.push(format!(
        "{concat_inputs}concat=n={}:v=1:a=1[vcat][acat]",
        req.segments.len()
    ));

    // 'both' only when captions exist (and, below, the sidecar is written).
    let effective_caption_mode = if req.captions.is_empty() {
        "none"
    } else {
        req.caption_mode.as_str()
    };
    let mut video_label = "vcat".to_string();
    if matches!(effective_caption_mode, "burned" | "both") {
        std::fs::write(job.join("captions.srt"), build_srt(&req.captions))
            .map_err(|e| e.to_string())?;
        graph.push(
            "[vcat]subtitles=captions.srt:force_style='FontSize=18,PrimaryColour=&HFFFFFF,\
             OutlineColour=&H80000000,BorderStyle=3'[vsub]"
                .to_string(),
        );
        video_label = "vsub".to_string();
    }
    if !req.title.trim().is_empty() {
        let font = title_font().ok_or(
            "No system font was found for the title overlay; clear the title or install a font.",
        )?;
        std::fs::write(job.join("title.txt"), req.title.trim()).map_err(|e| e.to_string())?;
        graph.push(drawtext_filter(&video_label, &font, width));
        video_label = "vtitle".to_string();
    }

    let audio_label_text = if req.ambient {
        graph.push(format!(
            "anoisesrc=color=brown:amplitude=0.02:sample_rate=48000,atrim=0:{total:.3},\
             lowpass=f=400,afade=t=in:st=0:d=0.5,afade=t=out:st={:.3}:d=0.5,\
             aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[amb]",
            (total - 0.5).max(0.0)
        ));
        if req.duck_ambient {
            graph.push("[acat]asplit=2[amain][aside]".to_string());
            graph.push(
                "[amb][aside]sidechaincompress=threshold=0.02:ratio=8:attack=50:release=400[ambd]"
                    .to_string(),
            );
            graph.push("[amain][ambd]amix=inputs=2:duration=first:normalize=0[aout]".to_string());
            "declared ambient/foley track mixed in, ducked under clip audio (labelled in file metadata)"
        } else {
            graph.push("[acat][amb]amix=inputs=2:duration=first:normalize=0[aout]".to_string());
            "declared ambient/foley track mixed in (labelled in file metadata)"
        }
    } else {
        graph.push("[acat]anull[aout]".to_string());
        "original clip audio"
    };

    let output = dir.join(format!("AnF-video-{key}.mp4"));
    let mut command = Command::new(exe);
    command
        .current_dir(job)
        .args([
            "-nostdin",
            "-hide_banner",
            "-loglevel",
            "error",
            "-protocol_whitelist",
            "file",
            "-format_whitelist",
            ALLOWED_DEMUXERS,
            "-threads",
            "2",
        ]);
    for seg in &req.segments {
        command
            .arg("-i")
            .arg(&clip_paths[staged_of[&seg.source_index]]);
    }
    command
        .arg("-filter_complex")
        .arg(graph.join(";"))
        .args(["-map", &format!("[{video_label}]"), "-map", "[aout]"])
        .args([
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
            "-c:a", "aac", "-b:a", "160k", "-ar", "48000",
            "-movflags", "+faststart",
            "-metadata",
        ])
        .arg(format!(
            "comment=Edited locally in AnF (cuts/reorder/trim/speed/captions/colour; no generative pixel edits). Audio: {audio_label_text}."
        ))
        .args(["-fs", MAX_OUTPUT_BYTES.to_string().as_str(), "-n"])
        .arg(&output);
    if let Err(e) = run_bounded(command, "Video export", Duration::from_secs(300)) {
        let _ = std::fs::remove_file(&output);
        return Err(e);
    }

    if cancelled() {
        let _ = std::fs::remove_file(&output);
        return Err("Video export cancelled.".into());
    }
    // Receipt from probing and measuring the finished file, never the plan.
    // A truncated render (-fs cap, short duration, wrong dimensions) or a
    // measured-silent file is a failure, deleted — never a receipt.
    let probe = match probe_file(exe, &output) {
        Ok(probe) => probe,
        Err(e) => {
            let _ = std::fs::remove_file(&output);
            return Err(e);
        }
    };
    let size = std::fs::metadata(&output).map(|m| m.len()).unwrap_or(0);
    let duration_tolerance = (total * 0.1).max(1.0);
    if !probe.has_audio
        || !probe.has_video
        || size == 0
        || size >= MAX_OUTPUT_BYTES - 1024
        || probe.width != width
        || probe.height != height
        || (probe.duration_sec - total).abs() > duration_tolerance
    {
        let _ = std::fs::remove_file(&output);
        return Err(format!(
            "Export failed after rendering: the file was incomplete or truncated              ({:.2}s {}x{} against a planned {total:.2}s {width}x{height}), so it was deleted.",
            probe.duration_sec, probe.width, probe.height
        ));
    }
    let (mean_db, max_db) = match measure_audio_level(exe, &output, None) {
        Ok(level) => level,
        Err(e) => {
            let _ = std::fs::remove_file(&output);
            return Err(e);
        }
    };
    if !sound_gate_passes(mean_db, max_db) {
        let _ = std::fs::remove_file(&output);
        return Err(format!(
            "Export refused after rendering: measured audio is silent              (mean {mean_db:.1} dB, max {max_db:.1} dB; gate mean > {SOUND_GATE_MIN_MEAN_DB:.0} dB,              max > {SOUND_GATE_MIN_MAX_DB:.0} dB), so the file was deleted."
        ));
    }
    if cancelled() {
        let _ = std::fs::remove_file(&output);
        return Err("Video export cancelled.".into());
    }
    let bytes = std::fs::read(&output).map_err(|e| e.to_string())?;
    let sha256 = crate::hashing::sha256_hex(&bytes);

    // 'both' is claimed only when the sidecar was actually written.
    let sidecar_path = if matches!(effective_caption_mode, "sidecar" | "both") {
        let sidecar = dir.join(format!("AnF-video-{key}.srt"));
        if let Err(e) = std::fs::write(&sidecar, build_srt(&req.captions)) {
            let _ = std::fs::remove_file(&output);
            return Err(format!("Caption sidecar could not be written ({e}); export deleted rather than claimed as both."));
        }
        Some(sidecar.to_string_lossy().to_string())
    } else {
        None
    };

    let thumbnail = dir.join(format!("AnF-video-{key}.jpg"));
    let mut thumb_cmd = Command::new(exe);
    thumb_cmd
        .args(["-nostdin", "-hide_banner", "-loglevel", "error", "-ss"])
        .arg(format!("{:.3}", (probe.duration_sec / 2.0).min(1.0)))
        .arg("-i")
        .arg(&output)
        .args(["-frames:v", "1", "-q:v", "3", "-n"])
        .arg(&thumbnail);
    let thumbnail_path =
        if run_bounded(thumb_cmd, "Thumbnail", PROBE_TIMEOUT).is_ok() && thumbnail.is_file() {
        Some(thumbnail.to_string_lossy().to_string())
    } else {
        None
    };

    Ok(VideoExportReceipt {
        path: output.to_string_lossy().to_string(),
        sidecar_path,
        thumbnail_path,
        duration_sec: probe.duration_sec,
        width: probe.width,
        height: probe.height,
        audio_present: probe.has_audio,
        audio_label: audio_label_text.to_string(),
        audio_mean_volume_db: Some(mean_db),
        audio_max_volume_db: Some(max_db),
        size_bytes: size,
        sha256,
        caption_mode: effective_caption_mode.to_string(),
        segment_order: req
            .segments
            .iter()
            .map(|s| req.clips[s.source_index].name.clone())
            .collect(),
    })
}

fn executable(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    #[cfg(target_os = "linux")]
    {
        let _ = app;
        if Command::new("ffmpeg")
            .arg("-version")
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false)
        {
            return Ok(PathBuf::from("ffmpeg"));
        }
        Err("FFmpeg is not installed on this Linux machine, so video export is unavailable. Install the FFmpeg package; nothing was exported.".into())
    }
    #[cfg(not(target_os = "linux"))]
    {
        let bundled = app
            .path()
            .resource_dir()
            .map_err(|e| e.to_string())?
            .join("media/ffmpeg.exe");
        if bundled.is_file() {
            return Ok(bundled);
        }
        #[cfg(debug_assertions)]
        {
            let local = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../media/ffmpeg.exe");
            if local.is_file() {
                return Ok(local);
            }
        }
        Err("The bundled FFmpeg converter is missing, so video export is unavailable. Install the full updated Windows package; nothing was exported.".into())
    }
}

#[tauri::command]
pub fn video_ffmpeg_status(app: tauri::AppHandle) -> VideoFfmpegStatus {
    match executable(&app) {
        Ok(exe) => {
            let version = Command::new(&exe)
                .arg("-version")
                .output()
                .ok()
                .and_then(|o| {
                    String::from_utf8_lossy(&o.stdout)
                        .lines()
                        .next()
                        .map(str::to_string)
                })
                .unwrap_or_else(|| "FFmpeg".to_string());
            VideoFfmpegStatus {
                available: true,
                detail: format!("Local export ready: {version}"),
            }
        }
        Err(detail) => VideoFfmpegStatus {
            available: false,
            detail,
        },
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoExportWireRequest {
    /// Per-export generation from the panel's ExportGate; a cancel for
    /// this generation is honoured even if it arrived before this call.
    #[serde(default)]
    pub generation: Option<u64>,
    pub clips: Vec<VideoClipWire>,
    pub segments: Vec<VideoSegmentInput>,
    pub captions: Vec<VideoCaptionInput>,
    pub caption_mode: String,
    pub aspect: String,
    pub brightness: f64,
    pub contrast: f64,
    pub saturation: f64,
    pub ambient: bool,
    pub duck_ambient: bool,
    pub title: String,
}

impl VideoExportWireRequest {
    fn decode(self) -> Result<VideoExportRequest, String> {
        // Encoded-length cap enforced before decoding any clip.
        let max_encoded = MAX_CLIP_BYTES.div_ceil(3) * 4;
        let mut clips = Vec::with_capacity(self.clips.len());
        for clip in self.clips {
            if clip.bytes_base64.len() > max_encoded {
                return Err("Clips must each be under 64 MB and 128 MB in total for this build.".into());
            }
            clips.push(VideoClipInput {
                name: clip.name,
                bytes: base64_decode(&clip.bytes_base64)?,
            });
        }
        Ok(VideoExportRequest {
            clips,
            segments: self.segments,
            captions: self.captions,
            caption_mode: self.caption_mode,
            aspect: self.aspect,
            brightness: self.brightness,
            contrast: self.contrast,
            saturation: self.saturation,
            ambient: self.ambient,
            duck_ambient: self.duck_ambient,
            title: self.title,
        })
    }
}

#[tauri::command]
pub fn video_export_cancel(generation: Option<u64>) {
    let target = generation
        .filter(|g| *g != 0)
        .unwrap_or_else(|| ACTIVE_GENERATION.load(Ordering::SeqCst));
    if target != 0 {
        CANCELLED_GENERATION.store(target, Ordering::SeqCst);
    }
}

#[tauri::command]
pub async fn video_export(
    app: tauri::AppHandle,
    request: VideoExportWireRequest,
) -> Result<VideoExportReceipt, String> {
    // Never reset a cancel: a generation cancelled during the panel's
    // File.arrayBuffer() read stays cancelled when this call lands.
    let generation = request
        .generation
        .filter(|g| *g != 0)
        .unwrap_or_else(|| NEXT_GENERATION.fetch_add(1, Ordering::SeqCst));
    if cancelled_for(generation) {
        return Err("Video export cancelled.".into());
    }
    ACTIVE_GENERATION.store(generation, Ordering::SeqCst);
    let request = request.decode()?;
    validate(&request)?;
    let exe = executable(&app)?;
    let dir = crate::settings::local_dir().join("documents/video-exports");
    let result = tokio::task::spawn_blocking(move || {
        execute_generation(&exe, &request, &dir, generation)
    })
    .await
    .map_err(|_| "Video export stopped.".to_string())?;
    if cancelled_for(generation) {
        if let Ok(receipt) = &result {
            let _ = std::fs::remove_file(&receipt.path);
            if let Some(sidecar) = &receipt.sidecar_path {
                let _ = std::fs::remove_file(sidecar);
            }
            if let Some(thumb) = &receipt.thumbnail_path {
                let _ = std::fs::remove_file(thumb);
            }
        }
        return Err("Video export cancelled.".into());
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ffmpeg() -> Option<PathBuf> {
        Command::new("ffmpeg")
            .arg("-version")
            .output()
            .ok()
            .filter(|o| o.status.success())
            .map(|_| PathBuf::from("ffmpeg"))
    }

    fn fixture(exe: &Path, dir: &Path, name: &str, colour: &str, tone: Option<u32>) -> Vec<u8> {
        let path = dir.join(name);
        let mut cmd = Command::new(exe);
        cmd.args(["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i"])
            .arg(format!("color={colour}:size=320x240:rate=30:duration=2"));
        if let Some(freq) = tone {
            cmd.args(["-f", "lavfi", "-i"])
                .arg(format!("sine=frequency={freq}:sample_rate=44100:duration=2"));
        }
        cmd.args(["-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p"]);
        if tone.is_some() {
            cmd.args(["-c:a", "aac", "-shortest"]);
        }
        cmd.arg(&path);
        assert!(cmd.status().unwrap().success(), "fixture {name}");
        std::fs::read(&path).unwrap()
    }

    fn request(clips: Vec<VideoClipInput>) -> VideoExportRequest {
        VideoExportRequest {
            clips,
            segments: vec![],
            captions: vec![],
            caption_mode: "both".into(),
            aspect: "landscape".into(),
            brightness: 0.0,
            contrast: 1.0,
            saturation: 1.0,
            ambient: false,
            duck_ambient: true,
            title: String::new(),
        }
    }

    fn seg(source_index: usize, start: f64, end: Option<f64>, speed: f64) -> VideoSegmentInput {
        VideoSegmentInput {
            source_index,
            trim_start_sec: start,
            trim_end_sec: end,
            speed,
        }
    }

    /// Dominant channel of the frame at `at` seconds: 'r', 'g' or 'b'.
    fn frame_channel(exe: &Path, file: &str, at: f64) -> char {
        let out = Command::new(exe)
            .args(["-nostdin", "-hide_banner", "-loglevel", "error", "-ss"])
            .arg(format!("{at}"))
            .arg("-i")
            .arg(file)
            .args(["-frames:v", "1", "-vf", "scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"])
            .output()
            .unwrap();
        let px = &out.stdout;
        assert!(px.len() >= 3, "frame probe bytes");
        let (r, g, b) = (px[0], px[1], px[2]);
        if r >= g && r >= b {
            'r'
        } else if b >= g {
            'b'
        } else {
            'g'
        }
    }

    #[test]
    fn cancelled_generation_stays_cancelled_and_does_not_touch_others() {
        // Unique generations so parallel tests (generation 0) are untouched.
        video_export_cancel(Some(9_876_543_210));
        assert!(cancelled_for(9_876_543_210));
        assert!(!cancelled_for(9_876_543_211));
        assert!(!cancelled_for(0));
        // A new export starting must not reset the earlier cancel:
        // execute_generation refuses before writing anything.
        let dir = std::env::temp_dir().join("anf-video-cancelled-generation-test");
        let err = execute_generation(
            Path::new("ffmpeg"),
            &request(vec![]),
            &dir,
            9_876_543_210,
        )
        .unwrap_err();
        assert!(err.contains("cancelled"), "{err}");
    }

    #[test]
    fn probe_parser_reads_duration_streams_and_size() {
        let text = "  Duration: 00:01:02.50, start: 0.000000, bitrate: 1000 kb/s\n\
                    Stream #0:0: Video: h264, yuv420p, 1280x720, 30 fps\n\
                    Stream #0:1: Audio: aac, 48000 Hz, stereo";
        let probe = parse_probe(text);
        assert_eq!(probe.duration_sec, 62.5);
        assert_eq!((probe.width, probe.height), (1280, 720));
        assert!(probe.has_video && probe.has_audio);
        assert!(!parse_probe("Duration: 00:00:02.00\nStream #0:0: Video: h264, 320x240").has_audio);
    }

    #[test]
    fn validation_rejects_bad_plans() {
        let mut req = request(vec![VideoClipInput { name: "a.mp4".into(), bytes: vec![1] }]);
        req.segments = vec![seg(0, 0.0, None, 9.0)];
        assert!(validate(&req).is_err());
        req.segments = vec![seg(3, 0.0, None, 1.0)];
        assert!(validate(&req).is_err());
        req.segments = vec![seg(0, 0.0, None, 1.0)];
        req.aspect = "diagonal".into();
        assert!(validate(&req).is_err());
    }

    #[test]
    fn synthetic_reorder_trim_caption_export_is_probed() {
        let Some(exe) = ffmpeg() else { return };
        let dir = std::env::temp_dir().join(format!("anf-video-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let red = fixture(&exe, &dir, "red.mp4", "red", Some(440));
        let blue = fixture(&exe, &dir, "blue.mp4", "blue", Some(880));
        let mut req = request(vec![
            VideoClipInput { name: "red.mp4".into(), bytes: red },
            VideoClipInput { name: "blue.mp4".into(), bytes: blue },
        ]);
        // Reorder blue first, trim both, speed the second up, caption, title.
        req.segments = vec![seg(1, 0.0, Some(1.5), 1.0), seg(0, 0.5, Some(2.0), 1.5)];
        req.captions = vec![VideoCaptionInput {
            start_sec: 0.0,
            end_sec: 1.4,
            text: "Blue first, by command".into(),
        }];
        req.title = "Synthetic proof".into();
        req.contrast = 1.1;
        let receipt = execute(&exe, &req, &dir.join("out")).unwrap();
        // 1.5s + 1.5s/1.5 = 2.5s.
        assert!((receipt.duration_sec - 2.5).abs() < 0.35, "{}", receipt.duration_sec);
        assert_eq!((receipt.width, receipt.height), (1280, 720));
        assert!(receipt.audio_present);
        // Measured level on the receipt, beating the named gate.
        assert!(sound_gate_passes(
            receipt.audio_mean_volume_db.unwrap(),
            receipt.audio_max_volume_db.unwrap()
        ));
        assert_eq!(receipt.caption_mode, "both");
        eprintln!("RECEIPT {receipt:?}");
        assert_eq!(receipt.segment_order, vec!["blue.mp4", "red.mp4"]);
        assert!(receipt.size_bytes > 10_000);
        assert_eq!(receipt.sha256.len(), 64);
        let sidecar = receipt.sidecar_path.clone().expect("sidecar");
        assert!(std::fs::read_to_string(&sidecar).unwrap().contains("Blue first"));
        assert!(receipt.thumbnail_path.as_ref().is_some_and(|p| Path::new(p).is_file()));
        // Order proven in pixels: blue first, red after the cut.
        assert_eq!(frame_channel(&exe, &receipt.path, 0.4), 'b');
        assert_eq!(frame_channel(&exe, &receipt.path, 2.1), 'r');
        // ffprobe cross-check when present.
        if let Ok(out) = Command::new("ffprobe")
            .args(["-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0"])
            .arg(&receipt.path)
            .output()
        {
            let streams = String::from_utf8_lossy(&out.stdout).to_string();
            assert!(streams.contains("video") && streams.contains("audio"), "{streams}");
        }
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn silent_clip_refused_unless_declared_ambient() {
        let Some(exe) = ffmpeg() else { return };
        let dir = std::env::temp_dir().join(format!("anf-video-silent-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let silent = fixture(&exe, &dir, "silent.mp4", "green", None);
        let mut req = request(vec![VideoClipInput { name: "silent.mp4".into(), bytes: silent }]);
        req.segments = vec![seg(0, 0.0, Some(1.0), 1.0)];
        req.aspect = "vertical".into();
        let refused = execute(&exe, &req, &dir.join("out")).unwrap_err();
        assert!(refused.contains("no sound"), "{refused}");
        req.ambient = true;
        let receipt = execute(&exe, &req, &dir.join("out")).unwrap();
        assert!(receipt.audio_present);
        assert!(receipt.audio_label.contains("declared ambient/foley"));
        assert_eq!((receipt.width, receipt.height), (720, 1280));
        let _ = std::fs::remove_dir_all(&dir);
    }
    #[test]
    fn volume_detect_parse_and_gate_thresholds() {
        let silent = "[Parsed_volumedetect_0 @ 0x0] mean_volume: -91.0 dB\n\
                      [Parsed_volumedetect_0 @ 0x0] max_volume: -91.0 dB";
        assert_eq!(parse_volume_detect(silent), Some((-91.0, -91.0)));
        assert!(!sound_gate_passes(-91.0, -91.0));
        // Declared ambient measured on this toolchain: mean -50.1, max -37.2.
        assert!(sound_gate_passes(-50.1, -37.2));
        assert!(!sound_gate_passes(-61.0, -10.0));
        assert!(!sound_gate_passes(-20.0, -51.0));
        assert_eq!(parse_volume_detect("no levels here"), None);
    }

    #[test]
    fn playlist_and_base64_and_title_literal_guards() {
        // Playlist names are refused in validation before any probing.
        let mut req = request(vec![VideoClipInput {
            name: "evil.m3u8".into(),
            bytes: vec![1, 2, 3],
        }]);
        req.segments = vec![seg(0, 0.0, None, 1.0)];
        assert!(validate(&req).unwrap_err().contains("Playlists are refused"));
        // Probe format line names the demuxer.
        let probe = parse_probe("Input #0, hls, from 'evil.m3u8':\n  Duration: 00:00:02.00");
        assert_eq!(probe.format, "hls");
        // Base64 wire form round-trips and rejects junk.
        assert_eq!(base64_decode("aGVsbG8=").unwrap(), b"hello");
        assert_eq!(base64_decode("aGk=").unwrap(), b"hi");
        assert!(base64_decode("not!base64").is_err());
        assert!(base64_decode("abc").is_err());
        // Title is literal: expansion disabled in the filter.
        let filter = drawtext_filter("vcat", Path::new("/fonts/DejaVuSans-Bold.ttf"), 1280);
        assert!(filter.contains("expansion=none"), "{filter}");
        assert!(filter.contains("textfile=title.txt"), "{filter}");
    }

    fn silent_aac_fixture(exe: &Path, dir: &Path, name: &str) -> Vec<u8> {
        let path = dir.join(name);
        let status = Command::new(exe)
            .args(["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i"])
            .arg("color=green:size=320x240:rate=30:duration=2")
            .args(["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000", "-t", "2"])
            .args(["-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-c:a", "aac"])
            .arg(&path)
            .status()
            .unwrap();
        assert!(status.success(), "silent aac fixture");
        std::fs::read(&path).unwrap()
    }

    #[test]
    fn silent_aac_track_refused_by_measured_gate() {
        let Some(exe) = ffmpeg() else { return };
        let dir = std::env::temp_dir().join(format!("anf-video-silent-aac-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        // An AAC track exists but measures silent: stream presence is not sound.
        let silent = silent_aac_fixture(&exe, &dir, "silent-aac.mp4");
        let mut req = request(vec![VideoClipInput { name: "silent-aac.mp4".into(), bytes: silent }]);
        req.segments = vec![seg(0, 0.0, Some(1.5), 1.0)];
        let refused = execute(&exe, &req, &dir.join("out")).unwrap_err();
        assert!(refused.contains("measures silent"), "{refused}");
        assert!(refused.contains("dB"), "{refused}");
        // Declared ambient covers it, and the rendered level is measured.
        req.ambient = true;
        let receipt = execute(&exe, &req, &dir.join("out")).unwrap();
        assert!(sound_gate_passes(
            receipt.audio_mean_volume_db.unwrap(),
            receipt.audio_max_volume_db.unwrap()
        ));
        // No captions: caption mode is none, never a hollow "both".
        assert_eq!(receipt.caption_mode, "none");
        assert!(receipt.sidecar_path.is_none());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn unreferenced_clip_is_never_staged_or_probed() {
        let Some(exe) = ffmpeg() else { return };
        let dir = std::env::temp_dir().join(format!("anf-video-removed-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let tone = fixture(&exe, &dir, "tone.mp4", "red", Some(440));
        // Garbage bytes in an unreferenced (removed) clip must not matter:
        // it is not staged or probed. Title expansion text stays literal.
        let mut req = request(vec![
            VideoClipInput { name: "tone.mp4".into(), bytes: tone },
            VideoClipInput { name: "removed.mp4".into(), bytes: vec![0u8; 64] },
        ]);
        req.segments = vec![seg(0, 0.0, Some(1.0), 1.0)];
        req.title = "%{localtime} literal".into();
        let receipt = execute(&exe, &req, &dir.join("out")).unwrap();
        assert_eq!(receipt.segment_order, vec!["tone.mp4"]);
        let _ = std::fs::remove_dir_all(&dir);
    }

}
