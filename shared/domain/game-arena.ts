// Game Arena — original engine, templates, command parser, leaderboard and
// replay records. Pure and deterministic: the host runs this tick, guests
// render the snapshots it sends, so every client agrees on the result.
// No DOM, no network here; transports live in the panel / LAN server.

export type GameTemplate = 'collect' | 'dodge' | 'arena';
export type GameTheme = 'meadow' | 'space' | 'ocean' | 'neon';

export interface Wall { x: number; y: number; w: number; h: number }
export interface GameConfig {
  template: GameTemplate;
  theme: GameTheme;
  seats: number;          // total seats, bots fill the empty ones
  targetScore: number;    // first to this wins (dodge: survive longest)
  durationTicks: number;  // hard stop; highest score wins then
  width: number;
  height: number;
  orbCount: number;
  hazardCount: number;
  speed: number;          // units per tick
  walls: Wall[];
  seed: number;
}
export interface PlayerState {
  id: string; name: string; bot: boolean;
  x: number; y: number; score: number; alive: boolean; color: string;
}
export interface Orb { id: number; x: number; y: number }
export interface Hazard { id: number; x: number; y: number; vx: number; vy: number }
export interface GameEvent { seq: number; tick: number; kind: 'orb' | 'hit' | 'tag' | 'win' | 'start'; playerId?: string; detail: string }
export interface GameState {
  tick: number; phase: 'lobby' | 'playing' | 'finished';
  players: PlayerState[]; orbs: Orb[]; hazards: Hazard[];
  winnerId: string | null; events: GameEvent[];
}
export interface MatchReceipt {
  code: string; template: GameTemplate; theme: GameTheme;
  winner: string; scores: { name: string; score: number; bot: boolean }[];
  ticks: number; stateHash: string; finishedAt: string;
}

export const THEMES: Record<GameTheme, { label: string; bg: string; floor: string; accent: string; orb: string; hazard: string }> = {
  meadow: { label: 'Meadow', bg: '#12351f', floor: '#1d5c33', accent: '#ffd166', orb: '#ffe66d', hazard: '#ef476f' },
  space: { label: 'Space', bg: '#0b1026', floor: '#18204a', accent: '#8ecae6', orb: '#ffd166', hazard: '#ff5d8f' },
  ocean: { label: 'Ocean', bg: '#04263b', floor: '#0a4d68', accent: '#7bf1a8', orb: '#fff3b0', hazard: '#ff7b54' },
  neon: { label: 'Neon', bg: '#160a2e', floor: '#2a1454', accent: '#00f5d4', orb: '#fee440', hazard: '#f15bb5' },
};
export const MAX_EVENTS = 200;
export const MAX_REPLAY_FRAMES = 3000;
export const PLAYER_COLORS = ['#ffd166', '#06d6a0', '#4cc9f0', '#f72585', '#f4a261', '#a7c957', '#e0aaff', '#ffffff'];
const BOT_NAMES = ['Pip', 'Moss', 'Rune', 'Tide', 'Bolt', 'Fern', 'Orbit', 'Ember'];

const TEMPLATES: GameTemplate[] = ['collect', 'dodge', 'arena'];
const THEME_NAMES: GameTheme[] = ['meadow', 'space', 'ocean', 'neon'];
const finiteOr = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

/** Validate any untrusted config (server, import, storage): enums are
 *  checked, non-finite numbers fall back to defaults, arrays are capped.
 *  Null / non-object input yields the plain default game. */
export function defaultConfig(partial: Partial<GameConfig> | null = {}): GameConfig {
  const raw = partial && typeof partial === 'object' ? partial : {};
  const c: GameConfig = {
    template: TEMPLATES.includes(raw.template as GameTemplate) ? raw.template as GameTemplate : 'collect',
    theme: THEME_NAMES.includes(raw.theme as GameTheme) ? raw.theme as GameTheme : 'meadow',
    seats: finiteOr(raw.seats, 4), targetScore: finiteOr(raw.targetScore, 10),
    durationTicks: finiteOr(raw.durationTicks, 20 * 90),
    width: finiteOr(raw.width, 640), height: finiteOr(raw.height, 400),
    orbCount: finiteOr(raw.orbCount, 6), hazardCount: finiteOr(raw.hazardCount, 3),
    speed: finiteOr(raw.speed, 3.2),
    walls: Array.isArray(raw.walls) ? raw.walls : [],
    seed: Math.floor(Math.abs(finiteOr(raw.seed, 1))) || 1,
  };
  c.seats = clamp(Math.round(c.seats), 2, 8);
  c.targetScore = clamp(Math.round(c.targetScore), 1, 99);
  c.durationTicks = clamp(Math.round(c.durationTicks), 100, 20 * 600);
  c.width = clamp(Math.round(c.width), 320, 1200);
  c.height = clamp(Math.round(c.height), 240, 800);
  c.orbCount = clamp(Math.round(c.orbCount), 0, 40);
  c.hazardCount = clamp(Math.round(c.hazardCount), 0, 24);
  c.speed = clamp(c.speed, 1, 8);
  c.walls = c.walls
    .filter(w => w && typeof w === 'object'
      && [w.x, w.y, w.w, w.h].every(v => typeof v === 'number' && Number.isFinite(v)))
    .slice(0, 60).map(w => ({
      x: clamp(w.x, 0, c.width - 8), y: clamp(w.y, 0, c.height - 8),
      w: clamp(w.w, 8, c.width), h: clamp(w.h, 8, c.height),
    }));
  return c;
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));

// --- Command → game. "make a 4 player space collect game to 10, big arena,
// many orbs, 3 walls" chooses template/theme/seats/rules/level from words.
export function parseGameCommand(text: string): { config: GameConfig; summary: string } {
  const t = ' ' + text.toLowerCase() + ' ';
  const has = (...words: string[]) => words.some(w => t.includes(w));
  const num = (re: RegExp) => { const m = t.match(re); return m ? parseInt(m[1], 10) : undefined; };
  const template: GameTemplate = has('dodge', 'survive', 'avoid') ? 'dodge'
    : has('arena', 'tag', 'bump', 'battle', 'fight') ? 'arena' : 'collect';
  const theme: GameTheme = has('space', 'star', 'galaxy') ? 'space'
    : has('ocean', 'sea', 'underwater', 'reef') ? 'ocean'
    : has('neon', 'cyber', 'glow') ? 'neon' : 'meadow';
  const seats = num(/(\d+)\s*(?:player|seat|people|friend)/) ?? (has('solo', 'alone', 'single') ? 2 : 4);
  const targetScore = num(/(?:to|first to|score of|reach)\s*(\d+)/) ?? (template === 'dodge' ? 5 : 10);
  const minutes = num(/(\d+)\s*(?:minute|min)/);
  const seconds = num(/(\d+)\s*(?:second|sec)/);
  const big = has('big', 'large', 'huge'), small = has('small', 'tiny', 'cosy', 'cozy');
  const wallCount = num(/(\d+)\s*walls?/) ?? (has('maze', 'walls', 'obstacles') ? 6 : 0);
  const width = big ? 900 : small ? 420 : 640, height = big ? 560 : small ? 300 : 400;
  const seed = [...text].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) || 1;
  const rng = mulberry(seed);
  const walls: Wall[] = [];
  for (let i = 0; i < Math.min(wallCount, 24); i++) {
    const vertical = rng() > 0.5;
    walls.push({
      x: Math.round(60 + rng() * (width - 160)), y: Math.round(50 + rng() * (height - 120)),
      w: vertical ? 14 : Math.round(70 + rng() * 90), h: vertical ? Math.round(70 + rng() * 90) : 14,
    });
  }
  const config = defaultConfig({
    template, theme, seats, targetScore, width, height, walls, seed,
    durationTicks: minutes ? minutes * 20 * 60 : seconds ? seconds * 20 : template === 'dodge' ? 20 * 60 : 20 * 90,
    orbCount: has('many orbs', 'lots of orbs', 'orb rain') ? 14 : has('few orbs') ? 3 : 6,
    hazardCount: template === 'collect' && !has('hazard', 'danger') ? 0
      : has('many hazards', 'dangerous', 'chaos') ? 8 : template === 'dodge' ? 5 : 3,
    speed: has('fast', 'speedy', 'quick') ? 4.6 : has('slow', 'gentle', 'calm') ? 2.2 : 3.2,
  });
  const summary = `${THEMES[theme].label} ${template} · ${config.seats} seats (bots fill empty) · first to ${config.targetScore}`
    + ` · ${Math.round(config.durationTicks / 20)}s · ${width}×${height}${walls.length ? ` · ${walls.length} walls` : ''}`;
  return { config, summary };
}

// --- Level editor by command + JSON round-trip (adjacent feature, built).
export function applyLevelCommand(config: GameConfig, text: string): { config: GameConfig; note: string } {
  const t = ' ' + text.toLowerCase() + ' ';
  const num = (re: RegExp) => { const m = t.match(re); return m ? parseInt(m[1], 10) : undefined; };
  const next = { ...config, walls: [...config.walls] };
  const notes: string[] = [];
  const orbs = num(/(\d+)\s*orbs?/); if (orbs !== undefined) { next.orbCount = orbs; notes.push(`${orbs} orbs`); }
  const hazards = num(/(\d+)\s*hazards?/); if (hazards !== undefined) { next.hazardCount = hazards; notes.push(`${hazards} hazards`); }
  const speed = num(/speed\s*(\d+)/); if (speed !== undefined) { next.speed = speed / 10; notes.push(`speed ${speed / 10}`); }
  if (t.includes('clear walls') || t.includes('no walls')) { next.walls = []; notes.push('walls cleared'); }
  const addWalls = num(/add\s*(\d+)\s*walls?/);
  if (addWalls) {
    const rng = mulberry(config.seed + config.walls.length * 97 + addWalls);
    for (let i = 0; i < Math.min(addWalls, 24); i++) {
      const vertical = rng() > 0.5;
      next.walls.push({ x: Math.round(60 + rng() * (next.width - 160)), y: Math.round(50 + rng() * (next.height - 120)), w: vertical ? 14 : 90, h: vertical ? 90 : 14 });
    }
    notes.push(`added ${Math.min(addWalls, 24)} walls`);
  }
  if (t.includes('bigger')) { next.width += 120; next.height += 80; notes.push('arena bigger'); }
  if (t.includes('smaller')) { next.width -= 120; next.height -= 80; notes.push('arena smaller'); }
  const landed = defaultConfig(next);
  // Report the wall count that actually landed (caps included).
  return { config: landed, note: notes.length
    ? `${notes.join(', ')} (${landed.walls.length} walls total)`
    : 'Nothing recognised — try "add 4 walls", "12 orbs", "2 hazards", "bigger", "clear walls".' };
}
export const levelToJson = (c: GameConfig) => JSON.stringify(c, null, 2);
export function levelFromJson(json: string): GameConfig {
  if (typeof json !== 'string' || json.length > 262144) throw new Error('Level JSON is too large.');
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { throw new Error('Level JSON does not parse.'); }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Level JSON must be an object.');
  return defaultConfig(raw as Partial<GameConfig>);
}

/** Guest names land in receipts/markdown: strip markup + controls. */
export function sanitizeName(name: unknown, fallback = 'Player'): string {
  const clean = String(name ?? '')
    .replace(/[`*_~#\[\]()<>|\\]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, 24);
  return clean || fallback;
}

// Deterministic RNG so host, replay and tests agree.
export function mulberry(seed: number) {
  let a = seed >>> 0 || 1;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let r = Math.imul(a ^ (a >>> 15), 1 | a); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

export class GameMatch {
  readonly config: GameConfig;
  readonly code: string;
  state: GameState;
  private rng: () => number;
  private inputs = new Map<string, { dx: number; dy: number }>();
  private tagCooldown = new Map<string, number>();
  private eventSeq = 0;
  private emit(fresh: GameEvent[], e: Omit<GameEvent, 'seq'>) {
    const ev = {...e, seq: ++this.eventSeq};
    fresh.push(ev);
    this.state.events.push(ev);
    // Bounded: snapshots/broadcasts never carry a cumulative history.
    if (this.state.events.length > MAX_EVENTS) {
      this.state.events.splice(0, this.state.events.length - MAX_EVENTS);
    }
  }
  constructor(config: GameConfig, code: string) {
    this.config = defaultConfig(config);
    this.code = code;
    this.rng = mulberry(this.config.seed);
    this.state = { tick: 0, phase: 'lobby', players: [], orbs: [], hazards: [], winnerId: null, events: [] };
  }
  addPlayer(id: string, name: string, bot = false): PlayerState {
    const existing = this.state.players.find(p => p.id === id);
    if (existing) return existing;
    if (this.state.players.length >= this.config.seats) throw new Error('Lobby is full.');
    const i = this.state.players.length;
    const angle = (i / this.config.seats) * Math.PI * 2;
    const spot = this.freeSpot(
      this.config.width / 2 + Math.cos(angle) * this.config.width * 0.32,
      this.config.height / 2 + Math.sin(angle) * this.config.height * 0.32);
    const p: PlayerState = {
      id, name: sanitizeName(name, `Player ${i + 1}`), bot,
      x: spot.x, y: spot.y,
      score: 0, alive: true, color: PLAYER_COLORS[i % PLAYER_COLORS.length],
    };
    this.state.players.push(p);
    return p;
  }
  start(fillBots = true) {
    if (this.state.phase === 'playing') return;
    if (fillBots) while (this.state.players.length < this.config.seats) {
      const i = this.state.players.length;
      this.addPlayer(`bot-${i}`, `${BOT_NAMES[i % BOT_NAMES.length]} (bot)`, true);
    }
    if (this.state.players.length < 2) throw new Error('Need at least 2 seats filled.');
    this.state.phase = 'playing';
    this.state.orbs = Array.from({ length: this.config.template === 'dodge' ? Math.min(3, this.config.orbCount) : this.config.orbCount }, (_, i) => this.spawnOrb(i));
    this.state.hazards = Array.from({ length: this.config.hazardCount }, (_, i) => {
      const spot = this.freeSpot(this.rand(40, this.config.width - 40),
        this.rand(40, this.config.height - 40));
      return { id: i, x: spot.x, y: spot.y,
        vx: this.rand(-2.4, 2.4) || 1.4, vy: this.rand(-2.4, 2.4) || -1.2 };
    });
    this.emit([], { tick: 0, kind: 'start', detail: `${this.config.template} match started in ${THEMES[this.config.theme].label}` });
  }
  /** Rematch: same seats/config, scores/tick/events reset to lobby. */
  resetForRematch() {
    this.state.tick = 0;
    this.state.phase = 'lobby';
    this.state.winnerId = null;
    this.state.events = [];
    this.state.orbs = [];
    this.state.hazards = [];
    this.inputs.clear();
    this.tagCooldown.clear();
    this.rng = mulberry(this.config.seed + ++this.eventSeq);
    this.state.players.forEach((p, i) => {
      const angle = (i / this.config.seats) * Math.PI * 2;
      const spot = this.freeSpot(
        this.config.width / 2 + Math.cos(angle) * this.config.width * 0.32,
        this.config.height / 2 + Math.sin(angle) * this.config.height * 0.32);
      p.x = spot.x; p.y = spot.y;
      p.score = 0; p.alive = true;
    });
  }
  setInput(id: string, dx: number, dy: number) {
    if (!Number.isFinite(dx)) dx = 0;
    if (!Number.isFinite(dy)) dy = 0;
    const len = Math.hypot(dx, dy) || 1;
    this.inputs.set(id, { dx: clamp(dx / len, -1, 1), dy: clamp(dy / len, -1, 1) });
  }
  private rand(lo: number, hi: number) { return lo + this.rng() * (hi - lo); }
  private spawnOrb(id: number): Orb {
    const spot = this.freeSpot(this.rand(28, this.config.width - 28),
      this.rand(28, this.config.height - 28));
    return { id, x: spot.x, y: spot.y };
  }
  /** Nearest unblocked spot to (x, y): deterministic ring search, then
   *  a grid scan, so spawns/respawns never land inside a wall (where
   *  the movement check would trap the player). If walls cover the
   *  whole arena the clamped point is returned as-is. */
  private freeSpot(x: number, y: number): { x: number; y: number } {
    const cx = clamp(x, 14, this.config.width - 14);
    const cy = clamp(y, 14, this.config.height - 14);
    if (!this.blocked(cx, cy)) return { x: cx, y: cy };
    for (let r = 16; r <= Math.max(this.config.width, this.config.height); r += 16) {
      for (let a = 0; a < 16; a++) {
        const nx = clamp(cx + Math.cos(a / 16 * Math.PI * 2) * r, 14, this.config.width - 14);
        const ny = clamp(cy + Math.sin(a / 16 * Math.PI * 2) * r, 14, this.config.height - 14);
        if (!this.blocked(nx, ny)) return { x: nx, y: ny };
      }
    }
    for (let gy = 14; gy <= this.config.height - 14; gy += 14)
      for (let gx = 14; gx <= this.config.width - 14; gx += 14)
        if (!this.blocked(gx, gy)) return { x: gx, y: gy };
    return { x: cx, y: cy };
  }
  private blocked(x: number, y: number) {
    return this.config.walls.some(w => x > w.x - 12 && x < w.x + w.w + 12 && y > w.y - 12 && y < w.y + w.h + 12);
  }
  private botInput(p: PlayerState): { dx: number; dy: number } {
    // Bots chase the nearest orb, flee hazards, and in arena chase players.
    let tx = this.config.width / 2, ty = this.config.height / 2, best = Infinity;
    const targets = this.config.template === 'arena'
      ? this.state.players.filter(o => o.id !== p.id && o.alive)
      : this.state.orbs;
    for (const o of targets) { const d = (o.x - p.x) ** 2 + (o.y - p.y) ** 2; if (d < best) { best = d; tx = o.x; ty = o.y; } }
    let dx = tx - p.x, dy = ty - p.y;
    for (const hz of this.state.hazards) {
      const d = Math.hypot(hz.x - p.x, hz.y - p.y);
      if (d < 70) { dx += (p.x - hz.x) * 2.2; dy += (p.y - hz.y) * 2.2; }
    }
    const len = Math.hypot(dx, dy) || 1;
    return { dx: dx / len, dy: dy / len };
  }
  tick(): GameEvent[] {
    const s = this.state, fresh: GameEvent[] = [];
    if (s.phase !== 'playing') return fresh;
    s.tick++;
    for (const hz of s.hazards) {
      hz.x += hz.vx; hz.y += hz.vy;
      if (hz.x < 16 || hz.x > this.config.width - 16) hz.vx *= -1;
      if (hz.y < 16 || hz.y > this.config.height - 16) hz.vy *= -1;
      hz.x = clamp(hz.x, 14, this.config.width - 14); hz.y = clamp(hz.y, 14, this.config.height - 14);
    }
    for (const p of s.players) {
      if (!p.alive) continue;
      const input = p.bot ? this.botInput(p) : this.inputs.get(p.id) ?? { dx: 0, dy: 0 };
      const nx = clamp(p.x + input.dx * this.config.speed, 14, this.config.width - 14);
      const ny = clamp(p.y + input.dy * this.config.speed, 14, this.config.height - 14);
      if (!this.blocked(nx, p.y)) p.x = nx;
      if (!this.blocked(p.x, ny)) p.y = ny;
      if (this.config.template === 'dodge' && s.tick % 20 === 0) p.score++; // survive a second
      for (const orb of s.orbs) {
        if (Math.hypot(orb.x - p.x, orb.y - p.y) < 24) {
          p.score += this.config.template === 'dodge' ? 2 : 1;
          Object.assign(orb, this.spawnOrb(orb.id));
          this.emit(fresh, { tick: s.tick, kind: 'orb', playerId: p.id, detail: `${p.name} collected an orb (${p.score})` });
        }
      }
      for (const hz of s.hazards) {
        if (Math.hypot(hz.x - p.x, hz.y - p.y) < 24) {
          if (this.config.template === 'dodge') {
            p.alive = false;
            this.emit(fresh, { tick: s.tick, kind: 'hit', playerId: p.id, detail: `${p.name} was caught by a hazard` });
          } else if ((this.tagCooldown.get(p.id) ?? 0) < s.tick) {
            p.score = Math.max(0, p.score - 1);
            this.tagCooldown.set(p.id, s.tick + 40);
            this.emit(fresh, { tick: s.tick, kind: 'hit', playerId: p.id, detail: `${p.name} hit a hazard (-1)` });
          }
        }
      }
    }
    if (this.config.template === 'arena') {
      for (const a of s.players) for (const b of s.players) {
        if (a.id >= b.id || !a.alive || !b.alive) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) < 28 && (this.tagCooldown.get(a.id + b.id) ?? 0) < s.tick) {
          this.tagCooldown.set(a.id + b.id, s.tick + 30);
          // Winner by play: whoever is moving faster into the tag wins;
          // a still player never beats a charging one on a coin flip.
          const speedOf = (p: PlayerState) => p.bot ? 1
            : Math.hypot(this.inputs.get(p.id)?.dx ?? 0, this.inputs.get(p.id)?.dy ?? 0);
          const [winner, loser] = speedOf(a) >= speedOf(b) ? [a, b] : [b, a];
          winner.score++;
          const spot = this.freeSpot(this.rand(40, this.config.width - 40),
            this.rand(40, this.config.height - 40));
          loser.x = spot.x; loser.y = spot.y;
          this.emit(fresh, { tick: s.tick, kind: 'tag', playerId: winner.id, detail: `${winner.name} tagged ${loser.name} (${winner.score})` });
        }
      }
    }
    const alive = s.players.filter(p => p.alive);
    const leader = [...s.players].sort((a, b) => b.score - a.score)[0];
    const reached = this.config.template !== 'dodge' && leader && leader.score >= this.config.targetScore;
    if (reached || s.tick >= this.config.durationTicks || (this.config.template === 'dodge' && alive.length <= 1)) {
      s.phase = 'finished';
      const pool = this.config.template === 'dodge' && alive.length === 1 ? alive : s.players;
      s.winnerId = [...pool].sort((a, b) => b.score - a.score)[0]?.id ?? null;
      const w = s.players.find(p => p.id === s.winnerId);
      this.emit(fresh, { tick: s.tick, kind: 'win', playerId: s.winnerId ?? undefined, detail: `${w?.name ?? 'Nobody'} wins ${w?.score ?? 0}` });
    }
    return fresh;
  }
  snapshot(): GameState {
    const copy = JSON.parse(JSON.stringify(this.state)) as GameState;
    copy.events = copy.events.slice(-50); // wire delta, not full history
    return copy;
  }
  hash(): string { return stateHash(this.state); }
  receipt(): MatchReceipt {
    const w = this.state.players.find(p => p.id === this.state.winnerId);
    return {
      code: this.code, template: this.config.template, theme: this.config.theme,
      winner: w?.name ?? '—',
      scores: [...this.state.players].sort((a, b) => b.score - a.score).map(p => ({ name: p.name, score: p.score, bot: p.bot })),
      ticks: this.state.tick, stateHash: this.hash(), finishedAt: new Date().toISOString(),
    };
  }
}
export function stateHash(s: GameState): string {
  const text = JSON.stringify([s.tick, s.phase, s.winnerId,
    s.players.map(p => [p.id, Math.round(p.x * 10), Math.round(p.y * 10), p.score, p.alive]),
    s.orbs.map(o => [Math.round(o.x), Math.round(o.y)])]);
  let h1 = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h1 ^= text.charCodeAt(i); h1 = Math.imul(h1, 0x01000193); }
  return (h1 >>> 0).toString(16).padStart(8, '0');
}
export function makeJoinCode(rng?: () => number): string {
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const rand = rng ?? (() => {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return buf[0] / 4294967296;
  });
  return Array.from({ length: 5 }, () => letters[Math.floor(rand() * letters.length) % letters.length]).join('');
}

/** LAN-only address check for the panel: ws:// on the game port to a
 *  private/loopback/link-local host. CSP can only scope the port, so
 *  this runtime check is what keeps the panel off the public internet. */
function privateV4(octets: number[]): boolean {
  if (octets.length !== 4 || octets.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b] = octets;
  return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168) || (a === 169 && b === 254);
}

/** Parse an IPv6 literal into its 8 hextets, or null if it is not one.
 *  Handles '::' compression and an embedded dotted-quad tail; rejects
 *  zone ids and anything non-hex, so a DNS name can never slip through
 *  a prefix test (fc-example.invalid is a name, not fc00::/7). */
function parseV6(host: string): number[] | null {
  if (!host.includes(':') || host.includes('%')) return null;
  let rest = host;
  let tail: number[] = [];
  if (rest.includes('.')) {
    const at = rest.lastIndexOf(':');
    const quad = rest.slice(at + 1).split('.');
    if (quad.length !== 4 || quad.some(p => !/^(0|[1-9]\d*)$/.test(p))) return null;
    const octets = quad.map(Number);
    if (octets.some(n => n > 255)) return null;
    tail = [(octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]];
    rest = rest.slice(0, at);
    if (rest.endsWith(':')) rest += ':'; // '::ffff:1.2.3.4' keeps its '::'
  }
  const halves = rest.split('::');
  if (halves.length > 2) return null;
  const parseSide = (side: string): number[] | null => {
    if (side === '') return [];
    const parts = side.split(':');
    if (parts.some(p => !/^[0-9a-f]{1,4}$/.test(p))) return null;
    return parts.map(p => parseInt(p, 16));
  };
  const head = parseSide(halves[0]);
  const last = halves.length === 2 ? parseSide(halves[1]) : [];
  if (head === null || last === null) return null;
  const known = head.length + last.length + tail.length;
  if (halves.length === 1) return known === 8 ? [...head, ...tail] : null;
  if (known > 7) return null; // '::' must stand for at least one zero group
  return [...head, ...Array(8 - known).fill(0), ...last, ...tail];
}

/** Strict private/LAN host check shared by the panel URL gate and the
 *  LAN server's Origin gate. Only a parsed private/loopback/link-local
 *  IP literal passes, plus the exact name 'localhost'. Every other DNS
 *  name is denied — including '.local' mDNS names and lookalikes such
 *  as fc-example.invalid / fe8-example.invalid — because a name can
 *  resolve anywhere. Bracketed IPv6 literals ([fd00::1], [::1]) are
 *  unwrapped and parsed, not prefix-matched. */
export function isPrivateLanHost(hostname: string): boolean {
  let host = hostname.toLowerCase();
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);
  if (host === 'localhost') return true;
  const v4 = host.match(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
  if (v4) return privateV4(v4.slice(1).map(Number));
  const v6 = parseV6(host);
  if (!v6) return false;
  if (v6.every((g, i) => g === (i === 7 ? 1 : 0))) return true; // ::1
  if ((v6[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique-local
  if ((v6[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  // IPv4-mapped ::ffff:a.b.c.d inherits the embedded address's verdict.
  if (v6.slice(0, 5).every(g => g === 0) && v6[5] === 0xffff) {
    return privateV4([v6[6] >> 8, v6[6] & 255, v6[7] >> 8, v6[7] & 255]);
  }
  return false;
}

export function isPrivateLanGameUrl(url: string): boolean {
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== 'ws:' || u.port !== '8787' || u.username || u.password) return false;
  return isPrivateLanHost(u.hostname);
}

// --- Leaderboard (local, persistent via the panel's storage) ---
export interface LeaderRow { name: string; wins: number; games: number; bestScore: number; lastPlayed: string }
export function applyReceiptToLeaderboard(rows: LeaderRow[], receipt: MatchReceipt): LeaderRow[] {
  const next = rows.map(r => ({ ...r }));
  for (const s of receipt.scores) {
    if (s.bot) continue;
    let row = next.find(r => r.name === s.name);
    if (!row) { row = { name: s.name, wins: 0, games: 0, bestScore: 0, lastPlayed: '' }; next.push(row); }
    row.games++; row.bestScore = Math.max(row.bestScore, s.score);
    if (s.name === receipt.winner) row.wins++;
    row.lastPlayed = receipt.finishedAt;
  }
  return next.sort((a, b) => b.wins - a.wins || b.bestScore - a.bestScore).slice(0, 20);
}

// --- Replay: host records snapshots; replay/export plays them back. ---
export interface Replay { version: 1; config: GameConfig; code: string; frames: GameState[]; receipt: MatchReceipt }
export function replayToJson(r: Replay) { return JSON.stringify(r); }
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const num = (v: unknown, lo: number, hi: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;

/** Validate untrusted state from a server/peer/import. Returns a clean
 *  state or null; dimensions and array sizes are capped, colours and
 *  names are sanitised, non-finite numbers reject the frame. */
export function validateState(raw: unknown): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (!['lobby', 'playing', 'finished'].includes(String(s.phase))) return null;
  const tick = num(s.tick, 0, 20 * 600);
  if (tick === null || !Array.isArray(s.players) || s.players.length > 8
      || !Array.isArray(s.orbs) || s.orbs.length > 40
      || !Array.isArray(s.hazards) || s.hazards.length > 24
      || !Array.isArray(s.events) || s.events.length > MAX_EVENTS) return null;
  const players: PlayerState[] = [];
  for (const p of s.players as Record<string, unknown>[]) {
    if (!p || typeof p !== 'object') return null;
    const x = num(p.x, -100, 2000), y = num(p.y, -100, 2000), score = num(p.score, 0, 100000);
    if (x === null || y === null || score === null || typeof p.id !== 'string') return null;
    players.push({id: p.id.slice(0, 64), name: sanitizeName(p.name), bot: p.bot === true,
      x, y, score, alive: p.alive !== false,
      color: typeof p.color === 'string' && COLOR_RE.test(p.color) ? p.color : '#ffffff'});
  }
  const points = (arr: unknown[], withVel: boolean) => {
    const out: {id: number; x: number; y: number; vx: number; vy: number}[] = [];
    for (const o of arr as Record<string, unknown>[]) {
      if (!o || typeof o !== 'object') return null;
      const x = num(o.x, -100, 2000), y = num(o.y, -100, 2000);
      const vx = withVel ? num(o.vx, -50, 50) : 0, vy = withVel ? num(o.vy, -50, 50) : 0;
      if (x === null || y === null || vx === null || vy === null) return null;
      out.push({id: num(o.id, 0, 10000) ?? out.length, x, y, vx, vy});
    }
    return out;
  };
  const orbs = points(s.orbs, false), hazards = points(s.hazards, true);
  if (!orbs || !hazards) return null;
  const events: GameEvent[] = [];
  for (const e of s.events as Record<string, unknown>[]) {
    if (!e || typeof e !== 'object') continue;
    if (!['orb', 'hit', 'tag', 'win', 'start'].includes(String(e.kind))) continue;
    events.push({seq: num(e.seq, 0, 1e9) ?? events.length, tick: num(e.tick, 0, 20 * 600) ?? 0,
      kind: e.kind as GameEvent['kind'],
      playerId: typeof e.playerId === 'string' ? e.playerId.slice(0, 64) : undefined,
      detail: sanitizeName(e.detail, '').slice(0, 120)});
  }
  return {tick, phase: s.phase as GameState['phase'], players,
    orbs: orbs.map(({id, x, y}) => ({id, x, y})), hazards, events,
    winnerId: typeof s.winnerId === 'string' ? s.winnerId.slice(0, 64) : null};
}

export function validateReceipt(raw: unknown): MatchReceipt | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.scores) || r.scores.length > 8) return null;
  const scores = [];
  for (const s of r.scores as Record<string, unknown>[]) {
    if (!s || typeof s !== 'object') return null;
    const score = num(s.score, 0, 100000);
    if (score === null) return null;
    scores.push({name: sanitizeName(s.name), score, bot: s.bot === true});
  }
  return {
    code: sanitizeName(r.code, '—').slice(0, 12),
    template: TEMPLATES.includes(r.template as GameTemplate) ? r.template as GameTemplate : 'collect',
    theme: THEME_NAMES.includes(r.theme as GameTheme) ? r.theme as GameTheme : 'meadow',
    winner: sanitizeName(r.winner, '—'), scores,
    ticks: num(r.ticks, 0, 20 * 600) ?? 0,
    stateHash: typeof r.stateHash === 'string' ? r.stateHash.replace(/[^0-9a-f]/gi, '').slice(0, 16) : '',
    finishedAt: typeof r.finishedAt === 'string' ? r.finishedAt.slice(0, 40) : '',
  };
}
export const receiptKey = (r: MatchReceipt) =>
  `${r.code}|${r.stateHash}|${r.ticks}|${r.winner}|${r.finishedAt}`;

/** Bounded replay recording: thin frames instead of growing forever. */
export function pushFrame(frames: GameState[], frame: GameState): void {
  frames.push(frame);
  if (frames.length > MAX_REPLAY_FRAMES) {
    const thinned = frames.filter((_, i) => i % 2 === 0 || i === frames.length - 1);
    frames.length = 0;
    frames.push(...thinned);
  }
}
export const replayHasEvents = (r: Replay) => r.frames.some(f => f.events.length > 0);

export function replayFromJson(json: string): Replay {
  if (typeof json !== 'string' || json.length > 8_000_000) throw new Error('Replay is too large.');
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { throw new Error('Replay JSON does not parse.'); }
  const r = raw as Record<string, unknown>;
  if (!r || typeof r !== 'object' || r.version !== 1 || !Array.isArray(r.frames)
      || !r.frames.length || r.frames.length > MAX_REPLAY_FRAMES) {
    throw new Error('Not a Game Arena replay.');
  }
  const frames: GameState[] = [];
  for (const f of r.frames) {
    const state = validateState(f);
    if (!state) throw new Error('Replay frame failed validation.');
    frames.push(state);
  }
  const receipt = validateReceipt(r.receipt);
  if (!receipt) throw new Error('Replay receipt failed validation.');
  return {version: 1, config: defaultConfig(r.config as Partial<GameConfig>),
    code: sanitizeName(r.code, '—').slice(0, 12), frames, receipt};
}
export function receiptMarkdown(r: MatchReceipt): string {
  return [`## Game Arena — ${r.template} (${THEMES[r.theme].label})`, '',
    `Winner: **${sanitizeName(r.winner, '—')}** · lobby ${sanitizeName(r.code, '—')} · ${r.ticks} ticks · state ${r.stateHash}`, '',
    ...r.scores.map((s, i) => `${i + 1}. ${sanitizeName(s.name)} — ${s.score}`)].join('\n');
}

export function validateLeaderboard(raw: unknown): LeaderRow[] {
  if (!Array.isArray(raw)) return [];
  const rows: LeaderRow[] = [];
  for (const r of raw.slice(0, 50) as Record<string, unknown>[]) {
    if (!r || typeof r !== 'object') continue;
    rows.push({name: sanitizeName(r.name), wins: num(r.wins, 0, 1e6) ?? 0,
      games: num(r.games, 0, 1e6) ?? 0, bestScore: num(r.bestScore, 0, 1e6) ?? 0,
      lastPlayed: typeof r.lastPlayed === 'string' ? r.lastPlayed.slice(0, 40) : ''});
  }
  return rows.slice(0, 20);
}
