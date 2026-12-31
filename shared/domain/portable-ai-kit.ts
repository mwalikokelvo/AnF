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
  /** Split layout only: bare .gguf weights file name (runner loads it with -m). */
  weightsFileName?: string;
  /** Expected SHA-256 (64 hex) of the model/weights file, from the listing. */
  sha256?: string;
  /** Expected SHA-256 of the runner (split layout). */
  runnerSha256?: string;
  /** Loopback port. Default 8080. */
  port?: number;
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
  const port = input.port ?? 8080;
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

  if (!Number.isFinite(runnerGb) || runnerGb <= 0 || runnerGb >= WINDOWS_EXE_LIMIT_GB) {
    blockers.push('Runner size must be positive and under the 4 GB Windows program limit.');
  }
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    blockers.push('Port must be a whole number between 1024 and 65535.');
  }
  for (const [label, hash] of [['model', input.sha256], ['runner', input.runnerSha256]] as const) {
    if (hash !== undefined && !/^[0-9a-fA-F]{64}$/.test(hash)) {
      blockers.push(`${label} SHA-256 must be 64 hex characters from the official listing.`);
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

  const rawWeights = /\.gguf$/i.test(input.modelFileName);
  const bundled = /\.llamafile$/i.test(input.modelFileName)
    || (input.os === 'windows' && /\.llamafile\.exe$/i.test(input.modelFileName));
  if (!rawWeights && !bundled) {
    blockers.push('Choose a supported bundled .llamafile or separate .gguf weights; the extension alone is not device proof.');
  }
  if (rawWeights && input.weightsFileName && input.weightsFileName !== input.modelFileName) {
    blockers.push('Use the same .gguf file name for the planned weights and its stated size.');
  }
  const windowsTooBig =
    bundled && input.os === 'windows' && input.modelFileGb >= WINDOWS_EXE_LIMIT_GB;
  if (windowsTooBig) {
    blockers.push('Windows cannot run this bundled file at its stated size. Supply the actual separate .gguf file name, size and independent listing hash if available; do not reuse the bundled file metadata.');
  }
  if (!['windows', 'macos', 'linux'].includes(input.os)) {
    blockers.push('Choose a supported host OS: Windows, macOS or Linux.');
  }
  const mode: KitMode = rawWeights ? 'split' : 'single-file';
  if (rawWeights) {
    reasons.push('A .gguf file contains model weights, not a program. The selected host needs a separate compatible runner. Never rename the weights to .exe.');
  } else if (bundled && !windowsTooBig) {
    reasons.push(
      'A bundled .llamafile is intended to carry both program and model; confirm the trusted listing supports the selected host. Actual execution remains UNVERIFIED.',
    );
  }

  const weightsName = input.weightsFileName ?? input.modelFileName;
  if (mode === 'split') {
    if (!SAFE_NAME.test(weightsName) || weightsName.includes('..')) {
      blockers.push('Weights file name must be a bare file name — no folders or shell characters.');
    } else if (!weightsName.toLowerCase().endsWith('.gguf')) {
      blockers.push(
        'Split layout loads separate weights with -m, so the weights file must be a .gguf file — a bundled .llamafile cannot be passed as weights. Download the .gguf of the same model.',
      );
    }
  }
  const stickFiles =
    mode === 'split'
      ? [
          { name: input.os === 'windows' ? 'llamafile.exe' : 'llamafile', gb: runnerGb },
          { name: weightsName, gb: input.modelFileGb },
        ]
      : [
          {
            name:
              input.os === 'windows' && !/\.exe$/i.test(input.modelFileName)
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
    'FAT32 sticks refuse files of 4 GB or more. Check existing filesystem and free space; use a suitable existing filesystem such as exFAT where possible.',
    'A model file that runs is a program. Only carry one downloaded from a source you trust, and check the file size matches the listing. Host execution and compatibility remain UNVERIFIED.',
  );

  if (blockers.length > 0) {
    return {
      mode: 'blocked',
      reasons,
      blockers,
      warnings,
      steps: [],
      launcher: null,
      chatUrl: `http://127.0.0.1:${port}`,
      stickFiles: windowsTooBig || (!rawWeights && !bundled) ? [] : stickFiles,
    };
  }

  const runTarget = stickFiles[0].name;
  const runArgs =
    mode === 'split'
      ? `--server --host 127.0.0.1 --port ${port} -m ${weightsName}`
      : `--server --host 127.0.0.1 --port ${port}`;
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
    'Check the existing stick filesystem and free space first. An existing compatible exFAT stick needs no format; formatting erases data and is not part of this plan.',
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
    `Open http://127.0.0.1:${port} in a browser on that computer and chat. It works offline; the page never leaves the machine.`,
    'To stop, close the launcher window. Eject the stick before pulling it out.',
  );

  return {
    mode,
    reasons,
    blockers,
    warnings,
    steps,
    launcher,
    chatUrl: `http://127.0.0.1:${port}`,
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

/* ---- Functioning kit builder: real files, not a panel ---- */

export interface KitFile { name: string; content: string; executable?: boolean }

/** Exact byte math for the copy step. GB here is decimal, as listings use. */
export function evaluateUsbCopy(plan: KitPlan, freeBytes: number): {
  ok: boolean; neededBytes: number; freeBytes: number; message: string;
} {
  const neededBytes = Math.ceil(
    (plan.stickFiles.reduce((a, f) => a + f.gb, 0) + USB_HEADROOM_GB) * 1e9,
  );
  const ok = plan.mode !== 'blocked' && Number.isFinite(freeBytes) && freeBytes >= neededBytes;
  return {
    ok, neededBytes, freeBytes,
    message: plan.mode === 'blocked'
      ? 'Fix the blockers first — nothing to copy yet.'
      : ok
        ? `Fits: needs ${(neededBytes / 1e9).toFixed(2)} GB free, stick has ${(freeBytes / 1e9).toFixed(2)} GB.`
        : `Does not fit: needs ${(neededBytes / 1e9).toFixed(2)} GB free, stick has ${(freeBytes / 1e9).toFixed(2)} GB. Free space or pick a smaller model.`,
  };
}

/**
 * Build text files for the selected host: its launcher, SHA-256 verify
 * script, README, and a machine-readable manifest. Execution is unverified.
 * The user adds only the model/runner binaries named in the manifest.
 * Manual by necessity, labelled: downloading the model (size + trust),
 * copying to a compatible physical stick, and double-clicking on the host.
 * AnF cannot do those for a stick it cannot see; everything else is built.
 */
export function buildKitFiles(input: KitInput): { plan: KitPlan; files: KitFile[] } {
  const plan = planPortableKit(input);
  if (plan.mode === 'blocked' || !plan.launcher) return { plan, files: [] };
  const sums: string[] = [];
  if (input.sha256) {
    sums.push(`${input.sha256.toLowerCase()}  ${plan.mode === 'split' ? plan.stickFiles[1].name : plan.stickFiles[0].name}`);
  }
  if (input.runnerSha256 && plan.mode === 'split') {
    sums.push(`${input.runnerSha256.toLowerCase()}  ${plan.stickFiles[0].name}`);
  }
  const manifest = {
    format: 'anf-portable-ai-kit/1', os: input.os, mode: plan.mode, chatUrl: plan.chatUrl, deviceVerified: false,
    loopbackOnly: true, binariesToAdd: plan.stickFiles,
    sha256Recorded: sums.length > 0,
    manualSteps: ['download binaries from a trusted listing', 'copy kit + binaries to a compatible existing stick', 'double-click launcher on host'],
  };
  const files: KitFile[] = [
    { name: plan.launcher.fileName, content: plan.launcher.content, ...(input.os !== 'windows' ? { executable: true } : {}) },
    ...(input.os === 'windows' ? [
    { name: 'verify.bat', content: `@echo off\r\ncd /d %~dp0\r\n${sums.length ? sums.map((l) => { const [h, n] = l.split('  '); return `certutil -hashfile "${n}" SHA256 | findstr /i "${h}" >nul && echo OK ${n} || echo MISMATCH ${n} - do not run, re-download`; }).join('\r\n') : 'echo No SHA-256 was recorded for this kit. Compare file sizes with the official listing before running.'}\r\npause\r\n` },
    ] : [
    { name: 'verify.sh', executable: true, content: `#!/bin/sh\ncd "$(dirname "$0")"\n${sums.length ? `sha256sum -c SHA256SUMS.txt || shasum -a 256 -c SHA256SUMS.txt` : 'echo "No SHA-256 was recorded for this kit. Compare file sizes with the official listing before running."'}\n` },
    ]),
    { name: 'SHA256SUMS.txt', content: sums.length ? `${sums.join('\n')}\n` : '# No SHA-256 recorded. Add the official listing hash before trusting this kit.\n' },
    { name: 'kit.json', content: `${JSON.stringify(manifest, null, 2)}\n` },
    { name: 'README.txt', content: [
      'Pocket local AI kit', '===================', '',
      `Layout: ${plan.mode}. Chat page: ${plan.chatUrl} (this computer only, offline).`, '',
      '1. Add these binaries beside this file (download from a trusted listing):',
      ...plan.stickFiles.map((f) => `   - ${f.name} (${f.gb} GB)`),
      `2. Run ${input.os === 'windows' ? 'verify.bat' : './verify.sh'}. MISMATCH means do not run.`,
      '3. Check the existing stick filesystem and capacity. Copy to a compatible existing stick (e.g. exFAT); no formatting or erasure is performed. FAT32 refuses files of 4 GB or more.',
      `4. On the selected host computer, use ${plan.launcher.fileName}. Actual execution remains UNVERIFIED.`,
      `5. Open ${plan.chatUrl} and chat. Close the launcher window to stop; eject before unplugging.`, '',
      'Honest limits: the stick only stores files - the host computer does the work,',
      'so speed and RAM are the host\'s. Nothing auto-starts on plug-in. A model file',
      'that runs is a program: only carry one from a source you trust.', '',
    ].join('\n') },
  ];
  return { plan, files };
}
