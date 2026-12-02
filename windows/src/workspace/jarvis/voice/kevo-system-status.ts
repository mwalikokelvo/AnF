/**
 * Local system status for Kevo (no network).
 * Trigger: "how's my computer", "disk space", "system status".
 */
export async function getSystemStatus(): Promise<string> {
  // Prefer native Bridge if available; fallback to simple message.
  try {
    // @ts-ignore
    if (typeof Bridge !== 'undefined' && Bridge.systemStatus) {
      // @ts-ignore
      const s = await Bridge.systemStatus();
      return `Disk free: ${s.diskFree || 'unknown'}. Uptime: ${s.uptime || 'unknown'}.`;
    }
  } catch {}
  return 'System status is available through the desktop bridge. Your computer is running.';
}

export function isSystemStatusRequest(lower: string): boolean {
  return /\b(how'?s|how is|check) (my )?(computer|pc|system|disk)\b|\b(disk space|system status|how much space)\b/.test(lower);
}
