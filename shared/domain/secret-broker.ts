// Secret-placeholder broker: the agent/panel holds a placeholder like
// {{secret:weather}}; the broker substitutes the real value only into an
// approved header for an approved host, keeps secrets in memory only
// (never storage), redacts them from replies, and logs without values.
// Honest limit: same-device, same-account — this keeps secrets out of
// prompts/logs, it is not a vault against local malware.
export interface BrokerEntry { name: string; host: string; header: string; }
export interface BrokerAudit { at: number; name: string; host: string; ok: boolean; note: string; }
const PLACEHOLDER = /\{\{secret:([a-z0-9_-]{1,40})\}\}/gi;
export class SecretBroker {
  private secrets = new Map<string, string>();
  private entries = new Map<string, BrokerEntry>();
  audit: BrokerAudit[] = [];
  register(name: string, host: string, header: string, secret: string): string {
    const n = name.trim().toLowerCase();
    if (!/^[a-z0-9_-]{1,40}$/.test(n)) return 'Name: letters, numbers, - or _ (max 40).';
    const h = host.trim().toLowerCase();
    if (!/^[a-z0-9.-]+(?::\d{1,5})?$/.test(h) || h.includes('..')) return 'Host must be a bare hostname, no scheme or path.';
    if (!/^[A-Za-z0-9-]{1,60}$/.test(header.trim())) return 'Header name looks invalid.';
    if (!secret) return 'Enter the secret — it stays in memory only.';
    this.entries.set(n, { name: n, host: h, header: header.trim() });
    this.secrets.set(n, secret);
    return '';
  }
  forget(name: string): void { this.secrets.delete(name); this.entries.delete(name); }
  list(): BrokerEntry[] { return [...this.entries.values()]; }
  redact(text: string): string {
    let out = text;
    for (const s of this.secrets.values()) if (s) out = out.split(s).join('[redacted]');
    return out;
  }
  /** Build a request with substitution, or an error. Placeholder in URL/body is refused. */
  build(url: string, headerValue: string, body = ''): { ok: true; url: string; headers: Record<string, string>; preview: string } | { ok: false; error: string } {
    let parsed: URL;
    try { parsed = new URL(url); } catch { return { ok: false, error: 'That URL does not parse.' }; }
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1')
      return { ok: false, error: 'Refused: secrets only go over https (or loopback).' };
    if (PLACEHOLDER.test(url) || PLACEHOLDER.test(body)) { PLACEHOLDER.lastIndex = 0; return { ok: false, error: 'Refused: placeholder in URL or body — header only, so it cannot leak into logs.' }; }
    PLACEHOLDER.lastIndex = 0;
    const names = [...headerValue.matchAll(PLACEHOLDER)].map((m) => m[1].toLowerCase());
    if (!names.length) return { ok: false, error: 'No {{secret:name}} placeholder in the header value.' };
    if (new Set(names).size > 1) return { ok: false, error: 'Refused: one placeholder per request, so a secret cannot land in another header.' };
    const headers: Record<string, string> = {};
    for (const name of names) {
      const entry = this.entries.get(name); const secret = this.secrets.get(name);
      if (!entry || !secret) return { ok: false, error: `No secret registered as "${name}".` };
      const host = parsed.port ? `${parsed.hostname}:${parsed.port}` : parsed.hostname;
      if (host.toLowerCase() !== entry.host) { // exact host:port; a bare-host entry approves only the default port
        this.audit.push({ at: Date.now(), name, host, ok: false, note: 'host mismatch refused' });
        return { ok: false, error: `Refused: "${name}" is approved for ${entry.host}, not ${host}.` };
      }
      headers[entry.header] = headerValue.replace(PLACEHOLDER, (_m, n: string) => this.secrets.get(n.toLowerCase()) ?? '');
    }
    const preview = `${parsed.origin}${parsed.pathname} · ${Object.keys(headers).join(', ')}: [redacted]`;
    return { ok: true, url, headers, preview };
  }
  async send(url: string, headerValue: string, fetchFn: typeof fetch = fetch): Promise<{ ok: boolean; status?: number; text: string }> {
    const built = this.build(url, headerValue);
    if (!built.ok) return { ok: false, text: built.error };
    const name = [...headerValue.matchAll(PLACEHOLDER)][0]?.[1].toLowerCase() ?? '';
    try {
      const res = await fetchFn(built.url, { headers: built.headers, redirect: 'error' }); // never follow a redirect carrying the secret header
      const text = this.redact((await res.text()).slice(0, 4000));
      this.audit.push({ at: Date.now(), name, host: new URL(url).hostname, ok: res.ok, note: `HTTP ${res.status}` });
      return { ok: res.ok, status: res.status, text };
    } catch (e) {
      const note = this.redact(String(e).slice(0, 200));
      this.audit.push({ at: Date.now(), name, host: new URL(url).hostname, ok: false, note });
      return { ok: false, text: `Request failed (network/CORS): ${note}` };
    }
  }
}
