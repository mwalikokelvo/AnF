/**
 * Local support inbox (Chatwoot-style, not connected to Chatwoot).
 * Offline-first thread triage, feedback capture, conversation
 * archiving, and 1-click Markdown export over conversations the user
 * creates on this device. A fresh install starts empty — no example
 * conversations are seeded as if they were real support threads.
 * A stored thread matching an older build's example is ambiguous
 * (it may have been edited and reverted), so it is preserved and
 * labelled, never automatically deleted; only the user deletes it.
 */

export type ConversationStatus = 'open' | 'pending' | 'resolved';
export type ChannelType = 'community' | 'feedback' | 'support' | 'reader-note';

export interface ChatMessage {
  id: string;
  sender: 'contact' | 'agent' | 'system';
  senderName: string;
  text: string;
  timestamp: string;
}

export interface ChatwootConversation {
  id: string;
  contactName: string;
  contactEmail?: string;
  channel: ChannelType;
  status: ConversationStatus;
  subject: string;
  createdAt: string;
  updatedAt: string;
  tags: string[];
  messages: ChatMessage[];
}

const STORAGE_KEY = 'anf-chatwoot-inbox-data';

/** Example threads from older builds; never seeded, only recognised so
 * stored copies matching them can be labelled. A match does not prove
 * a thread is untouched, so it is never removed automatically. */
export const EXAMPLE_CONVERSATIONS: readonly ChatwootConversation[] = [
  {
    id: 'cw-101',
    contactName: 'Elena Rostova',
    contactEmail: 'elena@example.org',
    channel: 'community',
    status: 'open',
    subject: 'Request: Offline podcast chapter support',
    createdAt: '2026-11-08T07:15:00Z',
    updatedAt: '2026-11-08T07:15:00Z',
    tags: ['podcasting', 'feature-request'],
    messages: [
      {
        id: 'msg-1',
        sender: 'contact',
        senderName: 'Elena Rostova',
        text: 'Does AnF parse the new Podcasting 2.0 chapter markers in RSS enclosures?',
        timestamp: '2026-11-08T07:15:00Z',
      },
    ],
  },
  {
    id: 'cw-102',
    contactName: 'Marcus Vance',
    contactEmail: 'marcus@example.org',
    channel: 'feedback',
    status: 'resolved',
    subject: 'Feedback: Click-free crossfade audio playback',
    createdAt: '2026-11-07T18:30:00Z',
    updatedAt: '2026-11-07T19:00:00Z',
    tags: ['audio', 'appreciation'],
    messages: [
      {
        id: 'msg-2',
        sender: 'contact',
        senderName: 'Marcus Vance',
        text: 'The Web Audio GainNode crossfade transitions between songs sound fantastic!',
        timestamp: '2026-11-07T18:30:00Z',
      },
      {
        id: 'msg-3',
        sender: 'agent',
        senderName: 'AnF Team',
        text: 'Thank you Marcus! We implemented sample-accurate gain automation to ensure zero pops.',
        timestamp: '2026-11-07T19:00:00Z',
      },
    ],
  },
];

/** 'unreadable' is not fresh-empty: stored threads exist (or may exist)
 * but could not be read/parsed, so writes stay blocked rather than
 * overwriting them. 'session-only' means no storage exists at all. */
export type InboxStorageState = 'ready' | 'unreadable' | 'session-only';

function isStoredConversation(c: unknown): boolean {
  if (!c || typeof c !== 'object') return false;
  const convo = c as Record<string, unknown>;
  return typeof convo.id === 'string' && !!convo.id && typeof convo.subject === 'string'
    && typeof convo.contactName === 'string'
    && ['open', 'pending', 'resolved'].includes(convo.status as string)
    && ['community', 'feedback', 'support', 'reader-note'].includes(convo.channel as string)
    && typeof convo.createdAt === 'string' && typeof convo.updatedAt === 'string'
    && (convo.contactEmail === undefined || typeof convo.contactEmail === 'string')
    && Array.isArray(convo.tags) && convo.tags.every((t) => typeof t === 'string')
    && Array.isArray(convo.messages)
    && convo.messages.every((m) => !!m && typeof m === 'object'
      && typeof (m as Record<string, unknown>).id === 'string'
      && ['contact', 'agent', 'system'].includes((m as Record<string, unknown>).sender as string)
      && typeof (m as Record<string, unknown>).senderName === 'string'
      && typeof (m as Record<string, unknown>).text === 'string'
      && typeof (m as Record<string, unknown>).timestamp === 'string');
}

export class ChatwootInboxManager {
  private conversations: ChatwootConversation[] = [];
  private state: InboxStorageState = 'ready';
  private error: string | null = null;
  /** Exact stored payload last read/written; a change at write time
   * means another tab/manager saved first — adopt theirs, refuse. */
  private lastSeenRaw: string | null = null;

  constructor() {
    this.adopt(this.readStored());
  }

  get storageState(): InboxStorageState { return this.state; }
  get storageError(): string | null { return this.error; }

  private readStored(): { state: InboxStorageState; conversations: ChatwootConversation[]; error: string | null; raw: string | null } {
    let storage: Storage | undefined;
    try { storage = typeof localStorage === 'undefined' ? undefined : localStorage; }
    catch {
      return { state: 'unreadable', conversations: [], raw: null, error: 'Saved inbox storage could not be accessed, so changes are blocked rather than overwriting it.' };
    }
    if (!storage) {
      return { state: 'session-only', conversations: [], raw: null, error: 'Inbox storage is unavailable here; threads last only for this session and are not saved.' };
    }
    let raw: string | null;
    try { raw = storage.getItem(STORAGE_KEY); }
    catch {
      return { state: 'unreadable', conversations: [], raw: null, error: 'Your saved threads could not be read, so changes are blocked rather than overwriting them. Nothing was deleted.' };
    }
    if (raw === null) return { state: 'ready', conversations: [], raw: null, error: null }; // fresh: empty, nothing seeded
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.every(isStoredConversation)) {
        // Preserve every stored thread, including one matching an
        // older example: content alone cannot prove it was never
        // edited and reverted. Such threads are labelled in the
        // UI/export; deletion is the user's explicit action.
        return { state: 'ready', conversations: parsed, raw, error: null };
      }
    } catch { /* corrupt: fall through to unreadable, never overwrite */ }
    return { state: 'unreadable', conversations: [], raw, error: 'Your saved threads could not be read (their stored data is damaged or in an unknown shape), so changes are blocked rather than overwriting them. Nothing was deleted.' };
  }

  private adopt(read: ReturnType<ChatwootInboxManager['readStored']>): void {
    this.state = read.state;
    this.conversations = read.conversations;
    this.error = read.error;
    this.lastSeenRaw = read.raw;
  }

  private storageUnchanged(): boolean {
    if (this.state === 'session-only') return true;
    let raw: string | null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch {
      this.state = 'unreadable';
      this.error = 'Your saved threads could not be read, so changes are blocked rather than overwriting them. Nothing was deleted.';
      return false;
    }
    if (raw === this.lastSeenRaw) return true;
    const read = this.readStored();
    if (read.state !== 'ready') {
      // A failed adoption read is not an authoritative empty snapshot.
      // Keep the last known visible records and block further writes.
      this.state = 'unreadable';
      this.error = read.error;
      return false;
    }
    this.adopt(read);
    this.error = 'Your inbox changed elsewhere (another tab or window), so this change was not kept and the saved threads are shown instead. Try again.';
    return false;
  }

  /** Re-read after a failed load. Adopts the stored threads only when
   * the read now succeeds; a still-failing read leaves storage untouched. */
  retryLoad(): boolean {
    if (this.state !== 'unreadable') return true;
    const read = this.readStored();
    if (read.state !== 'ready') { this.error = read.error; return false; }
    this.adopt(read);
    return true;
  }

  /** Commit a mutation already applied. On a refused write the previous
   * threads are restored, so the visible state never claims a change
   * that reopening would undo. Session-only inboxes commit in memory
   * (storageError says they are not saved). */
  private commit(snapshot: ChatwootConversation[]): boolean {
    if (this.state === 'session-only') return true;
    // Hide the tentative mutation until the freshness check and write
    // succeed. A healthy conflicting read may adopt a newer snapshot.
    const candidate = this.conversations;
    this.conversations = snapshot;
    if (!this.storageUnchanged()) return false;
    const raw = JSON.stringify(candidate);
    try {
      localStorage.setItem(STORAGE_KEY, raw);
      this.lastSeenRaw = raw;
      this.conversations = candidate;
    } catch {
      this.error = 'The inbox could not be saved on this device, so the change was not kept. Your previous threads are unchanged.';
      return false;
    }
    if (this.state === 'ready') this.error = null;
    return true;
  }

  listConversations(filterStatus?: ConversationStatus): ChatwootConversation[] {
    return structuredClone(filterStatus
      ? this.conversations.filter(c => c.status === filterStatus)
      : this.conversations);
  }

  getConversation(id: string): ChatwootConversation | undefined {
    const found = this.conversations.find(c => c.id === id);
    return found ? structuredClone(found) : undefined;
  }

  private freshId(prefix: string): string {
    let id = '';
    do {
      const rand = typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
      id = prefix + rand;
    } while (this.conversations.some((c) => c.id === id
      || c.messages.some((m) => m.id === id)));
    return id;
  }

  createConversation(data: {
    contactName: string;
    contactEmail?: string;
    channel?: ChannelType;
    subject: string;
    initialMessage: string;
    tags?: string[];
  }): ChatwootConversation {
    // Throws when saved threads are unreadable or the write is refused;
    // the new thread is not kept in either case, and unread stored
    // threads are never overwritten by it.
    if (!this.retryLoad()) throw new Error(this.error ?? 'Saved threads could not be read; thread not created.');
    if (!data.contactName?.trim() || !data.subject?.trim() || !data.initialMessage?.trim()) {
      throw new Error('A thread needs a contact name, subject and first message; nothing was created.');
    }
    if (data.channel && !['community', 'feedback', 'support', 'reader-note'].includes(data.channel)) {
      throw new Error('Unknown channel; thread not created.');
    }
    if (data.contactEmail?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contactEmail.trim())) {
      throw new Error('That contact email does not look complete, or leave it empty; thread not created.');
    }
    const snapshot = structuredClone(this.conversations);
    const now = new Date().toISOString();
    const convo: ChatwootConversation = {
      id: this.freshId('cw-'),
      contactName: data.contactName.trim(),
      contactEmail: data.contactEmail?.trim(),
      channel: data.channel || 'community',
      status: 'open',
      subject: data.subject.trim(),
      createdAt: now,
      updatedAt: now,
      tags: data.tags || [],
      messages: [
        {
          id: this.freshId('msg-'),
          sender: 'contact',
          senderName: data.contactName.trim(),
          text: data.initialMessage.trim(),
          timestamp: now,
        },
      ],
    };
    this.conversations.unshift(convo);
    if (!this.commit(snapshot)) throw new Error(this.error ?? 'Thread could not be saved; it was not kept.');
    return structuredClone(convo);
  }

  /** Append a reply to the local thread only. Not connected: nothing
   * is sent to the contact. Throws when the reply could not be saved;
   * the thread is then unchanged. */
  replyToConversation(convoId: string, text: string, agentName = 'Me (local note)'): ChatMessage {
    if (!this.retryLoad()) throw new Error(this.error ?? 'Saved threads could not be read; reply not kept.');
    if (!text.trim()) throw new Error('Type a reply first; nothing was kept or sent.');
    const convo = this.conversations.find(c => c.id === convoId);
    if (!convo) throw Error(`Conversation ${convoId} not found.`);
    const snapshot = structuredClone(this.conversations);
    const now = new Date().toISOString();
    const msg: ChatMessage = {
      id: this.freshId('msg-'),
      sender: 'agent',
      senderName: agentName,
      text: text.trim(),
      timestamp: now,
    };
    convo.messages.push(msg);
    convo.updatedAt = now;
    if (convo.status === 'open') {
      convo.status = 'pending';
    }
    if (!this.commit(snapshot)) throw new Error(this.error ?? 'Reply could not be saved; it was not kept.');
    return structuredClone(msg);
  }

  /** True only when the status change actually persisted (or the inbox
   * is session-only); a refused write restores the previous status. */
  updateStatus(convoId: string, status: ConversationStatus): boolean {
    if (!this.retryLoad()) return false;
    if (!['open', 'pending', 'resolved'].includes(status)) return false;
    const convo = this.conversations.find(c => c.id === convoId);
    if (!convo) throw Error(`Conversation ${convoId} not found.`);
    const snapshot = structuredClone(this.conversations);
    convo.status = status;
    convo.updatedAt = new Date().toISOString();
    return this.commit(snapshot);
  }

  /** Delete only on the user's explicit action. Returns false when no
   * such thread exists or the deletion could not be saved (the thread
   * is then restored); nothing is deleted automatically. */
  deleteConversation(convoId: string): boolean {
    if (!this.retryLoad()) return false;
    const idx = this.conversations.findIndex(c => c.id === convoId);
    if (idx < 0) return false;
    const snapshot = structuredClone(this.conversations);
    this.conversations = this.conversations.filter((_, i) => i !== idx);
    return this.commit(snapshot);
  }

  exportToMarkdown(convoId: string): string {
    const convo = this.conversations.find(c => c.id === convoId);
    if (!convo) throw Error(`Conversation ${convoId} not found.`);
    // YAML values are JSON-quoted and headings single-line: a subject
    // or contact must never inject frontmatter fields or fake sections.
    const q = (v: string) => JSON.stringify(String(v ?? ''));
    const one = (v: string) => String(v ?? '').replace(/\r?\n/g, ' ').trim();
    const tags = convo.tags.length
      ? `\n${convo.tags.map((t) => `  - ${q(t)}`).join('\n')}`
      : ' []';
    return `---
title: ${q(`Local support thread · ${one(convo.subject)}`)}
type: support-thread
id: ${q(convo.id)}
channel: ${q(convo.channel)}
status: ${q(convo.status)}
contact: ${q(one(convo.contactName))}
tags:${tags}
---

# ${one(convo.subject)}

> **Contact:** ${one(convo.contactName)}${convo.contactEmail ? ` <${one(convo.contactEmail)}>` : ''}  
> **Channel:** \`${one(convo.channel)}\` · **Status:** \`${one(convo.status).toUpperCase()}\`  
> **Updated:** ${one(convo.updatedAt)}
${matchesExampleConversation(convo) ? '> **Note:** Matches an example thread from an older build — kept, not deleted. Delete it yourself if it is not yours.\n' : ''}
## Transcript

${convo.messages.map(m => `### ${one(m.senderName)} (${one(m.sender)}) · *${one(m.timestamp)}*\n${m.text}\n`).join('\n')}
`;
  }
}

/** True when a thread exactly matches an example thread older
 * builds seeded. This does NOT prove it is untouched: a thread
 * edited and then returned to its original fields also matches.
 * Provenance is ambiguous — use this only to label the thread,
 * never to delete or drop it from persisted data. */
export function matchesExampleConversation(c: ChatwootConversation): boolean {
  const seed = EXAMPLE_CONVERSATIONS.find((e) => e.id === c?.id);
  return !!seed && canonical(c) === canonical(seed);
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'undefined';
}

/** @deprecated Misleading name: a match does not prove untouched. Use matchesExampleConversation; label only, never delete on it. */
export const isUntouchedExample = matchesExampleConversation;

/** @deprecated Examples are never seeded now; kept for older imports. */
export const INITIAL_CONVERSATIONS = EXAMPLE_CONVERSATIONS;
