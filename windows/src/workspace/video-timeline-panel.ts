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
  HONESTY_LINES, addClip, applyCommand, buildSrt, emptyProject, formatReceipt,
  planExport, totalDurationSec, type ExportReceipt, type VideoProject,
} from '../../../shared/domain/video-timeline';

interface FfmpegStatus { available: boolean; detail: string }

export function createVideoTimelinePanel(options: { notify?: (msg: string) => void }): HTMLElement {
  let project: VideoProject = emptyProject();
  const files = new Map<string, File>();
  const urls = new Map<string, string>();
  let previewIndex = 0;
  let seq = 0;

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
    const url = urls.get(item.clipId);
    if (!url) return;
    if (video.src !== url) video.src = url;
    video.playbackRate = item.speed;
    video.currentTime = item.trimStartSec;
    void video.play().catch(() => say('Preview could not play this clip in the webview; export still probes it natively.'));
  }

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
    for (const file of [...(fileInput.files ?? [])]) {
      const id = `clip-${++seq}`;
      files.set(id, file);
      const url = URL.createObjectURL(file);
      urls.set(id, url);
      const durationSec = await new Promise<number>((resolve) => {
        const probe = document.createElement('video');
        probe.preload = 'metadata';
        probe.onloadedmetadata = () => resolve(Number.isFinite(probe.duration) ? probe.duration : 0);
        probe.onerror = () => resolve(0);
        probe.src = url;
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
    let plan;
    try {
      plan = planExport(project);
    } catch (error) {
      say(error instanceof Error ? error.message : String(error));
      return;
    }
    exportBtn.disabled = true;
    say('Exporting locally…');
    try {
      const clips = [];
      for (const clip of project.clips) {
        const file = files.get(clip.id);
        if (!file) throw new Error(`"${clip.name}" is no longer available; add it again.`);
        clips.push({ name: clip.name, bytes: [...new Uint8Array(await file.arrayBuffer())] });
      }
      const result = await invoke<ExportReceipt>('video_export', {
        request: {
          clips,
          segments: plan.segments.map((s) => ({
            sourceIndex: s.sourceIndex, trimStartSec: s.trimStartSec,
            trimEndSec: s.trimEndSec, speed: s.speed,
          })),
          captions: plan.captions, captionMode: plan.captionMode,
          aspect: project.aspect, brightness: plan.colour.brightness,
          contrast: plan.colour.contrast, saturation: plan.colour.saturation,
          ambient: project.ambient, duckAmbient: project.duckAmbient, title: plan.title,
        },
      });
      receipt.hidden = false;
      receipt.textContent = formatReceipt(result);
      say(`Exported with sound: ${result.path}`);
    } catch (error) {
      // Honest unavailable/refusal state: no file is claimed.
      say(`Export did not happen: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      exportBtn.disabled = false;
    }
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
    h('div', { class: 'row', style: 'display:flex;gap:8px;flex-wrap:wrap;margin:8px 0' }, exportBtn, sidecarBtn),
    message, receipt);
}
