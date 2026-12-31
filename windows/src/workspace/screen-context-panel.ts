import {h} from '../views/dom';
import {
  MentionMemory, annotate, annotationExport, decideVisionRoute, evaluateGrant,
  imageIntakeVerdict, indicatorFor, latencyReceipt, parseRecipeText,
  retainFrame, targetingVerdict, timed,
} from '../../../shared/domain/screen-context';
import type {
  CaptureState, GrantScope, LatencyStage, ScreenElement, TargetSurface,
} from '../../../shared/domain/screen-context';
import {resolveMark} from '../../../shared/domain/screen-guide';
import type {ScreenControl} from '../../../shared/domain/screen-guide';
import {isOcrAvailable, parseImageBlobWithOcr} from './ocr-client';

// Screen context panel: "look at this with me", grant-first.
// Windows/desktop: the OS picker (getDisplayMedia) is the grant — the
// user picks one window/tab/screen, video only, no audio. Android:
// the MediaProjection consent dialog via the native bridge, with a
// foreground-service notification as the always-visible indicator.
// The pill in this panel shows the state in every state; one tap on
// Stop ends capture, drops the frame and clears mention memory.
// Frames are never stored by default and never sent anywhere without
// a separate explicit cloud grant (Tier A only for a private screen).

interface AndroidBridge {
  screenCaptureStart?: (token: string) => void;
  screenCaptureStop?: (token: string) => void;
  screenCaptureStatus?: () => string;
  screenCaptureFrame?: (token: string) => string;
}
const androidBridge = (): AndroidBridge | null =>
  (globalThis as {AnFAndroid?: AndroidBridge}).AnFAndroid ?? null;
const bridgeToken = (): string =>
  (globalThis as {__anfBrainToken?: string}).__anfBrainToken ?? '';

const EXCLUDE_KEY = 'anf-screen-context-excluded';
const GRANTED_KEY = 'anf-screen-context-granted-apps';
const loadList = (key: string): string[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch { return []; }
};
const saveList = (key: string, list: string[]) => {
  try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* blocked storage: session-only */ }
};

// Synthetic fixture: a labelled fake screen so the grounding, overlay
// and recipe journeys can be tried (and QA'd) without capturing
// anything real. It is never presented as a real capture.
export const FIXTURE_FRAME = {width: 800, height: 500};
export const FIXTURE_ELEMENTS: ScreenElement[] = [
  {id: 'fx-export', label: 'Export', rect: {x: 40, y: 40, width: 140, height: 44}, source: 'user-list'},
  {id: 'fx-send', label: 'Send', rect: {x: 620, y: 40, width: 140, height: 44}, source: 'user-list'},
  {id: 'fx-recipe', label: 'Brownie recipe card', rect: {x: 40, y: 120, width: 420, height: 320}, source: 'user-list'},
];
export const FIXTURE_RECIPE_TEXT = [
  'Brownies (handwritten card)', 'Ingredients',
  '200 g dark chocolate', '3 eggs', '150 g sugar',
  '100 g butter', '80 g flour', '2 tbsp cocoa', '1 pinch salt',
  'Method', 'Melt, mix, bake 25 minutes.',
].join('\n');

export function createScreenContextPanel() {
  let state: CaptureState = 'off';
  let scope: GrantScope | null = null;
  let stream: MediaStream | null = null;
  let elements: ScreenElement[] = [];
  // Unknown until a real frame is measured; the fixture size is never
  // dressed up as a captured frame's size.
  let frameSize = {width: 0, height: 0};
  let keptDownload = false;
  const mentions = new MentionMemory();
  // Two fences: captureGeneration guards picker/Android-grant results;
  // opGeneration guards frame/OCR/file/export continuations. Stop bumps
  // both, so nothing deferred can install a frame, receipt or download
  // after revoke. A new operation supersedes the previous one.
  let captureGeneration = 0;
  let opGeneration = 0;
  let frameObjectUrl: string | null = null;

  const pill = h('span', {class: 'screen-context-pill', role: 'status',
    style: 'display:inline-flex;gap:6px;align-items:center;padding:3px 12px;border-radius:999px;border:1px solid currentColor;font-weight:600'});
  const status = h('p', {class: 'hint screen-context-status', role: 'status'});
  const receipt = h('pre', {class: 'screen-context-receipt', hidden: true,
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});
  const stage = h('div', {class: 'screen-context-stage',
    style: 'position:relative;max-width:100%;min-height:120px;border:1px dashed currentColor;border-radius:12px;overflow:hidden'});
  const video = h('video', {class: 'screen-context-video', muted: true, playsinline: true,
    style: 'width:100%;display:none'});
  const frameImg = h('img', {class: 'screen-context-frame', alt: 'Captured frame with marked elements',
    style: 'width:100%;display:none'});
  const overlay = h('div', {class: 'screen-context-overlay',
    style: 'position:absolute;inset:0;pointer-events:none'});
  stage.append(video, frameImg, overlay);

  const excludedInput = h('input', {'aria-label': 'Excluded apps, comma separated',
    placeholder: 'Exclude apps (comma separated) — password/banking excluded by default',
    style: 'width:100%'});
  excludedInput.value = loadList(EXCLUDE_KEY).join(', ');
  excludedInput.addEventListener('change', () =>
    saveList(EXCLUDE_KEY, excludedInput.value.split(',').map((s) => s.trim()).filter(Boolean)));

  const cloudGrant = h('input', {type: 'checkbox',
    'aria-label': 'Explicit cloud grant for this session (Tier A only for a private screen)'});
  const tierSelect = h('select', {'aria-label': 'Configured cloud provider tier'},
    h('option', {value: '', text: 'No cloud provider configured'}),
    h('option', {value: 'A', text: 'Tier A — private-ok, no training'}),
    h('option', {value: 'B', text: 'Tier B — public only, may train'}));
  const keepFrame = h('input', {type: 'checkbox',
    'aria-label': 'Keep the last frame on this device (off by default)'});

  const findInput = h('input', {'aria-label': 'Element to find on screen',
    placeholder: 'Find on screen, e.g. Export'});
  const mentionInput = h('input', {'aria-label': 'Ask about this or it',
    placeholder: 'Ask, e.g. “what is this?” after tapping a marked element'});
  const targetAppInput = h('input', {'aria-label': 'Target app or window name',
    placeholder: 'Target app/window (optional), e.g. Notes'});
  const targetSurface = h('select', {'aria-label': 'Target surface'},
    h('option', {value: 'window', text: 'One window (preferred)'}),
    h('option', {value: 'tab', text: 'One browser tab'}),
    h('option', {value: 'screen', text: 'Whole screen (notifications in view)'}));
  const imageInput = h('input', {type: 'file', accept: 'image/png,image/jpeg,image/webp',
    'aria-label': 'Pick a recipe or handwriting image to read on-device'});

  const startBtn = h('button', {type: 'button', text: 'Start — pick a window/screen',
    onclick: () => void startCapture()});
  const stopBtn = h('button', {type: 'button', text: 'Stop (one tap)',
    onclick: () => stopCapture('Stopped by your tap.')});
  const lookBtn = h('button', {type: 'button', text: 'Look at this frame',
    onclick: () => void lookAtFrame()});

  function renderPill() {
    const ind = indicatorFor(state, scope);
    pill.textContent = `${ind.live ? '●' : '○'} ${ind.label}`;
    pill.setAttribute('data-state', ind.state);
    // Stop is always reachable: it also clears a file/fixture frame,
    // receipt and inputs when no capture is live.
    stopBtn.disabled = false;
    startBtn.disabled = state === 'live' || state === 'requesting';
  }
  function say(text: string) { status.textContent = text; }
  function showReceipt(lines: string[]) {
    receipt.textContent = lines.join('\n');
    receipt.hidden = false;
  }

  function drawOverlay(highlightId?: string) {
    overlay.replaceChildren();
    for (const box of annotate(elements, frameSize)) {
      const el = h('button', {type: 'button',
        'aria-label': `Marked element ${box.label}`,
        style: `position:absolute;left:${box.boxPct.left}%;top:${box.boxPct.top}%;` +
          `width:${box.boxPct.width}%;height:${box.boxPct.height}%;` +
          `border:2px solid ${box.id === highlightId ? '#e0a100' : '#2e9e6b'};` +
          'background:transparent;color:inherit;pointer-events:auto;' +
          'font-size:11px;text-align:left;overflow:hidden'});
      el.textContent = box.label;
      el.addEventListener('click', () => {
        mentions.remember(box);
        say(`Mentioned “${box.label}” — now “this” / “it” means that element this session.`);
      });
      overlay.append(el);
    }
  }

  function clearGrounding() {
    elements = [];
    overlay.replaceChildren();
    mentions.clear();
  }
  function setFrameBlob(blob: Blob) {
    if (frameObjectUrl) URL.revokeObjectURL(frameObjectUrl);
    frameObjectUrl = URL.createObjectURL(blob);
    frameImg.src = frameObjectUrl;
    frameImg.style.display = 'block';
  }

  /** Actual pixel size of a captured/picked image, or null = unknown. */
  async function measureImage(blob: Blob): Promise<{width: number; height: number} | null> {
    try {
      if (typeof createImageBitmap !== 'function') return null;
      const bmp = await createImageBitmap(blob);
      const size = {width: bmp.width, height: bmp.height};
      bmp.close?.();
      return size.width > 0 && size.height > 0 ? size : null;
    } catch { return null; }
  }
  const frameSizeLabel = () => frameSize.width > 0 && frameSize.height > 0
    ? `Frame: ${frameSize.width}×${frameSize.height} (measured from the captured image).`
    : 'Frame size unknown (could not be measured) — no frame size is claimed.';

  function stopCapture(reason: string) {
    captureGeneration++;
    opGeneration++;
    const current = stream;
    stream = null;
    current?.getTracks().forEach((t) => t.stop());
    const bridge = androidBridge();
    if (bridge?.screenCaptureStop) bridge.screenCaptureStop(bridgeToken());
    video.style.display = 'none';
    video.srcObject = null;
    frameImg.style.display = 'none';
    frameImg.removeAttribute('src');
    if (frameObjectUrl) { URL.revokeObjectURL(frameObjectUrl); frameObjectUrl = null; }
    clearGrounding();
    cloudGrant.checked = false; // cloud grant is per-session, dies with capture
    keepFrame.checked = false;
    receipt.textContent = '';
    receipt.hidden = true;
    findInput.value = '';
    mentionInput.value = '';
    targetAppInput.value = '';
    imageInput.value = '';
    frameSize = {width: 0, height: 0};
    state = 'stopped';
    scope = null;
    renderPill();
    say(`${reason} Frame dropped, receipt and inputs cleared, mention memory ` +
      'cleared, cloud grant revoked. ' +
      (keptDownload
        ? 'A file you explicitly kept/exported by download remains where you saved it — ' +
          'Stop cannot delete that download; nothing else was stored.'
        : 'Nothing was stored.'));
  }

  async function startCapture() {
    // Exclusion/targeting gate runs before any platform picker or
    // consent dialog — Android included.
    const targeting = targetingVerdict(targetAppInput.value.trim(),
      targetSurface.value as TargetSurface,
      {excluded: loadList(EXCLUDE_KEY), grantedApps: loadList(GRANTED_KEY)});
    if (!targeting.ok) {
      state = 'excluded'; renderPill(); say(targeting.note); return;
    }
    const bridge = androidBridge();
    if (bridge?.screenCaptureStart) {
      // Honest Android gate: MediaProjection's dialog scope (whole
      // screen vs one app) is not reported back to this panel, so a
      // window/tab label cannot be bound to the actual grant and the
      // excluded-app list cannot be enforced. Require the user to
      // acknowledge whole-screen scope explicitly.
      if (targetSurface.value !== 'screen') {
        state = 'denied'; renderPill();
        say('Android scope cannot be verified here: the system dialog does not tell ' +
          'this panel whether you granted the whole screen or one app, so a ' +
          'window/tab grant cannot be promised and excluded apps cannot be kept ' +
          'out. Choose "Whole screen" to acknowledge that scope, or stay off.');
        return;
      }
      captureGeneration++;
      opGeneration++;
      state = 'requesting'; renderPill();
      say('Android will ask for screen-capture consent. Treat the grant as whole-screen: ' +
        'this panel cannot verify a narrower scope or enforce excluded apps on Android, ' +
        'so do not open excluded apps while live. The foreground notification is your ' +
        'always-visible indicator; stop from there or here with one tap.');
      // Native push, not polling: MainActivity calls this on every
      // consent/start/stop transition.
      const gen = captureGeneration;
      (globalThis as {anfScreenCaptureEvent?: (json: string) => void})
        .anfScreenCaptureEvent = (json: string) => {
          if (gen !== captureGeneration) return; // stopped/superseded: stale event
          try {
            const st = JSON.parse(json) as {live?: boolean; note?: string};
            if (st.live && state !== 'live') {
              state = 'live';
              // Scope is NOT bound by the preselected label: unknown,
              // treated as whole screen, exclusions unenforceable here.
              scope = {appLabel: 'Android — scope unverified, treat as whole screen',
                surface: 'unknown'};
              clearGrounding();
              renderPill();
              say('Live on Android under your MediaProjection grant — scope unverified, ' +
                'treat as whole screen (excluded apps cannot be kept out on Android). ' +
                '“Look at this frame” reads one frame; nothing is stored by default.');
            } else if (!st.live && state === 'live') {
              stopCapture('Capture ended on Android.');
            } else if (!st.live && state === 'requesting') {
              state = 'denied'; renderPill();
              say(st.note ?? 'Screen-capture consent declined. Screen context stays off.');
            }
          } catch { /* malformed event: state unchanged */ }
        };
      bridge.screenCaptureStart(bridgeToken());
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      state = 'denied'; renderPill();
      say('Screen capture is not available in this build/browser. The synthetic fixture below still works, and nothing was captured.');
      return;
    }
    captureGeneration++;
    opGeneration++;
    const gen = captureGeneration;
    state = 'requesting'; renderPill();
    say(`${targeting.note} Whole screen also shows notifications and background windows.`);
    // Keep the picker result LOCAL until its generation is proven
    // current: a stale picker must never overwrite or clear a newer
    // capture's stream (that would orphan the newer tracks on Stop).
    let picked: MediaStream;
    try {
      picked = await navigator.mediaDevices.getDisplayMedia({
        video: {displaySurface: targeting.pickerHint.displaySurface === 'screen' ? 'monitor'
          : targeting.pickerHint.displaySurface === 'tab' ? 'browser' : 'window'} as MediaTrackConstraints,
        audio: false,
      });
    } catch {
      if (gen !== captureGeneration) return;
      state = 'denied'; renderPill();
      say('Grant declined in the picker. Screen context stays off; nothing was captured.');
      return;
    }
    if (gen !== captureGeneration) {
      picked.getTracks().forEach((t) => t.stop()); // stale local only
      return;
    }
    const track = picked.getVideoTracks()[0];
    const settings = (track?.getSettings?.() ?? {}) as {displaySurface?: string};
    scope = {
      appLabel: track?.label ?? '',
      // Browser API values: monitor/browser/window -> screen/tab/window.
      surface: (settings.displaySurface === 'monitor' ? 'screen'
        : settings.displaySurface === 'browser' ? 'tab'
        : settings.displaySurface === 'window' ? 'window'
        : 'unknown') as GrantScope['surface'],
    };
    const verdict = evaluateGrant(scope, {
      excluded: loadList(EXCLUDE_KEY),
      grantedApps: loadList(GRANTED_KEY),
      userPickedThisTime: true,
    });
    if (!verdict.allowed) {
      picked.getTracks().forEach((t) => t.stop());
      if (stream === picked) stream = null;
      scope = null;
      state = verdict.state; renderPill();
      say(verdict.reason);
      return;
    }
    stream = picked;
    if (scope.appLabel) {
      const granted = loadList(GRANTED_KEY);
      if (!granted.includes(scope.appLabel)) saveList(GRANTED_KEY, [...granted, scope.appLabel]);
    }
    state = 'live'; renderPill();
    video.srcObject = picked;
    video.style.display = 'block';
    frameImg.style.display = 'none';
    void video.play().catch(() => undefined);
    // Ended handling bound to THIS grant: a stale track ending must not
    // stop a newer capture.
    track?.addEventListener('ended', () => {
      if (stream === picked && state === 'live') {
        stopCapture('Sharing ended from the system bar.');
      }
    });
    say(`${verdict.reason} The pill above stays visible while live; Stop is one tap.`);
  }

  async function lookAtFrame() {
    const gen = ++opGeneration; // supersedes any earlier deferred op
    const current = () => gen === opGeneration;
    const stages: LatencyStage[] = [];
    const bridge = androidBridge();
    let blob: Blob | null = null;
    let frameDataUrl = '';
    let width = 0;
    let height = 0;
    if (state === 'live' && bridge?.screenCaptureFrame) {
      const b64 = await timed('frame', stages, async () => bridge.screenCaptureFrame?.(bridgeToken()) ?? '');
      if (!current()) return; // stopped while reading: install nothing
      if (b64) {
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        blob = new Blob([bytes], {type: 'image/jpeg'});
        frameDataUrl = `data:image/jpeg;base64,${b64}`;
        clearGrounding();
        setFrameBlob(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], {type: 'image/jpeg'}));
      }
    } else if (state === 'live' && video.videoWidth > 0) {
      width = video.videoWidth; height = video.videoHeight;
      blob = await timed('frame', stages, () => new Promise<Blob | null>((resolve) => {
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d')?.drawImage(video, 0, 0);
        canvas.toBlob(resolve, 'image/png');
      }));
      if (!current()) return; // stopped during toBlob: no object URL, no image
      if (blob) {
        clearGrounding();
        setFrameBlob(blob);
        video.style.display = 'none';
      }
    }
    if (!blob) {
      say('No live frame to look at. Start capture and grant a window/screen first, or try the synthetic fixture.');
      return;
    }
    // Android frames arrive without dimensions: measure the actual
    // image; if that fails the size stays honestly unknown.
    if (!(width > 0 && height > 0)) {
      const measured = await measureImage(blob);
      if (!current()) return; // stopped while measuring: install nothing
      width = measured?.width ?? 0; height = measured?.height ?? 0;
    }
    // Fence passed: only now may the frame become visible.
    clearGrounding();
    frameSize = {width, height};
    setFrameBlob(blob);
    if (!frameDataUrl) video.style.display = 'none';
    const ocrReady = await isOcrAvailable().catch(() => false);
    if (!current()) return; // stopped during readiness: no OCR, no keep/download
    const route = decideVisionRoute({
      sensitivity: 'private-screen',
      localVisionCapable: false, // no local vision model wired in this build yet
      localOcrCapable: ocrReady,
      cloudGrant: cloudGrant.checked,
      providerTier: (tierSelect.value || null) as 'A' | 'B' | null,
    });
    const kept = retainFrame(blob, keepFrame.checked);
    if (kept) download('screen-context-frame.png', kept);
    if (route.route === 'local-ocr') {
      try {
        const parsed = await timed('local-ocr', stages, () => parseImageBlobWithOcr(blob as Blob));
        if (!current()) return; // stopped during OCR: discard result
        const recipe = parseRecipeText(parsed.markdown, 'local-ocr');
        showReceipt([
          route.label,
          recipe.ingredients.length
            ? `${recipe.title ?? 'Recipe'} — ingredients:\n${recipe.ingredients.map((i) => `• ${i}`).join('\n')}\n${recipe.sourceLabel}`
            : `Text read from the frame:\n${parsed.markdown.slice(0, 2000)}`,
          kept ? 'Frame saved by download because you ticked keep.' : 'Frame not stored (default).',
          frameSizeLabel(), latencyReceipt(stages),
        ]);
      } catch (err) {
        if (!current()) return;
        showReceipt([route.label, `OCR failed honestly: ${String(err)}`,
          'Nothing was sent anywhere as a fallback.',
          frameSizeLabel(), latencyReceipt(stages)]);
      }
    } else if (route.route === 'tier-a-cloud') {
      showReceipt([
        route.label,
        'Honest limit: no cloud vision transport is wired in this build yet, so the frame was NOT sent. ' +
        'Your grant is recorded for this session only; local OCR is the working route today.',
        kept ? 'Frame saved by download because you ticked keep.' : 'Frame not stored (default).',
        frameSizeLabel(), latencyReceipt(stages),
      ]);
    } else {
      showReceipt([route.label, 'Frame not stored (default).',
        frameSizeLabel(), latencyReceipt(stages)]);
    }
    if (current()) say('Look finished. Capture is still live until you tap Stop.');
  }

  function loadFixture() {
    opGeneration++; // supersedes any deferred frame/OCR/file op
    if (state === 'live' || state === 'requesting') {
      say('Stop live capture first — the synthetic fixture never mixes with a real frame.');
      return;
    }
    // Draw the labelled synthetic screen so overlay boxes sit on a
    // visible frame with known coordinates.
    const canvas = document.createElement('canvas');
    canvas.width = FIXTURE_FRAME.width; canvas.height = FIXTURE_FRAME.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#10312a'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#f4ecd8'; ctx.font = '20px sans-serif';
      ctx.fillText('SYNTHETIC FIXTURE — not a real capture', 40, 110);
      ctx.font = '17px sans-serif';
      FIXTURE_RECIPE_TEXT.split('\n').forEach((line, i) =>
        ctx.fillText(line, 56, 160 + i * 26));
      for (const el of FIXTURE_ELEMENTS.slice(0, 2)) {
        ctx.strokeStyle = '#e8c15a';
        ctx.strokeRect(el.rect.x, el.rect.y, el.rect.width, el.rect.height);
        ctx.fillText(el.label, el.rect.x + 14, el.rect.y + 28);
      }
    }
    const gen = opGeneration;
    canvas.toBlob((b) => {
      if (gen !== opGeneration || state === 'live' || state === 'requesting') return;
      if (b) setFrameBlob(b);
      else say('Synthetic fixture could not render on this device.');
    }, 'image/png');
    video.style.display = 'none';
    frameSize = FIXTURE_FRAME;
    elements = FIXTURE_ELEMENTS;
    drawOverlay();
    say('Synthetic fixture loaded (labelled in-frame). Tap a marked element, then ask “what is this?”, or find “Export”.');
  }

  async function recipeFromFixture() {
    const gen = ++opGeneration;
    const stages: LatencyStage[] = [];
    const route = decideVisionRoute({
      sensitivity: 'public-image', localVisionCapable: false,
      localOcrCapable: true, cloudGrant: cloudGrant.checked,
      providerTier: (tierSelect.value || null) as 'A' | 'B' | null,
    });
    const recipe = await timed('recipe-parse', stages, async () =>
      parseRecipeText(FIXTURE_RECIPE_TEXT, 'local-ocr'));
    if (gen !== opGeneration) return; // stopped/superseded meanwhile
    showReceipt([
      'Synthetic handwriting fixture through the OCR-fallback path (no real photo, no cloud).',
      route.label,
      `${recipe.title ?? 'Recipe'} — ingredients:\n${recipe.ingredients.map((i) => `• ${i}`).join('\n')}`,
      recipe.sourceLabel,
      'Frame not stored (default).',
      latencyReceipt(stages),
    ]);
  }

  function findElement() {
    const stages: LatencyStage[] = [];
    const t0 = performance.now();
    const controls: ScreenControl[] = elements;
    const mark = resolveMark(findInput.value, controls);
    stages.push({stage: 'grounding', ms: performance.now() - t0});
    if (mark.control) {
      drawOverlay(mark.control.id);
      mentions.remember(mark.control);
    }
    showReceipt([
      mark.spoken,
      mark.control
        ? `Marked at x=${mark.control.rect.x}, y=${mark.control.rect.y}, ` +
          `${mark.control.rect.width}×${mark.control.rect.height} ` +
          (frameSize.width > 0
            ? `in a ${frameSize.width}×${frameSize.height} frame (source rect, never a model guess).`
            : '(source rect, never a model guess). Frame size unknown — not measured, so none is claimed.')
        : 'No mark drawn — refusing beats pointing at a guess.',
      latencyReceipt(stages),
    ]);
  }

  function askMention() {
    const result = mentions.resolve(mentionInput.value, elements);
    if (result.kind === 'resolved') drawOverlay(result.element.id);
    showReceipt([result.spoken]);
  }

  async function readImageFile() {
    const gen = ++opGeneration; // supersedes any earlier deferred op
    const current = () => gen === opGeneration;
    const file = imageInput.files?.[0];
    if (!file) { say('Pick an image first — a recipe card, handwriting, a page.'); return; }
    const verdict = imageIntakeVerdict(file);
    if (!verdict.ok) { say(verdict.note); return; }
    const stages: LatencyStage[] = [];
    clearGrounding();
    setFrameBlob(file);
    video.style.display = 'none';
    frameSize = (await measureImage(file)) ?? {width: 0, height: 0};
    if (!current()) return; // Stop/superseded while measuring
    const ocrReady = await isOcrAvailable().catch(() => false);
    if (!current()) return; // Stop/superseded during readiness: no OCR/receipt
    const route = decideVisionRoute({
      sensitivity: 'public-image', localVisionCapable: false,
      localOcrCapable: ocrReady, cloudGrant: cloudGrant.checked,
      providerTier: (tierSelect.value || null) as 'A' | 'B' | null,
    });
    if (route.route !== 'local-ocr') {
      showReceipt([verdict.note, route.label,
        route.route === 'refused'
          ? 'Start the on-device OCR engine (desktop app) or grant Tier A cloud for this session.'
          : 'Honest limit: no cloud vision transport is wired in this build yet, so the image was NOT sent.',
        latencyReceipt(stages)]);
      return;
    }
    try {
      const parsed = await timed('local-ocr', stages, () => parseImageBlobWithOcr(file));
      if (!current()) return; // stopped during OCR: discard result
      const recipe = parseRecipeText(parsed.markdown, 'local-ocr');
      showReceipt([verdict.note, route.label,
        recipe.ingredients.length
          ? `${recipe.title ?? 'Recipe'} — ingredients:\n${recipe.ingredients.map((i) => `• ${i}`).join('\n')}\n${recipe.sourceLabel}`
          : `Text read from the image:\n${parsed.markdown.slice(0, 2000)}`,
        'Image not stored (default).', latencyReceipt(stages)]);
    } catch (err) {
      if (!current()) return;
      showReceipt([verdict.note, route.label, `OCR failed honestly: ${String(err)}`,
        'Nothing was sent anywhere as a fallback.', latencyReceipt(stages)]);
    }
  }

  function download(name: string, blob: Blob) {
    keptDownload = true; // Stop must never claim this download was not stored
    const url = URL.createObjectURL(blob);
    const a = h('a', {href: url, download: name});
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  function exportAnnotationsJson() {
    if (!elements.length) { say('Nothing marked yet — load the fixture or find an element first.'); return; }
    if (!(frameSize.width > 0 && frameSize.height > 0)) {
      say('Frame size unknown (not measured), so percentage boxes cannot be exported honestly. Look at a frame again or load the fixture.');
      return;
    }
    download('screen-context-annotations.json',
      new Blob([annotationExport(elements, frameSize, scope)], {type: 'application/json'}));
    say('Annotations exported as JSON (labels, source rects, % boxes). The frame itself was not exported.');
  }

  function exportAnnotatedPng() {
    const gen = opGeneration;
    if (!frameImg.src || !elements.length) {
      say('No annotated frame yet — load the fixture or look at a frame and mark elements first.');
      return;
    }
    if (!(frameSize.width > 0 && frameSize.height > 0)) {
      say('Frame size unknown (not measured), so an annotated PNG cannot be sized honestly. Look at a frame again or load the fixture.');
      return;
    }
    const img = new Image();
    img.onload = () => {
      if (gen !== opGeneration) return; // stopped meanwhile: no export
      const canvas = document.createElement('canvas');
      canvas.width = frameSize.width; canvas.height = frameSize.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      ctx.font = '16px sans-serif';
      for (const box of annotate(elements, frameSize)) {
        ctx.strokeStyle = '#2e9e6b'; ctx.lineWidth = 3;
        ctx.strokeRect(box.rect.x, box.rect.y, box.rect.width, box.rect.height);
        ctx.fillStyle = '#2e9e6b';
        ctx.fillText(box.label, box.rect.x + 4, Math.max(16, box.rect.y - 4));
      }
      canvas.toBlob((blob) => {
        if (gen !== opGeneration) return;
        if (blob) download('screen-context-annotated.png', blob);
        say('Annotated PNG exported by your tap — this is the explicit keep/export, nothing was stored before it.');
      }, 'image/png');
    };
    img.src = frameImg.src;
  }

  const fixtureBtn = h('button', {type: 'button', text: 'Try synthetic fixture',
    onclick: loadFixture});
  const recipeBtn = h('button', {type: 'button', text: 'Recipe fixture → ingredients',
    onclick: () => void recipeFromFixture()});
  const findBtn = h('button', {type: 'button', text: 'Find', onclick: findElement});
  const askBtn = h('button', {type: 'button', text: 'Ask', onclick: askMention});
  const imageBtn = h('button', {type: 'button', text: 'Read image (OCR/handwriting)',
    onclick: () => void readImageFile()});
  const exportJsonBtn = h('button', {type: 'button', text: 'Export annotations (JSON)',
    onclick: exportAnnotationsJson});
  const exportPngBtn = h('button', {type: 'button', text: 'Export annotated frame (PNG)',
    onclick: exportAnnotatedPng});

  renderPill();
  say('Off by default. Nothing is captured, stored or sent until you grant a window/screen yourself.');

  return h('details', {class: 'screen-context-panel'},
    h('summary', {text: 'SCREEN CONTEXT — look at this with me, grant-first'}),
    h('p', {class: 'hint', text:
      'Grant one window/tab/screen in the system picker (Android: the MediaProjection consent, ' +
      'treated as whole-screen because its scope cannot be verified here). ' +
      'The indicator pill is always visible, Stop is one tap, frames are not stored by default, ' +
      'a picked excluded window is refused (whole-screen/Android scope cannot keep excluded ' +
      'apps out — do not open them while live), and a private screen never goes to a ' +
      'Tier B (training) provider — cloud needs its own explicit grant and is Tier A only.'}),
    h('div', {class: 'row'}, pill, startBtn, stopBtn, lookBtn),
    h('div', {class: 'row'}, targetAppInput, targetSurface),
    status,
    stage,
    h('div', {class: 'row'}, findInput, findBtn, mentionInput, askBtn),
    h('div', {class: 'row'}, fixtureBtn, recipeBtn, exportJsonBtn, exportPngBtn),
    h('div', {class: 'row'}, imageInput, imageBtn),
    excludedInput,
    h('label', {}, cloudGrant,
      ' Explicit cloud grant for this session only (private screen: Tier A only; dies on Stop)'),
    h('div', {class: 'row'}, tierSelect),
    h('label', {}, keepFrame, ' Keep last frame on this device (off by default)'),
    receipt);
}
