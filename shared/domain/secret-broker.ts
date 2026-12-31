// Key Shield: the agent/panel holds a placeholder like {{secret:weather}};
// the broker substitutes the real value only into an approved header for an
// approved host, keeps secrets in memory only (never storage), auto-deletes
// each entry at its TTL (default 15 minutes), redacts replies, and logs
// receipts without values. No public method returns a secret value: the
// agent-facing surface is register/list/preview/send/exportAudit, and the
// one substitution point (build) is private.
// Honest limit: same-device, same-account — this keeps secrets out of
// prompts/logs, it is not a vault against local malware. The OS keychain is
// not wired for these ephemeral placeholders in this build: a crash would
// strand a keychain copy past its timer, so memory-only is the honest store.
export interface BrokerEntry {
  name: string; host: string; header: string;
  placeholder: string; ttlMinutes: number; expiresAt: number; remainingMs: number;
}
export interface BrokerAudit {
  at: number; name: string; host: string; ok: boolean; note: string;
  event: 'registered' | 'sent' | 'refused' | 'expired-deleted' | 'forgotten-deleted';
}
export interface BrokerClock {
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}
export const KEY_SHIELD_DEFAULT_TTL_MINUTES = 15;
export const KEY_SHIELD_MIN_TTL_MINUTES = 1;
export const KEY_SHIELD_MAX_TTL_MINUTES = 60;
const PLACEHOLDER = /\{\{secret:([a-z0-9_-]{1,40})\}\}/gi;

interface Stored { name: string; host: string; header: string; ttlMinutes: number; expiresAt: number; generation: number; timer: unknown; }

export class SecretBroker {
  private secrets = new Map<string, string>();
  private entries = new Map<string, Stored>();
  private generation = 0;
  private readonly now: () => number;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;
  private _audit: BrokerAudit[] = [];
  /** Receipts, copy only — callers cannot forge or edit the log. */
  get audit(): BrokerAudit[] { return this._audit.map((a) => ({...a})); }

  constructor(clock: BrokerClock = {}) {
    this.now = clock.now ?? (() => Date.now());
    this.setTimer = clock.setTimer ?? ((fn, ms) => {
      const t = setTimeout(fn, ms);
      (t as {unref?: () => void}).unref?.();
      return t;
    });
    this.clearTimer = clock.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  }

  register(name: string, host: string, header: string, secret: string,
           ttlMinutes: number = KEY_SHIELD_DEFAULT_TTL_MINUTES): string {
    const n = name.trim().toLowerCase();
    if (!/^[a-z0-9_-]{1,40}$/.test(n)) return 'Name: letters, numbers, - or _ (max 40).';
    const h = host.trim().toLowerCase();
    if (!/^[a-z0-9.-]+(?::\d{1,5})?$/.test(h) || h.includes('..')) return 'Host must be a bare hostname, no scheme or path.';
    if (!/^[A-Za-z0-9-]{1,60}$/.test(header.trim())) return 'Header name looks invalid.';
    if (!secret) return 'Enter the secret — it stays in memory only.';
    if (/[\r\n]/.test(secret)) return 'Secret contains a line break — that cannot go in a header safely.';
    const port = h.includes(':') ? Number(h.split(':')[1]) : 0;
    if (port > 65535) return 'Host port must be 65535 or less.';
    if (typeof ttlMinutes !== 'number' || !Number.isFinite(ttlMinutes) ||
        ttlMinutes < KEY_SHIELD_MIN_TTL_MINUTES || ttlMinutes > KEY_SHIELD_MAX_TTL_MINUTES)
      return `Lifetime must be ${KEY_SHIELD_MIN_TTL_MINUTES}–${KEY_SHIELD_MAX_TTL_MINUTES} minutes.`;
    const replaced = this.entries.has(n);
    if (replaced) this.drop(n);
    const generation = ++this.generation;
    const ttlMs = Math.round(ttlMinutes * 60000);
    const entry: Stored = {name: n, host: h, header: header.trim(), ttlMinutes,
      expiresAt: this.now() + ttlMs, generation, timer: undefined};
    entry.timer = this.setTimer(() => {
      if (this.entries.get(n)?.generation === generation) this.expire(n);
    }, ttlMs);
    this.entries.set(n, entry);
    this.secrets.set(n, secret);
    this.log('registered', n, h, true,
      `${replaced ? 'replaced; ' : ''}placeholder {{secret:${n}}} live for ${ttlMinutes} min, then auto-deleted`);
    return '';
  }

  forget(name: string): boolean {
    const n = name.trim().toLowerCase();
    const entry = this.entries.get(n);
    if (!entry) return false;
    this.log('forgotten-deleted', n, entry.host, true, 'deleted now by the user; value gone from memory');
    this.drop(n);
    return true;
  }

  dispose(): void {
    for (const n of [...this.entries.keys()]) this.drop(n);
  }

  sweepExpired(): string[] {
    const gone: string[] = [];
    for (const [n, entry] of [...this.entries]) {
      if (this.now() >= entry.expiresAt) { this.expire(n); gone.push(n); }
    }
    return gone;
  }

  list(): BrokerEntry[] {
    this.sweepExpired();
    const at = this.now();
    return [...this.entries.values()].map((e) => ({
      name: e.name, host: e.host, header: e.header, placeholder: `{{secret:${e.name}}}`,
      ttlMinutes: e.ttlMinutes, expiresAt: e.expiresAt,
      remainingMs: Math.max(0, e.expiresAt - at),
    }));
  }

  redact(text: string): string {
    let out = text;
    for (const s of this.secrets.values()) if (s) out = out.split(s).join('[redacted]');
    return out;
  }

  exportAudit(): string {
    this.sweepExpired();
    const payload = {
      tool: 'Key Shield audit (redacted — no secret values)',
      exportedAt: new Date(this.now()).toISOString(),
      livePlaceholders: this.list().map((e) => e.placeholder),
      receipts: this._audit.map((a) => ({...a, at: new Date(a.at).toISOString()})),
    };
    return this.redact(JSON.stringify(payload, null, 2));
  }

  preview(url: string, headerValue: string, body = ''):
      {ok: true; preview: string} | {ok: false; error: string} {
    const built = this.build(url, headerValue, body);
    return built.ok ? {ok: true, preview: built.preview} : built;
  }

  async send(url: string, headerValue: string, fetchFn: typeof fetch = fetch):
      Promise<{ok: boolean; status?: number; text: string}> {
    const built = this.build(url, headerValue);
    if (!built.ok) return {ok: false, text: built.error};
    const name = built.name;
    const captured = this.secrets.get(name) ?? '';
    const scrub = (t: string) => captured ? this.redact(t).split(captured).join('[redacted]') : this.redact(t);
    try {
      const res = await fetchFn(built.url, {headers: built.headers, redirect: 'error'});
      const text = scrub((await res.text()).slice(0, 4000));
      this.log('sent', name, new URL(url).hostname, res.ok, `HTTP ${res.status}`);
      return {ok: res.ok, status: res.status, text};
    } catch (e) {
      const note = scrub(String(e).slice(0, 200));
      this.log('refused', name, new URL(url).hostname, false, note);
      return {ok: false, text: `Request failed (network/CORS): ${note}`};
    }
  }

  /** POST a JSON body and return raw bytes (e.g. generated audio) under
   *  the same rules as send(): placeholder substituted only into the
   *  approved header for the approved exact host, body checked for the
   *  placeholder and for a directly-typed secret, errors redacted,
   *  receipt logged without values. Binary success bodies are returned
   *  untouched; error bodies are read as text and scrubbed. */
  async sendBytes(url: string, headerValue: string, body: string,
      fetchFn: typeof fetch = fetch, timeoutMs = 120_000):
      Promise<{ok: boolean; status?: number; bytes?: ArrayBuffer; contentType?: string; text: string}> {
    const built = this.build(url, headerValue, body);
    if (!built.ok) return {ok: false, text: built.error};
    const name = built.name;
    const captured = this.secrets.get(name) ?? '';
    const scrub = (t: string) => captured ? this.redact(t).split(captured).join('[redacted]') : this.redact(t);
    try {
      const res = await fetchFn(built.url, {
        method: 'POST', redirect: 'error',
        headers: {...built.headers, 'Content-Type': 'application/json'},
        body, signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        const text = scrub((await res.text()).slice(0, 1000));
        this.log('sent', name, new URL(url).hostname, false, `HTTP ${res.status}`);
        return {ok: false, status: res.status, text: `HTTP ${res.status}: ${text}`};
      }
      const bytes = await res.arrayBuffer();
      this.log('sent', name, new URL(url).hostname, true, `HTTP ${res.status}, ${bytes.byteLength} bytes`);
      return {ok: true, status: res.status, bytes,
        contentType: res.headers.get('content-type') ?? '', text: ''};
    } catch (e) {
      const note = scrub(String(e).slice(0, 200));
      this.log('refused', name, new URL(url).hostname, false, note);
      return {ok: false, text: `Request failed (network/CORS/timeout): ${note}`};
    }
  }

  private build(url: string, headerValue: string, body = ''):
      {ok: true; url: string; headers: Record<string, string>; preview: string; name: string} |
      {ok: false; error: string} {
    let parsed: URL;
    try { parsed = new URL(url); } catch { return {ok: false, error: 'That URL does not parse.'}; }
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1')
      return {ok: false, error: 'Refused: secrets only go over https (or loopback).'};
    PLACEHOLDER.lastIndex = 0;
    if (PLACEHOLDER.test(url) || PLACEHOLDER.test(body)) {
      PLACEHOLDER.lastIndex = 0;
      return {ok: false, error: 'Refused: placeholder in URL or body — header only, so it cannot leak into logs.'};
    }
    PLACEHOLDER.lastIndex = 0;
    const names = [...headerValue.matchAll(PLACEHOLDER)].map((m) => m[1].toLowerCase());
    if (!names.length) return {ok: false, error: 'No {{secret:name}} placeholder in the header value.'};
    if ((headerValue.match(/\{\{/g) ?? []).length !== names.length ||
        (headerValue.match(/\}\}/g) ?? []).length !== names.length)
      return {ok: false, error: 'Refused: malformed placeholder — write exactly {{secret:name}}.'};
    if (new Set(names).size > 1) return {ok: false, error: 'Refused: one placeholder per request, so a secret cannot land in another header.'};
    const name = names[0];
    const entry = this.entries.get(name);
    if (entry && this.now() >= entry.expiresAt) {
      this.expire(name);
      return {ok: false, error: `Refused: {{secret:${name}}} expired and was deleted. Register it again to use it.`};
    }
    const secret = this.secrets.get(name);
    if (!entry || !secret) return {ok: false, error: `No secret registered as "${name}" (never registered, forgotten, or expired and deleted).`};
    for (const s of this.secrets.values()) {
      if (s.length >= 6 && (headerValue.includes(s) || url.includes(s) || body.includes(s)))
        return {ok: false, error: 'Refused: the real secret was typed directly — use the {{secret:name}} placeholder instead.'};
    }
    const host = parsed.port ? `${parsed.hostname}:${parsed.port}` : parsed.hostname;
    if (host.toLowerCase() !== entry.host) {
      this.log('refused', name, host, false, 'host mismatch refused');
      return {ok: false, error: `Refused: "${name}" is approved for ${entry.host}, not ${host}.`};
    }
    const headers: Record<string, string> = {
      [entry.header]: headerValue.replace(PLACEHOLDER, () => secret),
    };
    const preview = `${parsed.origin}${parsed.pathname} · ${entry.header}: [redacted] · {{secret:${name}}} expires in ${Math.max(0, Math.ceil((entry.expiresAt - this.now()) / 1000))}s`;
    return {ok: true, url, headers, preview, name};
  }

  private expire(name: string): void {
    const entry = this.entries.get(name);
    if (!entry) return;
    this.log('expired-deleted', name, entry.host, true,
      `lifetime ended; {{secret:${name}}} auto-deleted from memory`);
    this.drop(name);
  }

  private drop(name: string): void {
    const entry = this.entries.get(name);
    if (entry) this.clearTimer(entry.timer);
    this.secrets.delete(name);
    this.entries.delete(name);
  }

  private log(event: BrokerAudit['event'], name: string, host: string, ok: boolean, note: string): void {
    this._audit.push({at: this.now(), name, host: this.redact(host), ok, note: this.redact(note), event});
    if (this._audit.length > 200) this._audit.splice(0, this._audit.length - 200);
  }
}

export function scrambleFrames(target: string, rng: () => number = Math.random): string[] {
  const glyphs = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789#%&*+=?';
  const frames: string[] = [];
  const steps = 14;
  for (let step = 0; step <= steps; step++) {
    const settled = Math.floor((step / steps) * target.length);
    frames.push([...target].map((ch, i) =>
      i < settled || step === steps ? ch : glyphs[Math.floor(rng() * glyphs.length)]).join(''));
  }
  return frames;
}

export interface KeyShieldDemoResult {
  placeholder: string; preview: string; reply: string; afterExpiry: string;
  receipts: BrokerAudit[]; exportText: string; steps: string[];
}

export async function runKeyShieldDemo(): Promise<KeyShieldDemoResult> {
  let clock = 1_800_000_000_000;
  const demo = new SecretBroker({now: () => clock, setTimer: () => 0, clearTimer: () => {}});
  const fake = 'demo-fake-not-a-real-key';
  const steps: string[] = [];
  const err = demo.register('demo', '127.0.0.1', 'Authorization', fake, 1);
  if (err) throw new Error(err);
  steps.push('DEMO registered {{secret:demo}} with a fake key (1-minute lifetime, isolated demo registry).');
  const preview = demo.preview('http://127.0.0.1/demo', 'Bearer {{secret:demo}}');
  if (!preview.ok) throw new Error(preview.error);
  steps.push(`DEMO preview (redacted): ${preview.preview}`);
  let headerSeen = '';
  const sent = await demo.send('http://127.0.0.1/demo', 'Bearer {{secret:demo}}',
    async (_u: unknown, init?: RequestInit) => {
      headerSeen = String((init?.headers as Record<string, string>)?.Authorization ?? '');
      return new Response(`mock loopback echo: ${headerSeen}`, {status: 200});
    });
  if (!headerSeen.includes(fake)) throw new Error('demo substitution did not reach the mock fetch');
  steps.push(`DEMO mock loopback received the fake key in the approved header; reply came back redacted: ${sent.text}`);
  clock += 61_000;
  const gone = demo.sweepExpired();
  const after = demo.preview('http://127.0.0.1/demo', 'Bearer {{secret:demo}}');
  const afterExpiry = after.ok ? 'ERROR: still usable after expiry' : after.error;
  steps.push(`DEMO lifetime ended: auto-deleted (${gone.join(', ')}); using it now is refused: ${afterExpiry}`);
  const exportText = demo.exportAudit();
  if (exportText.includes(fake) || sent.text.includes(fake) || preview.preview.includes(fake))
    throw new Error('demo fake key leaked into a receipt');
  steps.push('DEMO audit export contains receipts only — zero key values.');
  return {placeholder: '{{secret:demo}}', preview: preview.preview, reply: sent.text,
    afterExpiry, receipts: demo.audit, exportText, steps};
}
