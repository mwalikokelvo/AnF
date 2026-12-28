// Procedural 3D model engine: parametric primitives (box, cylinder, cone,
// sphere, torus, lathe, extruded polygon), exact box CSG-lite (union by
// merge, box-minus-box decomposition, box intersection), named parts with
// materials, a plain-language command parser, glTF + OBJ export, scene
// composition, turntable animation data, and a print-readiness check.
//
// Honest label: this is procedural, code-generated geometry. It is NOT AI
// mesh generation and calls no cloud service; every vertex is computed
// locally from the parameters in the command. Original code, no deps.

export type Vec3 = [number, number, number];
export interface Material {
  name: string;
  color: Vec3; // linear-ish RGB, 0..1
  roughness: number;
  metallic: number;
}
export interface Part {
  name: string;
  material: Material;
  positions: number[]; // xyz triples, metres, Y up, ground at y=0
  normals: number[];
  indices: number[]; // triangles
}
export interface Model3D {
  name: string;
  kind: string;
  parts: Part[];
  history: string[];
}
export interface ModelStats {
  parts: number;
  vertices: number;
  faces: number;
  min: Vec3;
  max: Vec3;
  size: Vec3;
  volume: number; // signed-tetra sum, m^3 (parts may overlap)
}

export const MIN_SCALE = 0.1;
export const MAX_SCALE = 5;
export const MAX_DIMENSION_M = 50;
export const MAX_COORDINATE = 1e6;
export function clampScale(v: number | undefined, fallback = 1): number {
  if (v === undefined || !Number.isFinite(v)) return fallback;
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, v));
}
const finite = (v: number, fallback = 0): number =>
  Number.isFinite(v) ? Math.min(MAX_COORDINATE, Math.max(-MAX_COORDINATE, v)) : fallback;

export const HONEST_LABEL =
  'Procedural generation: geometry is computed locally from your command ' +
  'parameters. This is not AI mesh generation and nothing leaves the device.';

export const COLORS: Record<string, Vec3> = {
  red: [0.72, 0.12, 0.1], blue: [0.12, 0.3, 0.75], green: [0.14, 0.5, 0.24],
  gold: [0.83, 0.62, 0.2], silver: [0.75, 0.77, 0.8], black: [0.08, 0.08, 0.09],
  white: [0.94, 0.93, 0.9], brown: [0.42, 0.27, 0.15], orange: [0.9, 0.45, 0.12],
  purple: [0.45, 0.25, 0.65], pink: [0.9, 0.55, 0.65], teal: [0.1, 0.55, 0.55],
  yellow: [0.92, 0.78, 0.2], grey: [0.5, 0.5, 0.52], gray: [0.5, 0.5, 0.52],
  cream: [0.93, 0.88, 0.76], navy: [0.08, 0.14, 0.35],
};
const MATERIAL_PRESETS: Record<string, {roughness: number; metallic: number; color?: Vec3}> = {
  wood: {roughness: 0.8, metallic: 0, color: COLORS.brown},
  oak: {roughness: 0.75, metallic: 0, color: [0.62, 0.45, 0.28]},
  metal: {roughness: 0.35, metallic: 0.9, color: COLORS.silver},
  steel: {roughness: 0.3, metallic: 0.95, color: COLORS.silver},
  brass: {roughness: 0.35, metallic: 0.9, color: COLORS.gold},
  glass: {roughness: 0.1, metallic: 0, color: [0.75, 0.88, 0.9]},
  plastic: {roughness: 0.5, metallic: 0},
  ceramic: {roughness: 0.25, metallic: 0, color: COLORS.white},
  fabric: {roughness: 0.95, metallic: 0},
  leather: {roughness: 0.7, metallic: 0, color: [0.35, 0.2, 0.12]},
  marble: {roughness: 0.2, metallic: 0, color: [0.9, 0.9, 0.88]},
};
export function material(name: string, colorWord?: string): Material {
  const preset = MATERIAL_PRESETS[name];
  const color = (colorWord && COLORS[colorWord]) || preset?.color || COLORS.grey;
  return {
    name: colorWord ? `${colorWord} ${name}` : name,
    color: [...color] as Vec3,
    roughness: preset?.roughness ?? 0.6,
    metallic: preset?.metallic ?? 0,
  };
}

// ---- geometry builders -------------------------------------------------
class Geo {
  positions: number[] = [];
  normals: number[] = [];
  indices: number[] = [];
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3) {
    // a-b-c-d counter-clockwise seen from outside
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const base = this.positions.length / 3;
    for (const p of [a, b, c, d]) {
      this.positions.push(p[0], p[1], p[2]);
      this.normals.push(nx, ny, nz);
    }
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  tri(a: Vec3, b: Vec3, c: Vec3) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const base = this.positions.length / 3;
    for (const p of [a, b, c]) {
      this.positions.push(p[0], p[1], p[2]);
      this.normals.push(nx, ny, nz);
    }
    this.indices.push(base, base + 1, base + 2);
  }
  part(name: string, mat: Material): Part {
    return {name, material: mat, positions: this.positions,
      normals: this.normals, indices: this.indices};
  }
}

export function boxPart(name: string, mat: Material,
  cx: number, cy: number, cz: number, w: number, h: number, d: number): Part {
  const g = new Geo();
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  const z0 = cz - d / 2, z1 = cz + d / 2;
  g.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); // front
  g.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]); // back
  g.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); // right
  g.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]); // left
  g.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); // top
  g.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]); // bottom
  return g.part(name, mat);
}

export function cylinderPart(name: string, mat: Material,
  cx: number, cy: number, cz: number, rTop: number, rBottom: number,
  h: number, segments = 24, capped = true): Part {
  const g = new Geo();
  const y0 = cy - h / 2, y1 = cy + h / 2;
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2, a1 = ((i + 1) / segments) * Math.PI * 2;
    const p = (r: number, a: number, y: number): Vec3 =>
      [cx + r * Math.cos(a), y, cz + r * Math.sin(a)];
    // Winding counter-clockwise seen from outside (normals point out).
    g.quad(p(rBottom, a0, y0), p(rTop, a0, y1), p(rTop, a1, y1), p(rBottom, a1, y0));
    if (capped) {
      if (rTop > 0.0001) g.tri([cx, y1, cz], p(rTop, a1, y1), p(rTop, a0, y1));
      if (rBottom > 0.0001) g.tri([cx, y0, cz], p(rBottom, a0, y0), p(rBottom, a1, y0));
    }
  }
  return g.part(name, mat);
}

export function spherePart(name: string, mat: Material,
  cx: number, cy: number, cz: number, r: number, seg = 20, rings = 14): Part {
  const g = new Geo();
  const pt = (i: number, j: number): Vec3 => {
    const theta = (j / rings) * Math.PI, phi = (i / seg) * Math.PI * 2;
    return [cx + r * Math.sin(theta) * Math.cos(phi), cy + r * Math.cos(theta),
      cz + r * Math.sin(theta) * Math.sin(phi)];
  };
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    if (j === 0) g.tri(pt(i, 0), pt(i + 1, 1), pt(i, 1));
    else if (j === rings - 1) g.tri(pt(i, j), pt(i + 1, j), pt(i, j + 1));
    else g.quad(pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1));
  }
  return g.part(name, mat);
}

export function torusPart(name: string, mat: Material,
  cx: number, cy: number, cz: number, ringR: number, tubeR: number,
  seg = 24, tubeSeg = 12, arc = Math.PI * 2): Part {
  const g = new Geo();
  const pt = (i: number, j: number): Vec3 => {
    const a = (i / seg) * arc, b = (j / tubeSeg) * Math.PI * 2;
    const rr = ringR + tubeR * Math.cos(b);
    return [cx + rr * Math.cos(a), cy + tubeR * Math.sin(b), cz + rr * Math.sin(a)];
  };
  for (let i = 0; i < seg; i++) for (let j = 0; j < tubeSeg; j++) {
    g.quad(pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j));
  }
  return g.part(name, mat);
}

/** Lathe: revolve a [radius, y] profile around the Y axis. */
export function lathePart(name: string, mat: Material,
  cx: number, cz: number, profile: Array<[number, number]>, seg = 28): Part {
  const g = new Geo();
  const pt = (i: number, k: number): Vec3 => {
    const a = (i / seg) * Math.PI * 2, [r, y] = profile[k];
    return [cx + r * Math.cos(a), y, cz + r * Math.sin(a)];
  };
  for (let k = 0; k < profile.length - 1; k++) for (let i = 0; i < seg; i++) {
    g.quad(pt(i, k), pt(i, k + 1), pt(i + 1, k + 1), pt(i + 1, k));
  }
  return g.part(name, mat);
}

/** Signed area: positive = counter-clockwise. */
export function polygonSignedArea(polygon: Array<[number, number]>): number {
  let area = 0;
  for (let i = 0; i < polygon.length; i++) {
    const [ax, ay] = polygon[i], [bx, by] = polygon[(i + 1) % polygon.length];
    area += ax * by - bx * ay;
  }
  return area / 2;
}

/**
 * Ear-clipping triangulation of a simple polygon (concave included —
 * a fan from vertex 0 spills outside a star/concave outline). Returns
 * index triples into the CCW-normalised polygon.
 */
export function triangulatePolygon(
  input: Array<[number, number]>,
): {polygon: Array<[number, number]>; triangles: Array<[number, number, number]>} {
  // Drop consecutive duplicates (incl. a closing repeat): a zero-length
  // edge stalls ear-clipping and leaves a silent hole in the cap.
  const deduped = input.filter((p, i) =>
    i === 0 || p[0] !== input[i - 1][0] || p[1] !== input[i - 1][1]);
  if (deduped.length > 1) {
    const [f, l] = [deduped[0], deduped[deduped.length - 1]];
    if (f[0] === l[0] && f[1] === l[1]) deduped.pop();
  }
  const polygon = polygonSignedArea(deduped) < 0 ? [...deduped].reverse() : [...deduped];
  const n = polygon.length;
  const triangles: Array<[number, number, number]> = [];
  if (n < 3) return {polygon, triangles};
  const cross = (a: [number, number], b: [number, number], c: [number, number]) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inTri = (p: [number, number], a: [number, number], b: [number, number], c: [number, number]) =>
    cross(a, b, p) >= -1e-12 && cross(b, c, p) >= -1e-12 && cross(c, a, p) >= -1e-12;
  const idx = polygon.map((_, i) => i);
  let guard = n * n * 4;
  while (idx.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length];
      const ib = idx[i];
      const ic = idx[(i + 1) % idx.length];
      const a = polygon[ia], b = polygon[ib], c = polygon[ic];
      if (cross(a, b, c) <= 1e-12) continue; // reflex or collinear: not an ear tip
      const blocked = idx.some((j) => j !== ia && j !== ib && j !== ic &&
        inTri(polygon[j], a, b, c));
      if (blocked) continue;
      triangles.push([ia, ib, ic]);
      idx.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break; // degenerate/self-intersecting: stop, never loop
  }
  if (idx.length === 3) triangles.push([idx[0], idx[1], idx[2]]);
  return {polygon, triangles};
}

/** Extrude a 2D polygon (x,y) along Z by depth, centred. Concave
 *  polygons get ear-clipped caps; winding is normalised CCW so caps
 *  and walls face outward whichever way the points were given. */
export function extrudePart(name: string, mat: Material,
  input: Array<[number, number]>, depth: number, cy = 0): Part {
  const g = new Geo();
  const z0 = -depth / 2, z1 = depth / 2;
  const {polygon, triangles} = triangulatePolygon(input);
  const n = polygon.length;
  for (const [ia, ib, ic] of triangles) {
    const [ax, ay] = polygon[ia], [bx, by] = polygon[ib], [cx2, cy2] = polygon[ic];
    g.tri([ax, ay + cy, z1], [bx, by + cy, z1], [cx2, cy2 + cy, z1]);
    g.tri([ax, ay + cy, z0], [cx2, cy2 + cy, z0], [bx, by + cy, z0]);
  }
  for (let i = 0; i < n; i++) {
    const [ax, ay] = polygon[i], [bx, by] = polygon[(i + 1) % n];
    g.quad([ax, ay + cy, z0], [bx, by + cy, z0], [bx, by + cy, z1], [ax, ay + cy, z1]);
  }
  return g.part(name, mat);
}

// ---- CSG-lite: exact box booleans --------------------------------------
export interface BoxSpec {cx: number; cy: number; cz: number; w: number; h: number; d: number}
const boxMin = (b: BoxSpec): Vec3 => [b.cx - b.w / 2, b.cy - b.h / 2, b.cz - b.d / 2];
const boxMax = (b: BoxSpec): Vec3 => [b.cx + b.w / 2, b.cy + b.h / 2, b.cz + b.d / 2];
function specFrom(min: Vec3, max: Vec3): BoxSpec | null {
  const w = max[0] - min[0], h = max[1] - min[1], d = max[2] - min[2];
  if (w <= 1e-9 || h <= 1e-9 || d <= 1e-9) return null;
  return {cx: (min[0] + max[0]) / 2, cy: (min[1] + max[1]) / 2,
    cz: (min[2] + max[2]) / 2, w, h, d};
}
/** Exact A \ B for axis-aligned boxes, decomposed into up to 6 boxes. */
export function boxSubtract(a: BoxSpec, b: BoxSpec): BoxSpec[] {
  const amin = boxMin(a), amax = boxMax(a), bmin = boxMin(b), bmax = boxMax(b);
  const imin: Vec3 = [Math.max(amin[0], bmin[0]), Math.max(amin[1], bmin[1]), Math.max(amin[2], bmin[2])];
  const imax: Vec3 = [Math.min(amax[0], bmax[0]), Math.min(amax[1], bmax[1]), Math.min(amax[2], bmax[2])];
  if (imin[0] >= imax[0] || imin[1] >= imax[1] || imin[2] >= imax[2]) return [a];
  const out: Array<BoxSpec | null> = [
    specFrom(amin, [imin[0], amax[1], amax[2]]),
    specFrom([imax[0], amin[1], amin[2]], amax),
    specFrom([imin[0], amin[1], amin[2]], [imax[0], imin[1], amax[2]]),
    specFrom([imin[0], imax[1], amin[2]], [imax[0], amax[1], amax[2]]),
    specFrom([imin[0], imin[1], amin[2]], [imax[0], imax[1], imin[2]]),
    specFrom([imin[0], imin[1], imax[2]], [imax[0], imax[1], amax[2]]),
  ];
  return out.filter((s): s is BoxSpec => s !== null);
}
export function boxIntersect(a: BoxSpec, b: BoxSpec): BoxSpec | null {
  const amin = boxMin(a), amax = boxMax(a), bmin = boxMin(b), bmax = boxMax(b);
  return specFrom(
    [Math.max(amin[0], bmin[0]), Math.max(amin[1], bmin[1]), Math.max(amin[2], bmin[2])],
    [Math.min(amax[0], bmax[0]), Math.min(amax[1], bmax[1]), Math.min(amax[2], bmax[2])]);
}
function specPart(name: string, mat: Material, s: BoxSpec): Part {
  return boxPart(name, mat, s.cx, s.cy, s.cz, s.w, s.h, s.d);
}

// ---- parametric object builders ----------------------------------------
export interface BuildOptions {
  color?: string;
  materialName?: string;
  heightScale?: number; // multiplies overall height
  heightM?: number; // absolute overall height in metres ("2 m tall")
  widthScale?: number;
  shelves?: number;
  legs?: number;
}
type Builder = (o: Required<Pick<BuildOptions, 'heightScale' | 'widthScale'>> & BuildOptions) => Part[];

function legs4(mat: Material, w: number, d: number, h: number, t = 0.045): Part[] {
  const parts: Part[] = [];
  let i = 1;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    parts.push(boxPart(`leg-${i++}`, mat, sx * (w / 2 - t), h / 2, sz * (d / 2 - t), t, h, t));
  }
  return parts;
}

const BUILDERS: Record<string, Builder> = {
  chair: (o) => {
    const frame = material(o.materialName || 'wood', o.color);
    const seatH = 0.45 * o.heightScale, w = 0.46 * o.widthScale, d = 0.44;
    const parts = legs4(frame, w, d, seatH);
    parts.push(boxPart('seat', material('fabric', o.color), 0, seatH + 0.03, 0, w, 0.06, d));
    parts.push(boxPart('backrest', frame, 0, seatH + 0.3 * o.heightScale, -d / 2 + 0.025,
      w, 0.55 * o.heightScale, 0.05));
    return parts;
  },
  table: (o) => {
    const mat = material(o.materialName || 'wood', o.color);
    const h = 0.75 * o.heightScale, w = 1.2 * o.widthScale, d = 0.7;
    const parts = legs4(mat, w, d, h - 0.04, 0.06);
    parts.push(boxPart('tabletop', mat, 0, h - 0.02, 0, w, 0.04, d));
    return parts;
  },
  lamp: (o) => {
    const metal = material(o.materialName || 'metal', o.color);
    const h = 1.5 * o.heightScale;
    return [
      cylinderPart('base', metal, 0, 0.02, 0, 0.16, 0.18, 0.04),
      cylinderPart('stem', metal, 0, h / 2, 0, 0.02, 0.02, h - 0.3),
      lathePart('shade', material('fabric', o.color || 'cream'), 0, 0,
        [[0.24, h - 0.3], [0.16, h], [0.15, h], [0.23, h - 0.3], [0.24, h - 0.3]], 28),
      spherePart('bulb', material('glass', 'yellow'), 0, h - 0.18, 0, 0.05),
    ];
  },
  bookshelf: (o) => {
    const mat = material(o.materialName || 'wood', o.color);
    const h = 1.8 * o.heightScale, w = 0.9 * o.widthScale, d = 0.3, t = 0.03;
    const shelves = Math.max(1, Math.min(8, o.shelves ?? 4));
    // Hollow carcass via exact box subtraction: outer minus inner cavity.
    const outer: BoxSpec = {cx: 0, cy: h / 2, cz: 0, w, h, d};
    const cavity: BoxSpec = {cx: 0, cy: h / 2, cz: t, w: w - 2 * t, h: h - 2 * t, d: d};
    const parts = boxSubtract(outer, cavity)
      .map((s, i) => specPart(`carcass-${i + 1}`, mat, s));
    for (let i = 1; i < shelves; i++) {
      parts.push(boxPart(`shelf-${i}`, mat, 0, (h / shelves) * i, 0.01, w - 2 * t, t, d - t));
    }
    const bookColors = ['red', 'blue', 'green', 'gold', 'purple', 'teal'];
    for (let s = 0; s < shelves; s++) {
      const baseY = s === 0 ? t : (h / shelves) * s + t / 2;
      let x = -w / 2 + t + 0.02;
      for (let b = 0; b < 5; b++) {
        const bw = 0.035 + ((s * 5 + b) % 3) * 0.012;
        const bh = Math.min(0.26, h / shelves - 0.06);
        parts.push(boxPart(`book-${s + 1}-${b + 1}`,
          material('fabric', bookColors[(s * 5 + b) % bookColors.length]),
          x + bw / 2, baseY + bh / 2, 0.02, bw, bh, 0.2));
        x += bw + 0.008;
      }
    }
    return parts;
  },
  mug: (o) => {
    const mat = material(o.materialName || 'ceramic', o.color);
    const h = 0.11 * o.heightScale, r = 0.045 * o.widthScale;
    const handle = torusPart('handle', mat, r + 0.012, h / 2, 0, 0.028, 0.008, 20, 10);
    // Rotate handle ring into the vertical XY plane.
    for (let i = 0; i < handle.positions.length; i += 3) {
      const x = handle.positions[i], y = handle.positions[i + 1], z = handle.positions[i + 2];
      handle.positions[i] = r + 0.012 + (x - (r + 0.012));
      handle.positions[i + 1] = h / 2 + z;
      handle.positions[i + 2] = -(y - h / 2);
      // Proper rotation about X, (dy,dz) -> (dz,-dy): determinant +1,
      // so winding and outward normals survive (a reflection flips both).
      const ny = handle.normals[i + 1], nz = handle.normals[i + 2];
      handle.normals[i + 1] = nz;
      handle.normals[i + 2] = -ny;
    }
    return [
      lathePart('cup', mat, 0, 0,
        [[0.001, 0], [r * 0.8, 0], [r, 0.01], [r, h], [r * 0.92, h], [r * 0.92, 0.015], [0.001, 0.015], [0.001, 0]]),
      handle,
      cylinderPart('coffee', material('plastic', 'brown'), 0, h - 0.012, 0, r * 0.9, r * 0.9, 0.004),
    ];
  },
  vase: (o) => {
    const h = 0.35 * o.heightScale, r = 0.11 * o.widthScale;
    return [lathePart('vase', material(o.materialName || 'ceramic', o.color), 0, 0,
      [[0.001, 0], [r * 0.7, 0], [r, h * 0.25], [r * 0.85, h * 0.55],
       [r * 0.45, h * 0.8], [r * 0.55, h], [r * 0.45, h], [r * 0.38, h * 0.82], [r * 0.38, h * 0.08], [0.001, h * 0.08], [0.001, 0]])];
  },
  house: (o) => {
    const wall = material('plastic', o.color || 'cream');
    const roof = material('ceramic', 'red');
    const w = 1.6 * o.widthScale, h = 1.0 * o.heightScale, d = 1.3;
    const roofGeo = extrudePart('roof', roof,
      [[-w / 2 - 0.1, 0], [w / 2 + 0.1, 0], [0, 0.55 * o.heightScale]], d + 0.2, h);
    return [
      boxPart('walls', wall, 0, h / 2, 0, w, h, d),
      roofGeo,
      boxPart('door', material('wood'), 0, 0.3, d / 2 + 0.01, 0.3, 0.6, 0.03),
      boxPart('window-left', material('glass', 'blue'), -w / 4, 0.6, d / 2 + 0.01, 0.32, 0.32, 0.03),
      boxPart('window-right', material('glass', 'blue'), w / 4, 0.6, d / 2 + 0.01, 0.32, 0.32, 0.03),
      boxPart('chimney', material('ceramic', 'grey'), w / 4, h + 0.45, 0, 0.18, 0.5, 0.18),
    ];
  },
  tree: (o) => {
    const h = 1.6 * o.heightScale;
    return [
      cylinderPart('trunk', material('wood'), 0, h * 0.2, 0, 0.06, 0.09, h * 0.4),
      cylinderPart('foliage-low', material('fabric', o.color || 'green'), 0, h * 0.55, 0,
        0.02, 0.5 * o.widthScale, h * 0.5, 20),
      cylinderPart('foliage-high', material('fabric', o.color || 'green'), 0, h * 0.82, 0,
        0.01, 0.34 * o.widthScale, h * 0.42, 20),
    ];
  },
  rocket: (o) => {
    const body = material(o.materialName || 'metal', o.color || 'white');
    const h = 1.2 * o.heightScale, r = 0.16 * o.widthScale;
    const parts: Part[] = [
      cylinderPart('body', body, 0, h * 0.45, 0, r, r, h * 0.7, 28),
      cylinderPart('nose', material('plastic', 'red'), 0, h * 0.92, 0, 0.005, r, h * 0.24, 28),
      cylinderPart('window', material('glass', 'blue'), 0, h * 0.62, r * 0.92, 0.055, 0.055, 0.03, 20),
      cylinderPart('nozzle', material('metal', 'grey'), 0, h * 0.06, 0, r * 0.55, r * 0.8, h * 0.12, 24),
    ];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      parts.push(boxPart(`fin-${i + 1}`, material('plastic', 'red'),
        Math.cos(a) * (r + 0.05), h * 0.16, Math.sin(a) * (r + 0.05), 0.16, h * 0.26, 0.025));
    }
    return parts;
  },
  star: (o) => {
    const pts: Array<[number, number]> = [];
    const R = 0.4 * o.widthScale, r = R * 0.45;
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
      const rad = i % 2 === 0 ? R : r;
      pts.push([rad * Math.cos(a), rad * Math.sin(a)]);
    }
    return [extrudePart('star', material(o.materialName || 'plastic', o.color || 'gold'),
      pts, 0.12, R)];
  },
  stool: (o) => {
    const mat = material(o.materialName || 'wood', o.color);
    const h = 0.45 * o.heightScale;
    return [
      cylinderPart('seat', mat, 0, h, 0, 0.19 * o.widthScale, 0.19 * o.widthScale, 0.05, 28),
      ...legs4(mat, 0.32, 0.32, h - 0.02, 0.04),
    ];
  },
  sofa: (o) => {
    const mat = material(o.materialName || 'fabric', o.color || 'teal');
    const w = 1.8 * o.widthScale, seatH = 0.42 * o.heightScale;
    return [
      boxPart('base', mat, 0, seatH / 2 + 0.08, 0, w, seatH, 0.85),
      boxPart('back', mat, 0, seatH + 0.35, -0.36, w, 0.7, 0.18),
      boxPart('arm-left', mat, -w / 2 + 0.11, seatH + 0.12, 0, 0.22, 0.45, 0.85),
      boxPart('arm-right', mat, w / 2 - 0.11, seatH + 0.12, 0, 0.22, 0.45, 0.85),
      boxPart('cushion-left', mat, -w / 4, seatH + 0.14, 0.06, w / 2 - 0.3, 0.14, 0.62),
      boxPart('cushion-right', mat, w / 4, seatH + 0.14, 0.06, w / 2 - 0.3, 0.14, 0.62),
    ];
  },
};
export const MODEL_KINDS = Object.keys(BUILDERS);

export function buildModel(kind: string, options: BuildOptions = {}): Model3D {
  const builder = BUILDERS[kind];
  if (!builder) throw new Error(`Unknown model kind: ${kind}. Try: ${MODEL_KINDS.join(', ')}`);
  const parts = builder({
    ...options,
    heightScale: clampScale(options.heightScale),
    widthScale: clampScale(options.widthScale),
    shelves: options.shelves === undefined || !Number.isFinite(options.shelves)
      ? undefined : Math.max(1, Math.min(8, Math.floor(options.shelves))),
  });
  const model: Model3D = {name: kind, kind, parts, history: [`make a ${kind}`]};
  return options.heightM === undefined ? model : resizeToHeight(model, options.heightM);
}

// ---- transforms / edits --------------------------------------------------
export function cloneModel(m: Model3D): Model3D {
  return JSON.parse(JSON.stringify(m)) as Model3D;
}
export function scaleModel(m: Model3D, sx: number, sy: number, sz: number): Model3D {
  sx = clampScale(sx); sy = clampScale(sy); sz = clampScale(sz);
  const before = modelStats(m).size;
  const shrink = Math.min(1,
    ...[sx, sy, sz].map((f, i) => before[i] > 0
      ? MAX_DIMENSION_M / (before[i] * f) : 1));
  if (shrink < 1) { sx *= shrink; sy *= shrink; sz *= shrink; }
  const out = cloneModel(m);
  for (const p of out.parts) {
    for (let i = 0; i < p.positions.length; i += 3) {
      p.positions[i] *= sx; p.positions[i + 1] *= sy; p.positions[i + 2] *= sz;
    }
    recomputeNormals(p);
  }
  return out;
}
/** Resize so the model's overall height is exactly `metres` (absolute,
 *  not a scale factor): "a 2 m tall lamp" is 2 m, whatever the default
 *  lamp height was. Capped at MAX_DIMENSION_M; ground (min y) preserved. */
export function resizeToHeight(model: Model3D, metres: number): Model3D {
  const target = Number.isFinite(metres)
    ? Math.min(MAX_DIMENSION_M, Math.max(0.001, metres)) : 0;
  const stats = modelStats(model);
  if (!target || !(stats.size[1] > 0)) return cloneModel(model);
  const factor = target / stats.size[1];
  const out = cloneModel(model);
  for (const p of out.parts) {
    for (let i = 1; i < p.positions.length; i += 3) {
      p.positions[i] = stats.min[1] + (p.positions[i] - stats.min[1]) * factor;
    }
    recomputeNormals(p);
  }
  return out;
}
export function translatePart(p: Part, dx: number, dy: number, dz: number): Part {
  const out: Part = JSON.parse(JSON.stringify(p)) as Part;
  for (let i = 0; i < out.positions.length; i += 3) {
    out.positions[i] += dx; out.positions[i + 1] += dy; out.positions[i + 2] += dz;
  }
  return out;
}
export function recomputeNormals(p: Part): void {
  p.normals = new Array(p.positions.length).fill(0);
  for (let f = 0; f < p.indices.length; f += 3) {
    const [a, b, c] = [p.indices[f], p.indices[f + 1], p.indices[f + 2]];
    const A = p.positions.slice(a * 3, a * 3 + 3);
    const B = p.positions.slice(b * 3, b * 3 + 3);
    const C = p.positions.slice(c * 3, c * 3 + 3);
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
    const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const idx of [a, b, c]) {
      p.normals[idx * 3] += nx; p.normals[idx * 3 + 1] += ny; p.normals[idx * 3 + 2] += nz;
    }
  }
  for (let i = 0; i < p.normals.length; i += 3) {
    const len = Math.hypot(p.normals[i], p.normals[i + 1], p.normals[i + 2]) || 1;
    p.normals[i] /= len; p.normals[i + 1] /= len; p.normals[i + 2] /= len;
  }
}

// ---- stats / print check -------------------------------------------------
export function modelStats(m: Model3D): ModelStats {
  let vertices = 0, faces = 0, volume = 0;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const p of m.parts) {
    vertices += p.positions.length / 3;
    faces += p.indices.length / 3;
    for (let i = 0; i < p.positions.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        if (!Number.isFinite(p.positions[i + k])) continue;
        min[k] = Math.min(min[k], finite(p.positions[i + k]));
        max[k] = Math.max(max[k], finite(p.positions[i + k]));
      }
    }
    for (let f = 0; f < p.indices.length; f += 3) {
      const a = p.indices[f] * 3, b = p.indices[f + 1] * 3, c = p.indices[f + 2] * 3;
      const A = p.positions.slice(a, a + 3), B = p.positions.slice(b, b + 3);
      const C = p.positions.slice(c, c + 3);
      volume += (A[0] * (B[1] * C[2] - B[2] * C[1])
        - A[1] * (B[0] * C[2] - B[2] * C[0])
        + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
    }
  }
  if (!vertices) {
    return {parts: m.parts.length, vertices: 0, faces: 0,
      min: [0, 0, 0], max: [0, 0, 0], size: [0, 0, 0], volume: 0};
  }
  const fmin = min.map((v) => finite(v)) as Vec3;
  const fmax = max.map((v) => finite(v)) as Vec3;
  return {parts: m.parts.length, vertices, faces, min: fmin, max: fmax,
    size: [0, 1, 2].map((k) => Math.max(0, finite(fmax[k] - fmin[k]))) as Vec3,
    volume: finite(Math.abs(volume))};
}

export interface PrintCheck {
  verdict: 'ready' | 'check';
  warnings: string[];
  notes: string[];
  manifoldParts: number;
  openParts: string[];
  degenerateFaces: number;
  overhangFaces: number;
  sizeMm: Vec3;
}
/** Print-readiness: per-part edge manifoldness, degenerate faces,
 *  downward overhang share, and size in mm. A check, not a slicer. */
export function printCheck(m: Model3D): PrintCheck {
  const notes: string[] = [];
  const openParts: string[] = [];
  let manifoldParts = 0, degenerateFaces = 0, overhangFaces = 0, totalFaces = 0;
  for (const p of m.parts) {
    const edges = new Map<string, number>();
    const key = (i: number) => {
      const x = p.positions[i * 3], y = p.positions[i * 3 + 1], z = p.positions[i * 3 + 2];
      return `${Math.round(x * 10000)},${Math.round(y * 10000)},${Math.round(z * 10000)}`;
    };
    for (let f = 0; f < p.indices.length; f += 3) {
      totalFaces++;
      const idx = [p.indices[f], p.indices[f + 1], p.indices[f + 2]];
      const pts = idx.map((i) => p.positions.slice(i * 3, i * 3 + 3));
      const ux = pts[1][0] - pts[0][0], uy = pts[1][1] - pts[0][1], uz = pts[1][2] - pts[0][2];
      const vx = pts[2][0] - pts[0][0], vy = pts[2][1] - pts[0][1], vz = pts[2][2] - pts[0][2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      const area2 = Math.hypot(cx, cy, cz);
      if (area2 < 1e-10) degenerateFaces++;
      else if (cy / area2 < -0.7 && pts[0][1] > 0.01) overhangFaces++;
      for (let e = 0; e < 3; e++) {
        const k = [key(idx[e]), key(idx[(e + 1) % 3])].sort().join('|');
        edges.set(k, (edges.get(k) || 0) + 1);
      }
    }
    const open = [...edges.values()].some((count) => count !== 2);
    if (open) openParts.push(p.name); else manifoldParts++;
  }
  const stats = modelStats(m);
  const sizeMm = stats.size.map((s) => Math.round(finite(s) * 1000)) as Vec3;
  const warnings: string[] = [];
  if (!m.parts.length || stats.faces === 0) {
    warnings.push('EMPTY MODEL: nothing to print — add or make an object first.');
  }
  if (m.parts.some((part) => part.name === 'ground')) {
    warnings.push('GROUND SLAB INCLUDED: the scene ground would print as a slab — remove the ground part before printing.');
  }
  // Overlaps + floating, from part bounding boxes.
  const boxes = m.parts.map((part) => {
    const lo: Vec3 = [Infinity, Infinity, Infinity];
    const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < part.positions.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = part.positions[i + k];
        if (!Number.isFinite(v)) continue;
        lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v);
      }
    }
    return {name: part.name, lo, hi};
  }).filter((b) => Number.isFinite(b.lo[0]));
  const overlaps: string[] = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    const depth = [0, 1, 2].map((k) =>
      Math.min(a.hi[k], b.hi[k]) - Math.max(a.lo[k], b.lo[k]));
    if (depth.every((d) => d > 0.002)) overlaps.push(`${a.name} ∩ ${b.name}`);
  }
  if (overlaps.length) {
    warnings.push(`OVERLAPPING PARTS (${overlaps.length} pair${overlaps.length > 1 ? 's' : ''}: ` +
      `${overlaps.slice(0, 6).join(', ')}${overlaps.length > 6 ? ', …' : ''}) — ` +
      'union them in the slicer; not print-ready as separate shells.');
  }
  const floating = boxes.filter((b) => b.name !== 'ground' && b.lo[1] > 0.005 &&
    !boxes.some((o) => o !== b && Math.abs(o.hi[1] - b.lo[1]) < 0.01 &&
      Math.min(o.hi[0], b.hi[0]) > Math.max(o.lo[0], b.lo[0]) &&
      Math.min(o.hi[2], b.hi[2]) > Math.max(o.lo[2], b.lo[2])));
  if (floating.length) {
    warnings.push(`FLOATING PARTS (${floating.map((b) => b.name).slice(0, 6).join(', ')}) — ` +
      'nothing supports them from below; they may fail or need supports.');
  }
  if (openParts.length) {
    notes.push(`Open (non-manifold) parts: ${openParts.join(', ')} — a slicer may need repair.`);
  } else notes.push(`All ${manifoldParts} parts are closed (every edge shared by 2 faces).`);
  if (degenerateFaces) notes.push(`${degenerateFaces} degenerate (zero-area) faces.`);
  const overhangPct = totalFaces ? Math.round((overhangFaces / totalFaces) * 100) : 0;
  notes.push(overhangFaces
    ? `${overhangFaces} downward overhang faces (${overhangPct}%) — supports may be needed.`
    : 'No steep downward overhangs found.');
  notes.push(`Size at 1 unit = 1 m: ${sizeMm.join(' × ')} mm — scale in your slicer to fit the bed.`);
  notes.push('This check is not a slicer; bounding-box overlap/floating checks are approximate.');
  return {
    verdict: warnings.length === 0 && openParts.length === 0 &&
      degenerateFaces === 0 ? 'ready' : 'check',
    warnings, notes: [...warnings, ...notes],
    manifoldParts, openParts, degenerateFaces, overhangFaces, sizeMm,
  };
}

// ---- scene composition ---------------------------------------------------
/** Compose several models side by side on a ground plane. */
export function composeScene(models: Model3D[], gap = 0.35): Model3D {
  const widths = models.map((m) => modelStats(m).size[0]);
  const depths = models.map((m) => modelStats(m).size[2]);
  const total = widths.reduce((s, w) => s + w, 0) + gap * Math.max(0, models.length - 1);
  const parts: Part[] = [
    boxPart('ground', material('fabric', 'cream'), 0, -0.025, 0,
      finite(total, 0) + 0.5, 0.05, Math.max(...depths.map((d) => finite(d)), 0.6) + 0.5),
  ];
  let x = 0;
  x = -total / 2;
  models.forEach((m, i) => {
    const stats = modelStats(m);
    const dx = x + widths[i] / 2 - (stats.min[0] + stats.max[0]) / 2;
    for (const p of m.parts) {
      const moved = translatePart(p, dx, -stats.min[1], 0);
      moved.name = `${m.kind}:${p.name}`;
      parts.push(moved);
    }
    x += widths[i] + gap;
  });
  return {name: 'scene', kind: 'scene', parts,
    history: [`scene: ${models.map((m) => m.kind).join(' + ')}`]};
}

// ---- command parser --------------------------------------------------------
export interface CommandResult {
  model: Model3D;
  message: string;
  changed: boolean;
}
const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
};
function findWord(text: string, words: string[]): string | undefined {
  return words.find((w) => new RegExp(`\\b${w}\\b`).test(text));
}
function parseOptions(text: string): BuildOptions {
  const o: BuildOptions = {};
  o.color = findWord(text, Object.keys(COLORS));
  o.materialName = /\bwooden\b/.test(text) ? 'wood'
    : findWord(text, Object.keys(MATERIAL_PRESETS));
  if (/\btall\b|\bhigh\b/.test(text)) o.heightScale = 1.35;
  if (/\bshort\b|\blow\b/.test(text)) o.heightScale = 0.7;
  if (/\bwide\b|\bbig\b|\blarge\b/.test(text)) o.widthScale = 1.35;
  if (/\bnarrow\b|\bsmall\b|\btiny\b/.test(text)) o.widthScale = 0.7;
  const shelfMatch = text.match(/(\d+|one|two|three|four|five|six|seven|eight)\s+shelves/);
  if (shelfMatch) o.shelves = Number(shelfMatch[1]) || NUMBER_WORDS[shelfMatch[1]];
  const metres = text.match(/(\d+(?:\.\d+)?)\s*(m|metres?|meters?)\s+tall/);
  // Absolute height in metres, NOT a scale factor: a 2 m tall lamp
  // (default 1.5 m) must end up 2 m, not 3 m.
  if (metres) o.heightM = Number(metres[1]);
  if (o.heightScale !== undefined) o.heightScale = clampScale(o.heightScale);
  if (o.widthScale !== undefined) o.widthScale = clampScale(o.widthScale);
  return o;
}
const ADD_PARTS: Record<string, (m: Model3D, color?: string) => Part> = {
  cushion: (m, color) => {
    const s = modelStats(m);
    return boxPart('cushion', material('fabric', color || 'red'),
      0, s.max[1] + 0.05, 0, s.size[0] * 0.7, 0.1, s.size[2] * 0.7);
  },
  ball: (m, color) => {
    const s = modelStats(m);
    return spherePart('ball', material('plastic', color || 'red'), 0, s.max[1] + 0.14, 0, 0.14);
  },
  sphere: (m, color) => ADD_PARTS.ball(m, color),
  box: (m, color) => {
    const s = modelStats(m);
    return boxPart('added-box', material('wood', color), 0, s.max[1] + 0.15, 0, 0.3, 0.3, 0.3);
  },
  cone: (m, color) => {
    const s = modelStats(m);
    return cylinderPart('cone', material('plastic', color || 'orange'),
      0, s.max[1] + 0.15, 0, 0.005, 0.16, 0.3, 24);
  },
  ring: (m, color) => {
    const s = modelStats(m);
    return torusPart('ring', material('metal', color || 'gold'), 0, s.max[1] + 0.05, 0, 0.18, 0.035);
  },
  shelf: (m, color) => {
    const s = modelStats(m);
    return boxPart('extra-shelf', material('wood', color),
      0, s.max[1] + 0.02, 0, s.size[0] * 0.95, 0.035, s.size[2] * 0.95);
  },
};


/** "chair:seat" -> {object:'chair', part:'seat'}; "seat" -> object ''. */
function splitPartName(name: string): {object: string; part: string} {
  const i = name.indexOf(':');
  return i < 0 ? {object: '', part: name}
    : {object: name.slice(0, i), part: name.slice(i + 1)};
}
/**
 * Parts a command refers to, by object ("the lamp" in a scene), by part
 * ("the seat", "the chair seat"), or exact name. Empty = no match.
 */
export function matchParts(m: Model3D, text: string): Part[] {
  const words = text.replace(/-/g, ' ');
  const has = (w: string) => w !== '' &&
    new RegExp(`\\b${w.replace(/-/g, ' ')}\\b`).test(words);
  const byObjectPart = m.parts.filter((part) => {
    const {object, part: base} = splitPartName(part.name);
    return object && has(object) && has(base.replace(/-\d+$/, ''));
  });
  if (byObjectPart.length) return byObjectPart;
  const byPart = m.parts.filter((part) => {
    const {part: base} = splitPartName(part.name);
    return has(base) || has(base.replace(/-\d+$/, ''));
  });
  // A bare object word ("remove the chair") only counts when it is not
  // also a part name in this model, to avoid eating part matches.
  const byObject = m.parts.filter((part) => has(splitPartName(part.name).object));
  if (byObject.length && !byPart.some((part) =>
      splitPartName(part.name).object === '')) {
    // Prefer object match when the named object exists in a scene and
    // the part match is only inside that same object.
    const objects = new Set(byObject.map((part) => splitPartName(part.name).object));
    if ([...objects].some((o) => has(o)) &&
        byPart.every((part) => objects.has(splitPartName(part.name).object)) &&
        !byPart.some((part) => {
          const {object, part: base} = splitPartName(part.name);
          return object && has(base.replace(/-\d+$/, '')) &&
            !MODEL_KINDS.includes(base.replace(/-\d+$/, ''));
        })) {
      return byObject;
    }
  }
  return byPart;
}

/**
 * Run one plain-language command. Create: "make a red wooden chair",
 * "a tall lamp", "scene with table, chair and lamp". Edit the current
 * model: "make it taller", "recolour it blue" / "paint the seat green",
 * "add a cushion", "remove the backrest", "wider", "smaller".
 */
export function runCommand(current: Model3D | null, raw: string): CommandResult {
  const text = raw.toLowerCase().trim();
  if (!text) return {model: current ?? buildModel('chair'), message: 'Say what to make, e.g. "make a red chair".', changed: false};

  const kindsRaw = MODEL_KINDS.filter((k) => new RegExp(`\\b${k}s?\\b`).test(text))
    .sort((a, b) => text.indexOf(a) - text.indexOf(b));
  const kindsFound = [...new Set(kindsRaw)];
  const mentions = kindsFound.reduce((n, k) =>
    n + (text.match(new RegExp(`\\b${k}s?\\b`, 'g'))?.length ?? 0), 0);
  const dedupeNote = mentions > kindsFound.length
    ? ' (duplicate objects listed once)' : '';
  const explicitScene = /\bscene\b|\broom\b/.test(text);
  const explicitMake = /\b(make|build|create|generate)\b/.test(text);
  const editVerb = /\b(taller|shorter|wider|narrower|bigger|smaller|recolou?r|paint|add|remove|delete)\b/.test(text)
    || (current !== null && kindsFound.length === 0 &&
      /\d+(?:\.\d+)?\s*(m|metres?|meters?)\s+tall/.test(text));
  // Only an explicit scene command (or an explicit make with several
  // objects, or several objects with nothing to preserve) rebuilds a
  // scene. Edit commands never destroy the current model's edits.
  const wantsScene = kindsFound.length >= 2 &&
    (explicitScene || explicitMake || !current) && !editVerb;
  if (wantsScene) {
    const opts = parseOptions(text);
    const models = kindsFound.map((k) => buildModel(k, {...opts, heightM: undefined}));
    const composed = composeScene(models);
    const scene = opts.heightM === undefined ? composed
      : resizeToHeight(composed, opts.heightM);
    const stats = modelStats(scene);
    return {model: scene, changed: true,
      message: `Scene composed: ${kindsFound.join(' + ')}${dedupeNote} — ${stats.parts} parts, ${stats.faces} faces. ${HONEST_LABEL}`};
  }

  const isEdit = current !== null && editVerb &&
    !(explicitMake && kindsFound.length === 1 && !/\b(add|remove|delete|recolou?r|paint)\b/.test(text));

  if (!isEdit && kindsFound.length === 1) {
    const model = buildModel(kindsFound[0], parseOptions(text));
    model.history = [raw];
    const stats = modelStats(model);
    const metresMatch = text.match(/(\d+(?:\.\d+)?)\s*(m|metres?|meters?)\s+tall/);
    const clampNote = metresMatch && Number(metresMatch[1]) > MAX_DIMENSION_M
      ? ` Height capped at ${MAX_DIMENSION_M} m (asked ${metresMatch[1]} m).` : '';
    return {model, changed: true,
      message: `Made a ${kindsFound[0]}:${clampNote} ${stats.parts} named parts (${model.parts.map((p) => p.name).join(', ')}), ${stats.vertices} vertices, ${stats.faces} faces, ${stats.size.map((s) => s.toFixed(2)).join(' × ')} m. ${HONEST_LABEL}`};
  }

  if (current) {
    let model = cloneModel(current);
    const color = findWord(text, Object.keys(COLORS));
    let message = '';
    const metresEdit = text.match(/(\d+(?:\.\d+)?)\s*(m|metres?|meters?)\s+tall/);
    if (metresEdit && !/\b(add|remove|delete)\b/.test(text)) {
      const asked = Number(metresEdit[1]);
      model = resizeToHeight(model, asked);
      message = asked > MAX_DIMENSION_M
        ? `Made it ${MAX_DIMENSION_M} m tall (capped; asked ${asked} m).`
        : `Made it ${asked} m tall.`;
    }
    else if (/\btaller\b/.test(text)) { model = scaleModel(model, 1, 1.25, 1); message = 'Made it 25% taller.'; }
    else if (/\bshorter\b/.test(text)) { model = scaleModel(model, 1, 0.8, 1); message = 'Made it 20% shorter.'; }
    else if (/\bwider\b/.test(text)) { model = scaleModel(model, 1.25, 1, 1.1); message = 'Made it wider.'; }
    else if (/\bnarrower\b/.test(text)) { model = scaleModel(model, 0.8, 1, 0.9); message = 'Made it narrower.'; }
    else if (/\bbigger\b/.test(text)) { model = scaleModel(model, 1.25, 1.25, 1.25); message = 'Scaled everything up 25%.'; }
    else if (/\bsmaller\b/.test(text)) { model = scaleModel(model, 0.8, 0.8, 0.8); message = 'Scaled everything down 20%.'; }
    else if (/\b(recolou?r|paint)\b/.test(text) || (color && /\bmake it\b/.test(text))) {
      if (!color) return {model: current, changed: false,
        message: `Which colour? I know: ${Object.keys(COLORS).join(', ')}.`};
      const matched = matchParts(model, text);
      const partWord = matched[0];
      const targets = matched.length ? matched : model.parts;
      for (const p of targets) {
        p.material = {...p.material, color: [...COLORS[color]] as Vec3,
          name: `${color} ${p.material.name.replace(/^\w+ /, '')}`};
      }
      message = partWord
        ? `Recoloured ${targets.map((p) => p.name).join(', ')} ${color}.`
        : `Recoloured the whole ${model.kind} ${color}.`;
    } else if (/\badd\b/.test(text)) {
      const addKind = findWord(text, Object.keys(ADD_PARTS));
      const sceneKind = kindsFound[0];
      if (addKind) {
        const wasEmpty = model.parts.length === 0;
        model.parts.push(ADD_PARTS[addKind](model, color));
        if (wasEmpty) model.kind = addKind;
        message = `Added a ${addKind} on top. Parts now: ${model.parts.map((p) => p.name).join(', ')}.`;
      } else if (sceneKind) {
        // Preserve the existing model exactly (edits, names, ground);
        // place the new object beside it, prefixed by its kind.
        const added = buildModel(sceneKind, parseOptions(text));
        const cur = modelStats(model);
        const addStats = modelStats(added);
        const dx = (cur.parts ? cur.max[0] + 0.35 - addStats.min[0] : -addStats.min[0]);
        for (const part of added.parts) {
          const moved = translatePart(part, dx, -addStats.min[1], 0);
          moved.name = `${sceneKind}:${part.name}`;
          model.parts.push(moved);
        }
        model.kind = 'scene';
        model.name = 'scene';
        model.history = [...current.history, raw];
        const stats = modelStats(model);
        return {model, changed: true,
          message: `Added a ${sceneKind} beside it, keeping your existing edits — ${stats.parts} parts, ${stats.faces} faces.`};
      } else {
        return {model: current, changed: false,
          message: `Add what? Parts: ${Object.keys(ADD_PARTS).join(', ')} — or another object (${MODEL_KINDS.join(', ')}) to start a scene.`};
      }
    } else if (/\b(remove|delete)\b/.test(text)) {
      const targets = matchParts(model, text);
      if (!targets.length) return {model: current, changed: false,
        message: `Remove which part or object? Parts: ${model.parts.map((p) => p.name).join(', ')}.`};
      const names = new Set(targets.map((p) => p.name));
      model.parts = model.parts.filter((p) => !names.has(p.name));
      message = `Removed ${targets.length} part(s): ${[...names].join(', ')}.` +
        (model.parts.length === 0
          ? ' The model is now empty — make or add an object to continue.' : '');
    }
    if (message) {
      model.history = [...current.history, raw];
      const stats = modelStats(model);
      return {model, changed: true,
        message: `${message} Now ${stats.parts} parts, ${stats.vertices} vertices, ${stats.faces} faces, ${stats.size.map((s) => s.toFixed(2)).join(' × ')} m.`};
    }
  }
  return {model: current ?? buildModel('chair'), changed: false,
    message: `I did not understand that. Make: ${MODEL_KINDS.join(', ')} (e.g. "make a tall red lamp", "scene with table, chair and lamp"). Edit: taller, shorter, wider, narrower, bigger, smaller, "recolour it blue", "add a cushion", "remove the backrest".`};
}

// ---- export: OBJ (+MTL) and glTF ------------------------------------------
export function toOBJ(m: Model3D): string {
  const lines = [`# ${m.name} — ${HONEST_LABEL}`, `mtllib ${m.name}.mtl`];
  let offset = 1;
  for (const p of m.parts) {
    lines.push(`o ${p.name}`, `usemtl ${p.material.name.replace(/\s+/g, '_')}`);
    for (let i = 0; i < p.positions.length; i += 3) {
      lines.push(`v ${finite(p.positions[i]).toFixed(6)} ${finite(p.positions[i + 1]).toFixed(6)} ${finite(p.positions[i + 2]).toFixed(6)}`);
    }
    for (let i = 0; i < p.normals.length; i += 3) {
      lines.push(`vn ${finite(p.normals[i]).toFixed(6)} ${finite(p.normals[i + 1]).toFixed(6)} ${finite(p.normals[i + 2]).toFixed(6)}`);
    }
    for (let f = 0; f < p.indices.length; f += 3) {
      const a = p.indices[f] + offset, b = p.indices[f + 1] + offset, c = p.indices[f + 2] + offset;
      lines.push(`f ${a}//${a} ${b}//${b} ${c}//${c}`);
    }
    offset += p.positions.length / 3;
  }
  return lines.join('\n') + '\n';
}
export function toMTL(m: Model3D): string {
  const seen = new Map<string, Material>();
  for (const p of m.parts) seen.set(p.material.name, p.material);
  const lines: string[] = [];
  for (const mat of seen.values()) {
    lines.push(`newmtl ${mat.name.replace(/\s+/g, '_')}`,
      `Kd ${mat.color.map((c) => Math.min(1, Math.max(0, finite(c))).toFixed(4)).join(' ')}`,
      `Ns ${Math.round((1 - Math.min(1, Math.max(0, finite(mat.roughness, 0.6)))) * 200)}`, '');
  }
  return lines.join('\n');
}
export function parseOBJ(text: string): {vertices: number; faces: number; objects: string[]} {
  let vertices = 0, faces = 0;
  const objects: string[] = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('v ')) vertices++;
    else if (line.startsWith('f ')) faces++;
    else if (line.startsWith('o ')) objects.push(line.slice(2).trim());
  }
  return {vertices, faces, objects};
}

function base64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  if (typeof btoa === 'function') return btoa(bin);
  const nodeBuffer = (globalThis as {Buffer?: {from(b: Uint8Array): {toString(e: string): string}}}).Buffer;
  if (!nodeBuffer) throw new Error('No base64 encoder available');
  return nodeBuffer.from(bytes).toString('base64');
}

/** glTF 2.0 JSON with one embedded buffer; optional turntable animation
 *  (root node rotates 360° over `turntableSeconds`). */
export function toGLTF(m: Model3D, turntableSeconds = 0): string {
  turntableSeconds = Number.isFinite(turntableSeconds)
    ? Math.min(60, Math.max(0, turntableSeconds)) : 0;
  const chunks: Uint8Array[] = [];
  const bufferViews: unknown[] = [];
  const accessors: unknown[] = [];
  const materials: unknown[] = [];
  const materialIndex = new Map<string, number>();
  let byteOffset = 0;
  const pushBuffer = (data: Float32Array | Uint32Array) => {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const pad = (4 - (byteOffset % 4)) % 4;
    if (pad) { chunks.push(new Uint8Array(pad)); byteOffset += pad; }
    chunks.push(bytes);
    bufferViews.push({buffer: 0, byteOffset, byteLength: bytes.byteLength});
    byteOffset += bytes.byteLength;
    return bufferViews.length - 1;
  };
  const meshes: unknown[] = [];
  const nodes: unknown[] = [];
  for (const p of m.parts) {
    if (!materialIndex.has(p.material.name)) {
      materialIndex.set(p.material.name, materials.length);
      materials.push({
        name: p.material.name,
        pbrMetallicRoughness: {
          baseColorFactor: [...p.material.color.map((c) =>
            Math.min(1, Math.max(0, finite(c)))), 1],
          metallicFactor: Math.min(1, Math.max(0, finite(p.material.metallic))),
          roughnessFactor: Math.min(1, Math.max(0, finite(p.material.roughness, 0.6))),
        },
      });
    }
    const pos = new Float32Array(p.positions.map((v) => finite(v)));
    const min: Vec3 = [Infinity, Infinity, Infinity];
    const max: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.positions.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], finite(p.positions[i + k]));
        max[k] = Math.max(max[k], finite(p.positions[i + k]));
      }
    }
    if (!p.positions.length) { min[0] = min[1] = min[2] = 0; max[0] = max[1] = max[2] = 0; }
    const posView = pushBuffer(pos);
    accessors.push({bufferView: posView, componentType: 5126,
      count: p.positions.length / 3, type: 'VEC3', min, max});
    const posAccessor = accessors.length - 1;
    const normView = pushBuffer(new Float32Array(p.normals.map((v) => finite(v))));
    accessors.push({bufferView: normView, componentType: 5126,
      count: p.normals.length / 3, type: 'VEC3'});
    const normAccessor = accessors.length - 1;
    const idxView = pushBuffer(new Uint32Array(p.indices.map((v) =>
      Number.isFinite(v) ? Math.min(Math.max(0, Math.floor(v)), Math.max(0, p.positions.length / 3 - 1)) : 0)));
    accessors.push({bufferView: idxView, componentType: 5125,
      count: p.indices.length, type: 'SCALAR'});
    const idxAccessor = accessors.length - 1;
    meshes.push({name: p.name, primitives: [{
      attributes: {POSITION: posAccessor, NORMAL: normAccessor},
      indices: idxAccessor,
      material: materialIndex.get(p.material.name),
    }]});
    nodes.push({name: p.name, mesh: meshes.length - 1});
  }
  const rootChildren = nodes.map((_, i) => i);
  nodes.push({name: m.name, children: rootChildren});
  const rootIndex = nodes.length - 1;

  const animations: unknown[] = [];
  if (turntableSeconds > 0) {
    const frames = 24;
    const times = new Float32Array(frames + 1);
    const rotations = new Float32Array((frames + 1) * 4);
    for (let i = 0; i <= frames; i++) {
      times[i] = (i / frames) * turntableSeconds;
      const half = (i / frames) * Math.PI; // half of 360° about Y
      rotations.set([0, Math.sin(half), 0, Math.cos(half)], i * 4);
    }
    const timeView = pushBuffer(times);
    accessors.push({bufferView: timeView, componentType: 5126,
      count: frames + 1, type: 'SCALAR', min: [0], max: [turntableSeconds]});
    const timeAccessor = accessors.length - 1;
    const rotView = pushBuffer(rotations);
    accessors.push({bufferView: rotView, componentType: 5126,
      count: frames + 1, type: 'VEC4'});
    animations.push({
      name: 'turntable',
      samplers: [{input: timeAccessor, output: accessors.length - 1, interpolation: 'LINEAR'}],
      channels: [{sampler: 0, target: {node: rootIndex, path: 'rotation'}}],
    });
  }

  const total = chunks.reduce((s, c) => s + c.byteLength, 0);
  const buffer = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { buffer.set(c, at); at += c.byteLength; }
  return JSON.stringify({
    asset: {version: '2.0', generator: 'AnF procedural 3D (local, not AI mesh generation)'},
    scene: 0,
    scenes: [{name: m.name, nodes: [rootIndex]}],
    nodes, meshes, materials, accessors, bufferViews,
    buffers: [{byteLength: total, uri: `data:application/octet-stream;base64,${base64(buffer)}`}],
    ...(animations.length ? {animations} : {}),
  }, null, 2);
}
export function parseGLTF(text: string): {
  vertices: number; faces: number; meshes: number; materials: number; animations: number;
} {
  const doc = JSON.parse(text) as {
    meshes: Array<{primitives: Array<{attributes: {POSITION: number}; indices: number}>}>;
    accessors: Array<{count: number}>;
    materials?: unknown[]; animations?: unknown[];
  };
  let vertices = 0, faces = 0;
  for (const mesh of doc.meshes) {
    for (const prim of mesh.primitives) {
      vertices += doc.accessors[prim.attributes.POSITION].count;
      faces += doc.accessors[prim.indices].count / 3;
    }
  }
  return {vertices, faces, meshes: doc.meshes.length,
    materials: doc.materials?.length ?? 0, animations: doc.animations?.length ?? 0};
}

/** Turntable frame angles (radians) for preview/export. */
export function turntableAngles(frames = 36): number[] {
  return Array.from({length: frames}, (_, i) => (i / frames) * Math.PI * 2);
}
