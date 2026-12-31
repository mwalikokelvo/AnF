// Synthetic acceptance surfaces for the computer-use executor: local
// fixture apps (calendar, mail draft, document, video timeline, a
// 2048-style grid) that respond to real click/type/key actions by
// coordinates, so each journey is walked as a genuine click-path with
// receipts — no live account, no mail sent, nothing leaves the install.
// The same executor drives the native Windows/Android backends.

import {
  ComputerUseExecutor, actionPayloadKey, type CuAction, type CuBackend, type CuReceipt, type SpeedReceipt,
} from './computer-use';

interface El { id: string; label: string; x: number; y: number; w: number; h: number }
const el = (id: string, label: string, x: number, y: number, w = 160, h = 36): El =>
  ({ id, label, x, y, w, h });
const centre = (e: El) => ({ x: e.x + e.w / 2, y: e.y + e.h / 2 });

abstract class FixtureApp implements CuBackend {
  abstract name: string;
  protected els: El[] = [];
  protected focused = '';
  protected abstract onClick(id: string): string;
  protected onType(_text: string): string { return 'typed'; }
  protected onDrag(_fromId: string, _toX: number, _toY: number): string { return 'dragged'; }
  protected hitAt(x: number, y: number): El | undefined {
    return this.els.find((e) => x >= e.x && x < e.x + e.w && y >= e.y && y < e.y + e.h);
  }
  protected onKey(_keys: string[]): string { return 'key'; }
  async perform(a: CuAction): Promise<string> {
    if (a.kind === 'click' || a.kind === 'double-click') {
      const hit = this.els.find((e) =>
        (a.x ?? -1) >= e.x && (a.x ?? -1) < e.x + e.w &&
        (a.y ?? -1) >= e.y && (a.y ?? -1) < e.y + e.h);
      if (!hit) throw new Error(`no control at ${a.x},${a.y} in ${this.name}`);
      this.focused = hit.id;
      return this.onClick(hit.id);
    }
    if (a.kind === 'drag') {
      const from = this.hitAt(a.x ?? -1, a.y ?? -1);
      if (!from) throw new Error(`no control at ${a.x},${a.y} in ${this.name}`);
      this.focused = from.id;
      return this.onDrag(from.id, a.toX ?? 0, a.toY ?? 0);
    }
    if (a.kind === 'move') return `pointer moved to ${a.x},${a.y}`;
    if (a.kind === 'type') return this.onType(a.text ?? '');
    if (a.kind === 'key') return this.onKey(a.keys ?? []);
    if (a.kind === 'scroll') return `scrolled ${a.dy ?? a.dx ?? 0}`;
    if (a.kind === 'navigate') return `focused ${a.target}`;
    throw new Error(`unsupported ${a.kind}`);
  }
  clickAction(id: string, label?: string): CuAction {
    const e = this.els.find((v) => v.id === id);
    if (!e) throw new Error(`fixture ${this.name} has no ${id}`);
    return { kind: 'click', app: this.name, label: label ?? e.label, ...centre(e) };
  }
}

export class CalendarFixture extends FixtureApp {
  name = 'Fixture Calendar';
  event = { title: 'Crit review', day: 'today' };
  private menuOpen = false;
  constructor() {
    super();
    this.els = [el('event', 'Crit review event', 40, 40, 220),
      el('move', 'Move to…', 40, 90), el('tomorrow', 'Tomorrow', 40, 140),
      el('save', 'Save', 40, 190)];
  }
  protected onClick(id: string): string {
    if (id === 'event') return `selected "${this.event.title}" (${this.event.day})`;
    if (id === 'move') { this.menuOpen = true; return 'move menu open'; }
    if (id === 'tomorrow') {
      if (!this.menuOpen) throw new Error('move menu is not open');
      this.event.day = 'tomorrow'; return 'day set to tomorrow (unsaved)';
    }
    if (id === 'save') return `saved: "${this.event.title}" is now ${this.event.day}`;
    return id;
  }
}

export class MailDraftFixture extends FixtureApp {
  name = 'Fixture Mail';
  draft = { to: '', subject: '', body: '' };
  sent = false;
  constructor() {
    super();
    this.els = [el('compose', 'Compose', 40, 40), el('to', 'To field', 40, 90, 320),
      el('subject', 'Subject field', 40, 140, 320), el('body', 'Body field', 40, 190, 320, 80),
      el('send', 'Send', 40, 290), el('close', 'Save draft and close', 220, 290, 200)];
  }
  protected onClick(id: string): string {
    if (id === 'send') { this.sent = true; return 'sent (fixture only)'; }
    if (id === 'close') return 'draft saved locally, not sent';
    return `focused ${id}`;
  }
  protected override onType(text: string): string {
    if (this.focused === 'to') this.draft.to += text;
    else if (this.focused === 'subject') this.draft.subject += text;
    else if (this.focused === 'body') this.draft.body += text;
    else throw new Error('no field focused');
    return `typed into ${this.focused}`;
  }
  protected override onKey(keys: string[]): string {
    // Select-all + retype is how a subject correction lands.
    if (keys.join('+') === 'ctrl+a' && this.focused === 'subject') {
      this.draft.subject = ''; return 'subject cleared for correction';
    }
    return `key ${keys.join('+')}`;
  }
}

export class DocFixture extends FixtureApp {
  name = 'Fixture Document';
  text = 'Quarterly notes';
  colour = 'black';
  private selected = false;
  constructor() {
    super();
    this.els = [el('text', 'Document text', 40, 40, 320, 60),
      el('colour-menu', 'Text colour menu', 40, 120), el('red', 'Red', 40, 170),
      el('apply', 'Apply', 40, 220)];
  }
  protected onClick(id: string): string {
    if (id === 'text') { this.selected = true; return 'text selected'; }
    if (id === 'colour-menu') return 'colour menu open';
    if (id === 'red') {
      if (!this.selected) throw new Error('nothing selected');
      this.colour = 'red'; return 'colour set to red (unapplied)';
    }
    if (id === 'apply') return `applied: text is ${this.colour}`;
    return id;
  }
}

export class TimelineFixture extends FixtureApp {
  name = 'Fixture Editor';
  clips = ['intro', 'harbour', 'whale', 'credits'];
  private picked = '';
  constructor() {
    super();
    this.els = [el('whale', 'Whale clip', 40, 40, 220), el('move-first', 'Move to start', 40, 90),
      el('preview', 'Preview', 40, 140), el('save', 'Save project', 40, 190)];
  }
  protected override onDrag(fromId: string, toX: number): string {
    if (fromId !== 'whale') throw new Error('only the whale clip is draggable here');
    if (toX > 160) return 'whale dropped mid-timeline; order unchanged';
    this.clips = ['whale', ...this.clips.filter((c) => c !== 'whale')];
    return `dragged whale to start; order now ${this.clips.join(', ')}`;
  }
  protected onClick(id: string): string {
    if (id === 'whale') { this.picked = 'whale'; return 'whale clip selected'; }
    if (id === 'move-first') {
      if (!this.picked) throw new Error('no clip selected');
      this.clips = [this.picked, ...this.clips.filter((c) => c !== this.picked)];
      return `order now ${this.clips.join(', ')}`;
    }
    if (id === 'preview') return `preview starts with ${this.clips[0]}`;
    if (id === 'save') return 'project saved locally';
    return id;
  }
}

/** Deterministic 2048-style grid: arrow keys slide/merge, spawn is seeded. */
export class Grid2048Fixture extends FixtureApp {
  name = 'Fixture 2048';
  grid = [2, 0, 0, 2, 0, 4, 0, 0, 0, 0, 2, 0, 4, 0, 0, 0];
  score = 0;
  moves = 0;
  private seed = 7;
  constructor() { super(); this.els = [el('board', 'Game board', 40, 40, 320, 320)]; }
  protected onClick(): string { return 'board focused'; }
  protected override onKey(keys: string[]): string {
    const dir = keys[0];
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(dir)) return `key ${dir}`;
    const before = this.grid.join(',');
    for (let line = 0; line < 4; line++) {
      const idx = [0, 1, 2, 3].map((i) =>
        dir === 'ArrowLeft' ? line * 4 + i
        : dir === 'ArrowRight' ? line * 4 + (3 - i)
        : dir === 'ArrowUp' ? i * 4 + line
        : (3 - i) * 4 + line);
      const vals = idx.map((i) => this.grid[i]).filter((v) => v > 0);
      const merged: number[] = [];
      for (let i = 0; i < vals.length; i++) {
        if (vals[i] === vals[i + 1]) { merged.push(vals[i] * 2); this.score += vals[i] * 2; i++; }
        else merged.push(vals[i]);
      }
      while (merged.length < 4) merged.push(0);
      idx.forEach((cell, i) => { this.grid[cell] = merged[i]; });
    }
    this.moves++;
    if (this.grid.join(',') !== before) {
      const empty = this.grid.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0);
      if (empty.length) {
        this.seed = (this.seed * 1103515245 + 12345) % 2147483648;
        this.grid[empty[this.seed % empty.length]] = this.seed % 5 === 0 ? 4 : 2;
      }
    }
    return `move ${this.moves} ${dir}, score ${this.score}`;
  }
  get maxTile(): number { return Math.max(...this.grid); }
}

export interface JourneyResult {
  id: string; title: string; outcome: string;
  receipts: CuReceipt[]; speed?: SpeedReceipt;
}

function grantedExecutor(backend: CuBackend): ComputerUseExecutor {
  const ex = new ComputerUseExecutor(backend);
  ex.setGrant({ app: backend.name, granted: true });
  // Synthetic fixture surfaces with known labels: the explicit session
  // auto-approve toggle is on here, exactly as a user would turn it on.
  // Risky labels (send/attach/download/save-as) still pause.
  ex.autoApproveUnknown = true;
  return ex;
}

const type = (app: string, label: string, text: string): CuAction =>
  ({ kind: 'type', app, label, text });
const key = (app: string, label: string, keys: string[]): CuAction =>
  ({ kind: 'key', app, label, keys });

export async function journeyCalendar(): Promise<JourneyResult> {
  const app = new CalendarFixture();
  const ex = grantedExecutor(app);
  const receipts = await ex.runPlan([
    app.clickAction('event'), app.clickAction('move'),
    app.clickAction('tomorrow'), app.clickAction('save'),
  ]);
  return { id: 'calendar', title: 'Calendar: move event to tomorrow',
    outcome: `"${app.event.title}" is now ${app.event.day}`, receipts };
}

export async function journeyMailDraft(): Promise<JourneyResult> {
  const app = new MailDraftFixture();
  const ex = grantedExecutor(app);
  const receipts = await ex.runPlan([
    app.clickAction('compose'),
    app.clickAction('to'), type(app.name, 'To field', 'andrew@example.com'),
    app.clickAction('subject'), type(app.name, 'Subject field', 'Draft subject'),
    app.clickAction('body'), type(app.name, 'Body field', 'Notes attached.'),
    // Mid-flight correction: select subject, retype it.
    app.clickAction('subject'), key(app.name, 'Select subject', ['ctrl', 'a']),
    type(app.name, 'Subject field', 'Corrected subject'),
    app.clickAction('close'),
  ]);
  // The risky step is proven separately: Send pauses, never runs unapproved.
  receipts.push(await ex.perform(app.clickAction('send')));
  return { id: 'mail-draft', title: 'Mail: draft with subject correction (no send)',
    outcome: `draft to ${app.draft.to}, subject "${app.draft.subject}", sent=${app.sent}`,
    receipts };
}

export async function journeyDocColour(): Promise<JourneyResult> {
  const app = new DocFixture();
  const ex = grantedExecutor(app);
  const receipts = await ex.runPlan([
    app.clickAction('text'), app.clickAction('colour-menu'),
    app.clickAction('red'), app.clickAction('apply'),
  ]);
  return { id: 'doc-colour', title: 'Document: text colour to red',
    outcome: `"${app.text}" is now ${app.colour}`, receipts };
}

export async function journeyTimeline(): Promise<JourneyResult> {
  const app = new TimelineFixture();
  const ex = grantedExecutor(app);
  const whale = app.clickAction('whale');
  const receipts = await ex.runPlan([
    whale,
    { kind: 'drag', app: app.name, label: 'Drag whale clip to start',
      x: whale.x, y: whale.y, toX: 60, toY: whale.y },
    app.clickAction('preview'), app.clickAction('save'),
  ]);
  return { id: 'timeline', title: 'Editor: whale clip first',
    outcome: `order ${app.clips.join(' → ')}`, receipts };
}

export async function journey2048(maxActions = 40, maxPerSec = 30): Promise<JourneyResult> {
  const app = new Grid2048Fixture();
  const ex = grantedExecutor(app);
  const receipts = await ex.runPlan([app.clickAction('board')]);
  const dirs = ['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp'];
  const speed = await ex.runLoop(
    (i) => key(app.name, `Move ${dirs[i % 4]}`, [dirs[i % 4]]),
    { maxActions, maxPerSec });
  receipts.push(...ex.receipts.slice(receipts.length));
  return { id: 'grid-2048', title: '2048-style fast loop (measured)',
    outcome: `${app.moves} moves, score ${app.score}, best tile ${app.maxTile}`,
    receipts, speed };
}

export class FileFixture extends FixtureApp {
  name = 'Fixture Files';
  attached = '';
  downloaded = false;
  private chosen = '';
  constructor() {
    super();
    this.els = [el('attach', 'Add a file', 40, 40), el('notes', 'notes.pdf', 40, 90),
      el('confirm-attach', 'Attach', 40, 140), el('download', 'Download report', 40, 190),
      el('save-as', 'Save as', 40, 240)];
  }
  protected onClick(id: string): string {
    if (id === 'attach') return 'file picker open';
    if (id === 'notes') { this.chosen = 'notes.pdf'; return 'notes.pdf chosen'; }
    if (id === 'confirm-attach') {
      if (!this.chosen) throw new Error('no file chosen');
      this.attached = this.chosen; return `attached ${this.attached} (fixture only)`;
    }
    if (id === 'download') { this.downloaded = true; return 'downloaded report (fixture only)'; }
    if (id === 'save-as') return 'saved a copy (fixture only)';
    return id;
  }
}

export async function journeyFileOps(): Promise<JourneyResult> {
  const app = new FileFixture();
  const ex = grantedExecutor(app);
  const receipts: CuReceipt[] = [];
  receipts.push(...await ex.runPlan([app.clickAction('attach'), app.clickAction('notes')]));
  // Attach/download/save-as are file ops: each pauses, runs only approved.
  for (const id of ['confirm-attach', 'download', 'save-as']) {
    receipts.push(await ex.perform(app.clickAction(id))); // paused-review
    const a = app.clickAction(id);
    receipts.push(await ex.perform(a, { approvedFor: actionPayloadKey(a) }));
  }
  return { id: 'file-ops', title: 'Files: attach/download/save-as, each paused then approved',
    outcome: `attached ${app.attached}, downloaded=${app.downloaded}`, receipts };
}

export async function runAllJourneys(): Promise<JourneyResult[]> {
  return [await journeyCalendar(), await journeyMailDraft(), await journeyDocColour(),
    await journeyTimeline(), await journeyFileOps(), await journey2048()];
}
