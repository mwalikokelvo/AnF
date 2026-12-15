// Production wiring for the three-tier router. The cloud key never reaches
// the front end: the native ai_tier_ask command reads it from the OS
// credential store. getKey only reports presence as a sentinel.
import { routeTier, type TierConfig, type TierRequest, type TierResult } from '../../../shared/domain/ai-tiers';
import { Bridge } from './bridge';

export function askTier(
  request: TierRequest,
  config: TierConfig,
  local: (prompt: string) => Promise<string>,
): Promise<TierResult> {
  return routeTier(request, config, {
    local,
    cloud: ({ endpoint, provider, prompt }) => Bridge.aiTierAsk(endpoint, provider, prompt),
    getKey: async () => ((await Bridge.secretPresent('freellmapi-key')) ? 'os-credential-store' : null),
  });
}
