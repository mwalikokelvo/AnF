import {h} from '../views/dom';
import {
  HONEST_LABEL, MODEL_KINDS, modelStats, printCheck, runCommand, toGLTF,
  toMTL, toOBJ, turntableAngles, type Model3D,
} from '../../../shared/domain/model3d';

// 3D studio panel: type a command ("make a red wooden chair", "make it
// taller", "scene with table, chair and lamp"), orbit the software-rendered
// preview, export glTF / OBJ+MTL, export a turntable (glTF animation or
// WebM video where the browser supports recording), and run a
// print-readiness check. Procedural geometry computed locally — honest
// label shown in the panel; this is not AI mesh generation.
export function createModel3dPanel() {
  let model: Model3D = runCommand(null, 'make a chair').model;
  let yaw = 0.7, pitch = 0.45, zoom = 1, spinning = false;
  let raf = 0;

  const status = h('p', {class: 'hint model3d-status', role: 'status'});
  const statsLine = h('p', {class: 'hint model3d-stats'});
  const printOut = h('pre', {class: 'model3d-print', hidden: true,
    style: 'white-space:pre-wrap;overflow-wrap:anywhere'});
  const canvas = h('canvas', {class: 'model3d-canvas', width: '640', height: '420',
    'aria-label': '3D preview. Drag to orbit, scroll to zoom.',
    style: 'width:100%;max-width:640px;height:auto;touch-action:none;border-radius:12px;background:#10201a'});
  const input = h('input', {type: 'text', class: 'model3d-command',
    'aria-label': '3D command, for example: make a tall red lamp',
    placeholder: 'make a tall red lamp · scene with table, chair and lamp · make it taller',
    style: 'flex:1;min-width:220px'});

  function draw() {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = canvas.width, H = canvas.height;
    ctx.fillStyle = '#10201a';
    ctx.fillRect(0, 0, W, H);
    const stats = modelStats(model);
    const centre: [number, number, number] = [
      (stats.min[0] + stats.max[0]) / 2,
      (stats.min[1] + stats.max[1]) / 2,
      (stats.min[2] + stats.max[2]) / 2,
    ];
    const radius = Math.max(0.2, Math.hypot(...stats.size) / 2);
    const scale = (Math.min(W, H) * 0.42 * zoom) / radius;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const project = (x: number, y: number, z: number): [number, number, number] => {
      const dx = x - centre[0], dy = y - centre[1], dz = z - centre[2];
      const rx = dx * cy - dz * sy;
      const rz = dx * sy + dz * cy;
      const ry = dy * cp - rz * sp;
      const depth = dy * sp + rz * cp;
      const persp = 1 / (1 + depth / (radius * 6));
      return [W / 2 + rx * scale * persp, H / 2 - ry * scale * persp, depth];
    };
    interface Face {pts: Array<[number, number]>; depth: number; fill: string}
    const faces: Face[] = [];
    const light: [number, number, number] = [0.5, 0.8, 0.6];
    for (const part of model.parts) {
      for (let f = 0; f < part.indices.length; f += 3) {
        const idx = [part.indices[f], part.indices[f + 1], part.indices[f + 2]];
        const pts3 = idx.map((i) => part.positions.slice(i * 3, i * 3 + 3));
        const projected = pts3.map((p) => project(p[0], p[1], p[2]));
        const n = part.normals.slice(idx[0] * 3, idx[0] * 3 + 3);
        // Rotate the normal the same way for a stable light.
        const nx = n[0] * cy - n[2] * sy;
        const nz = n[0] * sy + n[2] * cy;
        const ny = n[1] * cp - nz * sp;
        const nz2 = n[1] * sp + nz * cp;
        if (nz2 < -0.98) continue;
        const shade = 0.35 + 0.65 * Math.max(0,
          nx * light[0] + ny * light[1] + nz2 * light[2]);
        const [r, g, b] = part.material.color;
        const fill = `rgb(${Math.round(255 * Math.min(1, r * shade + 0.06))},` +
          `${Math.round(255 * Math.min(1, g * shade + 0.06))},` +
          `${Math.round(255 * Math.min(1, b * shade + 0.06))})`;
        faces.push({
          pts: projected.map((p) => [p[0], p[1]] as [number, number]),
          depth: (projected[0][2] + projected[1][2] + projected[2][2]) / 3,
          fill,
        });
      }
    }
    // Painter's algorithm: larger depth is farther (perspective
    // shrinks it), so far faces draw first and near faces overpaint.
    faces.sort((a, b) => b.depth - a.depth);
    for (const face of faces) {
      ctx.beginPath();
      ctx.moveTo(face.pts[0][0], face.pts[0][1]);
      ctx.lineTo(face.pts[1][0], face.pts[1][1]);
      ctx.lineTo(face.pts[2][0], face.pts[2][1]);
      ctx.closePath();
      ctx.fillStyle = face.fill;
      ctx.fill();
    }
  }

  function refresh(message?: string) {
    const stats = modelStats(model);
    if (message) status.textContent = message;
    statsLine.textContent =
      `${model.name}: ${stats.parts} parts · ${stats.vertices} vertices · ` +
      `${stats.faces} faces · ${stats.size.map((s) => s.toFixed(2)).join(' × ')} m · ` +
      `parts: ${model.parts.map((p) => p.name).join(', ')}`;
    draw();
  }

  function run(text: string) {
    const result = runCommand(model, text);
    model = result.model;
    printOut.hidden = true;
    refresh(result.message);
  }

  const go = h('button', {text: 'Make / edit', type: 'button',
    onclick: () => { if (input.value.trim()) run(input.value); }});
  input.addEventListener('keydown', (e) => {
    if ((e as KeyboardEvent).key === 'Enter' && input.value.trim()) run(input.value);
  });

  const examples = h('div', {class: 'row model3d-examples',
    style: 'flex-wrap:wrap;gap:6px'});
  for (const ex of ['make a red wooden chair', 'make a tall lamp',
    'make a bookshelf with 5 shelves', 'scene with table, chair and lamp',
    'make it taller', 'recolour it blue', 'add a cushion']) {
    examples.append(h('button', {text: ex, type: 'button',
      onclick: () => { input.value = ex; run(ex); }}));
  }

  function download(name: string, text: string, type: string) {
    const url = URL.createObjectURL(new Blob([text], {type}));
    const a = h('a', {href: url, download: name});
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  const exportGltf = h('button', {text: 'Export glTF', type: 'button', onclick: () => {
    download(`${model.name}.gltf`, toGLTF(model), 'model/gltf+json');
    status.textContent = `Exported ${model.name}.gltf (${modelStats(model).faces} faces).`;
  }});
  const exportObj = h('button', {text: 'Export OBJ + MTL', type: 'button', onclick: () => {
    download(`${model.name}.obj`, toOBJ(model), 'text/plain');
    download(`${model.name}.mtl`, toMTL(model), 'text/plain');
    status.textContent = `Requested two downloads: ${model.name}.obj then .mtl ` +
      `(${modelStats(model).faces} faces). If only one arrived, your browser may ` +
      'block multiple downloads — allow them for this app or export again.';
  }});
  const exportTurntable = h('button', {text: 'Turntable glTF (animated)', type: 'button',
    onclick: () => {
      download(`${model.name}-turntable.gltf`, toGLTF(model, 6), 'model/gltf+json');
      status.textContent = 'Exported glTF with a 6-second 360° turntable animation.';
    }});
  const exportVideo = h('button', {text: 'Turntable video (WebM)', type: 'button',
    onclick: () => { void recordTurntable(); }});
  let recording = false;
  async function recordTurntable() {
    if (recording) {
      status.textContent = 'A turntable recording is already running — wait for it to finish.';
      return;
    }
    const streamFn = (canvas as HTMLCanvasElement & {
      captureStream?: (fps: number) => MediaStream;
    }).captureStream;
    if (!streamFn || typeof MediaRecorder === 'undefined' ||
        (typeof MediaRecorder.isTypeSupported === 'function' &&
         !MediaRecorder.isTypeSupported('video/webm'))) {
      status.textContent = 'WebM recording is not supported in this browser — ' +
        'use the animated turntable glTF instead.';
      return;
    }
    recording = true;
    const startYaw = yaw;
    try {
      const recorder = new MediaRecorder(streamFn.call(canvas, 30),
        {mimeType: 'video/webm'});
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const done = new Promise<void>((resolve, reject) => {
        recorder.onstop = () => resolve();
        recorder.onerror = () => reject(new Error('recorder error'));
      });
      recorder.start();
      for (const angle of turntableAngles(72)) {
        yaw = startYaw + angle;
        draw();
        await new Promise((r) => setTimeout(r, 42));
      }
      recorder.stop();
      await done;
      if (!chunks.length) throw new Error('recorder produced no data');
      const url = URL.createObjectURL(new Blob(chunks, {type: 'video/webm'}));
      const a = h('a', {href: url, download: `${model.name}-turntable.webm`});
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      status.textContent = `Exported ${model.name}-turntable.webm (72 frames, one full turn).`;
    } catch {
      status.textContent = 'WebM recording failed in this browser — ' +
        'use the animated turntable glTF instead.';
    } finally {
      recording = false;
      yaw = startYaw;
      draw();
    }
  }
  const printBtn = h('button', {text: 'Print-ready check', type: 'button', onclick: () => {
    const check = printCheck(model);
    printOut.hidden = false;
    printOut.textContent =
      `Print check: ${check.verdict === 'ready' ? 'READY' : 'NOT READY — CHECK FIRST'}` +
      (check.warnings.length
        ? `\n⚠ ${check.warnings.length} warning(s):\n` +
          check.warnings.map((n) => `⚠ ${n}`).join('\n')
        : '') +
      '\n' + check.notes.map((n) => `• ${n}`).join('\n');
    status.textContent = check.verdict === 'ready'
      ? 'Print check done: ready.'
      : `Print check done: NOT ready — ${check.warnings.length} warning(s) listed first.`;
  }});
  const spinBtn = h('button', {text: 'Spin', type: 'button', 'aria-pressed': 'false',
    onclick: () => {
      spinning = !spinning;
      spinBtn.setAttribute('aria-pressed', String(spinning));
      spinBtn.textContent = spinning ? 'Stop spin' : 'Spin';
      const tick = () => {
        if (!spinning) return;
        const hidden = typeof document !== 'undefined' &&
          (document.hidden || !canvas.isConnected ||
            canvas.getClientRects().length === 0);
        if (hidden) {
          // Panel/tab hidden: stop spinning instead of burning frames
          // nobody can see; the button honestly shows Spin again.
          spinning = false;
          spinBtn.setAttribute('aria-pressed', 'false');
          spinBtn.textContent = 'Spin';
          cancelAnimationFrame(raf);
          return;
        }
        yaw += 0.02;
        draw();
        raf = requestAnimationFrame(tick);
      };
      if (spinning) raf = requestAnimationFrame(tick);
      else cancelAnimationFrame(raf);
    }});

  // Orbit: drag (mouse/touch), wheel zoom.
  let dragging: {x: number; y: number} | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    dragging = {x: e.clientX, y: e.clientY};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    yaw += (e.clientX - dragging.x) * 0.01;
    pitch = Math.max(-1.3, Math.min(1.3, pitch + (e.clientY - dragging.y) * 0.01));
    dragging = {x: e.clientX, y: e.clientY};
    draw();
  });
  canvas.addEventListener('pointerup', () => { dragging = null; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoom = Math.max(0.4, Math.min(3, zoom * (e.deltaY < 0 ? 1.1 : 0.9)));
    draw();
  }, {passive: false});

  const root = h('article', {class: 'capture-card model3d-panel'},
    h('h3', {text: '3D studio — make a model by command'}),
    h('p', {class: 'hint', text: HONEST_LABEL}),
    h('p', {class: 'hint',
      text: `Objects: ${MODEL_KINDS.join(', ')}. Add colour/material/size words ` +
        '("tall", "wide", "red", "wooden" via wood), compose a scene, then edit: ' +
        'taller, wider, recolour, add a part, remove a part. Drag the preview to orbit.'}),
    h('div', {class: 'row', style: 'flex-wrap:wrap;gap:6px'}, input, go),
    examples,
    canvas,
    statsLine,
    status,
    h('div', {class: 'row', style: 'flex-wrap:wrap;gap:6px'},
      spinBtn, exportGltf, exportObj, exportTurntable, exportVideo, printBtn),
    printOut,
  );
  refresh('Made a chair to start — type a command or tap an example.');
  return root;
}
