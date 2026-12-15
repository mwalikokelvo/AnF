/**
 * Three-tier AI router — shared core, zero dependencies.
 *
 * Tier 1 local: instant/private/offline default. Always works, no key.
 * Tier 2 optional BYO-key cloud (FreeLLMAPI-compatible endpoint), split:
 *   Tier A private-ok (Groq, Cerebras, OpenRouter training opt-out)
 *   Tier B public-only, labelled (Gemini, Mistral, NVIDIA)
 * Tier 3 real Claude stays a separate profile, untouched by this router.
 *
 * Hard wall: failover never crosses Tier A -> Tier B. Private requests
 * stay local or Tier A only. Privacy label must be acknowledged before
 * first cloud use per tier. Keys are never held in config, repo, bundle
 * or logs — the host supplies them from the OS credential store at call
 * time via `getKey`, and `redactSecrets` scrubs them from any text.
 */

export type CloudTier = 'A' | 'B';
export type Sensitivity = 'private' | 'public';

export interface ProviderInfo {
  id: string;
  label: string;
  tier: CloudTier;
  privacyLabel: string;
}

export const PROVIDERS: ProviderInfo[] = [
  { id: 'groq', label: 'Groq', tier: 'A', privacyLabel: 'No training on prompts (free tier is evaluation positioning).' },
  { id: 'cerebras', label: 'Cerebras', tier: 'A', privacyLabel: 'No training on prompts (free tier is evaluation positioning).' },
  { id: 'openrouter', label: 'OpenRouter', tier: 'A', privacyLabel: 'Private only with training opt-out ON; serving provider varies.' },
  { id: 'gemini', label: 'Gemini (free)', tier: 'B', privacyLabel: 'Public only: prompts may improve products, human review possible.' },
  { id: 'mistral', label: 'Mistral (free)', tier: 'B', privacyLabel: 'Public only: trains on prompts unless opt-out toggled.' },
  { id: 'nvidia', label: 'NVIDIA NIM (free)', tier: 'B', privacyLabel: 'Public only: evaluation terms, inputs may be recorded.' },
];

export interface TierConfig {
  cloudEnabled: boolean;
  /** FreeLLMAPI-compatible base URL, e.g. http://127.0.0.1:3001 */
  endpoint: string;
  /** Ordered provider ids the user configured keys for. */
  providers: string[];
  acknowledged: Record<CloudTier, boolean>;
}

export const DEFAULT_TIER_CONFIG: TierConfig = {
  cloudEnabled: false,
  endpoint: 'http://127.0.0.1:3001',
  providers: [],
  acknowledged: { A: false, B: false },
};

export interface TierRequest {
  prompt: string;
  sensitivity: Sensitivity;
  /** Ask for cloud speed; local still answers if cloud is unavailable. */
  preferCloud?: boolean;
}

export interface TierResult {
  text: string;
  servedBy: 'local' | string;
  tier: 'local' | CloudTier;
  /** Why cloud was skipped/failed, honest and key-free. */
  note?: string;
}

export type LocalHandler = (prompt: string) => Promise<string>;
/** Host transport: POSTs to the endpoint with the OS-store key. Mocked in tests. */
export type CloudTransport = (args: {
  endpoint: string;
  provider: string;
  prompt: string;
  key: string;
}) => Promise<string>;

export function providerInfo(id: string): ProviderInfo | undefined {
  return PROVIDERS.find((p) => p.id === id);
}

/** Endpoint must be loopback http or any https. Never plain http off-device. */
export function endpointAllowed(endpoint: string): boolean {
  // Loopback only: the cloud tier is the user's own local FreeLLMAPI.
  // No remote endpoint means the OS-store key can never be sent off-device.
  try {
    const url = new URL(endpoint);
    return url.protocol === 'http:' && !url.username && !url.password &&
      !url.search && !url.hash &&
      ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  } catch {
    return false;
  }
}

export function redactSecrets(text: string, secrets: string[]): string {
  let out = text;
  for (const s of secrets) if (s) out = out.split(s).join('[redacted]');
  return out;
}

/**
 * Providers eligible for a request, in configured order.
 * Private: Tier A only. Public: Tier A then B. Unacknowledged tiers excluded.
 */
export function eligibleProviders(config: TierConfig, sensitivity: Sensitivity): ProviderInfo[] {
  if (!config.cloudEnabled || !endpointAllowed(config.endpoint)) return [];
  const infos = config.providers
    .map(providerInfo)
    .filter((p): p is ProviderInfo => !!p)
    .filter((p) => config.acknowledged[p.tier]);
  const a = infos.filter((p) => p.tier === 'A');
  if (sensitivity === 'private') return a;
  return [...a, ...infos.filter((p) => p.tier === 'B')];
}

export async function routeTier(
  request: TierRequest,
  config: TierConfig,
  deps: { local: LocalHandler; cloud?: CloudTransport; getKey?: () => Promise<string | null> },
): Promise<TierResult> {
  const local = async (note?: string): Promise<TierResult> => ({
    text: await deps.local(request.prompt),
    servedBy: 'local',
    tier: 'local',
    note,
  });

  if (!request.preferCloud) return local();
  const eligible = eligibleProviders(config, request.sensitivity);
  if (!eligible.length || !deps.cloud) {
    return local('Cloud unavailable or not acknowledged; answered locally.');
  }
  let key: string | null = null;
  try { key = deps.getKey ? await deps.getKey() : null; } catch { key = null; }
  if (!key) return local('No cloud key in OS credential store; answered locally.');

  let lastError = '';
  for (const provider of eligible) {
    try {
      const text = await deps.cloud({
        endpoint: config.endpoint,
        provider: provider.id,
        prompt: request.prompt,
        key,
      });
      if (!text.trim()) throw new Error(`cloud ${provider.id} empty reply`);
      return { text, servedBy: provider.id, tier: provider.tier };
    } catch (err) {
      // Failover stays inside the eligible set: A->A, and for public
      // requests A->B only because B was eligible from the start.
      // A private request's set contains no B, so it can never cross.
      lastError = redactSecrets(String(err), [key]);
    }
  }
  return local(`Cloud failed (${lastError || 'unknown'}); answered locally.`);
}
