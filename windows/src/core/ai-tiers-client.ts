// Production wiring for the three-tier router. Endpoint/providers/ack are
// pinned native-side; the key never reaches the front end.
import { routeTier, type TierConfig, type TierRequest, type TierResult } from '../../../shared/domain/ai-tiers';
import { Bridge } from './bridge';

export function askTier(
  request: TierRequest,
  config: TierConfig,
  local: (prompt: string) => Promise<string>,
): Promise<TierResult> {
  return routeTier(request, config, {
    local,
    cloud: ({ provider, prompt }) => Bridge.aiTierAsk(provider, prompt, request.sensitivity),
    getKey: async () => ((await Bridge.secretPresent('freellmapi-key')) ? 'os-credential-store' : null),
  });
}
