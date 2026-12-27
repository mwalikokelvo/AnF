// Command-driven timeline video editing: reorder, trim, speed, captions
// (burned and/or sidecar), colour, title overlay, audio mix/duck, aspect
// export and thumbnail. Pure model + export plan; the native side
// (windows/src-tauri/src/video_native.rs) re-validates everything and runs
// the local FFmpeg binary. Nothing here renders pixels by itself and
// nothing claims an export happened.
//
// Honest scope, shown in the UI and on every receipt: real edits are cuts,
// reorder, trim, speed, captions, colour (brightness/contrast/saturation),
// a title overlay, aspect framing and audio mixing. Generative pixel edits
// (inventing, removing or repainting picture content) are NOT done here.
//
// Sound rule (owner, Dec 24/26): every exported video has sound. A timeline
// containing a silent clip is refused unless the user declares the ambient/
// foley track, which is then mixed in and labelled in the file metadata and
// on the receipt. Silent export is never produced. The native gate measures
// actual audio level (ffmpeg volumedetect) per trimmed segment and on the
// rendered file: a silent AAC track or a silent trim is refused, and the
// receipt states the measured mean/max level against the named threshold.

export type CaptionMode = 'burned' | 'sidecar' | 'both' | 'none';
export type AspectMode = 'landscape' | 'vertical' | 'square';

export interface TimelineClip {
  id: string;
  name: string;
  /** Seconds; 0 when the browser could not read it yet. */
  durationSec: number;
  /** true/false when known, null when only the native probe can tell. */
  hasAudio: boolean | null;
}

export interface TimelineItem {
  clipId: string;
  trimStartSec: number;
  /** null = to the end of the clip. */
  trimEndSec: number | null;
  /** Playback speed multiplier, 0.25..4. */
  speed: number;
}

export interface TimelineCaption {
  startSec: number;
  endSec: number;
  text: string;
}

export interface ColourGrade {
  brightness: number; // -0.5..0.5
  contrast: number; // 0.5..1.5
  saturation: number; // 0..2
}

export interface VideoProject {
  clips: TimelineClip[];
  items: TimelineItem[];
  captions: TimelineCaption[];
  captionMode: CaptionMode;
  aspect: AspectMode;
  colour: ColourGrade;
  /** Declared ambient/foley track mixed under the picture, labelled. */
  ambient: boolean;
  /** Duck the ambient track under clip audio instead of a flat mix. */
  duckAmbient: boolean;
  /** Title overlay burned over the first seconds; '' = none. */
  title: string;
}

export const ASPECT_SIZE: Record<AspectMode, { width: number; height: number; label: string }> = {
  landscape: { width: 1280, height: 720, label: '16:9 landscape 1280x720' },
  vertical: { width: 720, height: 1280, label: '9:16 vertical 720x1280' },
  square: { width: 960, height: 960, label: '1:1 square 960x960' },
};

/** Export size caps, enforced from File.size before any bytes are read. */
export const MAX_CLIP_BYTES = 64_000_000;
export const MAX_TOTAL_BYTES = 128_000_000;
/** Sound gate: measured level must beat both, or the export is refused. */
export const SOUND_GATE_MIN_MEAN_DB = -60;
export const SOUND_GATE_MIN_MAX_DB = -50;
/** Containers accepted; playlists (HLS/concat) are never clips. */
export const ALLOWED_CLIP_EXTENSIONS = [
  'mp4', 'mov', 'mkv', 'webm', 'm4v', 'avi', 'mpg', 'mpeg', 'ts', 'm2ts', 'ogv', 'wmv',
] as const;

export function clipExtensionAllowed(name: string): boolean {
  const ext = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';
  return (ALLOWED_CLIP_EXTENSIONS as readonly string[]).includes(ext);
}

/** Size/format gate from declared sizes only — call before reading bytes. */
export function checkClipSizes(files: { name: string; size: number }[]): void {
  for (const file of files) {
    if (!clipExtensionAllowed(file.name)) {
      throw new Error(`"${file.name}" is not an accepted video container (${ALLOWED_CLIP_EXTENSIONS.join(', ')}). Playlists are refused — they can point at other files.`);
    }
    if (!(file.size > 0) || file.size > MAX_CLIP_BYTES) {
      throw new Error(`"${file.name}" is ${(file.size / 1_000_000).toFixed(1)} MB; clips must be under 64 MB in this build. Refused before reading it.`);
    }
  }
  const total = files.reduce((sum, f) => sum + f.size, 0);
  if (total > MAX_TOTAL_BYTES) {
    throw new Error(`Clips total ${(total / 1_000_000).toFixed(1)} MB; the cap is 128 MB in this build. Refused before reading them.`);
  }
}

/** Per-export generation fence. Cancel during any await (reading a
 *  File, the native render, the result landing) wins: that generation
 *  can never write a receipt or claim success afterwards, and a later
 *  export gets a fresh generation the old cancel cannot touch. */
export class ExportGate {
  private counter = 0;
  private active = 0;
  private cancelled = new Set<number>();
  constructor(private seed = 0) {}
  begin(): number {
    this.active = this.seed * 1000 + ++this.counter;
    return this.active;
  }
  cancel(generation = this.active): void {
    if (generation) this.cancelled.add(generation);
  }
  isCancelled(generation: number): boolean {
    return this.cancelled.has(generation);
  }
  isCurrent(generation: number): boolean {
    return generation === this.active && !this.cancelled.has(generation);
  }
  /** Throw the honest cancelled error unless this generation still owns the export. */
  assertCurrent(generation: number): void {
    if (!this.isCurrent(generation)) throw new Error('Video export cancelled.');
  }
  finish(generation: number): void {
    if (generation === this.active) this.active = 0;
    this.cancelled.delete(generation);
  }
}

/** Measured-level sound gate, shared wording with the native side. */
export function soundGatePasses(meanDb: number | null, maxDb: number | null): boolean {
  return meanDb !== null && maxDb !== null
    && meanDb > SOUND_GATE_MIN_MEAN_DB && maxDb > SOUND_GATE_MIN_MAX_DB;
}

export const HONESTY_LINES = [
  'Real edits: cuts, reorder, trim, speed, captions, colour, title overlay, aspect framing, audio mix/duck.',
  'Not done here: generative pixel edits — nothing invents, removes or repaints picture content.',
  `Every export has measured sound: audio level is measured with volumedetect and must beat mean ${SOUND_GATE_MIN_MEAN_DB} dB / max ${SOUND_GATE_MIN_MAX_DB} dB, or the export is refused and deleted. Silent clips (including a silent AAC track or silent trim) are refused unless the declared ambient/foley track is added and labelled.`,
  'Export runs the local FFmpeg binary. If it is missing, AnF says so and exports nothing — never a fake file.',
];

export function emptyProject(): VideoProject {
  return {
    clips: [], items: [], captions: [], captionMode: 'both', aspect: 'landscape',
    colour: { brightness: 0, contrast: 1, saturation: 1 },
    ambient: false, duckAmbient: true, title: '',
  };
}

export function addClip(project: VideoProject, clip: TimelineClip): VideoProject {
  const next = structuredClone(project);
  next.clips.push(clip);
  next.items.push({ clipId: clip.id, trimStartSec: 0, trimEndSec: null, speed: 1 });
  return next;
}

function clipOf(project: VideoProject, item: TimelineItem): TimelineClip {
  const clip = project.clips.find((c) => c.id === item.clipId);
  if (!clip) throw new Error(`Timeline refers to a missing clip (${item.clipId}).`);
  return clip;
}

/** Seconds this item occupies on the exported timeline. */
export function itemDurationSec(project: VideoProject, item: TimelineItem): number {
  const clip = clipOf(project, item);
  const end = item.trimEndSec ?? clip.durationSec;
  return Math.max(0, (end - item.trimStartSec) / item.speed);
}

export function totalDurationSec(project: VideoProject): number {
  return project.items.reduce((sum, item) => sum + itemDurationSec(project, item), 0);
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function itemAt(project: VideoProject, oneBased: number): TimelineItem {
  const item = project.items[oneBased - 1];
  if (!item) throw new Error(`There is no clip ${oneBased} on the timeline (${project.items.length} clips).`);
  return item;
}

/**
 * One typed/spoken-style command. Grammar (1-based clip numbers):
 *   move 2 to 1            trim 1 0.5 2.0   (or: trim 1 from 0.5 to 2)
 *   speed 1 1.5            remove 2
 *   caption 0 2 Hello world
 *   captions burned|sidecar|both|none
 *   colour brightness 0.1 contrast 1.2 saturation 1.1   (any subset; color ok)
 *   title My Title Here    (title off clears)
 *   aspect landscape|vertical|square   (vertical/shorts, square ok)
 *   ambient on|off         duck on|off
 * Returns the new project and a plain confirmation. Throws on bad input and
 * changes nothing.
 */
export function applyCommand(project: VideoProject, raw: string): { project: VideoProject; message: string } {
  const text = raw.trim();
  if (!text) throw new Error('Type a command first, e.g. "move 2 to 1".');
  const next = structuredClone(project);
  let m: RegExpMatchArray | null;

  if ((m = text.match(/^move\s+(?:clip\s+)?(\d+)\s+to\s+(\d+)$/i))) {
    const from = Number(m[1]); const to = Number(m[2]);
    itemAt(next, from); itemAt(next, to);
    const [moved] = next.items.splice(from - 1, 1);
    next.items.splice(to - 1, 0, moved);
    return { project: next, message: `Moved clip ${from} to position ${to}.` };
  }
  if ((m = text.match(/^trim\s+(?:clip\s+)?(\d+)\s+(?:from\s+)?([\d.]+)\s+(?:to\s+)?([\d.]+)$/i))) {
    const item = itemAt(next, Number(m[1]));
    const start = Number(m[2]); const end = Number(m[3]);
    const clip = clipOf(next, item);
    if (!(end > start) || start < 0) throw new Error('Trim needs start before end, both at or after 0.');
    if (clip.durationSec > 0 && end > clip.durationSec + 0.05) {
      throw new Error(`"${clip.name}" is ${clip.durationSec.toFixed(1)}s long; trim end ${end}s is past it.`);
    }
    item.trimStartSec = start; item.trimEndSec = end;
    return { project: next, message: `Clip ${m[1]} trimmed to ${start}s–${end}s.` };
  }
  if ((m = text.match(/^speed\s+(?:clip\s+)?(\d+)\s+([\d.]+)x?$/i))) {
    const item = itemAt(next, Number(m[1]));
    const speed = Number(m[2]);
    if (!(speed >= 0.25 && speed <= 4)) throw new Error('Speed must be between 0.25x and 4x.');
    item.speed = speed;
    return { project: next, message: `Clip ${m[1]} plays at ${speed}x.` };
  }
  if ((m = text.match(/^remove\s+(?:clip\s+)?(\d+)$/i))) {
    itemAt(next, Number(m[1]));
    const [gone] = next.items.splice(Number(m[1]) - 1, 1);
    const name = clipOf(next, gone).name;
    // A removed clip leaves the project entirely when nothing else uses
    // it: it is never sent, probed or staged at export.
    if (!next.items.some((i) => i.clipId === gone.clipId)) {
      next.clips = next.clips.filter((c) => c.id !== gone.clipId);
    }
    return { project: next, message: `Removed "${name}" from the timeline.` };
  }
  if ((m = text.match(/^caption\s+([\d.]+)\s+([\d.]+)\s+(.+)$/i))) {
    const start = Number(m[1]); const end = Number(m[2]);
    if (!(end > start) || start < 0) throw new Error('Caption needs start before end, both at or after 0.');
    next.captions.push({ startSec: start, endSec: end, text: m[3].trim().slice(0, 200) });
    next.captions.sort((a, b) => a.startSec - b.startSec);
    return { project: next, message: `Caption added at ${start}s–${end}s.` };
  }
  if ((m = text.match(/^captions?\s+(burned|sidecar|both|none)$/i))) {
    next.captionMode = m[1].toLowerCase() as CaptionMode;
    return { project: next, message: `Captions: ${next.captionMode}.` };
  }
  if (/^colou?r\s+/i.test(text)) {
    let touched = false;
    for (const key of ['brightness', 'contrast', 'saturation'] as const) {
      const hit = text.match(new RegExp(`${key}\\s+(-?[\\d.]+)`, 'i'));
      if (hit) { next.colour[key] = Number(hit[1]); touched = true; }
    }
    if (!touched) throw new Error('Say e.g. "colour brightness 0.1 contrast 1.2 saturation 1.1".');
    next.colour.brightness = clamp(next.colour.brightness, -0.5, 0.5);
    next.colour.contrast = clamp(next.colour.contrast, 0.5, 1.5);
    next.colour.saturation = clamp(next.colour.saturation, 0, 2);
    const c = next.colour;
    return { project: next, message: `Colour: brightness ${c.brightness}, contrast ${c.contrast}, saturation ${c.saturation}.` };
  }
  if ((m = text.match(/^title\s+(.+)$/i))) {
    next.title = /^off$/i.test(m[1].trim()) ? '' : m[1].trim().slice(0, 80);
    return { project: next, message: next.title ? `Title overlay: "${next.title}".` : 'Title overlay off.' };
  }
  if ((m = text.match(/^aspect\s+(landscape|vertical|square|shorts|16:9|9:16|1:1)$/i))) {
    const word = m[1].toLowerCase();
    next.aspect = word === 'vertical' || word === 'shorts' || word === '9:16' ? 'vertical'
      : word === 'square' || word === '1:1' ? 'square' : 'landscape';
    return { project: next, message: `Export frame: ${ASPECT_SIZE[next.aspect].label}.` };
  }
  if ((m = text.match(/^ambient\s+(on|off)$/i))) {
    next.ambient = m[1].toLowerCase() === 'on';
    return { project: next, message: next.ambient
      ? 'Declared ambient/foley track on — mixed in and labelled in the file.'
      : 'Ambient track off. Silent clips will be refused at export.' };
  }
  if ((m = text.match(/^duck\s+(on|off)$/i))) {
    next.duckAmbient = m[1].toLowerCase() === 'on';
    return { project: next, message: `Ambient ducking ${next.duckAmbient ? 'on (dips under clip audio)' : 'off (flat mix)'}.` };
  }
  throw new Error('Unknown command. Try: move 2 to 1 · trim 1 0.5 2 · speed 1 1.5 · caption 0 2 Hello · colour contrast 1.2 · title Hello · aspect vertical · ambient on');
}

export interface ExportSegment {
  position: number;
  clipId: string;
  name: string;
  /** Index into project.clips (the native side receives files in this order). */
  sourceIndex: number;
  trimStartSec: number;
  trimEndSec: number | null;
  speed: number;
  timelineStartSec: number;
  timelineDurationSec: number;
  hasAudio: boolean | null;
}

export interface ExportPlan {
  segments: ExportSegment[];
  totalDurationSec: number;
  width: number;
  height: number;
  aspectLabel: string;
  captions: TimelineCaption[];
  captionMode: CaptionMode;
  colour: ColourGrade;
  title: string;
  /** 'original' = every clip known to carry audio; 'declared-ambient' = the
   * labelled foley track is mixed in; 'probe-required' = some clip's audio
   * is unknown here and the native probe decides (refusing silence). */
  audioMode: 'original' | 'declared-ambient' | 'probe-required';
  audioLabel: string;
  honesty: string[];
}

/**
 * Validate and plan. Throws a plain refusal — most importantly the sound
 * gate: a known-silent clip with no declared ambient track never exports.
 */
export function planExport(project: VideoProject): ExportPlan {
  if (!project.items.length) throw new Error('Add at least one clip before exporting.');
  if (project.items.length > 12) throw new Error('At most 12 clips per export in this build.');
  const segments: ExportSegment[] = [];
  let cursor = 0;
  project.items.forEach((item, i) => {
    const clip = clipOf(project, item);
    if (item.trimStartSec < 0 || (item.trimEndSec !== null && item.trimEndSec <= item.trimStartSec)) {
      throw new Error(`Clip ${i + 1} ("${clip.name}") has an invalid trim.`);
    }
    if (!(item.speed >= 0.25 && item.speed <= 4)) throw new Error(`Clip ${i + 1} speed must be 0.25x–4x.`);
    const dur = itemDurationSec(project, item);
    if (clip.durationSec > 0 && dur <= 0) throw new Error(`Clip ${i + 1} ("${clip.name}") trims to nothing.`);
    segments.push({
      position: i + 1, clipId: clip.id, name: clip.name,
      sourceIndex: project.clips.indexOf(clip),
      trimStartSec: item.trimStartSec, trimEndSec: item.trimEndSec, speed: item.speed,
      timelineStartSec: cursor, timelineDurationSec: dur, hasAudio: clip.hasAudio,
    });
    cursor += dur;
  });
  if (cursor > 600) throw new Error('Export is capped at 10 minutes in this build; trim it down.');
  const silent = segments.filter((s) => s.hasAudio === false);
  if (silent.length && !project.ambient) {
    throw new Error(
      `Refused: ${silent.map((s) => `"${s.name}"`).join(', ')} ha${silent.length === 1 ? 's' : 've'} no sound, ` +
      'and every export must have sound. Turn the declared ambient/foley track on ("ambient on") or remove the silent clip.');
  }
  const audioMode = project.ambient ? 'declared-ambient'
    : segments.some((s) => s.hasAudio === null) ? 'probe-required' : 'original';
  const size = ASPECT_SIZE[project.aspect];
  return {
    segments, totalDurationSec: cursor, width: size.width, height: size.height,
    aspectLabel: size.label,
    captions: [...project.captions].sort((a, b) => a.startSec - b.startSec),
    // 'both'/'burned'/'sidecar' only when captions actually exist.
    captionMode: project.captions.length ? project.captionMode : 'none',
    colour: { ...project.colour }, title: project.title,
    audioMode,
    audioLabel: audioMode === 'declared-ambient'
      ? `declared ambient/foley track mixed in${project.duckAmbient ? ', ducked under clip audio' : ''} (labelled in file metadata)`
      : audioMode === 'probe-required'
        ? `clip audio level measured at export (volumedetect, mean > ${SOUND_GATE_MIN_MEAN_DB} dB and max > ${SOUND_GATE_MIN_MAX_DB} dB); silence is refused`
        : `original clip audio, level measured at export (mean > ${SOUND_GATE_MIN_MEAN_DB} dB, max > ${SOUND_GATE_MIN_MAX_DB} dB)`,
    honesty: HONESTY_LINES,
  };
}

/**
 * The clips an export actually sends: only those the timeline uses, in
 * first-use order, with segment source indexes remapped onto the payload.
 * A removed clip is excluded even if a stale record lingers.
 */
export function exportPayload(project: VideoProject, plan: ExportPlan): {
  clips: TimelineClip[];
  segments: { sourceIndex: number; trimStartSec: number; trimEndSec: number | null; speed: number }[];
} {
  const clips: TimelineClip[] = [];
  const payloadIndex = new Map<string, number>();
  for (const seg of plan.segments) {
    if (!payloadIndex.has(seg.clipId)) {
      payloadIndex.set(seg.clipId, clips.length);
      clips.push(project.clips.find((c) => c.id === seg.clipId)!);
    }
  }
  return {
    clips,
    segments: plan.segments.map((s) => ({
      sourceIndex: payloadIndex.get(s.clipId)!,
      trimStartSec: s.trimStartSec, trimEndSec: s.trimEndSec, speed: s.speed,
    })),
  };
}

function srtTime(sec: number): string {
  const ms = Math.round(sec * 1000);
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
}

export function buildSrt(captions: TimelineCaption[]): string {
  return [...captions].sort((a, b) => a.startSec - b.startSec)
    .map((c, i) => `${i + 1}\n${srtTime(c.startSec)} --> ${srtTime(c.endSec)}\n${c.text.replace(/\s*\n\s*/g, ' ')}\n`)
    .join('\n');
}

export interface ExportReceipt {
  path: string;
  sidecarPath: string | null;
  thumbnailPath: string | null;
  durationSec: number;
  width: number;
  height: number;
  audioPresent: boolean;
  audioLabel: string;
  /** Measured volumedetect level of the rendered file; null = unmeasured. */
  audioMeanVolumeDb: number | null;
  audioMaxVolumeDb: number | null;
  sizeBytes: number;
  sha256: string;
  captionMode: CaptionMode;
  segmentOrder: string[];
}

export function formatReceipt(receipt: ExportReceipt): string {
  const lines = [
    'Export receipt',
    `File: ${receipt.path}`,
    `Order: ${receipt.segmentOrder.join(' → ')}`,
    `Duration: ${receipt.durationSec.toFixed(2)}s · ${receipt.width}x${receipt.height}`,
    `Audio: ${receipt.audioPresent ? 'present' : 'MISSING'} — ${receipt.audioLabel}`,
    receipt.audioMeanVolumeDb !== null && receipt.audioMaxVolumeDb !== null
      ? `Measured audio level: mean ${receipt.audioMeanVolumeDb.toFixed(1)} dB, max ${receipt.audioMaxVolumeDb.toFixed(1)} dB (gate: mean > ${SOUND_GATE_MIN_MEAN_DB} dB, max > ${SOUND_GATE_MIN_MAX_DB} dB)`
      : 'Measured audio level: not measured — this receipt does not prove sound.',
    `Captions: ${receipt.captionMode}${receipt.sidecarPath ? ` · sidecar ${receipt.sidecarPath}` : ''}` +
      (receipt.captionMode === 'both' && !receipt.sidecarPath ? ' (sidecar missing — not actually both)' : ''),
    `Thumbnail: ${receipt.thumbnailPath ?? 'none'}`,
    `Size: ${receipt.sizeBytes} bytes · SHA-256 ${receipt.sha256}`,
    ...HONESTY_LINES,
  ];
  return lines.join('\n');
}
