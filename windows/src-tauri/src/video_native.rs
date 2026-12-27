//! Bounded, local-only FFmpeg timeline export. The plan arrives as data
//! (order, trims, speed, captions, colour, aspect, ambient) and is
//! re-validated here; filter graphs are built in this file, never accepted
//! from the webview, and user paths never enter a shell.
//!
//! Sound rule: every export has sound. A segment whose source has no audio
//! stream is refused unless the declared ambient/foley track is on, in which
//! case the track is mixed in (optionally ducked under clip audio) and
//! labelled in the file metadata and the receipt. The finished file is
//! probed again and deleted rather than delivered if audio is missing.
//! If the FFmpeg binary is missing, status/export say so plainly and no
//! file is produced — never a fake export.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};
#[cfg(not(target_os = "linux"))]
use tauri::Manager;

const MAX_CLIPS: usize = 12;
const MAX_CLIP_BYTES: usize = 64_000_000;
const MAX_TOTAL_BYTES: usize = 128_000_000;
const MAX_EXPORT_SEC: f64 = 600.0;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoClipInput {
    pub name: String,
    pub bytes: Vec<u8>,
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

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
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
}

/// Parse `ffmpeg -i` stderr. The bundled runtime ships ffmpeg without
/// ffprobe, so this is the probe of record in the app.
fn parse_probe(stderr: &str) -> Probe {
    let mut probe = Probe::default();
    for line in stderr.lines() {
        let line = line.trim();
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
            for token in line.split(|c: char| c == ' ' || c == ',') {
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

fn probe_file(exe: &Path, path: &Path) -> Result<Probe, String> {
    let out = Command::new(exe)
        .args(["-nostdin", "-hide_banner", "-protocol_whitelist", "file", "-i"])
        .arg(path)
        .stdin(Stdio::null())
        .output()
        .map_err(|_| "FFmpeg could not start.".to_string())?;
    // ffmpeg -i with no output exits non-zero; the probe text is on stderr.
    Ok(parse_probe(&String::from_utf8_lossy(&out.stderr)))
}

fn run_bounded(mut command: Command, what: &str) -> Result<(), String> {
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
        if started.elapsed() > Duration::from_secs(300) {
            let _ = child.kill();
            let _ = child.wait();
            return Err(format!("{what} exceeded the five-minute processing limit."));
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

fn execute(
    exe: &Path,
    req: &VideoExportRequest,
    dir: &Path,
) -> Result<VideoExportReceipt, String> {
    let (width, height) = validate(req)?;
    crate::platform::ensure_private_dir(dir).map_err(|e| e.to_string())?;
    let key = crate::local_ai::random_key()?;
    let job = dir.join(format!(".job-{key}"));
    crate::platform::ensure_private_dir(&job).map_err(|e| e.to_string())?;
    let result = execute_in(exe, req, dir, &job, &key, width, height);
    let _ = std::fs::remove_dir_all(&job);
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
    // Stage clip bytes; probe each source once.
    let mut clip_paths = Vec::new();
    let mut probes = Vec::new();
    for (i, clip) in req.clips.iter().enumerate() {
        let path = job.join(format!("clip-{i}.input"));
        std::fs::write(&path, &clip.bytes).map_err(|e| e.to_string())?;
        let probe = probe_file(exe, &path)?;
        if !probe.has_video || probe.duration_sec <= 0.0 {
            return Err(format!(
                "\"{}\" has no readable video stream; export refused.",
                clip.name
            ));
        }
        clip_paths.push(path);
        probes.push(probe);
    }

    // Sound gate + planned duration, from probed truth.
    let mut total = 0.0;
    for seg in &req.segments {
        let probe = &probes[seg.source_index];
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
    }
    if total <= 0.0 || total > MAX_EXPORT_SEC {
        return Err("Export must be between a moment and 10 minutes.".into());
    }

    // Filter graph, built here from validated numbers only.
    let mut graph: Vec<String> = Vec::new();
    for (i, seg) in req.segments.iter().enumerate() {
        let probe = &probes[seg.source_index];
        let end = seg.trim_end_sec.unwrap_or(probe.duration_sec);
        graph.push(format!(
            "[{i}:v]trim=start={:.3}:end={:.3},setpts=(PTS-STARTPTS)/{:.4},\
             scale={width}:{height}:force_original_aspect_ratio=decrease,\
             pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p,\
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

    let mut video_label = "vcat".to_string();
    if matches!(req.caption_mode.as_str(), "burned" | "both") && !req.captions.is_empty() {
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
        graph.push(format!(
            "[{video_label}]drawtext=fontfile='{}':textfile=title.txt:fontcolor=white:\
             fontsize={}:box=1:boxcolor=black@0.55:boxborderw=12:\
             x=(w-text_w)/2:y=h-text_h-90:enable='lt(t,4)'[vtitle]",
            filter_escape(&font),
            (width / 28).max(24)
        ));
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
            "-threads",
            "2",
        ]);
    for seg in &req.segments {
        command.arg("-i").arg(&clip_paths[seg.source_index]);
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
        .args(["-fs", "268435456", "-n"])
        .arg(&output);
    if let Err(e) = run_bounded(command, "Video export") {
        let _ = std::fs::remove_file(&output);
        return Err(e);
    }

    // Receipt from probing the finished file, never from the plan.
    let probe = probe_file(exe, &output)?;
    let size = std::fs::metadata(&output).map(|m| m.len()).unwrap_or(0);
    if !probe.has_audio || !probe.has_video || size == 0 {
        let _ = std::fs::remove_file(&output);
        return Err(
            "Export refused after rendering: the file did not carry both picture and sound, so it was deleted."
                .into(),
        );
    }
    let bytes = std::fs::read(&output).map_err(|e| e.to_string())?;
    let sha256 = format!("{:x}", Sha256::digest(&bytes));

    let sidecar_path = if matches!(req.caption_mode.as_str(), "sidecar" | "both")
        && !req.captions.is_empty()
    {
        let sidecar = dir.join(format!("AnF-video-{key}.srt"));
        std::fs::write(&sidecar, build_srt(&req.captions)).map_err(|e| e.to_string())?;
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
    let thumbnail_path = if run_bounded(thumb_cmd, "Thumbnail").is_ok() && thumbnail.is_file() {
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
        size_bytes: size,
        sha256,
        caption_mode: req.caption_mode.clone(),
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

#[tauri::command]
pub async fn video_export(
    app: tauri::AppHandle,
    request: VideoExportRequest,
) -> Result<VideoExportReceipt, String> {
    validate(&request)?;
    let exe = executable(&app)?;
    let dir = crate::settings::local_dir().join("documents/video-exports");
    tokio::task::spawn_blocking(move || execute(&exe, &request, &dir))
        .await
        .map_err(|_| "Video export stopped.".to_string())?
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
}
