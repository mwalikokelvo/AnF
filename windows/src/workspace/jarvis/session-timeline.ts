/**
 * Session timeline replay for ears/vision debugging (Dec 23).
 *
 * Original design, learned as a pattern only: events live at entity paths
 * (/mic, /wake, /asr, /tts, /camera), each stamped on several independent
 * i64 timelines at once (wall clock ms, media ms since the mic opened, and
 * the conversation turn). A static entry (e.g. "/camera is not connected in
 * this session") holds at every cursor position; a temporal entry holds
 * from its stamp until a newer one on the same entity+kind replaces it.
 * One cursor drives the state, text and scalar views together, so scrubbing
 * back shows exactly what each sense last said at that moment.
 *
 * The blueprint (which panels exist, in what order, showing which entities)
 * is separate data from the recording: re-laying-out the replay never
 * touches the recorded entries.
 *
 * In memory only, capped, nothing persisted and nothing leaves the device.
 * Heard text is capped and redacted by the caller the same way the HUD is.
 */

export const ENTITY_PATHS = ['/mic', '/wake', '/asr', '/tts', '/camera'] as const;
export type EntityPath = (typeof ENTITY_PATHS)[number];

export const TIMELINES = ['wall', 'media', 'turn'] as const;
export type TimelineName = (typeof TIMELINES)[number];

export type EntryKind = 'state' | 'text' | 'scalar';

export interface TimelineEntry {
  entity: EntityPath;
  kind: EntryKind;
  /** state/text carry a short string; scalar carries a finite number. */
  value: string | number;
  /** Static entries hold at every cursor; temporal ones carry i64 stamps. */
  isStatic: boolean;
  /** i64 stamps per timeline (bigint: wall ms and media ms never lose bits). */
  times: Partial<Record<TimelineName, bigint>>;
  /** Insertion order; breaks ties between entries sharing a stamp. */
  seq: number;
}

export const MAX_ENTRIES = 2000;
export const MAX_TEXT = 500;

const I64_MIN = -(2n ** 63n);
const I64_MAX = 2n ** 63n - 1n;

function checkEntity(entity: string): asserts entity is EntityPath {
  if (!(ENTITY_PATHS as readonly string[]).includes(entity)) {
    throw new Error(`unknown entity path: ${entity}`);
  }
}

function checkStamp(timeline: TimelineName, value: bigint): void {
  if (typeof value !== 'bigint' || value < I64_MIN || value > I64_MAX) {
    throw new Error(`${timeline} stamp is not an i64: ${String(value)}`);
  }
}

export class SessionTimeline {
  private entries: TimelineEntry[] = [];
  private seq = 0;
  private readonly cap: number;

  constructor(cap = MAX_ENTRIES) {
    this.cap = Math.max(10, cap);
  }

  get size(): number {
    return this.entries.length;
  }

  /** Record a temporal entry stamped on one or more timelines at once. */
  log(
    entity: EntityPath,
    kind: EntryKind,
    value: string | number,
    times: Partial<Record<TimelineName, bigint>>,
  ): TimelineEntry {
    checkEntity(entity);
    const stamps = Object.entries(times) as [TimelineName, bigint][];
    if (stamps.length === 0) throw new Error('temporal entry needs at least one timeline stamp');
    for (const [name, v] of stamps) {
      if (!(TIMELINES as readonly string[]).includes(name)) throw new Error(`unknown timeline: ${name}`);
      checkStamp(name, v);
    }
    // Interim ASR repeats itself; a consecutive identical state/text adds
    // no replay information and would churn the panel on every partial.
    const last = this.entries[this.entries.length - 1];
    // Same turn only: a final transcript equal to its interim is a new
    // turn's event and must keep its own stamps.
    if (kind !== 'scalar' && last && !last.isStatic && last.entity === entity
      && last.kind === kind && last.value === String(value).slice(0, MAX_TEXT)
      && last.times.turn === times.turn) return last;
    return this.push(entity, kind, value, false, { ...times });
  }

  /** Record a fact that holds for the whole session, at every cursor. */
  logStatic(entity: EntityPath, kind: EntryKind, value: string | number): TimelineEntry {
    checkEntity(entity);
    // A newer static fact for the same entity+kind replaces the older one.
    this.entries = this.entries.filter((e) => !(e.isStatic && e.entity === entity && e.kind === kind));
    return this.push(entity, kind, value, true, {});
  }

  private push(
    entity: EntityPath, kind: EntryKind, value: string | number,
    isStatic: boolean, times: Partial<Record<TimelineName, bigint>>,
  ): TimelineEntry {
    let v = value;
    if (kind === 'scalar') {
      if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('scalar value must be a finite number');
    } else {
      v = String(v).slice(0, MAX_TEXT);
    }
    const entry: TimelineEntry = { entity, kind, value: v, isStatic, times, seq: this.seq++ };
    this.entries.push(entry);
    // Cap: drop oldest superseded temporal entries first. The newest entry
    // per entity+kind is the held state/text/scalar — evicting it would
    // fabricate a change (mic falling back to static 'off' while still on),
    // so held entries and static facts always survive.
    while (this.entries.length > this.cap) {
      const held = new Set<number>();
      const seen = new Set<string>();
      for (let j = this.entries.length - 1; j >= 0; j--) {
        const e = this.entries[j];
        if (e.isStatic) continue;
        const key = `${e.entity}:${e.kind}`;
        if (!seen.has(key)) { seen.add(key); held.add(e.seq); }
      }
      const i = this.entries.findIndex((e) => !e.isStatic && !held.has(e.seq));
      if (i < 0) break;
      this.entries.splice(i, 1);
    }
    return entry;
  }

  /** Erase the recorded session; static facts about the session remain true. */
  clear(): void {
    this.entries = this.entries.filter((e) => e.isStatic);
  }

  /** Sorted unique event stamps on one timeline: the stops Play/step visit. */
  eventStamps(timeline: TimelineName): bigint[] {
    const stamps = new Set<bigint>();
    for (const e of this.entries) {
      const t = e.times[timeline];
      if (!e.isStatic && t !== undefined) stamps.add(t);
    }
    return [...stamps].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  }

  /** Earliest/latest stamp present on a timeline, or null when empty. */
  bounds(timeline: TimelineName): { min: bigint; max: bigint } | null {
    let min: bigint | null = null;
    let max: bigint | null = null;
    for (const e of this.entries) {
      const t = e.times[timeline];
      if (t === undefined) continue;
      if (min === null || t < min) min = t;
      if (max === null || t > max) max = t;
    }
    return min === null || max === null ? null : { min, max };
  }

  /**
   * Latest entry of one kind at an entity as of the cursor on one timeline.
   * Static entries hold at every cursor but lose to any temporal entry that
   * is already in effect; entries without a stamp on this timeline are
   * invisible to it (a turn-only fact does not leak into wall-clock replay).
   */
  latestAt(entity: EntityPath, kind: EntryKind, timeline: TimelineName, cursor: bigint): TimelineEntry | null {
    checkEntity(entity);
    checkStamp(timeline, cursor);
    let best: TimelineEntry | null = null;
    let bestStamp: bigint | null = null;
    for (const e of this.entries) {
      if (e.entity !== entity || e.kind !== kind) continue;
      if (e.isStatic) {
        if (best === null) best = e;
        continue;
      }
      const t = e.times[timeline];
      if (t === undefined || t > cursor) continue;
      if (bestStamp === null || t > bestStamp || (t === bestStamp && best !== null && e.seq > best.seq)) {
        best = e;
        bestStamp = t;
      }
    }
    return best;
  }

  /** Temporal entries on one timeline inside [from, to], in stamp order. */
  range(timeline: TimelineName, from: bigint, to: bigint, entity?: EntityPath): TimelineEntry[] {
    checkStamp(timeline, from);
    checkStamp(timeline, to);
    if (entity !== undefined) checkEntity(entity);
    if (from > to) return [];
    return this.entries
      .filter((e) => {
        if (e.isStatic || (entity !== undefined && e.entity !== entity)) return false;
        const t = e.times[timeline];
        return t !== undefined && t >= from && t <= to;
      })
      .sort((a, b) => {
        const ta = a.times[timeline]!;
        const tb = b.times[timeline]!;
        return ta < tb ? -1 : ta > tb ? 1 : a.seq - b.seq;
      });
  }

  /** One cursor, every entity, every kind: the whole replay frame. */
  snapshotAt(timeline: TimelineName, cursor: bigint): Record<EntityPath, Partial<Record<EntryKind, TimelineEntry>>> {
    const out = {} as Record<EntityPath, Partial<Record<EntryKind, TimelineEntry>>>;
    for (const entity of ENTITY_PATHS) {
      const cell: Partial<Record<EntryKind, TimelineEntry>> = {};
      for (const kind of ['state', 'text', 'scalar'] as EntryKind[]) {
        const e = this.latestAt(entity, kind, timeline, cursor);
        if (e) cell[kind] = e;
      }
      out[entity] = cell;
    }
    return out;
  }
}

/** Layout is data, kept apart from the recording it displays. */
export interface BlueprintPanel {
  title: string;
  kind: EntryKind;
  entities: EntityPath[];
}
export interface Blueprint {
  panels: BlueprintPanel[];
}

export const SESSION_BLUEPRINT: Blueprint = {
  panels: [
    { title: 'State', kind: 'state', entities: ['/mic', '/wake', '/asr', '/tts', '/camera'] },
    { title: 'Text entries (may be partial)', kind: 'text', entities: ['/asr', '/tts', '/wake'] },
    { title: 'Numbers', kind: 'scalar', entities: ['/asr', '/tts'] },
  ],
};

export interface BlueprintRow {
  entity: EntityPath;
  value: string | number | null;
  isStatic: boolean;
}
export interface BlueprintView {
  title: string;
  kind: EntryKind;
  rows: BlueprintRow[];
}

/** Project one snapshot through a blueprint; the recording is not mutated. */
export function applyBlueprint(
  snapshot: Record<EntityPath, Partial<Record<EntryKind, TimelineEntry>>>,
  blueprint: Blueprint = SESSION_BLUEPRINT,
): BlueprintView[] {
  return blueprint.panels.map((panel) => ({
    title: panel.title,
    kind: panel.kind,
    rows: panel.entities.map((entity) => {
      const e = snapshot[entity]?.[panel.kind];
      return { entity, value: e ? e.value : null, isStatic: e?.isStatic ?? false };
    }),
  }));
}

/**
 * Wall/media/turn stamps for "now": wall is epoch ms, media is ms since the
 * session opened (monotonic, so a clock change cannot reorder replay), turn
 * is the conversation turn counter.
 */
export class SessionClock {
  private readonly openedAt: number;
  private turnCount = 0;

  constructor(now: () => number = () => Date.now(), private readonly mono: () => number = () => performance.now()) {
    this.nowFn = now;
    this.openedAt = mono();
  }
  private readonly nowFn: () => number;

  nextTurn(): number {
    return ++this.turnCount;
  }

  get turn(): number {
    return this.turnCount;
  }

  stamps(): Record<TimelineName, bigint> {
    return {
      wall: BigInt(Math.trunc(this.nowFn())),
      media: BigInt(Math.max(0, Math.trunc(this.mono() - this.openedAt))),
      turn: BigInt(this.turnCount),
    };
  }
}

/**
 * Replay panel for the command desk: one cursor drives the blueprint's
 * state/text/scalar panels and the event list together, on whichever of the
 * wall/media/turn timelines is chosen. "Live" pins the cursor to the newest
 * stamp; scrubbing, stepping event-to-event, or Play unpins it. Clear erases
 * the recorded session (static facts remain). Camera is a static fact here:
 * this desk session has no camera feed, so there is no vision to replay.
 */
export function createSessionReplayPanel(
  timeline: SessionTimeline,
): { root: HTMLElement; refresh: () => void; destroy: () => void } {
  const root = document.createElement('section');
  root.className = 'jarvis-action-card session-replay';
  root.setAttribute('aria-label', 'Session timeline replay');

  const header = document.createElement('div');
  header.className = 'jarvis-panel-header';
  const title = document.createElement('h3');
  title.className = 'jarvis-panel-title';
  title.textContent = 'Session timeline (retained entries)';
  header.append(title);

  const note = document.createElement('p');
  note.className = 'jarvis-action-empty';
  note.textContent = 'This session only, in memory, never sent anywhere. This is a bounded display '
    + 'of retained entries; text may be partial, incomplete or unspoken. Missing entries are not proof '
    + 'nothing happened. Camera has no feed in this desk session; /camera is a static fact, not '
    + 'vision replay. Clear removes retained session events; static facts remain.';

  const controls = document.createElement('div');
  const timelineSel = document.createElement('select');
  timelineSel.setAttribute('aria-label', 'Replay timeline');
  for (const [value, label] of [['media', 'Media time'], ['wall', 'Wall clock'], ['turn', 'Turn']] as const) {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    timelineSel.appendChild(opt);
  }
  const mkBtn = (label: string) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'jarvis-btn-dim';
    b.textContent = label;
    return b;
  };
  const prevBtn = mkBtn('Previous event');
  const playBtn = mkBtn('Play');
  const nextBtn = mkBtn('Next event');
  const liveBtn = mkBtn('Back to live');
  const clearBtn = mkBtn('Clear session replay');
  controls.append(timelineSel, prevBtn, playBtn, nextBtn, liveBtn, clearBtn);

  const cursor = document.createElement('input');
  cursor.type = 'range';
  cursor.min = '0';
  cursor.max = '0';
  cursor.step = '1';
  cursor.value = '0';
  cursor.setAttribute('aria-label', 'Replay cursor');
  cursor.style.width = '100%';

  const readout = document.createElement('p');
  readout.className = 'jarvis-action-meta';
  readout.setAttribute('role', 'status');

  const panels = document.createElement('div');
  panels.style.display = 'grid';
  panels.style.gridTemplateColumns = 'repeat(auto-fit, minmax(180px, 1fr))';
  panels.style.gap = '10px';

  const eventsTitle = document.createElement('h4');
  eventsTitle.className = 'jarvis-panel-title';
  eventsTitle.textContent = 'Events at or before cursor';
  const events = document.createElement('ul');
  events.className = 'jarvis-action-list session-replay-events';

  let name: TimelineName = 'media';
  let pinned = true;
  let timer: ReturnType<typeof setInterval> | undefined;

  const format = (at: bigint): string => name === 'wall'
    ? new Date(Number(at)).toISOString()
    : name === 'turn' ? `turn ${at.toString()}` : `media ${at.toString()} ms`;
  const cursorAt = (): bigint => BigInt(Math.trunc(Number(cursor.value) || 0));

  function stopPlay(): void {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
    playBtn.textContent = 'Play';
  }

  function render(): void {
    const b = timeline.bounds(name);
    cursor.min = b ? String(b.min) : '0';
    cursor.max = b ? String(b.max) : '0';
    if (pinned && b) cursor.value = String(b.max);
    if (b && cursorAt() < b.min) cursor.value = String(b.min);
    if (b && cursorAt() > b.max) cursor.value = String(b.max);
    const at = b ? cursorAt() : 0n;
    readout.textContent = b
      ? `${pinned ? 'Live' : 'Scrubbing'} · ${format(at)} of ${format(b.max)} · ${timeline.size} entries`
      : 'No retained events on this timeline.';
    const views = applyBlueprint(timeline.snapshotAt(name, at));
    panels.replaceChildren(...views.map((view) => {
      const box = document.createElement('div');
      const h = document.createElement('h4');
      h.className = 'jarvis-panel-title';
      h.textContent = view.title;
      const list = document.createElement('ul');
      list.className = 'jarvis-action-list';
      for (const row of view.rows) {
        const li = document.createElement('li');
        li.className = 'jarvis-action-item';
        const rowName = document.createElement('span');
        rowName.className = 'jarvis-action-name';
        rowName.textContent = row.entity;
        const val = document.createElement('span');
        val.className = 'jarvis-action-req';
        val.textContent = row.value === null ? 'No retained entry' : `${String(row.value)}${row.isStatic ? ' (static)' : ''}`;
        li.append(rowName, val);
        list.appendChild(li);
      }
      box.append(h, list);
      return box;
    }));
    const shown = b ? timeline.range(name, b.min, at).slice(-12) : [];
    events.replaceChildren(...shown.map((e) => {
      const li = document.createElement('li');
      li.className = 'jarvis-action-item';
      li.textContent = `${e.entity} ${e.kind} ${String(e.value)} @ ${format(e.times[name] ?? at)}`;
      return li;
    }));
  }

  function step(dir: 1 | -1): void {
    const stamps = timeline.eventStamps(name);
    const at = cursorAt();
    const target = dir > 0
      ? stamps.find((t) => t > at)
      : [...stamps].reverse().find((t) => t < at);
    if (target === undefined) return;
    cursor.value = String(target);
    const b = timeline.bounds(name);
    pinned = b !== null && target >= b.max;
    render();
  }

  cursor.addEventListener('input', () => {
    stopPlay();
    const b = timeline.bounds(name);
    pinned = b !== null && cursorAt() >= b.max;
    render();
  });
  timelineSel.addEventListener('change', () => {
    stopPlay();
    name = timelineSel.value as TimelineName;
    pinned = true;
    render();
  });
  prevBtn.addEventListener('click', () => { stopPlay(); step(-1); });
  nextBtn.addEventListener('click', () => { stopPlay(); step(1); });
  liveBtn.addEventListener('click', () => { stopPlay(); pinned = true; render(); });
  clearBtn.addEventListener('click', () => {
    stopPlay();
    timeline.clear();
    pinned = true;
    render();
  });
  playBtn.addEventListener('click', () => {
    if (timer !== undefined) { stopPlay(); render(); return; }
    const b = timeline.bounds(name);
    if (!b) return;
    pinned = false;
    if (cursorAt() >= b.max) cursor.value = String(b.min);
    playBtn.textContent = 'Pause';
    render();
    timer = setInterval(() => {
      const before = cursor.value;
      step(1);
      if (cursor.value === before || pinned) { stopPlay(); render(); }
    }, 700);
  });

  root.append(header, note, controls, cursor, readout, panels, eventsTitle, events);
  render();
  return { root, refresh: render, destroy: stopPlay };
}
