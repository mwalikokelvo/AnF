import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODEL_KINDS, boxIntersect, boxSubtract, buildModel, composeScene,
  modelStats, parseGLTF, parseOBJ, printCheck, runCommand, toGLTF, toMTL,
  toOBJ, turntableAngles,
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

test('print check: closed parts, size in mm, honest limits', () => {
  for (const kind of MODEL_KINDS) {
    const check = printCheck(buildModel(kind));
    assert.equal(check.verdict, 'ready', `${kind}: ${check.openParts.join(',')}`);
    assert.equal(check.degenerateFaces, 0, kind);
    assert.ok(check.sizeMm.every((s) => s > 0), kind);
    assert.match(check.notes.join(' '), /not a slicer/);
  }
});

test('unknown commands are refused with the real vocabulary', () => {
  const r = runCommand(null, 'make a dragon');
  assert.equal(r.changed, false);
  assert.match(r.message, /chair/);
  const empty = runCommand(null, '');
  assert.equal(empty.changed, false);
});
