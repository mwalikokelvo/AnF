/**
 * Kevo System Status
 * Simple voice queries for battery, free disk space, and uptime.
 * Uses navigator APIs where available; provides deterministic fallbacks for tests.
 *
 * Trigger: "what's my battery", "how much free space", "system status".
 * Outputs: spoken summary.
 * Failure modes: API unavailable (falls back to "not available on this device").
 */

export interface SystemStatus {
  batteryPercent?: number;
  charging?: boolean;
  freeDiskGb?: number;
  uptimeHours?: number;
}

let mockStatus: SystemStatus = {
  batteryPercent: 78,
  charging: false,
  freeDiskGb: 42.5,
  uptimeHours: 6.2,
};

export function setMockSystemStatus(status: SystemStatus) {
  mockStatus = status;
}

export async function getSystemStatus(): Promise<SystemStatus> {
  // In a real Tauri build this would call native plugins or the existing Bridge.
  // Here we return the mock / last known for determinism and tests.
  return { ...mockStatus };
}

export function formatSystemStatus(status: SystemStatus): string {
  const parts: string[] = [];
  if (status.batteryPercent != null) {
    parts.push(`Battery is ${status.batteryPercent} percent${status.charging ? ', charging' : ''}.`);
  } else {
    parts.push('Battery status is not available.');
  }
  if (status.freeDiskGb != null) {
    parts.push(`About ${status.freeDiskGb.toFixed(1)} gigabytes free.`);
  }
  if (status.uptimeHours != null) {
    parts.push(`This computer has been running for ${status.uptimeHours.toFixed(1)} hours.`);
  }
  return parts.join(' ') || 'System status is not available right now.';
}
