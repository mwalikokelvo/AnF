/**
 * Portable AI kit planner — shared, zero dependencies, no I/O.
 *
 * Plans a pocket local-AI kit: one self-contained model file (or, when
 * the host OS cannot run a file that large, a small runner plus a
 * separate weights file) carried on a USB stick, started by a
 * double-click launcher, serving a chat page on loopback only.
 *
 * Honesty rules baked in, because the popular version of this trick
 * overclaims:
 * - The stick only stores files. The host computer does the computing;
 *   its RAM and CPU decide whether the model runs and how fast.
 * - Nothing auto-starts when the stick is plugged in. A person
 *   double-clicks the launcher. That is a feature, not a gap.
 * - The server binds 127.0.0.1 only. A kit that listens on the whole
 *   network the moment it is double-clicked is a trap, not a gift.
 * - A model file that is also a program is a program. Only carry one
 *   from a source you trust, and check its size against the listing.
 *
 * This module never downloads, formats, writes, or runs anything.
 * Hosts supply the numbers; the user does every step by hand.
 */

export type KitOs = 'windows' | 'macos' | 'linux';

export interface KitInput {
  os: KitOs;
  /** Host RAM, GB. The host runs the model, not the stick. */
  ramGb: number;
  /** Usable stick capacity, GB. */
  usbGb: number;
  /** Model file size, GB (the single-file build, or the weights file). */
  modelFileGb: number;
  /** Bare file name only — no folders, no shell tricks. */
  modelFileName: string;
  /** Runner size, GB, for the split layout. Default 0.37. */
  runnerGb?: number;
}

export type KitMode = 'single-file' | 'split' | 'blocked';

export interface KitPlan {
  mode: KitMode;
  /** Why this mode, in plain words. Empty only when blocked explains itself. */
  reasons: string[];
  /** Hard blockers. Non-empty means mode is 'blocked'. */
  blockers: string[];
  /** Soft warnings the user should read before starting. */
  warnings: string[];
  /** Ordered hand steps. Empty when blocked. */
  steps: string[];
  /** Double-click launcher to save on the stick. Null when blocked. */
  launcher: { fileName: string; content: string } | null;
  /** Where the chat page appears once the launcher is running. */
  chatUrl: string;
  /** Files that must end up on the stick, with sizes. */
  stickFiles: { name: string; gb: number }[];
}

/** Windows will not run a program file of 4 GB or more. */
export const WINDOWS_EXE_LIMIT_GB = 4;
/** Planning headroom: model file plus this much RAM, minimum. */
export const RAM_HEADROOM_GB = 2;
/** Comfortable headroom; below it we warn, not block. */
export const RAM_COMFORT_GB = 4;
/** Free space to leave on the stick beyond the files themselves. */
export const USB_HEADROOM_GB = 0.5;

const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function planPortableKit(input: KitInput): KitPlan {
  const runnerGb = input.runnerGb ?? 0.37;
  const blockers: string[] = [];
  const warnings: string[] = [];
  const reasons: string[] = [];

  if (!SAFE_NAME.test(input.modelFileName) || input.modelFileName.includes('..')) {
    blockers.push(
      'Model file name must be a bare file name (letters, digits, dot, dash, underscore) — no folders or shell characters.',
    );
  }
  for (const [label, value] of [
    ['RAM', input.ramGb],
    ['stick capacity', input.usbGb],
    ['model file size', input.modelFileGb],
  ] as const) {
    if (!Number.isFinite(value) || value <= 0) {
      blockers.push(`${label} must be a positive number of GB.`);
    }
  }

  const ramNeeded = input.modelFileGb + RAM_HEADROOM_GB;
  if (Number.isFinite(input.ramGb) && input.ramGb < ramNeeded) {
    blockers.push(
      `Host needs about ${round2(ramNeeded)} GB RAM for a ${input.modelFileGb} GB model file; this host has ${input.ramGb} GB. The stick cannot lend RAM — pick a smaller model.`,
    );
  } else if (input.ramGb < input.modelFileGb + RAM_COMFORT_GB) {
    warnings.push(
      'RAM fits, but with little to spare. Close other heavy apps before starting the kit.',
    );
  }

  const windowsTooBig =
    input.os === 'windows' && input.modelFileGb >= WINDOWS_EXE_LIMIT_GB;
  const mode: KitMode = windowsTooBig ? 'split' : 'single-file';
  if (windowsTooBig) {
    reasons.push(
      `Windows will not run a program file of ${WINDOWS_EXE_LIMIT_GB} GB or more, and this model file is ${input.modelFileGb} GB — so the kit splits into a small runner plus the weights as a separate file. Same stick, two files.`,
    );
  } else {
    reasons.push(
      'One file carries both the program and the model. Copy it to the stick, add the launcher, done.',
    );
  }

  const stickFiles =
    mode === 'split'
      ? [
          { name: 'llamafile.exe', gb: runnerGb },
          { name: input.modelFileName, gb: input.modelFileGb },
        ]
      : [
          {
            name:
              input.os === 'windows' && !input.modelFileName.endsWith('.exe')
                ? `${input.modelFileName}.exe`
                : input.modelFileName,
            gb: input.modelFileGb,
          },
        ];
  const stickTotal = stickFiles.reduce((sum, f) => sum + f.gb, 0);
  if (Number.isFinite(input.usbGb) && input.usbGb < stickTotal + USB_HEADROOM_GB) {
    blockers.push(
      `Stick needs about ${round2(stickTotal + USB_HEADROOM_GB)} GB free (files plus headroom); this stick has ${input.usbGb} GB.`,
    );
  }

  warnings.push(
    'The stick only stores the files — the computer you plug into does the work, so speed depends on that machine.',
    'Nothing starts by itself when you plug the stick in. You double-click the launcher each time.',
    'A model file that runs is a program. Only carry one downloaded from a source you trust, and check the file size matches the listing.',
  );

  if (blockers.length > 0) {
    return {
      mode: 'blocked',
      reasons,
      blockers,
      warnings,
      steps: [],
      launcher: null,
      chatUrl: 'http://127.0.0.1:8080',
      stickFiles,
    };
  }

  const runTarget = stickFiles[0].name;
  const runArgs =
    mode === 'split'
      ? `--server --host 127.0.0.1 --port 8080 -m ${input.modelFileName}`
      : '--server --host 127.0.0.1 --port 8080';
  const launcher =
    input.os === 'windows'
      ? {
          fileName: 'start.bat',
          content: `@echo off\r\ncd /d %~dp0\r\n.\\${runTarget} ${runArgs}\r\n`,
        }
      : {
          fileName: input.os === 'macos' ? 'start.command' : 'start.sh',
          content: `#!/bin/sh\ncd "$(dirname "$0")"\nexec ./${runTarget} ${runArgs}\n`,
        };

  const steps: string[] = [
    'Format the stick as exFAT so Windows, macOS, and Linux can all read it. Formatting erases the stick — copy anything you need off it first.',
    ...stickFiles.map(
      (f) => `Copy ${f.name} (${f.gb} GB) onto the stick.`,
    ),
  ];
  if (input.os === 'windows' && mode === 'single-file') {
    steps.push(
      'On Windows the model file name must end in .exe before it will run.',
    );
  }
  if (input.os !== 'windows') {
    steps.push(
      `Make the model file and the launcher executable once: chmod +x ${runTarget} ${launcher.fileName}`,
    );
  }
  steps.push(
    `Save the launcher as ${launcher.fileName} on the stick.`,
    `Plug the stick into the host computer and double-click ${launcher.fileName}.`,
    'Open http://127.0.0.1:8080 in a browser on that computer and chat. It works offline; the page never leaves the machine.',
    'To stop, close the launcher window. Eject the stick before pulling it out.',
  );

  return {
    mode,
    reasons,
    blockers,
    warnings,
    steps,
    launcher,
    chatUrl: 'http://127.0.0.1:8080',
    stickFiles,
  };
}

/**
 * Example single-file builds as listed by the upstream project in
 * December 2026. Sizes drift between releases — always re-check the
 * listing before downloading, and prefer the smallest that answers
 * well on the host you actually have.
 */
export const EXAMPLE_KIT_MODELS = [
  { label: 'Qwen3.5 0.8B (Q8_0)', fileName: 'Qwen3.5-0.8B-Q8_0.llamafile', gb: 1.6 },
  { label: 'Qwen3.5 2B (Q8_0)', fileName: 'Qwen3.5-2B-Q8_0.llamafile', gb: 3.2 },
  { label: 'Qwen3.5 4B (Q5_K_S)', fileName: 'Qwen3.5-4B-Q5_K_S.llamafile', gb: 4.1 },
  { label: 'Qwen3.5 9B (Q5_K_S)', fileName: 'Qwen3.5-9B-Q5_K_S.llamafile', gb: 7.4 },
] as const;

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Self-contained card a host can drop into a settings or help page. */
export function renderPortableKitCard(plan: KitPlan, title = 'Pocket local AI kit'): string {
  const modeLabel =
    plan.mode === 'single-file'
      ? 'One file on the stick'
      : plan.mode === 'split'
        ? 'Runner + weights on the stick'
        : 'Not yet — fix these first';
  const list = (items: string[]) =>
    items.map((i) => `<li>${esc(i)}</li>`).join('');
  const files = plan.stickFiles
    .map((f) => `<li><code>${esc(f.name)}</code> — ${f.gb} GB</li>`)
    .join('');
  return `<section class="kit-card" style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;padding:20px;border:1px solid #2e4a3a;border-radius:16px;background:#0f1f16;color:#eef5ef">
<h2 style="margin:0 0 4px;font-size:22px">${esc(title)}</h2>
<p style="margin:0 0 12px;color:#b9d2bf">${esc(modeLabel)} · chat at <code>${esc(plan.chatUrl)}</code> · offline, loopback only</p>
${plan.blockers.length ? `<h3>Blockers</h3><ul>${list(plan.blockers)}</ul>` : ''}
<h3>Why this layout</h3><ul>${list(plan.reasons)}</ul>
<h3>On the stick</h3><ul>${files}${plan.launcher ? `<li><code>${esc(plan.launcher.fileName)}</code> — double-click launcher</li>` : ''}</ul>
${plan.steps.length ? `<h3>Steps</h3><ol>${list(plan.steps)}</ol>` : ''}
<h3>Know before you go</h3><ul>${list(plan.warnings)}</ul>
</section>`;
}
