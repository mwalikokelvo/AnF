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
export interface GameEvent { tick: number; kind: 'orb' | 'hit' | 'tag' | 'win' | 'start'; playerId?: string; detail: string }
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
export const PLAYER_COLORS = ['#ffd166', '#06d6a0', '#4cc9f0', '#f72585', '#f4a261', '#a7c957', '#e0aaff', '#ffffff'];
const BOT_NAMES = ['Pip', 'Moss', 'Rune', 'Tide', 'Bolt', 'Fern', 'Orbit', 'Ember'];

export function defaultConfig(partial: Partial<GameConfig> = {}): GameConfig {
  const c: GameConfig = {
    template: 'collect', theme: 'meadow', seats: 4, targetScore: 10,
    durationTicks: 20 * 90, width: 640, height: 400, orbCount: 6,
    hazardCount: 3, speed: 3.2, walls: [], seed: 1, ...partial,
  };
  c.seats = clamp(Math.round(c.seats), 2, 8);
  c.targetScore = clamp(Math.round(c.targetScore), 1, 99);
  c.durationTicks = clamp(Math.round(c.durationTicks), 100, 20 * 600);
  c.width = clamp(Math.round(c.width), 320, 1200);
  c.height = clamp(Math.round(c.height), 240, 800);
  c.orbCount = clamp(Math.round(c.orbCount), 0, 40);
  c.hazardCount = clamp(Math.round(c.hazardCount), 0, 24);
  c.speed = clamp(c.speed, 1, 8);
  c.walls = (c.walls ?? []).slice(0, 60).map(w => ({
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
    notes.push(`added ${addWalls} walls`);
  }
  if (t.includes('bigger')) { next.width += 120; next.height += 80; notes.push('arena bigger'); }
  if (t.includes('smaller')) { next.width -= 120; next.height -= 80; notes.push('arena smaller'); }
  return { config: defaultConfig(next), note: notes.length ? notes.join(', ') : 'Nothing recognised — try "add 4 walls", "12 orbs", "2 hazards", "bigger", "clear walls".' };
}
export const levelToJson = (c: GameConfig) => JSON.stringify(c, null, 2);
export function levelFromJson(json: string): GameConfig {
  const raw = JSON.parse(json) as Partial<GameConfig>;
  if (!raw || typeof raw !== 'object') throw new Error('Level JSON must be an object.');
  return defaultConfig(raw);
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
    const p: PlayerState = {
      id, name: name.trim().slice(0, 24) || `Player ${i + 1}`, bot,
      x: this.config.width / 2 + Math.cos(angle) * this.config.width * 0.32,
      y: this.config.height / 2 + Math.sin(angle) * this.config.height * 0.32,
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
    this.state.hazards = Array.from({ length: this.config.hazardCount }, (_, i) => ({
      id: i, x: this.rand(40, this.config.width - 40), y: this.rand(40, this.config.height - 40),
      vx: this.rand(-2.4, 2.4) || 1.4, vy: this.rand(-2.4, 2.4) || -1.2,
    }));
    this.state.events.push({ tick: 0, kind: 'start', detail: `${this.config.template} match started in ${THEMES[this.config.theme].label}` });
  }
  setInput(id: string, dx: number, dy: number) {
    const len = Math.hypot(dx, dy) || 1;
    this.inputs.set(id, { dx: clamp(dx / len, -1, 1), dy: clamp(dy / len, -1, 1) });
  }
  private rand(lo: number, hi: number) { return lo + this.rng() * (hi - lo); }
  private spawnOrb(id: number): Orb { return { id, x: this.rand(28, this.config.width - 28), y: this.rand(28, this.config.height - 28) }; }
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
          fresh.push({ tick: s.tick, kind: 'orb', playerId: p.id, detail: `${p.name} collected an orb (${p.score})` });
        }
      }
      for (const hz of s.hazards) {
        if (Math.hypot(hz.x - p.x, hz.y - p.y) < 24) {
          if (this.config.template === 'dodge') {
            p.alive = false;
            fresh.push({ tick: s.tick, kind: 'hit', playerId: p.id, detail: `${p.name} was caught by a hazard` });
          } else if ((this.tagCooldown.get(p.id) ?? 0) < s.tick) {
            p.score = Math.max(0, p.score - 1);
            this.tagCooldown.set(p.id, s.tick + 40);
            fresh.push({ tick: s.tick, kind: 'hit', playerId: p.id, detail: `${p.name} hit a hazard (-1)` });
          }
        }
      }
    }
    if (this.config.template === 'arena') {
      for (const a of s.players) for (const b of s.players) {
        if (a.id >= b.id || !a.alive || !b.alive) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) < 28 && (this.tagCooldown.get(a.id + b.id) ?? 0) < s.tick) {
          this.tagCooldown.set(a.id + b.id, s.tick + 30);
          const [winner, loser] = (this.inputs.get(a.id) || a.bot) && s.tick % 2 === 0 ? [a, b] : [b, a];
          winner.score++; loser.x = this.rand(40, this.config.width - 40); loser.y = this.rand(40, this.config.height - 40);
          fresh.push({ tick: s.tick, kind: 'tag', playerId: winner.id, detail: `${winner.name} tagged ${loser.name} (${winner.score})` });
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
      fresh.push({ tick: s.tick, kind: 'win', playerId: s.winnerId ?? undefined, detail: `${w?.name ?? 'Nobody'} wins ${w?.score ?? 0}` });
    }
    s.events.push(...fresh);
    return fresh;
  }
  snapshot(): GameState { return JSON.parse(JSON.stringify(this.state)) as GameState; }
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
export function makeJoinCode(rng: () => number = Math.random): string {
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 5 }, () => letters[Math.floor(rng() * letters.length)]).join('');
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
export function replayFromJson(json: string): Replay {
  const r = JSON.parse(json) as Replay;
  if (r.version !== 1 || !Array.isArray(r.frames) || !r.frames.length) throw new Error('Not a Game Arena replay.');
  r.config = defaultConfig(r.config);
  return r;
}
export function receiptMarkdown(r: MatchReceipt): string {
  return [`## Game Arena — ${r.template} (${THEMES[r.theme].label})`, '',
    `Winner: **${r.winner}** · lobby ${r.code} · ${r.ticks} ticks · state ${r.stateHash}`, '',
    ...r.scores.map((s, i) => `${i + 1}. ${s.name} — ${s.score}`)].join('\n');
}
