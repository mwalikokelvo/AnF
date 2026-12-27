import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MODEL_KINDS, boxIntersect, boxSubtract, buildModel,
  composeScene, matchParts, modelStats, parseGLTF, parseOBJ, printCheck,
  resizeToHeight, runCommand, scaleModel, toGLTF, toMTL, toOBJ, turntableAngles,
  type Model3D,
} from '../../shared/domain/model3d.js';

test('every kind builds named parts with real geometry', () => {
  for (const kind of MODEL_KINDS) {
    const stats = modelStats(buildModel(kind));
    assert.ok(stats.parts >= 1, kind);
    assert.ok(stats.vertices > 10 && stats.faces > 5, kind);
    assert.ok(stats.size.every((s) => s > 0), kind);
    assert.ok(stats.volume > 0, kind);
  }
});

test('command journey 1: red wooden chair exports valid glTF and OBJ', () => {
  const {model, changed} = runCommand(null, 'make a red wooden chair');
  assert.equal(changed, true);
  assert.deepEqual(model.parts.map((p) => p.name),
    ['leg-1', 'leg-2', 'leg-3', 'leg-4', 'seat', 'backrest']);
  const stats = modelStats(model);
  const gltf = parseGLTF(toGLTF(model));
  assert.equal(gltf.vertices, stats.vertices);
  assert.equal(gltf.faces, stats.faces);
  assert.equal(gltf.meshes, stats.parts);
  assert.ok(gltf.materials >= 1);
  const obj = parseOBJ(toOBJ(model));
  assert.equal(obj.vertices, stats.vertices);
  assert.equal(obj.faces, stats.faces);
  assert.equal(obj.objects.length, stats.parts);
  assert.match(toMTL(model), /newmtl/);
  assert.ok(model.parts[0].material.color[0] > 0.5, 'red applied');
  assert.match(model.parts[0].material.name, /wood/, 'wooden parsed as wood');
});

test('command journey 2: tall lamp and 5-shelf bookshelf parse back', () => {
  for (const cmd of ['make a tall lamp', 'make a bookshelf with 5 shelves',
    'make a blue mug', 'make a gold star']) {
    const {model, changed, message} = runCommand(null, cmd);
    assert.equal(changed, true, cmd);
    assert.match(message, /not AI mesh generation/i, cmd);
    const stats = modelStats(model);
    assert.equal(parseGLTF(toGLTF(model)).faces, stats.faces, cmd);
    assert.equal(parseOBJ(toOBJ(model)).faces, stats.faces, cmd);
  }
  const tall = modelStats(runCommand(null, 'make a tall lamp').model);
  const plain = modelStats(runCommand(null, 'make a lamp').model);
  assert.ok(tall.size[1] > plain.size[1] * 1.2, 'tall is measurably taller');
  const shelf = runCommand(null, 'make a bookshelf with 5 shelves').model;
  assert.ok(shelf.parts.some((p) => p.name === 'shelf-4'));
});

test('command journey 3: scene composition places objects side by side', () => {
  const {model, changed} = runCommand(null, 'scene with table, chair and lamp');
  assert.equal(changed, true);
  assert.equal(model.kind, 'scene');
  assert.ok(model.parts.some((p) => p.name === 'ground'));
  assert.ok(model.parts.some((p) => p.name.startsWith('table:')));
  assert.ok(model.parts.some((p) => p.name.startsWith('lamp:')));
  const stats = modelStats(model);
  assert.ok(stats.size[0] > 2, 'scene is wider than one object');
  assert.equal(parseGLTF(toGLTF(model)).faces, stats.faces);
  const manual = composeScene([buildModel('stool'), buildModel('tree')]);
  assert.ok(modelStats(manual).parts > 5);
});

test('edit journey changes geometry measurably', () => {
  let r = runCommand(null, 'make a chair');
  const before = modelStats(r.model);
  r = runCommand(r.model, 'make it taller');
  const taller = modelStats(r.model);
  assert.ok(Math.abs(taller.size[1] / before.size[1] - 1.25) < 0.01);
  r = runCommand(r.model, 'add a cushion');
  assert.ok(r.model.parts.some((p) => p.name === 'cushion'));
  assert.ok(modelStats(r.model).faces > taller.faces);
  const seatBefore = r.model.parts.find((p) => p.name === 'seat')!.material.color;
  r = runCommand(r.model, 'recolour the seat blue');
  const seatAfter = r.model.parts.find((p) => p.name === 'seat')!.material.color;
  assert.notDeepEqual(seatAfter, seatBefore);
  assert.ok(seatAfter[2] > 0.5, 'blue channel dominant');
  r = runCommand(r.model, 'remove the backrest');
  assert.ok(!r.model.parts.some((p) => p.name === 'backrest'));
  r = runCommand(r.model, 'add a lamp');
  assert.equal(r.model.kind, 'scene', 'adding an object composes a scene');
});

test('CSG-lite box booleans are exact', () => {
  const outer = {cx: 0, cy: 0, cz: 0, w: 2, h: 2, d: 2};
  const inner = {cx: 0, cy: 0, cz: 0, w: 1, h: 1, d: 1};
  const pieces = boxSubtract(outer, inner);
  assert.equal(pieces.length, 6);
  const volume = pieces.reduce((s, b) => s + b.w * b.h * b.d, 0);
  assert.ok(Math.abs(volume - 7) < 1e-9, '8 - 1 = 7');
  assert.deepEqual(boxSubtract(outer, {cx: 10, cy: 0, cz: 0, w: 1, h: 1, d: 1}), [outer]);
  const hit = boxIntersect(outer, {cx: 1, cy: 0, cz: 0, w: 2, h: 2, d: 2});
  assert.ok(hit && Math.abs(hit.w - 1) < 1e-9);
  assert.equal(boxIntersect(outer, {cx: 10, cy: 0, cz: 0, w: 1, h: 1, d: 1}), null);
});

test('turntable export carries a rotation animation', () => {
  const model = buildModel('rocket');
  const plain = parseGLTF(toGLTF(model));
  const animated = parseGLTF(toGLTF(model, 6));
  assert.equal(plain.animations, 0);
  assert.equal(animated.animations, 1);
  assert.equal(animated.faces, plain.faces);
  const angles = turntableAngles(36);
  assert.equal(angles.length, 36);
  assert.ok(Math.abs(angles[18] - Math.PI) < 1e-9);
});

test('print check: honest verdict — overlaps/floating are NOT ready', () => {
  for (const kind of MODEL_KINDS) {
    const check = printCheck(buildModel(kind));
    assert.equal(check.degenerateFaces, 0, kind);
    assert.ok(check.sizeMm.every((s) => s > 0 && Number.isFinite(s)), kind);
    assert.match(check.notes.join(' '), /not a slicer/);
    // Built models overlap parts by design, so READY would be a lie.
    if (check.warnings.length) assert.equal(check.verdict, 'check', kind);
    assert.equal(check.notes[0], check.warnings[0] ?? check.notes[0],
      'warnings are listed first');
  }
  const chair = printCheck(buildModel('chair'));
  assert.equal(chair.verdict, 'check');
  assert.match(chair.warnings.join(' '), /OVERLAPPING PARTS/);
  const scene = printCheck(runCommand(null, 'scene with table and chair').model);
  assert.equal(scene.verdict, 'check');
  assert.match(scene.warnings.join(' '), /GROUND SLAB/);
  const floating: Model3D = {name: 'f', kind: 'f', history: [], parts: [
    buildModel('stool').parts[0],
    {...buildModel('star').parts[0], name: 'hover',
     positions: buildModel('star').parts[0].positions.map(
       (v, i) => i % 3 === 1 ? v + 2 : v)},
  ]};
  assert.match(printCheck(floating).warnings.join(' '), /FLOATING PARTS.*hover/);
});

test('unknown commands are refused with the real vocabulary', () => {
  const r = runCommand(null, 'make a dragon');
  assert.equal(r.changed, false);
  assert.match(r.message, /chair/);
  const empty = runCommand(null, '');
  assert.equal(empty.changed, false);
});

test('empty model: finite stats, not print-ready, add-after-empty works', () => {
  let r = runCommand(null, 'make a mug');
  r = runCommand(r.model, 'remove the cup');
  r = runCommand(r.model, 'remove the handle');
  r = runCommand(r.model, 'remove the coffee');
  assert.equal(r.model.parts.length, 0);
  assert.match(r.message, /now empty/);
  const stats = modelStats(r.model);
  for (const v of [...stats.min, ...stats.max, ...stats.size, stats.volume]) {
    assert.ok(Number.isFinite(v), 'finite stats');
  }
  assert.deepEqual(stats.size, [0, 0, 0]);
  const check = printCheck(r.model);
  assert.equal(check.verdict, 'check', 'empty is not print-ready');
  assert.match(check.warnings.join(' '), /EMPTY MODEL/);
  r = runCommand(r.model, 'add a ball');
  assert.equal(r.changed, true);
  assert.equal(r.model.parts.length, 1);
  assert.ok(modelStats(r.model).size.every((v) => Number.isFinite(v) && v > 0));
  r = runCommand({name: 'e', kind: 'e', parts: [], history: []}, 'add a lamp');
  assert.ok(r.model.parts.length > 1, 'add object after empty works');
});

test('scene detection does not destroy edits; explicit scene rebuilds', () => {
  let r = runCommand(null, 'make a red chair');
  r = runCommand(r.model, 'make it taller');
  const editedHeight = modelStats(r.model).size[1];
  // Mentioning two objects in an edit must not rebuild a fresh scene.
  r = runCommand(r.model, 'recolour the chair blue');
  assert.equal(r.model.kind, 'chair');
  assert.ok(Math.abs(modelStats(r.model).size[1] - editedHeight) < 1e-9,
    'edit preserved');
  // Add-to-existing preserves existing parts exactly (names + geometry).
  const beforeParts = JSON.parse(JSON.stringify(r.model.parts));
  r = runCommand(r.model, 'add a lamp');
  assert.equal(r.model.kind, 'scene');
  assert.deepEqual(r.model.parts.slice(0, beforeParts.length), beforeParts,
    'existing parts untouched');
  assert.ok(r.model.parts.some((p) => p.name.startsWith('lamp:')));
  assert.match(r.message, /keeping your existing edits/);
  // Only an explicit scene command rebuilds from scratch.
  r = runCommand(r.model, 'scene with table and stool');
  assert.ok(r.model.parts.some((p) => p.name === 'ground'));
  assert.ok(!r.model.parts.some((p) => p.name.startsWith('lamp:')));
  // Duplicates deduped and named in the reply.
  const dup = runCommand(null, 'scene with chair, chair and lamp');
  assert.match(dup.message, /duplicate objects listed once/);
  assert.equal(dup.model.parts.filter((p) => p.name.startsWith('chair:')).length,
    buildModel('chair').parts.length);
});

test('scene parts editable by part and by object', () => {
  let r = runCommand(null, 'scene with chair and lamp');
  assert.ok(matchParts(r.model, 'remove the chair seat')
    .every((p) => p.name === 'chair:seat'));
  r = runCommand(r.model, 'remove the chair seat');
  assert.ok(!r.model.parts.some((p) => p.name === 'chair:seat'));
  assert.ok(r.model.parts.some((p) => p.name.startsWith('lamp:')));
  const lampBefore = r.model.parts.filter((p) => p.name.startsWith('lamp:'))
    .map((p) => p.material.color);
  r = runCommand(r.model, 'recolour the lamp purple');
  const lampAfter = r.model.parts.filter((p) => p.name.startsWith('lamp:'));
  assert.ok(lampAfter.every((p) => p.material.color[2] > 0.5), 'lamp recoloured');
  assert.notDeepEqual(lampAfter.map((p) => p.material.color), lampBefore);
  const chairColors = r.model.parts.filter((p) => p.name.startsWith('chair:'))
    .map((p) => [...p.material.color]);
  r = runCommand(r.model, 'recolour the shade green');
  assert.deepEqual(r.model.parts.filter((p) => p.name.startsWith('chair:'))
    .map((p) => [...p.material.color]), chairColors, 'chair untouched');
  r = runCommand(r.model, 'remove the lamp');
  assert.ok(!r.model.parts.some((p) => p.name.startsWith('lamp:')),
    'whole object removed');
  assert.ok(r.model.parts.some((p) => p.name.startsWith('chair:')));
  r = runCommand(r.model, 'remove the ground');
  assert.ok(!r.model.parts.some((p) => p.name === 'ground'));
});

test('size inputs clamped finite; caps named in reply; exports finite', () => {
  const huge = runCommand(null, 'make a 9999 m tall lamp');
  assert.ok(modelStats(huge.model).size.every(Number.isFinite));
  assert.ok(Math.abs(modelStats(huge.model).size[1] - 50) < 0.01,
    'absolute height capped at 50 m, not scaled');
  assert.match(huge.message, /Height capped at 50 m \(asked 9999 m\)/);
  for (const bad of [Number.NaN, Infinity, -Infinity, -3, 0, 1e12]) {
    const m = buildModel('chair', {heightScale: bad, widthScale: bad, shelves: bad});
    assert.ok(modelStats(m).size.every((v) => Number.isFinite(v) && v > 0),
      `scale ${bad}`);
  }
  let m = buildModel('house');
  for (let i = 0; i < 30; i++) m = scaleModel(m, 1.25, 1.25, 1.25);
  assert.ok(modelStats(m).size.every((v) => Number.isFinite(v) && v <= 50.01),
    'dimension cap holds under repeated bigger');
  // Poisoned geometry still exports without Infinity/null/NaN.
  const poisoned = buildModel('mug');
  poisoned.parts[0].positions[0] = Infinity;
  poisoned.parts[0].positions[1] = Number.NaN;
  poisoned.parts[0].normals[0] = -Infinity;
  poisoned.parts[0].indices[0] = 999999;
  poisoned.parts[0].material.color = [Infinity, Number.NaN, 2];
  for (const text of [toOBJ(poisoned), toMTL(poisoned), toGLTF(poisoned, Number.NaN)]) {
    assert.doesNotMatch(text, /Infinity|NaN|null/);
  }
});

test('mug handle normals are rotated with its positions', () => {
  const handle = buildModel('mug').parts.find((p) => p.name === 'handle')!;
  for (let i = 0; i < handle.normals.length; i += 3) {
    const len = Math.hypot(handle.normals[i], handle.normals[i + 1], handle.normals[i + 2]);
    assert.ok(Math.abs(len - 1) < 1e-6, 'unit normal');
  }
  // Handle ring lies in the XY plane (thin in z): normals of the tube
  // must have a z component somewhere; unrotated normals would not
  // match the rotated ring orientation.
  const maxAbsZ = Math.max(...handle.normals.filter((_, i) => i % 3 === 2)
    .map(Math.abs));
  assert.ok(maxAbsZ > 0.5, `rotated normals present (max |nz| ${maxAbsZ})`);
  const zExtent = modelStats({name: 'h', kind: 'h', history: [], parts: [handle]}).size[2];
  assert.ok(zExtent < 0.03, 'handle thin in z');
});

// Independent export validation: decode the actual bytes and check
// ranges/offsets/materials against the model — not the exporter's own
// counters (parseGLTF/parseOBJ are not used here).
test('export validation is non-self-referential (glTF bytes + OBJ/MTL)', () => {
  const model = runCommand(null, 'scene with chair and lamp').model;
  const doc = JSON.parse(toGLTF(model, 6));
  assert.equal(doc.asset.version, '2.0');
  const uri = doc.buffers[0].uri as string;
  const bytes = Buffer.from(uri.split(',')[1], 'base64');
  assert.equal(bytes.length, doc.buffers[0].byteLength);
  const compSize: Record<number, number> = {5126: 4, 5125: 4, 5123: 2};
  const typeCount: Record<string, number> = {SCALAR: 1, VEC3: 3, VEC4: 4};
  for (const view of doc.bufferViews) {
    assert.ok(view.byteOffset >= 0 && view.byteLength > 0);
    assert.ok(view.byteOffset + view.byteLength <= bytes.length,
      'bufferView within buffer');
  }
  for (const acc of doc.accessors) {
    const view = doc.bufferViews[acc.bufferView];
    assert.ok(acc.count * compSize[acc.componentType] * typeCount[acc.type] <=
      view.byteLength, 'accessor fits its bufferView');
  }
  const modelMaterials = new Set(model.parts.map((p) => p.material.name));
  assert.deepEqual(new Set(doc.materials.map((m: {name: string}) => m.name)),
    modelMaterials, 'glTF material names match model materials');
  assert.equal(doc.meshes.length, model.parts.length);
  doc.meshes.forEach((mesh: {name: string; primitives: Array<{
    attributes: {POSITION: number; NORMAL: number};
    indices: number; material: number;
  }>}, i: number) => {
    assert.equal(mesh.name, model.parts[i].name);
    const prim = mesh.primitives[0];
    assert.ok(prim.material >= 0 && prim.material < doc.materials.length);
    const posAcc = doc.accessors[prim.attributes.POSITION];
    assert.equal(posAcc.count, model.parts[i].positions.length / 3);
    assert.ok(posAcc.min.every(Number.isFinite) && posAcc.max.every(Number.isFinite));
    const idxAcc = doc.accessors[prim.indices];
    const view = doc.bufferViews[idxAcc.bufferView];
    for (let k = 0; k < idxAcc.count; k++) {
      const v = bytes.readUInt32LE(view.byteOffset + k * 4);
      assert.ok(v < posAcc.count, `index ${v} in range`);
    }
    // Position bytes decode to the model's actual coordinates.
    const posView = doc.bufferViews[posAcc.bufferView];
    assert.ok(Math.abs(bytes.readFloatLE(posView.byteOffset) -
      model.parts[i].positions[0]) < 1e-6);
  });
  // OBJ: face indices within vertex count; usemtl names exist in MTL.
  const obj = toOBJ(model);
  const mtl = toMTL(model);
  const mtlNames = new Set([...mtl.matchAll(/^newmtl (.+)$/gm)].map((m) => m[1]));
  const vertexCount = (obj.match(/^v /gm) ?? []).length;
  assert.equal(vertexCount, modelStats(model).vertices);
  for (const m of obj.matchAll(/^usemtl (.+)$/gm)) {
    assert.ok(mtlNames.has(m[1]), `usemtl ${m[1]} defined in MTL`);
  }
  for (const m of obj.matchAll(/^f (\d+)\/\/\d+ (\d+)\/\/\d+ (\d+)\/\/\d+$/gm)) {
    for (const idx of [m[1], m[2], m[3]]) {
      assert.ok(Number(idx) >= 1 && Number(idx) <= vertexCount, 'OBJ index in range');
    }
  }
  assert.deepEqual(new Set([...mtlNames]),
    new Set([...modelMaterials].map((n) => n.replace(/\s+/g, '_'))));
});

test('panel: WebM guard, no pinch claim, rAF stops off-DOM, honest downloads', () => {
  const panel = readFileSync(
    new URL('../src/workspace/model3d-panel.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(panel, /pinch/);
  assert.match(panel, /isTypeSupported\('video\/webm'\)/);
  assert.match(panel, /recorder\.onerror/);
  assert.match(panel, /already running/);
  assert.match(panel, /WebM recording is not supported/);
  assert.match(panel, /canvas\.isConnected/);
  assert.match(panel, /cancelAnimationFrame\(raf\)/);
  assert.match(panel, /Requested two downloads/);
  assert.match(panel, /NOT READY — CHECK FIRST/);
});

test('revolved/extruded winding: normals point outward, signed volume positive', async () => {
  const {cylinderPart, spherePart, torusPart, lathePart, extrudePart, material, triangulatePolygon, polygonSignedArea} =
    await import('../../shared/domain/model3d.js');
  const mat = material('plastic', 'red');
  const signedVolume = (part: {positions: number[]; indices: number[]}) => {
    let v = 0;
    for (let f = 0; f < part.indices.length; f += 3) {
      const p = [0, 1, 2].map((k) => {
        const i = part.indices[f + k] * 3;
        return [part.positions[i], part.positions[i + 1], part.positions[i + 2]];
      });
      v += (p[0][0] * (p[1][1] * p[2][2] - p[1][2] * p[2][1])
        - p[0][1] * (p[1][0] * p[2][2] - p[1][2] * p[2][0])
        + p[0][2] * (p[1][0] * p[2][1] - p[1][1] * p[2][0])) / 6;
    }
    return v;
  };
  // Cylinder centred at origin: cap normals ±y, side normals radial.
  const cyl = cylinderPart('c', mat, 0, 0, 0, 0.5, 0.5, 1, 24);
  assert.ok(signedVolume(cyl) > 0.7, `cylinder volume ${signedVolume(cyl)}`);
  for (let i = 0; i < cyl.positions.length; i += 3) {
    const [x, y, z] = [cyl.positions[i], cyl.positions[i + 1], cyl.positions[i + 2]];
    const [nx, ny, nz] = [cyl.normals[i], cyl.normals[i + 1], cyl.normals[i + 2]];
    if (Math.abs(y) === 0.5 && x === 0 && z === 0) assert.equal(Math.sign(ny), Math.sign(y));
    else if (Math.hypot(x, z) > 0.49 && Math.abs(ny) < 0.1) {
      assert.ok(nx * x + nz * z > 0, 'side normal radial outward');
    }
  }
  assert.ok(signedVolume(spherePart('s', mat, 0, 0, 0, 0.5)) > 0.4);
  assert.ok(signedVolume(torusPart('t', mat, 0, 0, 0, 0.4, 0.1)) > 0);
  assert.ok(signedVolume(lathePart('l', mat, 0, 0,
    [[0.001, 0], [0.3, 0], [0.3, 0.5], [0.001, 0.5]])) > 0);
  // Concave L polygon: ear-clipped caps cover exactly the L area,
  // whichever winding the points arrive in.
  const ell: Array<[number, number]> = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]];
  for (const poly of [ell, [...ell].reverse()]) {
    const {polygon, triangles} = triangulatePolygon(poly);
    assert.ok(polygonSignedArea(polygon) > 0);
    const area = triangles.reduce((sum, [a, b, c]) => sum + Math.abs(
      (polygon[b][0] - polygon[a][0]) * (polygon[c][1] - polygon[a][1])
      - (polygon[b][1] - polygon[a][1]) * (polygon[c][0] - polygon[a][0])) / 2, 0);
    assert.equal(area, 3, 'L area, no fan spill into the notch');
    assert.ok(signedVolume(extrudePart('e', mat, poly, 0.5)) > 1.4);
  }
  // Duplicate consecutive / closing points must not stall ear-clipping.
  for (const dup of [
    [[0, 0], [1, 0], [1, 0], [1, 1], [0, 1]],
    [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]],
  ] as Array<Array<[number, number]>>) {
    const {polygon, triangles} = triangulatePolygon(dup);
    const area = triangles.reduce((sum, [a, b, c]) => sum + Math.abs(
      (polygon[b][0] - polygon[a][0]) * (polygon[c][1] - polygon[a][1])
      - (polygon[b][1] - polygon[a][1]) * (polygon[c][0] - polygon[a][0])) / 2, 0);
    assert.equal(area, 1, 'duplicate points: full square, no hole');
  }
  // Star outline (concave) extrudes with positive volume too.
  const star: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
    const rad = i % 2 === 0 ? 0.4 : 0.18;
    star.push([rad * Math.cos(a), rad * Math.sin(a)]);
  }
  assert.ok(signedVolume(extrudePart('star', mat, star, 0.12)) > 0);
});

test('absolute height: "2 m tall" is 2 m, not a 2x scale', () => {
  for (const [cmd, want] of [
    ['make a 2 m tall lamp', 2],       // default lamp 1.5 m: 2x would be 3 m
    ['make a 0.5 m tall lamp', 0.5],   // 0.5x would be 0.75 m
    ['make a 2 metres tall bookshelf', 2],
    ['make a 1.2 m tall mug', 1.2],    // far beyond any scale clamp
    ['make a 2 m tall chair', 2],
  ] as const) {
    const r = runCommand(null, cmd);
    assert.equal(r.changed, true, cmd);
    assert.ok(Math.abs(modelStats(r.model).size[1] - want) < 0.01,
      `${cmd} -> ${modelStats(r.model).size[1]} m, want ${want} m`);
  }
  // Edit path is absolute too.
  let r = runCommand(null, 'make a lamp');
  r = runCommand(r.model, 'make it 2 m tall');
  assert.ok(Math.abs(modelStats(r.model).size[1] - 2) < 0.01);
  assert.match(r.message, /Made it 2 m tall/);
  r = runCommand(r.model, 'make it 999 m tall');
  assert.ok(Math.abs(modelStats(r.model).size[1] - 50) < 0.01);
  assert.match(r.message, /capped; asked 999 m/);
  // Direct API + ground preserved.
  const resized = resizeToHeight(buildModel('table'), 3);
  assert.ok(Math.abs(modelStats(resized).size[1] - 3) < 0.01);
  assert.ok(Math.abs(modelStats(resized).min[1]) < 0.01, 'ground stays at y=0');
  // Scene height is the composed scene's absolute height.
  const scene = runCommand(null, 'scene with table and lamp, 2 m tall');
  assert.ok(Math.abs(modelStats(scene.model).size[1] - 2) < 0.01,
    `scene height ${modelStats(scene.model).size[1]}`);
});

test('panel painter/spin/src-allowlist: far-first, spin stops hidden, blob-only downloads', () => {
  const panel = readFileSync(
    new URL('../src/workspace/model3d-panel.ts', import.meta.url), 'utf8');
  // Painter: larger depth is farther, drawn first so near faces overpaint.
  assert.match(panel, /faces\.sort\(\(a, b\) => b\.depth - a\.depth\)/);
  assert.match(panel, /far faces draw first/);
  // Spin: stops (and honestly relabels) when hidden/off-DOM; toggle cancels rAF.
  assert.match(panel, /document\.hidden \|\| !canvas\.isConnected/);
  assert.match(panel, /spinning = false;[\s\S]*?spinBtn\.textContent = 'Spin';[\s\S]*?cancelAnimationFrame\(raf\)/);
  assert.match(panel, /aria-pressed/);
  // Src allowlist: no external/remote source, no innerHTML injection;
  // downloads are local blobs only.
  assert.doesNotMatch(panel, /https?:\/\//);
  assert.doesNotMatch(panel, /innerHTML|\.src\s*=/);
  assert.match(panel, /URL\.createObjectURL\(new Blob/);
  const doc = JSON.parse(toGLTF(buildModel('chair')));
  assert.match(doc.buffers[0].uri, /^data:application\/octet-stream;base64,/,
    'glTF buffer is embedded data:, never a remote src');
});
