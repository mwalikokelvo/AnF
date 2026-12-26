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

export class ChatwootInboxManager {
  private conversations: ChatwootConversation[] = [];

  constructor() {
    this.hydrate();
  }

  private hydrate(): void {
    try {
      if (typeof localStorage === 'undefined') {
        this.conversations = [];
        return;
      }
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      // Preserve every stored thread, including one matching an
      // older example: content alone cannot prove it was never
      // edited and reverted. Such threads are labelled in the
      // UI/export; deletion is the user's explicit action.
      this.conversations = Array.isArray(parsed) ? parsed : [];
    } catch {
      this.conversations = [];
    }
  }

  private persist(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.conversations));
    } catch {
      // Storage quota or unavailable
    }
  }

  listConversations(filterStatus?: ConversationStatus): ChatwootConversation[] {
    if (!filterStatus) return [...this.conversations];
    return this.conversations.filter(c => c.status === filterStatus);
  }

  getConversation(id: string): ChatwootConversation | undefined {
    return this.conversations.find(c => c.id === id);
  }

  createConversation(data: {
    contactName: string;
    contactEmail?: string;
    channel?: ChannelType;
    subject: string;
    initialMessage: string;
    tags?: string[];
  }): ChatwootConversation {
    const now = new Date().toISOString();
    const convo: ChatwootConversation = {
      id: 'cw-' + crypto.randomUUID().slice(0, 8),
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
          id: 'msg-' + crypto.randomUUID().slice(0, 8),
          sender: 'contact',
          senderName: data.contactName.trim(),
          text: data.initialMessage.trim(),
          timestamp: now,
        },
      ],
    };
    this.conversations.unshift(convo);
    this.persist();
    return convo;
  }

  /** Append a reply to the local thread only. Not connected: nothing
   * is sent to the contact. */
  replyToConversation(convoId: string, text: string, agentName = 'Me (local note)'): ChatMessage {
    const convo = this.getConversation(convoId);
    if (!convo) throw Error(`Conversation ${convoId} not found.`);
    const now = new Date().toISOString();
    const msg: ChatMessage = {
      id: 'msg-' + crypto.randomUUID().slice(0, 8),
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
    this.persist();
    return msg;
  }

  updateStatus(convoId: string, status: ConversationStatus): void {
    const convo = this.getConversation(convoId);
    if (!convo) throw Error(`Conversation ${convoId} not found.`);
    convo.status = status;
    convo.updatedAt = new Date().toISOString();
    this.persist();
  }

  /** Delete only on the user's explicit action. Returns false when
   * no such thread exists; nothing is deleted automatically. */
  deleteConversation(convoId: string): boolean {
    const before = this.conversations.length;
    this.conversations = this.conversations.filter(c => c.id !== convoId);
    if (this.conversations.length === before) return false;
    this.persist();
    return true;
  }

  exportToMarkdown(convoId: string): string {
    const convo = this.getConversation(convoId);
    if (!convo) throw Error(`Conversation ${convoId} not found.`);

    return `---
title: "Local support thread · ${convo.subject}"
type: support-thread
id: "${convo.id}"
channel: "${convo.channel}"
status: "${convo.status}"
contact: "${convo.contactName}"
tags:
  - support
  - local-only
---

# ${convo.subject}

> **Contact:** ${convo.contactName}${convo.contactEmail ? ` <${convo.contactEmail}>` : ''}  
> **Channel:** \`${convo.channel}\` · **Status:** \`${convo.status.toUpperCase()}\`  
> **Updated:** ${convo.updatedAt}
${matchesExampleConversation(convo) ? '> **Note:** Matches an example thread from an older build — kept, not deleted. Delete it yourself if it is not yours.\n' : ''}
## Transcript

${convo.messages.map(m => `### ${m.senderName} (${m.sender}) · *${m.timestamp}*
${m.text}
`).join('\n')}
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
