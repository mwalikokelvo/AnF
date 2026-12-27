// Timeline video editor panel: preview surface, typed commands, reorder /
// trim / speed controls, captions, colour, title, aspect, ambient/duck and
// a sound-gated local FFmpeg export with a probed receipt. Model and rules
// live in shared/domain/video-timeline.ts; rendering lives in the native
// video_export command. When FFmpeg (or the native shell) is missing this
// panel says so and exports nothing — the sidecar/project downloads are
// labelled as exactly what they are, never as a rendered video.
import { invoke } from '@tauri-apps/api/core';
import { h } from '../views/dom';
import {
  ExportGate, HONESTY_LINES, addClip, applyCommand, buildSrt, checkClipSizes, emptyProject,
  exportPayload, formatReceipt, planExport, totalDurationSec,
  type ExportReceipt, type VideoProject,
} from '../../../shared/domain/video-timeline';

/** Base64 in chunks: ~1.33x the bytes over IPC instead of a JSON number
 *  array at ~4x. The native side caps the encoded length before decoding. */
function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

interface FfmpegStatus { available: boolean; detail: string }

export function createVideoTimelinePanel(options: { notify?: (msg: string) => void }): HTMLElement {
  let project: VideoProject = emptyProject();
  const files = new Map<string, File>();
  // Object URLs are minted at the sink from the File itself, never
  // carried as strings (CodeQL js/xss-through-dom root fix).
  let previewUrl = '';
  let previewClipId = '';
  let previewIndex = 0;
  let seq = 0;
  const exportGate = new ExportGate(Date.now());
  let activeExport = 0;

  const status = h('p', { class: 'hint video-timeline-status', role: 'status', text: 'Checking for the local FFmpeg exporter…' });
  const message = h('p', { class: 'hint video-timeline-message', role: 'status' });
  const list = h('div', { class: 'video-timeline-list' });
  const receipt = h('pre', { class: 'video-timeline-receipt', hidden: true, style: 'white-space:pre-wrap;overflow-wrap:anywhere' });
  const video = h('video', {
    class: 'video-timeline-preview', controls: true, playsInline: true,
    style: 'width:100%;max-width:640px;aspect-ratio:16/9;background:#000;border-radius:12px',
  }) as HTMLVideoElement;
  const overlay = h('div', {
    class: 'video-timeline-overlay', text: 'Add clips you own, then command the timeline.',
    style: 'margin-top:6px;font-weight:600',
  });

  const say = (text: string) => { message.textContent = text; options.notify?.(text); };

  function renderList() {
    list.replaceChildren();
    if (!project.items.length) {
      list.append(h('p', { class: 'hint', text: 'No clips yet. Owned/licensed media only — nothing is uploaded; export is local.' }));
    }
    project.items.forEach((item, i) => {
      const clip = project.clips.find((c) => c.id === item.clipId)!;
      const trim = h('span', {
        class: 'hint',
        text: `trim ${item.trimStartSec}s–${item.trimEndSec ?? 'end'} · ${item.speed}x · ` +
          (clip.hasAudio === null ? 'audio checked at export' : clip.hasAudio ? 'has audio' : 'SILENT'),
      });
      const up = h('button', { type: 'button', text: '↑', 'aria-label': `Move clip ${i + 1} earlier` }) as HTMLButtonElement;
      const down = h('button', { type: 'button', text: '↓', 'aria-label': `Move clip ${i + 1} later` }) as HTMLButtonElement;
      const preview = h('button', { type: 'button', text: 'Preview' }) as HTMLButtonElement;
      up.disabled = i === 0;
      down.disabled = i === project.items.length - 1;
      up.addEventListener('click', () => run(`move ${i + 1} to ${i}`));
      down.addEventListener('click', () => run(`move ${i + 1} to ${i + 2}`));
      preview.addEventListener('click', () => playFrom(i));
      list.append(h('div', {
        class: 'row video-timeline-row',
        style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0',
      },
        h('strong', { text: `${i + 1}. ${clip.name}` }), trim, up, down, preview));
    });
    const total = totalDurationSec(project);
    overlay.textContent = project.items.length
      ? `Timeline: ${project.items.length} clip(s), about ${total.toFixed(1)}s · ${project.aspect} · captions ${project.captionMode}` +
        `${project.ambient ? ` · declared ambient${project.duckAmbient ? ' (ducked)' : ''}` : ''}` +
        `${project.title ? ` · title "${project.title}"` : ''}`
      : 'Add clips you own, then command the timeline.';
  }

  function playFrom(index: number) {
    const item = project.items[index];
    if (!item) return;
    previewIndex = index;
    const file = files.get(item.clipId);
    if (!file) return;
    if (previewClipId !== item.clipId) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(file);
      previewClipId = item.clipId;
      video.src = previewUrl;
    }
    video.playbackRate = item.speed;
    video.currentTime = item.trimStartSec;
    void video.play().catch(() => say('Preview could not play this clip in the webview; export still probes it natively.'));
  }

  // A clip that plays to its natural end is paused+ended, so timeupdate
  // alone never rolls on: the ended event advances the preview.
  video.addEventListener('ended', () => {
    if (previewIndex + 1 < project.items.length) playFrom(previewIndex + 1);
    else say('Preview finished.');
  });
  // Preview honours trims/order/speed: at a segment's end, roll to the next.
  video.addEventListener('timeupdate', () => {
    const item = project.items[previewIndex];
    if (!item || video.paused) return;
    const clip = project.clips.find((c) => c.id === item.clipId);
    const end = item.trimEndSec ?? clip?.durationSec ?? Infinity;
    if (video.currentTime >= end - 0.05) {
      if (previewIndex + 1 < project.items.length) playFrom(previewIndex + 1);
      else video.pause();
    }
  });

  function run(command: string) {
    try {
      const result = applyCommand(project, command);
      project = result.project;
      // Files for clips no longer in the project are dropped, not kept
      // around to be sent or probed later.
      for (const id of [...files.keys()]) {
        if (!project.clips.some((c) => c.id === id)) {
          files.delete(id);
          if (previewClipId === id) {
            if (previewUrl) URL.revokeObjectURL(previewUrl);
            previewUrl = ''; previewClipId = '';
            video.pause(); video.removeAttribute('src'); video.load();
          }
        }
      }
      say(result.message);
      renderList();
    } catch (error) {
      say(error instanceof Error ? error.message : String(error));
    }
  }

  const fileInput = h('input', {
    type: 'file', multiple: true, accept: 'video/*,.mp4,.mov,.mkv,.webm,.m4v',
    'aria-label': 'Add video clips you own',
  }) as HTMLInputElement;
  fileInput.addEventListener('change', async () => {
    const chosen = [...(fileInput.files ?? [])];
    try {
      // Format + size caps from File.size, before reading or probing bytes.
      checkClipSizes(chosen.map((f) => ({ name: f.name, size: f.size })));
    } catch (error) {
      say(error instanceof Error ? error.message : String(error));
      fileInput.value = '';
      return;
    }
    for (const file of chosen) {
      const id = `clip-${++seq}`;
      files.set(id, file);
      const durationSec = await new Promise<number>((resolve) => {
        const probe = document.createElement('video');
        const probeUrl = URL.createObjectURL(file);
        const done = (v: number) => { URL.revokeObjectURL(probeUrl); resolve(v); };
        probe.preload = 'metadata';
        probe.onloadedmetadata = () => done(Number.isFinite(probe.duration) ? probe.duration : 0);
        probe.onerror = () => done(0);
        probe.src = probeUrl;
      });
      // The webview cannot prove an audio stream; null = native probe decides.
      project = addClip(project, { id, name: file.name, durationSec, hasAudio: null });
    }
    fileInput.value = '';
    renderList();
    say(`${project.items.length} clip(s) on the timeline.`);
  });

  const commandInput = h('input', {
    type: 'text', class: 'video-timeline-command', 'aria-label': 'Timeline command',
    placeholder: 'move 2 to 1 · trim 1 0.5 2 · speed 1 1.5 · caption 0 2 Hello · aspect vertical · ambient on',
    style: 'flex:1;min-width:240px',
  }) as HTMLInputElement;
  const commandBtn = h('button', { type: 'button', class: 'primary', text: 'Apply command' }) as HTMLButtonElement;
  commandBtn.addEventListener('click', () => { run(commandInput.value); commandInput.value = ''; });
  commandInput.addEventListener('keydown', (event) => {
    if ((event as KeyboardEvent).key === 'Enter') commandBtn.click();
  });

  const exportBtn = h('button', { type: 'button', class: 'primary video-timeline-export', text: 'Export video (local FFmpeg)' }) as HTMLButtonElement;
  exportBtn.addEventListener('click', async () => {
    // Snapshot settings/project at click time: edits during the export
    // never change what this generation renders or claims.
    const snapshot = structuredClone(project);
    let plan;
    try {
      plan = planExport(snapshot);
    } catch (error) {
      say(error instanceof Error ? error.message : String(error));
      return;
    }
    const generation = exportGate.begin();
    activeExport = generation;
    exportBtn.disabled = true;
    cancelBtn.hidden = false;
    say('Exporting locally…');
    try {
      // Only clips the timeline uses are sent; removed clips are excluded.
      const payload = exportPayload(snapshot, plan);
      const used = payload.clips.map((clip) => {
        const file = files.get(clip.id);
        if (!file) throw new Error(`"${clip.name}" is no longer available; add it again.`);
        return { clip, file };
      });
      // Caps enforced from File.size before a single byte is read.
      checkClipSizes(used.map(({ file }) => ({ name: file.name, size: file.size })));
      const clips = [];
      for (const { clip, file } of used) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        exportGate.assertCurrent(generation); // Cancel during the read wins
        clips.push({ name: clip.name, bytesBase64: bytesToBase64(bytes) });
      }
      exportGate.assertCurrent(generation);
      const result = await invoke<ExportReceipt>('video_export', {
        request: {
          generation,
          clips,
          segments: payload.segments,
          captions: plan.captions, captionMode: plan.captionMode,
          aspect: snapshot.aspect, brightness: plan.colour.brightness,
          contrast: plan.colour.contrast, saturation: plan.colour.saturation,
          ambient: snapshot.ambient, duckAmbient: snapshot.duckAmbient, title: plan.title,
        },
      });
      // Cancel that landed during the native render: no receipt, no
      // success claim, whatever the native side returned.
      exportGate.assertCurrent(generation);
      receipt.hidden = false;
      receipt.textContent = formatReceipt(result);
      say(`Exported with sound: ${result.path}`);
    } catch (error) {
      // Honest unavailable/refusal/cancelled state: no file is claimed.
      say(exportGate.isCancelled(generation)
        ? 'Export cancelled — no file was claimed.'
        : `Export did not happen: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      exportGate.finish(generation);
      if (activeExport === generation) activeExport = 0;
      exportBtn.disabled = false;
      cancelBtn.hidden = true;
    }
  });

  const cancelBtn = h('button', {
    type: 'button', class: 'video-timeline-cancel', text: 'Cancel export', hidden: true,
  }) as HTMLButtonElement;
  cancelBtn.addEventListener('click', () => {
    // Fence this generation locally first (covers Cancel during
    // File.arrayBuffer(), before native ever starts), then tell native
    // exactly which generation to stop.
    exportGate.cancel(activeExport);
    say('Cancelling export…');
    void invoke('video_export_cancel', { generation: activeExport }).catch(() => {});
  });

  const sidecarBtn = h('button', { type: 'button', text: 'Download caption sidecar (.srt)' }) as HTMLButtonElement;
  sidecarBtn.addEventListener('click', () => {
    if (!project.captions.length) { say('Add a caption first: caption 0 2 Hello'); return; }
    const url = URL.createObjectURL(new Blob([buildSrt(project.captions)], { type: 'text/plain' }));
    const link = h('a', { href: url, download: 'anf-captions.srt' }) as HTMLAnchorElement;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    say('Caption sidecar downloaded (not a rendered video).');
  });

  void invoke<FfmpegStatus>('video_ffmpeg_status')
    .then((s) => { status.textContent = s.detail; exportBtn.disabled = !s.available; })
    .catch(() => {
      status.textContent = 'Video export needs the AnF desktop app with its local FFmpeg; in this browser preview nothing can be rendered, and no export is claimed.';
      exportBtn.disabled = true;
    });

  renderList();
  return h('section', { class: 'video-timeline-panel', 'aria-label': 'Timeline video editor' },
    h('strong', { text: 'Timeline editor — command-driven, local export' }),
    ...HONESTY_LINES.map((line) => h('p', { class: 'hint', text: line })),
    status,
    h('div', { class: 'row', style: 'display:flex;gap:8px;flex-wrap:wrap;margin:8px 0' }, fileInput),
    video, overlay, list,
    h('div', { class: 'row', style: 'display:flex;gap:8px;flex-wrap:wrap;margin:8px 0' }, commandInput, commandBtn),
    h('div', { class: 'row', style: 'display:flex;gap:8px;flex-wrap:wrap;margin:8px 0' }, exportBtn, cancelBtn, sidecarBtn),
    message, receipt);
}
