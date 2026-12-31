// The one agent-threat guard instance this install dispatches through.
// Voice-desk action dispatch and the Agent threat guards panel share it,
// so what the panel shows (grants, proposals, monitor receipts) is the
// exact state enforcement uses — never a copy that can drift.
import {
  AgentThreatGuard, type MonitorStore,
} from '../../../shared/domain/agent-threat-guard';

const MONITOR_KEY = 'anf.agent-threat-monitor.v1';

function localStore(): MonitorStore | undefined {
  try {
    const storage = localStorage;
    return {
      load() {
        const raw = storage.getItem(MONITOR_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as { anchorHash?: unknown; receipts?: unknown };
        if (typeof parsed.anchorHash !== 'string' || !Array.isArray(parsed.receipts)) return null;
        return { anchorHash: parsed.anchorHash, receipts: parsed.receipts as never[] };
      },
      save(state) {
        storage.setItem(MONITOR_KEY, JSON.stringify(state));
      },
    };
  } catch {
    return undefined; // storage blocked: in-memory chain for this session
  }
}

export const agentThreatGuard = new AgentThreatGuard(undefined, () => Date.now(), localStore());
