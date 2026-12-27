/**
 * Support Operations Agent
 * Triages conversations passed in from the local support inbox,
 * drafts canned replies for common issues, surfaces escalations.
 * Drafts are never sent and nothing is marked resolved here — a
 * person reviews, sends (elsewhere) and resolves.
 * Not connected to any support service: with no conversations passed
 * in it reports an honest empty inbox, and metrics it cannot measure
 * (response time without replies, satisfaction) stay null/unknown
 * instead of invented numbers.
 */
import type { ChatwootConversation } from '../../chatwoot-inbox';

export interface SupportSummary {
  total: number;
  open: number;
  pending: number;
  resolved: number;
  /** Canned reply drafts prepared this session. None was sent and
   * no conversation was resolved by preparing one. */
  autoResolved: number;
  /** Measured from contact→agent timestamps, or null when unmeasured. */
  avgResponseTimeMinutes: number | null;
  criticalEscalations: Array<{ id: string; subject: string; reason: string }>;
  /** No satisfaction survey is connected, so this stays null (unknown). */
  satisfactionScore: number | null;
}

export interface SupportBriefing {
  greeting: string;
  summary: SupportSummary;
  topIssues: string[];
  recommendation: string;
}

/** Patterns with a canned reply draft a person can review and send. */
const AUTO_RESOLVE_PATTERNS: Array<{ pattern: RegExp; reply: string }> = [
  {
    pattern: /how.*(cancel|unsubscribe|refund)/i,
    // No unverified product/billing instructions: acknowledge and
    // ask for the details a person needs to check the actual account.
    reply: 'Thanks for writing — I have noted your cancel/refund question for a person to check against your account. Please do not send card details here; we will confirm the next step once it has been checked.',
  },
  {
    pattern: /password|forgot|reset|login/i,
    reply: 'Thanks for writing — I have noted your sign-in question for a person to check. Please never send your password here; we will confirm a safe next step once it has been checked.',
  },
  {
    pattern: /offline|no internet|not connect/i,
    reply: 'Thanks for writing — I have noted the connection problem for a person to check. If you can, tell us what you were trying to open and any error wording you saw; do not send passwords or keys.',
  },
  {
    pattern: /epub|pdf|import|upload/i,
    reply: 'Thanks for writing — I have noted your import question for a person to check. If you can, tell us the file type and any error wording you saw; please do not upload private documents here.',
  },
];

function matchAutoResolve(text: string): string | null {
  for (const { pattern, reply } of AUTO_RESOLVE_PATTERNS) {
    if (pattern.test(text)) return reply;
  }
  return null;
}

export class SupportOperationsAgent {
  private conversations: ChatwootConversation[];
  /** Draft per conversation, bound to the contact message it answered:
   * a newer message makes the old draft stale, never reusable. */
  private autoReplies: Map<string, { messageId: string; reply: string }> = new Map();

  constructor(conversations?: ChatwootConversation[]) {
    this.conversations = conversations ? structuredClone(conversations) : [];
  }

  loadConversations(convs: ChatwootConversation[]): void {
    this.conversations = structuredClone(convs);
    this.autoReplies.clear(); // drafts belonged to the previous set
  }

  /**
   * Run auto-triage: scan open conversations and prepare canned reply
   * drafts. Returns how many drafts were prepared. Nothing is sent
   * and no conversation changes status.
   */
  autoTriage(): number {
    let drafted = 0;
    for (const conv of this.conversations) {
      if (conv.status !== 'open') continue;
      const lastMsg = conv.messages[conv.messages.length - 1];
      if (!lastMsg || lastMsg.sender !== 'contact') continue;
      const reply = matchAutoResolve(lastMsg.text);
      const existing = this.autoReplies.get(conv.id);
      if (reply && existing?.messageId !== lastMsg.id) {
        this.autoReplies.set(conv.id, { messageId: lastMsg.id, reply });
        drafted++;
      } else if (!reply && existing) {
        this.autoReplies.delete(conv.id);
      }
    }
    return drafted;
  }

  getAutoReply(convId: string): string | undefined {
    const conv = this.conversations.find((c) => c.id === convId);
    const lastMsg = conv?.messages[conv.messages.length - 1];
    const draft = this.autoReplies.get(convId);
    return draft && lastMsg?.sender === 'contact' && draft.messageId === lastMsg.id
      ? draft.reply : undefined;
  }

  getSummary(): SupportSummary {
    const open = this.conversations.filter(c => c.status === 'open').length;
    const pending = this.conversations.filter(c => c.status === 'pending').length;
    const resolved = this.conversations.filter(c => c.status === 'resolved').length;
    const criticalEscalations = this.conversations
      .filter(c => c.status === 'open' && c.tags.some(t => ['billing', 'urgent', 'critical', 'escalation'].includes(t)))
      .map(c => ({
        id: c.id,
        subject: c.subject,
        reason: `Tagged: ${c.tags.filter(t => ['billing', 'urgent', 'critical', 'escalation'].includes(t)).join(', ')}`,
      }));
    const responseMinutes: number[] = [];
    for (const c of this.conversations) {
      const firstContact = c.messages.find((m) => m.sender === 'contact');
      const firstAgent = firstContact
        ? c.messages.find((m) => m.sender === 'agent'
          && Date.parse(m.timestamp) >= Date.parse(firstContact.timestamp))
        : undefined;
      if (firstContact && firstAgent) {
        const mins = (Date.parse(firstAgent.timestamp) - Date.parse(firstContact.timestamp)) / 60_000;
        if (Number.isFinite(mins) && mins >= 0) responseMinutes.push(mins);
      }
    }
    return {
      total: this.conversations.length,
      open,
      pending,
      resolved,
      autoResolved: this.autoReplies.size,
      avgResponseTimeMinutes: responseMinutes.length
        ? Math.round(responseMinutes.reduce((a, b) => a + b, 0) / responseMinutes.length)
        : null,
      criticalEscalations,
      satisfactionScore: null,
    };
  }

  getTopIssues(): string[] {
    const tagCounts: Record<string, number> = {};
    for (const c of this.conversations) {
      for (const raw of c.tags) {
        const tag = raw.trim().toLowerCase();
        if (tag) tagCounts[tag] = (tagCounts[tag] ?? 0) + 1;
      }
    }
    return Object.entries(tagCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([tag, count]) => `${tag} (${count})`);
  }

  async generateBriefing(): Promise<SupportBriefing> {
    const autoResolved = this.autoTriage();
    const summary = this.getSummary();
    const topIssues = this.getTopIssues();
    return {
      greeting: `Support ops here. I drafted ${autoResolved} canned repl${autoResolved === 1 ? 'y' : 'ies'} for your review — none sent, none resolved. ${summary.open} conversations still open.`,
      summary,
      topIssues,
      recommendation: summary.criticalEscalations.length > 0
        ? `⚠️ ${summary.criticalEscalations.length} critical escalation(s) need your attention: "${summary.criticalEscalations[0].subject}"`
        : summary.open + summary.pending > 0
          ? `${summary.open} open and ${summary.pending} pending conversation(s) still need a person. Satisfaction not measured (no survey connected). Avg response time ${summary.avgResponseTimeMinutes === null ? 'not measured yet' : `${summary.avgResponseTimeMinutes} min`}.`
          : `No open or pending conversations in the set passed in. Satisfaction not measured (no survey connected). Avg response time ${summary.avgResponseTimeMinutes === null ? 'not measured yet' : `${summary.avgResponseTimeMinutes} min`}.`,
    };
  }

  renderStatusCard(): HTMLElement {
    const summary = this.getSummary();
    const card = document.createElement('div');
    card.className = 'jarvis-agent-card jarvis-agent-support';
    card.innerHTML = `
      <div class="agent-header">
        <span class="agent-avatar" aria-hidden="true">🎧</span>
        <span class="agent-name">Support Ops</span>
        <span class="agent-role">Support Agent</span>
      </div>
      <div class="agent-body">
        <div class="agent-metric"><span>Open</span><strong>${summary.open}</strong></div>
        <div class="agent-metric"><span>Reply drafts (unsent)</span><strong>${summary.autoResolved}</strong></div>
        <div class="agent-metric"><span>CSAT</span><strong>${summary.satisfactionScore === null ? 'not measured' : `${summary.satisfactionScore}/5`}</strong></div>
      </div>
    `;
    return card;
  }
}
