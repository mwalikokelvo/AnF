/**
 * Kevo system status: battery and basic resources.
 * Uses the Battery Status API where available (desktop browsers/Tauri).
 */

export async function getBatteryStatus(): Promise<string> {
  try {
    if (typeof navigator !== 'undefined' && 'getBattery' in navigator) {
      const battery = await (navigator as any).getBattery();
      const level = Math.round(battery.level * 100);
      const charging = battery.charging ? 'charging' : 'not charging';
      return `Battery is at ${level} percent and ${charging}, sir.`;
    }
  } catch {}
  return 'Battery status is not available on this device, sir.';
}

export function getMemoryInfo(): string {
  if (typeof performance !== 'undefined' && (performance as any).memory) {
    const mem = (performance as any).memory;
    const used = Math.round(mem.usedJSHeapSize / 1024 / 1024);
    const total = Math.round(mem.totalJSHeapSize / 1024 / 1024);
    return `JavaScript heap is using about ${used} of ${total} megabytes, sir.`;
  }
  return 'Detailed memory info is not available, sir.';
}
